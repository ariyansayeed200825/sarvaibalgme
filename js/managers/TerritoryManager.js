/* =========================================================
   TerritoryManager (Part 18): client side of clan territory,
   territory events and clan wars. Owned by GameManager as
   game.territory. The SERVER decides everything that matters
   (ownership, events, AI, hits, scores, rewards) — this class
   only shows it, sends requests and renders the event world:
   - tw_state snapshot for the Territory window (Y)
   - joining an event (tw_join) → a shared event world on the
     zone's island, entry at your side's spawn point
   - server-simulated AI participants (always labelled 🤖 AI)
   - the capture point beacon, HUD, hits, knock-outs
   - one-time reward claims and clan facility effects
   ========================================================= */
class TerritoryManager {
  constructor(game) {
    this.game = game;
    this.s = null;          // last tw_state from the server
    this.ev = null;         // the event this client is in (evView)
    this.live = null;       // last 'tw' tick
    this.ai = new Map();    // AI participant replicas
    this.beacon = null;
    this.stale = true;
    this.lastHurtBy = null;
    const n = game.net;
    n.on('tw_dirty', () => { this.stale = true; if (this.uiOpen) this.fetch(); });
    n.on('tw_ev', (d) => this.onEv(d));
    n.on('tw', (d) => this.onTick(d));
    n.on('tw_end', (d) => this.onEnd(d));
    n.on('tw_hurt', (d) => { if (this.inEvent && this.game.state === 'game') { this.lastHurtBy = d.by || null; this.game.wildlife.hurtPlayer(d.dmg, d.src, null, d.arm, { srv: !!d.srv, from: d.from, blocked: d.blocked, broke: d.broke, heavy: d.heavy }); } }); // Part 21: already decided by the server
    n.on('tw_war', (d) => this.onWar(d));
    n.on('clan', () => { this.stale = true; if (this.uiOpen) this.fetch(); });
    n.on('status', () => { if (n.online && this.stale) this.fetch(); });
  }
  get net() { return this.game.net; }
  get ui() { return this.game.ui.territory; }
  get uiOpen() { return this.game.ui.openWindow === 'panel-territory'; }
  get inEvent() { const mp = this.game.mp; return !!(mp.inWorld && mp.room && mp.room.mode === 'territory' && this.ev); }
  get mySide() { return this.ev && this.ev.mySide; }
  async fetch() {
    if (!this.net.online) return null;
    try { this.s = await this.net.request('tw_state'); this.stale = false; if (this.ui) this.ui.refresh(); this._applyEffects(); return this.s; } catch (e) { return null; }
  }
  req(t, d) { return this.net.request(t, d); }
  /* ---------------- facility effects (clan-wide, from the server state) */
  hasFac(type) { const c = this.s && this.s.clan; return !!(c && c.fac && c.fac[type] && c.fac[type].length); }
  craftMult() { return this.hasFac('crafting') ? 0.85 : 1; } // crafting station: members craft 15 % faster
  _applyEffects() {
    // exploration points: reveal the exploration locations inside those zones on the current island
    const g = this.game, c = this.s && this.s.clan;
    if (g.state !== 'game' || !c || !c.fac || !c.fac.explore || !g.world || !g.world.locations) return;
    const isl = g.world.def && g.world.def.id, zones = c.fac.explore.filter((z) => z.startsWith(isl + ':'));
    if (!zones.length) return;
    let n = 0;
    for (const l of g.world.locations) {
      const Z = Territory.zoneAt(isl, l.pos[0], l.pos[2]);
      if (Z && zones.includes(Z.id) && !g.player.discovered.includes(l.id) && !g.explore.isRevealed(l.id) && !(l.type === 'secret')) { g.explore.reveal(l.id); n++; }
    }
    if (n) g.ui.toast(`🔭 Your clan's exploration point revealed ${n} place${n > 1 ? 's' : ''} on this island`, 'info');
  }
  onWorldReady() {
    this._clear();
    if (this.inEvent) this._enterEvent();
    else if (this.net.online) { if (this.stale || !this.s) this.fetch(); else this._applyEffects(); }
  }
  /* ---------------- joining / leaving events */
  async join(id) {
    const g = this.game;
    try {
      const r = await this.req('tw_join', { id });
      this.ev = { ...r.ev, _startAt: Date.now() + r.ev.startsIn * 1000 };
      if (g.ui.openWindow) g.ui.closeWindow(true);
      if (g.mp.inWorld) { g.saveGame(); g.mp.inWorld = false; for (const [rid] of g.mp.remotes) g.mp._removeRemote(rid); }
      await g.mp.enterWorld(r.room, r.world);
      return true;
    } catch (e) { g.ui.toast(e.message, 'warn'); return false; }
  }
  _enterEvent() {
    const g = this.game, ev = this.ev, side = ev.mySide || 'A', e = ev.entries && ev.entries[side];
    if (e) { const h = g.world.heightAt(e[0], e[1]); g.mp.markTeleport(); g.player.spawnAt([e[0], h + 0.3, e[1]], Math.atan2(ev.point[0] - e[0], ev.point[2] - e[1])); g.camera.snap && g.camera.snap(g.player); }
    this._beacon();
    g.explore.setWaypoint && g.explore.setWaypoint(ev.point, `⚑ Capture point — ${ev.zoneName}`, { kind: 'loc' });
    g.ui.toast(ev.type === 'war' ? '⚔ Clan war: hold the capture point (⚑) and stop the other clan' : ev.type === 'claim' ? '⚑ Defeat the AI defenders, then hold the capture point' : '🏴 Stop the AI raiders from holding the capture point', 'good', true);
  }
  respawnPos() {
    if (!this.inEvent) return null;
    const e = this.ev.entries && this.ev.entries[this.mySide || 'A'];
    return e ? [e[0], this.game.world.heightAt(e[0], e[1]) + 0.3, e[1]] : null;
  }
  leave() { const g = this.game; if (!this.inEvent) return; this.req('tw_leave').catch(() => {}); this._forget(); g.mp.leaveWorld(true); }
  _forget() { if (this.ev) this.game.save._del('mpchar:t:' + this.ev.id); this.ev = null; this.live = null; this._clear(); }
  onDeath() { if (this.inEvent && this.ev.status === 'active') this.req('tw_down', { by: this.lastHurtBy }).catch(() => {}); }
  /* ---------------- server messages */
  onEv(d) {
    if (this.ev && d.id === this.ev.id) { const side = this.ev.mySide; this.ev = { ...d, mySide: side, _startAt: Date.now() + d.startsIn * 1000 }; }
    if (this.s) { const i = this.s.events.findIndex((e) => e.id === d.id); if (i >= 0) this.s.events[i] = { ...d, mySide: this.s.events[i].mySide }; else this.stale = true; }
    if (this.uiOpen) this.fetch();
    else this.stale = true;
  }
  onTick(d) {
    if (!this.inEvent || d.id !== this.ev.id) return;
    this.live = d;
    if (this.ev.status !== d.st) this.ev.status = d.st;
    const seen = new Set();
    for (const [id, side, x, z, hp, down, name, wind] of d.ai) {
      seen.add(id);
      let a = this.ai.get(id);
      if (!a) { a = { id, side, pos: [x, this.game.world.heightAt(x, z), z], yaw: 0, name }; this.ai.set(id, a); }
      a.to = [x, z]; a.hp = hp; a.down = !!down; a.name = name; a.side = side; a.wind = !!wind; // Part 21: winding up a swing
    }
    for (const [id, a] of this.ai) if (!seen.has(id)) { this._drop(a); this.ai.delete(id); }
  }
  onEnd(d) {
    const g = this.game, mine = this.ev && this.ev.id === d.id;
    const won = d.side && ((d.side === 'A' && d.result === 'win') || (d.side === 'B' && d.result === 'lose'));
    const lost = d.side && ((d.side === 'A' && d.result === 'lose') || (d.side === 'B' && d.result === 'win'));
    g.notify && g.notify('clan', `⚑ ${d.text}`);
    g.ui.toast(`${won ? '🏆' : lost ? '✖' : '⚑'} ${d.text}`, won ? 'good' : 'info', true);
    if (won && g.cine) setTimeout(() => g.cine.play('clan', { title: d.zoneName || d.text, sub: d.text, key: 'clanwin:' + d.id }), 1500); // Parts 27/28: important clan event
    if (mine) { this.ev.status = 'ended'; this.ev.result = d.result; this.endInfo = d; }
    if (d.reward) this.claim(d.id);
    else if (mine && d.side) g.ui.toast('No reward: you did not take part long enough to count (verified by the server)', 'info');
    this.stale = true; this.fetch();
  }
  onWar(w) {
    const me = this.s && this.s.clan;
    if (w.status === 'invited' && me && w.defender === me.id) this.game.ui.toast(`⚔ ${w.attackerInfo ? w.attackerInfo.name : 'A clan'} challenged your clan for ${w.zoneName}`, 'warn', true);
    else if (['rejected', 'expired', 'cancelled'].includes(w.status)) this.game.ui.toast(`⚔ War for ${w.zoneName}: ${w.status}`, 'info');
    this.stale = true; this.fetch();
  }
  /* rewards are recorded once by the server; this applies them to the local progression */
  async claim(id) {
    const g = this.game;
    try {
      const r = await this.req('tw_claim', { id });
      if (r.xp) g.addXP(r.xp, 'combat', { cat: 'combat', key: 'territory:' + id });
      if (r.coins) g.currency.add('coins', r.coins, 'event', { note: 'Territory event' });
      for (const c of r.cos || []) if (g.cos && g.cos.cos) g.cos.cos.grant(c, 'Territory');
      g.stats('territory_events', 1);
      g.ui.toast(`⚑ Territory reward: +${r.xp} XP${r.coins ? ` · +${r.coins} coins` : ''}${r.rep ? ` · +${r.rep} clan reputation` : ''}${(r.badges || []).length ? ` · badge: ${r.badges.map((b) => TERRITORY.badges[b].name).join(', ')}` : ''}`, 'good', true);
      this.fetch();
      return r;
    } catch (e) { g.ui.toast(e.message, 'warn'); return null; }
  }
  /* ---------------- combat hooks (DefenseManager.trySwing) */
  swingTargets(inFront, dmg, targets, opts = {}) {
    const mv = opts.move, hitCb = opts.onHit || (() => {}); // Part 21: server-decided moves
    if (!this.inEvent || !this.live || this.live.st !== 'active') return;
    const g = this.game;
    for (const a of this.ai.values()) if (!a.down && a.side !== this.mySide) { const d = inFront(a.pos, 3.2); if (d !== null) targets.push({ d, run: () => this.req('tw_hit_ai', { id: a.id, dmg: Math.round(dmg), move: mv }).then((r) => { a.hp = r.hp; a.hurtT = 0.3; hitCb([a.pos[0], a.pos[1], a.pos[2]], null, a.name, r.hp / 100); }).catch((e) => g.ui.toast(e.message, 'warn')) }); }
    if (this.ev.type === 'war') {
      const foes = new Set(this.ev.sides.filter((S) => S.key !== this.mySide).flatMap((S) => S.players.map((p) => p.id)));
      for (const rp of g.mp.remotes.values()) if (foes.has(rp.id) && !rp.gone) { const d = inFront(rp.pos, DEFENSE.pvp.hitReach); if (d !== null) targets.push({ d, run: () => this.req('tw_hit', { pid: rp.id, dmg: Math.round(dmg), move: mv }).then((r) => hitCb(rp.pos, r, rp.name, rp.hp != null ? rp.hp / 100 : null)).catch((e) => g.ui.toast(e.message, 'warn')) }); }
    }
  }
  /* ---------------- rendering inside the event world */
  _beacon() {
    const g = this.game, p = this.ev.point;
    if (this.beacon) return;
    const n = new Node(g.models.get('capturePoint', () => Models.capturePoint()), { pos: [p[0], g.world.heightAt(p[0], p[2]), p[2]] });
    g.world.root.add(n);
    this.beacon = n;
  }
  _clear() {
    for (const a of this.ai.values()) this._drop(a);
    this.ai.clear();
    if (this.beacon && this.beacon.parent) this.beacon.parent.remove(this.beacon);
    this.beacon = null;
  }
  _drop(a) {
    if (a.model) { if (a.model.root.parent) a.model.root.parent.remove(a.model.root); a.model.dispose(); a.model = null; }
    if (a.tag) { a.tag.remove(); a.tag = null; a._html = null; }
  }
  sideInfo(key) { return (this.ev && this.ev.sides.find((S) => S.key === key)) || {}; }
  update(dt) {
    const g = this.game;
    if (!this.inEvent || g.state !== 'game' || !g.world.root) { if (this.ai.size || this.beacon) this._clear(); return; }
    if (!this.beacon) this._beacon();
    if (this.beacon) { this.beacon.rot[1] += dt * 0.6; const own = this.live && this.live.on; this.beacon.tint = own && own.A && !own.B ? [0.7, 1.2, 0.8] : own && own.B && !own.A ? [1.25, 0.75, 0.7] : [1, 1, 1]; }
    const P = g.player;
    for (const a of this.ai.values()) {
      if (a.to) {
        const k = Math.min(1, dt * 5), dx = a.to[0] - a.pos[0], dz = a.to[1] - a.pos[2];
        a.speed = Math.hypot(dx, dz) * 5;
        if (Math.hypot(dx, dz) > 0.05) a.yaw = MathU.angleLerp(a.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        a.pos[0] += dx * k; a.pos[2] += dz * k; a.pos[1] = g.world.heightAt(a.pos[0], a.pos[2]);
      }
      const show = V3.dist2D(a.pos, P.pos) < 140;
      if (!show) { this._drop(a); continue; }
      const friend = a.side === this.mySide, S = this.sideInfo(a.side);
      if (!a.model) {
        const col = S.color ? parseInt(S.color.slice(1), 16) : 0x6a6a6a;
        a.model = new CharacterModel(g.renderer.gl, 'kai', 1, 'none', { shirt: col, trim: 0x222222, hat: friend ? 'headband' : 'bucket', col });
        g.world.root.add(a.model.root);
        a.tag = document.createElement('div'); a.tag.className = 'nametag ai ' + (friend ? 'ai-friend' : 'ai-foe');
        document.getElementById('scr-game').appendChild(a.tag);
      }
      const m = a.model;
      m.root.pos = [a.pos[0], a.pos[1] + (a.down ? 0.25 : 0), a.pos[2]];
      m.root.rot = [a.down ? -Math.PI / 2 : 0, a.yaw, 0];
      if (a.hurtT > 0) a.hurtT -= dt;
      if (!a.down && a.wind) { if (m.anim !== 'overhead') m.replay('overhead'); } else if (!a.down && a.hurtT > 0) { if (m.anim !== 'hit') m.replay('hit'); } else // Part 21
      m.play(a.down ? 'idle' : (a.speed || 0) > 0.4 ? 'run' : 'idle');
      m.setLod(CharacterModel.lodFor(V3.len(V3.sub(a.pos, g.camera.pos)))); m.expr = a.down ? 'tired' : null; // Part 20: detail by distance; knocked-out = tired face (non-graphic)
      m.update(dt, a.down ? 0 : a.speed || 0);
      const sp = V3.dist2D(a.pos, P.pos) < 35 && g.renderer.project([a.pos[0], a.pos[1] + 2.25, a.pos[2]]);
      if (sp) {
        a.tag.style.display = '';
        a.tag.style.transform = `translate(${sp[0]}px, ${sp[1]}px) translate(-50%, -100%)`;
        const html = `<b>${esc(a.name)}</b><small>AI · computer-controlled${a.down ? ' · down' : ''}</small><i class="tag-hp"><i style="width:${a.hp ?? 100}%"></i></i>`;
        if (a._html !== html) { a.tag.innerHTML = html; a._html = html; }
      } else a.tag.style.display = 'none';
    }
    this.ui && this.ui.hud();
  }
}

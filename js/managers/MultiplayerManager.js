/* =========================================================
   MultiplayerManager: in-game side of online play.
   - enters a server-owned shared world (room start / resume)
   - renders remote players (interpolated, name tags, bubbles)
   - sends local player state (10 Hz) for server validation
   - routes shared-world actions through the server: building,
     removing, upgrading, doors, moving furniture, shared
     storage and resource depletion are applied locally ONLY
     after the server confirms (or broadcasts) them
   - player-to-player interactions and item trades (escrowed)
   ========================================================= */
class RemoteContainer extends Container {
  constructor(mp, sid, slots, name) {
    super(slots.length, name || 'Shared Storage');
    this.remote = true; this.mp = mp; this.sid = sid; this.busy = false;
    this.restore(slots);
  }
  setSlots(slots) { this.size = slots.length; this.restore(slots); }
  // deposit a stack from a local container slot; local item removed only after server confirmation
  async put(fromC, index, qty) {
    const s = fromC.slots[index];
    if (!s || this.busy) return false;
    const n = Math.min(qty || s.qty, s.qty);
    this.busy = true;
    try {
      const r = await this.mp.net.request('storage_put', { id: this.sid, item: s.id, qty: n, dur: s.dur, fr: s.fr });
      if (fromC.slots[index] === s) { s.qty -= n; if (s.qty <= 0) fromC.slots[index] = null; }
      if (s === this.mp.game.inventory.equipped && !fromC.slots.includes(s)) this.mp.game.inventory.equipped = null;
      this.setSlots(r.slots);
      this.mp.game.inventory.changed();
      return true;
    } catch (e) { this.mp.game.ui.toast(e.message, 'warn'); return false; } finally { this.busy = false; }
  }
  async take(index, qty) {
    const s = this.slots[index];
    if (!s || this.busy) return false;
    const inv = this.mp.game.inventory;
    if (!inv.bag.canAdd({ [s.id]: qty || s.qty })) { this.mp.game.ui.toast('Inventory full', 'warn'); return false; }
    this.busy = true;
    try {
      const r = await this.mp.net.request('storage_take', { id: this.sid, index, qty: qty || s.qty });
      inv.bag.addStack(makeStack(r.taken[0], r.taken[1], r.taken[2] ?? undefined, r.taken[3]));
      this.setSlots(r.slots);
      inv.changed();
      inv.gained({ [r.taken[0]]: r.taken[1] });
      return true;
    } catch (e) { this.mp.game.ui.toast(e.message, 'warn'); return false; } finally { this.busy = false; }
  }
}

class MultiplayerManager {
  /* appearance of a remote player from the (server-validated) gear item ids */
  static lookOf(g) {
    const look = {};
    for (const k in g || {}) { const it = ITEMS[g[k]]; if (!it) continue; if (k === 'back') look.pack = it.tier || 2; else Object.assign(look, it.look || {}); }
    return look;
  }
  constructor(game) {
    this.game = game;
    this.net = game.net;
    this.inWorld = false;
    this.world = null;
    this.room = null;
    this.remotes = new Map();
    this.sendT = 0;
    this.offers = new Map();
    const n = this.net;
    n.on('room_start', (d) => this.enterWorld(d.room, d.world));
    n.on('ps', (d) => this.onState(d));
    n.on('player_left', (d) => this.onLeft(d));
    n.on('wop', (d) => this.onWorldOp(d));
    // Part 14: equipped cosmetics (validated by the server, sent only when they change) and emotes
    n.on('cos', (d) => this.onCos(d));
    n.on('emote', (d) => this.onEmote(d));
    n.on('farm_mode', (d) => { if (this.world) { this.world.farmMode = d.mode; this.game.ui.toast(`🌾 Farm rules changed: ${d.mode === 'private' ? 'private farms — only owners harvest & collect' : 'shared farms — everyone with build permission can harvest'}`, 'info'); if (this.game.ui.farm) this.game.ui.farm.refresh(); } });
    n.on('world_perm', (d) => { if (this.world) Object.assign(this.world, d); this.game.ui.social && this.game.ui.social.refresh('world'); this.game.ui.toast(d.canBuild ? '🔨 You can build in this world' : 'Your permissions changed', 'info'); });
    n.on('correct', (d) => { const p = this.game.player; if (p && this.inWorld) { p.pos = d.p.slice(); this.game.ui.toast('Position corrected by the server', 'warn'); } });
    n.on('chat', (d) => this.onChat(d));
    n.on('notice', (d) => this.game.ui.toast(d.text, 'info'));
    n.on('invite', (d) => this.game.ui.social && this.game.ui.social.showInvite(d));
    n.on('trade_offer', (d) => this.game.ui.social && this.game.ui.social.showTradeOffer(d));
    n.on('trade_result', (d) => this.onTradeResult(d));
    // Part 6: wildlife (host simulation), weather and world events from the server
    n.on('wl', (d) => this.inWorld && this.game.wildlife.onSnapshot(d));
    // Part 17: guards & raiders (host simulation), player raids
    n.on('df', (d) => this.inWorld && this.game.defense.onSnapshot(d));
    n.on('df_raider_hit', (d) => { const D = this.game.defense; if (!this.inWorld || !D.raid || !D.authority) return; const r = D.raid.raiders.find((x) => x.id === d.id); if (r) D.hitRaider(r, d.dmg, null, { heavy: !!d.heavy }); });
    n.on('raid', (d) => this.onRaid(d));
    n.on('raid_hurt', (d) => { if (this.inWorld && this.game.state === 'game') this.game.wildlife.hurtPlayer(d.dmg, d.src, null, d.arm, { srv: !!d.srv, from: d.from, blocked: d.blocked, broke: d.broke, heavy: d.heavy }); });
    n.on('raid_out', (d) => this.onRaidOut(d));
    n.on('raid_log', (d) => { this.raidInfo = this.raidInfo || {}; this.raidInfo.log = [d.entry, ...(this.raidInfo.log || [])]; if (this.game.ui.defense) this.game.ui.defense.refresh(); });
    n.on('wl_hit', (d) => { const W = this.game.wildlife, rp = this.remotes.get(d.from); if (this.inWorld && W.authority) W.damage(W.list.find((e) => e.id === d.id), d.dmg, d.from, d.fire, { heavy: !!d.heavy, from: rp ? rp.pos : null }); });
    n.on('wl_hurt', (d) => this.inWorld && this.game.wildlife.hurtPlayer(d.dmg, d.src, null, undefined, { from: Array.isArray(d.from) ? d.from : null })); // Part 21: block / dodge the creature that hit you
    n.on('wl_loot', (d) => this.inWorld && this.game.wildlife.reward(d.sp, d.pos));
    n.on('weather', (d) => { if (this.inWorld && this.game.state === 'game' && WEATHER_TYPES[d.type]) this.game.weather.applyServer(d); }); // Part 16: server weather, plan and season
    n.on('event', (d) => this.inWorld && this.game.events.onServer(d));
    n.on('event_claimed', (d) => this.inWorld && this.game.events.onClaimed(d));
    // a team mate discovered a place in this shared world: mark it on your map (no reward)
    n.on('shared_discovery', (d) => {
      const E = this.game.explore, g = this.game;
      if (!this.inWorld || !g.player || g.player.discovered.includes(d.loc)) return;
      if (!g.world.locations.some((l) => l.id === d.loc)) return;
      E.reveal(d.loc);
      g.ui.toast(`🧭 ${d.from} discovered ${d.name} — marked on your map`, 'info');
    });
    // Part 9: story discoveries are shared with everyone in the world (recorded server-side)
    n.on('story_shared', (d) => { if (this.inWorld && this.game.state === 'game') this.game.story.onShared(d); });
    n.on('group_update', (d) => { if (this.inWorld) this.game.story.missions.group = d; });
    n.on('room', (d) => { this.room = d; if (!d && this.inWorld) this.leaveWorld(true); });
  }
  get canBuild() { return !this.inWorld || (this.world && this.world.canBuild); }

  /* ---------------- shared world lifecycle ---------------- */
  async enterWorld(room, world) {
    if (!world) return;
    this.room = room; this.world = world;
    const personal = this.game.save._get('mpchar:' + world.id);
    this.inWorld = true;
    this.game.ui.toast(`Entering shared world: ${world.name}`, 'good', true);
    await this.game.spawnWorld(world.island, personal || null, { shared: world });
    this.game.defense.loadShared(world.guards || []); // Part 17: guard roster from the server
    if (this.pendingRaid) { this.game.defense.pvp = this.pendingRaid; this.pendingRaid = null; }
    // Part 16: the server's weather, plan and season, once this world is ready
    this.net.request('weather_get').then((d) => { if (d && this.inWorld && this.game.state === 'game' && WEATHER_TYPES[d.type]) this.game.weather.applyServer(d); }).catch(() => {});
    this.game.combat.resume(); // Part 21: a sparring match still running after a reconnect
  }
  /* structures from the server in BuildingManager's save format */
  localStructures() {
    return (this.world.structures || []).map((s) => ({ id: s.id, type: s.type, pos: s.pos, rot: s.rot, level: s.level, done: true, progress: 1, upper: s.upper, support: s.support, open: !!s.open, lit: s.lit ?? true, fuel: s.fuel ?? 300, farm: s.farm || undefined, upgrades: s.upgrades || 0, hpf: s.hpf ?? null, lock: s.lock || 0, liters: s.liters || 0, owner: s.owner || null, groundSnap: !!s.groundSnap }));
  }
  applyDepleted() { for (const id of this.world.depleted || []) { const n = this.game.resources.byId.get(id); if (n && n.qty > 0) { n.qty = 0; this.game.resources._deplete(n, true); } } }
  leaveWorld(silent) {
    if (!this.inWorld) return;
    this.game.saveGame();
    if (this.game.territory.ev) this.game.territory._forget(); // Part 18: event characters are temporary
    this.inWorld = false;
    for (const [id] of this.remotes) this._removeRemote(id);
    if (!silent && this.net.online) this.net.request('room_leave').catch(() => {});
    if (!silent) { this.net.room = null; this.net._emit('room'); }
    this.world = null; this.room = null;
    if (this.game.state === 'game') this.game.goLobby();
  }
  onResumed(r) {
    if (this.inWorld && r.world && r.room && r.room.status === 'in_game') { this.world = r.world; this.game.ui.toast('Reconnected — world state restored', 'good'); this.resyncWorld(); this.game.combat.resume(); this.game.combat._blockSent = null; }
    else if (this.inWorld && !r.room) { this.game.ui.toast('Your session ended while you were offline', 'warn'); this.leaveWorld(true); }
  }
  onConnectionLost() { if (this.inWorld) this.game.ui.toast('⚠ Connection lost — reconnecting… (building and storage are paused)', 'warn', true); }
  resyncWorld() {
    // rebuild structures to match the authoritative server copy
    const B = this.game.building;
    const keep = new Set(this.world.structures.map((s) => s.id));
    for (const s of B.structures.slice()) if (!keep.has(s.id)) { B._destroyNode(s); B.structures.splice(B.structures.indexOf(s), 1); B.byId.delete(s.id); }
    for (const s of this.localStructures()) { const ex = B.byId.get(s.id); if (!ex) B.create(s.type, s.pos, s.rot, s); else if (s.farm) { ex.farm = s.farm; ex._dirty = true; } }
    this.applyDepleted();
  }
  /* ---------------- remote players ---------------- */
  onState(d) {
    // ignore updates while the shared world is still loading
    if (!this.inWorld || this.game.state !== 'game' || !this.game.world.root) return;
    if (d.ai) { d.p = [d.p[0], this.game.world.groundAt(d.p[0], d.p[2], 60), d.p[2]]; d.ct = ''; } // AI tags: AI badge + name only (less clutter) // Parts 29–31: AI participants stand on the ground (the server has no terrain)
    let r = this.remotes.get(d.id);
    const prev = this.remotes.get(d.id), cosEq = (prev && prev.cos) || (this.cosCache && this.cosCache[d.id]) || null;
    const charKey = this._charKey(d.c, cosEq);
    if (!r) {
      const model = new CharacterModel(this.game.renderer.gl, d.c ? d.c.id : 'kai', d.c ? d.c.o : 0, d.c ? d.c.a : 'none', d.c ? this.remoteLook(d.c.g, cosEq, d.c.ap) : null);
      this.game.world.root.add(model.root);
      const tag = document.createElement('div');
      tag.className = 'nametag'; tag.setAttribute('translate', 'no');
      document.getElementById('scr-game').appendChild(tag);
      r = { id: d.id, model, tag, pos: d.p.slice(), target: d.p.slice(), yaw: d.r, charKey, last: performance.now(), cos: cosEq };
      this.remotes.set(d.id, r);
      if (!cosEq) this.fetchCos(d.id);
    } else if (r.charKey !== charKey && d.c) { r.model.build(d.c.id, d.c.o, d.c.a, this.remoteLook(d.c.g, r.cos, d.c.ap)); r.charKey = charKey; r.lastC = d.c; }
    r.lastC = d.c;
    if (d.v) this.game.vehicles.remoteDrive(d.id, d.v);
    r.driving = !!d.v;
    // Part 20: the face and body status other players see (validated by the server)
    r.expr = d.x ? Object.keys(EXPR_CODE).find((k) => EXPR_CODE[k] === d.x) || null : null;
    r.flags = typeof d.s === 'string' ? d.s : '';
    r.ly = Array.isArray(d.ly) ? d.ly : null;
    r.target = d.p; r.tyaw = d.r; r.anim = (d.v || d.rd) && !(typeof VEH_ANIMS !== 'undefined' && VEH_ANIMS.includes(d.a)) ? 'crouch' : d.a; r.rd = d.rd || null; r.name = d.n; r.last = performance.now(); if (r.gone) { r.gone = false; r.tag.classList.remove('away'); } // Part 22: driving / riding poses
    const skin = d.h && ITEMS[d.h] && r.cos && COSMETIC_BY_ID[r.cos['skin_' + ITEMS[d.h].toolType]], heldKey = d.h + (skin ? '_' + skin.id : '');
    if (r.held !== heldKey) { r.held = heldKey; r.model.setHeld(d.h && ITEMS[d.h] ? this.game.models.get('held_' + heldKey, () => (skin ? Models.reskin(Models[ITEMS[d.h].model](), skin.v.pal) : Models[ITEMS[d.h].model]())) : null); }
    // Part 21: health / stamina (shown in fights), guard / dodge state, clan tag and match side (set by the server)
    r.hp = typeof d.hp === 'number' ? d.hp : null; r.sp = typeof d.sp === 'number' ? d.sp : null;
    r.cbf = typeof d.cb === 'string' ? d.cb : ''; r.ct = d.ct || ''; r.mt = d.mt || null; r.mi = d.mi || null;
    r.ai = !!d.ai;
    r.pf = d.pf === 'm' ? 'm' : d.pf === 'p' ? 'p' : null; // two-platform builds: 📱 Android / 🖥 PC (from the server)
    r.tag.innerHTML = this._tagHtml(r);
    r.tag.classList.toggle('ai', r.ai);
  }
  /* name tag: [CLAN] name, match side colour (green = your side, red = the other side) and a health bar during fights */
  _tagHtml(r) {
    const g = this.game, CB = g.combat, M = CB && CB.match, me = g.net.me && g.net.me.id;
    const side = M && M.status !== 'over' && M.status !== 'invite' ? CB.sideOf(r.id) : null, mine = side && CB.sideOf(me);
    const fightHp = side ? Math.round(((M.hp[r.id] ?? COMBAT.spar.hp) / COMBAT.spar.hp) * 100) : (g.defense.pvp || g.territory.inEvent) && r.hp != null ? r.hp : null;
    const cls = side ? (side === mine ? 'ally' : 'foe') : '';
    const bar = fightHp != null && g.save.settings.targetBars !== false ? `<span class="tag-hp ${cls}"><i style="width:${Math.max(0, Math.min(100, fightHp))}%"></i></span>` : '';
    const st = (r.cbf || '').includes('b') ? ' 🛡' : '';
    return `${r.ai ? '<b class="tag-ai">AI</b> ' : ''}${!r.ai && r.pf ? `<span class="plat-badge" title="${r.pf === 'm' ? 'Android / mobile' : 'PC'}">${r.pf === 'm' ? '📱' : '🖥'}</span>` : ''}${r.ct ? `<b class="tag-clan">[${esc(r.ct)}]</b> ` : ''}<span class="${cls ? 'tag-' + cls : ''}">${esc(r.name || '')}${st}</span>${bar}${r.bubble ? `<span class="bubble">${esc(r.bubble)}</span>` : ''}`;
  }
  /* Part 14: remote player's appearance = worn gear + their server-validated cosmetics */
  remoteLook(gear, eq, ap) {
    const A = ap ? appearanceDecode(ap) : null; // Part 20: their own look (hair, eyes, brows, stubble, hidden clothing)
    return { ...(A && A.hideGear ? {} : MultiplayerManager.lookOf(gear)), c: eq ? this.game.cos.equip.resolve(eq) : {}, app: appearanceLook(A) };
  }
  _charKey(c, cos) { return (c ? c.id + c.o + c.a + JSON.stringify(c.g || {}) + (c.ap || '') : 'kai') + JSON.stringify(cos || {}); }
  fetchCos(id) {
    if (!this.net.online || (this._cosAsked = this._cosAsked || {})[id]) return;
    this._cosAsked[id] = true;
    this.net.request('cos_get', { ids: [id] }).then((res) => { for (const pid in res || {}) this.onCos({ id: pid, eq: res[pid] }); }).catch(() => { this._cosAsked[id] = false; });
  }
  onCos(d) {
    if (!d || !d.id) return;
    (this.cosCache = this.cosCache || {})[d.id] = d.eq || {};
    const r = this.remotes.get(d.id);
    if (!r) return;
    r.cos = d.eq || {};
    if (r.lastC) { r.model.build(r.lastC.id, r.lastC.o, r.lastC.a, this.remoteLook(r.lastC.g, r.cos, r.lastC.ap)); r.charKey = this._charKey(r.lastC, r.cos); }
    r.held = null; // re-pick the held mesh with the new tool skin
  }
  onEmote(d) { const r = this.remotes.get(d.id); if (r && EMOTES[d.e] && !r.driving) { const a = d.e === 'wave' ? 'wave' : 'e_' + d.e; r.anim = a; r.emoAnim = null; } }
  onLeft(d) {
    const r = this.remotes.get(d.id);
    if (!r) return;
    if (d.temporary) { r.gone = true; r.tag.classList.add('away'); return; }
    this._removeRemote(d.id);
  }
  _removeRemote(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    if (r.model.root.parent) r.model.root.parent.remove(r.model.root);
    r.model.dispose();
    r.tag.remove();
    this.remotes.delete(id);
  }
  update(dt) {
    if (!this.inWorld) return;
    const g = this.game, p = g.player;
    // send local state at 10 Hz
    this.sendT -= dt;
    if (this.sendT <= 0 && this.net.online && p) {
      this.sendT = 0.1;
      const ch = g.character || {};
      const st = { p: p.pos.map((v) => Math.round(v * 100) / 100), r: Math.round(p.yaw * 100) / 100, a: g.playerModel.anim, h: g.inventory.equippedTool ? g.inventory.equippedTool.id : '', c: { id: ch.id, o: ch.outfit, a: ch.accessory, g: g.inventory.gearIds(), ap: g.appearance.code() } };
      // Part 20: facial expression, body status (tired / cold / heavy load) and a bed position while lying down
      const pm = g.playerModel, F = p.flags || {};
      st.x = EXPR_CODE[pm.exprShown || pm.exprNow()] || 'n';
      st.hp = Math.round(p.health); st.sp = Math.round(p.stamina); // Part 21: shown to others during fights
      st.s = (F.t ? 't' : '') + (F.c ? 'c' : '') + (F.l ? 'l' : '');
      if (p.lying) { st.ly = p.lying.pos.map((v) => Math.round(v * 100) / 100); st.r = Math.round(p.lying.yaw * 100) / 100; }
      if (this._tp) { st.tp = true; this._tp = false; }
      if (g.vehicles.riding) st.rd = [g.vehicles.riding.v.id, g.vehicles.riding.seat]; // Part 22: passenger seat
      const dv = g.vehicles.driving;
      if (dv) st.v = { id: dv.id, p: dv.pos.map((x) => Math.round(x * 100) / 100), r: Math.round(dv.yaw * 100) / 100, s: Math.round(dv.speed * 10) / 10, a: [Math.round(dv.pitch * 100) / 100, Math.round(dv.roll * 100) / 100] };
      const key = JSON.stringify(st);
      const t = performance.now();
      // send on change, plus a 1 s heartbeat so others know we are still here
      if (key !== this._lastSent || t - (this._lastSendT || 0) > 1000) { this.net.send('state', st); this._lastSent = key; this._lastSendT = t; }
    }
    const nowT = performance.now();
    for (const r of this.remotes.values()) {
      const k = Math.min(1, dt * 10);
      r.pos = r.pos.map((v, i) => v + (r.target[i] - v) * k);
      r.yaw = MathU.angleLerp(r.yaw, r.tyaw || 0, k);
      const m = r.model;
      m.root.pos = r.pos.slice(); m.root.rot = [0, r.yaw, 0];
      // Part 22: drivers and passengers sit on their seat of the (interpolated) vehicle
      const VM = g.vehicles, rv = r.driving ? VM.list.find((x) => x.remoteDriver === r.id) : null, rs = !rv && r.rd ? VM.seatOf(r.id) : null;
      if (rv || rs) { const v = rv || rs.v, sp = rv ? (() => { const T = VM.type(v), s0 = T.seat, f = [Math.sin(v.yaw), Math.cos(v.yaw)], rr = [Math.cos(v.yaw), -Math.sin(v.yaw)]; return [v.pos[0] + rr[0] * s0[0] + f[0] * s0[2], v.pos[1] + s0[1], v.pos[2] + rr[1] * s0[0] + f[1] * s0[2]]; })() : VM.seatWorld(v, rs.seat); m.root.pos = [sp[0], sp[1] - 0.45, sp[2]]; m.root.rot = [-v.pitch, v.yaw, v.roll]; r.pos = sp.slice(); }
      if (r.anim === 'swim' || r.anim === 'dive') m.root.rot = [r.anim === 'dive' ? 1.25 : 1.05, r.yaw, 0]; // Parts 25/26: swimmers lie in the water
      if (r.anim === 'sleep' && r.ly) { m.root.pos = r.ly.slice(); m.root.rot = [-Math.PI / 2, r.yaw, 0]; } // Part 20: lying in a bed
      // Part 20: detail by distance, their face and body status
      const dCam = V3.len(V3.sub(r.pos, g.camera.pos || p.pos));
      m.setLod(CharacterModel.lodFor(dCam));
      m.expr = r.expr; m.talking = r.expr === 'talking';
      m.laden = (r.flags || '').includes('l'); m.cold = (r.flags || '').includes('c');
      const speed = Math.hypot(r.target[0] - r.pos[0], r.target[2] - r.pos[2]) * 10;
      // Part 14: emotes (e_*) play once; a finished emote is not restarted by a late state packet
      const emo = typeof r.anim === 'string' && r.anim.startsWith('e_') && EMOTES[r.anim.slice(2)];
      if (emo) { if (r.emoAnim !== r.anim) { r.emoAnim = r.anim; m.play(r.anim); } else if (m.anim !== r.anim) m.play('idle'); }
      else { r.emoAnim = null; if (!(m.emoting && r.anim === 'idle' && !(EMOTES[m.anim.slice(2)] || {}).loop)) m.play(SYNC_ANIMS.includes(r.anim) ? r.anim : 'idle'); }
      m.update(dt, speed);
      if (nowT - r.last > 8000 && !r.gone) { r.gone = true; r.tag.classList.add('away'); }
      // name tag
      const sp = g.renderer.project([r.pos[0], r.pos[1] + 2.25, r.pos[2]]);
      const d = V3.dist2D(r.pos, p.pos);
      if (sp && d < 60) { r.tag.style.display = ''; r.tag.style.transform = `translate(${sp[0]}px, ${sp[1]}px) translate(-50%, -100%)`; r.tag.style.opacity = d > 35 ? 0.5 : 1; }
      else r.tag.style.display = 'none';
      if (r.bubbleT && nowT > r.bubbleT) { r.bubble = null; r.bubbleT = 0; r.tag.innerHTML = this._tagHtml(r); }
    }
  }
  markTeleport() { this._tp = true; }
  /* ---------------- shared world operations ---------------- */
  onWorldOp(d) {
    if (!this.inWorld || !this.world) return;
    const B = this.game.building, R = this.game.resources;
    if (d.op === 'hp') { const s = B.byId.get(d.id); if (s) { const was = s.hp > 0; B.setHpFrac(s, d.hpf); if (was && s.hp <= 0) this.game.ui.alerts.push('breach', `💥 ${s.piece.name} was broken!`, 'danger', 6); } const ws = this.world.structures.find((x) => x.id === d.id); if (ws) ws.hpf = d.hpf; return; } // Part 17
    if (d.op === 'guards') { this.world.guards = d.guards; this.game.defense.loadShared(d.guards); return; }
    if (d.op === 'raid_cfg') { this.world.raids = d.raids; this.game.ui.toast(d.raids ? '⚔ Player raids are now ON in this world' : '🛡 Player raids are now OFF in this world', 'info'); if (this.game.ui.defense) this.game.ui.defense.refresh(); return; }
    if (d.op === 'marker_add' || d.op === 'marker_edit' || d.op === 'marker_del') { // Part 15: shared map markers
      const L = (this.world.markers = this.world.markers || []), i = L.findIndex((m) => m.id === (d.m ? d.m.id : d.id));
      if (d.op === 'marker_del') { if (i >= 0) L.splice(i, 1); } else if (i >= 0) L[i] = d.m; else L.push(d.m);
      if (d.op === 'marker_add' && d.by !== this.net.me.id) this.game.ui.toast(`📌 ${d.m.byName} shared a marker: ${d.m.label}`, 'info');
      if (this.game.ui.map) this.game.ui.map.dirty = true;
      return;
    }
    if (d.op === 'place') {
      const wi = this.world.structures.findIndex((s) => s.id === d.s.id);
      if (wi < 0) this.world.structures.push(d.s); else this.world.structures[wi] = d.s;
      if (d.s.ai && B.byId.has(d.s.id)) { const old = B.byId.get(d.s.id); B._destroyNode(old); B.structures.splice(B.structures.indexOf(old), 1); B.byId.delete(old.id); } // Parts 29–31: an AI base moved onto land
      if (!B.byId.has(d.s.id)) {
        const s = B.create(d.s.type, d.s.pos, d.s.rot, { id: d.s.id, level: d.s.level, support: d.s.support, upper: d.s.upper, done: !!d.s.ai, progress: d.s.ai ? 1 : 0, farm: d.s.farm, owner: d.s.owner || null, groundSnap: !!d.s.groundSnap });
        if (s && d.by !== this.net.me.id) s.remote = true;
      }
    } else if (d.op === 'remove') {
      this.world.structures = this.world.structures.filter((s) => s.id !== d.id);
      const s = B.byId.get(d.id);
      if (s) { B._destroyNode(s); B.structures.splice(B.structures.indexOf(s), 1); B.byId.delete(s.id); if (B.selected === s) B.selected = null; }
    } else if (d.op === 'update') {
      const i = this.world.structures.findIndex((s) => s.id === d.id);
      if (i >= 0) this.world.structures[i] = d.s;
      const s = B.byId.get(d.id);
      if (!s) return;
      if (d.kind === 'door') B.setDoor(s, d.s.open, false);
      else if (d.kind === 'upgrade') { s.level = d.s.level; s.maxHp = B.maxHp(s.piece, s.level); s.hp = s.maxHp; B._rebuildVisual(s); }
      else if (d.kind === 'repair') { s.hp = s.maxHp; B._applyProgress(s); }
      else if (d.kind === 'move') { B._clearPhysics(s); s.pos = d.s.pos; s.rot = d.s.rot; s.node.pos = s.pos.slice(); s.node.rot = [0, s.rot, 0]; B._buildPhysics(s); }
      else if (d.kind === 'state') { s.fuel = d.s.fuel; s.lit = d.s.lit; if (s.fx) s.fx.lit = s.lit; }
      else if (d.kind === 'paint') { s.paint = d.s.paint || null; B._applyProgress(s); }
      else if (d.kind === 'lock') s.lock = d.s.lock || 0; // Part 17
    } else if (d.op === 'storage_size') {
      // Part 8: a storage container was expanded by someone
      const ws = this.world.structures.find((x) => x.id === d.id); if (ws) ws.upgrades = d.upgrades;
      const s = B.byId.get(d.id); if (s) s.upgrades = d.upgrades;
      const ui = this.game.ui; if (ui.storage && ui.storage.remote && ui.storage.sid === d.id) { ui.storage.setSlots(d.slots); if (ui.openWindow === 'panel-inventory') ui.renderInventory(); }
    } else if (d.op === 'farm') {
      // Part 7: authoritative farm state from the server (actions by anyone + the server's growth ticks)
      for (const u of d.list || [{ id: d.id, farm: d.farm }]) {
        const ws = this.world.structures.find((x) => x.id === u.id);
        if (ws) ws.farm = u.farm;
        const s = B.byId.get(u.id);
        if (s) { s.farm = u.farm; s._dirty = true; }
      }
      if (d.events && d.events.length) this.game.farm.onEvents(d.events);
      if (this.game.ui.farm) this.game.ui.farm.refresh();
    } else if (d.op === 'storage') {
      const st = this.game.ui.storage;
      if (st && st.remote && st.sid === d.id) { st.setSlots(d.slots); if (this.game.ui.openWindow === 'panel-inventory') this.game.ui.renderInventory(); }
    } else if (d.op === 'vehicle') {
      this.world.vehicles = this.world.vehicles || {};
      this.world.vehicles[d.id] = d.st;
      if (d.by !== this.net.me.id) this.game.vehicles.applyRemote(d.id, d.st);
    } else if (d.op === 'driver') {
      if (d.pid !== this.net.me.id) { const v = this.game.vehicles.get(d.id); if (v) { v.remoteDriver = d.pid; this.game.vehicles._setColliders(v, false); } }
    } else if (d.op === 'vexit') {
      this.world.vehicles = this.world.vehicles || {};
      this.world.vehicles[d.id] = d.st;
      if (d.pid !== this.net.me.id) this.game.vehicles.remoteExit(d.id, d.st);
    } else if (d.op === 'vadd') { // Part 22: a deployed bicycle / canoe
      this.world.vehicles = this.world.vehicles || {};
      this.world.vehicles[d.id] = d.st;
      if (d.by !== this.net.me.id) this.game.vehicles.remoteAdd(d.id, d.st);
    } else if (d.op === 'vdel') {
      if (this.world.vehicles) delete this.world.vehicles[d.id];
      if (d.by !== this.net.me.id) this.game.vehicles.remoteRemove(d.id);
    } else if (d.op === 'riders') {
      this.game.vehicles.setRiders(d.id, d.seats);
    } else if (d.op === 'drum') {
      const s = this.game.building.byId.get(d.id);
      if (s) s.liters = d.liters;
      if (d.veh) { const v = this.game.vehicles.get(d.veh); if (v) v.st.fuel = d.fuel; if (this.world.vehicles && this.world.vehicles[d.veh]) this.world.vehicles[d.veh].fuel = d.fuel; }
    } else if (d.op === 'deplete') {
      if (!this.world.depleted.includes(d.id)) this.world.depleted.push(d.id);
      const n = R.byId.get(d.id);
      if (n && n.qty > 0) { n.qty = 0; R._deplete(n, true); }
    }
  }
  req(t, d) {
    if (!this.net.online) return Promise.reject(new Error('Offline — reconnecting to the server'));
    return this.net.request(t, d);
  }
  /* ---------------- Part 17: player raids ---------------- */
  async raidRefresh(targets) {
    try { this.raidInfo = await this.req('raid_status', { targets: !!targets }); if (this.raidInfo.active) this.game.defense.pvp = this.raidInfo.active; if (this.world) this.world.raids = this.raidInfo.raids; } catch (e) { /* offline */ }
    return this.raidInfo;
  }
  async raidDeclare(worldId) { const R = await this.req('raid_declare', { worldId }); this.game.defense.pvp = R; this.game.ui.toast(`⚔ Raid declared on ${R.defenderName} — it starts in ${DEFENSE.pvp.warnSecs} s. Press ENTER THE RAID in the Security window (Z).`, 'warn'); return R; }
  async raidJoin() {
    try {
      const r = await this.req('raid_join');
      if (this.inWorld) { this.game.saveGame(); this.inWorld = false; for (const [id] of this.remotes) this._removeRemote(id); this.world = null; }
      this.pendingRaid = r.raid;
      this.net.room = r.room;
      await this.enterWorld(r.room, r.world);
      this.game.ui.closeWindow && this.game.ui.closeWindow();
      this.game.ui.toast('⚔ You landed as a raider: break a wall, gate or door, then loot their storage (E). Z = raid status.', 'warn');
    } catch (e) { this.game.ui.toast(e.message, 'warn'); }
  }
  async raidLeave() { try { await this.req('raid_leave'); } catch (e) { this.game.ui.toast(e.message, 'warn'); } }
  onRaid(d) {
    const D = this.game.defense, prev = D.pvp;
    D.pvp = d;
    if (!prev || prev.id !== d.id) { this.game.audio.sfx('alert'); this.game.ui.alerts.push('pvp', d.role === 'attacker' ? `⚔ Raid on ${d.defenderName}: ${d.status}` : `⚔ RAID WARNING: ${d.attackerName} is raiding ${d.defenderName}! Defend the base.`, 'danger', 30); this.game.notify && this.game.notify('event', `⚔ Raid: ${d.attackerName} → ${d.defenderName}`); }
    else if (prev.status !== d.status) this.game.ui.alerts.push('pvp', d.status === 'active' ? '⚔ The raid has begun!' : d.status === 'ended' ? (d.result === 'success' ? `⚔ Raid over — ${d.attackerName} got through` : `🛡 Raid over — ${d.defenderName} held`) : `⚔ Raid: ${d.status}`, d.status === 'ended' ? 'info' : 'danger', 20);
    else if (!prev.breached && d.breached) this.game.ui.alerts.push('pvp', '💥 The defenses have been breached — storage can now be looted!', 'danger', 15);
    if (d.status === 'ended' && d.logId) this.raidClaim(d.logId, d);
    if (this.game.ui.defense) this.game.ui.defense.refresh();
  }
  async raidClaim(id, d) {
    const mine = (d.role === 'attacker' && d.result === 'success') || (d.role === 'defender' && d.result === 'failed');
    if (!mine) return;
    try {
      const r = await this.req('raid_claim', { id });
      if (r.xp) this.game.addXP(r.xp, 'combat', { cat: 'combat' });
      if (r.coins) this.game.currency.add('coins', r.coins, 'event', { note: 'Raid defended' });
      this.game.stats(d.role === 'attacker' ? 'raids_won' : 'raids_defended', 1);
      this.game.ui.toast(`⚔ Raid reward: +${r.xp} XP${r.coins ? ` · +${r.coins} coins` : ''}`, 'good');
    } catch (e) { /* already claimed or not eligible */ }
  }
  onRaidOut(d) {
    const D = this.game.defense;
    this.game.ui.toast(d.result === 'down' ? '⚔ You were defeated and pulled out of the raid' : d.result === 'left' ? '🏃 You left the raid with your loot' : '⚔ The raid is over', 'info');
    if (this.inWorld) this.leaveWorld(true);
    if (D.pvp) D.pvp = { ...D.pvp, status: 'ended' };
  }
  /* raider looting (server checks breach, distance, budget and the per-raid cap) */
  async raidLootOpen(s) {
    try { const r = await this.req('raid_loot_get', { sid: s.id }); this.game.ui.defense.openLoot(s, r); } catch (e) { this.game.ui.toast(e.message, 'warn'); }
  }
  async raidLootTake(s, item, qty) {
    const inv = this.game.inventory;
    if (!inv.canAdd({ [item]: qty })) { this.game.ui.toast('Your bag is full', 'warn'); return null; }
    try {
      const r = await this.req('raid_loot', { sid: s.id, item, qty });
      for (const t of r.taken) inv.addItems({ [t.id]: t.qty });
      if (r.taken.length) { this.game.stats('raid_loot', r.taken.reduce((a, t) => a + t.qty, 0)); this.game.audio.sfx('pickup'); }
      return r;
    } catch (e) { this.game.ui.toast(e.message, 'warn'); return null; }
  }
  async openStorage(s) {
    try {
      const r = await this.req('storage_get', { id: s.id });
      this.game.ui.toggleInventory(new RemoteContainer(this, s.id, r.slots, s.piece.name + ' (shared)'));
    } catch (e) { this.game.ui.toast(e.message, 'warn'); this.game.audio.sfx('error'); }
  }
  async openVehicleStorage(v) {
    try {
      const sid = 'veh:' + v.id;
      const r = await this.req('storage_get', { id: sid, vtype: v.st.type });
      const c = new RemoteContainer(this, sid, r.slots, VEHICLE_TYPES[v.st.type].name + ' storage (shared)');
      c.maxWeight = VEHICLE_TYPES[v.st.type].maxLoad; // Part 22: shown in the inventory; the server enforces it
      this.game.ui.toggleInventory(c);
    } catch (e) { this.game.ui.toast(e.message, 'warn'); this.game.audio.sfx('error'); }
  }
  /* ---------------- chat ---------------- */
  onChat(m) {
    this.game.ui.social && this.game.ui.social.addChat(m);
    const r = this.remotes.get(m.from);
    if (r && m.channel !== 'private' && !this.game.ui.social.isMuted(m.from)) { r.bubble = m.text.slice(0, 60); r.bubbleT = performance.now() + 5000; r.tag.innerHTML = `${esc(r.name)}<span class="bubble">${esc(r.bubble)}</span>`; }
  }
  /* ---------------- player interaction provider ---------------- */
  interactables(pos, facing, out) {
    if (!this.inWorld) return;
    for (const r of this.remotes.values()) {
      const dx = r.pos[0] - pos[0], dz = r.pos[2] - pos[2], d = Math.hypot(dx, dz);
      if (d > 3 || r.gone) continue;
      const dot = d > 0.3 ? (dx * facing[0] + dz * facing[2]) / d : 1;
      if (dot < 0.2) continue;
      out.push({ key: 'pl' + r.id, name: r.name || 'Player', detail: 'Survivor (online)', hint: '', pos: r.pos, score: d - dot - 0.5, actions: [
        { key: 'interact', label: 'View profile', run: () => { this.game.ui.social.openProfile(r.id); return {}; } },
        { key: 'alt', label: 'Offer a trade', run: () => { this.game.ui.social.openTradeOffer(r.id, r.name); return {}; } },
      ] });
    }
  }
  /* ---------------- trades (items escrowed until the receiver accepts) ---------------- */
  async offerTrade(to, items) {
    const inv = this.game.inventory;
    if (!inv.has(items)) return this.game.ui.toast('You do not have those items', 'warn');
    inv.consume(items); // escrow locally
    try {
      const r = await this.req('trade_offer', { to, items });
      this.offers.set(r.id, items);
      this.game.ui.toast('Trade offered — waiting for the other player', 'info');
      setTimeout(() => { if (this.offers.has(r.id)) { this.offers.delete(r.id); inv.addItems(items); this.game.ui.toast('Trade offer expired — items returned', 'info'); } }, 120000);
    } catch (e) { inv.addItems(items); this.game.ui.toast(e.message, 'warn'); }
  }
  onTradeResult(d) {
    const items = this.offers.get(d.id);
    if (!items) return;
    this.offers.delete(d.id);
    if (d.accepted) { if (this.game.ui.note) this.game.ui.note('trade', `${d.name} accepted your trade`); else this.game.ui.toast(`${d.name} accepted your trade`, 'good'); this.game.stats('player_trades', 1); }
    else { this.game.inventory.addItems(items); this.game.ui.toast(`${d.name} declined — items returned`, 'info'); }
  }
  async respondTrade(offer, accept) {
    try {
      const r = await this.req('trade_respond', { id: offer.id, accept });
      if (accept) {
        const res = this.game.inventory.addItems(r.items);
        if (!res.ok) for (const k in r.items) this.game.resources.addDrop(makeStack(k, r.items[k]), this.game.player.pos.slice());
        this.game.ui.feedback(r.items);
        this.game.ui.toast(`Received items from ${r.from}`, 'good');
      }
    } catch (e) { this.game.ui.toast(e.message, 'warn'); }
  }
}

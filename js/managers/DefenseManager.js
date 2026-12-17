/* =========================================================
   DefenseManager (Part 17): base security, guards and raids.
   Owned by GameManager as game.defense; saved with the world
   (single player) — shared worlds keep guards, structure damage,
   storage and raid records on the server.

   - Security status per base (bases come from ExplorationManager.bases()):
     walls / gates / doors / palisades / towers / alarms / guard posts,
     their health, broken pieces, guards, storage protection, a rating
   - Entry detection: alarm bells and watchtowers notice hostile
     creatures, raiders and enemy players entering the base
   - Guards: recruited at a guard post (capacity by post level), each
     with a name, look, health and post; modes: guard post / follow;
     they engage hostiles inside the base, return to their post, get
     knocked down (never killed) and recover at the post
   - AI raids (world event 'raid'): only against bases worth raiding
     (difficulty, day, size, stored goods), with a warning, raiders
     that break defenses in their way, loot storage by the shared loot
     rules (exact quantities move out of the storage; locks protect a
     share), fight guards and players, retreat when beaten; a beaten
     raider's loot goes back where it came from
   - Raid reports (history) for AI and player raids
   Player-versus-player raids are server-authoritative: see the
   'raid_*' requests in MultiplayerManager / server.js.
   ========================================================= */
const RAID_STATES = ['wait', 'approach', 'breach', 'loot', 'fight', 'retreat', 'down', 'gone'];
class DefenseManager {
  constructor(game) {
    this.game = game;
    this.s = this._blank();
    this.guards = [];   // live guard objects (sim + model)
    this.raid = null;   // live AI raid
    this.pvp = null;    // player raid state from the server
    this._detT = 0; this._seen = new Map();
    this.replicas = new Map();
  }
  _blank() { return { guards: [], history: [], seq: 1, lastRaidDay: 0, entries: 0 }; }
  get B() { return this.game.building; }
  get W() { return this.game.world; }
  get shared() { return this.game.mp && this.game.mp.inWorld; }
  get authority() { return this.game.wildlife.authority; } // the room host simulates guards and AI raiders
  /* ------------------------------------------------ save */
  serialize() {
    return { guards: this.shared ? [] : this.guards.map((g) => this._guardData(g)), history: this.s.history.slice(0, 40), seq: this.s.seq, lastRaidDay: this.s.lastRaidDay, entries: this.s.entries,
      raid: this.raid && !this.shared ? this._raidSave() : null };
  }
  restore(d) {
    this.clear();
    this.s = this._blank();
    if (d) {
      this.s.history = Array.isArray(d.history) ? d.history.slice(0, 40) : [];
      this.s.seq = d.seq | 0 || 1; this.s.lastRaidDay = d.lastRaidDay | 0; this.s.entries = d.entries | 0;
      if (!this.shared) for (const gd of d.guards || []) this._spawnGuard(gd);
      if (d.raid && !this.shared) this._raidLoad(d.raid);
    }
  }
  clear() {
    for (const g of this.guards) this._dropModel(g);
    if (this.raid) for (const r of this.raid.raiders) this._dropModel(r);
    for (const r of this.replicas.values()) this._dropModel(r);
    this.guards = []; this.raid = null; this.replicas.clear(); this._seen.clear();
  }
  /* ================================================ bases & security status */
  bases() {
    const out = this.game.explore.bases();
    for (const b of out) b.radius = Math.max(DEFENSE.baseRadius, Math.max(...b.structures.map((s) => V3.dist2D(s.pos, b.pos))) + 8);
    return out;
  }
  baseAt(pos) { return this.bases().find((b) => V3.dist2D(b.pos, pos) <= b.radius) || null; }
  homeBase() { return this.bases().find((b) => b.primary) || this.bases()[0] || null; }
  defenses(b) { return b ? b.structures.filter((s) => s.piece.defense) : []; }
  status(b) {
    if (!b) return null;
    const D = this.defenses(b), B = this.B, by = (role) => D.filter((s) => s.piece.defense === role);
    const hp = (L) => (L.length ? Math.round((L.reduce((a, s) => a + B.hpFrac(s), 0) / L.length) * 100) : 0);
    const walls = [...by('wall'), ...by('fence')], gates = [...by('gate'), ...by('door')], towers = by('tower'), alarms = by('alarm'), posts = by('post');
    const store = b.storage.filter((s) => s.storage), locked = store.filter((s) => s.lock > 0);
    const guards = this.guards.filter((g) => this._guardBase(g) === b);
    const broken = D.filter((s) => s.hp <= 0), weak = D.filter((s) => s.hp > 0 && B.hpFrac(s) < 0.5);
    // rating: perimeter strength, watch, guards, storage protection (0–100)
    const per = Math.min(40, walls.reduce((a, s) => a + B.hpFrac(s) * (s.piece.hp * BUILD_LEVELS[s.level - 1].hpMul) / 60, 0) + gates.reduce((a, s) => a + B.hpFrac(s) * 2, 0));
    const watch = Math.min(20, towers.reduce((a, s) => a + (s.hp > 0 ? 6 + 2 * s.level : 0), 0) + alarms.reduce((a, s) => a + (s.hp > 0 ? 4 + s.level : 0), 0));
    const grd = Math.min(25, guards.filter((g) => g.status === 'ok').length * 6);
    const lock = store.length ? Math.round((store.reduce((a, s) => a + Defense.protect(s.lock), 0) / store.length) * 15) : 0;
    const rating = Math.round(per + watch + grd + lock);
    const warn = [];
    if (!walls.length) warn.push('No walls or palisades: raiders can walk straight in');
    if (broken.length) warn.push(`${broken.length} defensive piece${broken.length > 1 ? 's are' : ' is'} broken — repair to close the gap`);
    if (weak.length) warn.push(`${weak.length} piece${weak.length > 1 ? 's' : ''} below half health`);
    if (!alarms.length && !towers.length) warn.push('No alarm bell or watchtower: intruders are only noticed when you see them');
    if (posts.length && !guards.length) warn.push('Your guard post has no guards — recruit some');
    if (store.length && !locked.length) warn.push('No storage is locked: raiders can take most of your supplies');
    return { rating, label: rating >= 70 ? 'Fortified' : rating >= 45 ? 'Defended' : rating >= 20 ? 'Exposed' : 'Unprotected', walls: walls.length, wallHp: hp(walls), gates: gates.length, gateHp: hp(gates), towers: towers.length, alarms: alarms.length, posts: posts.length,
      guardCap: posts.reduce((a, s) => a + (s.hp > 0 ? Defense.guardCap(s.level) : 0), 0), guards: guards.length, guardsReady: guards.filter((g) => g.status === 'ok').length,
      storage: store.length, locked: locked.length, broken: broken.length, weak: weak.length, warn, detect: this.detectRange(b), warnBonus: this.warnBonus(b) };
  }
  detectRange(b) { let r = 0; for (const s of this.defenses(b)) if (s.hp > 0) { if (s.piece.defense === 'tower') r = Math.max(r, Defense.towerRange(s.level)); if (s.piece.defense === 'alarm') r = Math.max(r, Defense.alarmRange(s.level)); } return r; }
  warnBonus(b) { let h = 0; for (const s of this.defenses(b)) if (s.piece.defense === 'tower' && s.hp > 0) h = Math.max(h, DEFENSE.towerWarn[s.level - 1]); return h; }
  /* repair every damaged piece of a base you can afford (existing repair costs and permissions) */
  repairAll(b) {
    let n = 0, skipped = 0;
    for (const s of this.defenses(b)) if (s.done && s.hp < s.maxHp) { const c = this.B.repairCost(s); if (c && this.game.inventory.has(c)) { if (this.B.repair(s)) n++; } else skipped++; }
    return { repaired: n, skipped };
  }
  /* ================================================ detection (alarm bells, watchtowers) */
  hostiles() {
    const g = this.game, out = [];
    for (const e of g.wildlife.list) if (e.state !== 'dead' && (e.S.type === 'predator' || e.S.type === 'enemy')) out.push({ key: 'w' + e.id, pos: e.pos, name: e.S.name, icon: e.S.icon, kind: 'creature', ref: e });
    if (this.raid) for (const r of this.raid.raiders) if (['approach', 'breach', 'loot', 'fight', 'retreat'].includes(r.state)) out.push({ key: 'r' + r.id, pos: r.pos, name: r.S.name, icon: r.S.icon, kind: 'raider', ref: r });
    for (const r of this.replicas.values()) if (r.kind === 'raider' && r.state !== 'down' && r.state !== 'gone') out.push({ key: 'r' + r.id, pos: r.pos, name: r.name, icon: '🏴', kind: 'raider', ref: r });
    if (this.pvp && this.pvp.status === 'active' && this.pvp.role === 'defender') for (const rp of g.mp.remotes.values()) if (this.pvp.attackers.includes(rp.id)) out.push({ key: 'p' + rp.id, pos: rp.pos, name: rp.name, icon: '⚔', kind: 'player', ref: rp });
    return out;
  }
  _detect(dt) {
    this._detT -= dt;
    if (this._detT > 0) return;
    this._detT = 0.5;
    const g = this.game, now = g.time, H = this.hostiles();
    if (!H.length) return;
    for (const b of this.bases()) {
      const range = this.detectRange(b);
      if (!range) continue;
      const alarm = this.defenses(b).find((s) => s.piece.defense === 'alarm' && s.hp > 0);
      for (const h of H) {
        const d = V3.dist2D(h.pos, b.pos);
        if (d > Math.max(range, b.radius)) continue;
        const inside = d <= b.radius;
        const last = this._seen.get(h.key);
        if (last && now - last < 45) continue;
        this._seen.set(h.key, now);
        if (inside) this.s.entries++;
        this.alertUntil = now + 20; this.alertPos = h.pos.slice(); this.alertBase = b;
        const where = this.game.ui.map ? this.game.ui.map.cardinal(h.pos) : '';
        g.ui.alerts.push('sec', `🔔 ${inside ? 'Intruder in your base' : 'Approaching your base'}: ${h.icon} ${h.name} — ${Math.round(V3.dist2D(h.pos, g.player.pos))} m ${where}`, h.kind === 'creature' ? 'warn' : 'danger', 8);
        g.notify && g.notify('base', `🔔 ${h.name} ${inside ? 'entered' : 'is approaching'} your base`);
        if (alarm) { g.audio.sfx('alert'); this.ringT = 2.5; this.ringStruct = alarm; }
        for (const gd of this.guards) if (gd.status === 'ok' && this._guardBase(gd) === b && !gd.target) gd.alerted = h.ref;
      }
    }
  }
  /* shared worlds: the guard roster comes from the server (the host simulates, everyone sees the same guards) */
  loadShared(list) {
    const keep = new Set();
    for (const d of list || []) {
      keep.add(d.id);
      const g = this.guards.find((x) => x.id === d.id);
      if (g) { g.name = d.name; g.mode = d.mode; g.post = d.post; if (!this.authority) { g.hp = d.hp; g.status = d.status; } }
      else { const post = this.B.byId.get(d.post); this._spawnGuard({ ...d, pos: post ? this._freeSpot(post.pos, 2.4) : this.game.player ? this.game.player.pos.slice() : [0, 0, 0], kills: 0, since: this.game.dayNight.day }); }
    }
    for (const g of this.guards.filter((x) => !keep.has(x.id))) { this._dropModel(g); this.guards.splice(this.guards.indexOf(g), 1); }
    if (this.game.ui.defense) this.game.ui.defense.refresh();
  }
  /* ================================================ guards */
  _guardData(g) { return { id: g.id, name: g.name, look: g.look, col: g.col, post: g.post, mode: g.mode, hp: Math.round(g.hp), status: g.status, downUntil: g.downUntil, kills: g.kills, since: g.since, pos: g.pos.map((v) => Math.round(v * 10) / 10) }; }
  posts() { return this.B.structures.filter((s) => s.done && s.piece.defense === 'post'); }
  postCap(post) { return post && post.hp > 0 ? Defense.guardCap(post.level) : 0; }
  guardsAt(postId) { return this.guards.filter((g) => g.post === postId); }
  canRecruit(post) {
    if (!post || !post.done) return 'Build a guard post first';
    if (post.hp <= 0) return 'The guard post is broken — repair it first';
    if (this.guardsAt(post.id).length >= this.postCap(post)) return `This post is full (${this.postCap(post)} guards at level ${post.level}) — upgrade it for more`;
    if (this.shared && !(this.game.mp.world && this.game.mp.world.canBuild)) return 'You need building permission in this world to recruit guards';
    if (this.game.currency.balance('coins') < DEFENSE.guard.cost.coins) return `Recruiting costs ${DEFENSE.guard.cost.coins} coins`;
    return null;
  }
  async recruit(post) {
    const err = this.canRecruit(post), g = this.game;
    if (err) { g.ui.toast(err, 'warn'); return { error: err }; }
    const used = new Set(this.guards.map((x) => x.name)), names = DEFENSE.guardNames.filter((n) => !used.has(n));
    const n = this.s.seq++, name = names.length ? names[(n * 7) % names.length] : 'Guard ' + n;
    const look = DEFENSE.guardLooks[n % DEFENSE.guardLooks.length], col = DEFENSE.guardColors[n % DEFENSE.guardColors.length];
    const data = { id: 'g' + Date.now().toString(36) + n, name, look, col, post: post.id, mode: 'post', hp: DEFENSE.guard.hp, status: 'ok', downUntil: 0, kills: 0, since: g.dayNight.day, pos: this._freeSpot(post.pos, 2.4) };
    if (this.shared) { try { const r = await g.mp.req('guard_recruit', { post: post.id, name, look, col }); data.id = r.id; } catch (e) { g.ui.toast(e.message, 'warn'); return { error: e.message }; } }
    if (!g.currency.spend('coins', DEFENSE.guard.cost.coins, 'guard', `Recruited ${name}`)) { g.ui.toast('Not enough coins', 'warn'); return { error: 'coins' }; }
    const gd = this._spawnGuard(data);
    g.stats('guards_recruited', 1);
    g.audio.sfx('craft');
    g.ui.toast(`🛡 ${name} joined your guard (${this.guardsAt(post.id).length}/${this.postCap(post)} at this post)`, 'good');
    return { ok: true, guard: gd };
  }
  _spawnGuard(d) {
    const g = { ...d, kind: 'guard', pos: (d.pos || [0, 0, 0]).slice(), yaw: 0, target: null, hitT: 0, model: null, maxHp: DEFENSE.guard.hp, state: 'idle', anim: 'idle' };
    g.hp = Math.max(0, Math.min(g.maxHp, d.hp ?? g.maxHp));
    if (!['post', 'follow'].includes(g.mode)) g.mode = 'post';
    if (!['ok', 'down'].includes(g.status)) g.status = 'ok';
    g.pos[1] = this.W.heightAt ? this.W.groundAt(g.pos[0], g.pos[2], g.pos[1] + 2) : g.pos[1];
    this.guards.push(g);
    return g;
  }
  guardPostOf(g) { return this.B.byId.get(g.post); }
  _guardBase(g) { const p = this.guardPostOf(g); return p ? this.bases().find((b) => b.structures.includes(p)) : null; }
  setMode(g, mode) { if (!['post', 'follow'].includes(mode)) return; g.mode = mode; g.target = null; this._syncGuard(g); this.game.ui.toast(mode === 'follow' ? `${g.name} follows you` : `${g.name} returns to the guard post`, 'info'); }
  assign(g, postId) {
    const p = this.B.byId.get(postId);
    if (!p || p.piece.defense !== 'post') return this.game.ui.toast('Choose a guard post', 'warn');
    if (p.id !== g.post && this.guardsAt(p.id).length >= this.postCap(p)) return this.game.ui.toast('That post is full', 'warn');
    g.post = p.id; g.mode = 'post'; this._syncGuard(g); this.game.ui.toast(`${g.name} assigned to the guard post at ${Math.round(p.pos[0])}, ${Math.round(p.pos[2])}`, 'info');
  }
  rename(g, name) { const n = String(name || '').replace(/[<>]/g, '').trim().slice(0, 16); if (n) { g.name = n; this._syncGuard(g); } }
  heal(g) {
    const inv = this.game.inventory, hunger = (id) => (((ITEMS[id].props || {}).eat || {}).hunger || 0), food = inv.bag.slots.find((s) => s && ITEMS[s.id].type === 'food' && hunger(s.id) > 0);
    if (g.status === 'down') return this.game.ui.toast(`${g.name} is recovering at the guard post`, 'warn');
    if (g.hp >= g.maxHp) return this.game.ui.toast(`${g.name} is not hurt`, 'info');
    if (!food) return this.game.ui.toast('You need some food to treat a guard', 'warn');
    inv.consume({ [food.id]: 1 });
    g.hp = Math.min(g.maxHp, g.hp + DEFENSE.guard.healFood + hunger(food.id));
    this._syncGuard(g);
    this.game.ui.toast(`🩹 ${g.name} treated with ${ITEMS[food.id].name} (${Math.round(g.hp)}/${g.maxHp})`, 'good');
  }
  async dismiss(g) {
    if (this.shared) { try { await this.game.mp.req('guard_update', { id: g.id, op: 'dismiss' }); } catch (e) { return this.game.ui.toast(e.message, 'warn'); } }
    this._dropModel(g); this.guards = this.guards.filter((x) => x !== g);
    this.game.ui.toast(`${g.name} has left your service`, 'info');
  }
  _syncGuard(g) { if (this.shared) this.game.mp.req('guard_update', { id: g.id, op: 'set', mode: g.mode, post: g.post, name: g.name, hp: Math.round(g.hp), status: g.status }).catch(() => {}); }
  /* hostile targets a guard may engage (inside its base, or near you when following) */
  _guardTargets(gd) {
    const b = this._guardBase(gd), P = this.game.player, out = [];
    const centre = gd.mode === 'follow' ? P.pos : b ? b.pos : gd.pos, R = gd.mode === 'follow' ? 16 : b ? b.radius + 6 : 20;
    const post = this.guardPostOf(gd), onTower = post && this.defenses(b).some((s) => s.piece.defense === 'tower' && s.hp > 0 && V3.dist2D(s.pos, post.pos) < 14);
    const sight = DEFENSE.guard.sight + (onTower ? 10 : 0);
    for (const h of this.hostiles()) { if (V3.dist2D(h.pos, centre) > R) continue; if (V3.dist2D(h.pos, gd.pos) > sight && h.ref !== gd.alerted) continue; out.push(h); }
    return out;
  }
  _updateGuards(dt) {
    const g = this.game, P = g.player, H = g.weather.hours();
    for (const gd of this.guards) {
      if (gd.status === 'down') {
        gd.state = 'down';
        if (H >= gd.downUntil) { gd.status = 'ok'; gd.hp = gd.maxHp * 0.6; const post = this.guardPostOf(gd); if (post) gd.pos = this._freeSpot(post.pos, 2.4); g.ui.alerts.push('gd_' + gd.id, `🛡 ${gd.name} has recovered and is back on duty`, 'good', 10); this._syncGuard(gd); }
        continue;
      }
      if (V3.dist2D(gd.pos, P.pos) > 160 && !this.raid) { gd.state = 'idle'; continue; } // far away and nothing happening: no simulation
      gd.hitT -= dt;
      // pick a target
      if (!gd.target || !this._alive(gd.target) || gd.targetT <= 0) { const T = this._guardTargets(gd); T.sort((a, b) => V3.dist2D(a.pos, gd.pos) - V3.dist2D(b.pos, gd.pos)); gd.target = T[0] ? T[0].ref : null; gd.targetT = 1.5; if (gd.target) gd.alerted = null; }
      gd.targetT -= dt;
      const post = this.guardPostOf(gd);
      if (gd.target) {
        const tp = gd.target.pos, d = V3.dist2D(tp, gd.pos);
        if (d > DEFENSE.guard.reach) { this._move(gd, tp, DEFENSE.guard.speed, dt); gd.state = 'chase'; }
        else { gd.state = 'fight'; gd.yaw = Math.atan2(tp[0] - gd.pos[0], tp[2] - gd.pos[2]); if (gd.hitT <= 0) { gd.hitT = 1.1; gd.swing = 0.4; this._guardHit(gd, gd.target); } }
      } else if (gd.mode === 'follow') {
        const d = V3.dist2D(P.pos, gd.pos);
        if (d > 3.2) { this._move(gd, P.pos, d > 8 ? DEFENSE.guard.speed * 1.3 : DEFENSE.guard.speed * 0.8, dt); gd.state = 'follow'; } else gd.state = 'idle';
        if (d > 60) { gd.pos = [P.pos[0] + 2, P.pos[1], P.pos[2] + 2]; }
      } else if (post) {
        const home = [post.pos[0] + 2.6 * Math.cos(this.guards.indexOf(gd) * 1.3), 0, post.pos[2] + 2.6 * Math.sin(this.guards.indexOf(gd) * 1.3)];
        if (V3.dist2D(home, gd.pos) > 1) { this._move(gd, home, DEFENSE.guard.speed * 0.7, dt); gd.state = 'return'; } else { gd.state = 'idle'; gd.yaw += dt * 0.1; }
      }
      // recover slowly at the post
      if (post && V3.dist2D(post.pos, gd.pos) < 4 && gd.hp < gd.maxHp && !gd.target) gd.hp = Math.min(gd.maxHp, gd.hp + dt * 1.5);
    }
  }
  _alive(t) { return t && (t.state ? !['dead', 'down', 'gone'].includes(t.state) : !t.gone) && (t.hp === undefined || t.hp > 0); }
  _guardHit(gd, t) {
    const g = this.game, dmg = DEFENSE.guard.dmg;
    this.game.audio.sfx('hit');
    if (t.kind === 'raider') { if (t.replica) g.mp.req('df_raider_hit', { id: t.id, dmg }).catch(() => {}); else this.hitRaider(t, dmg, gd); }
    else if (t.S && t.sp) { if (g.wildlife.authority) g.wildlife.damage(t, dmg, 'guard'); }
    else if (t.id && this.pvp) g.mp.req('raid_guard_hit', { pid: t.id, guard: gd.id, dmg }).catch(() => {});
  }
  hurtGuard(gd, dmg, by) {
    if (gd.status !== 'ok') return;
    gd.hp -= dmg; gd.hurtT = 0.25;
    if (gd.hp <= 0) {
      gd.hp = 0; gd.status = 'down'; gd.target = null; gd.downUntil = this.game.weather.hours() + DEFENSE.guard.recover;
      this.game.ui.alerts.push('gd_' + gd.id, `🛡 Guard ${gd.name} was knocked down by ${by} — they will recover at the post in about an hour`, 'danger', 12);
      if (this.raid) this.raid.guardsDown++;
      this.game.stats('guards_downed', 1);
      this._syncGuard(gd);
    }
  }
  /* simple steering movement with the same collision checks as wildlife */
  _move(e, tgt, speed, dt, onBlock) {
    const dx = tgt[0] - e.pos[0], dz = tgt[2] - e.pos[2], d = Math.hypot(dx, dz);
    if (d < 0.3) { e.speed = 0; return true; }
    let dir = [dx / d, dz / d];
    const step = Math.min(d, speed * dt), WL = this.game.wildlife;
    let nx = e.pos[0] + dir[0] * step, nz = e.pos[2] + dir[1] * step;
    if (WL._blocked(nx, nz, 0.4) || this.W.heightAt(nx, nz) < 0.1) {
      if (onBlock) { const s = this._blocker(nx, nz); if (s && onBlock(s)) { e.speed = 0; return false; } }
      let ok = false;
      for (const a of [0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
        const ca = Math.cos(a), sa = Math.sin(a), rd = [dir[0] * ca - dir[1] * sa, dir[0] * sa + dir[1] * ca];
        const tx = e.pos[0] + rd[0] * step, tz = e.pos[2] + rd[1] * step;
        if (!WL._blocked(tx, tz, 0.4) && this.W.heightAt(tx, tz) >= 0.1) { nx = tx; nz = tz; dir = rd; ok = true; break; }
      }
      if (!ok) { e.speed = 0; e.stuck = (e.stuck || 0) + dt; if (e.kind === 'guard' && e.stuck > 1.5) { e.pos = this._freeSpot(e.pos, 1.2); e.stuck = 0; } return false; }
    }
    e.stuck = 0;
    e.pos[0] = nx; e.pos[2] = nz; e.pos[1] = this.W.groundAt(nx, nz, e.pos[1] + 1.5);
    e.yaw = MathU.angleLerp(e.yaw || 0, Math.atan2(dir[0], dir[1]), Math.min(1, dt * 8));
    e.speed = step / Math.max(dt, 1e-3);
    return false;
  }
  /* a free (unblocked, on land) spot near a point — guards never start inside a building */
  _freeSpot(c, r) {
    const WL = this.game.wildlife;
    for (let k = 0; k < 24; k++) { const a = k * 0.9, d = r + (k >> 3) * 1.2, x = c[0] + Math.cos(a) * d, z = c[2] + Math.sin(a) * d; if (!WL._blocked(x, z, 0.45) && this.W.heightAt(x, z) > 0.1) return [x, this.W.groundAt(x, z, c[1] + 3), z]; }
    return [c[0] + r, c[1], c[2]];
  }
  /* the building piece whose collider blocks a point */
  _blocker(x, z) {
    for (const c of this.W.nearbyColliders(x, z, 1.4)) {
      const s = c.owner;
      if (!s || !s.done || !s.piece) continue;
      if (c.type === 'circle') { if (Math.hypot(c.x - x, c.z - z) < c.r + 0.5) return s; }
      else { const ca = Math.cos(c.rot), sa = Math.sin(c.rot), dx = x - c.x, dz = z - c.z; if (Math.abs(ca * dx - sa * dz) < c.hw + 0.5 && Math.abs(sa * dx + ca * dz) < c.hd + 0.5) return s; }
    }
    return null;
  }
  /* ================================================ AI raids */
  /* is a base worth raiding? (difficulty, day, size, goods in storage) */
  aiTarget() {
    const g = this.game, diff = (g.worldDiff && g.worldDiff.difficulty) || GAME_CFG.difficulty || 'normal', A = DEFENSE.ai;
    if (this.shared) { const b = this.homeBase(); return b ? { base: b, goods: 0 } : { error: 'No base' }; } // shared worlds: the server checks size and stored goods
    if (g.cfg('aiRaids') === false || g.cfg('aiRaids') === 0) return { error: 'AI raids are turned off' };
    if (g.dayNight.day < (A.minDay[diff] || 8)) return { error: `Raiders appear from day ${A.minDay[diff] || 8}` };
    const cand = this.bases().filter((b) => b.mine !== false && b.count >= A.minStructures).map((b) => ({ b, goods: b.storage.reduce((a, s) => a + Object.values(Defense.budget(s.storage.slots, s.lock).can).reduce((x, y) => x + y, 0), 0) })).filter((c) => c.goods >= A.minStored);
    if (!cand.length) return { error: 'No base is worth raiding yet' };
    cand.sort((a, b) => b.goods - a.goods);
    return { base: cand[0].b, goods: cand[0].goods };
  }
  /* a spot on land 60–80 m from the base, away from the sea where possible */
  _spawnPoint(b, rnd) {
    const W = this.W;
    for (let k = 0; k < 40; k++) {
      const a = rnd() * Math.PI * 2, d = 60 + rnd() * 20, x = b.pos[0] + Math.cos(a) * d, z = b.pos[2] + Math.sin(a) * d;
      const h = W.heightAt(x, z), half = W.terrain.size / 2 - 14;
      if (h > 0.6 && Math.abs(x) < half && Math.abs(z) < half && !this.game.wildlife._blocked(x, z, 0.8)) return [x, h, z];
    }
    return [b.pos[0] + 30, W.heightAt(b.pos[0] + 30, b.pos[2]), b.pos[2]];
  }
  startAIRaid(ev) {
    const g = this.game, T = this.aiTarget();
    if (T.error) return false;
    const b = T.base, rnd = MathU.rng((ev.seed % 100000) + 11), diff = (g.worldDiff && g.worldDiff.difficulty) || GAME_CFG.difficulty || 'normal', sz = DEFENSE.ai.size[diff] || [3, 4];
    const strength = g.cfg('raidStrength') || 1, n = Math.max(1, Math.round((sz[0] + Math.floor(rnd() * (sz[1] - sz[0] + 1))) * strength));
    const kinds = Object.keys(DEFENSE.raiders), spawn = this._spawnPoint(b, rnd);
    const warn = DEFENSE.ai.warnHours + this.warnBonus(b);
    this.raid = {
      id: ev.id, ev, baseId: b.id, basePos: b.pos.slice(), baseRadius: b.radius, spawn, startH: ev.start, arriveH: ev.start + warn, endH: ev.start + warn + DEFENSE.ai.maxHours, warned: warn,
      raiders: [], lost: {}, recovered: {}, budgets: {}, taken: {}, breaches: 0, damaged: new Set(), downs: 0, guardsDown: 0, playerDowns: 0, ended: false, n,
    };
    for (let i = 0; i < n; i++) { const k = i === 0 && n >= 3 ? 'brute' : kinds[Math.floor(rnd() * kinds.length)]; this.raid.raiders.push(this._newRaider(k, i, spawn, rnd)); }
    // snapshot what can be taken from each storage in this raid (locks protect a share; only resources / food / supplies)
    for (const s of b.storage) if (s.storage) this.raid.budgets[s.id] = Defense.budget(s.storage.slots, s.lock);
    this.raid.srvLeft = {};
    if (this.shared) g.mp.req('df_raid_info').then((res) => { if (this.raid) this.raid.srvLeft = res.left; }).catch(() => {});
    ev.data.text = `Raiders are coming for your base at ${Math.round(b.pos[0])}, ${Math.round(b.pos[2])} — ${n} of them`;
    ev.data.warnUntil = this.raid.arriveH;
    ev.end = Math.max(ev.end, this.raid.endH + 0.25); // the event lasts until the raiders give up
    g.ui.alerts.push('raid', `⚔ RAID WARNING: a band of ${n} raiders has been spotted — they will reach your base in about ${Math.max(1, Math.round((warn * g.dayMinutes()) / 24))} min. ${this.secTip(b)}`, 'danger', 40);
    g.notify && g.notify('raid', `⚔ Raid warning: ${n} raiders heading for your base`);
    g.audio.sfx('alert');
    g.stats('raids_faced', 1);
    return true;
  }
  secTip(b) { const S = this.status(b); return S.warn[0] ? `Tip: ${S.warn[0]}.` : 'Man the walls!'; }
  _newRaider(kind, i, spawn, rnd) {
    const S = DEFENSE.raiders[kind];
    return { id: 'r' + i, kind: 'raider', type: kind, S, hp: S.hp, maxHp: S.hp, pos: [spawn[0] + (rnd() - 0.5) * 6, spawn[1], spawn[2] + (rnd() - 0.5) * 6], yaw: 0, state: 'wait', carry: [], hitT: 0, target: null, model: null };
  }
  hitRaider(r, dmg, by, opts = {}) {
    if (!this.raid || !this._alive(r)) return;
    // Part 21: raiders guard against light hits they see coming (not while swinging); heavy hits break the guard and stagger
    let blocked = false;
    if (opts.from && !r.wind && !(r.stunT > 0) && !opts.heavy && combatInArc(r.pos, r.yaw || 0, opts.from, 99, COMBAT.block.arc) && Math.random() < this.game.combat.aiBlockChance()) { dmg *= 0.35; blocked = true; r.blockT = 0.5; }
    if (opts.heavy || (r.hitsT = (r.hitsT || []).filter((x) => performance.now() - x < 2500).concat(performance.now())).length >= COMBAT.stagger.poiseHits) { r.stunT = COMBAT.ai.stagger; r.wind = null; r.hitsT = []; }
    r.hp -= dmg; r.hurtT = 0.25;
    const res = { dmg, blocked, heavy: !!opts.heavy };
    if (by && (by.kind === 'guard' || by === 'player')) r.target = by === 'player' ? { kind: 'player', pos: this.game.player.pos, ref: this.game.player } : by;
    if (r.hp <= 0) this._raiderDown(r, by);
    return res;
  }
  _raiderDown(r, by) {
    const g = this.game, R = this.raid;
    r.hp = 0; r.state = 'down'; r.downT = 8;
    R.downs++;
    if (by && by.kind === 'guard') by.kills = (by.kills || 0) + 1;
    if (by === 'player') { g.stats('raiders_defeated', 1); g.addXP(40, 'combat', { cat: 'combat' }); }
    // the loot it carried goes back where it came from (never duplicated: it only moves back)
    this._returnCarry(r);
    g.ui.alerts.push('rk_' + r.id, `⚔ ${r.S.name} defeated${by && by.kind === 'guard' ? ` by ${by.name}` : ''}`, 'good', 3);
  }
  _returnCarry(r) {
    const g = this.game, R = this.raid;
    if (this.shared) { // the server puts back exactly what its ledger says this raider carried
      const carry = r.carry; r.carry = [];
      g.mp.req('df_return', { rid: r.id }).then((res) => { for (const id in res.back) { R.lost[id] -= res.back[id]; if (R.lost[id] <= 0) delete R.lost[id]; R.recovered[id] = (R.recovered[id] || 0) + res.back[id]; } }).catch(() => {});
      void carry;
      return;
    }
    for (const c of r.carry) {
      const s = this.B.byId.get(c.from);
      let left = c.qty;
      if (s && s.storage) { const before = s.storage.count(c.id); s.storage.add({ [c.id]: c.qty }); left = c.qty - (s.storage.count(c.id) - before); }
      if (left > 0) g.resources.addDrop(makeStack(c.id, left), [r.pos[0], r.pos[1] + 0.3, r.pos[2]]);
      R.lost[c.id] -= c.qty; if (R.lost[c.id] <= 0) delete R.lost[c.id];
      R.recovered[c.id] = (R.recovered[c.id] || 0) + c.qty;
    }
    r.carry = [];
    g.inventory.changed();
  }
  /* take up to `room` items from a storage, within this raid's budget — exact quantities leave the storage */
  _loot(r, s) {
    const R = this.raid;
    if (this.shared) { // the server's ledger decides what leaves the storage
      if (r.pending) return 0;
      r.pending = true;
      const room = r.S.carry - r.carry.reduce((a, c) => a + c.qty, 0);
      this.game.mp.req('df_loot', { sid: s.id, rid: r.id, room }).then((res) => {
        r.pending = false;
        for (const t of res.taken) { r.carry.push({ from: s.id, id: t.id, qty: t.qty }); R.lost[t.id] = (R.lost[t.id] || 0) + t.qty; }
        R.srvLeft[s.id] = res.left;
        if (res.taken.length) this.game.ui.alerts.push('loot_' + s.id, `📦 Raiders are looting your ${s.piece.name}!`, 'danger', 6);
      }).catch(() => { r.pending = false; R.srvLeft[s.id] = 0; });
      return 0;
    }
    const bud = R.budgets[s.id];
    if (!bud || !s.storage) return 0;
    let room = r.S.carry - r.carry.reduce((a, c) => a + c.qty, 0), took = 0;
    const tk = (R.taken[s.id] = R.taken[s.id] || {});
    for (const id in bud.can) {
      if (room <= 0) break;
      const left = bud.can[id] - (tk[id] || 0), have = s.storage.count(id), q = Math.min(left, have, room);
      if (q <= 0) continue;
      const got = s.storage.remove(id, q) === false ? 0 : q;
      if (!got) continue;
      tk[id] = (tk[id] || 0) + got; room -= got; took += got;
      r.carry.push({ from: s.id, id, qty: got });
      R.lost[id] = (R.lost[id] || 0) + got;
    }
    if (took) { this.game.inventory.changed(); this.game.ui.alerts.push('loot_' + s.id, `📦 Raiders are looting your ${s.piece.name}!`, 'danger', 6); }
    return took;
  }
  _storageLeft(s) { const R = this.raid; if (this.shared) return R.srvLeft[s.id] || 0; const bud = R.budgets[s.id]; if (!bud || !s.storage) return 0; const tk = R.taken[s.id] || {}; let n = 0; for (const id in bud.can) n += Math.min(bud.can[id] - (tk[id] || 0), s.storage.count(id)); return n; }
  _updateRaid(dt) {
    const g = this.game, R = this.raid, H = g.weather.hours(), P = g.player;
    if (!R || R.ended) return;
    if (H < R.arriveH) return; // warning period
    const base = this.bases().find((b) => b.structures.some((s) => s.id === R.baseId)) || { pos: R.basePos, radius: R.baseRadius, storage: [], structures: [] };
    const alive = R.raiders.filter((r) => this._alive(r));
    // the band retreats when beaten down or out of time
    const strength = alive.reduce((a, r) => a + r.hp, 0) / R.raiders.reduce((a, r) => a + r.maxHp, 0);
    const retreatAll = H >= R.endH || strength < DEFENSE.ai.retreatHp;
    for (const r of R.raiders) {
      if (r.state === 'wait') { r.state = 'approach'; if (!R.announced) { R.announced = true; g.ui.alerts.push('raid', '⚔ The raiders have arrived — defend your base!', 'danger', 20); g.audio.sfx('alert'); } }
      if (r.state === 'down') { r.downT -= dt; if (r.downT <= 0) r.state = 'gone'; continue; }
      if (r.state === 'gone') continue;
      r.hitT -= dt; r.swing = Math.max(0, (r.swing || 0) - dt);
      if (retreatAll && r.state !== 'retreat') r.state = 'retreat';
      // fight whoever is close (player or guard); the player is attacked only inside the raid
      const foes = [];
      if (!P.dead && !g.vehicles.driving) foes.push({ kind: 'player', pos: P.pos, ref: P });
      for (const gd of this.guards) if (gd.status === 'ok') foes.push({ kind: 'guard', pos: gd.pos, ref: gd });
      let foe = null, fd = r.state === 'retreat' ? 3 : 7;
      for (const f of foes) { const d = V3.dist2D(f.pos, r.pos); if (d < fd) { fd = d; foe = f; } }
      if (foe) {
        if (fd > 1.9) this._move(r, foe.pos, r.S.speed, dt);
        else if (r.stunT > 0) { r.stunT -= dt; r.speed = 0; } // Part 21: staggered
        else if (foe.kind === 'player' && r.wind) { r.wind.t -= dt; r.speed = 0; r.yaw = Math.atan2(foe.pos[0] - r.pos[0], foe.pos[2] - r.pos[2]); if (r.wind.t <= 0) { r.wind = null; r.swing = 0.4; if (fd < 2.6) g.wildlife.hurtPlayer(r.S.dmg, r.S.name, r); } } // the swing lands after its wind-up (block / dodge it)
        else { r.yaw = Math.atan2(foe.pos[0] - r.pos[0], foe.pos[2] - r.pos[2]); r.speed = 0; if (r.hitT <= 0 && foe.kind === 'player') { r.hitT = 1.3; r.wind = { t: g.combat.aiWindup('raider') }; } else if (r.hitT <= 0) { r.hitT = 1.3; r.swing = 0.4; if (foe.kind === 'player') g.wildlife.hurtPlayer(r.S.dmg, r.S.name, r); else this.hurtGuard(foe.ref, r.S.dmg, r.S.name); g.audio.sfx('swing'); } }
        r.fighting = true;
        continue;
      }
      r.fighting = false;
      if (r.state === 'retreat') {
        if (this._move(r, R.spawn, r.S.speed * 1.1, dt) || V3.dist2D(r.pos, R.spawn) < 3) { r.state = 'gone'; r.escaped = true; }
        continue;
      }
      // pick the nearest storage that still has something to take; otherwise head out
      const stores = base.storage.filter((s) => s.storage && this._storageLeft(s) > 0 && r.carry.reduce((a, c) => a + c.qty, 0) < r.S.carry);
      stores.sort((a, b) => V3.dist2D(a.pos, r.pos) - V3.dist2D(b.pos, r.pos));
      const goal = stores[0];
      if (!goal) { r.state = 'retreat'; continue; }
      if (V3.dist2D(goal.pos, r.pos) < 2.2) {
        r.state = 'loot'; r.speed = 0;
        if (r.hitT <= 0) { r.hitT = 1.5; r.swing = 0.4; this._loot(r, goal); if (r.carry.reduce((a, c) => a + c.qty, 0) >= r.S.carry) r.state = 'retreat'; }
        continue;
      }
      r.state = 'approach';
      // walk in; anything defensive in the way gets broken down
      this._move(r, goal.pos, r.S.speed, dt, (s) => {
        if (!s.piece.defense || s.hp <= 0) return false;
        r.state = 'breach'; r.yaw = Math.atan2(s.pos[0] - r.pos[0], s.pos[2] - r.pos[2]);
        if (r.hitT <= 0) { r.hitT = 1.2; r.swing = 0.4; this._hitStructure(s, r.S.structDmg); g.audio.sfx('hit'); }
        return true;
      });
      if ((r.stuck || 0) > 4) { r.stuck = 0; const a = Math.random() * 6.28; r.pos[0] += Math.cos(a) * 1.5; r.pos[2] += Math.sin(a) * 1.5; r.pos[1] = this.W.groundAt(r.pos[0], r.pos[2], r.pos[1] + 2); }
    }
    if (R.raiders.every((r) => r.state === 'gone' || r.state === 'down')) this.endAIRaid();
  }
  _hitStructure(s, dmg) {
    const R = this.raid;
    if (R) R.damaged.add(s.id);
    if (this.shared) { this.game.mp.req('df_hit', { id: s.id, dmg: Math.round(dmg) }).catch(() => {}); return; }
    const was = s.hp > 0;
    this.B.damage(s, dmg);
    if (was && s.hp <= 0 && R) { R.breaches++; this.game.ui.alerts.push('breach', `💥 Raiders broke through your ${s.piece.name}!`, 'danger', 8); }
  }
  endAIRaid(reason) {
    const g = this.game, R = this.raid;
    if (!R || R.ended) return;
    R.ended = true;
    // raiders who escaped keep what they carried: that loot is gone for good
    const escaped = R.raiders.filter((r) => r.escaped), lostItems = Object.values(R.lost).reduce((a, b) => a + b, 0);
    const prot = {};
    for (const sid in R.budgets) for (const id in R.budgets[sid].kept) prot[id] = (prot[id] || 0) + R.budgets[sid].kept[id];
    const result = R.downs === R.raiders.length ? 'defended' : lostItems > 0 ? 'raided' : 'repelled';
    const rep = {
      id: 'ai' + R.id, at: Date.now(), day: g.dayNight.day, time: g.dayNight.time, kind: 'ai', attacker: `Raider band (${R.raiders.length})`, defender: g.net && g.net.me ? g.net.me.name : 'You',
      island: this.W.def.id, result, lost: { ...R.lost }, protected: prot, recovered: { ...R.recovered }, breaches: R.breaches, damaged: R.damaged.size, attackersDown: R.downs, attackersEscaped: escaped.length,
      guardsDown: R.guardsDown, warning: Math.round(R.warned * 10) / 10, guards: this.guards.length, rating: this.status(this.bases().find((b) => b.id === R.baseId) || this.homeBase())?.rating ?? 0,
    };
    this.s.history.unshift(rep); this.s.history = this.s.history.slice(0, 40);
    this.s.lastRaidDay = g.dayNight.day;
    const msg = { defended: '🛡 Raid defeated — every raider was beaten and all goods are safe', repelled: '🛡 The raiders gave up and left empty-handed', raided: `⚔ The raiders escaped with ${lostItems} item${lostItems === 1 ? '' : 's'} — see the Security report` }[result];
    g.ui.alerts.push('raid', msg, result === 'raided' ? 'danger' : 'good', 20);
    if (result !== 'raided') { g.stats('raids_defended', 1); g.addXP(result === 'defended' ? 150 : 80, 'combat', { cat: 'combat' }); g.currency.add('coins', result === 'defended' ? 100 : 50, 'event', { note: 'Raid defended' }); }
    g.stats('raids_total', 1);
    for (const r of R.raiders) this._dropModel(r);
    this.raid = null;
    if (g.events.active && g.events.active.type === 'raid' && !reason) g.events.finish(g.events.active, 'done');
    if (this.shared && this.authority) g.mp.req('df_raid_end', { report: rep }).catch(() => {});
    if (g.ui.defense) g.ui.defense.refresh();
    return rep;
  }
  _raidSave() { const R = this.raid; return { ...R, ev: { id: R.ev.id, seed: R.ev.seed, start: R.ev.start }, damaged: [...R.damaged], raiders: R.raiders.map((r) => ({ id: r.id, type: r.type, hp: r.hp, pos: r.pos, state: r.state, carry: r.carry, escaped: r.escaped })) }; }
  _raidLoad(d) {
    const ev = this.game.events.active;
    if (!ev || ev.type !== 'raid') return;
    this.raid = { ...d, ev, damaged: new Set(d.damaged || []), raiders: (d.raiders || []).map((x) => ({ ...this._newRaider(x.type, 0, x.pos, Math.random), id: x.id, hp: x.hp, pos: x.pos, state: x.state, carry: x.carry || [], escaped: x.escaped })) };
  }
  /* ================================================ player swing (left click) on raiders / guards / enemy pieces */
  trySwing(dmg, opts = {}) {
    const g = this.game, P = g.player, f = P.facing, ext = Math.max(0, (opts.reach || 2.3) - 2.3); // Part 21: longer weapons (staff) reach further
    const inFront = (pos, reach) => { const dx = pos[0] - P.pos[0], dz = pos[2] - P.pos[2], d = Math.hypot(dx, dz); return d <= reach + ext && Math.abs(pos[1] - P.pos[1]) < 2.5 && (d < 0.5 || (dx * f[0] + dz * f[2]) / d > 0.35) ? d : null; };
    const hitCb = opts.onHit || (() => {}), mv = opts.move; // Part 21: the move (server-validated in PvP) and hit feedback
    // AI raiders
    const targets = [];
    if (this.raid) for (const r of this.raid.raiders) if (this._alive(r)) { const d = inFront(r.pos, 2.6); if (d !== null) targets.push({ d, run: () => { const res = this.hitRaider(r, dmg, 'player', { heavy: opts.heavy, from: P.pos }); hitCb(r.pos, res, r.S.name, Math.max(0, r.hp) / r.maxHp); } }); }
    for (const r of this.replicas.values()) if (r.kind === 'raider' && r.state !== 'down' && r.state !== 'gone') { const d = inFront(r.pos, 2.6); if (d !== null) targets.push({ d, run: () => { g.mp.req('df_raider_hit', { id: r.id, dmg: Math.round(dmg), player: true, move: mv, heavy: opts.heavy }).catch(() => {}); hitCb(r.pos, null, r.name || 'Raider', null); } }); }
    // player raid: enemy players and the defender's pieces (server checks everything)
    if (this.pvp && this.pvp.status === 'active') {
      const foes = this.pvp.role === 'attacker' ? this.pvp.defenders : this.pvp.attackers;
      for (const rp of g.mp.remotes.values()) if (foes.includes(rp.id) && !rp.gone) { const d = inFront(rp.pos, DEFENSE.pvp.hitReach); if (d !== null) targets.push({ d, run: () => g.mp.req('raid_hit_player', { pid: rp.id, dmg: Math.round(dmg), move: mv }).then((r) => { if (r && r.msg) g.ui.toast(r.msg, 'info'); hitCb(rp.pos, r, rp.name, rp.hp != null ? rp.hp / 100 : null); }).catch((e) => g.ui.toast(e.message, 'warn')) }); }
      if (this.pvp.role === 'attacker' && !targets.length) {
        let best = null, bd = 9;
        for (const s of this.B.structures) if (s.done && s.piece.defense && s.hp > 0) { const d = inFront(s.pos, 3.2); if (d !== null && d < bd) { bd = d; best = s; } }
        if (best) targets.push({ d: bd, run: () => g.mp.req('raid_hit', { id: best.id, dmg: Math.round(dmg * 1.5) }).catch((e) => g.ui.toast(e.message, 'warn')) });
      }
    }
    g.territory.swingTargets(inFront, dmg, targets, { move: mv, onHit: hitCb }); // Part 18
    if (!targets.length) g.npcLife.swingTargets(inFront, dmg, targets); // Part 19: swinging at a camp NPC does no harm, but they remember: AI participants and enemy clan players in a territory event
    if (!targets.length) return false;
    targets.sort((a, b) => a.d - b.d)[0].run();
    if (!opts.onHit) g.audio.sfx('hit'); // Part 21: the combat system plays its own hit / block sounds
    return true;
  }
  /* ================================================ per-frame */
  update(dt) {
    const g = this.game;
    if (g.state !== 'game' || !g.player) return;
    if (!this.shared || this.authority) { this._updateGuards(dt); this._updateRaid(dt); }
    this._detect(dt);
    this._render(dt);
    this._syncOut(dt);
    if (this.ringT > 0) this.ringT -= dt;
  }
  /* the host shares guard and raider positions with the room (2×/s) */
  _syncOut(dt) {
    if (!this.shared || !this.authority) return;
    this._syncT = (this._syncT || 0) - dt;
    if (this._syncT > 0) return;
    this._syncT = 0.5;
    const r2 = (v) => Math.round(v * 10) / 10, l = [];
    for (const gd of this.guards) l.push(['g', gd.id, r2(gd.pos[0]), r2(gd.pos[1]), r2(gd.pos[2]), Math.round(gd.yaw * 100) / 100, gd.status === 'down' ? 'down' : gd.state, Math.round((gd.hp / gd.maxHp) * 100), gd.name]);
    if (this.raid) for (const r of this.raid.raiders) l.push(['r', r.id, r2(r.pos[0]), r2(r.pos[1]), r2(r.pos[2]), Math.round(r.yaw * 100) / 100, r.state, Math.round((r.hp / r.maxHp) * 100), r.S.name, r.type]);
    if (l.length || this._sentAny) { this.game.net.send('df', { l }); this._sentAny = l.length > 0; }
  }
  /* guests: draw what the host simulates */
  onSnapshot(d) {
    if (this.authority) return;
    const seen = new Set();
    for (const [k, id, x, y, z, yaw, state, hpPct, name, type] of d.l || []) {
      const key = k + id; seen.add(key);
      let r = this.replicas.get(key);
      if (!r) {
        const look = k === 'g' ? (this.guards.find((gd) => gd.id === id) || {}).look || DEFENSE.guardLooks[0] : (DEFENSE.raiders[type] || DEFENSE.raiders.scavenger).look;
        r = { id, kind: k === 'g' ? 'guard' : 'raider', replica: true, pos: [x, y, z], yaw, state, hpPct, name, look, col: k === 'g' ? (this.guards.find((gd) => gd.id === id) || {}).col : null, type };
        this.replicas.set(key, r);
      }
      r.to = [x, y, z]; r.yawTo = yaw; r.state = state; r.hpPct = hpPct; r.name = name;
    }
    for (const [key, r] of this.replicas) if (!seen.has(key)) { this._dropModel(r); this.replicas.delete(key); }
  }
  /* ================================================ rendering (models only near the player) */
  _render(dt) {
    const g = this.game, P = g.player, list = this.shared && !this.authority ? [] : [...this.guards, ...(this.raid ? this.raid.raiders : [])];
    if (this.shared && !this.authority) for (const gd of this.guards) this._dropModel(gd);
    if (!this.authority && this.shared) for (const r of this.replicas.values()) { if (r.to) { r.pos[0] += (r.to[0] - r.pos[0]) * Math.min(1, dt * 6); r.pos[1] += (r.to[1] - r.pos[1]) * Math.min(1, dt * 6); r.pos[2] += (r.to[2] - r.pos[2]) * Math.min(1, dt * 6); r.yaw = MathU.angleLerp(r.yaw, r.yawTo, Math.min(1, dt * 6)); r.speed = r.to ? Math.hypot(r.to[0] - r.pos[0], r.to[2] - r.pos[2]) * 3 : 0; } list.push(r); }
    for (const e of list) {
      const show = (e.kind === 'guard' && !e.replica ? true : e.state !== 'wait' && e.state !== 'gone') && V3.dist2D(e.pos, P.pos) < 140;
      if (!show) { this._dropModel(e); continue; }
      if (!e.model) {
        const L = e.kind === 'guard' ? [e.look[0], e.look[1] || 0, 'none', { shirt: e.col || 0x2f5d8a, trim: 0xd8c070, hat: 'beanie', col: e.col || 0x2f5d8a }] : (e.S ? e.S.look : (DEFENSE.raiders[e.type] || DEFENSE.raiders.scavenger).look);
        e.model = new CharacterModel(g.renderer.gl, L[0], L[1], L[2], L[3]);
        this.W.root.add(e.model.root);
        e.tag = document.createElement('div'); e.tag.className = 'nametag ' + (e.kind === 'guard' ? 'guard' : 'raider');
        document.getElementById('scr-game').appendChild(e.tag);
      }
      const down = e.state === 'down' || e.status === 'down';
      const m = e.model;
      m.root.pos = [e.pos[0], e.pos[1] + (down ? 0.25 : 0), e.pos[2]];
      m.root.rot = [down ? -Math.PI / 2 : 0, e.yaw || 0, 0];
      if (e.blockT > 0) e.blockT -= dt;
      // Part 21: telegraphed swing (wind-up), staggered, guarding
      const ca = down ? null : e.stunT > 0 ? 'stagger' : e.wind ? 'overhead' : e.blockT > 0 ? 'block' : null;
      if (ca) { if (m.anim !== ca) m.replay(ca); } else
      m.play(down ? 'idle' : e.swing > 0 || ['fight', 'breach', 'loot'].includes(e.state) && (e.hitT || 0) > 0.9 ? 'gather' : (e.speed || 0) > 0.3 ? ((e.speed || 0) > 3 ? 'run' : 'walk') : 'idle');
      m.setLod(CharacterModel.lodFor(V3.len(V3.sub(e.pos, g.camera.pos)))); m.expr = down ? 'tired' : null; // Part 20
      m.update(dt, down ? 0 : e.speed || 0);
      if (e.hurtT > 0) e.hurtT -= dt;
      const sp = V3.dist2D(e.pos, P.pos) < 30 && g.renderer.project([e.pos[0], e.pos[1] + 2.25, e.pos[2]]);
      if (sp) {
        const hp = e.hpPct ?? Math.round((e.hp / e.maxHp) * 100);
        e.tag.style.display = '';
        e.tag.style.transform = `translate(${sp[0]}px, ${sp[1]}px) translate(-50%, -100%)`;
        const nm = e.kind === 'guard' ? `🛡 ${e.name}` : `${e.S ? e.S.icon : '🏴'} ${e.S ? e.S.name : e.name}`;
        const html = `<b>${esc(nm)}</b><small>${down ? (e.kind === 'guard' ? 'recovering' : 'defeated') : e.state}</small><i class="tag-hp"><i style="width:${hp}%"></i></i>`;
        if (e._tagHtml !== html) { e.tag.innerHTML = html; e._tagHtml = html; }
      } else e.tag.style.display = 'none';
    }
    if (this.ringT > 0 && this.ringStruct && this.ringStruct.node) this.ringStruct.node.rot = [Math.sin(g.time * 18) * 0.04, this.ringStruct.rot, 0];
  }
  _dropModel(e) {
    if (e.model) { if (e.model.root.parent) e.model.root.parent.remove(e.model.root); e.model.dispose(); e.model = null; }
    if (e.tag) { e.tag.remove(); e.tag = null; e._tagHtml = null; }
  }
}

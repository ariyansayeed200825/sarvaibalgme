/* =========================================================
   WildlifeManager (Part 6): animals, predators and enemies.
   - habitats per island (map locations), biome detection
   - spawning by island, biome, habitat, time of day, weather,
     population caps and player proximity (never in view
     close by), despawning far away, node pooling
   - prey AI: idle, wander, eat, drink, sleep, alert, flee,
     investigate (curious species), hide (turtles), return;
     herd alarms and fleeing from predators
   - predator AI: territory, awareness, warning, chase, attack
     with cooldown, retreat (fear of fire / low health), packs
   - enemy AI: patrol, investigate noise, alert, chase, search,
     return, leash to post, respawn timers
   - player interaction: melee with the equipped tool, hunting
     loot, protected species, observing (V) for the journal
   - LOD: AI and animation tick rates fall with distance
   - multiplayer: the room host simulates; others render the
     host's snapshots; hits/damage go through the server
   ========================================================= */
const W_STATES = ['idle', 'wander', 'eat', 'drink', 'sleep', 'alert', 'flee', 'investigate', 'return', 'hide', 'patrol', 'chase', 'attack', 'retreat', 'search', 'dead'];

class WildlifeManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.pool = {};
    this.geo = {};
    this.seq = 0;
    this.habitats = [];
    this.posts = [];
    this.s = { journal: {}, pop: {}, enemies: {} };
    this.observe = null;
  }
  restore(d) { this.s = { journal: {}, pop: {}, enemies: {}, ...(d ? JSON.parse(JSON.stringify(d)) : {}) }; }
  serialize() { return JSON.parse(JSON.stringify(this.s)); }
  get W() { return this.game.world; }
  get island() { return this.W.def.id; }
  get level() { return THREAT_LEVEL[this.island] || THREAT_LEVEL.desert; }
  get authority() { const g = this.game; return !g.mp.inWorld || !!(g.net.room && g.net.me && g.net.room.host === g.net.me.id); }
  hours() { return this.game.weather.hours(); }

  /* ------------------------------------------------ biomes & habitats */
  biomeAt(x, z) {
    const T = this.W.terrain, h = T.heightAt(x, z);
    if (h < -0.6) return h > -7 ? 'water' : 'deep';
    if (h < 1.6) return 'beach';
    for (const l of this.W.locations) if ((l.type === 'temple' || l.type === 'ruins' || l.type === 'landmark') && V3.dist2D(l.pos, [x, 0, z]) < 22) return 'ruins';
    if (h > 9 || T.normalAt(x, z)[1] < 0.86) return 'hills';
    let trees = 0;
    for (const n of this.game.resources.near(x, z)) if (n.type === 'tree' && Math.hypot(n.pos[0] - x, n.pos[2] - z) < 10) trees++;
    return trees >= 3 ? 'forest' : 'grass';
  }
  build() {
    const g = this.game, W = this.W, T = W.terrain, isl = this.island;
    this.despawn();
    this.habitats = [];
    const rng = MathU.rng(W.def.seed * 131 + 9);
    const list = HABITATS[isl] || [];
    list.forEach((h, i) => {
      let best = null;
      // strict spacing first; relax it if the island is crowded so every habitat exists
      for (const relax of [1, 0.6, 0.35]) {
        for (let k = 0; k < 1200 && !best; k++) {
          const x = (rng() - 0.5) * T.size * 0.8, z = (rng() - 0.5) * T.size * 0.8;
          if (T.heightAt(x, z) < 0.3 || this.biomeAt(x, z) !== h.biome) continue;
          if (V3.dist2D([x, 0, z], W.spawn) < (h.danger ? 70 : 45) * Math.max(relax, 0.7)) continue;
          if (W.locations.some((l) => V3.dist2D(l.pos, [x, 0, z]) < (h.danger ? 45 : 25) * relax)) continue;
          best = [x, T.heightAt(x, z), z];
        }
        if (best) break;
      }
      if (!best) return;
      const id = (h.danger ? 'den_' : 'hab_') + i;
      const loc = { id, name: h.name, pos: best, radius: 16, type: h.danger ? 'den' : 'habitat', sp: h.sp, danger: !!h.danger, def: { reward: { xp: h.danger ? 60 : 40 } } };
      W.locations.push(loc);
      this.habitats.push(loc);
    });
    // enemy posts
    this.posts = [];
    for (const sp in SPECIES) {
      const S = SPECIES[sp];
      if (S.type !== 'enemy' || !S.islands[isl]) continue;
      const anchors = W.locations.filter((l) => (S.post === 'ruins' ? l.type === 'temple' || l.type === 'ruins' : S.post === 'beach' ? l.type === 'beach' || l.type === 'cove' : l.type === 'landmark'));
      anchors.forEach((l, i) => { if (i < 2) this.posts.push({ id: isl + ':' + sp + ':' + i, sp, pos: l.pos.slice(), loc: l.id }); });
    }
    this._spawnT = 0;
    const A = g.audio;
    A.howls = ['desert', 'mountain', 'snow'].includes(isl); A.owls = isl === 'forgotten'; A.forest = isl === 'jungle';
  }
  despawn() {
    for (const e of this.list) this._free(e);
    this.list = [];
    this.observe = null;
  }

  /* ------------------------------------------------ models & pooling */
  _colKey(S) { return this.island === 'snow' && S.snowCol ? S.snowCol : S.model.col; }
  _make(sp) {
    const S = SPECIES[sp], col = this._colKey(S), key = sp + '_' + col;
    const pool = this.pool[key];
    if (pool && pool.length) { const r = pool.pop(); r.root.visible = true; return r; }
    const geo = this.geo[key] || (this.geo[key] = Creature.build(S, col));
    const M = this.game.models, L = geo.layout;
    const mesh = (part) => M.get('cr_' + key + '_' + part, () => geo.parts[part]);
    const root = new Node();
    const glow = S.glow || (S.rare ? [0.15, 0.15, 0.1] : null);
    const opt = (o = {}) => (glow ? { ...o, emissive: glow } : o);
    const body = root.add(new Node(mesh('body'), opt()));
    const r = { key, root, body, legs: [], wings: [], arms: [], layout: L };
    if (geo.parts.head) r.head = body.add(new Node(mesh('head'), opt({ pos: L.head })));
    if (geo.parts.tail) r.tail = body.add(new Node(mesh('tail'), opt({ pos: L.tail })));
    if (geo.parts.leg) for (const p of L.legs || []) r.legs.push(body.add(new Node(mesh('leg'), opt({ pos: p.slice(0, 3), rot: [0, p[3] || 0, 0] }))));
    if (geo.parts.wing) (L.wings || []).forEach((p, i) => r.wings.push(body.add(new Node(mesh('wing'), opt({ pos: p, rot: [0, i ? Math.PI : 0, 0] })))));
    if (geo.parts.arm) for (const p of L.arms || []) r.arms.push(body.add(new Node(mesh('arm'), opt({ pos: p }))));
    return r;
  }
  _free(e) {
    if (!e.r) return;
    if (e.r.root.parent) e.r.root.parent.remove(e.r.root);
    (this.pool[e.r.key] = this.pool[e.r.key] || []).push(e.r);
    e.r = null;
    if (e.tag) { e.tag.remove(); e.tag = null; }
  }

  /* ------------------------------------------------ spawning */
  _validGround(S, x, z) {
    const T = this.W.terrain, h = T.heightAt(x, z), half = T.size / 2 - 12;
    if (Math.abs(x) > half || Math.abs(z) > half) return false;
    if (S.swims) return h < -0.7 && h > -8;
    if (h < 0.15) return false;
    if (!S.flies && T.normalAt(x, z)[1] < (S.biomes.includes('hills') ? 0.55 : 0.7)) return false;
    return true;
  }
  _blocked(x, z, r = 0.5) {
    for (const c of this.W.nearbyColliders(x, z, r + 1)) {
      if (c.type === 'circle') { if (Math.hypot(c.x - x, c.z - z) < c.r + r) return true; }
      else { const ca = Math.cos(c.rot), sa = Math.sin(c.rot), dx = x - c.x, dz = z - c.z; if (Math.abs(ca * dx - sa * dz) < c.hw + r && Math.abs(sa * dx + ca * dz) < c.hd + r) return true; }
    }
    return false;
  }
  _awake(S) { const n = this.game.renderer.env.night || 0; return S.active === 'any' || (S.active === 'day' ? n < 0.55 : n > 0.45); }
  _spawnPoint(S, near, spread, playerPos, camFwd) {
    for (let k = 0; k < 40; k++) {
      let x, z;
      if (near) { const a = Math.random() * 6.28, r = Math.random() * spread; x = near[0] + Math.cos(a) * r; z = near[2] + Math.sin(a) * r; }
      else { const a = Math.random() * 6.28, r = 50 + Math.random() * 80; x = playerPos[0] + Math.cos(a) * r; z = playerPos[2] + Math.sin(a) * r; }
      if (!this._validGround(S, x, z) || this._blocked(x, z, 0.8)) continue;
      const dx = x - playerPos[0], dz = z - playerPos[2], d = Math.hypot(dx, dz);
      if (d < 40) continue;
      // never pop into existence in front of the player
      if (d < 85 && (dx * camFwd[0] + dz * camFwd[2]) / d > 0.3) continue;
      if (!near && !S.biomes.includes(this.biomeAt(x, z))) continue;
      if (S.type !== 'prey') {
        if (this.W.locations.some((l) => l.type === 'npccamp' && V3.dist2D(l.pos, [x, 0, z]) < 50)) continue;
        if (this.game.building.structures.some((s) => V3.dist2D(s.pos, [x, 0, z]) < 30)) continue;
      }
      return [x, this.W.groundAt(x, z, 50), z];
    }
    return null;
  }
  spawn(sp, pos, opts = {}) {
    const S = SPECIES[sp], mul = S.type === 'prey' ? 1 : this.level.mul * (1 + Math.min(0.3, (this.game.dayNight.day - 1) * 0.004));
    const e = {
      id: opts.id || 'w' + (++this.seq) + '_' + Math.floor(Math.random() * 1e4), sp, S, pos: pos.slice(), yaw: Math.random() * 6.28, speed: 0,
      state: opts.state || (this._awake(S) ? 'idle' : S.type === 'enemy' ? 'patrol' : 'sleep'), stateT: Math.random() * 3,
      home: (opts.home || pos).slice(), hp: Math.round(S.hp * mul), maxHp: Math.round(S.hp * mul), dmg: (S.dmg || 0) * mul, herd: opts.herd || null, hab: opts.hab || null,
      post: opts.post || null, event: opts.event || null, flyY: 0, phase: Math.random() * 6, atkT: 0, cool: 0, lastSeen: null, stuckT: 0, lastPos: pos.slice(), lod: 0, acc: 0, alerted: false,
      target: null, way: opts.way || null, wi: 0, hurtT: 0,
    };
    e.r = this._make(sp);
    this.W.root.add(e.r.root);
    this._pose(e);
    this.list.push(e);
    return e;
  }
  _manageSpawns() {
    const g = this.game, p = g.player, isl = this.island, Lv = this.level;
    if (!p) return;
    const camFwd = g.camera.forward;
    const night = (g.renderer.env.night || 0) > 0.5;
    const wt = g.weather.type, storm = ['storm', 'snowstorm', 'gale', 'sandstorm'].includes(wt);
    // despawn far away animals (not event animals until their event ends)
    for (const e of this.list.slice()) {
      const d = V3.dist2D(e.pos, p.pos);
      if (e.state === 'dead') continue;
      e.far = d > 160 ? (e.far || 0) + 1.5 : 0;
      if (e.far > 8 && !e.event) this._remove(e);
      if (S_isNightOnly(e.S) && !night && e.state !== 'chase' && d > 60 && !e.event) this._remove(e);
    }
    const count = (t) => this.list.filter((e) => e.S.type === t && e.state !== 'dead' && !e.event).length;
    // prey
    const preyCap = Math.round(Lv.prey * (storm ? 0.55 : 1) * this.weatherActivity() * this.game.cfg('wildlifeSpawn')); // Part 16: weather & season
    let guard = 0;
    while (count('prey') < preyCap && guard++ < 4) {
      const sp = this._pickSpecies('prey', isl, night, storm);
      if (!sp) break;
      const S = SPECIES[sp];
      const hab = this.habitats.find((h) => h.sp === sp && this._habitatRoom(h));
      const pos = this._spawnPoint(S, hab && Math.random() < 0.65 ? hab.pos : null, 14, p.pos, camFwd);
      if (!pos) break;
      const n = S.herd[0] + Math.floor(Math.random() * (S.herd[1] - S.herd[0] + 1));
      const herd = 'h' + (++this.seq);
      for (let i = 0; i < n && count('prey') < preyCap + 3; i++) {
        const q = [pos[0] + (Math.random() - 0.5) * 6, 0, pos[2] + (Math.random() - 0.5) * 6];
        if (!this._validGround(S, q[0], q[2])) continue;
        q[1] = this.W.groundAt(q[0], q[2], 50);
        this.spawn(sp, q, { herd, hab: hab ? hab.id : null, home: pos });
      }
    }
    // predators: more at night, a den keeps at least its pack nearby.
    // gentle start: no predators or enemies on the starting island during day 1
    const grace = isl === 'desert' && g.dayNight.day < 2 && !g.mp.inWorld;
    const predCap = grace ? 0 : Lv.predators + (night ? 1 : 0) + (wt === 'fog' ? 1 : 0);
    if (count('predator') < predCap) {
      const sp = this._pickSpecies('predator', isl, night, storm);
      if (sp) {
        const S = SPECIES[sp];
        if (!(S.rarePredator && (!night || Math.random() < 0.6))) {
          const den = this.habitats.find((h) => h.sp === sp && this._habitatRoom(h));
          const pos = this._spawnPoint(S, den ? den.pos : null, 12, p.pos, camFwd);
          if (pos) {
            // never exceed the island's cap by spawning a whole pack at once
            const n = Math.max(1, Math.min(S.pack[0] + Math.floor(Math.random() * (S.pack[1] - S.pack[0] + 1)), predCap - count('predator')));
            const herd = 'p' + (++this.seq);
            for (let i = 0; i < n; i++) {
              const q = [pos[0] + (Math.random() - 0.5) * 4, 0, pos[2] + (Math.random() - 0.5) * 4];
              if (!this._validGround(S, q[0], q[2])) continue;
              q[1] = this.W.groundAt(q[0], q[2], 50);
              this.spawn(sp, q, { herd, hab: den ? den.id : null, home: pos, state: this._awake(S) ? 'patrol' : 'sleep' });
            }
          }
        }
      }
    }
    // enemies: one per post, within range, respecting respawn timers and activity time
    for (const post of this.posts) {
      if (this.list.some((e) => e.post === post.id)) continue;
      const S = SPECIES[post.sp];
      if (V3.dist2D(post.pos, p.pos) > 140 || V3.dist2D(post.pos, p.pos) < 35) continue;
      const deadUntil = this.s.enemies[post.id] || 0;
      if (this.hours() < deadUntil) continue;
      const active = S.active === 'any' || night || (S.weatherBoost && wt === S.weatherBoost);
      if (!active) continue;
      if (count('enemy') >= Lv.enemies || grace) continue;
      const way = [];
      for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.28 + Math.random() * 0.5, r = 8 + Math.random() * 8; const x = post.pos[0] + Math.cos(a) * r, z = post.pos[2] + Math.sin(a) * r; if (this._validGround(S, x, z)) way.push([x, z]); }
      if (way.length < 2) way.push([post.pos[0] + 6, post.pos[2]], [post.pos[0] - 6, post.pos[2]]);
      const start = [way[0][0], 0, way[0][1]]; start[1] = this.W.groundAt(start[0], start[2], 50);
      this.spawn(post.sp, start, { post: post.id, home: start, way, state: 'patrol' });
    }
  }
  _habitatRoom(h) { const pop = this.s.pop[this.island + ':' + h.id]; return !pop || pop.until < this.hours() || pop.killed < 3; }
  _pickSpecies(type, isl, night, storm) {
    const opts = [];
    for (const sp in SPECIES) {
      const S = SPECIES[sp];
      if (S.type !== type || S.rare || !S.islands[isl]) continue;
      let w = S.islands[isl];
      if (S.flies && storm) w = 0;
      if (type === 'predator') w *= S.active === 'night' ? (night ? 1.6 : 0.35) : 1;
      if (w > 0) opts.push([sp, w]);
    }
    const tot = opts.reduce((a, o) => a + o[1], 0);
    let r = Math.random() * tot;
    for (const [sp, w] of opts) { r -= w; if (r <= 0) return sp; }
    return null;
  }
  _remove(e) { this._free(e); const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1); }

  /* ------------------------------------------------ main update */
  update(dt) {
    const g = this.game, p = g.player;
    if (!p || !this.W.root) return;
    if (!this.authority) { this._updateReplica(dt); return; }
    this._spawnT -= dt;
    if (this._spawnT <= 0) { this._spawnT = 1.5; this._manageSpawns(); }
    const threats = this._threats();
    this.dangerList = [];
    for (const e of this.list.slice()) {
      const d = V3.dist2D(e.pos, p.pos);
      e.lod = d < 45 ? 0 : d < 100 ? 0.2 : 1;
      e.acc += dt;
      if (e.acc >= e.lod) { const step = Math.min(e.acc, 1); e.acc = 0; this._think(e, step, threats); }
      if (d < 75) this._animate(e, dt); else this._pose(e);
      e.r && (e.r.root.visible = d < 140);
      if ((e.S.type !== 'prey' || e.S.defensive) && ['alert', 'chase', 'attack', 'investigate', 'search'].includes(e.state) && d < 45) this.dangerList.push(e);
    }
    this._observe(dt);
    // multiplayer: share the simulation with the other players (4 Hz)
    if (g.mp.inWorld && g.net.online) {
      this._netT = (this._netT || 0) - dt;
      if (this._netT <= 0) {
        this._netT = 0.25;
        g.net.send('wl', { l: this.list.filter((e) => e.state !== 'dead').map((e) => [e.id, e.sp, Math.round(e.pos[0] * 10) / 10, Math.round(e.pos[1] * 10) / 10, Math.round(e.pos[2] * 10) / 10, Math.round(e.yaw * 100) / 100, W_STATES.indexOf(e.state), Math.round((e.hp / e.maxHp) * 100), Math.round(e.flyY * 10) / 10]) });
      }
    }
  }
  _threats() {
    const g = this.game, p = g.player, list = [];
    if (!p.dead) list.push({ id: g.net.me ? g.net.me.id : 'me', local: true, pos: p.pos, sprint: p.sprinting, crouch: p.crouch, driving: !!g.vehicles.driving, light: this._playerLight(), sheltered: g.weather.sheltered });
    if (g.mp.inWorld) for (const r of g.mp.remotes.values()) if (!r.gone) list.push({ id: r.id, pos: r.pos, sprint: r.anim === 'run', crouch: r.anim === 'crouch', driving: !!r.driving, light: r.held === 'torch' || r.held === 'flashlight', sheltered: false });
    return list;
  }
  _playerLight() { const eq = this.game.inventory.equippedTool; return !!(eq && ITEMS[eq.id].light) || (!!this.game.inventory.lightGear() && this.game.dayNight.isNight); }
  _nearFire(pos) { for (const s of this.game.building.structures) if (s.type === 'campfire' && s.lit && s.done && V3.dist2D(s.pos, pos) < 10) return true; for (const f of this.W.fires) if (f.base && V3.dist2D(f.base, pos) < 12) return true; return false; }
  _detectRange(e, t) {
    const S = e.S, night = (this.game.renderer.env.night || 0) > 0.5;
    let R = S.detect;
    if (t.crouch) R *= 0.55;
    if (t.sprint) R *= 1.4;
    if (t.driving) R *= 1.6;
    if (night && S.type === 'prey' && t.light) R *= 1.25;
    if (night && S.type !== 'prey') R *= 1.15;
    if (e.state === 'sleep') R *= 0.35;
    return R;
  }

  /* ------------------------------------------------ AI */
  _set(e, st, t = 0) { e.state = st; e.stateT = t; e.target = null; }
  _think(e, dt, threats) {
    if (e.state === 'dead') { e.stateT -= dt; if (e.stateT <= 0) this._remove(e); return; }
    e.atkT = Math.max(0, e.atkT - dt); e.cool = Math.max(0, e.cool - dt); e.hurtT = Math.max(0, e.hurtT - dt);
    // nearest threat (player) and its distance
    let th = null, td = 1e9;
    for (const t of threats) { const d = V3.dist2D(t.pos, e.pos); if (d < td) { td = d; th = t; } }
    e.th = th; e.td = td;
    // Part 21: staggered creatures do nothing for a moment; a telegraphed attack lands when its wind-up ends (if you are still in reach)
    if (e.stunT > 0) { e.stunT -= dt; e.windup = null; return; }
    if (e.windup) {
      const w = e.windup, rp = !w.th.local && this.game.mp.remotes.get(w.th.id), tp = w.th.local ? this.game.player.pos : rp ? rp.pos : w.th.pos; // live position (you may have moved away)
      e.yaw = MathU.angleLerp(e.yaw, Math.atan2(tp[0] - e.pos[0], tp[2] - e.pos[2]), dt * 6);
      w.t -= dt;
      if (w.t <= 0) { e.windup = null; if (V3.dist2D(tp, e.pos) < (e.S.attack || 1.5) * 1.3 + 0.4) { e.lunge = 0.4; this._hit(e, w.th, w.dmg); } }
      return;
    }
    if (e.S.type === 'prey') this._prey(e, dt, th, td);
    else this._hunter(e, dt, th, td);
    this._stuck(e, dt);
  }
  _prey(e, dt, th, td) {
    const S = e.S, R = th ? this._detectRange(e, th) : 0;
    // predators nearby scare prey
    if (!['flee', 'hide'].includes(e.state)) for (const o of this.list) if (o.S.type !== 'prey' && o.state !== 'dead' && o.state !== 'sleep' && V3.dist2D(o.pos, e.pos) < 16) { this._startFlee(e, o.pos, 5); return; }
    const sensed = th && td < R;
    switch (e.state) {
      case 'sleep':
        if (sensed) { this._alarm(e, th, td < R * 0.6); break; }
        if (this._awake(S) && Math.random() < dt * 0.1) this._set(e, 'idle', 1);
        break;
      case 'idle': case 'wander': case 'eat': case 'drink': case 'return': {
        if (sensed) { this._alarm(e, th, td < R * 0.5 || th.sprint); break; }
        e.stateT -= dt;
        if (e.state === 'wander' || e.state === 'return' || (e.state === 'drink' && e.target)) {
          const arrived = e.target && this._moveTo(e, e.target, S.speed[0], dt);
          if (!e.target || arrived) {
            if (e.state === 'drink' && e.target) { e.target = null; e.stateT = 3 + Math.random() * 3; }
            else this._set(e, 'idle', 2 + Math.random() * 3);
          }
          if (e.state === 'drink' && !e.target && e.stateT <= 0) this._set(e, 'idle', 2);
        } else if (e.stateT <= 0) this._choose(e);
        break;
      }
      case 'alert':
        if (th) e.yaw = MathU.angleLerp(e.yaw, Math.atan2(th.pos[0] - e.pos[0], th.pos[2] - e.pos[2]), Math.min(1, dt * 5));
        e.stateT -= dt;
        if (th && (td < R * 0.55 || th.sprint && td < R)) { this._alarm(e, th, true); break; }
        if (e.stateT <= 0) {
          if (S.curious && th && td < R * 1.3 && td > 8) { this._set(e, 'investigate', 6); break; }
          this._set(e, td > R ? 'idle' : 'alert', td > R ? 1 : 1.5);
        }
        break;
      case 'investigate':
        e.stateT -= dt;
        if (!th || e.stateT <= 0) { this._set(e, 'return'); e.target = e.home.slice(); break; }
        if (td > 7) this._moveTo(e, th.pos, S.speed[0] * 1.3, dt);
        else e.yaw = MathU.angleLerp(e.yaw, Math.atan2(th.pos[0] - e.pos[0], th.pos[2] - e.pos[2]), dt * 4);
        if (th.sprint && td < 9) this._startFlee(e, th.pos, 4);
        break;
      case 'hide':
        if (!th || td > 9) { e.stateT -= dt; if (e.stateT <= 0) this._set(e, 'idle', 2); } else e.stateT = 2;
        break;
      case 'flee': {
        e.stateT -= dt;
        const from = e.fleeFrom || (th ? th.pos : e.pos);
        const away = [e.pos[0] - from[0], e.pos[2] - from[2]], l = Math.hypot(away[0], away[1]) || 1;
        const dir = [away[0] / l, away[1] / l];
        if (!e.fleeDir) e.fleeDir = dir;
        e.fleeDir = [MathU.lerp(e.fleeDir[0], dir[0], dt * 2), MathU.lerp(e.fleeDir[1], dir[1], dt * 2)];
        if (S.flies) { e.flyY = Math.min(12, e.flyY + dt * 5); }
        const tgt = [e.pos[0] + e.fleeDir[0] * 6, 0, e.pos[2] + e.fleeDir[1] * 6];
        if (!this._moveTo(e, tgt, S.speed[1], dt, true)) { /* moving */ }
        if (e.stateT <= 0 && (!th || td > R * 1.6)) { this._set(e, 'return'); e.target = e.home.slice(); e.fleeDir = null; e.fleeFrom = null; }
        break;
      }
      case 'chase': // defensive boars charge
        e.stateT -= dt;
        if (!th || e.stateT <= 0 || td > 18) { this._startFlee(e, th ? th.pos : e.pos, 3); break; }
        if (td > (S.attack || 1.5)) this._moveTo(e, th.pos, S.speed[1] * 0.9, dt);
        if (td < 1.6 && e.atkT <= 0) { e.atkT = 2; this._hit(e, th, S.dmg || 8); this._startFlee(e, th.pos, 3); }
        break;
    }
    if (S.flies && e.state !== 'flee') e.flyY = Math.max(0, e.flyY - dt * 3);
  }
  /* Part 16: how active animals are right now (season, heavy rain, midday heat, deep cold) */
  weatherActivity() {
    const W = this.game.weather, day = (this.game.renderer.env.night || 0) < 0.5;
    let f = this.game.seasons ? this.game.seasons.animals() : 1;
    if (W._mix('rain') > 0.5) f *= 0.75;
    if (day && W.air > 34) f *= 0.6;
    if (W.air < -8) f *= 0.6;
    return f;
  }
  /* Part 16: nearest tree cover to hide under in storms */
  _treeCover(e) {
    let best = null, bd = 30;
    for (const n of this.game.resources.near(e.pos[0], e.pos[2]) || []) if (n.type === 'tree' && this.game.resources.available(n)) { const d = V3.dist2D(n.pos, e.pos); if (d < bd) { bd = d; best = n; } }
    return best && bd > 2 ? [best.pos[0] + 1.2, 0, best.pos[2] + 1.2] : null;
  }
  _choose(e) {
    const S = e.S, g = this.game, W = g.weather, wt = W.type;
    if (!this._awake(S)) { this._set(e, 'sleep'); return; }
    // storms: animals head for tree cover and stay put
    if (['storm', 'snowstorm', 'gale', 'sandstorm'].includes(wt) && !S.swims && Math.random() < 0.7) {
      const cover = S.type === 'prey' || S.type === 'neutral' ? this._treeCover(e) : null;
      if (cover) { this._set(e, 'wander'); e.target = cover; e.sheltering = true; } else this._set(e, 'idle', 6);
      return;
    }
    e.sheltering = false;
    // midday heat: rest in the shade and drink more; deep cold: huddle and move little
    const day = (g.renderer.env.night || 0) < 0.5;
    if (day && W.air > 34 && Math.random() < 0.5) { if (S.drinks && Math.random() < 0.4) { const w = this._water(e); if (w) { this._set(e, 'drink'); e.target = w; return; } } this._set(e, 'idle', 5); return; }
    if (W.air < -8 && Math.random() < 0.45) { this._set(e, 'idle', 5); return; }
    // seasons change feeding: heavy foraging in autumn, little to eat in winter
    const eat = { spring: 0.3, summer: 0.3, autumn: 0.45, winter: 0.18 }[g.seasons ? g.seasons.id : 'summer'] || 0.3;
    const roam = W._mix('rain') > 0.5 ? 7 : 14; // heavy rain: shorter trips
    const r = Math.random();
    if (r < 0.45) { this._set(e, 'wander'); e.target = this._wanderPoint(e, roam); }
    else if (r < 0.45 + eat && !S.swims) this._set(e, 'eat', 3 + Math.random() * 4);
    else if (r < 0.85 && S.drinks) { const w = this._water(e); if (w) { this._set(e, 'drink'); e.target = w; } else this._set(e, 'idle', 2); }
    else this._set(e, 'idle', 2 + Math.random() * 4);
  }
  _water(e) {
    const sp = this.W.spring;
    if (sp && V3.dist2D(sp.pos, e.pos) < 60) return [sp.pos[0] + (Math.random() - 0.5) * 6, 0, sp.pos[2] + (Math.random() - 0.5) * 6];
    for (let k = 0; k < 12; k++) { const a = Math.random() * 6.28, r = 10 + Math.random() * 30, x = e.pos[0] + Math.cos(a) * r, z = e.pos[2] + Math.sin(a) * r, h = this.W.heightAt(x, z); if (h > 0.15 && h < 0.5) return [x, 0, z]; }
    return null;
  }
  _wanderPoint(e, r) {
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * 6.28, d = 3 + Math.random() * r;
      const base = V3.dist2D(e.pos, e.home) > 25 ? e.home : e.pos;
      const x = base[0] + Math.cos(a) * d, z = base[2] + Math.sin(a) * d;
      if (this._validGround(e.S, x, z) && !this._blocked(x, z, 0.6)) return [x, 0, z];
    }
    return e.home.slice();
  }
  _alarm(e, th, flee) {
    const S = e.S;
    if (S.hides) { this._set(e, 'hide', 3); return; }
    if (flee) this._startFlee(e, th.pos, 4 + Math.random() * 3);
    else if (e.state !== 'alert') { this._set(e, 'alert', 1.5 + Math.random() * 1.5); this._sound(e, 'alert'); }
    // herd: the others react too
    if (e.herd) for (const o of this.list) if (o !== e && o.herd === e.herd && o.state !== 'flee' && o.state !== 'dead' && V3.dist2D(o.pos, e.pos) < 25) { if (flee) this._startFlee(o, th.pos, 4 + Math.random() * 3); else if (o.state !== 'alert') this._set(o, 'alert', 1 + Math.random() * 2); }
  }
  _startFlee(e, from, t) {
    if (e.S.hides) { this._set(e, 'hide', 3); return; }
    if (e.state !== 'flee') this._sound(e, 'flee');
    this._set(e, 'flee', t);
    e.fleeFrom = from.slice();
  }
  /* predators & enemies */
  _hunter(e, dt, th, td) {
    const S = e.S, g = this.game, isEnemy = S.type === 'enemy';
    const territory = S.territory, homeD = V3.dist2D(e.pos, e.home);
    const scared = th && S.fearsFire && (th.light || this._nearFire(th.pos) || th.sheltered);
    const R = th ? this._detectRange(e, th) : 0;
    const inTerritory = th && V3.dist2D(th.pos, e.home) < territory;
    const sees = th && td < R && !th.driving || (th && th.driving && td < 8);
    if (sees) e.lastSeen = th.pos.slice();
    switch (e.state) {
      case 'sleep':
        if (th && td < R) { this._set(e, 'alert', 2.5); this._sound(e, 'alert'); }
        else if (this._awake(S)) this._set(e, isEnemy ? 'patrol' : 'idle', 1);
        break;
      case 'idle': case 'patrol': case 'return': {
        if (sees && e.cool <= 0 && (inTerritory || td < S.warn)) { this._set(e, 'alert', S.stealth ? 1 : 2.5 + Math.random()); this._sound(e, 'alert'); break; }
        // enemies hear noise (sprinting, vehicles) and investigate
        if (isEnemy && th && !sees && (th.sprint || th.driving) && td < R * 1.6 && e.cool <= 0) { this._set(e, 'investigate', 8); e.target = th.pos.slice(); break; }
        if (!this._awake(S) && e.state !== 'return' && homeD < 4) { this._set(e, 'sleep'); break; }
        if (e.state === 'return') { if (this._moveTo(e, e.home, S.speed[0], dt)) this._set(e, isEnemy ? 'patrol' : 'idle', 2); break; }
        if (isEnemy || e.state === 'patrol') {
          if (e.way) { const w = e.way[e.wi % e.way.length]; if (this._moveTo(e, [w[0], 0, w[1]], S.speed[0], dt)) { e.wi++; e.stateT = 1 + Math.random() * 2; this._set(e, 'idle', e.stateT); e.wasPatrol = true; } }
          else { if (!e.target) e.target = this._wanderPoint(e, territory * 0.5); if (this._moveTo(e, e.target, S.speed[0], dt)) this._set(e, 'idle', 2 + Math.random() * 3); }
        } else {
          e.stateT -= dt;
          if (e.stateT <= 0) { this._set(e, this._awake(S) ? 'patrol' : 'idle', 3); if (!this._awake(S) && homeD > 4) { this._set(e, 'return'); } }
        }
        if (e.state === 'idle' && e.wasPatrol) { e.stateT -= dt; if (e.stateT <= 0) { e.wasPatrol = false; this._set(e, 'patrol'); } }
        break;
      }
      case 'alert':
        // warning behaviour: face the player, growl, give them time to back off
        if (th) e.yaw = MathU.angleLerp(e.yaw, Math.atan2(th.pos[0] - e.pos[0], th.pos[2] - e.pos[2]), Math.min(1, dt * 5));
        e.stateT -= dt;
        if (!th || td > R * 1.3) { this._set(e, isEnemy ? 'search' : 'return', 6); e.target = e.lastSeen; break; }
        if (scared && td < 9) { this._retreat(e, th, true); break; }
        if (td < S.warn * 0.55 || e.stateT <= 0) { this._set(e, 'chase', 0); this._sound(e, 'attack'); this._packChase(e, th); }
        break;
      case 'chase':
        e.stateT += dt;
        if (!th) { this._set(e, 'search', 6); break; }
        if (th.driving && td > 6) { this._set(e, isEnemy ? 'search' : 'retreat', 5); e.target = e.lastSeen; break; }
        if (scared && td < 7) { this._retreat(e, th, true); break; }
        if (e.hp < e.maxHp * 0.35) { this._retreat(e, th, false); break; }
        if (homeD > territory * 1.7 || e.stateT > 25 || (S.post === 'beach' && this.biomeAt(th.pos[0], th.pos[2]) !== 'beach' && td > 6)) { this._set(e, isEnemy ? 'return' : 'retreat', 0); e.cool = 15; break; }
        if (!sees && td > R * 1.2) { this._set(e, 'search', 7); e.target = e.lastSeen; break; }
        if (td > S.attack * 0.85) this._moveTo(e, th.pos, S.speed[1], dt, true);
        else { e.yaw = MathU.angleLerp(e.yaw, Math.atan2(th.pos[0] - e.pos[0], th.pos[2] - e.pos[2]), dt * 8); if (e.atkT <= 0) { e.atkT = S.cooldown; e.windup = { t: this.game.combat.aiWindup(isEnemy ? 'enemy' : 'predator'), th, dmg: e.dmg }; this._sound(e, 'alert'); } } // Part 21: telegraphed
        break;
      case 'investigate':
        e.stateT -= dt;
        if (sees && e.cool <= 0) { this._set(e, 'alert', 1.5); this._sound(e, 'alert'); break; }
        if (!e.target || this._moveTo(e, e.target, S.speed[0] * 1.3, dt) || e.stateT <= 0) this._set(e, 'search', 5);
        break;
      case 'search':
        e.stateT -= dt;
        if (sees && e.cool <= 0) { this._set(e, 'chase', 0); break; }
        if (!e.target || this._moveTo(e, e.target, S.speed[0], dt)) e.target = this._wanderPoint({ ...e, home: e.lastSeen || e.home }, 8);
        if (e.stateT <= 0) { this._set(e, 'return'); }
        break;
      case 'retreat': {
        const goal = e.target && (!th || td < 22) ? e.target : e.home;
        if (this._moveTo(e, goal, S.speed[1] * 0.9, dt, true)) { if (goal === e.home) { this._set(e, isEnemy ? 'patrol' : 'idle', 3); e.cool = Math.max(e.cool, 20 + Math.random() * 20); } else e.target = null; }
        break;
      }
    }
    // enemies heal slowly when back at their post; leave at dawn if night-only
    if (isEnemy && e.state === 'patrol') e.hp = Math.min(e.maxHp, e.hp + dt * 2);
    if (S.active === 'night' && isEnemy && !this._awake(S) && !(S.weatherBoost && g.weather.type === S.weatherBoost) && ['patrol', 'idle'].includes(e.state) && e.td > 50) this._remove(e);
  }
  _packChase(e, th) { if (e.herd) for (const o of this.list) if (o !== e && o.herd === e.herd && o.state !== 'dead' && o.state !== 'chase' && V3.dist2D(o.pos, e.pos) < 30) this._set(o, 'chase', 0); }
  _retreat(e, th, scared) {
    this._set(e, 'retreat', 0);
    // run away from the player first (home may be close to them), then go home
    if (th) { const dx = e.pos[0] - th.pos[0], dz = e.pos[2] - th.pos[2], l = Math.hypot(dx, dz) || 1; e.target = [e.pos[0] + (dx / l) * 25, 0, e.pos[2] + (dz / l) * 25]; }
    e.cool = 25;
    this._sound(e, 'flee');
    if (th && th.local) {
      this.game.stats('predators_repelled', 1);
      this.game.ui.alerts.push('rep_' + e.sp, `${e.S.icon} ${e.S.name} backs off${scared ? ' — it fears the light and fire' : ' — it is badly hurt'}`, 'good', 20);
      this.game.quests.check();
    }
  }
  _moveTo(e, tgt, speed, dt, run) {
    const dx = tgt[0] - e.pos[0], dz = tgt[2] - e.pos[2], d = Math.hypot(dx, dz);
    if (d < 0.6) { e.speed = 0; return true; }
    let dir = [dx / d, dz / d];
    const step = Math.min(d, speed * dt);
    let nx = e.pos[0] + dir[0] * step, nz = e.pos[2] + dir[1] * step;
    if (!e.S.flies || e.flyY < 1) {
      if (!this._validGround(e.S, nx, nz) || this._blocked(nx, nz, 0.45)) {
        // steer around: try turning left/right
        let ok = false;
        for (const a of [0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
          const ca = Math.cos(a), sa = Math.sin(a), rd = [dir[0] * ca - dir[1] * sa, dir[0] * sa + dir[1] * ca];
          const tx = e.pos[0] + rd[0] * step, tz = e.pos[2] + rd[1] * step;
          if (this._validGround(e.S, tx, tz) && !this._blocked(tx, tz, 0.45)) { nx = tx; nz = tz; dir = rd; ok = true; break; }
        }
        if (!ok) { e.speed = 0; e.stuckT += dt; return d < 4; }
      }
    }
    e.pos[0] = nx; e.pos[2] = nz;
    e.pos[1] = e.S.swims ? -0.35 : this.W.groundAt(nx, nz, e.pos[1] + 1.5);
    e.yaw = MathU.angleLerp(e.yaw, Math.atan2(dir[0], dir[1]), Math.min(1, dt * 8));
    e.speed = step / Math.max(dt, 1e-3);
    return false;
  }
  _stuck(e, dt) {
    if (!['wander', 'flee', 'return', 'patrol', 'chase', 'search', 'investigate', 'retreat'].includes(e.state)) { e.stuckT = 0; e.lastPos = e.pos.slice(); return; }
    e.stuckCheck = (e.stuckCheck || 0) + dt;
    if (e.stuckCheck < 2) return;
    e.stuckCheck = 0;
    if (V3.dist2D(e.pos, e.lastPos) < 0.4 || e.stuckT > 1.5) {
      // unstick: new target, or teleport home if hopeless
      e.stuckT = 0;
      e.target = this._wanderPoint(e, 10);
      if (e.way) e.wi++;
      e.unstuck = (e.unstuck || 0) + 1;
      if (e.unstuck > 4) { const q = this._wanderPoint({ ...e, pos: e.home }, 6); e.pos = [q[0], this.W.groundAt(q[0], q[2], 50), q[2]]; e.unstuck = 0; }
    } else e.unstuck = 0;
    e.lastPos = e.pos.slice();
  }

  /* ------------------------------------------------ combat */
  _hit(e, th, dmg) {
    const g = this.game;
    this._sound(e, 'attack');
    if (th.local) this.hurtPlayer(dmg, e.S.name, e);
    else if (g.mp.inWorld && g.net.online) g.net.request('wl_dmg', { pid: th.id, dmg: Math.round(dmg), src: e.S.name, from: e.pos.map((v) => Math.round(v * 10) / 10) }).catch(() => {});
  }
  hurtPlayer(dmg, src, e, armCap, opts = {}) {
    const g = this.game, p = g.player;
    if (!p || p.dead || g.vehicles.driving) return;
    // Part 21: dodge / block (or the server's decision in PvP and clan-war AI hits)
    if (g.combat) { dmg = g.combat.incoming(dmg, e && e.pos ? e.pos : opts.from || null, opts); if (dmg <= 0) return; }
    // Part 8: armor reduces damage and takes the wear
    dmg *= g.cfg('damageTaken') * (1 - 0.06 * g.prog.sk('s_tough')); // Part 10 difficulty, Part 12 Thick Skin
    // Part 20: in PvP the server sends the protection of the gear it saw you wearing; the client never counts more than that
    const armor = typeof armCap === 'number' && isFinite(armCap) ? Math.min(g.inventory.stat('armor'), Math.max(0, armCap)) : g.inventory.stat('armor');
    if (armor) { dmg = Math.max(1, dmg * (1 - armor)); g.inventory.wearGear(['head', 'body', 'hands', 'legs'].filter((k) => g.inventory.gear[k] && (ITEMS[g.inventory.gear[k].id].stats || {}).armor), Math.max(1, dmg * 0.6)); }
    p.health -= dmg;
    p.hurtSlow = 0.6;
    p.lastDamage = src;
    if (g.playerModel) g.playerModel.react('surprised', 0.9); // Part 20: a startled face (non-graphic)
    g.audio.sfx('hurt');
    g.ui.alerts.hurt(dmg, src, e ? e.pos : null);
    g.stats('attacked', 1);
    if (p.health <= 0 && !p.dead) { p.health = 0; p.dead = true; g.onPlayerDeath(); }
  }
  /* the player swings the equipped tool (left click) */
  attack() {
    const g = this.game, p = g.player, eq = g.inventory.equippedTool;
    if (!p || p.dead || this._swingT > g.time) return;
    this._swingT = g.time + 0.55;
    p.gathering = true; p.gatherAnim = 'gather';
    setTimeout(() => { if (g.player === p) p.gathering = false; }, 450);
    g.audio.sfx('swing');
    const f = p.facing;
    let best = null, bd = 1e9;
    for (const e of this.list) {
      if (e.state === 'dead') continue;
      const dx = e.pos[0] - p.pos[0], dz = e.pos[2] - p.pos[2], d = Math.hypot(dx, dz);
      const reach = 2.4 + (e.r ? e.r.layout.len * 0.4 : 0);
      if (d > reach || Math.abs(e.pos[1] + e.flyY - p.pos[1]) > 2.5) continue;
      if (d > 0.4 && (dx * f[0] + dz * f[2]) / d < 0.35) continue;
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) { // Part 17: raiders, enemy players and enemy defenses during a raid
      const tool0 = eq ? ITEMS[eq.id] : null;
      const dmg0 = (!tool0 ? 6 : ({ axe: 24, pickaxe: 20, hammer: 15, knife: 18, torch: 10, light: 6 }[tool0.toolType] || 10) * (tool0.tier === 2 ? 1.35 : 1)) + g.inventory.stat('attack');
      if (g.defense.trySwing(dmg0) && eq) g.inventory.damageEquipped(1);
      return;
    }
    if (best.S.protected) { g.ui.alerts.push('prot', `${best.S.icon} ${best.S.name} is a protected species — leave it be`, 'info', 10); return; }
    const tool = eq ? ITEMS[eq.id] : null;
    const dmg = (!tool ? 6 : ({ axe: 24, pickaxe: 20, hammer: 15, knife: 18, torch: 10, light: 6 }[tool.toolType] || 10) * (tool.tier === 2 ? 1.35 : 1)) + g.inventory.stat('attack');
    if (eq) g.inventory.damageEquipped(1);
    if (this.authority) this.damage(best, dmg, g.net.me ? g.net.me.id : 'me', tool && tool.toolType === 'torch');
    else g.net.request('wl_hit', { id: best.id, dmg, fire: tool && tool.toolType === 'torch' }).catch(() => {});
    g.audio.sfx('hit');
    best.hurtT = 0.25;
  }
  damage(e, dmg, by, fire, opts = {}) {
    const g = this.game;
    if (!e || e.state === 'dead') return;
    // Part 21: island enemies guard against light hits they see coming; heavy hits (and 3 quick hits) stagger anything
    let blocked = false;
    if (e.S.type === 'enemy' && opts.from && !e.windup && !opts.heavy && !(e.stunT > 0) && combatInArc(e.pos, e.yaw, opts.from, 99, COMBAT.block.arc) && Math.random() < g.combat.aiBlockChance()) { dmg *= 0.35; blocked = true; e.blockT = 0.5; }
    const nowMs = performance.now(); e.hitsT = (e.hitsT || []).filter((x) => nowMs - x < 2500); e.hitsT.push(nowMs);
    if (opts.heavy || e.hitsT.length >= COMBAT.stagger.poiseHits) { e.stunT = COMBAT.ai.stagger; e.windup = null; e.hitsT = []; }
    e.hp -= dmg; e.hurtT = 0.25;
    const res = { blocked, dmg };
    const th = this._threats().find((t) => t.id === by) || this._threats()[0];
    if (e.hp <= 0) { this._kill(e, by); return res; }
    if (e.stunT > 0) return res; // staggered: it reacts once it recovers
    if (e.S.type === 'prey') { if (e.S.defensive && Math.random() < 0.7 && th) { this._set(e, 'chase', 4); } else this._startFlee(e, th ? th.pos : e.pos, 6); this._alarm(e, th || { pos: e.pos }, true); }
    else if (fire && e.S.fearsFire) this._retreat(e, th, true);
    else if (e.hp < e.maxHp * 0.35) this._retreat(e, th, false);
    else { this._set(e, 'chase', 0); e.cool = 0; this._packChase(e, th); }
    return res;
  }
  _kill(e, by) {
    const g = this.game, S = e.S;
    this._set(e, 'dead', 6);
    this._sound(e, 'die');
    if (e.hab) { const k = this.island + ':' + e.hab; const pop = this.s.pop[k] = this.s.pop[k] || { killed: 0, until: 0 }; pop.killed++; pop.until = this.hours() + 48; }
    if (e.post) this.s.enemies[e.post] = this.hours() + (S.respawnHours || 24);
    const local = !g.mp.inWorld || by === (g.net.me && g.net.me.id) || by === 'me';
    if (local) this.reward(e.sp, e.pos);
    else g.net.request('wl_kill', { pid: by, sp: e.sp, pos: e.pos.map((v) => Math.round(v * 10) / 10) }).catch(() => {});
  }
  /* loot & stats for the player who defeated the creature */
  reward(sp, pos) {
    const g = this.game, S = SPECIES[sp];
    for (const k in S.loot || {}) g.resources.addDrop(makeStack(k, S.loot[k]), [pos[0] + (Math.random() - 0.5), pos[1] + 0.3, pos[2] + (Math.random() - 0.5)]);
    g.stats(S.type === 'prey' ? 'hunted' : S.type === 'predator' ? 'predators_defeated' : 'enemies_defeated', 1);
    g.stats('defeated_' + sp, 1);
    g.addXP(S.type === 'enemy' ? 80 : S.type === 'predator' ? 40 : 8, 'combat', { cat: 'combat' });
    g.ui.alerts.push('kill', `${S.icon} ${S.name} defeated${Object.keys(S.loot || {}).length ? ' — loot dropped' : ''}`, 'good', 3);
    g.quests.check();
  }

  /* ------------------------------------------------ observing (hold V) */
  _observe(dt) {
    const g = this.game, ui = g.ui;
    if (!this.observing) { if (this.observe) { this.observe = null; ui.alerts.observe(null); } return; }
    const cam = g.camera, dir = V3.norm(V3.sub(cam.target, cam.pos));
    let best = null, ba = 0.12;
    for (const e of this.list) {
      if (e.state === 'dead' || !e.r) continue;
      const c = [e.pos[0], e.pos[1] + e.flyY + (e.r.layout.height || 0.5) * 0.6, e.pos[2]];
      const v = V3.sub(c, cam.pos), d = Math.hypot(...v);
      if (d > 65) continue;
      const ang = Math.acos(MathU.clamp(V3.dot(V3.norm(v), dir), -1, 1));
      if (ang < ba) { ba = ang; best = e; }
    }
    if (!best) { this.observe = { e: null, t: 0 }; ui.alerts.observe({ text: 'Aim at an animal to observe it…' }); return; }
    if (!this.observe || this.observe.e !== best) this.observe = { e: best, t: 0 };
    this.observe.t += dt;
    const need = 1.6, f = Math.min(1, this.observe.t / need);
    ui.alerts.observe({ e: best, f, text: `${best.S.icon} ${best.S.name} — ${best.state}` });
    if (f >= 1 && !this.observe.done) { this.observe.done = true; this.record(best.sp, true); }
  }
  record(sp, observed) {
    const g = this.game, S = SPECIES[sp], J = this.s.journal;
    const j = J[sp] = J[sp] || { seen: 0, observed: false, islands: [] };
    j.seen++;
    if (!j.islands.includes(this.island)) j.islands.push(this.island);
    if (observed && !j.observed) {
      j.observed = true; j.day = g.dayNight.day;
      const rare = S.rare;
      g.addXP(rare ? 150 : 25, 'combat', { cat: 'combat' });
      if (rare) g.currency.add('coins', 150, 'wildlife', { note: `Observed a rare ${S.name || 'animal'}` });
      g.stats('observed_species', 1);
      if (rare) g.stats('rare_observed', 1);
      g.ui.alerts.push('obs', `📓 New journal entry: ${S.name}${rare ? ' (RARE! +150 coins)' : ''} — +${rare ? 150 : 25} XP`, 'good', 2);
      g.audio.sfx('reward');
      g.quests.check();
    } else if (observed) g.ui.alerts.push('obs', `📓 ${S.name} observed again`, 'info', 4);
    if (this.game.ui.openWindow === 'panel-journal') this.game.ui.renderJournal();
  }
  journalCount(rare) { return Object.entries(this.s.journal).filter(([sp, j]) => j.observed && (!rare || SPECIES[sp].rare)).length; }

  /* ------------------------------------------------ animation */
  _pose(e) {
    if (!e.r) return;
    const R = e.r.root;
    R.pos = [e.pos[0], e.pos[1] + e.flyY + (e.S.model.kind === 'biped' && e.S.floats ? 0.3 + Math.sin(this.game.time * 2 + e.phase) * 0.15 : 0), e.pos[2]];
    R.rot = [0, e.yaw, 0];
    const dead = e.state === 'dead';
    R.scale = 1;
    e.r.body.rot = dead ? [0, 0, Math.PI / 2] : [0, 0, 0];
    e.r.body.pos = dead ? [0, (e.r.layout.height || 0.5) * 0.3, 0] : [0, 0, 0];
  }
  _animate(e, dt) {
    if (!e.r) return;
    this._pose(e);
    const r = e.r, L = r.layout, st = e.state, mv = e.speed || 0;
    e.phase += dt * (2 + mv * 2.4);
    const amp = Math.min(0.8, mv * 0.18);
    if (st === 'dead') return;
    const sleep = st === 'sleep', hide = st === 'hide';
    // body: sleeping animals lie down; hurt flash via tint
    if (sleep && L.quad) { r.body.pos = [0, -(L.height * 0.45), 0]; }
    r.body.tint = e.hurtT > 0 ? [1.8, 0.6, 0.6] : e.windup ? [1.35, 1.2, 0.85] : e.stunT > 0 ? [0.85, 0.85, 1.25] : e.blockT > 0 ? [0.8, 0.9, 1.3] : [1, 1, 1]; // Part 21: wind-up glows warm, stagger / guard cool
    if (e.blockT > 0) e.blockT -= this.game.dt || 0.016;
    // legs
    r.legs.forEach((leg, i) => {
      const side = i % 2 ? 1 : -1, front = i < 2 ? 1 : -1;
      let a = Math.sin(e.phase + (side * front > 0 ? 0 : Math.PI)) * amp;
      if (sleep && L.quad) a = front * 1.2;
      if (hide) a = 0.9;
      if (L.legRotY) leg.rot = [0, leg.rot[1], a * 0.6];
      else leg.rot = [a, leg.rot[1], 0];
      leg.visible = !hide;
    });
    // arms (bipeds swing; crab claws snap; attack raises)
    r.arms.forEach((arm, i) => {
      const lunge = e.lunge > 0 ? -1.6 : e.windup ? 0.9 : 0; // Part 21: arms drawn back while winding up
      arm.rot = L.clawArms ? [0, (i ? -1 : 1) * (0.3 + Math.sin(this.game.time * 6) * 0.15), 0] : [Math.sin(e.phase + (i ? Math.PI : 0)) * amp * 0.8 + lunge, 0, 0];
    });
    if (e.lunge > 0) e.lunge -= dt;
    // head
    if (r.head) {
      let hx = 0;
      if (st === 'eat' || st === 'drink') hx = 0.9 + Math.sin(this.game.time * 3 + e.phase) * 0.1;
      else if (st === 'alert' || st === 'investigate') hx = -0.25;
      else if (sleep) hx = 0.7;
      else if (st === 'chase') hx = 0.15;
      r.head.rot = [MathU.lerp(r.head.rot[0], hx, Math.min(1, dt * 6)), Math.sin(this.game.time * 0.7 + e.phase) * (st === 'idle' ? 0.3 : 0), 0];
      r.head.visible = !hide;
    }
    if (r.tail) r.tail.rot = [L.fish ? 0 : -0.3, Math.sin(this.game.time * (L.fish ? 10 : 3) + e.phase) * (L.fish ? 0.5 : 0.25), 0];
    // wings: flap when flying, folded otherwise; penguin flippers wobble
    r.wings.forEach((w, i) => {
      const s = i ? -1 : 1;
      const flap = e.flyY > 0.3 ? Math.sin(this.game.time * 14 + e.phase) * 0.9 : L.flipper ? Math.sin(e.phase) * amp * 0.5 : -0.1;
      w.rot = L.flipper ? [0, w.rot[1], s * (0.2 + flap)] : [0, w.rot[1], flap];
    });
    // tags for hostile creatures that noticed you
    this._tag(e);
  }
  _tag(e) {
    const g = this.game, show = (e.S.type !== 'prey' || e.S.defensive && e.state === 'chase' || e.S.rare) && e.state !== 'sleep' && e.td < 30 && !['idle', 'patrol'].includes(e.state) || (e.S.rare && e.td < 40);
    if (!show) { if (e.tag) e.tag.style.display = 'none'; return; }
    const sp = g.renderer.project([e.pos[0], e.pos[1] + e.flyY + (e.r.layout.height || 1) + 0.6, e.pos[2]]);
    if (!sp) { if (e.tag) e.tag.style.display = 'none'; return; }
    if (!e.tag) { e.tag = document.createElement('div'); e.tag.className = 'nametag creature'; document.getElementById('scr-game').appendChild(e.tag); }
    e.tag.style.display = '';
    e.tag.style.transform = `translate(${sp[0]}px, ${sp[1]}px) translate(-50%, -100%)`;
    const key = e.state + Math.round((e.hp / e.maxHp) * 20);
    if (e._tk !== key) {
      e._tk = key;
      const hostile = e.S.type !== 'prey';
      e.tag.innerHTML = `<b class="${hostile ? 'hostile' : ''}">${e.S.icon} ${esc(e.S.name)}</b><small>${esc(e.state.toUpperCase())}</small><i class="hpbar"><i style="width:${(e.hp / e.maxHp) * 100}%"></i></i>`;
    }
  }
  /* creature sounds: rate-limited and attenuated by distance */
  _sound(e, kind) {
    const g = this.game, S = e.S;
    if (!S.sound || !g.player) return;
    const d = V3.dist2D(e.pos, g.player.pos);
    if (d > 60) return;
    const vol = MathU.clamp(1 - d / 60, 0.1, 1);
    const map = { alert: S.sound, attack: S.type === 'prey' ? S.sound : 'growl', flee: S.sound, die: S.type === 'prey' ? S.sound : 'growl' };
    g.audio.creature(map[kind] || S.sound, vol);
  }

  /* ------------------------------------------------ multiplayer replica (non-host players) */
  onSnapshot(d) {
    if (this.authority || !this.W.root || this.game.state !== 'game') return;
    const seen = new Set();
    for (const [id, sp, x, y, z, yaw, stc, hp, fly] of d.l || []) {
      if (!SPECIES[sp]) continue;
      seen.add(id);
      let e = this.list.find((q) => q.id === id);
      if (!e) e = this.spawn(sp, [x, y, z], { id });
      e.net = { p: [x, y, z], yaw, fly };
      e.state = W_STATES[stc] || 'idle';
      e.hp = (hp / 100) * e.maxHp;
      e.netT = performance.now();
    }
    for (const e of this.list.slice()) if (!seen.has(e.id)) this._remove(e);
  }
  _updateReplica(dt) {
    const p = this.game.player;
    this.dangerList = [];
    for (const e of this.list) {
      if (e.net) {
        const k = Math.min(1, dt * 8);
        const before = e.pos.slice();
        e.pos = e.pos.map((v, i) => v + (e.net.p[i] - v) * k);
        e.yaw = MathU.angleLerp(e.yaw, e.net.yaw, k);
        e.flyY += (e.net.fly - e.flyY) * k;
        e.speed = V3.dist2D(before, e.pos) / Math.max(dt, 1e-3);
      }
      e.td = V3.dist2D(e.pos, p.pos);
      if (e.td < 75) this._animate(e, dt); else this._pose(e);
      if ((e.S.type !== 'prey' || e.S.defensive) && ['alert', 'chase', 'attack', 'investigate', 'search'].includes(e.state) && e.td < 45) this.dangerList.push(e);
    }
    this._observe(dt);
  }
}
function S_isNightOnly(S) { return S.active === 'night' && S.type !== 'prey'; }

/* =========================================================
   TransportManager (Part 22): NPCs who drive.
   Each island can list NPC transport routes (TRANSPORT_ROUTES
   in vehicledata.js): an NPC leaves the survivors' camp at set
   hours in their own vehicle, follows a route planned over the
   terrain (A* on a coarse grid, avoiding water, steep ground,
   trees, rocks and buildings), parks at the destination for a
   while, drives back and parks at the camp again. While on the
   road the NPC's camp model is hidden and a seated copy drives.
   - schedule driven by the in-game clock: the same on every
     client, nothing is sent over the network
   - near you the vehicle really drives the path: it brakes and
     honks when you (or anything) stand in the way, and catches
     up afterwards; far away it jumps along the schedule once a
     second (cheap on phones)
   - NPC vehicles are not ownable, not enterable, not saved
   Owned by GameManager as game.transport.
   ========================================================= */
class TransportManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.stats = { near: 0, far: 0, planMs: 0 };
  }
  spawn() {
    this.despawn();
    const g = this.game, W = g.world, isl = W.def.id, N = g.npcs;
    const routes = TRANSPORT_ROUTES[isl] || [];
    const t0 = performance.now();
    for (const R of routes) {
      const npc = N.get(R.npc), T = VEHICLE_TYPES[R.type];
      if (!npc || !T || !N.camp) continue;
      const home = this._parkSpot(N.camp, T, 9, 17, 1), far = g.explore.anchors[R.to];
      if (!home || !far) continue;
      const dest = this._parkSpot(far, T, 4, 12, 2) || far;
      const path = this._plan(home, dest);
      if (!path || path.length < 2) continue;
      const len = path.reduce((a, p, i) => a + (i ? V3.dist2D(p, path[i - 1]) : 0), 0);
      const node = new Node(g.models.get('veh_' + R.type + '_' + R.paint.toString(16), () => Models[T.model](H(R.paint))));
      const wheels = T.wheels.map(([x, z]) => node.add(new Node(g.models.get('vwheel_' + T.wheelR + '_' + (T.wheelW || 0.3), () => Models.vWheel(T.wheelR, T.wheelW || 0.3)), { pos: [x, T.wheelR, z] })));
      W.root.add(node);
      const def = npc.def;
      const driver = new CharacterModel(g.renderer.gl, def.look[0], def.look[1], def.look[2], g.npcLife.lookFor(def));
      driver.root.visible = false;
      W.root.add(driver.root);
      const e = { R, T, npc, node, wheels, driver, path, len, home, dest, d: 0, dir: 1, pos: home.slice(), yaw: 0, pitch: 0, roll: 0, speed: 0, spin: 0, phase: 'home', cols: [], colAt: null, acc: 0, honkT: 0 };
      this.list.push(e);
      this._place(e, 0);
    }
    this.stats.planMs = Math.round((performance.now() - t0) * 10) / 10;
  }
  despawn() {
    const W = this.game.world;
    for (const e of this.list) {
      if (e.node.parent) e.node.parent.remove(e.node);
      if (e.driver.root.parent) e.driver.root.parent.remove(e.driver.root);
      e.driver.dispose();
      for (const c of e.cols) W.removeCollider(c);
      if (e.npc.onRoad) this._npcBack(e);
    }
    this.list = [];
  }
  /* a flat, free parking spot around a point */
  _parkSpot(c, T, r0, r1, seed) {
    const W = this.game.world, rng = MathU.rng(Math.round(c[0] * 7 + c[2] * 11) + seed * 97);
    for (let k = 0; k < 400; k++) {
      const a = rng() * Math.PI * 2, r = r0 + rng() * (r1 - r0) + k * 0.05; // widen the search if the area is crowded
      const x = c[0] + Math.cos(a) * r, z = c[2] + Math.sin(a) * r, h = W.heightAt(x, z);
      if (h < 0.6 || W.terrain.normalAt(x, z)[1] < 0.9) continue;
      if (W.nearbyColliders(x, z, T.len + 1.4).size) continue;
      if (this.game.resources.near(x, z).some((n) => Math.hypot(n.pos[0] - x, n.pos[2] - z) < T.len + 1.2)) continue;
      return [x, h, z];
    }
    return null;
  }
  /* A* over a 6 m grid; cells are blocked by water, steep slopes, colliders and resource nodes; the path is then shortened by line of sight */
  _plan(a, b) {
    const W = this.game.world, S = W.terrain.size, cs = 6, n = Math.floor(S / cs), half = S / 2;
    const ix = (x) => MathU.clamp(Math.floor((x + half) / cs), 0, n - 1), cx = (i) => -half + (i + 0.5) * cs;
    const free = new Map();
    const ok = (i, j) => {
      const k = j * n + i;
      if (free.has(k)) return free.get(k);
      const x = cx(i), z = cx(j), h = W.heightAt(x, z);
      let f = h > 0.45 && W.terrain.normalAt(x, z)[1] > 0.86;
      if (f) for (const c of W.nearbyColliders(x, z, 2.6)) if (!c.vehicle && (c.type !== 'circle' || Math.hypot(c.x - x, c.z - z) < c.r + 1.6)) { f = false; break; }
      if (f && this.game.resources.near(x, z).some((r) => r.qty > 0 && Math.hypot(r.pos[0] - x, r.pos[2] - z) < 2)) f = false;
      free.set(k, f);
      return f;
    };
    const si = ix(a[0]), sj = ix(a[2]), gi = ix(b[0]), gj = ix(b[2]);
    const key = (i, j) => j * n + i, open = [[0, si, sj]], gS = new Map([[key(si, sj), 0]]), from = new Map();
    const hf = (i, j) => Math.hypot(i - gi, j - gj);
    let found = false, iter = 0;
    while (open.length && iter++ < 6000) {
      let bi = 0; for (let q = 1; q < open.length; q++) if (open[q][0] < open[bi][0]) bi = q;
      const [, i, j] = open.splice(bi, 1)[0];
      if (i === gi && j === gj) { found = true; break; }
      const g0 = gS.get(key(i, j));
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
        if (!(ni === gi && nj === gj) && !ok(ni, nj)) continue;
        const dh = Math.abs(W.heightAt(cx(ni), cx(nj)) - W.heightAt(cx(i), cx(j)));
        const c = g0 + Math.hypot(di, dj) * (1 + dh * 0.8);
        const kk = key(ni, nj);
        if (c < (gS.has(kk) ? gS.get(kk) : Infinity)) { gS.set(kk, c); from.set(kk, key(i, j)); open.push([c + hf(ni, nj), ni, nj]); }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = key(gi, gj); k !== undefined; k = from.get(k)) { cells.unshift([cx(k % n), 0, cx(Math.floor(k / n))]); if (k === key(si, sj)) break; }
    const pts = [a.slice(), ...cells.slice(1, -1), b.slice()];
    // shorten: skip corners while the straight line stays on good ground
    const clear = (p, q) => { const L = V3.dist2D(p, q); for (let t = 2; t < L; t += 2) { const x = p[0] + ((q[0] - p[0]) * t) / L, z = p[2] + ((q[2] - p[2]) * t) / L; if (!ok(ix(x), ix(z))) return false; } return true; };
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !clear(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
    for (const p of out) p[1] = W.heightAt(p[0], p[2]);
    return out;
  }
  /* where along the route (metres) the schedule says the vehicle is, and what it is doing */
  _schedule(e) {
    const DN = this.game.dayNight, h = DN.time, secsPerHour = (this.game.dayMinutes() * 60) / 24;
    const legH = e.len / e.R.speed / secsPerHour;
    for (const d of e.R.depart) {
      if (h < d) continue;
      const t = h - d;
      if (t < legH) return { phase: 'out', d: (t / legH) * e.len };
      if (t < legH + e.R.park) return { phase: 'away', d: e.len };
      if (t < legH * 2 + e.R.park) return { phase: 'back', d: e.len - ((t - legH - e.R.park) / legH) * e.len };
    }
    return { phase: 'home', d: 0 };
  }
  _at(e, d) {
    const P = e.path;
    let acc = 0;
    for (let i = 1; i < P.length; i++) {
      const L = V3.dist2D(P[i - 1], P[i]);
      if (acc + L >= d || i === P.length - 1) { const k = L ? MathU.clamp((d - acc) / L, 0, 1) : 0; return { p: [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, 0, P[i - 1][2] + (P[i][2] - P[i - 1][2]) * k], yaw: Math.atan2(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]) }; }
      acc += L;
    }
    return { p: P[0].slice(), yaw: 0 };
  }
  _place(e, dt) {
    const W = this.game.world, T = e.T, at = this._at(e, e.d);
    e.pos[0] = at.p[0]; e.pos[2] = at.p[2];
    const yaw = at.yaw + (e.dir < 0 ? Math.PI : 0);
    e.yaw = dt ? MathU.angleLerp(e.yaw, yaw, Math.min(1, dt * 3)) : yaw;
    const f = [Math.sin(e.yaw), Math.cos(e.yaw)], r = [Math.cos(e.yaw), -Math.sin(e.yaw)];
    const hp = (dx, dz) => W.groundAt(e.pos[0] + f[0] * dz + r[0] * dx, e.pos[2] + f[1] * dz + r[1] * dx, 50);
    const hf = hp(0, T.len), hb = hp(0, -T.len), hl = hp(-0.8, 0), hr = hp(0.8, 0);
    e.pos[1] = Math.max((hf + hb) / 2, W.heightAt(e.pos[0], e.pos[2]));
    e.pitch = Math.atan2(hf - hb, 2 * T.len); e.roll = Math.atan2(hl - hr, 1.6);
    e.node.pos = e.pos.slice(); e.node.rot = [-e.pitch, e.yaw, e.roll];
    e.wheels.forEach((w, i) => { w.rot = [e.spin, 0, 0]; });
  }
  _npcAway(e) {
    const n = e.npc;
    if (n.away && !n.onRoad) return false; // on an expedition (world event)
    n.onRoad = e.R.id;
    this.game.npcs.setAway(n, true);
    return true;
  }
  _npcBack(e) {
    const n = e.npc, N = this.game.npcs;
    if (n.onRoad !== e.R.id) return;
    n.onRoad = null;
    const r = [Math.cos(e.yaw), -Math.sin(e.yaw)];
    n.pos = [e.home[0] + r[0] * (e.T.radius + 1), e.home[1], e.home[2] + r[1] * (e.T.radius + 1)];
    n.target = null; n.act = 'idle';
    N.setAway(n, false);
    N._place(n);
    n.tag.style.display = '';
  }
  update(dt) {
    const g = this.game, p = g.player;
    if (!p) return;
    let near = 0, far = 0;
    for (const e of this.list) {
      // a player's work assignment (Part 19) comes first: an NPC with a job stays at the camp (and comes straight back if out)
      const busy = e.npc.life && e.npc.life.assign && e.npc.life.assign.storage;
      const S = busy ? { phase: 'home', d: 0 } : this._schedule(e);
      const dist = V3.dist2D(e.pos, p.pos), isNear = dist < 120;
      e.acc += dt;
      if (!isNear && e.acc < 1 && !(busy && e.npc.onRoad)) { far++; continue; }
      const sdt = Math.min(e.acc, 2); e.acc = 0;
      isNear ? near++ : far++;
      const moving = S.phase === 'out' || S.phase === 'back';
      // the NPC leaves the camp when the trip starts and comes back when it is parked at home again
      if (S.phase !== 'home' && !e.npc.onRoad && !this._npcAway(e)) { e.phase = 'home'; continue; }
      if (S.phase === 'home' && e.npc.onRoad) { e.d = 0; e.dir = 1; this._place(e, 0); this._npcBack(e); }
      e.phase = S.phase;
      if (moving) e.dir = S.phase === 'out' ? 1 : -1;
      if (isNear && moving) {
        // drive for real: follow the schedule, but stop for anything in the way
        const f = [Math.sin(e.yaw), Math.cos(e.yaw)];
        let blocked = false;
        const look = e.T.len + 4;
        const obst = [p.pos, ...[...g.mp.remotes.values()].map((r) => r.pos), ...g.vehicles.list.map((v) => v.pos)];
        for (const o of obst) { const dx = o[0] - e.pos[0], dz = o[2] - e.pos[2], ahead = dx * f[0] + dz * f[1], side = Math.abs(dx * f[1] - dz * f[0]); if (ahead > 0 && ahead < look && side < e.T.radius + 0.9) { blocked = true; break; } }
        const want = blocked ? 0 : e.R.speed * (Math.abs(S.d - e.d) > 4 ? 1.25 : 1);
        e.speed += MathU.clamp(want - e.speed, -10 * sdt, 4 * sdt);
        if (blocked && (e.honkT -= sdt) <= 0) { e.honkT = 4; if (dist < 40) g.audio.sfx('horn'); }
        const step = e.speed * sdt;
        e.d = e.dir > 0 ? Math.min(e.d + step, S.d + 0.5, e.len) : Math.max(e.d - step, S.d - 0.5, 0); // never ahead of the schedule
        e.spin += step / e.T.wheelR;
        if (!blocked && Math.abs(S.d - e.d) > 60) e.d = S.d; // far behind after a long stop: jump ahead
      } else { e.d = S.d; e.speed = moving ? e.R.speed : 0; }
      this._place(e, isNear ? sdt : 0);
      // driver: seated while driving, standing by the vehicle while parked away, hidden at home (the NPC is in the camp)
      const D = e.driver;
      D.root.visible = e.phase !== 'home' && dist < 160;
      if (D.root.visible) {
        const fw = [Math.sin(e.yaw), Math.cos(e.yaw)], rt = [Math.cos(e.yaw), -Math.sin(e.yaw)], s = e.T.seat;
        if (moving) { D.play('drive'); D.root.pos = [e.pos[0] + rt[0] * s[0] + fw[0] * s[2], e.pos[1] + s[1] - 0.45, e.pos[2] + rt[1] * s[0] + fw[1] * s[2]]; D.root.rot = [-e.pitch, e.yaw, e.roll]; }
        else { D.play('use'); D.root.pos = [e.pos[0] - rt[0] * (e.T.radius + 0.8), e.pos[1], e.pos[2] - rt[1] * (e.T.radius + 0.8)]; D.root.rot = [0, e.yaw + Math.PI / 2, 0]; }
        D.setLod(CharacterModel.lodFor(dist));
        D.update(sdt, 0);
      }
      // collision with the player's vehicles and the player: a few circles, moved when it moves
      if (isNear && (!e.colAt || V3.dist2D(e.colAt, e.pos) > 0.6)) {
        const W = g.world;
        for (const c of e.cols) W.removeCollider(c);
        e.cols = []; e.colAt = e.pos.slice();
        const f = [Math.sin(e.yaw), Math.cos(e.yaw)];
        for (const k of [-1, 0, 1]) e.cols.push(W.addCollider({ type: 'circle', x: e.pos[0] + f[0] * e.T.len * 0.8 * k, z: e.pos[2] + f[1] * e.T.len * 0.8 * k, r: e.T.radius * 0.75, y0: e.pos[1] - 0.5, y1: e.pos[1] + 1.8, npcVehicle: true }));
      }
    }
    this.stats.near = near; this.stats.far = far;
  }
  /* look-only prompt: whose vehicle it is and what it is doing */
  interactables(pos, facing, out) {
    for (const e of this.list) {
      const d = V3.dist2D(e.pos, pos);
      if (d > e.T.len + e.T.radius + 1.6) continue;
      const what = { home: 'parked at the camp', out: `driving to ${this._toName(e)}`, away: `parked at ${this._toName(e)}`, back: 'driving back to the camp' }[e.phase];
      out.push({ key: 'npcveh' + e.R.id, name: `${e.npc.def.name}'s ${e.T.name}`, detail: `${e.R.label} — ${what}`, hint: `Leaves the camp at ${e.R.depart.map((h) => String(h).padStart(2, '0') + ':00').join(' and ')} · NPC vehicle (not for players)`, pos: e.pos, score: d - e.T.len + 0.5, actions: [] });
    }
  }
  _toName(e) { const L = this.game.world.locations.find((l) => l.id === e.R.to); return L ? L.name : 'the depot'; }
  /* for the map: routes and where the NPC vehicles are now */
  mapRoutes() { return this.list.map((e) => ({ id: e.R.id, label: e.R.label, npc: e.npc.def.name, npcId: e.npc.id, path: e.path, pos: e.pos, phase: e.phase, type: e.T.name, home: e.home, dest: e.dest })); }
}

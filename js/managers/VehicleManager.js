/* =========================================================
   VehicleManager (Part 5, extended in Part 22): every vehicle
   and boat in the world.
   Part 5: abandoned vehicles per island, restoration with real
   items, driving with terrain, water and collisions, storage,
   shared-world sync.
   Part 22 adds:
   - new types (pickup, utility vehicle, motorcycle, bicycle,
     canoe, fishing boat) with their own handling and purpose
   - driving physics: suspension (spring + damper body), jumps
     and landings, load, surface grip (sand / snow / rough /
     shallow water), two-wheel leaning, flat tires
   - boats float on the same waves the water shader draws
     (wind raises them), bow lift, roll in turns, passengers
   - engine status (off / running / stalled), ignition key,
     idle fuel use, low-fuel warnings, pedal and paddle power
   - damage: body, engine and per-tire condition; timed repairs
     with a repair animation; maintenance with real items
   - storage weight limits, fuel cans in and out (no fuel is
     created or lost), fuel drums, siphoning
   - cosmetic paint and decorations (appearance only)
   - ownership (claim, owner-only lock, give up), garages
     (store / retrieve), deployable bicycles and canoes
   - entry / exit animations, passenger seats in shared worlds
   ========================================================= */
const VEH_REPAIR = {
  land: { scrap: 4, nails: 4 },
  truck: { scrap: 4, nails: 4, metal_plate: 1 },
  boat: { planks: 6, nails: 4, rope: 1 },
};
const VEH_SERVICE = { scrap: 2, nails: 2 };
/* the water surface the renderer draws (same formula as the water vertex shader) */
function waterWave(x, z, t, wind) {
  return (Math.sin(x * 0.12 + t * 0.9) * 0.22 + Math.sin(z * 0.16 + t * 1.2) * 0.16 + Math.sin((x + z) * 0.31 + t * 1.9) * 0.06) * (0.6 + wind * 0.9);
}

class VehicleManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.saved = {};
    this.driving = null;
    this.riding = null;   // Part 22: { v, seat } as a passenger in someone else's vehicle
    this.trans = null;    // Part 22: getting in / out animation
    this.job = null;      // Part 22: a repair in progress
    this.engineOn = false;
    this.stalled = false;
    this.warned = 0;
    this.riders = {};     // vehicle id → { seat index: player id } (shared worlds)
  }
  get(id) { return this.list.find((v) => v.id === id); }
  type(v) { return VEHICLE_TYPES[v.st.type]; }
  motor(v) { return this.type(v).power === 'fuel'; }
  myId() { return this.game.net && this.game.net.me ? this.game.net.me.id : 'local'; }
  isMine(v) { const o = v.st.owner; return !!o && (o === this.myId() || (o === 'local' && !this.game.mp.inWorld)); }
  inGarage(v) { return !!v.st.garage; }

  /* ------------------------------------------------ state helpers */
  needWheels(v) { return this.type(v).wheels.length; }
  status(v) {
    const st = v.st, T = VEHICLE_TYPES[st.type], boat = T.kind === 'boat', motor = T.power === 'fuel';
    const checks = [];
    if (motor) checks.push({ id: 'lock', label: 'Unlocked', ok: !st.locked, part: st.locked ? 1 : 0, w: 1 });
    checks.push({ id: 'body', label: boat ? 'Hull repaired (≥ 50 %)' : motor ? 'Body repaired (≥ 50 %)' : 'Frame repaired (≥ 50 %)', ok: st.body >= 50, frac: Math.min(1, st.body / 50), w: 2 });
    if (motor) {
      checks.push({ id: 'engine', label: 'Working engine', ok: st.engine > 0, frac: st.engine > 0 ? 1 : 0, w: 2 });
      checks.push({ id: 'battery', label: 'Charged battery (≥ 10 %)', ok: st.battery !== null && st.battery >= 10, frac: st.battery === null ? 0 : Math.min(1, st.battery / 10), w: 1 });
    }
    if (!boat) checks.push({ id: 'wheels', label: `All wheels (${st.wheels}/${T.wheels.length})`, ok: st.wheels >= T.wheels.length, frac: st.wheels / T.wheels.length, w: 1 });
    for (const c of checks) if (c.frac === undefined) c.frac = c.ok ? 1 : 0;
    const tw = checks.reduce((a, c) => a + c.w, 0);
    const pct = Math.round((checks.reduce((a, c) => a + c.w * c.frac, 0) / tw) * 100);
    const usable = checks.every((c) => c.ok);
    const label = st.garage ? 'IN GARAGE' : st.locked && motor ? 'LOCKED' : usable ? (!motor || st.fuel > 0.05 ? 'USABLE' : 'NO FUEL') : 'DAMAGED';
    return { checks, pct, usable, label };
  }
  missingParts(v) {
    const T = this.type(v), st = v.st, out = [], motor = T.power === 'fuel';
    if (motor && st.locked) out.push(T.key ? ITEMS[T.key].name : 'Key');
    if (motor && st.engine <= 0) out.push(`${T.engineParts}× Engine Parts`);
    if (motor && (st.battery === null || st.battery < 10)) out.push('Car Battery');
    if (T.kind !== 'boat' && st.wheels < T.wheels.length) out.push(`${T.wheels.length - st.wheels}× Tire`);
    if (st.body < 50) out.push(T.kind === 'boat' ? 'Hull repair' : 'Body repair');
    return out;
  }
  storageUsed(v) { return v.storage.used(); }
  loadKg(v) { return vehLoadKg(v.storage.slots); }
  wheelHp(v, i) { const a = v.st.wheelHp; return a && a[i] !== undefined && a[i] !== null ? a[i] : 100; }
  flats(v) { let n = 0; for (let i = 0; i < v.st.wheels; i++) if (this.wheelHp(v, i) <= VEH_RULES.flatAt) n++; return n; }
  /* count vehicles across all islands (for quests): what = 'found' | 'restored' */
  count(what, o = {}) {
    const states = { ...this.saved };
    for (const v of this.list) states[v.id] = v.st;
    let n = 0;
    for (const id in states) {
      const st = states[id], T = VEHICLE_TYPES[st.type];
      if (!T) continue;
      if (o.vtype && st.type !== o.vtype) continue;
      if (o.kind && T.kind !== o.kind) continue;
      if (what === 'found' && st.found) n++;
      if (what === 'restored' && this.status({ st }).usable) n++;
    }
    return n;
  }
  /* your restored island-crossing boat at this island's dock: the boat, or null (no restored boat) / false (restored but not at the dock) */
  myBoat() {
    const dock = this.game.explore.dockLoc;
    let restored = null;
    for (const v of this.list) {
      const T = this.type(v);
      if (T.kind !== 'boat' || !T.travel || v.st.garage || !this.status(v).usable) continue;
      if (dock && V3.dist2D(v.pos, dock.pos) < 40) return v;
      restored = v;
    }
    return restored ? false : null;
  }

  /* ------------------------------------------------ spawning */
  restore(saved) { this.saved = saved ? JSON.parse(JSON.stringify(saved)) : {}; for (const id in this.saved) if (!VEHICLE_TYPES[this.saved[id].type]) delete this.saved[id]; }
  serialize() {
    for (const v of this.list) this.saved[v.id] = this._pack(v);
    return JSON.parse(JSON.stringify(this.saved));
  }
  _pack(v) {
    const st = v.st;
    return { ...st, pos: v.arrive ? null : v.pos.map((x) => Math.round(x * 100) / 100), yaw: Math.round(v.yaw * 1000) / 1000, storage: v.storage.serialize() };
  }
  spawn() {
    this.despawn();
    const g = this.game, W = g.world, isl = W.def.id;
    const content = ISLAND_CONTENT[isl];
    const ids = new Set();
    let boats = 0;
    for (const d of content.vehicles) {
      const id = isl + '_' + d.id;
      const st = this.saved[id];
      if (st && st.island !== isl) continue; // this vehicle sailed to another island
      ids.add(id);
      this._create(id, st || this._fresh(id, d), d, VEHICLE_TYPES[d.type].kind === 'boat' ? boats++ : 0);
    }
    // vehicles that arrived from other islands (your boat) and deployed bicycles / canoes
    for (const id in this.saved) if (!ids.has(id) && this.saved[id].island === isl) this._create(id, this.saved[id], null);
    // shared worlds: the server's copy wins (and adds vehicles other players deployed)
    if (g.mp.inWorld && g.mp.world && g.mp.world.vehicles) for (const id in g.mp.world.vehicles) {
      if (!this.get(id) && vehTypeOf(id) && g.mp.world.vehicles[id].crafted) this._create(id, { ...g.mp.world.vehicles[id] }, null);
      this.applyRemote(id, g.mp.world.vehicles[id]);
    }
  }
  despawn() {
    if (this.driving) this._endDrive(true);
    if (this.riding) this._endRide(true);
    this.job = null; this.trans = null;
    for (const v of this.list) { if (v.node.parent) v.node.parent.remove(v.node); this._setColliders(v, false); }
    this.list = [];
  }
  _fresh(id, d) {
    const s = VEHICLE_START[d.type], T = VEHICLE_TYPES[d.type];
    return { id, type: d.type, island: this.game.world.def.id, pos: null, yaw: null, body: s.body, engine: s.engine, battery: s.battery, wheels: s.wheels, fuel: s.fuel, locked: s.locked, found: false, storage: [], owner: null,
      wheelHp: T.wheels.map((_, i) => (i < s.wheels ? 62 + ((i * 7) % 20) : 100)), paint: null, decor: [], garage: null, ownerOnly: false };
  }
  _placeFresh(d, T, boatIdx = 0) {
    const g = this.game, W = g.world, Tr = W.terrain, E = g.explore;
    if (T.kind === 'boat') { const dk = E.dock; if (dk) return { pos: (boatIdx ? dk.moor2 : dk.moor).slice(), yaw: dk.yaw + Math.PI / 2 }; }
    const a = E.anchors[d.at] || W.spawn;
    const rng = MathU.rng(Math.round(a[0] * 13 + a[2] * 7) + 3 + (d.id === d.type ? 0 : 0) + d.type.length * 101);
    for (let k = 0; k < 300; k++) {
      const ang = rng() * Math.PI * 2, r = (d.at === 'spawn' ? 15 : 7) + rng() * (d.at === 'spawn' ? 14 : 6) + (k > 150 ? 6 : 0);
      const x = a[0] + Math.cos(ang) * r, z = a[2] + Math.sin(ang) * r, h = Tr.heightAt(x, z);
      if (h < 0.6 || Tr.normalAt(x, z)[1] < 0.93) continue;
      if (W.nearbyColliders(x, z, T.len + 1.2).size) continue;
      if (g.resources.near(x, z).some((n) => Math.hypot(n.pos[0] - x, n.pos[2] - z) < T.len + 1)) continue;
      if (this.list.some((o) => V3.dist2D(o.pos, [x, 0, z]) < T.len + this.type(o).len + 2)) continue;
      return { pos: [x, h, z], yaw: rng() * 6.28 };
    }
    return { pos: [a[0] + 8, Tr.heightAt(a[0] + 8, a[2]), a[2]], yaw: 0 };
  }
  _create(id, st, d, boatIdx = 0) {
    const g = this.game, W = g.world, T = VEHICLE_TYPES[st.type];
    st = { ...st };
    if (!st.pos) {
      const p = st.island === W.def.id && d ? this._placeFresh(d, T, boatIdx) : null;
      if (p) { st.pos = p.pos; st.yaw = p.yaw; }
      else { const dk = g.explore.dock; st.pos = dk ? dk.moor2.slice() : W.spawn.slice(); st.yaw = dk ? dk.yaw + Math.PI / 2 : 0; }
    }
    // Part 22 fields for older saves
    if (!Array.isArray(st.wheelHp) || st.wheelHp.length !== T.wheels.length) st.wheelHp = T.wheels.map(() => 100);
    if (!Array.isArray(st.decor)) st.decor = [];
    if (st.garage === undefined) st.garage = null;
    const M = g.models;
    const node = new Node(M.get('veh_' + st.type, () => Models[T.model](H(T.paint))));
    const wr = T.wheelR, ww = T.wheelW || 0.3;
    const wheels = T.wheels.map(([x, z]) => node.add(new Node(M.get('vwheel_' + wr + '_' + ww, () => Models.vWheel(wr, ww)), { pos: [x, wr, z] })));
    W.root.add(node);
    const storage = new Container(T.storage, T.name + ' storage');
    storage.maxWeight = T.maxLoad; // Part 22: storage weight limit
    storage.restore(st.storage);
    const v = { id, st, node, wheels, storage, pos: st.pos.slice(), yaw: st.yaw || 0, speed: 0, steer: 0, spin: 0, pitch: 0, roll: 0, cols: [], decor: [],
      vy: 0, sY: 0, sV: 0, pV: 0, rV: 0, air: false };
    delete st.storage;
    this.list.push(v);
    this._ground(v);
    this._applyLook(v);
    this._setColliders(v, !st.garage);
    return v;
  }
  /* body colour: Part 22 paint, else a Part 14 paint job, else the factory colour */
  _paintHex(v) {
    const T = this.type(v), st = v.st;
    if (st.paint && VEH_PAINT_BY_ID[st.paint]) return VEH_PAINT_BY_ID[st.paint].c;
    const skin = st.skin && COSMETIC_BY_ID[st.skin];
    return skin ? skin.v.paint : T.paint;
  }
  _applyLook(v) {
    const T = this.type(v), st = v.st, M = this.game.models;
    const hex = this._paintHex(v);
    const skin = !st.paint && st.skin && COSMETIC_BY_ID[st.skin];
    const meshKey = 'veh_' + st.type + (st.paint ? '_p' + st.paint : skin ? '_' + skin.id : ''); // Part 14 paint jobs keep their key
    if (v.meshKey !== meshKey) { v.meshKey = meshKey; v.node.mesh = M.get(meshKey, () => Models[T.model](H(hex))); }
    // wreck look until restored: rusty tint, missing wheels hidden
    const k = Math.min(1, st.body / 100);
    v.node.tint = this.status(v).usable ? [1, 1, 1] : [0.62 + 0.38 * k, 0.5 + 0.4 * k, 0.4 + 0.35 * k];
    v.wheels.forEach((w, i) => (w.visible = i < st.wheels));
    // Part 22: cosmetic decorations (child meshes; appearance only)
    const dk = (st.decor || []).join(',');
    if (v.decorKey !== dk) {
      v.decorKey = dk;
      for (const n of v.decor) v.node.remove(n);
      v.decor = [];
      for (const id of st.decor || []) {
        const D = VEH_DECOR_BY_ID[id];
        if (!D) continue;
        const at = this._decorAt(T, D.at);
        if (!at) continue;
        v.decor.push(v.node.add(new Node(M.get('dec_' + id, () => Models[D.model]()), { pos: at.p, rot: at.r || [0, 0, 0] })));
      }
    }
    v.node.visible = !st.garage;
  }
  _decorAt(T, at) {
    const boat = T.kind === 'boat', two = T.lean, s = T.seat;
    if (at === 'roof') return boat ? { p: [0, 1.7, -1.8] } : two ? null : { p: [0, T.roofY, T.roofZ || 0] };
    if (at === 'front') return boat || two ? null : { p: [0, 0.15, T.front + 0.05] };
    if (at === 'flag') return boat ? { p: [0.3, 0.6, -T.len - 0.2] } : two ? { p: [0, 0.75, -0.62] } : { p: [-0.75, T.roofY * 0.55, -T.len * 0.95] };
    if (at === 'body') return boat ? { p: [0, 0.7, T.len * 0.75] } : two ? { p: [0, 0.8, 0.45] } : { p: [0, T.roofY + 0.005, (T.roofZ || 0) - 0.2] };
    if (at === 'seat') return { p: [s[0], s[1] + 0.06, s[2] - 0.05] };
    if (at === 'dash') return boat ? { p: [s[0], s[1] + 1.0, s[2] + 0.6] } : two ? null : { p: [s[0] + 0.15, s[1] + 0.95, s[2] + 0.75] };
    return null;
  }
  _ground(v) {
    const T = this.type(v), W = this.game.world;
    if (T.kind === 'boat') this._float(v, 0, 1);
    else {
      const f = [Math.sin(v.yaw), Math.cos(v.yaw)], r = [Math.cos(v.yaw), -Math.sin(v.yaw)];
      const hp = (dx, dz) => W.groundAt(v.pos[0] + f[0] * dz + r[0] * dx, v.pos[2] + f[1] * dz + r[1] * dx, v.pos[1] + 1.2);
      const hf = hp(0, T.len), hb = hp(0, -T.len), hl = hp(-0.8, 0), hr = hp(0.8, 0);
      v.pos[1] = Math.max((hf + hb) / 2, W.groundAt(v.pos[0], v.pos[2], v.pos[1] + 1.2));
      v.pitch = Math.atan2(hf - hb, 2 * T.len);
      v.roll = T.lean ? 0.18 : Math.atan2(hl - hr, 1.6); // a parked two-wheeler leans on its stand
      if (W.heightAt(v.pos[0], v.pos[2]) < 0 && T.kind !== 'boat') v.pos[1] = Math.max(v.pos[1], W.heightAt(v.pos[0], v.pos[2]));
    }
    this._pose(v);
  }
  _pose(v) {
    v.node.pos = [v.pos[0], v.pos[1] + (v.sY || 0), v.pos[2]];
    v.node.rot = [-v.pitch, v.yaw, v.roll];
    const T = this.type(v);
    if (T.kind !== 'boat') v.wheels.forEach((w) => { w.pos[1] = T.wheelR - (v.sY || 0); });
  }
  /* Part 22: boats float on the rendered waves (bow / stern / sides sampled), with bow lift and roll in turns */
  _float(v, dt, snap) {
    const T = this.type(v), g = this.game, t = g.time, wind = g.weather ? g.weather.wind || 0 : 0.3;
    const f = [Math.sin(v.yaw), Math.cos(v.yaw)], r = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    const h = (dx, dz) => waterWave(v.pos[0] + f[0] * dz + r[0] * dx, v.pos[2] + f[1] * dz + r[1] * dx, t, wind);
    const hb = h(0, T.len), hs = h(0, -T.len), hp = h(-T.radius, 0), hsb = h(T.radius, 0);
    const lift = Math.max(0, v.speed) / T.maxSpeed;
    const draft = T.power === 'paddle' ? 0.12 : 0.05;
    const ty = (hb + hs + hp + hsb) / 4 + draft + lift * 0.08;
    const tp = Math.atan2(hb - hs, 2 * T.len) + lift * 0.07;
    const tr = Math.atan2(hp - hsb, 2 * T.radius) * 0.8 - (v.yawRate || 0) * Math.min(1, Math.abs(v.speed) / 6) * 0.12;
    if (snap || !dt) { v.pos[1] = ty; v.pitch = tp; v.roll = tr; return; }
    const k = Math.min(1, dt * 3.5);
    v.pos[1] += (ty - v.pos[1]) * k; v.pitch += (tp - v.pitch) * k; v.roll += (tr - v.roll) * k;
  }
  _setColliders(v, on) {
    const W = this.game.world;
    for (const c of v.cols) W.removeCollider(c);
    v.cols = [];
    if (!on || v.st.garage) return;
    const T = this.type(v), f = [Math.sin(v.yaw), Math.cos(v.yaw)];
    const n = T.len < 1.2 ? [0] : [-1, 0, 1];
    for (const s of n) v.cols.push(W.addCollider({ type: 'circle', x: v.pos[0] + f[0] * T.len * 0.8 * s, z: v.pos[2] + f[1] * T.len * 0.8 * s, r: T.radius * 0.75, y0: v.pos[1] - 0.5, y1: v.pos[1] + 1.8, vehicle: v.id }));
  }

  /* ------------------------------------------------ interaction provider */
  interactables(pos, facing, out) {
    const g = this.game;
    if (this.driving || this.riding || g.building.active) return;
    for (const v of this.list) {
      if (v.st.garage) continue;
      const T = this.type(v), dx = v.pos[0] - pos[0], dz = v.pos[2] - pos[2], d = Math.hypot(dx, dz);
      const reach = T.len + T.radius + (T.kind === 'boat' ? 3.2 : 1.6);
      if (d > reach || Math.abs(v.pos[1] - pos[1]) > 4) continue;
      const S = this.status(v), st = v.st;
      const acts = [];
      if (v.remoteDriver) {
        // Part 22: someone else drives it — ride along on a free seat
        const free = this.freeSeat(v);
        if (free >= 0) acts.push({ key: 'interact', label: 'Ride as passenger', run: () => { this.ride(v); return {}; } });
        out.push({ key: 'veh' + v.id, name: `${T.name} — driven by ${this._pname(v.remoteDriver)}`, detail: `${T.seats.length} passenger seat${T.seats.length === 1 ? '' : 's'} · ${free >= 0 ? 'seat free' : 'full'}`, hint: '', pos: v.pos, score: d - T.len, actions: acts });
        continue;
      }
      const miss = this.missingParts(v);
      if (S.usable) acts.push({ key: 'interact', label: T.kind === 'boat' ? 'Board & steer' : T.power === 'pedal' ? 'Get on & ride' : 'Enter & drive', run: () => this.enter(v) });
      else acts.push({ key: 'interact', label: st.locked && this.motor(v) ? 'Inspect (locked)' : 'Inspect & repair', run: () => { g.ui.vehicle.open(v); return {}; } });
      acts.push({ key: 'alt', label: 'Vehicle menu', run: () => { g.ui.vehicle.open(v); return {}; } });
      const own = st.owner ? (this.isMine(v) ? ' · yours' : ` · owned by ${this._pname(st.owner)}`) : '';
      out.push({
        key: 'veh' + v.id, name: `${T.name} — ${S.label}`,
        detail: this.motor(v) ? `Condition ${Math.round(st.body)}% · Engine ${Math.round(st.engine)}% · Fuel ${Math.floor(st.fuel)}/${T.fuelCap} L · Restored ${S.pct}%${own}` : `Condition ${Math.round(st.body)}% · ${T.cls}${own}`,
        hint: miss.length ? 'Missing: ' + miss.join(', ') : `Storage ${this.storageUsed(v)}/${T.storage} · ${this.loadKg(v)}/${T.maxLoad} kg`,
        pos: v.pos, score: d - T.len, actions: acts,
      });
    }
  }
  _pname(pid) {
    if (!pid) return '';
    if (pid === this.myId() || pid === 'local') return 'you';
    const r = this.game.mp.remotes.get(pid);
    return r && r.name ? r.name : 'another player';
  }

  /* ------------------------------------------------ restoration & maintenance (all real item costs) */
  canWork(v) {
    const g = this.game;
    if (v.remoteDriver) return 'Someone is driving this vehicle';
    if (v.st.ownerOnly && v.st.owner && !this.isMine(v)) return `Locked by its owner (${this._pname(v.st.owner)})`;
    if (g.mp.inWorld && !(g.mp.world && g.mp.world.canBuild)) return 'Only the world owner and players with building permission can work on vehicles here';
    return null;
  }
  nearGarage(v) {
    const B = this.game.building;
    for (const s of B.structures) {
      if (s.type !== 'garage' || !s.done) continue;
      const dx = v.pos[0] - s.pos[0], dz = v.pos[2] - s.pos[2], c = Math.cos(s.rot), sn = Math.sin(s.rot);
      const lx = c * dx - sn * dz, lz = sn * dx + c * dz;
      if (Math.abs(lx) < 3.3 && Math.abs(lz) < 3.9) return s;
    }
    return null;
  }
  nearDrum(v, need = 0.1) {
    let best = null;
    for (const s of this.game.building.structures) if (s.type === 'fuel_drum' && s.done && (s.liters || 0) >= need && V3.dist2D(s.pos, v.pos) <= VEH_RULES.drumRange + this.type(v).len && (!best || s.liters > best.liters)) best = s;
    return best;
  }
  actions(v) {
    const g = this.game, inv = g.inventory, T = this.type(v), st = v.st, E = g.explore, motor = T.power === 'fuel';
    const garage = this.nearGarage(v);
    const hasHammer = !!garage || this.game.building.hasHammer();
    const noHammer = garage ? null : 'Requires a Stone Hammer in your backpack (or work in a garage)';
    const repairCost = T.kind === 'boat' ? VEH_REPAIR.boat : st.type === 'truck' ? VEH_REPAIR.truck : !motor ? { planks: 2, nails: 2 } : VEH_REPAIR.land;
    const list = [];
    const A = (id, label, cost, ok, why, run, o = {}) => list.push({ id, label, cost, ok: ok && !why, why, run, ...o });
    if (motor && st.locked) A('unlock', `Unlock with ${ITEMS[T.key].name}`, null, inv.count(T.key) > 0, inv.count(T.key) > 0 ? null : `Find the ${ITEMS[T.key].name} while exploring`, () => this._commit(v, { locked: false }, null, `🔓 ${T.name} unlocked`), { tab: 'repair' });
    if (st.body < 100) A('body', `${T.kind === 'boat' ? 'Repair hull' : motor ? 'Repair body' : 'Repair frame'} (+25 %)`, repairCost, inv.has(repairCost) && hasHammer, !hasHammer ? noHammer : !inv.has(repairCost) ? 'Missing materials' : null, () => this._commit(v, { body: Math.min(100, st.body + 25) }, repairCost, `🔧 ${T.kind === 'boat' ? 'Hull' : 'Body'} ${Math.min(100, st.body + 25)}%`), { timed: true, tab: 'repair' });
    if (motor && st.engine <= 0) {
      const cost = { engine_part: T.engineParts };
      const why = !E.flag('mechanic') ? 'Learn engine repair first: finish Rusty\'s quest "Wheels in the Sand"' : !inv.has(cost) ? `Needs ${T.engineParts}× Engine Parts` : null;
      A('engine', 'Rebuild engine', cost, !why, why, () => this._commit(v, { engine: 100 }, cost, '⚙ Engine rebuilt'), { timed: true, tab: 'repair' });
    } else if (motor && st.engine < 100) A('service', 'Service engine (+35 %)', VEH_SERVICE, inv.has(VEH_SERVICE) && hasHammer, !hasHammer ? noHammer : !inv.has(VEH_SERVICE) ? 'Missing materials' : null, () => this._commit(v, { engine: Math.min(100, st.engine + 35) }, VEH_SERVICE, `⚙ Engine ${Math.min(100, Math.round(st.engine + 35))}%`), { timed: true, tab: 'repair' });
    if (motor && (st.battery === null || st.battery < 60)) A('battery', st.battery === null ? 'Install battery' : 'Replace battery', { car_battery: 1 }, inv.count('car_battery') > 0, inv.count('car_battery') ? null : 'Needs a Car Battery', () => this._commit(v, { battery: 100 }, { car_battery: 1 }, '🔋 Battery installed (100 %)'), { timed: true, tab: 'repair' });
    if (T.kind !== 'boat' && st.wheels < T.wheels.length) A('wheel', `Fit a tire (${st.wheels}/${T.wheels.length})`, { tire: 1 }, inv.count('tire') > 0, inv.count('tire') ? null : 'Needs a Tire', () => { const hp = (st.wheelHp || []).slice(); hp[st.wheels] = 100; return this._commit(v, { wheels: st.wheels + 1, wheelHp: hp }, { tire: 1 }, `🛞 Tire fitted (${st.wheels + 1}/${T.wheels.length})`); }, { timed: true, tab: 'repair' });
    // Part 22: tire condition — patch a worn or flat tire
    for (let i = 0; i < Math.min(st.wheels, T.wheels.length); i++) {
      const hp = this.wheelHp(v, i);
      if (hp >= 95) continue;
      A('patch' + i, `Patch ${this.wheelName(v, i)} tire (${Math.round(hp)}% → 100%)`, { tire_patch: 1 }, inv.count('tire_patch') > 0, inv.count('tire_patch') ? null : 'Needs a Tire Patch Kit (workbench)', () => { const a = (st.wheelHp || []).slice(); a[i] = 100; return this._commit(v, { wheelHp: a }, { tire_patch: 1 }, `🛞 ${this.wheelName(v, i)} tire patched`); }, { timed: true, tab: 'repair', wheel: i });
    }
    // Part 14: paint job — cycles through the paint jobs you own for this kind of vehicle (appearance only)
    const paints = this.paintJobs(v);
    if (paints.length) { const nxt = this.nextPaint(v); A('paint', `🎨 Paint job: ${nxt ? COSMETIC_BY_ID[nxt].name : 'Factory colour'}`, null, true, null, () => this._commit(v, { skin: nxt, paint: null }, null, `🎨 ${nxt ? COSMETIC_BY_ID[nxt].name : 'Factory colour'}`, true), { tab: 'custom' }); }
    // fuel (Part 22: the empty can comes back; fill up with several cans; fuel drums; siphon into an empty can)
    if (motor) {
      const room = T.fuelCap - st.fuel, cans = inv.count('fuel_can'), L = VEH_RULES.canLiters;
      if (room > 1) A('fuel', `Refuel (+${L} L)`, { fuel_can: 1 }, cans > 0, cans ? null : 'Needs a Fuel Can', () => this._commit(v, { fuel: Math.min(T.fuelCap, st.fuel + L) }, { fuel_can: 1 }, `⛽ Fuel ${Math.floor(Math.min(T.fuelCap, st.fuel + L))}/${T.fuelCap} L`, false, { fuel_can_empty: 1 }), { tab: 'fuel', quick: true });
      const n = Math.min(cans, Math.ceil(room / L));
      if (room > L && n > 1) A('fuel_fill', `Fill up (${n} cans, +${Math.min(room, n * L).toFixed(0)} L)`, { fuel_can: n }, true, null, () => this._commit(v, { fuel: Math.min(T.fuelCap, st.fuel + n * L) }, { fuel_can: n }, `⛽ Tank ${Math.floor(Math.min(T.fuelCap, st.fuel + n * L))}/${T.fuelCap} L`, false, { fuel_can_empty: n }), { tab: 'fuel', quick: true });
      const drum = this.nearDrum(v);
      if (room > 0.5) A('drum', drum ? `Refuel from the fuel drum (${Math.floor(drum.liters)} L in it)` : 'Refuel from a fuel drum', null, !!drum, drum ? null : `Park within ${VEH_RULES.drumRange} m of a fuel drum that has fuel`, () => this.fromDrum(v, drum), { tab: 'fuel', quick: true });
      if (st.fuel >= L) A('siphon', `Siphon ${L} L into an empty can`, { fuel_can_empty: 1 }, inv.count('fuel_can_empty') > 0, inv.count('fuel_can_empty') ? null : 'Needs an Empty Fuel Can', () => this._commit(v, { fuel: st.fuel - L }, { fuel_can_empty: 1 }, `⛽ Filled a fuel can (${Math.floor(st.fuel - L)} L left in the tank)`, false, { fuel_can: 1 }), { tab: 'fuel', quick: true });
    }
    return list;
  }
  wheelName(v, i) { const T = this.type(v), w = T.wheels[i]; if (!w) return 'Spare'; if (T.wheels.length === 2) return i === 0 ? 'Front' : 'Rear'; return (w[1] > 0 ? 'Front' : w[1] < -1.5 && T.wheels.length > 4 ? 'Rear' : i >= T.wheels.length - 2 ? 'Rear' : 'Middle') + (w[0] < 0 ? '-left' : '-right'); }
  async doAction(v, id) {
    const a = this.actions(v).find((x) => x.id === id);
    if (!a) return { error: 'Not available' };
    const block = this.canWork(v);
    if (block) return { error: block };
    if (!a.ok) return { error: a.why || 'Not possible' };
    if (this.job) return { error: 'Already working on a repair' };
    if (a.timed) return this._timed(v, a);
    if (this.game.player && this.game.player.act) this.game.player.act('use', 0.8);
    return a.run();
  }
  /* Part 22: repairs take time — the survivor kneels and works on the vehicle (half the time in a garage) */
  _timed(v, a) {
    const g = this.game, p = g.player, dur = VEH_RULES.repairSecs * (this.nearGarage(v) ? 0.5 : 1);
    return new Promise((resolve) => {
      this.job = { v, a, t: 0, dur, resolve, hit: 0 };
      if (p) { p.yaw = Math.atan2(v.pos[0] - p.pos[0], v.pos[2] - p.pos[2]); p.act('fix', dur + 0.2); }
      g.audio.sfx('wrench');
    });
  }
  _jobTick(dt) {
    const J = this.job, g = this.game, p = g.player;
    if (!J) return;
    if (this.driving || !this.list.includes(J.v) || (p && p.dead)) { this.job = null; g.ui.setProgress(null); J.resolve({ error: 'Repair interrupted' }); return; }
    J.t += dt;
    if (p && p.act && p.actAnim !== 'fix') p.act('fix', J.dur - J.t + 0.2);
    if (J.t - J.hit > 0.45) { J.hit = J.t; g.audio.sfx('wrench'); }
    g.ui.setProgress(`🔧 ${J.a.label}  ${Math.floor((J.t / J.dur) * 100)}%`, Math.min(1, J.t / J.dur));
    if (g.ui.openWindow === 'panel-vehicle' && (J._r = (J._r || 0) + dt) > 0.2) { J._r = 0; g.ui.vehicle.render(); }
    if (J.t >= J.dur) {
      this.job = null; g.ui.setProgress(null);
      const a = this.actions(J.v).find((x) => x.id === J.a.id);
      if (!a || !a.ok) { J.resolve({ error: (a && a.why) || 'Missing materials' }); return; }
      Promise.resolve(a.run()).then((r) => { J.resolve(r); if (g.ui.vehicle && g.ui.vehicle.v === J.v) g.ui.vehicle.render(); });
    }
  }
  /* apply a change; in shared worlds only after the server confirms. Items are consumed only on success; `give` comes back (empty cans, filled cans). */
  paintJobs(v) { const slot = this.type(v).kind === 'boat' ? 'veh_boat' : 'veh_land'; return COSMETICS.filter((c) => c.slot === slot && this.game.cos.cos.has(c.id)); }
  nextPaint(v) { const list = [null, ...this.paintJobs(v).map((c) => c.id)]; return list[(list.indexOf(v.st.skin || null) + 1) % list.length]; }
  async _commit(v, changes, cost, msg, cosmetic, give) {
    const g = this.game, inv = g.inventory;
    if (cost && !inv.has(cost)) return { error: 'Missing materials' };
    if (give && !inv.bag.canAdd(give)) return { error: 'No room in your backpack' };
    const before = this.status(v).usable;
    const next = { ...v.st, ...changes };
    if (!next.owner && !cosmetic && this.status({ st: next }).usable) next.owner = this.myId(); // restoring a vehicle makes it yours
    if (g.mp.inWorld) {
      try { await g.mp.req('vehicle_sync', { id: v.id, st: this._wire(v, next) }); }
      catch (e) { return { error: e.message }; }
    }
    if (cost) inv.consume(cost);
    if (give) { inv.bag.add(give); inv.changed(); }
    Object.assign(v.st, changes);
    if (!v.st.owner && next.owner) v.st.owner = next.owner;
    this._applyLook(v);
    if (!cosmetic) { g.stats('vehicle_repairs', 1); g.prog.onVehicle(v.type); }
    g.audio.sfx(changes.fuel !== undefined ? 'pour' : changes.locked === false ? 'door' : cosmetic ? 'click' : 'build');
    g.ui.toast(msg, 'good');
    if (!before && this.status(v).usable) {
      g.ui.toast(`✅ ${this.type(v).name} is restored and ready! (E to ${this.type(v).kind === 'boat' ? 'board' : 'drive'})`, 'good', true);
      g.audio.sfx('reward');
      g.stats('vehicles_restored', 1);
      g.stats('restored_' + v.st.type, 1);
    }
    if (changes.wheelHp && !changes.wheels) g.stats('tires_patched', 1);
    if (cost && cost.fuel_can) g.stats('refuels', 1);
    g.quests.check();
    g.saveGame();
    return { ok: true };
  }
  _wire(v, st) {
    return { type: st.type, island: st.island, body: st.body, engine: st.engine, battery: st.battery, wheels: st.wheels, fuel: Math.round(st.fuel * 10) / 10, locked: st.locked, owner: st.owner || null, skin: st.skin || null,
      pos: v.pos.map((x) => Math.round(x * 100) / 100), yaw: Math.round(v.yaw * 1000) / 1000,
      wheelHp: (st.wheelHp || []).map((x) => Math.round(x)), paint: st.paint || null, decor: st.decor || [], garage: st.garage || null, ownerOnly: !!st.ownerOnly, crafted: !!st.crafted };
  }
  applyRemote(id, st) {
    const v = this.get(id);
    if (!v || !st) return;
    for (const k of ['body', 'engine', 'battery', 'wheels', 'fuel', 'locked', 'owner', 'skin', 'wheelHp', 'paint', 'decor', 'garage', 'ownerOnly', 'crafted']) if (st[k] !== undefined) v.st[k] = st[k];
    if (st.pos && this.driving !== v) { v.pos = st.pos.slice(); v.yaw = st.yaw || 0; this._ground(v); this._setColliders(v, !v.st.garage && !v.remoteDriver); }
    this._applyLook(v);
    if (this.game.ui.vehicle && this.game.ui.vehicle.v === v) this.game.ui.vehicle.render();
  }
  async openStorage(v) {
    const g = this.game;
    if (v.st.locked && this.motor(v)) return g.ui.toast('The vehicle is locked', 'warn');
    if (v.st.ownerOnly && v.st.owner && !this.isMine(v)) return g.ui.toast('Locked by its owner', 'warn');
    if (g.mp.inWorld) return g.mp.openVehicleStorage(v);
    g.ui.toggleInventory(v.storage);
  }

  /* ------------------------------------------------ Part 22: fuel drums */
  async fromDrum(v, drum) {
    const g = this.game, T = this.type(v);
    const L = Math.min(drum.liters, T.fuelCap - v.st.fuel);
    if (L <= 0.05) return { error: 'The tank is full' };
    if (g.mp.inWorld) {
      try { const r = await g.mp.req('fuel_drum', { id: drum.id, op: 'tank', veh: v.id, liters: Math.round(L * 10) / 10 }); drum.liters = r.liters; v.st.fuel = r.fuel; }
      catch (e) { return { error: e.message }; }
    } else { drum.liters -= L; v.st.fuel += L; }
    g.audio.sfx('pour'); g.stats('refuels', 1);
    g.ui.toast(`⛽ +${L.toFixed(1)} L from the drum · tank ${Math.floor(v.st.fuel)}/${T.fuelCap} L`, 'good');
    g.saveGame();
    return { ok: true };
  }
  /* pour a can in (+20 L) or fill an empty can (−20 L); the can is swapped, so fuel is never created or lost */
  async drumOp(drum, op) {
    const g = this.game, inv = g.inventory, L = VEH_RULES.canLiters, cap = VEH_RULES.drumCap, lv = drum.liters || 0;
    const cost = op === 'pour' ? { fuel_can: 1 } : { fuel_can_empty: 1 }, give = op === 'pour' ? { fuel_can_empty: 1 } : { fuel_can: 1 };
    if (!inv.has(cost)) return { error: op === 'pour' ? 'You have no full fuel can' : 'You have no empty fuel can' };
    if (op === 'pour' && lv + L > cap + 0.01) return { error: 'The drum is full' };
    if (op === 'fill' && lv < L) return { error: `The drum needs at least ${L} L` };
    if (!inv.bag.canAdd(give)) return { error: 'No room in your backpack' };
    if (g.mp.inWorld) { try { const r = await g.mp.req('fuel_drum', { id: drum.id, op }); drum.liters = r.liters; } catch (e) { return { error: e.message }; } }
    else drum.liters = lv + (op === 'pour' ? L : -L);
    inv.consume(cost); inv.bag.add(give); inv.changed();
    g.audio.sfx('pour');
    if (g.player && g.player.act) g.player.act('use', 0.8);
    g.saveGame();
    return { ok: true, msg: op === 'pour' ? `⛽ Poured ${L} L in (${Math.floor(drum.liters)}/${cap} L)` : `⛽ Filled a can (${Math.floor(drum.liters)} L left)` };
  }

  /* ------------------------------------------------ Part 22: customization (appearance only) */
  async paintTo(v, colorId) {
    const block = this.canWork(v); if (block) return { error: block };
    if (colorId && !VEH_PAINT_BY_ID[colorId]) return { error: 'Unknown colour' };
    if ((v.st.paint || null) === (colorId || null)) return { error: 'Already this colour' };
    const r = await this._commit(v, { paint: colorId || null }, colorId ? { paint_can: 1 } : null, colorId ? `🎨 Painted ${VEH_PAINT_BY_ID[colorId].name}` : '🎨 Back to the factory colour', true);
    if (r.ok) { this.game.stats('vehicle_paints', 1); if (this.game.player) this.game.player.act('use', 1); }
    return r;
  }
  async decorate(v, id) {
    const block = this.canWork(v); if (block) return { error: block };
    const D = VEH_DECOR_BY_ID[id], T = this.type(v);
    if (!D || !D.kinds.includes(vehDecorKind(T)) || !this._decorAt(T, D.at)) return { error: 'Does not fit this vehicle' };
    const has = (v.st.decor || []).includes(id);
    const decor = has ? v.st.decor.filter((x) => x !== id) : [...(v.st.decor || []), id];
    const r = await this._commit(v, { decor }, has ? null : D.cost, has ? `Removed ${D.name}` : `✨ ${D.name} added`, true);
    if (r.ok && !has) this.game.stats('vehicle_decor', 1);
    return r;
  }

  /* ------------------------------------------------ Part 22: ownership */
  async setOwnerOnly(v, on) {
    if (!this.isMine(v)) return { error: 'Only the owner can do that' };
    return this._commit(v, { ownerOnly: !!on }, null, on ? '🔒 Only you can drive and open this vehicle now' : '🔓 Others with permission may use it again', true);
  }
  async claim(v) {
    if (v.st.owner) return { error: 'It already has an owner' };
    if (!this.status(v).usable) return { error: 'Restore it first' };
    const b = this.canWork(v); if (b) return { error: b };
    return this._commit(v, { owner: this.myId() }, null, `🔑 ${this.type(v).name} is yours`, true);
  }
  async release(v) {
    if (!this.isMine(v)) return { error: 'Only the owner can do that' };
    return this._commit(v, { owner: null, ownerOnly: false }, null, 'You gave up ownership', true);
  }
  /* all vehicles you own, on every island (for the My Vehicles list and the map) */
  owned() {
    const out = [];
    for (const v of this.list) if (this.isMine(v)) out.push({ id: v.id, st: v.st, pos: v.pos, here: true, v });
    for (const id in this.saved) if (!this.get(id)) { const st = this.saved[id]; if (st.owner && (st.owner === this.myId() || st.owner === 'local')) out.push({ id, st, pos: st.pos, here: false }); }
    return out;
  }

  /* ------------------------------------------------ Part 22: garages */
  garages() { return this.game.building.structures.filter((s) => s.type === 'garage' && s.done); }
  storedIn(gs) { return this.list.filter((v) => v.st.garage === gs.id); }
  async store(v, gs) {
    const g = this.game, P = BUILD_PIECES.find((p) => p.id === 'garage');
    if (this.type(v).kind === 'boat') return { error: 'Boats moor at the dock — garages are for land vehicles' };
    if (!this.isMine(v) && !(v.st.owner === null && !g.mp.inWorld)) return { error: 'Only the owner can store this vehicle' };
    if (v.remoteDriver || this.driving === v) return { error: 'Someone is in it' };
    if (V3.dist2D(v.pos, gs.pos) > 14) return { error: 'Park it at the garage first' };
    if (this.storedIn(gs).length >= P.garage) return { error: `This garage is full (${P.garage} vehicles)` };
    const r = await this._commit(v, { garage: gs.id, owner: v.st.owner || this.myId() }, null, `🅿 ${this.type(v).name} stored in the garage`, true);
    if (r.ok) { this._setColliders(v, false); this._applyLook(v); g.stats('garage_stores', 1); }
    return r;
  }
  bay(gs, i) { const c = Math.cos(gs.rot), s = Math.sin(gs.rot), lx = i ? 1.5 : -1.5, lz = 0.3; return [gs.pos[0] + c * lx + s * lz, gs.pos[1], gs.pos[2] - s * lx + c * lz]; }
  async retrieve(v, gs) {
    if (!this.isMine(v) && v.st.owner) return { error: 'Only the owner can take this vehicle out' };
    const used = this.list.filter((o) => o !== v && !o.st.garage && V3.dist2D(o.pos, gs.pos) < 4.5).map((o) => o.pos);
    let p = this.bay(gs, 0);
    if (used.some((u) => V3.dist2D(u, p) < 2.2)) p = this.bay(gs, 1);
    if (used.some((u) => V3.dist2D(u, p) < 2.2)) return { error: 'Both bays are blocked — move the parked vehicle first' };
    v.pos = p.slice(); v.yaw = gs.rot; // nose out of the open front
    this._ground(v);
    const r = await this._commit(v, { garage: null }, null, `🚗 ${this.type(v).name} is ready in the garage bay`, true);
    if (r.ok) { this._applyLook(v); this._setColliders(v, true); }
    return r;
  }
  /* vehicles parked inside a garage's bay (not stored) */
  parkedAt(gs) { return this.list.filter((v) => !v.st.garage && this.nearGarage(v) === gs); }

  /* ------------------------------------------------ Part 22: deploy / pack bicycles and canoes */
  async deploy(itemId) {
    const g = this.game, inv = g.inventory, type = ITEMS[itemId] && ITEMS[itemId].deploys, T = VEHICLE_TYPES[type], p = g.player, W = g.world;
    if (!T || !inv.count(itemId)) return { error: 'Nothing to set up' };
    if (this.driving || this.riding) return { error: 'Get out first' };
    if (g.mp.inWorld && !(g.mp.world && g.mp.world.canBuild)) return { error: 'You need building permission in this world' };
    const mine = this.list.filter((v) => v.st.crafted && this.isMine(v)).length;
    if (mine >= VEH_RULES.maxCrafted) return { error: `You can have ${VEH_RULES.maxCrafted} bicycles / canoes set up at once — pack one up first` };
    // find a spot: beside you on flat ground (bicycle), or on the water just off the shore (canoe)
    let spot = null;
    const f = p.facing || [Math.sin(p.yaw), 0, Math.cos(p.yaw)];
    for (let r = 2; r <= 9 && !spot; r += 0.5) for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 3.14]) {
      const yaw = Math.atan2(f[0], f[2]) + a, x = p.pos[0] + Math.sin(yaw) * r, z = p.pos[2] + Math.cos(yaw) * r, h = W.heightAt(x, z);
      if (T.kind === 'boat' ? h > -0.7 : (h < 0.3 || W.terrain.normalAt(x, z)[1] < 0.9)) continue;
      if ([...W.nearbyColliders(x, z, T.len + 0.6)].some((c) => c.type !== 'circle' || Math.hypot(c.x - x, c.z - z) < c.r + T.radius)) continue;
      spot = [x, T.kind === 'boat' ? 0 : W.groundAt(x, z, p.pos[1] + 2), z]; break;
    }
    if (!spot) return { error: T.kind === 'boat' ? 'Stand at the shore, facing the water' : 'No flat space here' };
    const tag = Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, 'x').padEnd(6, '0');
    const id = `${W.def.id}_${type}_${tag}`;
    const s0 = VEHICLE_START[type];
    const st = { id, type, island: W.def.id, pos: spot, yaw: Math.atan2(f[0], f[2]) + Math.PI / 2, body: s0.body, engine: s0.engine, battery: s0.battery, wheels: s0.wheels, fuel: 0, locked: false, found: true, storage: [], owner: this.myId(), crafted: true,
      wheelHp: T.wheels.map(() => 100), paint: null, decor: [], garage: null, ownerOnly: false };
    if (g.mp.inWorld) { try { await g.mp.req('vehicle_deploy', { id, st: this._wire({ pos: spot, yaw: st.yaw }, st) }); } catch (e) { return { error: e.message }; } }
    inv.bag.remove(itemId, 1); inv.changed();
    this._create(id, st, null);
    g.audio.sfx('build'); g.stats('vehicles_deployed', 1);
    if (p.act) p.act('use', 1);
    g.saveGame();
    return { ok: true, id };
  }
  async pack(v) {
    const g = this.game, T = this.type(v), inv = g.inventory;
    if (!v.st.crafted || !T.craft) return { error: 'Only bicycles and canoes can be packed up' };
    if (!this.isMine(v)) return { error: 'Only the owner can pack it up' };
    if (v.remoteDriver || this.driving === v) return { error: 'Someone is using it' };
    if (v.storage.used()) return { error: 'Empty its storage first' };
    if (!inv.bag.canAdd({ [T.craft]: 1 })) return { error: 'No room in your backpack' };
    if (g.mp.inWorld) { try { await g.mp.req('vehicle_pack', { id: v.id }); } catch (e) { return { error: e.message }; } }
    this._remove(v);
    // the item keeps no extra value: damage is repaired on the next set-up only if the frame was fine
    inv.bag.add({ [T.craft]: 1 }); inv.changed();
    g.audio.sfx('pickup');
    g.saveGame();
    return { ok: true };
  }
  _remove(v) {
    if (v.node.parent) v.node.parent.remove(v.node);
    this._setColliders(v, false);
    this.list = this.list.filter((x) => x !== v);
    delete this.saved[v.id];
    if (this.game.ui.vehicle && this.game.ui.vehicle.v === v && this.game.ui.openWindow === 'panel-vehicle') this.game.ui.closeWindow(true);
  }

  /* ------------------------------------------------ driving */
  async enter(v) {
    const g = this.game, S = this.status(v), T = this.type(v);
    if (v.st.garage) return { error: 'It is stored in the garage — take it out first' };
    if (!S.usable) { g.ui.vehicle.open(v); return { error: 'Not restored yet' }; }
    const block = this.canWork(v);
    if (block) return { error: block };
    if (this.driving || this.riding) return { error: 'You are already in a vehicle' };
    if (g.mp.inWorld) { try { await g.mp.req('vehicle_enter', { id: v.id }); } catch (e) { return { error: e.message }; } }
    this.driving = v;
    document.body.classList.add('driving'); if (g.touch) { g.touch.driveMode('drive'); g.touch.layoutHud(); } // Part 13 / 22
    this.game.prog.onVehicle(v.type); // Part 12: vehicles discovered
    this.stalled = false; this.warned = 0;
    this.engineOn = false;
    if (this.motor(v) && v.st.fuel > 0 && g.save.settings.vehAutoEngine !== false) this.startEngine(true);
    this._setColliders(v, false);
    v.speed = 0; v.steer = 0; v.vy = 0; v.air = false;
    this._lastMouse = 0;
    g.camera.targetDist = T.cam * g.save.settings.vehCamDist; // Part 13: vehicle camera distance
    const p = g.player;
    // Part 22: getting in — the survivor steps to the seat and sits down
    this.trans = { kind: 'in', t: 0, dur: 0.45, from: p.pos.slice(), v };
    p.vel = [0, 0, 0];
    p.driving = v;
    if (this.motor(v)) g.audio.engine(true, T.kind === 'boat' ? 'boat' : T.lean ? 'bike' : T.kind);
    const k = kbk; // Part 13: the player's own bindings (touch: joystick)
    const icon = T.kind === 'boat' ? '⛵' : T.lean ? '🏍' : '🚙';
    g.ui.toast(g.touch && g.touch.active ? `${icon} ⏫ gas · ⏬ brake · ${g.save.settings.touchSteer === 'buttons' ? '◀ ▶' : 'joystick'} steers · ✋ exits` : `${icon} ${k('vAccel')} accelerate · ${k('vBrake')} brake/reverse · ${k('vLeft')}/${k('vRight')} steer · ${k('vHandbrake')} handbrake · ${this.motor(v) ? k('vEngine') + ' engine · ' : ''}${k('vExit')} exit`, 'info', true);
    if (this.motor(v) && v.st.fuel <= 0) g.ui.toast('⛽ The tank is empty — refuel before you can move', 'warn');
    g.ui.vehicleHud(true);
    g.stats('drives', 1);
    g.stats('drove_' + v.st.type, 1);
    return {};
  }
  /* ignition: needs fuel, a working engine and a charged battery (cranking uses a little battery) */
  startEngine(quiet) {
    const g = this.game, v = this.driving;
    if (!v || !this.motor(v)) return false;
    const st = v.st;
    if (this.engineOn) { this.engineOn = false; g.audio.engineSet(0, 0, false); g.ui.toast('🔑 Engine off', 'info'); return false; }
    if (st.fuel <= 0) { g.ui.toast('⛽ No fuel', 'warn'); g.audio.sfx('error'); return false; }
    if (st.engine <= 0) { g.ui.toast('⚙ The engine is broken', 'warn'); return false; }
    if ((st.battery || 0) < 3) { g.ui.toast('🔋 The battery is flat', 'warn'); g.audio.sfx('error'); return false; }
    st.battery = Math.max(0, st.battery - 1);
    this.engineOn = true; this.stalled = false;
    g.audio.sfx('engine_start');
    if (!quiet) g.ui.toast('🔑 Engine running', 'good');
    return true;
  }
  exit(force) {
    const g = this.game, v = this.driving;
    if (!v) return;
    if (this.trans && !force) return;
    if (!force && Math.abs(v.speed) > 3) { g.ui.toast('Slow down to get out', 'warn'); return; }
    const T = this.type(v), W = g.world, p = g.player;
    // find a free spot beside the vehicle (left, right, back, front)
    const f = [Math.sin(v.yaw), Math.cos(v.yaw)], r = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    const off = T.radius + 0.9;
    let spot = null;
    const cands = [[off, 0], [-off, 0], [0, -T.len - 1.2], [0, T.len + 1.2]];
    // from a boat you step onto the pier or the shore: search a wider ring
    if (T.kind === 'boat') for (let rr = 2; rr <= 7; rr += 1) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; cands.push([Math.cos(a) * (off + rr), Math.sin(a) * (off + rr)]); }
    for (const [a, b] of cands) {
      const x = v.pos[0] + r[0] * a + f[0] * b, z = v.pos[2] + r[1] * a + f[1] * b;
      const h = W.groundAt(x, z, v.pos[1] + 2);
      if (h < -0.3) continue;
      if ([...W.nearbyColliders(x, z, 0.5)].some((c) => !c.vehicle && c.type === 'circle' && Math.hypot(c.x - x, c.z - z) < c.r + 0.4)) continue;
      spot = [x, h, z]; break;
    }
    if (!spot) {
      if (T.kind === 'boat' && !force) { g.ui.toast('Steer next to the pier or the shore to get off', 'warn'); return; }
      spot = [v.pos[0] + r[0] * off, v.pos[1] + 0.3, v.pos[2] + r[1] * off];
    }
    if (force) { this.trans = null; this._endDrive(false); p.spawnAt(spot, v.yaw); g.camera.targetDist = g.save.settings.camDist; return; }
    // Part 22: getting out — the survivor climbs out and steps to the spot, then you walk again
    v.speed = 0;
    this.trans = { kind: 'out', t: 0, dur: 0.35, to: spot, v };
  }
  _endDrive(silent) {
    const g = this.game, v = this.driving;
    if (!v) return;
    this.driving = null; this.trans = null;
    v.speed = 0; v.sY = 0; v.sV = 0;
    if (this.type(v).kind !== 'boat') { v.roll = this.type(v).lean ? 0.18 : v.roll; this._ground(v); }
    g.camera.speedFov = 0; g.camera.lookBack = false;
    document.body.classList.remove('driving'); if (g.touch) { g.touch.driveMode(null); g.touch.layoutHud(); }
    g.player && (g.player.driving = null);
    g.audio.engine(false);
    this.engineOn = false;
    g.ui.vehicleHud(false);
    if (v.node.parent) this._setColliders(v, true);
    if (g.mp.inWorld && g.net.online) g.mp.req('vehicle_exit', { id: v.id, st: this._wire(v, v.st) }).catch(() => {});
    if (!silent) g.saveGame();
  }
  update(dt, input) {
    const g = this.game, p = g.player;
    // discover vehicles you come close to
    this._findT = (this._findT || 0) - dt;
    if (this._findT <= 0 && p) {
      this._findT = 0.5;
      for (const v of this.list) if (!v.st.found && !v.st.garage && V3.dist2D(v.pos, p.pos) < 18) {
        v.st.found = true;
        g.ui.toast(`🚗 Abandoned vehicle found: ${this.type(v).name} — ${this.status(v).label}`, 'good', true);
        g.audio.sfx('reward');
        g.stats('vehicles_found', 1);
        g.quests.check();
      }
    }
    // idle boats bob on the waves (Part 22: only those near you every frame; far ones a few times a second)
    this._bobT = (this._bobT || 0) + dt;
    const farTick = this._bobT > 0.25;
    if (farTick) this._bobT = 0;
    for (const v of this.list) {
      if (v === this.driving || v.remoteDriver || v.st.garage || this.type(v).kind !== 'boat') continue;
      const near = p && V3.dist2D(v.pos, p.pos) < VEH_RULES.netDist;
      if (near || farTick) { v.speed = 0; v.yawRate = 0; this._float(v, near ? dt : 0.25); this._pose(v); }
    }
    // remote vehicles (other players driving) interpolate; Part 22: distant ones update less often
    for (const v of this.list) if (v.remoteDriver && v.rTarget) {
      const near = !p || V3.dist2D(v.pos, p.pos) < VEH_RULES.netDist || (this.riding && this.riding.v === v);
      v._acc = (v._acc || 0) + dt;
      if (!near && v._acc < 0.2) continue;
      const sdt = v._acc; v._acc = 0;
      const k = Math.min(1, sdt * 10);
      v.pos = v.pos.map((x, i) => x + (v.rTarget.p[i] - x) * k);
      v.yaw = MathU.angleLerp(v.yaw, v.rTarget.r, k);
      v.pitch = v.rTarget.a ? v.rTarget.a[0] : 0; v.roll = v.rTarget.a ? v.rTarget.a[1] : 0;
      v.speed = v.rTarget.s || 0;
      v.node.pos = v.pos.slice(); v.node.rot = [-v.pitch, v.yaw, v.roll];
      v.spin += (v.rTarget.s || 0) * sdt / (this.type(v).wheelR || 1);
      this._wheelPose(v, 0);
      if (performance.now() - v.rTarget.t > 10000) { v.remoteDriver = null; this._setColliders(v, true); }
    }
    this._jobTick(dt);
    if (this.riding) this._rideTick(dt, input);
    if (this.driving) this._drive(dt, input);
  }
  _wheelPose(v, steer) {
    const T = this.type(v);
    v.wheels.forEach((w, i) => { w.rot = [v.spin, i < 2 && T.wheels.length > 2 ? steer : i === 0 && T.wheels.length === 2 ? steer : 0, 0]; });
  }
  _drive(dt, input) {
    const g = this.game, v = this.driving, T = this.type(v), st = v.st, W = g.world, K = g.save.settings.keys, p = g.player, R = VEH_RULES;
    const blocked = g.ui.blocksInput() || (g.ui.social && g.ui.social.chatInputOpen) || !!this.trans;
    // Part 13: vehicle controls have their own bindings
    const thr = !blocked && input.key(K.vAccel) ? 1 : 0, brk = !blocked && input.key(K.vBrake) ? 1 : 0;
    const steerIn = blocked ? 0 : (input.key(K.vLeft) ? 1 : 0) - (input.key(K.vRight) ? 1 : 0);
    const hand = !blocked && input.key(K.vHandbrake);
    if (!blocked && input.pressed(K.vExit)) { input.justPressed.delete(K.vExit); this.exit(); }
    if (!blocked && K.vEngine && input.pressed(K.vEngine) && this.motor(v)) { input.justPressed.delete(K.vEngine); this.startEngine(); }
    if (!blocked && K.vHorn && input.pressed(K.vHorn)) { input.justPressed.delete(K.vHorn); g.audio.sfx(T.power === 'pedal' ? 'bikebell' : T.power === 'paddle' ? 'splash' : 'horn'); g.stats('horns', 1); }
    g.camera.lookBack = !blocked && !!K.vLookBack && input.key(K.vLookBack);
    // ---- power: engine (fuel), pedals or paddle (stamina) ----
    const motor = T.power === 'fuel';
    let running;
    if (motor) {
      if (this.engineOn && (st.fuel <= 0 || st.engine <= 0)) { this.engineOn = false; this.stalled = st.fuel > 0; g.ui.toast(st.fuel <= 0 ? '⛽ Out of fuel!' : '⚙ The engine died', 'warn', true); g.audio.sfx('stall'); }
      // a worn engine can stall when you put your foot down (restart with the Engine key)
      if (this.engineOn && thr && st.engine < R.stallBelow && Math.random() < dt * 0.22 * (1 - st.engine / R.stallBelow)) { this.engineOn = false; this.stalled = true; g.ui.toast(`⚙ The worn engine stalled — ${kbk('vEngine')} to restart`, 'warn'); g.audio.sfx('stall'); }
      running = this.engineOn;
    } else {
      const want = thr || brk;
      running = (p.stamina || 0) > 1;
      if (want && running) p.stamina = Math.max(0, p.stamina - R.pedalStamina * (0.5 + 0.5 * (thr || brk)) * dt);
      if (want && !running && (!this._tiredT || g.time - this._tiredT > 4)) { this._tiredT = g.time; g.ui.toast(T.power === 'pedal' ? '😮‍💨 Too tired to pedal — rest a moment' : '😮‍💨 Too tired to paddle — rest a moment', 'warn'); }
    }
    // ---- limits: engine condition, load, surface, flat tires ----
    const { load, flats, surf, grip, maxS, acc } = this.limits(v);
    let s = v.speed;
    if (thr && running) s = s < -0.3 ? s + 14 * dt : s + acc * Math.max(0, 1 - s / maxS) * dt;
    if (brk) s = s > 0.3 ? s - 14 * dt : running ? Math.max(-T.reverse, s - acc * 0.7 * dt) : s;
    if (!thr && !brk) s -= Math.sign(s) * Math.min(Math.abs(s), (T.kind === 'boat' ? 1.0 : 2.2 + surf * 2) * dt);
    if (s > maxS + 0.5) s -= Math.min(s - maxS, 6 * dt); // loose sand / a flat tire drags you down
    s -= s * 0.15 * dt;
    if (hand) s -= Math.sign(s) * Math.min(Math.abs(s), 16 * dt);
    // ---- fuel, battery, engine wear ----
    if (motor && running) {
      const use = T.burn * (R.idleBurn + (1 - R.idleBurn) * Math.max(thr, brk * 0.5)) * dt * (1 - 0.15 * this.game.prog.sk('e_nav')); // Part 12: Navigator
      st.fuel = Math.max(0, st.fuel - use);
      st.battery = Math.min(100, (st.battery || 0) + 0.4 * dt);
      if (thr) st.engine = Math.max(0, st.engine - R.engineWear * dt * (1 + load * 0.5));
      // low-fuel warnings at 20 % and 10 %
      const frac = st.fuel / T.fuelCap;
      for (let i = 0; i < R.lowFuel.length; i++) if (frac <= R.lowFuel[i] && this.warned <= i) { this.warned = i + 1; g.ui.toast(`⛽ Low fuel: ${Math.floor(st.fuel)} L left (${Math.round(frac * 100)} %)`, i ? 'danger' : 'warn', true); g.audio.sfx('error'); }
    }
    // ---- steering ----
    const steerT = steerIn * T.turn / (1 + Math.abs(s) * 0.05);
    v.steer = MathU.lerp(v.steer, steerT, Math.min(1, dt * 6));
    let yawRate;
    if (T.kind === 'boat') yawRate = steerIn * T.turn * 0.9 * MathU.clamp(Math.abs(s) / 4, 0.25, 1) * (s < -0.1 ? -1 : 1);
    else yawRate = v.air ? 0 : (s / T.wheelBase) * Math.tan(v.steer) * (hand ? 1.7 : 1) * (0.75 + 0.25 * grip);
    // a flat tire pulls the vehicle toward its side
    if (flats && Math.abs(s) > 1) { let side = 0; for (let i = 0; i < st.wheels; i++) if (this.wheelHp(v, i) <= R.flatAt) side += Math.sign(T.wheels[i][0] || 0.01); yawRate += -side * 0.05 * Math.min(1, Math.abs(s) / 8); }
    v.yawRate = yawRate;
    v.yaw += yawRate * dt;
    // ---- move ----
    const f = [Math.sin(v.yaw), Math.cos(v.yaw)];
    const nx = v.pos[0] + f[0] * s * dt, nz = v.pos[2] + f[1] * s * dt;
    const half = W.terrain.size / 2 - 6;
    let ok = Math.abs(nx) < half && Math.abs(nz) < half;
    if (!ok) { s = 0; g.ui.toast('You reached the edge of the island waters', 'warn'); }
    if (ok && T.kind === 'boat') {
      const bow = [nx + f[0] * T.len * Math.sign(s || 1), nz + f[1] * T.len * Math.sign(s || 1)];
      if (W.heightAt(bow[0], bow[1]) > (T.power === 'paddle' ? -0.3 : -0.55)) { ok = false; if (Math.abs(s) > 1) { g.ui.toast('Too shallow — the boat runs aground', 'warn'); g.audio.sfx('splash'); st.body = Math.max(0, st.body - Math.max(0, Math.abs(s) - 3) * 0.8); } s = 0; }
    } else if (ok) {
      const ahead = [nx + f[0] * T.len * Math.sign(s || 1), nz + f[1] * T.len * Math.sign(s || 1)];
      if (W.heightAt(ahead[0], ahead[1]) < -0.7) { ok = false; if (Math.abs(s) > 1) g.ui.toast('Too deep — land vehicles cannot drive into the sea', 'warn'); s = 0; }
      else if (!v.air) {
        const h0 = W.groundAt(v.pos[0], v.pos[2], v.pos[1] + 1.2), h1 = W.groundAt(ahead[0], ahead[1], v.pos[1] + 1.2);
        const slope = (h1 - h0) / Math.max(0.5, T.len);
        if (slope > 0.75 + T.offroad * 0.15) { ok = false; s *= -0.2; }
      }
    }
    if (ok) { v.pos[0] = nx; v.pos[2] = nz; }
    // gravity on slopes
    if (T.kind !== 'boat' && !v.air) s -= 9.8 * Math.sin(v.pitch) * dt * 0.45;
    // ---- collisions with the world (trees, rocks, buildings, other vehicles) ----
    const hit = this._collide(v, T);
    if (hit && Math.abs(s) > 0.5) {
      const impact = Math.abs(s);
      s *= -0.25;
      if (impact > 4) {
        const dmg = (impact - 4) * 2.5;
        st.body = Math.max(0, st.body - dmg);
        if (motor) st.engine = Math.max(0, st.engine - dmg * 0.4);
        // the front tires take some of it
        for (let i = 0; i < Math.min(2, st.wheels); i++) st.wheelHp[i] = Math.max(0, this.wheelHp(v, i) - dmg * 0.5);
        g.audio.sfx('crash');
        g.ui.alerts.shake(Math.min(1, impact / 12));
        v.sV -= impact * 0.06;
        if (!this._crashT || g.time - this._crashT > 1.5) { this._crashT = g.time; g.ui.toast(`💥 Crash! Body ${Math.round(st.body)}%`, 'warn'); }
        this._applyLook(v);
        if (!this.status(v).usable && !st.locked) { g.ui.toast('The vehicle is too damaged to drive — repair it', 'warn', true); v.speed = 0; this.exit(true); return; }
      }
    }
    v.speed = s;
    // ---- ground / water: suspension, jumps and landings (Part 22) ----
    if (T.kind === 'boat') { this._float(v, dt); v.sY = 0; }
    else this._suspension(v, T, dt, thr, brk, s);
    this._pose(v);
    v.spin += (v.air ? s * 0.6 : s) * dt / (T.wheelR || 1);
    this._wheelPose(v, v.steer);
    // ---- tire wear by distance (more off-road, more with hard braking) ----
    const dist = Math.abs(s) * dt;
    if (T.kind !== 'boat' && dist > 0 && !v.air) {
      const wear = dist * R.wheelWear * (1 + surf + (hand ? 2 : 0) + (brk && s > 3 ? 0.5 : 0));
      let popped = false;
      for (let i = 0; i < st.wheels; i++) { const b = this.wheelHp(v, i); st.wheelHp[i] = Math.max(0, b - wear); if (b > R.flatAt && st.wheelHp[i] <= R.flatAt) popped = true; }
      if (popped) { g.ui.toast('🛞 A tire went flat — it pulls to one side and you are slower. Patch it in the vehicle menu.', 'warn', true); g.audio.sfx('tireThump'); }
    }
    // distance stats
    this._distAcc = (this._distAcc || 0) + dist;
    g.explore.s.stats[T.kind === 'boat' ? 'sailed' : 'driven'] += dist;
    if (this._distAcc > 25) { g.stats(T.kind === 'boat' ? 'sailed_m' : 'driven_m', Math.round(this._distAcc)); g.stats('dist_' + st.type, Math.round(this._distAcc)); this._distAcc = 0; }
    // ---- the player rides along (with the getting in / out animation) ----
    this._seatPlayer(v, T, dt, s, steerIn, thr);
    p.updateSurvival(dt, false);
    // ---- engine sound + camera follow ----
    if (motor) g.audio.engineSet(running ? Math.min(1, Math.abs(s) / Math.max(1, maxS)) : 0, thr, running);
    if (Math.abs(input.mouseDX) + Math.abs(input.mouseDY) > 0) this._lastMouse = g.time;
    const S = g.save.settings;
    if (S.vehAutoAlign && !S.reduceCamera && g.time - this._lastMouse > 1.2 && Math.abs(s) > 1) g.camera.yaw = MathU.angleLerp(g.camera.yaw, v.yaw, Math.min(1, dt * 2.5));
    g.camera.speedFov = S.vehSpeedFov && !S.reduceCamera ? Math.min(10, Math.max(0, Math.abs(s) - 4) * 0.45) : 0; // Part 13: speed field of view (degrees)
    g.camera.bump = S.vehShake !== false && !S.reduceCamera ? v.sY * 0.6 : 0;
    g.ui.updateVehicleHud(v, this.status(v), running, hand);
    // the exit animation finishes here
    if (this.trans && this.trans.kind === 'out' && this.trans.t >= this.trans.dur) { const spot = this.trans.to; this._endDrive(false); p.spawnAt(spot, v.yaw); g.camera.targetDist = S.camDist; }
  }
  /* Part 22: what holds a vehicle back right now — load, flat tires, loose / steep / wet ground (off-road vehicles mind it less) */
  limits(v) {
    const g = this.game, W = g.world, T = this.type(v), st = v.st, R = VEH_RULES, motor = T.power === 'fuel';
    const load = Math.min(1, this.loadKg(v) / T.maxLoad);
    const flats = T.kind === 'boat' ? 0 : this.flats(v);
    let surf = 0;
    if (T.kind !== 'boat') {
      const nrm = W.terrain.normalAt(v.pos[0], v.pos[2]), hT = W.heightAt(v.pos[0], v.pos[2]);
      const loose = { desert: 0.55, snow: 0.6, danger: 0.4, jungle: 0.35, mountain: 0.3, forgotten: 0.3 }[W.def.id] || 0.3;
      const onDeck = v.pos[1] > hT + 0.3; // on a structure (floor, bridge): firm
      surf = onDeck ? 0 : Math.min(1, loose * (hT < 1.2 ? 1.2 : 0.8) + (1 - nrm[1]) * 3 + (hT < 0.15 ? 0.6 : 0));
      if (g.weather && g.weather.ground) surf = Math.min(1, surf + g.weather.ground * 0.25); // Part 16: wet / muddy ground
    }
    const grip = 1 - (1 - T.offroad) * surf * 0.65;
    const maxS = T.maxSpeed * (motor ? 0.55 + 0.45 * (st.engine / 100) : 1) * (1 - 0.15 * load) * grip * (flats ? R.flatSpeed : 1);
    const acc = T.accel * (1 - 0.35 * load) * (0.6 + 0.4 * grip);
    return { load, flats, surf, grip, maxS, acc };
  }
  /* spring-damper body on its wheels: follows the ground, leaves it over crests, lands with a bounce */
  _suspension(v, T, dt, thr, brk, s) {
    const W = this.game.world, R = VEH_RULES, st = v.st;
    const f = [Math.sin(v.yaw), Math.cos(v.yaw)], r = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    const hp = (dx, dz) => W.groundAt(v.pos[0] + f[0] * dz + r[0] * dx, v.pos[2] + f[1] * dz + r[1] * dx, v.pos[1] + 1.2);
    const half = Math.max(0.5, T.len * 0.9), wide = T.lean ? 0.2 : 0.8;
    const hf = hp(0, half), hb = hp(0, -half), hl = hp(-wide, 0), hr = hp(wide, 0);
    let ground = Math.max((hf + hb) / 2, W.groundAt(v.pos[0], v.pos[2], v.pos[1] + 1.2));
    if (W.heightAt(v.pos[0], v.pos[2]) < 0) ground = Math.max(ground, W.heightAt(v.pos[0], v.pos[2]));
    const prevY = v.pos[1];
    if (v.air || ground < prevY - 0.05) {
      // airborne: keep the vertical speed you had, fall under gravity
      v.air = true;
      v.vy -= 9.8 * dt;
      v.pos[1] += v.vy * dt;
      if (v.pos[1] <= ground) {
        const hitV = -v.vy;
        v.pos[1] = ground; v.air = false; v.sV -= hitV * 0.08;
        if (hitV > R.landingHurt) {
          const dmg = (hitV - R.landingHurt) * 4;
          st.body = Math.max(0, st.body - dmg * 0.5);
          for (let i = 0; i < st.wheels; i++) st.wheelHp[i] = Math.max(0, this.wheelHp(v, i) - dmg);
          this.game.audio.sfx('crash'); this.game.ui.alerts.shake(Math.min(1, hitV / 14));
          this.game.ui.toast(`💥 Hard landing — tires ${Math.round(Math.min(...st.wheelHp.slice(0, st.wheels)))}%`, 'warn');
        } else if (hitV > 2.5) this.game.audio.sfx('tireThump');
        if (hitV > 3) this.game.stats('vehicle_jumps', 1);
        v.vy = 0;
      }
    } else {
      // on the ground: vertical speed comes from the slope you drive over (so a crest can launch you)
      const vyG = (ground - prevY) / Math.max(dt, 1e-3);
      v.vy = MathU.clamp(vyG, -6, 9);
      v.pos[1] = ground;
      v.sV -= MathU.clamp(vyG - (v._vyG || 0), -8, 8) * 0.04; // bumps excite the springs
      v._vyG = vyG;
    }
    // body springs: height bounce, pitch dive / squat, roll in turns (two-wheelers lean instead)
    const [k, d] = T.susp;
    v.sV += (-k * v.sY - d * v.sV) * dt; v.sY = MathU.clamp(v.sY + v.sV * dt, -0.14, 0.12);
    const tp = Math.atan2(hf - hb, 2 * half) + (brk && s > 1 ? -0.035 : thr && s < T.maxSpeed * 0.5 ? 0.025 : 0);
    const turnRoll = (v.yawRate || 0) * Math.abs(s);
    const tr = T.lean ? MathU.clamp(-turnRoll * 0.06, -0.5, 0.5) : Math.atan2(hl - hr, 2 * wide) + MathU.clamp(turnRoll * 0.008, -0.08, 0.08);
    const kk = Math.min(1, dt * (v.air ? 1.5 : 7 * Math.sqrt(k / 60)));
    v.pitch += (tp - v.pitch) * kk; v.roll += (tr - v.roll) * kk;
  }
  _seatPlayer(v, T, dt, s, steerIn, thr) {
    const g = this.game, p = g.player, m = p.model, seat = T.seat, f = [Math.sin(v.yaw), Math.cos(v.yaw)], r = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    const seatPos = [v.pos[0] + r[0] * seat[0] + f[0] * seat[2], v.pos[1] + seat[1] + (v.sY || 0), v.pos[2] + r[1] * seat[0] + f[1] * seat[2]];
    const anim = T.power === 'pedal' ? 'pedal' : T.power === 'paddle' ? 'paddle' : T.lean ? 'ride' : 'drive';
    const tr = this.trans;
    if (tr) {
      tr.t += dt;
      const k = MathU.smooth(Math.min(1, tr.t / tr.dur));
      if (tr.kind === 'in') {
        p.pos = tr.from.map((x, i) => x + (seatPos[i] - x) * k);
        m.play(k < 0.7 ? 'getIn' : anim);
        m.root.pos = [p.pos[0], p.pos[1] - 0.45 * k, p.pos[2]];
        m.root.rot = [-v.pitch * k, MathU.angleLerp(p.yaw, v.yaw, k), v.roll * k];
        if (tr.t >= tr.dur) this.trans = null;
      } else {
        p.pos = seatPos.map((x, i) => x + (tr.to[i] - x) * k);
        m.play('getIn');
        m.root.pos = [p.pos[0], p.pos[1] - 0.45 * (1 - k), p.pos[2]];
        m.root.rot = [0, v.yaw, 0];
      }
      p.yaw = v.yaw; p.vel = [0, 0, 0]; p.onGround = true;
      m.update(dt, 0);
      return;
    }
    p.pos = seatPos;
    p.yaw = v.yaw;
    p.vel = [0, 0, 0];
    p.onGround = true;
    m.steer = (v.steer || 0) / Math.max(0.3, T.turn); // hands follow the wheel
    m.pedal = thr || Math.abs(s) > 0.5 ? (m.pedal || 0) + dt * (2 + Math.abs(s) * 0.9) : m.pedal || 0;
    m.play(anim);
    m.root.pos = [p.pos[0], p.pos[1] - 0.45, p.pos[2]];
    m.root.rot = [-v.pitch, v.yaw, v.roll];
    m.update(dt, 0);
  }
  _collide(v, T) {
    const W = this.game.world;
    const f = [Math.sin(v.yaw), Math.cos(v.yaw)];
    let hit = false;
    const ks = T.len < 1.2 ? [-0.5, 0.5] : [-1, 0, 1];
    for (const k of ks) {
      const cx = v.pos[0] + f[0] * T.len * 0.8 * k, cz = v.pos[2] + f[1] * T.len * 0.8 * k, R = T.radius * 0.8;
      for (const c of W.nearbyColliders(cx, cz, R + 2)) {
        if (c.active === false) continue;
        if (c.y1 < v.pos[1] + 0.35 || c.y0 > v.pos[1] + 1.8) continue;
        if (c.type === 'circle') {
          const dx = cx - c.x, dz = cz - c.z, d = Math.hypot(dx, dz), min = c.r + R;
          if (d < min && d > 1e-4) { v.pos[0] += (dx / d) * (min - d); v.pos[2] += (dz / d) * (min - d); hit = true; }
        } else {
          const ca = Math.cos(c.rot), sa = Math.sin(c.rot), dx = cx - c.x, dz = cz - c.z;
          const lx = ca * dx - sa * dz, lz = sa * dx + ca * dz;
          const ox = c.hw + R - Math.abs(lx), oz = c.hd + R - Math.abs(lz);
          if (ox > 0 && oz > 0) {
            let nx = 0, nz = 0;
            if (ox < oz) nx = Math.sign(lx || 1) * ox; else nz = Math.sign(lz || 1) * oz;
            v.pos[0] += ca * nx + sa * nz; v.pos[2] += -sa * nx + ca * nz;
            hit = true;
          }
        }
      }
    }
    return hit;
  }

  /* ------------------------------------------------ Part 22: passengers (shared worlds) */
  freeSeat(v) {
    const T = this.type(v), taken = this.riders[v.id] || {};
    for (let i = 0; i < T.seats.length; i++) if (!taken[i]) return i;
    return -1;
  }
  async ride(v) {
    const g = this.game;
    if (!g.mp.inWorld) return { error: 'Passenger seats are used in shared worlds' };
    if (this.driving || this.riding) return { error: 'You are already in a vehicle' };
    if (v.st.ownerOnly && !this.isMine(v) && v.remoteDriver !== v.st.owner) return { error: 'Locked by its owner' };
    let r;
    try { r = await g.mp.req('vehicle_ride', { id: v.id }); } catch (e) { g.ui.toast(e.message, 'warn'); return { error: e.message }; }
    this.riding = { v, seat: r.seat };
    (this.riders[v.id] = this.riders[v.id] || {})[r.seat] = this.myId();
    document.body.classList.add('riding'); if (g.touch) g.touch.driveMode('ride');
    g.player.vel = [0, 0, 0];
    g.camera.targetDist = this.type(v).cam * g.save.settings.vehCamDist;
    g.ui.toast(`🪑 Riding in the ${this.type(v).name} — ${kbk('vExit')} to get off`, 'info', true);
    g.stats('rides', 1);
    return { ok: true };
  }
  _rideTick(dt, input) {
    const g = this.game, R = this.riding, v = R.v, T = this.type(v), p = g.player, K = g.save.settings.keys;
    if (!this.list.includes(v)) { this._endRide(true); return; }
    const sp = T.seats[R.seat] || T.seat, f = [Math.sin(v.yaw), Math.cos(v.yaw)], r = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    p.pos = [v.pos[0] + r[0] * sp[0] + f[0] * sp[2], v.pos[1] + sp[1], v.pos[2] + r[1] * sp[0] + f[1] * sp[2]];
    p.yaw = v.yaw; p.vel = [0, 0, 0]; p.onGround = true;
    const m = p.model;
    m.play('passenger');
    m.root.pos = [p.pos[0], p.pos[1] - 0.45, p.pos[2]];
    m.root.rot = [-v.pitch, v.yaw, v.roll];
    m.update(dt, 0);
    p.updateSurvival(dt, false);
    const blocked = g.ui.blocksInput();
    if (!blocked && (input.pressed(K.vExit) || input.pressed(K.interact))) { input.justPressed.delete(K.vExit); input.justPressed.delete(K.interact); this.unride(); }
  }
  unride() {
    const g = this.game, R = this.riding;
    if (!R) return;
    const v = R.v;
    if (Math.abs(v.speed || 0) > 4) { g.ui.toast('Wait until it slows down', 'warn'); return; }
    this._endRide(false);
    const T = this.type(v), r = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    const x = v.pos[0] + r[0] * (T.radius + 1), z = v.pos[2] + r[1] * (T.radius + 1);
    g.player.spawnAt([x, g.world.groundAt(x, z, v.pos[1] + 2), z], v.yaw);
  }
  _endRide(silent) {
    const g = this.game, R = this.riding;
    if (!R) return;
    this.riding = null;
    if (this.riders[R.v.id]) delete this.riders[R.v.id][R.seat];
    document.body.classList.remove('riding'); if (g.touch) g.touch.driveMode(null);
    g.camera.targetDist = g.save.settings.camDist;
    if (g.mp.inWorld && g.net.online && !silent) g.mp.req('vehicle_unride', { id: R.v.id }).catch(() => {});
  }
  /* server: who sits where (also used to place other players' models on their seats) */
  setRiders(id, seats) {
    this.riders[id] = {};
    for (const k in seats || {}) this.riders[id][k] = seats[k];
    if (this.riding && this.riding.v.id === id && this.riders[id][this.riding.seat] !== this.myId()) this._endRide(true);
  }
  seatOf(pid) {
    for (const id in this.riders) for (const k in this.riders[id]) if (this.riders[id][k] === pid) { const v = this.get(id); if (v) return { v, seat: +k }; }
    return null;
  }
  seatWorld(v, seat) {
    const T = this.type(v), sp = T.seats[seat] || T.seat, f = [Math.sin(v.yaw), Math.cos(v.yaw)], r = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    return [v.pos[0] + r[0] * sp[0] + f[0] * sp[2], v.pos[1] + sp[1], v.pos[2] + r[1] * sp[0] + f[1] * sp[2]];
  }

  /* ------------------------------------------------ Part 22: garage and fuel drum interactions (a separate interaction provider) */
  structInteractables(pos, facing, out) {
    const g = this.game;
    if (this.driving || this.riding || g.building.active) return;
    for (const s of g.building.structures) {
      if (!s.done || (s.type !== 'garage' && s.type !== 'fuel_drum')) continue;
      const d = V3.dist2D(s.pos, pos);
      if (s.type === 'garage') {
        if (d > 5 || Math.abs(s.pos[1] - pos[1]) > 3) continue;
        const n = this.storedIn(s).length, P = s.piece;
        out.push({ key: 'gar' + s.id, name: `${P.name} (${n}/${P.garage} stored)`, detail: this.parkedAt(s).length ? `${this.parkedAt(s).map((v) => this.type(v).name).join(', ')} parked in the bay` : 'Drive a land vehicle into the bay to store it', hint: 'Repairs here need no hammer and are twice as fast', pos: s.pos, score: d + 0.6,
          actions: [{ key: 'interact', label: 'Open garage', run: () => { g.ui.vehicle.openGarage(s); return {}; } }, { key: 'alt', label: 'My vehicles', run: () => { g.ui.vehicle.openList(); return {}; } }] });
      } else {
        if (d > 2.3 || Math.abs(s.pos[1] - pos[1]) > 2.5) continue;
        const L = s.liters || 0, inv = g.inventory;
        out.push({ key: 'drum' + s.id, name: `Fuel Drum — ${Math.floor(L)}/${VEH_RULES.drumCap} L`, detail: `Full cans ${inv.count('fuel_can')} · empty cans ${inv.count('fuel_can_empty')}`, hint: `Vehicles within ${VEH_RULES.drumRange} m can refuel from it (vehicle menu → Fuel)`, pos: s.pos, score: d,
          actions: [{ key: 'interact', label: `Pour a fuel can in (+${VEH_RULES.canLiters} L)`, disabled: !inv.count('fuel_can') || L + VEH_RULES.canLiters > VEH_RULES.drumCap, run: () => this._drumAct(s, 'pour') },
            { key: 'alt', label: `Fill an empty can (−${VEH_RULES.canLiters} L)`, disabled: !inv.count('fuel_can_empty') || L < VEH_RULES.canLiters, run: () => this._drumAct(s, 'fill') }] });
      }
    }
  }
  _drumAct(s, op) { this.drumOp(s, op).then((r) => this.game.ui.toast(r.error || r.msg, r.error ? 'warn' : 'good')); return {}; }

  /* multiplayer: another player's vehicle pose (from the server relay) */
  remoteDrive(pid, d) {
    const v = this.get(d.id);
    if (!v || this.driving === v) return;
    if (!v.remoteDriver) { v.remoteDriver = pid; this._setColliders(v, false); }
    v.rTarget = { p: d.p, r: d.r, s: d.s, a: d.a, t: performance.now() };
  }
  remoteExit(id, st) {
    const v = this.get(id);
    if (!v) return;
    v.remoteDriver = null; v.rTarget = null; v.speed = 0;
    this.applyRemote(id, st);
    this._setColliders(v, !v.st.garage);
  }
  /* server: a vehicle another player deployed or packed up */
  remoteAdd(id, st) { if (!this.get(id) && st && st.island === this.game.world.def.id) this._create(id, { ...st }, null); }
  remoteRemove(id) { const v = this.get(id); if (v && this.driving !== v) this._remove(v); }
}

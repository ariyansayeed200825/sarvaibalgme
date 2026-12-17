/* =========================================================
   ExpeditionManager (Parts 25 + 26): the expanded world and
   everything you do while exploring it.
   - new places on every island: abandoned settlement, ancient
     ruins, dense forest, resource-rich area, a hidden place,
     a lake and a river (carved into the terrain by WorldManager)
   - the seabed: sea plants, coral, rocks, underwater resources
     (kelp, coral, oysters with pearls, sunken crates) and four
     underwater sites + a coral reef per island
   - cave interiors behind every existing cave entrance: entrance
     hall, tunnel and deep chamber with crystals, mushrooms, ore,
     a cache, glowing light and a hidden clue
   - treasure: buried sites revealed by clue stones and treasure
     maps, dug up with a shovel, rewards once, treasure history
   - dynamic exploration missions (XMission): offers built from
     what can really be done now, reward shown first, max three
     active, no duplicates, saved; in shared worlds accepted,
     tracked and paid by the server (and can be shared)
   - exploration world events (dolphin pods, washed-up wreckage,
     glowing tide, special expeditions) through EventManager
   - map markers for all of it (Part 15 map)
   ========================================================= */
class ExpeditionManager {
  constructor(game) {
    this.game = game;
    this.reset();
    this.nodes = []; this.digs = []; this.clues = []; this.caves = []; this.inCave = null;
  }
  get g() { return this.game; }
  get island() { return this.game.world.def && this.game.world.def.id; }
  reset() {
    this.s = { treasure: { revealed: {}, dug: {}, history: [] }, clues: {}, caves: {}, xm: { offers: null, active: [], done: [], history: [] }, shared: [], marineLog: {} };
  }
  restore(d) { this.reset(); if (d) for (const k in this.s) if (d[k] !== undefined) this.s[k] = JSON.parse(JSON.stringify(d[k])); this.inCave = null; }
  serialize() { return JSON.parse(JSON.stringify(this.s)); }
  /* where the survivor is saved: never inside a cave interior (you wake up at its entrance) */
  savePos(pos) { return this.inCave ? this.inCave.out.slice() : pos; }
  list(obj, isl = this.island) { return (obj[isl] = obj[isl] || []); }

  /* ======================================================= world */
  build() {
    const g = this.g, W = g.world, T = W.terrain, isl = this.island, R = g.resources, E = g.explore;
    this.nodes = []; this.digs = []; this.clues = []; this.caves = []; this.inCave = null; this.sites = [];
    const names = XLOC_NAMES[isl] || XLOC_NAMES.desert, tier = ISLAND_TIER[isl] || 0;
    const rng = MathU.rng(W.def.seed * 211 + 19);
    const free = E._free || (() => true), taken = E._taken || [];
    const flat = (x, z) => T.normalAt(x, z)[1];
    const dSpawn = (x, z) => Math.hypot(x - W.spawn[0], z - W.spawn[2]);
    const search = (r, ok, tries = 900) => {
      let best = null;
      for (let k = 0; k < tries; k++) {
        const x = (rng() - 0.5) * T.size * 0.86, z = (rng() - 0.5) * T.size * 0.86, h = T.heightAt(x, z);
        if (W.waterLevelAt(x, z) !== null && h > -0.5) continue; // not in lakes or rivers
        const sc = ok(x, z, h);
        if (sc === false || sc === null || !free(x, z, r)) continue;
        if (!best || sc > best[3]) best = [x, h, z, sc];
        if (sc === true) break;
      }
      if (!best) return null;
      taken.push([best[0], best[2], r + 4]);
      return [best[0], best[1], best[2]];
    };
    const reward = (type) => { const b = XLOC_REWARD[type] || { xp: 40 }; return { ...b, xp: Math.round((b.xp || 0) * (1 + tier * 0.25)), coins: b.coins ? Math.round(b.coins * (1 + tier * 0.25)) : undefined }; };
    const addLoc = (type, pos, extra = {}) => {
      const L = { id: 'xx_' + type, name: names[type] || LOC_TYPES[type].label, pos, radius: LOC_TYPES[type].radius, type, hidden: !!LOC_TYPES[type].hidden, under: !!LOC_TYPES[type].under, def: { reward: reward(type) }, yaw: rng() * 6.28, x: true, ...extra };
      W.locations.push(L);
      this.sites.push(L);
      return L;
    };
    // ---------------- land places ----------------
    let p = search(9, (x, z, h) => (h > 1.5 && h < 12 && flat(x, z) > 0.9 && dSpawn(x, z) > 50 ? flat(x, z) + rng() * 0.04 : false));
    if (p) { const L = addLoc('settlement', p); this._settlement(L, rng); }
    p = search(8, (x, z, h) => (h > 2 && h < 18 && flat(x, z) > 0.86 && dSpawn(x, z) > 45 ? flat(x, z) + rng() * 0.04 : false));
    if (p) { const L = addLoc('oldruins', p); this._oldRuins(L, rng); }
    p = search(10, (x, z, h) => (h > 2 && h < 16 && flat(x, z) > 0.8 && dSpawn(x, z) > 35 ? rng() : false));
    if (p) { const L = addLoc('forest', p); this._forest(L, rng); }
    p = search(7, (x, z, h) => (h > 1.5 && h < 20 && flat(x, z) > 0.72 && dSpawn(x, z) > 40 ? rng() : false));
    if (p) { const L = addLoc('resfield', p); this._resField(L, rng); }
    p = search(3, (x, z, h) => (h > 1.2 && h < 22 && flat(x, z) > 0.7 ? Math.min(...taken.map((t) => Math.hypot(t[0] - x, t[1] - z))) : false), 1200);
    if (p) { const L = addLoc('hidden', p); this._hidden(L, rng); }
    for (const Lk of W.lakes || []) if (!Lk.spring) addLoc('lake', [Lk.x, Lk.level, Lk.z], { radius: Lk.r + 4 });
    for (const Rv of W.rivers || []) { const q = Rv.pts[Math.floor(Rv.pts.length / 2)]; addLoc('river', [q[0], q[1], q[2]], { radius: 8 }); }
    // ---------------- seabed ----------------
    this._seabed(rng);
    for (const type of ['reef', 'sea_wreck', 'sea_ruins', 'sea_cave', 'sea_lab']) {
      const [lo, hi] = { reef: [-2.5, -5.5], sea_wreck: [-6, -11], sea_ruins: [-5, -10], sea_cave: [-6, -12], sea_lab: [-8, -14] }[type];
      let q = null;
      for (let k = 0; k < 600 && !q; k++) {
        const a = rng() * 6.28, r = 60 + rng() * 140, x = Math.cos(a) * r, z = Math.sin(a) * r, h = T.heightAt(x, z);
        if (h > lo || h < hi) continue;
        if (this.sites.some((s) => s.under && Math.hypot(s.pos[0] - x, s.pos[2] - z) < 40)) continue;
        if (E.dock && Math.hypot(E.dock.pos[0] - x, E.dock.pos[2] - z) < 30) continue;
        q = [x, h, z];
      }
      if (q) this._underSite(addLoc(type, q), rng);
    }
    // ---------------- caves ----------------
    let ci = 0;
    for (const loc of E.locs || []) if (loc.type === 'cave') this._caveInterior(loc, ci++, rng);
    // ---------------- treasure ----------------
    this._treasure(rng, search);
    this._refreshDigs();
    if (g.dive) g.dive.spawnAnimals();
  }
  _node(model, fn, pos, rot = 0, opts = {}) {
    const n = new Node(this.g.models.get(model, fn), { pos, rot: [0, rot, 0], ...opts });
    this.g.world.root.add(n);
    this.nodes.push(n);
    return n;
  }
  _col(x, z, r, y, h = 3) { this.g.world.addCollider({ type: 'circle', x, z, r, y0: y - 2, y1: y + h }); }
  _at(L, dx, dz) { const W = this.g.world, c = Math.cos(L.yaw), s = Math.sin(L.yaw), x = L.pos[0] + dx * c + dz * s, z = L.pos[2] - dx * s + dz * c; return [x, W.heightAt(x, z), z]; }
  _crate(L, off, chest, table) {
    const q = this._at(L, off[0], off[1]);
    const n = this._node(chest ? 'chest' : 'crate', () => (chest ? Models.chest() : Models.crate()), q, L.yaw);
    this.g.resources.add(chest ? 'chest' : 'crate', n, q, { id: 'xc_' + L.id, name: `${L.name} ${chest ? 'Chest' : 'Supplies'}`, table: table || XLOC_LOOT[L.type] || 'loc_other', radius: 0.6, height: 1 });
  }
  _settlement(L, rng) {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.28 + 0.4, q = this._at(L, Math.cos(a) * 6, Math.sin(a) * 6); this._node('ruinedHut' + (i + 1), () => Models.ruinedHut(i + 1), q, L.yaw + a + Math.PI / 2); this._col(q[0], q[2], 1.6, q[1], 2.4); }
    const w = this._at(L, 0, 0); this._node('stoneWell', () => Models.stoneWell(), w, 0); this._col(w[0], w[2], 0.8, w[1], 1.5);
    this._crate(L, [2.2, -1.4], false, 'loc_camp');
    this._clue(L, [-2.4, 2.2], 0);
  }
  _oldRuins(L, rng) {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28, q = this._at(L, Math.cos(a) * 5.5, Math.sin(a) * 5.5), br = i % 3 === 1; this._node('ruinColumn' + br, () => Models.ruinColumn(3, br), q, a); this._col(q[0], q[2], 0.5, q[1], 3); }
    const wq = this._at(L, 0, -7.5); this._node('ruinWall', () => Models.ruinWall(), wq, L.yaw); this.g.world.addCollider({ type: 'box', x: wq[0], z: wq[2], hw: 2, hd: 0.3, rot: L.yaw, y0: wq[1] - 1, y1: wq[1] + 2.4 });
    const aq = this._at(L, 0, 0); this._node('ruinAltar', () => Models.ruinAltar(), aq, L.yaw); this._col(aq[0], aq[2], 1.1, aq[1], 1.2);
    this._crate(L, [2.5, 1.5], true, 'loc_secret');
    this._clue(L, [-2.5, 1.6], 1);
  }
  _forest(L, rng) {
    const W = this.g.world, kind = W.def.trees[0], R = this.g.resources;
    let placed = 0;
    for (let i = 0; i < 90 && placed < 20; i++) {
      const a = rng() * 6.28, r = 1.5 + rng() * 15, q = [L.pos[0] + Math.cos(a) * r, 0, L.pos[2] + Math.sin(a) * r]; q[1] = W.heightAt(q[0], q[2]);
      if (q[1] < 0.8 || W.waterLevelAt(q[0], q[2]) !== null) continue;
      let near = false; for (const c of W.nearbyColliders(q[0], q[2], 1.5)) if (Math.hypot(c.x - q[0], c.z - q[2]) < (c.r || 1.5) + 0.9) { near = true; break; }
      if (near) continue;
      const seed = (placed % 6) + 1;
      const n = this._node(kind + seed, () => WorldManager.treeGeo(kind, seed), q, rng() * 6, { scale: 0.9 + rng() * 0.45, sway: 1 });
      R.add('tree', n, q, { id: 'xf_tree_' + placed, name: WorldManager.treeName(kind), kind, qty: 6 });
      placed++;
    }
    for (let i = 0; i < 6; i++) { const a = rng() * 6.28, r = 2 + rng() * 9, q = [L.pos[0] + Math.cos(a) * r, 0, L.pos[2] + Math.sin(a) * r]; q[1] = W.heightAt(q[0], q[2]); const n = this._node('berrybush' + (i % 3), () => Models.bush(i % 3 + 1, true), q, rng() * 6, { sway: 0.6 }); R.add('berry', n, q, { id: 'xf_berry_' + i, name: 'Berry Bush', collide: false }); }
  }
  _resField(L, rng) {
    const W = this.g.world, R = this.g.resources, rockCol = H(W.def.rockColor), res = this.g.explore.content && this.g.explore.content.resource;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28, q = this._at(L, Math.cos(a) * 4.5, Math.sin(a) * 4.5); const n = this._node('rock_' + W.def.id + (i % 5), () => Models.rock((i % 5) + 1, 1, rockCol), [q[0], q[1] - 0.1, q[2]], rng() * 6, { scale: 1.1 }); R.add('rock', n, q, { id: 'xr_rock_' + i, name: 'Rich Rock', radius: 1.0, height: 1.6, qty: 9 }); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + 0.4, q = this._at(L, Math.cos(a) * 2, Math.sin(a) * 2); const type = res ? res.type : 'ore', info = ISLAND_RES[type] || ISLAND_RES.ore; const n = this._node(info.model, () => Models[info.model](), q, rng() * 6); R.add(type, n, q, { id: 'xr_res_' + i, name: info.name, collide: false }); }
    for (let i = 0; i < 2; i++) { const q = this._at(L, -6 + i * 12, 6); const n = this._node('scrap' + i, () => Models.scrapPile(i + 1), q, rng() * 6); R.add('scrap', n, q, { id: 'xr_scrap_' + i, name: 'Scrap Pile', height: 1 }); }
  }
  _hidden(L, rng) {
    this._node('cairn', () => Models.cairn(), this._at(L, -1, 0), 0);
    this._crate(L, [0.8, 0.4], true, 'loc_secret');
  }
  /* clue stones: reading one reveals a buried treasure (or, if none is left, the hidden place) */
  _clue(L, off, i) {
    const q = this._at(L, off[0], off[1]);
    const n = this._node('clueStone', () => Models.clueStone(), q, L.yaw);
    this.clues.push({ id: `${this.island}_clue_${i}`, pos: q, node: n, at: L.name });
    this._col(q[0], q[2], 0.4, q[1], 1);
  }
  _seabed(rng) {
    const W = this.g.world, T = W.terrain, R = this.g.resources, M = this.g.models;
    const kelp = new GeoBuilder(), coral = new GeoBuilder(), rocks = new GeoBuilder();
    const parts = { k: [1, 2, 3].map((s) => Models.kelp(s, 2.5 + s * 0.6)), c: [[0xe86a5a, 1], [0xf0a040, 2], [0x9a5ad0, 3], [0x5ac8b0, 4]].map(([c, s]) => Models.coralBranch(s, c)), b: [Models.coralBrain(0xd8a040), Models.coralBrain(0xc86a8a)], f: [Models.seaFan(0x9a3ab0), Models.seaFan(0xe05a3a)] };
    const rockCol = H(W.def.rockColor).map((v) => v * 0.7);
    const spot = (lo, hi) => { for (let k = 0; k < 40; k++) { const a = rng() * 6.28, r = 50 + rng() * 150, x = Math.cos(a) * r, z = Math.sin(a) * r, h = T.heightAt(x, z); if (h < lo && h > hi) return [x, h, z]; } return null; };
    for (let i = 0; i < SEABED.kelp; i++) { const q = spot(-2, -12); if (q) kelp.append(parts.k[i % 3], q, [0, rng() * 6, 0], 0.8 + rng() * 0.6); }
    for (let i = 0; i < SEABED.coral; i++) { const q = spot(-1.6, -8); if (!q) continue; const t = i % 4; if (t < 2) coral.append(parts.c[i % 4], q, [0, rng() * 6, 0], 1 + rng() * 1.2); else if (t === 2) coral.append(parts.b[i % 2], q, [0, rng() * 6, 0], 0.8 + rng() * 0.8); else coral.append(parts.f[i % 2], q, [0, rng() * 6, 0], 1 + rng() * 0.8); }
    for (let i = 0; i < SEABED.rocks; i++) { const q = spot(-1.6, -15); if (q) rocks.rock(0.6 + rng() * 1.4, rockCol, [q[0], q[1] - 0.2, q[2]], [0, rng() * 6, 0], 1, 40 + i, 0.6); }
    for (const [geo, sway] of [[kelp, 0.8], [coral, 0], [rocks, 0]]) {
      if (!geo.pos.length) continue;
      const n = new Node(new Mesh(this.g.renderer.gl, geo), { castShadow: false, sway });
      n.underwater = true; n.noCullDist = true;
      W.root.add(n); this.nodes.push(n);
    }
    // gatherable underwater resources (saved and regrowing like every other resource)
    const add = (type, model, fn, count, lo, hi, name, extra = {}) => {
      for (let i = 0; i < count; i++) {
        const q = spot(lo, hi);
        if (!q) continue;
        const n = new Node(M.get(model, fn), { pos: q, rot: [0, rng() * 6, 0], castShadow: false, ...extra });
        n.underwater = true; W.root.add(n); this.nodes.push(n);
        R.add(type, n, q, { id: `xu_${type}_${i}`, name, collide: false, table: type === 'sunken' ? 'sunken_crate' : undefined });
      }
    };
    add('kelp', 'kelpRes', () => Models.kelp(5, 3.4), SEABED.kelpRes, -2, -9, 'Kelp', { sway: 0.8 });
    add('coral', 'coralRes', () => Models.coralBranch(7, 0xf07a6a), SEABED.coralRes, -1.8, -7, 'Coral');
    add('oyster', 'oyster', () => Models.oyster(), SEABED.oyster, -2.5, -10, 'Oyster Bed');
    add('sunken', 'sunkenCrate', () => Models.sunkenCrate(), 4, -4, -14, 'Sunken Crate');
  }
  _underSite(L, rng) {
    const R = this.g.resources, q = L.pos, rot = L.yaw;
    const model = { sea_wreck: ['sunkenShip', () => Models.sunkenShip()], sea_ruins: ['seaRuins', () => Models.seaRuins()], sea_cave: ['seaCave', () => Models.seaCave()], sea_lab: ['seaLab', () => Models.seaLab()], reef: null }[L.type];
    if (model) { const n = this._node(model[0], model[1], [q[0], q[1] - 0.3, q[2]], rot, { castShadow: false }); n.underwater = true; }
    if (L.type === 'sea_wreck') this.g.world.addCollider({ type: 'box', x: q[0], z: q[2], hw: 1.7, hd: 5.5, rot, y0: q[1] - 1, y1: q[1] + 2.2 });
    if (L.type === 'sea_lab') this._col(q[0], q[2], 2.4, q[1], 2.2);
    if (L.type === 'sea_ruins') for (const [dx, dz] of [[-3, -2], [3, -2], [-3, 2.5], [3, 2.5]]) { const p = this._at(L, dx, dz); this._col(p[0], p[2], 0.5, q[1], 3); }
    if (L.type === 'reef') {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28, p = [q[0] + Math.cos(a) * (3 + (i % 3)), 0, q[2] + Math.sin(a) * (3 + (i % 3))]; p[1] = this.g.world.heightAt(p[0], p[2]); const n = this._node('coralRes', () => Models.coralBranch(7, 0xf07a6a), p, rng() * 6, { castShadow: false, scale: 1.3 }); n.underwater = true; R.add(i % 3 === 0 ? 'oyster' : 'coral', n, p, { id: `xreef_${i}`, name: i % 3 === 0 ? 'Reef Oysters' : 'Reef Coral', collide: false }); }
      return;
    }
    // each site hides a sunken chest
    const cq = L.type === 'sea_wreck' ? this._at(L, 0.6, -2) : L.type === 'sea_cave' ? this._at(L, 0, -4.5) : L.type === 'sea_lab' ? this._at(L, 0, 3.2) : this._at(L, 0, 0.4);
    cq[1] = L.type === 'sea_wreck' ? q[1] + 1.4 : cq[1];
    const n = this._node('treasureChest', () => Models.treasureChest(), cq, rot, { castShadow: false }); n.underwater = true;
    R.add('sunken', n, cq, { id: 'xs_' + L.type, name: `${L.name} Chest`, table: 'sunken_crate', collide: false });
  }

  /* ======================================================= caves */
  _caveInterior(loc, i, rng) {
    const W = this.g.world, R = this.g.resources, x0 = CAVE.pocketX + i * CAVE.spacing, y = CAVE.pocketY, names = XLOC_NAMES[this.island] || XLOC_NAMES.desert;
    const nd = (key, fn, pos, opts = {}) => { const { rot = 0, ds = false, noCull, ...rest } = opts; const n = this._node(key, fn, pos, rot, { castShadow: false, ...rest }); n.doubleSided = ds; return n; };
    nd('caveChamberA', () => Models.caveChamber(14, 7, 14, 1), [x0, y, 0], { ds: true, noCull: true });
    nd('caveTunnel', () => Models.caveTunnel(14), [x0, y, -6], { ds: true });
    nd('caveChamberB', () => Models.caveChamber(16, 8, 16, 2), [x0, y, -27], { ds: true });
    for (const n of this.nodes.slice(-3)) n.noCullDist = true;
    W.pockets.push({ x0: x0 - 6.2, x1: x0 + 6.2, z0: -6.4, z1: 6.2, floor: y, cave: loc.id }, { x0: x0 - 1.8, x1: x0 + 1.8, z0: -20.5, z1: -5.5, floor: y, cave: loc.id }, { x0: x0 - 7.2, x1: x0 + 7.2, z0: -34.4, z1: -19.6, floor: y, cave: loc.id });
    const exit = nd('caveExit', () => Models.caveExit(), [x0, y, 6.1], { emissive: [0.9, 0.85, 0.7] });
    // glowing crystals (lights), crystal and mushroom resources, ore, and the deep-chamber cache
    const lights = [{ pos: [x0, y + 2.4, 5.2], intensity: 3, color: [1, 0.95, 0.8] }];
    const crystals = [[x0 - 5, -2], [x0 + 4.5, -25], [x0 - 5.5, -30], [x0 + 5.8, -31], [x0, -33]];
    crystals.forEach(([cx, cz], k) => {
      const col = [0x6ad8f0, 0xb07af0, 0x7af0a0][k % 3];
      const n = nd('crystal' + col, () => Models.crystalCluster(col), [cx, y, cz], { emissive: [0.15, 0.35, 0.45], rot: k });
      R.add('crystal', n, [cx, y, cz], { id: `xcv_${loc.id}_cr${k}`, name: 'Crystal Cluster', collide: false });
      if (k % 2 === 0) lights.push({ pos: [cx, y + 1.2, cz], intensity: 2.6, color: HtoF(col) });
    });
    for (let k = 0; k < 4; k++) { const q = [[x0 - 4, y, -2.5], [x0 + 1.1, y, -12], [x0 + 5, y, -22], [x0 - 5, y, -28]][k]; const n = nd('caveMushrooms', () => Models.caveMushrooms(), q, { rot: k }); R.add('mushroom', n, q, { id: `xcv_${loc.id}_m${k}`, name: 'Cave Mushrooms', collide: false }); }
    const info = ISLAND_RES.ore;
    for (let k = 0; k < 3; k++) { const q = [x0 - 4 + k * 4, y, -24]; const n = nd(info.model, () => Models[info.model](), q, { rot: k }); R.add('ore', n, q, { id: `xcv_${loc.id}_o${k}`, name: info.name, collide: false }); }
    const cq = [x0 + 3, y, -32];
    const ch = nd('chest', () => Models.chest(), cq);
    R.add('chest', ch, cq, { id: `xcv_${loc.id}_chest`, name: `${names.cave_deep} Cache`, table: 'cave_cache', radius: 0.6, height: 1 });
    // a hidden clue scratched into the deep chamber wall
    const clue = { id: `${this.island}_clue_cave${i}`, pos: [x0 - 3.5, y, -33.2], at: names.cave_deep };
    clue.node = nd('clueStone', () => Models.clueStone(), clue.pos);
    this.clues.push(clue);
    // outside: in front of the arch, facing away from the hill (the cave faces down the slope)
    const out = [loc.pos[0] + Math.sin(loc.yaw) * 5.5, 0, loc.pos[2] + Math.cos(loc.yaw) * 5.5]; out[1] = W.heightAt(out[0], out[2]);
    const cave = { loc, i, x0, y, inside: [x0, y, 4], exit: [x0, y, 5.4], out, outYaw: loc.yaw, lights, deep: null };
    // the deep chamber is a place of its own (found from inside the cave)
    const deep = { id: 'xd_' + loc.id, name: names.cave_deep, pos: [x0, y, -27], mapPos: loc.pos, radius: 6, type: 'cave_deep', def: { reward: XLOC_REWARD.cave_deep }, x: true, needs: () => this.inCave === cave };
    W.locations.push(deep); this.sites.push(deep); cave.deep = deep;
    this.caves.push(cave);
  }
  enterCave(cave) {
    const g = this.g, p = g.player;
    if (g.vehicles.driving) return { error: 'Leave the vehicle first' };
    this._fade(() => {
      this.inCave = cave;
      p.spawnAt(cave.inside, Math.PI);
      g.camera.yaw = Math.PI; g.camera.snap(p);
      g.stats('caves_entered', 1);
      const k = this.list(this.s.caves); if (!k.includes(cave.loc.id)) k.push(cave.loc.id);
      g.ui.toast(`🕳 ${cave.loc.name} — ${this.g.dive.lightSlot() || g.inventory.equippedTool && ITEMS[g.inventory.equippedTool.id].light ? 'your light shows the way' : 'it is dark in here: a torch, flashlight or dive light helps'}`, 'info');
    });
    return {};
  }
  leaveCave() {
    const g = this.g, p = g.player, cave = this.inCave;
    if (!cave) return {};
    this._fade(() => { this.inCave = null; p.spawnAt(cave.out, cave.outYaw); g.camera.yaw = cave.outYaw; g.camera.snap(p); });
    return {};
  }
  _fade(fn) {
    let el = document.getElementById('xfade');
    if (!el) { el = document.createElement('div'); el.id = 'xfade'; document.body.appendChild(el); }
    el.classList.add('on');
    setTimeout(() => { try { fn(); } finally { setTimeout(() => el.classList.remove('on'), 120); } }, this.g.save.settings.reduceMotion ? 0 : 280);
  }
  caveOf(pos) { const P = this.g.world.pocketAt(pos[0], pos[2]); return P ? this.caves.find((c) => c.loc.id === P.cave) : null; }
  envOverride(env) {
    if (!this.inCave) return null;
    const A = CAVE.amb;
    return { fogCol: CAVE.fog.col, fogNear: CAVE.fog.near, fogFar: CAVE.fog.far, zenith: CAVE.fog.col, horizon: CAVE.fog.col, sunCol: A.sun, skyAmb: A.sky, groundAmb: A.ground };
  }

  /* ======================================================= treasure */
  _treasure(rng, search) {
    const g = this.g, W = g.world, T = W.terrain, isl = this.island;
    this.digs = [];
    for (let i = 0; i < TREASURE.landSites; i++) {
      const q = search(2, (x, z, h) => (h > 1.2 && h < 16 && T.normalAt(x, z)[1] > 0.85 ? rng() : false), 700);
      if (q) this.digs.push({ id: `${isl}_t${i}`, pos: q, sea: false, name: `Buried treasure ${i + 1}` });
    }
    for (let i = 0; i < TREASURE.seaSites; i++) {
      for (let k = 0; k < 300; k++) { const a = rng() * 6.28, r = 60 + rng() * 120, x = Math.cos(a) * r, z = Math.sin(a) * r, h = T.heightAt(x, z); if (h < -3 && h > -8) { this.digs.push({ id: `${isl}_ts${i}`, pos: [x, h, z], sea: true, name: 'Sunken treasure' }); break; } }
    }
    for (const d of this.digs) { d.node = this._node('digMound', () => Models.digMound(), d.pos.slice(), rng() * 6, { castShadow: false }); d.node.underwater = d.sea; }
  }
  revealed(isl = this.island) { return this.list(this.s.treasure.revealed, isl); }
  dug(isl = this.island) { return this.list(this.s.treasure.dug, isl); }
  _refreshDigs() { const rv = this.revealed(), dg = this.dug(); for (const d of this.digs) d.node.visible = rv.includes(d.id) && !dg.includes(d.id); }
  /* reveal the next buried treasure on this island (clue stone or treasure map) */
  revealTreasure(how) {
    const rv = this.revealed(), dg = this.dug();
    const d = this.digs.find((x) => !rv.includes(x.id) && !dg.includes(x.id));
    if (!d) return null;
    rv.push(d.id);
    this._refreshDigs();
    this.s.treasure.history.unshift({ at: Date.now(), day: this.g.dayNight.day, island: this.island, id: d.id, kind: 'revealed', how, name: d.name });
    this.s.treasure.history = this.s.treasure.history.slice(0, 60);
    this.g.notify && this.g.notify('discovery', `💰 Treasure marked on your map (${how})`);
    return d;
  }
  readClue(c) {
    const g = this.g, read = this.list(this.s.clues);
    if (read.includes(c.id)) return { msg: 'You have already read this clue.' };
    read.push(c.id);
    g.stats('clues_read', 1);
    g.audio.sfx('reward');
    const d = this.revealTreasure(`clue at ${c.at}`);
    if (d) { g.ui.toast(`📜 The carving shows the way to buried treasure — marked on your map (${d.sea ? 'under the sea' : 'on land'})`, 'good', true); return { msg: 'Treasure marked' }; }
    const hid = g.world.locations.find((l) => l.type === 'hidden' && !g.player.discovered.includes(l.id));
    if (hid) { g.explore.reveal(hid.id); g.ui.toast(`📜 The carving points to a hidden place: marked on your map`, 'good', true); return { msg: 'Hidden place marked' }; }
    g.ui.toast('📜 An old carving — you already know everything it shows.', 'info');
    return {};
  }
  async dig(d) {
    const g = this.g, inv = g.inventory;
    const sh = inv.equippedTool && ITEMS[inv.equippedTool.id].toolType === 'shovel' ? inv.equippedTool : null;
    if (!sh) { const i = inv.bag.slots.findIndex((s) => s && ITEMS[s.id].toolType === 'shovel'); if (i < 0) return { error: 'You need a Shovel (craft it: wood, scrap, rope)' }; inv.equip(i); }
    if (this.dug().includes(d.id)) return { error: 'Already dug up' };
    d.progress = (d.progress || 0) + 1;
    g.audio.sfx('dig');
    inv.damageEquipped(1);
    if (d.progress < TREASURE.digTime) return { msg: `Digging… ${d.progress}/${TREASURE.digTime}` };
    d.progress = 0;
    let items, coins, cosmetic = null;
    if (g.mp.inWorld && g.net.online) {
      try { const r = await g.net.request('treasure_claim', { site: d.id, sea: d.sea, tx: 'tr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }); items = r.items; coins = r.coins; cosmetic = r.cosmetic; }
      catch (e) { if (/already/i.test(e.message)) { this.dug().push(d.id); this._refreshDigs(); } return { error: e.message }; }
    } else {
      const roll = Loot.roll(d.sea ? 'treasure_sea' : 'treasure_land', { luck: inv.stat('luck'), island: this.island });
      items = roll; coins = 60 + Math.floor(Math.random() * 60) + (ISLAND_TIER[this.island] || 0) * 30;
      const avail = XCOSMETICS.filter((id) => !(g.cos && g.cos.cos.has(id)));
      if (avail.length && Math.random() < 0.25) cosmetic = avail[Math.floor(Math.random() * avail.length)];
    }
    this.dug().push(d.id);
    this._refreshDigs();
    const r = g.story.rewards.grant(`treasure:${g.worldUid || ''}:${d.id}`, { items, coins, cosmetic: cosmetic || undefined }, { reason: 'treasure' });
    const lines = r.lines || [];
    g.stats('treasures_dug', 1);
    g.audio.sfx('treasure');
    this.s.treasure.history.unshift({ at: Date.now(), day: g.dayNight.day, island: this.island, id: d.id, kind: 'dug', name: d.name, items: lines.slice(0, 8) });
    this.s.treasure.history = this.s.treasure.history.slice(0, 60);
    g.notify && g.notify('discovery', `💰 Treasure found: ${lines.join(', ')}`);
    g.ui.toast(`💰 Treasure! ${lines.join(' · ')}`, 'good', true);
    this.xmCheck();
    g.saveGame();
    return { msg: 'Treasure found' };
  }
  useItem(id, slotIndex) {
    const g = this.g, inv = g.inventory, it = ITEMS[id];
    if (it.xuse === 'treasure_map') {
      if (this.inCave) return 'Use the map outside, on the island';
      const d = this.revealTreasure('treasure map');
      if (!d) return 'This island holds no more unknown treasure — try the map on another island';
      inv.bag.remove(id, 1); inv.changed(); g.stats('maps_used', 1);
      g.audio.sfx('reward');
      return `🗺 The map shows ${d.sea ? 'sunken treasure off the coast' : 'buried treasure'} — marked on your map (dig with a shovel)`;
    }
    if (it.xuse === 'spyglass') {
      const st = inv.bag.slots[slotIndex];
      const p = g.player, f = g.camera.forward, W = g.world;
      let best = null;
      for (const l of W.locations) {
        if (l.hidden || l.under || l.type === 'cave_deep' || g.player.discovered.includes(l.id) || g.explore.isRevealed(l.id)) continue;
        const dx = l.pos[0] - p.pos[0], dz = l.pos[2] - p.pos[2], d = Math.hypot(dx, dz);
        if (d > 140 || d < 8) continue;
        const dot = (dx * f[0] + dz * f[2]) / d;
        if (dot < 0.7) continue;
        if (!best || d < best[1]) best = [l, d];
      }
      if (st && st.dur !== undefined) { st.dur -= 1; if (st.dur <= 0) { inv.bag.slots[slotIndex] = null; g.ui.toast('The spyglass lens cracked', 'warn'); } inv.changed(); }
      g.stats('spyglass_used', 1);
      if (!best) return '🔭 Nothing new in that direction (look toward unexplored land, within 140 m)';
      g.explore.reveal(best[0].id);
      return `🔭 You spot ${LOC_TYPES[best[0].type] ? LOC_TYPES[best[0].type].label.toLowerCase() : 'something'} ${Math.round(best[1])} m away — marked on your map`;
    }
    return null;
  }

  /* ======================================================= interaction */
  interactables(pos, facing, out) {
    const g = this.g;
    if (this.inCave) {
      const c = this.inCave, d = V3.dist2D(pos, c.exit);
      if (d < 3) out.push({ key: 'xcave_exit', name: 'Cave exit', detail: c.loc.name, hint: 'Daylight', pos: c.exit, score: d, actions: [{ key: 'interact', label: 'Leave the cave', run: () => this.leaveCave() }] });
    } else for (const c of this.caves) {
      const d = V3.dist2D(pos, c.loc.pos);
      if (d < 7.5 && Math.abs(pos[1] - c.loc.pos[1]) < 5) out.push({ key: 'xcave_' + c.loc.id, name: c.loc.name, detail: 'Cave entrance', hint: (this.list(this.s.caves).includes(c.loc.id) ? 'Explored' : 'Unexplored') + ' · a light helps', pos: c.loc.pos, score: d - 1, actions: [{ key: 'interact', label: 'Enter the cave', run: () => this.enterCave(c) }] });
    }
    for (const c of this.clues) {
      const d = V3.dist2D(pos, c.pos);
      if (d > 2.2 || Math.abs(pos[1] - c.pos[1]) > 3) continue;
      const read = this.list(this.s.clues).includes(c.id);
      out.push({ key: 'xclue_' + c.id, name: 'Carved Stone', detail: read ? 'Already read' : 'Old carvings — a clue?', hint: '', pos: c.pos, score: d, actions: [{ key: 'interact', label: 'Read the carving', anim: 'use', run: () => this.readClue(c) }] });
    }
    for (const t of this.digs) {
      if (!t.node.visible) continue;
      const d = V3.dist2D(pos, t.pos);
      if (d > 2.4 || Math.abs(pos[1] - t.pos[1]) > 3.5) continue;
      const inv = g.inventory, has = inv.count('shovel') > 0 || (inv.equippedTool && ITEMS[inv.equippedTool.id].toolType === 'shovel');
      out.push({ key: 'xdig_' + t.id, name: t.name, detail: t.sea ? 'X marks the spot — under the sand' : 'X marks the spot', hint: has ? `Dig ${t.progress || 0}/${TREASURE.digTime}` : 'Needs a Shovel', pos: t.pos, score: d - 1, actions: [{ key: 'interact', label: 'Dig (hold)', hold: true, interval: 0.7, anim: 'hoe', disabled: !has, run: () => { this.dig(t).then((r) => r && r.error && g.ui.toast(r.error, 'warn')); return {}; } }] });
    }
  }

  /* ======================================================= frame */
  update(dt) {
    const g = this.g, p = g.player;
    if (this.inCave) {
      // the survivor fell out of the pocket somehow (or the save was older): back to the entrance
      if (!g.world.inPocket(p.pos)) { this.inCave = null; }
      else for (const L of this.inCave.lights) g.renderer.points.push(L);
    } else if (g.world.inPocket(p.pos)) { const c = this.caveOf(p.pos); if (c) this.inCave = c; }
    this._xmT = (this._xmT || 0) - dt;
    if (this._xmT <= 0) { this._xmT = 2; this.xmCheck(); }
  }
  onMarine(kind) { this.s.marineLog[kind] = this.s.marineLog[kind] || Date.now(); this.xmCheck(); }
  /* discoveries of new place types feed stats used by achievements and missions */
  onDiscover(l) {
    const g = this.g;
    if (l.under) g.stats('found_under', 1);
    if (XLOC_TYPES.includes(l.type)) g.stats('found_xplace', 1);
    this.xmCheck();
  }

  /* ======================================================= dynamic missions */
  places() {
    const g = this.g, W = g.world, disc = g.player ? g.player.discovered : [];
    return W.locations.filter((l) => l.def && l.type !== 'dock' && l.type !== 'beach' && l.type !== 'river' && (l.x || ['cave', 'secret', 'camp', 'supply', 'grove', 'landmark'].includes(l.type))).map((l) => ({ id: l.id, name: l.name, type: l.type, found: disc.includes(l.id) }));
  }
  ctx() {
    const g = this.g, E = g.explore, x = this.s.xm, isl = this.island;
    const unvisited = ISLANDS.filter((i) => i.id !== isl && E.knowsIsland(i.id) && !E.s.visited.includes(i.id)).map((i) => ({ id: i.id, name: i.name }));
    const places = this.places();
    const left = this.digs.filter((d) => !this.dug().includes(d.id)).length;
    const marineLeft = (MARINE_ISLAND[isl] || []).filter((k) => !g.dive.seen[k]).length;
    return { level: g.prog.p.level, island: isl, islandName: g.world.def.name, places, unvisited, treasureLeft: left, undiscovered: places.filter((p) => !p.found).length, marineLeft,
      sources: { pearl: true, coral_fragment: true, seaweed: true, ancient_coin: true, crystal_shard: this.caves.length > 0 }, active: x.active.map((m) => m.key), done: x.done, sp: !g.mp.inWorld };
  }
  offers() {
    const g = this.g, x = this.s.xm, day = g.dayNight.day, isl = this.island;
    if (!x.offers || x.offers.day !== day || x.offers.island !== isl || !x.offers.list.length) {
      const rng = MathU.rng((g.world.def.seed * 977 + day * 131 + (g.save.profile.stats.xmissions_done || 0) * 17) >>> 0);
      x.offers = { day, island: isl, list: XMission.offers(this.ctx(), rng).map((m) => this._finish(m)) };
    }
    // an offer that became impossible (done meanwhile) disappears
    const C = this.ctx();
    x.offers.list = x.offers.list.filter((m) => !C.active.includes(m.key) && !C.done.includes(m.key) && (m.tpl === 'island' ? C.unvisited.some((i) => i.id === m.target) : m.target ? C.places.some((p) => p.id === m.target && !p.found) : true));
    return x.offers.list;
  }
  _finish(m) {
    m.islandName = this.g.world.def.name;
    m.reward = XMission.reward(m.tpl, this.g.prog.p.level, m.goal, m.shared);
    m.desc = XMission.describe(m);
    m.name = XM_TEMPLATES[m.tpl].name;
    m.icon = XM_TEMPLATES[m.tpl].icon;
    return m;
  }
  statFor(m) {
    const T = XM_TEMPLATES[m.tpl];
    return T.kind === 'collect' ? 'xgot_' + m.item : T.kind === 'dig' ? 'treasures_dug' : T.kind === 'count' ? 'discoveries' : T.kind === 'observe' ? 'marine_kinds' : null;
  }
  progress(m) {
    const g = this.g, T = XM_TEMPLATES[m.tpl], E = g.explore;
    if (T.kind === 'discover') return (E.s.discovered[m.island || this.island] || []).includes(m.target) || (m.shared && m.srv >= 1) ? 1 : 0;
    if (T.kind === 'visit') return E.s.visited.includes(m.target) ? 1 : 0;
    const st = this.statFor(m);
    const local = Math.max(0, (g.save.profile.stats[st] || 0) - (m.base || 0));
    return Math.min(m.goal, Math.max(local, m.srv || 0));
  }
  async accept(m, opts = {}) {
    const g = this.g, x = this.s.xm;
    if (x.active.length >= XM.active) return { error: `You can run ${XM.active} exploration missions at a time` };
    if (x.active.some((a) => a.key === m.key)) return { error: 'You already have this mission' };
    const err = XMission.valid({ ...m, id: 'xm' });
    if (err) return { error: err };
    const a = this._finish({ ...m, shared: !!opts.shared });
    a.id = `xm_${this.island}_${g.dayNight.day}_${m.key}`.replace(/[^a-z0-9_:-]/gi, '_').slice(0, 60);
    a.accepted = g.dayNight.day; a.acceptedH = g.weather.hours(); a.status = 'active';
    const st = this.statFor(a); if (st) a.base = g.save.profile.stats[st] || 0;
    if (g.mp.inWorld && g.net.online) {
      try {
        const r = await g.net.request('xm_accept', { m: { id: a.id, tpl: a.tpl, target: a.target, targetName: a.targetName, item: a.item, goal: a.goal, island: a.island, type: a.type }, shared: !!opts.shared });
        a.reward = r.reward; a.srvId = r.id; a.mp = true; a.shared = !!r.shared;
      } catch (e) { return { error: e.message }; }
    }
    x.active.push(a);
    if (x.offers) x.offers.list = x.offers.list.filter((o) => o.key !== m.key);
    g.audio.sfx('open');
    g.notify && g.notify('mission', `🧭 Expedition accepted: ${a.name} — ${a.desc}`);
    this.xmCheck();
    return { ok: true, m: a };
  }
  abandon(id) {
    const x = this.s.xm, m = x.active.find((a) => a.id === id);
    if (!m) return { error: 'Not found' };
    x.active = x.active.filter((a) => a !== m);
    x.history.unshift({ ...m, status: 'abandoned', at: Date.now() }); x.history = x.history.slice(0, 30);
    if (m.mp && this.g.net.online) this.g.net.request('xm_abandon', { id: m.srvId || m.id }).catch(() => {});
    return { ok: true };
  }
  /* progress check (every 2 s and after discoveries / treasure): reports to the server in shared worlds */
  xmCheck() {
    const g = this.g, x = this.s.xm, H = g.weather ? g.weather.hours() : 0;
    for (const m of x.active) {
      if (m.status !== 'active') continue;
      if (m.acceptedH !== undefined && H - m.acceptedH > XM.expireHours) { m.status = 'expired'; g.ui.toast(`⌛ Expedition expired: ${m.name}`, 'warn'); continue; }
      const pr = this.progress(m);
      if (m.mp && g.net.online && pr > (m.sent || 0) && ['collect', 'observe'].includes(XM_TEMPLATES[m.tpl].kind)) { m.sent = pr; g.net.request('xm_progress', { id: m.srvId || m.id, n: pr }).then((r) => { if (r && typeof r.progress === 'number') m.srv = r.progress; }).catch(() => {}); }
      if (pr >= m.goal && !m.ready) { m.ready = true; g.audio.sfx('reward'); g.ui.toast(`🧭 Expedition complete: ${m.name} — claim the reward (Expedition journal)`, 'good', true); g.notify && g.notify('mission', `🧭 Expedition complete: ${m.name}`); }
    }
    x.active = x.active.filter((m) => m.status !== 'expired' || !(x.history.unshift({ ...m, at: Date.now() }) && (x.history = x.history.slice(0, 30))));
  }
  async claim(id) {
    const g = this.g, x = this.s.xm, m = x.active.find((a) => a.id === id);
    if (!m) return { error: 'Not found' };
    if (this.progress(m) < m.goal && !m.srvDone) return { error: 'Not complete yet' };
    let reward = m.reward;
    if (m.mp && g.net.online) {
      try { const r = await g.net.request('xm_claim', { id: m.srvId || m.id, tx: 'xc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }); reward = r.reward; }
      catch (e) { return { error: e.message }; }
    }
    const res = g.story.rewards.grant('xm:' + (g.worldUid || '') + ':' + m.id, reward, { reason: 'mission' });
    if (res.error) return res;
    x.active = x.active.filter((a) => a !== m);
    x.done.push(m.key); if (x.done.length > 200) x.done = x.done.slice(-200);
    x.history.unshift({ ...m, status: 'claimed', at: Date.now(), lines: res.lines }); x.history = x.history.slice(0, 30);
    g.stats('xmissions_done', 1);
    g.audio.sfx('reward');
    g.notify && g.notify('mission', `🧭 ${m.name}: ${res.lines.join(', ')}`);
    g.saveGame();
    return { ok: true, lines: res.lines };
  }
  /* shared missions of the world (multiplayer) */
  async sharedList() { const g = this.g; if (!g.mp.inWorld || !g.net.online) return []; try { return (this.s.shared = await g.net.request('xm_list', {})); } catch (e) { return []; } }
  async joinShared(sm) {
    const g = this.g, x = this.s.xm;
    if (x.active.length >= XM.active) return { error: `You can run ${XM.active} exploration missions at a time` };
    try {
      const r = await g.net.request('xm_join', { id: sm.id });
      const a = this._finish({ ...sm, key: sm.key || sm.tpl + ':' + (sm.target || sm.item || ''), shared: true });
      a.id = sm.id; a.srvId = sm.id; a.mp = true; a.reward = r.reward; a.accepted = g.dayNight.day; a.acceptedH = g.weather.hours(); a.status = 'active';
      const st = this.statFor(a); if (st) a.base = g.save.profile.stats[st] || 0;
      x.active.push(a);
      return { ok: true };
    } catch (e) { return { error: e.message }; }
  }
  onServerXm(d) { // pushed by the server: shared progress / completion
    const m = this.s.xm.active.find((a) => (a.srvId || a.id) === d.id);
    if (!m) return;
    if (typeof d.progress === 'number') m.srv = d.progress;
    if (d.done) m.srvDone = true;
    this.xmCheck();
  }

  /* ======================================================= exploration events (EventManager) */
  isEvent(type) { return ['pod', 'debris', 'bloom', 'xoffer'].includes(type); }
  eventSetup(ev, restoring, spot) {
    const g = this.g, W = g.world, d = ev.data, T = W.terrain, rng = MathU.rng((ev.seed % 100000) + 13);
    if (ev.type === 'pod') {
      for (let k = 0; k < 200 && !d.pos; k++) { const a = rng() * 6.28, r = 90 + rng() * 60, x = Math.cos(a) * r, z = Math.sin(a) * r; if (T.heightAt(x, z) < -6) d.pos = [x, 0, z]; }
      if (!d.pos) return false;
      ev.pos = d.pos; d.text = 'A dolphin pod is playing offshore — get within 25 m (swim or boat) to watch them';
      const S = MARINE.dolphin;
      d.animals = [];
      for (let i = 0; i < 4; i++) { const n = g.events._prop('marine_dolphin' + S.col[0], () => Models.dolphin(), [d.pos[0] + i * 2, -0.6, d.pos[2]], 0, { castShadow: false }); n.underwater = true; d.animals.push(n); }
      return true;
    }
    if (ev.type === 'debris') {
      const sp = (() => { for (let k = 0; k < 300; k++) { const a = rng() * 6.28, b = T.findBeach(a), h = T.heightAt(b[0], b[1]); if (h > 0.3 && h < 1.6) return [b[0], h, b[1]]; } return null; })();
      if (!sp) return false;
      d.pos = d.pos || sp; ev.pos = d.pos;
      d.text = 'Wreckage washed up on a beach — salvage it before the tide takes it back';
      d.loot = d.loot || Loot.roll('xdebris', { island: ev.island, rand: rng });
      if (!ev.claimed) for (let i = 0; i < 3; i++) { const q = [d.pos[0] + Math.cos(i * 2.1) * 2.5, 0, d.pos[2] + Math.sin(i * 2.1) * 2.5]; q[1] = W.heightAt(q[0], q[2]); g.events._prop(i ? 'barrel' : 'crate', () => (i ? Models.barrel() : Models.crate()), q, rng() * 6, {}); }
      return true;
    }
    if (ev.type === 'bloom') { d.text = 'The sea glows tonight: oysters are full of pearls (3× pearl chance) — go diving'; return true; }
    if (ev.type === 'xoffer') {
      const C = this.ctx(); C.active = C.active.concat((this.offers() || []).map((o) => o.key));
      const c = XMission.offers(C, rng, 1)[0];
      if (!c) return false;
      d.offer = this._finish({ ...c, bonus: true });
      d.offer.reward = { xp: Math.round(d.offer.reward.xp * 1.5), coins: Math.round(d.offer.reward.coins * 1.5) };
      d.text = `Special expedition: ${d.offer.name} — ${d.offer.desc} (1.5× reward, Expedition journal)`;
      if (!restoring && !this.s.xm.offers) this.offers();
      if (this.s.xm.offers && !this.s.xm.offers.list.some((o) => o.key === d.offer.key)) this.s.xm.offers.list.unshift(d.offer);
      return true;
    }
    return false;
  }
  eventTick(ev, dt) {
    const g = this.g, d = ev.data, p = g.player;
    if (ev.type === 'pod' && d.animals) {
      d.animals.forEach((n, i) => { const t = g.time * 0.6 + i * 0.9, r = 6; n.pos = [d.pos[0] + Math.cos(t) * r + i, -0.5 + Math.max(0, Math.sin(t * 2.3 + i)) * 1.4, d.pos[2] + Math.sin(t) * r]; n.rot = [Math.cos(t * 2.3 + i) * -0.6, t + Math.PI / 2, 0]; });
      if (!ev.claimed && V3.dist2D(p.pos, d.pos) < 25) g.events.claim(ev);
    }
    if (ev.type === 'bloom') g.renderer.points.length < 4 && g.dive.camUnder && g.renderer.points.push({ pos: [p.pos[0], p.pos[1] + 0.5, p.pos[2]], intensity: 1.5, color: [0.3, 0.9, 1] });
  }
  eventInteract(ev, pos, out) {
    if (ev.type !== 'debris' || ev.claimed || !ev.data.pos) return;
    const d = V3.dist2D(pos, ev.data.pos);
    if (d < 4) out.push({ key: 'event', name: 'Washed-up Wreckage', detail: 'World event', hint: '', pos: ev.data.pos, score: d - 1, actions: [{ key: 'interact', label: 'Salvage', anim: 'gather', run: () => { this.g.events.claim(ev); return {}; } }] });
  }
  eventClaim(ev, give, lines) {
    const g = this.g, R = XEVENT_REWARD[ev.type] || {};
    if (ev.type === 'debris') { give(ev.data.loot); g.events._clearProps(); }
    if (ev.type === 'pod') { g.dive.seen.dolphin || (g.dive.seen.dolphin = Date.now(), g.stats('marine_kinds', 1)); g.stats('pods_seen', 1); }
    if (R.xp) { g.addXP(R.xp, 'events', { cat: 'events' }); lines.push(`⭐ ${R.xp} XP`); }
    if (R.coins) { g.currency.add('coins', R.coins, 'event', { note: EVENT_TYPES[ev.type].name }); lines.push(`◉ ${R.coins} coins`); }
  }
  pearlBoost() { const ev = this.g.events && this.g.events.active; return ev && ev.type === 'bloom' ? 3 : 1; }

  /* ======================================================= map */
  mapMarkers(out, F) {
    const g = this.g;
    if (F.treasure !== false) {
      for (const d of this.digs) if (this.revealed().includes(d.id) && !this.dug().includes(d.id)) out.push({ kind: 'loc', pos: d.pos, icon: '✖', label: d.name, sub: d.sea ? 'Sunken treasure — dive and dig' : 'Buried treasure — dig with a shovel', cls: 'm-loc m-treasure' });
      for (const d of this.digs) if (this.dug().includes(d.id)) out.push({ kind: 'loc', pos: d.pos, icon: '💰', label: d.name, sub: 'Dug up', cls: 'm-loc m-dim' });
    }
    if (F.xmissions !== false) for (const m of this.s.xm.active) {
      if (!m.target || m.status !== 'active') continue;
      const l = g.world.locations.find((x) => x.id === m.target);
      if (!l) continue;
      const known = g.player.discovered.includes(l.id) || g.explore.isRevealed(l.id);
      // unknown targets only show a search area (rounded to 40 m), never the exact spot
      const pos = known ? l.mapPos || l.pos : [Math.round((l.mapPos || l.pos)[0] / 40) * 40, 0, Math.round((l.mapPos || l.pos)[2] / 40) * 40];
      out.push({ kind: 'quest', pos, icon: m.icon, label: m.name, sub: known ? m.desc : 'Search somewhere around here', cls: 'm-quest' + (known ? '' : ' m-dim') });
    }
    if (this.inCave) out.push({ kind: 'loc', pos: this.inCave.loc.pos, icon: '📍', label: `You are inside: ${this.inCave.loc.name}`, sub: 'Cave interior', cls: 'm-loc' });
  }
}
function HtoF(hex) { return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]; }

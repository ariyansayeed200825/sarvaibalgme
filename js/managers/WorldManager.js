/* =========================================================
   WorldManager: builds the lobby scene and playable islands
   (terrain, water, vegetation, props, ruins, hidden
   locations), plus colliders and ground queries.
   ========================================================= */
class WorldManager {
  constructor(game) {
    this.game = game;
    this.root = null;
    this.terrain = null;
    this.colliders = [];
    this.grid = new Map();
    this.surfaces = [];
    this.locations = [];
    this.clouds = [];
    this.fires = [];
  }
  static treeGeo(kind, seed) {
    if (kind === 'palm') return Models.palmTree(seed, 6 + (seed % 3));
    if (kind === 'broad') return Models.broadTree(seed, 6 + (seed % 3));
    if (kind === 'pine') return Models.pineTree(seed, 8 + (seed % 3));
    if (kind === 'snowpine') return Models.pineTree(seed, 8 + (seed % 3), true);
    return Models.deadTree(seed, 4 + (seed % 2));
  }
  static treeName(kind) { return { palm: 'Palm Tree', broad: 'Jungle Tree', pine: 'Pine Tree', snowpine: 'Frozen Pine', dead: 'Dead Tree' }[kind] || 'Tree'; }

  /* ---------------- colliders ---------------- */
  resetPhysics() { this.colliders = []; this.grid.clear(); this.surfaces = []; }
  _cells(x, z, r) {
    const out = [], c = 8;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) out.push(i + ',' + j);
    return out;
  }
  addCollider(col) {
    col.active = col.active ?? true;
    const r = col.type === 'circle' ? col.r : Math.hypot(col.hw, col.hd);
    col._cells = this._cells(col.x, col.z, r);
    for (const k of col._cells) { if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(col); }
    this.colliders.push(col);
    return col;
  }
  removeCollider(col) {
    if (!col) return;
    for (const k of col._cells || []) { const a = this.grid.get(k); if (a) { const i = a.indexOf(col); if (i >= 0) a.splice(i, 1); } }
    const i = this.colliders.indexOf(col); if (i >= 0) this.colliders.splice(i, 1);
  }
  nearbyColliders(x, z, r = 2) {
    const set = new Set();
    for (const k of this._cells(x, z, r)) { const a = this.grid.get(k); if (a) for (const c of a) if (c.active) set.add(c); }
    return set;
  }
  addSurface(s) { this.surfaces.push(s); return s; }
  removeSurface(s) { const i = this.surfaces.indexOf(s); if (i >= 0) this.surfaces.splice(i, 1); }
  heightAt(x, z) {
    if (x > CAVE.pocketX - 40 && this.pockets && this.pockets.length) return this.pocketGround(x, z); // Parts 25/26: cave interiors
    return this.terrain ? this.terrain.heightAt(x, z) : 0;
  }
  /* Parts 25/26: cave interiors live far outside the island; inside a chamber the floor is flat, outside it is a wall */
  pocketAt(x, z) { for (const P of this.pockets || []) if (x >= P.x0 && x <= P.x1 && z >= P.z0 && z <= P.z1) return P; return null; }
  pocketGround(x, z) { const P = this.pocketAt(x, z); return P ? P.floor : CAVE.pocketY + 40; }
  inPocket(pos) { return !!(pos && pos[0] > CAVE.pocketX - 40 && this.pocketAt(pos[0], pos[2])); }
  /* water surface at a point (sea, lakes, the spring pool, rivers), or null on dry land / in a cave */
  waterLevelAt(x, z) {
    if (x > CAVE.pocketX - 40) return null;
    const h = this.terrain ? this.terrain.heightAt(x, z) : 0;
    for (const L of this.lakes || []) if (Math.hypot(x - L.x, z - L.z) < L.r + 1 && h < L.level) return L.level;
    for (const R of this.rivers || []) { const lv = this._riverLevel(R, x, z); if (lv !== null && h < lv) return lv; }
    const sea = this.game.renderer.env.waterLevel || 0;
    return h < sea ? sea : null;
  }
  waterDepth(x, z) { const lv = this.waterLevelAt(x, z); return lv === null ? 0 : lv - (this.terrain ? this.terrain.heightAt(x, z) : 0); }
  _riverLevel(R, x, z) {
    if (x < R.box[0] || x > R.box[2] || z < R.box[1] || z > R.box[3]) return null;
    const P = R.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1;
      const t = MathU.clamp(((x - a[0]) * dx + (z - a[2]) * dz) / l2, 0, 1), px = a[0] + dx * t, pz = a[2] + dz * t;
      if (Math.hypot(x - px, z - pz) < R.w) return MathU.lerp(a[1], b[1], t) + 0.25;
    }
    return null;
  }
  /* walkable ground below y (terrain or building floors) */
  groundAt(x, z, y = 1e9) {
    let g = this.heightAt(x, z);
    for (const s of this.surfaces) {
      if (!s.active) continue;
      const dx = x - s.x, dz = z - s.z, c = Math.cos(-s.rot), sn = Math.sin(-s.rot);
      const lx = dx * c + dz * sn, lz = -dx * sn + dz * c;
      if (Math.abs(lx) > s.hw || Math.abs(lz) > s.hd) continue;
      const top = s.slope ? s.slope[0] + ((lz + s.hd) / (2 * s.hd)) * (s.slope[1] - s.slope[0]) : s.top;
      if (top <= y + 1.05 && top > g) g = top;
    }
    return g;
  }

  /* ---------------- shared scenery ---------------- */
  _addWaterAndClouds(root, seed) {
    const rng = MathU.rng(seed + 99);
    this.clouds = [];
    for (let i = 0; i < 16; i++) {
      const m = this.game.models.get('cloud' + (i % 4), () => Models.cloud(i % 4 + 1));
      const n = new Node(m, { pos: [(rng() - 0.5) * 900, 80 + rng() * 50, (rng() - 0.5) * 900], rot: [0, rng() * 6, 0], scale: 0.8 + rng() * 0.8, castShadow: false });
      n.noCullDist = true;
      n.userData.speed = 2 + rng() * 3;
      root.add(n);
      this.clouds.push(n);
    }
    this._applyQuality();
  }
  /* Part 13: foliage & effects quality */
  _addFoliage(root, layers, shrubs, island) {
    this.foliage = (this.foliage || []).filter((f) => f.island !== island);
    layers.forEach((geo, i) => { if (geo.pos.length) { const n = new Node(new Mesh(this.game.renderer.gl, geo), { sway: 2, castShadow: false }); root.add(n); this.foliage.push({ n, layer: i, island }); } });
    if (shrubs) { const n = new Node(new Mesh(this.game.renderer.gl, shrubs), { sway: 0.5 }); root.add(n); this.foliage.push({ n, shrub: true, island }); }
    this._applyQuality();
  }
  applyQuality(fol, fx) { this.qFol = fol; this.qFx = fx; this._applyQuality(); }
  _applyQuality() {
    const fol = this.qFol, fx = this.qFx;
    if (fol) for (const f of this.foliage || []) f.n.visible = f.shrub ? fol.shrubs : f.layer < fol.grass;
    if (fx) for (const list of [this.clouds, this.game.lobbyClouds]) (list || []).forEach((c, i) => (c.visible = i < fx.clouds));
  }
  updateClouds(dt) {
    for (const c of this.clouds) {
      c.pos[0] += c.userData.speed * dt * (this.windMul || 1); // Part 16: wind
      if (c.pos[0] > 500) c.pos[0] = -500;
    }
  }
  _mountains(root, center, dir, seed) {
    const rng = MathU.rng(seed);
    const g = new GeoBuilder();
    g.jitter = 0.08;
    for (let i = 0; i < 7; i++) {
      const side = (i - 3) * 38 + (rng() - 0.5) * 20;
      const px = center[0] + dir[0] * (230 + rng() * 60) - dir[2] * side, pz = center[2] + dir[2] * (230 + rng() * 60) + dir[0] * side;
      const hgt = 40 + rng() * 55, rad = 45 + rng() * 25;
      g.cone(rad, hgt, 9, H(0x5f7a48), [px, -6, pz], [0, rng() * 3, 0]);
      g.cone(rad * 0.45, hgt * 0.45, 8, H(0x8a8072), [px + (rng() - 0.5) * 6, hgt * 0.5, pz], [0, rng() * 3, 0]);
    }
    const n = new Node(new Mesh(this.game.renderer.gl, g), { castShadow: false });
    n.noCullDist = true;
    root.add(n);
  }

  /* ---------------- LOBBY ---------------- */
  buildLobby() {
    const gl = this.game.renderer.gl, M = this.game.models;
    const def = { ...ISLANDS[0], id: 'lobby', seed: 5, palette: { ...ISLANDS[0].palette, grass: 0x6f9a3a, sand2: 0xcfb57c } };
    const terrain = new Terrain(def, 300, 121);
    this.lobbyTerrain = terrain;
    const root = new Node();
    const tnode = root.add(new Node(new Mesh(gl, terrain.buildGeometry()), { castShadow: false }));
    tnode.underwater = true; tnode.noCullDist = true;
    const ang = 0.6;
    const beach = terrain.findBeach(ang);
    const d = [Math.cos(ang), 0, Math.sin(ang)], right = [-d[2], 0, d[0]];
    const at = (fwd, side) => { const x = beach[0] + d[0] * fwd + right[0] * side, z = beach[1] + d[2] * fwd + right[2] * side; return [x, terrain.heightAt(x, z), z]; };
    const stage = at(-3, 0);
    this.lobby = { stage, dir: d, right, at };
    // keep the camera corridor (between camera and survivor) clear
    const clear = (fwdOff, side) => fwdOff > -15 && fwdOff < 1 && Math.abs(side) < 4.5 + (-fwdOff) * 0.25;
    // props per reference: jeep left, campfire right, palms, grass
    root.add(new Node(M.get('jeep', () => Models.jeep()), { pos: at(-2.5, -5.2), rot: [0, ang + 2.2, 0] }));
    const fire = at(-1.5, 4.4);
    root.add(new Node(M.get('campfire', () => Models.campfire()), { pos: fire }));
    const tri = new GeoBuilder();
    for (const a of [0, 2.1, 4.2]) tri.cylinder(0.05, 0.04, 2.2, 5, PAL.woodDark, [Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7], [Math.sin(a) * -0.33, 0, Math.cos(a) * 0.33]);
    tri.sphere(0.25, 7, 5, H(0x2a2a2a), [0, 1.2, 0]);
    root.add(new Node(new Mesh(gl, tri), { pos: fire }));
    this.lobbyFires = [this._fireFx(root, fire)];
    const rng = MathU.rng(77);
    for (let i = 0; i < 26; i++) {
      const fo = -6 - rng() * 40, so = (rng() - 0.5) * 70;
      if (clear(fo, so)) continue;
      const p = at(fo, so);
      if (p[1] < 0.6) continue;
      root.add(new Node(M.get('palm' + (i % 5), () => Models.palmTree(i % 5 + 1, 6 + (i % 3))), { pos: p, rot: [0, rng() * 6, 0], sway: 1 }));
    }
    for (const s of [9, -10, 13]) root.add(new Node(M.get('palm' + (s & 3), () => Models.palmTree((s & 3) + 1, 7)), { pos: at(-1 + (s & 1) * 2, s), rot: [0, s, 0], sway: 1 }));
    for (let i = 0; i < 14; i++) { const fo = -4 - rng() * 30, so = (rng() - 0.5) * 50; if (clear(fo, so)) continue; const p = at(fo, so); root.add(new Node(M.get('rock' + (i % 4), () => Models.rock(i % 4 + 1, 1.2, H(0x9a8a76))), { pos: p, rot: [0, rng() * 6, 0], scale: 0.6 + rng() * 1.6 })); }
    // grass field
    const grass = [0, 1, 2, 3].map(() => new GeoBuilder()); // Part 13: four density layers (foliage quality)
    const tuft = Models.grassTuft(3, H(0x7a9a3a)), tuft2 = Models.grassTuft(5, H(0x9aa84a));
    for (let i = 0; i < 520; i++) {
      const fo = -1 - rng() * 22, so = (rng() - 0.5) * 34;
      if (clear(fo, so)) continue;
      const p = at(fo, so);
      if (p[1] < 0.5 || Math.hypot(p[0] - stage[0], p[2] - stage[2]) < 1.2) continue;
      grass[i % 4].append(i % 2 ? tuft : tuft2, p, [0, rng() * 6, 0], 0.8 + rng() * 0.9);
    }
    this._addFoliage(root, grass, null, false);
    this._mountains(root, stage, d, 3);
    this._addWaterAndClouds(root, 5);
    this.lobbyRoot = root;
    return root;
  }
  _fireFx(root, pos) {
    const M = this.game.models;
    const flame = new Node(M.get('flame', () => Models.flame()), { pos: [pos[0], pos[1] + 0.05, pos[2]], emissive: [1, 0.5, 0.15], castShadow: false });
    root.add(flame);
    const sparks = [];
    for (let i = 0; i < 8; i++) {
      const s = new Node(M.get('spark', () => Models.spark()), { pos: pos.slice(), emissive: [1, 0.6, 0.2], castShadow: false });
      s.userData.t = Math.random();
      root.add(s); sparks.push(s);
    }
    const light = { pos: [pos[0], pos[1] + 1.2, pos[2]], intensity: 3.5, color: [1.0, 0.55, 0.2] };
    return { flame, sparks, light, base: pos, lit: true };
  }
  updateFires(dt, t, list = this.fires) {
    const lights = [];
    let near = 0;
    for (const f of list) {
      f.flame.visible = f.lit;
      const ns = Math.round(f.sparks.length * (this.qFx ? this.qFx.sparks : 1)); // Part 13: effects quality
      f.sparks.forEach((s, i) => (s.visible = f.lit && i < ns));
      if (!f.lit) continue;
      const fl = (1 + Math.sin(t * 13 + f.base[0]) * 0.12 + Math.sin(t * 7.3) * 0.08) * (f.size || 1);
      f.flame.scale = fl;
      f.flame.rot[1] += dt * 2;
      for (const s of f.sparks) {
        s.userData.t += dt * 0.7;
        if (s.userData.t > 1) { s.userData.t = 0; s.userData.ox = (Math.random() - 0.5) * 0.5; s.userData.oz = (Math.random() - 0.5) * 0.5; }
        const k = s.userData.t;
        s.pos = [f.base[0] + (s.userData.ox || 0) * (1 + k), f.base[1] + 0.3 + k * 2.2, f.base[2] + (s.userData.oz || 0) * (1 + k)];
        s.scale = (1 - k) * (f.size || 1);
      }
      f.light.intensity = 3.2 * fl * (f.size ? 0.9 : 1);
      lights.push(f.light);
      if (this.game.player) near = Math.max(near, 1 - V3.dist2D(this.game.player.pos, f.base) / 10);
    }
    this.game.renderer.points = lights.concat(this.extraLights || []);
    if (this.game.audio) this.game.audio.fireNear = Math.max(0, near);
  }

  /* ---------------- PLAYABLE ISLAND (async, real progress) ---------------- */
  async buildIsland(def, progress = () => {}) {
    const gl = this.game.renderer.gl, M = this.game.models, R = this.game.resources;
    const step = async (p, label) => { progress(p, label); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };
    this.resetPhysics();
    R.clear();
    this.fires = [];
    this.locations = [];
    this.spring = null;
    await step(0.02, 'Shaping terrain');
    const terrain = new Terrain(def, 360, 161);
    this.terrain = terrain;
    this.def = def;
    const rng = MathU.rng(def.seed * 31 + 7);
    const spawnXZ = terrain.findBeach(Math.PI / 2);
    this.spawn = [spawnXZ[0], terrain.heightAt(spawnXZ[0], spawnXZ[1]), spawnXZ[1]];
    const spring = this._carveSpring(terrain, rng);
    this._carveLakes(terrain, def); // Parts 25/26: a lake and a river on every island (own random stream: the rest of the layout is unchanged)
    await step(0.18, 'Building terrain mesh');
    const root = new Node();
    const tnode = root.add(new Node(new Mesh(gl, terrain.buildGeometry()), { castShadow: false }));
    tnode.underwater = true; tnode.noCullDist = true;
    this.game.renderer.setHeightmap(terrain.heights, terrain.res, terrain.size);
    const taken = [[spring.pos[0], spring.pos[2], spring.radius + 3]];
    this._decorateSpring(root, spring, rng);
    this._buildLakes(root);
    for (const L of this.lakes) taken.push([L.x, L.z, L.r + 3]);
    for (const R of this.rivers) for (const q of R.pts) taken.push([q[0], q[2], R.w + 1]);
    const free = (x, z, r) => {
      if (Math.hypot(x - this.spawn[0], z - this.spawn[2]) < 7) return false;
      for (const t of taken) if (Math.hypot(t[0] - x, t[1] - z) < t[2] + r) return false;
      return true;
    };
    const place = (r, cond, tries = 40) => {
      for (let k = 0; k < tries; k++) {
        const x = (rng() - 0.5) * terrain.size * 0.92, z = (rng() - 0.5) * terrain.size * 0.92;
        const h = terrain.heightAt(x, z);
        if (!cond(h, x, z) || !free(x, z, r)) continue;
        taken.push([x, z, r]);
        return [x, h, z];
      }
      return null;
    };
    const flat = (x, z, lim = 0.86) => terrain.normalAt(x, z)[1] > lim;

    // ---- landmarks first (they reserve space) ----
    await step(0.3, 'Placing landmarks');
    if (def.ruins) this._buildRuins(root, terrain, taken, rng);
    // shipwreck on a far beach (hidden location)
    const wb = terrain.findBeach(-Math.PI / 2 + 0.4);
    const wpos = [wb[0], terrain.heightAt(wb[0], wb[1]) - 0.3, wb[1]];
    const boat = new Node(M.get('boat', () => Models.boatWreck()), { pos: wpos, rot: [0.08, 1.2, 0.25] });
    root.add(boat);
    R.add('wreck', boat, wpos, { id: 'wreck_boat', name: 'Boat Wreck', radius: 2.6, qty: 14, height: 3 });
    taken.push([wpos[0], wpos[2], 6]);
    const cp = [wpos[0] + 3, 0, wpos[2] + 1.5]; cp[1] = terrain.heightAt(cp[0], cp[2]);
    const crate = new Node(M.get('crate', () => Models.crate()), { pos: cp, rot: [0, 0.7, 0] });
    root.add(crate);
    R.add('crate', crate, cp, { id: 'crate_cove', name: "Smuggler's Crate", loot: { map_piece: 1, rope: 2, gold: 1 }, radius: 0.6, height: 1 });
    this.locations.push({ id: 'cove', name: "Smuggler's Cove", pos: wpos, radius: 14 });
    // jeep near spawn (abandoned object)
    const jx = this.spawn[0] + 10, jz = this.spawn[2] - 9;
    const jp = [jx, terrain.heightAt(jx, jz), jz];
    const jeep = new Node(M.get('jeep', () => Models.jeep()), { pos: jp, rot: [0.05, 2.4, 0.04] });
    root.add(jeep);
    R.add('wreck', jeep, jp, { id: 'wreck_jeep', name: 'Rusted Jeep', radius: 1.8, qty: 12, height: 2 });
    taken.push([jx, jz, 4]);
    // lookout: the highest point gets a statue + chest
    let hi = [0, -99, 0];
    for (let k = 0; k < 600; k++) { const x = (rng() - 0.5) * 220, z = (rng() - 0.5) * 220, h = terrain.heightAt(x, z); if (h > hi[1]) hi = [x, h, z]; }
    const st = new Node(M.get('statue', () => Models.statueHead()), { pos: [hi[0], hi[1] - 0.3, hi[2]], rot: [0, rng() * 6, 0] });
    root.add(st);
    this.addCollider({ type: 'circle', x: hi[0], z: hi[2], r: 1.0, y0: hi[1] - 1, y1: hi[1] + 3 });
    const chp = [hi[0] + 2, 0, hi[2] + 1]; chp[1] = terrain.heightAt(chp[0], chp[2]);
    const chest = new Node(M.get('chest', () => Models.chest()), { pos: chp, rot: [0, rng() * 6, 0] });
    root.add(chest);
    R.add('chest', chest, chp, { id: 'chest_lookout', name: 'Weathered Chest', loot: { gold: 3, map_piece: 1, bandage: 1 }, radius: 0.6, height: 1 });
    taken.push([hi[0], hi[2], 5]);
    this.locations.push({ id: 'lookout', name: 'Lookout Peak', pos: hi, radius: 10 });

    // ---- trees ----
    await step(0.42, 'Growing trees');
    const kinds = def.trees;
    for (let i = 0; i < def.treeCount; i++) {
      const kind = kinds[i % kinds.length];
      const p = place(1.5, (h, x, z) => {
        if (h < 0.9 || !flat(x, z, 0.8)) return false;
        if (kind === 'palm' && def.id === 'desert') { const r = Math.hypot(x, z); return h < 6 || rng() < 0.25; }
        return true;
      });
      if (!p) continue;
      const seed = (i % 6) + 1;
      const n = new Node(M.get(kind + seed, () => WorldManager.treeGeo(kind, seed)), { pos: p, rot: [0, rng() * 6.28, 0], scale: 0.85 + rng() * 0.4, sway: 1 });
      root.add(n);
      R.add('tree', n, p, { id: 'tree_' + i, name: WorldManager.treeName(kind), kind, qty: kind === 'dead' ? 4 : 6 });
    }
    // ---- rocks ----
    await step(0.55, 'Scattering rocks');
    const rockCol = H(def.rockColor);
    for (let i = 0; i < 70; i++) {
      const p = place(1.4, (h) => h > 0.3);
      if (!p) continue;
      const s = 0.7 + rng() * 0.7;
      const n = new Node(M.get('rock_' + def.id + (i % 5), () => Models.rock((i % 5) + 1, 1, rockCol)), { pos: [p[0], p[1] - 0.1, p[2]], rot: [0, rng() * 6, 0], scale: s });
      root.add(n);
      R.add('rock', n, p, { id: 'rock_' + i, name: 'Rock', radius: 0.95 * s, height: 1.5 * s });
    }
    // big decorative boulders (collide only)
    for (let i = 0; i < 18; i++) {
      const p = place(4, (h) => h > -2 && h < 8);
      if (!p) continue;
      const s = 2.5 + rng() * 2.5;
      root.add(new Node(M.get('boulder' + (i % 3), () => Models.rock(10 + (i % 3), 1, rockCol.map((v) => v * 0.9))), { pos: [p[0], p[1] - s * 0.3, p[2]], rot: [0, rng() * 6, 0], scale: s }));
      this.addCollider({ type: 'circle', x: p[0], z: p[2], r: s * 1.05, y0: p[1] - 5, y1: p[1] + s * 1.2 });
    }
    // ---- scrap, branches, plants ----
    await step(0.64, 'Spawning resources');
    for (let i = 0; i < 22; i++) {
      const p = place(1.2, (h) => h > 0.4 && h < 5);
      if (!p) continue;
      const n = new Node(M.get('scrap' + (i % 3), () => Models.scrapPile(i % 3 + 1)), { pos: p, rot: [0, rng() * 6, 0] });
      root.add(n);
      R.add('scrap', n, p, { id: 'scrap_' + i, name: 'Scrap Pile', height: 1 });
    }
    for (let i = 0; i < 40; i++) {
      const p = place(0.8, (h) => h > 0.5);
      if (!p) continue;
      const n = new Node(M.get('branch' + (i % 3), () => Models.branchPile(i % 3 + 1)), { pos: p, rot: [0, rng() * 6, 0] });
      root.add(n);
      R.add('branch', n, p, { id: 'branch_' + i, name: 'Branches' });
    }
    for (let i = 0; i < 45; i++) {
      const p = place(0.8, (h) => h > 0.8);
      if (!p) continue;
      const n = new Node(M.get('succulent' + (i % 3), () => Models.succulent(i % 3 + 1)), { pos: p, rot: [0, rng() * 6, 0], sway: 1 });
      root.add(n);
      R.add('fiber', n, p, { id: 'fiber_' + i, name: 'Agave Plant', collide: false });
    }
    for (let i = 0; i < 28; i++) {
      const p = place(1, (h) => h > 1.2);
      if (!p) continue;
      const n = new Node(M.get('berrybush' + (i % 3), () => Models.bush(i % 3 + 1, true)), { pos: p, rot: [0, rng() * 6, 0], sway: 0.6 });
      root.add(n);
      R.add('berry', n, p, { id: 'berry_' + i, name: 'Berry Bush', collide: false });
    }
    // beach pickups
    const beachPick = (type, count, model, name) => {
      for (let i = 0; i < count; i++) {
        const p = place(0.5, (h) => h > 0.15 && h < 1.6);
        if (!p) continue;
        const n = new Node(model(), { pos: p, rot: [0, rng() * 6, 0] });
        root.add(n);
        R.add(type, n, p, { id: type + '_' + i, name });
      }
    };
    beachPick('coconut', 22, () => M.get('coconutItem', () => Models.coconutItem()), 'Coconut');
    beachPick('crab', 16, () => M.get('crab', () => Models.crab()), 'Crab');
    beachPick('shell', 22, () => M.get('shell', () => Models.shell()), 'Sea Shell');
    beachPick('bottle', 7, () => M.get('bottleItem', () => Models.bottle()), 'Washed-up Bottle');
    // abandoned crates & barrels
    for (let i = 0; i < 8; i++) {
      const p = place(1.2, (h) => h > 0.5 && h < 6);
      if (!p) continue;
      const n = new Node(M.get('crate', () => Models.crate()), { pos: p, rot: [0, rng() * 6, 0] });
      root.add(n);
      R.add('crate', n, p, { id: 'crate_' + i, name: 'Abandoned Crate', radius: 0.6, height: 1 });
      const bp = [p[0] + 1.1, p[1], p[2] + 0.4];
      root.add(new Node(M.get('barrel', () => Models.barrel()), { pos: bp, rot: [rng() < 0.4 ? 1.5 : 0, rng() * 6, 0] }));
      this.addCollider({ type: 'circle', x: bp[0], z: bp[2], r: 0.4, y0: p[1] - 1, y1: p[1] + 1 });
    }
    // ---- decoration: grass + dry shrubs (merged, non-interactive) ----
    await step(0.78, 'Planting vegetation');
    const grass = [0, 1, 2, 3].map(() => new GeoBuilder()); // Part 13: four density layers (foliage quality)
    const pal = def.palette;
    const tufts = [Models.grassTuft(2, H(pal.grass)), Models.grassTuft(4, PAL.dryGrass), Models.grassTuft(6, H(pal.sand2).map((v) => v * 0.85))];
    for (let i = 0; i < 1400; i++) {
      const x = (rng() - 0.5) * terrain.size * 0.9, z = (rng() - 0.5) * terrain.size * 0.9, h = terrain.heightAt(x, z);
      if (h < 1.2 || !flat(x, z, 0.8)) continue;
      grass[i % 4].append(tufts[i % 3], [x, h - 0.05, z], [0, rng() * 6, 0], 0.7 + rng() * 0.9);
    }
    const shrubs = new GeoBuilder();
    const sh = Models.bush(9, false, H(0x8a8a4a));
    for (let i = 0; i < 90; i++) {
      const x = (rng() - 0.5) * terrain.size * 0.85, z = (rng() - 0.5) * terrain.size * 0.85, h = terrain.heightAt(x, z);
      if (h < 1.5) continue;
      shrubs.append(sh, [x, h - 0.1, z], [0, rng() * 6, 0], 0.5 + rng() * 0.6);
    }
    this._addFoliage(root, grass, shrubs, true);
    await step(0.9, 'Forming clouds & sky');
    this._addWaterAndClouds(root, def.seed);
    this.root = root;
    await step(0.97, 'Finalising world');
    return root;
  }
  /* ---------- fresh water spring (water source) ---------- */
  _carveSpring(terrain, rng) {
    let best = null;
    for (let k = 0; k < 500; k++) {
      const a = rng() * Math.PI * 2, d = 22 + rng() * 30;
      const x = this.spawn[0] + Math.cos(a) * d, z = this.spawn[2] + Math.sin(a) * d * 0.6 - d * 0.6;
      const h = terrain.heightAt(x, z);
      if (h < 1.6 || h > 9) continue;
      const fl = terrain.normalAt(x, z)[1];
      if (!best || fl > best[3]) best = [x, h, z, fl];
    }
    if (!best) best = [this.spawn[0], terrain.heightAt(this.spawn[0], this.spawn[2] - 30) + 0.5, this.spawn[2] - 30, 1];
    const [cx, cy, cz] = best, R = 6.5, res = terrain.res, cell = terrain.cell, half = terrain.size / 2;
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const x = -half + i * cell, z = -half + j * cell, d = Math.hypot(x - cx, z - cz);
      if (d > R + 4) continue;
      const k = j * res + i;
      // flatten around the pool, then dig the basin
      const flat = MathU.smooth(MathU.clamp((R + 4 - d) / 4, 0, 1));
      terrain.heights[k] = MathU.lerp(terrain.heights[k], cy, flat);
      if (d < R) terrain.heights[k] = cy - 1.3 * MathU.smooth(1 - d / R);
    }
    this.spring = { id: 'spring', name: 'Fresh Water Spring', pos: [cx, cy - 0.35, cz], radius: R, level: cy - 0.35 };
    this.locations.push({ id: 'spring', name: 'Fresh Water Spring', pos: [cx, cy, cz], radius: 12, spring: true });
    return this.spring;
  }
  /* Parts 25/26: lake basin + river channel carved into the heightmap before the terrain mesh is built */
  _carveLakes(terrain, def) {
    this.lakes = []; this.rivers = []; this.pockets = [];
    if (this.spring) this.lakes.push({ id: 'spring', x: this.spring.pos[0], z: this.spring.pos[2], r: this.spring.radius, level: this.spring.level, spring: true });
    const rng = MathU.rng(def.seed * 53 + 11), res = terrain.res, cell = terrain.cell, half = terrain.size / 2, H0 = terrain.heights;
    const sp = this.spring ? this.spring.pos : this.spawn, R = 12 + Math.floor(rng() * 4);
    let best = null;
    for (let k = 0; k < 700; k++) {
      const x = (rng() - 0.5) * terrain.size * 0.6, z = (rng() - 0.5) * terrain.size * 0.6, h = terrain.heightAt(x, z);
      if (h < 3 || h > 16 || Math.hypot(x - this.spawn[0], z - this.spawn[2]) < 50 || Math.hypot(x - sp[0], z - sp[2]) < R + 18) continue;
      let lo = 1e9, hi = -1e9;
      for (let a = 0; a < 12; a++) { const hh = terrain.heightAt(x + Math.cos(a * 0.52) * R, z + Math.sin(a * 0.52) * R); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
      if (lo < 2.2 || hi - lo > 6) continue;
      const sc = -(hi - lo) + rng() * 0.5;
      if (!best || sc > best[3]) best = [x, z, lo, sc];
    }
    if (!best) return;
    const [cx, cz, rim] = best, level = rim - 0.4, depth = 2.8;
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const x = -half + i * cell, z = -half + j * cell, d = Math.hypot(x - cx, z - cz);
      if (d > R * 1.35) continue;
      const k = j * res + i;
      if (d < R) H0[k] = Math.min(H0[k], level - 0.3 - depth * (1 - (d / R) ** 2));
      else H0[k] = Math.min(H0[k], MathU.lerp(level + 0.15, H0[k], MathU.smooth((d - R) / (R * 0.35))));
    }
    this.lakes.push({ id: 'lake', x: cx, z: cz, r: R, level });
    // river: from the lake's lowest rim point down to the sea, never flowing uphill
    // outlets tried from the lowest rim point up; the river must reach the sea and stay away from the spawn beach and dock
    const outlets = [];
    for (let a = 0; a < 24; a++) { const ang = (a / 24) * Math.PI * 2; outlets.push([ang, terrain.heightAt(cx + Math.cos(ang) * (R + 4), cz + Math.sin(ang) * (R + 4))]); }
    outlets.sort((p, q) => p[1] - q[1]);
    const trace = (a0) => {
      const pts = [[cx + Math.cos(a0) * (R - 1), level - 0.35, cz + Math.sin(a0) * (R - 1)]];
      let x = cx + Math.cos(a0) * (R + 2), z = cz + Math.sin(a0) * (R + 2), lv = level - 0.35, dir = a0;
      for (let k = 0; k < 140; k++) {
        let bestA = dir, bestH = 1e9;
        for (const da of [-0.5, -0.25, 0, 0.25, 0.5]) { const ang = dir + da, hh = terrain.heightAt(x + Math.cos(ang) * 3, z + Math.sin(ang) * 3); if (hh < bestH) { bestH = hh; bestA = ang; } }
        dir = bestA; x += Math.cos(dir) * 3; z += Math.sin(dir) * 3;
        const th = terrain.heightAt(x, z);
        lv = Math.min(lv - 0.03, th - 0.25);
        pts.push([x, lv, z]);
        if (Math.hypot(x - this.spawn[0], z - this.spawn[2]) < 45 || Math.abs(Math.atan2(z, x) - Math.atan2(this.spawn[2], this.spawn[0])) % (Math.PI * 2) < 0.9 && Math.hypot(x, z) > Math.hypot(this.spawn[0], this.spawn[2]) - 25) return null;
        if (th < -0.3) return pts;
        if (Math.abs(x) > half - 6 || Math.abs(z) > half - 6) return null;
      }
      return null;
    };
    let pts = null;
    for (const [ang] of outlets.slice(0, 8)) { pts = trace(ang); if (pts && pts.length >= 4) break; pts = null; }
    if (!pts) return;
    const w = 2.4, box = [1e9, 1e9, -1e9, -1e9];
    for (const q of pts) { box[0] = Math.min(box[0], q[0] - w - 2); box[1] = Math.min(box[1], q[2] - w - 2); box[2] = Math.max(box[2], q[0] + w + 2); box[3] = Math.max(box[3], q[2] + w + 2); }
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const X = -half + i * cell, Z = -half + j * cell;
      if (X < box[0] || X > box[2] || Z < box[1] || Z > box[3]) continue;
      let dmin = 1e9, hb = 0;
      for (let n = 0; n < pts.length - 1; n++) {
        const A = pts[n], B = pts[n + 1], dx = B[0] - A[0], dz = B[2] - A[2], l2 = dx * dx + dz * dz || 1;
        const t = MathU.clamp(((X - A[0]) * dx + (Z - A[2]) * dz) / l2, 0, 1), d = Math.hypot(X - (A[0] + dx * t), Z - (A[2] + dz * t));
        if (d < dmin) { dmin = d; hb = MathU.lerp(A[1], B[1], t); }
      }
      const k = j * res + i;
      if (dmin < w) H0[k] = Math.min(H0[k], hb - 0.35 * (1 - (dmin / w) ** 2));
      else if (dmin < w + 2.5) H0[k] = Math.min(H0[k], MathU.lerp(hb + 0.2, H0[k], MathU.smooth((dmin - w) / 2.5)));
    }
    this.rivers.push({ id: 'river', pts, w, box });
  }
  _buildLakes(root) {
    for (const L of this.lakes) {
      if (L.spring) continue; // the spring has its own water disc
      const n = new Node(new Mesh(this.game.renderer.gl, new GeoBuilder().cylinder(L.r + 0.6, L.r + 0.6, 0.02, 28, H(0x3aa8c8), [0, -0.02, 0])), { pos: [L.x, L.level, L.z], alpha: 0.8, emissive: [0.02, 0.07, 0.1], castShadow: false });
      root.add(n);
    }
    for (const R of this.rivers) {
      const g = new GeoBuilder(), col = H(0x3a98b8), P = R.pts;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * R.w, nz = dx / l * R.w;
        const y0 = a[1] + 0.22, y1 = b[1] + 0.22;
        g._quad(null, [a[0] - nx, y0, a[2] - nz], [a[0] + nx, y0, a[2] + nz], [b[0] + nx, y1, b[2] + nz], [b[0] - nx, y1, b[2] - nz], col);
      }
      const n = new Node(new Mesh(this.game.renderer.gl, g), { alpha: 0.78, emissive: [0.02, 0.07, 0.1], castShadow: false });
      n.doubleSided = true; n.noCullDist = true;
      root.add(n);
    }
  }
  _decorateSpring(root, sp, rng) {
    const M = this.game.models;
    const water = new Node(M.get('waterDisc', () => Models.waterDisc()), { pos: sp.pos.slice(), scale: sp.radius * 0.93, alpha: 0.78, emissive: [0.02, 0.08, 0.1], castShadow: false });
    water.userData.spring = true;
    root.add(water);
    this.springWater = water;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rng() * 0.2, r = sp.radius + 0.4 + rng() * 0.6;
      const x = sp.pos[0] + Math.cos(a) * r, z = sp.pos[2] + Math.sin(a) * r;
      root.add(new Node(M.get('springrock' + (i % 3), () => Models.rock(20 + (i % 3), 0.6, H(0x8f8a80))), { pos: [x, this.terrain.heightAt(x, z) - 0.1, z], rot: [0, rng() * 6, 0], scale: 0.7 + rng() * 0.6 }));
      if (i % 3 === 0) root.add(new Node(M.get('reeds' + (i % 2), () => Models.reeds(i % 2 + 1)), { pos: [sp.pos[0] + Math.cos(a + 0.2) * (sp.radius - 0.3), sp.pos[1] - 0.2, sp.pos[2] + Math.sin(a + 0.2) * (sp.radius - 0.3)], sway: 2 }));
    }
    // waterfall-ish spring source rock
    const src = [sp.pos[0] + sp.radius + 1.2, 0, sp.pos[2]];
    src[1] = this.terrain.heightAt(src[0], src[2]);
    root.add(new Node(M.get('boulder0', () => Models.rock(10, 1, H(0x9a9080))), { pos: [src[0], src[1] - 0.6, src[2]], scale: 2.2 }));
    this.addCollider({ type: 'circle', x: src[0], z: src[2], r: 2.2, y0: src[1] - 3, y1: src[1] + 3 });
  }
  /* ---------- interaction provider: spring & sea shore ---------- */
  interactables(pos, facing, out) {
    const g = this.game, inv = g.inventory, p = g.player;
    const sp = this.spring;
    if (sp && V3.dist2D(pos, sp.pos) < sp.radius + 1.6 && Math.abs(pos[1] - sp.pos[1]) < 3) {
      out.push({ key: 'spring', name: 'Fresh Water Spring', detail: 'Clean, drinkable water', hint: '', pos: sp.pos, score: 0.5, actions: [
        inv.equippedTool && inv.equippedTool.id === 'watering_can'
          ? { key: 'interact', label: 'Refill watering can', anim: 'scoop', run: () => g.farm.refillCan('spring') }
          : { key: 'interact', label: 'Drink', anim: 'scoop', disabled: p.thirst >= 99.5, run: () => this.drinkSpring() },
        { key: 'alt', label: `Fill bottles (${inv.count('bottle_empty')} empty)`, anim: 'scoop', disabled: !inv.count('bottle_empty'), run: () => this.fillBottles('bottle_clean') },
      ] });
      return;
    }
    if (p.inWater) {
      const n = inv.count('bottle_empty');
      out.push({ key: 'sea', name: 'Sea Water', detail: 'Salty — boil before drinking', hint: n ? '' : 'You need an empty bottle', pos, score: 3, actions: [
        { key: 'interact', label: `Fill bottle with seawater`, anim: 'scoop', disabled: !n, run: () => this.fillBottles('bottle_sea', 1) },
      ] });
    }
  }
  drinkSpring() {
    const p = this.game.player, before = { thirst: p.thirst, hunger: p.hunger, health: p.health };
    p.thirst = Math.min(100, p.thirst + 35);
    this.game.audio.sfx('drink');
    this.game.stats('drank', 1); this.game.stats('freshWater', 1);
    this.game.ui.statPopups(before, p);
    return { msg: 'Refreshing spring water' };
  }
  fillBottles(kind, max = 99) {
    const inv = this.game.inventory;
    const n = Math.min(max, inv.count('bottle_empty'));
    if (!n) return { error: 'You need an empty bottle' };
    inv.bag.remove('bottle_empty', n);
    inv.addItems({ [kind]: n });
    this.game.audio.sfx('splash');
    if (kind === 'bottle_clean') this.game.stats('freshWater', n);
    return { items: { [kind]: n } };
  }
  _buildRuins(root, terrain, taken, rng) {
    const M = this.game.models, R = this.game.resources;
    // find a flat inland spot
    let best = null;
    for (let k = 0; k < 400; k++) {
      const x = (rng() - 0.5) * 160, z = (rng() - 0.5) * 160, h = terrain.heightAt(x, z);
      if (h < 2 || Math.hypot(x - this.spawn[0], z - this.spawn[2]) < 40) continue;
      if (this.spring && Math.hypot(x - this.spring.pos[0], z - this.spring.pos[2]) < 30) continue;
      const fl = terrain.normalAt(x, z)[1];
      if (!best || fl > best[3]) best = [x, h, z, fl];
    }
    const [cx, cy, cz] = best;
    const at = (dx, dz) => [cx + dx, terrain.heightAt(cx + dx, cz + dz) - 0.2, cz + dz];
    const arch = at(0, -6);
    root.add(new Node(M.get('arch', () => Models.arch()), { pos: arch }));
    this.addCollider({ type: 'circle', x: arch[0] - 1.8, z: arch[2], r: 0.7, y0: arch[1] - 1, y1: arch[1] + 4 });
    this.addCollider({ type: 'circle', x: arch[0] + 1.8, z: arch[2], r: 0.7, y0: arch[1] - 1, y1: arch[1] + 4 });
    const pillars = [[-5, -2, false], [5, -2, true], [-5, 4, true], [5, 4, false], [-5, 10, false], [5, 10, true]];
    for (const [dx, dz, br] of pillars) {
      const p = at(dx, dz);
      root.add(new Node(M.get(br ? 'pillarB' : 'pillar', () => Models.pillar(br)), { pos: p, rot: [0, rng(), 0] }));
      this.addCollider({ type: 'circle', x: p[0], z: p[2], r: 0.6, y0: p[1] - 1, y1: p[1] + 4.5 });
    }
    for (const [dx, dz, rot, len] of [[-8, 4, Math.PI / 2, 10], [8, 5, Math.PI / 2, 8], [0, 14, 0, 9]]) {
      const p = at(dx, dz);
      root.add(new Node(M.get('ruinwall' + len, () => Models.ruinWall(len, len)), { pos: p, rot: [0, rot, 0] }));
      this.addCollider({ type: 'box', x: p[0], z: p[2], hw: len / 2, hd: 0.4, rot, y0: p[1] - 1, y1: p[1] + 3 });
    }
    const cp = at(0, 11);
    const chest = new Node(M.get('chest', () => Models.chest()), { pos: cp, rot: [0, Math.PI, 0] });
    root.add(chest);
    R.add('chest', chest, cp, { id: 'chest_temple', name: 'Ancient Chest', loot: { gold: 4, map_piece: 1, flint: 3 }, radius: 0.6, height: 1 });
    taken.push([cx, cz + 4, 16]);
    this.locations.push({ id: 'temple', name: 'Sunken Temple Ruins', pos: [cx, cy, cz + 4], radius: 14 });
  }
  /* discovery of hidden locations */
  checkDiscoveries(pos, discovered) {
    for (const l of this.locations) {
      if (discovered.includes(l.id)) continue;
      if (V3.dist2D(pos, l.pos) >= l.radius) continue;
      // Parts 25/26: underwater places are found by diving down to them; cave chambers from inside the cave
      if (l.under && !(pos[1] < l.pos[1] + 6 && this.game.dive && this.game.dive.under)) continue;
      if (l.needs && !l.needs()) continue;
      discovered.push(l.id); return l;
    }
    return null;
  }
}

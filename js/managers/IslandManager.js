/* =========================================================
   IslandManager: island catalogue, unlock progression,
   procedural terrain heightfields and preview renders.
   ========================================================= */
class Terrain {
  constructor(def, size = 360, res = 161) {
    this.def = def;
    this.size = size;
    this.res = res;
    this.cell = size / (res - 1);
    this.heights = new Float32Array(res * res);
    this.seed = def.seed;
    const hm = def.height || 1;
    const sx = def.seed * 17.31, sz = def.seed * 9.71;
    for (let j = 0; j < res; j++)
      for (let i = 0; i < res; i++) {
        const x = -size / 2 + i * this.cell, z = -size / 2 + j * this.cell;
        this.heights[j * res + i] = Terrain.heightFn(x, z, sx, sz, hm, def.id === 'lobby');
      }
  }
  static heightFn(x, z, sx, sz, hm, lobby) {
    const a = Math.atan2(z, x);
    const coast = Noise.fbm(Math.cos(a) * 1.3 + sx, Math.sin(a) * 1.3 + sz, 3);
    const R = (lobby ? 90 : 128) + coast * 70;
    const t = Math.hypot(x, z) / R;
    const shape = MathU.smooth(MathU.clamp((1.1 - t) / 0.35, 0, 1));
    const hills = Noise.fbm(x * 0.011 + sx, z * 0.011 + sz, 4);
    const dunes = Math.sin(x * 0.05 + Noise.perlin(x * 0.02, z * 0.02) * 3) * 0.6;
    const inner = MathU.smooth(MathU.clamp((0.85 - t) / 0.5, 0, 1));
    let land = 1.0 + dunes * 0.8 * inner + Math.max(0, hills + 0.15) * 26 * hm * inner;
    const ridge = 1 - Math.abs(Noise.perlin(x * 0.02 + sz, z * 0.02 + sx));
    land += Math.pow(ridge, 4) * 6 * hm * inner;
    return MathU.lerp(-16, land, shape) + (1 - shape) * Noise.perlin(x * 0.05, z * 0.05) * 2;
  }
  heightAt(x, z) {
    const fx = (x + this.size / 2) / this.cell, fz = (z + this.size / 2) / this.cell;
    if (fx < 0 || fz < 0 || fx >= this.res - 1 || fz >= this.res - 1) return -16;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const r = this.res, h = this.heights;
    // match mesh triangulation (a,c,b / b,c,d)
    const a = h[j * r + i], b = h[j * r + i + 1], c = h[(j + 1) * r + i], d = h[(j + 1) * r + i + 1];
    if (u + v <= 1) return a + (b - a) * u + (c - a) * v;
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  normalAt(x, z) {
    const e = 0.8;
    return V3.norm([this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e)]);
  }
  buildGeometry() {
    const r = this.res, P = this.def.palette;
    const sand = H(P.sand), sand2 = H(P.sand2), grass = H(P.grass), rock = H(P.rock), wet = sand.map((v) => v * 0.72);
    const pos = new Float32Array(r * r * 3), nrm = new Float32Array(r * r * 3), col = new Float32Array(r * r * 3);
    for (let j = 0; j < r; j++)
      for (let i = 0; i < r; i++) {
        const k = j * r + i;
        const x = -this.size / 2 + i * this.cell, z = -this.size / 2 + j * this.cell;
        const h = this.heights[k];
        pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
        const hl = this.heights[j * r + Math.max(0, i - 1)], hr = this.heights[j * r + Math.min(r - 1, i + 1)];
        const hd = this.heights[Math.max(0, j - 1) * r + i], hu = this.heights[Math.min(r - 1, j + 1) * r + i];
        const n = V3.norm([hl - hr, 2 * this.cell, hd - hu]);
        nrm.set(n, k * 3);
        const patch = Noise.fbm(x * 0.03 + 5, z * 0.03 + 9, 3);
        let c = MathU.lerpColor(sand, sand2, MathU.clamp(patch * 2 + 0.5, 0, 1));
        if (h < 0.6) c = MathU.lerpColor(wet, c, MathU.clamp((h + 0.4) / 1.0, 0, 1));
        const g = MathU.clamp((patch + 0.05) * 4, 0, 1) * MathU.clamp((h - 2.5) / 3, 0, 1);
        c = MathU.lerpColor(c, grass, g);
        const slope = 1 - n[1];
        c = MathU.lerpColor(c, rock, MathU.clamp((slope - 0.18) * 5, 0, 1));
        const jit = (Noise.perlin(x * 0.7, z * 0.7)) * 0.06;
        col[k * 3] = MathU.clamp(c[0] + jit, 0, 1); col[k * 3 + 1] = MathU.clamp(c[1] + jit, 0, 1); col[k * 3 + 2] = MathU.clamp(c[2] + jit, 0, 1);
      }
    const idx = new Uint32Array((r - 1) * (r - 1) * 6);
    let p = 0;
    for (let j = 0; j < r - 1; j++)
      for (let i = 0; i < r - 1; i++) {
        const a = j * r + i, b = a + 1, c = a + r, d = c + 1;
        idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
      }
    return { pos, nrm, col, idx };
  }
  // find a beach spawn on the coast in direction `angle`
  findBeach(angle = Math.PI / 2) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    let last = [0, 0];
    for (let d = 0; d < this.size / 2; d += 1) {
      const x = dx * d, z = dz * d, h = this.heightAt(x, z);
      if (h < 0.4 && d > 20) break;
      last = [x, z];
    }
    return [last[0] - dx * 6, last[1] - dz * 6];
  }
}

class IslandManager {
  constructor(game) {
    this.game = game;
    this.previews = {};
  }
  get list() { return ISLANDS; }
  get(id) { return ISLANDS.find((i) => i.id === id) || ISLANDS[0]; }
  progressFor(island) {
    const st = this.game.save.profile.stats;
    if (!island.unlock) return { ok: true, parts: [] };
    const parts = [];
    if (island.unlock.days) parts.push({ label: 'Days survived', have: st.days, need: island.unlock.days });
    if (island.unlock.structures) parts.push({ label: 'Structures built', have: st.structures, need: island.unlock.structures });
    if (island.unlock.maps) parts.push({ label: 'Map pieces', have: st.maps, need: island.unlock.maps });
    return { ok: parts.every((p) => p.have >= p.need), parts };
  }
  isUnlocked(id) {
    const pr = this.game.save.profile;
    return pr.unlockedIslands.includes(id) || this.progressFor(this.get(id)).ok;
  }
  // called whenever stats change; returns newly unlocked islands
  checkUnlocks() {
    const pr = this.game.save.profile;
    const fresh = [];
    for (const isl of ISLANDS) {
      if (!pr.unlockedIslands.includes(isl.id) && this.progressFor(isl).ok) { pr.unlockedIslands.push(isl.id); fresh.push(isl); }
    }
    if (fresh.length) this.game.save.saveProfile();
    return fresh;
  }
  /* Render a preview image of each island from the air (real render, offscreen renderer) */
  renderPreview(island) {
    const g = this.game, r = g.iconRenderer, gl = r.gl;
    r.canvas.width = 480; r.canvas.height = 270;
    const terrain = new Terrain(island, 360, 81);
    const mesh = new Mesh(gl, terrain.buildGeometry());
    const root = new Node();
    const t = root.add(new Node(mesh, { castShadow: false }));
    t.underwater = true; t.noCullDist = true;
    const rng = MathU.rng(island.seed);
    for (let i = 0; i < 90; i++) {
      const x = (rng() - 0.5) * 260, z = (rng() - 0.5) * 260, h = terrain.heightAt(x, z);
      if (h < 0.8 || terrain.normalAt(x, z)[1] < 0.85) continue;
      const kind = island.trees[i % island.trees.length];
      const m = g.iconModels.get('prev_' + kind, () => WorldManager.treeGeo(kind, 3));
      root.add(new Node(m, { pos: [x, h, z], scale: 1.8 }));
    }
    const env = r.env;
    env.sunDir = V3.norm([0.5, 0.7, 0.4]); env.skySun = env.sunDir; env.night = 0;
    env.zenith = island.sky.zenith; env.horizon = island.sky.horizon; env.fogCol = island.sky.horizon;
    env.fogNear = 250; env.fogFar = 900; env.deep = H(island.palette.deep); env.shallow = H(island.palette.shallow);
    env.sunCol = [1.6, 1.45, 1.25]; env.skyAmb = [0.42, 0.5, 0.62]; env.groundAmb = [0.32, 0.28, 0.22];
    r.setHeightmap(terrain.heights, terrain.res, terrain.size);
    r.viewDistance = 1200;
    r.render(root, { pos: [175, 125, 235], target: [0, -5, 0], fov: 0.85, far: 2500 }, { water: g.iconWater, noShadow: true });
    this.previews[island.id] = r.canvas.toDataURL('image/jpeg', 0.85);
    mesh.dispose();
    return this.previews[island.id];
  }
}

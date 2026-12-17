/* =========================================================
   Parts 25 + 26 models: sea plants, coral, underwater sites,
   marine animals, cave interiors, new land places, treasure,
   and icons for the exploration gear. Original low-poly designs.
   ========================================================= */
Object.assign(Models, {
  /* ---------------- seabed (merged into a few meshes by the world builder) ---------------- */
  kelp(seed = 1, h = 3) {
    const g = new GeoBuilder(), rng = MathU.rng(seed * 13 + 1), c1 = H(0x3a6a2a), c2 = H(0x4a7a30);
    for (let i = 0; i < 3; i++) {
      const ox = (rng() - 0.5) * 0.4, oz = (rng() - 0.5) * 0.4, hh = h * (0.7 + rng() * 0.5);
      g.cylinder(0.03, 0.02, hh, 4, c1, [ox, 0, oz], [(rng() - 0.5) * 0.15, 0, (rng() - 0.5) * 0.15]);
      for (let k = 1; k < 5; k++) g.frond(0.45, 0.18, 0.05, k % 2 ? c2 : c1, [ox, (hh * k) / 5, oz], [0, rng() * 6, 0.5]);
    }
    return g;
  },
  coralBranch(seed = 1, col = 0xe86a5a) {
    const g = new GeoBuilder(), rng = MathU.rng(seed * 7 + 3), c = H(col);
    for (let i = 0; i < 6; i++) {
      const a = rng() * 6.28, t = 0.35 + rng() * 0.5;
      g.cylinder(0.05, 0.025, t, 5, c, [0, 0, 0], [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5]);
      g.sphere(0.04, 4, 3, c, [Math.sin(Math.cos(a) * 0.5) * t * -1 + Math.sin(Math.sin(a) * 0.5) * 0, t * 0.9, 0]);
    }
    return g;
  },
  coralBrain(col = 0xd8a040) { const g = new GeoBuilder(); g.rock(0.45, H(col), [0, 0.15, 0], null, null, 5, 0.6); return g; },
  seaFan(col = 0x9a3ab0) { const g = new GeoBuilder(); g.box(0.04, 0.8, 0.7, H(col), [0, 0, 0]); g.cylinder(0.03, 0.02, 0.3, 4, H(0x6a2a7a), [0, 0, 0]); return g; },
  oyster() { const g = new GeoBuilder(); g.sphere(0.2, 6, 3, H(0x7a7a6a), [0, 0.04, 0], null, [1, 0.35, 0.8]); g.sphere(0.19, 6, 3, H(0x9a9480), [0, 0.1, -0.02], [-0.25, 0, 0], [1, 0.3, 0.8]); return g; },
  sunkenCrate() { const g = new GeoBuilder(); g.box(0.9, 0.7, 0.7, H(0x5a5040), [0, 0, 0], [0, 0, 0.12]); g.box(0.92, 0.08, 0.72, H(0x3a3a30), [0, 0.32, 0], [0, 0, 0.12]); for (let i = 0; i < 4; i++) g.sphere(0.06, 4, 2, H(0xc8c0a8), [-0.3 + i * 0.2, 0.72, 0.1 * (i % 2)]); return g; },
  /* ---------------- underwater sites ---------------- */
  sunkenShip() {
    const g = new GeoBuilder(), hull = H(0x4a3a2a), dark = H(0x2a2018), moss = H(0x3a5a3a);
    g.box(3.4, 1.8, 11, hull, [0, 0, 0], [0, 0, 0.28]);
    g.box(3.0, 0.15, 10, dark, [0, 1.75, 0], [0, 0, 0.28]);
    g.box(2.2, 1.2, 3, hull, [0.2, 1.8, -3], [0, 0, 0.28]);
    g.cylinder(0.18, 0.15, 6, 6, dark, [0.6, 1.8, 1], [0.4, 0, 0.9]);
    g.box(0.1, 1.4, 2.6, H(0xd8d0b0), [1.8, 4, 1.5], [0.4, 0, 0.9]);
    g.box(3.6, 2, 0.3, dark, [0, -0.1, 5.4], [0.3, 0, 0.28]);
    for (let i = 0; i < 6; i++) g.sphere(0.35, 5, 3, moss, [-1.3 + (i % 3) * 1.3, 1.85, -4 + i * 1.5], null, [1, 0.4, 1]);
    return g;
  },
  seaRuins() {
    const g = new GeoBuilder(), st = H(0xb8b0a0), dk = H(0x8a8478), moss = H(0x4a6a3a);
    for (const [x, z, h, tilt] of [[-3, -2, 3.2, 0], [3, -2, 2.4, 0.1], [-3, 2.5, 1.5, 0], [3, 2.5, 3.0, -0.08]]) { g.cylinder(0.45, 0.4, h, 8, st, [x, 0, z], [tilt, 0, tilt * 0.5]); g.box(1.2, 0.3, 1.2, dk, [x, h, z]); g.sphere(0.4, 5, 3, moss, [x, h + 0.3, z], null, [1, 0.4, 1]); }
    g.box(7, 0.4, 1.0, st, [0, 0.1, -5.2], [0, 0.2, 0.15]);
    g.box(2.2, 0.25, 2.2, dk, [0, 0, 0]); g.cylinder(0.9, 0.9, 0.2, 10, st, [0, 0.25, 0]);
    g.rock(0.8, st, [1.5, 0.3, 4.2], null, null, 3, 0.5);
    return g;
  },
  seaCave() {
    const g = new GeoBuilder(), r = H(0x4a5058), r2 = H(0x3a4048);
    for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; g.rock(1.6, i % 2 ? r : r2, [Math.cos(a) * 4, Math.sin(a) * 3.2, 0], null, [1, 1, 1.6], i + 2, 0.9); }
    for (let i = 0; i < 5; i++) g.rock(1.8, r2, [0, 3 - i * 0.3, -2 - i * 1.4], null, [2.4, 1, 1], 20 + i, 0.6);
    g.rock(1.6, r, [-3.6, 0.6, -5], null, [1, 1.4, 2], 31, 0.9); g.rock(1.6, r, [3.6, 0.6, -5], null, [1, 1.4, 2], 32, 0.9);
    return g;
  },
  seaLab() {
    const g = new GeoBuilder(), mt = H(0x8a949a), dk = H(0x4a5258), gl = H(0x5ab0c8), rust = H(0x8a5a3a);
    g.sphere(2.4, 12, 6, mt, [0, 0, 0], null, null, 0.8);
    g.sphere(2.45, 12, 6, gl, [0, 0.1, 0], null, [1, 0.35, 1]);
    g.box(5.2, 0.4, 5.2, dk, [0, -0.3, 0]);
    g.cylinder(0.6, 0.6, 6, 8, mt, [2, 0.6, 0], [0, 0, Math.PI / 2]);
    g.sphere(1.4, 10, 5, mt, [7, 0.4, 0], null, null, 0.8);
    g.cylinder(0.15, 0.15, 5, 5, rust, [-2.4, 0, 1.6]); g.cone(0.5, 0.6, 6, dk, [-2.4, 5, 1.6]);
    g.box(1, 1.4, 0.2, dk, [0, 0, 2.3]);
    return g;
  },
  /* ---------------- land places ---------------- */
  ruinedHut(seed = 1) {
    const g = new GeoBuilder(), rng = MathU.rng(seed * 5 + 2), w = H(0x7a6448), dk = H(0x4a3a28), th = H(0x9a8a5a);
    g.box(3, 0.15, 3, dk, [0, 0, 0]);
    g.box(3, 2.2, 0.15, w, [0, 0, -1.45]); g.box(0.15, 2.2 * (0.5 + rng() * 0.5), 3, w, [-1.45, 0, 0]); g.box(0.15, 1.2, 3, w, [1.45, 0, 0]);
    g.box(1, 2, 0.15, w, [-1, 0, 1.45]);
    g.box(3.4, 0.12, 2, th, [0, 2.2, -0.6], [0.45 + rng() * 0.2, 0, 0.1]);
    g.box(0.9, 0.6, 0.5, dk, [0.6, 0, -0.8]);
    return g;
  },
  stoneWell() { const g = new GeoBuilder(), s = H(0x9a948a); g.cylinder(0.75, 0.75, 0.8, 10, s, [0, 0, 0]); g.cylinder(0.6, 0.6, 0.82, 10, H(0x1a2a30), [0, 0.01, 0]); g.box(0.12, 1.6, 0.12, PAL.wood, [-0.7, 0, 0]); g.box(0.12, 1.6, 0.12, PAL.wood, [0.7, 0, 0]); g.box(1.6, 0.12, 0.12, PAL.wood, [0, 1.6, 0]); return g; },
  ruinColumn(h = 3, broken = false) { const g = new GeoBuilder(), s = H(0xc8bca0); g.box(1, 0.3, 1, H(0xa89c84), [0, 0, 0]); g.cylinder(0.38, 0.34, h, 8, s, [0, 0.3, 0]); if (!broken) g.box(1, 0.3, 1, H(0xa89c84), [0, h + 0.3, 0]); else g.rock(0.4, s, [0.5, 0.2, 0.6], null, null, 4, 0.6); return g; },
  ruinWall() { const g = new GeoBuilder(), s = H(0xb8ac90); g.box(4, 1.6, 0.6, s, [0, 0, 0]); g.box(1.6, 0.8, 0.6, s, [-1.2, 1.6, 0]); g.box(0.8, 0.4, 0.6, s, [1.4, 1.6, 0]); return g; },
  ruinAltar() { const g = new GeoBuilder(), s = H(0xa8a090); g.box(2.4, 0.4, 1.6, s, [0, 0, 0]); g.box(1.6, 0.8, 1, H(0x8a8478), [0, 0.4, 0]); g.sphere(0.25, 6, 4, H(0xe8c040), [0, 1.45, 0]); return g; },
  clueStone() { const g = new GeoBuilder(); g.rock(0.45, H(0x8a8478), [0, 0.3, 0], null, null, 9, 0.9); g.box(0.4, 0.3, 0.02, H(0xe8dcb0), [0, 0.45, 0.4]); return g; },
  digMound() { const g = new GeoBuilder(), s = H(0xa08a60); g.sphere(0.7, 7, 3, s, [0, 0, 0], null, [1, 0.3, 1]); g.box(0.08, 0.5, 0.5, H(0xb03020), [0, 0.15, 0], [0, 0.78, 0]); g.box(0.08, 0.5, 0.5, H(0xb03020), [0, 0.15, 0], [0, -0.78, 0]); return g; },
  treasureChest() { const g = new GeoBuilder(); g.box(0.9, 0.5, 0.6, H(0x6a4a24), [0, 0, 0]); g.cylinder(0.3, 0.3, 0.9, 8, H(0x7a5a2c), [-0.45, 0.5, 0], [0, 0, Math.PI / 2]); for (const x of [-0.35, 0.35]) g.box(0.08, 0.82, 0.62, H(0xd8b040), [x, 0, 0]); return g; },
  /* ---------------- cave interior ---------------- */
  caveChamber(w = 14, h = 7, d = 14, seed = 1) {
    const g = new GeoBuilder(), r = H(0x4a4440), r2 = H(0x3a3430), fl = H(0x5a5048);
    g.sphere(1, 12, 7, r, [0, -0.6, 0], null, [w / 2, h, d / 2]);
    g.box(w, 0.4, d, fl, [0, -0.4, 0]);
    const rng = MathU.rng(seed * 3 + 1);
    for (let i = 0; i < 9; i++) { const x = (rng() - 0.5) * w * 0.7, z = (rng() - 0.5) * d * 0.7; g.cone(0.25 + rng() * 0.3, 0.8 + rng() * 1.6, 6, r2, [x, h * 0.85 - (Math.abs(x) + Math.abs(z)) * 0.05, z], [Math.PI, 0, 0]); }
    for (let i = 0; i < 6; i++) { const a = rng() * 6.28, rr = Math.min(w, d) * (0.3 + rng() * 0.12); g.cone(0.3 + rng() * 0.3, 0.6 + rng() * 1.2, 6, r2, [Math.cos(a) * rr, 0, Math.sin(a) * rr]); }
    return g;
  },
  caveTunnel(len = 12) { const g = new GeoBuilder(), r = H(0x4a4440); g.cylinder(2.6, 2.6, len, 9, r, [0, 1.2, -len / 2], [Math.PI / 2, 0, 0], [1, 1, 0.9], false); g.box(4.2, 0.4, len, H(0x5a5048), [0, -0.4, 0]); return g; },
  crystalCluster(col = 0x6ad8f0) { const g = new GeoBuilder(), c = H(col); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.cone(0.09 + (i % 2) * 0.05, 0.5 + (i % 3) * 0.25, 5, c, [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35]); } return g; },
  caveMushrooms() { const g = new GeoBuilder(); for (let i = 0; i < 4; i++) { const x = (i % 2) * 0.25 - 0.12, z = Math.floor(i / 2) * 0.22 - 0.1; g.cylinder(0.025, 0.02, 0.18, 5, H(0xd8d0c0), [x, 0, z]); g.sphere(0.08, 6, 3, H(0x9a6ad0), [x, 0.18, z], null, [1, 0.5, 1]); } return g; },
  caveExit() { const g = new GeoBuilder(); g.box(2.4, 3, 0.2, H(0xe8e0c0), [0, 0, 0]); return g; },
  /* ---------------- marine animals ---------------- */
  reefFish(col = 0xf0a030) { const g = new GeoBuilder(), c = H(col); g.sphere(0.12, 6, 4, c, [0, 0, 0], null, [0.6, 1, 1.4]); g.cone(0.09, 0.16, 4, c, [0, 0, -0.16], [-Math.PI / 2, 0, 0], [0.4, 1, 1]); return g; },
  dolphin() { const g = new GeoBuilder(), c = H(0x7a8a9a), b = H(0xd8dce0); g.sphere(0.35, 8, 5, c, [0, 0, 0], null, [0.8, 0.8, 2.6]); g.sphere(0.3, 6, 4, b, [0, -0.08, 0.1], null, [0.7, 0.5, 2.2]); g.cone(0.12, 0.35, 4, c, [0, 0.22, -0.1], [-0.4, 0, 0], [0.3, 1, 1]); g.cone(0.1, 0.5, 4, c, [0, 0, 0.9], [Math.PI / 2, 0, 0]); g.box(0.7, 0.05, 0.22, c, [0, -0.03, -1.0]); return g; },
  manta() { const g = new GeoBuilder(), c = H(0x2a3040), b = H(0xe8e8e0); g.sphere(1, 8, 4, c, [0, 0, 0], null, [1.2, 0.12, 0.7]); g.sphere(0.95, 8, 4, b, [0, -0.03, 0], null, [1.1, 0.1, 0.65]); g.cylinder(0.04, 0.01, 1.2, 4, c, [0, 0, -0.6], [-Math.PI / 2, 0, 0]); return g; },
  jelly(col = 0xe0a0f0) { const g = new GeoBuilder(), c = H(col); g.sphere(0.25, 8, 4, c, [0, 0, 0], null, [1, 0.6, 1]); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; g.cylinder(0.012, 0.005, 0.5, 3, c, [Math.cos(a) * 0.12, -0.5, Math.sin(a) * 0.12]); } return g; },
  shark() { const g = new GeoBuilder(), c = H(0x8a9aa8), b = H(0xe0e4e8); g.sphere(0.32, 8, 5, c, [0, 0, 0], null, [0.75, 0.8, 2.8]); g.sphere(0.28, 6, 4, b, [0, -0.1, 0.1], null, [0.7, 0.5, 2.4]); g.cone(0.18, 0.5, 4, c, [0, 0.2, 0], [-0.3, 0, 0], [0.3, 1, 1]); g.box(0.9, 0.04, 0.3, c, [0, -0.05, 0.3]); g.cone(0.18, 0.55, 4, c, [0, 0.05, -1.1], [-2.0, 0, 0], [0.3, 1, 1]); return g; },
  seaTurtle() { const g = new GeoBuilder(), c = H(0x6a7a3a), s = H(0x4a5a2a), sk = H(0x9a9a6a); g.sphere(0.45, 8, 4, s, [0, 0, 0], null, [1, 0.35, 1.25]); g.sphere(0.15, 6, 4, sk, [0, 0, 0.6]); for (const [x, z, r] of [[-0.5, 0.25, 0.5], [0.5, 0.25, -0.5], [-0.35, -0.4, 0.3], [0.35, -0.4, -0.3]]) g.box(0.45, 0.04, 0.18, c, [x, 0, z], [0, r, 0]); return g; },
  /* ---------------- item icons ---------------- */
  divingMaskItem() { const g = new GeoBuilder(); g.box(0.36, 0.18, 0.12, H(0x2a2a30), [0, 0, 0]); g.box(0.3, 0.13, 0.02, H(0x6ac8e8), [0, 0.025, 0.06]); g.cylinder(0.02, 0.02, 0.3, 4, H(0xf0a020), [0.18, 0.1, 0]); return g; },
  finsItem() { const g = new GeoBuilder(); for (const x of [-0.1, 0.1]) { g.box(0.12, 0.05, 0.2, H(0x2a2a30), [x, 0, 0.1]); g.box(0.16, 0.02, 0.36, H(0xf0c020), [x, 0, -0.18]); } return g; },
  oxygenTankItem() { const g = new GeoBuilder(); g.cylinder(0.11, 0.11, 0.55, 8, H(0xe8c030), [0, 0, 0]); g.sphere(0.11, 8, 4, H(0xe8c030), [0, 0.55, 0], null, null, 0.6); g.cylinder(0.03, 0.03, 0.1, 5, H(0x3a3a3a), [0, 0.64, 0]); return g; },
  diveLightItem() { const g = new GeoBuilder(); g.cylinder(0.05, 0.05, 0.3, 6, H(0x2a3a4a), [0, 0, 0], [Math.PI / 2, 0, 0]); g.cylinder(0.07, 0.05, 0.08, 6, H(0xf0f0c0), [0, 0, 0.3], [Math.PI / 2, 0, 0]); return g; },
  wetsuitItem() { const g = new GeoBuilder(); g.box(0.4, 0.45, 0.12, H(0x1f3448), [0, 0, 0]); g.box(0.4, 0.04, 0.13, H(0x2ab0c0), [0, 0.3, 0]); return g; },
  shovelItem() { const g = new GeoBuilder(); g.cylinder(0.025, 0.025, 0.7, 5, PAL.wood, [0, 0.12, 0]); g.box(0.2, 0.25, 0.03, H(0x8a8a90), [0, -0.12, 0]); g.box(0.16, 0.04, 0.04, PAL.wood, [0, 0.82, 0]); return g; },
  spyglassItem() { const g = new GeoBuilder(); g.cylinder(0.05, 0.04, 0.4, 7, H(0xb08a3a), [0, 0, 0], [0, 0, Math.PI / 2]); g.cylinder(0.035, 0.035, 0.2, 7, H(0x5a3a1a), [-0.2, 0, 0], [0, 0, Math.PI / 2]); return g; },
  dryBagItem() { const g = new GeoBuilder(); g.cylinder(0.16, 0.14, 0.42, 8, H(0xf06a20), [0, 0, 0]); g.box(0.3, 0.06, 0.08, H(0x2a2a2a), [0, 0.44, 0]); return g; },
  treasureMapItem() { const g = new GeoBuilder(); g.box(0.36, 0.01, 0.28, H(0xe8d8a8), [0, 0, 0]); g.box(0.06, 0.012, 0.012, H(0xb02020), [0.06, 0, 0.04], [0, 0.78, 0]); g.box(0.06, 0.012, 0.012, H(0xb02020), [0.06, 0, 0.04], [0, -0.78, 0]); g.cylinder(0.025, 0.025, 0.3, 5, H(0xc8b888), [-0.18, 0.02, 0], [Math.PI / 2, 0, 0]); return g; },
  seaweedItem() { const g = new GeoBuilder(); for (let i = 0; i < 3; i++) g.frond(0.35, 0.12, 0.05, H(i % 2 ? 0x3a6a2a : 0x4a7a30), [0, 0.02 + i * 0.01, 0], [0, i * 0.6, 0]); return g; },
  coralItem() { return Models.coralBranch(2, 0xf07a6a); },
  pearlItem() { const g = new GeoBuilder(); g.sphere(0.08, 8, 6, H(0xf4f0ec), [0, 0.08, 0]); g.sphere(0.16, 6, 3, H(0x8a8478), [0, 0, 0], null, [1, 0.25, 0.8]); return g; },
  crystalItem() { return Models.crystalCluster(0x7ae0f8); },
  mushroomItem() { return Models.caveMushrooms(); },
  ancientCoinItem() { const g = new GeoBuilder(); g.cylinder(0.12, 0.12, 0.025, 10, H(0xe0b040), [0, 0, 0]); g.cylinder(0.08, 0.08, 0.03, 6, H(0xc89830), [0, 0.0, 0]); return g; },
});

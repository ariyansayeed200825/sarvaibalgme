/* =========================================================
   Procedural low-poly models for props, resources,
   building pieces and items. Each returns a GeoBuilder.
   ========================================================= */
const H = MathU.hex;
const PAL = {
  bark: H(0x7a5a3a), barkDark: H(0x5a4028), palmLeaf: H(0x3f8f3a), palmLeaf2: H(0x5aa83f), coconut: H(0x5b3a1e),
  stone: H(0x8a8580), stoneDark: H(0x6a6560), sandstone: H(0xc9a477), sandstoneDark: H(0xa88456),
  wood: H(0xa0703f), woodLight: H(0xc08a50), woodDark: H(0x6d4a28), rope: H(0xc9b07a),
  rust: H(0x8a4a24), rust2: H(0x6b3a1c), metal: H(0x7c8288), grass: H(0x7aa040), dryGrass: H(0xb7a75a),
  leaf: H(0x3d7a30), leaf2: H(0x2f6326), pine: H(0x2c5a3a), snow: H(0xeef3f7), fire: H(0xff8a2a),
};

const Models = {
  palmTree(seed = 1, h = 7) {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    const r = MathU.rng(seed);
    const lean = (r() - 0.5) * 0.6, lean2 = (r() - 0.5) * 0.6;
    const segs = 7;
    let x = 0, z = 0;
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const y = t * h;
      const nx = Math.sin(t * 1.4) * lean * h * 0.25, nz = Math.sin(t * 1.4) * lean2 * h * 0.25;
      const rad = 0.24 - t * 0.09;
      g.cylinder(rad, rad - 0.015, h / segs + 0.05, 6, i % 2 ? PAL.bark : PAL.barkDark, [nx, y, nz], [0, i * 0.4, 0]);
      x = nx; z = nz;
    }
    const top = [x, h, z];
    const nf = 8;
    for (let i = 0; i < nf; i++) {
      const a = (i / nf) * Math.PI * 2 + r() * 0.3;
      g.frond(3.2 + r() * 0.8, 1.0, 1.6 + r() * 0.6, i % 2 ? PAL.palmLeaf : PAL.palmLeaf2, top, [0, -a, 0.35]);
    }
    for (let i = 0; i < 3; i++) g.sphere(0.17, 5, 4, PAL.coconut, [top[0] + Math.cos(i * 2.1) * 0.25, h - 0.25, top[2] + Math.sin(i * 2.1) * 0.25]);
    return g;
  },
  broadTree(seed = 1, h = 6, snow = false) {
    const g = new GeoBuilder();
    g.jitter = 0.06;
    const r = MathU.rng(seed);
    g.cylinder(0.32, 0.2, h * 0.6, 6, PAL.bark, [0, 0, 0]);
    const leaves = snow ? PAL.snow : PAL.leaf;
    for (let i = 0; i < 5; i++) {
      const a = r() * Math.PI * 2, d = r() * 1.2;
      g.sphere(1.3 + r() * 0.7, 6, 5, i % 2 ? leaves : (snow ? PAL.snow : PAL.leaf2), [Math.cos(a) * d, h * 0.62 + r() * 1.4, Math.sin(a) * d], [0, 0, 0], 1, 0.8);
    }
    return g;
  },
  pineTree(seed = 1, h = 8, snow = false) {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.cylinder(0.25, 0.15, h * 0.4, 6, PAL.barkDark, [0, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const y = h * 0.25 + i * h * 0.18, rad = 2.0 - i * 0.42;
      g.cone(rad, h * 0.32, 7, PAL.pine, [0, y, 0], [0, i, 0]);
      if (snow) g.cone(rad * 0.85, h * 0.18, 7, PAL.snow, [0, y + h * 0.16, 0], [0, i, 0]);
    }
    return g;
  },
  deadTree(seed = 1, h = 4.5) {
    const g = new GeoBuilder();
    const r = MathU.rng(seed);
    g.cylinder(0.22, 0.12, h, 5, H(0x8a7a66), [0, 0, 0]);
    for (let i = 0; i < 4; i++) g.cylinder(0.08, 0.03, 1.6, 4, H(0x8a7a66), [0, h * (0.45 + r() * 0.4), 0], [0, r() * 6, 0.9 + r() * 0.4]);
    return g;
  },
  rock(seed = 1, size = 1, color = PAL.stone) {
    const g = new GeoBuilder();
    g.jitter = 0.06;
    g.rock(size, color, [0, size * 0.3, 0], [0, seed, 0], 1, seed, 0.7);
    if (size > 0.8) g.rock(size * 0.5, color, [size * 0.8, size * 0.15, size * 0.3], [0, seed * 2, 0], 1, seed + 3, 0.6);
    return g;
  },
  bush(seed = 1, berries = false, color = PAL.leaf) {
    const g = new GeoBuilder();
    g.jitter = 0.08;
    const r = MathU.rng(seed);
    for (let i = 0; i < 4; i++) g.sphere(0.45 + r() * 0.25, 6, 4, i % 2 ? color : PAL.leaf2, [(r() - 0.5) * 0.8, 0.35 + r() * 0.2, (r() - 0.5) * 0.8], [0, 0, 0], 1, 0.8);
    if (berries) for (let i = 0; i < 9; i++) { const a = r() * 6.28; g.sphere(0.07, 4, 3, H(0xc0233a), [Math.cos(a) * 0.55, 0.3 + r() * 0.5, Math.sin(a) * 0.55]); }
    return g;
  },
  grassTuft(seed = 1, color = PAL.dryGrass) {
    const g = new GeoBuilder();
    g.jitter = 0.1;
    const r = MathU.rng(seed);
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2;
      g.cone(0.06, 0.5 + r() * 0.5, 3, color, [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], [(r() - 0.5) * 0.6, a, (r() - 0.5) * 0.6]);
    }
    return g;
  },
  succulent(seed = 1) {
    const g = new GeoBuilder();
    const r = MathU.rng(seed);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; g.cone(0.09, 0.6 + r() * 0.3, 4, H(0x6f9a5a), [0, 0, 0], [Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7]); }
    return g;
  },
  scrapPile(seed = 1) {
    const g = new GeoBuilder();
    g.jitter = 0.08;
    const r = MathU.rng(seed);
    for (let i = 0; i < 6; i++) g.box(0.4 + r() * 0.8, 0.05, 0.3 + r() * 0.6, r() > 0.5 ? PAL.rust : PAL.metal, [(r() - 0.5) * 0.8, 0.05 + i * 0.06, (r() - 0.5) * 0.8], [(r() - 0.5) * 0.4, r() * 3, (r() - 0.5) * 0.4]);
    g.cylinder(0.12, 0.12, 0.9, 6, PAL.rust2, [0.2, 0.15, 0], [0, 0, 1.4]);
    g.box(0.35, 0.3, 0.3, PAL.metal, [-0.3, 0.1, 0.3], [0, 0.5, 0]);
    return g;
  },
  branchPile(seed = 1) {
    const g = new GeoBuilder();
    const r = MathU.rng(seed);
    for (let i = 0; i < 4; i++) g.cylinder(0.05, 0.03, 1.2 + r() * 0.5, 4, i % 2 ? PAL.bark : PAL.woodDark, [(r() - 0.5) * 0.5, 0.06, (r() - 0.5) * 0.5], [0, r() * 6, Math.PI / 2]);
    return g;
  },
  crate(seed = 1, open = false) {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.box(0.9, 0.7, 0.7, PAL.woodLight, [0, 0, 0]);
    for (const x of [-0.42, 0.42]) g.box(0.08, 0.72, 0.72, PAL.woodDark, [x, 0, 0]);
    g.box(0.92, 0.08, 0.72, PAL.woodDark, [0, 0.31, 0]);
    if (!open) g.box(0.94, 0.06, 0.74, PAL.wood, [0, 0.7, 0], [0, 0, 0.03]);
    else g.box(0.94, 0.06, 0.74, PAL.wood, [0, 0.7, -0.4], [-1.2, 0, 0]);
    return g;
  },
  barrel(color = PAL.rust) {
    const g = new GeoBuilder();
    g.cylinder(0.32, 0.32, 0.95, 10, color, [0, 0, 0]);
    g.cylinder(0.335, 0.335, 0.06, 10, PAL.rust2, [0, 0.2, 0], null, 1, false);
    g.cylinder(0.335, 0.335, 0.06, 10, PAL.rust2, [0, 0.7, 0], null, 1, false);
    return g;
  },
  jeep() {
    const g = new GeoBuilder();
    g.jitter = 0.06;
    const body = H(0x7a4a26), dark = H(0x3a2a1e), tire = H(0x1e1c1a);
    g.box(1.7, 0.6, 3.4, body, [0, 0.55, 0]);
    g.box(1.6, 0.5, 1.2, body, [0, 1.15, 1.0]); // hood
    g.box(1.75, 0.08, 0.1, dark, [0, 1.6, 0.35]); // windshield frame
    g.box(0.08, 0.6, 0.08, dark, [-0.8, 1.15, 0.35]); g.box(0.08, 0.6, 0.08, dark, [0.8, 1.15, 0.35]);
    g.box(1.5, 0.45, 0.5, H(0x4a3a2a), [0, 1.15, -0.4]); // seat
    g.box(1.6, 0.3, 0.12, dark, [0, 0.95, 1.65]); // grill
    for (const [x, z] of [[-0.9, 1.1], [0.9, 1.1], [-0.9, -1.1], [0.9, -1.1]]) g.cylinder(0.45, 0.45, 0.32, 10, tire, [x + (x > 0 ? -0.16 : 0.16), 0.45, z], [0, 0, Math.PI / 2]);
    g.cylinder(0.4, 0.4, 0.28, 10, tire, [0, 1.05, -1.8], [Math.PI / 2, 0, 0]); // spare
    return g;
  },
  boatWreck() {
    const g = new GeoBuilder();
    g.jitter = 0.07;
    for (let i = 0; i < 7; i++) {
      const z = -3 + i;
      const w = 1.6 * Math.sin(((i + 0.5) / 7) * Math.PI) + 0.3;
      g.box(0.12, 1.2, 0.9, PAL.woodDark, [-w, 0, z], [0, 0, 0.35]);
      if (i < 5) g.box(0.12, 1.2, 0.9, PAL.wood, [w, 0, z], [0, 0, -0.35]);
    }
    g.box(2.2, 0.12, 6.4, PAL.woodDark, [0, 0, 0]);
    g.cylinder(0.12, 0.1, 3.5, 6, PAL.wood, [0, 0, 0.5], [0, 0, 0.5]);
    return g;
  },
  pillar(broken = false, color = PAL.sandstone) {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.box(1.1, 0.4, 1.1, PAL.sandstoneDark, [0, 0, 0]);
    const h = broken ? 1.8 : 4;
    g.cylinder(0.38, 0.34, h, 8, color, [0, 0.4, 0]);
    if (!broken) g.box(1.0, 0.4, 1.0, PAL.sandstoneDark, [0, 4.4, 0]);
    else g.box(0.6, 0.3, 0.5, color, [0.5, 0, 0.6], [0.3, 0.7, 0.2]);
    return g;
  },
  ruinWall(len = 5, seed = 1) {
    const g = new GeoBuilder();
    g.jitter = 0.07;
    const r = MathU.rng(seed);
    const n = Math.floor(len / 0.8);
    for (let i = 0; i < n; i++) {
      const h = 1 + r() * 2.2;
      for (let y = 0; y < h; y += 0.5) g.box(0.78, 0.48, 0.7, r() > 0.5 ? PAL.sandstone : PAL.sandstoneDark, [-len / 2 + i * 0.8 + 0.4, y, 0], [0, (r() - 0.5) * 0.06, 0]);
    }
    return g;
  },
  arch() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.box(1, 3.5, 1, PAL.sandstone, [-1.8, 0, 0]);
    g.box(1, 3.5, 1, PAL.sandstone, [1.8, 0, 0]);
    g.box(4.8, 0.8, 1.1, PAL.sandstoneDark, [0, 3.5, 0]);
    g.box(1.4, 0.4, 1.2, PAL.sandstone, [0, 4.3, 0]);
    return g;
  },
  statueHead() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    const c = H(0x9a9088);
    g.box(1.4, 2.0, 1.2, c, [0, 0, 0]);
    g.box(1.5, 0.3, 1.0, H(0x7a7068), [0, 1.3, 0.15]);
    g.box(0.3, 0.7, 0.35, c, [0, 0.7, 0.7]);
    g.box(1.6, 0.5, 1.3, H(0x7a7068), [0, 2.0, 0]);
    return g;
  },
  chest() {
    const g = new GeoBuilder();
    g.box(0.9, 0.5, 0.6, PAL.woodDark, [0, 0, 0]);
    g.cylinder(0.3, 0.3, 0.9, 8, PAL.wood, [-0.45, 0.5, 0], [0, 0, Math.PI / 2]);
    g.box(0.12, 0.2, 0.05, H(0xe0b030), [0, 0.35, 0.31]);
    for (const x of [-0.35, 0.35]) g.box(0.06, 0.82, 0.64, H(0xb08a30), [x, 0, 0]);
    return g;
  },
  campfire(lit = true) {
    const g = new GeoBuilder();
    g.jitter = 0.08;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; g.rock(0.2, PAL.stoneDark, [Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55], [0, a, 0], 1, i + 3, 0.6); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + 0.4; g.cylinder(0.06, 0.04, 0.75, 5, PAL.woodDark, [Math.cos(a) * 0.32, 0.03, Math.sin(a) * 0.32], [0, Math.PI / 2 - a, 1.1]); }
    if (!lit) g.sphere(0.2, 5, 3, H(0x333030), [0, 0.05, 0], null, 1, 0.4);
    return g;
  },
  flame() {
    const g = new GeoBuilder();
    g.cone(0.28, 0.8, 6, H(0xff7a1a), [0, 0, 0]);
    g.cone(0.16, 0.55, 6, H(0xffd04a), [0, 0, 0]);
    return g;
  },
  spark() { return new GeoBuilder().cbox(0.07, 0.07, 0.07, H(0xffb040)); },
  chip() { return new GeoBuilder().cbox(0.09, 0.05, 0.12, PAL.woodLight); },
  cloud(seed = 1) {
    const g = new GeoBuilder();
    const r = MathU.rng(seed);
    for (let i = 0; i < 6; i++) g.sphere(6 + r() * 6, 7, 5, [1, 1, 1], [(i - 3) * 6 + r() * 3, r() * 3, (r() - 0.5) * 8], [0, 0, 0], 1, 0.55);
    return g;
  },
  crab() {
    const g = new GeoBuilder();
    const c = H(0xd2462a);
    g.sphere(0.2, 6, 4, c, [0, 0.12, 0], null, 1, 0.5);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) g.box(0.25, 0.03, 0.03, c, [s * 0.2, 0.06, -0.08 + i * 0.08], [0, 0, s * -0.5]);
      g.sphere(0.07, 5, 3, c, [s * 0.18, 0.12, 0.2]);
      g.box(0.02, 0.08, 0.02, H(0x111111), [s * 0.06, 0.18, 0.15]);
    }
    return g;
  },
  shell() {
    const g = new GeoBuilder();
    g.cone(0.12, 0.18, 7, H(0xf0d8c8), [0, 0, 0], [Math.PI / 2, 0, 0]);
    return g;
  },
  coconutItem() { return new GeoBuilder().sphere(0.18, 7, 5, PAL.coconut, [0, 0.18, 0]); },
  bottle(fill = null) {
    const g = new GeoBuilder();
    g.cylinder(0.1, 0.1, 0.32, 8, fill || H(0xb8d8d0), [0, 0, 0]);
    g.cylinder(0.1, 0.04, 0.1, 8, H(0xb8d8d0), [0, 0.32, 0]);
    g.cylinder(0.04, 0.04, 0.08, 6, H(0x8a6a4a), [0, 0.42, 0]);
    return g;
  },

  /* ---------- building pieces (4m grid) ---------- */
  floor() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    for (const [x, z] of [[-1.85, -1.85], [1.85, -1.85], [-1.85, 1.85], [1.85, 1.85]]) g.box(0.3, 1.2, 0.3, PAL.woodDark, [x, -1.0, z]);
    for (let i = 0; i < 8; i++) g.box(0.48, 0.2, 4, i % 2 ? PAL.wood : PAL.woodLight, [-1.75 + i * 0.5, 0, 0]);
    g.box(4, 0.12, 0.25, PAL.woodDark, [0, -0.1, -1.85]); g.box(4, 0.12, 0.25, PAL.woodDark, [0, -0.1, 1.85]);
    return g;
  },
  wall(doorway = false) {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.box(0.28, 3, 0.28, PAL.woodDark, [-1.86, 0, 0]);
    g.box(0.28, 3, 0.28, PAL.woodDark, [1.86, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const y = i * 0.5;
      if (doorway && y < 2.2) {
        g.box(1.3, 0.46, 0.16, i % 2 ? PAL.wood : PAL.woodLight, [-1.15, y, 0]);
        g.box(1.3, 0.46, 0.16, i % 2 ? PAL.wood : PAL.woodLight, [1.15, y, 0]);
      } else g.box(3.6, 0.46, 0.16, i % 2 ? PAL.wood : PAL.woodLight, [0, y, 0]);
    }
    g.box(4, 0.14, 0.3, PAL.woodDark, [0, 2.9, 0]);
    if (doorway) { g.box(0.14, 2.3, 0.24, PAL.woodDark, [-0.55, 0, 0]); g.box(0.14, 2.3, 0.24, PAL.woodDark, [0.55, 0, 0]); g.box(1.24, 0.14, 0.24, PAL.woodDark, [0, 2.2, 0]); }
    return g;
  },
  door() {
    const g = new GeoBuilder();
    g.jitter = 0.04;
    for (let i = 0; i < 4; i++) g.box(0.24, 2.1, 0.08, i % 2 ? PAL.wood : PAL.woodLight, [0.14 + i * 0.25, 0, 0]);
    g.box(0.98, 0.12, 0.12, PAL.woodDark, [0.5, 0.4, 0.04]); g.box(0.98, 0.12, 0.12, PAL.woodDark, [0.5, 1.6, 0.04]);
    g.box(0.06, 0.06, 0.1, H(0x333333), [0.88, 1.0, 0.1]);
    return g;
  },
  roof() {
    const ang = 0.45;
    // rebuild properly as two tilted slabs
    const g2 = new GeoBuilder();
    g2.jitter = 0.06;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const z = -2.2 + i * 0.55;
        const thatch = i % 2 ? H(0x9a8a50) : H(0xb5a060);
        // slab centred at x = s*1.1, tilted
        g2.box(2.5, 0.14, 0.56, thatch, [s * 1.12, 0.5, z], [0, 0, -s * ang]);
      }
    }
    g2.box(0.25, 0.25, 4.6, PAL.woodDark, [0, 0.98, 0]);
    for (const z of [-2.0, 2.0]) {
      g2.box(0.2, 1.0, 0.2, PAL.woodDark, [0, 0, z]);
    }
    return g2;
  },
  storageBox() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.box(1.2, 0.75, 0.8, PAL.wood, [0, 0, 0]);
    for (const x of [-0.55, 0.55]) g.box(0.1, 0.77, 0.82, PAL.woodDark, [x, 0, 0]);
    g.box(1.24, 0.12, 0.84, PAL.woodDark, [0, 0.75, 0]);
    g.box(0.14, 0.16, 0.05, H(0x444444), [0, 0.6, 0.42]);
    return g;
  },
  shelter() {
    // small A-frame lean-to: floor + slanted roof + back wall
    const g = new GeoBuilder();
    g.jitter = 0.06;
    for (let i = 0; i < 6; i++) g.box(0.5, 0.18, 3.2, i % 2 ? PAL.wood : PAL.woodLight, [-1.25 + i * 0.5, 0.1, 0]);
    for (const z of [-1.5, 1.5]) { g.box(0.18, 2.6, 0.18, PAL.woodDark, [-1.4, 0, z], [0, 0, -0.55]); g.box(0.18, 2.6, 0.18, PAL.woodDark, [1.4, 0, z], [0, 0, 0.55]); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.box(1.9, 0.12, 0.6, i % 2 ? H(0x9a8a50) : H(0xb5a060), [s * 0.78, 1.15, -1.5 + i * 0.6], [0, 0, -s * 1.0]);
    g.box(0.2, 0.2, 3.4, PAL.woodDark, [0, 2.15, 0]);
    g.box(1.4, 0.15, 0.7, H(0x8a7a5a), [0.3, 0.27, -0.6]); // bedroll
    return g;
  },

  /* ---------- item models (also used to render icons) ---------- */
  stoneHammer() {
    const g = new GeoBuilder();
    g.cylinder(0.035, 0.03, 0.6, 5, PAL.wood, [0, -0.1, 0]);
    g.rock(0.12, PAL.stone, [0, 0.5, 0], [0, 0, Math.PI / 2], 1, 5, 0.8);
    g.cylinder(0.045, 0.045, 0.1, 5, PAL.rope, [0, 0.42, 0]);
    return g;
  },
  stoneAxe() {
    const g = new GeoBuilder();
    g.cylinder(0.035, 0.03, 0.7, 5, PAL.wood, [0, -0.1, 0]);
    g.box(0.28, 0.16, 0.05, PAL.stoneDark, [0.12, 0.42, 0], [0, 0, 0.1]);
    g.cylinder(0.045, 0.045, 0.1, 5, PAL.rope, [0, 0.45, 0]);
    return g;
  },
  pickaxe() {
    const g = new GeoBuilder();
    g.cylinder(0.035, 0.03, 0.7, 5, PAL.wood, [0, -0.1, 0]);
    g.cone(0.05, 0.3, 4, PAL.stone, [0, 0.5, 0], [0, 0, -Math.PI / 2]);
    g.cone(0.05, 0.3, 4, PAL.stone, [0, 0.5, 0], [0, 0, Math.PI / 2]);
    return g;
  },
  torch() {
    const g = new GeoBuilder();
    g.cylinder(0.035, 0.03, 0.6, 5, PAL.wood, [0, -0.1, 0]);
    g.cylinder(0.06, 0.05, 0.12, 6, PAL.rope, [0, 0.45, 0]);
    g.cone(0.07, 0.2, 5, PAL.fire, [0, 0.57, 0]);
    return g;
  },
  log() { const g = new GeoBuilder(); g.cylinder(0.14, 0.14, 0.7, 7, PAL.bark, [-0.35, 0.14, 0], [0, 0, -Math.PI / 2]); g.cylinder(0.11, 0.11, 0.72, 7, PAL.woodLight, [-0.36, 0.14, 0], [0, 0, -Math.PI / 2], 1); return g; },
  stoneItem() { return new GeoBuilder().rock(0.22, PAL.stone, [0, 0.12, 0], [0, 0, 0], 1, 9, 0.7); },
  flint() { return new GeoBuilder().rock(0.16, H(0x40444a), [0, 0.1, 0], [0, 0, 0], 1, 4, 0.5); },
  scrapItem() { const g = new GeoBuilder(); g.box(0.4, 0.04, 0.3, PAL.rust, [0, 0.1, 0], [0.3, 0.4, 0.2]); g.box(0.3, 0.04, 0.2, PAL.metal, [0.05, 0.16, 0], [-0.2, 1, 0]); return g; },
  stick() { return new GeoBuilder().cylinder(0.04, 0.03, 0.8, 5, PAL.bark, [-0.4, 0.05, 0], [0, 0, -Math.PI / 2]); },
  fiber() { const g = new GeoBuilder(); for (let i = 0; i < 3; i++) g.frond(0.7, 0.25, 0.1, PAL.palmLeaf, [-0.35, 0.05, (i - 1) * 0.08], [0, (i - 1) * 0.2, 0]); return g; },
  rope() { const g = new GeoBuilder(); for (let i = 0; i < 3; i++) g.cylinder(0.2 - i * 0.02, 0.2 - i * 0.02, 0.06, 10, PAL.rope, [0, i * 0.06, 0], null, 1, false); return g; },
  bandage() { const g = new GeoBuilder(); g.cylinder(0.14, 0.14, 0.16, 10, H(0xf0ece0), [0, 0, 0]); g.box(0.3, 0.02, 0.1, H(0xc03030), [0, 0.07, 0]); return g; },
  berries() { const g = new GeoBuilder(); for (let i = 0; i < 6; i++) g.sphere(0.07, 5, 3, H(0xc0233a), [Math.cos(i) * 0.1, 0.07 + (i % 2) * 0.08, Math.sin(i) * 0.1]); return g; },
  cookedCrab() { const g = Models.crab(); for (let i = 0; i < g.col.length; i += 3) { g.col[i] *= 0.75; g.col[i + 1] *= 0.55; g.col[i + 2] *= 0.4; } return g; },
  goldCoin() { const g = new GeoBuilder(); for (let i = 0; i < 3; i++) g.cylinder(0.14, 0.14, 0.04, 12, H(0xf2c230), [i * 0.06, i * 0.05, 0]); return g; },
  stoneKnife() {
    const g = new GeoBuilder();
    g.cylinder(0.03, 0.03, 0.22, 5, PAL.wood, [0, -0.1, 0]);
    g.cylinder(0.035, 0.035, 0.06, 5, PAL.rope, [0, 0.08, 0]);
    g.box(0.06, 0.3, 0.02, PAL.stone, [0, 0.12, 0], [0, 0, 0.05]);
    g.cone(0.03, 0.08, 4, PAL.stone, [0, 0.42, 0]);
    return g;
  },
  planks() { const g = new GeoBuilder(); for (let i = 0; i < 3; i++) g.box(0.7, 0.05, 0.16, i % 2 ? PAL.woodLight : PAL.wood, [0, i * 0.055, (i - 1) * 0.05], [0, i * 0.12, 0]); return g; },
  nails() { const g = new GeoBuilder(); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.cylinder(0.012, 0.012, 0.22, 4, H(0x8a8f96), [Math.cos(a) * 0.08, 0.02, Math.sin(a) * 0.08], [Math.PI / 2, a, 0]); g.cylinder(0.03, 0.03, 0.015, 6, H(0x6a6f76), [Math.cos(a) * 0.08, 0.02, Math.sin(a) * 0.08 + 0.11], [Math.PI / 2, a, 0]); } return g; },
  backpackItem() { const g = new GeoBuilder(); g.box(0.42, 0.5, 0.22, H(0x8a7a4a), [0, 0, 0]); g.box(0.36, 0.16, 0.08, H(0x6a5a32), [0, 0.12, 0.14]); g.box(0.44, 0.1, 0.24, PAL.rope, [0, 0.48, 0]); g.box(0.05, 0.4, 0.04, PAL.rope, [-0.12, 0.05, -0.13]); g.box(0.05, 0.4, 0.04, PAL.rope, [0.12, 0.05, -0.13]); return g; },
  workbench() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    for (const [x, z] of [[-0.85, -0.38], [0.85, -0.38], [-0.85, 0.38], [0.85, 0.38]]) g.box(0.12, 0.85, 0.12, PAL.woodDark, [x, 0, z]);
    g.box(1.9, 0.1, 0.95, PAL.wood, [0, 0.85, 0]);
    g.box(1.7, 0.06, 0.8, PAL.woodDark, [0, 0.25, 0]);
    g.box(0.6, 0.05, 0.25, PAL.woodLight, [-0.4, 0.95, 0.1], [0, 0.3, 0]);
    g.box(0.45, 0.02, 0.12, H(0x9aa0a6), [0.35, 0.96, -0.15], [0, -0.4, 0]);
    g.cylinder(0.025, 0.025, 0.35, 5, PAL.wood, [0.55, 0.96, 0.2], [0, 0, Math.PI / 2]);
    g.rock(0.09, PAL.stone, [0.72, 1.0, 0.2], [0, 0, 0], 1, 3, 0.8);
    g.box(0.3, 0.2, 0.25, PAL.woodLight, [-0.7, 0.31, 0]);
    return g;
  },
  collector() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.cylinder(0.45, 0.42, 0.8, 12, PAL.wood, [0, 0, 0]);
    g.cylinder(0.47, 0.47, 0.06, 12, PAL.woodDark, [0, 0.2, 0], null, 1, false);
    g.cylinder(0.47, 0.47, 0.06, 12, PAL.woodDark, [0, 0.62, 0], null, 1, false);
    for (const a of [0.4, 2.5, 4.6]) g.cylinder(0.04, 0.04, 2.0, 5, PAL.woodDark, [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55]);
    g.cylinder(0.25, 1.0, 0.5, 10, H(0xd8cfb0), [0, 1.5, 0], null, 1, false);
    return g;
  },
  waterDisc() { return new GeoBuilder().cylinder(1, 1, 0.02, 20, H(0x3aa8c8), [0, 0, 0]); },
  reeds(seed = 1) { const g = new GeoBuilder(); const r = MathU.rng(seed); for (let i = 0; i < 9; i++) { const a = r() * 6.28; g.cylinder(0.025, 0.01, 1.2 + r() * 0.8, 3, H(0x5f8a3a), [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [(r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3]); } return g; },
  dropBag() { const g = new GeoBuilder(); g.sphere(0.22, 7, 5, H(0x8a7a4a), [0, 0.18, 0], null, 1, 0.8); g.cylinder(0.06, 0.1, 0.12, 6, PAL.rope, [0, 0.32, 0]); return g; },
  bottleSea() { return Models.bottle(H(0x3a8ab0)); },
  bottleClean() { return Models.bottle(H(0x9ad8f0)); },
  doorwall() { return Models.wall(true); },
  map() { const g = new GeoBuilder(); g.box(0.5, 0.02, 0.4, H(0xe0cc9a), [0, 0, 0]); g.box(0.08, 0.025, 0.08, H(0xb02020), [0.1, 0.0, 0.05]); return g; },
};

/* =========================================================
   Part 3 modular building models (4 m grid). Wall-like pieces
   span x ∈ [-2, 2], y ∈ [0, 3] with origin at the base centre.
   ========================================================= */
Object.assign(Models, {
  // generic plank wall with rectangular openings: holes = [[x0, x1, y0, y1], ...]
  wallWithHoles(holes = [], height = 3, frame = true) {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.box(0.28, height, 0.28, PAL.woodDark, [-1.86, 0, 0]);
    g.box(0.28, height, 0.28, PAL.woodDark, [1.86, 0, 0]);
    const rows = Math.round(height / 0.5);
    for (let i = 0; i < rows; i++) {
      const y0 = i * 0.5, y1 = y0 + 0.46;
      // x segments of this row not covered by any hole
      let segs = [[-1.8, 1.8]];
      for (const [hx0, hx1, hy0, hy1] of holes) {
        if (y1 <= hy0 || y0 >= hy1) continue;
        const next = [];
        for (const [a, b] of segs) {
          if (hx1 <= a || hx0 >= b) { next.push([a, b]); continue; }
          if (hx0 > a) next.push([a, hx0]);
          if (hx1 < b) next.push([hx1, b]);
        }
        segs = next;
      }
      for (const [a, b] of segs) if (b - a > 0.05) g.box(b - a, 0.46, 0.16, i % 2 ? PAL.wood : PAL.woodLight, [(a + b) / 2, y0, 0]);
    }
    g.box(4, 0.14, 0.3, PAL.woodDark, [0, height - 0.1, 0]);
    if (frame) for (const [hx0, hx1, hy0, hy1] of holes) {
      g.box(0.12, hy1 - hy0, 0.24, PAL.woodDark, [hx0 - 0.06, hy0, 0]);
      g.box(0.12, hy1 - hy0, 0.24, PAL.woodDark, [hx1 + 0.06, hy0, 0]);
      g.box(hx1 - hx0 + 0.24, 0.12, 0.24, PAL.woodDark, [(hx0 + hx1) / 2, hy1, 0]);
      if (hy0 > 0.1) g.box(hx1 - hx0 + 0.3, 0.1, 0.32, PAL.woodDark, [(hx0 + hx1) / 2, hy0 - 0.1, 0]);
    }
    return g;
  },
  wall() { return Models.wallWithHoles([]); },
  doorwall() { return Models.wallWithHoles([[-0.55, 0.55, -1, 2.2]]); },
  halfWall() { const g = Models.wallWithHoles([], 1.5); return g; },
  doubleDoorWall() { return Models.wallWithHoles([[-1.15, 1.15, -1, 2.4]]); },
  windowFrameWall() { return Models.wallWithHoles([[-1.2, 1.2, 0.95, 2.35]]); },
  windowSmallWall() {
    const g = Models.wallWithHoles([[-0.5, 0.5, 1.2, 2.1]]);
    g.box(0.06, 0.9, 0.06, PAL.woodDark, [0, 1.2, 0]); g.box(1.0, 0.06, 0.06, PAL.woodDark, [0, 1.62, 0]);
    g.box(0.5, 0.9, 0.05, PAL.wood, [-0.78, 1.2, 0.14], [0, 0.3, 0]); g.box(0.5, 0.9, 0.05, PAL.wood, [0.78, 1.2, 0.14], [0, -0.3, 0]);
    return g;
  },
  windowLargeWall() {
    const g = Models.wallWithHoles([[-1.3, 1.3, 0.9, 2.4]]);
    for (const x of [-0.43, 0.43]) g.box(0.06, 1.5, 0.06, PAL.woodDark, [x, 0.9, 0]);
    g.box(2.6, 0.06, 0.06, PAL.woodDark, [0, 1.65, 0]);
    return g;
  },
  paneS() { return new GeoBuilder().box(1.0, 0.9, 0.03, H(0x9fd6f0), [0, 1.2, 0]); },
  paneL() { return new GeoBuilder().box(2.6, 1.5, 0.03, H(0x9fd6f0), [0, 0.9, 0]); },
  doorLeafWide() {
    const g = new GeoBuilder();
    g.jitter = 0.04;
    for (let i = 0; i < 4; i++) g.box(0.27, 2.3, 0.08, i % 2 ? PAL.wood : PAL.woodLight, [0.15 + i * 0.27, 0, 0]);
    g.box(1.1, 0.12, 0.12, PAL.woodDark, [0.55, 0.45, 0.04]); g.box(1.1, 0.12, 0.12, PAL.woodDark, [0.55, 1.75, 0.04]);
    g.box(0.06, 0.12, 0.1, H(0x333333), [1.0, 1.1, 0.1]);
    return g;
  },
  fence() {
    const g = new GeoBuilder();
    g.jitter = 0.06;
    for (const x of [-1.95, 0, 1.95]) g.box(0.16, 1.3, 0.16, PAL.woodDark, [x, -0.3, 0]);
    for (const y of [0.35, 0.85]) g.box(4, 0.1, 0.07, PAL.wood, [0, y, 0.06]);
    for (let i = 0; i < 9; i++) g.box(0.12, 1.0, 0.04, PAL.woodLight, [-1.7 + i * 0.425, 0.05, -0.04]);
    return g;
  },
  gatePosts() {
    const g = new GeoBuilder();
    g.jitter = 0.06;
    for (const x of [-1.95, -1.05, 1.05, 1.95]) g.box(0.18, x === -1.05 || x === 1.05 ? 1.6 : 1.3, 0.18, PAL.woodDark, [x, -0.3, 0]);
    for (const s of [-1, 1]) for (const y of [0.35, 0.85]) g.box(0.9, 0.1, 0.07, PAL.wood, [s * 1.5, y, 0.06]);
    g.box(2.3, 0.12, 0.18, PAL.woodDark, [0, 1.25, 0]);
    return g;
  },
  gateLeaf() {
    const g = new GeoBuilder();
    for (const y of [0.3, 0.8]) g.box(1.95, 0.1, 0.06, PAL.wood, [0.98, y, 0]);
    for (let i = 0; i < 6; i++) g.box(0.1, 1.0, 0.05, PAL.woodLight, [0.15 + i * 0.33, 0.05, 0.05]);
    g.box(2.0, 0.08, 0.05, PAL.woodDark, [0.98, 0.5, 0.06], [0, 0, 0.45]);
    return g;
  },
  foundation(cells) {
    const g = new GeoBuilder();
    g.jitter = 0.07;
    for (const [cx, cz] of cells) {
      g.box(4, 2.2, 4, PAL.stoneDark, [cx, -2.5, cz]);
      g.box(4.04, 0.25, 4.04, PAL.woodDark, [cx, -0.33, cz]);
      for (let i = 0; i < 8; i++) g.box(0.48, 0.1, 4, i % 2 ? PAL.wood : PAL.woodLight, [cx - 1.75 + i * 0.5, -0.1, cz]);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.rock(0.35, PAL.stone, [cx + a * 1.85, -0.45, cz + b * 1.85], [0, a + b, 0], 1, 7 + a, 0.6);
    }
    return g;
  },
  foundationS() { return Models.foundation([[0, 0]]); },
  foundationM() { return Models.foundation([[-2, 0], [2, 0]]); },
  foundationL() { return Models.foundation([[-2, -2], [2, -2], [-2, 2], [2, 2]]); },
  floorDeck() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    for (let i = 0; i < 8; i++) g.box(0.48, 0.2, 4, i % 2 ? PAL.wood : PAL.woodLight, [-1.75 + i * 0.5, 0, 0]);
    for (const z of [-1.4, 0, 1.4]) g.box(4, 0.2, 0.2, PAL.woodDark, [0, -0.2, z]);
    return g;
  },
  flatRoof() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    for (let i = 0; i < 8; i++) g.box(0.52, 0.2, 4.2, i % 2 ? H(0x9a8a50) : H(0xb5a060), [-1.82 + i * 0.52, 0, 0]);
    g.box(4.3, 0.12, 0.2, PAL.woodDark, [0, 0.15, 2.05]); g.box(4.3, 0.12, 0.2, PAL.woodDark, [0, 0.15, -2.05]);
    return g;
  },
  cornerRoof() {
    const g = new GeoBuilder();
    g.jitter = 0.06;
    g.cylinder(3.05, 0, 1.6, 4, H(0xb5a060), [0, 0.05, 0], [0, Math.PI / 4, 0], 1, false);
    g.cylinder(2.85, 0, 1.5, 4, H(0x9a8a50), [0, 0.12, 0], [0, Math.PI / 4, 0], 1, false);
    g.box(0.25, 0.3, 0.25, PAL.woodDark, [0, 1.5, 0]);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(0.2, 0.2, 0.2, PAL.woodDark, [a * 1.95, 0, b * 1.95]);
    return g;
  },
  pillar() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.box(0.5, 0.3, 0.5, PAL.stoneDark, [0, -0.1, 0]);
    g.box(0.3, 3, 0.3, PAL.woodDark, [0, 0, 0]);
    g.box(0.36, 0.2, 0.36, PAL.wood, [0, 2.85, 0]);
    for (const y of [0.8, 2.2]) g.box(0.34, 0.08, 0.34, PAL.rope, [0, y, 0]);
    return g;
  },
  stairs() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    const n = 8;
    for (let i = 0; i < n; i++) g.box(1.6, 0.1, 0.5, i % 2 ? PAL.wood : PAL.woodLight, [0, (i + 1) * (3 / n) - 0.1, -2 + (i + 0.5) * 0.5]);
    for (const x of [-0.85, 0.85]) {
      g.box(0.12, 0.3, 5.0, PAL.woodDark, [x, 1.25, 0], [-Math.atan2(3, 4), 0, 0]);
      g.box(0.1, 1.0, 0.1, PAL.woodDark, [x, 3, 1.95]);
    }
    for (const x of [-0.85, 0.85]) g.box(0.08, 0.08, 5.0, PAL.wood, [x, 2.2, 0], [-Math.atan2(3, 4), 0, 0]);
    return g;
  },
  // ramp: high end at z = 0 (attaches to a platform edge), low end at z = 3 (1.2 m lower)
  ramp() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    const ang = Math.atan2(1.2, 3), len = Math.hypot(1.2, 3);
    for (let i = 0; i < 8; i++) g.box(0.48, 0.12, len, i % 2 ? PAL.wood : PAL.woodLight, [-1.75 + i * 0.5, -0.66, 1.5], [ang, 0, 0]);
    for (let i = 0; i < 6; i++) g.box(3.9, 0.05, 0.08, PAL.woodDark, [0, -0.06 - i * 0.24 + 0.02, 0.25 + i * 0.6]);
    for (const x of [-1.8, 1.8]) g.box(0.18, 0.7, 0.18, PAL.woodDark, [x, -1.6, 2.7]);
    return g;
  },
  balcony() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    for (let i = 0; i < 8; i++) g.box(0.48, 0.2, 2, i % 2 ? PAL.wood : PAL.woodLight, [-1.75 + i * 0.5, 0, 1]);
    for (const [x, z] of [[-1.9, 1.9], [1.9, 1.9], [-1.9, 0.2], [1.9, 0.2]]) g.box(0.16, 1.3, 0.16, PAL.woodDark, [x, -0.2, z]);
    g.box(3.96, 0.1, 0.1, PAL.wood, [0, 1.0, 1.95]);
    for (const x of [-1.95, 1.95]) g.box(0.1, 0.1, 1.9, PAL.wood, [x, 1.0, 1.0]);
    for (let i = 0; i < 10; i++) g.box(0.06, 0.8, 0.06, PAL.woodLight, [-1.8 + i * 0.4, 0.2, 1.95]);
    for (const x of [-1.95, 1.95]) for (let i = 0; i < 4; i++) g.box(0.06, 0.8, 0.06, PAL.woodLight, [x, 0.2, 0.4 + i * 0.45]);
    for (const x of [-1.9, 1.9]) g.box(0.12, 0.12, 2.4, PAL.woodDark, [x, -0.9, 0.9], [0.8, 0, 0]);
    return g;
  },
  bed() {
    const g = new GeoBuilder();
    g.jitter = 0.04;
    g.box(1.1, 0.3, 2.1, PAL.woodDark, [0, 0.1, 0]);
    for (const [x, z] of [[-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) g.box(0.1, 0.12, 0.1, PAL.woodDark, [x, 0, z]);
    g.box(0.12, 0.9, 1.1, PAL.wood, [0, 0, -1.05], [0, Math.PI / 2, 0]);
    g.box(1.0, 0.18, 1.95, H(0xe6dcc8), [0, 0.4, 0.05]);
    g.box(0.7, 0.12, 0.35, H(0xf5f0e6), [0, 0.58, -0.75]);
    g.box(1.04, 0.06, 1.2, H(0x3a6ea5), [0, 0.58, 0.4]);
    return g;
  },
  chair() {
    const g = new GeoBuilder();
    for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) g.box(0.06, 0.45, 0.06, PAL.woodDark, [x, 0, z]);
    g.box(0.5, 0.06, 0.5, PAL.wood, [0, 0.45, 0]);
    g.box(0.5, 0.5, 0.06, PAL.wood, [0, 0.5, -0.22]);
    return g;
  },
  table() {
    const g = new GeoBuilder();
    g.jitter = 0.04;
    for (const [x, z] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) g.box(0.1, 0.75, 0.1, PAL.woodDark, [x, 0, z]);
    g.box(1.45, 0.08, 1.0, PAL.woodLight, [0, 0.75, 0]);
    g.cylinder(0.08, 0.06, 0.15, 7, H(0x9a6a3a), [0.3, 0.83, 0.1]);
    return g;
  },
  shelf() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    for (const x of [-0.6, 0.6]) g.box(0.08, 1.8, 0.4, PAL.woodDark, [x, 0, 0]);
    for (const y of [0.1, 0.7, 1.3, 1.75]) g.box(1.28, 0.05, 0.4, PAL.wood, [0, y, 0]);
    g.cylinder(0.08, 0.08, 0.25, 6, H(0x8a5a3a), [-0.35, 0.75, 0]); g.box(0.3, 0.2, 0.25, H(0xb08a5a), [0.25, 0.75, 0]);
    g.sphere(0.1, 5, 4, PAL.coconut, [-0.2, 1.45, 0]); g.box(0.4, 0.25, 0.3, H(0x6a5a3a), [0.25, 1.35, 0]);
    return g;
  },
  torchStand() {
    const g = new GeoBuilder();
    g.box(0.35, 0.1, 0.35, PAL.stoneDark, [0, 0, 0]);
    g.cylinder(0.05, 0.04, 1.6, 6, PAL.woodDark, [0, 0.1, 0]);
    g.cylinder(0.11, 0.08, 0.18, 6, PAL.rope, [0, 1.6, 0]);
    return g;
  },
  rug() {
    const g = new GeoBuilder();
    const cols = [H(0xa0402a), H(0xd8b56a), H(0x3a6ea5), H(0xd8b56a), H(0xa0402a)];
    for (let i = 0; i < 5; i++) g.box(1.6, 0.02, 0.48, cols[i], [0, 0.01, -0.96 + i * 0.48]);
    return g;
  },
  plantPot() {
    const g = new GeoBuilder();
    g.cylinder(0.22, 0.3, 0.45, 8, H(0xa0583a), [0, 0, 0]);
    for (let i = 0; i < 6; i++) g.frond(0.6, 0.22, 0.3, i % 2 ? PAL.leaf : PAL.palmLeaf2, [0, 0.45, 0], [0, (i / 6) * 6.28, 0.7]);
    return g;
  },
  bricks() { const g = new GeoBuilder(); for (let i = 0; i < 3; i++) g.box(0.4, 0.14, 0.2, H(0x9a9890), [0, i * 0.15, (i % 2) * 0.05], [0, i * 0.3, 0]); return g; },
  metalPlate() { const g = new GeoBuilder(); g.box(0.5, 0.04, 0.4, H(0x8a9098), [0, 0.05, 0], [0.1, 0.4, 0]); for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) g.cylinder(0.025, 0.025, 0.02, 6, H(0x5a6068), [x, 0.08, z], [0.1, 0.4, 0]); return g; },
  /* recolour a building model to show its construction level */
  levelize(g, level) {
    if (level <= 1) return g;
    const c = g.col;
    for (let i = 0; i < c.length; i += 3) {
      const r = c[i], gg = c[i + 1], b = c[i + 2];
      const thatch = gg > 0.45 && r - gg < 0.14 && r - b > 0.25;
      const wood = !thatch && r > gg && gg > b && r - b > 0.15;
      if (level === 2) {
        if (wood) { c[i] = r * 0.7; c[i + 1] = gg * 0.52; c[i + 2] = b * 0.42; }
        else if (thatch) { c[i] = 0.42; c[i + 1] = 0.28; c[i + 2] = 0.18; }
      } else {
        const v = 0.42 + ((r + gg + b) / 3) * 0.45;
        if (wood) { c[i] = v; c[i + 1] = v * 0.97; c[i + 2] = v * 0.92; }
        else if (thatch) { c[i] = 0.6; c[i + 1] = 0.27; c[i + 2] = 0.2; }
      }
    }
    return g;
  },
});

/* Mesh cache keyed by string */
class ModelLibrary {
  constructor(gl) { this.gl = gl; this.cache = new Map(); }
  get(key, builder) {
    if (!this.cache.has(key)) this.cache.set(key, new Mesh(this.gl, builder()));
    return this.cache.get(key);
  }
}

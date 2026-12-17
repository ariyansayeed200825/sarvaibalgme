/* =========================================================
   Part 14 models: building / island decorations and the
   palette re-skin used by tool skins (appearance only).
   ========================================================= */
Object.assign(Models, {
  /* re-colour a model by brightness into a 3-colour palette (dark, mid, light). Keeps shading, changes nothing else. */
  reskin(g, pal) {
    const P = pal.map((h) => H(h)), c = g.col;
    for (let i = 0; i < c.length; i += 3) {
      const l = Math.min(1, (c[i] * 0.3 + c[i + 1] * 0.55 + c[i + 2] * 0.15) * 1.6);
      const a = l < 0.5 ? P[0] : P[1], b = l < 0.5 ? P[1] : P[2], t = l < 0.5 ? l / 0.5 : (l - 0.5) / 0.5;
      c[i] = a[0] + (b[0] - a[0]) * t; c[i + 1] = a[1] + (b[1] - a[1]) * t; c[i + 2] = a[2] + (b[2] - a[2]) * t;
    }
    return g;
  },
  decPotPlant() {
    const g = new GeoBuilder();
    g.cylinder(0.16, 0.2, 0.28, 10, H(0xb8643a), [0, 0, 0]); g.cylinder(0.205, 0.205, 0.04, 10, H(0xa05530), [0, 0.26, 0]);
    g.cylinder(0.17, 0.17, 0.02, 10, H(0x4a3020), [0, 0.28, 0]);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; g.frond(0.32, 0.12, 0.12, i % 2 ? PAL.leaf : PAL.leaf2, [0, 0.3, 0], [0, a, 0.9]); }
    return g;
  },
  decPalmPot() {
    const g = new GeoBuilder();
    g.box(0.4, 0.36, 0.4, H(0xc9a477), [0, 0, 0]); g.box(0.44, 0.05, 0.44, H(0xa88456), [0, 0.34, 0]);
    g.cylinder(0.05, 0.04, 1.1, 6, PAL.bark, [0, 0.36, 0], [0.05, 0, 0.04]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.frond(0.7, 0.22, 0.35, i % 2 ? PAL.palmLeaf : PAL.palmLeaf2, [0, 1.42, 0], [0, a, 0.25]); }
    return g;
  },
  decFlowerBed() {
    const g = new GeoBuilder();
    g.box(1.5, 0.12, 0.7, PAL.woodDark, [0, 0, 0]); g.box(1.42, 0.03, 0.62, H(0x4a3020), [0, 0.1, 0]);
    const cols = [0xff5a7a, 0xffd25a, 0xb36bff, 0xffffff, 0xff8a3a];
    for (let i = 0; i < 18; i++) { const x = -0.6 + (i % 6) * 0.24, z = -0.2 + Math.floor(i / 6) * 0.2; g.cylinder(0.012, 0.012, 0.18, 4, PAL.leaf, [x, 0.12, z]); g.sphere(0.045, 6, 4, H(cols[i % cols.length]), [x, 0.32, z]); }
    return g;
  },
  decLantern() {
    const g = new GeoBuilder();
    g.box(0.06, 1.7, 0.06, PAL.woodDark, [0, 0, 0]); g.box(0.5, 0.05, 0.05, PAL.woodDark, [0.22, 1.65, 0]);
    g.box(0.02, 0.15, 0.02, PAL.metal, [0.42, 1.5, 0]);
    g.box(0.18, 0.04, 0.18, H(0x2a2a2a), [0.42, 1.48, 0]); g.box(0.15, 0.2, 0.15, H(0xffd27a), [0.42, 1.28, 0]); g.box(0.18, 0.04, 0.18, H(0x2a2a2a), [0.42, 1.24, 0]);
    return g;
  },
  decLampPost() {
    const g = new GeoBuilder();
    g.cylinder(0.14, 0.12, 0.12, 8, H(0x2a2a30), [0, 0, 0]); g.cylinder(0.04, 0.04, 2.4, 8, H(0x2a2a30), [0, 0.1, 0]);
    g.box(0.26, 0.05, 0.26, H(0x2a2a30), [0, 2.5, 0]); g.box(0.2, 0.28, 0.2, H(0xfff0b0), [0, 2.22, 0]); g.cone(0.18, 0.14, 8, H(0x2a2a30), [0, 2.55, 0]);
    return g;
  },
  decStringLights() {
    const g = new GeoBuilder();
    for (const x of [-1.2, 1.2]) g.box(0.07, 2.2, 0.07, PAL.wood, [x, 0, 0]);
    const cols = [0xffd25a, 0xff6a6a, 0x6ad0ff, 0x8aff8a];
    for (let i = 0; i <= 10; i++) { const t = i / 10, x = -1.2 + t * 2.4, y = 2.1 - Math.sin(t * Math.PI) * 0.35; g.box(0.24, 0.012, 0.012, H(0x222222), [x, y, 0], [0, 0, (t - 0.5) * 0.6]); if (i && i < 10) g.sphere(0.04, 5, 4, H(cols[i % 4]), [x, y - 0.06, 0]); }
    return g;
  },
  decFlag(col = 0x2a9fd6) {
    const g = new GeoBuilder(), c = H(col);
    g.cylinder(0.04, 0.03, 3.2, 6, H(0xd0d0d0), [0, 0, 0]); g.sphere(0.06, 6, 4, H(0xe0b44a), [0, 3.22, 0]);
    g.box(0.9, 0.55, 0.02, c, [0.47, 2.55, 0]);
    if (col === 0x15171b) { g.box(0.2, 0.18, 0.025, H(0xf0f0f0), [0.47, 2.75, 0]); g.box(0.4, 0.04, 0.025, H(0xf0f0f0), [0.47, 2.68, 0], [0, 0, 0.7]); g.box(0.4, 0.04, 0.025, H(0xf0f0f0), [0.47, 2.68, 0], [0, 0, -0.7]); }
    else { g.box(0.9, 0.08, 0.025, H(0xffffff), [0.47, 2.78, 0]); g.sphere(0.1, 8, 5, H(0xffd25a), [0.47, 2.7, 0.02]); }
    return g;
  },
  decFlagIsland() { return Models.decFlag(0x2a9fd6); },
  decFlagPirate() { return Models.decFlag(0x15171b); },
  decBanner() {
    const g = new GeoBuilder();
    g.box(0.9, 0.05, 0.05, PAL.woodDark, [0, 2.3, 0]);
    g.box(0.7, 1.1, 0.02, H(0x8a2a2a), [0, 1.2, 0.02]); g.box(0.7, 0.06, 0.025, H(0xe0b44a), [0, 1.2, 0.02]);
    g.box(0.3, 0.3, 0.025, H(0xe0b44a), [0, 1.65, 0.03], [0, 0, Math.PI / 4]);
    for (const x of [-0.35, 0.35]) g.box(0.02, 1.1, 0.02, H(0xe0b44a), [x, 1.2, 0.03]);
    return g;
  },
  decPainting() {
    const g = new GeoBuilder();
    g.box(0.06, 1.3, 0.06, PAL.woodDark, [-0.45, 0, -0.15], [0.15, 0, 0]); g.box(0.06, 1.3, 0.06, PAL.woodDark, [0.45, 0, -0.15], [0.15, 0, 0]);
    g.box(1.0, 0.75, 0.05, PAL.woodLight, [0, 0.9, 0]);
    g.box(0.88, 0.3, 0.02, H(0xff8a4a), [0, 1.27, 0.03]); g.box(0.88, 0.2, 0.02, H(0xffc06a), [0, 1.1, 0.03]); g.box(0.88, 0.17, 0.02, H(0x2a6aa8), [0, 0.95, 0.03]);
    g.sphere(0.09, 8, 5, H(0xffe25a), [0.15, 1.22, 0.05]);
    return g;
  },
  decTrophy() {
    const g = new GeoBuilder();
    g.box(0.5, 0.12, 0.35, PAL.woodDark, [0, 0, 0]);
    g.cylinder(0.04, 0.05, 0.5, 6, PAL.woodLight, [0, 0.12, 0], [0, 0, 0.1]);
    for (const s of [-1, 1]) g.cylinder(0.025, 0.012, 0.4, 5, H(0xe8dcc0), [0, 0.55, 0], [0, 0, s * 0.9]);
    g.box(0.18, 0.16, 0.12, H(0xe8dcc0), [0, 0.55, 0]);
    return g;
  },
  decBench() {
    const g = new GeoBuilder();
    for (const x of [-0.6, 0.6]) { g.box(0.08, 0.42, 0.08, PAL.woodDark, [x, 0, 0.18]); g.box(0.08, 0.85, 0.08, PAL.woodDark, [x, 0, -0.18]); }
    for (let i = 0; i < 3; i++) g.box(1.4, 0.05, 0.12, PAL.wood, [0, 0.42, -0.14 + i * 0.14]);
    for (let i = 0; i < 2; i++) g.box(1.4, 0.1, 0.04, PAL.wood, [0, 0.6 + i * 0.16, -0.2]);
    return g;
  },
  decHammock() {
    const g = new GeoBuilder();
    for (const x of [-1.5, 1.5]) g.box(0.12, 1.6, 0.12, PAL.bark, [x, 0, 0]);
    for (let i = 0; i <= 8; i++) { const t = i / 8, x = -1.2 + t * 2.4, y = 1.1 - Math.sin(t * Math.PI) * 0.45; g.box(0.32, 0.04, 0.7, i % 2 ? H(0xd84a3a) : H(0xf0e0b0), [x, y, 0], [0, 0, (t - 0.5) * -0.9]); }
    for (const s of [-1, 1]) g.box(0.35, 0.02, 0.02, PAL.rope, [s * 1.35, 1.35, 0], [0, 0, s * -0.5]);
    return g;
  },
  decGnome() {
    const g = new GeoBuilder();
    g.cylinder(0.12, 0.1, 0.22, 8, H(0x2a5aa8), [0, 0, 0]); g.sphere(0.08, 8, 5, H(0xf0c8a0), [0, 0.3, 0]);
    g.cone(0.1, 0.22, 8, H(0xd02a2a), [0, 0.35, 0]); g.cone(0.07, 0.12, 6, H(0xf8f8f8), [0, 0.3, 0.05], [1.9, 0, 0]);
    g.sphere(0.025, 5, 4, H(0xe08a7a), [0, 0.3, 0.08]);
    return g;
  },
  decBirdbath() {
    const g = new GeoBuilder();
    g.cylinder(0.2, 0.16, 0.1, 10, PAL.stone, [0, 0, 0]); g.cylinder(0.07, 0.09, 0.6, 8, PAL.stone, [0, 0.1, 0]);
    g.cylinder(0.12, 0.35, 0.12, 12, PAL.stoneDark, [0, 0.68, 0]); g.cylinder(0.3, 0.3, 0.02, 12, H(0x6ac0e0), [0, 0.77, 0]);
    g.sphere(0.06, 6, 4, H(0x5a8ad0), [0.2, 0.86, 0]); g.cone(0.03, 0.06, 4, H(0xffb02e), [0.27, 0.87, 0], [0, 0, -1.57]);
    return g;
  },
  decShellArch() {
    const g = new GeoBuilder();
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI, x = Math.cos(a) * 1.1, y = Math.sin(a) * 1.9; g.sphere(0.16, 7, 5, i % 3 === 0 ? H(0xf8d8c8) : i % 3 === 1 ? H(0xf0c0a0) : H(0xffe8e0), [x, y + 0.1, 0]); }
    for (const x of [-1.1, 1.1]) g.cylinder(0.16, 0.16, 0.2, 8, PAL.sandstone, [x, 0, 0]);
    return g;
  },
  decTotem() {
    const g = new GeoBuilder();
    const cols = [0x8a4a24, 0xa0703f, 0x6d4a28, 0x8a4a24];
    for (let i = 0; i < 4; i++) { g.box(0.42, 0.5, 0.42, H(cols[i]), [0, i * 0.5, 0]); g.box(0.3, 0.08, 0.02, H(0x1a1a1a), [0, i * 0.5 + 0.3, 0.215]); g.box(0.1, 0.1, 0.02, H(0xf0e0b0), [-0.1, i * 0.5 + 0.38, 0.215]); g.box(0.1, 0.1, 0.02, H(0xf0e0b0), [0.1, i * 0.5 + 0.38, 0.215]); }
    for (const s of [-1, 1]) g.box(0.4, 0.12, 0.2, H(0x3a8a6a), [s * 0.38, 1.7, 0], [0, 0, s * 0.3]);
    return g;
  },
  decPathStone() {
    const g = new GeoBuilder();
    for (let i = 0; i < 4; i++) g.rock(0.24, PAL.stone, [-0.75 + i * 0.5, 0.0, (i % 2) * 0.12 - 0.06], [0, i, 0], 1, i + 3, 0.18);
    return g;
  },
  decPathPlank() {
    const g = new GeoBuilder();
    for (let i = 0; i < 9; i++) g.box(0.2, 0.05, 0.9, i % 2 ? PAL.wood : PAL.woodLight, [-0.92 + i * 0.23, 0, 0]);
    for (const z of [-0.35, 0.35]) g.box(2.1, 0.04, 0.06, PAL.woodDark, [0, -0.02, z]);
    return g;
  },
  decSnowman() {
    const g = new GeoBuilder();
    g.sphere(0.36, 10, 7, PAL.snow, [0, 0.33, 0]); g.sphere(0.26, 10, 7, PAL.snow, [0, 0.85, 0]); g.sphere(0.18, 10, 7, PAL.snow, [0, 1.24, 0]);
    g.cone(0.04, 0.18, 6, H(0xff8a2a), [0, 1.24, 0.15], [1.57, 0, 0]);
    for (const s of [-1, 1]) g.box(0.04, 0.04, 0.02, H(0x111111), [s * 0.07, 1.3, 0.16]);
    g.cylinder(0.17, 0.17, 0.03, 10, H(0x1a1a1a), [0, 1.38, 0]); g.cylinder(0.11, 0.11, 0.2, 10, H(0x1a1a1a), [0, 1.4, 0]);
    g.box(0.5, 0.06, 0.06, H(0xd02a2a), [0, 1.06, 0]);
    for (const s of [-1, 1]) g.box(0.5, 0.03, 0.03, PAL.barkDark, [s * 0.4, 0.95, 0], [0, 0, s * -0.6]);
    return g;
  },
  decCactus() {
    const g = new GeoBuilder();
    g.cylinder(0.2, 0.17, 0.25, 8, H(0xb8643a), [0, 0, 0]);
    g.cylinder(0.09, 0.08, 0.8, 8, H(0x4a8a3a), [0, 0.25, 0]); g.sphere(0.08, 6, 4, H(0x4a8a3a), [0, 1.05, 0]);
    g.cylinder(0.06, 0.05, 0.3, 6, H(0x4a8a3a), [0.09, 0.55, 0], [0, 0, -1.3]); g.cylinder(0.05, 0.05, 0.25, 6, H(0x4a8a3a), [0.32, 0.61, 0]);
    g.sphere(0.05, 6, 4, H(0xff6a9a), [0, 1.13, 0]);
    return g;
  },
  decTiki() {
    const g = new GeoBuilder();
    g.cylinder(0.04, 0.035, 1.6, 6, PAL.bark, [0, 0, 0]);
    g.cylinder(0.08, 0.1, 0.22, 8, PAL.rope, [0, 1.55, 0]); g.cone(0.07, 0.18, 6, H(0xffa030), [0, 1.77, 0]);
    for (let i = 0; i < 3; i++) g.box(0.1, 0.02, 0.1, PAL.rope, [0, 0.4 + i * 0.35, 0], [0, i, 0]);
    return g;
  },
  decCake() {
    const g = new GeoBuilder();
    g.box(0.6, 0.6, 0.6, PAL.woodDark, [0, 0, 0]);
    g.cylinder(0.24, 0.24, 0.18, 14, H(0xf8e0e8), [0, 0.6, 0]); g.cylinder(0.17, 0.17, 0.14, 14, H(0xf8e0e8), [0, 0.78, 0]);
    g.cylinder(0.245, 0.245, 0.03, 14, H(0xff6a9a), [0, 0.74, 0]); g.cylinder(0.175, 0.175, 0.03, 14, H(0xc79bff), [0, 0.9, 0]);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.cylinder(0.012, 0.012, 0.1, 4, H(0xffffff), [Math.sin(a) * 0.1, 0.92, Math.cos(a) * 0.1]); g.cone(0.015, 0.03, 4, H(0xffb02e), [Math.sin(a) * 0.1, 1.02, Math.cos(a) * 0.1]); }
    return g;
  },
  decWreath() {
    const g = new GeoBuilder();
    g.box(0.06, 1.5, 0.06, PAL.woodDark, [0, 0, 0]);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.sphere(0.08, 6, 4, i % 2 ? PAL.pine : PAL.leaf2, [Math.cos(a) * 0.28, 1.4 + Math.sin(a) * 0.28, 0.06]); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; g.sphere(0.035, 5, 4, H(0xd02a2a), [Math.cos(a) * 0.28, 1.4 + Math.sin(a) * 0.28, 0.12]); }
    g.box(0.16, 0.12, 0.03, H(0xd02a2a), [0, 1.08, 0.1]);
    return g;
  },
});

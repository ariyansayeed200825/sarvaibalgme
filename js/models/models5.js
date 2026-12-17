/* =========================================================
   Part 5 models: drivable vehicles (bodies + separate wheel
   meshes so wheels can spin and steer), vehicle parts, island
   resources and exploration-location props.
   Vehicle bodies face +Z, origin at ground level, centre.
   ========================================================= */
Object.assign(Models, {
  /* ---------------- vehicles ---------------- */
  vWheel(r = 0.42, w = 0.3) {
    const g = new GeoBuilder();
    g.cylinder(r, r, w, 12, H(0x1c1a18), [w / 2, 0, 0], [0, 0, Math.PI / 2]);
    g.cylinder(r * 0.55, r * 0.55, w + 0.02, 8, H(0x8a8f94), [w / 2 + 0.01, 0, 0], [0, 0, Math.PI / 2]);
    g.box(r * 1.3, 0.06, 0.08, H(0x55595e), [-w / 2 - 0.02, -0.03, 0], [0, 0, Math.PI / 2]);
    return g;
  },
  vSedan(paint = H(0x2f6f9a)) {
    const g = new GeoBuilder();
    const dark = H(0x22262a), glass = H(0x2a3a48), chrome = H(0xaab0b5);
    g.box(1.8, 0.55, 4.2, paint, [0, 0.38, 0]);
    g.box(1.6, 0.5, 2.0, paint, [0, 0.93, -0.25]);
    g.box(1.5, 0.42, 0.06, glass, [0, 0.97, 0.78], [-0.45, 0, 0]);
    g.box(1.5, 0.4, 0.06, glass, [0, 0.97, -1.27], [0.4, 0, 0]);
    g.box(0.05, 0.36, 1.6, glass, [-0.81, 1.0, -0.25]); g.box(0.05, 0.36, 1.6, glass, [0.81, 1.0, -0.25]);
    g.box(1.82, 0.12, 0.1, chrome, [0, 0.45, 2.1]); g.box(1.82, 0.12, 0.1, chrome, [0, 0.45, -2.15]);
    g.box(0.3, 0.12, 0.05, H(0xffe9a0), [-0.62, 0.68, 2.11]); g.box(0.3, 0.12, 0.05, H(0xffe9a0), [0.62, 0.68, 2.11]);
    g.box(0.3, 0.1, 0.05, H(0xb02020), [-0.65, 0.68, -2.16]); g.box(0.3, 0.1, 0.05, H(0xb02020), [0.65, 0.68, -2.16]);
    g.box(1.82, 0.08, 4.0, dark, [0, 0.3, 0]);
    return g;
  },
  vJeep(paint = H(0x5b6b3a)) {
    const g = new GeoBuilder();
    const dark = H(0x2a2a24), seat = H(0x4a3a2a);
    g.box(1.75, 0.6, 3.6, paint, [0, 0.5, 0]);
    g.box(1.65, 0.38, 1.3, paint, [0, 1.1, 1.05]);
    g.box(1.75, 0.08, 0.1, dark, [0, 1.75, 0.38]);
    g.box(0.08, 0.6, 0.08, dark, [-0.82, 1.1, 0.38]); g.box(0.08, 0.6, 0.08, dark, [0.82, 1.1, 0.38]);
    g.box(1.5, 0.5, 0.55, seat, [0, 1.1, -0.35]);
    g.box(1.55, 0.6, 0.12, seat, [0, 1.3, -0.65]);
    g.box(1.6, 0.34, 0.12, dark, [0, 0.82, 1.8]);
    g.box(0.12, 0.5, 0.12, dark, [-0.8, 1.1, -1.7]); g.box(0.12, 0.5, 0.12, dark, [0.8, 1.1, -1.7]);
    g.box(1.7, 0.08, 0.12, dark, [0, 1.6, -1.7]);
    g.cylinder(0.4, 0.4, 0.28, 10, H(0x1c1a18), [0, 1.0, -1.85], [Math.PI / 2, 0, 0]);
    return g;
  },
  vBuggy(paint = H(0xd07a1a)) {
    const g = new GeoBuilder();
    const tube = H(0x30302c), seat = H(0x2a2a2a);
    g.box(1.4, 0.25, 2.8, paint, [0, 0.45, 0]);
    g.box(1.2, 0.3, 0.8, paint, [0, 0.7, 1.0]);
    g.box(1.1, 0.35, 0.6, seat, [0, 0.7, -0.3]);
    g.box(1.1, 0.6, 0.1, seat, [0, 0.95, -0.6]);
    for (const x of [-0.65, 0.65]) {
      g.cylinder(0.05, 0.05, 1.3, 6, tube, [x, 0.7, -0.8], [0, 0, 0]);
      g.cylinder(0.05, 0.05, 1.3, 6, tube, [x, 0.7, 0.45], [0, 0, 0]);
      g.cylinder(0.05, 0.05, 1.3, 6, tube, [x, 2.0, -0.8], [Math.PI / 2, 0, 0]);
    }
    g.cylinder(0.05, 0.05, 1.3, 6, tube, [0.65, 2.0, -0.8], [0, 0, Math.PI / 2]);
    g.cylinder(0.05, 0.05, 1.3, 6, tube, [0.65, 2.0, 0.5], [0, 0, Math.PI / 2]);
    g.box(0.9, 0.2, 0.3, tube, [0, 0.55, -1.45]);
    return g;
  },
  vTruck(paint = H(0x8a2a22)) {
    const g = new GeoBuilder();
    const dark = H(0x2a2626), glass = H(0x2a3a48), cargo = H(0x6d5a3a);
    g.box(2.1, 0.4, 6.0, dark, [0, 0.55, 0]);
    g.box(2.1, 1.4, 1.8, paint, [0, 0.95, 1.9]);
    g.box(1.9, 0.6, 0.06, glass, [0, 1.6, 2.81]);
    g.box(2.1, 0.5, 0.9, paint, [0, 0.95, 3.0]);
    g.box(2.2, 1.6, 3.6, cargo, [0, 0.95, -1.0]);
    g.box(2.25, 0.1, 3.65, H(0x4a3a24), [0, 2.55, -1.0]);
    g.box(0.3, 0.14, 0.05, H(0xffe9a0), [-0.7, 1.15, 3.46]); g.box(0.3, 0.14, 0.05, H(0xffe9a0), [0.7, 1.15, 3.46]);
    return g;
  },
  vBoat(paint = H(0xe8e2d0)) {
    const g = new GeoBuilder();
    const trim = H(0x2a6f9a), wood = PAL.wood, motor = H(0x30343a);
    for (let i = 0; i < 6; i++) {
      const z = -2.4 + i * 0.9, w = 0.65 + Math.sin(((i + 0.6) / 6.5) * Math.PI) * 0.55;
      g.box(w * 2, 0.55, 0.92, paint, [0, 0.05, z]);
      g.box(w * 2 + 0.06, 0.1, 0.92, trim, [0, 0.55, z]);
    }
    g.cone(0.75, 1.0, 6, paint, [0, 0.33, 3.0], [Math.PI / 2, 0, 0]);
    g.box(1.6, 0.06, 4.2, wood, [0, 0.35, -0.2]);
    g.box(1.3, 0.3, 0.4, wood, [0, 0.4, 0.4]);
    g.box(1.3, 0.3, 0.4, wood, [0, 0.4, -1.3]);
    g.box(0.35, 0.55, 0.4, motor, [0, 0.45, -2.85]);
    g.box(0.12, 0.9, 0.12, motor, [0, -0.35, -2.95]);
    g.box(0.25, 0.1, 0.35, H(0x8a8f94), [0, -0.4, -2.95]);
    return g;
  },
  /* ---------------- parts & island items ---------------- */
  enginePart() { const g = new GeoBuilder(); g.box(0.4, 0.22, 0.3, H(0x5a5e62), [0, 0, 0]); for (let i = 0; i < 3; i++) g.cylinder(0.06, 0.06, 0.16, 8, H(0x9aa0a6), [-0.12 + i * 0.12, 0.22, 0]); g.cylinder(0.11, 0.11, 0.05, 10, H(0x2a2a2a), [0.24, 0.1, 0], [0, 0, Math.PI / 2]); return g; },
  carBattery() { const g = new GeoBuilder(); g.box(0.36, 0.24, 0.22, H(0x262a30), [0, 0, 0]); g.box(0.36, 0.04, 0.22, H(0x3a6fd0), [0, 0.24, 0]); g.cylinder(0.03, 0.03, 0.05, 6, H(0xc03030), [-0.11, 0.28, 0]); g.cylinder(0.03, 0.03, 0.05, 6, H(0x222222), [0.11, 0.28, 0]); return g; },
  tire() { const g = new GeoBuilder(); g.cylinder(0.3, 0.3, 0.18, 12, H(0x1c1a18), [0, 0, 0]); g.cylinder(0.16, 0.16, 0.2, 8, H(0x8a8f94), [0, -0.01, 0]); return g; },
  fuelCan() { const g = new GeoBuilder(); g.box(0.3, 0.38, 0.16, H(0xc0281e), [0, 0, 0]); g.box(0.18, 0.05, 0.05, H(0x2a2a2a), [0, 0.38, 0]); g.cylinder(0.035, 0.035, 0.1, 6, H(0xd8c030), [0.1, 0.38, 0]); return g; },
  keyItem() { const g = new GeoBuilder(); g.cylinder(0.08, 0.08, 0.02, 10, H(0xc8a040), [0, 0, 0]); g.box(0.25, 0.02, 0.04, H(0xc8c8c8), [0.17, 0, 0]); g.box(0.04, 0.02, 0.05, H(0xc8c8c8), [0.25, 0, 0.04]); return g; },
  herbItem() { const g = new GeoBuilder(); for (let i = 0; i < 5; i++) g.frond(0.45, 0.2, 0.05, i % 2 ? H(0x4aa040) : H(0x2f8a3a), [0, 0.03, 0], [0, i * 1.25, 0.2]); return g; },
  oreItem() { const g = new GeoBuilder(); g.rock(0.22, H(0x6a6058), [0, 0.12, 0], null, 1, 3); g.sphere(0.06, 5, 3, H(0xc86a30), [0.1, 0.2, 0.05]); g.sphere(0.05, 5, 3, H(0xc86a30), [-0.08, 0.16, 0.1]); return g; },
  relicItem() { const g = new GeoBuilder(); g.box(0.2, 0.08, 0.2, H(0x8a7a5a), [0, 0, 0]); g.cylinder(0.07, 0.09, 0.3, 6, H(0x3fa08a), [0, 0.08, 0]); g.sphere(0.1, 6, 4, H(0x3fa08a), [0, 0.45, 0]); return g; },
  iceItem() { const g = new GeoBuilder(); g.box(0.26, 0.2, 0.22, H(0xbfe6f5), [0, 0, 0], [0, 0.4, 0.1]); g.box(0.14, 0.16, 0.14, H(0xdff4fb), [0.1, 0.12, 0.05], [0.3, 0.2, 0]); return g; },
  sulfurItem() { const g = new GeoBuilder(); for (let i = 0; i < 4; i++) g.cone(0.07, 0.22, 5, H(0xe8d030), [Math.cos(i * 1.6) * 0.08, 0, Math.sin(i * 1.6) * 0.08], [0.2 * Math.cos(i), 0, 0.2 * Math.sin(i)]); return g; },
  /* island resource nodes (world props) */
  herbPatch() { const g = new GeoBuilder(); for (let i = 0; i < 7; i++) g.frond(0.8, 0.3, 0.15, i % 2 ? H(0x4aa040) : H(0x2f8a3a), [Math.cos(i) * 0.1, 0.02, Math.sin(i) * 0.1], [0, i * 0.9, 0.3]); g.sphere(0.06, 5, 3, H(0xe0e070), [0, 0.35, 0]); return g; },
  oreRock() { const g = new GeoBuilder(); g.rock(0.75, H(0x6a6058), [0, 0.25, 0], null, 1, 5); for (let i = 0; i < 6; i++) g.sphere(0.12, 5, 3, H(0xc86a30), [Math.cos(i * 1.1) * 0.55, 0.3 + (i % 3) * 0.15, Math.sin(i * 1.1) * 0.55]); return g; },
  relicShrine() { const g = new GeoBuilder(); g.box(0.9, 0.3, 0.9, H(0x8d8576), [0, 0, 0]); g.cylinder(0.18, 0.22, 0.7, 6, H(0x3fa08a), [0, 0.3, 0]); g.sphere(0.22, 6, 4, H(0x3fa08a), [0, 1.15, 0]); return g; },
  iceBlock() { const g = new GeoBuilder(); g.box(1.0, 0.7, 0.8, H(0xbfe6f5), [0, 0, 0], [0, 0.4, 0.06]); g.box(0.6, 0.5, 0.5, H(0xdff4fb), [0.3, 0.5, 0.1], [0.2, 0.9, 0]); return g; },
  sulfurVent() { const g = new GeoBuilder(); g.rock(0.7, H(0x4a4440), [0, 0.1, 0], null, 1, 7); for (let i = 0; i < 6; i++) g.cone(0.12, 0.45, 5, H(0xe8d030), [Math.cos(i) * 0.45, 0.3, Math.sin(i) * 0.45], [0.3 * Math.cos(i), 0, 0.3 * Math.sin(i)]); return g; },
  /* ---------------- exploration props ---------------- */
  pier(len = 14) {
    const g = new GeoBuilder();
    for (let z = 0; z < len; z += 1.0) g.box(3, 0.12, 0.9, z % 2 ? PAL.wood : PAL.woodLight, [0, 0, z + 0.5]);
    for (let z = 0; z <= len; z += 3) for (const x of [-1.4, 1.4]) g.cylinder(0.14, 0.14, 4.5, 6, PAL.woodDark, [x, -4.2, z]);
    g.box(0.12, 0.8, 0.12, PAL.woodDark, [1.4, 0.1, len - 0.2]); g.box(0.12, 0.8, 0.12, PAL.woodDark, [-1.4, 0.1, len - 0.2]);
    return g;
  },
  dockSign() {
    const g = new GeoBuilder();
    g.cylinder(0.08, 0.07, 2.4, 6, PAL.woodDark, [0, 0, 0]);
    g.box(1.6, 0.6, 0.08, PAL.woodLight, [0, 1.7, 0]);
    g.box(0.5, 0.25, 0.09, H(0x2a6f9a), [0, 1.85, 0]);
    return g;
  },
  tentCollapsed() {
    const g = new GeoBuilder();
    g.box(2.6, 0.08, 2.2, H(0x6a7a4a), [0, 0.05, 0], [0.05, 0.3, 0.12]);
    g.cone(1.2, 1.0, 4, H(0x7a8a5a), [0.4, 0, 0.3], [0, 0.78, 0.5]);
    g.cylinder(0.04, 0.04, 1.6, 5, PAL.woodDark, [-0.8, 0, -0.6], [0.6, 0, 0.3]);
    return g;
  },
  campRemains() {
    const g = new GeoBuilder();
    for (let i = 0; i < 7; i++) g.rock(0.18, PAL.stoneDark, [Math.cos(i * 0.9) * 0.6, 0.05, Math.sin(i * 0.9) * 0.6], null, 1, i);
    g.box(0.9, 0.12, 0.15, H(0x2a2420), [0, 0.05, 0], [0, 0.4, 0]);
    g.box(0.8, 0.12, 0.15, H(0x2a2420), [0, 0.08, 0], [0, -0.7, 0]);
    return g;
  },
  caveArch() {
    const g = new GeoBuilder();
    const c = H(0x6a645c), c2 = H(0x5a544c);
    g.rock(2.6, c, [-2.6, 0.8, 0], null, 1, 11, 1.2);
    g.rock(2.6, c2, [2.6, 0.8, 0], null, 1, 12, 1.2);
    g.rock(3.2, c, [0, 3.6, -0.6], null, 1, 13, 0.6);
    g.rock(3.6, c2, [0, 1.8, -3.2], null, 1, 14, 0.9);
    g.box(2.6, 2.6, 2.2, H(0x121010), [0, 0, -1.1]);
    return g;
  },
  radioTower() {
    const g = new GeoBuilder();
    const m = H(0x8a8f94), r = H(0xb03020);
    g.box(1.6, 0.4, 1.6, PAL.stoneDark, [0, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const y = 0.4 + i * 2.2, w = 1.2 - i * 0.15;
      for (const [x, z] of [[-w / 2, -w / 2], [w / 2, -w / 2], [-w / 2, w / 2], [w / 2, w / 2]]) g.cylinder(0.06, 0.06, 2.25, 5, i % 2 ? m : r, [x, y, z]);
      g.box(w + 0.1, 0.06, 0.06, m, [0, y + 1.1, -w / 2]); g.box(w + 0.1, 0.06, 0.06, m, [0, y + 1.1, w / 2]);
      g.box(0.06, 0.06, w + 0.1, m, [-w / 2, y + 1.1, 0]); g.box(0.06, 0.06, w + 0.1, m, [w / 2, y + 1.1, 0]);
    }
    g.cylinder(0.04, 0.02, 2.5, 5, m, [0, 13.6, 0]);
    g.sphere(0.2, 6, 4, H(0xff4030), [0, 16.1, 0]);
    g.box(1.2, 1.4, 1.0, H(0x7a7a70), [1.8, 0, 0.8]);
    return g;
  },
  lighthouse() {
    const g = new GeoBuilder();
    for (let i = 0; i < 6; i++) g.cylinder(1.5 - i * 0.12, 1.38 - i * 0.12, 2, 10, i % 2 ? H(0xb02a22) : H(0xf0ece0), [0, i * 2, 0]);
    g.cylinder(1.0, 1.0, 1.1, 10, H(0xfff2b0), [0, 12, 0]);
    g.cone(1.2, 1.0, 10, H(0x2a2a2a), [0, 13.1, 0]);
    g.box(3.4, 0.15, 3.4, H(0x2a2a2a), [0, 11.9, 0]);
    return g;
  },
  supplyTarp() {
    const g = new GeoBuilder();
    for (const [x, z] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) g.cylinder(0.06, 0.06, 2.2, 5, PAL.woodDark, [x, 0, z]);
    g.box(3.6, 0.06, 2.8, H(0x3a5a7a), [0, 2.2, 0], [0.08, 0, 0]);
    return g;
  },
  cairn() {
    const g = new GeoBuilder();
    for (let i = 0; i < 5; i++) g.rock(0.42 - i * 0.07, i % 2 ? PAL.stone : PAL.stoneDark, [0, i * 0.32, 0], [0, i, 0], 1, 20 + i, 0.55);
    return g;
  },
  beachSign() {
    const g = new GeoBuilder();
    g.cylinder(0.07, 0.06, 1.8, 6, H(0xd8c8a0), [0, 0, 0], [0.1, 0, 0.05]);
    g.box(1.1, 0.45, 0.06, H(0xe8dcc0), [0, 1.25, 0], [0, 0, 0.08]);
    for (let i = 0; i < 3; i++) g.box(1.6 - i * 0.3, 0.14, 0.18, H(0xc8b896), [1.5, 0.05 + i * 0.12, 0.5 + i * 0.1], [0, 0.4 + i * 0.3, 0]);
    return g;
  },
});

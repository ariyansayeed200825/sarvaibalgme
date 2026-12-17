/* =========================================================
   Part 17 models: defensive structures (low-poly, shared mesh
   cache like every building piece).
   ========================================================= */
Object.assign(Models, {
  wallStone() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    const greys = [H(0x8a8580), H(0x9b958e), H(0x77726c)];
    for (let row = 0; row < 6; row++) {
      const off = row % 2 ? 0.33 : 0;
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.66 + off; if (x < -1.9 || x > 1.9) continue;
        g.box(0.62, 0.48, 0.34, greys[(i + row + 9) % 3], [x, row * 0.5, 0]);
      }
    }
    g.box(4, 0.16, 0.4, H(0x6a655f), [0, 2.95, 0]);
    return g;
  },
  palisade() {
    const g = new GeoBuilder();
    g.jitter = 0.06;
    for (let i = 0; i < 11; i++) {
      const x = -1.82 + i * 0.364, h = 2.1 + ((i * 37) % 5) * 0.06;
      g.box(0.26, h, 0.26, i % 2 ? PAL.wood : PAL.woodDark, [x, -0.3, 0]);
      g.box(0.18, 0.28, 0.18, PAL.woodLight, [x, h - 0.32, 0], [0, 0.78, 0]); // sharpened tip
    }
    for (const y of [0.4, 1.4]) g.box(4, 0.12, 0.08, H(0x5a4630), [0, y, 0.16]);
    return g;
  },
  gateFort() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    for (const x of [-1.85, -1.1, 1.1, 1.85]) g.box(0.3, 2.7, 0.3, PAL.woodDark, [x, -0.3, 0]);
    for (const s of [-1, 1]) for (const y of [0.4, 1.4]) g.box(0.75, 0.12, 0.08, PAL.wood, [s * 1.48, y, 0.12]);
    g.box(2.5, 0.22, 0.32, PAL.woodDark, [0, 2.3, 0]);
    g.box(0.5, 0.4, 0.06, H(0x8a1c1c), [0, 2.0, 0.17]); // banner
    return g;
  },
  gateLeafFort() {
    const g = new GeoBuilder();
    for (let i = 0; i < 6; i++) g.box(0.32, 2.1, 0.1, i % 2 ? PAL.wood : PAL.woodLight, [0.17 + i * 0.32, 0, 0]);
    for (const y of [0.35, 1.7]) g.box(1.95, 0.14, 0.08, H(0x3a3a3a), [0.98, y, 0.08]);
    g.box(2.1, 0.1, 0.08, PAL.woodDark, [0.98, 1.0, 0.09], [0, 0, 0.82]);
    return g;
  },
  watchtower() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) g.box(0.22, 4.4, 0.22, PAL.woodDark, [x, -0.2, z]);
    for (const y of [1.2, 2.6]) { g.box(2.4, 0.1, 0.1, PAL.wood, [0, y, -1.1], [0, 0, 0.35]); g.box(2.4, 0.1, 0.1, PAL.wood, [0, y, 1.1], [0, 0, -0.35]); }
    g.box(2.8, 0.16, 2.8, PAL.woodLight, [0, 4.1, 0]);
    for (const [x, z, w, d] of [[0, -1.35, 2.8, 0.1], [0, 1.35, 2.8, 0.1], [-1.35, 0, 0.1, 2.8], [1.35, 0, 0.1, 2.8]]) g.box(w, 0.8, d, PAL.wood, [x, 4.26, z]);
    for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) g.box(0.12, 1.5, 0.12, PAL.woodDark, [x, 4.26, z]);
    g.box(3.2, 0.14, 3.2, H(0x7a5a3a), [0, 5.75, 0]);
    g.box(2.2, 0.4, 2.2, H(0x6a4a2e), [0, 5.88, 0]);
    for (let i = 0; i < 9; i++) g.box(0.5, 0.06, 0.1, PAL.woodLight, [0.85, 0.2 + i * 0.44, 1.2]); // ladder rungs
    return g;
  },
  alarmBell() {
    const g = new GeoBuilder();
    g.box(0.16, 2.2, 0.16, PAL.woodDark, [-0.45, 0, 0]); g.box(0.16, 2.2, 0.16, PAL.woodDark, [0.45, 0, 0]);
    g.box(1.1, 0.14, 0.2, PAL.wood, [0, 2.1, 0]);
    g.cylinder(0.12, 0.26, 0.42, 10, H(0xb08d3a), [0, 1.62, 0]);
    g.box(0.06, 0.18, 0.06, H(0x5a4a2a), [0, 1.48, 0]);
    g.box(0.05, 1.3, 0.05, H(0xc9b48a), [0.12, 0.3, 0.05]); // pull rope
    return g;
  },
  guardPost() {
    const g = new GeoBuilder();
    g.jitter = 0.05;
    g.box(2.4, 0.16, 2.0, PAL.woodDark, [0, 0, 0]);
    for (const [x, z] of [[-1.1, -0.9], [1.1, -0.9], [-1.1, 0.9], [1.1, 0.9]]) g.box(0.16, 2.3, 0.16, PAL.woodDark, [x, 0, z]);
    g.box(2.4, 1.0, 0.1, PAL.wood, [0, 0.15, -0.95]); g.box(0.1, 1.0, 1.9, PAL.wood, [-1.15, 0.15, 0]); g.box(0.1, 1.0, 1.9, PAL.wood, [1.15, 0.15, 0]);
    g.box(2.8, 0.14, 2.4, H(0x7a5a3a), [0, 2.3, 0], [0.12, 0, 0]);
    g.box(0.08, 3.0, 0.08, PAL.woodDark, [1.3, 0, 1.0]); g.box(0.6, 0.4, 0.04, H(0x2f5d8a), [1.62, 2.5, 1.0]); // flag
    g.box(0.9, 0.5, 0.5, PAL.woodLight, [-0.6, 0.16, -0.5]); // bench
    return g;
  },
});

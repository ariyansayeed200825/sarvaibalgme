/* =========================================================
   Part 22 models: new vehicles (pickup, utility vehicle,
   motorcycle, bicycle, canoe, fishing boat), thin wheels,
   the garage and fuel drum buildings, cosmetic vehicle
   decorations and item icons. Same conventions as Part 5:
   bodies face +Z, origin on the ground at the centre, wheels
   are separate meshes (Models.vWheel) so they spin and steer.
   ========================================================= */
Object.assign(Models, {
  vPickup(paint = H(0x3d6e8c)) {
    const g = new GeoBuilder();
    const dark = H(0x23262a), glass = H(0x2a3a48), chrome = H(0xaab0b5), bed = H(0x3a3530);
    g.box(1.9, 0.55, 4.9, paint, [0, 0.45, 0]);                       // chassis + body sides
    g.box(1.8, 0.62, 1.9, paint, [0, 1.0, 0.45]);                     // cab
    g.box(1.65, 0.45, 0.06, glass, [0, 1.08, 1.38], [-0.35, 0, 0]);   // windscreen
    g.box(1.6, 0.38, 0.05, glass, [0, 1.12, -0.48]);                  // rear window
    g.box(0.05, 0.36, 1.4, glass, [-0.91, 1.12, 0.5]); g.box(0.05, 0.36, 1.4, glass, [0.91, 1.12, 0.5]);
    g.box(1.75, 0.06, 1.95, bed, [0, 1.0, -1.45]);                    // cargo bed floor
    g.box(0.08, 0.45, 2.0, paint, [-0.91, 1.0, -1.45]); g.box(0.08, 0.45, 2.0, paint, [0.91, 1.0, -1.45]);
    g.box(1.9, 0.45, 0.08, paint, [0, 1.0, -2.45]);                   // tailgate
    g.box(1.94, 0.16, 0.12, chrome, [0, 0.55, 2.45]); g.box(1.94, 0.14, 0.12, dark, [0, 0.5, -2.5]);
    g.box(1.3, 0.28, 0.05, dark, [0, 0.7, 2.46]);                     // grille
    g.box(0.3, 0.12, 0.05, H(0xffe9a0), [-0.66, 0.78, 2.46]); g.box(0.3, 0.12, 0.05, H(0xffe9a0), [0.66, 0.78, 2.46]);
    g.box(0.18, 0.2, 0.05, H(0xb02020), [-0.82, 0.8, -2.5]); g.box(0.18, 0.2, 0.05, H(0xb02020), [0.82, 0.8, -2.5]);
    g.box(1.9, 0.08, 4.7, dark, [0, 0.38, 0]);
    g.box(0.7, 0.4, 0.5, H(0x4a3a2a), [-0.4, 0.95, 0.35]); g.box(0.7, 0.4, 0.5, H(0x4a3a2a), [0.4, 0.95, 0.35]); // seats (seen through glass)
    return g;
  },
  vUtv(paint = H(0x5a7330)) {
    const g = new GeoBuilder();
    const tube = H(0x2a2a26), seat = H(0x2e2e2e), bed = H(0x4a4038);
    g.box(1.55, 0.35, 3.0, paint, [0, 0.42, 0]);
    g.box(1.45, 0.4, 0.9, paint, [0, 0.62, 1.05]);                    // hood
    g.box(1.3, 0.5, 0.55, seat, [0, 0.72, 0.1]); g.box(1.3, 0.55, 0.1, seat, [0, 1.0, -0.2]);
    g.box(1.45, 0.08, 1.05, bed, [0, 0.82, -0.95]);                   // tipper bed
    g.box(0.06, 0.32, 1.05, bed, [-0.72, 0.82, -0.95]); g.box(0.06, 0.32, 1.05, bed, [0.72, 0.82, -0.95]); g.box(1.45, 0.32, 0.06, bed, [0, 0.82, -1.47]);
    for (const x of [-0.7, 0.7]) { g.cylinder(0.04, 0.04, 1.15, 6, tube, [x, 0.75, 0.55]); g.cylinder(0.04, 0.04, 1.15, 6, tube, [x, 0.75, -0.35]); }
    g.box(1.5, 0.06, 1.05, tube, [0, 1.88, 0.1]);                     // roll-cage roof
    g.box(1.3, 0.04, 0.6, H(0x2a3a48), [0, 1.25, 0.6], [-0.2, 0, 0]);
    g.box(0.25, 0.12, 0.05, H(0xffe9a0), [-0.5, 0.75, 1.51]); g.box(0.25, 0.12, 0.05, H(0xffe9a0), [0.5, 0.75, 1.51]);
    return g;
  },
  vMotorbike(paint = H(0xc0392b)) {
    const g = new GeoBuilder();
    const dark = H(0x222222), metal = H(0x9aa0a6), seat = H(0x1e1e1e);
    g.box(0.22, 0.3, 1.0, dark, [0, 0.36, -0.05]);                    // frame / engine block
    g.box(0.3, 0.28, 0.32, metal, [0, 0.3, 0.02]);                    // engine
    g.box(0.32, 0.22, 0.5, paint, [0, 0.66, 0.2]);                    // tank
    g.box(0.28, 0.1, 0.62, seat, [0, 0.66, -0.3]);                    // long seat
    g.box(0.26, 0.08, 0.4, paint, [0, 0.62, -0.72]);                  // rear fender
    g.box(0.18, 0.05, 0.36, paint, [0, 0.74, 0.62], [0.35, 0, 0]);    // front fender / number plate
    g.cylinder(0.025, 0.025, 0.75, 5, metal, [0.08, 0.36, 0.72], [-0.38, 0, 0]); g.cylinder(0.025, 0.025, 0.75, 5, metal, [-0.08, 0.36, 0.72], [-0.38, 0, 0]); // forks
    g.cylinder(0.02, 0.02, 0.7, 5, dark, [0.35, 1.02, 0.52], [0, 0, Math.PI / 2]);                     // handlebar
    g.cylinder(0.04, 0.04, 0.45, 6, metal, [0.14, 0.32, -0.25], [Math.PI / 2 + 0.2, 0, 0]);           // exhaust
    g.box(0.12, 0.08, 0.04, H(0xffe9a0), [0, 0.86, 0.72]);
    return g;
  },
  vBicycle(paint = H(0x2c7fb8)) {
    const g = new GeoBuilder();
    const dark = H(0x222222), metal = H(0xb0b4b8), seat = H(0x3a2a22);
    const tube = (a, b, r = 0.025, c = paint) => { const d = V3.sub(b, a), L = V3.len(d); g.cylinder(r, r, L, 5, c, a, [Math.atan2(Math.hypot(d[0], d[2]), d[1]) * (d[2] >= 0 ? 1 : -1), 0, 0]); };
    const bb = [0, 0.3, -0.02], seatP = [0, 0.78, -0.2], head = [0, 0.85, 0.42], rear = [0, 0.34, -0.52], front = [0, 0.34, 0.56];
    tube(bb, seatP); tube(bb, head); tube(seatP, [0, 0.82, 0.38]); tube(bb, rear, 0.02); tube(seatP, rear, 0.02);
    tube(head, front, 0.02, metal);
    g.box(0.12, 0.06, 0.26, seat, [0, 0.8, -0.24]);                    // saddle
    g.cylinder(0.018, 0.018, 0.5, 5, dark, [0.25, 0.96, 0.4], [0, 0, Math.PI / 2]); // handlebar
    g.cylinder(0.08, 0.08, 0.04, 8, metal, [0.03, 0.3, -0.02], [0, 0, Math.PI / 2]); // chain ring
    g.box(0.3, 0.14, 0.22, H(0x8a6a3a), [0, 0.86, 0.56]);             // front basket
    return g;
  },
  vCanoe(paint = H(0x8a5a32)) {
    const g = new GeoBuilder();
    const rim = H(0x5a3a22), inside = H(0xb08050);
    for (let i = 0; i < 8; i++) {
      const z = -2.0 + i * 0.5 + 0.25, f = Math.sin(((i + 0.5) / 8) * Math.PI), w = 0.18 + f * 0.42;
      g.box(w * 2, 0.34 * (0.6 + 0.4 * f), 0.5, paint, [0, -0.15 + (1 - f) * 0.12, z]);
      g.box(w * 2 - 0.08, 0.03, 0.5, inside, [0, -0.1 + (1 - f) * 0.12, z]);
      g.box(w * 2 + 0.04, 0.05, 0.5, rim, [0, 0.16 + (1 - f) * 0.05, z]);
    }
    g.box(0.7, 0.05, 0.25, rim, [0, 0.05, -0.7]); g.box(0.7, 0.05, 0.25, rim, [0, 0.05, 0.65]); // seats
    g.cylinder(0.025, 0.025, 1.4, 5, rim, [0.45, 0.2, 0.0], [0.15, 0, 1.2]);                       // paddle resting across
    g.box(0.15, 0.03, 0.32, rim, [1.12, 0.84, 0.05], [0, 0, 1.2]);
    return g;
  },
  vFishBoat(paint = H(0x2f5f7f)) {
    const g = new GeoBuilder();
    const white = H(0xe8e2d0), wood = PAL.wood, glass = H(0x2a3a48), dark = H(0x30343a);
    for (let i = 0; i < 8; i++) {
      const z = -3.0 + i * 0.85, f = Math.sin(((i + 0.8) / 8.6) * Math.PI), w = 0.8 + f * 0.75;
      g.box(w * 2, 0.75, 0.86, paint, [0, -0.1, z]);
      g.box(w * 2 + 0.06, 0.12, 0.86, white, [0, 0.62, z]);
    }
    g.cone(0.95, 1.2, 6, paint, [0, 0.25, 3.8], [Math.PI / 2, 0, 0]);
    g.box(2.4, 0.06, 6.0, wood, [0, 0.38, 0]);                         // deck
    g.box(1.6, 1.25, 1.3, white, [0, 0.42, -1.8]);                     // wheelhouse
    g.box(1.5, 0.45, 0.05, glass, [0, 1.12, -1.13]); g.box(0.05, 0.4, 1.0, glass, [-0.81, 1.12, -1.8]); g.box(0.05, 0.4, 1.0, glass, [0.81, 1.12, -1.8]);
    g.box(1.8, 0.1, 1.5, paint, [0, 1.67, -1.8]);                      // roof
    g.cylinder(0.05, 0.05, 2.2, 5, dark, [0, 0.4, 1.8]);              // mast with a boom for nets
    g.cylinder(0.04, 0.04, 1.6, 5, dark, [0, 2.2, 1.8], [Math.PI / 2 + 0.4, 0, 0]);
    g.box(0.9, 0.35, 0.7, H(0x6a5a3a), [-0.55, 0.44, 0.9]); g.box(0.9, 0.35, 0.7, H(0x6a5a3a), [0.55, 0.44, 0.9]); // fish boxes
    g.box(0.45, 0.65, 0.45, dark, [0, 0.4, -3.35]); g.box(0.14, 1.0, 0.14, dark, [0, -0.5, -3.45]);
    return g;
  },
  /* ---------------- Part 22 buildings ---------------- */
  garage() {
    const g = new GeoBuilder();
    const wood = PAL.wood, dark = PAL.woodDark || H(0x5a4026), roof = H(0x6a6f74), floor = H(0x8a8680);
    g.box(6.4, 0.12, 7.0, floor, [0, -0.02, 0]);                       // concrete-like slab
    g.box(6.2, 3.0, 0.2, wood, [0, 0, -3.4]);                          // back wall
    g.box(0.2, 3.0, 6.8, wood, [-3.1, 0, 0]); g.box(0.2, 3.0, 6.8, wood, [3.1, 0, 0]);
    for (const x of [-3.1, 3.1]) for (const z of [-3.4, 0, 3.4]) g.box(0.3, 3.15, 0.3, dark, [x, 0, z]);
    g.box(6.6, 0.14, 7.4, roof, [0, 3.0, 0], [0.08, 0, 0]);           // tin roof, slightly sloped
    g.box(6.4, 0.3, 0.25, dark, [0, 2.75, 3.4]);                       // front beam
    g.box(1.6, 0.6, 0.05, H(0xd8c060), [0, 2.1, -3.28]);               // "P" sign on the back wall
    g.box(0.25, 0.4, 0.06, H(0x2a2a2a), [-0.25, 2.2, -3.25]); g.box(0.35, 0.12, 0.06, H(0x2a2a2a), [-0.05, 2.48, -3.25]); g.box(0.12, 0.25, 0.06, H(0x2a2a2a), [0.12, 2.25, -3.25]);
    g.box(1.6, 0.9, 0.6, wood, [-2.1, 0, -2.9]);                       // tool bench
    g.box(0.5, 0.3, 0.3, H(0xc0281e), [-2.4, 0.9, -2.9]);
    return g;
  },
  fuelDrum(level = 1) {
    const g = new GeoBuilder();
    const red = H(0xa8281e), band = H(0x5a1810), metal = H(0x8a8f94);
    g.cylinder(0.4, 0.4, 1.1, 12, red, [0, 0, 0]);
    g.cylinder(0.41, 0.41, 0.06, 12, band, [0, 0.3, 0]); g.cylinder(0.41, 0.41, 0.06, 12, band, [0, 0.75, 0]);
    g.cylinder(0.06, 0.06, 0.08, 6, metal, [0.18, 1.1, 0]);
    g.box(0.1, 0.5, 0.1, metal, [0.45, 0.05, 0]); g.box(0.05, 0.05, 0.25, H(0x222222), [0.45, 0.55, 0.1]); // hand pump & hose
    g.box(0.35, 0.22, 0.02, H(0xe8d040), [0, 0.5, 0.405]);
    return g;
  },
  /* ---------------- cosmetic decorations (child meshes on the vehicle) ---------------- */
  decRoofRack() { const g = new GeoBuilder(); const b = H(0xb08a4a); g.box(1.3, 0.06, 1.3, b, [0, 0, 0]); for (const x of [-0.6, 0.6]) g.box(0.06, 0.12, 1.3, b, [x, 0.06, 0]); g.cylinder(0.18, 0.18, 1.0, 8, H(0x4a6a3a), [0.5, 0.25, -0.2], [0, 0, Math.PI / 2]); return g; },
  decBullBar() { const g = new GeoBuilder(); const m = H(0x4a4e52); g.box(1.5, 0.08, 0.08, m, [0, 0.35, 0]); g.box(1.3, 0.08, 0.08, m, [0, 0.7, 0]); for (const x of [-0.6, 0, 0.6]) g.box(0.08, 0.5, 0.08, m, [x, 0.25, 0]); return g; },
  decLightBar() { const g = new GeoBuilder(); g.box(1.2, 0.08, 0.12, H(0x2a2a2a), [0, 0, 0]); for (let i = 0; i < 4; i++) { g.box(0.2, 0.16, 0.08, H(0x3a3a3a), [-0.45 + i * 0.3, 0.08, 0]); g.box(0.16, 0.12, 0.02, H(0xfff2b0), [-0.45 + i * 0.3, 0.1, 0.05]); } return g; },
  decFlag() { const g = new GeoBuilder(); g.cylinder(0.02, 0.02, 1.2, 5, H(0x6a4a2a), [0, 0, 0]); g.box(0.02, 0.35, 0.55, H(0xd8402a), [0, 0.8, -0.28]); g.box(0.022, 0.12, 0.55, H(0xf0d050), [0, 0.92, -0.28]); return g; },
  decStripes(w = 0.35, len = 3) { const g = new GeoBuilder(); for (const x of [-0.18, 0.18]) g.box(0.14, 0.015, len, H(0xf2efe6), [x, 0, 0]); return g; },
  decShells() { const g = new GeoBuilder(); for (let i = 0; i < 7; i++) g.sphere(0.05, 5, 3, i % 2 ? H(0xf0d8c0) : H(0xe8b0a0), [-0.6 + i * 0.2, -Math.sin((i / 6) * Math.PI) * 0.12, 0]); g.cylinder(0.008, 0.008, 1.25, 3, H(0x8a6a4a), [0.62, 0, 0], [0, 0, Math.PI / 2]); return g; },
  decSeats() { const g = new GeoBuilder(); g.box(0.55, 0.05, 0.5, H(0xc84a3a), [0, 0, 0]); for (let i = 0; i < 3; i++) g.box(0.56, 0.052, 0.06, H(0xf0d050), [0, 0.001, -0.15 + i * 0.15]); g.box(0.55, 0.45, 0.05, H(0xc84a3a), [0, 0, -0.27]); return g; },
  decCharm() { const g = new GeoBuilder(); g.cylinder(0.005, 0.005, 0.18, 3, H(0x8a6a4a), [0, -0.18, 0]); g.sphere(0.05, 6, 4, H(0x2a6ad8), [0, -0.22, 0]); g.sphere(0.022, 5, 3, H(0xffffff), [0, -0.22, 0.04]); return g; },
  /* ---------------- item icons ---------------- */
  fuelCanEmpty() { const g = new GeoBuilder(); g.box(0.3, 0.38, 0.16, H(0x8a8f94), [0, 0, 0]); g.box(0.18, 0.05, 0.05, H(0x2a2a2a), [0, 0.38, 0]); g.cylinder(0.035, 0.035, 0.1, 6, H(0x5a5e62), [0.1, 0.38, 0]); g.box(0.2, 0.08, 0.005, H(0xc0281e), [0, 0.15, 0.081]); return g; },
  paintCan() { const g = new GeoBuilder(); g.cylinder(0.14, 0.14, 0.26, 10, H(0xc8ccd0), [0, 0, 0]); g.cylinder(0.142, 0.142, 0.12, 10, H(0x2c64a8), [0, 0.07, 0]); g.cylinder(0.1, 0.1, 0.02, 8, H(0xd8782a), [0, 0.26, 0]); g.box(0.02, 0.18, 0.02, H(0x8a8f94), [0.12, 0.24, 0], [0, 0, -0.6]); return g; },
  tirePatch() { const g = new GeoBuilder(); g.box(0.3, 0.08, 0.22, H(0x3a3a3a), [0, 0, 0]); g.box(0.12, 0.02, 0.1, H(0xd84a2a), [-0.06, 0.08, 0]); g.cylinder(0.03, 0.03, 0.12, 6, H(0xd8c030), [0.08, 0.08, 0.04]); return g; },
  bicycleItem() { const g = new GeoBuilder(); for (const z of [-0.18, 0.18]) g.cylinder(0.16, 0.16, 0.03, 10, H(0x1c1a18), [0, 0.18, z], [Math.PI / 2, 0, 0]); g.box(0.04, 0.04, 0.4, H(0x2c7fb8), [0, 0.2, 0]); g.box(0.04, 0.22, 0.04, H(0x2c7fb8), [0, 0.2, -0.05]); g.box(0.08, 0.03, 0.12, H(0x3a2a22), [0, 0.42, -0.05]); return g; },
  canoeItem() { const g = new GeoBuilder(); for (let i = 0; i < 5; i++) { const f = Math.sin(((i + 0.5) / 5) * Math.PI); g.box(0.1 + f * 0.2, 0.08 + f * 0.04, 0.16, H(0x8a5a32), [0, 0, -0.4 + i * 0.16]); } g.cylinder(0.012, 0.012, 0.5, 4, H(0x5a3a22), [0.1, 0.1, -0.2], [0.3, 0, 1.2]); return g; },
});

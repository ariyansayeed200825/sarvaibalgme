/* =========================================================
   Parts 23 + 24 models: banana plants and sugarcane growth
   stages, the barn, food storeroom, cooking house (all with
   interiors you can walk into), water tower, beehive, and item
   icons for the new crops, products and dishes.
   ========================================================= */
{
  const stage0 = CropModels.stage;
  CropModels.stage = (id, st) => {
    const C = CROPS[id];
    if (!C || (C.kind !== 'tree' && C.kind !== 'cane') || st < 2) return stage0(id, st);
    const g = new GeoBuilder(), k = [0, 0, 0.35, 0.6, 0.85, 1][st], leaf = H(0x4a9a3a), leaf2 = H(0x3a7a2e), fruit = H(C.color);
    if (C.kind === 'tree') { // banana plant: a soft trunk, big paddle leaves, a hanging bunch when ripe
      const h = 0.35 + k * 1.5;
      g.cylinder(0.06 + k * 0.05, 0.05, h, 7, H(0x7a8a3a), [0, 0, 0]);
      for (let i = 0; i < 4 + st; i++) g.frond(0.35 + k * 0.6, 0.18 + k * 0.1, 0.25, i % 2 ? leaf : leaf2, [0, h * 0.92, 0], [0, i * 1.7, 1.0]);
      if (st >= 4) {
        g.cylinder(0.015, 0.015, 0.25, 4, H(0x5a6a2a), [0.08, h * 0.75, 0], [0, 0, 2.6]);
        for (let i = 0; i < 6; i++) g.cylinder(0.025, 0.018, 0.14, 5, st === 5 ? fruit : H(0x7ab040), [0.16 + (i % 2) * 0.05, h * 0.62 - Math.floor(i / 2) * 0.06, (i % 3 - 1) * 0.05], [0.3, i, -0.4]);
      }
    } else { // sugarcane: a clump of jointed canes
      const h = 0.4 + k * 1.6;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05, r = 0.04 + (i % 2) * 0.05, px = Math.cos(a) * r, pz = Math.sin(a) * r, hh = h * (0.85 + (i % 3) * 0.08);
        g.cylinder(0.022, 0.018, hh, 5, st === 5 ? H(0xb0b050) : H(0x8ab050), [px, 0, pz], [Math.sin(a) * 0.06, 0, Math.cos(a) * 0.06]);
        for (let j = 1; j < 5; j++) g.cylinder(0.026, 0.026, 0.02, 5, H(0x6a7a30), [px, (hh * j) / 5, pz]);
        g.frond(0.3 + k * 0.25, 0.05, 0.2, i % 2 ? leaf : leaf2, [px, hh * 0.9, pz], [0, a, 0.9]);
      }
    }
    return g;
  };
}
Object.assign(Models, {
  /* ---------------- farm buildings (origin on the ground, front = +Z) ---------------- */
  barn() {
    const g = new GeoBuilder();
    const red = H(0x9a3428), trim = H(0xe8e0d0), wood = PAL.wood, dark = H(0x5a3a22), hay = H(0xd8b860), floor = H(0x8a7050);
    g.box(7.4, 0.12, 8.2, floor, [0, -0.02, 0]);
    g.box(7.2, 3.6, 0.3, red, [0, 0, -4]);                                   // back wall
    g.box(0.3, 3.6, 8.0, red, [-3.6, 0, 0]); g.box(0.3, 3.6, 8.0, red, [3.6, 0, 0]);
    g.box(2.4, 3.6, 0.3, red, [-2.4, 0, 4]); g.box(2.4, 3.6, 0.3, red, [2.4, 0, 4]); // front with a wide doorway
    g.box(2.4, 1.0, 0.3, red, [0, 2.6, 4]);
    for (const x of [-0.6, 0.6]) g.box(1.2, 2.6, 0.08, dark, [x * 2.05, 0, 4.4], [0, x * 1.6, 0]); // open barn doors
    g.box(0.12, 2.6, 0.06, trim, [-1.2, 0, 4.16]); g.box(0.12, 2.6, 0.06, trim, [1.2, 0, 4.16]); g.box(2.5, 0.12, 0.06, trim, [0, 2.6, 4.16]);
    // gable roof
    g.box(7.8, 0.15, 4.6, H(0x5a4a40), [0, 3.55, -1.8], [0.55, 0, 0]); g.box(7.8, 0.15, 4.6, H(0x5a4a40), [0, 3.55, 1.8], [-0.55, 0, 0]);
    g.box(7.2, 2.4, 0.2, red, [0, 3.5, -3.9], [0, 0, 0]); g.box(7.2, 2.4, 0.2, red, [0, 3.5, 3.9]);
    // interior: stalls, hay loft, hay bales, feed sacks, tool rack
    for (const z of [-2.8, -1.2, 0.4]) g.box(0.12, 1.2, 1.4, wood, [-1.8, 0, z]);
    for (const z of [-2.8, -1.2, 0.4]) g.box(0.12, 1.2, 1.4, wood, [1.8, 0, z]);
    g.box(7.0, 0.12, 2.6, wood, [0, 2.4, -2.6]);                              // loft floor
    for (let i = 0; i < 3; i++) g.box(1.0, 0.6, 0.7, hay, [-2.4 + i * 1.2, 2.52, -3.2]);
    g.box(1.1, 0.6, 0.7, hay, [-2.8, 0.1, 2.6]); g.box(1.1, 0.6, 0.7, hay, [-2.8, 0.7, 2.6]);
    g.sphere(0.25, 6, 4, H(0xc8b080), [2.8, 0.25, 2.8], null, [1, 1.1, 0.9]); g.sphere(0.25, 6, 4, H(0xc8b080), [3.0, 0.25, 2.2], null, [1, 1.1, 0.9]);
    g.box(0.5, 1.6, 0.12, dark, [3.4, 0.6, -2.5]);
    return g;
  },
  foodStore() {
    const g = new GeoBuilder();
    const stone = H(0x9a948a), dark = H(0x6a645a), wood = PAL.wood, roof = H(0x5a6a50);
    g.box(5.4, 0.15, 5.4, H(0x7a746a), [0, -0.02, 0]);
    g.box(5.2, 2.8, 0.4, stone, [0, 0, -2.5]); g.box(0.4, 2.8, 5.2, stone, [-2.5, 0, 0]); g.box(0.4, 2.8, 5.2, stone, [2.5, 0, 0]);
    g.box(1.8, 2.8, 0.4, stone, [-1.6, 0, 2.5]); g.box(1.8, 2.8, 0.4, stone, [1.6, 0, 2.5]); g.box(1.4, 0.7, 0.4, stone, [0, 2.1, 2.5]);
    for (let i = 0; i < 6; i++) g.box(5.3, 0.06, 0.06, dark, [0, 0.4 + i * 0.4, -2.72]);   // stone courses
    g.box(5.8, 0.2, 5.8, roof, [0, 2.8, 0]); g.box(4.6, 0.6, 4.6, roof, [0, 3.0, 0]);
    // interior shelves with jars, sacks and baskets
    for (const x of [-2.0, 2.0]) for (let i = 0; i < 3; i++) {
      g.box(0.6, 0.05, 3.6, wood, [x, 0.45 + i * 0.7, -0.4]);
      for (let j = 0; j < 4; j++) g.cylinder(0.1, 0.1, 0.25, 6, [H(0xd8a040), H(0xc84a3a), H(0x8a6a3a), H(0xe8e0c0)][(i + j) % 4], [x, 0.5 + i * 0.7, -1.8 + j * 0.9]);
    }
    g.sphere(0.3, 6, 4, H(0xc8b080), [0, 0.3, -1.8], null, [1, 1.2, 1]); g.sphere(0.28, 6, 4, H(0xc8b080), [0.6, 0.28, -1.6], null, [1, 1.2, 1]);
    g.box(1.0, 0.6, 0.6, wood, [0, 0, -0.6]);
    return g;
  },
  cookHouse() {
    const g = new GeoBuilder();
    const wall = H(0xd8c8a8), wood = PAL.wood, dark = H(0x5a3a22), roof = H(0x8a4a2a), metal = H(0x3a3a3e);
    g.box(6.4, 0.12, 6.4, H(0x9a8a70), [0, -0.02, 0]);
    g.box(6.2, 3, 0.25, wall, [0, 0, -3]); g.box(0.25, 3, 6.2, wall, [-3, 0, 0]); g.box(0.25, 3, 6.2, wall, [3, 0, 0]);
    g.box(2.2, 3, 0.25, wall, [-1.9, 0, 3]); g.box(2.2, 3, 0.25, wall, [1.9, 0, 3]); g.box(1.6, 0.8, 0.25, wall, [0, 2.2, 3]);
    g.box(0.8, 0.6, 0.06, H(0x2a3a48), [-3.02, 1.3, 0], [0, Math.PI / 2, 0]);   // window
    g.box(6.8, 0.15, 3.6, roof, [0, 3.1, -1.5], [0.45, 0, 0]); g.box(6.8, 0.15, 3.6, roof, [0, 3.1, 1.5], [-0.45, 0, 0]);
    g.box(1.0, 1.4, 1.0, H(0x8a7a6a), [1.8, 3.2, -1.6]);                     // chimney
    // interior: stove with chimney pipe, counter, table and stools, shelves with pots
    g.box(1.4, 0.9, 0.8, metal, [1.8, 0, -2.4]); g.box(1.3, 0.04, 0.7, H(0x1a1a1a), [1.8, 0.9, -2.4]); g.cylinder(0.12, 0.12, 2.0, 6, metal, [2.2, 0.9, -2.6]);
    g.box(2.4, 0.9, 0.6, wood, [-1.4, 0, -2.5]); g.box(2.5, 0.05, 0.7, H(0xc8b090), [-1.4, 0.9, -2.5]);
    g.box(1.6, 0.05, 0.9, wood, [-1.2, 0.75, 0.6]); for (const [x, z] of [[-1.9, 0.25], [-0.5, 0.25], [-1.9, 0.95], [-0.5, 0.95]]) g.box(0.08, 0.75, 0.08, dark, [x, 0, z]);
    for (const [x, z] of [[-1.2, -0.2], [-1.2, 1.4]]) g.cylinder(0.18, 0.18, 0.45, 6, dark, [x, 0, z]);
    g.box(0.3, 0.05, 1.8, wood, [2.75, 1.6, 0.6]); g.cylinder(0.12, 0.1, 0.18, 7, metal, [2.75, 1.65, 0.1]); g.cylinder(0.1, 0.1, 0.16, 7, H(0xa86a3a), [2.75, 1.65, 0.7]);
    g.cylinder(0.25, 0.22, 0.3, 8, metal, [1.5, 0.94, -2.4]);
    return g;
  },
  waterTower() {
    const g = new GeoBuilder();
    const wood = PAL.wood, dark = H(0x5a4026), metal = H(0x6a7a8a);
    for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) g.box(0.16, 2.6, 0.16, dark, [x, 0, z]);
    g.box(1.6, 0.1, 0.1, dark, [0, 1.2, -0.7]); g.box(1.6, 0.1, 0.1, dark, [0, 1.2, 0.7]); g.box(0.1, 0.1, 1.6, dark, [-0.7, 1.2, 0]); g.box(0.1, 0.1, 1.6, dark, [0.7, 1.2, 0]);
    g.box(1.8, 0.12, 1.8, wood, [0, 2.6, 0]);
    g.cylinder(0.85, 0.85, 1.4, 12, wood, [0, 2.7, 0]); for (let i = 0; i < 3; i++) g.cylinder(0.87, 0.87, 0.06, 12, metal, [0, 2.85 + i * 0.5, 0]);
    g.cone(0.95, 0.4, 12, H(0x5a5048), [0, 4.1, 0]);
    g.cylinder(0.05, 0.05, 2.6, 5, metal, [0.6, 0.1, 0.6]); g.box(0.3, 0.05, 0.05, metal, [0.75, 0.15, 0.6]);
    return g;
  },
  beehive() {
    const g = new GeoBuilder();
    const wood = H(0xe8d8a8), dark = H(0x8a6a3a);
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) g.box(0.06, 0.35, 0.06, dark, [x, 0, z]);
    for (let i = 0; i < 3; i++) g.box(0.62, 0.22, 0.62, i % 2 ? wood : H(0xd8c890), [0, 0.35 + i * 0.23, 0]);
    g.box(0.72, 0.08, 0.72, dark, [0, 1.04, 0]);
    g.box(0.25, 0.04, 0.05, H(0x2a2018), [0, 0.37, 0.31]);
    for (let i = 0; i < 4; i++) g.sphere(0.02, 4, 2, H(0xe8b020), [Math.cos(i * 1.7) * 0.4, 0.7 + i * 0.1, Math.sin(i * 1.7) * 0.4 + 0.2]);
    return g;
  },
  /* ---------------- item icons ---------------- */
  bananaItem() { const g = new GeoBuilder(); for (let i = 0; i < 3; i++) g.cylinder(0.04, 0.03, 0.28, 6, H(0xf0d040), [i * 0.05 - 0.05, 0.02, 0], [0.25 - i * 0.25, 0, 1.2]); g.cylinder(0.02, 0.02, 0.06, 4, H(0x6a5020), [-0.16, 0.12, 0]); return g; },
  onionItem() { const g = new GeoBuilder(); g.sphere(0.13, 7, 5, H(0xc88a5a), [0, 0.12, 0], null, null, 0.9); g.cone(0.05, 0.12, 5, H(0x9a6a3a), [0, 0.22, 0]); return g; },
  sugarcaneItem() { const g = new GeoBuilder(); for (let i = 0; i < 3; i++) g.cylinder(0.03, 0.03, 0.45, 5, H(0xa8b050), [i * 0.07 - 0.07, 0, 0], [0.1, 0, 0.15 * (i - 1)]); return g; },
  sugarItem() { return sack(0xf0ece0); },
  honeyItem() { const g = new GeoBuilder(); g.cylinder(0.12, 0.12, 0.22, 8, H(0xe8a020), [0, 0, 0]); g.cylinder(0.13, 0.13, 0.05, 8, H(0xc8b080), [0, 0.22, 0]); g.box(0.12, 0.08, 0.01, H(0xf0e0b0), [0, 0.08, 0.12]); return g; },
  beeswaxItem() { const g = new GeoBuilder(); g.box(0.24, 0.1, 0.16, H(0xe8d070), [0, 0, 0]); g.box(0.2, 0.06, 0.12, H(0xd8c060), [0.02, 0.1, 0]); return g; },
  cheeseItem() { const g = new GeoBuilder(); g.cylinder(0.18, 0.18, 0.12, 3, H(0xf0c850), [0, 0, 0]); g.sphere(0.03, 4, 2, H(0xd8a830), [0.05, 0.12, 0.02]); return g; },
  jamItem() { const g = new GeoBuilder(); g.cylinder(0.1, 0.1, 0.2, 8, H(0xa82848), [0, 0, 0]); g.cylinder(0.11, 0.11, 0.04, 8, H(0xe8e0d0), [0, 0.2, 0]); return g; },
  honeyBreadItem() { const g = new GeoBuilder(); g.sphere(0.16, 7, 5, H(0xd8983a), [0, 0.08, 0], null, [1.4, 0.7, 0.9]); g.box(0.2, 0.02, 0.12, H(0xe8a020), [0, 0.18, 0]); return g; },
  onionSoupItem() { return bowl(0xc8903a, (g) => g.sphere(0.03, 4, 2, H(0xe8d8a0), [0.04, 0.12, 0])); },
  smoothieItem() { const g = new GeoBuilder(); g.cylinder(0.08, 0.1, 0.32, 8, H(0xf0e0a0), [0, 0, 0]); g.cylinder(0.04, 0.04, 0.06, 6, H(0x6a5a3a), [0, 0.32, 0]); return g; },
  spoiledItem() { return bowl(0x5a6a2a, (g) => { g.sphere(0.05, 5, 3, H(0x3a4a1a), [0, 0.12, 0], null, null, 0.6); g.sphere(0.02, 4, 2, H(0x8a9a5a), [0.06, 0.14, 0.03]); }); },
});

/* =========================================================
   Part 7 models: farm structures, crop growth stages, farm
   animals (chicken rig for the Part 6 creature builder) and
   item icons for seeds, crops, products, fertilizer & meals.
   ========================================================= */
const SOIL = H(0x5a3e26), SOIL_DRY = H(0x8a6a48), SOIL_TILL = H(0x4a3220);

/* ---------------- chicken: plugs into Creature.build ---------------- */
Creature.chicken = function (m, col) {
  const L = m.len;
  const body = new GeoBuilder();
  Creature.ell(body, L * 0.4, 7, 5, col, [0, L * 0.6, 0], [0.85, 0.85, 1.15]);
  for (let i = 0; i < 3; i++) body.cone(0.05, L * 0.45, 4, H(0xe8e2d0), [0, L * 0.75 + i * 0.03, -L * 0.35], [-1.0 - i * 0.25, 0, 0]);
  const head = new GeoBuilder();
  head.sphere(L * 0.17, 6, 4, col, [0, 0, 0]);
  head.cone(L * 0.05, L * 0.14, 4, H(0xe8a030), [0, -L * 0.01, L * 0.16], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) head.sphere(L * 0.05, 4, 3, H(0xd02a2a), [0, L * 0.16, -L * 0.06 + i * L * 0.06]);
  head.sphere(L * 0.04, 4, 3, H(0xd02a2a), [0, -L * 0.1, L * 0.12]);
  head.cbox(L * 0.04, L * 0.04, L * 0.02, H(0x111111), [L * 0.12, L * 0.04, L * 0.08]);
  head.cbox(L * 0.04, L * 0.04, L * 0.02, H(0x111111), [-L * 0.12, L * 0.04, L * 0.08]);
  const wing = new GeoBuilder();
  wing.box(L * 0.28, 0.03, L * 0.5, H(m.wing), [L * 0.14, 0, 0]);
  const leg = new GeoBuilder();
  leg.box(0.025, L * 0.38, 0.025, H(0xe8a030), [0, -L * 0.38, 0]);
  leg.box(0.07, 0.015, 0.08, H(0xe8a030), [0, -L * 0.38, 0.02]);
  return { parts: { body, head, wing, leg }, layout: { legs: [[-L * 0.12, L * 0.38, 0], [L * 0.12, L * 0.38, 0]], wings: [[L * 0.33, L * 0.62, 0], [-L * 0.33, L * 0.62, 0]], head: [0, L * 0.92, L * 0.32], height: L, len: L, bird: true } };
};
(() => {
  const build = Creature.build;
  Creature.build = (sp, colOverride) => (sp.model.kind === 'chicken' ? Creature.chicken(sp.model, H(colOverride || sp.model.col)) : build(sp, colOverride));
})();

/* ---------------- crops: one mesh per crop per stage ---------------- */
const CropModels = {
  stage(id, st) {
    const C = CROPS[id], g = new GeoBuilder();
    const leaf = H(0x4a9a3a), leaf2 = H(0x3a7a2e), fruit = H(C.color);
    if (st === 0) { // seed: small mound with seeds
      g.sphere(0.13, 6, 3, SOIL, [0, -0.03, 0], null, null, 0.4);
      for (let i = 0; i < 3; i++) g.sphere(0.025, 4, 2, H(0xd8c890), [Math.cos(i * 2.1) * 0.05, 0.02, Math.sin(i * 2.1) * 0.05]);
      return g;
    }
    if (st === 1) { // sprout
      g.cylinder(0.012, 0.01, 0.12, 4, leaf, [0, 0, 0]);
      g.frond(0.09, 0.05, 0.02, leaf, [0, 0.11, 0], [0, 0, 0.5]);
      g.frond(0.09, 0.05, 0.02, leaf, [0, 0.11, 0], [0, Math.PI, 0.5]);
      return g;
    }
    const k = [0, 0, 0.35, 0.6, 0.85, 1][st];
    switch (C.kind) {
      case 'grain': {
        const head = st >= 4 ? (st === 5 ? H(id === 'rice' ? 0xe8dca0 : 0xd8b048) : H(0x9ab050)) : leaf;
        for (let i = 0; i < 9; i++) {
          const a = i * 0.7, r = 0.04 + (i % 3) * 0.05, h = 0.25 + k * 0.6 + (i % 2) * 0.06;
          const px = Math.cos(a) * r, pz = Math.sin(a) * r, tilt = [Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15];
          g.cylinder(0.01, 0.008, h, 3, st === 5 ? H(0xc8a850) : leaf, [px, 0, pz], tilt);
          if (st >= 3) g.cylinder(0.025, 0.012, 0.12 + k * 0.05, 4, head, [px + tilt[2] * h, h, pz - tilt[0] * h], tilt);
        }
        break;
      }
      case 'corn': {
        const h = 0.4 + k * 1.4;
        g.cylinder(0.035, 0.025, h, 5, st === 5 ? H(0x9ab050) : leaf2, [0, 0, 0]);
        for (let i = 0; i < 4 + st; i++) g.frond(0.3 + k * 0.35, 0.08, 0.15, i % 2 ? leaf : leaf2, [0, 0.15 + i * h * 0.13, 0], [0, i * 2.4, 0.9]);
        if (st >= 4) for (const s of [-1, 1]) { g.cylinder(0.05, 0.04, 0.22, 6, H(0x9ac060), [s * 0.05, h * 0.5, 0], [0, 0, s * 0.35]); if (st === 5) g.cylinder(0.045, 0.035, 0.16, 6, fruit, [s * 0.08, h * 0.55, 0], [0, 0, s * 0.35]); }
        if (st === 5) g.cone(0.04, 0.2, 4, H(0xd8b048), [0, h, 0]);
        break;
      }
      case 'root': {
        const n = 4 + st;
        for (let i = 0; i < n; i++) g.frond(0.12 + k * 0.25, 0.06, 0.06, i % 2 ? leaf : leaf2, [0, 0.02, 0], [0, (i / n) * Math.PI * 2, 0.55 - k * 0.2]);
        if (st >= 4) { if (id === 'carrot') g.cone(0.05, 0.12, 5, fruit, [0, 0.07, 0], [Math.PI, 0, 0]); else g.sphere(0.08, 5, 3, fruit, [0.05, 0.02, 0.04], null, null, 0.6); }
        break;
      }
      case 'head': {
        const r = 0.06 + k * 0.16;
        for (let i = 0; i < 6; i++) g.frond(r * 2.2, r * 1.2, 0.05, leaf, [0, 0.02, 0], [0, i * 1.05, 1.1]);
        if (st >= 3) g.sphere(r, 7, 5, st === 5 ? fruit : H(0xa8d080), [0, r * 0.9, 0], null, null, 0.85);
        break;
      }
      case 'fruitbush': case 'berry': {
        const r = 0.12 + k * 0.28;
        g.cylinder(0.02, 0.015, r * 1.2, 4, H(0x5a7a30), [0, 0, 0]);
        for (let i = 0; i < 7; i++) g.sphere(r * 0.45, 5, 4, i % 2 ? leaf : leaf2, [Math.cos(i) * r * 0.45, r * 0.8 + (i % 3) * r * 0.25, Math.sin(i) * r * 0.45]);
        if (st >= 4) for (let i = 0; i < (st === 5 ? 9 : 4); i++) g.sphere(C.kind === 'berry' ? 0.03 : 0.05, 5, 3, st === 5 ? fruit : H(0x7ab040), [Math.cos(i * 2.3) * r * 0.75, r * 0.7 + (i % 3) * r * 0.3, Math.sin(i * 2.3) * r * 0.75]);
        break;
      }
      case 'vine': {
        const r = 0.15 + k * 0.45;
        for (let i = 0; i < 6; i++) g.frond(r, 0.1 + k * 0.06, 0.05, i % 2 ? leaf : leaf2, [0, 0.02, 0], [0, i * 1.05, 1.35]);
        if (st >= 4) {
          const fr = st === 5 ? (id === 'pumpkin' ? 0.22 : 0.24) : 0.1;
          g.sphere(fr, 8, 6, st === 5 ? fruit : H(0x7ab040), [r * 0.35, fr * 0.8, 0.05], null, id === 'watermelon' ? [1.3, 1, 1] : null, id === 'pumpkin' ? 0.75 : 0.85);
          if (id === 'watermelon' && st === 5) for (let i = 0; i < 5; i++) g.box(0.02, fr * 1.2, 0.02, H(0x1e5a1e), [r * 0.35 + Math.cos(i * 1.25) * fr * 1.15, fr * 0.35, 0.05 + Math.sin(i * 1.25) * fr * 0.85]);
          if (id === 'pumpkin' && st === 5) g.cylinder(0.02, 0.015, 0.08, 4, H(0x5a4a20), [r * 0.35, fr * 1.5, 0.05]);
        }
        break;
      }
    }
    return g;
  },
};

/* ---------------- helpers ---------------- */
const bowl = (food, extra) => { const g = new GeoBuilder(); g.cylinder(0.16, 0.2, 0.1, 10, H(0xa07850), [0, 0, 0]); g.cylinder(0.17, 0.17, 0.02, 10, H(food), [0, 0.09, 0]); if (extra) extra(g); return g; };
const sack = (col, label) => { const g = new GeoBuilder(); g.sphere(0.2, 7, 5, H(col), [0, 0.16, 0], null, [1, 1.15, 0.9]); g.cylinder(0.06, 0.09, 0.08, 6, H(col), [0, 0.38, 0]); g.cylinder(0.065, 0.065, 0.02, 6, H(0xc9b07a), [0, 0.36, 0]); if (label) g.cbox(0.16, 0.12, 0.01, H(label), [0, 0.18, 0.19]); return g; };
const packet = (col) => { const g = new GeoBuilder(); g.box(0.22, 0.3, 0.04, H(0xe8dcc0), [0, 0, 0]); g.cbox(0.16, 0.14, 0.01, H(col), [0, 0.17, 0.025]); g.sphere(0.03, 4, 2, H(col), [0.05, 0.08, 0.025]); return g; };
const plotBed = (w, d, cells, raised) => {
  const g = new GeoBuilder();
  const hgt = raised ? 0.35 : 0.08;
  if (raised) { for (const s of [-1, 1]) { g.box(w + 0.16, hgt + 0.06, 0.08, PAL.wood, [0, 0, s * (d / 2 + 0.04)]); g.box(0.08, hgt + 0.06, d, PAL.woodDark, [s * (w / 2 + 0.04), 0, 0]); } }
  else for (const s of [-1, 1]) { g.box(w + 0.2, 0.12, 0.1, PAL.stoneDark, [0, 0, s * (d / 2 + 0.05)]); g.box(0.1, 0.12, d, PAL.stoneDark, [s * (w / 2 + 0.05), 0, 0]); }
  g.box(w, hgt, d, SOIL, [0, 0, 0]);
  return g;
};

Object.assign(Models, {
  /* ---- farm structures (origin at the base, facing +Z) ---- */
  farmPlot() { return plotBed(2.2, 2.2, 4); },
  cropRow() { return plotBed(0.9, 4.0, 4); },
  raisedBed() { return plotBed(2.1, 0.8, 3, true); },
  farmField() { return plotBed(3.8, 3.8, 9); },
  greenhouse() {
    const g = plotBed(3.6, 3.6, 9);
    const frame = H(0xe8e8e8);
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, -2], [-2, 0], [2, 0]]) g.box(0.1, 2.2, 0.1, frame, [x, 0, z]);
    for (const s of [-1, 1]) { g.box(4.1, 0.08, 0.08, frame, [0, 2.15, s * 2]); g.box(0.08, 0.08, 4.1, frame, [s * 2, 2.15, 0]); for (const x of [-1.4, -0.7, 0.7, 1.4]) g.box(0.06, 0.06, 2.3, frame, [x, 2.65, s * 1.0], [s * 0.45, 0, 0]); }
    g.box(4.1, 0.1, 0.1, frame, [0, 3.1, 0]);
    for (const x of [-0.55, 0.55]) g.box(0.08, 2.0, 0.08, frame, [x, 0, 2.02]);
    return g;
  },
  // separate glass layer, rendered translucent (see BuildingManager._attachParts)
  greenhouseGlass() {
    const g = new GeoBuilder(), glass = H(0xd8f0f8);
    for (const s of [-1, 1]) g.box(0.04, 2.1, 4, glass, [s * 2, 0.08, 0]);
    g.box(4, 2.1, 0.04, glass, [0, 0.08, -2]);
    for (const s of [-1, 1]) g.box(1.45, 2.1, 0.04, glass, [s * 1.275, 0.08, 2]);
    for (const s of [-1, 1]) g.box(4.1, 0.04, 2.25, glass, [0, 2.65, s * 1.0], [s * 0.45, 0, 0]);
    return g;
  },
  waterBarrel() { const g = new GeoBuilder(); g.cylinder(0.38, 0.34, 1.0, 10, PAL.wood, [0, 0, 0]); for (const y of [0.15, 0.82]) g.cylinder(0.4, 0.4, 0.06, 10, H(0x4a4a4a), [0, y, 0]); g.cylinder(0.33, 0.33, 0.02, 10, H(0x3a7aa8), [0, 0.96, 0]); return g; },
  compostBin() { const g = new GeoBuilder(); for (let i = 0; i < 4; i++) { g.box(1.1, 0.12, 0.06, i % 2 ? PAL.wood : PAL.woodLight, [0, 0.1 + i * 0.2, 0.52]); g.box(1.1, 0.12, 0.06, PAL.wood, [0, 0.1 + i * 0.2, -0.52]); g.box(0.06, 0.12, 1.1, PAL.woodLight, [0.52, 0.1 + i * 0.2, 0]); g.box(0.06, 0.12, 1.1, PAL.wood, [-0.52, 0.1 + i * 0.2, 0]); } g.box(0.95, 0.55, 0.95, H(0x4a3a24), [0, 0, 0]); g.sphere(0.4, 6, 3, H(0x5a4a2a), [0, 0.5, 0], null, null, 0.3); return g; },
  animalPen() { return Models._pen(3); },
  largePen() { return Models._pen(4.5); },
  _pen(h) {
    const g = new GeoBuilder();
    const n = Math.round(h * 2 / 1.5);
    for (let i = 0; i <= n; i++) {
      const t = -h + (i / n) * h * 2;
      for (const [x, z] of [[t, -h], [t, h], [-h, t], [h, t]]) g.box(0.12, 1.0, 0.12, PAL.woodDark, [x, 0, z]);
    }
    for (const y of [0.35, 0.8]) {
      g.box(h * 2, 0.08, 0.06, PAL.wood, [0, y, -h]);
      g.box(0.06, 0.08, h * 2, PAL.wood, [-h, y, 0]); g.box(0.06, 0.08, h * 2, PAL.wood, [h, y, 0]);
      for (const s of [-1, 1]) g.box(h - 0.7, 0.08, 0.06, PAL.wood, [s * (h + 0.7) / 2, y, h]);
    }
    g.box(1.3, 0.06, 0.05, PAL.woodLight, [0, 0.6, h], [0, 0, 0.6]);
    g.box(h * 2, 0.02, h * 2, H(0x8a9a50), [0, 0, 0]);
    return g;
  },
  feeder() { const g = new GeoBuilder(); for (const x of [-0.5, 0.5]) g.box(0.08, 0.45, 0.4, PAL.woodDark, [x, 0, 0]); g.box(1.1, 0.06, 0.45, PAL.wood, [0, 0.4, 0]); for (const s of [-1, 1]) g.box(1.1, 0.18, 0.04, PAL.wood, [0, 0.44, s * 0.22]); g.box(1.0, 0.08, 0.38, H(0xc8b060), [0, 0.46, 0]); return g; },
  waterTrough() { const g = new GeoBuilder(); g.box(1.2, 0.35, 0.55, PAL.stone, [0, 0, 0]); g.box(1.0, 0.02, 0.38, H(0x3a7aa8), [0, 0.3, 0]); return g; },
  animalShelter() { const g = new GeoBuilder(); for (const [x, z] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]]) g.box(0.1, 1.2, 0.1, PAL.woodDark, [x, 0, z]); g.box(1.8, 1.0, 0.06, PAL.wood, [0, 0, -0.62]); for (const s of [-1, 1]) g.box(1.0, 0.06, 1.6, H(0x9a8a50), [s * 0.45, 1.3, 0], [0, 0, -s * 0.5]); g.box(1.6, 0.06, 1.2, H(0xc8b060), [0, 0.02, 0]); return g; },
  cookingPot() { const g = new GeoBuilder(); for (const a of [0, 2.1, 4.2]) g.box(0.05, 1.0, 0.05, PAL.woodDark, [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]); g.cylinder(0.25, 0.2, 0.32, 10, H(0x2a2a2a), [0, 0.35, 0]); g.cylinder(0.24, 0.24, 0.02, 10, H(0x8a6a3a), [0, 0.65, 0]); return g; },
  grill() { const g = new GeoBuilder(); g.box(1.0, 0.6, 0.6, PAL.stone, [0, 0, 0]); g.box(0.85, 0.06, 0.45, H(0x2a1a10), [0, 0.6, 0]); for (let i = 0; i < 6; i++) g.box(0.85, 0.02, 0.02, H(0x555555), [0, 0.7, -0.2 + i * 0.08]); return g; },
  prepStation() { const g = new GeoBuilder(); for (const [x, z] of [[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.3], [0.6, 0.3]]) g.box(0.08, 0.85, 0.08, PAL.woodDark, [x, 0, z]); g.box(1.4, 0.08, 0.75, PAL.woodLight, [0, 0.85, 0]); g.box(0.45, 0.04, 0.3, H(0xd8b080), [-0.3, 0.93, 0]); g.box(0.2, 0.02, 0.04, H(0xc0c0c0), [0.1, 0.95, 0]); g.box(1.3, 0.05, 0.6, PAL.wood, [0, 0.25, 0]); return g; },
  kitchen() { const g = new GeoBuilder(); g.box(2.0, 0.9, 0.7, H(0xd8d0c0), [0, 0, 0]); g.box(2.05, 0.06, 0.75, H(0x6a6a6a), [0, 0.9, 0]); g.box(0.8, 0.5, 0.05, H(0x2a2a2a), [-0.5, 0.2, 0.36]); for (const x of [0.35, 0.75]) g.cylinder(0.14, 0.14, 0.02, 10, H(0x222222), [x, 0.96, 0]); g.box(0.6, 1.2, 0.6, H(0xd8d0c0), [1.35, 0, -0.05]); g.box(0.06, 0.4, 0.4, H(0x2a2a2a), [1.36, 1.25, -0.05], [0, 0, 0]); return g; },
  seedBox() { const g = new GeoBuilder(); g.box(0.9, 0.5, 0.6, PAL.woodLight, [0, 0, 0]); g.box(0.94, 0.06, 0.64, PAL.wood, [0, 0.5, 0]); for (let i = 0; i < 3; i++) g.cbox(0.18, 0.12, 0.01, H([0xd8b048, 0xe8802a, 0x8ac060][i]), [-0.25 + i * 0.25, 0.3, 0.31]); return g; },
  cropCrate() { const g = new GeoBuilder(); g.box(1.0, 0.55, 0.7, PAL.wood, [0, 0, 0]); for (let i = 0; i < 3; i++) g.box(1.02, 0.05, 0.72, PAL.woodDark, [0, 0.08 + i * 0.2, 0]); for (let i = 0; i < 6; i++) g.sphere(0.12, 5, 3, H([0xe8802a, 0xd83a2a, 0x8ac060][i % 3]), [-0.35 + (i % 3) * 0.35, 0.55, -0.15 + Math.floor(i / 3) * 0.3]); return g; },
  pantry() { const g = new GeoBuilder(); g.box(1.2, 1.8, 0.5, PAL.wood, [0, 0, 0]); g.box(0.02, 1.7, 0.02, PAL.woodDark, [0, 0.05, 0.26]); for (const x of [-0.08, 0.08]) g.box(0.04, 0.12, 0.04, H(0x444444), [x, 0.9, 0.27]); g.box(1.24, 0.06, 0.54, PAL.woodDark, [0, 1.8, 0]); return g; },
  toolRack() { const g = new GeoBuilder(); for (const x of [-0.5, 0.5]) g.box(0.08, 1.4, 0.08, PAL.woodDark, [x, 0, 0]); g.box(1.1, 0.08, 0.1, PAL.wood, [0, 1.2, 0]); g.box(1.1, 0.08, 0.1, PAL.wood, [0, 0.4, 0]); for (let i = 0; i < 3; i++) g.cylinder(0.02, 0.02, 1.1, 4, PAL.woodLight, [-0.3 + i * 0.3, 0.1, 0.08]); return g; },
  storageShed() { const g = new GeoBuilder(); g.box(2.4, 2.0, 2.0, PAL.wood, [0, 0, 0]); for (const s of [-1, 1]) g.box(2.6, 0.06, 1.25, H(0x8a3a2a), [0, 2.3, s * 0.55], [s * 0.5, 0, 0]); g.box(0.9, 1.6, 0.05, PAL.woodDark, [0, 0, 1.01]); g.box(0.08, 0.08, 0.05, H(0x444444), [0.3, 0.8, 1.04]); return g; },
  scarecrow() { const g = new GeoBuilder(); g.cylinder(0.05, 0.05, 1.9, 5, PAL.woodDark, [0, 0, 0]); g.box(1.2, 0.06, 0.06, PAL.woodDark, [0, 1.4, 0]); g.box(0.5, 0.6, 0.2, H(0x6a7a3a), [0, 1.0, 0]); g.sphere(0.16, 6, 4, H(0xd8c890), [0, 1.75, 0]); g.cone(0.3, 0.25, 8, H(0xb89a50), [0, 1.85, 0]); for (const s of [-1, 1]) g.cone(0.05, 0.25, 4, H(0xd8c890), [s * 0.6, 1.38, 0], [0, 0, s * 1.57]); return g; },
  flowerBed() { const g = new GeoBuilder(); g.box(1.0, 0.12, 1.0, SOIL, [0, 0, 0]); for (let i = 0; i < 12; i++) { const x = -0.4 + (i % 4) * 0.27, z = -0.35 + Math.floor(i / 4) * 0.35; g.cylinder(0.01, 0.01, 0.25, 3, H(0x4a9a3a), [x, 0.1, z]); g.sphere(0.05, 5, 3, H([0xe84a6a, 0xf0d040, 0xb070e0, 0xffffff][i % 4]), [x, 0.36, z]); } return g; },
  farmSign() { const g = new GeoBuilder(); for (const x of [-0.45, 0.45]) g.cylinder(0.05, 0.05, 1.3, 5, PAL.woodDark, [x, 0, 0]); g.box(1.2, 0.45, 0.06, PAL.woodLight, [0, 0.85, 0]); g.cbox(0.25, 0.25, 0.01, H(0xd8b048), [-0.35, 1.07, 0.04]); return g; },

  /* ---- items ---- */
  hoeItem() { const g = new GeoBuilder(); g.cylinder(0.03, 0.03, 1.0, 5, PAL.wood, [0, -0.4, 0]); g.box(0.25, 0.05, 0.12, H(0x7c8288), [0.08, 0.58, 0.04], [0.3, 0, 0]); return g; },
  canItem() { const g = new GeoBuilder(); g.cylinder(0.15, 0.14, 0.3, 8, H(0x5a8a9a), [0, 0, 0]); g.cylinder(0.025, 0.02, 0.35, 5, H(0x5a8a9a), [0.12, 0.08, 0], [0, 0, -1.0]); g.box(0.2, 0.03, 0.03, H(0x3a5a6a), [0, 0.36, 0]); return g; },
  shearsItem() { const g = new GeoBuilder(); for (const s of [-1, 1]) { g.box(0.03, 0.32, 0.01, H(0xc0c4c8), [s * 0.02, 0.05, 0], [0, 0, s * 0.15]); g.cylinder(0.05, 0.05, 0.02, 6, H(0x8a3a2a), [s * 0.05, -0.12, 0], [Math.PI / 2, 0, 0]); } return g; },
  cropWasteItem() { const g = new GeoBuilder(); for (let i = 0; i < 6; i++) g.cylinder(0.012, 0.012, 0.35, 3, H(0xa89a50), [0, 0, 0], [Math.cos(i) * 0.5, 0, Math.sin(i) * 0.5]); return g; },
  manureItem() { const g = new GeoBuilder(); g.sphere(0.12, 5, 3, H(0x4a3a24), [0, 0.04, 0], null, null, 0.5); g.sphere(0.08, 5, 3, H(0x5a4428), [0.06, 0.1, 0.02], null, null, 0.6); return g; },
  compostItem() { return sack(0x6a5030, 0x4a3a24); },
  organicItem() { return sack(0x5a7a3a, 0x3a5a2a); },
  advancedItem() { return sack(0x3a6aa0, 0xd8b048); },
  eggItem() { const g = new GeoBuilder(); g.sphere(0.07, 7, 5, H(0xf0e2c8), [0, 0.07, 0], null, [1, 1.25, 1]); return g; },
  milkItem() { const g = new GeoBuilder(); g.cylinder(0.07, 0.07, 0.24, 8, H(0xf4f4f0), [0, 0, 0]); g.cylinder(0.035, 0.07, 0.07, 8, H(0xf4f4f0), [0, 0.24, 0]); g.cylinder(0.035, 0.035, 0.04, 6, H(0x3a6aa0), [0, 0.31, 0]); return g; },
  woolItem() { const g = new GeoBuilder(); g.sphere(0.13, 7, 5, H(0xf2efe6), [0, 0.12, 0]); g.sphere(0.08, 5, 3, H(0xe8e4da), [0.1, 0.16, 0.04]); return g; },
  feedItem() { return sack(0xc8b060, 0x8a6a3a); },
  flourItem() { return sack(0xf0ece0, 0xd8b048); },
  fishRawItem() { const g = new GeoBuilder(); Creature.ell(g, 0.1, 6, 4, H(0x7aa0b8), [0, 0.06, 0], [0.6, 0.5, 1.6]); g.cone(0.06, 0.1, 4, H(0x6a90a8), [0, 0.06, -0.18], [-Math.PI / 2, 0, 0]); return g; },
  fishCookedItem() { const g = new GeoBuilder(); Creature.ell(g, 0.1, 6, 4, H(0xb07a3a), [0, 0.06, 0], [0.6, 0.5, 1.6]); g.cone(0.06, 0.1, 4, H(0x8a5a2a), [0, 0.06, -0.18], [-Math.PI / 2, 0, 0]); return g; },
  crateAnimal() { const g = new GeoBuilder(); g.box(0.6, 0.45, 0.45, PAL.woodLight, [0, 0, 0]); for (let i = 0; i < 4; i++) g.box(0.04, 0.47, 0.47, PAL.woodDark, [-0.25 + i * 0.17, 0, 0]); g.sphere(0.1, 5, 3, H(0xf0ece0), [0, 0.3, 0.2]); return g; },
  wheatItem() { const g = new GeoBuilder(); for (let i = 0; i < 7; i++) g.cylinder(0.01, 0.01, 0.45, 3, H(0xc8a850), [0, 0, 0], [Math.cos(i) * 0.15, 0, Math.sin(i) * 0.15]); g.cylinder(0.04, 0.04, 0.05, 6, H(0xc9b07a), [0, 0.15, 0]); for (let i = 0; i < 7; i++) g.cylinder(0.025, 0.012, 0.12, 4, H(0xd8b048), [Math.cos(i) * 0.065, 0.43, Math.sin(i) * 0.065]); return g; },
  riceItem() { const g = new GeoBuilder(); for (let i = 0; i < 7; i++) g.cylinder(0.01, 0.01, 0.45, 3, H(0xb8b070), [0, 0, 0], [Math.cos(i) * 0.15, 0, Math.sin(i) * 0.15]); for (let i = 0; i < 7; i++) g.sphere(0.03, 4, 2, H(0xe8e0c0), [Math.cos(i) * 0.07, 0.42, Math.sin(i) * 0.07]); return g; },
  carrotItem() { const g = new GeoBuilder(); g.cone(0.06, 0.32, 6, H(0xe8802a), [0, 0.32, 0], [Math.PI, 0, 0]); for (let i = 0; i < 3; i++) g.frond(0.15, 0.05, 0.02, H(0x4a9a3a), [0, 0.32, 0], [0, i * 2.1, 0.3]); return g; },
  potatoItem() { const g = new GeoBuilder(); g.sphere(0.12, 6, 4, H(0xc8a060), [0, 0.08, 0], null, [1.3, 0.8, 1]); return g; },
  tomatoItem() { const g = new GeoBuilder(); g.sphere(0.11, 7, 5, H(0xd83a2a), [0, 0.1, 0], null, null, 0.85); for (let i = 0; i < 5; i++) g.frond(0.06, 0.03, 0.01, H(0x3a8a2a), [0, 0.19, 0], [0, i * 1.25, 1.2]); return g; },
  cabbageItem() { const g = new GeoBuilder(); g.sphere(0.16, 7, 5, H(0x8ac060), [0, 0.14, 0]); for (let i = 0; i < 5; i++) g.frond(0.22, 0.14, 0.04, H(0x6aa048), [0, 0.06, 0], [0, i * 1.25, 1.0]); return g; },
  cornItem() { const g = new GeoBuilder(); g.cylinder(0.06, 0.045, 0.3, 8, H(0xf0d040), [0, 0, 0]); for (const s of [-1, 1]) g.frond(0.3, 0.07, 0.03, H(0x9ac060), [0, 0, 0], [0, s * 0.6, -0.15]); return g; },
  pumpkinItem() { const g = new GeoBuilder(); g.sphere(0.2, 8, 6, H(0xe8801a), [0, 0.14, 0], null, null, 0.72); g.cylinder(0.02, 0.015, 0.08, 4, H(0x5a4a20), [0, 0.28, 0]); return g; },
  watermelonItem() { const g = new GeoBuilder(); g.sphere(0.2, 8, 6, H(0x3a8a3a), [0, 0.16, 0], null, [1.3, 1, 1], 0.85); return g; },
  bakedPotatoItem() { return bowl(0xb88a4a, (g) => g.sphere(0.09, 6, 4, H(0x9a6a3a), [0, 0.14, 0], null, [1.3, 0.7, 1])); },
  grilledCornItem() { const g = new GeoBuilder(); g.cylinder(0.06, 0.045, 0.3, 8, H(0xd8a030), [0, 0, 0]); for (let i = 0; i < 4; i++) g.box(0.13, 0.015, 0.02, H(0x5a3a1a), [0, 0.05 + i * 0.06, 0.055]); return g; },
  grilledVegItem() { return bowl(0x8a6a3a, (g) => { g.sphere(0.06, 5, 3, H(0xd83a2a), [-0.06, 0.13, 0]); g.cone(0.03, 0.12, 5, H(0xe8802a), [0.06, 0.12, 0.02], [0, 0, 1.4]); }); },
  survivalMealItem() { return bowl(0xc8a870, (g) => g.sphere(0.04, 4, 2, H(0xc02848), [0.04, 0.12, 0.02])); },
  soupVegItem() { return bowl(0xc88a3a, (g) => g.sphere(0.03, 4, 2, H(0xe8802a), [0.05, 0.11, 0])); },
  berryMealItem() { return bowl(0xb05878); },
  cornMealItem() { return bowl(0xf0d060); },
  boiledEggItem() { return bowl(0xf0ece0, (g) => { g.sphere(0.06, 6, 4, H(0xf4f0e8), [-0.05, 0.13, 0], null, [1, 1.2, 1]); g.sphere(0.06, 6, 4, H(0xf4f0e8), [0.06, 0.13, 0], null, [1, 1.2, 1]); }); },
  riceBowlItem() { return bowl(0xf4f0e0, (g) => g.sphere(0.12, 6, 4, H(0xf4f0e0), [0, 0.1, 0], null, null, 0.5)); },
  soupPumpkinItem() { return bowl(0xe8801a); },
  saladItem() { return bowl(0x8ac060, (g) => g.sphere(0.04, 4, 2, H(0xd83a2a), [0.05, 0.12, 0])); },
  fruitSaladItem() { return bowl(0xe85a6a, (g) => g.sphere(0.04, 4, 2, H(0x3a8a3a), [0.05, 0.12, 0])); },
  breadItem() { const g = new GeoBuilder(); g.sphere(0.16, 7, 5, H(0xc8883a), [0, 0.08, 0], null, [1.4, 0.7, 0.9]); for (let i = 0; i < 3; i++) g.box(0.02, 0.01, 0.15, H(0xe8c080), [-0.1 + i * 0.1, 0.18, 0], [0, 0.5, 0]); return g; },
  omeletteItem() { return bowl(0xf0d050, (g) => g.sphere(0.03, 4, 2, H(0xd83a2a), [0.05, 0.12, 0])); },
  stewItem() { return bowl(0x7a3a1a, (g) => { g.sphere(0.04, 4, 2, H(0xb07a3a), [-0.04, 0.12, 0]); g.sphere(0.03, 4, 2, H(0xe8802a), [0.05, 0.12, 0.03]); }); },
  friedRiceItem() { return bowl(0xe8c870, (g) => g.sphere(0.03, 4, 2, H(0xe8802a), [0.05, 0.12, 0])); },
  pieItem() { const g = new GeoBuilder(); g.cylinder(0.22, 0.18, 0.08, 12, H(0xc8883a), [0, 0, 0]); g.cylinder(0.2, 0.2, 0.02, 12, H(0xd8701a), [0, 0.08, 0]); return g; },
  burntItem() { return bowl(0x1a1410, (g) => g.sphere(0.07, 5, 3, H(0x2a2018), [0, 0.12, 0], null, null, 0.6)); },
});
// seed packets for every crop
for (const id in CROPS) Models['seed' + id[0].toUpperCase() + id.slice(1)] = () => packet(CROPS[id].color);

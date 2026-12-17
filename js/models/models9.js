/* =========================================================
   Part 9 models: story notes in the world and main-story items.
   ========================================================= */
(() => {
  const GLOW = H(0x6ad8ff), BRASS = H(0xc89a3a);
  Object.assign(Models, {
    // a weathered journal on a small stone with a marker stake (visible from a distance)
    storyNote() {
      const g = new GeoBuilder();
      g.rock(0.32, H(0x7a7468), [0, -0.06, 0], null, [1, 0.5, 1], 7, 0.5);
      g.box(0.34, 0.06, 0.26, H(0x6a3a22), [0, 0.1, 0], [0, 0.3, 0]);
      g.box(0.3, 0.02, 0.22, H(0xe8dcc0), [0, 0.16, 0], [0, 0.3, 0]);
      g.cylinder(0.02, 0.02, 0.9, 5, PAL.woodDark, [0.3, 0, -0.1]);
      g.box(0.2, 0.12, 0.01, H(0xd8c070), [0.4, 0.78, -0.1]);
      return g;
    },
    badgeItem() { const g = new GeoBuilder(); g.cylinder(0.14, 0.14, 0.03, 12, BRASS, [0, 0, 0], [Math.PI / 2, 0, 0]); g.box(0.05, 0.14, 0.02, H(0xf0e0b0), [0, -0.05, 0.02]); g.cone(0.05, 0.05, 6, H(0xf0e0b0), [0, 0.09, 0.02]); return g; },
    shardItem() { const g = new GeoBuilder(); g.cone(0.08, 0.32, 5, GLOW, [0, 0, 0]); g.cone(0.08, 0.14, 5, GLOW, [0, 0, 0], [Math.PI, 0, 0]); g.cone(0.04, 0.16, 4, H(0xb0f0ff), [0.06, 0, 0.02], [0, 0, -0.5]); return g; },
    coreItem() {
      const g = new GeoBuilder();
      for (const y of [0, 0.32]) g.cylinder(0.2, 0.2, 0.04, 10, H(0x6a7078), [0, y, 0]);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; g.cylinder(0.02, 0.02, 0.32, 4, H(0x9aa2aa), [Math.cos(a) * 0.17, 0.02, Math.sin(a) * 0.17]); }
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; g.cone(0.05, 0.22, 5, GLOW, [Math.cos(a) * 0.07, 0.06, Math.sin(a) * 0.07]); }
      g.box(0.1, 0.06, 0.06, H(0x2a2a2a), [0.2, 0.1, 0]);
      return g;
    },
  });
})();

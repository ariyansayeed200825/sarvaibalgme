/* =========================================================
   Part 21 models: combat equipment (held in the right hand
   like tools, the shield rides on the left arm) and the
   small, non-graphic impact puff used for hit feedback.
   Held items hang from the hand with the handle along -y.
   ========================================================= */
(() => {
  Object.assign(Models, {
    trainingClub() {
      const g = new GeoBuilder();
      g.cylinder(0.035, 0.035, 0.32, 8, H(0x6a4424), [0, -0.12, 0]);
      g.cylinder(0.04, 0.07, 0.42, 8, H(0x8a5a30), [0, 0.2, 0]);
      g.cylinder(0.072, 0.072, 0.08, 8, H(0xd8cbb0), [0, 0.5, 0]); // padded end
      g.cylinder(0.045, 0.045, 0.04, 8, H(0x3a2a1a), [0, -0.02, 0]);
      return g;
    },
    bambooStaff() {
      const g = new GeoBuilder();
      for (let i = 0; i < 6; i++) { g.cylinder(0.03, 0.03, 0.3, 7, H(i % 2 ? 0xb8a85a : 0xc8b86a), [0, -0.75 + i * 0.3, 0]); g.cylinder(0.034, 0.034, 0.025, 7, H(0x8a7a3a), [0, -0.75 + i * 0.3, 0]); }
      g.cylinder(0.036, 0.036, 0.14, 7, H(0x6a5a3a), [0, -0.08, 0]); // grip wrap
      return g;
    },
    woodenShield() {
      const g = new GeoBuilder();
      g.cylinder(0.3, 0.3, 0.05, 14, H(0x8a5a30), [0, 0, 0]);
      g.cylinder(0.32, 0.32, 0.03, 14, H(0x553820), [0, -0.005, 0]);
      for (const x of [-0.15, 0, 0.15]) g.box(0.012, 0.056, 0.56, H(0x6a4424), [x, 0.0, 0]);
      g.cylinder(0.07, 0.06, 0.07, 8, H(0x9a9aa0), [0, 0.05, 0]);
      return g;
    },
    handWraps() {
      const g = new GeoBuilder();
      for (const s of [-1, 1]) { g.box(0.14, 0.18, 0.09, H(0xe8e2d2), [s * 0.1, 0, 0]); for (const y of [0.03, 0.08, 0.13]) g.box(0.145, 0.015, 0.095, H(0xc8c0a8), [s * 0.1, y, 0]); }
      return g;
    },
    impactPuff() {
      const g = new GeoBuilder();
      g.sphere ? g.sphere(0.12, 6, 4, [1, 1, 1], [0, 0, 0]) : g.box(0.18, 0.18, 0.18, [1, 1, 1], [0, -0.09, 0]);
      for (const [x, z] of [[0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]]) g.box(0.06, 0.06, 0.06, [1, 1, 1], [x, -0.03, z]);
      return g;
    },
  });
})();

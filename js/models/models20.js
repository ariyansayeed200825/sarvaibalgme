/* =========================================================
   Part 20 models: item icons / ground pickups for the
   weather clothing (worn versions are drawn on the body by
   CharacterModel._garmentBody and the leg / hat code).
   ========================================================= */
(() => {
  const jacket = (col, trim, extra) => {
    const g = new GeoBuilder();
    g.box(0.46, 0.55, 0.18, H(col), [0, -0.05, 0]);
    for (const s of [-1, 1]) g.box(0.15, 0.5, 0.15, H(col), [s * 0.31, -0.02, 0], [0, 0, s * 0.25]);
    g.box(0.03, 0.5, 0.01, H(trim), [0, -0.04, 0.095]);
    g.box(0.36, 0.07, 0.2, H(trim), [0, 0.47, 0]);
    if (extra) extra(g);
    return g;
  };
  const boots = (col, rim, h) => { const g = new GeoBuilder(); for (const s of [-1, 1]) { g.box(0.14, 0.08, 0.26, H(col), [s * 0.1, 0, 0.04]); g.box(0.14, h, 0.15, H(col), [s * 0.1, 0.06, 0]); g.box(0.15, 0.03, 0.16, H(rim), [s * 0.1, 0.06 + h - 0.03, 0]); } return g; };
  Object.assign(Models, {
    jacketRain() { return jacket(0x2f7a5a, 0xe0c040, (g) => g.box(0.26, 0.12, 0.08, H(0x24604a), [0, 0.4, -0.12])); },
    jacketParka() { return jacket(0x8a4a2a, 0x5a3018, (g) => { g.box(0.42, 0.08, 0.26, H(0xe8e0d0), [0, 0.44, 0]); for (const s of [-1, 1]) g.box(0.17, 0.05, 0.17, H(0xe8e0d0), [s * 0.35, -0.25, 0]); }); },
    jacketSurvival() { return jacket(0x4a5a3a, 0x2a2a2a, (g) => { for (const s of [-1, 1]) for (const y of [0.25, 0.0]) g.box(0.12, 0.1, 0.02, H(0x3a4a2a), [s * 0.11, y, 0.1]); }); },
    hatRain() { const g = new GeoBuilder(); g.cylinder(0.34, 0.31, 0.03, 14, H(0xe0b020), [0, 0, 0], [-0.15, 0, 0]); g.cylinder(0.16, 0.13, 0.13, 12, H(0xe0b020), [0, 0.02, 0]); return g; },
    hatFur() { const g = new GeoBuilder(); g.cylinder(0.17, 0.17, 0.17, 12, H(0x6a4a2a), [0, 0.06, 0]); g.cylinder(0.19, 0.19, 0.08, 12, H(0xe8e0d0), [0, 0, 0]); for (const s of [-1, 1]) g.box(0.05, 0.15, 0.14, H(0xe8e0d0), [s * 0.17, -0.12, 0]); return g; },
    glovesMitts() { const g = new GeoBuilder(); for (const s of [-1, 1]) { g.box(0.15, 0.2, 0.09, H(0xc04a3a), [s * 0.11, 0, 0]); g.box(0.06, 0.1, 0.08, H(0xc04a3a), [s * 0.2, 0.03, 0], [0, 0, s * 0.4]); g.box(0.16, 0.05, 0.1, H(0xf0e8e0), [s * 0.11, -0.04, 0]); } return g; },
    pantsSurvival() { const g = new GeoBuilder(); g.box(0.4, 0.12, 0.16, H(0x3a3a30), [0, 0.5, 0]); for (const s of [-1, 1]) { g.box(0.17, 0.52, 0.15, H(0x3a3a30), [s * 0.11, 0, 0]); g.box(0.08, 0.1, 0.04, H(0x2a2a22), [s * 0.17, 0.25, 0.06]); g.box(0.175, 0.04, 0.155, H(0x6a5a3a), [s * 0.11, 0.3, 0]); } return g; },
    shoesRain() { return boots(0x2f5a2a, 0x4a8a3a, 0.3); },
  });
})();

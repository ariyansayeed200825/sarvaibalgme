/* =========================================================
   Part 8 models: clothing, accessories, backpacks, improved
   tools, kits, blueprints, quest items and hidden caches.
   ========================================================= */
(() => {
  const shirt = (col, trim, extra) => { const g = new GeoBuilder(); g.box(0.46, 0.5, 0.16, H(col), [0, 0, 0]); for (const s of [-1, 1]) g.box(0.16, 0.32, 0.14, H(col), [s * 0.31, 0.16, 0], [0, 0, s * 0.5]); g.box(0.48, 0.05, 0.17, H(trim || col), [0, 0.47, 0]); if (extra) extra(g); return g; };
  const pants = (col, extra) => { const g = new GeoBuilder(); g.box(0.4, 0.12, 0.16, H(col), [0, 0.5, 0]); for (const s of [-1, 1]) g.box(0.17, 0.52, 0.15, H(col), [s * 0.11, 0, 0]); if (extra) extra(g); return g; };
  const shoe = (col, high) => { const g = new GeoBuilder(); for (const s of [-1, 1]) { g.box(0.14, high ? 0.22 : 0.08, 0.26, H(col), [s * 0.1, 0, 0]); if (high) g.box(0.15, 0.04, 0.27, H(0x2a2018), [s * 0.1, 0, 0]); } return g; };
  const glove = (col) => { const g = new GeoBuilder(); for (const s of [-1, 1]) { g.box(0.14, 0.18, 0.08, H(col), [s * 0.11, 0, 0]); g.box(0.05, 0.1, 0.07, H(col), [s * 0.11 + s * 0.08, 0.04, 0], [0, 0, s * 0.5]); } return g; };
  const pack = (col, w, h, accent, extra) => { const g = new GeoBuilder(); g.box(w, h, 0.24, H(col), [0, 0, 0]); g.box(w * 0.86, h * 0.3, 0.08, H(accent), [0, h * 0.25, 0.15]); g.box(w + 0.02, 0.08, 0.26, PAL.rope, [0, h - 0.04, 0]); for (const s of [-1, 1]) g.box(0.05, h * 0.8, 0.04, PAL.rope, [s * w * 0.3, 0.05, -0.14]); if (extra) extra(g); return g; };
  const pendant = (bead, charm) => { const g = new GeoBuilder(); for (let i = 0; i < 14; i++) { const a = (i / 13) * Math.PI; g.sphere(0.022, 4, 3, H(bead), [Math.cos(a) * 0.16, -Math.sin(a) * 0.18 + 0.18, 0]); } if (charm) charm(g); return g; };
  const tool = (head) => { const g = new GeoBuilder(); g.cylinder(0.035, 0.03, 0.72, 5, PAL.woodDark, [0, -0.12, 0]); g.cylinder(0.042, 0.042, 0.1, 5, H(0x3a3a3a), [0, 0.42, 0]); head(g); return g; };
  const IRON = H(0x9aa2aa), IRON_D = H(0x6a7078);
  Object.assign(Models, {
    // ---- backpacks ----
    packBasic() { return pack(0xa8955a, 0.34, 0.36, 0x8a7a48); },
    packMedium() { return pack(0x7a5030, 0.42, 0.52, 0x5a3820, (g) => { for (const s of [-1, 1]) g.box(0.1, 0.2, 0.18, H(0x5a3820), [s * 0.26, 0.05, 0]); }); },
    packLarge() { return pack(0x4a6a3a, 0.48, 0.66, 0x34502a, (g) => { g.cylinder(0.08, 0.08, 0.5, 8, H(0x8a3a2a), [-0.25, 0.68, 0], [0, 0, Math.PI / 2]); for (const s of [-1, 1]) g.box(0.1, 0.24, 0.18, H(0x34502a), [s * 0.29, 0.08, 0]); }); },
    packAdvanced() { return pack(0x2a3a4a, 0.5, 0.72, 0xd07a20, (g) => { for (const s of [-1, 1]) g.box(0.04, 0.82, 0.04, IRON, [s * 0.27, -0.02, -0.15]); g.box(0.58, 0.04, 0.04, IRON, [0, 0.76, -0.15]); g.cylinder(0.09, 0.09, 0.54, 8, H(0x3a7aa8), [-0.27, 0.8, 0], [0, 0, Math.PI / 2]); }); },
    // ---- head ----
    hatStraw() { const g = new GeoBuilder(); g.cylinder(0.34, 0.3, 0.03, 14, H(0xd8b56a), [0, 0, 0]); g.cylinder(0.17, 0.15, 0.16, 12, H(0xd1a95c), [0, 0.02, 0]); g.cylinder(0.172, 0.17, 0.04, 12, H(0x8b3a2a), [0, 0.04, 0]); return g; },
    hatWool() { const g = new GeoBuilder(); g.sphere(0.17, 10, 6, H(0x9a3a32), [0, 0, 0], null, null, 0.9); g.cylinder(0.175, 0.175, 0.06, 12, H(0x7a2a24), [0, -0.02, 0]); g.sphere(0.05, 6, 4, H(0xf0e8e0), [0, 0.17, 0]); return g; },
    hatHelmet() { const g = new GeoBuilder(); g.sphere(0.18, 10, 6, H(0xe0b020), [0, 0, 0], null, null, 0.75); g.cylinder(0.22, 0.22, 0.02, 14, H(0xe0b020), [0, 0, 0]); g.cylinder(0.05, 0.05, 0.05, 8, H(0x333333), [0, 0.07, 0.16], [Math.PI / 2, 0, 0]); g.cylinder(0.04, 0.04, 0.01, 8, H(0xfff2a0), [0, 0.07, 0.19], [Math.PI / 2, 0, 0]); return g; },
    // ---- body ----
    shirtTunic() { return shirt(0xb8a66a, 0x8a7a48); },
    shirtVest() { return shirt(0x6a4428, 0x3a2414, (g) => { g.box(0.03, 0.45, 0.01, H(0x2a1a0e), [0, 0.02, 0.085]); for (let i = 0; i < 3; i++) g.box(0.04, 0.03, 0.01, H(0xc0a060), [0.04, 0.1 + i * 0.12, 0.088]); }); },
    shirtSweater() { return shirt(0x9a8a78, 0x6a5a4a, (g) => { for (let i = 0; i < 4; i++) g.box(0.47, 0.02, 0.165, H(0x7a6a58), [0, 0.08 + i * 0.1, 0]); }); },
    shirtPoncho() { const g = new GeoBuilder(); g.cone(0.42, 0.55, 8, H(0xe0b020), [0, 0, 0]); g.cylinder(0.08, 0.1, 0.06, 8, H(0xb08010), [0, 0.5, 0]); return g; },
    shirtArmor() { return shirt(0x5a4030, 0x3a2414, (g) => { for (const [x, y] of [[-0.11, 0.3], [0.11, 0.3], [-0.11, 0.08], [0.11, 0.08]]) g.box(0.2, 0.2, 0.03, IRON, [x, y, 0.09]); for (const s of [-1, 1]) g.box(0.18, 0.08, 0.18, IRON_D, [s * 0.3, 0.42, 0]); }); },
    // ---- hands / legs / feet ----
    glovesWork() { return glove(0xb08850); },
    glovesLeather() { return glove(0x5a3a20); },
    pantsCargo() { return pants(0x6b6a45, (g) => { for (const s of [-1, 1]) g.box(0.08, 0.12, 0.04, H(0x5a5938), [s * 0.17, 0.22, 0.06]); }); },
    pantsLeather() { return pants(0x4a3020); },
    pantsWool() { return pants(0x5a5a6a); },
    shoesSandals() { const g = new GeoBuilder(); for (const s of [-1, 1]) { g.box(0.13, 0.03, 0.26, H(0x8a6a40), [s * 0.1, 0, 0]); g.box(0.13, 0.03, 0.03, H(0x5a3a20), [s * 0.1, 0.04, 0.05]); } return g; },
    shoesBoots() { return shoe(0x4a3a2a, true); },
    shoesSnow() { return shoe(0xe2dcd0, true); },
    // ---- accessories ----
    neckShell() { return pendant(0xf0e0c8, (g) => g.cone(0.05, 0.09, 6, H(0xf4c8a8), [0, -0.02, 0], [Math.PI, 0, 0])); },
    neckTooth() { return pendant(0x5a3a20, (g) => g.cone(0.045, 0.14, 4, H(0xf4f4ea), [0, -0.02, 0], [Math.PI, 0, 0])); },
    goggles() { const g = new GeoBuilder(); g.box(0.36, 0.04, 0.02, H(0x222222), [0, 0, 0]); for (const s of [-1, 1]) { g.cylinder(0.07, 0.07, 0.04, 10, H(0x333333), [s * 0.09, 0, 0.02], [Math.PI / 2, 0, 0]); g.cylinder(0.055, 0.055, 0.01, 10, H(0x3a6a8a), [s * 0.09, 0, 0.045], [Math.PI / 2, 0, 0]); } return g; },
    charmLucky() { return pendant(0x8a6a40, (g) => { for (let i = 0; i < 4; i++) g.sphere(0.045, 6, 4, H(0x4ac84a), [Math.cos(i * 1.57) * 0.045, -0.04 + Math.sin(i * 1.57) * 0.045, 0], null, [1, 1, 0.4]); }); },
    idolGold() { const g = new GeoBuilder(); g.box(0.14, 0.2, 0.1, H(0xe8c040), [0, 0, 0]); g.sphere(0.08, 8, 6, H(0xe8c040), [0, 0.26, 0]); g.box(0.2, 0.05, 0.12, H(0xc8a030), [0, 0, 0]); for (const s of [-1, 1]) g.sphere(0.018, 4, 3, H(0x3ac8e8), [s * 0.03, 0.28, 0.07]); return g; },
    compassLegend() { const g = new GeoBuilder(); g.cylinder(0.16, 0.16, 0.05, 16, H(0xc89a30), [0, 0, 0], [Math.PI / 2, 0, 0]); g.cylinder(0.13, 0.13, 0.01, 16, H(0xf4ecd0), [0, 0, 0.03], [Math.PI / 2, 0, 0]); g.cone(0.025, 0.12, 4, H(0xd02a2a), [0, 0.02, 0.04], [0, 0, 0]); g.cone(0.025, 0.12, 4, H(0x2a2a2a), [0, -0.02, 0.04], [Math.PI, 0, 0]); g.cylinder(0.03, 0.03, 0.05, 8, H(0xc89a30), [0, 0.18, 0]); return g; },
    // ---- improved tools ----
    ironAxe() { return tool((g) => { g.box(0.3, 0.18, 0.04, IRON, [0.13, 0.42, 0], [0, 0, 0.1]); g.box(0.04, 0.2, 0.05, IRON_D, [0.27, 0.42, 0]); }); },
    ironPickaxe() { return tool((g) => { g.cone(0.045, 0.34, 4, IRON, [0, 0.52, 0], [0, 0, -Math.PI / 2]); g.cone(0.045, 0.34, 4, IRON, [0, 0.52, 0], [0, 0, Math.PI / 2]); }); },
    ironHammer() { return tool((g) => { g.box(0.28, 0.12, 0.12, IRON, [0, 0.52, 0]); g.box(0.04, 0.13, 0.13, IRON_D, [0.15, 0.52, 0]); }); },
    machete() { const g = new GeoBuilder(); g.cylinder(0.03, 0.03, 0.2, 5, PAL.woodDark, [0, -0.1, 0]); g.box(0.08, 0.48, 0.015, IRON, [0.01, 0.1, 0], [0, 0, 0.04]); g.box(0.12, 0.03, 0.03, IRON_D, [0, 0.1, 0]); return g; },
    ironHoe() { return tool((g) => g.box(0.24, 0.05, 0.14, IRON, [0.08, 0.5, 0.05], [0.3, 0, 0])); },
    canLarge() { const g = new GeoBuilder(); g.cylinder(0.19, 0.18, 0.36, 10, H(0x3a7a9a), [0, 0, 0]); g.cylinder(0.03, 0.025, 0.42, 5, H(0x3a7a9a), [0.15, 0.1, 0], [0, 0, -1.0]); g.box(0.26, 0.03, 0.03, H(0x2a5a6a), [0, 0.42, 0]); g.cylinder(0.191, 0.191, 0.03, 10, H(0xd8b048), [0, 0.2, 0]); return g; },
    repairKit() { const g = new GeoBuilder(); g.box(0.42, 0.18, 0.26, H(0xc03a2a), [0, 0, 0]); g.box(0.2, 0.04, 0.04, H(0x333333), [0, 0.2, 0]); g.box(0.12, 0.12, 0.01, H(0xf0f0f0), [0, 0.09, 0.131]); return g; },
    upgradeKit() { const g = new GeoBuilder(); g.box(0.44, 0.08, 0.3, PAL.woodLight, [0, 0, 0]); for (let i = 0; i < 4; i++) g.box(0.4, 0.04, 0.06, PAL.wood, [0, 0.08 + i * 0.04, -0.1 + i * 0.07]); g.box(0.1, 0.1, 0.1, IRON, [0.15, 0.08, 0.08]); return g; },
    blueprintItem() { const g = new GeoBuilder(); g.cylinder(0.06, 0.06, 0.4, 10, H(0x3a6ab0), [0, 0, 0], [0, 0, Math.PI / 2]); g.box(0.34, 0.01, 0.24, H(0x4a7ac0), [0, 0.04, 0.12]); g.box(0.24, 0.012, 0.01, H(0xe0f0ff), [0, 0.05, 0.12]); return g; },
    // ---- quest items ----
    locketItem() { return pendant(0xc0c4c8, (g) => { g.cylinder(0.07, 0.07, 0.03, 12, H(0xd8dce0), [0, -0.04, 0], [Math.PI / 2, 0, 0]); }); },
    letterItem() { const g = new GeoBuilder(); g.box(0.36, 0.02, 0.24, H(0xf0e6cc), [0, 0, 0]); g.cylinder(0.035, 0.035, 0.02, 10, H(0xb02a2a), [0, 0.02, 0]); return g; },
    logbookItem() { const g = new GeoBuilder(); g.box(0.3, 0.06, 0.38, H(0x5a3a20), [0, 0, 0]); g.box(0.28, 0.05, 0.36, H(0xe8dcc0), [0.01, 0.005, 0]); return g; },
    // ---- hidden caches (world discoveries) ----
    cache() { const g = new GeoBuilder(); g.sphere(0.5, 8, 4, H(0x8a7a5a), [0, -0.12, 0], null, [1, 0.5, 1], 0.5); for (let i = 0; i < 5; i++) g.rock(0.12, PAL.stone, [Math.cos(i * 1.3) * 0.45, 0, Math.sin(i * 1.3) * 0.45], null, null, i + 2); g.box(0.04, 0.6, 0.04, PAL.woodDark, [0.1, 0, 0], [0.3, 0, 0.2]); g.box(0.2, 0.14, 0.02, H(0xb02a2a), [0.18, 0.5, 0.08], [0.3, 0, 0.2]); return g; },
    cacheOpen() { const g = new GeoBuilder(); g.sphere(0.5, 8, 4, H(0x5a4a32), [0, -0.12, 0], null, [1, 0.4, 1], 0.5); g.box(0.5, 0.3, 0.35, PAL.woodDark, [0, -0.1, 0]); g.box(0.5, 0.04, 0.35, PAL.wood, [0, 0.25, -0.2], [-1.1, 0, 0]); return g; },
  });
})();

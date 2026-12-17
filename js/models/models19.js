/* =========================================================
   Part 19 models: NPC village — an open-front cabin (homes
   for camp NPCs; the furniture inside uses the existing bed,
   table, chair, chest, shelf and rug models), a market stall
   awning, and a fishing rod for fisher NPCs.
   Cabin local space: 5 m wide (x), 4.4 m deep (z), open at +z.
   ========================================================= */
Object.assign(Models, {
  npcCabin(variant = 0) {
    const g = new GeoBuilder();
    g.jitter = 0.03;
    const walls = [[H(0x8a6a48), H(0x7a5c3e)], [H(0x9a7a56), H(0x86684a)], [H(0x6e5a44), H(0x5e4c3a)]][variant % 3];
    const trim = PAL.woodDark, roof = [H(0x6a4a34), H(0x5a6a4a), H(0x7a4038)][variant % 3];
    g.box(5.2, 0.6, 4.6, PAL.woodDark, [0, -0.5, 0]); // floor (reaches into the ground on slopes)
    for (let i = 0; i < 9; i++) g.box(0.56, 0.02, 4.4, i % 2 ? PAL.wood : PAL.woodLight, [-2.24 + i * 0.56, 0.1, 0]);
    // back wall and side walls made of horizontal logs
    for (let r = 0; r < 9; r++) {
      const y = 0.1 + r * 0.28, c = walls[r % 2];
      g.box(5.2, 0.27, 0.18, c, [0, y, -2.2]);
      g.box(0.18, 0.27, 4.4, c, [-2.5, y, 0]);
      g.box(0.18, 0.27, 4.4, c, [2.5, y, 0]);
    }
    // front: corner posts, short wall stubs and a lintel — wide open doorway
    for (const sx of [-1, 1]) { g.box(0.22, 2.6, 0.22, trim, [sx * 2.5, 0.1, 2.2]); for (let r = 0; r < 9; r++) g.box(0.8, 0.27, 0.16, walls[r % 2], [sx * 2.0, 0.1 + r * 0.28, 2.2]); }
    g.box(5.2, 0.3, 0.2, trim, [0, 2.45, 2.2]);
    // window cut-outs suggested with dark frames on the side walls
    for (const sx of [-1, 1]) { g.box(0.05, 0.7, 1.0, H(0x2a2a2a), [sx * 2.6, 1.2, -0.4]); g.box(0.06, 0.08, 1.1, trim, [sx * 2.61, 1.9, -0.4]); g.box(0.06, 0.08, 1.1, trim, [sx * 2.61, 1.16, -0.4]); }
    // gabled roof
    // two panels from the eaves (y 2.55 at x ±2.75) up to the ridge (y 3.45)
    const pitch = Math.atan2(0.9, 2.75);
    g.box(3.1, 0.12, 5.4, roof, [-1.38, 2.94, 0], [0, 0, -pitch]);
    g.box(3.1, 0.12, 5.4, roof, [1.38, 2.94, 0], [0, 0, pitch]);
    g.box(0.24, 0.18, 5.5, trim, [0, 3.4, 0]);
    // gable ends
    for (const z of [-2.2, 2.2]) for (let k = 0; k < 4; k++) g.box(4.6 - k * 1.15, 0.22, 0.14, walls[k % 2], [0, 2.62 + k * 0.22, z]);
    // lantern hook by the door
    g.box(0.06, 0.4, 0.06, H(0x333333), [1.6, 2.1, 2.35]);
    g.box(0.2, 0.26, 0.2, H(0xffd27a), [1.6, 1.82, 2.35]);
    return g;
  },
  marketAwning() {
    const g = new GeoBuilder();
    for (const [x, z] of [[-1.3, -0.8], [1.3, -0.8], [-1.3, 0.8], [1.3, 0.8]]) g.box(0.1, 2.3, 0.1, PAL.woodDark, [x, 0, z]);
    for (let i = 0; i < 6; i++) g.box(0.46, 0.06, 2.0, i % 2 ? H(0xd84a3a) : H(0xf0e6d0), [-1.15 + i * 0.46, 2.3, 0], [0.12, 0, 0]);
    g.box(2.8, 0.12, 0.3, PAL.wood, [0, 0.85, 0.9]);
    return g;
  },
  fishingRod() {
    const g = new GeoBuilder();
    g.cylinder(0.018, 0.008, 1.9, 5, PAL.woodDark, [0, 0, 0]);
    g.cylinder(0.03, 0.03, 0.08, 6, H(0x333333), [0, 0.25, 0.03]);
    return g;
  },
});

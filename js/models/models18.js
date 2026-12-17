/* =========================================================
   Part 18 models: the capture point beacon of territory events
   (a banner pole on a stone ring; tinted green/red at runtime
   by who holds it).
   ========================================================= */
Object.assign(Models, {
  capturePoint() {
    const g = new GeoBuilder();
    g.jitter = 0.04;
    const stone = [H(0x8a8580), H(0x77726c)];
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.box(0.7, 0.28, 0.45, stone[i % 2], [Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2], [0, -a, 0]); }
    g.box(1.1, 0.35, 1.1, H(0x5a5550), [0, 0, 0]);
    g.box(0.16, 6.2, 0.16, PAL.woodDark, [0, 0.3, 0]);
    g.box(1.6, 0.9, 0.06, H(0xe0b44a), [0.85, 5.3, 0]);
    g.box(0.5, 0.5, 0.08, H(0x8a1c1c), [0.85, 5.3, 0.02]);
    g.box(0.3, 0.3, 0.3, H(0xffe08a), [0, 6.55, 0]);
    return g;
  },
});

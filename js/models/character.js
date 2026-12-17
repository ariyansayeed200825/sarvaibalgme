/* =========================================================
   Procedural humanoid with hierarchical joints and
   procedural animation: idle, walk, run, jump, wave,
   crouch, gather (swing) and build (hammer).
   Part 19 (NPCs only): sit, eat, sleep, talk, fish, stir,
   water, alert, cower and carrying while walking.
   Part 20: face rig (eyes, lids, brows, mouth) with expressions
   and blinking, fingers that grip held items, worn garments
   drawn as real pieces, everyday actions (chop, mine, hoe,
   pick, plant, scoop, drink, eat, craft, door, use), gait
   variants (sprint, climb, wade, tired), status poses and
   distance LOD.
   Part 14: cosmetics (look.c — hats, hair, face, glasses,
   shirt patterns, jackets, shorts, boots, gloves, back items,
   hair colour), idle styles and emote animations.
   ========================================================= */
const CHARACTERS = [
  { id: 'kai', name: 'Kai', title: 'The Navigator', bio: 'Ex-sailor. Reads the sea and the sky better than any map.', skin: 0x8d5a3b, hair: 0x1b1410, hairStyle: 'short', build: 1.0, female: false,
    perk: '+10% stamina', outfits: [
      { name: 'Deckhand', shirt: 0xa4262c, pants: 0x2f3440, shoes: 0x3a2a1e, accent: 0x20242b },
      { name: 'Castaway', shirt: 0xd9c9a3, pants: 0x5b4a35, shoes: 0x2a1d14, accent: 0x7b5a3a },
      { name: 'Storm Gear', shirt: 0x2d5f7a, pants: 0x1e252e, shoes: 0x111111, accent: 0xe0a030, shop: true },
    ] },
  { id: 'maya', name: 'Maya', title: 'The Botanist', bio: 'Field researcher. Knows which plants heal and which ones kill.', skin: 0xc68e64, hair: 0x3b2112, hairStyle: 'ponytail', build: 0.94, female: true,
    perk: 'Hunger drains 10% slower', outfits: [
      { name: 'Field Kit', shirt: 0x5f7d3a, pants: 0x6b5a40, shoes: 0x3a2a1e, accent: 0x2e3d1e },
      { name: 'Sunburnt', shirt: 0xe8e1d0, pants: 0x3c5a75, shoes: 0x55432f, accent: 0xc84b31 },
      { name: 'Jungle Ops', shirt: 0x2f4a2a, pants: 0x262a1f, shoes: 0x141414, accent: 0x9ccf3a, shop: true },
    ] },
  { id: 'rafi', name: 'Rafi', title: 'The Engineer', bio: 'Mechanic who can turn scrap and string into something useful.', skin: 0x6b4128, hair: 0x0e0b09, hairStyle: 'locs', build: 1.06, female: false,
    perk: 'Buildings cost 10% less', outfits: [
      { name: 'Workshop', shirt: 0x34495e, pants: 0x22303c, shoes: 0x2b2b2b, accent: 0xf39c12 },
      { name: 'Scavenger', shirt: 0x8e6d45, pants: 0x3d3a33, shoes: 0x1e1a15, accent: 0x6d8b74 },
      { name: 'Blaze', shirt: 0xc0392b, pants: 0x1a1a1a, shoes: 0x0a0a0a, accent: 0xffc300, shop: true },
    ] },
  { id: 'zara', name: 'Zara', title: 'The Hunter', bio: 'Tracker and climber. Moves fast and quietly through any terrain.', skin: 0xe0b08a, hair: 0x6e2b17, hairStyle: 'bob', build: 0.96, female: true,
    perk: '+8% move speed', outfits: [
      { name: 'Tracker', shirt: 0x7a5230, pants: 0x3d4a3a, shoes: 0x2a1d14, accent: 0x9b8b6e },
      { name: 'Coastline', shirt: 0x1f7a8c, pants: 0xd8cfb8, shoes: 0x5a4632, accent: 0xffffff },
      { name: 'Night Raid', shirt: 0x22252b, pants: 0x15171b, shoes: 0x0b0b0b, accent: 0x7d3cff, shop: true },
    ] },
];

const ACCESSORIES = [
  { id: 'none', name: 'None' },
  { id: 'bandana', name: 'Bandana' },
  { id: 'backpack', name: 'Backpack' },
  { id: 'straw', name: 'Straw Hat' },
  { id: 'cap', name: 'Cap', shop: true },
  { id: 'goggles', name: 'Goggles', shop: true },
];

class CharacterModel {
  constructor(gl, charId = 'kai', outfitIdx = 0, accessory = 'none', look = null) {
    this.gl = gl;
    this.root = new Node(null, { name: 'character' });
    this.anim = 'idle';
    this.phase = 0;
    this.blend = {};
    this.time = 0;
    this.heldNode = null;
    this.lod = 0;
    this.build(charId, outfitIdx, accessory, look);
  }
  _mesh(fn) {
    const g = new GeoBuilder();
    fn(g);
    const m = new Mesh(this.gl, g);
    this._meshes.push(m);
    return m;
  }
  dispose() {
    if (this._meshes) for (const m of this._meshes) m.dispose();
    this._meshes = [];
  }
  /* look (Part 8): worn clothing overrides — { shirt, trim, pants, shoes, gloves, hat, col, neck, goggles, pack } */
  build(charId, outfitIdx, accessory, look) {
    this.dispose();
    this.root.children = [];
    const def = CHARACTERS.find((c) => c.id === charId) || CHARACTERS[0];
    const out = def.outfits[outfitIdx] || def.outfits[0];
    look = look || {};
    this.def = def; this.outfitIdx = outfitIdx; this.accessory = accessory; this.look = look;
    const C = MathU.hex;
    // a worn hat or backpack replaces the cosmetic accessory of the same kind
    if (look.hat && ['straw', 'cap', 'bandana', 'goggles'].includes(accessory)) accessory = 'none';
    if (look.goggles && accessory === 'goggles') accessory = 'none';
    if (look.pack && accessory === 'backpack') accessory = 'none';
    // Part 14: equipped cosmetics are shown over worn clothing and the base outfit (appearance only)
    const c = look.c || {};
    this.cos = c;
    if ((c.hat || c.jacketStyle === 'hood') && ['straw', 'cap', 'bandana'].includes(accessory)) accessory = 'none';
    if (c.glasses && accessory === 'goggles') accessory = 'none';
    if (c.back && accessory === 'backpack') accessory = 'none';
    const wornHat = c.hat || c.jacketStyle === 'hood' ? null : look.hat, wornGoggles = c.glasses ? null : look.goggles, wornPack = c.back ? null : look.pack;
    const app = look.app || {};
    this.app = app;
    const skin = C(look.skin ?? def.skin), hair = C(c.hairCol ?? look.hairCol ?? app.hairCol ?? def.hair), shirt = C(c.shirt ?? look.shirt ?? out.shirt), pants = C(c.pants ?? look.pants ?? out.pants), shoes = C(c.shoes ?? look.shoes ?? out.shoes), accent = C(c.trim ?? look.trim ?? out.accent);
    const glove = (c.gloves ?? look.gloves) != null ? C(c.gloves ?? look.gloves) : skin;
    const gloved = (c.gloves ?? look.gloves) != null;
    const jacket = c.jacket != null ? C(c.jacket) : null, jstyle = c.jacketStyle || 'open';
    let sleeve = jacket && jstyle !== 'vest' ? jacket : shirt;
    // Part 20: the survivor's own appearance choices (natural hair, eyes, brows, stubble) sit under cosmetics
    const hairStyle = c.hair || app.hair || def.hairStyle;
    this.hairStyle = hairStyle;
    // Part 20: worn garments drawn as their own pieces (hidden under a cosmetic jacket so nothing clips)
    const gBody = jacket ? null : look.body, gCol = look.bodyCol != null ? C(look.bodyCol) : look.body ? shirt : null, gTrim = look.bodyTrim != null ? C(look.bodyTrim) : accent;
    const gLong = gBody === 'sweater' || gBody === 'raincoat' || gBody === 'parka' || gBody === 'survival';
    if (gLong) sleeve = gCol;
    this.garments = { body: gBody || null, legs: look.legs || null, feet: look.feet || null, hands: look.hands || null };
    const b = def.build, fem = def.female;
    const sw = fem ? 0.9 : 1; // shoulder width
    const J = (parent, pos, mesh) => { const n = new Node(mesh, { pos }); parent.add(n); return n; };

    this.scaleNode = J(this.root, [0, 0, 0], null);
    this.scaleNode.scale = b;
    this.hips = J(this.scaleNode, [0, 0.98, 0], this._mesh((g) => {
      g.cbox(0.34 * sw + 0.02, 0.18, 0.2, pants, [0, 0, 0]);
      g.cbox(0.36 * sw + 0.02, 0.05, 0.22, accent, [0, 0.08, 0]); // belt
      if (jacket && jstyle === 'coat') { g.box(0.4 * sw, 0.22, 0.025, jacket, [0, -0.27, -0.115]); for (const sx of [-1, 1]) g.box(0.16 * sw, 0.22, 0.025, jacket, [sx * 0.11 * sw, -0.27, 0.112]); } // coat tails
    }));
    this.spine = J(this.hips, [0, 0.08, 0], this._mesh((g) => {
      g.box(0.36 * sw, 0.3, 0.21, shirt, [0, 0, 0]);
      g.box(0.42 * sw, 0.2, 0.23, shirt, [0, 0.28, 0]);
      if (fem) g.box(0.3, 0.1, 0.06, shirt, [0, 0.3, 0.11]);
      g.box(0.12, 0.08, 0.12, skin, [0, 0.47, 0]); // neck
      g.box(0.44 * sw, 0.03, 0.235, accent, [0, 0.45, 0]); // collar trim
      // Part 14: shirt patterns
      if (c.pat) {
        const pc = C(c.pcol ?? c.trim ?? 0x333333), fz = (y) => (y > 0.27 ? 0.119 : 0.108), bz = (y) => -fz(y);
        if (c.pat === 'stripes') for (const y of [0.04, 0.12, 0.2, 0.31, 0.39]) { const w = (y > 0.27 ? 0.42 : 0.36) * sw + 0.005; g.box(w, 0.03, 0.005, pc, [0, y, fz(y)]); g.box(w, 0.03, 0.005, pc, [0, y, bz(y)]); }
        if (c.pat === 'floral') for (const [x, y] of [[-0.1, 0.03], [0.08, 0.11], [-0.04, 0.19], [0.11, 0.33], [-0.12, 0.38], [0.02, 0.05]]) { g.box(0.05, 0.05, 0.005, pc, [x * sw, y, fz(y)]); g.box(0.05, 0.05, 0.005, pc, [-x * sw, y + 0.03, bz(y + 0.03)]); }
        if (c.pat === 'check') for (let i = -1; i <= 1; i++) { g.box(0.025, 0.27, 0.005, pc, [i * 0.11 * sw, 0.0, fz(0)]); g.box(0.025, 0.2, 0.005, pc, [i * 0.11 * sw, 0.28, fz(0.3)]); const y = 0.06 + (i + 1) * 0.13; g.box((y > 0.27 ? 0.42 : 0.36) * sw + 0.005, 0.025, 0.005, pc, [0, y, fz(y)]); g.box(0.025, 0.27, 0.005, pc, [i * 0.11 * sw, 0.0, bz(0)]); }
        if (c.pat === 'pockets') for (const sx of [-1, 1]) { g.box(0.09, 0.08, 0.008, pc, [sx * 0.09 * sw, 0.31, fz(0.31)]); g.box(0.09, 0.015, 0.012, accent, [sx * 0.09 * sw, 0.38, fz(0.38)]); }
        if (c.pat === 'buttons') for (const y of [0.05, 0.15, 0.3, 0.4]) { g.box(0.03, 0.03, 0.008, pc, [-0.04, y, fz(y)]); g.box(0.03, 0.03, 0.008, pc, [0.04, y, fz(y)]); }
        if (c.pat === 'torn') for (let i = 0; i < 5; i++) g.box(0.065, 0.03 + (i % 2) * 0.03, 0.215, pc, [(-0.14 + i * 0.07) * sw, 0.0, 0]);
      }
      if (jacket) {
        if (jstyle === 'vest') { for (const sx of [-1, 1]) g.box(0.15 * sw, 0.44, 0.245, jacket, [sx * 0.11 * sw, 0.02, 0]); g.box(0.4 * sw, 0.44, 0.03, jacket, [0, 0.02, -0.112]); for (const sx of [-1, 1]) g.box(0.06, 0.06, 0.01, C(0x2a2a2a), [sx * 0.11 * sw, 0.2, 0.125]); }
        else {
          g.box(0.38 * sw, 0.31, 0.225, jacket, [0, 0.005, -0.004]); g.box(0.44 * sw, 0.21, 0.245, jacket, [0, 0.28, -0.004]);
          if (jstyle === 'open' || jstyle === 'hood') g.box(0.09, 0.47, 0.01, shirt, [0, 0.0, 0.124]); // open front shows the shirt
          else for (const y of [0.06, 0.18, 0.3, 0.4]) g.box(0.03, 0.03, 0.01, C(0x2a2a2a), [0.03, y, 0.124]);
          g.box(0.46 * sw, 0.05, 0.255, jacket.map((v) => v * 0.85), [0, 0.4, 0]); // collar
        }
      }
      if (gBody) this._garmentBody(g, gBody, gCol || shirt, gTrim, sw, fem, wornPack);
      if (c.back) this._backItem(g, c.back, C(c.backCol ?? 0x8a7a5a));
      if (accessory === 'backpack') {
        g.box(0.34, 0.4, 0.16, C(0x5b4126), [0, 0.06, -0.18]);
        g.box(0.3, 0.12, 0.05, C(0x3e2c1a), [0, 0.12, -0.27]);
        g.box(0.36, 0.08, 0.14, C(0x7a6a4a), [0, 0.47, -0.17]); // bedroll
      }
      if (wornPack) {
        // worn backpack: size and colour by tier
        const t = wornPack, col = C([0, 0xa8955a, 0x8a7a4a, 0x7a5030, 0x4a6a3a, 0x2a3a4a][t] || 0x8a7a4a);
        const w = 0.28 + t * 0.03, h = 0.3 + t * 0.06, d = 0.12 + t * 0.02;
        g.box(w, h, d, col, [0, 0.42 - h, -0.11 - d / 2]);
        g.box(w * 0.85, h * 0.3, 0.05, col.map((v) => v * 0.8), [0, 0.42 - h * 0.6, -0.13 - d]);
        if (t >= 4) g.box(w + 0.04, 0.09, 0.12, C(t === 5 ? 0x3a7aa8 : 0x8a3a2a), [0, 0.44, -0.16]);
        if (t === 5) for (const s of [-1, 1]) g.box(0.03, h + 0.1, 0.03, C(0x9aa2aa), [s * w / 2, 0.42 - h - 0.05, -0.12 - d]);
        for (const s of [-1, 1]) g.box(0.04, 0.36, 0.02, C(0x3e2c1a), [s * 0.1, 0.08, 0.11]); // straps
      }
      if (look.neck != null) { for (let i = 0; i < 7; i++) g.box(0.03, 0.03, 0.03, C(0x5a3a20), [-0.09 + i * 0.03, 0.42 - Math.sin((i / 6) * Math.PI) * 0.08, 0.115]); g.box(0.05, 0.06, 0.03, C(look.neck), [0, 0.31, 0.12]); }
    }));
    this.head = J(this.spine, [0, 0.55, 0], this._mesh((g) => {
      g.box(0.24, 0.27, 0.25, skin, [0, 0, 0]);
      // Part 20: eyes with whites and coloured irises; brows, lids and mouth are separate nodes (expressions)
      const iris = app.eyes != null ? C(app.eyes) : [0.08, 0.06, 0.05];
      for (const sx of [-1, 1]) {
        g.box(0.058, 0.042, 0.012, [0.93, 0.92, 0.88], [sx * 0.055, 0.15, 0.122]);
        g.box(0.032, 0.04, 0.012, iris, [sx * 0.052, 0.149, 0.126]);
        g.box(0.014, 0.018, 0.006, [0.03, 0.02, 0.02], [sx * 0.052, 0.161, 0.1325]); // pupil
        g.box(0.03, 0.06, 0.05, skin.map((v) => v * 0.93), [sx * 0.128, 0.1, 0.0]); // ears
      }
      g.box(0.04, 0.06, 0.04, skin.map((v) => v * 0.9), [0, 0.08, 0.135]); // nose
      g.box(0.05, 0.015, 0.02, skin.map((v) => v * 0.82), [0, 0.055, 0.131]); // nostrils shade
      if (app.facial === 'stubble') { const sb = skin.map((v, i) => v * 0.68 + hair[i] * 0.22); g.box(0.2, 0.038, 0.006, sb, [0, 0.0, 0.1255]); for (const sx of [-1, 1]) g.box(0.006, 0.12, 0.16, sb, [sx * 0.1215, 0.0, 0.04]); g.box(0.1, 0.016, 0.006, sb, [0, 0.061, 0.1255]); }
      // hair
      if (hairStyle === 'short') { g.box(0.26, 0.08, 0.27, hair, [0, 0.24, -0.005]); g.box(0.26, 0.14, 0.05, hair, [0, 0.13, -0.12]); }
      if (hairStyle === 'ponytail') { g.box(0.27, 0.09, 0.27, hair, [0, 0.24, 0]); g.box(0.27, 0.2, 0.06, hair, [0, 0.08, -0.12]); g.box(0.09, 0.26, 0.08, hair, [0, -0.06, -0.18], [0.25, 0, 0]); }
      if (hairStyle === 'bob') { g.box(0.28, 0.1, 0.28, hair, [0, 0.23, 0]); g.box(0.29, 0.22, 0.08, hair, [0, 0.03, -0.11]); g.box(0.04, 0.2, 0.2, hair, [-0.14, 0.05, -0.01]); g.box(0.04, 0.2, 0.2, hair, [0.14, 0.05, -0.01]); }
      if (hairStyle === 'locs') {
        g.box(0.27, 0.08, 0.27, hair, [0, 0.24, 0]);
        for (let i = 0; i < 9; i++) { const a = -1.1 + (i / 8) * 2.2 + Math.PI; g.box(0.05, 0.3, 0.05, hair, [Math.sin(a) * 0.13, -0.02, Math.cos(a) * 0.13], [0.15 * Math.cos(a), 0, 0]); }
      }
      if (accessory === 'straw') { g.cylinder(0.3, 0.27, 0.03, 12, C(0xd8b56a), [0, 0.26, 0]); g.cylinder(0.15, 0.13, 0.12, 10, C(0xd1a95c), [0, 0.28, 0]); g.cylinder(0.153, 0.152, 0.03, 10, C(0x8b3a2a), [0, 0.29, 0]); }
      if (accessory === 'cap') { g.box(0.27, 0.1, 0.27, accent, [0, 0.25, 0]); g.box(0.22, 0.02, 0.14, accent, [0, 0.26, 0.18]); }
      if (accessory === 'bandana') { g.box(0.265, 0.06, 0.265, C(0xb02a2a), [0, 0.2, 0]); g.box(0.04, 0.12, 0.04, C(0xb02a2a), [0.03, 0.12, -0.15], [0.4, 0, 0.2]); }
      this._hairStyle(g, hairStyle, hair);
      if (c.hat) this._hat(g, c.hat, C(c.hatCol ?? 0x7a5230), hair);
      if (jacket && jstyle === 'hood') { g.box(0.31, 0.06, 0.3, jacket, [0, 0.27, -0.01]); g.box(0.31, 0.33, 0.06, jacket, [0, -0.02, -0.15]); for (const sx of [-1, 1]) g.box(0.03, 0.33, 0.28, jacket, [sx * 0.155, -0.02, -0.01]); }
      if (c.face) this._face(g, c.face, C(c.faceCol ?? 0xd02a2a), hair, skin);
      if (c.glasses) this._glasses(g, c.glasses, C(c.glassesCol ?? 0x222222));
      if (wornHat === 'straw') { g.cylinder(0.3, 0.27, 0.03, 12, C(0xd8b56a), [0, 0.26, 0]); g.cylinder(0.15, 0.13, 0.12, 10, C(0xd1a95c), [0, 0.28, 0]); g.cylinder(0.153, 0.152, 0.03, 10, C(0x8b3a2a), [0, 0.29, 0]); }
      if (wornHat === 'beanie') { g.box(0.275, 0.14, 0.275, C(look.col || 0x9a3a32), [0, 0.22, 0]); g.box(0.28, 0.04, 0.28, C(0x7a2a24), [0, 0.2, 0]); g.box(0.06, 0.06, 0.06, C(0xf0e8e0), [0, 0.37, 0]); }
      if (wornHat === 'souwester') { g.cylinder(0.33, 0.3, 0.025, 14, C(look.col || 0xe0b020), [0, 0.24, -0.02], [-0.18, 0, 0]); this._dome(g, C(look.col || 0xe0b020), 0.152); }
      if (wornHat === 'furhat') { g.cylinder(0.17, 0.17, 0.16, 12, C(look.col || 0x8a6a4a), [0, 0.3, 0]); g.cylinder(0.185, 0.185, 0.07, 12, C(0xe8e0d0), [0, 0.24, 0]); for (const sx of [-1, 1]) g.box(0.05, 0.14, 0.14, C(0xe8e0d0), [sx * 0.15, 0.13, -0.01]); }
      if (wornHat === 'helmet') { g.box(0.29, 0.13, 0.29, C(0xe0b020), [0, 0.23, 0]); g.box(0.33, 0.02, 0.33, C(0xe0b020), [0, 0.22, 0]); g.box(0.06, 0.05, 0.03, C(0xfff2a0), [0, 0.29, 0.15]); }
      if (wornGoggles) { g.box(0.265, 0.035, 0.265, C(0x222222), [0, 0.17, 0]); g.box(0.09, 0.07, 0.03, C(0x3a6a8a), [-0.06, 0.15, 0.13]); g.box(0.09, 0.07, 0.03, C(0x3a6a8a), [0.06, 0.15, 0.13]); }
      if (accessory === 'goggles') { g.box(0.265, 0.035, 0.265, C(0x222222), [0, 0.17, 0]); g.box(0.09, 0.07, 0.03, C(0x6fd3ff), [-0.06, 0.15, 0.13]); g.box(0.09, 0.07, 0.03, C(0x6fd3ff), [0.06, 0.15, 0.13]); }
    }));
    this._faceRig(hair, skin, app);
    const arm = (side) => {
      const sh = J(this.spine, [side * 0.25 * sw, 0.42, 0], this._mesh((g) => g.cbox(jacket && jstyle !== 'vest' ? 0.14 : 0.13, 0.13, jacket && jstyle !== 'vest' ? 0.16 : 0.15, sleeve, [0, 0, 0])));
      sh.add(new Node(this._mesh((g) => g.box(jacket && jstyle !== 'vest' ? 0.12 : 0.11, 0.3, jacket && jstyle !== 'vest' ? 0.13 : 0.12, sleeve, [0, -0.3, 0])), { pos: [0, 0, 0] }));
      const longSleeve = (jacket && (jstyle === 'coat' || jstyle === 'hood')) || gLong, slc = jacket && longSleeve ? jacket : gLong ? gCol : jacket;
      const mitts = look.hands === 'mitts';
      const el = J(sh, [0, -0.3, 0], this._mesh((g) => {
        g.box(longSleeve ? 0.105 : 0.095, 0.26, longSleeve ? 0.11 : 0.1, longSleeve ? slc : skin, [0, -0.26, 0]);
        g.box(0.1, 0.06, 0.105, longSleeve ? slc.map((v) => v * 0.8) : accent, [0, -0.06, 0]); // cuff
        if (gBody === 'parka' || gBody === 'raincoat') g.box(0.112, 0.04, 0.118, gBody === 'parka' ? C(0xe8e0d0) : gTrim, [0, -0.27, 0]); // wrist band
        // Part 20: palm, thumb and (below) a finger node that curls to grip held items
        g.box(gloved ? 0.1 : 0.088, 0.075, gloved ? 0.08 : 0.068, glove, [0, -0.335, 0]);
        g.box(0.03, 0.055, 0.032, glove, [0, -0.338, 0.048], [0.35, 0, 0]); // thumb
      }));
      const fingers = J(el, [0, -0.335, 0], this._mesh((g) => {
        if (mitts || (gloved && look.hands === 'mitts')) g.box(0.09, 0.062, 0.075, glove, [0, -0.06, 0]);
        else for (let i = 0; i < 4; i++) g.box(gloved ? 0.085 : 0.075, 0.06 - Math.abs(i - 1.5) * 0.008, 0.0155, glove, [0, -0.058 + Math.abs(i - 1.5) * 0.008, -0.0255 + i * 0.017]);
      }));
      fingers.castShadow = false;
      const hand = J(el, [0, -0.32, 0.02], null);
      return { sh, el, hand, fingers };
    };
    const L = arm(-1), R = arm(1);
    this.shL = L.sh; this.elL = L.el; this.shR = R.sh; this.elR = R.el; this.handR = R.hand;
    this.fingL = L.fingers; this.fingR = R.fingers; this.detail = [L.fingers, R.fingers, ...this.face.nodes];
    // Part 21: a worn shield rides on the outside of the left forearm
    this.shieldNode = null;
    if (look.shield != null) {
      const sc = C(look.shield), rim = sc.map((v) => v * 0.6);
      this.shieldNode = J(this.elL, [-0.09, -0.2, 0.03], this._mesh((g) => { g.cylinder(0.23, 0.23, 0.035, 12, sc, [0, -0.0175, 0], [0, 0, Math.PI / 2]); g.cylinder(0.245, 0.245, 0.02, 12, rim, [0.004, -0.01, 0], [0, 0, Math.PI / 2]); g.cylinder(0.06, 0.05, 0.05, 8, [0.55, 0.55, 0.58], [-0.03, -0.025, 0], [0, 0, Math.PI / 2]); }));
    }
    const leg = (side) => {
      const hp = J(this.hips, [side * 0.09 * sw, -0.06, 0], this._mesh((g) => {
        g.box(0.15, 0.44, 0.16, pants, [0, -0.44, 0]);
        if (look.legs === 'cargo') g.box(0.03, 0.12, 0.1, pants.map((v) => v * 0.82), [side * 0.085, -0.3, 0]); // thigh pocket
        // Part 20: coat skirts hang from each thigh so they swing with the legs instead of clipping
        if (gBody === 'raincoat' || gBody === 'parka' || gBody === 'poncho') {
          const cc = gCol || shirt, L0 = gBody === 'poncho' ? 0.2 : 0.32, y = 0.08 - L0, w = 0.19 * sw;
          for (const z of [0.093, -0.093]) g.box(w, L0, 0.02, cc, [side * 0.0075, y, z]);
          g.box(0.02, L0, 0.2, cc, [side * 0.088, y, 0]);
          if (gBody === 'parka') g.box(w, 0.035, 0.21, C(0xe8e0d0), [side * 0.0075, y, 0]);
        }
        if (look.legs === 'survival') { g.box(0.03, 0.1, 0.09, pants.map((v) => v * 0.8), [side * 0.085, -0.28, 0]); g.box(0.155, 0.03, 0.165, accent, [0, -0.2, 0]); }
      }));
      const kn = J(hp, [0, -0.44, 0], this._mesh((g) => {
        g.box(c.shorts ? 0.11 : 0.13, 0.42, c.shorts ? 0.12 : 0.14, c.shorts ? skin : pants, [0, -0.42, 0]);
        if (c.shorts) g.box(0.14, 0.08, 0.15, pants, [0, -0.08, 0]); // shorts hem above the knee
        // Part 20: footwear by type: sole + upper; boots rise up the shin
        const ft = c.shoes != null ? (c.boots ? 'boots' : null) : look.feet;
        g.box(0.14, 0.09, 0.25, shoes, [0, -0.48, 0.04]);
        g.box(0.145, 0.02, 0.255, shoes.map((v) => v * 0.55), [0, -0.487, 0.04]); // sole
        if (ft === 'sandals') { g.box(0.12, 0.025, 0.09, skin, [0, -0.392, 0.1]); g.box(0.146, 0.035, 0.03, shoes.map((v) => v * 0.8), [0, -0.392, 0.04]); }
        if (ft === 'boots' && !c.boots) { g.box(0.145, 0.16, 0.16, shoes, [0, -0.36, 0]); g.box(0.15, 0.025, 0.165, shoes.map((v) => v * 0.7), [0, -0.29, 0]); }
        if (ft === 'snow') { g.box(0.15, 0.2, 0.165, shoes, [0, -0.39, 0]); g.box(0.17, 0.05, 0.18, C(0xf4f0e8), [0, -0.2, 0]); }
        if (ft === 'rain') { g.box(0.148, 0.3, 0.162, shoes, [0, -0.39, 0]); g.box(0.152, 0.02, 0.166, shoes.map((v) => Math.min(1, v * 1.25)), [0, -0.1, 0]); }
        if (c.boots) { g.box(0.145, 0.16, 0.16, shoes, [0, -0.36, 0]); g.box(0.15, 0.025, 0.165, shoes.map((v) => v * 0.7), [0, -0.29, 0]); }
      }));
      return { hp, kn };
    };
    const LL = leg(-1), RL = leg(1);
    this.hipL = LL.hp; this.knL = LL.kn; this.hipR = RL.hp; this.knR = RL.kn;
    if (this.heldMesh) this.setHeld(this.heldMesh);
    const lv = this.lod || 0; this.lod = -1; this.setLod(lv); // keep the detail level after a rebuild
  }
  lookKey() { return JSON.stringify(this.look || {}); }
  /* ---------------- Part 14 cosmetic geometry ---------------- */
  _hairStyle(g, st, hair) {
    if (st === 'buzz') { g.box(0.255, 0.035, 0.26, hair, [0, 0.255, -0.005]); g.box(0.255, 0.12, 0.03, hair, [0, 0.15, -0.12]); }
    if (st === 'long') { g.box(0.27, 0.09, 0.27, hair, [0, 0.24, 0]); g.box(0.28, 0.42, 0.07, hair, [0, -0.02, -0.12]); for (const sx of [-1, 1]) g.box(0.04, 0.34, 0.16, hair, [sx * 0.14, 0.02, -0.04]); }
    if (st === 'bun') { g.box(0.265, 0.08, 0.265, hair, [0, 0.24, 0]); g.box(0.26, 0.14, 0.05, hair, [0, 0.13, -0.12]); g.sphere(0.075, 7, 5, hair, [0, 0.33, -0.06]); }
    if (st === 'curly') for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; if (Math.sin(a) > 0.25) continue; g.sphere(0.075, 6, 4, hair, [Math.cos(a) * 0.12, 0.2 + (i % 3) * 0.03, Math.sin(a) * 0.12 - 0.02]); }
    if (st === 'curly') g.sphere(0.13, 8, 6, hair, [0, 0.27, -0.01]);
    if (st === 'mohawk') { g.box(0.255, 0.02, 0.26, hair, [0, 0.262, -0.005]); g.box(0.06, 0.14, 0.27, hair, [0, 0.27, -0.01]); }
    if (st === 'spiky') { g.box(0.26, 0.06, 0.26, hair, [0, 0.23, 0]); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; g.cone(0.045, 0.14, 4, hair, [Math.cos(a) * 0.08, 0.26, Math.sin(a) * 0.08], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]); } }
    if (st === 'braids') { g.box(0.27, 0.08, 0.27, hair, [0, 0.24, 0]); for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) g.box(0.05, 0.08, 0.05, hair, [sx * 0.1, 0.06 - k * 0.09, -0.12]); }
  }
  /* Part 20: worn body garments (from real inventory clothing), fitted to the torso of each survivor */
  _garmentBody(g, st, col, trim, sw, fem, pack) {
    const C = MathU.hex, dk = col.map((v) => v * 0.78), fur = C(0xe8e0d0);
    const shell = (t, dz = 0) => { g.box(0.36 * sw + t, 0.31, 0.21 + t + dz, col, [0, 0.005, 0]); g.box(0.42 * sw + t, 0.21, 0.23 + t + dz, col, [0, 0.28, 0]); if (fem) g.box(0.3 + t, 0.1, 0.06, col, [0, 0.3, 0.11 + t / 2]); };
    if (st === 'vest') {
      for (const sx of [-1, 1]) { g.box(0.13 * sw, 0.31, 0.226, col, [sx * 0.118 * sw, 0.005, 0]); g.box(0.15 * sw, 0.21, 0.246, col, [sx * 0.138 * sw, 0.28, 0]); }
      g.box(0.37 * sw, 0.31, 0.02, col, [0, 0.005, -0.112]); g.box(0.43 * sw, 0.21, 0.02, col, [0, 0.28, -0.122]);
      for (const y of [0.05, 0.15, 0.25]) g.box(0.03, 0.03, 0.01, C(0xc0a060), [0.055 * sw, y, 0.12]);
    }
    if (st === 'sweater') { shell(0.012); g.box(0.37 * sw + 0.02, 0.035, 0.235, trim, [0, 0.0, 0]); g.box(0.2, 0.06, 0.2, trim, [0, 0.44, 0]); for (let i = -2; i <= 2; i++) g.box(0.012, 0.25, 0.005, dk, [i * 0.06 * sw, 0.0, 0.1185]); }
    if (st === 'raincoat') { shell(0.016); g.box(0.022, 0.45, 0.01, trim, [0, 0.0, 0.127]); for (const y of [0.0, 0.14, 0.28]) g.box(0.035, 0.03, 0.012, dk, [0.035, y, 0.128]); g.box(0.46 * sw, 0.08, 0.26, col, [0, 0.42, -0.005]); g.box(0.26, 0.13, 0.07, dk, [0, 0.47, -0.15]); }
    if (st === 'parka') { shell(0.03, 0.01); g.box(0.022, 0.46, 0.01, dk, [0, 0.0, 0.137]); for (const sx of [-1, 1]) g.box(0.1, 0.08, 0.012, dk, [sx * 0.1 * sw, 0.0, 0.137]); g.box(0.34, 0.06, 0.32, fur, [0, 0.45, -0.01]); g.box(0.3, 0.12, 0.08, col, [0, 0.47, -0.16]); }
    if (st === 'survival') {
      g.box(0.38 * sw, 0.31, 0.225, col, [0, 0.005, -0.004]); g.box(0.44 * sw, 0.21, 0.245, col, [0, 0.28, -0.004]);
      for (const sx of [-1, 1]) { g.box(0.1, 0.09, 0.01, dk, [sx * 0.1 * sw, 0.29, 0.125]); g.box(0.1, 0.02, 0.014, trim, [sx * 0.1 * sw, 0.34, 0.125]); g.box(0.1, 0.08, 0.01, dk, [sx * 0.1 * sw, 0.02, 0.118]); }
      g.box(0.46 * sw, 0.05, 0.255, dk, [0, 0.4, 0]);
    }
    if (st === 'poncho') {
      g.box(0.56 * sw, 0.07, 0.29, col, [0, 0.43, 0]);
      g.box(0.46 * sw, 0.43, 0.02, col, [0, 0.0, 0.132]); g.box(0.46 * sw, 0.43, 0.02, col, [0, 0.0, -0.132]);
      g.box(0.48 * sw, 0.03, 0.025, trim, [0, 0.0, 0.133]); g.box(0.24, 0.12, 0.08, dk, [0, 0.5, -0.15]);
    }
    if (st === 'armor') {
      const pl = col, rv = C(0x3a3a3a);
      g.box(0.4 * sw, 0.22, 0.03, pl, [0, 0.27, 0.125]); g.box(0.34 * sw, 0.24, 0.03, pl, [0, 0.0, 0.115]); g.box(0.42 * sw, 0.42, 0.03, pl, [0, 0.04, -0.125]);
      for (const sx of [-1, 1]) { g.box(0.16, 0.05, 0.19, dk, [sx * 0.25 * sw, 0.5, 0]); for (const y of [0.2, 0.34]) g.box(0.02, 0.02, 0.01, rv, [sx * 0.15 * sw, y, 0.142]); }
    }
  }
  _hat(g, h, col, hair) {
    const C = MathU.hex, dk = col.map((v) => v * 0.75);
    if (h === 'straw') { g.cylinder(0.34, 0.31, 0.03, 14, col, [0, 0.26, 0]); g.cylinder(0.15, 0.13, 0.12, 10, col.map((v) => v * 0.95), [0, 0.28, 0]); g.cylinder(0.153, 0.152, 0.03, 10, C(0x8b3a2a), [0, 0.29, 0]); }
    if (h === 'bucket') { g.cylinder(0.24, 0.2, 0.07, 12, col, [0, 0.23, 0]); g.cylinder(0.15, 0.14, 0.12, 12, col, [0, 0.27, 0]); }
    if (h === 'beanie') { g.box(0.275, 0.14, 0.275, col, [0, 0.22, 0]); g.box(0.28, 0.04, 0.28, dk, [0, 0.2, 0]); g.box(0.06, 0.06, 0.06, C(0xf0e8e0), [0, 0.37, 0]); }
    if (h === 'cowboy') { g.cylinder(0.36, 0.34, 0.025, 14, col, [0, 0.26, 0]); g.box(0.22, 0.15, 0.24, col, [0, 0.27, 0]); g.box(0.225, 0.035, 0.245, dk, [0, 0.285, 0]); g.box(0.04, 0.03, 0.245, dk, [0, 0.41, 0]); for (const sx of [-1, 1]) g.box(0.06, 0.03, 0.5, col, [sx * 0.33, 0.27, 0], [0, 0, sx * 0.5]); }
    if (h === 'safari') { this._dome(g, col, 0.155); g.cylinder(0.27, 0.25, 0.025, 14, col, [0, 0.235, 0]); g.cylinder(0.157, 0.157, 0.03, 12, dk, [0, 0.255, 0]); }
    if (h === 'captain') { g.cylinder(0.17, 0.17, 0.11, 12, col, [0, 0.28, 0]); g.cylinder(0.19, 0.19, 0.04, 12, col, [0, 0.33, 0.01]); g.box(0.24, 0.02, 0.1, C(0x15171b), [0, 0.24, 0.15]); g.cylinder(0.172, 0.172, 0.03, 12, C(0x15171b), [0, 0.25, 0]); g.box(0.06, 0.05, 0.02, C(0xe0b44a), [0, 0.3, 0.18]); }
    if (h === 'tricorn') { g.cylinder(0.14, 0.13, 0.12, 10, col, [0, 0.28, 0]); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; g.box(0.26, 0.09, 0.04, col, [Math.sin(a) * 0.16, 0.29, Math.cos(a) * 0.16], [0, a, 0]); } g.box(0.08, 0.05, 0.01, C(0xf0f0f0), [0, 0.3, 0.18]); }
    if (h === 'headband') g.box(0.27, 0.04, 0.27, col, [0, 0.19, 0]);
    if (h === 'flowers') { g.box(0.27, 0.025, 0.27, C(0x3a7a2a), [0, 0.22, 0]); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.sphere(0.035, 5, 4, i % 2 ? col : C(0xffe25a), [Math.sin(a) * 0.14, 0.24, Math.cos(a) * 0.14]); } }
    if (h === 'miner') { this._dome(g, col, 0.15); g.box(0.07, 0.06, 0.04, C(0xfff2a0), [0, 0.28, 0.15]); g.box(0.3, 0.025, 0.3, dk, [0, 0.235, 0]); }
    if (h === 'viking') { this._dome(g, col, 0.15); g.box(0.3, 0.03, 0.3, C(0x8a6a3a), [0, 0.23, 0]); for (const sx of [-1, 1]) g.cone(0.04, 0.2, 6, C(0xf0e8d0), [sx * 0.15, 0.3, 0], [0, 0, -sx * 0.9]); }
    if (h === 'crown') { g.cylinder(0.15, 0.15, 0.08, 12, col, [0, 0.255, 0]); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.cone(0.03, 0.08, 4, col, [Math.sin(a) * 0.14, 0.33, Math.cos(a) * 0.14]); } g.sphere(0.025, 5, 4, C(0xd02a4a), [0, 0.295, 0.15]); }
    if (h === 'santa') { g.box(0.28, 0.05, 0.28, C(0xf8f8f8), [0, 0.2, 0]); g.cone(0.14, 0.24, 8, col, [0, 0.24, -0.02], [-0.35, 0, 0]); g.sphere(0.04, 5, 4, C(0xf8f8f8), [0, 0.38, -0.12]); }
    if (h === 'party') { g.cone(0.11, 0.26, 10, col, [0, 0.24, 0]); g.sphere(0.03, 5, 4, C(0xffd25a), [0, 0.5, 0]); for (const y of [0.29, 0.37]) g.cylinder(0.11 - (y - 0.24) * 0.4, 0.1 - (y - 0.24) * 0.4, 0.015, 10, C(0xffd25a), [0, y, 0]); }
    if (h === 'wrap') { g.box(0.28, 0.12, 0.28, col, [0, 0.22, 0]); g.box(0.29, 0.03, 0.29, C(0x2a2a2a), [0, 0.25, 0]); g.box(0.28, 0.3, 0.06, col, [0, 0.07, -0.13]); }
    if (h === 'leaves') for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.frond(0.16, 0.06, 0.2, col, [Math.sin(a) * 0.12, 0.23, Math.cos(a) * 0.12], [0, a, 0]); }
    if (h === 'cap2') { g.box(0.27, 0.1, 0.27, col, [0, 0.25, 0]); g.box(0.22, 0.02, 0.14, col.map((v) => v * 0.85), [0, 0.26, 0.18]); g.box(0.04, 0.04, 0.02, C(0xffffff), [0, 0.27, 0.136]); }
  }
  _dome(g, col, r) { g.cylinder(r, r * 0.85, 0.07, 12, col, [0, 0.235, 0]); g.cylinder(r * 0.85, r * 0.5, 0.07, 12, col, [0, 0.305, 0]); g.cylinder(r * 0.5, 0.02, 0.04, 12, col, [0, 0.375, 0]); }
  _face(g, f, col, hair, skin) {
    const C = MathU.hex;
    if (f === 'beard') { g.box(0.24, 0.1, 0.04, hair, [0, -0.06, 0.12]); g.box(0.035, 0.12, 0.16, hair, [-0.11, -0.01, 0.04]); g.box(0.035, 0.12, 0.16, hair, [0.11, -0.01, 0.04]); g.box(0.12, 0.03, 0.02, hair, [0, 0.07, 0.137]); }
    if (f === 'mustache') g.box(0.13, 0.03, 0.03, hair, [0, 0.065, 0.135]);
    if (f === 'paint') for (const sx of [-1, 1]) for (const y of [0.1, 0.07]) g.box(0.06, 0.015, 0.01, col, [sx * 0.08, y, 0.127]);
    if (f === 'plaster') g.box(0.07, 0.025, 0.01, C(0xe8c8a0), [0.07, 0.19, 0.128], [0, 0, 0.5]);
    if (f === 'mask') { g.box(0.22, 0.11, 0.05, col, [0, 0.14, 0.13]); g.box(0.18, 0.08, 0.01, C(0x9ad8f0), [0, 0.155, 0.156]); g.box(0.27, 0.03, 0.27, C(0x222222), [0, 0.15, 0]); }
  }
  _glasses(g, gl, col) {
    const C = MathU.hex;
    if (gl === 'round' || gl === 'sun' || gl === 'aviator' || gl === 'star') {
      const lens = gl === 'round' ? C(0xcfe8f0) : gl === 'aviator' ? C(0x6a4a2a) : gl === 'star' ? C(0xff4a8a) : C(0x111111);
      const w = gl === 'aviator' ? 0.08 : 0.07, h = gl === 'aviator' ? 0.07 : 0.06;
      for (const sx of [-1, 1]) { g.box(w + 0.015, h + 0.015, 0.012, col, [sx * 0.058, 0.13, 0.128]); g.box(w, h, 0.012, lens, [sx * 0.058, 0.137, 0.134]); if (gl === 'star') g.cone(0.045, 0.03, 5, col, [sx * 0.058, 0.2, 0.13]); }
      g.box(0.03, 0.012, 0.012, col, [0, 0.16, 0.132]);
      for (const sx of [-1, 1]) g.box(0.012, 0.012, 0.13, col, [sx * 0.125, 0.16, 0.065]);
    }
    if (gl === 'monocle') { g.cylinder(0.04, 0.04, 0.012, 10, col, [0.058, 0.17, 0.126], [Math.PI / 2, 0, 0]); g.cylinder(0.032, 0.032, 0.014, 10, C(0xcfe8f0), [0.058, 0.17, 0.128], [Math.PI / 2, 0, 0]); g.box(0.008, 0.14, 0.008, col, [0.095, 0.0, 0.13]); }
    if (gl === 'goggles') { g.box(0.265, 0.035, 0.265, C(0x222222), [0, 0.165, 0]); for (const sx of [-1, 1]) g.box(0.09, 0.07, 0.03, col, [sx * 0.06, 0.14, 0.13]); }
  }
  _backItem(g, b, col) {
    const C = MathU.hex, dk = col.map((v) => v * 0.75);
    const straps = () => { for (const s of [-1, 1]) g.box(0.04, 0.36, 0.02, C(0x3e2c1a), [s * 0.1, 0.08, 0.11]); };
    if (b === 'canvas') { g.box(0.3, 0.36, 0.14, col, [0, 0.08, -0.18]); g.box(0.26, 0.1, 0.05, dk, [0, 0.02, -0.26]); straps(); }
    if (b === 'explorer') { g.box(0.34, 0.42, 0.17, col, [0, 0.06, -0.19]); g.box(0.3, 0.12, 0.05, dk, [0, 0.0, -0.28]); g.box(0.38, 0.09, 0.15, C(0x7a6a4a), [0, 0.47, -0.18]); g.box(0.04, 0.2, 0.04, C(0x9aa2aa), [0.19, 0.1, -0.2]); straps(); }
    if (b === 'shell') { g.sphere(0.24, 10, 6, col, [0, 0.22, -0.2], [Math.PI / 2, 0, 0], null, 0.42); for (const [x, y] of [[0, 0.2], [-0.1, 0.28], [0.1, 0.28], [-0.1, 0.1], [0.1, 0.1], [0, 0.36], [0, 0.03]]) g.box(0.07, 0.07, 0.02, dk, [x, y, -0.3]); straps(); }
    if (b === 'cape') { g.box(0.44, 0.08, 0.06, col, [0, 0.4, -0.12]); g.box(0.46, 0.95, 0.025, col, [0, -0.5, -0.17], [-0.08, 0, 0]); g.box(0.06, 0.06, 0.03, C(0xe0b44a), [0, 0.44, 0.1]); }
    if (b === 'quiver') { g.cylinder(0.07, 0.08, 0.5, 8, col, [0.06, 0.12, -0.17], [0, 0, 0.35]); for (let i = 0; i < 4; i++) g.box(0.012, 0.18, 0.012, C(0xd8d0c0), [0.15 + i * 0.02, 0.42 + (i % 2) * 0.02, -0.17], [0, 0, 0.35]); g.box(0.04, 0.6, 0.02, C(0x3e2c1a), [0, 0.08, 0.11], [0, 0, 0.6]); }
    if (b === 'surf') { g.box(0.26, 0.95, 0.05, col, [0, -0.35, -0.2], [0, 0, 0.15]); g.box(0.04, 0.9, 0.055, C(0xffffff), [0, -0.33, -0.2], [0, 0, 0.15]); straps(); }
    if (b === 'chest') { g.box(0.36, 0.28, 0.2, col, [0, 0.06, -0.2]); g.box(0.37, 0.06, 0.21, C(0xc89020), [0, 0.2, -0.2]); g.box(0.06, 0.08, 0.03, C(0xe8b830), [0, 0.1, -0.31]); for (const sx of [-1, 1]) g.box(0.03, 0.29, 0.21, C(0xc89020), [sx * 0.15, 0.06, -0.2]); straps(); }
    if (b === 'satchel') { g.box(0.26, 0.24, 0.1, col, [0.12, -0.12, -0.15]); g.box(0.27, 0.08, 0.11, dk, [0.12, -0.02, -0.15]); g.box(0.04, 0.7, 0.02, C(0x3e2c1a), [0, 0.08, 0.11], [0, 0, 0.7]); }
  }
  setHeld(mesh) {
    this.heldMesh = mesh;
    if (this.heldNode) { this.handR.remove(this.heldNode); this.heldNode = null; }
    if (mesh) {
      this.heldNode = new Node(mesh, { pos: [0, -0.02, 0.02], rot: [Math.PI / 2, 0, 0] });
      this.handR.add(this.heldNode);
    }
  }
  play(name) {
    if (this.anim !== name) {
      if (name === 'wave' || name === 'gather' || name === 'build' || name === 'jump' || name.startsWith('e_') || CharacterModel.ACTIONS.has(name) || CharacterModel.COMBAT.has(name)) this.actionTime = 0;
      this.anim = name;
    }
    this.emoting = name === 'wave' || name.startsWith('e_');
  }
  /* Part 14: emotes are real animations; looping ones (sit, dance) last until the character moves */
  emote(id) {
    if (!EMOTES[id]) return false;
    this.play(id === 'wave' ? 'wave' : 'e_' + id);
    return true;
  }
  /* speed: m/s horizontal (drives stride), airborne, crouch */
  update(dt, speed = 0) {
    // Part 20 LOD: distant characters animate at a reduced rate (accumulated time keeps the motion correct)
    if (this.lod > 0) {
      this._lodAcc = (this._lodAcc || 0) + dt;
      if (++this._lodN < (this.lod === 1 ? 2 : 4)) return;
      dt = this._lodAcc; this._lodAcc = 0; this._lodN = 0;
    }
    this.time += dt;
    const a = this.anim, t = this.time;
    const target = {
      hipY: 0.98, spineX: 0, spineY: 0, spineZ: 0, headX: 0, headY: 0,
      shLx: 0, shLz: -0.08, elLx: -0.1, shRx: 0, shRz: 0.08, elRx: -0.1,
      hipLx: 0, knLx: 0, hipRx: 0, knRx: 0, rootY: 0,
    };
    const breath = Math.sin(t * 2.0);
    let bounce = 0;
    if (a === 'idle') {
      target.spineX = breath * 0.015; target.headX = Math.sin(t * 0.7) * 0.04; target.headY = Math.sin(t * 0.33) * 0.15;
      target.shLz = -0.08 - breath * 0.02; target.shRz = 0.08 + breath * 0.02;
      const st = this.cold ? 'shiver' : this.cos && this.cos.idle; // Part 20: shivering when cold
      if (st === 'relaxed') { target.shLz = -0.55; target.shRz = 0.55; target.elLx = -1.5; target.elRx = -1.5; target.shLx = 0.25; target.shRx = 0.25; target.spineZ = Math.sin(t * 0.5) * 0.04; }
      if (st === 'heroic') { target.spineX = -0.08; target.headX = -0.12; target.shLz = -0.3; target.shRz = 0.3; target.hipLx = -0.12; target.hipRx = 0.12; target.headY = Math.sin(t * 0.3) * 0.08; }
      if (st === 'lookout') { target.shRx = -2.1; target.shRz = 0.6; target.elRx = -1.9; target.headY = Math.sin(t * 0.45) * 0.55; target.headX = -0.05; }
      if (st === 'stretch') { const k = Math.max(0, Math.sin(t * 0.6)); target.shLz = -0.08 - k * 2.9; target.shRz = 0.08 + k * 2.9; target.elLx = -0.1 - k * 0.3; target.elRx = -0.1 - k * 0.3; target.spineX = -k * 0.12; }
      if (st === 'shiver') { target.shLx = -0.9; target.shRx = -0.9; target.elLx = -1.9; target.elRx = -1.9; target.shLz = -0.4; target.shRz = 0.4; target.spineZ = Math.sin(t * 40) * 0.025; target.headX = 0.12; }
    } else if (a.startsWith('e_')) {
      // Part 14 emotes
      this.actionTime += dt;
      const e = a.slice(2), at = this.actionTime, E = EMOTES[e] || {};
      if (e === 'point') { target.shRx = -1.55; target.shRz = 0.1; target.elRx = 0; target.headX = -0.05; target.spineX = 0.05; }
      if (e === 'sit') { target.hipY = 0.5; target.hipLx = 1.55; target.hipRx = 1.55; target.knLx = 1.55; target.knRx = 1.55; target.shLx = -0.5; target.shRx = -0.5; target.elLx = -0.6; target.elRx = -0.6; target.spineX = 0.1 + breath * 0.02; target.headY = Math.sin(t * 0.3) * 0.2; }
      if (e === 'greet') { const k = Math.sin(Math.min(1, at / 1.6) * Math.PI); target.spineX = k * 0.7; target.headX = k * 0.25; target.shRx = -0.8; target.shRz = 0.35; target.elRx = -1.9; target.shLx = 0.15; }
      if (e === 'celebrate') { target.shLz = -2.7; target.shRz = 2.7; target.elLx = -0.2 + Math.sin(t * 10) * 0.3; target.elRx = -0.2 - Math.sin(t * 10) * 0.3; bounce = Math.abs(Math.sin(at * 5.5)) * 0.18; target.headX = -0.15; }
      if (e === 'dance') { const p = t * 4.2; target.hipLx = Math.max(0, Math.sin(p)) * 0.6; target.hipRx = Math.max(0, -Math.sin(p)) * 0.6; target.knLx = target.hipLx * 1.2; target.knRx = target.hipRx * 1.2; target.spineZ = Math.sin(p) * 0.18; target.shLz = -1.2 - Math.sin(p) * 0.9; target.shRz = 1.2 - Math.sin(p) * 0.9; target.elLx = -1.0; target.elRx = -1.0; target.headY = Math.sin(p * 0.5) * 0.3; bounce = Math.abs(Math.sin(p)) * 0.06; }
      if (e === 'laugh') { target.spineX = -0.25 + Math.sin(t * 14) * 0.06; target.headX = -0.35 + Math.sin(t * 14) * 0.05; target.shLx = -0.6; target.shRx = -0.6; target.elLx = -1.4; target.elRx = -1.4; target.shLz = -0.3; target.shRz = 0.3; }
      if (e === 'victory') { target.shRz = 2.9; target.elRx = -0.1; target.shRx = -0.2; target.shLz = -0.4; target.elLx = -1.6; target.shLx = -0.4; bounce = at < 1.2 ? Math.abs(Math.sin(at * 7)) * 0.22 : 0; target.headX = -0.2; }
      if (e === 'clap') { const k = Math.abs(Math.sin(t * 9)); target.shLx = -1.3; target.shRx = -1.3; target.shLz = -0.15 - k * 0.45; target.shRz = 0.15 + k * 0.45; target.elLx = -0.7; target.elRx = -0.7; }
      if (e === 'salute') { target.shRx = -1.1; target.shRz = 1.3; target.elRx = -2.4; target.spineX = -0.05; target.headX = -0.05; }
      if (e === 'shrug') { const k = Math.sin(Math.min(1, at / 1.2) * Math.PI); target.shLz = -0.6 - k * 0.3; target.shRz = 0.6 + k * 0.3; target.elLx = -1.4; target.elRx = -1.4; target.shLx = -0.3; target.shRx = -0.3; target.headX = k * 0.15; target.spineZ = k * 0.05; }
      if (e === 'flex') { const k = Math.min(1, at * 2.5); target.shLz = -1.5 * k; target.shRz = 1.5 * k; target.elLx = -2.0 * k; target.elRx = -2.0 * k; target.shLx = -0.1; target.shRx = -0.1; target.spineX = -0.05 + Math.sin(t * 5) * 0.02; }
      if (!E.loop && at > (E.dur || 2)) { this.anim = 'idle'; this.emoting = false; }
    } else if (a === 'walk' || a === 'run' || a === 'crouchWalk' || CharacterModel.GAITS[a]) {
      const run = a === 'run';
      const crouch = a === 'crouchWalk';
      const G = CharacterModel.GAITS[a]; // Part 20: sprint, climb, wade and tired walking
      const freq = G ? G.freq : run ? 1.55 : 1.15;
      this.phase += dt * Math.max(speed, G ? G.min : run ? 5 : 2.2) * freq;
      const p = this.phase;
      const amp = G ? G.amp : run ? 0.95 : crouch ? 0.45 : 0.55;
      const knee = G ? G.knee : crouch ? 0.9 : 0, armK = G ? G.arm : 0.9;
      target.hipLx = Math.sin(p) * amp; target.hipRx = -Math.sin(p) * amp;
      target.knLx = Math.max(0, -Math.cos(p)) * amp * 1.4 + knee;
      target.knRx = Math.max(0, Math.cos(p)) * amp * 1.4 + knee;
      target.shLx = -Math.sin(p) * amp * armK; target.shRx = Math.sin(p) * amp * armK;
      target.elLx = G ? G.elbow : -0.3 - (run ? 0.9 : 0.15); target.elRx = target.elLx;
      target.spineX = G ? G.spine : run ? 0.22 : crouch ? 0.35 : 0.05;
      if (G) { target.headX = G.head; if (G.armOut) { target.shLz = -G.armOut; target.shRz = G.armOut; } }
      if (G && G.guard) this._guardArms(target);
      target.hipY = 0.98 - Math.abs(Math.cos(p)) * (run || a === 'sprint' ? 0.07 : 0.035) - (crouch ? 0.32 : 0) - (G && G.drop || 0);
      if (crouch) { target.hipLx += 0.9; target.hipRx += 0.9; }
      if (this.carry) { target.shLx = -0.95; target.shRx = -0.95; target.elLx = -0.8; target.elRx = -0.8; target.spineX = -0.04; } // Part 19: NPC carrying a load
      else if (this.laden && a !== 'sprint') { target.shLx = -0.35; target.shRx = -0.35; target.elLx = -1.95; target.elRx = -1.95; target.shLz = -0.18; target.shRz = 0.18; target.spineX += 0.1; } // Part 20: heavy pack, hands on the straps
      else if (this.cold) { target.shLx = -0.7; target.shRx = -0.7; target.elLx = -2.0; target.elRx = -2.0; target.shLz = -0.3; target.shRz = 0.3; target.headX = 0.12; } // hugging yourself in the cold
      target.spineZ = Math.sin(p) * 0.04 + (this.cold ? Math.sin(t * 38) * 0.012 : 0);
    } else if (a === 'swim' || a === 'dive' || a === 'tread') {
      // Parts 25/26: swimming on the surface (breaststroke), diving (flutter kick, arms forward) and treading water.
      // The swimmer's body is tilted forward by the root pitch the player controller sets.
      const p = (this.phase += dt * (a === 'tread' ? 3.2 : a === 'dive' ? 5.5 : 4.2));
      if (a === 'tread') {
        target.hipLx = Math.sin(p) * 0.45 + 0.2; target.hipRx = -Math.sin(p) * 0.45 + 0.2; target.knLx = 0.5 + Math.max(0, Math.cos(p)) * 0.5; target.knRx = 0.5 + Math.max(0, -Math.cos(p)) * 0.5;
        target.shLz = -0.9 - Math.sin(p * 0.7) * 0.25; target.shRz = 0.9 + Math.sin(p * 0.7) * 0.25; target.shLx = -0.3; target.shRx = -0.3; target.elLx = -0.5; target.elRx = -0.5; target.headX = -0.15;
      } else if (a === 'swim') {
        const k = (Math.sin(p) + 1) / 2;
        target.shLx = -2.6 + k * 1.4; target.shRx = -2.6 + k * 1.4; target.shLz = -0.2 - k * 0.9; target.shRz = 0.2 + k * 0.9; target.elLx = -0.2 - (1 - k) * 0.9; target.elRx = target.elLx;
        target.hipLx = -0.15 + Math.sin(p + 1) * 0.35; target.hipRx = -0.15 + Math.sin(p + 1) * 0.35; target.knLx = 0.3 + Math.max(0, Math.cos(p)) * 1.1; target.knRx = target.knLx;
        target.headX = -0.65; target.spineX = -0.05;
      } else {
        target.shLx = -2.9; target.shRx = -2.9; target.shLz = -0.15; target.shRz = 0.15; target.elLx = -0.1; target.elRx = -0.1;
        target.hipLx = Math.sin(p) * 0.4; target.hipRx = -Math.sin(p) * 0.4; target.knLx = 0.2 + Math.max(0, Math.sin(p)) * 0.35; target.knRx = 0.2 + Math.max(0, -Math.sin(p)) * 0.35;
        target.headX = -0.55;
      }
    } else if (a === 'crouch') {
      target.hipY = 0.64; target.hipLx = 1.2; target.hipRx = 1.0; target.knLx = 1.7; target.knRx = 1.5;
      target.spineX = 0.45 + breath * 0.02; target.shLx = -0.3; target.shRx = -0.3; target.elLx = -0.6; target.elRx = -0.6;
    } else if (a === 'jump' || a === 'fall') {
      target.hipLx = 0.7; target.knLx = 1.2; target.hipRx = -0.25; target.knRx = 0.5;
      target.shLx = -0.4; target.shLz = -0.9; target.shRx = -0.4; target.shRz = 0.9; target.elLx = -0.4; target.elRx = -0.4;
      target.spineX = 0.1;
    } else if (a === 'wave') {
      this.actionTime += dt;
      target.shRz = 2.6; target.shRx = -0.2; target.elRx = -0.3;
      target.elRx = -0.4 + Math.sin(t * 9) * 0.45;
      target.headY = -0.15; target.spineZ = -0.05;
      if (this.actionTime > 2.6) { this.anim = 'idle'; this.emoting = false; }
    } else if (a === 'sit' || a === 'eat') {
      // Part 19 (NPCs): seated on a chair or bench; 'eat' brings the right hand to the mouth
      target.hipY = 0.52; target.hipLx = 1.5; target.hipRx = 1.5; target.knLx = 1.5; target.knRx = 1.5;
      target.spineX = 0.05 + breath * 0.01; target.shLx = -0.35; target.elLx = -0.9; target.shRx = -0.35; target.elRx = -0.9;
      if (a === 'eat') { const k = (Math.sin(t * 2.4) + 1) / 2; target.shRx = -0.6 - k * 0.5; target.elRx = -1.4 - k * 0.9; target.headX = 0.12 - k * 0.1; }
    } else if (a === 'sleep') {
      // lying pose (the NPC root is rotated flat): arms by the sides, slow breathing
      target.shLz = -0.05; target.shRz = 0.05; target.elLx = -0.15; target.elRx = -0.15; target.spineX = breath * 0.02; target.headX = -0.1; target.knLx = 0.15; target.knRx = 0.25;
    } else if (a === 'talk') {
      const k = Math.sin(t * 3.1), j = Math.sin(t * 1.7 + 1);
      target.shRx = -0.6 + k * 0.25; target.elRx = -1.1 + j * 0.3; target.shLx = -0.25; target.elLx = -0.5; target.headY = Math.sin(t * 0.9) * 0.2; target.headX = Math.sin(t * 2.2) * 0.05;
    } else if (a === 'fish') {
      // holding a rod out over the water, small twitches
      target.shRx = -1.0 + Math.sin(t * 0.8) * 0.05; target.elRx = -0.4; target.shLx = -0.9; target.elLx = -0.6; target.spineX = 0.08; target.headX = 0.15;
    } else if (a === 'stir') {
      const k = t * 3;
      target.shRx = -0.9 + Math.sin(k) * 0.2; target.shRz = 0.25 + Math.cos(k) * 0.15; target.elRx = -1.0; target.shLx = -0.6; target.elLx = -1.2; target.spineX = 0.25; target.headX = 0.25;
    } else if (a === 'water') {
      // pouring a watering can: arm forward and tipped, slight bend
      target.shRx = -1.1; target.elRx = -0.2 + Math.sin(t * 1.5) * 0.08; target.shLx = -0.2; target.spineX = 0.3; target.hipLx = 0.15; target.knLx = 0.2; target.headX = 0.3;
    } else if (a === 'alert') {
      // guard stance: upright, torch raised, head scanning
      target.spineX = -0.04; target.shRx = -1.2; target.elRx = -0.9; target.shLz = -0.15; target.headY = Math.sin(t * 0.6) * 0.6; target.hipLx = -0.1; target.hipRx = 0.1;
    } else if (a === 'cower') {
      target.hipY = 0.7; target.hipLx = 1.0; target.hipRx = 1.0; target.knLx = 1.5; target.knRx = 1.5; target.spineX = 0.6;
      target.shLx = -2.4; target.shRx = -2.4; target.elLx = -1.8; target.elRx = -1.8; target.headX = 0.4;
    } else if (CharacterModel.RIDE.has(a)) {
      // ---- Part 22: driving, riding, pedalling, paddling, passenger, repairing, getting in / out ----
      const st = this.steer || 0;
      const seat = () => { target.hipY = 0.64; target.hipLx = 1.45; target.hipRx = 1.45; target.knLx = 1.2; target.knRx = 1.2; };
      if (a === 'drive') { seat(); target.spineX = -0.04 + breath * 0.01; target.shLx = -1.05 + st * 0.28; target.shRx = -1.05 - st * 0.28; target.elLx = target.elRx = -0.55; target.spineZ = -st * 0.05; target.headY = st * 0.18; }
      if (a === 'ride') { target.hipY = 0.56; target.hipLx = 1.2; target.hipRx = 1.2; target.knLx = 1.65; target.knRx = 1.65; target.spineX = 0.42; target.headX = -0.28; target.shLx = target.shRx = -1.2; target.elLx = target.elRx = -0.35; target.shLz = -0.28; target.shRz = 0.28; target.spineZ = -st * 0.06; }
      if (a === 'pedal') { const ph = this.pedal !== undefined ? this.pedal * 2.2 : t * 4; target.hipY = 0.62; target.hipLx = 1.05 + Math.sin(ph) * 0.42; target.hipRx = 1.05 - Math.sin(ph) * 0.42; target.knLx = 1.25 + Math.cos(ph) * 0.45; target.knRx = 1.25 - Math.cos(ph) * 0.45; target.spineX = 0.3; target.shLx = target.shRx = -1.0; target.elLx = target.elRx = -0.3; target.shLz = -0.12; target.shRz = 0.12; target.headX = -0.15; target.spineZ = -st * 0.05; }
      if (a === 'paddle') { const ph = (this.pedal !== undefined ? this.pedal * 1.6 : t * 2.2); target.hipY = 0.42; target.hipLx = target.hipRx = 1.5; target.knLx = target.knRx = 0.45; target.spineX = 0.18; target.spineY = Math.sin(ph) * 0.42; target.shLx = -1.15 + Math.sin(ph) * 0.55; target.shRx = -1.15 - Math.sin(ph) * 0.55; target.elLx = target.elRx = -0.5; target.shLz = -0.2; target.shRz = 0.2; }
      if (a === 'passenger') { seat(); target.knLx = target.knRx = 1.4; target.spineX = 0.04 + breath * 0.01; target.shLx = target.shRx = -0.4; target.elLx = target.elRx = -0.85; target.headY = Math.sin(t * 0.35) * 0.45; }
      if (a === 'fix') { target.hipY = 0.6; target.hipLx = 1.45; target.knLx = 1.55; target.hipRx = 0.2; target.knRx = 1.95; target.spineX = 0.45; target.headX = 0.3; target.shRx = -1.0 + Math.sin(t * 9) * 0.35; target.elRx = -0.6 - Math.max(0, Math.sin(t * 9)) * 0.4; target.shLx = -0.95; target.elLx = -0.8; }
      if (a === 'getIn') { target.hipY = 0.78; target.hipLx = 1.0; target.knLx = 1.3; target.hipRx = 0.35; target.knRx = 0.6; target.spineX = 0.32; target.shLx = target.shRx = -1.1; target.elLx = target.elRx = -0.4; }
    } else if (CharacterModel.COMBAT.has(a)) {
      this.actionTime = (this.actionTime || 0) + dt;
      this._combatPose(a, target, this.actionTime, t);
    } else if (CharacterModel.ACTIONS.has(a) || a === 'tiredIdle' || a === 'recover' || a === 'hot') {
      // ---- Part 20: everyday actions (smooth: every pose is blended from the previous one) ----
      this.actionTime = (this.actionTime || 0) + dt;
      const at = this.actionTime, cyc = (f) => (Math.sin(at * f) + 1) / 2;
      const sw2 = (rate, from, to) => { const s2 = (at * rate) % 1; return s2 < 0.55 ? from + (to - from) * MathU.smooth(s2 / 0.55) : to + (from - to) * MathU.smooth((s2 - 0.55) / 0.45); };
      const kneel = () => { target.hipY = 0.6; target.hipLx = 1.45; target.knLx = 1.55; target.hipRx = 0.2; target.knRx = 1.95; };
      if (a === 'chop') { const v = sw2(1.8, -1.9, 0.35); target.shRx = v; target.shLx = v * 0.92; target.shRz = 0.45; target.shLz = -0.05; target.elRx = -0.35; target.elLx = -0.75; target.spineY = 0.55 - (v + 1.9) * 0.4; target.spineX = 0.15; target.hipLx = 0.25; target.hipRx = -0.2; target.knRx = 0.25; }
      if (a === 'mine') { const v = sw2(1.6, -2.85, 0.45); target.shRx = v; target.shLx = v; target.shRz = 0.12; target.shLz = -0.12; target.elRx = -0.25; target.elLx = -0.35; target.spineX = 0.1 + (v + 2.85) * 0.13; target.hipLx = 0.3; target.knLx = 0.25; target.hipRx = -0.2; target.knRx = 0.3; }
      if (a === 'hoe') { const v = sw2(1.7, -1.55, 0.25); target.shRx = v; target.shLx = v * 0.95; target.elRx = -0.45; target.elLx = -0.6; target.spineX = 0.25 + (v + 1.55) * 0.12; target.headX = 0.3; target.hipLx = 0.3; target.hipRx = -0.15; target.knRx = 0.2; }
      if (a === 'pick') { const k = cyc(4.2); target.hipY = 0.86; target.hipLx = 0.95; target.hipRx = 0.75; target.knLx = 1.35; target.knRx = 1.15; target.spineX = 0.55; target.headX = 0.25; target.shRx = -0.85 - k * 0.45; target.elRx = -0.25 - k * 0.6; target.shLx = -0.45; target.elLx = -0.9; }
      if (a === 'plant') { kneel(); const k = cyc(3.4); target.spineX = 0.5; target.headX = 0.3; target.shRx = -0.7 - k * 0.3; target.elRx = -0.2 - (1 - k) * 0.4; target.shLx = -0.6; target.elLx = -1.0; }
      if (a === 'scoop') { kneel(); const k = cyc(2.6); target.spineX = 0.55 - k * 0.35; target.headX = 0.2 - k * 0.45; target.shLx = target.shRx = -0.9 - k * 0.8; target.elLx = target.elRx = -0.35 - k * 1.85; target.shLz = -0.2; target.shRz = 0.2; }
      if (a === 'drink') { const k = Math.min(1, at * 2.2); target.shRx = -0.35 - k * 0.75; target.shRz = 0.25; target.elRx = -0.6 - k * 1.55; target.headX = -0.38 * k + Math.sin(at * 3) * 0.02; target.spineX = -0.06 * k; target.shLx = -0.1; }
      if (a === 'eatStand') { const k = cyc(3.6); target.shRx = -0.65 - k * 0.45; target.shRz = 0.2; target.elRx = -1.55 - k * 0.6; target.shLx = -0.5; target.elLx = -1.3; target.headX = 0.1 - k * 0.08; }
      if (a === 'craft') { target.spineX = 0.32; target.headX = 0.38; target.shLx = -0.75 + Math.sin(at * 5.5) * 0.1; target.shRx = -0.75 - Math.sin(at * 5.5 + 1.3) * 0.12; target.elLx = -1.15 + Math.sin(at * 7) * 0.25; target.elRx = -1.15 - Math.sin(at * 7 + 1.7) * 0.28; target.shLz = -0.15; target.shRz = 0.15; }
      if (a === 'door') { const k = Math.sin(Math.min(1, at / 0.7) * Math.PI); target.shRx = -1.45 * k; target.elRx = -0.15 - (1 - k) * 0.3; target.spineX = 0.12 * k; target.hipLx = 0.3 * k; target.knLx = 0.2 * k; target.headY = -0.1; }
      if (a === 'use') { const k = Math.min(1, at * 2.5); target.shLx = target.shRx = -1.15 * k; target.elLx = target.elRx = -0.45; target.spineX = 0.45 * k; target.headX = 0.25 * k; target.hipY = 0.98 - 0.02 * k; target.knLx = target.knRx = 0.3 * k; target.hipLx = target.hipRx = 0.15 * k; }
      if (a === 'tiredIdle') { const b = Math.sin(t * 1.4); target.spineX = 0.18 + b * 0.03; target.headX = 0.28; target.shLz = -0.03; target.shRz = 0.03; target.elLx = target.elRx = -0.08; target.shLx = target.shRx = 0.08; target.hipY = 0.96; target.knLx = 0.08; target.knRx = 0.12; }
      if (a === 'recover') { const b = Math.sin(t * 4.2); target.hipY = 0.9; target.knLx = target.knRx = 0.35; target.hipLx = target.hipRx = 0.45; target.spineX = 0.55 + b * 0.04; target.headX = -0.2; target.shLx = target.shRx = -0.75; target.elLx = target.elRx = -0.25; target.shLz = -0.18; target.shRz = 0.18; }
      if (a === 'hot') { const k = Math.max(0, Math.sin(t * 0.9)) ** 3; target.shRx = -1.2 * k; target.shRz = 0.25 + 0.6 * k; target.elRx = -0.2 - 1.9 * k; target.headX = -0.1 * k; target.spineX = breath * 0.015; }
    } else if (a === 'gather' || a === 'build') {
      this.actionTime += dt;
      const s = (this.actionTime * (a === 'build' ? 2.6 : 2.0)) % 1;
      const swing = s < 0.55 ? -2.4 * MathU.smooth(s / 0.55) : -2.4 + 3.0 * MathU.smooth((s - 0.55) / 0.45);
      target.shRx = swing; target.elRx = -0.5; target.shLx = -0.5; target.elLx = -0.9;
      target.spineX = 0.18 + (s > 0.55 ? 0.15 : 0); target.hipLx = 0.2; target.hipRx = -0.25; target.knRx = 0.2;
    }
    const fast = a === 'gather' || a === 'build' || a === 'chop' || a === 'mine' || a === 'hoe' || a === 'jab' || a === 'cross' || a === 'hook' || a === 'heavyPunch' || a === 'slash' || a === 'slash2' || a === 'overhead' || a === 'thrust' || a === 'dodgeL' || a === 'dodgeR' || a === 'dodgeB' || a === 'hit';
    const k = Math.min(1, dt * (fast ? 26 : a === 'block' || a === 'guard' ? 18 : 12));
    const L = (n, axis, v) => { n.rot[axis] = MathU.lerp(n.rot[axis], v, k); };
    this.hips.pos[1] = MathU.lerp(this.hips.pos[1], target.hipY + bounce, k);
    L(this.spine, 0, target.spineX); L(this.spine, 1, target.spineY); L(this.spine, 2, target.spineZ);
    L(this.head, 0, target.headX); L(this.head, 1, target.headY);
    // shoulder rotation: x = swing forward (negative raises forward), z = raise sideways
    L(this.shL, 0, target.shLx); L(this.shL, 2, -Math.abs(target.shLz));
    L(this.shR, 0, target.shRx); L(this.shR, 2, Math.abs(target.shRz));
    L(this.elL, 0, target.elLx); L(this.elR, 0, target.elRx);
    L(this.hipL, 0, -target.hipLx); L(this.hipR, 0, -target.hipRx);
    L(this.knL, 0, target.knLx); L(this.knR, 0, target.knRx);
    if (this.lod === 0) { this._updateHands(a, k); this._updateFace(dt); }
  }
  /* ---------------- Part 21: combat poses ---------------- */
  replay(name) { this.anim = null; this.play(name); }
  _guardArms(T) {
    if (this.heldNode) { T.shRx = -0.75; T.elRx = -1.25; T.shRz = 0.15; T.shLx = -1.05; T.elLx = -1.9; T.shLz = -0.3; }
    else { T.shLx = -1.05; T.shRx = -0.95; T.shLz = -0.35; T.shRz = 0.35; T.elLx = -2.15; T.elRx = -2.05; }
    if (this.shieldNode) { T.shLx = -1.15; T.elLx = -1.45; T.shLz = -0.15; }
  }
  _combatPose(a, T, at, t) {
    // phase helper: 0 → wind-up (pull back), 1 → strike (fast), then back to the guard
    const ph = (wind, hit = 0.09, back = 0.3) => (at < wind ? -MathU.smooth(at / wind) : at < wind + hit ? -1 + 2 * MathU.smooth((at - wind) / hit) : at < wind + hit + back ? 1 - MathU.smooth((at - wind - hit) / back) : 0);
    const stance = () => { T.hipY = 0.93; T.hipLx = 0.32; T.hipRx = -0.12; T.knLx = 0.35; T.knRx = 0.42; T.spineX = 0.12; T.headX = -0.04; };
    stance(); this._guardArms(T);
    const breath = Math.sin(t * 2.4);
    if (a === 'guard') { T.spineX += breath * 0.015; T.hipY += breath * 0.004; }
    if (a === 'jab') { const v = ph(0.16); if (v > 0) { T.shLx = -1.5; T.shLz = -0.1; T.elLx = -2.1 + v * 2.0; T.spineY = -0.3 * v; } else { T.elLx = -2.15 - v * 0.15; T.spineY = 0.1 * -v; } }
    if (a === 'cross') { const v = ph(0.15); if (v > 0) { T.shRx = -1.5; T.shRz = 0.1; T.elRx = -2.05 + v * 1.95; T.spineY = 0.4 * v; T.hipRx = -0.12 - 0.2 * v; } else T.spineY = -0.15 * -v; }
    if (a === 'hook') { const v = ph(0.2, 0.1); T.shRx = -1.25; T.elRx = -1.65; T.shRz = 0.35 + (v > 0 ? 0.85 * v : 0); T.spineY = v > 0 ? 0.55 - 1.0 * v : 0.55 * -v; }
    if (a === 'heavyPunch') { const v = ph(0.42, 0.11, 0.42); if (v < 0) { T.spineY = -0.65 * -v; T.shRx = -0.4; T.elRx = -1.9; T.knLx = 0.5; T.hipY = 0.9; } else { T.spineY = 0.5 * v; T.shRx = -1.55; T.elRx = -2.0 + v * 1.9; T.spineX = 0.12 + 0.2 * v; T.hipLx = 0.32 + 0.35 * v; } }
    if (a === 'slash' || a === 'slash2') { const dir = a === 'slash' ? 1 : -1, v = ph(0.17, 0.1, 0.3); T.shRx = -1.25; T.elRx = -0.45; T.shRz = v < 0 ? 0.6 + 0.8 * -v * (dir > 0 ? 1 : -0.3) : 0.6 - 0.9 * v * dir; T.spineY = v < 0 ? 0.6 * -v * dir : -0.55 * v * dir; }
    if (a === 'overhead') { const v = ph(0.42, 0.11, 0.42); const r = v < 0 ? -1.4 - 1.5 * -v : -2.9 + 3.3 * v; T.shRx = r; T.shLx = r * 0.95; T.elRx = -0.3; T.elLx = -0.45; T.shLz = -0.1; T.shRz = 0.1; T.spineX = v > 0 ? 0.12 + 0.35 * v : 0.02; T.knLx = 0.4 + 0.2 * Math.max(0, v); }
    if (a === 'thrust') { const v = ph(0.18, 0.1, 0.32); T.shRx = -1.2; T.shLx = -1.25; T.elRx = v > 0 ? -1.5 + 1.3 * v : -1.5 - 0.3 * -v; T.elLx = T.elRx; T.shLz = -0.2; T.shRz = 0.2; T.spineX = 0.15 + 0.15 * Math.max(0, v); T.hipLx = 0.32 + 0.3 * Math.max(0, v); }
    if (a === 'block') {
      if (this.shieldNode) { T.shLx = -1.35; T.elLx = -1.2; T.shLz = -0.05; }
      else if (this.heldNode) { T.shRx = -1.35; T.elRx = -1.1; T.shRz = 0.55; T.shLx = -1.35; T.elLx = -1.1; T.shLz = -0.55; }
      else { T.shLx = -1.4; T.shRx = -1.4; T.shLz = -0.62; T.shRz = 0.62; T.elLx = -1.95; T.elRx = -1.95; }
      T.headX = 0.16; T.spineX = 0.2; T.hipY = 0.9; T.knLx = 0.45; T.knRx = 0.5;
    }
    if (a === 'dodgeL' || a === 'dodgeR') { const s = a === 'dodgeL' ? -1 : 1, v = Math.sin(Math.min(1, at / 0.36) * Math.PI); T.spineZ = -0.42 * s * v; T.hipY = 0.93 - 0.16 * v; T.hipLx = 0.5 * v; T.knLx = 0.8 * v; T.knRx = 0.8 * v; T.hipRx = 0.3 * v; T.shLz = -0.5 * v - 0.2; T.shRz = 0.5 * v + 0.2; }
    if (a === 'dodgeB') { const v = Math.sin(Math.min(1, at / 0.36) * Math.PI); T.spineX = -0.25 * v + 0.12; T.hipY = 0.93 - 0.12 * v; T.hipLx = -0.3 * v; T.hipRx = 0.45 * v; T.knRx = 0.6 * v; T.knLx = 0.4 * v; }
    if (a === 'hit') { const v = Math.sin(Math.min(1, at / 0.32) * Math.PI); T.spineX = 0.12 - 0.3 * v; T.headX = -0.3 * v; T.shLx -= 0.3 * v; T.shRx -= 0.3 * v; T.hipY = 0.93 - 0.03 * v; }
    if (a === 'stagger') { const w = Math.sin(at * 9) * Math.max(0, 1 - at / 0.8); T.spineX = -0.28 + w * 0.08; T.spineZ = w * 0.18; T.headX = -0.2; T.shLx = -0.4; T.shRx = -0.4; T.shLz = -0.9; T.shRz = 0.9; T.elLx = T.elRx = -0.3; T.hipY = 0.88; T.knLx = 0.55; T.knRx = 0.25; T.hipLx = -0.15; T.hipRx = 0.35; }
    if (a === 'recoverC') { T.headY = Math.sin(at * 14) * 0.18 * Math.max(0, 1 - at / 0.6); T.spineX = 0.18; T.headX = 0.12; }
    if (a === 'victory') { const k = Math.min(1, at * 3); T.shRx = -2.9 * k; T.shRz = 0.15; T.elRx = -0.3 - Math.max(0, Math.sin(at * 7)) * 0.4 * k; T.shLx = 0.1; T.elLx = -0.3; T.shLz = -0.25; T.spineX = -0.08; T.headX = -0.2; T.hipY = 0.98; T.hipLx = T.hipRx = 0; T.knLx = T.knRx = 0; }
    if (a === 'defeat') { const k = Math.min(1, at * 2.5); T.hipY = 0.98 - 0.38 * k; T.hipLx = 1.45 * k; T.knLx = 1.55 * k; T.hipRx = 0.2 * k; T.knRx = 1.95 * k; T.spineX = 0.5 * k; T.headX = 0.45 * k; T.shLx = T.shRx = -0.5 * k; T.elLx = T.elRx = -0.4 * k; T.shLz = -0.1; T.shRz = 0.1; }
  }
  /* ---------------- Part 20: hands and face ---------------- */
  _updateHands(a, k) {
    if (!this.fingR) return;
    const t = this.time, at = this.actionTime || 0;
    const two = a === 'chop' || a === 'mine' || a === 'hoe' || a === 'cower' || this.carry || (this.laden && (a === 'walk' || a === 'run'));
    let r = this.heldNode ? -1.35 : -0.22, l = -0.22;
    if (a === 'gather' || a === 'build' || a === 'chop' || a === 'mine' || a === 'hoe' || a === 'fish' || a === 'alert' || a === 'stir' || a === 'water' || a === 'drink' || a === 'eatStand' || a === 'eat') r = -1.35;
    if (a === 'pick' || a === 'plant') r = -0.5 - (Math.sin(at * 4.2) + 1) * 0.45;
    if (a === 'scoop') { r = -0.6; l = -0.6; }
    if (a === 'craft') { r = -0.7 + Math.sin(t * 7) * 0.3; l = -0.7 - Math.sin(t * 7 + 1.7) * 0.3; }
    if (a === 'door') r = 0.15;
    if (a === 'wave' || a === 'e_celebrate') { r = 0.1; l = 0.1; }
    if (two) l = -1.35;
    if (CharacterModel.COMBAT.has(a) && a !== 'victory' && a !== 'defeat' && a !== 'stagger' || a === 'stanceWalk') { r = -1.4; l = -1.4; } // Part 21: fists
    const kk = Math.min(1, k * 1.2);
    this.fingR.rot[0] = MathU.lerp(this.fingR.rot[0], r, kk);
    this.fingL.rot[0] = MathU.lerp(this.fingL.rot[0], l, kk);
  }
  /* expression in effect: a timed one (react), the one set by the owner (player / network), or one read from the animation */
  exprNow() {
    if (this.anim === 'sleep') return 'sleeping';
    if (this.exprT > this.time && this.exprTimed) return this.exprTimed;
    if (this.expr) return this.expr;
    const a = this.anim || '';
    if (a === 'sleep') return 'sleeping';
    if (a === 'talk') return 'talking';
    if (a === 'cower') return 'surprised';
    if (a === 'wave' || a === 'e_laugh' || a === 'e_celebrate' || a === 'e_dance' || a === 'e_victory' || a === 'e_clap') return 'happy';
    if (a === 'e_shrug') return 'confused';
    if (a === 'tiredWalk' || a === 'recover' || a === 'tiredIdle') return 'tired';
    if (a === 'hit' || a === 'stagger') return 'surprised';
    if (a === 'victory') return 'happy';
    if (a === 'defeat' || a === 'recoverC') return 'sad';
    return 'neutral';
  }
  react(expr, secs = 2) { this.exprTimed = expr; this.exprT = this.time + secs; }
  _updateFace(dt) {
    const F = this.face;
    if (!F) return;
    const t = this.time, ex = this.exprNow(), E = CharacterModel.EXPR[ex] || CharacterModel.EXPR.neutral;
    // blinking (a quick close every few seconds)
    if (!(this._blinkT > 0)) this._blinkT = 2 + Math.random() * 3;
    this._blinkT -= dt;
    let blink = 0;
    if (this._blinkT < 0.13) blink = Math.sin(Math.max(0, this._blinkT) / 0.13 * Math.PI);
    if (this._blinkT <= 0) this._blinkT = 2.2 + Math.random() * 3.2;
    let lid = Math.max(E.lid, blink), open = !!E.open;
    const talking = this.talking || ex === 'talking';
    if (talking) open = Math.sin(t * 13.5) + Math.sin(t * 8.3 + 1) > 0.35;
    if (ex === 'tired' && t % 9 < 1.4) { open = true; lid = Math.max(lid, 0.75); } // a yawn now and then
    const k = Math.min(1, dt * 12);
    const Lr = (n, i, v) => { n.rot[i] = MathU.lerp(n.rot[i], v, k); }, Lp = (n, i, v) => { n.pos[i] = MathU.lerp(n.pos[i], v, k); };
    Lr(F.browL, 2, E.bl); Lr(F.browR, 2, E.br); Lp(F.browL, 1, 0.2 + E.byl); Lp(F.browR, 1, 0.2 + E.byr);
    Lr(F.mL, 2, -E.ml); Lr(F.mR, 2, E.mr);
    F.cur = F.cur == null ? lid : MathU.lerp(F.cur, lid, Math.min(1, dt * 25));
    F.lids.visible = F.cur > 0.06;
    F.lids.pos[1] = 0.193 - F.cur * 0.045;
    F.open.visible = open;
    F.mL.visible = F.mR.visible = !open || ex !== 'surprised';
    this.exprShown = ex;
  }
  _faceRig(hair, skin, app) {
    const C = MathU.hex, lidCol = skin.map((v) => v * 0.9), J = (parent, pos, mesh) => { const n = new Node(mesh, { pos }); n.castShadow = false; parent.add(n); return n; };
    const bs = app.brows || 'natural';
    const brow = (sx) => this._mesh((g) => {
      if (bs === 'thick') g.box(0.076, 0.03, 0.022, hair, [0, 0, 0]);
      else if (bs === 'thin') g.box(0.066, 0.012, 0.02, hair, [0, 0, 0]);
      else if (bs === 'arched') { g.box(0.04, 0.016, 0.02, hair, [-sx * 0.016, -0.004, 0], [0, 0, sx * 0.25]); g.box(0.04, 0.016, 0.02, hair, [sx * 0.018, 0.002, 0], [0, 0, -sx * 0.2]); }
      else g.box(0.07, 0.02, 0.02, hair, [0, 0, 0]);
    });
    const browL = J(this.head, [-0.06, 0.2, 0.137], brow(-1)), browR = J(this.head, [0.06, 0.2, 0.137], brow(1));
    const lids = J(this.head, [0, 0.195, 0.134], this._mesh((g) => { for (const sx of [-1, 1]) g.box(0.066, 0.05, 0.012, lidCol, [sx * 0.055, 0, 0]); }));
    lids.visible = false;
    const mouth = J(this.head, [0, 0.038, 0.127], null), mc = [0.42, 0.18, 0.15];
    const mL = J(mouth, [0, 0, 0], this._mesh((g) => g.box(0.042, 0.017, 0.02, mc, [-0.021, 0, 0])));
    const mR = J(mouth, [0, 0, 0], this._mesh((g) => g.box(0.042, 0.017, 0.02, mc, [0.021, 0, 0])));
    const open = J(mouth, [0, -0.008, 0], this._mesh((g) => { g.box(0.05, 0.036, 0.02, [0.22, 0.06, 0.06], [0, 0, 0]); g.box(0.04, 0.009, 0.021, [0.95, 0.93, 0.88], [0, 0.025, 0]); }));
    open.visible = false;
    this.face = { browL, browR, lids, mL, mR, open, nodes: [browL, browR, lids, mouth] };
  }
  /* Part 20 LOD: 0 = full detail, 1 = mid (no face / finger updates, half-rate animation), 2 = far (detail hidden, quarter rate) */
  setLod(l) {
    if (this.lod === l) return;
    this.lod = l; this._lodN = 0; this._lodAcc = 0;
    if (this.detail) for (const n of this.detail) if (n !== this.face.lids) n.visible = l < 2;
    if (this.face) { if (l > 0) this.face.lids.visible = false; this.face.open.visible = false; this.face.mL.visible = this.face.mR.visible = true; }
  }
  static lodFor(dist) { return dist < CHAR_LOD.face ? 0 : dist < CHAR_LOD.mid ? 1 : 2; }
}
/* Part 20: one-shot / looping everyday actions and walking variants */
CharacterModel.ACTIONS = new Set(['chop', 'mine', 'hoe', 'pick', 'plant', 'scoop', 'drink', 'eatStand', 'craft', 'door', 'use']);
CharacterModel.GAITS = {
  sprint: { freq: 1.72, min: 6, amp: 1.12, knee: 0, arm: 1.0, elbow: -1.5, spine: 0.34, head: -0.14 },
  climb: { freq: 1.1, min: 2.2, amp: 0.7, knee: 0.45, arm: 0.7, elbow: -0.6, spine: 0.28, head: -0.15 },
  wade: { freq: 0.95, min: 2, amp: 0.5, knee: 0.3, arm: 0.35, elbow: -0.7, spine: 0.12, head: 0.05, armOut: 0.45 },
  tiredWalk: { freq: 1.0, min: 1.8, amp: 0.38, knee: 0.05, arm: 0.45, elbow: -0.12, spine: 0.2, head: 0.22 },
  stanceWalk: { freq: 1.25, min: 2, amp: 0.42, knee: 0.3, arm: 0, elbow: -2.0, spine: 0.14, head: -0.05, drop: 0.05, guard: true }, // Part 21: moving with the guard up
};
/* Part 21: combat poses (one-shot moves restart with replay()) */
/* Part 22: vehicle poses */
CharacterModel.RIDE = new Set(['drive', 'ride', 'pedal', 'paddle', 'passenger', 'fix', 'getIn']);
CharacterModel.COMBAT = new Set(['guard', 'jab', 'cross', 'hook', 'heavyPunch', 'slash', 'slash2', 'overhead', 'thrust', 'block', 'dodgeL', 'dodgeR', 'dodgeB', 'hit', 'stagger', 'recoverC', 'victory', 'defeat']);
/* face targets: brow tilt (left/right), brow lift (left/right), mouth corners (+ = up), lids (0 open … 1 closed), open mouth */
CharacterModel.EXPR = {
  neutral: { bl: 0, br: 0, byl: 0, byr: 0, ml: 0, mr: 0, lid: 0 },
  happy: { bl: -0.05, br: 0.05, byl: 0.006, byr: 0.006, ml: 0.38, mr: 0.38, lid: 0.18 },
  sad: { bl: 0.32, br: -0.32, byl: 0.004, byr: 0.004, ml: -0.32, mr: -0.32, lid: 0.28 },
  surprised: { bl: 0, br: 0, byl: 0.026, byr: 0.026, ml: 0, mr: 0, lid: 0, open: true },
  tired: { bl: 0.12, br: -0.12, byl: -0.006, byr: -0.006, ml: -0.1, mr: -0.1, lid: 0.55 },
  confused: { bl: 0.12, br: 0.05, byl: 0.02, byr: -0.006, ml: 0.2, mr: -0.15, lid: 0.05 },
  talking: { bl: 0, br: 0, byl: 0.004, byr: 0.004, ml: 0.08, mr: 0.08, lid: 0 },
  sleeping: { bl: 0, br: 0, byl: -0.004, byr: -0.004, ml: 0, mr: 0, lid: 1 },
};

/* =========================================================
   Part 6 models: animals, predators and enemies built from
   separate parts (body, head, legs, tail, wings) so they can
   be animated (walk cycles, grazing, alert heads, sleeping,
   flapping, swimming), plus item icons (meat, hide, tea,
   flashlight). Creature(...) returns { parts, layout }.
   ========================================================= */
const Creature = {
  /* ellipsoid: a sphere scaled per axis around its centre */
  ell(g, rad, seg, rings, col, p, sc) {
    const start = g.pos.length;
    g.sphere(rad, seg, rings, col, [0, 0, 0]);
    for (let i = start; i < g.pos.length; i += 3) { g.pos[i] = g.pos[i] * sc[0] + p[0]; g.pos[i + 1] = g.pos[i + 1] * sc[1] + p[1]; g.pos[i + 2] = g.pos[i + 2] * sc[2] + p[2]; }
    for (let i = start; i < g.nrm.length; i += 3) { const x = g.nrm[i] / sc[0], y = g.nrm[i + 1] / sc[1], z = g.nrm[i + 2] / sc[2], l = Math.hypot(x, y, z) || 1; g.nrm[i] = x / l; g.nrm[i + 1] = y / l; g.nrm[i + 2] = z / l; }
    return g;
  },
  build(sp, colOverride) {
    const m = sp.model, col = H(colOverride || m.col), belly = H(m.belly || m.col);
    switch (m.kind) {
      case 'bird': return Creature.bird(m, col, belly);
      case 'fish': return Creature.fish(m, col, belly);
      case 'turtle': return Creature.turtle(m, col, belly);
      case 'penguin': return Creature.penguin(m, col, belly);
      case 'biped': return Creature.biped(m, col);
      case 'crab': return Creature.crab(m, col);
      default: return Creature.quad(m, col, belly);
    }
  },
  quad(m, col, belly) {
    const L = m.len, Hh = m.h, W = m.w, bh = W * (m.low ? 0.55 : 0.9);
    const body = new GeoBuilder(); body.jitter = 0.02;
    body.cbox(W, bh, L, col, [0, Hh + bh / 2, 0]);
    body.cbox(W * 0.85, bh * 0.3, L * 0.8, belly, [0, Hh + bh * 0.12, 0]);
    if (m.spots) for (let i = 0; i < 8; i++) body.cbox(0.07, 0.02, 0.07, H(0x2a2018), [(i % 2 ? 1 : -1) * W * 0.3, Hh + bh + 0.005, -L * 0.4 + i * L * 0.1]);
    const leg = new GeoBuilder(), t = Math.max(0.05, W * 0.2);
    leg.box(t, Hh + 0.04, t, col, [0, -Hh, 0]);
    leg.box(t * 1.1, 0.05, t * 1.3, H(0x2a2420), [0, -Hh, 0.01]);
    const head = new GeoBuilder(), hs = m.head, n = m.neck;
    head.box(hs * 0.6, n + hs * 0.3, hs * 0.6, col, [0, 0, 0], [-0.5, 0, 0]);
    const hp = [0, n * 0.85, n * 0.5 + hs * 0.2];
    head.cbox(hs * 0.85, hs * 0.8, hs * 1.3, col, [hp[0], hp[1], hp[2]]);
    head.cbox(hs * 0.55, hs * 0.45, hs * 0.5, belly, [hp[0], hp[1] - hs * 0.15, hp[2] + hs * 0.75]);
    head.cbox(hs * 0.15, hs * 0.15, hs * 0.06, H(0x111111), [hs * 0.3, hp[1] + hs * 0.15, hp[2] + hs * 0.5]);
    head.cbox(hs * 0.15, hs * 0.15, hs * 0.06, H(0x111111), [-hs * 0.3, hp[1] + hs * 0.15, hp[2] + hs * 0.5]);
    if (m.ears) for (const s of [-1, 1]) head.cone(hs * 0.18, hs * (m.len < 0.5 ? 1.1 : 0.55), 4, col, [s * hs * 0.28, hp[1] + hs * 0.35, hp[2] - hs * 0.2], [0, 0, -s * 0.2]);
    if (m.antlers) for (const s of [-1, 1]) { head.cylinder(0.025, 0.02, 0.45, 4, H(0xd8c8a0), [s * hs * 0.25, hp[1] + hs * 0.35, hp[2] - hs * 0.2], [0, 0, -s * 0.45]); head.cylinder(0.02, 0.015, 0.2, 4, H(0xd8c8a0), [s * hs * 0.55, hp[1] + hs * 0.6, hp[2] - hs * 0.2], [0.6, 0, -s * 0.2]); }
    if (m.horns) for (const s of [-1, 1]) head.cone(0.05, 0.3, 5, H(0x5a5048), [s * hs * 0.22, hp[1] + hs * 0.35, hp[2] - hs * 0.3], [-0.9, 0, -s * 0.3]);
    if (m.tusks) for (const s of [-1, 1]) head.cone(0.025, 0.12, 4, H(0xf0ead8), [s * hs * 0.25, hp[1] - hs * 0.2, hp[2] + hs * 0.8], [-1.2, 0, 0]);
    const tail = new GeoBuilder(), tl = m.tail || 0.1;
    tail.box(m.bushy ? 0.12 : 0.05, m.bushy ? 0.12 : 0.05, tl, col, [0, -0.04, -tl], [-0.5, 0, 0]);
    if (m.bushy) tail.cbox(0.1, 0.1, 0.1, belly, [0, -tl * 0.45, -tl * 0.95]);
    const hx = W * 0.32, hz = L * 0.38;
    return {
      parts: { body, head, leg, tail },
      layout: { legs: [[-hx, Hh + 0.04, hz], [hx, Hh + 0.04, hz], [-hx, Hh + 0.04, -hz], [hx, Hh + 0.04, -hz]], head: [0, Hh + bh * 0.75, L / 2 - 0.02], tail: [0, Hh + bh * 0.75, -L / 2], height: Hh + bh, len: L, quad: true },
    };
  },
  bird(m, col, wingCol) {
    const L = m.len;
    const body = new GeoBuilder();
    Creature.ell(body, L * 0.42, 7, 5, col, [0, L * 0.55, 0], [1, 0.9, 1.5]);
    const head = new GeoBuilder();
    head.sphere(L * 0.24, 6, 4, col, [0, 0, 0]);
    head.cone(L * 0.07, m.owl ? L * 0.12 : L * 0.35, 4, H(m.owl ? 0x8a7a5a : 0xe8a030), [0, -L * 0.03, L * 0.2], [Math.PI / 2, 0, 0]);
    if (m.owl) for (const s of [-1, 1]) head.sphere(L * 0.07, 5, 3, H(0xf0c020), [s * L * 0.09, L * 0.05, L * 0.2]);
    const wing = new GeoBuilder();
    wing.box(L * 0.7, 0.02, L * 0.55, H(m.wing), [L * 0.35, 0, 0]);
    const leg = new GeoBuilder();
    leg.box(0.02, L * 0.35, 0.02, H(0xe8a030), [0, -L * 0.35, 0]);
    return { parts: { body, head, wing, leg }, layout: { legs: [[-L * 0.12, L * 0.35, 0], [L * 0.12, L * 0.35, 0]], wings: [[L * 0.3, L * 0.65, 0], [-L * 0.3, L * 0.65, 0]], head: [0, L * 0.85, L * 0.45], height: L, len: L, bird: true } };
  },
  fish(m, col, belly) {
    const L = m.len;
    const body = new GeoBuilder();
    Creature.ell(body, L * 0.22, 7, 5, col, [0, 0, 0], [0.6, 0.9, 2.2]);
    Creature.ell(body, L * 0.18, 6, 4, belly, [0, -L * 0.05, 0.02], [0.5, 0.6, 1.8]);
    const tail = new GeoBuilder();
    tail.box(0.02, L * 0.3, L * 0.25, col, [0, -L * 0.15, -L * 0.25]);
    return { parts: { body, tail }, layout: { tail: [0, 0, -L * 0.42], height: 0.2, len: L, fish: true } };
  },
  turtle(m, col, belly) {
    const L = m.len;
    const body = new GeoBuilder();
    Creature.ell(body, L * 0.5, 8, 4, col, [0, 0.12, 0], [1, 0.45, 1.2]);
    body.cbox(L * 0.85, 0.06, L * 1.0, belly, [0, 0.1, 0]);
    const head = new GeoBuilder();
    head.sphere(L * 0.14, 6, 4, H(0x8a9a5a), [0, 0, L * 0.12]);
    const leg = new GeoBuilder();
    leg.box(L * 0.32, 0.04, L * 0.16, H(0x8a9a5a), [-L * 0.16, -0.05, 0]);
    const hx = L * 0.4, hz = L * 0.35;
    return { parts: { body, head, leg }, layout: { legs: [[-hx, 0.12, hz], [hx, 0.12, hz], [-hx, 0.12, -hz], [hx, 0.12, -hz]], legRotY: true, head: [0, 0.14, L * 0.55], height: 0.35, len: L, turtle: true } };
  },
  penguin(m, col, belly) {
    const L = m.len;
    const body = new GeoBuilder();
    Creature.ell(body, L * 0.32, 7, 5, col, [0, L * 0.5, 0], [1, 1.6, 1]);
    Creature.ell(body, L * 0.26, 7, 5, belly, [0, L * 0.45, L * 0.08], [1, 1.5, 1]);
    const head = new GeoBuilder();
    head.sphere(L * 0.2, 6, 4, col, [0, 0, 0]);
    head.cone(L * 0.05, L * 0.16, 4, H(0xe8a030), [0, -L * 0.02, L * 0.16], [Math.PI / 2, 0, 0]);
    const wing = new GeoBuilder();
    wing.box(0.04, L * 0.45, L * 0.18, col, [0, -L * 0.45, 0]);
    const leg = new GeoBuilder();
    leg.box(L * 0.12, 0.04, L * 0.18, H(0xe8a030), [0, -L * 0.12, 0.04]);
    return { parts: { body, head, wing, leg }, layout: { legs: [[-L * 0.12, L * 0.12, 0], [L * 0.12, L * 0.12, 0]], wings: [[L * 0.3, L * 0.85, 0], [-L * 0.3, L * 0.85, 0]], flipper: true, head: [0, L * 1.05, 0], height: L * 1.2, len: L * 0.6, penguin: true } };
  },
  biped(m, col) {
    const h = m.h, eye = H(m.eye);
    const body = new GeoBuilder(); body.jitter = m.ghost ? 0 : 0.05;
    if (m.ghost) { body.cone(h * 0.32, h * 0.75, 7, col, [0, h * 0.05, 0]); body.sphere(h * 0.22, 7, 5, col, [0, h * 0.7, 0]); }
    else { body.cbox(h * 0.42, h * 0.38, h * 0.26, col, [0, h * 0.62, 0]); body.cbox(h * 0.3, h * 0.14, h * 0.2, col.map((v) => v * 0.8), [0, h * 0.4, 0]); }
    const head = new GeoBuilder();
    if (!m.ghost) head.cbox(h * 0.2, h * 0.18, h * 0.18, col, [0, h * 0.09, 0]);
    head.cbox(h * 0.05, h * 0.03, h * 0.02, eye, [h * 0.05, h * 0.1, h * 0.09]);
    head.cbox(h * 0.05, h * 0.03, h * 0.02, eye, [-h * 0.05, h * 0.1, h * 0.09]);
    const leg = new GeoBuilder();
    leg.box(h * 0.12, h * 0.36, h * 0.12, col.map((v) => v * 0.85), [0, -h * 0.36, 0]);
    const arm = new GeoBuilder();
    arm.box(h * 0.1, h * 0.38, h * 0.1, col.map((v) => v * 0.9), [0, -h * 0.38, 0]);
    arm.cbox(h * 0.14, h * 0.12, h * 0.14, col.map((v) => v * 0.75), [0, -h * 0.4, 0]);
    return {
      parts: { body, head, leg: m.ghost ? null : leg, arm },
      layout: { legs: m.ghost ? [] : [[-h * 0.1, h * 0.36, 0], [h * 0.1, h * 0.36, 0]], arms: [[-h * 0.27, h * 0.78, 0], [h * 0.27, h * 0.78, 0]], head: [0, h * 0.81, 0], height: h, len: h * 0.3, biped: true, ghost: !!m.ghost },
    };
  },
  crab(m, col) {
    const L = m.len;
    const body = new GeoBuilder();
    Creature.ell(body, L * 0.42, 8, 4, col, [0, L * 0.32, 0], [1.3, 0.5, 1]);
    body.cbox(0.06, 0.12, 0.06, H(0x111111), [L * 0.12, L * 0.5, L * 0.36]);
    body.cbox(0.06, 0.12, 0.06, H(0x111111), [-L * 0.12, L * 0.5, L * 0.36]);
    const leg = new GeoBuilder();
    leg.box(L * 0.45, 0.07, 0.07, col.map((v) => v * 0.8), [0, -0.035, 0]);
    leg.box(0.07, L * 0.3, 0.07, col.map((v) => v * 0.8), [L * 0.42, -L * 0.3, 0]);
    const arm = new GeoBuilder();
    arm.box(0.12, 0.12, L * 0.4, col, [0, 0, 0]);
    arm.cbox(L * 0.22, L * 0.12, L * 0.28, col.map((v) => v * 1.1), [0, 0.05, L * 0.45]);
    const legs = [];
    for (let i = 0; i < 3; i++) { const z = (i - 1) * L * 0.22; legs.push([L * 0.4, L * 0.3, z, 0]); legs.push([-L * 0.4, L * 0.3, z, Math.PI]); }
    return { parts: { body, leg, arm }, layout: { legs, legRotY: true, arms: [[L * 0.3, L * 0.35, L * 0.35], [-L * 0.3, L * 0.35, L * 0.35]], clawArms: true, height: L * 0.6, len: L * 0.6, crab: true } };
  },
};

Object.assign(Models, {
  meatRaw() { const g = new GeoBuilder(); Creature.ell(g, 0.18, 7, 4, H(0xb03a3a), [0, 0.1, 0], [1.3, 0.6, 1]); g.cylinder(0.03, 0.03, 0.2, 5, H(0xf0e8d8), [0.18, 0.1, 0], [0, 0, Math.PI / 2]); return g; },
  meatCooked() { const g = new GeoBuilder(); Creature.ell(g, 0.18, 7, 4, H(0x7a3a1a), [0, 0.1, 0], [1.3, 0.6, 1]); g.cylinder(0.03, 0.03, 0.2, 5, H(0xf0e8d8), [0.18, 0.1, 0], [0, 0, Math.PI / 2]); return g; },
  hideItem() { const g = new GeoBuilder(); g.box(0.5, 0.03, 0.36, H(0x8a6a4a), [0, 0, 0], [0, 0.3, 0.05]); g.box(0.3, 0.035, 0.2, H(0x6a4a2e), [0.05, 0.01, 0.02], [0, 0.3, 0.05]); return g; },
  teaItem() { const g = Models.bottle ? Models.bottle() : new GeoBuilder(); g.cylinder(0.075, 0.075, 0.2, 8, H(0x8a5a2a), [0, 0.02, 0]); return g; },
  flashlightItem() { const g = new GeoBuilder(); g.cylinder(0.05, 0.05, 0.35, 8, H(0x2a2e34), [0, 0, 0]); g.cylinder(0.08, 0.06, 0.12, 8, H(0x3a3e44), [0, 0.35, 0]); g.cylinder(0.07, 0.07, 0.01, 8, H(0xfff6c0), [0, 0.47, 0]); return g; },
  supplyDrop() { const g = new GeoBuilder(); g.box(1.1, 0.9, 1.1, H(0x5a6a3a), [0, 0, 0]); g.box(1.14, 0.12, 1.14, H(0x3a4a2a), [0, 0.45, 0]); g.cbox(0.3, 0.3, 0.02, H(0xe8e2d0), [0, 0.55, 0.56]); g.cylinder(0.02, 0.02, 1.2, 4, H(0xe8e2d0), [0.45, 0.9, 0.45]); g.box(1.6, 0.04, 1.6, H(0xd84a2a), [0, 2.05, 0], [0.2, 0.3, 0.1]); return g; },
  mysteryOrb() { const g = new GeoBuilder(); g.sphere(0.35, 8, 6, H(0x9ad8ff), [0, 0, 0]); for (let i = 0; i < 4; i++) g.box(0.06, 0.6, 0.06, H(0x6aa8e0), [Math.cos(i * 1.57) * 0.6, -0.3, Math.sin(i * 1.57) * 0.6], [0.3 * Math.sin(i), 0, 0.3 * Math.cos(i)]); return g; },
});

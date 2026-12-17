/* =========================================================
   GeoBuilder: builds flat-shaded, vertex-coloured low-poly
   geometry from primitives, merged into a single mesh.
   ========================================================= */
class GeoBuilder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
    this.jitter = 0;
    this._rng = MathU.rng(7);
  }
  _tri(m, a, b, c, color) {
    const A = m ? M4.transformPoint(m, a) : a;
    const B = m ? M4.transformPoint(m, b) : b;
    const C = m ? M4.transformPoint(m, c) : c;
    const n = V3.norm(V3.cross(V3.sub(B, A), V3.sub(C, A)));
    let col = color;
    if (this.jitter) {
      const j = (this._rng() - 0.5) * this.jitter;
      col = [MathU.clamp(color[0] + j, 0, 1), MathU.clamp(color[1] + j, 0, 1), MathU.clamp(color[2] + j, 0, 1)];
    }
    for (const P of [A, B, C]) {
      this.pos.push(P[0], P[1], P[2]);
      this.nrm.push(n[0], n[1], n[2]);
      this.col.push(col[0], col[1], col[2]);
    }
  }
  _quad(m, a, b, c, d, color) {
    this._tri(m, a, b, c, color);
    this._tri(m, a, c, d, color);
  }
  static mat(p, r, s) {
    return M4.compose(p || [0, 0, 0], r || [0, 0, 0], s == null ? 1 : s);
  }
  box(w, h, d, color, p, r, s) {
    const m = GeoBuilder.mat(p, r, s);
    const x = w / 2, z = d / 2;
    const v = [
      [-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z],
      [-x, 0, -z], [x, 0, -z], [x, h, -z], [-x, h, -z],
    ];
    this._quad(m, v[0], v[1], v[2], v[3], color); // front
    this._quad(m, v[5], v[4], v[7], v[6], color); // back
    this._quad(m, v[4], v[0], v[3], v[7], color); // left
    this._quad(m, v[1], v[5], v[6], v[2], color); // right
    this._quad(m, v[3], v[2], v[6], v[7], color); // top
    this._quad(m, v[4], v[5], v[1], v[0], color); // bottom
    return this;
  }
  // centred box (origin in the middle)
  cbox(w, h, d, color, p = [0, 0, 0], r, s) {
    return this.box(w, h, d, color, [p[0], p[1] - h / 2, p[2]], r, s);
  }
  cylinder(rb, rt, h, seg, color, p, r, s, caps = true) {
    const m = GeoBuilder.mat(p, r, s);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = [c0 * rb, 0, s0 * rb], b1 = [c1 * rb, 0, s1 * rb];
      const t0 = [c0 * rt, h, s0 * rt], t1 = [c1 * rt, h, s1 * rt];
      if (rt > 0.0001) this._quad(m, b0, t0, t1, b1, color);
      else this._tri(m, b0, t0, b1, color);
      if (caps) {
        this._tri(m, [0, 0, 0], b0, b1, color);
        if (rt > 0.0001) this._tri(m, [0, h, 0], t1, t0, color);
      }
    }
    return this;
  }
  cone(r, h, seg, color, p, rot, s) {
    return this.cylinder(r, 0, h, seg, color, p, rot, s);
  }
  // low-poly sphere (lat/long), optional squash
  sphere(rad, seg, rings, color, p, r, s, sy = 1) {
    const m = GeoBuilder.mat(p, r, s);
    const pt = (i, j) => {
      const th = (j / rings) * Math.PI, ph = (i / seg) * Math.PI * 2;
      return [Math.sin(th) * Math.cos(ph) * rad, Math.cos(th) * rad * sy, Math.sin(th) * Math.sin(ph) * rad];
    };
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < seg; i++) {
        const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
        if (j === 0) this._tri(m, a, c, d, color);
        else if (j === rings - 1) this._tri(m, a, b, c, color);
        else this._quad(m, a, b, c, d, color);
      }
    return this;
  }
  // irregular rock: sphere with deterministic noisy radius
  rock(rad, color, p, r, s, seed = 1, sy = 0.7) {
    const m = GeoBuilder.mat(p, r, s);
    const rng = MathU.rng(seed);
    const seg = 7, rings = 5;
    const radii = [];
    for (let j = 0; j <= rings; j++) { radii[j] = []; for (let i = 0; i <= seg; i++) radii[j][i] = rad * (0.75 + rng() * 0.45); }
    for (let j = 0; j <= rings; j++) radii[j][seg] = radii[j][0];
    const pt = (i, j) => {
      const th = (j / rings) * Math.PI, ph = (i / seg) * Math.PI * 2, rr = radii[j][i];
      return [Math.sin(th) * Math.cos(ph) * rr, Math.cos(th) * rr * sy, Math.sin(th) * Math.sin(ph) * rr];
    };
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < seg; i++) {
        const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
        if (j === 0) this._tri(m, a, c, d, color);
        else if (j === rings - 1) this._tri(m, a, b, c, color);
        else this._quad(m, a, b, c, d, color);
      }
    return this;
  }
  // flat leaf / frond: tapered quad strip drooping along local +X
  frond(len, width, droop, color, p, r, s) {
    const m = GeoBuilder.mat(p, r, s);
    const n = 4;
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = t * len, y = -droop * t * t, w = width * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.1)) * 0.5;
      const L = [x, y, -w], R = [x, y, w], C = [x, y + 0.04, 0];
      if (prev) {
        this._quad(m, prev.L, L, C, prev.C, color);
        this._quad(m, prev.C, C, R, prev.R, color);
        // underside
        this._quad(m, prev.C, C, L, prev.L, color);
        this._quad(m, prev.R, R, C, prev.C, color);
      }
      prev = { L, R, C };
    }
    return this;
  }
  append(other, p, r, s) {
    const m = GeoBuilder.mat(p, r, s);
    for (let i = 0; i < other.pos.length; i += 3) {
      const P = M4.transformPoint(m, [other.pos[i], other.pos[i + 1], other.pos[i + 2]]);
      const N = V3.norm(M4.transformDir(m, [other.nrm[i], other.nrm[i + 1], other.nrm[i + 2]]));
      this.pos.push(P[0], P[1], P[2]);
      this.nrm.push(N[0], N[1], N[2]);
      this.col.push(other.col[i], other.col[i + 1], other.col[i + 2]);
    }
    return this;
  }
  get vertexCount() { return this.pos.length / 3; }
}

/* =========================================================
   PlayerCamera: third-person orbit camera (mouse look, zoom,
   over-the-shoulder offset), terrain & building collision and
   centre-screen aim ray used for building placement.
   ========================================================= */
class PlayerCamera {
  constructor(game) {
    this.game = game;
    const s0 = game.save.settings;
    this.yaw = Math.PI; this.pitch = 0.25; this.dist = s0.camDist || 5.5; this.targetDist = this.dist;
    this.speedFov = 0; this.lastLook = 0;
    this.pos = [0, 5, 0]; this.target = [0, 0, 0];
    this.shoulder = 0.45;
  }
  get forward() { return [Math.sin(this.yaw), 0, Math.cos(this.yaw)]; }
  /* Part 13: camera sensitivity (all inputs) × horizontal / vertical sensitivity; mouse/stick/swipe speeds are applied by Input */
  onMouse(dx, dy) {
    const s = this.game.save.settings;
    const k = 0.0024 * s.sensitivity;
    if (dx || dy) this.lastLook = this.game.time;
    this.yaw -= dx * k * s.sensX;
    this.pitch = MathU.clamp(this.pitch + dy * k * s.sensY * (s.invertY ? -1 : 1), -0.55, 1.2);
  }
  zoom(d) { this.targetDist = MathU.clamp(this.targetDist + d, 2.2, 10); }
  update(dt, player) {
    const s = this.game.save.settings;
    this.shoulder = { left: -0.45, center: 0, right: 0.45 }[s.shoulder] ?? 0.45;
    // optional: swing behind the survivor while walking without touching the mouse
    if (s.camRecenter && !s.reduceCamera && player.yaw !== undefined && player.moving && this.game.time - this.lastLook > 2) this.yaw = MathU.angleLerp(this.yaw, player.yaw, Math.min(1, dt * 1.5));
    this.dist = MathU.lerp(this.dist, this.targetDist, Math.min(1, dt * 8));
    const head = [player.pos[0], player.pos[1] + (player.crouch ? 1.15 : 1.6) + (this.bump || 0), player.pos[2]]; // Part 22: the chase camera rides the suspension a little
    const yaw = this.yaw + (this.lookBack ? Math.PI : 0); // Part 22: look behind while driving
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const tgt = [head[0] - right[0] * this.shoulder, head[1], head[2] - right[2] * this.shoulder];
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const back = [-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp];
    // shorten against terrain and buildings
    let d = this.dist;
    const W = this.game.world;
    for (let i = 1; i <= 28; i++) {
      const t = (i / 28) * this.dist;
      const p = V3.add(tgt, V3.scale(back, t));
      if (p[1] < W.heightAt(p[0], p[2]) + 0.35 || this._insideStructure(p)) { d = Math.max(0.6, t - 0.35); break; }
    }
    this.actualDist = d;
    const want = V3.add(tgt, V3.scale(back, d));
    want[1] = Math.max(want[1], W.heightAt(want[0], want[2]) + 0.3);
    const k = Math.min(1, dt * (40 - 34 * s.camSmooth)); // Part 13: camera smoothing
    this.pos = [MathU.lerp(this.pos[0], want[0], k), MathU.lerp(this.pos[1], want[1], k), MathU.lerp(this.pos[2], want[2], k)];
    this.target = tgt;
  }
  _insideStructure(p) {
    for (const c of this.game.world.nearbyColliders(p[0], p[2], 1)) {
      if (!c.owner || c.type !== 'box' || p[1] < c.y0 || p[1] > c.y1 + 1.2) continue;
      const ca = Math.cos(c.rot), sa = Math.sin(c.rot), dx = p[0] - c.x, dz = p[2] - c.z;
      if (Math.abs(ca * dx - sa * dz) < c.hw + 0.2 && Math.abs(sa * dx + ca * dz) < c.hd + 0.2) return true;
    }
    return false;
  }
  snap(player) { this.dist = this.targetDist; this.update(1, player); this.update(1, player); }
  get cam() { return { pos: this.pos, target: this.target, fov: ((this.game.save.settings.fov + (this.speedFov || 0)) * Math.PI) / 180, near: 0.1, far: 1500 }; }
  // aim ray from camera through screen centre
  rayHit(maxD = 16) {
    const dir = V3.norm(V3.sub(this.target, this.pos));
    const W = this.game.world;
    let prev = this.target;
    for (let t = 0; t < maxD; t += 0.2) {
      const p = V3.add(this.target, V3.scale(dir, t));
      const g = W.groundAt(p[0], p[2], p[1]);
      if (p[1] <= g) return [p[0], g, p[2]];
      prev = p;
    }
    return [prev[0], W.groundAt(prev[0], prev[2], prev[1]), prev[2]];
  }
}


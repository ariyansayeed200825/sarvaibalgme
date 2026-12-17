/* =========================================================
   DayNightManager: game clock, day counter, sun/moon path,
   dynamic sky colours, lighting, fog and ambience.
   ========================================================= */
class DayNightManager {
  constructor(game) {
    this.game = game;
    this.time = 8; // hours
    this.day = 1;
    this.onNewDay = null;
  }
  /* Part 16: sunrise / sunset move with the season (12 h days at the equinox) */
  get sunrise() { const S = this.game.seasons; return S && this.game.world && this.game.world.def ? S.sunrise() : 6; }
  get sunset() { const S = this.game.seasons; return S && this.game.world && this.game.world.def ? S.sunset() : 18; }
  get phase() {
    const h = this.time, sr = this.sunrise, ss = this.sunset;
    if (h >= sr - 1 && h < sr + 1.5) return 'Sunrise';
    if (h >= sr + 1.5 && h < ss - 0.5) return 'Day';
    if (h >= ss - 0.5 && h < ss + 2) return 'Sunset';
    return 'Night';
  }
  get isNight() { return this.time < this.sunrise - 0.5 || this.time > this.sunset + 2; }
  /* solar time: maps the clock so the sun rises at `sunrise` and sets at `sunset` (6 and 18 on the sun's path) */
  solarTime(t = this.time) {
    const sr = this.sunrise, ss = this.sunset, L = ss - sr;
    if (t >= sr && t <= ss) return 6 + ((t - sr) / L) * 12;
    const n = 24 - L, k = ((t - ss + 24) % 24) / n;
    return (18 + k * 12) % 24;
  }
  clockString() {
    const h = Math.floor(this.time), m = Math.floor((this.time - h) * 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }
  update(dt) {
    const mins = this.game.dayMinutes();
    this.time += dt * (24 / (mins * 60));
    if (this.time >= 24) {
      this.time -= 24;
      this.day++;
      if (this.onNewDay) this.onNewDay(this.day);
    }
    this.apply();
  }
  skipTo(hour) {
    if (hour <= this.time) { this.day++; if (this.onNewDay) this.onNewDay(this.day); }
    this.time = hour;
    this.apply();
  }
  apply(skyOverride) {
    const env = this.game.renderer.env;
    const ang = ((this.solarTime() - 6) / 24) * Math.PI * 2; // sunrise at 6, noon at 12 on the sun's path (Part 16: seasonal day length)
    const sun = V3.norm([Math.cos(ang) * 0.85, Math.sin(ang) + 0.1, 0.35]);
    const moon = V3.norm([-sun[0], -sun[1] + 0.25, -0.3]);
    const s = sun[1];
    const day = MathU.smooth(MathU.clamp((s + 0.1) / 0.4, 0, 1));
    const golden = MathU.clamp(1 - Math.abs(s - 0.04) / 0.24, 0, 1);
    const night = 1 - MathU.smooth(MathU.clamp((s + 0.25) / 0.22, 0, 1));
    const base = skyOverride || (this.game.world && this.game.world.def ? this.game.world.def.sky : ISLANDS[0].sky);
    const nightZ = [0.012, 0.02, 0.06], nightH = [0.04, 0.06, 0.13];
    const goldZ = [0.28, 0.33, 0.58], goldH = [1.0, 0.56, 0.32];
    let zen = MathU.lerpColor(nightZ, base.zenith, day), hor = MathU.lerpColor(nightH, base.horizon, day);
    zen = MathU.lerpColor(zen, goldZ, golden * 0.6); hor = MathU.lerpColor(hor, goldH, golden * 0.75);
    env.zenith = zen; env.horizon = hor; env.fogCol = hor;
    env.skySun = sun; env.moonDir = moon; env.night = night;
    // dominant light: sun by day, moon by night
    if (s > -0.02) {
      env.sunDir = V3.norm([sun[0], Math.max(sun[1], 0.03), sun[2]]);
      const warm = MathU.lerpColor([1.6, 1.45, 1.25], [1.7, 0.85, 0.45], golden);
      env.sunCol = V3.scale(warm, day);
    } else {
      env.sunDir = moon[1] > 0.05 ? moon : V3.norm([moon[0], 0.3, moon[2]]);
      env.sunCol = V3.scale([0.09, 0.12, 0.22], night);
    }
    env.skyAmb = MathU.lerpColor([0.035, 0.05, 0.1], [0.42, 0.5, 0.62], day);
    env.groundAmb = MathU.lerpColor([0.02, 0.02, 0.035], [0.32, 0.28, 0.22], day);
    env.sunTint = MathU.lerpColor([1, 0.85, 0.6], [1, 0.45, 0.2], golden);
    env.fogNear = MathU.lerp(60, 130, day);
    env.fogFar = MathU.lerp(260, 420, day);
    if (this.game.audio) this.game.audio.night = night;
    // clouds pick up sky colour
    if (this.game.world) for (const c of this.game.world.clouds) c.tint = MathU.lerpColor([0.35, 0.4, 0.55], [1, 1, 1], day).map((v, i) => v + golden * [0.3, 0.05, -0.1][i]);
  }
  serialize() { return { time: this.time, day: this.day }; }
}

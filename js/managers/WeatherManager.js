/* =========================================================
   WeatherManager (Part 6, extended in Part 16): island climate,
   weather states and transitions, visibility/fog/lighting, rain,
   snow, sand and ash particles, lightning, wind, the environment
   (wet ground and puddles, snow cover, flooding) and the player's
   body temperature, wetness, exposure and shelter.

   Part 16:
   - weather follows the rules in climatedata.js (transition graph ×
     island × season × time of day × temperature); a seeded plan of
     the next ~36 game hours is kept and the forecast shows exactly
     that plan (world events can still interrupt it)
   - smooth transitions (~25 s), smoothed wind with gusts
   - ground wetness, puddles, snow cover and temporary flooding of
     low-lying ground respond to the weather over time
   - air temperature includes the season; rain falls as snow where
     it is below freezing (mountain heights)
   - early warnings before severe weather arrives
   - lightning is visual + thunder (no damage to buildings)

   Effects on the existing survival stats:
   - cold body (< 35.5 °C): stamina regenerates slower, food
     burns faster; freezing (< 34.5 °C): health drains
   - hot body (> 37.8 °C): thirst drains faster; heatstroke
     (> 38.8 °C): health drains, stamina capped
   - toxic ash outside a shelter hurts; storms put out exposed
     fires; strong wind slows you down
   Warmth: campfires, torches, shelter (roof overhead or cave),
   herbal tea, being in a vehicle. Wet clothes make you colder.
   A fire or a roof always stops you freezing (fairness floor).
   ========================================================= */
const WX_SEVERE = { storm: 1, snowstorm: 1, gale: 1, sandstorm: 1, heatwave: 1, ashfall: 1 };
class WeatherManager {
  constructor(game) {
    this.game = game;
    this.type = 'clear'; this.prev = 'clear'; this.blend = 1;
    this.until = 0;
    this.forced = null;
    this.body = 36.8; this.wet = 0; this.warmUntil = 0;
    this.air = 20; this.felt = 20; this.sheltered = false;
    this.flash = 0;
    this._t = 0;
    // Part 16
    this.queue = []; this.rs = 1;
    this.wind = 0.3; this.ground = 0; this.snowCover = 0; this.flood = 0;
    this.coldExp = 0; this.heatExp = 0;
    this.transSecs = 25;
    this.floodBoost = 0; // natural flood event raises the maximum
  }
  hours() { const d = this.game.dayNight; return d.day * 24 + d.time; }
  get def() { return WEATHER_TYPES[this.type]; }
  get island() { return this.game.world.def && this.game.world.def.id; }
  get seasonLen() { return (this.game.seasons && this.game.seasons.len) || GAME_CFG.seasonDays || 25; }
  /* rule-based pick of the weather that follows the current one (kept for older callers) */
  pick(island, rand = Math.random()) {
    const st = { rs: Math.floor(rand * 4294967296) | 0 }, H = this.hours();
    return Climate.next(st, island, this.type, Climate.seasonIdxAt(H, this.seasonLen), H % 24, GAME_CFG.weatherFrequency);
  }
  /* restore from a save; every field is checked so a damaged save cannot break the weather */
  restore(d) {
    const num = (v, a, b, def) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def);
    this.forced = null; this.blend = 1;
    const same = d && (!d.island || !this.game.world.def || d.island === this.game.world.def.id);
    if (d) {
      this.type = WEATHER_TYPES[d.type] ? d.type : 'clear';
      this.until = num(d.until, 0, 1e7, 0); this.body = num(d.body, 33, 40, 36.8); this.wet = num(d.wet, 0, 100, 0);
      this.warmUntil = num(d.warmUntil, 0, 1e7, 0); this.forced = typeof d.forced === 'string' ? d.forced : null;
      this.rs = Number.isInteger(d.rs) ? d.rs : (Math.random() * 2147483647) | 0;
      // a plan entry must be a real weather type lasting at most 12 h, following on from the one before it
      this.queue = [];
      if (same && Array.isArray(d.queue)) {
        let last = this.until;
        for (const s of d.queue) {
          if (!s || !WEATHER_TYPES[s.type] || !Number.isFinite(s.start) || !Number.isFinite(s.end) || s.end <= s.start || s.end - s.start > 12 || Math.abs(s.start - last) > 1) break;
          this.queue.push({ type: s.type, start: s.start, end: s.end }); last = s.end;
          if (this.queue.length >= 40) break;
        }
      }
      this.ground = same ? num(d.ground, 0, 1, 0) : 0; this.snowCover = same ? num(d.snowCover, 0, 1, 0) : 0; this.flood = same ? num(d.flood, 0, 1, 0) : 0;
      this.wind = num(d.wind, 0, 2, 0.3); this.prev = WEATHER_TYPES[d.prev] ? d.prev : this.type; this.blend = num(d.blend, 0, 1, 1);
    } else {
      this.type = 'clear'; this.until = 0; this.body = 36.8; this.wet = 0; this.warmUntil = 0;
      this.queue = []; this.rs = (Math.random() * 2147483647) | 0; this.ground = 0; this.snowCover = 0; this.flood = 0; this.wind = 0.3; this.prev = 'clear';
    }
    if (!same) this.prev = this.type;
    this.floodBoost = 0; this.eventTemp = 0;
    this._alerted = null; this._warned = null;
  }
  /* Part 8: protective clothing slowly wears while it protects you (1 point per 2 game-minutes of real time) */
  _wearT(kind, dt) {
    this._wearAcc = (this._wearAcc || 0) + dt;
    if (this._wearAcc < 20) return;
    this._wearAcc = 0;
    const inv = this.game.inventory, slots = Object.keys(inv.gear).filter((k) => { const st = inv.gear[k]; const S = st && ITEMS[st.id].stats; return S && (kind === 'body' ? S.wet : S[kind]); });
    inv.wearGear(slots, 1);
  }
  serialize() {
    const r2 = (v) => Math.round(v * 100) / 100;
    return { type: this.type, until: r2(this.until), body: r2(this.body), wet: Math.round(this.wet), warmUntil: this.warmUntil, forced: this.forced,
      prev: this.prev, blend: r2(this.blend), queue: this.queue.slice(0, 40), rs: this.rs, wind: r2(this.wind), ground: r2(this.ground), snowCover: r2(this.snowCover), flood: r2(this.flood) };
  }
  /* change weather; used by the climate plan, world events and the server */
  set(type, hours, opts = {}) {
    if (!WEATHER_TYPES[type]) return;
    if (type !== this.type) { this.prev = this.type; this.blend = opts.instant ? 1 : 0; if (this.game.story && this.game.state === 'game') this.game.story.discoveries.onWeather(type); this.game.stats && this.game.state === 'game' && this.game.stats('weather_' + type, 1); }
    this.transSecs = opts.fast ? 8 : 25;
    this.type = type;
    this.until = this.hours() + hours;
    if (opts.forced) { this.forced = opts.forced; if (!this.game.mp.inWorld) this.queue = []; } // an event replaces the plan: re-planned after it
    const d = WEATHER_TYPES[type];
    if (d.alert && !opts.silent && this.game.ui && this.game.ui.alerts) this.game.ui.alerts.push('weather_' + type, `${d.icon} ${d.alert}`, WX_SEVERE[type] && type !== 'heatwave' ? 'danger' : 'warn', 20);
    if (this.game.ui && this.game.ui.alerts) this.game.ui.alerts.refreshConditions();
  }
  /* ------------------------------------------------ plan & forecast */
  _plan(H) {
    if (this.game.mp.inWorld) return; // the server plans shared worlds
    const last = this.queue[this.queue.length - 1];
    const from = last ? last.end : Math.max(H, this.until), cur = last ? last.type : this.type;
    if (from < H + 30) this.queue.push(...Climate.plan(this, this.island, cur, from, H + 36, this.seasonLen, GAME_CFG.weatherFrequency));
  }
  advance(H = this.hours()) {
    this.forced = null;
    while (this.queue.length && this.queue[0].end <= H) this.queue.shift();
    if (this.queue.length && this.queue[0].start > H + 2) this.queue = []; // stale plan (e.g. the clock was changed): plan again
    this._plan(H);
    const seg = this.queue.shift();
    if (seg) this.set(seg.type, Math.max(0.2, seg.end - H));
    this._plan(H);
  }
  /* shared worlds: the server's current weather and its plan */
  applyServer(d) {
    const mins = this.game.dayMinutes(), toH = (secs) => (secs / 60) * (24 / mins), H = this.hours();
    if (d.type !== this.type || Math.abs(this.until - (H + toH(d.secs))) > 0.05) this.set(d.type, toH(d.secs), { fast: !!d.event });
    let t = this.until;
    this.queue = (Array.isArray(d.queue) ? d.queue : []).filter((s) => WEATHER_TYPES[s.type] && s.secs > 0).slice(0, 40).map((s) => { const seg = { type: s.type, start: t, end: t + toH(s.secs) }; t = seg.end; return seg; });
    if (Number.isFinite(d.flood)) this.floodBoost = Math.max(0, Math.min(0.4, d.flood));
    if (this.game.seasons) this.game.seasons.setServer(d);
  }
  /* the forecast: the current weather and the planned segments over the next `hours` game hours */
  forecast(hours = 24) {
    const H = this.hours(), out = [{ type: this.type, start: H, end: Math.max(H, this.until), now: true, forced: !!this.forced }];
    for (const s of this.queue) { if (s.start >= H + hours) break; if (s.end > H) out.push({ ...s }); }
    const sp = this.game.seasons;
    for (const s of out) {
      const idx = Climate.seasonIdxAt((s.start + s.end) / 2, this.seasonLen), mid = ((s.start + s.end) / 2) % 24;
      s.air = Math.round(Climate.air(this.island, idx, Climate.dayFactor(mid, Climate.daylight(this.island, idx)), WEATHER_TYPES[s.type].temp));
      s.wind = Climate.windLevel(WEATHER_TYPES[s.type].wind);
    }
    void sp;
    return out;
  }
  /* share of the next `hours` game hours that has rain or snow planned (0–100) */
  precipChance(hours = 12) {
    const H = this.hours(), E = H + hours;
    let wet = 0, known = 0;
    for (const s of this.forecast(hours + 6)) {
      const a = Math.max(H, s.start), b = Math.min(E, s.end);
      if (b <= a) continue;
      known += b - a;
      if (Climate.isPrecip(s.type)) wet += b - a;
    }
    return known ? Math.round((wet / known) * 100) : 0;
  }
  windLabel() { return Climate.windLevel(this.wind); }
  /* what you actually see: rain below freezing falls as snow */
  displayName() { return this.localSnow ? (this._mix('rain') > 0.5 ? 'Heavy Snowfall' : 'Snowfall') : this.def.name; }
  displayIcon() { return this.localSnow ? '🌨' : this.def.icon; }
  /* ------------------------------------------------ per-frame update */
  update(dt) {
    const g = this.game, p = g.player, isl = this.island;
    if (!p || !CLIMATE[isl]) return;
    const H = this.hours();
    // climate plan (single-player; in shared worlds the server sends weather)
    if (!g.mp.inWorld && H >= this.until) this.advance(H);
    if (this.blend < 1) this.blend = Math.min(1, this.blend + dt / this.transSecs);
    // wind: eases toward the weather's wind, with gusts
    const tw = this._mix('wind'), gust = Math.max(0, Math.sin(g.time * 0.7) * Math.sin(g.time * 0.23 + 1)) * 0.25 * tw;
    this.wind += (tw + gust - this.wind) * Math.min(1, dt * 0.6);
    this._environment(dt);
    this._applyEnv(dt);
    // shelter, temperature & wetness (4×/s)
    this._t -= dt;
    if (this._t <= 0) { this._t = 0.25; this._survival(0.25); this._warnings(H); }
    // lightning: a flash, then thunder after the sound travels (no damage to buildings)
    const d = this.def;
    if (d.thunder && this.blend > 0.5 && Math.random() < dt * 0.12) this.lightning();
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3);
    this._particles(dt);
    g.audio.sheltered = this.sheltered;
    g.audio.weather = { rain: (d.rain + d.snow * 0.2) * this.blend + WEATHER_TYPES[this.prev].rain * (1 - this.blend), wind: this.wind, cold: this.air < 2, heavy: this._mix('rain') > 0.5, roof: this.sheltered && this._roofOverhead && this._mix('rain') > 0.05 };
  }
  lightning() {
    const g = this.game;
    this.flash = this.noFlash ? 0 : 1; // Part 13: reduced screen effects
    const dist = 80 + Math.random() * 600; // metres: thunder arrives after dist / 343 s
    this.lastStrike = { dist, at: g.time };
    if (!this.noFlash && dist < 200) g.ui.alerts.shake(0.15);
    setTimeout(() => g.audio.sfx('thunder'), Math.min(2500, (dist / 343) * 1000));
    g.stats('lightning_seen', 1);
  }
  _mix(k) { const a = WEATHER_TYPES[this.prev][k] || 0, b = this.def[k] || 0; return a + (b - a) * this.blend; }
  /* ------------------------------------------------ environment: wet ground, snow cover, floods */
  _environment(dt) {
    const g = this.game, dtH = dt * (24 / (g.dayMinutes() * 60)), I = ISLAND_CLIMATE[this.island] || {};
    const rain = this._mix('rain'), snow = this._mix('snow'), air = this.air;
    const freezing = air <= 0;
    // ground wetness: rain soaks it (~40 game minutes of heavy rain), sun, warmth and wind dry it
    if (!freezing) this.ground += rain * dtH * 1.6;
    this.ground -= dtH * (0.22 + Math.max(0, air - 15) * 0.03 + this.wind * 0.15) * (1 - Math.min(1, rain * 1.5));
    if (air > 1 && this.snowCover > 0) this.ground += Math.min(this.snowCover, dtH * 0.1); // melt water
    this.ground = MathU.clamp(this.ground, 0, 1);
    // snow cover: builds up in snowfall (or rain below freezing), melts above 1 °C
    const settle = snow + (freezing ? rain : 0);
    this.snowCover += settle * dtH * 0.7;
    if (air > 1) this.snowCover -= dtH * ((air - 1) * 0.06 + rain * 0.4);
    if (I.snowCover && air < -2) this.snowCover = Math.max(this.snowCover, 0.35); // the snow island keeps old snow
    this.snowCover = MathU.clamp(this.snowCover, 0, 1);
    // flooding of low-lying ground: heavy rain raises the water a little, it drains slowly afterwards
    const fmax = I.floods ? I.floodMax + this.floodBoost : 0;
    if (fmax > 0 && rain > 0.45 && this.ground > 0.7) this.flood += dtH * 0.12 * rain;
    else this.flood -= dtH * 0.06;
    this.flood = MathU.clamp(this.flood, 0, fmax);
  }
  _applyEnv() {
    const g = this.game, env = g.renderer.env, fog = this._mix('fog'), dim = this._mix('dim');
    env.fogNear *= fog; env.fogFar *= Math.max(0.2, fog * 1.1);
    const grey = [0.45, 0.48, 0.52], ash = this._mix('ash'), snow = this._mix('snow'), sand = this._mix('sand');
    const target = ash > 0.2 ? [0.42, 0.34, 0.3] : sand > 0.2 ? [0.72, 0.58, 0.4] : snow > 0.2 ? [0.78, 0.82, 0.88] : grey;
    const k = Math.min(0.85, Math.max(0, dim + (1 - fog) * 0.4)) * (1 - env.night * 0.6);
    env.fogCol = MathU.lerpColor(env.fogCol, target.map((v) => v * (1 - env.night * 0.85)), k);
    env.horizon = MathU.lerpColor(env.horizon, env.fogCol, k);
    env.zenith = MathU.lerpColor(env.zenith, env.fogCol, k * 0.8);
    const light = 1 - Math.max(0, dim) * 0.55;
    env.sunCol = V3.scale(env.sunCol, light * (dim < 0 ? 1.1 : 1));
    if (this.flash > 0) { env.skyAmb = env.skyAmb.map((v) => v + this.flash * 0.9); env.sunCol = env.sunCol.map((v) => v + this.flash * 0.6); }
    // Part 16: values the renderer reads (wind sway / waves, wet ground and puddles, snow, seasonal leaves, floods)
    const S = g.seasons;
    env.wind = this.wind;
    env.wet = this.ground;
    env.snow = this.snowCover;
    env.snowLine = S ? S.snowLine() : 999;
    env.leafTint = S ? S.tint() : [1, 1, 1, 0];
    env.waterLevel = this.flood;
    // clouds: more and darker with cloud cover, faster with wind
    const cover = this._mix('cloud'), W = g.world;
    if (W && W.clouds) {
      const max = W.qFx ? W.qFx.clouds : 16, n = Math.round(max * Math.min(1, 0.25 + cover));
      W.clouds.forEach((c, i) => { c.visible = i < n; if (c.tint) c.tint = c.tint.map((v) => v * (1 - cover * 0.45 - Math.max(0, dim) * 0.3)); });
      W.windMul = 0.4 + this.wind * 2.5;
    }
  }
  /* ------------------------------------------------ early warnings from the forecast */
  _warnings(H) {
    const g = this.game, s = g.save && g.save.settings;
    if (s && s.weatherWarnings === false) return;
    const nx = this.queue[0];
    if (!nx || !WX_SEVERE[nx.type] || nx.type === this.type || this._warned === nx.start) return;
    const inH = nx.start - H;
    if (inH > 1.5 || inH < 0) return;
    this._warned = nx.start;
    const mins = Math.max(1, Math.round(inH * g.dayMinutes() * 60 / 24 / 60)), T = WEATHER_TYPES[nx.type];
    g.ui.alerts.push('wx_soon', `⚠ Weather warning: ${T.icon} ${T.name} expected in about ${mins} min — prepare shelter, fire and water`, 'warn', 40);
    g.notify && g.notify('event', `⚠ ${T.name} expected soon`);
    g.audio.sfx('alert');
  }
  /* ------------------------------------------------ shelter / temperature */
  isSheltered(pos) {
    const g = this.game, B = g.building;
    this._roofOverhead = false;
    for (const s of B.structures) {
      if (!s.done) continue;
      const cat = s.piece.cat || s.piece.category;
      const roofy = s.type === 'shelter' || /roof|floor|ceiling|balcony/.test(s.type) || cat === 'roof';
      if (!roofy) continue;
      // a lean-to shelter is placed at ground level: its roof is ~2 m above its base
      const dy = (s.type === 'shelter' ? s.pos[1] + 2 : s.pos[1]) - pos[1];
      if (dy < 1.4 || dy > 6.5) continue;
      if (V3.dist2D(s.pos, pos) < (s.type === 'shelter' ? 2.2 : 3)) { this._roofOverhead = true; return true; }
    }
    // caves and the NPC camp tents count as shelter
    for (const l of g.world.locations) if ((l.type === 'cave' && V3.dist2D(l.pos, pos) < 4.5)) return true;
    if (g.vehicles && g.vehicles.driving && g.vehicles.type(g.vehicles.driving).kind !== 'boat') { this._roofOverhead = true; return true; }
    return false;
  }
  warmthSources(pos) {
    const g = this.game;
    let w = 0;
    for (const s of g.building.structures) if (s.done && (s.type === 'campfire' && s.lit || s.type === 'torch_stand') && V3.dist2D(s.pos, pos) < (s.type === 'campfire' ? 6 : 3)) w = Math.max(w, s.type === 'campfire' ? 16 : 6);
    for (const f of g.world.fires) if (f.lit !== false && f.base && V3.dist2D(f.base, pos) < 6) w = Math.max(w, 16);
    const eq = g.inventory.equippedTool;
    if (eq && eq.id === 'torch') w += 4;
    return w;
  }
  /* air temperature: island day/night + season + weather − height above 20 m */
  airTemp(y) {
    const C = CLIMATE[this.island];
    const day = 1 - (this.game.renderer.env.night || 0);
    const t = C.night + (C.day - C.night) * MathU.smooth(day) + (this.game.seasons ? this.game.seasons.tempOffset() : 0);
    const h = y === undefined ? (this.game.player ? this.game.player.pos[1] : 0) : y;
    return t + this._mix('temp') + (this.eventTemp || 0) - (h > 20 ? (h - 20) * 0.25 : 0); // Part 16: cold wave / heatwave events
  }
  /* rain falls as snow where the local air is below freezing */
  get localSnow() { return this.air <= 0 && this._mix('rain') > 0.05; }
  _survival(dt) {
    const g = this.game, p = g.player;
    if (p.dead) return;
    this.sheltered = this.isSheltered(p.pos) || !!(g.expedition && g.expedition.inCave); // Parts 25/26: a cave interior is shelter
    this.air = this.airTemp();
    const d = this.def;
    // wetness: rain/snow outside, drying near heat or under cover
    const fire = this.warmthSources(p.pos);
    const inv = g.inventory;
    if (!this.sheltered && this._mix('wet') > 0.1 && !g.vehicles.driving) { this.wet = Math.min(100, this.wet + this._mix('wet') * dt * 6 * (1 - Math.min(0.9, inv.stat('wet')))); if (inv.stat('wet')) this._wearT('body', dt); }
    else this.wet = Math.max(0, this.wet - dt * (fire ? 6 : this.sheltered ? 2 : 0.8) * (this.air > 25 ? 2 : 1));
    if (p.pos[1] < this.flood - 0.6 || (g.dive && g.dive.swimming)) this.wet = Math.min(100, this.wet + dt * 30); // wading / swimming (also floodwater, lakes)
    const warm = this.hours() < this.warmUntil ? 8 : 0;
    const sunHeat = !this.sheltered && (this.game.renderer.env.night || 0) < 0.3 && this.def.dim < 0.3 ? 3 : 0;
    this.felt = this.air + fire + warm + (this.sheltered ? 5 : 0) + sunHeat - this.wet * 0.08 - this._mix('wind') * (this.sheltered ? 0 : 4) + (p.sprinting ? 3 : 0) - (this.waterChill ? this.waterChill * 5 : 0); // Parts 25/26: cold seas chill a swimmer
    // Part 8: clothing insulation (cold) and sun protection (heat)
    if (this.felt < 20 && inv.stat('cold')) { this.felt = Math.min(20, this.felt + inv.stat('cold')); this._wearT('cold', dt); }
    else if (this.felt > 26 && inv.stat('heat')) { this.felt = Math.max(26, this.felt - inv.stat('heat')); this._wearT('heat', dt); }
    // body temperature drifts toward a target set by the felt temperature
    let target = 36.8;
    if (this.felt < 12) target = 36.8 - (12 - this.felt) * 0.11;
    else if (this.felt > 31) target = 36.8 + (this.felt - 31) * 0.1;
    // fairness floor: a fire or a roof always stops you freezing; both keep you comfortable
    if (fire && this.sheltered) target = Math.max(target, 35.8);
    else if (fire || this.sheltered) target = Math.max(target, 34.8);
    if (this.sheltered) target = Math.min(target, 38.2); // shade always stops heatstroke
    target = MathU.clamp(target, 33, 40);
    this.body += (target - this.body) * Math.min(1, dt * 0.025);
    // Part 16: exposure meters (0–100 %) for the HUD and forecast
    this.coldExp = Math.round(MathU.clamp((36.6 - this.body) / 2.1, 0, 1) * 100);
    this.heatExp = Math.round(MathU.clamp((this.body - 37.0) / 1.8, 0, 1) * 100);
    // effects on the existing survival stats
    const A = g.ui.alerts;
    p.noRegen = this.body < 34.5 || this.body > 38.8;
    if (this.body < 34.5) { p.health -= dt * 0.6; A.push('temp', '🥶 Freezing! You are losing health — get to a fire or shelter', 'danger', 25); p.lastDamage = 'the cold'; }
    else if (this.body < 35.5) A.push('temp', '❄ You are cold — stamina recovers slowly and you get hungry faster', 'warn', 45);
    if (this.body > 38.8) { p.health -= dt * 0.22; p.stamina = Math.min(p.stamina, 60); A.push('temp', '🥵 Heatstroke! Drink water and get out of the sun', 'danger', 25); p.lastDamage = 'heatstroke'; }
    else if (this.body > 37.8) A.push('temp', '☀ Overheating — you are dehydrating faster', 'warn', 45);
    if (d.toxic && this.blend > 0.5 && !this.sheltered && !g.vehicles.driving) { p.health -= dt * 0.15; A.push('ash', '🌋 Toxic ash is burning your lungs — take shelter', 'danger', 30); p.lastDamage = 'toxic ash'; }
    if (p.health <= 0 && !p.dead) { p.health = 0; p.dead = true; g.onPlayerDeath(); }
    // storms put out unsheltered campfires faster; strong wind makes them burn through fuel
    const wind = this._mix('wind');
    if ((d.rain > 0.5 || wind > 1) && this.blend > 0.5) for (const s of g.building.structures) if (s.type === 'campfire' && s.lit && !this.isSheltered([s.pos[0], s.pos[1] - 0.5, s.pos[2]])) s.fuel -= dt * Math.max(d.rain, (wind - 1) * 2);
    this.isSheltered(p.pos); // restore the roof flag for the player
  }
  /* multipliers read by PlayerController */
  get coldFactor() { return this.body < 35.5 ? 1 : 0; }
  get hotFactor() { return this.body > 37.8 ? 1 : 0; }
  get windSlow() { return this.sheltered ? 1 : 1 - this._mix('wind') * 0.12 * (['storm', 'snowstorm', 'gale', 'sandstorm'].includes(this.type) ? 1 : 0.3); }
  effects() {
    const fx = [];
    if (this.body < 34.5) fx.push({ id: 'freezing', label: 'Freezing', tip: 'Losing health. Get warm: fire, shelter, herbal tea' });
    else if (this.body < 35.5) fx.push({ id: 'cold', label: 'Cold', tip: 'Stamina regenerates slower, hunger drains faster' });
    if (this.body > 38.8) fx.push({ id: 'heat', label: 'Heatstroke', tip: 'Losing health. Drink and find shade' });
    else if (this.body > 37.8) fx.push({ id: 'hot', label: 'Overheating', tip: 'Thirst drains faster' });
    if (this.wet > 30) fx.push({ id: 'wet', label: 'Wet', tip: 'Wet clothes make you colder. Dry off by a fire' });
    if (this.sheltered) fx.push({ id: 'shelter', label: 'Sheltered', good: true, tip: 'Protected from rain, wind and ash' });
    if (this.hours() < this.warmUntil) fx.push({ id: 'warm', label: 'Warm', good: true, tip: 'Herbal tea keeps you warm' });
    return fx;
  }
  /* ------------------------------------------------ precipitation overlay (2D canvas, capped particle counts) */
  _particles(dt) {
    const cv = document.getElementById('weather-fx');
    if (!cv) return;
    const g = this.game, snowNow = this.localSnow;
    let rain = this._mix('rain'), snow = this._mix('snow');
    if (snowNow) { snow = Math.max(snow, rain); rain = 0; } // rain falls as snow below freezing
    const ash = this._mix('ash'), sand = this._mix('sand');
    const autumn = g.seasons && g.seasons.id === 'autumn' && !(ISLAND_CLIMATE[this.island] || {}).tropical ? Math.min(1, this.wind) : 0;
    const drip = this.sheltered && this._roofOverhead && rain > 0.1 ? rain : 0;
    const amt = (this.sheltered ? 0.25 : 1) * (this.fxMul ?? 1) * (g.expedition && g.expedition.inCave || g.dive && g.dive.camUnder ? 0 : 1); // Part 13: effects quality / reduced effects · Parts 25/26: none in caves or underwater
    if (rain + snow + ash + sand + autumn * 0.3 < 0.02 && this.flash <= 0 && !drip) { if (this._drawn) { cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); this._drawn = false; } return; }
    if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; }
    const ctx = cv.getContext('2d'), W = cv.width, Hh = cv.height;
    ctx.clearRect(0, 0, W, Hh);
    this._drawn = true;
    this.drops = this.drops || Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() }));
    const wind = this.wind;
    if (rain > 0.02) {
      ctx.strokeStyle = `rgba(200,215,235,${(rain < 0.35 ? 0.35 : 0.5) * amt})`; ctx.lineWidth = rain < 0.35 ? 1 : 1.5; ctx.beginPath();
      const n = Math.floor(260 * rain * amt);
      for (let i = 0; i < n; i++) { const p = this.drops[i]; p.y += dt * 1.6 * p.s; p.x += dt * wind * 0.25; if (p.y > 1) { p.y -= 1; p.x = Math.random(); } if (p.x > 1) p.x -= 1; const x = p.x * W, y = p.y * Hh; ctx.moveTo(x, y); ctx.lineTo(x - wind * 8, y + (rain < 0.35 ? 10 : 16) * p.s); }
      ctx.stroke();
    }
    if (snow > 0.02 || ash > 0.02) {
      ctx.fillStyle = ash > snow ? `rgba(70,62,58,${0.6 * amt})` : `rgba(255,255,255,${0.8 * amt})`;
      const n = Math.floor(220 * Math.max(snow, ash) * amt);
      for (let i = 0; i < n; i++) { const p = this.drops[i]; p.y += dt * 0.12 * p.s; p.x += dt * (wind * 0.15 + Math.sin(p.y * 20 + i) * 0.02); if (p.y > 1) { p.y -= 1; p.x = Math.random(); } if (p.x > 1) p.x -= 1; if (p.x < 0) p.x += 1; ctx.fillRect(p.x * W, p.y * Hh, 2.5 * p.s, 2.5 * p.s); }
    }
    if (sand > 0.02) { // blowing sand: fast horizontal streaks and a tan haze
      ctx.fillStyle = `rgba(196,160,110,${0.3 * sand * (this.fxMul ?? 1)})`; ctx.fillRect(0, 0, W, Hh);
      ctx.strokeStyle = `rgba(214,180,128,${0.45 * amt})`; ctx.lineWidth = 1.2; ctx.beginPath();
      const n = Math.floor(160 * sand * amt);
      for (let i = 0; i < n; i++) { const p = this.drops[i]; p.x += dt * (0.6 + wind * 0.5) * p.s; p.y += dt * 0.03; if (p.x > 1) { p.x -= 1; p.y = Math.random(); } if (p.y > 1) p.y -= 1; const x = p.x * W, y = p.y * Hh; ctx.moveTo(x, y); ctx.lineTo(x + 18 * p.s, y + 1); }
      ctx.stroke();
    }
    if (autumn > 0.05) { // a few falling leaves in autumn wind
      const n = Math.floor(18 * autumn * (this.fxMul ?? 1));
      for (let i = 0; i < n; i++) { const p = this.drops[259 - i]; p.y += dt * 0.08 * p.s; p.x += dt * (wind * 0.12 + Math.sin(g.time * 2 + i) * 0.03); if (p.y > 1) { p.y -= 1; p.x = Math.random(); } if (p.x > 1) p.x -= 1; if (p.x < 0) p.x += 1; ctx.fillStyle = i % 3 ? 'rgba(200,110,40,0.8)' : 'rgba(220,170,50,0.8)'; ctx.save(); ctx.translate(p.x * W, p.y * Hh); ctx.rotate(g.time * 2 + i); ctx.fillRect(-4, -2, 8, 4); ctx.restore(); }
    }
    if (drip > 0) { // water dripping from the roof edge
      ctx.fillStyle = 'rgba(190,210,235,0.55)';
      for (let i = 0; i < 6; i++) { const p = this.drops[200 + i]; p.y += dt * 1.1; if (p.y > 0.35) { p.y = 0; p.x = 0.1 + Math.random() * 0.8; } ctx.fillRect(p.x * W, p.y * Hh, 2, 7); }
    }
    if (this.flash > 0) { ctx.fillStyle = `rgba(230,235,255,${this.flash * 0.45})`; ctx.fillRect(0, 0, W, Hh); }
  }
}

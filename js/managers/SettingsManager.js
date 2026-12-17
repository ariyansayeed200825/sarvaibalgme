/* =========================================================
   SettingsManager (Part 13): loads, validates and migrates the
   saved settings, applies every setting to the system it belongs
   to (renderer, world, weather, audio, input, camera, HUD, CSS,
   touch controls, language, frame limiter), keeps an editable
   draft for the settings window (Apply / Cancel / Reset / Save),
   detects the device, auto-picks graphics for weak devices and
   watches performance.
   Settings are stored on this device with the player profile
   (localStorage key "settings"); resetting them never touches
   the profile or world saves.
   ========================================================= */
const SURVIVAL_RATES = { relaxed: 0.7, normal: 1, harsh: 1.4 };
const clone = (o) => JSON.parse(JSON.stringify(o));

class SettingsManager {
  /* ---------- defaults & validation (also used by SaveManager before the game exists) ---------- */
  static defaults() {
    const o = {};
    for (const S of SETTINGS_SCHEMA) if (S.type !== 'ref' && 'def' in S) o[S.id] = clone(S.def);
    o.lang = SettingsManager.detectLang();
    o.keys = Object.fromEntries(ACTIONS.map((a) => [a.id, a.def]));
    o.intro = true;
    return o;
  }
  static detectLang() { try { const n = navigator.language || ''; return /^bn\b/i.test(n) ? 'bn' : /^de\b/i.test(n) ? 'de' : 'en'; } catch (e) { return 'en'; } }
  static coerce(S, v) {
    if (!S) return undefined;
    switch (S.type) {
      case 'range': {
        if (v === null && S.def === null) return null;
        const n = typeof v === 'string' ? parseFloat(v) : v;
        if (typeof n !== 'number' || !isFinite(n)) return undefined;
        return Math.min(S.max, Math.max(S.min, +(Math.round(n / S.step) * S.step).toFixed(4)));
      }
      case 'toggle': return typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : undefined;
      case 'select': { const o = S.opts.find((x) => String(x) === String(v)); return o === undefined ? undefined : o; }
      case 'layout': {
        if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
        const out = {};
        for (const B of TOUCH_BUTTONS.concat([{ id: 'stick' }])) { const p = v[B.id]; if (Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'number' && x >= 0 && x <= 100)) out[B.id] = [p[0], p[1]]; }
        return out;
      }
      default: return undefined;
    }
  }
  static validKey(c) { return c === null || (typeof c === 'string' && /^[A-Za-z0-9]{1,24}$/.test(c) && !RESERVED_KEYS.includes(c)); }
  /* returns a complete, valid settings object from whatever was stored (old versions, edited storage, garbage) */
  static sanitize(raw) {
    const d = SettingsManager.defaults(), out = {};
    raw = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    // Part 1–12 settings: fullscreen flag → display mode
    if (raw.displayMode === undefined && raw.fullscreen === true) raw = { ...raw, displayMode: 'fullscreen' };
    for (const k in d) {
      const S = SETTING_BY_ID[k];
      if (k === 'keys') {
        const rk = raw.keys && typeof raw.keys === 'object' ? raw.keys : {};
        out.keys = {};
        for (const a of ACTIONS) out.keys[a.id] = rk[a.id] !== undefined && SettingsManager.validKey(rk[a.id]) ? rk[a.id] : a.def;
        continue;
      }
      if (!S) { out[k] = raw[k] !== undefined && typeof raw[k] === typeof d[k] ? raw[k] : d[k]; continue; }
      const v = raw[k] === undefined ? undefined : SettingsManager.coerce(S, raw[k]);
      out[k] = v === undefined ? d[k] : v;
    }
    // keep unknown flags written by older parts (e.g. test helpers) only if simple values
    for (const k in raw) if (!(k in out) && ['string', 'number', 'boolean'].includes(typeof raw[k]) && k !== 'fullscreen') out[k] = raw[k];
    return out;
  }

  constructor(game) {
    this.game = game;
    this.dev = SettingsManager.device();
    this.maxTex = 4096;
    this.autoLowered = false;
    this.batteryOverride = false;
    this.snapshot = null;
    this._perf = { t: 0, n: 0, low: 0, inGame: 0, frameMs: 0 };
  }
  get s() { return this.game.save.settings; }
  static device() {
    const mm = (q) => { try { return window.matchMedia(q).matches; } catch (e) { return false; } };
    const touch = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;
    const fine = mm('(any-pointer: fine)') || !touch;
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (touch && !fine);
    return { touch, mouse: fine, keyboard: fine || !mobile, mobile, fullscreen: !!document.fullscreenEnabled || !!window.islandDesktop, desktopApp: !!window.islandDesktop, battery: 'getBattery' in navigator, gamepad: 'getGamepads' in navigator };
  }
  available(S) {
    const n = S.needs;
    if (!n) return true;
    if (n === 'touch') return this.dev.touch || this.s.touchMode === 'on';
    return !!this.dev[n];
  }
  /* first run: choose a graphics level that suits the device (the player can change it) */
  autoDetect() {
    const r = this.game.renderer, gl = r && r.gl, s = this.s;
    let gpu = this.gpu(), why = '';
    const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
    // platform-specific defaults: Android favours battery/heat and a steady frame rate, Windows favours quality
    const P = this.game.platform;
    const r0 = P ? P.defaults(s, gpu, mem, cores) : { q: 'medium', why: 'default' };
    const q = r0.q; why = (P ? P.P.label + ': ' : '') + r0.why;
    s.detected = `${q} (${why})`;
    this.game.save.saveSettings();
  }
  gpu() { const gl = this.game.renderer && this.game.renderer.gl; try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { return ''; } }
  /* "Auto" graphics: the level the platform layer picks for this device (Android: battery/heat first; Windows: from the GPU) */
  autoQuality() {
    if (!this._autoQ) { const tmp = {}; try { this._autoQ = this.game.platform ? this.game.platform.defaults(tmp, this.gpu(), navigator.deviceMemory || 8, navigator.hardwareConcurrency || 4).q : 'medium'; } catch (e) { this._autoQ = 'medium'; } }
    return this._autoQ;
  }
  boot() {
    const gl = this.game.renderer.gl;
    try { this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE); } catch (e) { this.maxTex = 2048; }
    if (this.game.save.firstRun) this.autoDetect();
    if (this.dev.battery) navigator.getBattery().then((b) => { this.battery = b; const f = () => this._batteryCheck(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f); f(); }).catch(() => {});
    // fullscreen can only start from a click: honour the saved display mode on the first interaction
    if (this.s.displayMode === 'fullscreen') window.addEventListener('pointerdown', () => this.applyDisplay(), { once: true });
    document.addEventListener('fullscreenchange', () => { const fs = !!document.fullscreenElement; if ((this.s.displayMode === 'fullscreen') !== fs && !this._dispBusy) { this.s.displayMode = fs ? 'fullscreen' : 'windowed'; if (this.snapshot) this.snapshot.displayMode = this.s.displayMode; this.game.save.saveSettings(); if (this.game.ui && this.game.ui.settings) this.game.ui.settings.refresh(); } });
  }
  _batteryCheck() {
    const b = this.battery; if (!b) return;
    const low = b.level < 0.2 && !b.charging;
    if (low && this.s.batteryAuto && !this.batteryOverride && this.perf().fpsLimit !== 30) { this.batteryOverride = true; this.apply(); this.game.ui && this.game.ui.toast(L.t('msg.batterySaver'), 'info'); }
    else if (!low && this.batteryOverride) { this.batteryOverride = false; this.apply(); }
  }
  /* effective graphics & performance values (preset or custom) */
  gfx() { const s = this.s; if (s.quality === 'auto') return { ...GRAPHICS_PRESETS[this.autoQuality()] }; return GRAPHICS_PRESETS[s.quality] ? { ...GRAPHICS_PRESETS[s.quality] } : Object.fromEntries(GRAPHICS_KEYS.map((k) => [k, s[k]])); }
  perf() {
    const s = this.s;
    if (this.batteryOverride) return { ...PERF_PRESETS.battery };
    const base = PERF_PRESETS[s.perfPreset] ? { ...PERF_PRESETS[s.perfPreset] } : Object.fromEntries(PERF_KEYS.map((k) => [k, s[k]]));
    if (PERF_PRESETS[s.perfPreset]) base.fpsLimit = s.fpsLimit || base.fpsLimit; // a graphics FPS cap still applies
    return base;
  }
  /* ---------- change one setting (from the settings window or elsewhere) ---------- */
  set(id, value) {
    const S = SETTING_BY_ID[id], s = this.s;
    if (!S || !['range', 'toggle', 'select', 'layout'].includes(S.type)) return { error: 'Unknown setting' };
    const v = SettingsManager.coerce(S, value);
    if (v === undefined) return { error: 'Invalid value' };
    s[id] = v;
    if (id === 'quality' && GRAPHICS_PRESETS[v]) Object.assign(s, GRAPHICS_PRESETS[v]);
    if (id === 'quality' && v === 'auto') Object.assign(s, GRAPHICS_PRESETS[this.autoQuality()]); // the sliders show what Auto picked
    if (S.gfx) s.quality = Object.keys(GRAPHICS_PRESETS).find((q) => GRAPHICS_KEYS.every((k) => GRAPHICS_PRESETS[q][k] === s[k])) || 'custom';
    if (id === 'perfPreset' && PERF_PRESETS[v]) Object.assign(s, PERF_PRESETS[v]);
    if (S.perf) s.perfPreset = Object.keys(PERF_PRESETS).find((q) => PERF_KEYS.every((k) => PERF_PRESETS[q][k] === s[k])) || 'custom';
    if (S.world && this.game.worldDiff && !this.game.sharedWorld) this.game.worldDiff[id] = v; // this single-player world
    if (id === 'displayMode') this.applyDisplay();
    this.apply();
    return { ok: true, value: v };
  }
  /* key bindings: returns conflicts instead of silently stealing keys */
  conflicts(action, code, keys = this.s.keys) {
    if (!code) return [];
    const A = ACTION_BY_ID[action];
    return ACTIONS.filter((B) => B.id !== action && keys[B.id] === code && ctxClash(A.ctx, B.ctx)).map((B) => B.id);
  }
  allConflicts(keys = this.s.keys) {
    const out = [];
    for (let i = 0; i < ACTIONS.length; i++) for (let j = i + 1; j < ACTIONS.length; j++) {
      const a = ACTIONS[i], b = ACTIONS[j];
      if (keys[a.id] && keys[a.id] === keys[b.id] && ctxClash(a.ctx, b.ctx)) out.push([a.id, b.id]);
    }
    return out;
  }
  /* mode: 'check' | 'swap' (other action gets this action's old key) | 'unbind' (other action loses the key) | 'force' (keep both) */
  bind(action, code, mode = 'check') {
    const s = this.s;
    if (!ACTION_BY_ID[action]) return { error: 'Unknown action' };
    if (code !== null && !SettingsManager.validKey(code)) return { error: RESERVED_KEYS.includes(code) ? 'reserved' : 'invalid' };
    const clash = this.conflicts(action, code);
    if (clash.length && mode === 'check') return { conflict: clash };
    const old = s.keys[action];
    if (mode === 'swap') for (const o of clash) s.keys[o] = old || null;
    if (mode === 'unbind') for (const o of clash) s.keys[o] = null;
    s.keys[action] = code;
    this.apply();
    return { ok: true };
  }
  resetKeys() { this.s.keys = Object.fromEntries(ACTIONS.map((a) => [a.id, a.def])); this.apply(); }
  resetSection(sec) {
    const d = SettingsManager.defaults(), s = this.s;
    for (const S of SETTINGS_SCHEMA) if (S.sec === sec && S.type !== 'ref' && S.id in d) s[S.id] = clone(d[S.id]);
    if (sec === 'controls') s.keys = d.keys;
    if (sec === 'graphics' && s.quality !== 'custom') Object.assign(s, GRAPHICS_PRESETS[s.quality === 'auto' ? this.autoQuality() : s.quality]);
    if (sec === 'performance') Object.assign(s, PERF_PRESETS[s.perfPreset]);
    if (sec === 'gameplay' && this.game.worldDiff && !this.game.sharedWorld) Object.assign(this.game.worldDiff, { difficulty: s.difficulty, survivalDifficulty: s.survivalDifficulty });
    this.applyDisplay(); this.apply();
  }
  resetAll() {
    const keep = { intro: this.s.intro };
    this._replace(Object.assign(SettingsManager.defaults(), keep));
    Object.assign(this.s, GRAPHICS_PRESETS[this.s.quality === 'auto' ? this.autoQuality() : this.s.quality] || {});
    if (this.game.worldDiff && !this.game.sharedWorld) Object.assign(this.game.worldDiff, { difficulty: 'normal', survivalDifficulty: 'normal' });
    this.applyDisplay(); this.apply();
  }
  /* replace the contents in place (systems keep their reference to the settings object) */
  _replace(o) { const s = this.s; for (const k of Object.keys(s)) delete s[k]; Object.assign(s, o); }
  /* ---------- draft handling for the settings window ---------- */
  begin() { if (!this.snapshot) { this.snapshot = clone(this.s); this._worldSnap = this.game.worldDiff ? { ...this.game.worldDiff } : null; } }
  get changed() { return !!this.snapshot && JSON.stringify(this.snapshot) !== JSON.stringify(this.s); }
  /* ---------- Part 21: settings saved to the account (not device-specific graphics / performance) ---------- */
  static syncable(S) { return !!S && !S.world && !settingIsDeviceLocal(S.id) && !['graphics', 'performance'].includes(S.sec) && ['range', 'toggle', 'select', 'layout'].includes(S.type); }
  syncPayload() {
    const s = this.s, v = { keys: { ...s.keys } };
    for (const S of SETTINGS_SCHEMA) if (S.type !== 'ref' && SettingsManager.syncable(S) && s[S.id] !== undefined && s[S.id] !== null) v[S.id] = s[S.id];
    return { at: s._syncAt || 0, v };
  }
  markSync() {
    this.s._syncAt = Date.now();
    this.game.save.saveSettings();
    clearTimeout(this._syncTimer);
    this._syncPending = true;
    this._syncTimer = setTimeout(() => { const n = this.game.net; if (n && n.online && n.syncProfile) n.syncProfile(); this._syncPending = false; }, 1200);
  }
  /* signed in: the account copy wins when it is newer than this device's */
  fromServer(st) {
    if (!st || !st.v || !(st.at > (this.s._syncAt || 0))) return false;
    const s = this.s;
    for (const k in st.v) {
      if (k === 'keys') { for (const a in st.v.keys) if (ACTION_BY_ID[a] && SettingsManager.validKey(st.v.keys[a])) s.keys[a] = st.v.keys[a]; continue; }
      const S = SETTING_BY_ID[k];
      if (!SettingsManager.syncable(S)) continue;
      const v = SettingsManager.coerce(S, st.v[k]);
      if (v !== undefined) s[k] = v;
    }
    s._syncAt = st.at;
    this.game.save.saveSettings();
    this.apply();
    if (this.game.touch) this.game.touch.apply();
    return true;
  }
  commit() { this.markSync(); this.game.save.saveSettings(); if (this.snapshot) { this.snapshot = clone(this.s); this._worldSnap = this.game.worldDiff ? { ...this.game.worldDiff } : null; } this.game.saveWorldSettings && this.game.saveWorldSettings(); return { ok: true }; }
  revert() {
    if (!this.snapshot) return;
    const keepDisplay = this.s.displayMode;
    this._replace(clone(this.snapshot));
    if (this.game.worldDiff && !this.game.sharedWorld && this._worldSnap) Object.assign(this.game.worldDiff, this._worldSnap);
    if (keepDisplay !== this.s.displayMode) this.applyDisplay();
    this.apply();
  }
  end() { this.snapshot = null; }
  /* ---------- apply everything ---------- */
  applyDisplay() {
    if (this.game.platform && this.game.platform.applyDisplay(this.s)) return; // Windows app: native fullscreen / windowed
    const want = this.s.displayMode === 'fullscreen';
    if (!document.fullscreenEnabled) return;
    this._dispBusy = true;
    const done = () => setTimeout(() => (this._dispBusy = false), 300);
    if (want && !document.fullscreenElement) document.documentElement.requestFullscreen().then(done, done);
    else if (!want && document.fullscreenElement) document.exitFullscreen().then(done, done);
    else done();
  }
  apply() {
    const g = this.game, s = this.s, r = g.renderer;
    if (!r) return;
    const G = this.gfx(), P = this.perf();
    // renderer
    const SL = SHADOW_LEVELS[G.shadowQuality] || SHADOW_LEVELS.medium;
    r.shadowsEnabled = SL.on; r.shadowTaps = SL.taps;
    const size = Math.min(this.game.platform ? this.game.platform.shadowSize(SL.size) : SL.size, this.maxTex || 2048);
    if (this.game.platform) this.game.platform.clampGfx(G);
    if (r.shadowSize !== size) r.setShadowSize(size);
    r.maxLights = LIGHT_LEVELS[G.lightingQuality] || 4;
    r.viewDistance = G.viewDistance;
    r.renderScale = s.renderScale;
    r.grade = [s.brightness, s.gamma];
    r.shadowRate = P.shadowRate || 1;
    // world: foliage, clouds, fire sparks; weather particles & flashes
    if (g.world && g.world.applyQuality) g.world.applyQuality(FOLIAGE_LEVELS[G.foliageQuality] || FOLIAGE_LEVELS.high, EFFECT_LEVELS[G.effectsQuality] || EFFECT_LEVELS.high);
    if (g.weather) { g.weather.fxMul = (EFFECT_LEVELS[G.effectsQuality] || EFFECT_LEVELS.high).particles * (s.reduceEffects ? 0.5 : 1); g.weather.noFlash = !!s.reduceEffects; }
    // audio
    if (g.audio.applySettings) g.audio.applySettings(s);
    // input
    if (g.input) {
      g.input.mouseSens = s.mouseSens;
      g.input.setToggles(ACTIONS.filter((a) => a.toggle && s[a.toggle]).map((a) => s.keys[a.id]).filter(Boolean));
    }
    // camera distance follows the setting (vehicles keep their chase distance)
    if (g.camera && this._camDist !== s.camDist) { this._camDist = s.camDist; if (!(g.vehicles && g.vehicles.driving)) g.camera.targetDist = s.camDist; }
    // frame limiter
    g.fpsLimit = P.fpsLimit || 0; g.menuFps = !!P.menuFps; g.hudInterval = P.hudRate === 'low' ? 0.25 : 0.1;
    this.applyCss();
    if (g.touch) g.touch.apply();
    if (typeof L !== 'undefined' && L.lang !== s.lang) L.setLang(s.lang);
    if (g.ui && g.ui.refreshKeyHints) g.ui.refreshKeyHints();
    if (g.interaction) g.interaction._promptKey = ''; // redraw the prompt with the new hint style / keys
    const fps = document.getElementById('fps'); if (fps) fps.classList.toggle('hidden', !s.showFps);
  }
  applyCss() {
    const s = this.s, root = document.documentElement, b = document.body;
    if (!b) return;
    root.style.setProperty('--ui', s.uiScale);
    root.style.setProperty('--txt', s.textSize);
    root.style.setProperty('--sub', s.subtitleSize);
    root.style.setProperty('--xh', s.crosshairSize);
    const cls = {
      'hc': s.highContrast, 'reduce-motion': s.reduceMotion, 'readable': s.readableFont, 'kbnav': s.keyboardNav, 'clear-prompts': s.clearPrompts,
      'no-hud': !s.hud, 'no-status': !s.hudStatus, 'no-compass': !s.compass, 'no-objectives': !s.objectives, 'no-gps': !s.gps, 'no-minimap': !s.minimap, 'no-weather': s.hudWeather === false,
      'hints-min': s.hints === 'minimal', 'hints-off': s.hints === 'off', 'reduce-fx': s.reduceEffects,
    };
    for (const k in cls) b.classList.toggle(k, !!cls[k]);
    for (const c of ['protanopia', 'deuteranopia', 'tritanopia']) b.classList.toggle('cb-' + c, s.colorblind === c);
    // rarity colours are data (drawn inline by the inventory): swap them for colour-blind friendly ones
    const CB = { protanopia: { uncommon: '#f0e442', rare: '#56b4e9', epic: '#cc79a7', legendary: '#e69f00' }, tritanopia: { uncommon: '#ff6b6b', rare: '#00c2c2', epic: '#ff79c6', legendary: '#ffffff' } };
    CB.deuteranopia = CB.protanopia;
    if (typeof RARITIES !== 'undefined') for (const r of RARITIES) { if (r._color === undefined) r._color = r.color; r.color = (CB[s.colorblind] || {})[r.id] || r._color; }
    for (const c of ['off', 'dim', 'solid']) b.classList.toggle('sub-' + c, s.subtitleBg === c);
    for (const c of ['dot', 'cross', 'circle', 'off']) b.classList.toggle('xh-' + c, s.crosshair === c);
  }
  /* ---------- difficulty of the current single-player world ---------- */
  cfg(k) {
    const g = this.game, base = GAME_CFG[k];
    const W = g.worldDiff;
    if (!W || g.sharedWorld) return base;
    if (k === 'hungerRate' || k === 'thirstRate') return base * (SURVIVAL_RATES[W.survivalDifficulty] || 1);
    const P = DIFFICULTY_PRESETS[W.difficulty];
    return P && P[k] !== undefined ? base * P[k] : base;
  }
  /* ---------- performance monitor & automatic adjustment ---------- */
  tick(dt, rawMs) {
    const p = this._perf, g = this.game, now = performance.now();
    if (!p.wall) p.wall = now;
    p.t += dt; p.n++; if (isFinite(rawMs)) p.frameMs = p.frameMs * 0.9 + rawMs * 0.1;
    const real = (now - p.wall) / 1000; // measured on the wall clock (game dt is clamped)
    if (p.t < 1 && real < 1) return;
    const fps = p.n / Math.max(real, 0.001);
    p.t = 0; p.n = 0; p.fps = fps; p.wall = now;
    if (this.s.showFps) {
      const mem = performance.memory ? ` · ${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB` : '';
      const el = document.getElementById('fps');
      if (el) el.textContent = `${Math.round(fps)} FPS · ${p.frameMs.toFixed(1)} ms · ${g.renderer.stats.draws} draws${mem}${g.fpsLimit ? ' · cap ' + g.fpsLimit : ''}`;
    }
    if (g.state !== 'game') { p.inGame = 0; p.low = 0; return; }
    p.inGame++;
    const cap = g.fpsLimit && g.fpsLimit < 30 ? g.fpsLimit * 0.8 : 24;
    if (p.inGame > 6 && fps < cap && !document.hidden) p.low++; else p.low = 0;
    if (p.low >= 8 && this.s.autoAdjust && !this.autoLowered) this.lowerOnce();
  }
  lowerOnce() {
    const order = ['low', 'medium', 'high', 'ultra'], s = this.s, i = order.indexOf(s.quality === 'auto' ? this.autoQuality() : s.quality);
    this.autoLowered = true;
    if (i <= 0) return false; // already low (or custom: the player chose those values)
    this.set('quality', order[i - 1]);
    this.game.save.saveSettings();
    if (this.snapshot) this.snapshot = clone(s);
    this.game.ui.toast(L.t('msg.autoLowered', { q: L.t('opt.' + order[i - 1]) }), 'info', true);
    return true;
  }
}

/* =========================================================
   PlatformManager — Android and Windows versions of ONE game.
   Both builds run this same code, world, items, missions, rules
   and server; only the platform layer differs:
   • Identity: platform id (android / windows / mobile-web /
     desktop-web), wrapper (capacitor / electron / pwa / browser),
     version. Sent to the server in hello (shown in rosters and
     name tags; used for optional same-platform matchmaking).
   • Defaults: a graphics preset chosen per platform and GPU —
     Android favours steady frame rate, battery and heat (lower
     resolution, 30–60 FPS caps, shadows every 2nd frame, no
     MSAA, adaptive resolution); Windows picks high/ultra on a
     discrete GPU, medium on integrated graphics, no FPS cap.
   • Android: hardware back button, landscape (rotate hint in
     portrait), notch-safe HUD margins, haptics (vibration on
     damage / level-up), audio paused in the background,
     adaptive resolution that steps down when the device heats up
     and the frame rate sags for a while, and back up later.
   • Windows (desktop app): native fullscreen / windowed, window
     size presets, "Exit game".
   ========================================================= */
const PLATFORMS = {
  android: { kind: 'mobile', label: 'Android', icon: '📱' },
  windows: { kind: 'pc', label: 'Windows PC', icon: '🖥' },
  'mobile-web': { kind: 'mobile', label: 'Mobile browser', icon: '📱' },
  'desktop-web': { kind: 'pc', label: 'PC browser', icon: '🖥' },
};
const Platform = (() => {
  const B = (typeof window !== 'undefined' && window.ISLAND_BUILD) || {};
  let q = {}; try { q = Object.fromEntries(new URLSearchParams(location.search)); } catch (e) {}
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const cap = typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  const desk = typeof window !== 'undefined' && window.islandDesktop;
  const standalone = typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches;
  const wrapper = cap ? 'capacitor' : desk ? 'electron' : standalone ? 'pwa' : 'browser';
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  let coarse = false; try { coarse = ((navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window) && !matchMedia('(any-pointer: fine)').matches; } catch (e) {}
  let id = q.platform || B.platform || (cap ? 'android' : desk ? 'windows' : null);
  if (!PLATFORMS[id]) id = /Android/i.test(ua) ? (standalone ? 'android' : 'mobile-web') : /Windows/i.test(ua) && !mobileUA ? (standalone ? 'windows' : 'desktop-web') : mobileUA || coarse ? 'mobile-web' : 'desktop-web';
  const P = PLATFORMS[id];
  return { id, kind: P.kind, label: P.label, icon: P.icon, wrapper, version: B.version || 'dev', build: B.build || 0, mobile: P.kind === 'mobile', pc: P.kind === 'pc', desktopApp: !!desk, nativeAndroid: !!cap };
})();

class PlatformManager {
  constructor(game) {
    this.game = game; this.P = Platform; this.log = [];
    this.adapt = { win: [], steps: 0, t: 0, base: null, cool: 0 };
    document.documentElement.dataset.platform = Platform.id;
    document.body.classList.add('plat-' + Platform.kind, 'plat-' + Platform.id);
    if (typeof SETTING_BY_ID !== 'undefined' && SETTING_BY_ID.platformInfo) SETTING_BY_ID.platformInfo.value = `${Platform.icon} ${Platform.label} · ${({ capacitor: 'Android app', electron: 'Windows app', pwa: 'installed web app', browser: 'browser' })[Platform.wrapper]} · v${Platform.version}`;
    if (Platform.mobile) this._mobile();
    if (Platform.desktopApp) this._desktop();
    // installable web app: the manifest is added only when served over http(s) (a file:// page cannot load it)
    if (/^https?:$/.test(location.protocol) && Platform.wrapper !== 'capacitor' && !Platform.desktopApp && !document.querySelector('link[rel=manifest]')) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.appendChild(l); }
    window.addEventListener('load', () => this.registerSW());
    // battery: no sound and no audio processing while the app is in the background
    document.addEventListener('visibilitychange', () => {
      const a = this.game.audio && this.game.audio.ctx;
      if (document.hidden) { if (a && a.state === 'running') { a.suspend(); this._suspended = true; } this.onPause('hidden'); }
      else { if (a && this._suspended) { a.resume(); this._suspended = false; } this.onResume(); }
    });
    window.addEventListener('pagehide', () => this.onPause('pagehide'));
    try { const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App; if (App) App.addListener('appStateChange', (st) => (st && st.isActive ? this.onResume() : this.onPause('app'))); } catch (e) {}
  }
  /* ---------- app lifecycle (Android pause / resume, Windows close, browser tab hidden) ---------- */
  /* leaving the app: save now, pause the single-player world, remember to offer "resume" on the next start */
  onPause(why) {
    const g = this.game;
    if (this._pausedAt && Date.now() - this._pausedAt < 1500) return; // hidden + pagehide + appStateChange arrive together
    this._pausedAt = Date.now();
    this.log.push('pause:' + why);
    this._releaseWake();
    if (g.state !== 'game' || !g.player || g.player.dead) return;
    let ok = false;
    try { ok = g.saveGame() !== false; } catch (e) { this.log.push('pause-save-failed:' + e.message); }
    try { g.save._set('resumeHint', { slot: g.save.lastSlot(), shared: !!g.sharedWorld, at: Date.now(), day: g.dayNight ? g.dayNight.day : null }); } catch (e) {}
    if (!g.sharedWorld && g.ui && !g.ui.openWindow && g.ui.openPause) g.ui.openPause(); // single-player waits in the pause menu; online worlds keep running on the server
    this.log.push(ok ? 'saved' : 'not-saved');
    return ok;
  }
  onResume() { this._pausedAt = 0; this.log.push('resume'); }
  /* next start: the app was closed during a game → offer to continue that island */
  _offerResume() {
    const g = this.game, S = g.save; let h = null;
    try { h = S._get('resumeHint'); } catch (e) {}
    if (!h) return false;
    S._set('resumeHint', null);
    if (h.shared || h.slot === null || h.slot !== S.lastSlot() || !S.hasContinue() || Date.now() - h.at > 14 * 864e5) return false;
    const meta = (S.listSlots()[h.slot]) || {};
    g.ui.modal('CONTINUE?', `<p>You left your island${meta.day ? ` on <b>day ${meta.day}</b>` : ''}. Your progress was saved when the app closed.</p><div class="row" style="gap:8px;margin-top:10px"><button class="btn-primary" id="rs-go">CONTINUE</button><button class="btn-ghost" id="rs-no">LATER</button></div>`, (b) => {
      b.querySelector('#rs-go').onclick = () => { g.ui.closeWindow(true); g.loadSlot(h.slot); };
      b.querySelector('#rs-no').onclick = () => g.ui.closeWindow(true);
    });
    this.log.push('offer-resume:' + h.slot);
    return true;
  }
  /* screen stays awake during gameplay only (phones / tablets); released in menus and in the background */
  _wake() {
    if (!navigator.wakeLock || this._wl || this._wlBusy || document.hidden) return;
    this._wlBusy = true;
    navigator.wakeLock.request('screen').then((l) => { this._wl = l; this._wlBusy = false; this.log.push('wake:on'); l.addEventListener('release', () => { this._wl = null; }); }).catch((e) => { this._wlBusy = false; this._wlFail = (this._wlFail || 0) + 1; this.log.push('wake:fail'); });
  }
  _releaseWake() { if (this._wl) { try { this._wl.release(); } catch (e) {} this._wl = null; this.log.push('wake:off'); } }
  /* ---------- defaults per platform (first run; the player can change everything) ---------- */
  defaults(s, gpu, mem, cores) {
    const why = [];
    if (Platform.mobile) {
      const highEnd = /adreno \(tm\) (6[4-9]\d|7\d\d)|adreno.*7\d\d|mali-g7[1-9]|mali-g(6[1-9]|7\d)\d|immortalis|xclipse/i.test(gpu) && mem >= 6 && cores >= 8;
      const lowEnd = mem <= 3 || cores <= 4 || /adreno.*[345]\d\d|mali-[4t]|powervr/i.test(gpu) || /swiftshader|llvmpipe|software/i.test(gpu);
      const q = lowEnd ? 'low' : 'medium';
      s.quality = q; Object.assign(s, GRAPHICS_PRESETS[q]);
      s.renderScale = lowEnd ? 0.7 : highEnd ? 0.9 : 0.8;
      s.perfPreset = lowEnd ? 'battery' : 'balanced'; Object.assign(s, PERF_PRESETS[s.perfPreset]);
      if (!lowEnd) s.shadowRate = 2;
      s.antialias = 'off'; s.batteryAuto = true; s.adaptiveRes = true; s.menuFps = true;
      s.touchMode = Platform.id === 'android' ? 'on' : 'auto';
      why.push(lowEnd ? 'entry-level phone' : highEnd ? 'high-end phone' : 'phone', 'battery & heat first');
      return { q, why: why.join(', ') };
    }
    let q = 'high';
    if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) { q = 'low'; why.push('software renderer'); }
    else if (mem <= 4 || cores <= 2) { q = 'medium'; why.push('limited memory / CPU'); }
    else if (/nvidia|geforce|rtx|gtx|radeon rx|radeon pro|arc a\d/i.test(gpu)) { q = /rtx|rx 7|rx 6[7-9]|arc a7/i.test(gpu) && mem >= 8 ? 'ultra' : 'high'; why.push('dedicated graphics'); }
    else if (/intel|uhd|iris|vega|radeon\(tm\) graphics|apple m/i.test(gpu)) { q = 'medium'; why.push('integrated graphics'); }
    else why.push('desktop GPU');
    s.quality = q; Object.assign(s, GRAPHICS_PRESETS[q]);
    s.renderScale = 1; s.perfPreset = 'quality'; Object.assign(s, PERF_PRESETS.quality); s.adaptiveRes = false;
    s.antialias = q === 'low' ? 'off' : 'on'; s.touchMode = 'auto';
    return { q, why: why.join(', ') };
  }
  /* graphics limits that keep phones cool (applied on top of the chosen preset) */
  clampGfx(g) {
    if (!Platform.mobile) return g;
    const s = this.game.save.settings;
    if (s.renderScale > 1) s.renderScale = 1; // no supersampling on phones
    return g;
  }
  shadowSize(size) { return Platform.mobile ? Math.min(size, 1024) : size; }
  /* ---------- adaptive resolution (Android): steadier frame rate, less heat ---------- */
  update(dt, frameMs) {
    const s = this.game.save.settings, A = this.adapt, st = this.game.state;
    if (!this._resumeChecked && st === 'lobby') { this._resumeChecked = true; try { this._offerResume(); } catch (e) { console.error(e); } }
    if (Platform.mobile) { if (st === 'game' && !document.hidden) { if ((this._wlFail || 0) < 3) this._wake(); } else if (this._wl) this._releaseWake(); }
    if (!s.adaptiveRes || this.game.state !== 'game' || document.hidden) return;
    A.win.push(frameMs); A.t += dt;
    if (A.t < 10) return; // judge 10 s windows
    const sorted = A.win.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1];
    A.win = []; A.t = 0;
    const lim = this.game.settings.perf().fpsLimit || 60, target = 1000 / lim;
    if (A.base === null) A.base = s.renderScale;
    if (A.cool > 0) A.cool--;
    if (med > target * 1.35) { // well below the target frame rate: render fewer pixels
      A.slow = (A.slow || 0) + 1; A.fast = 0;
      if (A.slow >= 2 && s.renderScale > 0.55 && !A.cool) { s.renderScale = Math.max(0.55, Math.round((s.renderScale - 0.1) * 100) / 100); A.steps++; A.slow = 0; A.cool = 2; this.game.applySettings(); this.log.push('down:' + s.renderScale); }
    } else if (med < target * 1.05) { // comfortably on target for a while: give some sharpness back (never above the player's choice)
      A.fast = (A.fast || 0) + 1; A.slow = 0;
      if (A.fast >= 12 && s.renderScale < A.base && !A.cool) { s.renderScale = Math.min(A.base, Math.round((s.renderScale + 0.05) * 100) / 100); A.fast = 0; A.cool = 3; this.game.applySettings(); this.log.push('up:' + s.renderScale); }
    } else { A.slow = 0; A.fast = 0; }
  }
  /* ---------- haptics (Android) ---------- */
  buzz(ms) { if (Platform.mobile && this.game.save.settings.vibration !== false && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
  /* ---------- Android: back button, orientation, safe areas ---------- */
  _mobile() {
    const back = () => this.back();
    document.addEventListener('backbutton', (e) => { e.preventDefault && e.preventDefault(); back(); }, false); // Cordova-style event
    try { const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App; if (App) App.addListener('backButton', back); } catch (e) {}
    // browsers: the system back gesture goes through history — keep one entry so it opens the menu instead of leaving the game
    try { history.pushState({ island: 1 }, ''); window.addEventListener('popstate', () => { history.pushState({ island: 1 }, ''); back(); }); } catch (e) {}
    const rot = document.createElement('div'); rot.id = 'rotate-hint'; rot.className = 'rotate-hint hidden'; rot.innerHTML = '<div>⟲</div><b>Turn your device sideways</b><small>The island plays in landscape.</small>';
    document.body.appendChild(rot); this.rot = rot;
    const chk = () => this._orient(); window.addEventListener('resize', chk); window.addEventListener('orientationchange', chk); setTimeout(chk, 500);
    window.addEventListener('pointerdown', () => { try { if (screen.orientation && screen.orientation.lock && document.fullscreenElement) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }, { passive: true });
  }
  _orient() { if (!this.rot) return; const portrait = innerHeight > innerWidth * 1.05 && Math.min(innerWidth, innerHeight) < 900; this.rot.classList.toggle('hidden', !(portrait && ['game', 'lobby', 'character'].includes(this.game.state))); }
  /* Android back: close the open window → open the pause menu → (lobby) ask to leave */
  back() {
    const g = this.game, ui = g.ui;
    this.log.push('back:' + g.state + ':' + (ui.openWindow || ''));
    if (g.cine && g.cine.active) { g.cine.skip(); return 'skip'; }
    if (g.state === 'intro') { g.finishIntro(); return 'skip'; }
    if (g.building && g.building.active) { g.building.exitMode(); return 'build'; }
    if (ui.openWindow) { ui.closeWindow(); return 'close'; }
    if (g.state === 'game') { ui.openPause(); return 'pause'; }
    if (['character', 'select'].includes(g.state)) { g.goLobby(); return 'lobby'; }
    if (g.state === 'lobby') { if (confirm('Leave Island Survival?')) this.exit(); return 'exit?'; }
    return 'none';
  }
  exit() {
    try { if (this.game.state === 'game') this.game.saveGame(); } catch (e) {}
    try { const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App; if (App && App.exitApp) return App.exitApp(); } catch (e) {}
    if (window.islandDesktop) return window.islandDesktop.quit();
    window.close();
  }
  /* ---------- Windows desktop app ---------- */
  _desktop() {
    const D = window.islandDesktop;
    if (D.onBeforeQuit) D.onBeforeQuit(() => { let ok = true; try { ok = this.onPause('quit') !== false; } catch (e) { ok = false; } D.readyToQuit(ok); });
    if (D.info) { try { this.desk = D.info(); if (this.desk && this.desk.userData && typeof SETTING_BY_ID !== 'undefined' && SETTING_BY_ID.platformInfo) SETTING_BY_ID.platformInfo.value += ` · saves in ${this.desk.userData}`; } catch (e) {} }
    if (D.onFullscreen) D.onFullscreen((fs) => { const s = this.game.save.settings; if ((s.displayMode === 'fullscreen') !== fs) { s.displayMode = fs ? 'fullscreen' : 'windowed'; this.game.save.saveSettings(); } });
  }
  /* returns true when the desktop app handled the display mode (native window instead of DOM fullscreen) */
  applyDisplay(s) {
    const D = window.islandDesktop;
    if (!D) return false;
    D.setFullscreen(s.displayMode === 'fullscreen');
    if (s.displayMode !== 'fullscreen' && s.winSize && s.winSize !== 'auto') { const [w, h] = s.winSize.split('x').map(Number); D.setWindowSize(w, h); }
    return true;
  }
  /* installed web app (PWA): offline single-player after the first visit. Not in the native wrappers (they ship the files). */
  registerSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol) || Platform.wrapper === 'capacitor' || Platform.desktopApp || /[?&]nosw/.test(location.search) || window.__noSW) return Promise.resolve(null);
    return navigator.serviceWorker.register('sw.js').then((r) => (this.sw = r)).catch((e) => { this.log.push('sw:' + e.message); return null; });
  }
  info() { return { ...Platform, screen: [screen.width, screen.height], dpr: devicePixelRatio || 1, viewport: [innerWidth, innerHeight] }; }
}

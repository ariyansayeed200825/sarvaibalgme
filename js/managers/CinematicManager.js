/* =========================================================
   CinematicManager (Parts 27 + 28)
   • The startup intro: an in-engine camera sequence over the
     real lobby island with the player's real survivor —
     logo animation, ocean approach, island orbit, descent to
     the beach camp, survivor close-up with name card, title.
     Fades between shots, subtitles in the chosen language,
     skip button / any key / tap, real loading afterwards.
   • In-game cinematic moments (new island, chapter unlocked
     or completed, hidden place found, important mission,
     clan events): a short camera move around the player plus
     a title card. They only take the camera when it is safe
     (no combat, danger, driving, swimming, building, open
     windows, raids or low health) — otherwise, or with the
     "cards" setting, only the title card shows. Skippable.
   • Remembers what was seen (profile.cine) so the intro can
     be shortened and island landfalls play once per profile.
   ========================================================= */
class CinematicManager {
  constructor(game) {
    this.game = game;
    this.active = null;     // running in-game moment
    this.queue = [];
    this.cam = null;        // camera override while a moment runs
    this.log = [];          // what played (tests, QA)
    this._mount();
  }
  get prof() { const p = this.game.save.profile; return (p.cine = p.cine || { intro: 0, islands: [] }); }
  get setting() { const s = this.game.save.settings; return s.reduceMotion && s.cineEvents === 'full' ? 'cards' : s.cineEvents || 'full'; }
  tx(k, vars) { return L.t(k, vars); }
  _mount() {
    const el = document.createElement('div');
    el.id = 'cine-layer'; el.className = 'cine-layer hidden';
    el.innerHTML = `<div class="cine-bar top"></div><div class="cine-bar bottom"></div>
      <div class="cine-title"><small></small><b></b><p></p></div><div class="cine-sub"></div>
      <button class="btn-ghost cine-skip" id="cine-skip"></button><div class="cine-fade"></div>`;
    document.body.appendChild(el);
    this.el = el;
    el.querySelector('#cine-skip').onclick = (e) => { e.stopPropagation(); this.skip(); };
  }

  /* ================= startup intro ================= */
  introPlan() {
    const mode = this.game.save.settings.introMode || 'always';
    if (mode === 'off') return 'off';
    if (mode === 'first' && this.prof.intro) return 'short';
    return 'full';
  }
  startIntro() {
    const plan = this.introPlan();
    this.intro = { plan, t: 0, start: performance.now(), cap: -1, cut: -1, dur: plan === 'short' ? INTRO.shortDuration : INTRO.duration };
    this.log.push('intro:' + plan);
    const sk = document.getElementById('btn-skip-intro'); if (sk) sk.textContent = this.tx('c27.skip');
    const logo = document.querySelector('.intro-logo'); if (logo) { logo.classList.remove('show'); logo.classList.add('anim'); setTimeout(() => logo.classList.add('show'), 200); }
    const tag = document.getElementById('intro-tag'); if (tag) { tag.textContent = this.tx('c27.tagline'); tag.classList.remove('show'); }
    document.getElementById('scr-intro').classList.toggle('intro-black', true);
    this.game.audio.playMusic('cinematic', 0.5);
    return plan;
  }
  /* camera for the intro at time t (seconds) in the lobby world */
  introCam(t) {
    const g = this.game, Lb = g.world.lobby, s = Lb.stage, d = Lb.dir, r = Lb.right;
    const sea = (() => { const l = Math.hypot(s[0], s[2]) || 1; return [s[0] / l, 0, s[2] / l]; })();
    const size = (g.world.lobbyTerrain && g.world.lobbyTerrain.size) || 300;
    const E = (a, b, k) => [MathU.lerp(a[0], b[0], k), MathU.lerp(a[1], b[1], k), MathU.lerp(a[2], b[2], k)];
    const sm = (x) => MathU.smooth(MathU.clamp(x, 0, 1));
    const ground = (p, min) => { const h = g.world.lobbyTerrain.heightAt(p[0], p[2]); if (p[1] < h + min) p[1] = h + min; return p; };
    if (t < 3) { const a = 0.6; return { pos: [Math.cos(a) * size * 0.6, 80, Math.sin(a) * size * 0.6], target: [0, 0, 0], fov: 0.9, far: 2000 }; }
    if (t < 8.4) { // ocean approach toward the beach camp
      const k = sm((t - 3) / 5.4);
      const a = [s[0] + sea[0] * 250 + r[0] * 40, 5, s[2] + sea[2] * 250 + r[2] * 40], b = [s[0] + sea[0] * 120 + r[0] * 14, 12, s[2] + sea[2] * 120 + r[2] * 14];
      return { pos: E(a, b, k), target: [s[0], s[1] + 10 - k * 4, s[2]], fov: 0.85, far: 2000 };
    }
    if (t < 13.2) { // high orbit presenting the island
      const k = sm((t - 8.4) / 4.8), a0 = Math.atan2(sea[2], sea[0]) + 0.5, ang = a0 + k * 1.1, R = size * 0.42;
      return { pos: [Math.cos(ang) * R, MathU.lerp(72, 52, k), Math.sin(ang) * R], target: [0, 4, 0], fov: 0.9, far: 2000 };
    }
    if (t < 17.2) { // glide down to the camp
      const k = sm((t - 13.2) / 4);
      const a = [s[0] + sea[0] * 46 + r[0] * 12, s[1] + 26, s[2] + sea[2] * 46 + r[2] * 12], b = [s[0] + sea[0] * 10 + r[0] * 5, s[1] + 3, s[2] + sea[2] * 10 + r[2] * 5];
      return { pos: ground(E(a, b, k), 1.5), target: [s[0], s[1] + MathU.lerp(4, 1.3, k), s[2]], fov: 0.85, far: 2000 };
    }
    if (t < 21.2) { // the survivor (faces the lobby camera: -dir)
      const k = sm((t - 17.2) / 4);
      const a = [s[0] - d[0] * 3.4 + r[0] * 1.3, s[1] + 1.55, s[2] - d[2] * 3.4 + r[2] * 1.3], b = [s[0] - d[0] * 2.5 + r[0] * 0.7, s[1] + 1.5, s[2] - d[2] * 2.5 + r[2] * 0.7];
      return { pos: ground(E(a, b, k), 1.2), target: [s[0], s[1] + 1.4, s[2]], fov: 0.7, far: 1500 };
    }
    const k = sm((t - 21.2) / 3.8); // pull back for the title
    const a = [s[0] - d[0] * 2.5 + r[0] * 0.7, s[1] + 1.5, s[2] - d[2] * 2.5 + r[2] * 0.7], b = [s[0] - d[0] * 15 + r[0] * 6, s[1] + 9, s[2] - d[2] * 15 + r[2] * 6];
    return { pos: ground(E(a, b, k), 1.2), target: [s[0] + d[0] * k * 20, s[1] + 1.4 + k * 2, s[2] + d[2] * k * 20], fov: MathU.lerp(0.7, 0.9, k), far: 2000 };
  }
  /* advance the intro; returns the camera (null when it is time to leave) */
  introFrame(dt) {
    const I = this.intro, g = this.game;
    if (!I) return null;
    I.t = (performance.now() - I.start) / 1000; // wall-clock: the intro lasts the same on slow and fast devices
    const t = I.plan === 'short' ? Math.min(I.t, 2.9) : I.t;
    const scr = document.getElementById('scr-intro');
    // logo on black for the first seconds, then the world
    scr.classList.toggle('intro-black', t < INTRO.logoUntil);
    if (I.plan === 'full') {
      if (t > INTRO.logoUntil - 0.3) { const logo = document.querySelector('.intro-logo'); if (logo && t < 21) logo.classList.remove('show'); }
      // dips to black between shots
      for (let i = 0; i < INTRO.cuts.length; i++) if (I.cut < i && t > INTRO.cuts[i] - 0.25) { I.cut = i; this._dip(scr); }
      // subtitles
      for (let i = 0; i < INTRO.captions.length; i++) if (I.cap < i && t >= INTRO.captions[i][0]) { I.cap = i; this._introCaption(INTRO.captions[i][1]); }
      if (t > 17.5 && !I.waved) { I.waved = true; g.lobbyChar.play('wave'); }
      if (t > 21.6 && !I.title) { I.title = true; const logo = document.querySelector('.intro-logo'); if (logo) logo.classList.add('show'); const tag = document.getElementById('intro-tag'); if (tag) tag.classList.add('show'); g.audio.sfx('reward'); }
      g.dayNight.time = t < 13 ? MathU.lerp(5.6, 15.2, MathU.clamp((t - 3) / 10, 0, 1)) : t > 21 ? MathU.lerp(15.2, 16.4, (t - 21) / 4) : 15.2;
    }
    if (I.t >= I.dur) { this.endIntro(); return null; }
    return this.introCam(I.plan === 'short' ? 0 : t);
  }
  _introCaption(key) {
    const cap = document.getElementById('intro-caption');
    if (!cap) return;
    const subs = this.game.save.settings.subtitles !== false;
    cap.classList.remove('show');
    setTimeout(() => {
      if (key === 'name') { const p = this.game.save.profile; cap.innerHTML = `<small>${esc(this.tx('c27.yourSurvivor'))}</small>${esc(p.survivorName || (CHARACTERS.find((c) => c.id === p.character) || {}).name || '')}`; cap.classList.add('show', 'namecard'); }
      else { cap.classList.remove('namecard'); cap.textContent = this.tx(key); if (subs) cap.classList.add('show'); }
    }, 250);
  }
  _dip(scr) { const f = scr.querySelector('.intro-dip'); if (!f) return; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  endIntro() {
    if (!this.intro) return;
    const seen = this.intro.plan === 'full' && this.intro.t > 20;
    this.log.push(this.intro.t >= this.intro.dur ? 'intro:done' : 'intro:skipped');
    this.intro = null;
    if (seen || !this.prof.intro) { this.prof.intro = Math.max(this.prof.intro || 0, seen ? 2 : 1); this.game.save.saveProfile(); }
    const cap = document.getElementById('intro-caption'); if (cap) cap.classList.remove('show', 'namecard');
    document.getElementById('scr-intro').classList.remove('intro-black');
  }

  /* ================= in-game moments ================= */
  /* is it safe to take the camera away from the player right now? */
  safe() {
    const g = this.game, p = g.player;
    if (!p || g.state !== 'game') return false;
    if (g.ui.openWindow || g.building.active || g.vehicles.driving || g.vehicles.riding) return false;
    if (g.dive && g.dive.swimming) return false;
    if (g.combat && g.combat.engaged) return false;
    if (g.wildlife && (g.wildlife.dangerList || []).length) return false;
    if (g.defense && g.defense.raid) return false;
    if (p.health < 35 || (p.hurtSlow || 0) > 0) return false;
    if (g.territory && g.territory.inEvent) return false;
    return true;
  }
  /* type: island | chapter | chapterDone | hidden | mission | clan · o: { title, sub, lines, target, key } */
  play(type, o = {}) {
    const def = CINE_EVENTS[type];
    if (!def || this.game.state !== 'game') return false;
    const mode = this.setting;
    if (o.key) { const k = this.prof.keys = this.prof.keys || []; if (k.includes(o.key)) return false; k.push(o.key); if (k.length > 400) k.splice(0, k.length - 400); this.game._profileDirty = true; }
    this.log.push(type + ':' + (o.title || ''));
    if (mode === 'off') return 'off';
    const item = { type, def, o, camera: mode === 'full' && !!def.cam };
    if (this.active) { if (this.queue.length < 3) this.queue.push(item); return 'queued'; }
    return this._start(item);
  }
  _start(item) {
    const g = this.game;
    if (item.camera && !this.safe()) item.camera = false;
    this.active = item;
    item.t = 0; item.dur = item.camera ? item.def.secs : Math.min(item.def.secs, 3.6);
    const P = g.player.pos.slice();
    item.anchor = P; item.yaw0 = g.camera.yaw;
    const title = this.el.querySelector('.cine-title');
    title.querySelector('small').textContent = this.tx(item.def.title, { n: item.o.n || '' });
    title.querySelector('b').textContent = item.o.title || '';
    title.querySelector('p').textContent = [item.o.sub, ...(item.o.lines || [])].filter(Boolean).join(' · ');
    this.el.querySelector('#cine-skip').textContent = this.tx('c27.skip');
    this.el.classList.remove('hidden', 'cards', 'out');
    this.el.classList.toggle('cards', !item.camera);
    void this.el.offsetWidth; this.el.classList.add('on');
    if (item.def.sfx) g.audio.sfx(item.def.sfx);
    document.body.classList.toggle('cine-on', item.camera); // HUD fades out while the camera is taken
    if (item.camera) { this._prevMood = g.audio.mood; g.audio.playMusic('cinematic', 1.2); }
    return item.camera ? 'camera' : 'card';
  }
  skip() {
    if (this.intro && this.game.state === 'intro') { this.game.finishIntro(); return; }
    if (this.active) this._end(true);
  }
  _end(skipped) {
    const g = this.game, it = this.active;
    if (!it) return;
    this.active = null; this.cam = null;
    document.body.classList.remove('cine-on');
    this.log.push(it.type + (skipped ? ':skipped' : ':done'));
    this.el.classList.remove('on'); this.el.classList.add('out');
    setTimeout(() => { if (!this.active) this.el.classList.add('hidden'); }, 400);
    if (it.camera) { g.camera.snap && g.camera.snap(g.player); if (this._prevMood && this._prevMood !== 'cinematic') g.audio.playMusic(this._prevMood, 2); else g.audio.playMusic('explore', 2); }
    const next = this.queue.shift();
    if (next) setTimeout(() => { if (!this.active && g.state === 'game') this._start(next); }, 450);
  }
  update(dt) {
    const it = this.active, g = this.game;
    if (!it) return;
    if (g.state !== 'game') { this._end(true); return; }
    it.t += dt;
    // danger mid-sequence: hand the camera back at once
    if (it.camera && it.t > 0.3 && !this.safe() && !g.ui.openWindow) { it.camera = false; this.cam = null; this.el.classList.add('cards'); document.body.classList.remove('cine-on'); g.camera.snap && g.camera.snap(g.player); }
    if (it.t > 0.5 && (g.input.pressed('Escape') || (it.camera && g.input.justPressed.size))) { this._end(true); return; }
    if (it.t >= it.dur) { this._end(false); return; }
    this.cam = it.camera ? this._cam(it) : null;
  }
  _cam(it) {
    const P = it.anchor, k = MathU.smooth(MathU.clamp(it.t / it.dur, 0, 1)), g = this.game;
    const tgt = [P[0], P[1] + 1.3, P[2]];
    const floor = (p) => { const h = g.world.heightAt(p[0], p[2]); if (p[1] < h + 1) p[1] = h + 1; return p; };
    if (it.def.cam === 'orbit') {
      const a = it.yaw0 + Math.PI + k * 1.0, R = MathU.lerp(8, 15, k), h = MathU.lerp(3, 8, k);
      return { pos: floor([P[0] + Math.sin(a) * R, P[1] + h, P[2] + Math.cos(a) * R]), target: tgt, fov: 0.9, far: 1500 };
    }
    if (it.def.cam === 'push') {
      const a = it.yaw0 + Math.PI + 0.35, R = MathU.lerp(14, 4.5, k), h = MathU.lerp(7, 2, k);
      return { pos: floor([P[0] + Math.sin(a) * R, P[1] + h, P[2] + Math.cos(a) * R]), target: tgt, fov: 0.85, far: 1500 };
    }
    if (it.def.cam === 'reveal') { // look from the player to the place, then back
      const T = it.o.target || tgt, w = Math.sin(Math.PI * MathU.clamp(it.t / it.dur, 0, 1));
      const a = it.yaw0 + Math.PI, pos = floor([P[0] + Math.sin(a) * 6, P[1] + 4 + w * 4, P[2] + Math.cos(a) * 6]);
      return { pos, target: [MathU.lerp(tgt[0], T[0], w), MathU.lerp(tgt[1], T[1] + 1, w), MathU.lerp(tgt[2], T[2], w)], fov: 0.85, far: 1500 };
    }
    return null;
  }
  /* first landfall on an island (once per profile) */
  onWorldReady(def) {
    const P = this.prof;
    if (P.islands.includes(def.id)) return;
    P.islands.push(def.id); this.game._profileDirty = true;
    setTimeout(() => this.play('island', { title: def.name }), 900);
  }
  reset() { if (this.active) this._end(true); this.queue = []; }
}

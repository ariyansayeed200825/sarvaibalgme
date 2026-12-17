/* =========================================================
   AudioManager: all sound is synthesised with Web Audio:
   generative music, ambient wind/waves/birds/crickets, SFX.
   ========================================================= */
class AudioManager {
  constructor() {
    this.ctx = null;
    this.musicVol = 0.6;
    this.sfxVol = 0.8;
    this.mood = null;
    this.moodChanges = 0;
    this.ambientOn = false;
    this.night = 0;
  }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    // Part 13: separate buses — master ← music / sound effects / ambient / UI
    this.master = c.createGain(); this.master.gain.value = 0.9;
    // Parts 25/26: environment filter (muffled underwater, a little dull in caves) between the mix and the speakers
    this.envFilter = c.createBiquadFilter(); this.envFilter.type = 'lowpass'; this.envFilter.frequency.value = 20000; this.envFilter.Q.value = 0.5;
    this.master.connect(this.envFilter); this.envFilter.connect(c.destination);
    this.musicGain = c.createGain(); this.musicGain.connect(this.master);
    this.sfxGain = c.createGain(); this.sfxGain.connect(this.master);
    this.ambBus = c.createGain(); this.ambBus.connect(this.master);
    this.uiGain = c.createGain(); this.uiGain.connect(this.master);
    this.combatGain = c.createGain(); this.combatGain.connect(this.sfxGain); // Part 21: combat sounds (part of the sound effects volume)
    this.charGain = c.createGain(); this.charGain.connect(this.master);   // Parts 27/28: character sounds (footsteps, jumps, swimming, eating, hurt)
    this.voiceGain = c.createGain(); this.voiceGain.connect(this.master); // Parts 27/28: dialogue voices
    this.ambGain = c.createGain(); this.ambGain.gain.value = 0; this.ambGain.connect(this.ambBus); // fades ambience in/out
    if (this.cfg) this.applySettings(this.cfg); else this.setVolumes(this.musicVol, this.sfxVol);
    // noise buffer
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // music bus with simple feedback delay "reverb"
    this.musicIn = c.createGain();
    const dly = c.createDelay(1); dly.delayTime.value = 0.37;
    const fb = c.createGain(); fb.gain.value = 0.38;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    this.musicIn.connect(this.musicGain);
    this.musicIn.connect(dly); dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(this.musicGain);
    // Parts 25/26: cave echo (a feedback delay fed by the sound effects) and the underwater / cave ambience beds
    this.echoSend = c.createGain(); this.echoSend.gain.value = 0;
    const ed = c.createDelay(1); ed.delayTime.value = 0.21; const efb = c.createGain(); efb.gain.value = 0.42; const elp = c.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 1800;
    this.sfxGain.connect(this.echoSend); this.echoSend.connect(ed); ed.connect(elp); elp.connect(efb); efb.connect(ed); elp.connect(this.master);
    this.zoneGain = c.createGain(); this.zoneGain.gain.value = 0; this.zoneGain.connect(this.ambBus);
    const zn = this._noiseSrc(); this.zoneFilter = c.createBiquadFilter(); this.zoneFilter.type = 'lowpass'; this.zoneFilter.frequency.value = 260; zn.connect(this.zoneFilter); this.zoneFilter.connect(this.zoneGain); zn.start();
    this._schedTimer = setInterval(() => this._schedule(), 100);
    this._ambTimer = setInterval(() => this._ambientTick(), 250);
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  /* Parts 25/26: where the listener is — null (open air), 'underwater' or 'cave' */
  setZone(zone) {
    this.zone = zone;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.envFilter.frequency.setTargetAtTime(zone === 'underwater' ? 700 : zone === 'cave' ? 5200 : 20000, t, 0.15);
    this.echoSend.gain.setTargetAtTime(zone === 'cave' ? 0.35 : 0, t, 0.3);
    this.zoneFilter.frequency.setTargetAtTime(zone === 'underwater' ? 300 : 180, t, 0.3);
    this.zoneGain.gain.setTargetAtTime(zone === 'underwater' ? 0.14 : zone === 'cave' ? 0.05 : 0, t, 0.4);
    if (this.ambGain && this.ambientOn) this.ambGain.gain.setTargetAtTime(zone ? 0.35 : 1, t, 0.4);
  }
  setVolumes(music, sfx) {
    if (this.cfg) { this.cfg.musicVol = music; this.cfg.sfxVol = sfx; return this.applySettings(this.cfg); }
    this.musicVol = music; this.sfxVol = sfx;
    if (!this.ctx) return;
    this.musicGain.gain.setTargetAtTime(music * 0.5, this.ctx.currentTime, 0.1);
    this.sfxGain.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.1);
  }
  /* Part 13: audio settings → bus gains (immediate) */
  levels(s = this.cfg || {}) {
    return {
      master: s.mute ? 0 : (s.masterVol ?? 0.9),
      music: s.musicOn === false ? 0 : (s.musicVol ?? 0.6) * 0.5,
      sfx: s.sfxVol ?? 0.8,
      ambient: s.ambientOn === false ? 0 : (s.ambientVol ?? 0.8),
      ui: s.uiVol ?? 0.7,
      char: s.charVol ?? 0.85,
      voice: s.voiceVol ?? 0.8,
    };
  }
  applySettings(s) {
    this.cfg = s;
    this.musicVol = s.musicVol; this.sfxVol = s.sfxVol;
    if (!this.ctx) return;
    const L = this.levels(s), t = this.ctx.currentTime;
    const set = (node, v) => { node.gain.cancelScheduledValues(t); node.gain.value = v; };
    set(this.master, L.master); set(this.musicGain, L.music); set(this.sfxGain, L.sfx); set(this.ambBus, L.ambient); set(this.uiGain, L.ui);
    if (this.combatGain) set(this.combatGain, s.combatVol ?? 1);
    if (this.charGain) { set(this.charGain, L.char); set(this.voiceGain, L.voice); }
  }
  /* audio test: a short sample on one channel (or every channel in turn) */
  test(bus) {
    this.init(); this.resume();
    if (!this.ctx) return false;
    const c = this.ctx, t = c.currentTime + 0.05;
    if (bus === 'voice') { this.voice('test', 'Hello there, survivor!'); this.lastTest = bus; return true; }
    if (bus === 'char') { for (let i = 0; i < 4; i++) setTimeout(() => this.footstep(i % 2 ? 'sand' : 'wood'), i * 260); this.lastTest = bus; return true; }
    const out = { master: this.sfxGain, music: this.musicIn, sfx: this.sfxGain, ambient: this.ambBus, ui: this.uiGain }[bus] || this.sfxGain;
    if (bus === 'ambient') {
      const s = this._noiseSrc(), f = c.createBiquadFilter(), g = c.createGain();
      f.type = 'lowpass'; f.frequency.value = 600; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + 1.3);
    } else {
      const notes = bus === 'music' ? [57, 60, 64, 69] : bus === 'ui' ? [83, 88] : [64, 67, 72];
      notes.forEach((n, i) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = bus === 'music' ? 'triangle' : 'sine'; o.frequency.value = 440 * Math.pow(2, (n - 69) / 12);
        const tt = t + i * 0.14; g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(bus === 'music' ? 0.2 : 0.12, tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.4);
        o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.45);
      });
    }
    this.lastTest = bus;
    return true;
  }
  _noiseSrc() { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; return s; }

  /* ---------------- music (Parts 27/28: moods with smooth crossfades) ---------------- */
  /* moods: menu, lobby, cinematic, explore, survival, mission, base (MUSIC_MOODS); 'intro' / 'game' are older names */
  moodDef(m) { const M = typeof MUSIC_MOODS !== 'undefined' ? MUSIC_MOODS : null; if (!M) return null; return M[m] || M[(typeof MUSIC_MOOD_ALIAS !== 'undefined' && MUSIC_MOOD_ALIAS[m]) || 'explore']; }
  playMusic(mood, fade = 2.5) {
    if (!this.ctx) { this.mood = mood; return; }
    if (this.mood === mood) return;
    const c = this.ctx, t = c.currentTime;
    // the old mood's notes keep ringing on their own bus while it fades out; the new mood fades in on a fresh bus
    if (this.moodBus) { const old = this.moodBus; old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => { try { old.disconnect(); } catch (e) {} }, (fade + 8) * 1000); }
    const bus = c.createGain(); bus.gain.setValueAtTime(this.moodBus ? 0.0001 : 1, t); if (this.moodBus) bus.gain.linearRampToValueAtTime(1, t + fade); bus.connect(this.musicIn);
    this.moodBus = bus;
    this.mood = mood;
    this.moodSince = performance.now();
    this.nextBar = t + (this.moodChanges++ ? 0.3 : 0.1);
    this.bar = 0;
    (this.moodLog = this.moodLog || []).push(mood); if (this.moodLog.length > 30) this.moodLog.shift();
  }
  stopMusic() { this.mood = null; if (this.moodBus && this.ctx) this.moodBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.5); }
  _schedule() {
    if (!this.ctx || !this.mood) return;
    if (this.cfg && (this.cfg.musicOn === false || this.cfg.mute)) { this.nextBar = this.ctx.currentTime + 0.1; return; } // Part 13: music off → nothing scheduled
    const c = this.ctx, M = this.moodDef(this.mood) || { len: 3.2 };
    while (this.nextBar < c.currentTime + 0.6) {
      this._bar(this.nextBar, this.bar, M);
      this.nextBar += M.len;
      this.bar++;
    }
  }
  _bar(t, bar, M) {
    const c = this.ctx, out = this.moodBus || this.musicIn;
    M = M || { chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], len: 3.2, pad: 0.02, cut: 650, arp: 8, drum: 1, bass: 0.09 };
    const ch = M.chords[bar % M.chords.length], len = M.len;
    const f = (m) => 440 * Math.pow(2, (m - 69) / 12);
    // pad (two detuned saws per note through a low-pass; cinematic swells open the filter)
    for (const n of ch) {
      for (const det of [-6, 6]) {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f(n); o.detune.value = det;
        const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.setValueAtTime(M.cut, t);
        if (M.swell) flt.frequency.linearRampToValueAtTime(M.cut * 2.2, t + len * 0.8);
        const g = c.createGain(); g.gain.value = 0;
        g.gain.linearRampToValueAtTime(M.pad, t + 0.8);
        g.gain.linearRampToValueAtTime(0, t + len + 0.6);
        o.connect(flt); flt.connect(g); g.connect(out);
        o.start(t); o.stop(t + len + 0.7);
      }
    }
    // bass: one long note, or pulsing eighths for mission tension
    const bassHits = M.pulse ? 8 : 1;
    for (let i = 0; i < bassHits; i++) {
      const tt = t + (i * len) / bassHits, d = M.pulse ? len / bassHits * 0.9 : len;
      const b = c.createOscillator(); b.type = 'triangle'; b.frequency.value = f(ch[0] - 12);
      const bg = c.createGain(); bg.gain.setValueAtTime(0.0001, tt); bg.gain.exponentialRampToValueAtTime(M.bass * (M.pulse && i % 2 ? 0.6 : 1), tt + 0.03); bg.gain.exponentialRampToValueAtTime(0.0001, tt + d);
      b.connect(bg); bg.connect(out); b.start(tt); b.stop(tt + d + 0.02);
    }
    // pluck arpeggio (marimba-like)
    const pat = [0, 1, 2, 1, 2, 0, 2, 1];
    for (let i = 0; i < M.arp; i++) {
      const tt = t + (i * len) / M.arp;
      const n = ch[pat[i % 8]] + 12 + (i === 4 ? 7 : 0);
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f(n);
      const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f(n) * 4;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.06, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.9);
      const g2 = c.createGain(); g2.gain.setValueAtTime(0.02, tt); g2.gain.exponentialRampToValueAtTime(0.0001, tt + 0.15);
      o.connect(g); o2.connect(g2); g.connect(out); g2.connect(out);
      o.start(tt); o.stop(tt + 1); o2.start(tt); o2.stop(tt + 0.2);
    }
    // drums: 1 soft tribal · 2 heartbeat · 3 pulse · 4 cinematic hits
    const drum = (tt, v, f0 = 110, f1 = 45, dur = 0.35) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0, tt); o.frequency.exponentialRampToValueAtTime(f1, tt + dur * 0.7); const g = c.createGain(); g.gain.setValueAtTime(v, tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + dur); o.connect(g); g.connect(out); o.start(tt); o.stop(tt + dur + 0.05); };
    if (M.drum === 1) for (let i = 0; i < 4; i++) drum(t + (i * len) / 4, i % 2 ? 0.08 : 0.16);
    if (M.drum === 2) for (let i = 0; i < 2; i++) { const tt = t + (i * len) / 2; drum(tt, 0.13, 70, 40, 0.25); drum(tt + 0.22, 0.08, 70, 40, 0.22); }
    if (M.drum === 3) for (let i = 0; i < 4; i++) drum(t + (i * len) / 4, 0.12, 95, 50, 0.22);
    if (M.drum === 4) { drum(t, 0.22, 80, 32, 1.2); if (bar % 2) drum(t + len * 0.75, 0.12, 90, 40, 0.6); }
  }
  /* Parts 27/28: music director — picks the mood from what is happening around the player (held for a while to avoid flicker) */
  directMusic(g, dt) {
    if (!this.ctx || g.state !== 'game' || (g.cine && g.cine.active)) return;
    this._dirT = (this._dirT || 0) - dt;
    if (this._dirT > 0) return;
    this._dirT = 1;
    const p = g.player; if (!p) return;
    let want = 'explore';
    const threat = (g.combat && g.combat.engaged) || (g.wildlife && (g.wildlife.dangerList || []).some((e) => ['chase', 'attack'].includes(e.state))) || (g.defense && !!g.defense.raid);
    const night = g.dayNight && g.dayNight.isNight, storm = g.weather && ['storm', 'blizzard', 'sandstorm'].includes(g.weather.type);
    const low = p.health < 35 || p.hunger < 15 || p.thirst < 15;
    const base = g.building && g.building.structures.filter((b) => V3.dist2D(b.pos, p.pos) < 22).length >= 5;
    const mission = g.expedition && g.expedition.s && (g.expedition.s.xm.active || []).some((m) => { const loc = m.target && g.world.locations.find((l) => l.id === m.target); return loc && V3.dist2D(loc.pos, p.pos) < 60; });
    if (threat || mission) want = 'mission';
    else if (low || storm || (night && !base)) want = 'survival';
    else if (base) want = 'base';
    if (want === this.mood) return;
    const held = performance.now() - (this.moodSince || 0);
    if (held < (want === 'mission' ? 3000 : 12000)) return; // tension starts quickly; calmer moods wait
    this.playMusic(want, want === 'mission' ? 1.5 : 3.5);
  }

  /* ---------------- Parts 27/28: footsteps by surface, swim strokes, voices ---------------- */
  footstep(surface = 'sand') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, out = this.charGain || this.sfxGain;
    const n = (ftype, freq, dur, vol, delay = 0, q = 1) => { const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(vol, t + delay); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t + delay, Math.random()); s.stop(t + delay + dur + 0.02); };
    const r = Math.random() * 0.25 + 0.88;
    switch (surface) {
      case 'sand': n('lowpass', 900 * r, 0.11, 0.06); n('highpass', 4000, 0.06, 0.015, 0.02); break;
      case 'grass': n('bandpass', 1800 * r, 0.09, 0.07, 0, 0.8); n('highpass', 5000, 0.05, 0.02, 0.03); break;
      case 'stone': n('bandpass', 2600 * r, 0.04, 0.09, 0, 3); n('lowpass', 400, 0.05, 0.05); break;
      case 'wood': n('bandpass', 700 * r, 0.07, 0.12, 0, 4); n('lowpass', 250, 0.08, 0.06); break;
      case 'snow': n('lowpass', 1400 * r, 0.16, 0.06, 0, 0.6); n('bandpass', 3000, 0.08, 0.02, 0.04, 2); break;
      case 'water': n('lowpass', 1600 * r, 0.22, 0.09); n('bandpass', 2600, 0.1, 0.03, 0.05, 2); break;
      default: n('lowpass', 600 * r, 0.07, 0.07);
    }
    this.lastStep = surface;
  }
  /* a short babble of syllables for a dialogue line (no recorded speech): pitch is fixed per speaker */
  voice(speaker, text, opts = {}) {
    if (!this.ctx || !text) return 0;
    const c = this.ctx, out = this.voiceGain || this.sfxGain;
    let h = 0; for (const ch of String(speaker)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const base = opts.pitch || 150 + (h % 9) * 22, words = String(text).split(/\s+/).filter(Boolean);
    const syl = Math.min(18, Math.max(3, Math.round(words.length * 1.3)));
    const t0 = c.currentTime + 0.05;
    for (let i = 0; i < syl; i++) {
      const tt = t0 + i * 0.085, f0 = base * (1 + ((h >> (i % 16)) & 3) * 0.06) * (i === syl - 1 ? 0.85 : 1);
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f0, tt); o.frequency.linearRampToValueAtTime(f0 * 0.92, tt + 0.07);
      const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 900 + ((h >> (i % 12)) & 7) * 120; fl.Q.value = 2;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.06, tt + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.075);
      o.connect(fl); fl.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.09);
    }
    this.lastVoice = { speaker, syl };
    return syl;
  }
  /* Parts 27/28: environment around the player → forest rustle, wind exposure (called every frame in a world) */
  envUpdate(g, dt) {
    if (!this.ctx || !this.ambientNodes || !g.player) return;
    this._envT = (this._envT || 0) - dt;
    if (this._envT > 0) return;
    this._envT = 0.5;
    const p = g.player, c = this.ctx, t = c.currentTime;
    let trees = 0; if (g.resources && g.resources.near) for (const n of g.resources.near(p.pos[0], p.pos[2])) if (n.type === 'tree' && !n.depletedAt && V3.dist2D(n.pos, p.pos) < 16) trees++;
    this.forestDensity = Math.min(1, trees / 10);
    if (!this.forestNodes) {
      const s = this._noiseSrc(), f = c.createBiquadFilter(), gn = c.createGain();
      f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.6; gn.gain.value = 0;
      s.connect(f); f.connect(gn); gn.connect(this.ambGain); s.start();
      this.forestNodes = { f, gn };
    }
    const W = this.weather || { wind: 0.3 };
    this.forestNodes.gn.gain.setTargetAtTime(this.zone ? 0 : this.forestDensity * (0.02 + W.wind * 0.03), t, 1.2);
    this.forestNodes.f.frequency.setTargetAtTime(2200 + Math.sin(t * 0.2) * 500, t, 1.5);
    this.forest = this.forestDensity > 0.3 || (g.world.def && g.world.def.id === 'jungle');
  }

  /* ---------------- ambient ---------------- */
  startAmbient(level = 1) {
    if (!this.ctx) return;
    const c = this.ctx;
    if (!this.ambientNodes) {
      // wind
      const wn = this._noiseSrc();
      const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.7;
      const wg = c.createGain(); wg.gain.value = 0.05;
      wn.connect(wf); wf.connect(wg); wg.connect(this.ambGain); wn.start();
      // waves
      const sn = this._noiseSrc();
      const sf = c.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 700;
      const sg = c.createGain(); sg.gain.value = 0.1;
      sn.connect(sf); sf.connect(sg); sg.connect(this.ambGain); sn.start();
      // rain
      const rn = this._noiseSrc();
      const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 900;
      const rg = c.createGain(); rg.gain.value = 0;
      rn.connect(rf); rf.connect(rg); rg.connect(this.ambGain); rn.start();
      // Part 16: rain drumming on a roof (low, muffled) and a cold wind whistle
      const on = this._noiseSrc();
      const of = c.createBiquadFilter(); of.type = 'bandpass'; of.frequency.value = 420; of.Q.value = 1.2;
      const og = c.createGain(); og.gain.value = 0;
      on.connect(of); of.connect(og); og.connect(this.ambGain); on.start();
      const wo = c.createOscillator(); wo.type = 'sine'; wo.frequency.value = 900;
      const wog = c.createGain(); wog.gain.value = 0;
      wo.connect(wog); wog.connect(this.ambGain); wo.start();
      this.ambientNodes = { wf, wg, sf, sg, rg, rf, og, wo, wog };
    }
    this.ambGain.gain.setTargetAtTime(level, c.currentTime, 1.0);
    this.ambientOn = true;
    this.waveProximity = 1;
  }
  stopAmbient() {
    if (!this.ctx) return;
    this.ambGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.5);
    this.ambientOn = false;
  }
  _ambientTick() {
    if (!this.ctx || !this.ambientOn || !this.ambientNodes) return;
    const c = this.ctx, t = c.currentTime, A = this.ambientNodes;
    // wind gusts
    A.wf.frequency.setTargetAtTime(350 + Math.sin(t * 0.3) * 200 + Math.random() * 150, t, 0.8);
    const W = this.weather || { rain: 0, wind: 0.3 };
    A.wg.gain.setTargetAtTime((0.03 + (Math.sin(t * 0.17) * 0.5 + 0.5) * 0.06) * (0.6 + W.wind * 2.2), t, 0.8);
    A.rg.gain.setTargetAtTime(W.rain * 0.22 * (this.sheltered ? 0.5 : 1), t, 0.6);
    // Part 16: heavy rain is lower and fuller than a light shower; a roof drums and drips; cold wind whistles
    if (A.rf) A.rf.frequency.setTargetAtTime(W.heavy ? 600 : 1500, t, 1.2);
    if (A.og) A.og.gain.setTargetAtTime(W.roof ? W.rain * 0.3 : 0, t, 0.8);
    if (W.roof && Math.random() < W.rain * 0.6) this._drip();
    if (A.wog) { A.wo.frequency.setTargetAtTime(700 + Math.sin(t * 0.4) * 250 + W.wind * 300, t, 0.6); A.wog.gain.setTargetAtTime(W.cold && W.wind > 0.6 && !this.sheltered ? 0.008 * W.wind : 0, t, 1); }
    if (W.wind > 1 && !this._gusted && Math.random() < 0.02) { this._gusted = true; this.sfx('whoosh'); setTimeout(() => (this._gusted = false), 6000); }
    // island & night ambience
    if (this.night > 0.5 && this.howls && Math.random() < 0.012) this.creature('howl', 0.25);
    if (this.night > 0.5 && this.owls && Math.random() < 0.02) this.creature('hoot', 0.3);
    if (this.forest && this.night < 0.5 && Math.random() < 0.05) this.creature(Math.random() < 0.5 ? 'chatter' : 'chirp', 0.2);
    // wave swells
    const sw = Math.pow(Math.sin(t * 0.55) * 0.5 + 0.5, 2);
    A.sg.gain.setTargetAtTime((0.04 + sw * 0.16) * (this.waveProximity ?? 1), t, 0.4);
    A.sf.frequency.setTargetAtTime(400 + sw * 900, t, 0.4);
    // birds by day, crickets by night — Part 16: more birds in spring, few in winter; crickets in warm seasons; quiet in heavy rain
    const se = { spring: [1.5, 1], summer: [1, 1.4], autumn: [0.6, 0.7], winter: [0.2, 0] }[this.season] || [1, 1], hush = W.rain > 0.4 ? 0.3 : 1;
    if (this.zone === 'underwater' && Math.random() < 0.25) this.sfx('bubble');
    if (this.zone === 'cave' && Math.random() < 0.18) this._drip();
    if (this.zone) return; // no birds or crickets underground / underwater
    if (this.night < 0.5 && Math.random() < 0.09 * se[0] * hush) this._bird();
    if (this.night > 0.5 && Math.random() < 0.5 * se[1] * hush) this._cricket();
    if (this.fireNear > 0 && Math.random() < 0.8) this._crackle(this.fireNear);
  }
  _bird() {
    const c = this.ctx, t = c.currentTime + Math.random() * 0.2;
    const base = 1800 + Math.random() * 2200;
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const tt = t + i * 0.13;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(base, tt); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), tt + 0.06);
      o.frequency.exponentialRampToValueAtTime(base * 0.9, tt + 0.1);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.025, tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.11);
      const p = c.createStereoPanner(); p.pan.value = Math.random() * 2 - 1;
      o.connect(g); g.connect(p); p.connect(this.ambGain); o.start(tt); o.stop(tt + 0.12);
    }
  }
  _drip() { // a single water drop from a roof edge (Part 16)
    const c = this.ctx, t = c.currentTime + Math.random() * 0.3;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(1400 + Math.random() * 900, t); o.frequency.exponentialRampToValueAtTime(500, t + 0.05);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    const p = c.createStereoPanner(); p.pan.value = Math.random() * 2 - 1;
    o.connect(g); g.connect(p); p.connect(this.ambGain); o.start(t); o.stop(t + 0.08);
  }
  _cricket() {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 4200 + Math.random() * 400;
    const g = c.createGain(); g.gain.value = 0;
    for (let i = 0; i < 3; i++) { g.gain.setValueAtTime(0.006, t + i * 0.05); g.gain.setValueAtTime(0, t + i * 0.05 + 0.025); }
    const p = c.createStereoPanner(); p.pan.value = Math.random() * 2 - 1;
    o.connect(g); g.connect(p); p.connect(this.ambGain); o.start(t); o.stop(t + 0.2);
  }
  _crackle(level) {
    const c = this.ctx, t = c.currentTime + Math.random() * 0.2;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2000;
    const g = c.createGain(); g.gain.setValueAtTime(0.05 * level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    s.connect(f); f.connect(g); g.connect(this.sfxGain); s.start(t, Math.random()); s.stop(t + 0.04);
  }

  /* ---------------- SFX ---------------- */
  /* creature voices (procedural), volume by distance; at most a few per second */
  creature(kind, vol = 1) {
    if (!this.ctx || !kind) return;
    const now = this.ctx.currentTime;
    this._cr = (this._cr || []).filter((t) => now - t < 1);
    if (this._cr.length >= 3) return;
    this._cr.push(now);
    const c = this.ctx, t = now;
    const out = c.createGain(); out.gain.value = vol; out.connect(this.sfxGain);
    const tone = (type, f0, f1, dur, v, delay = 0) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + delay); g.gain.exponentialRampToValueAtTime(v, t + delay + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g); g.connect(out); o.start(t + delay); o.stop(t + delay + dur + 0.05);
    };
    const noise = (ftype, freq, dur, v, delay = 0, q = 1) => {
      const n = this._noiseSrc(); const f = c.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + delay); g.gain.exponentialRampToValueAtTime(v, t + delay + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      n.connect(f); f.connect(g); g.connect(out); n.start(t + delay); n.stop(t + delay + dur + 0.05);
    };
    switch (kind) {
      case 'howl': tone('sine', 380, 620, 0.7, 0.06); tone('sine', 620, 420, 1.1, 0.06, 0.7); break;
      case 'growl': noise('lowpass', 260, 0.8, 0.22, 0, 4); tone('sawtooth', 70, 60, 0.8, 0.03); break;
      case 'roar': noise('bandpass', 300, 1.1, 0.3, 0, 2); tone('sawtooth', 110, 70, 1.0, 0.05); break;
      case 'deer': tone('square', 600, 380, 0.18, 0.04); break;
      case 'squeak': tone('sine', 1800, 2400, 0.08, 0.03); break;
      case 'grunt': noise('lowpass', 300, 0.25, 0.2, 0, 3); tone('square', 90, 70, 0.2, 0.03); break;
      case 'yip': tone('triangle', 900, 1300, 0.1, 0.05); tone('triangle', 1000, 1400, 0.1, 0.05, 0.15); break;
      case 'chirp': for (let i = 0; i < 3; i++) tone('sine', 2200 + i * 200, 3000, 0.06, 0.03, i * 0.08); break;
      case 'hiss': noise('highpass', 3000, 0.5, 0.12); break;
      case 'chatter': for (let i = 0; i < 4; i++) tone('square', 900 + Math.random() * 400, 700, 0.07, 0.03, i * 0.09); break;
      case 'cluck': for (let i = 0; i < 3; i++) tone('square', 520 + i * 40, 380, 0.07, 0.025, i * 0.11); break;
      case 'moo': tone('sawtooth', 140, 105, 0.9, 0.035); tone('sine', 280, 210, 0.9, 0.03); break;
      case 'bleat': tone('sawtooth', 520, 480, 0.4, 0.03); break;
      case 'squawk': tone('square', 700, 500, 0.2, 0.04); break;
      case 'hoot': tone('sine', 380, 360, 0.25, 0.06); tone('sine', 380, 340, 0.4, 0.06, 0.35); break;
      case 'rumble': noise('lowpass', 120, 1.2, 0.4, 0, 1); break;
      case 'click': for (let i = 0; i < 5; i++) noise('bandpass', 2500, 0.03, 0.2, i * 0.07, 6); break;
      case 'wail': tone('sine', 300, 600, 1.0, 0.05); tone('sine', 310, 590, 1.0, 0.04); break;
      // Part 22: vehicles
      case 'horn': tone('square', 392, 392, 0.45, 0.05); tone('square', 494, 494, 0.45, 0.04); break;
      case 'bikebell': tone('sine', 2100, 2090, 0.25, 0.06); tone('sine', 2100, 2090, 0.3, 0.05, 0.16); break;
      case 'pour': for (let i = 0; i < 4; i++) noise('bandpass', 700 + i * 120, 0.12, 0.12, i * 0.13, 3); break;
      case 'wrench': noise('bandpass', 3200, 0.06, 0.18, 0, 8); tone('triangle', 1800, 1500, 0.08, 0.03); break;
      case 'stall': tone('sawtooth', 70, 30, 0.6, 0.06); noise('lowpass', 300, 0.4, 0.12); break;
      case 'tireThump': noise('lowpass', 180, 0.18, 0.35); break;
    }
  }
  /* continuous engine sound for vehicles (two detuned oscillators through a low-pass filter) */
  engine(on, kind = 'land') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    if (on && !this.eng) {
      const o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = 45; o2.frequency.value = 46.5;
      lp.type = 'lowpass'; lp.frequency.value = kind === 'boat' ? 380 : kind === 'bike' ? 900 : 520; lp.Q.value = 2; // Part 22: motorcycles sound higher
      g.gain.value = 0.0001; g.gain.setTargetAtTime(0.05, t, 0.2);
      o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.sfxGain);
      o1.start(); o2.start();
      this.eng = { o1, o2, lp, g, kind };
    } else if (!on && this.eng) {
      const e = this.eng; this.eng = null;
      e.g.gain.setTargetAtTime(0.0001, t, 0.15);
      setTimeout(() => { try { e.o1.stop(); e.o2.stop(); } catch (x) {} }, 600);
    }
  }
  engineSet(rpm, throttle, running) {
    if (!this.eng || !this.ctx) return;
    const t = this.ctx.currentTime, e = this.eng;
    const f = running ? 42 + rpm * 95 + throttle * 12 : 0.0001;
    e.o1.frequency.setTargetAtTime(Math.max(20, f), t, 0.08);
    e.o2.frequency.setTargetAtTime(Math.max(20, f * 1.03), t, 0.08);
    e.g.gain.setTargetAtTime(running ? 0.035 + throttle * 0.03 + rpm * 0.02 : 0.0001, t, 0.1);
  }
  sfx(name) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const bus = ['hover', 'click', 'open', 'close', 'notify', 'message', 'error'].includes(name) ? this.uiGain : AudioManager.CHAR_SFX.has(name) && this.charGain ? this.charGain : AudioManager.COMBAT_SFX.has(name) && this.combatGain ? this.combatGain : this.sfxGain; // Part 13: UI sound bus · Part 21: combat bus
    const tone = (type, f0, f1, dur, vol, delay = 0) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + delay); g.gain.exponentialRampToValueAtTime(vol, t + delay + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g); g.connect(bus); o.start(t + delay); o.stop(t + delay + dur + 0.02);
    };
    const noise = (ftype, freq, dur, vol, delay = 0, q = 1) => {
      const s = c.createBufferSource(); s.buffer = this.noise;
      const f = c.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.setValueAtTime(vol, t + delay); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      s.connect(f); f.connect(g); g.connect(bus); s.start(t + delay, Math.random()); s.stop(t + delay + dur + 0.02);
    };
    switch (name) {
      case 'hover': tone('sine', 1400, 1600, 0.05, 0.02); break;
      case 'click': tone('triangle', 900, 600, 0.08, 0.08); noise('highpass', 3000, 0.03, 0.03); break;
      case 'open': tone('sine', 500, 900, 0.15, 0.06); tone('sine', 750, 1350, 0.15, 0.03, 0.05); break;
      case 'close': tone('sine', 900, 500, 0.12, 0.05); break;
      case 'pickup': tone('sine', 700, 1200, 0.1, 0.08); tone('sine', 1100, 1700, 0.12, 0.05, 0.07); break;
      case 'bubble': for (let i = 0; i < 3; i++) tone('sine', 380 + Math.random() * 300, 900 + Math.random() * 500, 0.06, 0.03, i * 0.07); break; // Parts 25/26
      case 'dig': noise('lowpass', 500, 0.25, 0.3); noise('bandpass', 1500, 0.08, 0.12, 0.1, 2); break;
      case 'treasure': [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f * 1.01, 0.25, 0.07, i * 0.09)); noise('highpass', 6000, 0.4, 0.04, 0.3); break;
      case 'chop': noise('bandpass', 900, 0.12, 0.35, 0, 2); tone('square', 160, 70, 0.1, 0.05); break;
      case 'stone': noise('bandpass', 2500, 0.08, 0.3, 0, 3); tone('triangle', 400, 200, 0.06, 0.06); break;
      case 'metal': tone('square', 1300, 1250, 0.25, 0.03); tone('sine', 2650, 2600, 0.3, 0.03); noise('highpass', 4000, 0.05, 0.08); break;
      case 'build': for (let i = 0; i < 3; i++) { noise('bandpass', 700, 0.08, 0.25, i * 0.16, 3); tone('square', 200, 90, 0.07, 0.04, i * 0.16); } break;
      case 'place': tone('triangle', 300, 150, 0.2, 0.1); noise('lowpass', 600, 0.2, 0.15); break;
      case 'error': tone('square', 220, 180, 0.12, 0.04); tone('square', 180, 150, 0.15, 0.04, 0.1); break;
      case 'eat': for (let i = 0; i < 3; i++) noise('bandpass', 1200, 0.06, 0.15, i * 0.12, 2); break;
      case 'drink': for (let i = 0; i < 4; i++) tone('sine', 300 + i * 40, 600, 0.08, 0.05, i * 0.1); break;
      case 'step': noise('lowpass', 500 + Math.random() * 300, 0.07, 0.07); break;
      case 'stroke': noise('lowpass', 900 + Math.random() * 300, 0.32, 0.09, 0, 0.7); noise('bandpass', 2400, 0.12, 0.03, 0.08, 2); break; // Parts 27/28: a swim stroke
      case 'jump': noise('lowpass', 700, 0.12, 0.1); break;
      case 'land': noise('lowpass', 300, 0.15, 0.2); break;
      case 'craft': tone('triangle', 520, 520, 0.08, 0.06); tone('triangle', 660, 660, 0.08, 0.06, 0.08); tone('triangle', 880, 880, 0.15, 0.06, 0.16); break;
      case 'reward': [523, 659, 784, 1046].forEach((fq, i) => tone('triangle', fq, fq, 0.2, 0.07, i * 0.09)); break;
      case 'door': tone('sawtooth', 120, 90, 0.35, 0.02); noise('bandpass', 400, 0.3, 0.08, 0, 4); break;
      case 'ignite': noise('bandpass', 1500, 0.5, 0.2, 0, 0.5); tone('sine', 120, 60, 0.4, 0.05); break;
      case 'whoosh': noise('bandpass', 600, 0.6, 0.15, 0, 0.6); break;
      case 'splash': noise('lowpass', 1600, 0.4, 0.2); break;
      case 'hurt': tone('sawtooth', 200, 90, 0.25, 0.06); break;
      case 'crash': noise('lowpass', 900, 0.35, 0.4); tone('square', 120, 50, 0.3, 0.06); noise('bandpass', 3000, 0.2, 0.15, 0.05, 2); break;
      case 'thunder': noise('lowpass', 180, 2.4, 0.5); noise('lowpass', 420, 0.6, 0.3); noise('bandpass', 90, 2.8, 0.35, 0.2, 1); break;
      case 'notify': tone('sine', 988, 988, 0.08, 0.05); tone('sine', 1319, 1319, 0.14, 0.05, 0.09); break;
      case 'message': tone('sine', 740, 880, 0.09, 0.05); tone('sine', 1175, 1175, 0.1, 0.04, 0.1); break;
      case 'alert': tone('square', 880, 880, 0.09, 0.035); tone('square', 660, 660, 0.12, 0.035, 0.12); break;
      case 'swing': noise('bandpass', 1200, 0.18, 0.12, 0, 1.2); break;
      // Part 21: combat (short, soft and non-graphic)
      case 'jab': noise('bandpass', 1800, 0.1, 0.09, 0, 1.4); break;
      case 'heavySwing': noise('bandpass', 700, 0.32, 0.16, 0, 0.9); tone('sine', 140, 90, 0.25, 0.02); break;
      case 'punch': noise('lowpass', 900, 0.09, 0.32); tone('sine', 150, 70, 0.1, 0.07); break;
      case 'heavyHit': noise('lowpass', 600, 0.18, 0.4); tone('sine', 110, 50, 0.18, 0.1); break;
      case 'block': tone('triangle', 520, 380, 0.09, 0.07); noise('bandpass', 2200, 0.07, 0.18, 0, 3); break;
      case 'guardBreak': tone('square', 300, 120, 0.25, 0.05); noise('bandpass', 1200, 0.2, 0.2, 0, 2); break;
      case 'dodge': noise('bandpass', 900, 0.22, 0.13, 0, 0.7); noise('lowpass', 400, 0.12, 0.08, 0.12); break;
      case 'whiff': noise('highpass', 2500, 0.12, 0.05); break;
      case 'stagger': tone('triangle', 330, 220, 0.22, 0.05); tone('triangle', 247, 165, 0.25, 0.04, 0.12); break;
      case 'bell': tone('sine', 1320, 1318, 0.9, 0.08); tone('sine', 2640, 2630, 0.6, 0.03); break;
      case 'victory': [523, 659, 784].forEach((fq, i) => tone('triangle', fq, fq, 0.22, 0.07, i * 0.1)); tone('triangle', 1046, 1046, 0.4, 0.07, 0.3); break;
      case 'defeat': [392, 330, 262].forEach((fq, i) => tone('triangle', fq, fq * 0.98, 0.25, 0.06, i * 0.16)); break;
      case 'hit': noise('lowpass', 700, 0.12, 0.3); tone('triangle', 180, 80, 0.12, 0.08); break;
      case 'engine_start': for (let i = 0; i < 4; i++) tone('sawtooth', 60 + i * 12, 80 + i * 18, 0.18, 0.05, i * 0.14); break;
    }
  }
}
AudioManager.CHAR_SFX = new Set(['step', 'jump', 'land', 'eat', 'drink', 'hurt', 'splash', 'stroke']); // Parts 27/28: character bus
AudioManager.COMBAT_SFX = new Set(['swing', 'hit', 'jab', 'heavySwing', 'punch', 'heavyHit', 'block', 'guardBreak', 'dodge', 'whiff', 'stagger', 'bell', 'victory', 'defeat']);

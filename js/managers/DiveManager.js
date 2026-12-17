/* =========================================================
   DiveManager (Parts 25 + 26): swimming and diving.
   - deep water (sea and lakes) switches the survivor to swimming;
     Space swims up, C / Ctrl dives down, WASD swims where the
     camera looks; swim and dive animations on the real character
   - breath / air: refills at the surface, runs out underwater
     (deeper = faster); an Oxygen Tank adds air (used up as its
     durability); no air left = drowning damage
   - gear: Diving Mask (visibility), Swim Fins and Wetsuit (speed),
     Dive Light (light underwater and in caves)
   - underwater look: the camera below the surface gets water fog,
     limited visibility, dim light that fades with depth, a tint
     and caustics overlay; muffled sound + underwater ambience
   - marine life: fish schools, turtles, dolphins, manta rays,
     jellyfish, reef sharks — simulated only within 70 m
   Applied to the renderer as a temporary environment override
   (restored after every frame), so weather and day/night keep
   working unchanged.
   ========================================================= */
class DiveManager {
  constructor(game) {
    this.game = game;
    this.swimming = false; this.under = false; this.camUnder = false; this.depth = 0;
    this.air = DIVE.air; this.airMax = DIVE.air; this._drownT = 0; this._wearT = 0;
    this.animals = []; this.seen = {};
    this.zone = null;
  }
  get g() { return this.game; }
  reset() { this.swimming = false; this.under = false; this.camUnder = false; this.air = DIVE.air; this.depth = 0; this.zone = null; this.clearAnimals(); this._overlay(false); }
  serialize() { return { seen: this.seen, deepest: this.deepest || 0 }; }
  restore(d) { this.seen = (d && d.seen) || {}; this.deepest = (d && d.deepest) || 0; }
  /* ---------------- gear ---------------- */
  gearSlot(test) { const G = this.g.inventory.gear; for (const k in G) { const st = G[k]; if (st && test(ITEMS[st.id]) && (st.dur === undefined || st.dur > 0)) return k; } return null; }
  tankSlot() { return this.gearSlot((it) => it.stats && it.stats.oxygen); }
  lightSlot() { return this.gearSlot((it) => it.diveLight); }
  hasMask() { return !!this.gearSlot((it) => it.stats && it.stats.vision); }
  visibility() { return this.hasMask() ? DIVE.visibility.mask : DIVE.visibility.base; }
  /* ---------------- player movement (called by PlayerController) ----------------
     returns true when the swimmer moved this frame (normal walking physics are skipped) */
  step(dt, dir, mz, mx, input, blocked) {
    const g = this.g, p = g.player, W = g.world;
    if (W.inPocket(p.pos)) { this.swimming = false; return false; }
    const lv = W.waterLevelAt(p.pos[0], p.pos[2]);
    const ground = W.heightAt(p.pos[0], p.pos[2]);
    const deep = lv !== null ? lv - ground : 0;
    if (!this.swimming) {
      // start swimming when the water is deeper than the survivor can stand in
      if (lv === null || deep < 1.55 || p.pos[1] > lv - 0.6) return false;
      this.swimming = true; this.level = lv; p.onGround = false; p.vel[1] = 0;
      g.audio.sfx('splash'); g.stats('swims', 1);
    }
    this.level = lv === null ? this.level || 0 : lv;
    const surfY = this.level - 1.35;                       // feet height while floating
    // leave the water where it gets shallow enough to stand
    if (lv === null || deep < 1.35) {
      if (p.pos[1] >= ground - 0.05 || lv === null) { this.swimming = false; this.under = false; p.pos[1] = Math.max(p.pos[1], ground); p.onGround = true; return false; }
    }
    const inv = g.inventory, sw = 1 + inv.stat('swim'), S = g.input && g.save.settings.keys;
    const up = !blocked && input.key(S.jump), down = !blocked && (input.key(S.crouch) || input.key('ControlLeft'));
    const under = p.pos[1] < surfY - 0.35;
    const spd = (under ? DIVE.diveSpeed : DIVE.swimSpeed) * sw * (p.exhausted ? 0.7 : 1);
    const k = Math.min(1, dt * 4);
    p.vel[0] = MathU.lerp(p.vel[0], dir[0] * spd, k);
    p.vel[2] = MathU.lerp(p.vel[2], dir[2] * spd, k);
    // vertical: up / down keys; underwater, swimming forward follows the camera pitch a little
    let vy = up ? DIVE.diveSpeed * sw : down ? -DIVE.diveSpeed * sw : 0;
    if (!up && !down && under && (mz || mx)) vy = -Math.sin(g.camera.pitch - 0.25) * spd * 0.6 * Math.sign(mz || 1);
    if (!up && !down && !(mz || mx)) vy = under ? 0.25 : 0;      // gentle buoyancy when you stop
    p.vel[1] = MathU.lerp(p.vel[1], vy, k);
    const prev = p.pos.slice();
    p.pos[0] += p.vel[0] * dt; p.pos[2] += p.vel[2] * dt; p.pos[1] += p.vel[1] * dt;
    p._resolveCollisions();
    const S2 = W.terrain.size / 2 + 150;
    if (Math.abs(p.pos[0]) > S2 || Math.abs(p.pos[2]) > S2) { p.pos[0] = prev[0]; p.pos[2] = prev[2]; }
    const floor = W.groundAt(p.pos[0], p.pos[2], p.pos[1] + 0.5);
    if (p.pos[1] < floor + 0.15) { p.pos[1] = floor + 0.15; if (p.vel[1] < 0) p.vel[1] = 0; }
    if (p.pos[1] > surfY) { p.pos[1] = surfY; if (p.vel[1] > 0) p.vel[1] = 0; }
    this.depth = Math.max(0, this.level - (p.pos[1] + 1.6));
    this.under = this.depth > 0.15;
    if (this.depth > (this.deepest || 0)) { this.deepest = Math.round(this.depth * 10) / 10; if (this.depth >= 8 && !this._deep8) { this._deep8 = true; g.stats('dove_8m', 1); } }
    p.onGround = false; p.inWater = true;
    const hs = Math.hypot(p.vel[0], p.vel[2]);
    // facing and body pitch (the character lies in the water while swimming)
    if (hs > 0.3) p.yaw = MathU.angleLerp(p.yaw, Math.atan2(dir[0] || p.vel[0], dir[2] || p.vel[2]), Math.min(1, dt * 6));
    const pitchT = hs > 0.3 ? (this.under ? 1.25 + MathU.clamp(-p.vel[1] / Math.max(hs, 0.5), -0.6, 0.6) : 1.05) : this.under ? 0.5 : 0;
    this.pitch = MathU.lerp(this.pitch || 0, pitchT, Math.min(1, dt * 5));
    // stamina: swimming is tiring; fins and resting at the surface help
    p.stamina = MathU.clamp(p.stamina + dt * (hs > 0.3 ? -2.2 / sw : 5), 0, p.stamMax || 100);
    if (hs > 0.4) { this.strokeT = (this.strokeT || 0) - dt; if (this.strokeT <= 0) { this.strokeT = 0.9; g.audio.sfx('stroke'); } } // Parts 27/28: swim strokes (character bus)
    if (p.stamina <= 0) p.exhausted = true; else if (p.stamina > 25) p.exhausted = false;
    this._wearT += dt;
    if (this._wearT >= 30) { this._wearT = 0; if (hs > 0.3 && inv.gear.feet && ITEMS[inv.gear.feet.id].stats && ITEMS[inv.gear.feet.id].stats.swim) inv.wearGear(['feet'], 1); }
    // splashes / strokes
    p.stepTimer -= dt * hs;
    if (p.stepTimer <= 0 && hs > 0.5) { p.stepTimer = 2.2; g.audio.sfx(this.under ? 'bubble' : 'splash'); }
    const m = p.model;
    m.play(this.under ? (hs > 0.3 || Math.abs(p.vel[1]) > 0.4 ? 'dive' : 'tread') : hs > 0.3 ? 'swim' : 'tread');
    m.root.pos = p.pos.slice();
    m.root.rot = [this.pitch, p.yaw, 0];
    m.update(dt, hs);
    return true;
  }
  /* ---------------- breath, cold water, lights (every frame) ---------------- */
  update(dt) {
    const g = this.g, p = g.player, inv = g.inventory;
    const tank = this.tankSlot();
    this.airMax = DIVE.air + (tank ? ITEMS[inv.gear[tank].id].stats.oxygen : 0);
    if (this.swimming && this.under && !p.dead) {
      const use = dt * (1 + this.depth * DIVE.deepPerMetre);
      if (tank) { this._tankAcc = (this._tankAcc || 0) + use; if (this._tankAcc >= 1) { const n = Math.floor(this._tankAcc); this._tankAcc -= n; inv.wearGear([tank], n); } }
      else this.air = Math.max(0, this.air - use);
      if (!tank && this.air <= 0) {
        if (this._drownT <= 0) { g.ui.toast('🫧 Out of air — swim up (Space)!', 'danger'); g.audio.sfx('hurt'); this._drownT = 3; }
        this._drownT -= dt;
        p.health = Math.max(0, p.health - DIVE.drownDamage * dt);
        if (p.health <= 0 && p.die) p.die('drowned');
      } else if (!tank && this.air < 8 && !this._warned) { this._warned = true; g.ui.toast('🫧 Low on air — head for the surface', 'warn'); }
      g.stats('underwater_sec', dt);
    } else {
      this.air = Math.min(DIVE.air, this.air + dt * 9);
      if (this.air > 12) this._warned = false;
      if (!this.under) this._drownT = 0;
    }
    // cold seas chill you (wetsuit protects)
    if (this.swimming && g.weather && !(inv.stat('cold') >= 4 && inv.gear.body && ITEMS[inv.gear.body.id].id === 'wetsuit')) g.weather.waterChill = DIVE.coldWater[g.world.def.id] || 1; else if (g.weather) g.weather.waterChill = 0;
    // dive light: underwater and in caves
    const ls = this.lightSlot(), inCave = g.expedition && g.expedition.inCave;
    if (ls && (this.under || inCave || (g.dayNight.isNight && this.swimming))) {
      const f = g.camera.forward;
      g.renderer.points.push({ pos: [p.pos[0] + f[0] * 4, p.pos[1] + 1.4, p.pos[2] + f[2] * 4], intensity: 6, color: [0.85, 0.95, 1] });
      g.renderer.points.push({ pos: [p.pos[0], p.pos[1] + 1.7, p.pos[2]], intensity: 2.2, color: [0.85, 0.95, 1] });
      this._lightT = (this._lightT || 0) + dt;
      if (this._lightT >= 2) { this._lightT = 0; inv.wearGear([ls], 1); }
    }
    this.camUnder = !(g.expedition && g.expedition.inCave) && this._camUnder();
    this._overlay(this.camUnder);
    this._hud();
    const zone = inCave ? 'cave' : this.camUnder ? 'underwater' : null;
    if (zone !== this.zone) { this.zone = zone; g.audio.setZone && g.audio.setZone(zone); }
    this.updateAnimals(dt);
  }
  _camUnder() {
    const c = this.g.camera.pos, W = this.g.world;
    if (!c) return false;
    const lv = W.waterLevelAt(c[0], c[2]);
    return lv !== null && c[1] < lv - 0.05;
  }
  /* ---------------- underwater look (temporary renderer environment) ---------------- */
  envOverride(env) {
    if (!this.camUnder) return null;
    const night = env.night || 0, d = Math.max(0, (this.level || 0) - this.g.camera.pos[1]);
    const dim = MathU.clamp(1 - d / 26, 0.18, 1) * (1 - night * 0.8);
    const base = this.g.world.def ? H(this.g.world.def.palette.deep) : [0.02, 0.2, 0.36];
    const col = [base[0] * 0.6 + 0.02, base[1] * 0.8 + 0.1, base[2] * 0.8 + 0.14].map((v) => v * (0.35 + dim * 0.65));
    const vis = this.visibility() * (night > 0.5 ? 0.6 : 1) * (this.g.weather && this.g.weather.type === 'storm' ? 0.7 : 1);
    return { fogCol: col, fogNear: 1, fogFar: vis, zenith: col, horizon: col, sunCol: env.sunCol.map((v) => v * dim * 0.75), skyAmb: [0.1 * dim + 0.02, 0.22 * dim + 0.04, 0.28 * dim + 0.06], groundAmb: [0.02, 0.06 * dim, 0.08 * dim] };
  }
  _overlay(on) {
    let el = this._ov;
    if (!el) {
      if (!on) return;
      el = this._ov = document.createElement('div');
      el.id = 'dive-overlay';
      el.innerHTML = '<div class="caustics"></div><div class="bubbles"><i></i><i></i><i></i><i></i><i></i></div>';
      document.body.appendChild(el);
    }
    el.classList.toggle('on', !!on && this.g.state === 'game');
    el.classList.toggle('lowfx', !!(this.g.save.settings.reduceMotion || this.g.save.settings.quality === 'low'));
  }
  _hud() {
    let el = this._hudEl;
    const show = this.swimming && this.g.state === 'game';
    if (!el) { if (!show) return; el = this._hudEl = document.createElement('div'); el.id = 'dive-hud'; document.body.appendChild(el); }
    el.classList.toggle('hidden', !show);
    if (!show) return;
    const tank = this.tankSlot(), inv = this.g.inventory;
    const air = tank ? DIVE.air + inv.gear[tank].dur : this.air, max = tank ? this.airMax : DIVE.air;
    const pct = Math.round(MathU.clamp(air / Math.max(1, max), 0, 1) * 100);
    const html = `<div class="dv-row"><span>🫧 ${tank ? 'Tank' : 'Air'}</span><b>${Math.ceil(air)} s</b></div><div class="dv-bar ${pct < 25 ? 'low' : ''}"><i style="width:${pct}%"></i></div><div class="dv-row small"><span>${this.under ? `⬇ ${this.depth.toFixed(1)} m` : 'Surface'}</span><span>${this.hasMask() ? '🤿' : ''}${this.lightSlot() ? ' 🔦' : ''}</span></div><div class="dv-keys small">Space ↑ · C ↓</div>`;
    if (html !== this._hudHtml) { el.innerHTML = html; this._hudHtml = html; }
  }
  /* ---------------- marine life ---------------- */
  clearAnimals() { for (const a of this.animals) if (a.node.parent) a.node.parent.remove(a.node); this.animals = []; }
  spawnAnimals() {
    this.clearAnimals();
    const g = this.g, W = g.world, T = W.terrain, isl = W.def.id, rng = MathU.rng(W.def.seed * 71 + 3);
    const kinds = MARINE_ISLAND[isl] || ['reefish'];
    for (const k of kinds) {
      const S = MARINE[k];
      for (let c = 0; c < S.count; c++) {
        // home spot: shallow reef for reef animals, deep water for offshore ones
        let home = null;
        for (let t = 0; t < 200 && !home; t++) {
          const a = rng() * 6.28, r = 60 + rng() * 120, x = Math.cos(a) * r, z = Math.sin(a) * r, h = T.heightAt(x, z);
          if (S.offshore ? h < -8 : h < -2.5 && h > -10) home = [x, h, z];
        }
        if (!home) continue;
        const n = S.school[0] + Math.floor(rng() * (S.school[1] - S.school[0] + 1));
        for (let i = 0; i < n; i++) {
          const col = S.col[i % S.col.length];
          const model = { reefish: () => Models.reefFish(col), turtle: () => Models.seaTurtle(), dolphin: () => Models.dolphin(), manta: () => Models.manta(), jelly: () => Models.jelly(col), shark: () => Models.shark() }[k];
          const node = new Node(g.models.get('marine_' + k + col, model), { pos: home.slice(), castShadow: false });
          node.underwater = true;
          W.root.add(node);
          const y = MathU.lerp(S.depth[0], S.depth[1], rng());
          this.animals.push({ kind: k, S, node, home, pos: [home[0] + (rng() - 0.5) * 4, Math.max(y, home[1] + 0.8), home[2] + (rng() - 0.5) * 4], vel: [0, 0, 0], tgt: null, t: rng() * 5, leap: 0, i, off: [(rng() - 0.5) * 2, (rng() - 0.5) * 1, (rng() - 0.5) * 2], id: `${k}_${c}_${i}` });
        }
      }
    }
  }
  updateAnimals(dt) {
    const g = this.g, p = g.player, W = g.world;
    if (!this.animals.length || !p) return;
    const pp = p.pos, R = MARINE_RANGE.active, ns = g.save.settings.quality === 'low' ? 0.5 : 1;
    this._think = (this._think || 0) - dt;
    const think = this._think <= 0;
    if (think) this._think = MARINE_RANGE.think;
    let seenAny = null;
    for (let idx = 0; idx < this.animals.length; idx++) {
      const a = this.animals[idx], S = a.S;
      const d = V3.dist2D(a.pos, pp);
      const vis = d < R && (ns === 1 || a.i % 2 === 0);
      a.node.visible = vis;
      if (!vis) continue; // distance-based AI: nothing happens far away
      a.t += dt;
      if (think) {
        const leader = this.animals.find((b) => b.kind === a.kind && b.home === a.home);
        if (!a.tgt || V3.dist2D(a.pos, a.tgt) < 1.5 || a.t > 8) {
          a.t = 0;
          const rr = S.offshore ? 30 : 12, ang = Math.random() * 6.28;
          const x = a.home[0] + Math.cos(ang) * rr * Math.random(), z = a.home[2] + Math.sin(ang) * rr * Math.random(), floor = W.heightAt(x, z);
          const y = MathU.clamp(MathU.lerp(S.depth[0], S.depth[1], Math.random()), floor + 0.8, (S.surface ? -0.5 : -1.2));
          a.tgt = leader !== a && leader.tgt ? [leader.tgt[0] + a.off[0], leader.tgt[1] + a.off[1], leader.tgt[2] + a.off[2]] : [x, y, z];
        }
        // reactions: fish flee from a nearby swimmer; a shark closes in only on a badly hurt swimmer
        const d3 = V3.len(V3.sub(a.pos, [pp[0], pp[1] + 1, pp[2]]));
        a.flee = S.flee && d3 < S.flee && g.dive.swimming;
        a.hunt = S.bite && g.dive.swimming && g.dive.under && p.health < 30 && d3 < 14;
        if (d3 < 9 && g.dive.swimming && g.dive.camUnder) seenAny = a.kind;
        if (S.surface && d3 < 25 && !g.dive.camUnder) seenAny = seenAny || a.kind;
      }
      let tgt = a.tgt;
      if (a.flee) { const away = V3.norm(V3.sub(a.pos, pp)); tgt = [a.pos[0] + away[0] * 5, a.pos[1], a.pos[2] + away[2] * 5]; }
      if (a.hunt) tgt = [pp[0], pp[1] + 1, pp[2]];
      if (!tgt) continue;
      const to = V3.sub(tgt, a.pos), dl = V3.len(to) || 1, sp = S.speed * (a.flee ? 2.5 : a.hunt ? 1.4 : 1) * (S.drift ? 0.5 + 0.5 * Math.sin(a.t * 1.5) : 1);
      const want = V3.scale(to, sp / dl), k = Math.min(1, dt * (S.glide ? 0.8 : 2.5));
      a.vel = [MathU.lerp(a.vel[0], want[0], k), MathU.lerp(a.vel[1], want[1], k), MathU.lerp(a.vel[2], want[2], k)];
      a.pos = V3.add(a.pos, V3.scale(a.vel, dt));
      const floor = W.heightAt(a.pos[0], a.pos[2]) + 0.5;
      if (a.pos[1] < floor) a.pos[1] = floor;
      // dolphins leap out of the water now and then
      let y = a.pos[1];
      if (S.surface) { a.leap = a.leap > 0 ? a.leap - dt : Math.random() < dt * 0.08 ? 1.2 : 0; if (a.leap > 0) y = -0.4 + Math.sin((1.2 - a.leap) / 1.2 * Math.PI) * 1.6; }
      else if (a.pos[1] > -0.6) a.pos[1] = -0.6;
      if (a.pos[1] > -0.3 && !S.surface) a.pos[1] = -0.3;
      const hs = Math.hypot(a.vel[0], a.vel[2]);
      a.node.pos = [a.pos[0], y, a.pos[2]];
      a.node.rot = [S.surface && a.leap > 0 ? -Math.cos((1.2 - a.leap) / 1.2 * Math.PI) * 0.8 : -Math.atan2(a.vel[1], Math.max(hs, 0.01)) * 0.6, Math.atan2(a.vel[0], a.vel[2]), S.glide ? Math.sin(a.t) * 0.15 : 0];
      if (S.drift) a.node.scale = 1 + Math.sin(a.t * 3) * 0.08;
      // contact: jellyfish sting, a hungry shark bites
      if ((S.sting || (S.bite && a.hunt)) && g.dive.swimming && V3.len(V3.sub(a.pos, [pp[0], pp[1] + 1, pp[2]])) < (S.sting ? 0.8 : 1.6)) {
        a.cool = (a.cool || 0) - dt;
        if (a.cool <= 0) { a.cool = S.sting ? 2.5 : 3; p.health = Math.max(0, p.health - (S.sting || S.bite)); g.audio.sfx('hurt'); g.ui.toast(S.sting ? '🪼 Jellyfish sting! (−' + S.sting + ' health)' : '🦈 Shark bite! Get out of the water!', 'danger'); if (p.health <= 0 && p.die) p.die(S.sting ? 'jellyfish' : 'shark'); if (S.bite) a.tgt = a.home.slice(); }
      }
    }
    if (seenAny && !this.seen[seenAny]) {
      this.seen[seenAny] = Date.now();
      g.stats('marine_kinds', 1);
      g.notify && g.notify('discovery', `${MARINE[seenAny].icon} New sea animal recorded: ${MARINE[seenAny].name}`);
      g.ui.toast(`${MARINE[seenAny].icon} ${MARINE[seenAny].name} — ${MARINE[seenAny].info}`, 'good');
      if (g.expedition) g.expedition.onMarine(seenAny);
    }
  }
}

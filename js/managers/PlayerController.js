/* =========================================================
   PlayerController: third-person movement (walk, run, jump,
   crouch), collision with world & buildings, survival stats
   and character animation state.
   ========================================================= */
class PlayerController {
  constructor(game, model) {
    this.game = game;
    this.model = model;
    this.pos = [0, 0, 0];
    this.vel = [0, 0, 0];
    this.yaw = 0;
    this.onGround = true;
    this.crouch = false;
    this.health = 100; this.stamina = 100; this.hunger = 100; this.thirst = 100;
    this.gatherTimer = 0;
    this.stepTimer = 0;
    this.dead = false;
    this.radius = 0.35;
    this.discovered = [];
    // Part 20: one-shot action animation, body status flags and the terrain under your feet
    this.actAnim = null; this.actT = 0; this.flags = { t: false, c: false, l: false, hot: false }; this.terrain = null; this.climbRate = 0;
  }
  /* Part 20: play an everyday action (eat, drink, craft, open a door …) until it finishes or you move */
  act(anim, secs = 1) { this.actAnim = anim; this.actT = secs; this.gathering = false; if (this.model) { this.model.emoting = false; this.model.play(anim); } }
  /* Part 20: lie down on a bed / bedroll for the night's sleep (visual; the sleep itself is GameManager.sleep) */
  lieOn(piece, secs = 3) {
    const rot = piece.rot || 0, ca = Math.cos(rot), sa = Math.sin(rot), loc = (x, z) => [piece.pos[0] + ca * x + sa * z, piece.pos[2] - sa * x + ca * z];
    const shelter = piece.type === 'shelter';
    // the model's origin is at the feet and it lies on its back with the head 1.62 m "behind" its facing direction:
    // feet at the foot end, head on the pillow (bed: pillow at local z −0.75; shelter bedroll: head at local x −0.25)
    const [x, z] = shelter ? loc(1.37, -0.6) : loc(0, 0.87);
    this.lying = { pos: [x, piece.pos[1] + (shelter ? 0.54 : 0.7), z], yaw: shelter ? Math.atan2(ca, -sa) : rot, until: performance.now() + secs * 1000 };
  }
  get facing() { return [Math.sin(this.yaw), 0, Math.cos(this.yaw)]; }
  spawnAt(p, yaw = 0) {
    this.pos = p.slice(); this.vel = [0, 0, 0]; this.yaw = yaw;
    this.pos[1] = this.game.world.groundAt(p[0], p[2], p[1] + 2);
    this.onGround = true;
  }
  /* hunger / thirst / health — balanced for relaxed play:
     a full stomach lasts ~2.2 in-game days, water ~1.5 days */
  updateSurvival(dt, sprint) {
    const g = this.game, day = g.dayMinutes() * 60;
    // island survival conditions (Part 5): e.g. Snow Island burns food faster
    const isl = g.world.def && ISLAND_CONTENT[g.world.def.id], cond = isl ? isl.survival : { hunger: 1, thirst: 1 };
    const W6 = g.weather;
    const PS = g.prog, wk = 1 - 0.5 * PS.sk('s_weather'); // Part 12: Hardy & Weather-wise
    const hungerRate = (g.character.id === 'maya' ? 0.9 : 1) * cond.hunger * (W6 && W6.coldFactor ? 1 + 0.3 * wk : 1) * g.cfg('hungerRate') * (1 - 0.08 * PS.sk('s_hardy'));
    const effort = sprint ? 1.5 : this.gathering ? 1.2 : 1;
    this.hunger = Math.max(0, this.hunger - (dt / (day * 2.2)) * 100 * hungerRate * effort);
    const heat = (W6 ? (W6.hotFactor ? 1.5 : 1) * (W6.type === 'heatwave' && !W6.sheltered ? 1.3 : 1) : 1) * (g.seasons && g.seasons.id === 'summer' ? g.seasons.waterUse() * 0.85 + 0.15 : 1); // Part 16: summer raises water demand
    this.thirst = Math.max(0, this.thirst - (dt / (day * 1.5)) * 100 * effort * cond.thirst * heat * g.cfg('thirstRate') * (1 - 0.08 * PS.sk('s_hardy')));
    this.wellFed = this.hunger > 75 && this.thirst > 75;
    if (this.hunger <= 0 || this.thirst <= 0) this.health -= dt * (this.hunger <= 0 && this.thirst <= 0 ? 0.8 : 0.4);
    else if (this.noRegen) {}
    else if (this.wellFed) this.health = Math.min(100, this.health + dt * 0.5);
    else if (this.hunger > 40 && this.thirst > 40) this.health = Math.min(100, this.health + dt * 0.15);
    // threshold notifications (once per crossing)
    this._warn = this._warn || {};
    for (const [k, label, icon] of [['hunger', 'hungry', '🍖'], ['thirst', 'thirsty', '💧']]) {
      const v = this[k];
      const lvl = v <= 0 ? 3 : v < 12 ? 2 : v < 25 ? 1 : v < 50 ? 0 : -1;
      const prev = this._warn[k] ?? -1;
      if (lvl > prev) {
        const msg = [`${icon} You are getting ${label}`, `${icon} Very ${label} — stamina recovers slowly`, `${icon} ${k === 'hunger' ? 'Starving' : 'Dehydrated'}! Find ${k === 'hunger' ? 'food' : 'water'} soon`, `${icon} ${k === 'hunger' ? 'Starving' : 'Dehydrated'} — you are losing health`][lvl];
        if (lvl >= 2 || g.save.settings.survivalAlerts) g.ui.toast(msg, lvl >= 2 ? 'warn' : 'info', lvl >= 2); // Part 13: early reminders optional, critical always
        if (lvl >= 2) g.audio.sfx('hurt');
      }
      this._warn[k] = lvl;
    }
    if (this.health <= 0) { this.health = 0; this.dead = true; g.onPlayerDeath(); }
  }
  get statusEffects() {
    const fx = [];
    if (this.wellFed) fx.push({ id: 'fed', label: 'Well Fed', good: true, tip: 'Health regenerates, stamina +25%' });
    const LE = this.game.inventory.loadEffects();
    if (LE.label) fx.push({ id: 'load', label: LE.label, good: false, tip: `Carrying ${this.game.inventory.weight()} / ${this.game.inventory.capacity()} kg — ${Math.round((1 - LE.speed) * 100)} % slower${LE.noSprint ? ', cannot sprint' : ''}. Store items or wear a bigger backpack` });
    if (this.foodBuff) fx.push({ id: 'meal', label: 'Hearty Meal', good: true, tip: `${this.foodBuff.name}: stamina recovers ${Math.round((this.foodBuff.mul - 1) * 100)} % faster` });
    if (this.hunger < 25) fx.push({ id: 'hungry', label: this.hunger <= 0 ? 'Starving' : 'Hungry', tip: 'Stamina regenerates slowly' });
    if (this.thirst < 25) fx.push({ id: 'thirsty', label: this.thirst <= 0 ? 'Dehydrated' : 'Thirsty', tip: 'Stamina regenerates slowly' });
    if (this.exhausted) fx.push({ id: 'tired', label: 'Exhausted', tip: 'Out of breath: cannot sprint and you move a little slower until stamina recovers' });
    // Part 20: terrain and footwear
    if (this.terrain) { const T = TERRAIN_FX[this.terrain], ok = this.game.inventory.stat(T.stat) > 0; fx.push({ id: 'terrain_' + this.terrain, label: T.label + (ok ? ' (boots ✓)' : ''), good: ok, tip: ok ? 'Your footwear keeps your pace here.' : `${T.tip} (${Math.round((1 - T.slow) * 100)} % slower)` }); }
    if (this.health < 30) fx.push({ id: 'hurt', label: 'Injured', tip: 'Eat, drink and use bandages' });
    if (this.game.weather) fx.push(...this.game.weather.effects());
    return fx;
  }
  _resolveCollisions() {
    const W = this.game.world, r = this.radius;
    const y0 = this.pos[1] + 0.55, y1 = this.pos[1] + (this.crouch ? 1.2 : 1.8);
    for (let iter = 0; iter < 2; iter++)
      for (const c of W.nearbyColliders(this.pos[0], this.pos[2], 3)) {
        if (c.y1 < y0 || c.y0 > y1) continue;
        if (c.type === 'circle') {
          const dx = this.pos[0] - c.x, dz = this.pos[2] - c.z, d = Math.hypot(dx, dz), min = c.r + r;
          if (d < min && d > 1e-4) { this.pos[0] = c.x + (dx / d) * min; this.pos[2] = c.z + (dz / d) * min; }
        } else {
          const ca = Math.cos(c.rot), sa = Math.sin(c.rot);
          const dx = this.pos[0] - c.x, dz = this.pos[2] - c.z;
          // to local (inverse of yaw rotation used in BuildingManager._rotXZ)
          const lx = ca * dx - sa * dz, lz = sa * dx + ca * dz;
          const ox = c.hw + r - Math.abs(lx), oz = c.hd + r - Math.abs(lz);
          if (ox > 0 && oz > 0) {
            let nx = lx, nz = lz;
            if (ox < oz) nx = Math.sign(lx || 1) * (c.hw + r); else nz = Math.sign(lz || 1) * (c.hd + r);
            this.pos[0] = c.x + ca * nx + sa * nz;
            this.pos[2] = c.z - sa * nx + ca * nz;
          }
        }
      }
  }
  sit(chair) {
    this.sitting = chair;
    this.pos = [chair.pos[0], chair.pos[1], chair.pos[2]];
    this.yaw = chair.rot;
    this.vel = [0, 0, 0];
    this.game.ui.toast('Resting… move to stand up', 'info');
  }
  update(dt, input) {
    const g = this.game, W = g.world, s = g.save.settings, K = s.keys;
    if (this.dead) return;
    // Part 20: lying in bed while the night passes
    if (this.lying) {
      if (performance.now() < this.lying.until) {
        const m = this.model, L = this.lying;
        m.play('sleep'); m.expr = 'sleeping';
        m.root.pos = L.pos.slice(); m.root.rot = [-Math.PI / 2, L.yaw, 0];
        m.update(dt, 0);
        return;
      }
      this.lying = null; this.model.expr = null; this.model.root.rot = [0, this.yaw, 0];
    }
    if (this.sitting) {
      const stand = [K.forward, K.back, K.left, K.right, K.jump].some((k) => input.key(k)) || !g.building.byId.get(this.sitting.id);
      if (!stand) {
        this.stamina = Math.min(g.character.id === 'kai' ? 110 : 100, this.stamina + dt * 30);
        this.updateSurvival(dt, false);
        const m = this.model;
        m.play('sit'); // Part 20: a real seated pose on the chair
        m.root.pos = [this.pos[0], this.pos[1] + (this.sitting.type === 'chair' ? 0.0 : 0.12), this.pos[2]];
        m.root.rot = [0, this.yaw, 0];
        m.update(dt, 0);
        return;
      }
      const ch = this.sitting;
      this.sitting = null;
      this.pos = [ch.pos[0] + Math.sin(ch.rot) * 0.75, ch.pos[1], ch.pos[2] + Math.cos(ch.rot) * 0.75];
    }
    const cam = g.camera;
    let mx = 0, mz = 0;
    const blocked = g.ui.blocksInput();
    if (!blocked) {
      if (input.key(K.forward)) mz += 1;
      if (input.key(K.back)) mz -= 1;
      if (input.key(K.left)) mx += 1;
      if (input.key(K.right)) mx -= 1;
    }
    const CB = g.combat; // Part 21: combat limits movement while staggered, swinging or guarding
    if (CB && CB.stunned()) { mx = 0; mz = 0; }
    const wantCrouch = !blocked && (input.key(K.crouch) || input.key('ControlLeft')) && !(CB && CB.engaged && CB.busy());
    this.crouch = wantCrouch;
    const moving = mx !== 0 || mz !== 0;
    this.moving = moving;
    if (!moving) input.unlatch(K.sprint); // Part 13: toggle sprint ends when you stop
    const charBonus = g.character.id === 'zara' ? 1.08 : 1;
    // Part 8: carried weight and worn gear (boots, armor) change speed and stamina
    const inv = g.inventory, LE = inv.loadEffects(), gearSpeed = 1 + inv.stat('speed');
    let sprint = !blocked && moving && input.key(K.sprint) && !this.crouch && this.stamina > 1 && !this.exhausted && !LE.noSprint && !(CB && CB.noSprint());
    this.sprinting = sprint;
    const W6 = g.weather;
    const PS2 = g.prog, wind = W6 ? 1 - (1 - W6.windSlow) * (1 - 0.5 * PS2.sk('s_weather')) : 1; // Part 12: Weather-wise, Pathfinder
    // Part 20: terrain under your feet (water, mud, snow, steep climbs) — the right footwear keeps your pace
    const Wg = g.weather, terr = this.inWater ? 'water' : Wg && !Wg.sheltered && Wg.ground > 0.5 ? 'mud' : Wg && Wg.snowCover > 0.3 ? 'snow' : this.climbRate > 0.7 ? 'climb' : null;
    this.terrain = moving ? terr : null;
    const terrMul = this.terrain && !inv.stat(TERRAIN_FX[this.terrain].stat) ? TERRAIN_FX[this.terrain].slow : 1;
    const speed = (this.crouch ? 1.7 : sprint ? 6.8 : 3.4) * charBonus * wind * (this.hurtSlow > 0 ? 0.8 : 1) * gearSpeed * LE.speed * (1 + 0.04 * PS2.sk('e_path')) * terrMul * (this.exhausted ? 0.88 : 1) * (CB ? CB.moveMul() : 1);
    if (moving && this.onGround) { this._walked = (this._walked || 0) + speed * dt; if (this._walked > 60) { this._walked = 0; inv.wearGear(['feet'], 1); } }
    // camera-relative direction
    const fw = [Math.sin(cam.yaw), 0, Math.cos(cam.yaw)], rt = [Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)];
    let dir = [fw[0] * mz + rt[0] * mx, 0, fw[2] * mz + rt[2] * mx];
    const dl = Math.hypot(dir[0], dir[2]);
    if (dl > 0) dir = [dir[0] / dl, 0, dir[2] / dl];
    // Parts 25/26: deep water — swim on the surface or dive (DiveManager does the movement, air and animation)
    if (g.dive && !g.vehicles.driving && g.dive.step(dt, dir, mz, mx, input, blocked)) { this.sprinting = false; this.updateSurvival(dt, false); return; }
    const accel = this.onGround ? 14 : 4;
    this.vel[0] = MathU.lerp(this.vel[0], dir[0] * speed, Math.min(1, accel * dt));
    this.vel[2] = MathU.lerp(this.vel[2], dir[2] * speed, Math.min(1, accel * dt));
    if (CB && CB.dodgeVel) { this.vel[0] = CB.dodgeVel[0]; this.vel[2] = CB.dodgeVel[2]; } // Part 21: dodge dash
    if (CB && (CB.blocking || CB.phase === 'wind' || CB.phase === 'recover')) { if (CB.blocking) this.yaw = MathU.angleLerp(this.yaw, cam.yaw, Math.min(1, dt * 10)); } // guard faces where you look; swings keep their aim
    else if (CB && CB.engaged && !sprint && moving && CB.phase !== 'dodge') this.yaw = MathU.angleLerp(this.yaw, cam.yaw, Math.min(1, dt * 10)); // in a fight you strafe, facing your opponent
    else if (moving) this.yaw = MathU.angleLerp(this.yaw, Math.atan2(dir[0], dir[2]), Math.min(1, dt * 12));
    else if (this.gathering || g.building.mode) this.yaw = MathU.angleLerp(this.yaw, cam.yaw, Math.min(1, dt * 10));
    // stamina
    // heatstroke caps stamina at 60 % (Part 6)
    const stamMax = (g.character.id === 'kai' ? 110 : 100) * (W6 && W6.body > 38.8 ? 0.6 : 1);
    if (this.stamina > stamMax) this.stamina = stamMax;
    // regeneration depends on how well fed and hydrated the survivor is
    this.stamMax = stamMax;
    // Part 7: cooked meals give a timed stamina-recovery buff
    if (this.foodBuff && (!W6 || W6.hours() > this.foodBuff.until)) this.foodBuff = null;
    const regenMul = (this.wellFed ? 1.25 : this.hunger < 25 || this.thirst < 25 ? 0.5 : 1) * (W6 && W6.coldFactor ? 1 - 0.4 * (1 - 0.5 * g.prog.sk('s_weather')) : 1) * (this.foodBuff ? this.foodBuff.mul : 1) * (1 + 0.15 * g.prog.sk('s_wind'));
    if (sprint) this.stamina -= dt * 16 * (1 - inv.stat('stamina')) * LE.stamina;
    else if (this.gathering) this.stamina = Math.min(stamMax, this.stamina + dt * 4 * regenMul);
    else if (!CB || CB.regenAllowed()) this.stamina = Math.min(stamMax, this.stamina + dt * (moving ? 9 : 16) * regenMul); // Part 21: no refill right after an attack / dodge or while guarding
    if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; }
    if (this.exhausted && this.stamina > 25) this.exhausted = false;
    // jump
    if (!blocked && input.pressed(K.jump) && this.onGround && this.stamina > 8 && !this.crouch && !(CB && (CB.stunned() || CB.busy()))) {
      this.vel[1] = 6.4; this.onGround = false; this.stamina -= 8; g.audio.sfx('jump');
    }
    this.vel[1] -= 18 * dt;
    const prev = this.pos.slice();
    this.pos[0] += this.vel[0] * dt;
    this.pos[2] += this.vel[2] * dt;
    this._resolveCollisions();
    // steep slope / deep water blocking
    const nh = W.heightAt(this.pos[0], this.pos[2]);
    if (nh < -1.4 && !g.dive && !W.inPocket(this.pos)) { this.pos[0] = prev[0]; this.pos[2] = prev[2]; } // Parts 25/26: deep water is swum (DiveManager) instead of blocking
    const ground = W.groundAt(this.pos[0], this.pos[2], this.pos[1]);
    if (ground - this.pos[1] > 1.1 && this.onGround) { this.pos[0] = prev[0]; this.pos[2] = prev[2]; }
    this.pos[1] += this.vel[1] * dt;
    const g2 = W.groundAt(this.pos[0], this.pos[2], this.pos[1]);
    const wasAir = !this.onGround;
    if (this.pos[1] <= g2 + (this.onGround ? 0.35 : 0)) {
      if (wasAir && this.vel[1] < -9) g.audio.sfx('land');
      if (this.vel[1] <= 0) { this.pos[1] = g2; this.vel[1] = 0; this.onGround = true; }
    } else this.onGround = false;
    this.inWater = W.waterDepth ? W.waterDepth(this.pos[0], this.pos[2]) > 0.15 : W.heightAt(this.pos[0], this.pos[2]) < (g.renderer.env.waterLevel || 0) - 0.15; // Part 16: floodwater counts · Parts 25/26: lakes and rivers too
    this.climbRate = MathU.lerp(this.climbRate, this.onGround ? (this.pos[1] - prev[1]) / Math.max(dt, 1e-3) : 0, Math.min(1, dt * 6)); // Part 20: going up stairs / slopes
    // footsteps
    const hs = Math.hypot(this.vel[0], this.vel[2]);
    if (this.onGround && hs > 0.5) { this.stepTimer -= dt * hs; if (this.stepTimer <= 0) { this.stepTimer = 1.6; g.audio.footstep(this.surface()); } }
    this.updateSurvival(dt, sprint);
    // animation
    const m = this.model;
    // Part 20: body status shown on the character (non-graphic): tired, cold, heavy load, hot
    const Wf = g.weather, F = this.flags;
    F.t = this.exhausted || this.stamina < 18 || this.hunger < 12 || this.thirst < 12;
    F.c = !!(Wf && Wf.felt < 8 && !Wf.sheltered);
    F.l = !!LE.label;
    F.hot = !!(Wf && Wf.felt > 33 && !Wf.sheltered);
    m.laden = F.l; m.cold = F.c;
    if (this.actT > 0) { this.actT -= dt; if (hs > 0.6 || this.gathering || !this.onGround) this.actT = 0; }
    const cba = CB && CB.anim(hs); // Part 21: combat stance, moves, block, dodge, stagger, victory / defeat
    if (cba) { if (CB.phase !== 'idle' || CB.pose) { if (m.anim !== cba) m.play(cba); } else m.play(cba); }
    else if (this.gathering) m.play(this.gatherAnim || 'gather');
    else if (!this.onGround) m.play('jump');
    else if (hs > 0.4) m.play(this.crouch ? 'crouchWalk' : sprint ? 'sprint' : this.inWater ? 'wade' : this.climbRate > 0.7 ? 'climb' : F.t ? 'tiredWalk' : hs > 5 ? 'run' : 'walk');
    else if (this.actT > 0 && this.actAnim) m.play(this.actAnim);
    else if (g.crafting && g.crafting.current && !m.emoting && !this.crouch) m.play('craft'); // Part 20: hands busy while the crafting queue runs
    else if (!m.emoting) m.play(this.crouch ? 'crouch' : this.exhausted ? 'recover' : F.t ? 'tiredIdle' : F.hot ? 'hot' : 'idle'); // Part 14: emotes keep playing until you move
    m.root.pos = this.pos.slice();
    m.root.rot = [0, this.yaw, 0];
    m.update(dt, hs);
  }
  /* Parts 27/28: what the survivor is walking on (for footstep sounds) */
  surface() {
    const g = this.game, W = g.world, p = this.pos;
    if (this.inWater) return 'water';
    if (g.expedition && g.expedition.inCave) return 'stone';
    const h = W.terrain ? W.terrain.heightAt(p[0], p[2]) : 0;
    if (p[1] > h + 0.25) return 'wood'; // standing on a floor, foundation, dock or deck
    const isl = W.def ? W.def.id : 'desert';
    if (isl === 'snow' || (g.renderer.env.snowLine < 900 && p[1] > g.renderer.env.snowLine)) return 'snow';
    const n = W.terrain && W.terrain.normalAt ? W.terrain.normalAt(p[0], p[2]) : [0, 1, 0];
    if (n[1] < 0.82 || isl === 'danger') return 'stone';
    if (h < 2.6 || isl === 'desert') return 'sand';
    return 'grass';
  }
}

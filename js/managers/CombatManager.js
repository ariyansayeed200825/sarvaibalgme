/* =========================================================
   CombatManager (Part 21): one combat system for every fight.
   - Hand-to-hand and weapon attacks: a light combo (3 hits) and
     a heavy attack, each with a wind-up, a hit moment, recovery,
     a cooldown and a stamina cost (COMBAT in combatdata.js).
   - Block (facing the attacker, paid with stamina; a shield
     stops more), dodge (short dash with invulnerable frames),
     stagger (heavy hits, guard breaks, several hits in a row)
     and recovery.
   - Hits go to the existing targets: wildlife and island enemies
     (Part 6), raiders / enemy players / defences (Part 17),
     clan-war fighters (Part 18), camp NPCs (Part 19, no harm)
     and sparring opponents (this part, server-decided).
   - Incoming damage (hurtPlayer) passes through block / dodge,
     except PvP and server AI hits, which the server already decided.
   - Sparring matches: duels, team bouts and clan bouts with
     server-tracked match health (no real harm) and rewards the
     server grants once.
   ========================================================= */
class CombatManager {
  constructor(game) {
    this.game = game;
    this.phase = 'idle';      // idle | wind | recover | dodge | stagger | recovering
    this.t = 0;               // time left in the phase
    this.move = null;
    this.combo = 0; this.comboT = 0;
    this.nextAt = 0;          // game time when the next attack may start
    this.dodgeNext = 0;
    this.iframesUntil = 0;
    this.blocking = false; this._blockLatch = false;
    this.engagedUntil = 0;
    this.regenAt = 0;
    this.poise = [];
    this.holdT = 0;           // how long attack is held (heavy charge)
    this.dodgeVel = null;
    this.pose = null; this.poseT = 0;   // victory / defeat / hit reactions
    this.match = null;        // sparring match (server view)
    this.lastTarget = null;   // { name, hp (0..1), kind, at }
    this.stats = { wins: 0, losses: 0, draws: 0 };
    this.claimed = new Set();
    this.fx = [];
    this._bindNet();
  }
  get now() { return this.game.time; }
  get P() { return this.game.player; }
  get S() { return this.game.save.settings; }
  weapon() { const eq = this.game.inventory.equippedTool; return combatWeapon(eq && eq.id); }
  /* ---------------- state queries used by the player controller / HUD ---------------- */
  get engaged() { return this.now < this.engagedUntil || this.phase !== 'idle' || this.blocking || !!(this.match && (this.match.status === 'live' || this.match.status === 'countdown')); }
  stunned() { return this.phase === 'stagger' || (this.pose === 'defeat' && this.poseT > 0); }
  busy() { return this.phase !== 'idle'; }
  noSprint() { return this.blocking || this.phase === 'wind' || this.phase === 'recover' || this.stunned(); }
  moveMul() { if (this.stunned()) return 0; if (this.blocking) return COMBAT.block.moveMul; if (this.phase === 'wind' || this.phase === 'recover') return 0.45; return 1; }
  regenAllowed() { return this.now >= this.regenAt && !this.blocking; }
  /* AI blocking follows the world difficulty (Part 10); shared worlds use normal */
  aiBlockChance() { const W = this.game.worldDiff; return COMBAT.ai.block[(!this.game.sharedWorld && W && W.difficulty) || 'normal'] || 0.2; }
  aiWindup(kind) { return (COMBAT.ai.windup[kind] || 0.45) * (this.S.slowCombat ? 1.5 : 1); }
  engage(secs = COMBAT.inCombatSecs) { this.engagedUntil = Math.max(this.engagedUntil, this.now + secs); }
  /* the animation the player should show right now (null = normal movement / survival animations) */
  anim(hs) {
    const P = this.P;
    if (this.pose && this.poseT > 0) return this.pose;
    if (this.phase === 'wind' || this.phase === 'recover') return this.move ? this.move.anim : null;
    if (this.phase === 'dodge') return this.dodgeAnim;
    if (this.phase === 'stagger') return 'stagger';
    if (this.phase === 'recovering') return 'recoverC';
    if (this.blocking) return 'block';
    if (!this.engaged || P.gathering || P.sitting || P.lying || P.actT > 0 || !P.onGround || P.crouch) return null;
    if (hs > 0.4) return P.sprinting ? null : 'stanceWalk';
    return 'guard';
  }
  /* ---------------- per frame ---------------- */
  update(dt, input, canAct) {
    const g = this.game, P = this.P, K = this.S.keys;
    if (!P || g.state !== 'game') return;
    if (this.poseT > 0) { this.poseT -= dt; if (this.poseT <= 0) this.pose = null; }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this._phase(dt);
    this._fxTick(dt);
    if (P.dead || g.vehicles.driving) { this._setBlock(false); return; }
    // ---- input ----
    const can = canAct && !P.sitting && !P.lying;
    const atkDown = can && (input.buttons.has(0) || !!(input.pad && input.pad.rt));
    if (can && input.clicked(0)) this.holdT = 0.0001;
    if (this.holdT > 0) {
      if (atkDown) {
        this.holdT += dt;
        if (this.S.heavyHold !== false && this.holdT >= COMBAT.heavyHold) { this.holdT = 0; this.attack('heavy'); }
      } else { this.holdT = 0; this.attack('light'); }
    }
    if (can && K.heavy && input.pressed(K.heavy)) this.attack('heavy');
    if (can && K.dodge && input.pressed(K.dodge)) this.dodge(input);
    if (can && K.weaponSwap && input.pressed(K.weaponSwap)) this.swapWeapon();
    // block: hold (or toggle in Accessibility) the block key, or hold the right mouse button
    let want = false;
    if (can) {
      if (this.S.toggleBlock) { if (K.block && input.pressed(K.block)) this._blockLatch = !this._blockLatch; want = this._blockLatch; }
      else want = !!(K.block && input.key(K.block));
      if (input.buttons.has(2)) want = true;
    } else this._blockLatch = false;
    if (this.phase !== 'idle' || P.stamina < 2) want = false;
    this._setBlock(want);
    // stay "in combat" while something is actively hunting you or a match runs
    if (g.wildlife.dangerList && g.wildlife.dangerList.some((e) => e.state === 'chase' && V3.dist2D(e.pos, P.pos) < 9)) this.engage(2);
    if (g.defense.raid && g.defense.raid.raiders && g.defense.raid.raiders.some((r) => r.fighting)) this.engage(2);
  }
  _phase(dt) {
    if (this.phase === 'idle') return;
    this.t -= dt;
    if (this.phase === 'wind' && this.t <= 0) { this._strike(); this.phase = 'recover'; this.t = this.move.rec / this.move.speed; return; }
    if (this.phase === 'dodge') {
      if (this.t <= 0) { this.phase = 'idle'; this.dodgeVel = null; }
      else if (this.dodgeVel) { const k = Math.max(0, this.t / COMBAT.dodge.time); this.dodgeVel = this.dodgeVel.map((v, i) => (i === 1 ? 0 : this._dodgeDir[i] * (COMBAT.dodge.dist / COMBAT.dodge.time) * (0.4 + 1.2 * k))); }
      return;
    }
    if (this.t > 0) return;
    if (this.phase === 'stagger') { this.phase = 'recovering'; this.t = 0.45; return; }
    this.phase = 'idle'; this.move = null;
  }
  /* ---------------- attacking ---------------- */
  attack(kind) {
    const g = this.game, P = this.P;
    if (!P || P.dead || this.stunned() || this.phase === 'dodge') return { error: 'busy' };
    if (this.phase === 'wind' || (this.phase === 'recover' && this.t > 0.08)) return { error: 'busy' };
    if (this.now < this.nextAt) return { error: 'cooldown' };
    if (this.match && this.match.status === 'live' && this.match.out.includes(this._me())) return { error: 'out' };
    if (this.match && this.match.status === 'countdown') return { error: 'countdown' };
    const W = this.weapon();
    let id = 'heavy';
    if (kind !== 'heavy') { id = this.combo === 1 ? 'light2' : this.combo === 2 ? 'light3' : 'light1'; }
    const M = COMBAT.moves[id];
    if (P.stamina < M.sta) { this._float(P.pos, 'Too tired', 'warn'); g.audio.sfx('error'); return { error: 'stamina' }; }
    P.stamina -= M.sta; this.regenAt = this.now + COMBAT.regenDelay;
    this._setBlock(false);
    P.gathering = false; P.actT = 0;
    if (g.playerModel) g.playerModel.emoting = false;
    // face the camera direction, or turn toward the nearest target in front (Turn toward the target)
    const cam = g.camera;
    let yaw = cam.yaw;
    if (this.S.aimAssist !== false) { const tg = this._nearestTarget(W.reach + 1.2, 0.2); if (tg && tg.kind !== 'spar') yaw = Math.atan2(tg.pos[0] - P.pos[0], tg.pos[2] - P.pos[2]); }
    P.yaw = yaw;
    const anim = this._animFor(id, W);
    this.move = { id, anim, wind: M.wind / W.speed, rec: M.rec, speed: W.speed, heavy: !!M.stagger, weapon: W };
    this.phase = 'wind'; this.t = this.move.wind;
    this.nextAt = this.now + combatMoveTime(id, W.id);
    this.combo = kind === 'heavy' ? 0 : (this.combo + 1) % 3; this.comboT = COMBAT.comboWindow + M.cd;
    this.engage();
    const m = g.playerModel;
    if (m) m.replay(anim);
    g.audio.sfx(kind === 'heavy' ? 'heavySwing' : W.cls === 'fists' ? 'jab' : 'swing');
    g.stats(kind === 'heavy' ? 'heavy_attacks' : 'light_attacks', 1);
    return { ok: true, move: id };
  }
  _animFor(id, W) {
    if (W.cls === 'fists') return id === 'light1' ? 'jab' : id === 'light2' ? 'cross' : id === 'light3' ? 'hook' : 'heavyPunch';
    if (W.cls === 'staff') return id === 'heavy' ? 'overhead' : 'thrust';
    return id === 'heavy' ? 'overhead' : id === 'light2' ? 'slash2' : 'slash';
  }
  _me() { return this.game.net && this.game.net.me ? this.game.net.me.id : 'me'; }
  /* everything in front that could be hit right now: [{ kind, pos, d, ... }] (spar foes, wildlife); defences / raiders / war fighters are checked by DefenseManager.trySwing */
  _candidates(reach, arc = COMBAT.arc) {
    const g = this.game, P = this.P, out = [];
    const inArc = (pos, r) => combatInArc(P.pos, P.yaw, pos, r, arc) && Math.abs(pos[1] - P.pos[1]) < 2.5;
    const M = this.match;
    if (M && M.status === 'live') {
      const mine = M.sides.A.includes(this._me()) ? 'A' : 'B', foes = M.sides[mine === 'A' ? 'B' : 'A'];
      for (const pid of foes) { const r = g.mp.remotes.get(pid); if (r && !r.gone && !M.out.includes(pid) && inArc(r.pos, reach + 0.4)) out.push({ kind: 'spar', pid, pos: r.pos, d: V3.dist2D(r.pos, P.pos), name: r.name }); }
    }
    for (const e of g.wildlife.list) {
      if (e.state === 'dead') continue;
      const pos = [e.pos[0], e.pos[1] + (e.flyY || 0), e.pos[2]];
      if (inArc(pos, reach + 0.5 + (e.r ? e.r.layout.len * 0.4 : 0))) out.push({ kind: 'wl', e, pos, d: V3.dist2D(e.pos, P.pos), name: e.S.name });
    }
    return out.sort((a, b) => a.d - b.d);
  }
  _nearestTarget(reach, arc) {
    const c = this._candidates(reach, arc)[0];
    if (c) return c;
    const D = this.game.defense, P = this.P;
    if (D.raid) for (const r of D.raid.raiders) if (D._alive(r) && combatInArc(P.pos, P.yaw, r.pos, reach, arc)) return { pos: r.pos };
    for (const a of (this.game.territory.ai ? this.game.territory.ai.values() : [])) if (!a.down && a.side !== this.game.territory.mySide && combatInArc(P.pos, P.yaw, a.pos, reach, arc)) return { pos: a.pos };
    return null;
  }
  /* the hit moment of the current move */
  _strike() {
    const g = this.game, P = this.P, mv = this.move, W = mv.weapon;
    const dmg = combatDamage(mv.id, W.id, g.inventory.stat('attack'));
    const eq = g.inventory.equippedTool;
    const c = this._candidates(W.reach)[0];
    let hit = false;
    if (c && c.kind === 'spar') {
      hit = true;
      g.mp.req('cb_hit', { pid: c.pid, move: mv.id }).then((r) => this._hitFeedback(c.pos, r.dmg, r, c.name, Math.max(0, r.hp) / COMBAT.spar.hp)).catch((e) => this._float(c.pos, e.message, 'warn'));
    } else if (c && c.kind === 'wl') {
      const e = c.e;
      if (e.S.protected) { g.ui.alerts.push('prot', `${e.S.icon} ${e.S.name} is a protected species — leave it be`, 'info', 10); return; }
      hit = true;
      const fire = W.toolType === 'torch', opts = { heavy: mv.heavy, from: P.pos.slice() };
      let res = null;
      if (g.wildlife.authority) res = g.wildlife.damage(e, dmg, this._me(), fire, opts);
      else g.net.request('wl_hit', { id: e.id, dmg, fire, move: mv.id, heavy: mv.heavy }).catch(() => {});
      e.hurtT = 0.25;
      this._hitFeedback(c.pos, res && res.blocked ? Math.round(dmg * 0.35) : dmg, { blocked: res && res.blocked, heavy: mv.heavy }, e.S.name, Math.max(0, e.hp) / e.maxHp);
    } else {
      hit = g.defense.trySwing(dmg, { move: mv.id, reach: W.reach, heavy: mv.heavy, onHit: (pos, info, name, frac) => this._hitFeedback(pos, info && info.dmg != null ? info.dmg : dmg, info || { heavy: mv.heavy }, name, frac) });
    }
    if (hit) {
      if (eq) g.inventory.damageEquipped(1);
      g.stats(W.cls === 'fists' ? 'punches_landed' : 'weapon_hits', 1);
      if (mv.id === 'light3') g.stats('combos', 1);
      this.engage();
    } else { g.audio.sfx('whiff'); this.combo = 0; }
  }
  _hitFeedback(pos, dmg, info, name, frac) {
    const g = this.game;
    info = info || {};
    if (info.dodged) { this._float(pos, 'Dodged', 'info'); g.audio.sfx('whiff'); return; }
    if (info.blocked) { this._float(pos, `Blocked ${dmg ? Math.round(dmg) : ''}`, 'info'); g.audio.sfx('block'); }
    else { this._float(pos, String(Math.round(dmg)), info.heavy ? 'heavy' : 'hit'); g.audio.sfx(info.heavy ? 'heavyHit' : 'punch'); }
    if (info.broke) this._float(pos, 'Guard broken', 'heavy');
    this._puff(pos, info.blocked ? [0.75, 0.8, 1] : info.heavy ? [1, 0.85, 0.5] : [1, 1, 0.9]);
    if (name) this.lastTarget = { name, hp: frac == null ? null : Math.max(0, Math.min(1, frac)), at: this.now };
    if (this.S.combatFx === 'full' && !this.S.reduceCamera && this.S.camShake !== false) g.ui.alerts.shake && g.ui.alerts.shake(info.heavy ? 0.12 : 0.05);
  }
  /* ---------------- defending ---------------- */
  _setBlock(on) {
    if (on === this.blocking) return;
    this.blocking = on;
    if (on) { this.engage(); this.game.stats('guard_ups', 1); }
    const g = this.game;
    if (g.mp.inWorld && g.net.online) g.mp.req('cb_act', { a: 'block', on }).catch(() => {});
  }
  dodge(input) {
    const g = this.game, P = this.P, cam = g.camera, K = this.S.keys;
    if (this.stunned() || this.phase === 'dodge' || this.phase === 'wind') return { error: 'busy' };
    if (this.now < this.dodgeNext) return { error: 'cooldown' };
    if (P.stamina < COMBAT.dodge.sta) { this._float(P.pos, 'Too tired', 'warn'); return { error: 'stamina' }; }
    P.stamina -= COMBAT.dodge.sta; this.regenAt = this.now + COMBAT.regenDelay;
    this._setBlock(false);
    // direction: the movement keys (camera-relative), otherwise straight back
    let mx = 0, mz = 0;
    if (input) { if (input.key(K.forward)) mz += 1; if (input.key(K.back)) mz -= 1; if (input.key(K.left)) mx += 1; if (input.key(K.right)) mx -= 1; }
    const fw = [Math.sin(cam.yaw), Math.cos(cam.yaw)], rt = [Math.cos(cam.yaw), -Math.sin(cam.yaw)];
    if (!mx && !mz) mz = -1;
    let dx = fw[0] * mz + rt[0] * mx, dz = fw[1] * mz + rt[1] * mx; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    // which way relative to where you face: left, right or back
    const side = Math.sin(P.yaw) * dz - Math.cos(P.yaw) * dx, fwd = Math.sin(P.yaw) * dx + Math.cos(P.yaw) * dz;
    this.dodgeAnim = Math.abs(side) > Math.abs(fwd) ? (side < 0 ? 'dodgeL' : 'dodgeR') : 'dodgeB';
    this._dodgeDir = [dx, 0, dz];
    this.dodgeVel = [dx * COMBAT.dodge.dist / COMBAT.dodge.time, 0, dz * COMBAT.dodge.dist / COMBAT.dodge.time];
    this.phase = 'dodge'; this.t = COMBAT.dodge.time; this.move = null;
    this.iframesUntil = this.now + COMBAT.dodge.iframes;
    this.dodgeNext = this.now + COMBAT.dodge.cd;
    this.engage();
    if (g.playerModel) g.playerModel.replay(this.dodgeAnim);
    g.audio.sfx('dodge');
    if (g.mp.inWorld && g.net.online) g.mp.req('cb_act', { a: 'dodge' }).catch(() => {});
    return { ok: true };
  }
  /* damage coming at the player from `from` (null = unknown direction). Returns the damage left after dodge / block. */
  incoming(dmg, from, opts = {}) {
    const g = this.game, P = this.P;
    this.engage();
    if (opts.srv) { // already decided by the server (PvP, clan-war AI)
      if (opts.blocked) { this._float(P.pos, 'Blocked', 'info'); g.audio.sfx('block'); g.stats('blocks', 1); }
      if (opts.broke) this._guardBreak();
      else this._poise(opts.heavy);
      return dmg;
    }
    if (this.now < this.iframesUntil) { this._float(P.pos, 'Dodged!', 'good'); g.audio.sfx('dodge'); g.stats('dodges', 1); return 0; }
    if (this.blocking && from && combatInArc(P.pos, P.yaw, from, 99, COMBAT.block.arc)) {
      const shield = Math.min(0.2, g.inventory.stat('block')), reduce = Math.min(0.9, COMBAT.block.reduce + shield), cost = dmg * COMBAT.block.staPerDmg;
      if (P.stamina >= cost) {
        P.stamina -= cost; this.regenAt = this.now + COMBAT.regenDelay;
        if (shield) { const inv = g.inventory, slot = ['acc1', 'acc2'].find((k) => inv.gear[k] && (ITEMS[inv.gear[k].id].stats || {}).block); if (slot) inv.wearGear([slot], 1); }
        this._float(P.pos, 'Blocked', 'info'); g.audio.sfx('block'); g.stats('blocks', 1);
        this._puff([P.pos[0] + Math.sin(P.yaw) * 0.5, P.pos[1] + 1.2, P.pos[2] + Math.cos(P.yaw) * 0.5], [0.75, 0.8, 1]);
        if (opts.heavy) this._poise(false);
        return dmg * (1 - reduce);
      }
      P.stamina = 0; this._guardBreak();
      return dmg * 0.5;
    }
    this._poise(opts.heavy);
    return dmg;
  }
  _guardBreak() { this._setBlock(false); this._blockLatch = false; this._float(this.P.pos, 'Guard broken!', 'heavy'); this.game.audio.sfx('guardBreak'); this.stagger(); }
  _poise(heavy) {
    const t = this.now;
    this.poise = this.poise.filter((x) => t - x < COMBAT.stagger.poiseWindow); this.poise.push(t);
    if (heavy || this.poise.length >= COMBAT.stagger.poiseHits) { this.poise = []; this.stagger(); }
    else if (this.phase === 'idle' && !this.blocking) { this.pose = 'hit'; this.poseT = 0.3; if (this.game.playerModel) this.game.playerModel.replay('hit'); }
  }
  /* a short, temporary loss of control (no harm) */
  stagger(secs = COMBAT.stagger.time) {
    const g = this.game;
    this.phase = 'stagger'; this.t = secs; this.move = null; this.dodgeVel = null; this._setBlock(false);
    this.holdT = 0; this.combo = 0;
    if (g.playerModel) g.playerModel.replay('stagger');
    g.audio.sfx('stagger');
    this._float(this.P.pos, 'Staggered', 'warn');
  }
  /* ---------------- weapons ---------------- */
  swapWeapon() {
    const g = this.game, inv = g.inventory, eq = inv.equippedTool;
    const list = inv.bag.slots.map((s, i) => [s, i]).filter(([s]) => s && ITEMS[s.id].type === 'tool' && COMBAT.weapons[ITEMS[s.id].toolType]);
    if (!list.length && !eq) { g.ui.toast('No weapon or tool to switch to — fighting with fists', 'info'); return null; }
    const cur = eq ? list.findIndex(([s]) => s === eq) : -1;
    const next = list[cur + 1];
    const msg = next ? inv.equip(next[1]) : inv.unequip();
    g.audio.sfx('click');
    const W = this.weapon();
    g.ui.toast(`⚔ ${W.cls === 'fists' ? 'Fists' : W.name}${msg && /broken|cannot/i.test(msg) ? ' — ' + msg : ''}`, 'info');
    this.engage(3);
    return W;
  }
  /* ---------------- victory / defeat ---------------- */
  victory() { const g = this.game; this.pose = 'victory'; this.poseT = 2.4; if (g.playerModel) g.playerModel.replay('victory'); g.audio.sfx('victory'); }
  defeat() { const g = this.game; this.pose = 'defeat'; this.poseT = 2.6; if (g.playerModel) g.playerModel.replay('defeat'); g.audio.sfx('defeat'); }
  /* ---------------- sparring (server-decided) ---------------- */
  _bindNet() {
    const n = this.game.net;
    if (!n || !n.on) return;
    n.on('cb_invite', (m) => this._match(m, 'invite'));
    n.on('cb_state', (m) => this._match(m, 'state'));
    n.on('cb_end', (m) => this._match(m, 'end'));
    n.on('cb_evade', (d) => { this._float(this.P.pos, `Dodged ${d.src}`, 'good'); this.game.stats('dodges', 1); });
  }
  _match(m, kind) {
    const g = this.game, me = this._me(), was = this.match;
    this.match = m;
    const mine = m.sides.A.includes(me) ? 'A' : 'B';
    if (kind === 'invite') {
      if (m.by !== me && m.leaderB === me) { g.audio.sfx('notify'); g.ui.alerts.push('cb_inv', `🥊 ${m.names[m.by]} challenges you to a ${m.mode === 'duel' ? 'duel' : m.mode === 'team' ? 'team bout' : 'clan bout'} — open Combat (F2) to answer`, 'info', 25); }
      if (g.ui.combat) g.ui.combat.refresh();
      return;
    }
    if (kind === 'state') {
      if (m.status === 'live' && (!was || was.status !== 'live')) { g.audio.sfx('bell'); g.ui.alerts.push('cb_go', '🥊 Fight!', 'good', 2); this.engage(); }
      if (m.hit) {
        const h = m.hit;
        if (h.to === me) {
          const from = g.mp.remotes.get(h.by);
          if (h.dodged) this._float(this.P.pos, 'Dodged!', 'good');
          else if (h.blocked) { this._float(this.P.pos, 'Blocked', 'info'); g.audio.sfx('block'); }
          else { g.audio.sfx(h.heavy ? 'heavyHit' : 'punch'); if (g.playerModel) g.playerModel.react('surprised', 0.6); }
          if (h.broke) this._guardBreak(); else if (!h.dodged && !h.blocked) this._poise(h.heavy);
          if (from) this.lastTarget = { name: from.name, hp: (m.hp[h.by] || 0) / COMBAT.spar.hp, at: this.now };
        }
        if (h.ko === me) this.defeat();
      }
      if (m.ko && m.ko !== me && m.names[m.ko]) g.ui.alerts.push('cb_ko' + m.ko, `🥊 ${m.names[m.ko]} is out${m.why === 'left' ? ' (left the world)' : m.why === 'forfeit' ? ' (forfeit)' : ''}`, 'info', 4);
      if (g.ui.combat) g.ui.combat.refresh();
      return;
    }
    // end: result + the reward the server grants once
    const res = m.winner === 'draw' ? 'draw' : m.winner === mine ? 'win' : 'lose';
    if (m.reason === 'declined' || m.reason === 'not accepted' || m.reason === 'cancelled') {
      g.ui.alerts.push('cb_end', `🥊 Match ${m.reason}`, 'info', 4); this.match = null; if (g.ui.combat) g.ui.combat.refresh(); return;
    }
    g.ui.alerts.push('cb_end', res === 'win' ? '🏆 You won the match!' : res === 'draw' ? '🤝 The match is a draw' : '🥊 You lost the match — well fought', res === 'win' ? 'good' : 'info', 6);
    if (res === 'win') this.victory(); else if (res === 'lose' && !(this.pose === 'defeat')) this.defeat();
    this.claim(m.id);
    this.match = { ...m, status: 'over', result: res };
    if (g.ui.combat) g.ui.combat.refresh();
  }
  claim(id) {
    const g = this.game;
    if (this.claimed.has(id)) return Promise.resolve(null);
    this.claimed.add(id);
    return g.mp.req('cb_claim', { id }).then((r) => {
      g.stats(r.res === 'win' ? 'spar_wins' : r.res === 'lose' ? 'spar_losses' : 'spar_draws', 1); g.stats('spar_matches', 1);
      this.stats[r.res === 'win' ? 'wins' : r.res === 'lose' ? 'losses' : 'draws']++;
      if (r.xp > 0) g.addXP(r.xp, 'combat', { cat: 'combat' });
      else if (r.why) g.ui.toast(`No match reward: ${r.why}`, 'info');
      g.quests.check();
      return r;
    }).catch((e) => { g.ui.toast(e.message, 'warn'); return null; });
  }
  challenge(pid, mode) { return this.game.mp.req('cb_challenge', { pid, mode }).then((m) => { this._match(m, 'invite'); return m; }); }
  answer(accept) { const m = this.match; if (!m) return Promise.reject(new Error('No challenge')); return this.game.mp.req('cb_answer', { id: m.id, accept }).then((r) => { if (!accept) { this.match = null; if (this.game.ui.combat) this.game.ui.combat.refresh(); } return r; }); }
  forfeit() { return this.game.mp.req('cb_forfeit', {}); }
  resume() { const g = this.game; if (!g.mp.inWorld || !g.net.online) return; g.mp.req('cb_resume', {}).then((r) => { if (r.match) this._match(r.match, r.match.status === 'invite' ? 'invite' : r.match.status === 'over' ? 'end' : 'state'); this.stats = r.stats || this.stats; }).catch(() => {}); }
  sideOf(pid) { const m = this.match; if (!m || m.status === 'over') return null; return m.sides.A.includes(pid) ? 'A' : m.sides.B.includes(pid) ? 'B' : null; }
  /* ---------------- effects (pooled, cheap; off / subtle / full in Combat settings) ---------------- */
  _float(pos, text, kind) {
    if (this.S.hitNumbers === false && /^\d|Blocked \d/.test(text)) return;
    if (this.game.ui.combat) this.game.ui.combat.float(pos, text, kind);
  }
  _puff(pos, tint) {
    const fx = this.S.combatFx || 'full';
    if (fx === 'off') return;
    const g = this.game, W = g.world;
    if (!this.puffs) { this.puffs = []; for (let i = 0; i < 6; i++) { const n = new Node(g.models.get('impactPuff', () => Models.impactPuff()), { castShadow: false }); n.visible = false; n.userData = { life: 0 }; W.root.add(n); this.puffs.push(n); } }
    const n = this.puffs.find((x) => !x.visible) || this.puffs[0];
    n.pos = [pos[0], pos[1] + (pos[1] < this.P.pos[1] + 0.5 ? 1.1 : 0), pos[2]]; n.tint = tint; n.visible = true;
    n.userData.life = fx === 'subtle' ? 0.18 : 0.28; n.userData.max = n.userData.life; n.scale = 0.4;
  }
  _fxTick(dt) {
    if (!this.puffs) return;
    for (const n of this.puffs) {
      if (!n.visible) continue;
      n.userData.life -= dt;
      const k = 1 - n.userData.life / n.userData.max;
      n.scale = 0.4 + k * 1.1;
      if (n.userData.life <= 0) n.visible = false;
    }
  }
}

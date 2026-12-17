/* =========================================================
   InteractionManager: reusable interaction system.
   Systems register as providers and push "interactables":
     { key, name, detail, hint, pos, score,
       actions: [{ key: 'interact'|'alt', label, hold, interval,
                   anim, run: () => result }] }
   The manager picks the best target in front of the player,
   shows the prompt (object name + actions + key), runs the
   action (tap or hold-to-repeat), plays the interaction
   animation and displays the result (items / message / error).
   ========================================================= */
class InteractionManager {
  constructor(game) {
    this.game = game;
    this.providers = [];
    this.current = null;
    this.holdT = 0;
    this.animT = 0;
    this._promptKey = '';
    this._list = [];
  }
  register(provider) { this.providers.push(provider); }
  clear() { this.current = null; this.holdT = 0; this._promptKey = ''; this.game.ui.setPrompt(null); }
  _keyCode(k) { const K = this.game.save.settings.keys; return k === 'alt' ? K.alt || 'KeyQ' : K.interact; }
  update(dt, input) {
    const g = this.game, p = g.player;
    const list = this._list;
    list.length = 0;
    const fwd = g.camera.forward;
    const facing = V3.norm([fwd[0] * 0.6 + p.facing[0] * 0.4, 0, fwd[2] * 0.6 + p.facing[2] * 0.4]);
    for (const pr of this.providers) pr.interactables(p.pos, facing, list);
    let best = null;
    for (const c of list) if (!best || c.score < best.score) best = c;
    if (!best || !this.current || best.key !== this.current.key) { this.holdT = 0; this.autoHold = null; }
    this.current = best;
    this._showPrompt(best);
    // animation timer for tap actions
    if (this.animT > 0) { this.animT -= dt; if (this.animT <= 0) p.gathering = false; }
    if (!best) { if (this.animT <= 0) p.gathering = false; return; }
    let holding = false;
    for (const a of best.actions) {
      if (a.disabled) continue;
      const code = this._keyCode(a.key);
      if (a.hold) {
        // Part 13 (accessibility): tap once to keep gathering, tap again to stop
        const tap = g.save.settings.tapGather;
        if (tap && input.pressed(code)) this.autoHold = this.autoHold === best.key ? null : best.key;
        const held = input.key(code) || (tap && this.autoHold === best.key);
        if (held && !this.blockHold) {
          holding = true;
          p.gathering = true; p.gatherAnim = a.anim || 'gather';
          this.holdT -= dt;
          if (this.holdT <= 0) {
            this.holdT = a.interval || 0.55;
            const r = this._run(a, best);
            if (!r || r.error || r.depleted) { this.blockHold = true; p.gathering = false; this.autoHold = null; }
          }
        }
        if (!held) this.blockHold = false;
      } else if (input.pressed(code)) {
        if (a.anim) { p.gathering = true; p.gatherAnim = a.anim; this.animT = 0.45; }
        this._run(a, best);
      }
    }
    if (!holding && this.animT <= 0) p.gathering = false;
    if (!holding) this.holdT = 0.25; // first swing lands quickly
  }
  _run(a, target) {
    let r;
    try { r = a.run(); } catch (e) { console.error(e); r = { error: 'Something went wrong' }; }
    if (!r) return r;
    const ui = this.game.ui;
    if (r.error) { ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); }
    if (r.items) ui.feedback(r.items);
    if (r.msg) ui.toast(r.msg, r.kind || 'info');
    this._promptKey = '';
    return r;
  }
  _showPrompt(t) {
    const ui = this.game.ui;
    if (!t) { if (this._promptKey) { ui.setPrompt(null); this._promptKey = ''; } return; }
    const key = t.key + '|' + t.detail + '|' + t.hint + '|' + t.actions.map((a) => a.label + a.disabled).join(',');
    if (key === this._promptKey) return;
    this._promptKey = key;
    ui.setPrompt({ name: t.name, detail: t.detail, hint: t.hint, actions: t.actions.map((a) => ({ key: this._keyCode(a.key), label: a.label, disabled: a.disabled })) });
  }
}

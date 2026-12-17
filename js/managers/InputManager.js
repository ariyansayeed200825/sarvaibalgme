/* =========================================================
   Input (Part 13): keyboard + mouse, gamepad and touch.
   Gameplay code asks for key codes (the player's bindings, from
   settings.keys). Gamepad buttons/sticks and the on-screen touch
   controls press the *bound* key of an action virtually, so every
   system works with every device without knowing about it.
   Toggle-mode actions (sprint, crouch, observe) latch on press.
   ========================================================= */
class Input {
  constructor(canvas) {
    this.down = new Set(); this.justPressed = new Set(); this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0;
    this.buttons = new Set(); this.justClicked = new Set();
    this.vdown = new Set(); this._vprev = new Set();   // virtual keys from gamepad / touch this frame
    this.touchDown = new Set();                       // written by TouchControls
    this.latch = new Map();                           // code → latched state for toggle-mode actions
    this.mouseSens = 1;
    this.capture = null;                              // key-remapping: next key press goes here
    this.allowTab = () => false;                      // keyboard navigation inside menus
    this.pad = { connected: false, id: '', prev: [], edges: new Set(), uiEdges: new Set() };
    window.addEventListener('keydown', (e) => {
      if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code); return; }
      const inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA');
      if (e.code === 'Tab' && !inField && !this.allowTab()) e.preventDefault();
      if (e.code === 'Space' && !inField && !(this.allowTab() && e.target && e.target.tagName === 'BUTTON')) e.preventDefault();
      if (inField) return;
      if (!this.down.has(e.code)) { this.justPressed.add(e.code); this._flip(e.code); }
      this.down.add(e.code);
    }, true);
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('mousedown', (e) => { this.buttons.add(e.button); this.justClicked.add(e.button); });
    window.addEventListener('mouseup', (e) => this.buttons.delete(e.button));
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas || this.buttons.has(2)) { this.mouseDX += e.movementX * this.mouseSens; this.mouseDY += e.movementY * this.mouseSens; }
    });
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('gamepadconnected', (e) => { this.pad.connected = true; this.pad.id = e.gamepad.id; if (this.onPad) this.onPad(true, e.gamepad.id); });
    window.addEventListener('gamepaddisconnected', (e) => { this.pad.connected = false; if (this.onPad) this.onPad(false, e.gamepad.id); });
  }
  /* toggle-mode codes: pressing flips a latch instead of holding */
  setToggles(codes) { for (const c of [...this.latch.keys()]) if (!codes.includes(c)) this.latch.delete(c); for (const c of codes) if (c && !this.latch.has(c)) this.latch.set(c, false); }
  _flip(c) { if (this.latch.has(c)) this.latch.set(c, !this.latch.get(c)); }
  unlatch(c) { if (this.latch.has(c)) this.latch.set(c, false); }
  key(c) { if (this.latch.has(c)) return this.latch.get(c); return this.down.has(c) || this.vdown.has(c); }
  pressed(c) { return this.justPressed.has(c); }
  clicked(b) { return this.justClicked.has(b); }
  padPressed(name) { return this.pad.edges.has(name); }
  /* called once per frame before the game reads input */
  poll(game, dt) {
    const s = game.save.settings, K = s.keys, v = new Set(this.touchDown);
    this.pad.edges.clear(); this.pad.uiEdges.clear(); this.pad.uiAxes = null;
    if (s.padEnabled && navigator.getGamepads) {
      let gp = null;
      try { for (const p of navigator.getGamepads()) if (p && p.connected) { gp = p; break; } } catch (e) { gp = null; }
      if (gp) {
        if (!this.pad.connected) { this.pad.connected = true; this.pad.id = gp.id; }
        const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
        const ax = (i) => { const a = gp.axes[i] || 0; return Math.abs(a) < s.padDeadzone ? 0 : a; };
        const now = gp.buttons.map((_, i) => b(i));
        const edge = (i) => now[i] && !this.pad.prev[i];
        const ui = !!(game.ui && game.ui.openWindow) || game.state !== 'game';
        if (ui) {
          // menus: d-pad / left stick move focus, A selects, B or Start backs out
          const ly = ax(1), lx = ax(0);
          if (edge(12) || (ly < -0.6 && !(this.pad._ly < -0.6))) this.pad.uiEdges.add('up');
          if (edge(13) || (ly > 0.6 && !(this.pad._ly > 0.6))) this.pad.uiEdges.add('down');
          if (edge(14) || (lx < -0.6 && !(this.pad._lx < -0.6))) this.pad.uiEdges.add('left');
          if (edge(15) || (lx > 0.6 && !(this.pad._lx > 0.6))) this.pad.uiEdges.add('right');
          if (edge(0)) this.pad.uiEdges.add('ok');
          if (edge(1) || edge(9)) this.justPressed.add('Escape');
          this.pad._ly = ly; this.pad._lx = lx;
          // Part 15: analog state for windows that pan / zoom (the map): sticks, bumpers / triggers, X and Y
          this.pad.uiAxes = { lx, ly, rx: ax(2), ry: ax(3), zin: b(5) || b(7), zout: b(4) || b(6), x: edge(2), y: edge(3) };
        } else {
          const driving = game.vehicles && game.vehicles.driving, building = game.building && game.building.active;
          const lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
          if (driving) {
            if (b(7) || ly < -0.5) v.add(K.vAccel);
            if (b(6) || ly > 0.5) v.add(K.vBrake);
            if (lx < -0.3) v.add(K.vLeft); if (lx > 0.3) v.add(K.vRight);
            if (b(0)) v.add(K.vHandbrake); if (b(2)) v.add(K.vExit);
          } else {
            if (ly < -0.3) v.add(K.forward); if (ly > 0.3) v.add(K.back);
            if (lx < -0.3) v.add(K.left); if (lx > 0.3) v.add(K.right);
            if (b(0)) v.add(K.jump); if (b(1)) v.add(K.crouch); if (b(2)) v.add(K.interact); if (b(10)) v.add(K.sprint);
            if (b(6)) v.add(K.alt); if (b(11)) v.add(K.useItem);
            if (b(15)) v.add(K.observe);
            if (edge(7)) this.justClicked.add(0);   // right trigger: attack / place
            this.pad.rt = b(7);                       // Part 21: holding it charges a heavy attack
            if (b(6)) v.add(K.block);                 // Part 21: left trigger also blocks
            if (edge(1) && game.combat && game.combat.engaged) this.justPressed.add(K.dodge); // B dodges while fighting
            if (building) { if (edge(4)) this.justPressed.add(K.rotate); if (edge(5)) this.justPressed.add(K.grid); }
            else { if (edge(4)) this.pad.edges.add('prev'); if (edge(5)) this.pad.edges.add('next'); }
          }
          if (b(3)) v.add(K.inventory); if (b(8)) v.add(K.map);
          if (b(12)) v.add(K.journal); if (b(13)) v.add(K.holster); if (b(14)) v.add(K.build);
          if (edge(9)) this.justPressed.add('Escape');
          const look = 620 * s.padLookSens * dt;
          this.mouseDX += rx * look; this.mouseDY += ry * look;
        }
        if (ui) this.pad.rt = false;
        this.pad.prev = now;
      }
    }
    // virtual key edges → justPressed (and toggle latches)
    for (const c of v) if (c && !this._vprev.has(c)) { this.justPressed.add(c); this._flip(c); }
    this._vprev = v; this.vdown = v;
  }
  endFrame() { this.justPressed.clear(); this.justClicked.clear(); this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; }
}

/* =========================================================
   TouchControls (Part 13): on-screen controls for touch screens.
   Left: movement joystick. Right half of the screen: swipe to
   look. Buttons press the player's *bound* key for their action
   (Input.touchDown), so they drive exactly the same code as the
   keyboard. Size, opacity and positions come from settings; the
   layout editor lets the player drag buttons and warns when a
   button covers the HUD. Shown only when touch controls are on
   (Auto = on touch screens) and only during gameplay.
   ========================================================= */
const TOUCH_HUD = ['.hotbar', '.hud-stats', '.hud-tr', '.hud-objectives', '#hud-prompt', '#minimap', '.vehicle-hud:not(.hidden)', '#hud-level'];
const TOUCH_STICK_DEF = [13, 76];
const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or finished pointer */ } };

class TouchControls {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.editing = false;
    this.stick = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
    this.look = { id: null, x: 0, y: 0 };
    this.held = new Map(); // pointerId → button
    const root = document.createElement('div');
    root.id = 'touch-ui'; root.className = 'touch-ui';
    root.innerHTML = `<div class="tc-look" id="tc-look"></div><div class="tc-stick" data-tb="stick"><div class="tc-knob"></div></div>
      ${TOUCH_BUTTONS.map((B) => `<button class="tc-btn" data-tb="${B.id}"${B.foot ? ' data-m="foot"' : B.drive ? ` data-m="drive"${B.steer ? ' data-steer="1"' : ''}` : ''} aria-label="${B.label}"><span>${B.icon}</span><small data-i18n-tb="${B.id}">${B.label}</small></button>`).join('')}
      <div class="tc-edit hidden" id="tc-edit"><b data-i18n="touch.editTitle">Drag the buttons to move them</b><span id="tc-warn"></span><button class="btn-sm" id="tc-drive">🚗 DRIVING BUTTONS</button><button class="btn-sm" id="tc-reset" data-i18n="touch.reset">RESET LAYOUT</button><button class="btn-sm good-btn" id="tc-done" data-i18n="touch.done">DONE</button></div>`;
    document.body.appendChild(root); // shown over the game screen only (see CSS)
    this.root = root;
    this._bind();
    this.apply();
  }
  get s() { return this.game.save.settings; }
  get wanted() { const m = this.s.touchMode; return m === 'on' || (m === 'auto' && this.game.settings.dev.touch); }
  pos(id) { const L = this.s.touchLayout || {}; if (L[id]) return L[id]; if (id === 'stick') return TOUCH_STICK_DEF; const B = TOUCH_BUTTONS.find((b) => b.id === id); return B.left && this.s.combatHand === 'left' ? B.left : B.pos; } // Part 21: combat buttons can sit on the left
  /* Part 21: combat buttons show while you fight or hold a weapon (Combat settings: auto / always / off); all show in the layout editor */
  combatVisible(on) {
    const mode = this.s.combatButtons || 'auto', show = this.editing || mode === 'always' || (mode === 'auto' && on);
    if (show === this._cbShown) return;
    this._cbShown = show;
    for (const B of TOUCH_BUTTONS) if (B.combat) { const el = this.root.querySelector(`[data-tb="${B.id}"]`); if (el) el.classList.toggle('tc-off', !show); }
  }
  /* Android version: in deep water Jump becomes "Swim up" and Crouch becomes "Dive" (same keys, so the same swimming code runs on every platform) */
  swimMode(on) {
    on = !!on && this.active;
    if (on === this._swim) return;
    this._swim = on;
    this.root.classList.toggle('swim-mode', on);
    const set = (id, icon, key, en) => { const el = this.root.querySelector(`[data-tb="${id}"]`); if (!el) return; const B = TOUCH_BUTTONS.find((b) => b.id === id); el.querySelector('span').textContent = on ? icon : B.icon; el.querySelector('small').textContent = on ? L.t(key, null, en) : L.t('touch.' + id, null, B.label); };
    set('jump', '⬆', 'touch.swimUp', 'Swim up'); set('crouch', '⬇', 'touch.dive', 'Dive');
  }
  apply() {
    const s = this.s;
    this.active = this.wanted;
    document.body.classList.toggle('touch', this.active);
    this.root.style.setProperty('--tc-size', s.touchSize);
    this.root.style.setProperty('--tc-op', s.touchOpacity);
    for (const el of this.root.querySelectorAll('[data-tb]')) { const [x, y] = this.pos(el.dataset.tb); el.style.left = x + '%'; el.style.top = y + '%'; }
    for (const el of this.root.querySelectorAll('[data-i18n-tb]')) { const B = TOUCH_BUTTONS.find((b) => b.id === el.dataset.i18nTb); el.textContent = L.t('touch.' + B.id, null, B.label); }
    this.root.classList.toggle('steer-btns', s.touchSteer === 'buttons'); // Part 22
    if (!this.active) this.release();
    this.layoutHud();
    if (this.editing) this.checkOverlap();
  }
  /* touch mode: put the mini-map, social button and vehicle panel next to the HUD blocks they belong with */
  layoutHud() {
    const mm = document.getElementById('minimap'), soc = document.querySelector('#scr-game .hud-br'), vh = document.querySelector('#scr-game .vehicle-hud'), z = parseFloat(this.s.uiScale) || 1;
    if (!this.active) { const ob = document.querySelector('#scr-game .hud-objectives'); if (mm) mm.style.right = ''; if (soc) { soc.style.right = ''; soc.style.top = ''; } if (vh) vh.style.top = ''; if (ob) ob.style.top = ''; return; }
    const tr = document.querySelector('#scr-game .hud-tr'), st = document.querySelector('#scr-game .hud-stats'), ob = document.querySelector('#scr-game .hud-objectives');
    if (!tr || !tr.offsetParent) return;
    const zoomOf = (el) => parseFloat(getComputedStyle(el).zoom) || z; // positions are in the element's own zoomed pixels
    const r = tr.getBoundingClientRect();
    if (mm) { const k = zoomOf(mm); mm.style.top = r.top / k + 'px'; mm.style.right = (innerWidth - r.left + 8) / k + 'px'; }
    const mr = mm && mm.offsetParent ? mm.getBoundingClientRect() : r;
    if (soc) { const k = zoomOf(soc); soc.style.top = r.top / k + 'px'; soc.style.right = (innerWidth - mr.left + 8) / k + 'px'; }
    const sb = st && st.offsetParent ? st.getBoundingClientRect().bottom + 8 : 8;
    if (ob) ob.style.top = sb / zoomOf(ob) + 'px';
    if (vh) vh.style.top = sb / zoomOf(vh) + 'px';
  }
  release() { this.game.input.touchDown.clear(); this.held.clear(); this.stick.id = null; this.look.id = null; this._knob(0, 0); for (const b of this.root.querySelectorAll('.tc-btn.on')) if (!b.classList.contains('latched')) b.classList.remove('on'); }
  code(act) { return this.s.keys[act]; }
  _knob(dx, dy) { const k = this.root.querySelector('.tc-knob'); if (k) k.style.transform = `translate(${dx}px, ${dy}px)`; }
  /* joystick → the bound movement (or vehicle) keys */
  _stickKeys() {
    const T = this.game.input.touchDown, K = this.s.keys, drive = this.game.vehicles && this.game.vehicles.driving;
    for (const a of ['forward', 'back', 'left', 'right', 'vAccel', 'vBrake', 'vLeft', 'vRight']) T.delete(K[a]);
    const r = 46 * this.s.touchSize, dx = this.stick.dx / r, dy = this.stick.dy / r;
    if (this.stick.id === null) return;
    const dz = 0.28;
    if (dy < -dz) T.add(drive ? K.vAccel : K.forward);
    if (dy > dz) T.add(drive ? K.vBrake : K.back);
    if (dx < -dz) T.add(drive ? K.vLeft : K.left);
    if (dx > dz) T.add(drive ? K.vRight : K.right);
    // push the stick to the edge to sprint
    if (!drive && Math.hypot(dx, dy) > 0.95) T.add(K.sprint); else if (!this._sprintLatched) T.delete(K.sprint);
  }
  _bind() {
    const R = this.root, inp = this.game.input;
    const stickEl = R.querySelector('.tc-stick'), lookEl = R.querySelector('#tc-look');
    const blocked = () => this.game.state !== 'game' || !!this.game.ui.openWindow;
    // look area: swipe to turn the camera
    lookEl.addEventListener('pointerdown', (e) => { if (this.editing || blocked()) return; this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; cap(lookEl, e); });
    lookEl.addEventListener('pointermove', (e) => {
      if (this.look.id !== e.pointerId) return;
      const k = 1.6 * this.s.touchLookSens;
      inp.mouseDX += (e.clientX - this.look.x) * k; inp.mouseDY += (e.clientY - this.look.y) * k;
      this.look.x = e.clientX; this.look.y = e.clientY;
    });
    const endLook = (e) => { if (this.look.id === e.pointerId) this.look.id = null; };
    lookEl.addEventListener('pointerup', endLook); lookEl.addEventListener('pointercancel', endLook);
    // joystick
    stickEl.addEventListener('pointerdown', (e) => {
      if (this.editing) return this._dragStart(e, stickEl);
      if (blocked()) return;
      const r = stickEl.getBoundingClientRect();
      this.stick = { id: e.pointerId, ox: r.left + r.width / 2, oy: r.top + r.height / 2, dx: 0, dy: 0 };
      cap(stickEl, e); this._stickMove(e);
    });
    stickEl.addEventListener('pointermove', (e) => { if (this.editing) return this._dragMove(e); if (this.stick.id === e.pointerId) this._stickMove(e); });
    const endStick = (e) => { if (this.editing) return this._dragEnd(e); if (this.stick.id !== e.pointerId) return; this.stick.id = null; this.stick.dx = this.stick.dy = 0; this._knob(0, 0); this._stickKeys(); };
    stickEl.addEventListener('pointerup', endStick); stickEl.addEventListener('pointercancel', endStick);
    // buttons
    for (const el of R.querySelectorAll('.tc-btn')) {
      const B = TOUCH_BUTTONS.find((b) => b.id === el.dataset.tb);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.editing) return this._dragStart(e, el);
        if (blocked() && B.id !== 'menu' && B.act !== 'inventory' && B.act !== 'map') return;
        cap(el, e);
        this.press(B, el, true);
      });
      el.addEventListener('pointermove', (e) => { if (this.editing) this._dragMove(e); });
      const up = (e) => { if (this.editing) return this._dragEnd(e); this.press(B, el, false); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }
    R.querySelector('#tc-done').onclick = () => this.stopEdit();
    R.querySelector('#tc-drive').onclick = () => { this._editDrive = !this._editDrive; this.driveMode(this._editDrive ? 'drive' : (this.game.vehicles && this.game.vehicles.driving ? 'drive' : null)); R.querySelector('#tc-drive').classList.toggle('on', this._editDrive); };
    R.querySelector('#tc-reset').onclick = () => { this.game.settings.set('touchLayout', {}); this.game.save.saveSettings(); this.apply(); };
  }
  _stickMove(e) {
    const r = 46 * this.s.touchSize;
    let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
    const l = Math.hypot(dx, dy); if (l > r) { dx *= r / l; dy *= r / l; }
    this.stick.dx = dx; this.stick.dy = dy; this._knob(dx, dy); this._stickKeys();
  }
  /* a button press: hold buttons keep the key down; latch buttons toggle; others tap */
  press(B, el, down) {
    const inp = this.game.input, T = inp.touchDown;
    if (B.click) { if (down) inp.justClicked.add(0); el.classList.toggle('on', down); return; }
    // Part 22: in a vehicle the ✋ button gets you out (whatever key "exit vehicle" is bound to)
    const inVeh = this.mode === 'drive' || this.mode === 'ride';
    const code = B.key || (inVeh && B.id === 'interact' ? this.code('vExit') : this.code(B.act));
    if (!code) return;
    if (B.key === 'Escape') { if (down) inp.justPressed.add('Escape'); return; }
    if (down && !B.latch) inp.justPressed.add(code); // a quick tap still counts even if it ends before the next frame
    if (B.latch) {
      if (!down) return;
      if (inp.latch.has(code)) { inp.justPressed.add(code); inp._flip(code); el.classList.toggle('on', inp.latch.get(code)); return; } // the setting already makes it a toggle
      const on = !T.has(code); if (on) T.add(code); else T.delete(code);
      if (B.act === 'sprint') this._sprintLatched = on;
      el.classList.toggle('on', on); el.classList.toggle('latched', on);
      return;
    }
    if (down) T.add(code); else T.delete(code);
    el.classList.toggle('on', down);
  }
  /* Part 22: which button set is shown — walking (null), driving ('drive', with ◀ ▶ when steering by buttons) or riding as a passenger ('ride') */
  driveMode(mode) {
    this.mode = mode || null;
    const R = this.root;
    R.classList.toggle('drive-mode', mode === 'drive');
    R.classList.toggle('ride-mode', mode === 'ride');
    R.classList.toggle('steer-btns', this.s.touchSteer === 'buttons');
    if (mode) for (const a of ['forward', 'back', 'left', 'right', 'sprint', 'crouch', 'jump']) this.game.input.touchDown.delete(this.s.keys[a]);
    else for (const a of ['vAccel', 'vBrake', 'vLeft', 'vRight', 'vHandbrake']) this.game.input.touchDown.delete(this.s.keys[a]);
    for (const b of R.querySelectorAll('.tc-btn.on')) if (!b.classList.contains('latched')) b.classList.remove('on');
    if (this.editing) this.checkOverlap();
  }
  /* ---------------- layout editor ---------------- */
  startEdit() {
    this.editing = true; this.release();
    this.root.classList.add('editing');
    this.root.querySelector('#tc-edit').classList.remove('hidden');
    document.body.classList.add('touch', 'tc-editing');
    this._cbShown = null; this.combatVisible(true);
    this.checkOverlap();
  }
  stopEdit() {
    this.editing = false;
    if (this._editDrive) { this._editDrive = false; this.driveMode(this.game.vehicles && this.game.vehicles.driving ? 'drive' : this.game.vehicles && this.game.vehicles.riding ? 'ride' : null); this.root.querySelector('#tc-drive').classList.remove('on'); }
    this.root.classList.remove('editing');
    this.root.querySelector('#tc-edit').classList.add('hidden');
    document.body.classList.remove('tc-editing');
    this.game.settings.markSync(); // Part 21: layout saved to the account
    if (this.game.settings.snapshot) this.game.settings.snapshot.touchLayout = JSON.parse(JSON.stringify(this.s.touchLayout));
    this.apply();
    if (this.onEditDone) { const f = this.onEditDone; this.onEditDone = null; f(); }
  }
  _dragStart(e, el) { this.drag = { id: e.pointerId, el }; cap(el, e); }
  _dragMove(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    const x = Math.max(3, Math.min(97, (e.clientX / innerWidth) * 100)), y = Math.max(5, Math.min(95, (e.clientY / innerHeight) * 100));
    d.el.style.left = x + '%'; d.el.style.top = y + '%'; d.pos = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    this.checkOverlap();
  }
  _dragEnd(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (d.pos) { const L = { ...(this.s.touchLayout || {}) }; L[d.el.dataset.tb] = d.pos; this.game.settings.set('touchLayout', L); }
  }
  /* which controls cover HUD elements or each other */
  overlaps() {
    const out = [], ctl = [...this.root.querySelectorAll('[data-tb]')].map((el) => ({ id: el.dataset.tb, r: el.getBoundingClientRect() }));
    const hit = (a, b) => a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
    const hud = [];
    for (const sel of TOUCH_HUD) for (const el of document.querySelectorAll('#scr-game ' + sel)) { if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue; const r = el.getBoundingClientRect(); if (r.width && r.height) hud.push({ sel, r }); }
    for (const c of ctl) {
      for (const h of hud) if (hit(c.r, h.r)) out.push([c.id, h.sel]);
      for (const o of ctl) if (o.id > c.id && hit(c.r, o.r)) out.push([c.id, o.id]);
    }
    return out;
  }
  checkOverlap() {
    const ov = this.overlaps(), bad = new Set(ov.flat());
    for (const el of this.root.querySelectorAll('[data-tb]')) el.classList.toggle('overlap', bad.has(el.dataset.tb));
    const w = this.root.querySelector('#tc-warn');
    if (w) w.textContent = ov.length ? L.t('touch.overlap', { n: new Set(ov.map((o) => o[0])).size }) : '';
    return ov;
  }
}

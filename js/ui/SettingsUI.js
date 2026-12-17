/* =========================================================
   SettingsUI (Part 13): the settings window — category sidebar,
   sliders / switches / dropdowns drawn from SETTINGS_SCHEMA,
   current values and descriptions, key remapping with conflict
   resolution, audio test, touch layout editor, live preview and
   APPLY / CANCEL / SAVE / RESET TO DEFAULT. Works with mouse,
   touch, keyboard (Tab, arrows, Enter) and gamepad (D-pad + A/B).
   Only the open section is drawn, so opening it is cheap.
   ========================================================= */
class SettingsUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game; this.sec = 'graphics';
    const w = document.createElement('div');
    w.id = 'panel-settings'; w.className = 'window settings-window hidden';
    w.setAttribute('role', 'dialog'); w.setAttribute('aria-labelledby', 'st-title');
    w.innerHTML = `<div class="win-head"><div class="win-title" id="st-title" data-i18n="ui.settings">SETTINGS</div><span class="st-dirty hidden" id="st-dirty" data-i18n="ui.unsaved">Unsaved changes</span><button class="x" id="st-x" aria-label="Close">✕</button></div>
      <div class="st-wrap"><nav class="st-side" id="st-side" role="tablist" aria-orientation="vertical"></nav><div class="st-main" id="st-main" role="tabpanel"></div></div>
      <div class="st-foot"><button class="btn-ghost" id="st-reset" data-i18n="ui.reset">RESET TO DEFAULT</button><span class="st-msg" id="st-msg" aria-live="polite"></span><button class="btn-ghost" id="st-cancel" data-i18n="ui.cancel">CANCEL</button><button class="btn-ghost" id="st-apply" data-i18n="ui.apply">APPLY</button><button class="btn-primary sm" id="st-save" data-i18n="ui.save">SAVE</button></div>
      <div class="st-dialog hidden" id="st-dialog" role="alertdialog"></div>`;
    document.body.appendChild(w);
    this.el = w;
    $('#st-x', w).onclick = () => this.ui.closeWindow();
    $('#st-cancel', w).onclick = () => this.cancel();
    $('#st-apply', w).onclick = () => this.apply();
    $('#st-save', w).onclick = () => this.save();
    $('#st-reset', w).onclick = () => this.askReset();
    w.addEventListener('keydown', (e) => this._keys(e));
    L.onChange(() => { if (this.isOpen) this.render(); });
  }
  get S() { return this.game.settings; }
  get s() { return this.game.save.settings; }
  get isOpen() { return this.ui.openWindow === 'panel-settings'; }
  open(sec) {
    if (sec) this.sec = sec;
    this.S.begin();
    this.ui.openWin('panel-settings');
    this.game.audio.sfx('open');
    this.render();
    const b = $(`[data-sec="${this.sec}"]`, this.el); if (b) b.focus({ preventScroll: true });
  }
  /* closing with unsaved changes asks first; returns false to keep the window open */
  beforeClose() {
    if (this._closing) return true;
    if (this.S.changed) { this.dialog(L.t('ui.confirmClose'), [['ui.keep', () => this.save()], ['ui.discard', () => this.cancel()], ['ui.back', () => {}]]); return false; }
    this.S.end();
    return true;
  }
  _close() { this._closing = true; this.ui.closeWindow(); this._closing = false; }
  apply() { this.S.commit(); this.flash(L.t('ui.applied')); this.render(); }
  save() { this.S.commit(); this.S.end(); this._close(); this.ui.toast(L.t('ui.saved'), 'good'); }
  cancel() { this.S.revert(); this.S.end(); this._close(); }
  askReset() {
    this.dialog(L.t('ui.confirmReset', { what: L.t('ui.thisSection') + ' (' + this.secName(this.sec) + ')' }), [
      ['ui.resetSection', () => { this.S.resetSection(this.sec); this.render(); this.flash(L.t('ui.resetSection') + ' ✓'); }],
      ['ui.resetAll', () => this.dialog(L.t('ui.confirmReset', { what: L.t('ui.allSettings') }), [['ui.yes', () => { this.S.resetAll(); this.render(); this.flash(L.t('ui.resetAll') + ' ✓'); }], ['ui.no', () => {}]])],
      ['ui.no', () => {}],
    ]);
  }
  dialog(text, buttons) {
    const d = $('#st-dialog', this.el);
    d.innerHTML = `<div class="st-dbox"><p>${esc(text)}</p><div class="row">${buttons.map(([k], i) => `<button class="${i === 0 ? 'btn-primary sm' : 'btn-ghost'}" data-dlg="${i}">${esc(L.t(k))}</button>`).join('')}</div></div>`;
    d.classList.remove('hidden');
    $$('[data-dlg]', d).forEach((b) => (b.onclick = () => { d.classList.add('hidden'); buttons[+b.dataset.dlg][1](); }));
    const f = $('[data-dlg]', d); if (f) f.focus();
  }
  flash(t) { const m = $('#st-msg', this.el); m.textContent = t; clearTimeout(this._ft); this._ft = setTimeout(() => (m.textContent = ''), 2500); }
  secName(id) { const s = SETTINGS_SECTIONS.find((x) => x[0] === id); return L.t('sec.' + id, null, s ? s[2] : id); }
  refresh() { if (this.isOpen) this.render(); }
  dirty() { $('#st-dirty', this.el).classList.toggle('hidden', !this.S.changed); $('#st-apply', this.el).disabled = !this.S.changed; $('#st-cancel', this.el).classList.toggle('hl', this.S.changed); }
  /* ---------------- drawing ---------------- */
  render() {
    const side = $('#st-side', this.el);
    side.innerHTML = SETTINGS_SECTIONS.map(([id, icon]) => `<button role="tab" class="st-tab ${id === this.sec ? 'on' : ''}" aria-selected="${id === this.sec}" data-sec="${id}"><span>${icon}</span>${esc(this.secName(id))}</button>`).join('');
    $$('[data-sec]', side).forEach((b) => (b.onclick = () => { this.sec = b.dataset.sec; this.game.audio.sfx('click'); this.render(); $(`[data-sec="${this.sec}"]`, this.el).focus(); }));
    const main = $('#st-main', this.el), y = main.scrollTop, same = main.dataset.sec === this.sec;
    main.dataset.sec = this.sec;
    main.innerHTML = `<h2>${esc(this.secName(this.sec))}</h2>${this.intro()}` + SETTINGS_SCHEMA.filter((S) => S.sec === this.sec).map((S) => this.row(S)).join('') + this.outro();
    if (same) main.scrollTop = y; else { main.scrollTop = 0; main.classList.remove('st-in'); void main.offsetWidth; main.classList.add('st-in'); }
    this.bind(main);
    this.dirty();
  }
  canon(S) { return S.type === 'ref' ? SETTING_BY_ID[S.id] : S; }
  optLabel(S, o) {
    if (S.id === 'fpsLimit') return o ? L.t('opt.fpsN', { n: o }) : L.t('opt.fps0');
    if (S.id === 'autosave') return o ? L.t('opt.minN', { n: o }) : L.t('opt.min0');
    if (S.id === 'shadowRate') return o === 1 ? L.t('opt.rate1') : L.t('opt.rateN', { n: o });
    if (S.id === 'quality' && o === 'auto') return L.t('opt.autoQ', { q: this.optLabel(S, this.game.settings.autoQuality()) }, `Auto (${this.optLabel(S, this.game.settings.autoQuality())})`);
    if (S.id === 'crossplay') return o === 'all' ? L.t('opt.xpAll', null, 'All platforms') : L.t('opt.xpSame', null, 'Same platform only');
    if (S.id === 'winSize') return o === 'auto' ? L.t('opt.auto', null, 'Auto') : o.replace('x', ' × ');
    if (S.id === 'lang') return ({ en: 'English', bn: 'বাংলা (Bangla)', de: 'Deutsch (German)' })[o] || o;
    const en = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', custom: 'Custom', off: 'Off', on: 'On', windowed: 'Windowed', fullscreen: 'Fullscreen', left: 'Left', center: 'Centre', right: 'Right', easy: 'Easy', normal: 'Normal', hard: 'Hard', relaxed: 'Relaxed', harsh: 'Harsh', all: 'All', important: 'Important only', minimal: 'Warnings & rewards only', full: 'Full', dot: 'Dot', cross: 'Cross', circle: 'Circle', dim: 'Dim', solid: 'Solid', protanopia: 'Protanopia (red)', deuteranopia: 'Deuteranopia (green)', tritanopia: 'Tritanopia (blue)', auto: 'Auto', near: 'Near (50 m)', far: 'Far (150 m)', c: 'Celsius (°C)', f: 'Fahrenheit (°F)', quality: 'Quality', balanced: 'Balanced', battery: 'Battery saver', always: 'Always', first: 'First time only', cards: 'Cards only', instant: 'Instant', fast: 'Fast', slow: 'Slow' };
    return L.t('opt.' + o, null, en[o] || String(o));
  }
  fmt(S, v) {
    switch (S.fmt) {
      case 'res': { const d = Math.min(devicePixelRatio || 1, 2); return `${Math.round(v * 100)}% · ${Math.round(innerWidth * d * v)}×${Math.round(innerHeight * d * v)}`; }
      case 'm': return v + ' m';
      case 'm1': return (+v).toFixed(1) + ' m';
      case 'pct': return Math.round(v * 100) + '%';
      case 'x': return (+v).toFixed(2) + '×';
      case 'deg': return v + '°';
      case 'min': return v + ' min';
      default: return String(v);
    }
  }
  value(S) {
    if (S.world && this.game.worldDiff && this.game.state === 'game' && !this.game.sharedWorld) return this.game.worldDiff[S.id];
    const v = this.s[S.id];
    if (S.id === 'dayMinutes' && v == null) return GAME_CFG.dayMinutes;
    return v;
  }
  row(S0) {
    const S = this.canon(S0);
    if (!S || !this.S.available(S)) return '';
    const label = esc(L.t('set.' + S.id, null, S.label)), desc = S.desc ? esc(L.t('set.' + S.id + '.d', null, S.desc)) : '';
    const v = this.value(S), id = 'st-' + S.id, dd = desc ? `aria-describedby="${id}-d"` : '';
    let ctl = '';
    const lockWorld = S.world && this.game.state === 'game' && this.game.sharedWorld;
    switch (S.type) {
      case 'range': ctl = `<input type="range" id="${id}" data-set="${S.id}" min="${S.min}" max="${S.max}" step="${S.step}" value="${v}" ${dd} aria-valuetext="${esc(this.fmt(S, v))}"><output id="${id}-v" for="${id}">${esc(this.fmt(S, v))}</output>`; break;
      case 'toggle': ctl = `<button class="switch ${v ? 'on' : ''}" id="${id}" role="switch" aria-checked="${!!v}" data-set="${S.id}" ${dd}><i></i><span>${esc(L.t(v ? 'ui.valueOn' : 'ui.valueOff'))}</span></button>`; break;
      case 'select': ctl = `<select class="input" id="${id}" data-set="${S.id}" ${dd} ${lockWorld ? 'disabled' : ''}>${S.opts.map((o) => `<option value="${o}" ${String(o) === String(v) ? 'selected' : ''}>${esc(this.optLabel(S, o))}</option>`).join('')}</select>`; break;
      case 'info': ctl = `<span class="st-info">${esc(L.tr(S.value))}</span>`; break;
      case 'action': return this.audioTest(S, label, desc);
      case 'keys': return this.keysTable();
      case 'layout': return `<div class="setting st-row"><div class="st-l"><b>${label}</b><small>${desc}</small></div><div class="st-c"><button class="btn-sm" id="st-layout">${esc(L.t('ui.editLayout'))}</button></div></div>`;
      default: return '';
    }
    let note = '';
    if (S.restart && v !== (this.game.renderer.antialias ? 'on' : 'off')) note = `<small class="st-warn">${esc(L.t('ui.restartNeeded'))} <button class="btn-sm" id="st-reload">${esc(L.t('ui.reloadNow'))}</button></small>`;
    if (S.world) note = `<small class="st-note">${esc(this.game.state === 'game' ? (this.game.sharedWorld ? L.t('ui.sharedNote') : L.t('ui.worldNote', { w: (this.game.world.def && this.game.world.def.name) || '' })) : L.t('ui.newWorlds'))}</small>`;
    if (S.id === 'quality' && this.s.detected) note = `<small class="st-note">${esc(L.t('ui.detected', { q: this.s.detected }))}</small>`;
    return `<div class="setting st-row ${S.type}"><div class="st-l"><label for="${id}"><b>${label}</b></label>${desc ? `<small id="${id}-d">${desc}</small>` : ''}${note}</div><div class="st-c">${ctl}</div></div>`;
  }
  audioTest(S, label, desc) {
    const chans = [['master', 'set.masterVol', 'Master volume'], ['music', 'set.musicVol', 'Music volume'], ['sfx', 'set.sfxVol', 'Effects volume'], ['ambient', 'set.ambientVol', 'Environment volume'], ['char', 'set.charVol', 'Character sound volume'], ['voice', 'set.voiceVol', 'Voice volume'], ['ui', 'set.uiVol', 'UI sound volume']];
    return `<div class="setting st-row"><div class="st-l"><b>${label}</b><small>${desc}</small></div><div class="st-c st-tests">${chans.map(([c, k, en]) => `<button class="btn-sm" data-test="${c}" title="${esc(L.t(k, null, en))}">▶ ${esc(L.t(k, null, en).replace(/ volume$/i, ''))}</button>`).join('')}</div></div>`;
  }
  keysTable() {
    const K = this.s.keys, clash = new Set(this.S.allConflicts().flat());
    const groups = [...new Set(ACTIONS.map((a) => a.group))];
    const n = this.S.allConflicts().length;
    return `<div class="st-keys"><div class="row between"><b>${esc(L.t('set.keybinds', null, 'Key bindings'))}</b><button class="btn-sm" id="st-keyreset">${esc(L.t('ui.resetKeys'))}</button></div>
      <p class="small ${n ? 'st-warn' : 'muted'}">${esc(n ? L.t('ui.conflictsNow', { n }) : L.t('ui.noConflicts'))}</p>
      ${groups.map((g) => `<div class="sub-title">${esc(L.t('grp.' + g, null, g))}</div>${ACTIONS.filter((a) => a.group === g).map((a) => `<div class="kb-row ${clash.has(a.id) ? 'clash' : ''}" data-krow="${a.id}"><span>${esc(L.t('act.' + a.id, null, a.label))}</span><button class="btn-sm key-btn" data-bind="${a.id}" aria-label="${esc(L.t('act.' + a.id, null, a.label))}: ${esc(KEY_NAME(K[a.id]))}">${K[a.id] ? esc(KEY_NAME(K[a.id])) : `<i>${esc(L.t('ui.unbound'))}</i>`}</button><div class="kb-conf" id="kbc-${a.id}"></div></div>`).join('')}`).join('')}
      <p class="muted small">${esc(L.t('ui.fixedKeys'))}</p></div>`;
  }
  intro() {
    if (this.sec === 'controls') {
      const pads = this.game.input.pad;
      return `<p class="muted small">${esc(L.t('ui.platform', { dev: L.t(this.S.dev.mobile ? 'ui.mobile' : this.S.dev.touch ? 'ui.hybrid' : 'ui.pc') }))} · ${esc(L.t('ui.padStatus', { status: pads.connected ? pads.id.slice(0, 48) : L.t('ui.padNone') }))}</p>`;
    }
    if (this.sec === 'graphics' || this.sec === 'audio') return `<p class="muted small">${esc(L.t('ui.preview'))}</p>`;
    return '';
  }
  outro() {
    if (this.sec === 'controls' && this.S.dev.gamepad) return `<p class="muted small st-pad">🎮 ${esc(L.t('ui.padHelp'))}</p>`;
    if (this.sec === 'language') { const c = L.lang !== 'en' ? L.coverage(this.game.state === 'game' ? document.getElementById('scr-game') : document.body) : null; return `<p class="muted small">${esc(L.t('ui.langNote'))}</p>${c ? `<p class="small">${esc(L.t('ui.coverage', { pct: Math.round(c.pct * 100) }))}</p>` : ''}`; }
    if (this.sec === 'performance') {
      const p = this.S._perf, b = this.S.battery;
      return `<p class="small" id="st-fps">${esc(L.t('ui.fpsNow', { fps: Math.round(p.fps || 0) }))} · ${(p.frameMs || 0).toFixed(1)} ms</p>${b ? `<p class="small muted">${esc(L.t('ui.battery', { pct: Math.round(b.level * 100), ch: b.charging ? L.t('ui.charging') : '' }))}</p>` : ''}`;
    }
    return '';
  }
  /* ---------------- events ---------------- */
  bind(main) {
    for (const el of $$('[data-set]', main)) {
      const id = el.dataset.set, S = SETTING_BY_ID[id];
      if (S.type === 'range') el.oninput = () => { const r = this.change(id, +el.value); if (r.ok) { const o = $('#st-' + id + '-v', main); if (o) o.textContent = this.fmt(S, r.value); el.setAttribute('aria-valuetext', this.fmt(S, r.value)); } };
      else if (S.type === 'toggle') el.onclick = () => { this.change(id, !this.s[id]); this.render(); };
      else if (S.type === 'select') el.onchange = () => { this.change(id, el.value); this.render(); const f = $('#st-' + id, this.el); if (f) f.focus(); };
    }
    $$('[data-test]', main).forEach((b) => (b.onclick = () => { this.game.audio.test(b.dataset.test); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 700); }));
    $$('[data-bind]', main).forEach((b) => (b.onclick = () => this.listen(b.dataset.bind)));
    const kr = $('#st-keyreset', main); if (kr) kr.onclick = () => { this.S.resetKeys(); this.render(); };
    const rl = $('#st-reload', main); if (rl) rl.onclick = () => { this.S.commit(); location.reload(); };
    const lay = $('#st-layout', main); if (lay) lay.onclick = () => this.editLayout();
  }
  change(id, v) {
    const r = this.S.set(id, v);
    this.dirty();
    return r;
  }
  /* key remapping: listen, then resolve conflicts */
  listen(action) {
    const btn = $(`[data-bind="${action}"]`, this.el);
    $$('.kb-conf', this.el).forEach((c) => (c.innerHTML = ''));
    btn.classList.add('listening'); btn.textContent = L.t('ui.pressKey');
    this.game.input.capture = (code) => {
      btn.classList.remove('listening');
      if (code === 'Escape') { this.render(); this.focusBind(action); return; }
      const r = this.S.bind(action, code, 'check');
      if (r.error === 'reserved') { this.render(); $('#kbc-' + action, this.el).innerHTML = `<small class="st-warn">${esc(L.t('ui.reserved', { key: KEY_NAME(code) }))}</small>`; this.focusBind(action); return; }
      if (r.conflict) {
        this.render();
        const box = $('#kbc-' + action, this.el), names = r.conflict.map((o) => L.t('act.' + o, null, ACTION_BY_ID[o].label)).join(', ');
        $(`[data-krow="${action}"]`, this.el).classList.add('clash');
        box.innerHTML = `<small class="st-warn" role="alert">⚠ ${esc(L.t('ui.conflict', { key: KEY_NAME(code), list: names }))}</small><div class="row"><button class="btn-sm" data-res="swap">${esc(L.t('ui.swap'))}</button><button class="btn-sm" data-res="unbind">${esc(L.t('ui.unbindOther'))}</button><button class="btn-sm" data-res="force">${esc(L.t('ui.keepBoth'))}</button><button class="btn-sm" data-res="cancel">${esc(L.t('ui.cancel'))}</button></div>`;
        $$('[data-res]', box).forEach((b) => (b.onclick = () => { if (b.dataset.res !== 'cancel') this.S.bind(action, code, b.dataset.res); this.render(); this.focusBind(action); }));
        $('[data-res]', box).focus();
        this.dirty();
        return;
      }
      this.render(); this.focusBind(action);
    };
  }
  focusBind(a) { const b = $(`[data-bind="${a}"]`, this.el); if (b) b.focus(); }
  editLayout() {
    const T = this.game.touch, back = this.ui.onModalClose;
    this.ui.onModalClose = null;
    this._closing = true; this.ui.closeWindow(true); this._closing = false;
    T.onEditDone = () => { this.open('controls'); this.ui.onModalClose = back; };
    T.startEdit();
  }
  /* keyboard: arrows move between sections / rows */
  _keys(e) {
    if (!this.game.save.settings.keyboardNav) return;
    const t = e.target;
    if (e.key === 'Escape' && !$('#st-dialog', this.el).classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); $('#st-dialog', this.el).classList.add('hidden'); return; }
    if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    if (t.tagName === 'SELECT' || (t.tagName === 'INPUT' && t.type === 'range')) return; // they use the arrows themselves
    const inSide = !!t.closest('#st-side');
    const list = inSide ? $$('#st-side [data-sec]', this.el) : $$('#st-main button, #st-main select, #st-main input', this.el).filter((x) => x.offsetParent);
    const i = list.indexOf(t); if (i < 0) return;
    e.preventDefault();
    const n = list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length];
    if (inSide) { this.sec = n.dataset.sec; this.render(); $(`[data-sec="${this.sec}"]`, this.el).focus(); } else n.focus();
  }
  /* gamepad navigation for any open window (called every frame) */
  padNav(input) {
    const E = input.pad.uiEdges;
    if (!E.size || !this.ui.openWindow) return;
    const root = document.getElementById(this.ui.openWindow); if (!root) return;
    const list = $$('button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex="0"]', root).filter((x) => x.offsetParent && !x.closest('.hidden'));
    if (!list.length) return;
    let i = list.indexOf(document.activeElement);
    const cur = list[i];
    if (E.has('up') || E.has('down')) { i = i < 0 ? 0 : (i + (E.has('down') ? 1 : -1) + list.length) % list.length; list[i].focus(); list[i].scrollIntoView({ block: 'nearest' }); }
    if ((E.has('left') || E.has('right')) && cur) {
      const d = E.has('right') ? 1 : -1;
      if (cur.type === 'range') { const st = +cur.step || 1; cur.value = Math.min(+cur.max, Math.max(+cur.min, +cur.value + d * st)); cur.dispatchEvent(new Event('input', { bubbles: true })); }
      else if (cur.tagName === 'SELECT') { cur.selectedIndex = Math.min(cur.options.length - 1, Math.max(0, cur.selectedIndex + d)); cur.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    if (E.has('ok') && cur) cur.click();
  }
}

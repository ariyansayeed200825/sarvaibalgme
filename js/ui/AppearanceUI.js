/* =========================================================
   AppearanceUI (Part 20): one window to customise the
   survivor — hairstyle, hair colour, eyes, brows, stubble,
   worn clothing per slot, cosmetics and "restore original".
   A live 3D preview (full body or face) shows every change,
   including the facial expressions. Nothing here changes
   stats: clothing stats come only from the real worn items.
   ========================================================= */
class AppearanceUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this.tab = 'hair';
    this.yaw = 0.35;
    this.view = 'body';
    this.exprI = 0;
    this._pm = null;
  }
  get A() { return this.game.appearance; }
  open(tab) {
    if (tab) this.tab = tab;
    this.ui.openWin('panel-look');
    this.render();
    this.game.audio.sfx('open');
  }
  /* the real character model with your current look, rendered off-screen */
  preview() {
    const g = this.game, r = g.iconRenderer, ch = g.character || { id: g.save.profile.character, outfit: g.save.profile.outfit, accessory: g.save.profile.accessory };
    if (!r) return '';
    const look = { ...(this.A.hideGear() ? {} : g.inventory.appearance()), c: g.cos.equip.resolve(), app: this.A.look() };
    if (!this._pm) this._pm = new CharacterModel(r.gl, ch.id, ch.outfit, ch.accessory, look);
    else this._pm.build(ch.id, ch.outfit, ch.accessory, look);
    const m = this._pm, ex = EXPRESSIONS[this.exprI];
    m.expr = ex === 'neutral' ? null : ex; m.talking = ex === 'talking';
    m.play('idle'); for (let i = 0; i < 40; i++) m.update(0.016, 0);
    const face = this.view === 'face', W = 240, Hh = face ? 240 : 320;
    r.canvas.width = W; r.canvas.height = Hh;
    const root = new Node();
    m.root.rot = [0, this.yaw, 0]; m.root.pos = [0, 0, 0];
    root.add(m.root); root.updateWorld();
    Object.assign(r.env, { sunDir: V3.norm([0.4, 0.8, 0.7]), skySun: [0, -1, 0], sunCol: [1.5, 1.45, 1.4], skyAmb: [0.6, 0.65, 0.75], groundAmb: [0.35, 0.3, 0.28], night: 0, fogNear: 1000, fogFar: 2000 });
    r.points = [];
    const hy = 1.62 * (m.def.build || 1);
    r.render(root, face ? { pos: [0, hy + 0.08, 1.05], target: [0, hy + 0.02, 0], fov: 0.55, near: 0.02, far: 50 } : { pos: [0, 1.1, 3.6], target: [0, 0.9, 0], fov: 0.62, near: 0.05, far: 50 }, { noShadow: true });
    root.remove(m.root);
    const out = document.createElement('canvas'); out.width = W; out.height = Hh;
    out.getContext('2d').drawImage(r.canvas, 0, 0);
    return out.toDataURL('image/png');
  }
  _chips(key, opts, cur) {
    return `<div class="look-chips">${opts.map((o) => `<button class="look-chip ${o.id === cur ? 'sel' : ''}" data-lk="${key}" data-lv="${esc(o.id)}">${o.col != null ? `<i style="background:#${o.col.toString(16).padStart(6, '0')}"></i>` : ''}${esc(o.name)}</button>`).join('')}</div>`;
  }
  /* owned cosmetics for one slot (hair styles, dyes, face items): equipping is the Part 14 wardrobe logic */
  _cos(slot) {
    const g = this.game, E = g.cos.equip, own = COSMETICS.filter((C) => C.slot === slot && g.cos.cos.has(C.id));
    const locked = COSMETICS.filter((C) => C.slot === slot && !g.cos.cos.has(C.id)).length;
    if (!own.length && !locked) return '';
    return `<div class="muted small">Cosmetics you own${locked ? ` · ${locked} more in the Store / rewards` : ''}</div>
      <div class="look-chips">${own.map((C) => `<button class="look-chip cos ${E.equipped(C.id) ? 'sel' : ''}" data-ceq="${C.id}">${C.icon} ${esc(C.name)}</button>`).join('') || '<span class="muted small">None yet</span>'}</div>`;
  }
  body() {
    const g = this.game, A = this.A, inv = g.inventory;
    if (this.tab === 'hair') return `<div class="sub-title">HAIRSTYLE</div>${this._chips('hair', A.options('hair'), A.get('hair'))}${this._cos('hair')}
      <div class="sub-title">HAIR COLOUR</div>${this._chips('hairCol', A.options('hairCol'), A.get('hairCol'))}${this._cos('haircolor')}`;
    if (this.tab === 'face') return `<div class="sub-title">EYES</div>${this._chips('eyes', A.options('eyes'), A.get('eyes'))}
      <div class="sub-title">BROWS</div>${this._chips('brows', A.options('brows'), A.get('brows'))}
      <div class="sub-title">FACIAL HAIR</div>${this._chips('facial', A.options('facial'), A.get('facial'))}${this._cos('face')}
      <div class="sub-title">GLASSES</div>${this._cos('glasses')}
      <p class="muted small">Your survivor's face shows how they feel: tired when exhausted, sad when starving or freezing, happy after a level-up or a finished quest, and talking in conversations. Try the expressions under the preview.</p>`;
    if (this.tab === 'clothes') {
      const rows = GEAR_SLOTS.filter((S) => S.id !== 'back').map((S) => {
        const st = inv.gear[S.id], it = st && ITEMS[st.id];
        const cands = inv.bag.slots.map((s, i) => [s, i]).filter(([s]) => s && ItemDB.isWearable(s.id) && ItemDB.slotKind(s.id) === S.accepts);
        const stats = it && it.stats ? Object.entries(it.stats).map(([k, v]) => (STAT_INFO[k] ? `${STAT_INFO[k].name} ${STAT_INFO[k].fmt(v)}` : k)).join(' · ') : '';
        return `<div class="look-slot"><b>${S.icon} ${esc(S.name)}</b><span class="grow">${it ? `${esc(it.name)} <small class="muted">${esc(stats)}${st.dur != null && it.durability ? ` · ${Math.round((st.dur / it.durability) * 100)}%` : ''}</small>` : '<span class="muted">—</span>'}</span>
          ${it ? `<button class="btn-sm btn-ghost" data-un="${S.id}">Take off</button>` : ''}
          ${cands.map(([s, i]) => `<button class="btn-sm" data-wear="${i}" data-slot="${S.id}" title="${esc(ITEMS[s.id].desc)}">Wear ${esc(ITEMS[s.id].name)}</button>`).join('')}</div>`;
      }).join('');
      const terr = Object.entries(TERRAIN_FX).map(([k, T]) => `<li>${esc(T.label)}: ${inv.stat(T.stat) ? '<b class="good">your footwear keeps your pace ✓</b>' : `${Math.round((1 - T.slow) * 100)} % slower without the right boots`}</li>`).join('');
      return `<div class="sub-title">WORN CLOTHING</div><div class="look-slots">${rows}</div>
        <label class="look-toggle"><input type="checkbox" id="look-hide" ${A.hideGear() ? 'checked' : ''}> Hide worn clothing on my character <small class="muted">(appearance only — the clothing keeps protecting you)</small></label>
        <div class="sub-title">WEATHER &amp; TERRAIN</div>
        <div class="muted small">Rain protection ${Math.round(Math.min(0.9, inv.stat('wet')) * 100)} % · Cold protection +${inv.stat('cold')}° · Heat protection −${inv.stat('heat')}°</div>
        <ul class="small look-terrain">${terr}</ul>`;
    }
    const E = g.cos.equip, eq = COS_SLOTS.filter((S) => S.group === 'char' && E.p.eq[S.id]);
    return `<div class="sub-title">COSMETICS WORN</div>
      <div class="look-slots">${eq.map((S) => { const C = COSMETIC_BY_ID[E.p.eq[S.id]]; return `<div class="look-slot"><b>${esc(S.name)}</b><span class="grow">${C ? `${C.icon} ${esc(C.name)}` : ''}</span><button class="btn-sm btn-ghost" data-ceq="${C ? C.id : ''}">Remove</button></div>`; }).join('') || '<p class="muted">No cosmetics worn.</p>'}</div>
      <p class="muted small">Cosmetics are looks only and never give gameplay advantages. Get more in the Store, from quests, events and achievements.</p>
      <button class="btn-sm" id="look-wardrobe">👕 Open wardrobe (inventory)</button>`;
  }
  render() {
    const el = $('#look-body');
    if (!el) return;
    const A = this.A, orig = A.isOriginal(), ex = EXPRESSIONS[this.exprI];
    el.innerHTML = `<div class="look-wrap">
      <div class="look-left">
        <div class="look-preview"><img id="look-img" src="${this.preview()}" alt="Character preview"></div>
        <div class="row center"><button class="btn-sm btn-ghost" data-rot="-1">⟲</button><button class="btn-sm ${this.view === 'body' ? 'sel' : 'btn-ghost'}" data-view="body">Body</button><button class="btn-sm ${this.view === 'face' ? 'sel' : 'btn-ghost'}" data-view="face">Face</button><button class="btn-sm btn-ghost" data-rot="1">⟳</button></div>
        <div class="row center"><button class="btn-sm btn-ghost" id="look-expr">🙂 Expression: ${esc(ex)}</button></div>
        <div class="look-orig ${orig ? 'is' : ''}">${orig ? '✓ Original approved look' : 'Customised look'}</div>
        <button class="btn-sm ${orig ? 'btn-ghost' : 'warn'}" id="look-restore" ${orig ? 'disabled' : ''}>↺ Restore original appearance</button>
      </div>
      <div class="look-right">
        <div class="tabs">${[['hair', 'HAIR'], ['face', 'FACE'], ['clothes', 'CLOTHING'], ['cos', 'COSMETICS']].map(([k, n]) => `<button class="tab ${this.tab === k ? 'active' : ''}" data-lt="${k}">${n}</button>`).join('')}</div>
        <div class="look-tab">${this.body()}</div>
        <p class="muted small">Hair, face and colour choices are free and only change how you look. Other players see your look in shared worlds, and it is saved with your profile.</p>
      </div></div>`;
    const re = () => this.render(), toast = (r) => { if (typeof r === 'string') { this.ui.toast(r, 'info'); return; } if (r && r.error) { this.ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); } else { this.game.audio.sfx('click'); if (r && r.msg) this.ui.toast(r.msg, 'info'); } };
    $$('#look-body [data-lt]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.lt; re(); }));
    $$('#look-body [data-rot]').forEach((b) => (b.onclick = () => { this.yaw += +b.dataset.rot * 0.6; re(); }));
    $$('#look-body [data-view]').forEach((b) => (b.onclick = () => { this.view = b.dataset.view; re(); }));
    $('#look-expr').onclick = () => { this.exprI = (this.exprI + 1) % EXPRESSIONS.length; if (this.view !== 'face') this.view = 'face'; re(); };
    $$('#look-body [data-lk]').forEach((b) => (b.onclick = () => { toast(A.set(b.dataset.lk, b.dataset.lv)); re(); }));
    $$('#look-body [data-ceq]').forEach((b) => (b.onclick = () => { const E = this.game.cos.equip, id = b.dataset.ceq; if (!id) return; toast(E.equipped(id) ? E.unequip(id) : E.equip(id)); this.game.refreshLook(true); re(); }));
    $$('#look-body [data-wear]').forEach((b) => (b.onclick = () => { toast(this.game.inventory.equipGear(+b.dataset.wear, b.dataset.slot)); re(); }));
    $$('#look-body [data-un]').forEach((b) => (b.onclick = () => { toast(this.game.inventory.unequipGear(b.dataset.un)); re(); }));
    const hide = $('#look-hide'); if (hide) hide.onchange = () => { A.setHideGear(hide.checked); re(); };
    const wr = $('#look-wardrobe'); if (wr) wr.onclick = () => { this.ui.closeWindow(true); this.ui.toggleInventory(); };
    $('#look-restore').onclick = () => {
      if (!confirm('Restore the original appearance of your survivor?\n\nHair, colours and face go back to the original design and cosmetic overlays are taken off (they stay in your collection). Worn clothing stays on.')) return;
      const r = A.restoreOriginal();
      this.ui.toast(`Original appearance restored${r.removed.length ? ` — ${r.removed.length} cosmetic${r.removed.length === 1 ? '' : 's'} taken off` : ''}`, 'good');
      re();
    };
  }
}

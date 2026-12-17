/* =========================================================
   StoreUI (Part 14): the Store & Locker screen (lobby stage,
   real 3D character), collection page, daily calendar,
   seasonal events, wallet & reward history, unlock popups
   and the in-game emote wheel.
   Every button calls the managers in CosmeticSystem.js.
   ========================================================= */
class StoreUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game;
    this.tab = 'store'; this.cat = 'featured'; this.sel = null; this.slot = 'all'; this.filter = 'all'; this.compare = false;
    this.sys.ui = this;
    this._bind();
  }
  get sys() { return this.game.cos; }
  get open_() { return this.ui.screen === 'store'; }
  /* ---------------- screen ---------------- */
  open(tab, cat) {
    if (tab) this.tab = tab;
    if (cat) this.cat = cat;
    this.sel = null; this.compare = false; this.manualAnim = false;
    this.render();
  }
  close() {
    const E = this.sys.equip;
    E.previewEq = null;
    this.game.lobbyChar.play('idle');
    this.game.goLobby();
  }
  _bind() {
    const g = this.game;
    $$('#scr-store [data-stab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.stab; this.sel = null; g.audio.sfx('click'); this.render(); }));
    $('#sto-back').onclick = () => this.close();
    $('#sto-zoom').oninput = (e) => (g.characters.zoom = e.target.value / 100);
    // rotate (drag / touch) and zoom (wheel / pinch) the preview
    const st = $('#sto-stage');
    let rot = null, pinch = null;
    st.addEventListener('pointerdown', (e) => { rot = e.clientX; st.setPointerCapture(e.pointerId); });
    st.addEventListener('pointermove', (e) => { if (rot !== null) { g.characters.previewYaw += (e.clientX - rot) * 0.012; rot = e.clientX; } });
    st.addEventListener('pointerup', () => (rot = null));
    st.addEventListener('wheel', (e) => { g.characters.zoom = MathU.clamp(g.characters.zoom + Math.sign(e.deltaY) * -0.08, 0, 1); $('#sto-zoom').value = g.characters.zoom * 100; }, { passive: true });
    st.addEventListener('touchmove', (e) => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) { g.characters.zoom = MathU.clamp(g.characters.zoom + (d - pinch) * 0.004, 0, 1); $('#sto-zoom').value = g.characters.zoom * 100; } pinch = d; } }, { passive: true });
    st.addEventListener('touchend', () => (pinch = null));
    $$('#sto-tools [data-pv]').forEach((b) => (b.onclick = () => this.previewAction(b.dataset.pv)));
    // keyboard / controller: Esc leaves, Q/E switch tabs
    window.addEventListener('keydown', (e) => {
      if (!this.open_ || this.ui.openWindow || e.target.tagName === 'INPUT') return;
      if (e.code === 'Escape') { e.preventDefault(); this.close(); }
      const tabs = ['store', 'locker', 'collection', 'daily', 'season', 'wallet'];
      if (e.code === 'BracketLeft' || e.code === 'BracketRight') { const i = tabs.indexOf(this.tab); this.tab = tabs[(i + (e.code === 'BracketRight' ? 1 : tabs.length - 1)) % tabs.length]; this.sel = null; this.render(); }
    });
  }
  /* manager callbacks */
  changed() {
    clearTimeout(this._ct);
    this._ct = setTimeout(() => {
      if (this.open_) { this.renderTop(); if (!this._noRerender) this.renderPanel(); }
      if (this.ui.screen === 'lobby') this.ui.refreshLobby();
    }, 40);
  }
  refreshModel() { if (['store', 'character', 'lobby'].includes(this.game.state)) this.game.characters.rebuild(); if (this.open_) this.renderTools(); }
  unlocked(C) {
    const R = this.sys.db.rarity(C);
    this.popup(`<span class="ach-badge">${C.icon}</span><div><small style="color:${R.color}">NEW ${R.name.toUpperCase()} COSMETIC</small><b>${esc(C.name)}</b><p>${esc(C.desc)}</p></div>`, () => this.game.goStore('locker'));
    this.game.notify('mission', `${C.icon} Cosmetic unlocked: ${C.name}`);
  }
  earned(n, note) { this.ui.toast(`◆ +${n} gems${note ? ' · ' + note : ''}`, 'good'); }
  rewardToast(label, lines) { this.ui.toast(`🎁 ${label}: ${lines.join(' · ')}`, 'good', true); this.game.audio.sfx('reward'); }
  popup(html, onClick) {
    const wrap = $('#ach-pop') || (() => { const d = document.createElement('div'); d.id = 'ach-pop'; document.body.appendChild(d); return d; })();
    const el = document.createElement('div');
    el.className = 'ach-pop cos-pop'; el.innerHTML = html;
    if (onClick) el.onclick = onClick;
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 4800); setTimeout(() => el.remove(), 5400);
    this.game.audio.sfx('notify');
  }
  /* ---------------- rendering ---------------- */
  render() {
    $$('#scr-store [data-stab]').forEach((b) => b.classList.toggle('active', b.dataset.stab === this.tab));
    $('#scr-store').dataset.tab = this.tab;
    this.renderTop();
    this.renderPanel();
    this.renderTools();
    $('#sto-zoom').value = this.game.characters.zoom * 100;
  }
  renderTop() {
    const c = this.sys.currency, T = this.sys.collections.total();
    $('#sto-cur').innerHTML = `<span class="currency" title="${esc(CURRENCIES.coins.desc)}"><span class="ic coin">◉</span>${c.balance('coins').toLocaleString()}</span><span class="currency" title="${esc(CURRENCIES.gems.desc)}"><span class="ic gem">◆</span>${c.balance('gems').toLocaleString()}</span><span class="tag" title="Collection progress">🏆 ${T.have}/${T.total} · ${Math.round(T.pct * 100)}%</span>${this.sys.daily.available() ? '<span class="tag good">🎁 Daily ready</span>' : ''}`;
  }
  renderTools() {
    const E = this.sys.equip, pv = E.previewEq || {}, eq = this.sys.p.eq;
    const changed = JSON.stringify(pv) !== JSON.stringify(eq);
    $('#sto-tools').classList.toggle('hidden', !['store', 'locker'].includes(this.tab));
    $('#sto-pv-state').textContent = this.compare ? 'Showing: what you wear now' : changed ? 'Showing: preview (not saved)' : 'Showing: what you wear now';
    $('[data-pv="confirm"]').disabled = !changed;
    $('[data-pv="reset"]').disabled = !changed;
    $('[data-pv="compare"]').classList.toggle('sel', this.compare);
  }
  previewAction(a) {
    const E = this.sys.equip, g = this.game;
    g.audio.sfx('click');
    if (a === 'reset') { E.resetPreview(); this.ui.toast('Preview reset', 'info'); }
    else if (a === 'clear') { E.clearPreview(); }
    else if (a === 'confirm') { const r = E.confirmPreview(); this.ui.toast(r.error || r.msg, r.error ? 'warn' : 'good'); }
    else if (a === 'compare') { this.compare = !this.compare; const saved = E.previewEq; if (this.compare) { this._pv = saved; E.previewEq = { ...this.sys.p.eq }; } else { E.previewEq = this._pv || E.previewEq; } this.sys.refreshPreview(); }
    else if (['idle', 'walk', 'run'].includes(a)) { this.manualAnim = false; g.characters.setAnim(a); }
    else if (a === 'spin') g.characters.previewYaw += Math.PI / 2;
    this.renderTools();
    this.renderPanel();
  }
  previewEmote(e) { this.manualAnim = true; this.game.lobbyChar.emote(e); }
  renderPanel() {
    const fn = this['p_' + this.tab];
    $('#sto-main').innerHTML = fn ? fn.call(this) : '';
    const b = this['b_' + this.tab]; if (b) b.call(this, $('#sto-main'));
  }
  card(C) {
    const st = this.sys.store.status(C), R = this.sys.db.rarity(C), pr = this.sys.db.price(C), isNew = this.sys.p.fresh.includes(C.id);
    const tag = st === 'equipped' ? '<em class="good">EQUIPPED</em>' : st === 'owned' ? '<em>OWNED</em>' : pr ? `<em class="${st === 'expensive' ? 'warn' : ''}">${this.sys.db.priceStr(pr)}</em>` : '<em class="muted">🔒 ' + esc(this.sys.db.source(C)) + '</em>';
    return `<button class="sto-card ${this.sel === C.id ? 'sel' : ''} ${st}" data-it="${C.id}" style="--rc:${R.color}" title="${esc(C.name)} — ${esc(R.name)}">${isNew ? '<i class="new">NEW</i>' : ''}<span class="ic">${this.iconHtml(C)}</span><b>${esc(C.name)}</b><small style="color:${R.color}">${R.name}</small>${tag}</button>`;
  }
  /* decorations and skins show a rendered 3D icon (made on demand and cached); wearables use their emoji */
  iconHtml(C) {
    if (C.slot === 'decor') return `<img src="${this.ui.icon(C.v.piece)}" alt="">`;
    if (C.tool) { const key = 'cos_' + C.id; if (!this.ui.icons[key]) { const it = Object.values(ITEMS).find((x) => x.type === 'tool' && x.toolType === C.tool); if (it) { const mk = 'cosicon_' + C.id; if (!Models[mk]) Models[mk] = () => Models.reskin(Models[it.model](), C.v.pal); this.ui.icons[key] = this.ui.renderIcon(key, mk); } } return this.ui.icons[key] ? `<img src="${this.ui.icons[key]}" alt="">` : C.icon; }
    if (C.slot === 'veh_land' || C.slot === 'veh_boat') return `<span class="swatch" style="background:#${C.v.paint.toString(16).padStart(6, '0')}">${C.icon}</span>`;
    if (C.slot === 'paint') return `<span class="swatch" style="background:rgb(${C.v.paint.map((v) => Math.min(255, Math.round(v * 150))).join(',')})">${C.icon}</span>`;
    return C.icon;
  }
  details(C) {
    const S = this.sys, R = S.db.rarity(C), st = S.store.status(C), v = S.cos.value(C), pr = S.db.price(C);
    const slot = COS_SLOT_BY[C.slot] ? COS_SLOT_BY[C.slot].name : { emote: 'Emote', decor: 'Decoration', paint: 'House paint', veh_land: 'Vehicle paint job', veh_boat: 'Boat paint job', base: 'Base outfit', baseacc: 'Classic accessory' }[C.slot];
    const owned = S.cos.has(C.id), tryable = !!COS_SLOT_BY[C.slot] && C.slot.indexOf('skin_') !== 0;
    const season = C.season && SEASONS.find((x) => x.id === C.season);
    const btn = [];
    if (tryable) btn.push(`<button class="btn-sm" data-act="try">${S.equip.previewEq && S.equip.previewEq[C.slot] === C.id ? '✖ TAKE OFF (PREVIEW)' : '👁 TRY ON'}</button>`);
    if (C.slot === 'emote') btn.push('<button class="btn-sm" data-act="emote">▶ PREVIEW EMOTE</button>');
    if (C.slot === 'idle') btn.push('<button class="btn-sm" data-act="idle">▶ PREVIEW</button>');
    if (!owned && pr) btn.push(`<button class="btn-primary" data-act="buy" ${st === 'buy' ? '' : 'disabled'}>BUY · ${S.db.priceStr(pr)}</button>`);
    if (owned && S.equip.canEquip(C)) btn.push(S.equip.equipped(C.id) ? '<button class="btn-sm" data-act="unequip">UNEQUIP</button>' : '<button class="btn-primary" data-act="equip">EQUIP</button>');
    if (owned && C.slot === 'decor') btn.push('<small class="good">Place it in-game: Build mode → 🪴 Decor</small>');
    if (owned && C.slot === 'paint') btn.push('<small class="good">In-game: Build mode → aim at a structure → 🎨 Paint</small>');
    if (owned && /^veh_/.test(C.slot)) btn.push('<small class="good">In-game: open a vehicle → 🎨 Paint job</small>');
    if (owned && C.tool) btn.push('<small class="muted">Shows on the tool in your hand in-game</small>');
    return `<div class="sto-detail" style="--rc:${R.color}"><div class="row"><span class="big-ic">${this.iconHtml(C)}</span><div class="grow"><h3>${esc(C.name)}</h3><small style="color:${R.color}">${R.name}</small> · <small class="muted">${esc(slot || '')} · ${esc(STORE_CATEGORIES.find((k) => k.id === C.cat).name)}</small></div></div>
      <p>${esc(C.desc)}</p>
      <div class="kv"><span>Status</span><b class="${owned ? 'good' : ''}">${st === 'equipped' ? '✔ Equipped' : owned ? '✔ Owned' + (S.p.owned[C.id] ? ' · ' + esc(S.p.owned[C.id].src) : '') : '🔒 Locked'}</b><span>How to get</span><b>${esc(S.db.req(C))}</b>${season ? `<span>Season</span><b>${season.icon} ${esc(season.name)} — ${S.seasons.nextWindow(season)}</b>` : ''}${C.blocks ? `<span>Can't combine with</span><b>${C.blocks.map((b) => COS_SLOT_BY[b].name).join(', ')}</b>` : ''}</div>
      ${!owned && v ? `<div class="pbar"><i style="width:${Math.min(100, (v[0] / v[1]) * 100)}%"></i></div><small>${Math.min(v[0], v[1])} / ${v[1]}</small>` : ''}
      <div class="row wrap sto-actions">${btn.join('')}</div><small class="muted">Cosmetic — changes appearance only, never stats.</small></div>`;
  }
  bindDetails(b) {
    const C = COSMETIC_BY_ID[this.sel];
    if (!C) return;
    const S = this.sys, g = this.game;
    $$('[data-act]', b).forEach((x) => (x.onclick = () => {
      const a = x.dataset.act;
      let r = null;
      if (a === 'try') { S.equip.tryOn(C.id); this.compare = false; }
      else if (a === 'emote') this.previewEmote(C.v.emote);
      else if (a === 'idle') { S.equip.tryOn(C.id); this.manualAnim = false; g.characters.setAnim('idle'); }
      else if (a === 'buy') { if (confirm(`Buy ${C.name} for ${S.db.priceStr(S.db.price(C))}?`)) { r = S.store.buy(C.id); if (r.ok) { g.audio.sfx('reward'); if (COS_SLOT_BY[C.slot] && S.equip.previewEq) S.equip.previewEq[C.slot] = C.id; } } else return; }
      else if (a === 'equip') { r = S.equip.equip(C.id); if (r.ok && S.equip.previewEq && COS_SLOT_BY[C.slot]) S.equip.previewEq = { ...S.p.eq }; }
      else if (a === 'unequip') { r = S.equip.unequip(C.id); if (r.ok && S.equip.previewEq && COS_SLOT_BY[C.slot]) S.equip.previewEq = { ...S.p.eq }; }
      if (r) { this.ui.toast(r.error || r.msg, r.error ? 'warn' : 'good'); if (r.error) g.audio.sfx('error'); }
      this.sys.refreshPreview();
      this.renderTools(); this.renderPanel(); this.renderTop();
    }));
  }
  selectItem(id) {
    this.sel = id;
    const i = this.sys.p.fresh.indexOf(id);
    if (i >= 0) { this.sys.p.fresh.splice(i, 1); this.game.save.saveProfile(); }
    this.game.audio.sfx('click');
    this.renderPanel();
  }
  /* ---- STORE ---- */
  p_store() {
    const items = this.sys.store.items(this.cat);
    const shown = items.filter((C) => this.filter === 'all' || (this.filter === 'owned' ? this.sys.cos.has(C.id) : this.filter === 'buy' ? C.unlock.t === 'store' && !this.sys.cos.has(C.id) : !this.sys.cos.has(C.id)));
    const banner = this.cat === 'featured' ? `<div class="sto-banner"><div><small>FEATURED THIS WEEK</small><h2>Island Style</h2><p>A new selection every week. Everything is bought with coins or gems you earn by playing — no real money, no random boxes.</p></div><span>⭐</span></div>` : '';
    const seasons = this.cat === 'seasonal' ? `<div class="sto-banner season">${SEASONS.map((S) => `<span class="tag ${this.sys.seasons.isActive(S) ? 'good' : ''}">${S.icon} ${esc(S.name)} · ${this.sys.seasons.nextWindow(S)}</span>`).join(' ')}</div>` : '';
    const supplies = this.cat === 'supplies';
    return `<div class="sto-store"><nav class="sto-cats">${STORE_CATEGORIES.map((k) => { const n = k.id === 'featured' || k.id === 'supplies' ? '' : `<small>${this.sys.store.items(k.id).filter((C) => this.sys.cos.has(C.id)).length}/${this.sys.store.items(k.id).length}</small>`; return `<button class="${this.cat === k.id ? 'sel' : ''}" data-cat="${k.id}"><span>${k.icon}</span>${esc(k.name)}${n}</button>`; }).join('')}</nav>
      <div class="sto-list">${banner}${seasons}
        ${supplies ? this.suppliesHtml() : `<div class="chips"><span class="muted small">Show:</span>${[['all', 'All'], ['owned', 'Owned'], ['buy', 'Can buy'], ['locked', 'Locked']].map(([v, l]) => `<button class="chip ${this.filter === v ? 'on' : ''}" data-flt="${v}">${l}</button>`).join('')}</div>
        <div class="sto-grid">${shown.map((C) => this.card(C)).join('') || '<p class="muted">Nothing here with this filter.</p>'}</div>`}</div>
      <aside class="sto-side">${this.sel ? this.details(COSMETIC_BY_ID[this.sel]) : '<div class="sto-detail muted">Select an item to see its details, try it on the 3D preview, buy or equip it.<br><br>Drag the survivor to rotate · scroll or pinch to zoom.</div>'}</aside></div>`;
  }
  suppliesHtml() {
    return `<p class="muted small">Repeatable supply packs from the old shop. They go to your Stash (Lobby → Inventory).</p><div class="sto-grid">${SUPPLY_PACKS.map((P) => `<div class="sto-card"><span class="ic">${Object.keys(P.items).slice(0, 2).map((k) => `<img src="${this.ui.icon(k)}" alt="" style="width:34px">`).join('')}</span><b>${esc(P.name)}</b><small class="muted">${Object.entries(P.items).map(([k, v]) => `${v}× ${esc(ITEMS[k].name)}`).join(', ')}</small><button class="btn-sm" data-pack="${P.id}">${this.sys.db.priceStr(P.price)}</button></div>`).join('')}</div>
      <div class="sub-title" style="margin-top:14px">TRADER · SELL TREASURE FROM YOUR LAST SAVE</div><div class="list">${this.game.lastSaveSellables().map((s) => `<div class="li"><img src="${this.ui.icon(s.id)}" width="32"><div class="grow">${s.qty}× ${esc(ITEMS[s.id].name)}<small>${s.price} coins each</small></div><button class="btn-sm" data-sell="${s.id}">SELL ALL</button></div>`).join('') || '<div class="li muted">Find Old Gold Coins and Sea Shells on the island, then sell them here.</div>'}</div>`;
  }
  b_store(b) {
    $$('[data-cat]', b).forEach((x) => (x.onclick = () => { this.cat = x.dataset.cat; this.sel = null; this.game.audio.sfx('click'); this.renderPanel(); }));
    $$('[data-flt]', b).forEach((x) => (x.onclick = () => { this.filter = x.dataset.flt; this.renderPanel(); }));
    $$('[data-it]', b).forEach((x) => (x.onclick = () => this.selectItem(x.dataset.it)));
    $$('[data-pack]', b).forEach((x) => (x.onclick = () => { const r = this.sys.store.buyPack(x.dataset.pack); this.ui.toast(r.error || r.msg, r.error ? 'warn' : 'good'); this.game.audio.sfx(r.ok ? 'reward' : 'error'); this.renderPanel(); }));
    $$('[data-sell]', b).forEach((x) => (x.onclick = () => { this.ui.toast(this.game.sellFromSave(x.dataset.sell), 'good'); this.game.audio.sfx('reward'); this.renderPanel(); }));
    this.bindDetails(b);
  }
  /* ---- LOCKER (what you own, by slot) ---- */
  p_locker() {
    const S = this.sys, slots = [['all', 'Everything'], ...COS_SLOTS.map((x) => [x.id, x.name]), ['emote', 'Emotes'], ['base', 'Base outfits'], ['decor', 'Decorations'], ['paint', 'House paint'], ['veh', 'Vehicle paint']];
    const owned = S.cos.ownedList().filter((C) => this.slot === 'all' || C.slot === this.slot || (this.slot === 'veh' && /^veh_/.test(C.slot)) || (this.slot === 'base' && (C.slot === 'base' || C.slot === 'baseacc')));
    const wheel = S.emotes.wheel();
    return `<div class="sto-store"><nav class="sto-cats">${slots.map(([id, n]) => { const eq = S.p.eq[id] && COSMETIC_BY_ID[S.p.eq[id]]; return `<button class="${this.slot === id ? 'sel' : ''}" data-slot="${id}">${esc(n)}${eq ? `<small>${eq.icon}</small>` : ''}</button>`; }).join('')}</nav>
      <div class="sto-list"><div class="row between"><div class="sub-title" style="margin:0">YOUR LOCKER · ${S.cos.count()} cosmetics</div><button class="btn-sm" data-unall>UNEQUIP ALL CLOTHING</button></div>
        <div class="sto-wheel">EMOTE WHEEL (${wheel.length}/${EMOTE_WHEEL_SIZE}): ${wheel.map((e) => `<span class="tag">${EMOTES[e].icon} ${esc(EMOTES[e].name)}</span>`).join(' ') || '<span class="muted">empty</span>'} <small class="muted">· in-game key ${esc(KEY_NAME(this.game.save.settings.keys.emote || 'KeyG'))}</small></div>
        <div class="sto-grid">${owned.map((C) => this.card(C)).join('') || '<p class="muted">Nothing owned for this slot yet — see the Store or Collection for how to unlock items.</p>'}</div></div>
      <aside class="sto-side">${this.sel ? this.details(COSMETIC_BY_ID[this.sel]) : '<div class="sto-detail muted">Select an item to equip it, try it on or remove it.</div>'}</aside></div>`;
  }
  b_locker(b) {
    $$('[data-slot]', b).forEach((x) => (x.onclick = () => { this.slot = x.dataset.slot; this.sel = null; this.renderPanel(); }));
    $$('[data-it]', b).forEach((x) => (x.onclick = () => this.selectItem(x.dataset.it)));
    const ua = $('[data-unall]', b); if (ua) ua.onclick = () => { for (const s of COS_SLOTS.filter((x) => x.group === 'char')) delete this.sys.p.eq[s.id]; this.sys.equip.apply(); this.sys.equip.previewEq = {}; this.ui.toast('All cosmetic clothing removed', 'info'); this.renderPanel(); this.renderTools(); };
    this.bindDetails(b);
  }
  /* ---- COLLECTION ---- */
  p_collection() {
    const S = this.sys, list = S.collections.list(), T = S.collections.total();
    const groups = [...new Set(list.map((k) => k.group))];
    const R = (C) => S.db.rarity(C).color;
    return `<div class="sto-col"><div class="row between"><h3>COLLECTION — ${T.have}/${T.total} (${Math.round(T.pct * 100)}%)</h3><div class="chips">${COS_RARITY.map((r) => { const all = COSMETICS.filter((c) => c.rarity === r.id); return `<span class="tag" style="border-color:${r.color}">${r.name} ${all.filter((c) => S.cos.has(c.id)).length}/${all.length}</span>`; }).join('')}</div></div>
      <div class="pbar big"><i style="width:${T.pct * 100}%"></i></div>
      ${groups.map((gname) => `<div class="sub-title">${esc(gname.toUpperCase())}${gname === 'Island Explorer' ? ` · ${Math.round((list.filter((k) => k.group === gname).reduce((a, k) => a + k.have, 0) / Math.max(1, list.filter((k) => k.group === gname).reduce((a, k) => a + k.total, 0))) * 100)}%` : ''}</div>
        <div class="col-grid">${list.filter((k) => k.group === gname).map((k) => `<div class="col-card ${k.complete ? 'done' : ''}"><div class="row between"><b>${k.icon} ${esc(k.name)}</b><span>${k.have}/${k.total} · ${Math.round(k.pct * 100)}%</span></div><div class="pbar"><i style="width:${k.pct * 100}%"></i></div>
          <div class="col-items">${k.items.map((C) => `<span class="ci ${S.cos.has(C.id) ? 'on' : ''}" style="--rc:${R(C)}" title="${esc(C.name)} — ${S.cos.has(C.id) ? 'collected' : esc(S.db.req(C))}" data-jump="${C.id}">${S.cos.has(C.id) ? C.icon : '🔒'}</span>`).join('')}</div>
          <div class="row between"><small class="muted">Reward: ◆ ${k.reward.gems} + badge${S.p.badges.includes(k.id) ? ' 🎖' : ''}</small>${k.claimed ? '<small class="good">✔ Claimed</small>' : `<button class="btn-sm" data-col="${k.id}" ${k.complete ? '' : 'disabled'}>CLAIM</button>`}</div></div>`).join('')}</div>`).join('')}
      <div class="sub-title">STILL TO UNLOCK</div><div class="list">${COSMETICS.filter((C) => !S.cos.has(C.id)).slice(0, 40).map((C) => { const v = S.cos.value(C); return `<div class="li sm" data-jump="${C.id}"><span>${C.icon}</span><span class="grow"><b style="color:${R(C)}">${esc(C.name)}</b><small>${esc(S.db.req(C))}</small></span>${v ? `<small>${Math.min(v[0], v[1])}/${v[1]}</small>` : ''}</div>`; }).join('')}</div></div>`;
  }
  b_collection(b) {
    $$('[data-col]', b).forEach((x) => (x.onclick = () => { const r = this.sys.collections.claim(x.dataset.col); if (r.error) this.ui.toast(r.error, 'warn'); this.renderPanel(); }));
    $$('[data-jump]', b).forEach((x) => (x.onclick = () => { const C = COSMETIC_BY_ID[x.dataset.jump]; this.tab = 'store'; this.cat = C.season ? 'seasonal' : C.cat; this.filter = 'all'; this.sel = C.id; this.render(); }));
  }
  /* ---- DAILY ---- */
  p_daily() {
    const D = this.sys.daily, d = D.d, avail = D.available(), idx = D.index();
    const cell = (r, i) => {
      const parts = [];
      if (r.coins) parts.push(`◉ ${r.coins}`); if (r.gems) parts.push(`◆ ${r.gems}`); if (r.xp) parts.push(`⭐ ${r.xp}`);
      for (const k in r.items || {}) parts.push(`${r.items[k]}× ${ITEMS[k].name}`);
      const C = r.cosmetic && COSMETIC_BY_ID[r.cosmetic];
      const claimed = i < idx || (!avail && i === idx - 1);
      return `<div class="day-cell ${i < idx ? 'claimed' : ''} ${avail && i === idx ? 'today' : ''} ${C ? 'cos' : ''}"><b>DAY ${i + 1}</b>${C ? `<span class="big-ic">${C.icon}</span><small>${esc(C.name)}${this.sys.cos.has(C.id) && i >= idx ? ' (owned → ◆ 40)' : ''}</small>` : ''}<div>${parts.join('<br>')}</div>${claimed ? '<small class="good">✓</small>' : ''}</div>`;
    };
    return `<div class="sto-col"><div class="row between"><h3>DAILY REWARDS</h3><div class="chips"><span class="tag">🔥 Streak ${d.streak} day${d.streak === 1 ? '' : 's'}</span><span class="tag">Best ${d.best || 0}</span><span class="tag">Calendar day ${avail ? idx + 1 : idx || 28}/28</span></div></div>
      <p class="muted small">One reward per day (resets at midnight on your device${this.game.net.online ? '; checked by the server' : ''}). Missing a day never loses calendar progress — you continue where you left off. Consecutive days build a streak with bonus gems on days 3, 7, 14 and 30.</p>
      <div class="cal-grid">${DAILY_CALENDAR.map(cell).join('')}</div>
      <div class="row" style="justify-content:center;margin:14px 0"><button class="btn-primary" id="daily-claim" ${avail ? '' : 'disabled'}>${avail ? `CLAIM DAY ${idx + 1}` : 'COME BACK TOMORROW'}</button></div>
      <div class="sub-title">HISTORY</div><div class="list">${d.history.slice(0, 14).map((h) => `<div class="li sm"><small class="muted">${new Date(h.at).toLocaleDateString()}</small><span class="grow">Day ${h.day} · ${esc(h.lines.join(', '))}</span><small>🔥 ${h.streak}</small></div>`).join('') || '<p class="muted small">No claims yet.</p>'}</div></div>`;
  }
  b_daily(b) {
    const btn = $('#daily-claim', b);
    if (btn) btn.onclick = async () => { btn.disabled = true; const r = await this.sys.daily.claim(); if (r.error) { this.ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); } this.renderPanel(); this.renderTop(); this.ui.refreshLobby(); };
  }
  /* ---- SEASON ---- */
  p_season() {
    const Se = this.sys.seasons, act = Se.active();
    const block = (S) => {
      const I = Se.inst(S), sum = Se.summary(S);
      return `<div class="season" style="--sc:${S.color}"><div class="row between"><h3>${S.icon} ${esc(S.name.toUpperCase())}</h3><span class="tag good">RUNNING · ends ${S.to.replace('-', '/')}</span></div><p class="muted">${esc(S.desc)} Progress counts from when the season started for you.</p>
        <div class="pbar"><i style="width:${(sum.done / sum.total) * 100}%"></i></div><small>${sum.done}/${sum.total} event missions</small>
        <div class="list">${S.missions.map((m) => { const p = Se.progress(S, m), done = !!I.done[m.id], C = m.reward.cosmetic && COSMETIC_BY_ID[m.reward.cosmetic]; return `<div class="li"><span class="grow"><b>${esc(m.label)}</b><small>Reward: ◆ ${m.reward.gems}${C ? ` · ${C.icon} ${esc(C.name)}` : ''}</small><div class="pbar"><i style="width:${(p / m.goal) * 100}%"></i></div></span><small>${p}/${m.goal}</small>${done ? '<small class="good">✔</small>' : `<button class="btn-sm" data-sm="${S.id}:${m.id}" ${p >= m.goal ? '' : 'disabled'}>CLAIM</button>`}</div>`; }).join('')}</div>
        <div class="row between season-final"><span>🏆 Complete the season: ◆ ${S.final.gems} + ${S.final.cosmetics.map((id) => `${COSMETIC_BY_ID[id].icon} ${esc(COSMETIC_BY_ID[id].name)}`).join(', ')}</span>${I.final ? '<small class="good">✔ Claimed</small>' : `<button class="btn-primary" data-sf="${S.id}" ${sum.done === sum.total ? '' : 'disabled'}>CLAIM</button>`}</div></div>`;
    };
    return `<div class="sto-col">${act.map(block).join('') || '<p class="muted">No season is running right now.</p>'}
      <div class="sub-title">ALL SEASONS</div><div class="list">${SEASONS.map((S) => { const items = COSMETICS.filter((c) => c.season === S.id); return `<div class="li"><span>${S.icon}</span><span class="grow"><b>${esc(S.name)}</b><small>${S.from.replace('-', '/')} – ${S.to.replace('-', '/')} · ${items.filter((c) => this.sys.cos.has(c.id)).length}/${items.length} collected</small></span><small class="${Se.isActive(S) ? 'good' : 'muted'}">${Se.nextWindow(S)}</small></div>`; }).join('')}</div>
      <p class="muted small">Seasons repeat every year. Seasonal items are only earned through their event missions — never sold, never random.</p></div>`;
  }
  b_season(b) {
    $$('[data-sm]', b).forEach((x) => (x.onclick = () => { const [s, m] = x.dataset.sm.split(':'); const r = this.sys.seasons.claimMission(s, m); if (r.error) this.ui.toast(r.error, 'warn'); this.renderPanel(); this.renderTop(); }));
    $$('[data-sf]', b).forEach((x) => (x.onclick = () => { const r = this.sys.seasons.claimFinal(x.dataset.sf); if (r.error) this.ui.toast(r.error, 'warn'); this.renderPanel(); this.renderTop(); }));
  }
  /* ---- WALLET ---- */
  p_wallet() {
    const S = this.sys, c = S.currency, f = this.txFilter || '';
    const G = GEM_SOURCES;
    return `<div class="sto-col"><div class="grid2"><div>${Object.values(CURRENCIES).map((C) => `<div class="wallet-cur"><span class="ic ${C.id === 'gems' ? 'gem' : 'coin'}">${C.icon}</span><div><b>${c.balance(C.id).toLocaleString()} ${esc(C.name)}</b><small>${esc(C.desc)}</small><small class="muted">ID: ${C.id}</small></div></div>`).join('')}
        <div class="sub-title">HOW TO EARN GEMS</div><div class="kv small"><span>Each survival day</span><b>◆ ${G.day}</b><span>Day 10 / 25 / 50 / 75 / 100</span><b>◆ ${Object.values(G.dayMilestones).join(' / ')}</b><span>Story chapter (first time)</span><b>◆ ${G.chapter}</b><span>New island / fully explored</span><b>◆ ${G.island} / ${G.islandComplete}</b><span>Hidden location</span><b>◆ ${G.secret}</b><span>Level up</span><b>◆ ${G.levelUp}</b><span>Daily mission · group mission</span><b>◆ ${G.dailyMission} · ${G.groupMission}</b><span>World event · NPC quest</span><b>◆ ${G.event} · ${G.npcQuest}</b><span>NPC friendship level</span><b>◆ ${G.npcLevel}</b><span>Every ${G.buildEvery} structures · ${G.upgradeEvery} upgrades</span><b>◆ ${G.buildGems} · ${G.upgradeGems}</b><span>Achievements, collections, seasons, daily calendar</span><b>shown on each</b></div>
        <p class="muted small">Repeatable sources have daily limits; one-time rewards can never pay twice.</p></div>
      <div><div class="row between"><div class="sub-title" style="margin:0">TRANSACTIONS</div><div class="chips">${[['', 'All'], ['coins', '◉'], ['gems', '◆']].map(([v, l]) => `<button class="chip ${f === v ? 'on' : ''}" data-tf="${v}">${l}</button>`).join('')}</div></div>
        <div class="list scroll-list tx">${c.history(f).slice(0, 120).map((t) => `<div class="li sm"><small class="muted">${new Date(t.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small><span class="grow">${esc(t.note || t.src)}<small>${esc(t.src)} · balance ${t.bal}</small></span><b class="${t.n > 0 ? 'good' : 'warn'}">${t.n > 0 ? '+' : ''}${t.n} ${CURRENCIES[t.c].icon}</b></div>`).join('') || '<p class="muted small">No transactions yet.</p>'}</div>
        <div class="sub-title">REWARD & UNLOCK HISTORY</div><div class="list scroll-list">${S.p.history.slice(0, 60).map((h) => `<div class="li sm"><small class="muted">${new Date(h.at).toLocaleDateString()}</small><span class="grow">${esc(h.text)}</span></div>`).join('') || '<p class="muted small">Nothing yet.</p>'}</div></div></div></div>`;
  }
  b_wallet(b) { $$('[data-tf]', b).forEach((x) => (x.onclick = () => { this.txFilter = x.dataset.tf; this.renderPanel(); })); }
  /* ---------------- emote wheel (game + lobby) ---------------- */
  openWheel() {
    const S = this.sys, wheel = S.emotes.wheel();
    const el = $('#emote-wheel');
    el.innerHTML = wheel.map((e, i) => { const a = (i / Math.max(1, wheel.length)) * Math.PI * 2 - Math.PI / 2; return `<button class="ew" data-ew="${e}" style="left:calc(50% + ${Math.cos(a) * 130}px);top:calc(50% + ${Math.sin(a) * 130}px)"><span>${EMOTES[e].icon}</span><small>${i + 1} · ${esc(EMOTES[e].name)}</small></button>`; }).join('') + `<div class="ew-center">EMOTES<small>${wheel.length ? 'pick one · Esc to close' : 'Your wheel is empty — add emotes in the Locker'}</small></div>`;
    $$('[data-ew]', el).forEach((b) => (b.onclick = () => this.playEmote(b.dataset.ew)));
    this.ui.openWin('panel-emotes');
  }
  wheelPick(i) { const e = this.sys.emotes.wheel()[i]; if (e) this.playEmote(e); }
  playEmote(e) {
    const g = this.game;
    this.ui.closeWindow(true);
    const r = this.sys.emotes.play(e);
    if (r.error) { this.ui.toast(r.error, 'warn'); g.audio.sfx('error'); }
    if (g.state === 'game') g.requestPointer();
  }
}

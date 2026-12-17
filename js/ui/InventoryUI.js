/* =========================================================
   InventoryUI (Part 8): equipment panel with a live character
   preview, item detail/inspection with only supported actions,
   filters (category, search, rarity), sort modes, stack split
   by amount, quick transfer, weight bar, wardrobe & outfits,
   quest pouch, item collection, loot window and rare-find
   banner. Owned by UIManager as ui.inv (ui.loot = loot API).
   ========================================================= */
class InventoryUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game;
    this.search = ''; this.rarity = ''; this.portrait = null; this.portraitDirty = true; this.portraitYaw = 0.4;
    this.splitOpen = false;
    this.loot = null;
    this._bind();
  }
  get inv() { return this.game.inventory; }
  _bind() {
    const ui = this.ui;
    $('#inv-rarity').innerHTML += RARITIES.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
    $('#inv-search').oninput = (e) => { this.search = e.target.value.trim().toLowerCase(); ui.renderInventory(); };
    $('#inv-search').onkeydown = (e) => e.stopPropagation();
    $('#inv-rarity').onchange = (e) => { this.rarity = e.target.value; ui.renderInventory(); };
    $('#inv-sortmode').onchange = (e) => { this.inv.sortMode = e.target.value; };
    $('#st-expand').onclick = () => this.expandStorage();
  }
  /* does a stack pass the current search / rarity filters */
  matches(s) {
    if (!s) return true;
    const it = ITEMS[s.id];
    if (this.search && !it.name.toLowerCase().includes(this.search) && !it.desc.toLowerCase().includes(this.search)) return false;
    if (this.rarity && it.rarity !== this.rarity) return false;
    return true;
  }
  rarityTag(id) { const R = ItemDB.rarity(id); return `<span class="tag rar" style="color:${R.color};border-color:${R.color}">${R.name}</span>`; }

  /* ------------------------------------------------ equipment panel */
  renderEquip() {
    const inv = this.inv, el = $('#equip-panel');
    const slot = (key, label, icon, st, extra = '') => {
      const it = st && ITEMS[st.id];
      const c = st && ItemDB.condition(st);
      const worn = c && c.f <= 0 && !it.liquid;
      return `<div class="eslot ${st ? 'r-' + it.rarity : ''} ${worn ? 'worn' : ''} ${this.ui.selSlot && this.ui.selSlot.c === 'gear' && this.ui.selSlot.i === key ? 'sel' : ''}" data-eq="${key}" title="${esc(label)}${st ? ': ' + esc(it.name) : ''}">${st ? `<img src="${this.ui.icon(st.id)}" alt="">${c ? `<i class="dur" style="width:${Math.max(4, c.f * 100)}%;background:${c.f > 0.5 ? '#6be27a' : c.f > 0.2 ? '#ffb347' : '#ff5b5b'}"></i>` : ''}` : `<span>${icon}</span>`}<small>${esc(label)}</small>${extra}</div>`;
    };
    const S = inv.stats(), w = inv.weight(), cap = inv.capacity(), LE = inv.loadEffects();
    if (this.portraitDirty || !this.portrait) this.renderPortrait();
    el.innerHTML = `<div class="paperdoll">
        <div class="pd-col">${slot('head', 'Head', '🧢', inv.gear.head)}${slot('body', 'Body', '👕', inv.gear.body)}${slot('hands', 'Hands', '🧤', inv.gear.hands)}${slot('legs', 'Legs', '👖', inv.gear.legs)}${slot('feet', 'Feet', '🥾', inv.gear.feet)}</div>
        <div class="pd-mid"><img id="pd-portrait" src="${this.portrait || ''}" alt="Character preview" title="Drag to rotate"><div class="row" style="justify-content:center;gap:4px"><button class="btn-ghost btn-sm" data-rot="-1">⟲</button><button class="btn-ghost btn-sm" data-rot="1">⟳</button></div></div>
        <div class="pd-col">${slot('tool', 'Tool', '✋', inv.equippedTool)}${slot('back', 'Backpack', '🎒', inv.back)}${slot('acc1', 'Accessory', '📿', inv.gear.acc1)}${slot('acc2', 'Accessory', '📿', inv.gear.acc2)}</div>
      </div>
      <div class="gear-stats">${Object.keys(S).length ? Object.entries(S).map(([k, v]) => `<span title="${STAT_INFO[k].name}">${STAT_INFO[k].name}: <b>${STAT_INFO[k].fmt(Math.round(v * 100) / 100)}</b></span>`).join('') : '<span class="muted">Wear clothing for bonuses</span>'}</div>
      <div class="muted small">Bag ${inv.bag.used()}/${inv.bag.size} slots · ${w} / ${cap} kg${LE.label ? ` · <span class="warn">${LE.label}</span>` : ''}</div>`;
    $$('#equip-panel [data-eq]').forEach((d) => {
      d.onclick = () => { this.ui.selSlot = { c: 'gear', i: d.dataset.eq }; this.game.audio.sfx('click'); this.ui.renderInventory(); };
      d.ondblclick = () => this.unequipSlot(d.dataset.eq);
      d.onmouseenter = (e) => this.ui._tip(e, this.gearStack(d.dataset.eq));
      d.onmouseleave = () => this.ui._tip(null);
    });
    $$('#equip-panel [data-rot]').forEach((b) => (b.onclick = () => { this.portraitYaw += +b.dataset.rot * 0.8; this.renderPortrait(); $('#pd-portrait').src = this.portrait; }));
  }
  gearStack(k) { const inv = this.inv; return k === 'tool' ? inv.equippedTool : k === 'back' ? inv.back : inv.gear[k]; }
  unequipSlot(k) {
    const inv = this.inv;
    let r;
    if (k === 'tool') r = inv.unequip();
    else if (k === 'back') r = inv.unequipBack();
    else r = inv.unequipGear(k);
    if (r && r.error) { this.ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); }
    else if (r) this.ui.toast(typeof r === 'string' ? r : r.msg, 'info');
    this.ui.selSlot = null;
    this.ui.renderInventory();
  }
  /* drop a dragged bag stack onto an equipment slot (validated) */
  dropOnSlot(k, i) {
    const inv = this.inv, st = inv.bag.slots[i];
    if (!st) return;
    const it = ITEMS[st.id];
    let r;
    if (k === 'tool') r = it.type === 'tool' ? inv.equip(i) : { error: `${it.name} is not a tool` };
    else if (k === 'back') r = it.slot === 'back' ? inv.equipBack(i) : { error: `${it.name} is not a backpack` };
    else r = inv.equipGear(i, k);
    if (r && r.error) { this.ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); }
    else if (r) this.ui.toast(typeof r === 'string' ? r : r.msg, 'info');
  }
  /* live character preview: the real character model with the worn clothing, rendered off-screen */
  renderPortrait() {
    const g = this.game, r = g.iconRenderer, ch = g.character;
    if (!ch || !r) return;
    this.portraitDirty = false;
    const look = { ...(g.appearance.hideGear() ? {} : this.inv.appearance()), c: g.cos.equip.resolve(), app: g.appearance.look() }; // Part 14: cosmetics show on the portrait · Part 20: own look
    if (!this._pm) this._pm = new CharacterModel(r.gl, ch.id, ch.outfit, ch.accessory, look);
    else this._pm.build(ch.id, ch.outfit, ch.accessory, look);
    const m = this._pm;
    m.play('idle'); m.update(0.016, 0);
    const W = 180, Hh = 240;
    r.canvas.width = W; r.canvas.height = Hh;
    const root = new Node();
    m.root.rot = [0, this.portraitYaw, 0]; m.root.pos = [0, 0, 0];
    root.add(m.root);
    root.updateWorld();
    Object.assign(r.env, { sunDir: V3.norm([0.4, 0.8, 0.7]), skySun: [0, -1, 0], sunCol: [1.5, 1.45, 1.4], skyAmb: [0.6, 0.65, 0.75], groundAmb: [0.35, 0.3, 0.28], night: 0, fogNear: 1000, fogFar: 2000, zenith: [0.08, 0.14, 0.2], horizon: [0.08, 0.14, 0.2], fogCol: [0.08, 0.14, 0.2] });
    r.points = [];
    r.render(root, { pos: [0, 1.15, 3.3], target: [0, 0.95, 0], fov: 0.62, near: 0.05, far: 50 }, { noShadow: true });
    root.remove(m.root);
    const out = document.createElement('canvas'); out.width = W; out.height = Hh;
    const ctx = out.getContext('2d'); ctx.drawImage(r.canvas, 0, 0);
    const img = ctx.getImageData(0, 0, W, Hh), d = img.data, br = d[0], bg = d[1], bb = d[2];
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - br) < 6 && Math.abs(d[i + 1] - bg) < 6 && Math.abs(d[i + 2] - bb) < 6) d[i + 3] = 0;
    ctx.putImageData(img, 0, 0);
    this.portrait = out.toDataURL('image/png');
  }

  /* ------------------------------------------------ item detail / inspection */
  renderInfo(box) {
    const ui = this.ui, inv = this.inv, sel = ui.selSlot;
    let s = null, c = null, where = null;
    if (sel && sel.c === 'gear') { s = this.gearStack(sel.i); where = 'gear'; }
    else if (sel && sel.c === 'quest') { s = inv.quest.slots[sel.i]; c = inv.quest; where = 'quest'; }
    else if (sel) { c = ui._container(sel.c); s = c ? c.slots[sel.i] : null; where = sel.c === 'bag' ? 'bag' : 'storage'; }
    if (!s) { box.innerHTML = `<div class="ii-empty"><p class="muted">Select an item to inspect it.</p><p class="muted small">Double-click to use, equip or wear · Drag onto an equipment slot to wear · Shift-click to quick-transfer · Right-click to split</p></div>`; return; }
    const it = ITEMS[s.id], R = ItemDB.rarity(s.id), cond = ItemDB.condition(s);
    const isTool = inv.equippedTool === s;
    const acts = [], btn = (id, label, cls = '') => acts.push(`<button class="btn-sm ${cls}" id="${id}">${label}</button>`);
    const inBag = where === 'bag', gear = where === 'gear';
    // only actions this item really supports
    if (inBag && (it.eat || it.drink || it.heal)) btn('ii-use', it.drink ? 'DRINK' : it.eat ? 'EAT' : 'USE');
    if (inBag && it.learns) btn('ii-use', 'STUDY');
    if (where === 'quest' && it.useAt) btn('ii-story', 'USE HERE');
    if (inBag && it.type === 'tool') btn('ii-eq', isTool ? 'UNEQUIP' : 'EQUIP');
    if (inBag && (it.type === 'clothing' || it.type === 'accessory')) btn('ii-wear', 'WEAR');
    if (inBag && it.slot === 'back') btn('ii-wear', 'WEAR');
    if (gear) btn('ii-off', sel.i === 'tool' ? 'UNEQUIP' : 'TAKE OFF');
    if (inBag && it.type === 'building') btn('ii-build', 'PLACE (BUILD MENU)');
    if ((inBag || gear) && ItemDB.repairable(s.id) && s.dur < it.durability) {
      if (inv.count('repair_kit')) btn('ii-rkit', `REPAIR (KIT ×${inv.count('repair_kit')})`);
      btn('ii-rbench', 'REPAIR AT WORKBENCH');
    }
    const up = RECIPES.find((r) => r.upgrade === s.id);
    if ((inBag || gear) && up) btn('ii-up', `UPGRADE → ${ITEMS[up.out].name.toUpperCase()}`);
    if (inBag && this.ui.selSlot.i >= 6) btn('ii-hot', 'TO HOTBAR');
    if (inBag && ui.storage && ItemDB.canStore(s.id)) btn('ii-store', 'TRANSFER TO STORAGE');
    if (where === 'storage') btn('ii-take', 'TRANSFER TO BAG');
    if ((inBag || (where === 'storage' && !c.remote)) && s.qty > 1) btn('ii-split', 'SPLIT…');
    if ((inBag || (where === 'storage' && !c.remote)) && ItemDB.canDrop(s.id)) {
      btn('ii-drop', s.qty > 1 ? 'DROP 1' : 'DROP');
      if (s.qty > 1) btn('ii-dropall', 'DROP ALL');
      btn('ii-del', 'DISCARD', 'danger');
    }
    const usage = ItemDB.usage(s.id), req = ItemDB.requirements(s.id, this.game), used = ItemDB.usedIn(s.id);
    const repairCost = (inBag || gear) && ItemDB.repairable(s.id) && s.dur < it.durability ? inv.repairCost(s) : null;
    box.innerHTML = `<div class="card ii-card" style="--rc:${R.color}">
        <div class="ii-icon r-${it.rarity}"><img src="${ui.icon(s.id)}" alt=""></div>
        <h3 style="color:${R.color}">${esc(it.name)}</h3>
        <div class="row wrap">${this.rarityTag(s.id)}<span class="tag">${esc(ItemDB.category(s.id).name)}</span>${isTool ? '<span class="tag good">IN HAND</span>' : ''}${gear ? '<span class="tag good">WORN</span>' : ''}${it.quest ? '<span class="tag warn">QUEST ITEM</span>' : ''}</div>
        <p>${esc(it.desc)}</p>
        <div class="ii-grid">
          <span>Quantity</span><b>${s.qty}${it.stack > 1 ? ` / ${it.stack} per stack` : ''}</b>
          <span>Weight</span><b>${it.weight} kg${s.qty > 1 ? ` (${Math.round(it.weight * s.qty * 10) / 10} kg)` : ''}</b>
          ${cond ? `<span>Condition</span><b>${cond.label}</b>` : ''}
          ${it.value ? `<span>Value</span><b>${it.value} ◉</b>` : ''}
        </div>
        ${cond ? `<div class="pbar"><div style="width:${cond.f * 100}%;background:${cond.f > 0.5 ? 'var(--green)' : cond.f > 0.2 ? 'var(--orange)' : 'var(--red)'}"></div></div>` : ''}
        ${usage.length ? `<div class="ii-sec">USAGE</div>${usage.map((u) => `<div class="small">• ${esc(u)}</div>`).join('')}` : ''}
        ${req.length ? `<div class="ii-sec">REQUIREMENTS</div>${req.map((u) => `<div class="small">${esc(u)}</div>`).join('')}` : ''}
        ${up ? `<div class="small muted">Upgrade (workbench): ${Object.entries(up.cost).map(([k, n]) => `${n} ${esc(ITEMS[k].name)}`).join(', ')}${this.game.crafting.unlocked(up) ? '' : ' · 🔒 ' + esc(this.game.crafting.lockText(up))}</div>` : ''}
        ${repairCost ? `<div class="small muted">Workbench repair: ${Object.entries(repairCost).map(([k, n]) => `${n} ${esc(ITEMS[k].name)}`).join(', ')}</div>` : ''}
        ${used.length ? `<div class="ii-sec">USED IN</div><div class="small muted">${used.slice(0, 6).map(esc).join(', ')}${used.length > 6 ? ` +${used.length - 6} more` : ''}</div>` : ''}
        ${this.splitOpen && s.qty > 1 ? `<div class="row" style="margin-top:8px"><input type="range" id="ii-splitn" min="1" max="${s.qty - 1}" value="${Math.floor(s.qty / 2)}"><b id="ii-splitv">${Math.floor(s.qty / 2)}</b><button class="btn-sm" id="ii-splitok">SPLIT</button></div>` : ''}
      </div>
      <div class="ii-acts">${acts.join('')}</div>`;
    const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f; };
    const idx = sel.i, toast = (r) => { if (r && r.error) { ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); } else if (r) ui.toast(typeof r === 'string' ? r : r.msg, r.ok ? 'good' : 'info'); };
    on('ii-use', () => ui.useSlot(idx));
    on('ii-story', () => { toast(this.game.story.useStoryItem(s.id)); ui.renderInventory(); });
    on('ii-eq', () => { toast(isTool ? inv.unequip() : inv.equip(idx)); ui.selSlot = null; });
    on('ii-wear', () => { toast(it.slot === 'back' ? inv.equipBack(idx) : inv.equipGear(idx)); ui.selSlot = null; ui.renderInventory(); });
    on('ii-off', () => this.unequipSlot(sel.i));
    on('ii-build', () => { ui.closeWindow(true); this.game.enterBuildMode(it.places); });
    on('ii-rkit', () => { toast(inv.repair(s, 'kit')); ui.renderInventory(); });
    on('ii-rbench', () => { toast(inv.repair(s, 'bench')); ui.renderInventory(); });
    on('ii-up', () => { ui.selRecipe = up.id; ui.invTab = 'craft'; ui.renderInventory(); });
    on('ii-hot', () => { let t = inv.bag.slots.slice(0, 6).indexOf(null); if (t < 0) t = inv.selected; inv.move(inv.bag, idx, inv.bag, t); ui.selSlot = { c: 'bag', i: t }; });
    on('ii-store', () => ui._transfer(inv.bag, ui.storage, idx));
    on('ii-take', () => ui._transfer(ui.storage, inv.bag, idx));
    on('ii-split', () => { this.splitOpen = !this.splitOpen; this.renderInfo(box); });
    const sn = $('#ii-splitn'); if (sn) sn.oninput = () => ($('#ii-splitv').textContent = sn.value);
    on('ii-splitok', () => { if (inv.split(c, idx, +$('#ii-splitn').value)) { this.splitOpen = false; ui.toast(`Split ${$('#ii-splitn').value} off`, 'info'); } });
    on('ii-drop', () => { this.game.dropItem(c, idx, 1); ui.toast(`Dropped ${it.name}`, 'info'); });
    on('ii-dropall', () => { this.game.dropItem(c, idx); ui.toast(`Dropped ${s.qty}× ${it.name}`, 'info'); ui.selSlot = null; });
    on('ii-del', () => { if (confirm(`Discard ${s.qty}× ${it.name}? It will be destroyed.`)) { inv.take(c, idx); ui.selSlot = null; } });
  }

  /* ------------------------------------------------ alternate tabs: wardrobe, quest pouch, collection */
  renderAlt(tab) {
    const el = $('#inv-alt'), inv = this.inv, g = this.game;
    if (tab === 'wardrobe') {
      const clothes = inv.bag.slots.map((s, i) => [s, i]).filter(([s]) => s && ItemDB.isWearable(s.id));
      const C = g.characters, ch = g.character, def = CHARACTERS.find((x) => x.id === ch.id);
      el.innerHTML = `<button class="btn-sm" id="inv-look" style="width:100%;margin-bottom:8px">🪞 Appearance &amp; customization</button><div class="sub-title">CLOTHING IN YOUR BAG</div>
        <div class="ward-grid">${clothes.map(([s, i]) => `<button class="ward ${'r-' + ITEMS[s.id].rarity}" data-wi="${i}" title="${esc(ITEMS[s.id].name)}"><img src="${this.ui.icon(s.id)}"><small>${esc(ITEMS[s.id].name)}</small><em>${esc((GEAR_SLOTS.find((x) => x.accepts === ITEMS[s.id].slot) || { name: 'Backpack' }).name)}</em></button>`).join('') || '<p class="muted">No clothing in your bag. Craft clothes (Crafting → Clothing) or find them in loot.</p>'}</div>
        <div class="sub-title" style="margin-top:12px">SAVED OUTFITS</div>
        <div class="outfits">${inv.outfits.map((o, k) => `<div class="outfit"><b>${o ? esc(o.name) : `Empty slot ${k + 1}`}</b><small class="muted">${o ? Object.values(o.gear).map((id) => esc(ITEMS[id].name)).join(', ') || 'Nothing worn' : ''}</small><div class="row"><button class="btn-sm" data-os="${k}">SAVE CURRENT</button><button class="btn-sm" data-oa="${k}" ${o ? '' : 'disabled'}>PUT ON</button></div></div>`).join('')}</div>
        <div class="sub-title" style="margin-top:12px">BASE OUTFIT (${esc(def.name)})</div>
        <div class="row wrap">${def.outfits.map((o, k) => `<button class="btn-sm ${ch.outfit === k ? 'sel' : 'btn-ghost'}" data-bo="${k}" ${C.outfitOwned(ch.id, k) ? '' : 'disabled'}>${C.outfitOwned(ch.id, k) ? '' : '🔒 '}${esc(o.name)}</button>`).join('')}</div>
        <p class="muted small">Worn clothing replaces those parts of the base outfit. Shop outfits unlock in the lobby Shop.</p>
        ${this.cosmeticsHtml()}`;
      $('#inv-look').onclick = () => this.ui.look.open('clothes'); // Part 20
      $$('#inv-alt [data-wi]').forEach((b) => (b.onclick = () => { const it = ITEMS[inv.bag.slots[+b.dataset.wi].id]; const r = it.slot === 'back' ? inv.equipBack(+b.dataset.wi) : inv.equipGear(+b.dataset.wi); this.ui.toast(typeof r === 'string' ? r : r.error || r.msg, r && r.error ? 'warn' : 'info'); this.ui.renderInventory(); }));
      $$('#inv-alt [data-os]').forEach((b) => (b.onclick = () => { const r = inv.saveOutfit(+b.dataset.os, prompt('Outfit name?', inv.outfits[+b.dataset.os] ? inv.outfits[+b.dataset.os].name : `Outfit ${+b.dataset.os + 1}`) || undefined); this.ui.toast(r.msg, 'good'); this.ui.renderInventory(); }));
      $$('#inv-alt [data-oa]').forEach((b) => (b.onclick = () => { const r = inv.applyOutfit(+b.dataset.oa); this.ui.toast(r.error || r.msg, r.error ? 'warn' : 'good'); this.ui.renderInventory(); }));
      $$('#inv-alt [data-bo]').forEach((b) => (b.onclick = () => { ch.outfit = +b.dataset.bo; g.refreshLook(true); this.portraitDirty = true; this.game.audio.sfx('click'); this.ui.renderInventory(); }));
      $$('#inv-alt [data-ceq]').forEach((b) => (b.onclick = () => { const E = g.cos.equip, id = b.dataset.ceq; const r = E.equipped(id) ? E.unequip(id) : E.equip(id); this.ui.toast(r.error || r.msg, r.error ? 'warn' : 'info'); this.portraitDirty = true; this.ui.renderInventory(); }));
      $$('#inv-alt [data-cslot]').forEach((b) => (b.onchange = () => { this.cosSlot = b.value; this.ui.renderInventory(); }));
    } else if (tab === 'quest') {
      const q = inv.quest.slots.map((s, i) => [s, i]).filter(([s]) => s);
      el.innerHTML = `<div class="sub-title">QUEST POUCH (${q.length}/${inv.quest.size})</div>
        <p class="muted small">Quest items do not take bag space or weight, cannot be dropped, stored, traded or sold, and are removed only when their quest uses them or is abandoned.</p>
        <div class="inv-grid">${q.map(([s, i]) => `<div class="slot r-${ITEMS[s.id].rarity} ${this.ui.selSlot && this.ui.selSlot.c === 'quest' && this.ui.selSlot.i === i ? 'sel' : ''}" data-qi="${i}"><img src="${this.ui.icon(s.id)}"><span class="q">${s.qty > 1 ? s.qty : ''}</span></div>`).join('') || '<p class="muted">No quest items.</p>'}</div>
        ${q.map(([s]) => { const Q = QUESTS.find((x) => x.id === ITEMS[s.id].quest); return `<div class="li"><img class="fi" src="${this.ui.icon(s.id)}"><div class="grow"><b>${esc(ITEMS[s.id].name)}</b><small>${Q ? `For “${esc(Q.name)}” — ${esc(g.quests.status(Q.id))}` : ''}</small></div></div>`; }).join('')}`;
      $$('#inv-alt [data-qi]').forEach((d) => (d.onclick = () => { this.ui.selSlot = { c: 'quest', i: +d.dataset.qi }; this.ui.renderInventory(); }));
    } else if (tab === 'codex') {
      const seen = inv.seen, all = ItemDB.all();
      const by = RARITIES.map((R) => ({ R, items: all.filter((it) => it.rarity === R.id) }));
      el.innerHTML = `<div class="row between"><div class="sub-title" style="margin:0">ITEM COLLECTION — ${all.filter((it) => seen.has(it.id)).length}/${all.length} discovered</div><span class="muted small">Rare finds: ${g.progress.get('rare_found') || 0}</span></div>
        ${by.map(({ R, items }) => `<div class="ii-sec" style="color:${R.color}">${R.name.toUpperCase()} · ${items.filter((it) => seen.has(it.id)).length}/${items.length}</div>
          <div class="codex">${items.map((it) => `<div class="cx ${seen.has(it.id) ? '' : 'unk'}" title="${seen.has(it.id) ? esc(it.name) : 'Undiscovered'}" style="border-color:${R.color}">${seen.has(it.id) ? `<img src="${this.ui.icon(it.id)}">` : '?'}</div>`).join('')}</div>`).join('')}
        <p class="muted small">Finding 3 rare-or-better items unlocks the Large Backpack recipe (Collector milestone).</p>`;
    }
  }

  /* Part 14: owned cosmetics — kept apart from the backpack (never consumed, dropped or traded), equip / unequip live */
  cosmeticsHtml() {
    const g = this.game, S = g.cos, slots = [...COS_SLOTS.map((x) => [x.id, x.name]), ['emote', 'Emote wheel']];
    const slot = this.cosSlot || 'all';
    const list = S.cos.ownedList().filter((C) => (COS_SLOT_BY[C.slot] || C.slot === 'emote') && (slot === 'all' || C.slot === slot));
    return `<div class="sub-title" style="margin-top:12px">COSMETICS · ${S.cos.count()}/${COSMETICS.length} owned</div>
      <div class="row wrap"><select data-cslot>${[['all', 'All wearable cosmetics'], ...slots].map(([v, l]) => `<option value="${v}" ${v === slot ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><span class="muted small">Appearance only — no effect on stats. More in the lobby Store.</span></div>
      <div class="cos-grid">${list.map((C) => { const on = S.equip.equipped(C.id), R = S.db.rarity(C); return `<button class="cos-cell ${on ? 'on' : ''}" data-ceq="${C.id}" style="--rc:${R.color}" title="${esc(C.name)} — ${esc(C.desc)}"><span class="ic">${C.icon}</span><small>${esc(C.name)}</small><em>${on ? 'EQUIPPED' : esc((COS_SLOT_BY[C.slot] || { name: 'Emote' }).name)}</em></button>`; }).join('') || '<p class="muted">No cosmetics for this slot yet.</p>'}</div>`;
  }

  /* ------------------------------------------------ storage expansion */
  storageStruct() { const st = this.ui.storage; if (!st) return null; return this.game.building.structures.find((s) => s.storage === st) || (st.remote ? this.game.building.byId.get(st.sid) : null); }
  async expandStorage() {
    const ui = this.ui, inv = this.inv, s = this.storageStruct();
    if (!s) return ui.toast('This storage cannot be expanded', 'warn');
    if (!inv.count('storage_upgrade')) return ui.toast('You need a Storage Expansion Kit (craft it at a workbench)', 'warn');
    if ((s.upgrades || 0) >= 2) return ui.toast('This container is already fully expanded', 'warn');
    if (this.game.mp && this.game.mp.inWorld) {
      try {
        const r = await this.game.mp.req('storage_upgrade', { id: s.id });
        inv.consume({ storage_upgrade: 1 });
        s.upgrades = r.upgrades;
        ui.storage.setSlots(r.slots);
      } catch (e) { return ui.toast(e.message, 'warn'); }
    } else {
      inv.consume({ storage_upgrade: 1 });
      s.upgrades = (s.upgrades || 0) + 1;
      s.storage.resize(s.storage.size + ITEMS.storage_upgrade.storagePlus);
    }
    this.game.stats('storage_expanded', 1);
    this.game.audio.sfx('craft');
    ui.toast(`${s.piece.name} expanded to ${ui.storage.size} slots`, 'good');
    ui.renderInventory();
  }

  /* ------------------------------------------------ loot window */
  openLoot(src) {
    this.loot = src;
    $('#loot-title').textContent = '📦 ' + src.title.toUpperCase();
    this.ui.openWin('panel-loot');
    this.renderLoot();
  }
  renderLoot() {
    const L = this.loot, inv = this.inv;
    if (!L) return;
    const items = Object.entries(L.items).filter(([, q]) => q > 0);
    const R = (id) => ItemDB.rarity(id);
    $('#loot-body').innerHTML = `<div class="muted small">${esc(L.sub || '')}${inv.stat('luck') ? ` · your luck +${Math.round(inv.stat('luck') * 100)} %` : ''}</div>
      <div class="loot-list">${items.map(([id, q]) => `<div class="li loot-row r-${ITEMS[id].rarity}"><img class="fi" src="${this.ui.icon(id)}"><div class="grow"><b style="color:${R(id).color}">${esc(ITEMS[id].name)}</b> ×${q}<small>${R(id).name} · ${ItemDB.category(id).name} · ${Math.round(ITEMS[id].weight * q * 10) / 10} kg</small></div><button class="btn-sm" data-lt="${id}">TAKE</button></div>`).join('') || '<p class="muted">Empty.</p>'}</div>
      <div class="row" style="margin-top:10px"><button class="btn-primary" id="loot-all" ${items.length ? '' : 'disabled'}>TAKE ALL</button><button class="btn-ghost" id="loot-close">CLOSE</button><span class="muted small" style="margin-left:auto">Bag ${inv.bag.used()}/${inv.bag.size} · ${inv.weight()}/${inv.capacity()} kg</span></div>`;
    $$('#loot-body [data-lt]').forEach((b) => (b.onclick = () => this.takeLoot(b.dataset.lt)));
    $('#loot-all').onclick = () => this.takeLoot(null);
    $('#loot-close').onclick = () => this.ui.closeWindow();
  }
  /* move loot into the bag; what doesn't fit stays in the container (never lost, never duplicated) */
  takeLoot(only) {
    const L = this.loot, inv = this.inv, got = {};
    if (!L) return;
    for (const id of only ? [only] : Object.keys(L.items)) {
      let q = L.items[id];
      while (q > 0 && !inv.canAdd({ [id]: q })) q--;
      if (q <= 0) continue;
      inv.addItems({ [id]: q });
      L.items[id] -= q; got[id] = q;
      if (L.items[id] <= 0) delete L.items[id];
    }
    if (Object.keys(got).length) { this.ui.feedback(got); this.game.audio.sfx('pickup'); if (L.onTake) L.onTake(got); }
    else this.ui.toast('Inventory full — make room (or drop something)', 'warn');
    if (!Object.keys(L.items).length) { if (L.onEmpty) L.onEmpty(); this.loot = null; this.ui.closeWindow(); this.ui.toast('Container emptied', 'info'); return; }
    if (only === null && Object.keys(got).length) this.ui.toast('Your bag is full — the rest stays in the container', 'warn');
    this.renderLoot();
  }

  /* ------------------------------------------------ rarity discovery banner */
  rareFind(id, first) {
    const R = ItemDB.rarity(id), el = $('#rare-banner');
    el.style.setProperty('--rc', R.color);
    el.innerHTML = `<img src="${this.ui.icon(id)}"><div><small>${first ? 'NEW ' : ''}${R.name.toUpperCase()} FIND</small><b style="color:${R.color}">${esc(ITEMS[id].name)}</b></div>`;
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._rt); this._rt = setTimeout(() => el.classList.add('hidden'), 3600);
    this.game.audio.sfx('reward');
  }
}

/* =========================================================
   FarmUI (Part 7): plot panel (crop info, seed selection,
   watering, fertilizer, harvest), animal care panel, cooking
   interface (ingredients, heat, progress, burning, collect),
   recipe book and the Journal FARM tab (level, unlocks, stats,
   shared-world farm rules). Owned by UIManager as ui.farm.
   Every button calls the real FarmManager operation.
   ========================================================= */
class FarmUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this.mode = null; this.s = null; this.sel = 0; this.heat = 'medium'; this.recipe = null;
    this._t = 0;
  }
  get F() { return this.game.farm; }
  get open() { return this.ui.openWindow === 'panel-farm'; }
  _show(title) { $('#farm-title').textContent = title; this.ui.openWin('panel-farm'); this.game.audio.sfx('open'); this.render(); }
  openPlot(s, i = 0) { this.mode = 'plot'; this.s = s; this.sel = i; this._show('🌱 ' + s.piece.name.toUpperCase()); }
  openPen(s) { this.mode = 'pen'; this.s = s; this._show('🐾 ANIMAL CARE'); }
  openCook(s) { this.mode = 'cook'; this.s = s; this.F.cookState(s); this.heat = (s.farm && s.farm.heat) || 'medium'; this._show('🍳 ' + (COOK_STATIONS[s.type] ? COOK_STATIONS[s.type].name : s.piece.name).toUpperCase()); }
  openBook() { this.mode = 'book'; this._show('📖 RECIPE BOOK'); }
  refresh() { if (this.open) this.render(); }
  tick(dt) { if (!this.open) return; this._t += dt; if (this._t > 0.5) { this._t = 0; this.render(); } }
  bar(label, val, max = 100, warn = 30, col) {
    const f = Math.max(0, Math.min(1, val / max));
    const c = col || (f * 100 < warn ? 'var(--red)' : f < 0.6 ? 'var(--orange)' : 'var(--green)');
    return `<div class="vbar"><span>${label}</span><div class="pbar"><div style="width:${f * 100}%;background:${c}"></div></div><b>${max === 100 ? Math.round(val) + '%' : `${Math.floor(val)}/${max}`}</b></div>`;
  }
  ico(id) { return `<img class="fi" src="${this.ui.icon(id)}" alt="">`; }
  async _do(p) {
    const r = await p;
    if (r && r.error) { this.ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); }
    else if (r) { if (r.items) this.ui.feedback(r.items); if (r.msg) this.ui.toast(r.msg, 'good'); }
    this.render();
    return r;
  }
  render() {
    if (!this.open) return;
    const b = $('#farm-body');
    // keep scroll position across live refreshes
    const sc = b.querySelector('.farm-scroll'), top = sc ? sc.scrollTop : 0;
    if ((this.mode === 'plot' || this.mode === 'pen' || this.mode === 'cook') && (!this.s || !this.game.building.byId.has(this.s.id))) { this.ui.closeWindow(); return; }
    if (this.mode === 'plot') this.renderPlot(b);
    else if (this.mode === 'pen') this.renderPen(b);
    else if (this.mode === 'cook') this.renderCook(b);
    else if (this.mode === 'book') this.renderBook(b);
    const sc2 = b.querySelector('.farm-scroll'); if (sc2) sc2.scrollTop = top;
  }

  /* ------------------------------------------------ plot */
  renderPlot(b) {
    const s = this.s, f = s.farm, F = this.F, inv = this.game.inventory, env = F.env();
    const P = PLOT_TYPES[s.type];
    const cell = f.cells[this.sel] || f.cells[0];
    const seeds = F.seedsInBag(), ferts = F.fertsInBag(), can = F.toolStack(CAN_ID);
    const info = F.cellInfo(s, this.sel);
    const C = cell.crop && CROPS[cell.crop];
    const st = cell.crop ? Farm.stageOf(cell.g) : -1;
    const gf = cell.crop ? Farm.growthFactor(cell, f, s.type, env) : null;
    const eta = cell.crop ? Farm.eta(cell, f, s.type, env) : 0;
    const temp = Math.round(P.greenhouse ? Math.max(env.temp, 18) : env.temp);
    const btn = (id, label, ok, title = '') => `<button class="btn-sm" data-fp="${id}" ${ok ? '' : 'disabled'} title="${esc(title)}">${label}</button>`;
    const grid = f.cells.map((c, i) => {
      const s2 = c.crop ? Farm.stageOf(c.g) : -1;
      const icon = c.crop ? (s2 >= 5 && !c.dead ? CROPS[c.crop].item : CROPS[c.crop].seed) : null;
      const label = c.crop ? (c.dead ? 'Withered' : CROP_STAGES[s2]) : c.tilled ? 'Tilled' : 'Untilled';
      return `<button class="fcell ${i === this.sel ? 'sel' : ''} ${c.dead ? 'dead' : s2 >= 5 ? 'ready' : ''}" data-cell="${i}">${icon ? this.ico(icon) : `<span class="soil ${c.tilled ? 'tilled' : ''}"></span>`}<b>${label}</b><i style="width:${c.m}%"></i></button>`;
    }).join('');
    b.innerHTML = `<div class="farm-scroll"><div class="farm-cols"><div>
      <div class="row between"><div class="muted small">Soil quality ${Math.round(f.soil)}% · ${temp} °C${P.greenhouse ? ' (greenhouse)' : ''} · ${env.rain > 0.1 && !P.greenhouse ? '🌧 raining — soil is being watered' : 'dry weather'}</div></div>
      <div class="fgrid c${P.cells.length === 9 ? 3 : P.cells.length === 3 ? 3 : 2}">${grid}</div>
      <div class="sub-title" style="margin-top:12px">WHOLE PLOT</div>
      <div class="row wrap">${btn('waterall', `💧 WATER ALL (can ${can ? Math.floor(can.dur) : 0})`, can && can.dur >= 1)}${btn('harvestall', '🧺 HARVEST ALL', f.cells.some((c) => c.crop && !c.dead && c.g >= 1))}</div>
      <p class="muted small">Watering can: ${can ? `${Math.floor(can.dur)}/${ITEMS[CAN_ID].durability} water — refill at a spring, rain collector or water barrel (equip the can and press E there).` : 'none — craft one at a workbench (3 scrap, 1 rope).'}</p>
    </div><div>
      <h3 style="margin:0">${esc(info.name)}</h3>
      ${C ? `<div class="muted small">${CROP_STAGES.map((n, k) => `<span class="${k === st ? 'good' : k < st ? '' : 'muted'}">${k === st ? '●' : '○'} ${n}</span>`).join(' ')}</div>
        ${this.bar('Growth', cell.g * 100, 100, 0, 'var(--cyan)')}` : ''}
      ${this.bar('Moisture', cell.m, 100, C && C.minMoist ? C.minMoist : 20, 'var(--cyan)')}
      ${C ? this.bar('Health', cell.h) : ''}
      ${cell.fert ? `<div class="small good">🧪 ${FERTILIZERS[cell.fert].name}: ${Math.ceil(cell.fh)} h left · +${Math.round(FERTILIZERS[cell.fert].growth * 100)} % growth</div>` : ''}
      ${C ? `<div class="small">${cell.dead ? '<span class="warn">This plant withered (drought, frost or neglect). Clear it to replant.</span>' : st >= 5 ? '<span class="good">Ready to harvest!</span>' : eta === Infinity ? `<span class="warn">⛔ Growth stopped: ${esc(gf.why.join(', '))}</span>` : `About ${Math.ceil(eta)} game hours to harvest${gf.why.length ? ` <span class="warn">(${esc(gf.why.join(', '))})</span>` : ''} · ${(gf.rate * C.hours * 100).toFixed(0)} % speed`}</div>
        <div class="muted small">${esc(C.name)}: ${C.hours} h ideal · water use ${C.water}/h${C.minMoist ? ` · needs moisture ≥ ${C.minMoist}%` : ''} · grows at ${C.temp[0]}–${C.temp[1]} °C · yield ${C.yield[0]}–${C.yield[1]} ${esc(ITEMS[C.item].name)} · ${Math.round(C.seedChance * 100)} % seed recovery${C.regrow ? ' · regrows after harvest' : ''}</div>` : ''}
      <div class="sub-title" style="margin-top:12px">ACTIONS</div>
      <div class="row wrap">
        ${!cell.tilled && !cell.crop ? btn('till', '⛏ TILL SOIL', !!F.toolStack('hoe'), F.toolStack('hoe') ? '' : 'Needs a Garden Hoe') : ''}
        ${cell.tilled && !cell.crop ? `<select id="fp-seed">${seeds.map((id) => `<option value="${id}" ${id === F.currentSeed() ? 'selected' : ''}>${esc(ITEMS[id].name)} (${inv.count(id)})</option>`).join('') || '<option value="">No seeds</option>'}</select>${btn('plant', '🌱 PLANT', seeds.length)}` : ''}
        ${cell.crop && !cell.dead && cell.g < 1 ? btn('water', '💧 WATER', can && can.dur >= 1 && cell.m < 99) : ''}
        ${(cell.tilled || cell.crop) && !cell.dead ? `<select id="fp-fert">${ferts.map((id) => `<option value="${id}">${esc(ITEMS[id].name)} (${inv.count(id)})</option>`).join('') || '<option value="">No fertilizer</option>'}</select>${btn('fert', '🧪 FERTILIZE', ferts.length)}` : ''}
        ${cell.crop && !cell.dead && cell.g >= 1 ? btn('harvest', '🧺 HARVEST', true) : ''}
        ${cell.crop && (cell.dead || cell.g < 1) ? btn('clear', cell.dead ? '🗑 CLEAR' : '🗑 REMOVE PLANT', true) : ''}
      </div>
      <div class="sub-title" style="margin-top:12px">CROP GUIDE</div>
      <div class="crop-guide">${Object.entries(CROPS).map(([id, c]) => `<div class="${F.seedUnlocked(id) ? '' : 'muted'}">${this.ico(c.seed)}<b>${esc(c.name)}</b><small>${c.hours} h · ${c.temp[0]}–${c.temp[1]} °C${F.seedUnlocked(id) ? '' : ` · 🔒 farming Lv ${c.tier === 2 ? 2 : 4}`}</small></div>`).join('')}</div>
    </div></div></div>`;
    $$('#farm-body [data-cell]').forEach((el) => (el.onclick = () => { this.sel = +el.dataset.cell; this.game.audio.sfx('click'); this.render(); }));
    const act = {
      till: () => F.till(s, this.sel), plant: () => F.plant(s, this.sel, $('#fp-seed') && $('#fp-seed').value), water: () => F.water(s, this.sel), fert: () => F.fertilize(s, this.sel, $('#fp-fert') && $('#fp-fert').value),
      harvest: () => F.harvest(s, this.sel), clear: () => F.clear(s, this.sel), waterall: () => F.water(s, 'all'), harvestall: () => F.harvestAll(s),
    };
    $$('#farm-body [data-fp]').forEach((el) => (el.onclick = () => { el.disabled = true; this._do(act[el.dataset.fp]()); }));
    const sd = $('#fp-seed'); if (sd) sd.onchange = () => { F.seedPref = sd.value; };
  }

  /* ------------------------------------------------ animals */
  renderPen(b) {
    const s = this.s, f = s.farm, F = this.F, I = F.penInfo(s), inv = this.game.inventory;
    const crates = F.cratesInBag();
    const mp = this.game.mp && this.game.mp.inWorld ? this.game.mp.world : null;
    const animals = f.animals.map((a) => {
      const A = FARM_ANIMALS[a.kind], prod = ITEMS[A.product].name;
      const need = A.tool ? (F.toolStack(A.tool) ? '' : `needs ${ITEMS[A.tool].name}`) : A.needs ? (inv.count(A.needs) ? '' : `needs an ${ITEMS[A.needs].name}`) : '';
      return `<div class="animal-card"><div class="row between"><b>${A.icon} ${esc(a.name)}</b><span class="muted small">${A.name}${a.sick ? ' · <span class="warn">SICK</span>' : ''}</span></div>
        ${this.bar('Health', a.health)}${this.bar('Food', a.food)}${this.bar('Water', a.water)}${this.bar('Rest', a.rest, 100, 15)}${this.bar('Happy', a.happy, 100, 40)}
        <div class="small">${a.ready ? `<span class="good">${prod} ready ×${a.ready}</span>` : a.blocked ? `<span class="warn">No ${prod.toLowerCase()} — ${a.blocked}</span>` : `${prod}: ${Math.round(a.prod * 100)} %`}</div>
        <div class="row wrap"><button class="btn-sm" data-pa="collect" data-aid="${a.id}" ${a.ready && !need ? '' : 'disabled'} title="${esc(need)}">${A.tool ? 'SHEAR' : A.product === 'milk' ? 'MILK' : 'COLLECT'}${need ? ' 🔒' : ''}</button><button class="btn-sm" data-pa="pet" data-aid="${a.id}">PET</button><button class="btn-ghost btn-sm" data-pa="pickup" data-aid="${a.id}">PUT IN CRATE</button></div></div>`;
    }).join('');
    b.innerHTML = `<div class="farm-scroll">
      <div class="row between"><div><h3 style="margin:0">${esc(s.piece.name)}</h3><div class="muted small">Space ${I.space}/${I.cap} · chicken 1, goat/sheep 2, cow 3</div></div>
      <div class="row wrap">${crates.length ? `<select id="fa-crate">${crates.map((id) => `<option value="${id}">${esc(ITEMS[id].name)} (${inv.count(id)})</option>`).join('')}</select><button class="btn-sm" id="fa-release">RELEASE INTO PEN</button>` : '<span class="muted small">Buy animals from Rosa (animal caretaker)</span>'}</div></div>
      <div class="pen-stats">
        <div>${this.bar('Clean', f.clean, 100, 20)}</div>
        <div class="small">🍗 Feeders: ${I.feeders.length ? `${Math.round(I.food)} food in ${I.feeders.length}` : '<span class="warn">none — build a Feeding Station inside</span>'}</div>
        <div class="small">💧 Troughs: ${I.troughs.length ? `${Math.round(I.water)} water in ${I.troughs.length}` : '<span class="warn">none — build a Water Trough inside</span>'}</div>
        <div class="small">🏠 Shelter: ${I.shelter ? '<span class="good">yes — better rest, safe in storms</span>' : 'none (animals rest poorly)'}${I.decor ? ' · 🌸 flowers nearby' : ''}</div>
      </div>
      <div class="row wrap"><button class="btn-sm" id="fa-collectall" ${f.animals.some((a) => a.ready) ? '' : 'disabled'}>🧺 COLLECT ALL</button><button class="btn-sm" id="fa-clean" ${f.clean > 85 ? 'disabled' : ''}>🧹 CLEAN PEN (manure)</button></div>
      ${mp && (mp.farmMode || 'shared') === 'private' ? '<p class="small warn">Private farm rules: only the owner of this pen (or the world owner) can collect products.</p>' : ''}
      <div class="animal-grid">${animals || '<p class="muted">No animals yet. Release one from a crate (bought from Rosa).</p>'}</div>
      <p class="muted small">Animals eat from feeders and drink from troughs by themselves. Products only appear while they are fed, watered, rested, healthy and happy. Pet them and keep the pen clean for extra happiness.</p></div>`;
    const rel = $('#fa-release'); if (rel) rel.onclick = () => { rel.disabled = true; this._do(F.release(s, $('#fa-crate').value)); };
    $('#fa-collectall').onclick = () => this._do(F.collectAll(s));
    $('#fa-clean').onclick = () => this._do(F.clean(s));
    $$('#farm-body [data-pa]').forEach((el) => (el.onclick = () => { el.disabled = true; const a = el.dataset.aid; this._do(el.dataset.pa === 'collect' ? F.collect(s, a) : el.dataset.pa === 'pet' ? F.pet(s, a) : F.pickup(s, a)); }));
  }

  /* ------------------------------------------------ cooking */
  renderCook(b) {
    const s = this.s, f = this.F.cookState(s), F = this.F, inv = this.game.inventory, S = COOK_STATIONS[s.type];
    const j = f.job, R = j && Farm.recipe(j.r);
    const on = F.heatOn(s), why = F.heatWhy(s);
    const recs = F.recipesFor(s);
    if (!this.recipe || !recs.find((r) => r.id === this.recipe)) this.recipe = recs[0] && recs[0].id;
    const cur = Farm.recipe(this.recipe);
    const has = (k) => (f.ing[k] || 0) + inv.count(k);
    const ready = (r) => Object.keys(r.in).every((k) => has(k) >= r.in[k]);
    const foods = inv.bag.slots.filter((x, i, a) => x && ['food', 'drink', 'crop', 'ingredient'].includes(ITEMS[x.id].type) && a.findIndex((y) => y && y.id === x.id) === i);
    const fx = (id) => { const it = ITEMS[id], e = it.eat || it.drink || {}; return [e.hunger ? `🍗 +${e.hunger}` : '', e.thirst ? `💧 +${e.thirst}` : '', e.health ? `❤ ${e.health > 0 ? '+' : ''}${e.health}` : '', e.stamina ? `⚡ +${e.stamina}` : '', it.buff ? `⏱ stamina ×${it.buff.stamina} ${it.buff.hours} h` : ''].filter(Boolean).join(' '); };
    b.innerHTML = `<div class="farm-scroll"><div class="farm-cols"><div>
      <div class="small">${S.heat === null ? '🔪 No heat needed' : on ? '<span class="good">🔥 Heat on</span>' : `<span class="warn">❄ No heat — ${esc(why)}</span>`}${S.heat === 'own' ? ` · firebox ${f.fuel.toFixed(1)} h` : ''}</div>
      ${S.heat === 'own' ? `<button class="btn-sm" id="fc-fuel" ${inv.count('wood') ? '' : 'disabled'}>ADD WOOD (+${FARM_FUEL_HOURS} h) · have ${inv.count('wood')}</button>` : ''}
      ${s.type === 'campfire' ? `<button class="btn-ghost btn-sm" id="fc-quick">QUICK COOK (old campfire recipes)</button>` : ''}
      ${S.heat !== null ? `<div class="sub-title" style="margin-top:10px">HEAT</div><div class="row">${Object.entries(HEAT_LEVELS).map(([k, H]) => `<button class="btn-sm ${this.heat === k ? 'sel' : 'btn-ghost'}" data-heat="${k}">${H.name}</button>`).join('')}</div>
        <p class="muted small">High heat cooks ${Math.round((HEAT_LEVELS.high.speed - 1) * 100)} % faster but food burns quickly once done; delicate dishes (soups, porridge, omelettes, pies) burn on high heat.</p>` : ''}
      <div class="sub-title" style="margin-top:10px">COOKING</div>
      ${j ? `<div class="li"><img class="fi" src="${this.ui.icon(j.burnt ? 'burnt_food' : R.out)}"><div class="grow"><b>${esc(R.name)}</b> ${j.burnt ? '<span class="warn">BURNT</span>' : j.prog >= 1 ? `<span class="good">DONE — collect it!</span> <small class="warn">burns in ~${Math.max(0, R.time * HEAT_LEVELS[j.heat].burn - j.over).toFixed(1)} h</small>` : `<small>${Math.round(j.prog * 100)} %${on ? '' : ' · paused'}</small>`}
          <div class="pbar big"><div style="width:${Math.min(100, j.prog * 100)}%;background:${j.burnt ? 'var(--red)' : j.prog >= 1 ? 'var(--orange)' : 'var(--cyan)'}"></div></div></div></div>
        <div class="row"><button class="btn-primary btn-sm" id="fc-collect" ${j.prog >= 1 || j.burnt ? '' : 'disabled'}>COLLECT</button><button class="btn-ghost btn-sm" id="fc-cancel">STOP</button></div>` : '<p class="muted small">Nothing cooking. Pick a recipe, place the ingredients and press COOK.</p>'}
      <div class="sub-title" style="margin-top:10px">ON THE STATION</div>
      <div class="row wrap">${Object.entries(f.ing).map(([k, n]) => `<button class="chip" data-take="${k}" title="Take back">${this.ico(k)}${n}× ${esc(ITEMS[k].name)} ✕</button>`).join('') || '<span class="muted small">empty</span>'}</div>
      <div class="row wrap" style="margin-top:6px"><select id="fc-item">${foods.map((x) => `<option value="${x.id}">${esc(ITEMS[x.id].name)} (${inv.count(x.id)})</option>`).join('') || '<option value="">No food in backpack</option>'}</select><button class="btn-sm" id="fc-put" ${foods.length ? '' : 'disabled'}>PLACE 1</button>${Object.keys(f.ing).length ? '<button class="btn-ghost btn-sm" id="fc-takeall">TAKE ALL BACK</button>' : ''}</div>
    </div><div>
      <div class="row between"><div class="sub-title">RECIPES HERE</div><button class="btn-ghost btn-sm" id="fc-book">📖 RECIPE BOOK</button></div>
      <div class="list cook-list">${recs.map((r) => { const known = F.recipeKnown(r); return `<button class="li recipe ${r.id === this.recipe ? 'sel' : ''} ${known ? '' : 'locked'}" data-rec="${r.id}"><img class="fi" src="${this.ui.icon(r.out)}"><div class="grow"><b>${esc(r.name)}${r.qty > 1 ? ` ×${r.qty}` : ''}</b><small>${known ? Object.entries(r.in).map(([k, n]) => `<span class="${has(k) >= n ? 'cost-have' : 'cost-miss'}">${n}× ${esc(ITEMS[k].name)}</span>`).join(' · ') : '🔒 ' + esc(F.learnText(r))}</small></div>${known && ready(r) ? '✔' : ''}</button>`; }).join('')}</div>
      ${cur ? `<div class="li" style="display:block"><b>${esc(cur.name)}</b> → ${cur.qty}× ${esc(ITEMS[cur.out].name)} · ${cur.time} h at medium heat${cur.delicate ? ' · <span class="warn">delicate</span>' : ''}<div class="small">${esc(fx(cur.out))}</div>${cur.returns ? `<div class="muted small">Returns ${Object.entries(cur.returns).map(([k, n]) => `${n} ${esc(ITEMS[k].name)}`).join(', ')}</div>` : ''}</div>
        <button class="btn-primary" id="fc-cook" ${!j && F.recipeKnown(cur) && ready(cur) ? '' : 'disabled'}>COOK ${esc(cur.name.toUpperCase())}</button>` : ''}
    </div></div></div>`;
    const go = (p) => this._do(p);
    const el = (id) => $('#' + id);
    if (el('fc-fuel')) el('fc-fuel').onclick = () => go(F.op(s, 'cook_fuel'));
    if (el('fc-quick')) el('fc-quick').onclick = () => this.ui.openCampfire(s);
    $$('#farm-body [data-heat]').forEach((x) => (x.onclick = () => { this.heat = x.dataset.heat; if (f.job) go(F.op(s, 'cook_heat', { heat: this.heat })); else this.render(); }));
    if (el('fc-collect')) el('fc-collect').onclick = () => go(F.op(s, 'cook_collect'));
    if (el('fc-cancel')) el('fc-cancel').onclick = () => go(F.op(s, 'cook_cancel'));
    $$('#farm-body [data-take]').forEach((x) => (x.onclick = () => go(F.op(s, 'cook_take', { item: x.dataset.take }))));
    if (el('fc-takeall')) el('fc-takeall').onclick = () => go(F.op(s, 'cook_take', {}));
    if (el('fc-put')) el('fc-put').onclick = () => { const id = el('fc-item').value; if (id) go(F.op(s, 'cook_put', { item: id, qty: 1 })); };
    $$('#farm-body [data-rec]').forEach((x) => (x.onclick = () => { this.recipe = x.dataset.rec; this.game.audio.sfx('click'); this.render(); }));
    if (el('fc-book')) el('fc-book').onclick = () => this.openBook();
    if (el('fc-cook')) el('fc-cook').onclick = async () => { el('fc-cook').disabled = true; const r = await F.cookPutRecipe(s, cur); if (r.error) return go(r); go(F.cook(s, cur.id, this.heat)); };
  }

  /* ------------------------------------------------ recipe book & farm journal */
  renderBook(b) {
    const F = this.F;
    b.innerHTML = `<div class="farm-scroll"><p class="muted small">${COOK_RECIPES.filter((r) => F.recipeKnown(r)).length}/${COOK_RECIPES.length} recipes known. Recipes unlock with farming levels or are taught by Pip the cook.</p>
      <div class="book">${COOK_RECIPES.map((r) => { const k = F.recipeKnown(r), it = ITEMS[r.out], e = it.eat || it.drink || {}; return `<div class="li ${k ? '' : 'locked'}"><img class="fi" src="${this.ui.icon(r.out)}"><div class="grow"><b>${esc(r.name)} ×${r.qty}</b> <small class="muted">${r.stations.map((x) => COOK_STATIONS[x].name).join(' / ')} · ${r.time} h</small>
        <small>${Object.entries(r.in).map(([i, n]) => `${n}× ${esc(ITEMS[i].name)}`).join(' · ')}</small><small class="${k ? 'good' : 'warn'}">${k ? [e.hunger ? `Hunger +${e.hunger}` : '', e.thirst ? `Thirst +${e.thirst}` : '', e.health ? `Health ${e.health > 0 ? '+' : ''}${e.health}` : '', e.stamina ? `Stamina +${e.stamina}` : '', it.buff ? `Stamina recovery ×${it.buff.stamina} for ${it.buff.hours} h` : ''].filter(Boolean).join(' · ') || esc(it.desc) : '🔒 ' + esc(F.learnText(r))}</small></div></div>`; }).join('')}</div></div>`;
  }
  /* Part 23/24: what the farm has and makes right now (local farm, or the server's numbers for a shared/clan world) */
  prodHtml(mp) {
    const B = this.game.building, tot = { plots: 0, crops: 0, ready: 0, animals: 0, products: 0, cook: 0, hives: 0, honey: 0, towers: 0, water: 0 };
    for (const s of B.structures) {
      const f = s.farm; if (!f || !s.done) continue;
      if (f.kind === 'plot') { tot.plots++; for (const c of f.cells) if (c.crop && !c.dead) { tot.crops++; if (c.g >= 1) tot.ready++; } }
      if (f.kind === 'pen') { tot.animals += f.animals.length; tot.products += f.animals.reduce((n, a) => n + Math.floor(a.ready || 0), 0); }
      if (f.kind === 'cook' && f.job) tot.cook++;
      if (f.kind === 'hive') { tot.hives++; tot.honey += f.honey; }
      if (f.kind === 'tower') { tot.towers++; tot.water += Math.round(f.water); }
    }
    const tag = (n, l) => `<span class="tag">${n} ${l}</span>`;
    let h = `<div class="tags">${tag(tot.plots, 'plots')}${tag(tot.crops, 'crops growing')}${tag(tot.ready, 'ready to harvest')}${tag(tot.animals, 'animals')}${tag(tot.products, 'products waiting')}${tag(tot.cook, 'meals cooking')}${tag(tot.hives, 'beehives')}${tag(tot.honey, 'honey ready')}${tag(tot.towers, 'water towers')}${tag(tot.water, 'L stored water')}</div>`;
    const st = this.game.save.profile.stats || {};
    h += `<div class="tags">${[['animals_born', 'Animals born'], ['honey', 'Honey collected'], ['meals_excellent', 'Excellent meals'], ['food_spoiled', 'Food spoiled'], ['npc_harvests', 'NPC harvests'], ['npc_ranch_work', 'NPC ranch jobs'], ['market_bought', 'Market buys'], ['market_listed', 'Market listings']].map(([k, n]) => `<span class="tag">${n}: <b>${st[k] || 0}</b></span>`).join('')}</div>`;
    if (mp) {
      const P = this._prod;
      h += !P ? '<p class="muted small"><span class="spinner"></span> Loading shared production…</p>' : `<p class="small muted">Shared world — who produced what here (counted by the server):</p><div class="list">${P.rows.map((r) => `<div class="li sm"><b class="grow" translate="no">${esc(r.name)}</b><small>🌾 ${r.harvested} · 🥚 ${r.products} · 🍲 ${r.meals}</small></div>`).join('') || '<div class="li muted">Nothing produced yet.</div>'}</div>`;
    }
    return h;
  }
  renderJournal(el) {
    const F = this.F, st = this.game.save.profile.stats, xp = F.xp, L = Farm.levelFor(xp), next = FARM_LEVELS.find((x) => x.xp > xp);
    const mp = this.game.mp && this.game.mp.inWorld ? this.game.mp.world : null;
    el.innerHTML = `<div class="farm-journal"><div class="row between"><div><h3 style="margin:0">🌾 Farming level ${L.level} — ${esc(L.name)}</h3><div class="muted small">${xp} farm XP${next ? ` · ${next.xp - xp} XP to level ${next.level}` : ' · max level'}</div></div><button class="btn-ghost btn-sm" id="fj-book">📖 RECIPE BOOK</button></div>
      <div class="pbar big"><div style="width:${next ? ((xp - L.xp) / (next.xp - L.xp)) * 100 : 100}%"></div></div>
      <div class="list" style="margin-top:10px">${FARM_LEVELS.map((x) => `<div class="li ${x.level <= L.level ? '' : 'locked'}"><b>${x.level <= L.level ? '✔' : '🔒'} Lv ${x.level} ${esc(x.name)}</b><small class="grow">${esc(x.unlocks)}</small><small class="muted">${x.xp} XP</small></div>`).join('')}</div>
      <div class="sub-title" style="margin-top:12px">FARM RECORD</div>
      <div class="tags">${[['planted', 'Crops planted'], ['harvested', 'Harvests'], ['seeds_collected', 'Seeds recovered'], ['watered', 'Spots watered'], ['animals', 'Animals raised'], ['products', 'Animal products'], ['meals_cooked', 'Meals cooked'], ['burnt', 'Meals burnt']].map(([k, n]) => `<span class="tag">${n}: ${st[k] || 0}</span>`).join('')}</div>
      <p class="muted small">How XP is earned: till ${FARM_XP.till} · plant ${FARM_XP.plant} · water ${FARM_XP.water} · fertilize ${FARM_XP.fertilize} · harvest ${FARM_XP.harvest} · feed ${FARM_XP.feed} · collect products ${FARM_XP.collect} · clean pens ${FARM_XP.clean} · cook ${FARM_XP.cook} · new animal ${FARM_XP.release}.</p>
      ${mp ? `<div class="sub-title">SHARED WORLD FARM RULES</div><p class="small">Current: <b>${(mp.farmMode || 'shared') === 'private' ? 'Private farms — only the builder of a farm piece (or the world owner) can harvest, collect and take food' : 'Shared farms — everyone with build permission can tend and harvest'}</b>. Visitors without build permission can only look and pet animals.</p>
        ${mp.myRole === 'owner' ? `<button class="btn-sm" id="fj-mode">SWITCH TO ${(mp.farmMode || 'shared') === 'private' ? 'SHARED' : 'PRIVATE'} FARMS</button>` : ''}` : ''}
      <div class="sub-title">PRODUCTION OVERVIEW</div><div id="fj-prod">${this.prodHtml(mp)}</div></div>`;
    if (mp && !this._prodBusy && (!this._prod || performance.now() - this._prodAt > 5000)) { this._prodBusy = true; this.game.mp.req('farm_stats', {}).then((r) => { this._prod = r; this._prodAt = performance.now(); const p = $('#fj-prod'); if (p) p.innerHTML = this.prodHtml(mp); }).catch(() => {}).finally(() => (this._prodBusy = false)); }
    $('#fj-book').onclick = () => this.openBook();
    const m = $('#fj-mode');
    if (m) m.onclick = async () => { try { const r = await this.game.mp.req('farm_settings', { mode: (mp.farmMode || 'shared') === 'private' ? 'shared' : 'private' }); mp.farmMode = r.mode; this.renderJournal(el); } catch (e) { this.ui.toast(e.message, 'warn'); } };
  }
}

/* =========================================================
   VehicleUI (Part 5, extended in Part 22): the vehicle menu
   and the driving HUD. Owned by UIManager as ui.vehicle.
   Part 22 tabs: Overview (condition, tires, restoration,
   ownership), Repair (timed repairs with real items), Fuel
   (gauge, engine status, cans, drums, siphon), Storage (slots
   and weight), Customize (paint colours, decorations,
   Part 14 paint jobs). Plus the garage window and the
   My Vehicles list (every vehicle you own, on any island).
   ========================================================= */
class VehicleUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this.v = null;
    this.tab = 'overview';
  }
  get V() { return this.game.vehicles; }
  open(v, tab) {
    if (v !== this.v || tab) this.tab = tab || (this.V.status(v).usable ? 'overview' : 'repair'); // a wreck opens on the Repair tab
    this.v = v;
    this.ui.openWin('panel-vehicle');
    this.game.audio.sfx('open');
    this.render();
  }
  bar(label, val, max, unit = '%', warnBelow = 30) {
    const f = max ? Math.max(0, Math.min(1, val / max)) : 0;
    const col = f * 100 < warnBelow ? 'var(--red)' : f < 0.6 ? 'var(--orange)' : 'var(--green)';
    return `<div class="vbar"><span>${label}</span><div class="pbar"><div style="width:${f * 100}%;background:${col}"></div></div><b>${unit === '%' ? Math.round(val) + '%' : unit === 'kg' ? `${Math.round(val)}/${max} kg` : `${Math.floor(val)}/${max} ${unit}`}</b></div>`;
  }
  cost(c) {
    const g = this.game;
    return c ? Object.entries(c).map(([k, n]) => `<span class="${g.inventory.count(k) >= n ? 'good' : 'warn'}"><img src="${this.ui.icon(k)}" alt="">${n} ${esc(ITEMS[k].name)} <small>(${g.inventory.count(k)})</small></span>`).join('') : '';
  }
  actList(acts, block) {
    const J = this.V.job;
    return `<div class="list">${acts.map((a) => {
      const busy = J && J.v === this.v && J.a.id === a.id;
      return `<div class="li veh-act"><div class="grow"><b>${esc(a.label)}</b><div class="bd-cost" style="justify-content:flex-start">${this.cost(a.cost)}</div>${!a.ok && a.why ? `<small class="warn">${esc(a.why)}</small>` : ''}${busy ? `<div class="pbar"><div style="width:${Math.min(100, (J.t / J.dur) * 100)}%"></div></div>` : ''}</div><button class="btn-sm" data-va="${a.id}" ${a.ok && !block && !J ? '' : 'disabled'}>${busy ? 'WORKING…' : a.id.startsWith('fuel') || a.id === 'drum' ? 'REFUEL' : a.id === 'siphon' ? 'SIPHON' : a.id === 'unlock' ? 'UNLOCK' : a.timed ? 'REPAIR' : 'DO IT'}</button></div>`;
    }).join('') || '<div class="li muted">Nothing to do here right now.</div>'}</div>`;
  }
  render() {
    const v = this.v, V = this.V, g = this.game;
    if (!v || this.ui.openWindow !== 'panel-vehicle') return;
    if (!V.list.includes(v)) { this.ui.closeWindow(true); return; }
    const T = V.type(v), st = v.st, S = V.status(v), block = V.canWork(v), motor = T.power === 'fuel';
    const acts = V.actions(v);
    const tabs = [['overview', '📋 Overview'], ['repair', '🔧 Repair'], ...(motor ? [['fuel', '⛽ Fuel']] : []), ['storage', '🎒 Storage'], ['custom', '🎨 Customize']];
    if (!tabs.some((t) => t[0] === this.tab)) this.tab = 'overview';
    const icon = T.kind === 'boat' ? (T.power === 'paddle' ? '🛶' : '⛵') : T.power === 'pedal' ? '🚲' : T.lean ? '🏍' : '🚙';
    const own = st.owner ? (V.isMine(v) ? '<span class="tag good">YOURS</span>' : `<span class="tag">Owner: ${esc(V._pname(st.owner))}</span>`) : '<span class="tag">No owner</span>';
    const garage = V.nearGarage(v);
    let body = '';
    if (this.tab === 'overview') {
      const wheels = T.kind !== 'boat' ? `<div class="sub-title" style="margin-top:12px">TIRES</div><div class="tires">${T.wheels.map((_, i) => i < st.wheels ? `<div class="tire ${V.wheelHp(v, i) <= VEH_RULES.flatAt ? 'flat' : V.wheelHp(v, i) < 35 ? 'warn' : ''}"><b>${esc(V.wheelName(v, i))}</b><span>${V.wheelHp(v, i) <= VEH_RULES.flatAt ? 'FLAT' : Math.round(V.wheelHp(v, i)) + '%'}</span></div>` : `<div class="tire missing"><b>${esc(V.wheelName(v, i))}</b><span>MISSING</span></div>`).join('')}</div>` : '';
      body = `<div class="veh-grid"><div>
        <div class="sub-title" style="margin-top:12px">CONDITION</div>
        ${this.bar(T.kind === 'boat' ? 'Hull' : motor ? 'Body' : 'Frame', st.body, 100)}
        ${motor ? this.bar('Engine', st.engine, 100) : ''}
        ${motor ? (st.battery === null ? '<div class="vbar"><span>Battery</span><div class="pbar"></div><b class="warn">MISSING</b></div>' : this.bar('Battery', st.battery, 100)) : ''}
        ${motor ? this.bar('Fuel', st.fuel, T.fuelCap, 'L', 15) : `<p class="small muted">${T.power === 'pedal' ? '🚲 No engine or fuel — pedalling uses your stamina.' : '🛶 No engine or fuel — paddling uses your stamina.'}</p>`}
        ${this.bar('Load', V.loadKg(v), T.maxLoad, 'kg', 0)}
        ${wheels}
      </div><div>
        <div class="sub-title" style="margin-top:12px">RESTORATION ${S.pct}%</div><div class="pbar big"><div style="width:${S.pct}%"></div></div>
        <div class="checklist">${S.checks.map((c) => `<div class="${c.ok ? 'good' : 'miss'}">${c.ok ? '✔' : '✖'} ${esc(c.label)}</div>`).join('')}</div>
        ${V.missingParts(v).length ? `<p class="small warn">Missing: ${esc(V.missingParts(v).join(', '))}</p>` : '<p class="small good">All parts in place.</p>'}
        <div class="sub-title" style="margin-top:12px">OWNERSHIP</div>
        <div class="row" style="flex-wrap:wrap;gap:6px">${own}${st.ownerOnly ? '<span class="tag warn">🔒 OWNER ONLY</span>' : ''}${st.crafted ? '<span class="tag">Crafted</span>' : ''}</div>
        <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px">
          ${!st.owner && S.usable ? '<button class="btn-sm" id="veh-claim">🔑 CLAIM</button>' : ''}
          ${V.isMine(v) ? `<button class="btn-sm" id="veh-lock">${st.ownerOnly ? '🔓 LET OTHERS USE IT' : '🔒 OWNER ONLY'}</button><button class="btn-sm" id="veh-release">GIVE UP OWNERSHIP</button>` : ''}
          ${st.crafted && V.isMine(v) ? '<button class="btn-sm" id="veh-pack">📦 PACK UP</button>' : ''}
        </div>
        <p class="muted small">${esc(T.cls)} · top speed ${this.speed(T.maxSpeed)} · ${T.seats.length} passenger seat${T.seats.length === 1 ? '' : 's'}${T.travel ? ' · crosses to other islands from the dock' : ''}</p>
      </div></div>`;
    } else if (this.tab === 'repair') {
      body = `${garage ? '<p class="small good">🅿 In a garage: no hammer needed and repairs take half the time.</p>' : ''}
        ${this.actList(acts.filter((a) => a.tab === 'repair'), block)}
        <p class="muted small">Engine parts, batteries, tires, keys and patch kits come from exploring (caves, camps, supply locations), crafting (blueprints, workbench) or Rusty's shop. Tires wear as you drive (faster off-road and with the handbrake); a flat tire pulls to one side and slows you down.</p>`;
    } else if (this.tab === 'fuel') {
      const run = V.driving === v ? (V.engineOn ? 'RUNNING' : V.stalled ? 'STALLED' : 'OFF') : 'OFF';
      body = `<div class="veh-grid"><div><div class="sub-title" style="margin-top:12px">TANK</div>${this.bar('Fuel', st.fuel, T.fuelCap, 'L', 15)}
        <p class="small">Engine: <b class="${run === 'RUNNING' ? 'good' : run === 'STALLED' ? 'warn' : ''}">${run}</b> · condition ${Math.round(st.engine)}%${st.engine < VEH_RULES.stallBelow && st.engine > 0 ? ' — <span class="warn">worn engines can stall</span>' : ''}</p>
        <p class="small muted">Uses about ${(T.burn * 60).toFixed(1)} L per minute at full throttle, ${(T.burn * VEH_RULES.idleBurn * 60).toFixed(1)} L idling. Warnings at ${VEH_RULES.lowFuel.map((x) => Math.round(x * 100) + ' %').join(' and ')}.</p>
        <p class="small">You carry: <b>${g.inventory.count('fuel_can')}</b> full can${g.inventory.count('fuel_can') === 1 ? '' : 's'} (${VEH_RULES.canLiters} L each) · <b>${g.inventory.count('fuel_can_empty')}</b> empty</p></div>
        <div><div class="sub-title" style="margin-top:12px">REFUEL</div>${this.actList(acts.filter((a) => a.tab === 'fuel'), block)}
        <p class="muted small">An emptied can comes back to your backpack. Refill empty cans with bio-fuel at a campfire, or at a Fuel Drum (Build menu, holds ${VEH_RULES.drumCap} L).</p></div></div>`;
    } else if (this.tab === 'storage') {
      body = `<div class="sub-title" style="margin-top:12px">STORAGE</div>
        ${this.bar('Slots', V.storageUsed(v), T.storage, 'slots', 0)}${this.bar('Weight', V.loadKg(v), T.maxLoad, 'kg', 0)}
        <p class="small muted">A heavy load makes the vehicle slower to speed up (up to −35 %) and a little slower overall. Items can't be added past the weight limit. Storage is saved with the vehicle${g.mp.inWorld ? ' and kept by the server in shared worlds (moves are checked there, so nothing is duplicated)' : ''}.</p>
        <button class="btn-primary" id="veh-store" ${st.locked && motor ? 'disabled' : ''}>🎒 OPEN STORAGE</button>`;
    } else if (this.tab === 'custom') {
      const kind = vehDecorKind(T), paints = g.inventory.count('paint_can');
      body = `<div class="sub-title" style="margin-top:12px">PAINT <small class="muted">(1 Paint Can each · you have ${paints})</small></div>
        <div class="swatches"><button class="sw ${!st.paint && !st.skin ? 'on' : ''}" data-paint="" title="Factory colour" style="background:#${T.paint.toString(16).padStart(6, '0')}">F</button>${VEH_PAINTS.map((P) => `<button class="sw ${st.paint === P.id ? 'on' : ''}" data-paint="${P.id}" title="${esc(P.name)}" style="background:#${P.c.toString(16).padStart(6, '0')}" ${paints || st.paint === P.id ? '' : 'disabled'}></button>`).join('')}</div>
        <div class="sub-title" style="margin-top:14px">DECORATIONS <small class="muted">(appearance only — no stats)</small></div>
        <div class="list">${VEH_DECOR.filter((D) => D.kinds.includes(kind) && V._decorAt(T, D.at)).map((D) => { const on = (st.decor || []).includes(D.id); const can = on || g.inventory.has(D.cost); return `<div class="li veh-act"><span style="font-size:20px">${D.icon}</span><div class="grow"><b>${esc(D.name)}</b>${D.interior ? ' <small class="muted">interior</small>' : ''}<div class="small muted">${esc(D.desc)}</div>${on ? '' : `<div class="bd-cost" style="justify-content:flex-start">${this.cost(D.cost)}</div>`}</div><button class="btn-sm" data-dec="${D.id}" ${can && !block ? '' : 'disabled'}>${on ? 'REMOVE' : 'ADD'}</button></div>`; }).join('')}</div>
        ${this.actList(acts.filter((a) => a.tab === 'custom'), block)}
        <p class="muted small">Paint and decorations change only how the vehicle looks. They are made from island materials — nothing here can be bought with real money and none of it makes a vehicle faster or tougher.</p>`;
    }
    $('#vehicle-body').innerHTML = `<div class="row between"><div><h3 style="margin:0">${icon} ${esc(T.name)}</h3><div class="muted small">${esc(T.cls)} · Storage ${V.storageUsed(v)}/${T.storage} slots · ${V.loadKg(v)}/${T.maxLoad} kg</div></div>
        <span class="tag ${S.label === 'USABLE' ? 'good' : S.label === 'LOCKED' ? 'warn' : ''}">${S.label}</span></div>
      ${block ? `<p class="warn small">${esc(block)}</p>` : ''}
      <div class="tabs veh-tabs">${tabs.map(([id, l]) => `<button class="tab ${this.tab === id ? 'on' : ''}" data-vtab="${id}">${l}</button>`).join('')}</div>
      ${body}
      <div class="row" style="margin-top:14px;justify-content:flex-end;flex-wrap:wrap">
        <button class="btn-ghost" id="veh-gps">📍 SET GPS HERE</button>
        ${garage && !st.garage && T.kind !== 'boat' ? '<button class="btn-ghost" id="veh-garage">🅿 STORE IN GARAGE</button>' : ''}
        <button class="btn-primary" id="veh-drive" ${S.usable && !block ? '' : 'disabled'}>${T.kind === 'boat' ? 'BOARD' : T.power === 'pedal' ? 'RIDE' : 'DRIVE'}</button></div>`;
    const go = (p) => Promise.resolve(p).then((r) => { if (r && r.error) { this.ui.toast(r.error, 'warn'); g.audio.sfx('error'); } this.render(); });
    $$('#vehicle-body [data-vtab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.vtab; g.audio.sfx('click'); this.render(); }));
    $$('#vehicle-body [data-va]').forEach((b) => (b.onclick = () => { b.disabled = true; const p = V.doAction(v, b.dataset.va); this.render(); go(p); }));
    $$('#vehicle-body [data-paint]').forEach((b) => (b.onclick = () => go(V.paintTo(v, b.dataset.paint || null))));
    $$('#vehicle-body [data-dec]').forEach((b) => (b.onclick = () => go(V.decorate(v, b.dataset.dec))));
    const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
    on('veh-gps', () => g.explore.setWaypoint(v.pos, T.name));
    on('veh-store', () => { this.ui.closeWindow(true); V.openStorage(v); });
    on('veh-claim', () => go(V.claim(v)));
    on('veh-lock', () => go(V.setOwnerOnly(v, !st.ownerOnly)));
    on('veh-release', () => go(V.release(v)));
    on('veh-pack', () => go(V.pack(v)));
    on('veh-garage', () => go(V.store(v, garage)));
    on('veh-drive', async () => { this.ui.closeWindow(true); const r = await V.enter(v); if (r && r.error) this.ui.toast(r.error, 'warn'); else this.game.requestPointer(); });
  }
  speed(ms) { const mph = this.game.save.settings.vehSpeedUnit === 'mph'; return Math.round(Math.abs(ms) * (mph ? 2.237 : 3.6)) + (mph ? ' mph' : ' km/h'); }

  /* ---------------- Part 22: garage window ---------------- */
  openGarage(gs) { this.gs = gs; this.listMode = false; this.ui.openWin('panel-garage'); this.game.audio.sfx('open'); this.renderGarage(); }
  renderGarage() {
    const gs = this.gs, V = this.V, g = this.game;
    if (!gs || this.ui.openWindow !== 'panel-garage') return;
    const P = gs.piece, stored = V.storedIn(gs), parked = V.parkedAt(gs);
    const row = (v, btn) => { const T = V.type(v), S = V.status(v); return `<div class="li"><span style="font-size:22px">${T.lean ? '🏍' : T.power === 'pedal' ? '🚲' : '🚙'}</span><div class="grow"><b>${esc(T.name)}</b> <span class="tag ${S.usable ? 'good' : ''}">${S.label}</span><div class="small muted">Body ${Math.round(v.st.body)}% · ${V.motor(v) ? `engine ${Math.round(v.st.engine)}% · fuel ${Math.floor(v.st.fuel)}/${T.fuelCap} L · ` : ''}tires ${v.st.wheels ? Math.round(Math.min(...v.st.wheelHp.slice(0, v.st.wheels))) + '%' : '—'} · ${V.isMine(v) ? 'yours' : v.st.owner ? 'owner: ' + esc(V._pname(v.st.owner)) : 'no owner'}</div></div>${btn}</div>`; };
    $('#garage-title').textContent = `🅿 ${P.name.toUpperCase()} (${stored.length}/${P.garage})`;
    $('#garage-body').innerHTML = `<div class="sub-title">STORED</div><div class="list">${stored.map((v) => row(v, `<button class="btn-sm" data-out="${v.id}">TAKE OUT</button><button class="btn-sm" data-menu="${v.id}">MAINTAIN</button>`)).join('') || '<div class="li muted">Nothing stored. Drive a land vehicle into the bay, get out and store it here.</div>'}</div>
      <div class="sub-title" style="margin-top:12px">PARKED IN THE BAY</div><div class="list">${parked.map((v) => row(v, `<button class="btn-sm" data-in="${v.id}" ${stored.length >= P.garage ? 'disabled' : ''}>STORE</button><button class="btn-sm" data-menu="${v.id}">MAINTAIN</button>`)).join('') || '<div class="li muted">No vehicle in the bay.</div>'}</div>
      <p class="muted small">Stored vehicles are hidden and safe: nobody can drive them, open their storage or damage them until the owner takes them out. Repairs on vehicles in or at a garage need no hammer and take half the time. Boats moor at the dock instead.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn-ghost" id="gar-list">🚗 ALL MY VEHICLES</button></div>`;
    const go = (p) => Promise.resolve(p).then((r) => { if (r && r.error) { this.ui.toast(r.error, 'warn'); g.audio.sfx('error'); } this.renderGarage(); });
    $$('#garage-body [data-out]').forEach((b) => (b.onclick = () => go(V.retrieve(V.get(b.dataset.out), gs))));
    $$('#garage-body [data-in]').forEach((b) => (b.onclick = () => go(V.store(V.get(b.dataset.in), gs))));
    $$('#garage-body [data-menu]').forEach((b) => (b.onclick = () => this.open(V.get(b.dataset.menu), 'repair')));
    $('#gar-list').onclick = () => this.openList();
  }
  /* ---------------- Part 22: My Vehicles (every vehicle you own, any island) ---------------- */
  toggleList() { if (this.ui.openWindow === 'panel-garage' && this.listMode) this.ui.closeWindow(); else this.openList(); }
  openList() { this.listMode = true; this.gs = null; this.ui.openWin('panel-garage'); this.game.audio.sfx('open'); this.renderList(); }
  renderList() {
    const V = this.V, g = this.game, p = g.player, here = g.world.def.id;
    const list = V.owned();
    const garages = V.garages();
    $('#garage-title').textContent = '🚗 MY VEHICLES & GARAGES';
    const where = (o) => {
      if (o.st.garage) return '🅿 in a garage';
      if (o.st.island !== here) return `on ${esc((ISLANDS.find((i) => i.id === o.st.island) || {}).name || o.st.island)}`;
      if (!o.pos) return 'here';
      const d = Math.round(V3.dist2D(o.pos, p.pos));
      return `${d} m ${g.ui.map.cardinal ? g.ui.map.cardinal(o.pos) : ''}`;
    };
    $('#garage-body').innerHTML = `<div class="list">${list.map((o) => { const T = VEHICLE_TYPES[o.st.type], S = V.status({ st: o.st }); return `<div class="li"><span style="font-size:22px">${T.kind === 'boat' ? (T.power === 'paddle' ? '🛶' : '⛵') : T.power === 'pedal' ? '🚲' : T.lean ? '🏍' : '🚙'}</span><div class="grow"><b>${esc(T.name)}</b> <span class="tag ${S.usable ? 'good' : ''}">${S.label}</span><div class="small muted">${where(o)} · body ${Math.round(o.st.body)}%${T.power === 'fuel' ? ` · engine ${Math.round(o.st.engine)}% · fuel ${Math.floor(o.st.fuel)}/${T.fuelCap} L` : ''}${o.st.ownerOnly ? ' · 🔒 owner only' : ''}</div></div>
      <button class="btn-sm" data-track="${o.id}" ${o.pos || o.st.island !== here ? '' : 'disabled'}>📍 TRACK</button>${o.here ? `<button class="btn-sm" data-menu="${o.id}">MENU</button>` : ''}</div>`; }).join('') || '<div class="li muted">You don\'t own a vehicle yet. Restore one you find, claim a restored one, or craft a Bicycle or Canoe at a workbench.</div>'}</div>
      <div class="sub-title" style="margin-top:12px">GARAGES ON THIS ISLAND</div><div class="list">${garages.map((s) => `<div class="li"><span style="font-size:22px">🅿</span><div class="grow"><b>${esc(s.piece.name)}</b><div class="small muted">${V.storedIn(s).length}/${s.piece.garage} stored · ${Math.round(V3.dist2D(s.pos, p.pos))} m away</div></div><button class="btn-sm" data-gps="${s.id}">📍 GPS</button></div>`).join('') || '<div class="li muted">No garage yet — build a Vehicle Garage from the Build menu (Structures).</div>'}</div>`;
    $$('#garage-body [data-track]').forEach((b) => (b.onclick = () => {
      const o = list.find((x) => x.id === b.dataset.track), T = VEHICLE_TYPES[o.st.type];
      if (o.st.island !== here) g.explore.setWaypoint(o.st.pos || [0, 0, 0], T.name, { island: o.st.island });
      else g.explore.setWaypoint(o.pos, T.name);
      g.stats('vehicles_tracked', 1);
    }));
    $$('#garage-body [data-menu]').forEach((b) => (b.onclick = () => this.open(V.get(b.dataset.menu))));
    $$('#garage-body [data-gps]').forEach((b) => (b.onclick = () => { const s = garages.find((x) => x.id === b.dataset.gps); g.explore.setWaypoint(s.pos, 'Garage'); }));
  }

  /* ---------------- driving HUD ---------------- */
  hud(on) {
    $('#vehicle-hud').classList.toggle('hidden', !on);
    $('#scr-game').classList.toggle('driving', on);
  }
  updateHud(v, S, running, hand) {
    const now = performance.now();
    if (this._hudT && now - this._hudT < 100) return;
    this._hudT = now;
    const V = this.V, T = V.type(v), st = v.st, motor = T.power === 'fuel', p = this.game.player;
    const mph = this.game.save.settings.vehSpeedUnit === 'mph';
    const spd = Math.round(Math.abs(v.speed) * (mph ? 2.237 : 3.6));
    const gear = motor && !running ? (V.stalled ? 'STALL' : 'OFF') : v.speed < -0.2 ? 'R' : Math.abs(v.speed) < 0.2 ? 'N' : 'D';
    const low = motor && st.fuel / T.fuelCap <= VEH_RULES.lowFuel[0];
    const flats = T.kind === 'boat' ? 0 : V.flats(v);
    const minTire = T.kind !== 'boat' && st.wheels ? Math.min(...st.wheelHp.slice(0, st.wheels)) : null;
    $('#vehicle-hud').innerHTML = `<div class="vh-speed"><b>${spd}</b><small>${mph ? 'mph' : 'km/h'}</small><span class="vh-gear ${gear === 'OFF' || gear === 'STALL' ? 'warn' : ''}">${gear}</span>${hand ? '<span class="vh-hb">HANDBRAKE</span>' : ''}${v.air ? '<span class="vh-hb">AIRBORNE</span>' : ''}</div>
      <div class="vh-bars">${motor ? `<div class="${low ? 'vh-low' : ''}">${this.bar('⛽', st.fuel, T.fuelCap, 'L', 20)}</div>` : this.bar('💪', p.stamina || 0, p.stamMax || 100, '%', 25)}${this.bar(T.kind === 'boat' ? 'Hull' : 'Body', st.body, 100)}${motor ? this.bar('Engine', st.engine, 100) + this.bar('🔋', st.battery || 0, 100) : ''}${minTire !== null ? this.bar('Tires', minTire, 100, '%', 25) : ''}</div>
      ${flats ? '<div class="vh-warn">🛞 FLAT TIRE — slower, pulls to one side</div>' : ''}${low ? `<div class="vh-warn">⛽ LOW FUEL — ${Math.floor(st.fuel)} L</div>` : ''}${motor && st.engine < VEH_RULES.stallBelow ? '<div class="vh-warn">⚙ ENGINE WORN — may stall</div>' : ''}
      <div class="vh-keys"><kbd>${kbk('vAccel')}</kbd>/<kbd>${kbk('vBrake')}</kbd> drive · <kbd>${kbk('vLeft')}</kbd>/<kbd>${kbk('vRight')}</kbd> steer · <kbd>${kbk('vHandbrake')}</kbd> handbrake${motor ? ` · <kbd>${kbk('vEngine')}</kbd> engine` : ''} · <kbd>${kbk('vHorn')}</kbd> horn · <kbd>${kbk('vLookBack')}</kbd> look back · <kbd>${kbk('vExit')}</kbd> exit</div>`;
  }
}

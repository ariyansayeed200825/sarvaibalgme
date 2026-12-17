/* =========================================================
   UIManager: screen transitions, lobby panels, character &
   island selection UI, HUD, inventory / crafting / storage
   (drag & drop), build menu, pause, settings, toasts.
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const kbk = (a) => (typeof KEY_NAME !== 'undefined' && window.game && window.game.save ? KEY_NAME(window.game.save.settings.keys[a]) : a); // Part 13: current key of an action
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

class UIManager {
  constructor(game) {
    this.game = game;
    this.screen = 'startup';
    this.icons = {};
    this.openWindow = null;
    this.invTab = 'bag';
    this.storage = null;
    this.selSlot = null;
    this.drag = null;
    this._bind();
    this.notify = new NotifyUI(this); // Part 11: notification center
    this.prog = new ProgressionUI(this); // Part 12: progression window, HUD level chip, popups
    this.store = new StoreUI(this); // Part 14: store, locker, collection, daily, season, wallet, emote wheel
    this.social = new SocialUI(this);
    this.npc = new NpcUI(this);
    this.look = new AppearanceUI(this); // Part 20
    this.combat = new CombatUI(this); // Part 21
    this.vehicle = new VehicleUI(this);
    this.map = new MapUI(this);
    this.alerts = new ThreatUI(this);
    this.weather = new WeatherUI(this); // Part 16
    this.defense = new DefenseUI(this); // Part 17
    this.territory = new TerritoryUI(this); // Part 18
    this.market = new MarketUI(this); // Part 23/24
    this.expedition = new ExpeditionUI(this); // Parts 25/26
    this.farm = new FarmUI(this);
    this.inv = new InventoryUI(this);
    this.story = new StoryUI(this);
    this.loot = { open: (src) => this.inv.openLoot(src) };
    this.settings = new SettingsUI(this); // Part 13: settings window
    this.minimap = new MiniMapUI(this);   // Part 13: mini-map
    this.notifier = new Notifier(this);   // Parts 27/28: spotlight queue + notification feed
    this.account = new AccountUI(this);   // Parts 29–31: account, sign-in, cloud saves
    this.match = new MatchUI(this);       // Parts 29–31: matchmaking, roster, match loot, connection chip
    this.refreshKeyHints();
  }
  vehicleHud(on) { this.vehicle.hud(on); }
  updateVehicleHud(v, S, running, hand) { this.vehicle.updateHud(v, S, running, hand); }
  get save() { return this.game.save; }
  get profile() { return this.game.save.profile; }

  /* ------------------------------------------------ screens */
  show(name, instant = false) {
    return new Promise((resolve) => {
      const swap = () => {
        $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'scr-' + name));
        this.screen = name;
        resolve();
      };
      if (instant) return swap();
      const f = $('#fade');
      f.classList.add('on');
      setTimeout(() => { swap(); setTimeout(() => f.classList.remove('on'), 60); }, 460);
    });
  }
  toast(msg, kind = 'info', big = false) {
    // Part 13: notification level (warnings, danger and big messages always show) and translation
    const lvl = this.save.settings.notifyLevel;
    if (lvl === 'important' && kind === 'info' && !big) return;
    if (lvl === 'minimal' && !big && !['warn', 'bad', 'danger'].includes(kind)) return;
    const t = document.createElement('div');
    t.className = 'toast ' + kind + (big ? ' big' : '');
    t.textContent = L.tr(String(msg));
    $('#toasts').appendChild(t);
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
    setTimeout(() => t.remove(), 3300);
  }
  feedback(items) {
    for (const id in items) {
      const q = items[id];
      if (!q) continue;
      const el = document.createElement('div');
      el.className = 'fb';
      el.innerHTML = `<img src="${this.icon(id)}"><span>+${q} ${esc(ITEMS[id].name)}</span>`;
      $('#feedback').appendChild(el);
      setTimeout(() => el.remove(), 2500);
    }
  }
  /* ------------------------------------------------ icons (rendered from 3D models) */
  renderIcon(key, modelName, level = 1) {
    const g = this.game, r = g.iconRenderer;
    r.canvas.width = 128; r.canvas.height = 128;
    const mesh = g.iconModels.get('icon_' + modelName + '_' + level, () => Models.levelize(Models[modelName](), level));
    const root = new Node();
    const n = root.add(new Node(mesh, { rot: [0.2, 0.7, 0] }));
    root.updateWorld();
    const c = M4.transformPoint(n.world, mesh.center), rad = mesh.radius;
    const env = r.env;
    Object.assign(env, { sunDir: V3.norm([0.5, 0.8, 0.6]), skySun: [0, -1, 0], sunCol: [1.5, 1.45, 1.4], skyAmb: [0.6, 0.65, 0.75], groundAmb: [0.35, 0.3, 0.28], night: 0, fogNear: 1000, fogFar: 2000,
      zenith: [0.08, 0.14, 0.2], horizon: [0.08, 0.14, 0.2], fogCol: [0.08, 0.14, 0.2] });
    r.points = [];
    const dist = rad / Math.tan(0.35) * 1.05;
    r.render(root, { pos: [c[0] + dist * 0.55, c[1] + dist * 0.45, c[2] + dist * 0.7], target: c, fov: 0.7, near: 0.01, far: 100 }, { noShadow: true });
    // knock out background to transparent
    const out = document.createElement('canvas');
    out.width = 128; out.height = 128;
    const ctx = out.getContext('2d');
    ctx.drawImage(r.canvas, 0, 0);
    const img = ctx.getImageData(0, 0, 128, 128), d = img.data;
    const br = d[0], bg = d[1], bb = d[2];
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - br) < 6 && Math.abs(d[i + 1] - bg) < 6 && Math.abs(d[i + 2] - bb) < 6) d[i + 3] = 0;
    ctx.putImageData(img, 0, 0);
    this.icons[key] = out.toDataURL('image/png');
    return this.icons[key];
  }
  icon(id) {
    if (this.icons[id]) return this.icons[id];
    const it = ITEMS[id];
    if (it) return this.renderIcon(id, it.model);
    const bp = BUILD_PIECES.find((b) => b.id === id);
    if (bp) return this.renderIcon(id, bp.model, bp.level || 1);
    return '';
  }

  /* ------------------------------------------------ bindings */
  _bind() {
    const g = this.game;
    document.addEventListener('mouseover', (e) => { if (e.target.closest && e.target.closest('button')) g.audio.sfx('hover'); });
    $('#btn-start').onclick = () => g.startIntro();
    $('#btn-skip-intro').onclick = () => g.finishIntro();
    // lobby
    $('#btn-play').onclick = () => { g.audio.sfx('open'); this.openPlay(); };
    $$('#scr-lobby [data-panel]').forEach((b) => (b.onclick = () => { g.audio.sfx('open'); this.openLobbyPanel(b.dataset.panel); }));
    // windows close
    $$('[data-close]').forEach((b) => (b.onclick = () => this.closeWindow()));
    // character screen
    $('#outfit-prev').onclick = () => { g.characters.cycleOutfit(-1); this.renderCharacter(); };
    $('#outfit-next').onclick = () => { g.characters.cycleOutfit(1); this.renderCharacter(); };
    $('#char-name').oninput = (e) => (g.characters.sel.name = e.target.value);
    $('#char-zoom').oninput = (e) => (g.characters.zoom = e.target.value / 100);
    $('#char-back').onclick = () => g.goLobby();
    $('#char-confirm').onclick = () => {
      if (!g.characters.confirm()) { this.toast('That outfit or accessory is locked. Buy it in the Shop.', 'warn'); g.audio.sfx('error'); return; }
      g.audio.sfx('click');
      if (this.flow === 'newgame') g.goIsland();
      else { this.toast('Survivor saved', 'good'); g.goLobby(); }
    };
    // island screen
    $('#island-back').onclick = () => g.goCharacter('newgame');
    $('#island-deploy').onclick = () => {
      const id = this.selIsland;
      if (!g.islands.isUnlocked(id)) { this.toast('This island is locked.', 'warn'); g.audio.sfx('error'); return; }
      g.audio.sfx('click');
      this.openSlotPicker('new', id);
    };
    // hud
    $('#hud-inv').onclick = () => this.toggleInventory();
    $('#hud-build').onclick = () => this.toggleBuildMenu();
    $('#hud-menu').onclick = () => this.openPause();
    $$('#panel-inventory .tab').forEach((t) => (t.onclick = () => { this.invTab = t.dataset.tab; this.game.audio.sfx('click'); this.renderInventory(); }));
    $('#inv-sort').onclick = () => { this.game.inventory.sortBag($('#inv-sortmode').value); this.selSlot = null; this.toast(`Inventory sorted by ${$('#inv-sortmode').value}`, 'info'); };
    $('#st-deposit').onclick = () => { if (this.storage && this.storage.remote) return this._remoteBulk('matching'); const inv = this.game.inventory, ids = new Set(this.storage.slots.filter(Boolean).map((x) => x.id)); const n = inv.transferAll(inv.bag, this.storage, ids.size ? ids : null); this.toast(n ? `Deposited ${n} stack(s)` : 'Nothing matching to deposit', n ? 'good' : 'warn'); };
    $('#st-depall').onclick = () => { if (this.storage && this.storage.remote) return this._remoteBulk('all'); const inv = this.game.inventory; const keep = new Set(inv.bag.slots.slice(0, 6)); const ids = null; let n = 0; for (let i = 6; i < inv.bag.size; i++) { const s = inv.bag.slots[i]; if (s && this.storage.addStack(s)) { inv.bag.slots[i] = null; n++; } } inv.changed(); this.toast(n ? `Stored ${n} stack(s) (hotbar kept)` : 'Storage full or nothing to store', n ? 'good' : 'warn'); };
    $('#st-take').onclick = () => { if (this.storage && this.storage.remote) return this._remoteBulk('take'); const inv = this.game.inventory; const n = inv.transferAll(this.storage, inv.bag); this.toast(n ? `Took ${n} stack(s)` : 'Inventory full', n ? 'good' : 'warn'); };
    $('#hud-journal').onclick = () => this.openJournal();
    $('#hud-social').onclick = () => this.social.open();
    $('#hud-map').onclick = () => this.map.toggle();
    $('#lobby-net').onclick = () => { g.audio.sfx('open'); this.social.open('play'); };
    $$('#panel-journal [data-jt]').forEach((t) => (t.onclick = () => { this.journalTab = t.dataset.jt; this.game.audio.sfx('click'); this.renderJournal(); }));
    $('#bd-rotl').onclick = () => this.game.building.rotate(-1);
    $('#bd-rotr').onclick = () => this.game.building.rotate(1);
    $('#bd-grid').onclick = () => this.game.building.toggleGrid();
    $('#bd-place').onclick = () => this.game.building.confirm();
    $('#bd-cancel').onclick = () => { this.game.building.cancel(); this.renderBuildDock(); };
    $('#bd-toggle').onclick = () => this.game.building.openCatalog(!this.game.building.catalogOpen);
    $('#bd-exit').onclick = () => this.game.building.exitMode();
    // pause
    $('#pause-resume').onclick = () => this.closeWindow();
    $('#pause-save').onclick = () => { const ok = g.saveGame(); this.toast(ok ? `Game saved to slot ${g.slot + 1}` : 'Save failed', ok ? 'good' : 'warn'); };
    $('#pause-load').onclick = () => this.openSlotPicker('load');
    $('#pause-settings').onclick = () => this.openSettings();
    $('#pause-controls').onclick = () => this.openSettings('controls');
    $('#pause-territory').onclick = () => this.territory.open(); // Part 18
    $('#pause-market').onclick = () => this.market.open(); // Part 23/24
    $('#pause-expedition').onclick = () => this.expedition.open(); // Parts 25/26
    $('#pause-camp').onclick = () => this.npc.openCamp(); // Part 19
    $('#pause-look').onclick = () => this.look.open(); // Part 20
    $('#pause-combat').onclick = () => this.combat.open(); // Part 21
    $('#pause-vehicles').onclick = () => this.vehicle.openList(); // Part 22
    // two-platform builds: the installed Android / Windows app can close itself (the browser version cannot)
    if (Platform.desktopApp || Platform.nativeAndroid) { $('#pause-exit').classList.remove('hidden'); $('#pause-exit').onclick = () => g.platform.exit(); }
    $('#pause-quit').onclick = () => { g.saveGame(); this.closeWindow(true); g.goLobby(); };
    $('#death-respawn').onclick = () => { this.closeWindow(true); g.respawn(); };
    $('#death-load').onclick = () => { this.closeWindow(true); g.loadSlot(g.slot); };
    $('#death-quit').onclick = () => { this.closeWindow(true); g.goLobby(); };
    // drag & drop
    document.addEventListener('pointermove', (e) => this._dragMove(e));
    document.addEventListener('pointerup', (e) => this._dragEnd(e));
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    // character preview rotate / zoom
    const cv = $('#gl');
    let rot = null;
    cv.addEventListener('pointerdown', (e) => { if (this.screen === 'character') rot = e.clientX; });
    window.addEventListener('pointerup', () => (rot = null));
    window.addEventListener('pointermove', (e) => { if (rot !== null && this.screen === 'character') { g.characters.previewYaw += (e.clientX - rot) * 0.01; rot = e.clientX; } });
    cv.addEventListener('wheel', (e) => {
      if (this.screen === 'character') { g.characters.zoom = MathU.clamp(g.characters.zoom + Math.sign(e.deltaY) * 0.08, 0, 1); $('#char-zoom').value = g.characters.zoom * 100; }
    }, { passive: true });
  }

  /* ------------------------------------------------ generic window */
  openWin(id) {
    if (this.openWindow && this.openWindow !== id) $('#' + this.openWindow).classList.add('hidden');
    $('#' + id).classList.remove('hidden');
    this.openWindow = id;
    document.body.classList.add('win-open'); // QA: story cards wait under open windows
    this.game.releasePointer();
  }
  closeWindow(silent) {
    if (!this.openWindow) return;
    const id = this.openWindow;
    if (id === 'panel-settings' && !this.settings.beforeClose()) return; // Part 13: unsaved changes → ask
    $('#' + id).classList.add('hidden');
    this.openWindow = null;
    document.body.classList.remove('win-open');
    if (id === 'panel-inventory') { this.storage = null; this.craftStation = null; this._tip(null); this.inv.splitOpen = false; }
    if (id === 'panel-loot') this.inv.loot = null;
    if (!silent) this.game.audio.sfx('close');
    if (this.onModalClose) { const f = this.onModalClose; this.onModalClose = null; f(); }
  }
  blocksInput() { return !!this.openWindow || !!(this.game.cine && this.game.cine.active && this.game.cine.active.camera); }
  rareFind(id, first) { this.inv.rareFind(id, first); }
  modal(title, html, setup) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    this.openWin('modal');
    if (setup) setup($('#modal-body'));
  }

  /* ------------------------------------------------ lobby */
  refreshLobby() {
    const p = this.profile;
    $('#lobby-name').textContent = p.name;
    $('#lobby-welcome').textContent = p.name;
    $('#lobby-avatar').textContent = p.name.charAt(0).toUpperCase();
    $('#lobby-level').textContent = p.level;
    $('#cur-energy').textContent = p.energy;
    $('#cur-coins').textContent = p.coins.toLocaleString();
    $('#cur-gems').textContent = p.gems.toLocaleString();
    $('#daily-dot').classList.toggle('hidden', !this.game.dailyAvailable());
    const ready = MISSIONS.filter((m) => !p.missionsClaimed.includes(m.id) && (p.stats[m.stat] || 0) >= m.goal).length;
    $('#lobby-mission-sub').textContent = ready ? `${ready} READY TO CLAIM` : `${p.missionsClaimed.length}/${MISSIONS.length} COMPLETE`;
  }
  openLobbyPanel(name) {
    $$('.lobby-nav .nav').forEach((n) => n.classList.toggle('active', n.dataset.panel === name || (name === 'home' && n.dataset.panel === 'home')));
    this.onModalClose = () => $$('.lobby-nav .nav').forEach((n) => n.classList.toggle('active', n.dataset.panel === 'home'));
    switch (name) {
      case 'home': this.closeWindow(true); break;
      case 'character': this.game.goCharacter('edit'); break;
      case 'settings': this.openSettings(); break;
      case 'profile': this.openProfile(); break;
      case 'shop': this.openShop(); break;
      case 'daily': this.openDaily(); break;
      case 'locker': this.game.goStore('locker'); break;
      case 'collection': this.game.goStore('collection'); break;
      case 'season': this.game.goStore('season'); break;
      case 'emotes': this.store.openWheel(); break;
      case 'missions': this.openMissions(); break;
      case 'inventory': this.openLobbyInventory(); break;
      case 'friends': this.social.open('friends'); break;
      case 'clan': this.social.open('clan'); break;
      case 'territory': this.territory.open(); break; // Part 18
      case 'market': this.market.open(); break; // Part 23/24
      case 'multiplayer': this.social.open('play'); break;
      case 'account': this.account.open(); break; // Parts 29–31
      case 'match': this.match.open(); break;
    }
  }
  openPlay() {
    const g = this.game, last = g.save.lastSlot(), slots = g.save.listSlots();
    const meta = last !== null ? slots[last] : null;
    const cont = meta ? `<button class="li" id="play-continue" style="width:100%;text-align:left"><div class="grow"><b>CONTINUE</b><small>${esc(g.islands.get(meta.island).name)} · Day ${meta.day} · ${esc(CHARACTERS.find((c) => c.id === meta.character)?.name || '')} · Slot ${last + 1}</small></div><span>▶</span></button>` : `<div class="li muted">No saved game yet.</div>`;
    this.modal('PLAY', `<div class="list">${cont}
      <button class="li" id="play-new" style="width:100%;text-align:left"><div class="grow"><b>NEW GAME</b><small>Choose survivor → choose island → spawn on the beach</small></div><span>▶</span></button>
      <button class="li" id="play-load" style="width:100%;text-align:left"><div class="grow"><b>LOAD GAME</b><small>${slots.filter(Boolean).length} of 3 slots used</small></div><span>▶</span></button></div>`, (b) => {
      if (meta) $('#play-continue', b).onclick = () => { this.closeWindow(true); g.loadSlot(last); };
      $('#play-new', b).onclick = () => { this.closeWindow(true); g.goCharacter('newgame'); };
      $('#play-load', b).onclick = () => this.openSlotPicker('load');
    });
  }
  openSlotPicker(mode, islandId) {
    const g = this.game, slots = g.save.listSlots();
    const rows = slots.map((m, i) => `<div class="li"><div class="grow"><b>SLOT ${i + 1}</b><small>${m ? `${esc(g.islands.get(m.island).name)} · Day ${m.day} · ${new Date(m.date).toLocaleString()}` : 'Empty'}</small></div>
      ${mode === 'new' ? `<button class="btn-sm" data-act="use" data-i="${i}">${m ? 'OVERWRITE' : 'START HERE'}</button>` : ''}
      ${mode === 'load' && m ? `<button class="btn-sm" data-act="load" data-i="${i}">LOAD</button><button class="btn-sm" data-act="del" data-i="${i}">DELETE</button>` : ''}</div>`).join('');
    this.modal(mode === 'new' ? 'CHOOSE SAVE SLOT' : 'LOAD GAME', `<div class="list">${rows}</div>`, (b) => {
      $$('[data-act]', b).forEach((btn) => (btn.onclick = () => {
        const i = +btn.dataset.i;
        if (btn.dataset.act === 'use') {
          if (slots[i] && !confirm(`Overwrite slot ${i + 1}?`)) return;
          this.closeWindow(true); g.newGame(islandId, i);
        } else if (btn.dataset.act === 'load') { this.closeWindow(true); g.loadSlot(i); }
        else if (btn.dataset.act === 'del') { if (confirm(`Delete slot ${i + 1}? This cannot be undone.`)) { g.save.deleteWorld(i); this.openSlotPicker('load'); } }
      }));
    });
  }
  openProfile() {
    const p = this.profile, st = p.stats;
    const pr = this.game.prog.levels.progress(), xpIn = pr.into; // Part 12 level formula
    const box = (v, l) => `<div class="stat-box"><b>${v}</b><small>${l}</small></div>`;
    this.modal('PROFILE', `<div class="row"><div class="avatar" style="width:70px;height:70px;font-size:32px">${esc(p.name.charAt(0).toUpperCase())}</div>
      <div class="grow" style="flex:1"><label class="field-label" style="margin-top:0">PLAYER NAME</label><div class="row"><input id="pf-name" class="input" maxlength="16" value="${esc(p.name)}"><button class="btn-sm" id="pf-save">SAVE</button></div>
      <div style="margin-top:8px">Level ${pr.level} <span class="muted">· ${pr.max ? 'max level' : `${xpIn}/${pr.need} XP to level ${pr.level + 1}`}</span> <button class="link-btn" id="pf-prog">🏅 PROGRESSION</button></div><div class="bar" style="margin-top:4px"><div class="bar-fill" style="width:${pr.pct * 100}%"></div></div></div></div>
      <div class="sub-title" style="margin-top:18px">LIFETIME STATS</div>
      <div class="grid4">${box(st.days, 'DAYS SURVIVED')}${box(st.structures, 'STRUCTURES')}${box(st.wood, 'WOOD')}${box(st.stone, 'STONE')}${box(st.scrap, 'SCRAP')}${box(st.crafted, 'CRAFTED')}${box(st.discoveries, 'DISCOVERIES')}${box(Math.round(st.playtime / 60) + 'm', 'PLAYTIME')}</div>
      <div class="sub-title" style="margin-top:18px">ISLANDS UNLOCKED</div><div class="tags">${p.unlockedIslands.map((i) => `<span class="tag">${esc(this.game.islands.get(i).name)}</span>`).join('')}</div>
      <div class="row" style="margin-top:18px;justify-content:space-between"><button class="btn-sm" id="pf-online">🪪 ONLINE PROFILE &amp; PRIVACY</button><button class="btn-ghost danger" id="pf-reset">RESET PROFILE</button></div>`, (b) => {
      $('#pf-online', b).onclick = () => { this.closeWindow(true); this.social.open('profile', { view: null }); };
      $('#pf-prog', b).onclick = () => { this.closeWindow(true); this.prog.show('overview'); };
      $('#pf-save', b).onclick = () => {
        const v = $('#pf-name', b).value.trim();
        if (v.length < 3) { this.toast('Name must be at least 3 characters', 'warn'); return; }
        p.name = v; this.save.saveProfile(); this.game.net.syncProfile(); this.refreshLobby(); this.toast('Name updated', 'good'); this.openProfile();
      };
      $('#pf-reset', b).onclick = () => {
        if (!confirm('Reset your profile, currencies, unlocks and stats? World saves are kept.')) return;
        this.save.profile = DEFAULT_PROFILE(); this.game.prog.load(); this.game.cos.load(); this.save.saveProfile(); this.prog.hud(); this.game.characters = new CharacterManager(this.game); this.game.refreshLobbyCharacter(); this.refreshLobby(); this.openProfile();
      };
    });
  }
  priceStr(pr) { return [pr.coins ? `◉ ${pr.coins}` : '', pr.gems ? `◆ ${pr.gems}` : ''].filter(Boolean).join(' + '); }
  /* Part 14: the shop is now the Store screen (cosmetics with a 3D preview, supplies, trader); daily is its calendar tab */
  openShop() { this.game.goStore('store', 'featured'); }
  openDaily() { this.game.goStore('daily'); }
  rewardStr(r) {
    const parts = [];
    if (r.coins) parts.push(`◉ ${r.coins}`);
    if (r.gems) parts.push(`◆ ${r.gems}`);
    if (r.items) for (const k in r.items) parts.push(`${r.items[k]}× ${ITEMS[k].name}`);
    return parts.join('<br>');
  }
  openMissions() {
    const p = this.profile;
    const rows = MISSIONS.map((m) => {
      const have = Math.min(p.stats[m.stat] || 0, m.goal), done = have >= m.goal, claimed = p.missionsClaimed.includes(m.id);
      return `<div class="li"><div class="grow"><b>${esc(m.name)}</b><small>${esc(m.desc)} · Reward: ${this.rewardStr(m.reward).replace(/<br>/g, ' ')}</small>
        <div class="bar" style="margin-top:6px;height:6px"><div class="bar-fill" style="width:${(have / m.goal) * 100}%"></div></div></div>
        <span class="muted">${have}/${m.goal}</span><button class="btn-sm" data-claim="${m.id}" ${done && !claimed ? '' : 'disabled'}>${claimed ? 'CLAIMED' : done ? 'CLAIM' : 'IN PROGRESS'}</button></div>`;
    }).join('');
    this.modal('MISSIONS', `<p class="muted">Missions track your real progress across all of your survival games.</p><div class="list">${rows}</div>`, (b) => {
      $$('[data-claim]', b).forEach((btn) => (btn.onclick = () => { this.game.claimMission(btn.dataset.claim); this.game.audio.sfx('reward'); this.refreshLobby(); this.openMissions(); }));
    });
  }
  openLobbyInventory() {
    const g = this.game, p = this.profile;
    const stash = Object.entries(p.stash).filter(([, v]) => v > 0);
    const last = g.save.lastSlot(), data = last !== null ? g.save.loadWorld(last) : null;
    const bag = data ? data.inventory.slots.filter(Boolean) : [];
    const cell = (id, q) => `<div class="slot" title="${esc(ITEMS[id].name)}: ${esc(ITEMS[id].desc)}"><img src="${this.icon(id)}"><span class="q">${q}</span></div>`;
    this.modal('INVENTORY', `<div class="sub-title">STASH (from Shop &amp; Daily Rewards)</div>
      <div class="inv-grid">${stash.length ? stash.map(([k, v]) => cell(k, v)).join('') : '<span class="muted" style="grid-column:span 6">Your stash is empty.</span>'}</div>
      <div class="row" style="margin-top:10px"><button class="btn-sm" id="stash-send" ${stash.length && data ? '' : 'disabled'}>SEND STASH TO SLOT ${last !== null ? last + 1 : '-'} BACKPACK</button><span class="muted" style="font-size:12px">${data ? '' : 'Start a game first.'}</span></div>
      <div class="sub-title" style="margin-top:18px">BACKPACK · ${data ? `SLOT ${last + 1} · ${esc(g.islands.get(data.island).name)} · DAY ${data.day}` : 'NO SAVE'}</div>
      <div class="inv-grid">${bag.length ? bag.map((s) => cell(s[0], s[1])).join('') : '<span class="muted" style="grid-column:span 6">No items.</span>'}</div>`, (b) => {
      const btn = $('#stash-send', b);
      if (btn) btn.onclick = () => { const r = g.sendStashToSave(); this.toast(r.msg, r.ok ? 'good' : 'warn'); this.openLobbyInventory(); };
    });
  }
  /* ------------------------------------------------ settings (Part 13: SettingsUI) */
  openSettings(focus) {
    this.settings.open(focus === 'controls' ? 'controls' : focus);
    if (this.screen === 'game') this.onModalClose = () => this.openPause();
  }
  /* key hints on HUD buttons follow the player's bindings */
  refreshKeyHints() {
    const K = this.save.settings.keys;
    const map = { 'hud-social': 'social', 'hud-map': 'map', 'hud-journal': 'journal', 'hud-inv': 'inventory', 'hud-build': 'build' };
    for (const id in map) { const k = document.querySelector('#' + id + ' kbd'); if (k) k.textContent = KEY_NAME(K[map[id]]); }
  }

  /* ------------------------------------------------ character screen */
  renderCharacter() {
    const C = this.game.characters, sel = C.sel;
    $('#char-list').innerHTML = CHARACTERS.map((c) => `<button class="char-item ${c.id === sel.id ? 'sel' : ''}" data-c="${c.id}"><div class="char-swatch" style="background:linear-gradient(135deg,#${c.skin.toString(16).padStart(6, '0')} 40%,#${c.outfits[0].shirt.toString(16).padStart(6, '0')} 40%)"></div><div><b>${esc(c.name)}</b><small>${esc(c.title)}</small></div></button>`).join('');
    $$('#char-list [data-c]').forEach((b) => (b.onclick = () => { C.select(b.dataset.c); if (!sel.name || CHARACTERS.some((c) => c.name === sel.name)) sel.name = C.def.name; this.renderCharacter(); }));
    const d = C.def;
    if (document.activeElement !== $('#char-name')) $('#char-name').value = sel.name || d.name;
    $('#char-bio').textContent = d.bio;
    $('#char-perk').textContent = '★ Perk: ' + d.perk;
    const o = d.outfits[sel.outfit];
    $('#outfit-name').innerHTML = `${esc(o.name)} ${C.outfitOwned(d.id, sel.outfit) ? '' : '<span class="warn">🔒 Shop</span>'}`;
    $('#acc-grid').innerHTML = ACCESSORIES.map((a) => `<button class="acc ${a.id === sel.accessory ? 'sel' : ''} ${C.accessoryOwned(a.id) ? '' : 'locked'}" data-a="${a.id}">${C.accessoryOwned(a.id) ? '' : '🔒 '}${esc(a.name)}</button>`).join('');
    $$('#acc-grid [data-a]').forEach((b) => (b.onclick = () => { C.setAccessory(b.dataset.a); this.renderCharacter(); }));
    $('#anim-row').innerHTML = ['idle', 'walk', 'run', 'jump', 'wave'].map((a) => `<button class="chip ${C.demoAnim === a ? 'sel' : ''}" data-an="${a}">${a.toUpperCase()}</button>`).join('');
    $$('#anim-row [data-an]').forEach((b) => (b.onclick = () => { C.setAnim(b.dataset.an); this.renderCharacter(); }));
    $('#light-row').innerHTML = Object.keys(PREVIEW_LIGHTS).map((l) => `<button class="chip ${C.lighting === l ? 'sel' : ''}" data-l="${l}">${l.toUpperCase()}</button>`).join('');
    $$('#light-row [data-l]').forEach((b) => (b.onclick = () => { C.lighting = b.dataset.l; this.game.applyPreviewLighting(); this.renderCharacter(); }));
    $('#char-confirm').textContent = this.flow === 'newgame' ? 'CONFIRM SURVIVOR ▶' : 'SAVE SURVIVOR ✓';
    $('#char-confirm').disabled = !C.validSelection();
    $('#char-zoom').value = C.zoom * 100;
  }

  /* ------------------------------------------------ island screen */
  renderIslands() {
    const g = this.game, I = g.islands;
    if (!this.selIsland) this.selIsland = this.profile.island || 'desert';
    $('#island-grid').innerHTML = ISLANDS.map((isl) => {
      const un = I.isUnlocked(isl.id);
      return `<button class="isl ${isl.id === this.selIsland ? 'sel' : ''} ${un ? '' : 'locked'}" data-i="${isl.id}"><img src="${I.previews[isl.id] || ''}" alt=""><div class="meta"><b>${esc(isl.name.toUpperCase())}</b><div class="stars">${'★'.repeat(isl.difficulty)}${'☆'.repeat(5 - isl.difficulty)}</div></div>${un ? '' : '<span class="lock">🔒 LOCKED</span>'}</button>`;
    }).join('');
    $$('#island-grid [data-i]').forEach((b) => (b.onclick = () => { this.selIsland = b.dataset.i; g.audio.sfx('click'); this.renderIslands(); }));
    const isl = I.get(this.selIsland), un = I.isUnlocked(isl.id), pr = I.progressFor(isl);
    $('#island-detail').innerHTML = `<img src="${I.previews[isl.id] || ''}"><h2>${esc(isl.name.toUpperCase())}</h2><div class="stars">Difficulty ${'★'.repeat(isl.difficulty)}${'☆'.repeat(5 - isl.difficulty)}</div>
      <label class="field-label">ENVIRONMENT</label><div>${esc(isl.env)}</div>
      <label class="field-label">RESOURCES</label><div class="tags">${isl.resources.map((r) => `<span class="tag">${esc(r)}</span>`).join('')}</div>
      <label class="field-label">UNLOCK REQUIREMENT</label><div class="${un ? 'good' : 'warn'}">${un ? '✓ Unlocked' : '🔒 ' + esc(isl.unlockText)}</div>
      ${pr.parts.map((p) => `<div class="req"><small class="muted">${p.label}: ${Math.min(p.have, p.need)}/${p.need}</small><div class="bar"><div class="bar-fill" style="width:${Math.min(1, p.have / p.need) * 100}%"></div></div></div>`).join('')}`;
    $('#island-deploy').disabled = !un;
  }

  /* ------------------------------------------------ HUD */
  hudReset() { this._hud = {}; this._compass = false; this._eqKey = ''; }
  _slotHtml(s, i, prefix, sel) {
    const inv = this.game.inventory;
    const it = s ? ITEMS[s.id] : null;
    const eq = s && inv.equippedTool === s;
    const dim = s && prefix !== 'hb' && ((this.invCat && this.invCat !== 'all' && it.category !== this.invCat) || !this.inv.matches(s));
    const dur = s && s.dur !== undefined ? s.dur / it.durability : null;
    return `<div class="slot ${s ? 'r-' + it.rarity : ''} ${sel ? 'sel' : ''} ${eq ? 'equipped' : ''} ${dim ? 'dim' : ''} ${prefix === 'bag' && i < 6 ? 'hot' : ''}" data-c="${prefix}" data-i="${i}">${prefix !== 'st' && i < 6 ? `<span class="n">${i + 1}</span>` : ''}${s ? `<img src="${this.icon(s.id)}" alt=""><span class="q">${s.qty > 1 ? s.qty : ''}</span>${dur !== null ? `<i class="dur" style="width:${Math.max(4, dur * 100)}%;background:${dur > 0.5 ? '#6be27a' : dur > 0.2 ? '#ffb347' : '#ff5b5b'}"></i>` : ''}${s.fr !== undefined && s.fr < 99.5 ? `<i class="fresh ${s.fr < FOOD_RULES.stale ? 'stale' : s.fr < 75 ? 'mid' : ''}" style="width:${Math.max(4, s.fr)}%" title="${Math.round(s.fr)} % fresh"></i>` : ''}${eq ? '<b class="eqmark">✋</b>' : ''}` : ''}</div>`;
  }
  buildHotbar() {
    const inv = this.game.inventory;
    $('#hotbar').innerHTML = [0, 1, 2, 3, 4, 5].map((i) => this._slotHtml(inv.bag.slots[i], i, 'hb', inv.selected === i)).join('');
    $$('#hotbar .slot').forEach((el) => {
      el.onclick = () => this.game.selectHotbar(+el.dataset.i);
      el.onmouseenter = (e) => this._tip(e, inv.bag.slots[+el.dataset.i]);
      el.onmouseleave = () => this._tip(null);
    });
    this._eqKey = '';
    if (this.openWindow === 'panel-inventory' && !this.drag) this.renderInventory();
  }
  /* survival HUD: throttled to ~10 updates/s, DOM written only when values change */
  updateHUD(dt) {
    const g = this.game, p = g.player;
    if (!p) return;
    this._hudT = (this._hudT || 0) + dt;
    if (this._hudT < (g.hudInterval || 0.1)) return; // Part 13: HUD refresh rate
    this.map.updateGps();
    this._hudT = 0;
    this._hud = this._hud || {};
    const stamMax = g.character.id === 'kai' ? 110 : 100;
    const vals = { health: p.health, stamina: (p.stamina / stamMax) * 100, hunger: p.hunger, thirst: p.thirst };
    for (const k in vals) {
      const v = Math.round(vals[k]);
      if (this._hud[k] === v) continue;
      const prev = this._hud[k];
      this._hud[k] = v;
      $('#hud-' + k).style.width = v + '%';
      $('#hv-' + k).textContent = v;
      $('#hud-' + k).classList.toggle('low', v < 20);
      // ghost bar lags behind drops so changes read clearly
      const gh = $('#hg-' + k);
      if (prev === undefined || v > prev) gh.style.width = v + '%';
      else { clearTimeout(gh._t); gh._t = setTimeout(() => (gh.style.width = v + '%'), 450); }
    }
    const fx = p.statusEffects.map((f) => f.id).join();
    if (fx !== this._hud.fx) {
      this._hud.fx = fx;
      $('#hud-status').innerHTML = p.statusEffects.map((f) => `<span class="fx ${f.good ? 'good' : 'bad'}" title="${esc(f.tip)}">${esc(f.label)}</span>`).join('');
    }
    if (this._hud.day !== g.dayNight.day) { this._hud.day = g.dayNight.day; $('#hud-day').textContent = g.dayNight.day; }
    $('#hud-time').textContent = g.dayNight.clockString();
    $('#hud-phase').textContent = g.dayNight.phase;
    // equipped tool panel
    const eq = g.inventory.equippedTool;
    const eqKey = eq ? eq.id + ':' + Math.ceil(eq.dur ?? 0) : 'none';
    if (eqKey !== this._eqKey) {
      this._eqKey = eqKey;
      const el = $('#hud-equip');
      if (!eq) el.innerHTML = `<div class="eq-empty">✋ Hands free <small>1-6 to equip</small></div>`;
      else {
        const it = ITEMS[eq.id], f = eq.dur !== undefined ? eq.dur / it.durability : 1;
        el.innerHTML = `<img src="${this.icon(eq.id)}" alt=""><div><b>${esc(it.name)}</b><small>${it.toolType.toUpperCase()} · ${Math.ceil(f * 100)}%</small><div class="pbar"><div style="width:${f * 100}%;background:${f > 0.5 ? '#6be27a' : f > 0.2 ? '#ffb347' : '#ff5b5b'}"></div></div></div>`;
      }
    }
    // compass with markers
    const yawDeg = ((-g.camera.yaw * 180) / Math.PI + 180 + 3600) % 360;
    if (!this._compass) {
      const dirs = ['N', '·', 'NE', '·', 'E', '·', 'SE', '·', 'S', '·', 'SW', '·', 'W', '·', 'NW', '·'];
      $('#hud-compass').innerHTML = [...dirs, ...dirs, ...dirs].map((d) => `<span class="${d.length === 1 && d !== '·' ? 'c' : ''}">${d}</span>`).join('');
      this._compass = true;
    }
    $('#hud-compass').style.left = 130 - 15 - (yawDeg / 22.5) * 30 - 16 * 30 + 'px';
    const marks = [];
    const rev = g.npcs ? g.npcs.revealed : [];
    const known = g.world.locations.filter((l) => l.camp || p.discovered.includes(l.id) || rev.includes(l.id) || (g.progress.isUnlocked('explorer') && g.inventory.count('map_piece') > 0));
    for (const l of known) marks.push({ pos: l.pos, icon: l.camp ? '⛺' : l.spring ? '💧' : p.discovered.includes(l.id) ? '◆' : '❔', name: l.name });
    const fire = g.building.structures.find((s) => s.type === 'campfire' && s.done);
    if (fire) marks.push({ pos: fire.pos, icon: '🔥', name: 'Camp' });
    for (const l of g.world.locations) if (l.def && (g.explore.isRevealed(l.id)) && !p.discovered.includes(l.id)) marks.push({ pos: l.pos, icon: '❔', name: 'Unexplored place' });
    for (const v of g.vehicles.list) if (v.st.found && v !== g.vehicles.driving) marks.push({ pos: v.pos, icon: g.vehicles.type(v).kind === 'boat' ? '⛵' : '🚙', name: g.vehicles.type(v).name });
    const wp = g.explore.s.waypoint;
    if (wp && wp.island === g.explore.island) marks.push({ pos: wp.pos, icon: '🚩', name: wp.label });
    $('#hud-marks').innerHTML = marks.map((m) => {
      const b = (Math.atan2(m.pos[0] - p.pos[0], -(m.pos[2] - p.pos[2])) * 180) / Math.PI;
      let d = ((b - yawDeg + 540) % 360) - 180;
      if (Math.abs(d) > 60) return '';
      const dist = Math.round(V3.dist2D(m.pos, p.pos));
      return `<span class="mk" style="left:${130 + (d / 22.5) * 30}px" title="${esc(m.name)}">${m.icon}<small>${dist}m</small></span>`;
    }).join('');
  }
  statPopups(before, p) {
    for (const k of ['health', 'hunger', 'thirst']) {
      const d = Math.round(p[k] - before[k]);
      if (!d) continue;
      const row = $(`.hstat[data-k="${k}"]`);
      if (!row) continue;
      const el = document.createElement('span');
      el.className = 'pop ' + (d > 0 ? 'up' : 'down');
      el.textContent = (d > 0 ? '+' : '') + d;
      row.appendChild(el);
      setTimeout(() => el.remove(), 1400);
    }
  }
  /* prompt: object name, detail, and one line per action with its key */
  setPrompt(t) {
    const el = $('#hud-prompt');
    // Part 13: interaction hints (full / minimal / off), clear prompts, translated labels, touch shows the button
    if (!t || this.save.settings.hints === 'off') { if (!el.classList.contains('hidden')) el.classList.add('hidden'); this._promptHtml = ''; return; }
    el.classList.remove('hidden');
    const touch = this.game.touch && this.game.touch.active;
    const key = (c) => (touch ? (c === this.save.settings.keys.interact ? '✋' : c === this.save.settings.keys.alt ? 'Q' : KEY_NAME(c)) : KEY_NAME(c));
    const html = `<div class="pr-name">${esc(L.tr(t.name))}${t.detail ? `<small>${esc(L.tr(t.detail))}</small>` : ''}</div>
      ${t.actions.map((a) => `<div class="pr-act ${a.disabled ? 'off' : ''}"><kbd>${esc(key(a.key))}</kbd>${esc(L.tr(a.label))}</div>`).join('')}
      ${t.hint ? `<div class="pr-hint">${esc(L.tr(t.hint))}</div>` : ''}`;
    if (html !== this._promptHtml) { this._promptHtml = html; el.innerHTML = html; }
  }
  setProgress(text, frac) {
    const el = $('#hud-progress');
    if (!text) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    $('#hud-progress-text').textContent = text;
    $('#hud-progress-bar').style.width = Math.round(frac * 100) + '%';
  }
  renderObjectives() {
    const P = this.game.progress, ch = P.currentChapter(), el = $('#hud-objectives');
    if (!el) return;
    const cc = $('#hud-chapter');
    if (cc && this.game.story && this.game.dayNight) { const C = chapterOfDay(this.game.dayNight.day); const T = this.game.story.tr && this.game.story.tr('ch', C.n); cc.textContent = `${L.lang === 'de' ? 'KAP' : L.lang === 'bn' ? 'অধ্যায়' : 'CH'} ${C.n} · ${T ? T[0] : C.name}`; } // Parts 27/28
    let html = !ch ? '<div class="ob-title">All objectives complete</div>' : `<div class="ob-title">${esc(ch.chapter)} <small>J · Journal</small></div>` + ch.items.map((o) => {
      const have = Math.min(P.get(o.stat), o.goal), done = P.done.has(o.id);
      return `<div class="ob ${done ? 'done' : ''}"><i>${done ? '✔' : ''}</i>${esc(o.text)}${o.goal > 1 ? `<span>${have}/${o.goal}</span>` : ''}</div>`;
    }).join('');
    const Q = this.game.quests, q = Q && Q.tracked && Q.def(Q.tracked);
    if (q && this.game.player) {
      const st = Q.status(q.id), npc = this.game.npcs.get(q.npc);
      html += `<div class="ob-title quest-title">📌 ${esc(q.name)} <small>${st === 'completed' ? 'CLAIM REWARD' : esc(npc ? npc.def.name : '')}</small></div>` + q.obj.map((o, i) => {
        const have = Q.objProgress(q, o, i), goal = Q.objGoal(o), done = have >= goal;
        return `<div class="ob ${done ? 'done' : ''}"><i>${done ? '✔' : ''}</i>${esc(o.label)}${goal > 1 ? `<span>${have}/${goal}</span>` : ''}</div>`;
      }).join('');
      // quest danger indicator: objective inside a known predator territory
      const W = this.game.world;
      const tgt = q.obj.map((o) => (o.type === 'visit' || (o.type === 'loc' && o.island === W.def.id) ? W.locations.find((l) => l.id === o.loc) : null)).find(Boolean);
      const den = tgt && W.locations.find((l) => l.type === 'den' && (this.game.player.discovered.includes(l.id)) && V3.dist2D(l.pos, tgt.pos) < 60);
      if (den) html += `<div class="ob danger-ob">⚠ Near ${esc(den.name)} — predators</div>`;
    }
    el.innerHTML = html;
  }
  openJournal(tab) {
    if (this.openWindow === 'panel-journal' && !tab) { this.closeWindow(); return; }
    if (tab) this.journalTab = tab;
    this.renderJournal();
    this.openWin('panel-journal');
    this.game.audio.sfx('open');
  }
  renderJournal() {
    const jt = this.journalTab || 'objectives';
    $$('#panel-journal [data-jt]').forEach((t) => t.classList.toggle('active', t.dataset.jt === jt));
    if (jt === 'quests') { this.npc.renderQuests($('#journal-body')); return; }
    if (jt === 'wildlife') { this.alerts.renderWildlife($('#journal-body')); return; }
    if (jt === 'farm') { this.farm.renderJournal($('#journal-body')); return; }
    if (jt === 'story') { this.story.render($('#journal-body')); return; }
    const P = this.game.progress;
    const chapters = OBJECTIVES.map((ch) => `<div class="jr-ch"><h3>${esc(ch.chapter)}</h3>${ch.items.map((o) => {
      const have = Math.min(P.get(o.stat), o.goal), done = P.done.has(o.id);
      return `<div class="ob ${done ? 'done' : ''}"><i>${done ? '✔' : ''}</i>${esc(o.text)}<span>${have}/${o.goal}</span></div>`;
    }).join('')}</div>`).join('');
    const ms = Object.entries(MILESTONES).map(([id, m]) => {
      const un = P.isUnlocked(id);
      return `<div class="li ${un ? '' : 'locked'}"><div class="grow"><b>${un ? '🔓' : '🔒'} ${esc(m.name)}</b><small>${esc(m.desc)}</small><small class="${un ? 'good' : 'muted'}">Unlocks: ${esc(P.unlocksOf(id).join(', '))}</small></div></div>`;
    }).join('');
    $('#journal-body').innerHTML = `<div class="jr-grid"><div>${chapters}</div><div><div class="sub-title">PROGRESSION</div><div class="list">${ms}</div></div></div>`;
  }

  /* ------------------------------------------------ tooltip */
  _tip(e, s) {
    const t = $('#tooltip');
    if (!e || !s || this.drag) { t.classList.add('hidden'); return; }
    const it = ITEMS[s.id];
    const R = ItemDB.rarity(s.id), c = ItemDB.condition(s);
    t.innerHTML = `<b style="color:${R.color}">${esc(it.name)}</b><small><span style="color:${R.color}">${R.name}</span> · ${esc(CATEGORIES.find((c) => c.id === it.category).name)} · ${it.weight} kg${c ? ' · ' + c.label : ''}</small><p>${esc(it.desc)}</p>${this._propLines(it, s)}`;
    t.classList.remove('hidden');
    const r = e.currentTarget.getBoundingClientRect();
    t.style.left = Math.min(innerWidth - 250, r.right + 8) + 'px';
    t.style.top = Math.max(8, Math.min(innerHeight - t.offsetHeight - 8, r.top)) + 'px';
  }
  _propLines(it, s) {
    const out = [];
    if (it.eat) for (const k in it.eat) out.push(`<span class="${it.eat[k] > 0 ? 'good' : 'warn'}">${it.eat[k] > 0 ? '+' : ''}${it.eat[k]} ${k}</span>`);
    if (it.drink) for (const k in it.drink) out.push(`<span class="${it.drink[k] > 0 ? 'good' : 'warn'}">${it.drink[k] > 0 ? '+' : ''}${it.drink[k]} ${k}</span>`);
    if (it.heal) out.push(`<span class="good">+${it.heal} health</span>`);
    if (it.durability && s) out.push(`<span>Durability ${Math.ceil(s.dur)}/${it.durability}</span>`);
    // Part 23/24: freshness
    if (PERISH[it.id]) { const fr = s && s.fr !== undefined ? s.fr : 100; out.push(`<span class="${fr < FOOD_RULES.stale ? 'warn' : fr < 75 ? '' : 'good'}">🥬 ${Food.label(fr)} ${Math.round(fr)} % · spoils in ~${Math.max(1, Math.round(Food.left(it.id, fr)))} h carried</span>`); }
    else if (it.category === 'food' && !PERISH[it.id] && it.id !== 'spoiled_food') out.push('<span class="good">Keeps (never spoils)</span>');
    if (it.gather) for (const k in it.gather) out.push(`<span>${k} ×${it.gather[k]}</span>`);
    if (it.plantBonus) out.push(`<span>+${it.plantBonus} from plants</span>`);
    if (it.bagSlots) out.push(`<span>+${it.bagSlots} inventory slots · +${it.carry} kg</span>`);
    if (it.stats) for (const k in it.stats) out.push(`<span class="good">${STAT_INFO[k].name} ${STAT_INFO[k].fmt(it.stats[k])}</span>`);
    out.push(`<span class="muted">Stack ${it.stack}</span>`);
    return `<div class="props">${out.join('')}</div>`;
  }

  /* ------------------------------------------------ inventory window */
  toggleInventory(storage) {
    if (this.openWindow === 'panel-inventory' && !storage) { this.closeWindow(); return; }
    this.storage = storage || null;
    this.invTab = 'bag';
    this.craftStation = null;
    this.openWin('panel-inventory');
    this.game.audio.sfx('open');
    this.renderInventory();
  }
  openCrafting(station) {
    this.storage = null;
    this.invTab = 'craft';
    this.craftStation = station || null;
    this.openWin('panel-inventory');
    this.game.audio.sfx('open');
    this.renderInventory();
  }
  renderInventory() {
    const inv = this.game.inventory;
    this.invCat = this.invCat || 'all';
    $$('#panel-inventory .tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === this.invTab));
    const craft = this.invTab === 'craft', alt = ['wardrobe', 'quest', 'codex'].includes(this.invTab);
    $('#inv-main').classList.toggle('hidden', craft || alt);
    $('#cat-rail').classList.toggle('hidden', craft || alt);
    $('#equip-panel').classList.toggle('hidden', craft || this.invTab === 'codex' || (!!this.storage && this.invTab === 'bag'));
    $('#inv-alt').classList.toggle('hidden', !alt);
    $('#item-info').classList.toggle('hidden', craft || this.invTab === 'codex');
    $('#craft-wrap').classList.toggle('hidden', !craft);
    $('#storage-wrap').classList.toggle('hidden', !this.storage || craft || alt);
    const LE = inv.loadEffects();
    $('#inv-cap').innerHTML = `${inv.bag.used()}/${inv.bag.size} slots · ${inv.weight()}/${inv.capacity()} kg${LE.label ? ` <span class="warn">${LE.label}</span>` : ''}`;
    if (craft) { this.renderCrafting(); return; }
    if (this.invTab !== 'codex' && !(this.storage && this.invTab === 'bag')) this.inv.renderEquip();
    if (alt) { this.inv.renderAlt(this.invTab); if (this.invTab !== 'codex') this.renderItemInfo(); return; }
    $('#inv-sortmode').value = inv.sortMode;
    const wf = inv.load();
    $('#inv-weight').innerHTML = `<span>⚖ ${inv.weight()} / ${inv.capacity()} kg</span><div class="pbar"><div style="width:${Math.min(100, wf * 100)}%;background:${wf > 1.5 ? 'var(--red)' : wf > 1 ? 'var(--orange)' : 'var(--cyan)'}"></div></div><small class="muted">${LE.label ? `${LE.label}: ${Math.round((1 - LE.speed) * 100)} % slower${LE.noSprint ? ', cannot sprint' : ''}` : 'Light load'}</small>`;
    const counts = {};
    for (const s of inv.bag.slots) if (s) counts[ITEMS[s.id].category] = (counts[ITEMS[s.id].category] || 0) + 1;
    $('#cat-rail').innerHTML = [{ id: 'all', name: 'All', icon: '▦' }, ...CATEGORIES].map((c) => `<button class="cat ${this.invCat === c.id ? 'sel' : ''}" data-cat="${c.id}" title="${c.name}"><span>${c.icon}</span>${c.name}<em>${c.id === 'all' ? inv.bag.used() : counts[c.id] || 0}</em></button>`).join('');
    $$('#cat-rail [data-cat]').forEach((b) => (b.onclick = () => { this.invCat = b.dataset.cat; this.renderInventory(); }));
    const sel = (c, i) => this.selSlot && this.selSlot.c === c && this.selSlot.i === i;
    $('#inv-grid').innerHTML = inv.bag.slots.map((s, i) => this._slotHtml(s, i, 'bag', sel('bag', i))).join('');
    if (this.storage) {
      $('#storage-grid').innerHTML = this.storage.slots.map((s, i) => this._slotHtml(s, i, 'st', sel('st', i))).join('');
      $('#storage-cap').textContent = `${this.storage.used()}/${this.storage.size}` + (this.storage.maxWeight ? ` · ${Math.round(this.storage.weight() * 10) / 10}/${this.storage.maxWeight} kg` : ''); // Part 22: vehicle load
      $('#storage-name').textContent = (this.storage.name || 'Storage').toUpperCase() + (this.storage.accept ? ` · ${this.storage.accept.join(', ')} only` : '');
      const ss = this.inv.storageStruct();
      $('#st-expand').classList.toggle('hidden', !ss || !ss.piece || !ss.piece.storage);
      $('#st-expand').disabled = !inv.count('storage_upgrade') || (ss && (ss.upgrades || 0) >= 2);
      $('#st-expand').textContent = `＋ EXPAND (${ss ? ss.upgrades || 0 : 0}/2)`;
      // Part 17: storage protection lock
      $('#st-lock').classList.toggle('hidden', !ss || !ss.piece || !ss.piece.storage);
      $('#st-lock').disabled = !inv.count('lock_kit') || (ss && (ss.lock || 0) >= DEFENSE.lockMax);
      $('#st-lock').textContent = `🔒 LOCK ${ss ? ss.lock || 0 : 0}/${DEFENSE.lockMax}${ss && ss.lock ? ` (${Math.round(Defense.protect(ss.lock) * 100)}% safe)` : ''}`;
      $('#st-lock').onclick = async () => { const s2 = this.inv.storageStruct(); if (s2) { await this.game.building.fitLock(s2); this.renderInventory(); } };
    }
    $$('#panel-inventory .slot[data-c]').forEach((el) => {
      // Part 8: shift-click = quick transfer between bag and open storage
      el.onpointerdown = (e) => { if (e.shiftKey && e.button === 0 && this.storage) { e.preventDefault(); const from = this._container(el.dataset.c); this._transfer(from, from === inv.bag ? this.storage : inv.bag, +el.dataset.i); this.renderInventory(); return; } this._dragStart(e, el); };
      el.ondblclick = () => { if (el.dataset.c === 'bag') this.useSlot(+el.dataset.i); else this._transfer(this.storage, inv.bag, +el.dataset.i); };
      el.oncontextmenu = (e) => { e.preventDefault(); const c = this._container(el.dataset.c); if (!c.remote) inv.split(c, +el.dataset.i); };
      el.onmouseenter = (e) => this._tip(e, this._container(el.dataset.c).slots[+el.dataset.i]);
      el.onmouseleave = () => this._tip(null);
    });
    this.renderItemInfo();
  }
  _container(c) { return c === 'bag' || c === 'hb' ? this.game.inventory.bag : this.storage; }
  renderItemInfo() { this.inv.renderInfo($('#item-info')); }
  _renderItemInfoOld() {
    const box = $('#item-info'), inv = this.game.inventory;
    const c = this.selSlot ? this._container(this.selSlot.c) : null;
    const s = c ? c.slots[this.selSlot.i] : null;
    if (!s) { box.innerHTML = `<div class="ii-empty"><p class="muted">Select an item to see its details.</p><p class="muted small">Double-click to use or equip · Drag to move or stack · Right-click to split</p></div>`; return; }
    const it = ITEMS[s.id], inBag = this.selSlot.c === 'bag';
    const isEq = inv.equippedTool === s;
    const btn = (id, label, cls = '') => `<button class="btn-sm ${cls}" id="${id}">${label}</button>`;
    const acts = [];
    if (inBag && (it.eat || it.drink || it.heal)) acts.push(btn('ii-use', it.drink ? 'DRINK' : it.eat ? 'EAT' : 'USE'));
    if (inBag && it.type === 'tool') acts.push(btn('ii-eq', isEq ? 'UNEQUIP' : 'EQUIP'));
    if (inBag && it.type === 'equipment') acts.push(btn('ii-eq', 'WEAR'));
    if (inBag && it.type === 'building') acts.push(btn('ii-build', 'PLACE (BUILD MENU)'));
    if (inBag && this.selSlot.i >= 6) acts.push(btn('ii-hot', 'TO HOTBAR'));
    if (inBag && this.storage) acts.push(btn('ii-store', 'STORE'));
    if (!inBag) acts.push(btn('ii-take', 'TAKE'));
    if (!c.remote) {
      if (s.qty > 1) acts.push(btn('ii-split', 'SPLIT'));
      acts.push(btn('ii-drop', s.qty > 1 ? 'DROP 1' : 'DROP'));
      if (s.qty > 1) acts.push(btn('ii-dropall', 'DROP ALL'));
      acts.push(btn('ii-del', 'DISCARD', 'danger'));
    }
    box.innerHTML = `<div class="card"><img src="${this.icon(s.id)}" alt=""><h3>${esc(it.name)}</h3>
      <div class="row"><span class="tag">${esc(CATEGORIES.find((x) => x.id === it.category).name)}</span>${isEq ? '<span class="tag good">EQUIPPED</span>' : ''}</div>
      <p>${esc(it.desc)}</p>${this._propLines(it, s)}<p class="muted small">Quantity ${s.qty} · ID ${it.id}</p></div>
      <div class="ii-acts">${acts.join('')}</div>`;
    const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f; };
    const idx = this.selSlot.i;
    on('ii-use', () => this.useSlot(idx));
    on('ii-eq', () => { const m = it.type === 'equipment' ? inv.equipBack(idx) : isEq ? inv.unequip() : inv.equip(idx); if (m) this.toast(m, 'info'); this.selSlot = null; });
    on('ii-build', () => { this.closeWindow(true); this.game.enterBuildMode(it.places); });
    on('ii-hot', () => { let t = inv.bag.slots.slice(0, 6).indexOf(null); if (t < 0) t = inv.selected; inv.move(inv.bag, idx, inv.bag, t); this.selSlot = { c: 'bag', i: t }; });
    on('ii-store', () => this._transfer(inv.bag, this.storage, idx));
    on('ii-take', () => this._transfer(this.storage, inv.bag, idx));
    on('ii-split', () => inv.split(c, idx));
    on('ii-drop', () => { this.game.dropItem(c, idx, 1); this.toast(`Dropped ${it.name}`, 'info'); });
    on('ii-dropall', () => { this.game.dropItem(c, idx); this.toast(`Dropped ${s.qty}× ${it.name}`, 'info'); this.selSlot = null; });
    on('ii-del', () => { if (confirm(`Discard ${s.qty}× ${it.name}? It will be destroyed.`)) { inv.take(c, idx); this.selSlot = null; } });
  }
  /* shared (server) storage: items move only after the server confirms */
  async _remoteBulk(kind) {
    const st = this.storage, inv = this.game.inventory;
    if (!st || st.busy) return;
    let n = 0;
    if (kind === 'take') {
      for (let i = 0; i < st.slots.length; i++) if (st.slots[i]) { if (!(await st.take(i))) break; n++; }
    } else {
      const ids = new Set(st.slots.filter(Boolean).map((x) => x.id));
      for (let i = kind === 'all' ? 6 : 0; i < inv.bag.size; i++) {
        const s = inv.bag.slots[i];
        if (!s || (kind === 'matching' && !ids.has(s.id))) continue;
        if (s === inv.equippedTool) continue;
        if (!(await st.put(inv.bag, i))) break;
        n++;
      }
    }
    this.toast(n ? `${kind === 'take' ? 'Took' : 'Stored'} ${n} stack(s) (server confirmed)` : 'Nothing moved', n ? 'good' : 'warn');
    if (this.openWindow === 'panel-inventory') this.renderInventory();
  }
  async _remoteMove(from, i, to) {
    const inv = this.game.inventory, s = from.slots[i];
    if (!s) return;
    let ok;
    if (to.remote) { if (s === inv.equippedTool) inv.unequip(); ok = await to.put(from, i); }
    else ok = await from.take(i);
    this.selSlot = null;
    if (ok) this.game.audio.sfx('pickup');
    if (this.openWindow === 'panel-inventory') this.renderInventory();
  }
  _transfer(from, to, i) {
    const inv = this.game.inventory, s = from.slots[i];
    if (!s) return;
    if (from.remote || to.remote) return this._remoteMove(from, i, to);
    if (s === inv.equippedTool) inv.unequip();
    if (!to.addStack(s)) { this.toast(to === inv.bag ? 'Inventory full' : 'Storage full', 'warn'); this.game.audio.sfx('error'); return; }
    from.slots[i] = null; this.selSlot = null; this.game.audio.sfx('pickup'); inv.changed();
  }
  useSlot(i) {
    const msg = this.game.inventory.use(i);
    if (msg) this.toast(msg, 'info');
  }
  _dragStart(e, el) {
    if (e.button !== 0) return;
    this.drag = { c: el.dataset.c, i: +el.dataset.i, x: e.clientX, y: e.clientY, moved: false, el };
  }
  _dragMove(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) {
      const s = this._container(d.c).slots[d.i];
      if (!s) { this.drag = null; return; }
      d.moved = true;
      this._tip(null);
      const gh = $('#drag-ghost');
      gh.innerHTML = `<img src="${this.icon(s.id)}"><span class="q">${s.qty > 1 ? s.qty : ''}</span>`;
      gh.classList.remove('hidden');
    }
    if (d.moved) {
      const gh = $('#drag-ghost');
      gh.style.left = e.clientX - 32 + 'px'; gh.style.top = e.clientY - 32 + 'px';
      $$('#panel-inventory .over').forEach((x) => x.classList.remove('over'));
      const over = document.elementFromPoint(e.clientX, e.clientY);
      const t = over && over.closest && over.closest('#panel-inventory .slot[data-c], #panel-inventory [data-eq], #drop-zone');
      if (t) t.classList.add('over');
    }
  }
  _dragEnd(e) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    $('#drag-ghost').classList.add('hidden');
    const inv = this.game.inventory;
    if (!d.moved) { this.selSlot = { c: d.c, i: d.i }; this.game.audio.sfx('click'); this.renderInventory(); return; }
    const over = document.elementFromPoint(e.clientX, e.clientY);
    const t = over && over.closest && over.closest('#panel-inventory .slot[data-c], #panel-inventory [data-eq], #drop-zone');
    const from = this._container(d.c);
    if (t && t.dataset.eq) { if (d.c === 'bag') this.inv.dropOnSlot(t.dataset.eq, d.i); else this.toast('Move it into your bag first', 'warn'); }
    else if (t && !t.id && (from.remote || this._container(t.dataset.c).remote)) { const to = this._container(t.dataset.c); if (to !== from) { this._remoteMove(from, d.i, to); return; } }
    else if (t && t.id === 'drop-zone') { if (from.remote) { this.toast('Take the item first, then drop it', 'warn'); this.renderInventory(); return; } const s = from.slots[d.i]; if (s && ItemDB.canDrop(s.id)) { this.game.dropItem(from, d.i); this.toast(`Dropped ${s.qty}× ${ITEMS[s.id].name}`, 'info'); } }
    else if (t) {
      inv.move(from, d.i, this._container(t.dataset.c), +t.dataset.i);
      this.selSlot = { c: t.dataset.c, i: +t.dataset.i };
      this.game.audio.sfx('pickup');
    }
    this.renderInventory();
  }

  /* ------------------------------------------------ crafting (two-pane) */
  renderCrafting() {
    const C = this.game.crafting, inv = this.game.inventory;
    const near = { workbench: C.nearStation('workbench'), campfire: C.nearStation('campfire') };
    const cats = [...new Set(RECIPES.filter((r) => !r.disabled).map((r) => r.cat))];
    if (!this.selRecipe || !C.recipe(this.selRecipe)) this.selRecipe = RECIPES[0].id;
    const list = cats.map((cat) => `<div class="rc-cat">${esc(cat)}</div>` + RECIPES.filter((r) => r.cat === cat && !r.disabled).map((r) => {
      const st = C.status(r);
      return `<button class="rc ${r.id === this.selRecipe ? 'sel' : ''} ${st.locked ? 'locked' : st.ok ? 'ready' : ''}" data-r="${r.id}"><img src="${this.icon(r.out)}" alt=""><span>${esc(ITEMS[r.out].name)}</span>${st.locked ? '<em>🔒</em>' : st.ok ? '<em class="good">●</em>' : r.station ? `<em title="${r.station}">${r.station === 'workbench' ? '🛠' : '🔥'}</em>` : ''}</button>`;
    }).join('')).join('');
    const r = C.recipe(this.selRecipe), st = C.status(r), it = ITEMS[r.out];
    const q = C.current;
    const queue = q ? `<div class="li"><img src="${this.icon(q.r.out)}" width="34"><div class="grow">Crafting ${esc(ITEMS[q.r.out].name)}… <small>${C.queue.length} in queue</small><div class="pbar"><div id="craft-prog" style="width:${(q.t / q.r.time) * 100}%"></div></div></div></div>` : '';
    const station = r.station ? `<div class="req-line ${near[r.station] ? 'have' : 'miss'}">${r.station === 'workbench' ? '🛠 Workbench' : '🔥 Lit campfire'} nearby <span>${near[r.station] ? '✓' : '✗'}</span></div>` : '<div class="req-line have">✋ Hand-crafted anywhere <span>✓</span></div>';
    $('#craft-wrap').innerHTML = `<div class="rc-list">${this.craftStation ? `<div class="station-tag">${this.craftStation === 'workbench' ? '🛠 Using workbench' : this.craftStation === 'campfire' ? '🔥 At campfire' : '🌾 ' + esc((BUILD_PIECES.find((p) => p.id === this.craftStation) || { name: this.craftStation }).name)}</div>` : ''}${list}</div>
      <div class="rc-detail"><div class="card"><img src="${this.icon(r.out)}" alt=""><h3>${esc(it.name)}${r.qty > 1 ? ` ×${r.qty}` : ''}</h3><span class="tag">${esc(CATEGORIES.find((x) => x.id === it.category).name)}</span><p>${esc(it.desc)}</p>${this._propLines(it, it.durability ? { dur: it.durability } : null)}</div>
      <div class="sub-title">REQUIRES</div>
      ${st.parts.map((p) => `<div class="req-line ${p.have >= p.need ? 'have' : 'miss'}"><img src="${this.icon(p.id)}" alt="">${esc(ITEMS[p.id].name)}<span>${p.have}/${p.need}</span></div>`).join('')}
      ${station}
      ${st.locked ? `<div class="req-line miss">🔒 ${esc(this.game.crafting.lockText(r))}</div>` : ''}
      ${!st.ok && !st.locked ? `<p class="warn small">${esc(st.why)}</p>` : ''}
      <div class="row" style="margin-top:10px"><button class="btn-primary" id="rc-craft" ${st.ok ? '' : 'disabled'}>CRAFT</button><button class="btn-sm" id="rc-craft5" ${C.status(r, 5).ok ? '' : 'disabled'}>×5</button><span class="muted small">${r.time}s</span></div>
      ${queue}</div>`;
    $$('#craft-wrap [data-r]').forEach((b) => (b.onclick = () => { this.selRecipe = b.dataset.r; this.game.audio.sfx('click'); this.renderCrafting(); }));
    const go = (n) => { const res = C.craft(r.id, n); if (!res.ok) { this.toast(res.why, 'warn'); this.game.audio.sfx('error'); } else this.game.audio.sfx('click'); this.renderCrafting(); };
    $('#rc-craft').onclick = () => go(1);
    $('#rc-craft5').onclick = () => go(5);
  }
  tickCraftUI() {
    const q = this.game.crafting.current;
    const el = $('#craft-prog');
    if (q && el) el.style.width = (q.t / q.r.time) * 100 + '%';
    if (this._lastQ !== this.game.crafting.queue.length) {
      this._lastQ = this.game.crafting.queue.length;
      if (this.openWindow === 'panel-inventory' && this.invTab === 'craft') this.renderCrafting();
      if (this.openWindow === 'panel-campfire') this.renderCampfire();
    }
  }
  /* ------------------------------------------------ build menu & campfire */
  toggleBuildMenu() { this.game.building.toggleMode(); }

  /* ------------------------------------------------ Build Mode dock */
  showBuildDock(on) {
    $('#build-dock').classList.toggle('hidden', !on);
    $('#build-keys').classList.toggle('hidden', !on);
    $('#scr-game').classList.toggle('building', on);
    if (!on) { this.setBuildInfo(null); this._bdKey = ''; }
    else this.renderBuildDock();
  }
  buildDockPieces() { return this.buildCat === 'manage' ? [] : BUILD_PIECES.filter((p) => p.cat === (this.buildCat || 'foundation')); }
  _costHtml(cost) {
    const inv = this.game.inventory;
    return Object.entries(cost).map(([k, v]) => { const h = inv.count(k); return `<span class="${h >= v ? 'cost-have' : 'cost-miss'}" title="${esc(ITEMS[k].name)}: have ${h}, need ${v}${h < v ? ` (missing ${v - h})` : ''}"><img src="${this.icon(k)}" alt="">${v}<small>/${h}</small></span>`; }).join('');
  }
  renderBuildDock() {
    const B = this.game.building, P = this.game.progress;
    if (!B.active) return;
    this.buildCat = this.buildCat || 'foundation';
    const dock = $('#build-dock');
    dock.classList.toggle('collapsed', !B.catalogOpen);
    $('#bd-tabs').innerHTML = BUILD_CATEGORIES.map((c) => `<button class="bd-tab ${this.buildCat === c.id ? 'sel' : ''}" data-bc="${c.id}"><span>${c.icon}</span>${c.name}</button>`).join('') + `<button class="bd-tab ${this.buildCat === 'manage' ? 'sel' : ''}" data-bc="manage"><span>🔧</span>Manage</button>`;
    $$('#bd-tabs [data-bc]').forEach((b) => (b.onclick = () => { this.buildCat = b.dataset.bc; this.game.audio.sfx('click'); if (b.dataset.bc === 'manage') B.selectTool('select'); this.renderBuildDock(); }));
    const pieces = this.buildDockPieces();
    $('#bd-cards').innerHTML = this.buildCat === 'manage'
      ? `<div class="bd-manage"><b>Manage structures</b><p>Aim at any of your structures to see its level and durability, then use <kbd>${kbk('bUpgrade')}</kbd> Upgrade · <kbd>${kbk('bRepair')}</kbd> Repair · <kbd>${kbk('bMove')}</kbd> Move (furniture) · <kbd>${kbk('bRemove')}</kbd> Remove.</p><p class="muted small">Level 1 Basic Wood → Level 2 Reinforced (planks + nails) → Level 3 Advanced (stone bricks + metal plates). Removing returns ${Math.round(BUILD_CONFIG.refundRatio * 100)}% of materials (100% within ${BUILD_CONFIG.fullRefundSeconds}s of placing). Pieces that support others, and storage that still holds items, are protected.</p></div>`
      : pieces.map((p, i) => {
        const un = B.pieceUnlocked(p), cost = B.cost(p), ok = un && this.game.inventory.has(cost);
        return `<button class="bd-card ${B.tool === p.id ? 'sel' : ''} ${un ? '' : 'locked'} ${ok ? '' : 'short'}" data-bp="${p.id}" title="${esc(p.desc)}"><i class="bd-num">${i + 1}</i><img src="${this.icon(p.id)}" alt=""><b>${un ? '' : '🔒 '}${esc(p.name)}</b>${p.level > 1 ? `<em class="lvl">Lv ${p.level}</em>` : ''}<div class="bd-cost">${un ? (p.decor ? '<small class="good">Free · decoration</small>' : this._costHtml(cost)) : `<small class="warn">${esc(B.lockText(p))}</small>`}</div></button>`;
      }).join('');
    $$('#bd-cards [data-bp]').forEach((b) => (b.onclick = () => { if (B.selectTool(b.dataset.bp)) this.game.audio.sfx('click'); this.renderBuildDock(); }));
    // action bar
    const m = B.mode;
    const sel = m ? m.piece : null;
    $('#bd-sel').innerHTML = sel
      ? `<img src="${this.icon(sel.id)}" alt=""><div><b>${esc(sel.name)}</b>${m.moving ? '<small>Moving (free)</small>' : `<div class="bd-cost">${this._costHtml(B.cost(sel))}</div>`}<small id="bd-valid"></small></div>`
      : `<div><b>🔧 Select / Manage</b><small>Aim at a structure · B opens the catalogue</small></div>`;
    $('#bd-grid').textContent = `▦ Grid ${B.gridSnap ? 'ON' : 'OFF'} (G)`;
    $('#bd-grid').classList.toggle('on', B.gridSnap);
    $('#bd-toggle').textContent = B.catalogOpen ? '▾ Hide catalogue (B)' : '▴ Catalogue (B)';
    ['bd-rotl', 'bd-rotr', 'bd-place', 'bd-cancel'].forEach((id) => ($('#' + id).disabled = !m));
    this._bdKey = '';
    this.setBuildStatus();
    $('#build-keys').innerHTML = m
      ? `<span><kbd>Mouse</kbd> Aim</span><span><kbd>LMB</kbd> Place</span><span><kbd>${kbk('rotate')}</kbd> Rotate · <kbd>Shift+${kbk('rotate')}</kbd> back</span><span><kbd>Wheel</kbd> Rotate</span><span><kbd>${kbk('grid')}</kbd> Grid</span><span><kbd>RMB</kbd> Cancel</span><span><kbd>${kbk('build')}</kbd> Catalogue</span><span><kbd>Esc</kbd> Exit</span>`
      : `<span><kbd>1-9</kbd> Pick piece</span><span><kbd>${kbk('bUpgrade')}</kbd> Upgrade</span><span><kbd>${kbk('bRepair')}</kbd> Repair</span><span><kbd>${kbk('bMove')}</kbd> Move</span><span><kbd>${kbk('bRemove')}</kbd> Remove</span><span><kbd>${kbk('build')}</kbd> Catalogue</span><span><kbd>Esc</kbd> Exit Build Mode</span>`;
  }
  setBuildStatus() {
    const m = this.game.building.mode, el = $('#bd-valid');
    if (!el || !m) return;
    const key = m.valid + '|' + m.reason;
    if (key === this._bdKey) return;
    this._bdKey = key;
    el.className = m.valid ? 'good' : 'warn';
    el.textContent = m.valid ? '✔ Valid placement — left-click to build' : '✖ ' + (m.reason || 'Invalid placement');
  }
  setBuildInfo(s) {
    const el = $('#build-info'), B = this.game.building;
    if (!s) { if (this._biKey) { el.classList.add('hidden'); this._biKey = ''; } return; }
    const key = s.id + '|' + Math.round(s.hp) + '|' + s.level + '|' + s.done + '|' + (s.paint || '') + '|' + Math.floor(s.progress * 20) + '|' + this.game.inventory.bag.used() + JSON.stringify(this.game.inventory.serialize().slots.length);
    if (key === this._biKey) return;
    this._biKey = key;
    const st = B.status(s), f = s.done ? s.hp / s.maxHp : s.progress;
    const up = B.upgradeCost(s), rep = B.repairCost(s), block = B.removalBlock(s), ref = B.refund(s);
    const lv = BUILD_LEVELS[s.level - 1];
    el.classList.remove('hidden');
    el.innerHTML = `<div class="bi-head"><img src="${this.icon(s.type)}" alt=""><div><b>${esc(s.piece.name)}</b><small>${esc(BUILD_CATEGORIES.find((c) => c.id === s.piece.cat).name)} · ID ${s.id}</small></div></div>
      <div class="bi-row"><span>Level</span><b>${s.piece.upgradable ? `${'★'.repeat(s.level)}${'☆'.repeat(3 - s.level)} ${esc(lv.name)}` : '—'}</b></div>
      <div class="bi-row"><span>Durability</span><b>${s.done ? `${Math.ceil(s.hp)}/${s.maxHp}` : '—'}</b></div>
      <div class="pbar"><div style="width:${f * 100}%;background:${f > 0.6 ? '#6be27a' : f > 0.3 ? '#ffb347' : '#ff5b5b'}"></div></div>
      <div class="bi-row"><span>Status</span><b class="${st.cls === 'bad' ? 'warn' : st.cls === 'good' ? 'good' : ''}">${esc(st.label)}</b></div>
      <div class="bi-act"><button class="btn-sm" id="bi-up" ${up ? '' : 'disabled'}>⬆ UPGRADE <kbd>${kbk('bUpgrade')}</kbd></button>${up ? `<div class="bd-cost">${this._costHtml(up)}</div>` : `<small class="muted">${s.piece.upgradable ? 'Max level' : 'Not upgradable'}</small>`}</div>
      <div class="bi-act"><button class="btn-sm" id="bi-rep" ${rep ? '' : 'disabled'}>🔧 REPAIR <kbd>${kbk('bRepair')}</kbd></button>${rep ? `<div class="bd-cost">${this._costHtml(rep)}</div>` : '<small class="muted">No repair needed</small>'}</div>
      ${s.piece.furniture || s.piece.snap === 'free' ? `<div class="bi-act"><button class="btn-sm" id="bi-move">✥ MOVE <kbd>${kbk('bMove')}</kbd></button><small class="muted">Free</small></div>` : ''}
      <div class="bi-act"><button class="btn-sm" id="bi-paint" ${s.done && B.ownedPaints().length ? '' : 'disabled'}>🎨 PAINT <kbd>${kbk('bPaint')}</kbd></button><small class="muted">${s.paint ? esc(COSMETIC_BY_ID[s.paint].name) : B.ownedPaints().length ? 'Unpainted' : 'Unlock paints in the Store'}</small></div>
      <div class="bi-act"><button class="btn-sm danger" id="bi-rem" ${block ? 'disabled' : ''}>✖ REMOVE <kbd>${kbk('bRemove')}</kbd></button>${block ? `<small class="warn">${esc(block)}</small>` : `<div class="bd-cost">Returns ${Object.entries(ref).map(([k, v]) => `${v} ${esc(ITEMS[k].name)}`).join(', ') || 'nothing'}</div>`}</div>`;
    $('#bi-up').onclick = () => B.upgrade(s);
    $('#bi-rep').onclick = () => B.repair(s);
    if ($('#bi-move')) $('#bi-move').onclick = () => B.startMove(s);
    $('#bi-paint').onclick = () => B.cyclePaint(s);
    $('#bi-rem').onclick = () => { if (confirm(`Remove ${s.piece.name}?`)) B.remove(s); };
  }
  openCampfire(s) {
    this.campfire = s;
    this.openWin('panel-campfire');
    this.game.audio.sfx('open');
    this.renderCampfire();
  }
  renderCampfire() {
    const s = this.campfire, C = this.game.crafting;
    if (!s) return;
    const recs = RECIPES.filter((r) => r.station === 'campfire');
    $('#campfire-body').innerHTML = `<div class="row between" style="width:520px"><div>${s.lit ? `<span class="good">🔥 Burning</span> · fuel ${Math.ceil(s.fuel / 60)} min` : '<span class="warn">Out of fuel</span>'}</div><button class="btn-sm" id="cf-fuel">ADD WOOD (+4 min) · have ${this.game.inventory.count('wood')}</button></div>
      <div class="sub-title" style="margin-top:14px">COOKING</div>
      <div class="list" style="width:520px">${recs.map((r) => { const st = C.status(r); return `<div class="recipe"><img src="${this.icon(r.out)}"><div class="grow"><b>${esc(ITEMS[r.out].name)}</b><small>${st.parts.map((p) => `<span class="${p.have >= p.need ? 'cost-have' : 'cost-miss'}">${p.need}× ${esc(ITEMS[p.id].name)} (${p.have})</span>`).join(' · ')}</small>${st.ok ? '' : `<small class="warn">${esc(st.why)}</small>`}</div><button class="btn-sm" data-cook="${r.id}" ${st.ok ? '' : 'disabled'}>COOK</button></div>`; }).join('')}
      ${C.current ? `<div class="li">Cooking ${esc(ITEMS[C.current.r.out].name)}… <div class="pbar grow"><div id="craft-prog" style="width:${(C.current.t / C.current.r.time) * 100}%"></div></div></div>` : ''}</div>`;
    $('#cf-fuel').onclick = () => { if (!this.game.building.addFuel(s)) { this.toast('Need 1 wood', 'warn'); this.game.audio.sfx('error'); } this.renderCampfire(); };
    $$('[data-cook]').forEach((b) => (b.onclick = () => { const r = C.craft(b.dataset.cook); if (!r.ok) this.toast(r.why, 'warn'); this.renderCampfire(); }));
  }
  openPause() {
    if (this.screen !== 'game') return;
    this.openWin('panel-pause');
    this.game.audio.sfx('open');
  }
}

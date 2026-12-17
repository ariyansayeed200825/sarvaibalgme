/* =========================================================
   GameManager: owns every system, runs the main loop and the
   game-flow state machine:
   startup → intro → loading → lobby → character → island →
   spawn → gameplay.
   ========================================================= */
/* class Input lives in js/managers/InputManager.js (Part 13: bindings, gamepad, touch) */

class GameManager {
  constructor() {
    this.canvas = document.getElementById('gl');
    this.save = new SaveManager();
    this.platform = new PlatformManager(this); // two-platform builds: Android / Windows layer over the one shared game
    if (this.save.firstRun && this.platform.P.mobile) this.save.settings.antialias = 'off'; // phones: no MSAA by default (battery, heat)
    this.settings = new SettingsManager(this); // Part 13: settings schema, apply, presets, device detection
    this.audio = new AudioManager();
    this.state = 'startup';
    this.slot = 0;
    this.time = 0;
    this.fpsAcc = { t: 0, n: 0 };
  }
  boot() {
    try {
      this.renderer = new Renderer(this.canvas, { antialias: this.save.settings.antialias !== 'off' });
      const off = document.createElement('canvas');
      off.width = 128; off.height = 128;
      this.iconRenderer = new Renderer(off);
      this.iconRenderer.fixed = true;
      this.iconRenderer.viewDistance = 2000;
    } catch (e) {
      const el = document.getElementById('startup-error');
      el.textContent = 'This game needs WebGL 2. Please use an up-to-date Chrome, Edge or Firefox with hardware acceleration enabled. (' + e.message + ')';
      el.classList.remove('hidden');
      document.getElementById('btn-start').disabled = true;
      return;
    }
    this.models = new ModelLibrary(this.renderer.gl);
    this.iconModels = new ModelLibrary(this.iconRenderer.gl);
    this.waterMesh = buildWaterMesh(this.renderer.gl);
    this.iconWater = buildWaterMesh(this.iconRenderer.gl, 1600, 60);
    this.input = new Input(this.canvas);
    this.settings.boot();
    this.islands = new IslandManager(this);
    this.world = new WorldManager(this);
    this.resources = new ResourceManager(this);
    this.inventory = new InventoryManager(this);
    this.crafting = new CraftingManager(this);
    this.building = new BuildingManager(this);
    this.dayNight = new DayNightManager(this);
    this.characters = new CharacterManager(this);
    this.camera = new PlayerCamera(this);
    this.progress = new ProgressionManager(this);
    this.content = new ContentManager(this); // Part 10: admin-managed content & settings (cached copy first)
    this.net = new NetworkManager(this);
    this.mp = new MultiplayerManager(this);
    this.npcs = new NPCManager(this);
    this.npcLife = new NPCLifeManager(this); // Part 19: routines, needs, work, social life, memory
    this.quests = new QuestManager(this);
    this.explore = new ExplorationManager(this);
    this.dive = new DiveManager(this); // Parts 25/26: swimming, diving, marine life
    this.expedition = new ExpeditionManager(this); // Parts 25/26: new places, seabed, caves, treasure, exploration missions
    this.vehicles = new VehicleManager(this);
    this.transport = new TransportManager(this); // Part 22: NPCs who drive
    this.weather = new WeatherManager(this);
    this.seasons = new SeasonManager(this); // Part 16
    this.defense = new DefenseManager(this); // Part 17
    this.territory = new TerritoryManager(this); // Part 18
    this.wildlife = new WildlifeManager(this);
    this.events = new EventManager(this);
    this.farm = new FarmManager(this);
    this.story = new StoryManager(this); // Part 9: story, missions, discoveries, rewards, endings
    this.dialogue = new DialogueManager(this); // Parts 27/28: chapter conversations
    this.cine = new CinematicManager(this); // Parts 27/28: intro + cinematic moments
    this.errors = new ErrorManager(this); // Parts 29–31: one place for errors and recovery
    this.cloud = new CloudManager(this); // Parts 29–31: cloud saves (registered accounts, game server)
    this.prog = new ProgressionSystem(this); // Part 12: XP, levels, skills, achievements, titles, statistics
    this.cos = new CosmeticSystem(this); // Part 14: store, cosmetics, currency, rewards, collections, daily, seasons, emotes
    this.appearance = new AppearanceManager(this); // Part 20: own look (hair, eyes, brows, stubble), restore original, expressions
    this.combat = new CombatManager(this); // Part 21: unified combat (attacks, block, dodge, stagger, sparring)
    this.appearance.sanitize();
    this.currency = this.cos.currency;
    this.interaction = new InteractionManager(this);
    this.interaction.register(this.building);
    this.interaction.register(this.resources);
    this.interaction.register(this.world);
    this.interaction.register(this.npcs);
    this.interaction.register(this.mp);
    this.interaction.register(this.vehicles);
    this.interaction.register({ interactables: (p, f, o) => this.vehicles.structInteractables(p, f, o) }); // Part 22: garages & fuel drums
    this.interaction.register(this.transport);
    this.interaction.register(this.explore);
    this.interaction.register(this.expedition);
    this.interaction.register(this.events);
    this.interaction.register(this.farm);
    this.ui = new UIManager(this);
    this.touch = new TouchControls(this); // Part 13: on-screen controls for touch screens
    this.input.allowTab = () => this.save.settings.keyboardNav && !!this.ui.openWindow && this.ui.openWindow !== 'panel-inventory';
    this.input.onPad = (on, id) => { if (this.ui) this.ui.toast(L.t(on ? 'msg.padOn' : 'msg.padOff', { id: String(id).slice(0, 40) }), 'info'); };
    this.inventory.onChange(() => { if (this.state === 'game') { this.ui.buildHotbar(); this.onHotbarChange(true); if (this.building.active) this.ui.renderBuildDock(); } });
    this.dayNight.onNewDay = (d) => this.onNewDay(d);
    this.applySettings();
    document.addEventListener('pointerlockchange', () => this._onLockChange());
    this.canvas.addEventListener('click', () => { if (this.state === 'game' && !this.ui.openWindow) this.requestPointer(); });
    window.addEventListener('beforeunload', () => { if (this.state === 'game' && this.player && !this.player.dead) this.saveGame(); });
    this._buildLobbyScene();
    // when the page is served by the game server (node server/server.js) connect automatically
    if (location.protocol.startsWith('http') && location.host) this.net.connect();
    this.ui.social.updateBadge();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }
  _buildLobbyScene() {
    this.lobbyRoot = this.world.buildLobby();
    this.lobbyClouds = this.world.clouds;
    this.lobbyChar = this.characters.createModel();
    this._placeLobbyChar();
    this.lobbyRoot.add(this.lobbyChar.root);
    this.renderer.setHeightmap(this.world.lobbyTerrain.heights, this.world.lobbyTerrain.res, this.world.lobbyTerrain.size);
    this.dayNight.time = 6.3; this.dayNight.apply(ISLANDS[0].sky);
  }
  /* Part 13: every setting is applied by SettingsManager (kept here for the systems that call it) */
  applySettings() { this.settings.apply(); }
  /* admin game setting adjusted by this single-player world's difficulty */
  cfg(k) { return this.settings.cfg(k); }
  saveWorldSettings() { if (this.state === 'game' && !this.sharedWorld && this.worldDiff) this.saveGame(); }
  setFullscreen(on) {
    if (!document.fullscreenEnabled) return;
    if (on && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  requestPointer() {
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
  }
  releasePointer() {
    if (document.pointerLockElement) { this._expectUnlock = true; document.exitPointerLock(); }
  }
  _onLockChange() {
    const locked = document.pointerLockElement === this.canvas;
    document.getElementById('click-lock').classList.toggle('hidden', locked || this.state !== 'game' || !!this.ui.openWindow);
    if (!locked && this.state === 'game' && !this._expectUnlock && !this.ui.openWindow) {
      if (this.building.active) this.building.openCatalog(true);
      else this.ui.openPause();
    }
    this._expectUnlock = false;
  }

  /* ---------------------------------------------- flow: startup → intro */
  startIntro() {
    if (this.state !== 'startup') return;
    this.audio.init(); this.audio.resume();
    this.audio.playMusic('intro');
    this.audio.sfx('whoosh');
    if (this.save.settings.fullscreen) this.setFullscreen(true);
    this.world.clouds = this.lobbyClouds;
    this.state = 'intro';
    this.introT = 0;
    this.ui.show('intro');
    // Parts 27/28: the cinematic intro (CinematicManager) — full, logo only, or off (settings)
    const plan = this.cine.startIntro();
    this._introTimers = [];
    if (plan === 'off') this._introTimers.push(setTimeout(() => this.finishIntro(), 50));
  }
  _placeLobbyChar() {
    const L = this.world.lobby;
    this.lobbyChar.root.pos = L.stage.slice();
    this.characters.basePos = L.stage.slice();
    this.lobbyChar.root.rot = [0, Math.atan2(-L.dir[0], -L.dir[2]), 0];
  }
  refreshLobbyCharacter() {
    const p = this.save.profile;
    this.characters.sel = { id: p.character, outfit: p.outfit, accessory: p.accessory, name: p.survivorName || CHARACTERS.find((c) => c.id === p.character).name };
    this.characters.model = this.lobbyChar;
    this.characters.rebuild();
  }
  finishIntro() {
    if (this.state !== 'intro') return;
    (this._introTimers || []).forEach(clearTimeout);
    this.cine.endIntro();
    // capture the current island vista as loading artwork (real render)
    this.state = 'loading';
    const L = this.world.lobby, st = L.stage;
    this.dayNight.time = 16.3; this.dayNight.apply(ISLANDS[0].sky);
    this.renderer.render(this.lobbyRoot, { pos: [st[0] - L.dir[0] * 16 + L.right[0] * 5, st[1] + 5, st[2] - L.dir[2] * 16 + L.right[2] * 5], target: [st[0] + L.dir[0] * 30, st[1] + 3, st[2] + L.dir[2] * 30], fov: 1.0, far: 2000 }, { water: this.waterMesh, shadowFocus: st, shadowExtent: 40 });
    document.getElementById('loading-art').style.backgroundImage = `url(${this.canvas.toDataURL('image/jpeg', 0.85)})`;
    this.ui.show('loading').then(() => this.runLoading());
  }
  /* ---------------------------------------------- loading with real progress */
  async runLoading() {
    const tasks = [];
    const add = (label, w, fn) => tasks.push({ label, w, fn });
    add('Reading profile & save data', 1, () => { this.save.listSlots(); this.islands.checkUnlocks(); });
    add('Compiling shaders', 2, () => { this._renderLobbyFrame(this._lobbyCam(0)); this.renderer.gl.finish(); });
    for (const isl of ISLANDS) add(`Rendering island preview: ${isl.name}`, 3, () => this.islands.renderPreview(isl));
    for (const id in ITEMS) add(`Building item: ${ITEMS[id].name}`, 0.6, () => this.ui.icon(id));
    for (const p of BUILD_PIECES) add(`Building structure: ${p.name}`, 0.6, () => this.ui.icon(p.id));
    for (const c of CHARACTERS) add(`Loading survivor: ${c.name}`, 1, () => { const m = new CharacterModel(this.renderer.gl, c.id, 0, 'none'); m.dispose(); });
    add('Preparing world models', 2, () => { for (const k of ['palm', 'broad', 'pine', 'snowpine', 'dead']) for (let s = 1; s <= 6; s++) this.models.get(k + s, () => WorldManager.treeGeo(k, s)); });
    add('Starting audio engine', 1, () => this.audio.startAmbient(0.5));
    const total = tasks.reduce((s, t) => s + t.w, 0);
    let done = 0;
    const bar = document.getElementById('loading-bar'), pct = document.getElementById('loading-pct'), lab = document.getElementById('loading-task'), tip = document.getElementById('loading-tip');
    let ti = Math.floor(Math.random() * TIPS.length);
    tip.textContent = TIPS[ti];
    const tipTimer = setInterval(() => { tip.style.opacity = 0; setTimeout(() => { ti = (ti + 1) % TIPS.length; tip.textContent = TIPS[ti]; tip.style.opacity = 1; }, 400); }, 3500);
    this.loadProgress = 0;
    for (const t of tasks) {
      lab.textContent = t.label + '…';
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      try { t.fn(); } catch (e) { console.error('Loading task failed:', t.label, e); }
      done += t.w;
      this.loadProgress = done / total;
      bar.style.width = (this.loadProgress * 100).toFixed(1) + '%';
      pct.textContent = Math.floor(this.loadProgress * 100) + '%';
    }
    lab.textContent = 'Ready';
    await new Promise((r) => setTimeout(r, 900));
    clearInterval(tipTimer);
    this.goLobby();
  }

  /* ---------------------------------------------- lobby / menus */
  _lobbyCam(t) {
    const L = this.world.lobby, s = L.stage, d = L.dir, r = L.right;
    const sway = Math.sin(t * 0.15) * 0.6;
    const cx = s[0] - d[0] * 5.4 + r[0] * sway, cz = s[2] - d[2] * 5.4 + r[2] * sway;
    const cy = Math.max(s[1] + 1.55, this.world.lobbyTerrain.heightAt(cx, cz) + 1.2) + Math.sin(t * 0.21) * 0.12;
    return { pos: [cx, cy, cz], target: [s[0] + d[0] * 2, s[1] + 1.45, s[2] + d[2] * 2], fov: 0.85, far: 1500 };
  }
  _charCam(shift = 0) {
    const L = this.world.lobby, s = L.stage, d = L.dir, r = L.right;
    const z = this.characters.zoom;
    const dist = MathU.lerp(5.0, 1.6, z), h = MathU.lerp(1.15, 1.55, z);
    const o = 0.55 + shift * dist; // Part 14: the store shows the survivor on the left, beside its panel
    return { pos: [s[0] - d[0] * dist + r[0] * (0.6 + shift * dist), s[1] + h + 0.2, s[2] - d[2] * dist + r[2] * (0.6 + shift * dist)], target: [s[0] + r[0] * o, s[1] + h - (1 - z) * 0.15, s[2] + r[2] * o], fov: 0.75, far: 1500 };
  }
  _renderLobbyFrame(cam) {
    this.renderer.render(this.lobbyRoot, cam, { water: this.waterMesh, shadowFocus: this.world.lobby.stage, shadowExtent: 30 });
  }
  _enterLobbyScene() {
    this.world.clouds = this.lobbyClouds;
    this.renderer.setHeightmap(this.world.lobbyTerrain.heights, this.world.lobbyTerrain.res, this.world.lobbyTerrain.size);
    this.renderer.env.waterLevel = 0;
    const def = ISLANDS[0];
    this.renderer.env.deep = H(def.palette.deep); this.renderer.env.shallow = H(def.palette.shallow);
    this.player = null;
  }
  goLobby() {
    if (this.dive) { this.dive.reset(); if (this._hudOff !== true && this.dive._hudEl) this.dive._hudEl.classList.add('hidden'); this.audio.setZone && this.audio.setZone(null); } // Parts 25/26
    this.releasePointer();
    if (this.cine) this.cine.reset(); // Parts 27/28
    this.defense.clear(); // Part 17
    Object.assign(this.renderer.env, { wind: 0.3, wet: 0, snow: 0, snowLine: 999, leafTint: [1, 1, 1, 0], waterLevel: 0 }); // Part 16: no island weather in the lobby
    if (this.mp && this.mp.inWorld) { this.mp.inWorld = false; for (const [id] of this.mp.remotes) this.mp._removeRemote(id); if (this.net.online) this.net.request('room_leave').catch(() => {}); this.mp.world = null; this.sharedWorld = null; }
    if (this.transport) this.transport.despawn(); // Part 22
    if (this.npcs) this.npcs.despawn();
    if (this.vehicles) this.vehicles.despawn();
    if (this.wildlife) this.wildlife.despawn();
    if (this.events) this.events.despawn();
    if (this.farm) this.farm.clearVisuals();
    if (this.building.active) this.building.exitMode();
    this.building.cancel();
    if (this.ui.openWindow) this.ui.closeWindow(true);
    this._enterLobbyScene();
    this.refreshLobbyCharacter();
    this._placeLobbyChar();
    this.characters.demoAnim = 'idle';
    this.lobbyChar.setHeld(null);
    this.lobbyChar.play('wave');
    this.dayNight.time = 15.2; this.dayNight.apply(ISLANDS[0].sky);
    this.world.extraLights = [];
    this.state = 'lobby';
    this.audio.playMusic('lobby');
    this.audio.startAmbient(0.55);
    this.audio.waveProximity = 1;
    this.ui.refreshLobby();
    this.ui.show('lobby');
    if (this.dailyAvailable()) setTimeout(() => { if (this.state === 'lobby') this.ui.toast('Your daily reward is ready! 🎁', 'good'); }, 1500);
  }
  /* Part 14: store / wardrobe screen with the real 3D character on the lobby stage */
  goStore(tab, cat) {
    if (this.state !== 'lobby' && this.state !== 'character' && this.state !== 'store') return false;
    if (this.ui.openWindow) this.ui.closeWindow(true);
    this.state = 'store';
    this.refreshLobbyCharacter();
    this.characters.previewYaw = 0;
    this.characters.setAnim('idle');
    this.cos.equip.startPreview();
    this.applyPreviewLighting();
    this.ui.store.open(tab, cat);
    this.ui.show('store');
    return true;
  }
  goCharacter(flow) {
    this.ui.flow = flow;
    this.state = 'character';
    this.refreshLobbyCharacter();
    this.characters.previewYaw = 0;
    this.characters.setAnim('idle');
    this.applyPreviewLighting();
    this.ui.renderCharacter();
    this.ui.show('character');
  }
  applyPreviewLighting() { this.characters.applyLighting(this.world.lobby.stage); }
  goIsland() {
    this.state = 'island';
    this.dayNight.time = 15.2; this.dayNight.apply(ISLANDS[0].sky); this.world.extraLights = [];
    this.ui.selIsland = this.save.profile.island || 'desert';
    if (!this.islands.isUnlocked(this.ui.selIsland)) this.ui.selIsland = 'desert';
    this.ui.renderIslands();
    this.ui.show('island');
  }

  /* ---------------------------------------------- spawn & save/load */
  newGame(islandId, slot) {
    this.save.profile.island = islandId;
    this.save.saveProfile();
    this.slot = slot;
    this.worldUid = 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); // Part 12: one-time progression rewards are per world
    this.worldDiff = { difficulty: this.save.settings.difficulty, survivalDifficulty: this.save.settings.survivalDifficulty }; // Part 13
    this.spawnWorld(islandId, null);
  }
  loadSlot(i) {
    const data = this.save.loadWorld(i);
    if (!data) { if (this.save._raw(this.save.slotKey(i))) this.errors.report('data', `Save slot ${i + 1} is damaged and has no usable backup — it was not loaded.`); else this.ui.toast('That save slot is empty.', 'warn'); return; }
    if (this.save.recovered === i) this.errors.report('data', `Save slot ${i + 1} was damaged — the previous backup was loaded instead.`, { quiet: true });
    this.slot = i;
    this.worldUid = data.uid || 'slot' + i + ':' + (data.seed || data.island);
    this.worldDiff = { difficulty: 'normal', survivalDifficulty: 'normal', ...(data.difficulty || {}) }; // Part 13: older saves were normal
    this.spawnWorld(data.island, data);
  }
  async spawnWorld(islandId, data, opts = {}) {
    this.sharedWorld = opts.shared || null;
    if (this.sharedWorld) this.worldUid = 'mp:' + this.sharedWorld.id;
    if (this._spawning) return;
    this._spawning = true;
    if (this.vehicles.driving) this.vehicles._endDrive(true);
    this.vehicles.despawn();
    this.islandStates = (data && data.islands) || {};
    if (this.building.active) this.building.exitMode();
    this.releasePointer();
    if (this.ui.openWindow) this.ui.closeWindow(true);
    const def = this.islands.get(islandId);
    document.getElementById('spawn-title').textContent = def.name.toUpperCase();
    document.getElementById('spawn-art').style.backgroundImage = `url(${this.islands.previews[islandId] || this.islands.renderPreview(def)})`;
    document.getElementById('spawn-bar').style.width = '0%';
    await this.ui.show('spawn');
    this.state = 'spawn';
    this.audio.playMusic('intro');
    if (this.world.root) this.building.clear();
    const bar = document.getElementById('spawn-bar'), pct = document.getElementById('spawn-pct'), lab = document.getElementById('spawn-task');
    try {
      await this.world.buildIsland(def, (p, label) => { bar.style.width = (p * 100).toFixed(0) + '%'; pct.textContent = Math.floor(p * 100) + '%'; lab.textContent = label + '…'; });
    } catch (e) {
      console.error(e);
      this.errors.report('load', 'The island could not be generated: ' + e.message + '. You are back in the lobby; your saves are unchanged.');
      this._spawning = false;
      this.goLobby();
      return;
    }
    this.gameClouds = this.world.clouds;
    // character
    const ch = data ? data.character : { id: this.save.profile.character, outfit: this.save.profile.outfit, accessory: this.save.profile.accessory, name: this.save.profile.survivorName || this.characters.def.name };
    this.character = ch;
    if (this.playerModel) this.playerModel.dispose();
    this.playerModel = new CharacterModel(this.renderer.gl, ch.id, ch.outfit, ch.accessory);
    this._lookKey = '{}';
    this.world.root.add(this.playerModel.root);
    this.player = new PlayerController(this, this.playerModel);
    // state
    this.interaction.clear();
    // exploration state spans islands; NPC camp exists on every island
    this.explore.restore(data && data.explore);
    this.transport.despawn(); // Part 22: before the NPCs are rebuilt
    this.npcs.spawn(data && data.npcs);
    this.explore.build();
    this.dive.reset(); this.dive.restore(data && data.dive);
    this.expedition.restore(data && data.expedition);
    this.expedition.build(); // Parts 25/26 (before resources are restored: their nodes are saved by id)
    this.vehicles.restore(data && data.vehicles);
    this.vehicles.spawn();
    this.transport.spawn(); // Part 22: NPC vehicles on their routes
    // Part 6: weather, wildlife & world events (temporary AI state regenerates)
    const TH = (data && data.threats) || {};
    this.weather.restore(TH.weather && TH.weather.island === def.id ? TH.weather : (TH.weather ? { ...TH.weather, type: 'clear', until: 0, forced: null } : null));
    this.wildlife.restore(TH.wildlife);
    this.events.restore(TH.events);
    this.seasons.restore(TH.seasons); // Part 16
    this.defense.restore(TH.defense); // Part 17
    this.wildlife.build();
    this.story.restore(data && data.story);
    this.quests.restore(data && data.quests);
    this.farm.restore(data && data.farm);
    if (data) {
      this.dayNight.time = data.time; this.dayNight.day = data.day;
      this.inventory.restore(data.inventory);
      this.resources.restore(this.sharedWorld ? null : data.resources);
      this.quests.spawnItems();
      this.building.restore(this.sharedWorld ? this.mp.localStructures() : data.buildings);
      this.crafting.restore(data.crafting);
      if (data.progress) this.progress.restore(data.progress);
      else {
        // saves from Part 1: rebuild progression from what already exists in the world
        const w = {};
        for (const b of this.building.structures) w['built_' + b.type] = (w['built_' + b.type] || 0) + 1;
        if (w.built_floor || w.built_wall) w.made_planks = 1;
        this.progress.restore({ w });
      }
      const P = data.player;
      this.player.spawnAt(P.pos || this.world.spawn, P.yaw);
      Object.assign(this.player, { health: P.health, hunger: P.hunger, thirst: P.thirst, stamina: P.stamina, foodBuff: P.foodBuff || null, discovered: this.explore.discoveredList(def.id, P.discovered) });
      this.respawnBed = P.respawnBed || null;
      if (data.buildPrefs) this.building.gridSnap = data.buildPrefs.grid !== false;
      this.camera.yaw = P.camYaw ?? P.yaw;
    } else {
      this.inventory.reset(true);
      this.building.clear();
      if (this.sharedWorld) this.building.restore(this.mp.localStructures());
      this.respawnBed = null;
      this.crafting.queue = [];
      this.progress.reset();
      this.dayNight.time = 8; this.dayNight.day = 1;
      const sp = this.world.spawn;
      // face the island interior (sea behind)
      const yaw = Math.atan2(-sp[0], -sp[2]);
      this.player.spawnAt(sp, yaw);
      this.camera.yaw = yaw;
      this.player.discovered = this.explore.discoveredList(def.id);
    }
    // arriving by boat: step off at the island's dock
    if (opts.arrival) {
      const dk = this.explore.dock;
      const a = dk ? dk.arrival : this.world.spawn;
      const yaw = dk ? Math.atan2(-dk.dir[0], -dk.dir[2]) : 0;
      this.player.spawnAt(a, yaw);
      this.camera.yaw = yaw;
    }
    if (this.sharedWorld) this.mp.applyDepleted();
    this.territory.onWorldReady(); // Part 18
    this.events.build();
    this.camera.pitch = 0.22;
    this.renderer.setHeightmap(this.world.terrain.heights, this.world.terrain.res, this.world.terrain.size);
    this.renderer.env.deep = H(def.palette.deep); this.renderer.env.shallow = H(def.palette.shallow);
    this.renderer.env.waterLevel = 0;
    this.world.extraLights = [];
    this.dayNight.apply();
    this.camera.snap(this.player);
    bar.style.width = '100%'; pct.textContent = '100%'; lab.textContent = 'Spawning on the beach…';
    this.state = 'game';
    this.story.onWorldReady();
    this.cine.onWorldReady(def); // Parts 27/28: first landfall
    this.prog.onIsland(def.id);
    this.cos.onIsland(def.id);
    for (const n of this.npcs.list || []) for (let l = 1; l <= this.npcs.level(n); l++) this.cos.onNpcLevel(n.def.id, l); // friendship already earned in this world
    if (this.sharedWorld) this.stats('mp_worlds', 1);
    this.ui.buildHotbar();
    this.onHotbarChange(true);
    this.ui.renderObjectives();
    this.ui.hudReset();
    this.autosaveT = 0;
    this.audio.playMusic('explore');
    this.audio.startAmbient(1);
    await this.ui.show('game');
    this._spawning = false;
    this.requestPointer();
    document.getElementById('click-lock').classList.toggle('hidden', document.pointerLockElement === this.canvas);
    if (this.sharedWorld) {
      this.saveGame();
      this.ui.toast(`🌐 Shared world: ${this.sharedWorld.name} · role: ${this.sharedWorld.myRole}${this.sharedWorld.canBuild ? ' (can build)' : ' (cannot build)'} · Enter to chat`, 'info', true);
    } else if (!data) {
      this.saveGame();
      setTimeout(() => this.ui.toast(`Day 1 — ${def.name}. Find water, food and shelter.`, 'info', true), 300);
      setTimeout(() => this.ui.toast(this.touch.active ? 'Left stick: move · swipe right side: look · ⤒ jump · ✋ interact' : `${['forward', 'left', 'back', 'right'].map(kbk).join('')} move · ${kbk('sprint')} sprint · ${kbk('jump')} jump · ${kbk('crouch')} crouch · ${kbk('interact')} interact`, 'info'), 2600); // Part 13: the player's bindings
      setTimeout(() => this.ui.toast('Tab inventory & crafting · B build · 1-6 equip/select · F use · J journal', 'info'), 5200);
    } else this.ui.toast(`Loaded slot ${this.slot + 1} — Day ${this.dayNight.day}`, 'good');
  }
  serializeWorld() {
    const p = this.player;
    return {
      version: 2, uid: this.worldUid, difficulty: this.sharedWorld ? undefined : this.worldDiff, island: this.world.def.id, day: this.dayNight.day, time: this.dayNight.time, character: this.character,
      player: { pos: this.expedition.savePos(p.pos), yaw: p.yaw, camYaw: this.camera.yaw, health: p.health, hunger: p.hunger, thirst: p.thirst, stamina: p.stamina, foodBuff: p.foodBuff || null, discovered: p.discovered, respawnBed: this.respawnBed || null },
      buildPrefs: { grid: this.building.gridSnap },
      inventory: this.inventory.serialize(), resources: this.resources.serialize(), buildings: this.building.serialize(),
      crafting: this.crafting.serialize(), progress: this.progress.serialize(),
      npcs: this.npcs.serialize(), quests: this.quests.serialize(), story: this.story.serialize(),
      farm: this.farm.serialize(), explore: this.explore.serialize(), expedition: this.expedition.serialize(), dive: this.dive.serialize(), vehicles: this.vehicles.serialize(), islands: this.islandStates || {},
      threats: { weather: { ...this.weather.serialize(), island: this.world.def.id }, wildlife: this.wildlife.serialize(), events: this.events.serialize(), seasons: this.seasons.serialize(), defense: this.defense.serialize() },
    };
  }
  saveGame() {
    if (!this.player || this.state !== 'game') return false;
    if (this.sharedWorld) {
      // shared worlds: structures/storage live on the server; personal state is kept per world on this device
      const d = this.serializeWorld();
      delete d.buildings;
      const ok = this.save._set('mpchar:' + this.sharedWorld.id, d);
      this.save.saveProfile();
      this.net.syncProfile();
      return ok;
    }
    let ok = false;
    try { ok = this.save.saveWorld(this.slot, this.serializeWorld()); } catch (e) { console.error('save failed', e); ok = false; }
    this.net.syncProfile();
    this.save.saveProfile();
    // Parts 29–31: a failed save never destroys the previous one; tell the player and keep playing
    if (!ok) { this.errors && this.errors.report('save', 'The game could not be saved (device storage full or blocked). Your previous save is unchanged.'); return false; }
    if (this.cloud) this.cloud.autoSync(this.slot);
    return ok;
  }
  /* boat travel: keep the island you leave in the save, load (or generate) the destination */
  async travelTo(dest, hours) {
    if (this.vehicles.driving) this.vehicles._endDrive(true);
    const d = this.serializeWorld();
    const cur = d.island;
    this.islandStates = this.islandStates || {};
    this.islandStates[cur] = { resources: d.resources, buildings: d.buildings, respawnBed: d.player.respawnBed };
    const next = this.islandStates[dest] || {};
    delete this.islandStates[dest];
    let t = d.time + hours, day = d.day, newDays = 0;
    while (t >= 24) { t -= 24; day++; newDays++; }
    const data = { ...d, island: dest, day, time: t, resources: next.resources || null, buildings: next.buildings || [], islands: this.islandStates, player: { ...d.player, pos: null, respawnBed: next.respawnBed || null } };
    this.save.profile.island = dest;
    this.save.saveProfile();
    await this.spawnWorld(dest, data, { arrival: true });
    for (let i = 0; i < newDays; i++) this.stats('days', 1);
    this.stats('island_' + dest, 1);
    this.quests.check();
    this.saveGame();
    const C = ISLAND_CONTENT[dest];
    setTimeout(() => this.ui.toast(`⛵ Arrived at ${this.islands.get(dest).name} — ${C.survival.note}`, 'good', true), 400);
  }
  respawn() {
    if (this.vehicles.driving) this.vehicles._endDrive(true);
    const p = this.player;
    this.mp.markTeleport();
    p.dead = false; p.health = 60; p.hunger = Math.max(p.hunger, 40); p.thirst = Math.max(p.thirst, 40); p.stamina = 100;
    const bed = this.respawnBed && this.building.byId.get(this.respawnBed);
    const tp = this.territory.respawnPos(); // Part 18: back at your side's entry point
    if (tp) p.spawnAt(tp, p.yaw);
    else if (bed) { const f = [Math.sin(bed.rot), Math.cos(bed.rot)]; p.spawnAt([bed.pos[0] + Math.cos(bed.rot) * 1.1, bed.pos[1] + 0.5, bed.pos[2] - Math.sin(bed.rot) * 1.1], p.yaw); this.ui.toast('You wake up in your bed', 'info'); }
    else p.spawnAt(this.world.spawn, p.yaw);
    this.camera.snap(p);
    this.requestPointer();
  }
  onPlayerDeath() {
    if (this.vehicles.driving) this.vehicles._endDrive(true);
    if (this.mp.inWorld && this.defense.pvp && this.defense.pvp.status === 'active') this.mp.req('raid_down').catch(() => {}); // Part 17
    this.territory.onDeath(); // Part 18: knocked out in a territory event
    this.audio.sfx('hurt');
    const P = this.player, cause = P.hunger <= 0 ? 'Starvation took its toll.' : P.thirst <= 0 ? 'Dehydration took its toll.' : P.lastDamage ? `Killed by ${P.lastDamage}.` : 'Your injuries were too severe.';
    document.getElementById('death-text').textContent = `You lasted until Day ${this.dayNight.day}. ${cause}`;
    this.stats('deaths', 1);
    this.quests.onDeath();
    this.ui.openWin('panel-death');
  }

  /* Part 11: record a real game event in the notification center */
  notify(type, text, data) { if (this.ui.notify) this.ui.notify.add(type, text, data); }
  /* day length: the player's own setting, else the default set by the server admin (Part 10) */
  dayMinutes() { return this.save.settings.dayMinutes || GAME_CFG.dayMinutes; }

  /* ---------------------------------------------- progression & economy */
  stats(key, n) {
    const p = this.save.profile;
    p.stats[key] = (p.stats[key] || 0) + n;
    if (this.state === 'game') { this.progress.event(key, n); this.quests.onStat(key, n); }
    if (this.prog) this.prog.onStat(key, n); // Part 12: XP per activity (validated, capped per day)
    if (this.cos) this.cos.onStat(key, n); // Part 14: unlock conditions, building gem milestones
    const fresh = this.islands.checkUnlocks();
    for (const i of fresh) { this.ui.toast(`🏝 NEW ISLAND UNLOCKED: ${i.name}`, 'good', true); this.audio.sfx('reward'); }
    const ready = MISSIONS.find((m) => m.stat === key && !p.missionsClaimed.includes(m.id) && p.stats[key] >= m.goal && p.stats[key] - n < m.goal);
    if (ready) this.ui.toast(`Mission complete: ${ready.name} — claim it in the lobby`, 'good');
    this._profileDirty = true;
  }
  /* Part 12: every XP award goes through the XPManager (validation, one-time keys, daily caps, levels) */
  addXP(x, source = 'misc', opt = {}) { return this.prog.xp.add(x, source, opt); }
  claimMission(id) {
    const p = this.save.profile, m = MISSIONS.find((x) => x.id === id);
    if (!m || p.missionsClaimed.includes(id) || (p.stats[m.stat] || 0) < m.goal) return false;
    p.missionsClaimed.push(id);
    this.grant(m.reward, 'mission', 'lobbymission:' + id, m.name);
    this.addXP(100, 'missions', { key: 'lobbymission:' + id });
    this.save.saveProfile();
    this.ui.toast(`Claimed ${m.name}!`, 'good');
    return true;
  }
  /* lobby mission rewards (Part 1) — paid through the CurrencyManager with the mission's one-time key */
  grant(r, src = 'reward', key = null, note = '') {
    const p = this.save.profile, cur = this.currency;
    if (r.coins) cur.add('coins', r.coins, src, { key: key && 'c:' + key, note });
    if (r.gems) cur.add('gems', r.gems, src, { key: key && 'g:' + key, note });
    if (r.items) for (const k in r.items) p.stash[k] = (p.stash[k] || 0) + r.items[k];
  }
  /* Part 14: the daily reward calendar lives in the DailyRewardManager (these stay for older callers) */
  dailyAvailable() { return this.cos.daily.available(); }
  dailyIndex() { return this.cos.daily.index(); }
  claimDaily() { return this.cos.daily.claim(); }
  /* Part 14: the old shop ids are cosmetics or supply packs now */
  buy(id) {
    const r = SUPPLY_PACKS.some((x) => x.id === id) ? this.cos.store.buyPack(id) : this.cos.store.buy(id);
    return { ok: !!r.ok, msg: r.ok ? r.msg : r.error };
  }
  lastSaveSellables() {
    const last = this.save.lastSlot();
    if (last === null) return [];
    const d = this.save.loadWorld(last);
    if (!d) return [];
    const prices = { gold: 50, shell: 5 };
    const out = {};
    for (const s of d.inventory.slots) if (s && prices[s[0]]) out[s[0]] = (out[s[0]] || 0) + s[1];
    return Object.entries(out).map(([id, qty]) => ({ id, qty, price: prices[id] }));
  }
  sellFromSave(id) {
    const last = this.save.lastSlot(), d = this.save.loadWorld(last);
    const prices = { gold: 50, shell: 5 };
    let n = 0;
    d.inventory.slots = d.inventory.slots.map((s) => { if (s && s[0] === id) { n += s[1]; return 0; } return s; });
    this.currency.add('coins', n * prices[id], 'trader', { note: `Sold ${n}× ${ITEMS[id].name}` });
    this.save._set(this.save.slotKey(last), d);
    this.save.saveProfile();
    return `Sold ${n}× ${ITEMS[id].name} for ${n * prices[id]} coins`;
  }
  sendStashToSave() {
    const last = this.save.lastSlot(), d = last !== null ? this.save.loadWorld(last) : null;
    if (!d) return { ok: false, msg: 'No saved game to send items to' };
    const c = new Container(d.inventory.size || 24); c.restore(d.inventory.slots);
    const p = this.save.profile, items = {};
    for (const k in p.stash) if (p.stash[k] > 0) items[k] = p.stash[k];
    const r = c.add(items);
    if (!r.ok) return { ok: false, msg: 'Not enough room in that backpack' };
    d.inventory.slots = c.serialize();
    this.save._set(this.save.slotKey(last), d);
    p.stash = {};
    this.save.saveProfile();
    return { ok: true, msg: `Items sent to slot ${last + 1}` };
  }
  onNewDay(day) {
    if (this.resources.onNewDay) this.resources.onNewDay(day);
    if (this.state === 'game') this.building.weather();
    if (this.state === 'game') {
      this.stats('days', 1);
      this.ui.toast(`☀ DAY ${day}`, 'good', true);
      if (day > 100) this.ui.toast('You survived 100 days! Legendary castaway.', 'good', true);
      this.story.onNewDay(day);
      this.prog.onNewDay(day);
      this.cos.onNewDay(day);
      this.saveGame();
    }
  }

  /* ---------------------------------------------- gameplay helpers */
  /* hotbar key: select the slot; tools are equipped (press again to unequip) */
  selectHotbar(i) {
    const inv = this.inventory, s = inv.bag.slots[i];
    inv.selected = i;
    if (s && ITEMS[s.id].type === 'tool') {
      const msg = inv.equippedTool === s ? inv.unequip() : inv.equip(i);
      if (msg) this.ui.toast(msg, 'info');
    } else inv.changed();
    this.audio.sfx('click');
  }
  onHotbarChange(silent) {
    const s = this.inventory.equippedTool;
    const it = s ? ITEMS[s.id] : null;
    const skin = it && this.cos.equip.toolSkin(it.toolType); // Part 14: tool skin (appearance only)
    const mesh = it ? this.models.get('held_' + s.id + (skin ? '_' + skin.id : ''), () => skin ? Models.reskin(Models[it.model](), skin.v.pal) : Models[it.model]()) : null;
    if (this.playerModel && this.playerModel.heldMesh !== mesh) this.playerModel.setHeld(mesh);
    if (!silent) this.audio.sfx('click');
    this.ui.buildHotbar();
  }
  enterBuildMode(id) {
    const B = this.building;
    if (!B.active) { if (B.enterMode(id)) this.requestPointer(); }
    else B.selectTool(id);
  }
  sleep(bed) {
    if (!this.dayNight.isNight) return { error: 'You can only sleep at night.' };
    const p = this.player, f = document.getElementById('fade');
    if (bed && p.lieOn) p.lieOn(bed, 2.6); // Part 20: lie down in the bed / bedroll
    f.classList.add('on');
    setTimeout(() => {
      this.dayNight.skipTo(6.5);
      // a night's rest costs some food and water but restores energy
      p.stamina = 100; p.health = Math.min(100, p.health + 20);
      p.hunger = Math.max(5, p.hunger - 15); p.thirst = Math.max(5, p.thirst - 20);
      f.classList.remove('on');
      this.ui.toast('You slept until morning. You wake up hungry and thirsty.', 'good');
      this.saveGame();
    }, 700);
    return {};
  }
  /* Part 8: rebuild the player model when the worn clothing changes */
  refreshLook(force) {
    if (!this.playerModel || !this.character) return;
    const look = { ...(this.appearance.hideGear() ? {} : this.inventory.appearance()), c: this.cos.equip.resolve(), app: this.appearance.look() }, key = JSON.stringify(look); // Part 14: cosmetics over worn clothing · Part 20: own look, optional hidden clothing
    if (key === this._lookKey && !force) return;
    this._lookKey = key;
    const ch = this.character;
    this.playerModel.build(ch.id, ch.outfit, ch.accessory, look);
    if (this.ui.inv) this.ui.inv.portraitDirty = true;
  }
  /* drop a stack into the world as a pickup in front of the player */
  dropItem(container, index, qty) {
    const s = container.slots[index];
    if (!s || !this.player) return null;
    if (!ItemDB.canDrop(s.id)) { this.ui.toast('Quest items cannot be dropped', 'warn'); return null; }
    const p = this.player, f = p.facing;
    let st;
    if (qty && qty < s.qty) { s.qty -= qty; st = makeStack(s.id, qty); }
    else { st = s; container.slots[index] = null; }
    const pos = [p.pos[0] + f[0] * 1.1, 0, p.pos[2] + f[2] * 1.1];
    pos[1] = this.world.groundAt(pos[0], pos[2], p.pos[1] + 0.5) + 0.02;
    this.resources.addDrop(st, pos);
    this.inventory.changed();
    this.audio.sfx('place');
    return st;
  }
  updateGame(dt) {
    const input = this.input, p = this.player, K = this.save.settings.keys, B = this.building;
    const paused = this.ui.openWindow === 'panel-pause' || this.ui.openWindow === 'panel-death' || this.ui.openWindow === 'modal' || this.ui.openWindow === 'panel-settings' || this.touch.editing;
    // global keys
    if (input.pressed('Escape')) {
      if (B.active && !this.ui.openWindow) { if (B.mode) { B.cancel(); this.ui.toast('Placement cancelled', 'info'); this.ui.renderBuildDock(); } else B.exitMode(); }
      else if (this.ui.openWindow === 'panel-death') {}
      else if (this.ui.openWindow) { this.ui.closeWindow(); if (!this.ui.openWindow) this.requestPointer(); }
      else this.ui.openPause();
    }
    if (!paused && input.pressed(K.map) && !B.active && (!this.ui.openWindow || this.ui.openWindow === 'panel-map')) { this.ui.map.toggle(); input.justPressed.delete(K.map); }
    if (!paused) {
      if (input.pressed(K.inventory)) { B.exitMode(); this.ui.toggleInventory(); if (!this.ui.openWindow) this.requestPointer(); }
      else if (input.pressed(K.crafting) && !this.vehicles.driving) { B.exitMode(); if (this.ui.openWindow === 'panel-inventory' && this.ui.invTab === 'craft') { this.ui.closeWindow(); this.requestPointer(); } else if (!this.ui.openWindow || this.ui.openWindow === 'panel-inventory') this.ui.openCrafting(); }
      if (input.pressed(K.build) && !this.ui.openWindow && !B.active && !this.vehicles.driving) { B.enterMode(); input.justPressed.delete(K.build); }
      if (!this.ui.openWindow && !B.active) {
        for (let i = 0; i < 6; i++) if (input.pressed('Digit' + (i + 1))) this.selectHotbar(i);
        if (input.padPressed('prev')) this.selectHotbar((this.inventory.selected + 5) % 6);
        if (input.padPressed('next')) this.selectHotbar((this.inventory.selected + 1) % 6);
        const inVeh = this.vehicles.driving || this.vehicles.riding; // Part 22: vehicle keys share letters with walking keys
        if (!inVeh && input.pressed(K.useItem)) this.ui.useSlot(this.inventory.selected);
        if (!inVeh && input.pressed(K.holster)) { const m = this.inventory.unequip(); if (m) this.ui.toast(m, 'info'); }
        if (input.pressed(K.journal)) this.ui.openJournal();
        if (input.pressed(K.progress)) { if (this.ui.openWindow === 'panel-progress') this.ui.closeWindow(); else this.ui.prog.show(); } // Part 12
        if (K.forecast && input.pressed(K.forecast)) this.ui.weather.toggle(); // Part 16
        if (K.security && input.pressed(K.security)) this.ui.defense.toggle(); // Part 17
        if (K.combatMenu && input.pressed(K.combatMenu)) this.ui.combat.toggle(); // Part 21
        if (K.vehicles && input.pressed(K.vehicles)) this.ui.vehicle.toggleList(); // Part 22
        if (K.market && input.pressed(K.market)) this.ui.market.toggle(); // Part 23/24
        if (K.expedition && input.pressed(K.expedition)) this.ui.expedition.toggle(); // Parts 25/26
        if (K.territory && input.pressed(K.territory) && !(this.ui.social.hasCards && K.territory === 'KeyY')) this.ui.territory.toggle(); // Part 18 (an open invite/trade card keeps Y = accept)
        if (K.emote && input.pressed(K.emote) && !this.vehicles.driving) { this.ui.store.openWheel(); input.justPressed.delete(K.emote); } // Part 14: emote wheel
        if (input.pressed('Enter') || input.pressed(K.chat)) { this.ui.social.openChatInput(); input.justPressed.clear(); }
        if (input.pressed(K.social)) this.ui.social.open();
        if (this.ui.social.hasCards) { if (input.pressed('KeyY')) this.ui.social.answerCard(0); else if (input.pressed('KeyN')) this.ui.social.answerCard(1); }
        else if (input.pressed(K.notifs)) this.ui.social.open('notifs'); // Part 11: notification center
      }
      if (this.ui.openWindow === 'panel-npc') for (let i = 0; i < 9; i++) if (input.pressed('Digit' + (i + 1))) this.ui.npc.keyChoice(i);
      if (this.ui.openWindow === 'panel-emotes') { for (let i = 0; i < 8; i++) if (input.pressed('Digit' + (i + 1))) this.ui.store.wheelPick(i); if (K.emote && input.pressed(K.emote)) { this.ui.closeWindow(); this.requestPointer(); } }
    }
    if (paused) { this.ui.setPrompt(null); return; }
    this.dt = dt;
    // camera look
    if (!this.ui.openWindow) this.camera.onMouse(input.mouseDX, input.mouseDY);
    if (input.wheel && !this.ui.openWindow && !B.mode) this.camera.zoom(input.wheel * 0.6);
    this.dayNight.update(dt);
    this.seasons.update(dt); // Part 16
    this.defense.update(dt); // Part 17
    this.territory.update(dt); // Part 18
    this.weather.update(dt);
    const V = this.vehicles;
    // Part 21: combat input and phases run first, so the player's movement / animation sees this frame's state
    this.combat.update(dt, input, !this.ui.openWindow && !B.active && !V.driving && !V.riding && (document.pointerLockElement === this.canvas || this.touch.active || input.pad.connected));
    if (!V.driving && !V.riding) p.update(dt, input);
    V.update(dt, input);
    this.transport.update(dt); // Part 22
    this.npcs.update(dt);
    this.appearance.update(dt); // Part 20: facial expressions
    this.mp.update(dt);
    this.camera.update(dt, V.driving ? { pos: [V.driving.pos[0], V.driving.pos[1] + 0.5, V.driving.pos[2]], crouch: false } : p);
    this.cine.update(dt); // Parts 27/28
    // Part 6: wildlife, events, threat HUD; attack (left click) and observe (hold V)
    if (p.hurtSlow > 0) p.hurtSlow -= dt;
    this.wildlife.observing = input.key(K.observe) && !this.ui.openWindow && !V.driving && !B.active;
    // Part 21: left click is handled by the combat system above (light attack; hold for heavy)
    this.wildlife.update(dt);
    this.events.update(dt);
    this.farm.update(dt);
    this.inventory.tickFood(); // Part 23/24: food freshness
    this.ui.farm.tick(dt);
    this.ui.alerts.update(dt);
    this.ui.weather.tick(dt); // Part 16
    this.ui.defense.tick(dt); // Part 17
    this.ui.combat.tick(dt); // Part 21
    this.playerModel.root.visible = (this.camera.actualDist ?? 5) > 1.0;
    // Build Mode (placement / manage) or normal interaction
    if (B.active) {
      if (!this.ui.openWindow) B.updateMode(dt, input);
      this.ui.setPrompt(null); this.interaction.clear();
    } else if (!this.ui.openWindow && !V.driving && !V.riding) this.interaction.update(dt, input);
    else { this.ui.setPrompt(null); this.interaction.clear(); }
    const cons = B.constructing();
    if (cons.length) this.ui.setProgress(`Constructing ${cons[0].piece.name}  ${Math.floor(cons[0].progress * 100)}%`, cons[0].progress);
    else if (!V.job) this.ui.setProgress(null); // Part 22: a vehicle repair shows its own progress
    this.resources.update(dt);
    B.update(dt);
    this.crafting.update(dt);
    this.ui.tickCraftUI();
    this.world.updateClouds(dt);
    this.world.updateFires(dt, this.time);
    // Part 8: worn clothing changes how the survivor looks
    this.refreshLook();
    // held torch light
    const eq = this.inventory.equippedTool;
    if (eq && ITEMS[eq.id].beam) {
      // flashlight: a bright white light thrown ahead of you
      const f = this.camera.forward;
      this.renderer.points.push({ pos: [p.pos[0] + f[0] * 6, p.pos[1] + 1.4, p.pos[2] + f[2] * 6], intensity: 7, color: [1, 0.97, 0.88] });
      this.renderer.points.push({ pos: [p.pos[0], p.pos[1] + 1.8, p.pos[2]], intensity: 1.5, color: [1, 0.97, 0.88] });
      this.torchT = (this.torchT || 0) + dt;
      if (this.torchT >= 1) { this.torchT = 0; this.inventory.damageEquipped(1); }
    } else if (eq && ITEMS[eq.id].light) {
      this.renderer.points.push({ pos: [p.pos[0], p.pos[1] + 2, p.pos[2]], intensity: 4 + Math.sin(this.time * 11) * 0.3, color: [1, 0.6, 0.25] });
      this.torchT = (this.torchT || 0) + dt;
      if (this.torchT >= 1) { this.torchT = 0; this.inventory.damageEquipped(1); }
    } else if (this.inventory.lightGear() && this.dayNight.isNight) {
      // miner helmet lamp: lights automatically at night, wears the helmet slowly
      const f = this.camera.forward;
      this.renderer.points.push({ pos: [p.pos[0] + f[0] * 3, p.pos[1] + 1.8, p.pos[2] + f[2] * 3], intensity: 4.5, color: [1, 0.95, 0.8] });
      this.helmT = (this.helmT || 0) + dt;
      if (this.helmT >= 20) { this.helmT = 0; this.inventory.wearGear(['head'], 1); }
    }
    // ambience: waves louder near the shore
    this.audio.waveProximity = MathU.clamp(1.2 - this.world.heightAt(p.pos[0], p.pos[2]) / 12, 0.2, 1.2);
    this.audio.envUpdate(this, dt); this.audio.directMusic(this, dt); // Parts 27/28: forest ambience + music director
    // discoveries, fog of war, GPS arrival
    this.explore.check(dt);
    this.dive.update(dt); // Parts 25/26
    this.expedition.update(dt);
    this.ui.map.tick(dt);
    this.ui.minimap.tick(dt); // Part 13
    // autosave
    this.autosaveT += dt;
    const every = this.save.settings.autosave; // Part 13: autosave interval (minutes, 0 = off)
    if (every && this.autosaveT > every * 60) { this.autosaveT = 0; if (this.saveGame()) this.ui.toast('Autosaved', 'info'); }
    this.save.profile.stats.playtime += dt;
    if (this._profileDirty && (this._profT = (this._profT || 0) + dt) > 5) { this._profT = 0; this._profileDirty = false; this.save.saveProfile(); }
    this.ui.updateHUD(dt);
  }

  /* ---------------------------------------------- main loop */
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    // Part 13: FPS limit (settings), 30 FPS in menus in low-power mode
    const cap = this.state !== 'game' && this.menuFps ? Math.min(this.fpsLimit || 30, 30) : this.fpsLimit;
    if (cap && now - this.last < 1000 / cap - 2) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.renderer.time = this.time;
    const t0 = performance.now();
    try { this.input.poll(this, dt); } catch (e) { console.error(e); }
    try { this.frame(dt); } catch (e) { console.error(e); }
    try { if (this.prog) this.prog.update(dt); } catch (e) { console.error(e); }
    try { if (this.cos) this.cos.update(dt); } catch (e) { console.error(e); }
    try { if (this.ui && this.ui.settings) this.ui.settings.padNav(this.input); } catch (e) { console.error(e); }
    this.input.endFrame();
    this.settings.tick(dt, performance.now() - t0);
    try { const iv = this._ivPrev ? now - this._ivPrev : 16; this._ivPrev = now; this.platform.update(dt, iv); } catch (e) { console.error(e); }
  }
  frame(dt) {
    const s = this.state;
    if (s === 'startup') {
      // animated camera behind the startup screen
      const L = this.world.lobby, st = L.stage, a = this.time * 0.05 + 1.2;
      this.world.updateClouds(dt);
      this.world.updateFires(dt, this.time, this.world.lobbyFires);
      this.renderer.render(this.lobbyRoot, { pos: [st[0] + Math.cos(a) * 60, st[1] + 22, st[2] + Math.sin(a) * 60], target: [st[0], st[1] + 2, st[2]], fov: 0.9, far: 2000 }, { water: this.waterMesh, shadowFocus: st, shadowExtent: 40 });
      return;
    }
    if (s === 'intro') {
      this.introT += dt;
      const L = this.world.lobby;
      // Parts 27/28: shot list from the CinematicManager (camera path, fades, subtitles)
      const cam = this.cine.introFrame(dt);
      if (!cam) { this.finishIntro(); return; }
      this.dayNight.apply(ISLANDS[0].sky);
      this.world.updateClouds(dt);
      this.world.updateFires(dt, this.time, this.world.lobbyFires);
      this.lobbyChar.update(dt, 0);
      this.renderer.render(this.lobbyRoot, cam, { water: this.waterMesh, shadowFocus: L.stage, shadowExtent: 40 });
      if (this.input.justPressed.size && this.introT > 0.4) this.finishIntro();
      return;
    }
    if (s === 'loading' || s === 'lobby' || s === 'character' || s === 'island' || s === 'store') {
      this.world.updateClouds(dt);
      this.world.updateFires(dt, this.time, this.world.lobbyFires);
      if (s === 'character' || s === 'store') {
        if (s === 'store' && this.lobbyChar.emoting) this.lobbyChar.update(dt, 0); else this.characters.updatePreview(dt);
        this.lobbyChar.root.rot[1] = Math.atan2(-this.world.lobby.dir[0], -this.world.lobby.dir[2]) + this.characters.previewYaw;
        this._renderLobbyFrame(this._charCam(s === 'store' && innerWidth > 1000 ? 0.32 : 0));
      } else {
        if (s === 'lobby' && this.lobbyChar.anim === 'idle' && Math.random() < dt / 9) this.lobbyChar.play('wave');
        this.lobbyChar.update(dt, 0);
        this.lobbyChar.root.rot[1] = MathU.angleLerp(this.lobbyChar.root.rot[1], Math.atan2(-this.world.lobby.dir[0], -this.world.lobby.dir[2]), dt * 3);
        this.lobbyChar.root.pos[1] = this.characters.basePos[1];
        if (s !== 'loading') this._renderLobbyFrame(this._lobbyCam(this.time));
      }
      if (s !== 'loading' && this.input.pressed('Escape') && this.ui.openWindow) this.ui.closeWindow();
      return;
    }
    if (s === 'spawn') return;
    if (s === 'game') {
      this.updateGame(dt);
      const cam = this.camera.cam;
      const r = this.renderer;
      // Parts 25/26: underwater and cave looks are a temporary environment (weather and day/night stay untouched)
      const env = r.env, ov = this.expedition.envOverride(env) || this.dive.envOverride(env);
      let saved = null;
      if (ov) { saved = {}; for (const k in ov) saved[k] = env[k]; Object.assign(env, ov); }
      r.render(this.world.root, this.cine.cam || cam, { water: this.expedition.inCave ? null : this.waterMesh, shadowFocus: this.player.pos, shadowExtent: 45 }); // Parts 27/28: cinematic camera
      if (saved) Object.assign(env, saved);
    }
  }
}

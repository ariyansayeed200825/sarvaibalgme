/* =========================================================
   FarmManager (Part 7): crops, soil & water, fertilizer, farm
   animals, cooking stations and farm progression.

   State lives on the building structures themselves (s.farm),
   so it is saved with buildings / per-island states and synced
   through the server's structure list in shared worlds. All
   rules come from the pure Farm functions in farmdata.js — the
   server runs the very same code for shared worlds:
     · single player: this manager ticks every farm structure
       by the game-hour delta (catching up on sleep, travel and
       reloads, capped at 72 h with average climate)
     · shared world: the server ticks and owns farm state; every
       action is a 'farm_op' request and the server computes
       yields once, so nothing can be collected twice.
   Animal movement in pens is cosmetic and local.
   ========================================================= */
const FARM_CATCHUP_CAP = 72;
const CAN_ID = 'watering_can';

class FarmManager {
  constructor(game) {
    this.game = game;
    this.known = new Set(); // recipes taught by Pip
    this.seedPref = null;
    this.fertPref = null;
    this.vis = new Map(); // structure id -> visuals
    this.acc = 0; this.visAcc = 0;
    this.toastGate = {};
  }
  get B() { return this.game.building; }
  get W() { return this.game.world; }
  get shared() { return this.game.mp && this.game.mp.inWorld; }
  get xp() { return (this.game.progress.w && this.game.progress.w.farm_xp) || 0; }
  get level() { return Farm.levelFor(this.xp).level; }
  farmStructs() { return this.B.structures.filter((s) => s.done && s.farm); }

  /* ------------------------------------------------ progression */
  addXp(map) {
    let n = 0;
    for (const k in map) n += (FARM_XP[k] || 0) * map[k];
    if (!n) return;
    n = Math.round(n * (1 + 0.25 * this.game.prog.sk('f_hand'))); // Part 12: Farm Hand
    const before = this.level;
    this.game.stats('farm_xp', n);
    const L = Farm.levelFor(this.xp);
    if (L.level > before) {
      this.game.ui.toast(`🌾 FARMING LEVEL ${L.level}: ${L.name}! Unlocked: ${L.unlocks}`, 'good', true);
      this.game.audio.sfx('reward');
    }
  }
  recipeKnown(R) {
    if (!R.learn) return true;
    if (this.game.prog.p.recipes.includes(R.id)) return true; // Part 12: recipes from level / achievement rewards (every world)
    if (R.learn === 'pip') return this.known.has(R.id);
    if (R.learn.startsWith('level:')) return this.level >= +R.learn.slice(6);
    return false;
  }
  learnText(R) { return R.learn === 'pip' ? 'Learn it from Pip the cook' : R.learn && R.learn.startsWith('level:') ? `Reach farming level ${R.learn.slice(6)}` : ''; }
  learn(id) { if (this.known.has(id)) return false; this.known.add(id); return true; }
  seedUnlocked(id) { const C = CROPS[id]; return C.tier <= 1 || (C.tier === 2 && this.level >= 2) || (C.tier >= 3 && this.level >= 4); }

  /* ------------------------------------------------ environment */
  env() {
    const g = this.game, Wt = g.weather, isl = g.world.def.id, C = CLIMATE[isl] || CLIMATE.desert;
    const day = 1 - (g.renderer.env.night || 0);
    const S = g.seasons;
    const temp = C.night + (C.day - C.night) * MathU.smooth(day) + (Wt ? Wt._mix('temp') + (Wt.eventTemp || 0) : 0) + (S ? S.tempOffset() : 0);
    const T = Wt && WEATHER_TYPES[Wt.type];
    // Part 16: season, drying (sun, heat, wind, summer) and frost
    const dry = (Wt ? 1 + Math.max(0, Wt.wind - 0.5) * 0.4 + (['sunny', 'heatwave'].includes(Wt.type) ? 0.25 : 0) : 1) * (S ? S.waterUse() : 1);
    return { rain: Wt ? (Wt.localSnow ? 0 : Wt._mix('rain')) : 0, temp, storm: !!(T && (T.thunder || Wt.type === 'snowstorm' || Wt.type === 'sandstorm')), island: isl, night: g.dayNight.isNight,
      season: S ? S.id : null, seasonGrowth: S ? S.growth() : 1, dry, frost: temp <= 0, eventGrowth: this.eventGrowth || 1 };
  }
  /* average conditions for long catch-up periods (travel, reload) */
  avgEnv() {
    const isl = this.game.world.def.id, C = CLIMATE[isl] || CLIMATE.desert;
    let tw = 0, rain = 0;
    for (const k in C.weights) { tw += C.weights[k]; rain += C.weights[k] * (WEATHER_TYPES[k].rain || 0); }
    const S = this.game.seasons;
    return { rain: rain / tw, temp: (C.day + C.night) / 2 + (S ? S.tempOffset() : 0), storm: false, island: isl, night: false, season: S ? S.id : null, seasonGrowth: S ? S.growth() : 1, dry: S ? S.waterUse() : 1 };
  }
  now() { return this.game.weather ? this.game.weather.hours() : this.game.dayNight.day * 24 + this.game.dayNight.time; }
  allStructs() { return this.B.structures.filter((s) => s.done); }

  /* ------------------------------------------------ simulation (single player) */
  update(dt) {
    if (this.game.state !== 'game') return;
    this.visAcc += dt;
    if (!this.shared) {
      this.acc += dt;
      if (this.acc >= 0.5) { this.acc = 0; this.simulate(); }
    }
    if (this.visAcc >= 0.25) { this.visAcc = 0; this.syncVisuals(); }
    this.animateAnimals(dt);
    this._noteT = (this._noteT || 0) - dt;
    if (this._noteT <= 0) { this._noteT = 5; this.weatherNotes(); }
  }
  /* Part 16: explain how the weather is affecting your crops (never silent failures) */
  weatherNotes() {
    const g = this.game, W = g.weather, plots = this.allStructs().filter((s) => s.farm && s.farm.cells && s.farm.cells.some((c) => c.crop && !c.dead));
    if (!plots.length || !W || (g.save.settings.weatherWarnings === false)) return;
    const env = this.env(), A = g.ui.alerts, outside = plots.filter((s) => !(PLOT_TYPES[s.type] || {}).greenhouse);
    const key = (k) => { const id = k + ':' + W.type + ':' + (g.seasons ? g.seasons.id : ''); if (this._noted === id) return false; this._noted = id; return true; };
    if (env.rain > 0.2 && outside.length && key('rain')) A.push('farmwx', '🌧 Rain is watering your outdoor crops — rain barrels are filling too', 'info', 12);
    else if (env.frost && outside.some((s) => s.farm.cells.some((c) => c.crop && CROPS[c.crop].temp[0] > 0)) && key('frost')) A.push('farmwx', '❄ Frost: crops that need warmth stop growing and get damaged outside — a greenhouse protects them', 'warn', 20);
    else if (env.dry > 1.25 && env.rain < 0.05 && outside.length && key('dry')) A.push('farmwx', '☀ Hot, dry weather: soil dries out faster — water your crops more often', 'warn', 15);
    else if (env.storm && outside.length && key('storm')) A.push('farmwx', '⛈ Storm: exposed crops are being battered — they recover with good care afterwards', 'warn', 15);
    else if (env.seasonGrowth < 0.8 && key('winter')) A.push('farmwx', `${g.seasons.def.icon} ${g.seasons.def.name}: crops grow slower outside (×${env.seasonGrowth.toFixed(2)}); greenhouses are not slowed`, 'info', 15);
  }
  simulate() {
    const now = this.now(), all = this.allStructs(), envNow = this.env();
    let events = [];
    for (const s of all) {
      if (!s.farm) continue;
      if (s.farm.t === undefined) { s.farm.t = now; continue; }
      let h = now - s.farm.t;
      if (h <= 0) { s.farm.t = now; continue; }
      const env = h > 2 ? this.avgEnv() : envNow;
      h = Math.min(h, FARM_CATCHUP_CAP);
      while (h > 0) {
        const step = Math.min(1, h);
        for (const e of Farm.tick(s, step, env, all)) events.push({ ...e, s });
        h -= step;
      }
      s.farm.t = now;
      s._dirty = true;
    }
    this.onEvents(events);
  }
  onEvents(events) {
    const ui = this.game.ui, seen = new Set();
    for (const e of events) {
      if (e.type === 'born') this.game.stats('animals_born', 1); // Part 23/24: counted for every birth (toasts are rate-limited)
      const k = e.type + (e.crop || e.kind || e.recipe || '');
      if (seen.has(k)) continue;
      seen.add(k);
      const gate = this.toastGate[k] ?? -1e9, t = performance.now();
      if (t - gate < 20000) continue;
      this.toastGate[k] = t;
      if (e.type === 'stage' && e.stage === 5) ui.toast(`🌾 ${CROPS[e.crop].name} is ready to harvest`, 'good');
      else if (e.type === 'withered') ui.toast(`🥀 A ${CROPS[e.crop].name.toLowerCase()} plant withered — keep the soil watered`, 'warn');
      else if (e.type === 'product') ui.toast(`${FARM_ANIMALS[e.kind].icon} Your ${FARM_ANIMALS[e.kind].name.toLowerCase()} has ${ITEMS[FARM_ANIMALS[e.kind].product].name.toLowerCase()} for you`, 'good');
      else if (e.type === 'sick') ui.toast('🐾 One of your animals is very sick — give it food and water', 'warn', true);
      else if (e.type === 'done') { ui.toast(`🍲 ${Farm.recipe(e.recipe).name} is ready — collect it before it burns!`, 'good'); this.game.audio.sfx('craft'); }
      else if (e.type === 'born') { ui.toast(`🐣 A baby ${FARM_ANIMALS[e.kind].name.toLowerCase()} was born: ${e.name}!`, 'good', true); this.game.audio.sfx('reward'); }
      else if (e.type === 'honey') ui.toast('🍯 A beehive has honey ready', 'good');
      else if (e.type === 'burnt') { ui.toast(`🔥 Your ${Farm.recipe(e.recipe).name} burnt!`, 'warn', true); this.game.audio.sfx('error'); }
    }
    if (events.length && ui.farm) ui.farm.refresh();
  }

  /* ------------------------------------------------ operations */
  // shared rule set; in shared worlds the server applies it and answers with the new farm state
  async op(s, op, args = {}) {
    const inv = this.game.inventory;
    if (op === 'cook_put' && args.fr === undefined) args.fr = Math.round(inv.bag.freshOf(args.item, args.qty || 1)); // Part 23/24
    if (this.shared) {
      if (s._farmBusy) return { error: 'Please wait…' };
      s._farmBusy = true;
      try {
        const r = await this.game.mp.req('farm_op', { id: s.id, op, ...args });
        if (r.farm) { s.farm = r.farm; s._dirty = true; }
        return this._settle(r.res, args, op);
      } catch (e) { return { error: e.message }; } finally { s._farmBusy = false; }
    }
    const res = Farm.apply(s, op, args, { all: this.allStructs(), rand: Math.random, hours: this.now(), island: this.game.world.def.id });
    if (res.err) return { error: res.err };
    if (!inv.has(res.take)) return { error: 'Missing items' }; // defensive — callers check first
    s._dirty = true;
    return this._settle(res, args, op);
  }
  _settle(res, args, op) {
    if (!res) return { error: 'No response' };
    if (res.err) return { error: res.err };
    const inv = this.game.inventory, g = this.game;
    if (Object.keys(res.take || {}).length) inv.consume(res.take);
    const give = { ...(res.give || {}) };
    // Part 12 farming skills (bonus produce is the player's own, added after the farm accepted the action)
    const main = Object.keys(give)[0];
    if (op === 'harvest' && main) {
      if (g.prog.chance('f_thumb', 0.2)) give[main] += 1;
      const seed = Object.values(CROPS).find((C) => C.item === main || CROPS[main] === C);
      const seedId = seed && seed.seed;
      if (seedId && g.prog.chance('f_seed', 0.25)) give[seedId] = (give[seedId] || 0) + 1;
    }
    if (op === 'collect' && main) { if (g.prog.chance('f_rancher', 0.25)) give[main] += 1; g.stats('animal_products', give[main]); }
    if (Object.keys(give).length) {
      const r = inv.addItems(give, res.fr);
      if (!r.ok) {
        // never lose produce: drop what doesn't fit at the player's feet
        const p = g.player;
        for (const k in r.left) g.resources.addDrop(makeStack(k, r.left[k]), [p.pos[0], g.world.groundAt(p.pos[0], p.pos[2], p.pos[1] + 1) + 0.02, p.pos[2]]);
        const fit = { ...give }; for (const k in r.left) { fit[k] -= r.left[k]; if (fit[k] <= 0) delete fit[k]; }
        if (Object.keys(fit).length) inv.addItems(fit);
        g.ui.toast('Backpack full — some items were dropped on the ground', 'warn');
      }
    }
    for (const k in res.stats || {}) g.stats(k, res.stats[k]);
    this.addXp(res.xp || {});
    if (this.game.ui.farm) this.game.ui.farm.refresh();
    return { items: Object.keys(give).length ? give : undefined, msg: res.msg, used: res.used, got: res.got };
  }
  /* ---- tools in the backpack (not necessarily equipped) ---- */
  toolStack(id) { const st = this.game.inventory.bag.slots.filter((x) => x && x.id === id); return st.sort((a, b) => (b.dur || 0) - (a.dur || 0))[0] || null; }
  canWater() { const c = this.toolStack(CAN_ID); return c ? Math.floor(c.dur) : 0; }
  canSpace() { const c = this.toolStack(CAN_ID); return c ? ITEMS[CAN_ID].durability - Math.floor(c.dur) : 0; }
  _wearTool(id, n = 1) {
    const inv = this.game.inventory, s = this.toolStack(id);
    if (!s) return;
    s.dur = Math.max(0, s.dur - n);
    if (s.dur <= 0 && !ITEMS[id].liquid) {
      const i = inv.bag.slots.indexOf(s); if (i >= 0) inv.bag.slots[i] = null;
      if (inv.equipped === s) inv.equipped = null;
      this.game.ui.toast(`💥 Your ${ITEMS[id].name} broke!`, 'warn', true);
    }
    inv.changed();
  }
  _fillCan(n) { const s = this.toolStack(CAN_ID); if (!s) return 0; const add = Math.min(n, ITEMS[CAN_ID].durability - Math.floor(s.dur)); s.dur += add; this.game.inventory.changed(); return add; }
  /* refill from fresh sources (spring / rain collector); returns result for the interaction system */
  refillCan(source, s) {
    const space = this.canSpace();
    if (!this.toolStack(CAN_ID)) return { error: 'You need a watering can' };
    if (space <= 0) return { error: 'Your watering can is already full' };
    let n = space;
    if (source === 'collector') { n = Math.min(space, Math.floor(s.water) * 3); if (n <= 0) return { error: 'The collector is empty. Wait for more rain.' }; s.water -= Math.ceil(n / 3); }
    this._fillCan(n);
    this.game.audio.sfx('drink');
    return { msg: `💧 Watering can filled (${Math.floor(this.toolStack(CAN_ID).dur)}/${ITEMS[CAN_ID].durability})` };
  }

  /* ---- high level actions used by the world prompts and the farm UI ---- */
  async till(s, i) {
    if (!this.toolStack('hoe')) return { error: 'You need a Garden Hoe (craft it: 2 wood, 2 stone, 1 rope)' };
    const r = await this.op(s, 'till', { cell: i });
    if (!r.error) { this._wearTool('hoe', 1); this.game.audio.sfx('chop'); this._anim('hoe'); r.msg = r.msg || 'Soil prepared'; }
    return r;
  }
  seedsInBag() { return Object.values(CROPS).map((C) => C.seed).filter((id) => this.game.inventory.count(id) > 0); }
  currentSeed() { const list = this.seedsInBag(); return list.includes(this.seedPref) ? this.seedPref : list[0] || null; }
  async plant(s, i, seed) {
    seed = seed || this.currentSeed();
    if (!seed) return { error: 'You have no seeds — buy them from Lena or recover them when harvesting' };
    if (!this.game.inventory.count(seed)) return { error: `No ${ITEMS[seed].name} left` };
    const r = await this.op(s, 'plant', { cell: i, seed });
    if (!r.error) { this.seedPref = seed; this.game.audio.sfx('place'); this._anim('plant'); r.msg = `Planted ${ITEMS[seed].name.toLowerCase()}`; }
    return r;
  }
  async water(s, i) {
    if (!this.toolStack(CAN_ID)) return { error: 'You need a watering can (craft it at a workbench)' };
    const r = await this.op(s, 'water', { cell: i, units: this.canWater() });
    if (!r.error) { this._wearTool(CAN_ID, r.used || 1); this.game.audio.sfx('drink'); this._anim('water'); r.msg = i === 'all' ? `Watered ${r.used} spot${r.used > 1 ? 's' : ''}` : 'Watered'; }
    return r;
  }
  fertsInBag() { return Object.values(FERTILIZERS).map((F) => F.item).filter((id) => this.game.inventory.count(id) > 0); }
  async fertilize(s, i, item) {
    item = item || (this.fertsInBag().includes(this.fertPref) ? this.fertPref : this.fertsInBag()[0]);
    if (!item) return { error: 'You have no fertilizer — make compost at a compost bin' };
    const r = await this.op(s, 'fert', { cell: i, item });
    if (!r.error) { this.fertPref = item; this.game.audio.sfx('place'); this._anim('plant'); r.msg = `${ITEMS[item].name} worked into the soil`; }
    return r;
  }
  async harvest(s, i) {
    const r = await this.op(s, 'harvest', { cell: i });
    if (!r.error) { this.game.audio.sfx('pickup'); this._anim('pick'); }
    return r;
  }
  async harvestAll(s) {
    const total = {}; let n = 0;
    for (let i = 0; i < s.farm.cells.length; i++) {
      const c = s.farm.cells[i];
      if (!c.crop || c.dead || c.g < 1) continue;
      const r = await this.op(s, 'harvest', { cell: i });
      if (r.error) return r;
      n++; for (const k in r.items || {}) total[k] = (total[k] || 0) + r.items[k];
    }
    if (!n) return { error: 'Nothing is ready to harvest' };
    this.game.audio.sfx('pickup');
    return { items: total };
  }
  async clear(s, i) { const r = await this.op(s, 'clear', { cell: i }); if (!r.error) { this.game.audio.sfx('chop'); r.msg = 'Cleared'; } return r; }
  _anim(a) { const p = this.game.player; p.gathering = true; p.gatherAnim = a; this.game.interaction.animT = a === 'gather' ? 0.5 : 0.9; } // Part 20: hoe, plant, water and pick animations

  /* ---- animals ---- */
  async fillFeeder(s, item) {
    const inv = this.game.inventory;
    item = item || Object.keys(FEEDS).find((k) => inv.count(k) > 0);
    if (!item) return { error: 'You have no animal food (feed, wheat, corn, cabbage, carrots or crop waste)' };
    const room = FEEDER_CAP - s.farm.food;
    const qty = Math.min(inv.count(item), Math.max(1, Math.ceil(room / FEEDS[item])));
    const r = await this.op(s, 'feed', { item, qty });
    if (!r.error) { this.game.audio.sfx('place'); r.msg = `Feeder filled with ${ITEMS[item].name.toLowerCase()} (${Math.round(s.farm.food)}/${FEEDER_CAP})`; }
    return r;
  }
  async fillTrough(s) {
    const inv = this.game.inventory;
    const can = this.canWater();
    if (can > 0) {
      const r = await this.op(s, 'trough', { units: can, src: 'can' });
      if (!r.error) { this._wearTool(CAN_ID, r.used); this.game.audio.sfx('drink'); r.msg = `Trough filled (${Math.round(s.farm.water)}/${TROUGH_CAP})`; }
      return r;
    }
    const b = inv.count('bottle_clean');
    if (!b) return { error: 'Bring water: a filled watering can or clean water bottles' };
    const r = await this.op(s, 'trough', { units: b, src: 'bottle' });
    if (!r.error) { this.game.audio.sfx('drink'); r.msg = `Trough filled (${Math.round(s.farm.water)}/${TROUGH_CAP})`; }
    return r;
  }
  async barrelDraw(s) {
    if (!this.toolStack(CAN_ID)) return { error: 'You need a watering can' };
    const r = await this.op(s, 'barrel_draw', { space: this.canSpace() });
    if (!r.error) { this._fillCan(r.got); this.game.audio.sfx('drink'); r.msg = `💧 Watering can filled (${Math.floor(this.toolStack(CAN_ID).dur)}/${ITEMS[CAN_ID].durability})`; }
    return r;
  }
  async towerDraw(s) { // Part 23/24
    if (!this.toolStack(CAN_ID)) return { error: 'You need a watering can' };
    const r = await this.op(s, 'tower_draw', { space: this.canSpace() });
    if (!r.error) { this._fillCan(r.got); this.game.audio.sfx('drink'); r.msg = `💧 Watering can filled (${Math.floor(this.toolStack(CAN_ID).dur)}/${ITEMS[CAN_ID].durability})`; }
    return r;
  }
  async barrelPour(s) {
    const r = await this.op(s, 'barrel_pour', { qty: this.game.inventory.count('bottle_clean') });
    if (!r.error) { this.game.audio.sfx('drink'); r.msg = `Barrel: ${Math.floor(s.farm.water)}/${BARREL_CAP} water`; }
    return r;
  }
  cratesInBag() { return Object.values(FARM_ANIMALS).map((A) => A.crate).filter((id) => this.game.inventory.count(id) > 0); }
  async release(pen, crate) {
    crate = crate || this.cratesInBag()[0];
    if (!crate) return { error: 'You have no animals in crates — buy them from Rosa' };
    const r = await this.op(pen, 'release', { crate });
    if (!r.error) { this.game.audio.creature(FARM_ANIMALS[ITEMS[crate].animal].sound, 0.8); }
    return r;
  }
  async collect(pen, aid) {
    const an = pen.farm.animals.find((x) => x.id === aid);
    if (!an) return { error: 'Animal not found' };
    const A = FARM_ANIMALS[an.kind], inv = this.game.inventory;
    const r = await this.op(pen, 'collect', { aid, hasTool: !A.tool || !!this.toolStack(A.tool), hasNeed: !A.needs || inv.count(A.needs) > 0 });
    if (!r.error) { if (A.tool) this._wearTool(A.tool, 1); this.game.audio.creature(A.sound, 0.7); this.game.audio.sfx('pickup'); }
    return r;
  }
  async collectAll(pen) {
    const total = {}; let n = 0, last = null;
    for (const an of pen.farm.animals.slice()) {
      while (an.ready > 0) {
        const r = await this.collect(pen, an.id);
        if (r.error) { last = r; break; }
        n++; for (const k in r.items || {}) total[k] = (total[k] || 0) + r.items[k];
      }
    }
    if (!n) return last || { error: 'No products are ready' };
    return { items: total, msg: last ? last.error : undefined };
  }
  async pet(pen, aid) { const r = await this.op(pen, 'pet', { aid }); if (!r.error) { const an = pen.farm.animals.find((x) => x.id === aid); if (an) this.game.audio.creature(FARM_ANIMALS[an.kind].sound, 0.6); } return r; }
  async pickup(pen, aid) { return this.op(pen, 'pickup', { aid }); }
  async clean(pen) {
    const p = this.game.player;
    if (p.stamina < 15) return { error: 'Too tired to clean the pen' };
    const r = await this.op(pen, 'clean', {});
    if (!r.error) { p.stamina -= 15; this._anim('gather'); this.game.audio.sfx('chop'); r.msg = 'Pen cleaned'; }
    return r;
  }
  penOf(s) { return this.B.structures.find((p) => p.done && p.farm && p.farm.kind === 'pen' && Farm.inside(p, s.pos)); }
  penInfo(pen) { const P = Farm.penParts(pen, this.allStructs()); const food = P.feeders.reduce((n, f) => n + f.food, 0), water = P.troughs.reduce((n, t) => n + t.water, 0); return { ...P, food, water, space: Farm.penSpace(pen), cap: PEN_TYPES[pen.type].space }; }

  /* ---- cooking ---- */
  cookState(s) { if (!s.farm && s.type === 'campfire') s.farm = Farm.initState('campfire'); return s.farm; }
  heatOn(s) { return Farm.heatOn(s, this.allStructs(), this.env()); }
  heatWhy(s) { return Farm.heatWhy(s, this.allStructs(), this.env()); }
  recipesFor(s) { return COOK_RECIPES.filter((R) => R.stations.includes(s.type)); }
  async cookPutRecipe(s, R) {
    // move exactly the ingredients the recipe still needs from the backpack onto the station
    const inv = this.game.inventory, f = this.cookState(s);
    for (const k in R.in) {
      const need = R.in[k] - (f.ing[k] || 0);
      if (need <= 0) continue;
      if (inv.count(k) < need) return { error: `Missing ${need - inv.count(k)} ${ITEMS[k].name}` };
      const r = await this.op(s, 'cook_put', { item: k, qty: need });
      if (r.error) return r;
    }
    return { msg: 'Ingredients placed' };
  }
  async cook(s, rid, heat) {
    const R = Farm.recipe(rid);
    if (!this.recipeKnown(R)) return { error: `You don't know this recipe yet — ${this.learnText(R)}` };
    const r = await this.op(s, 'cook_start', { r: rid, heat });
    if (!r.error) { this.game.audio.sfx('ignite'); r.msg = `Cooking ${R.name}…${this.heatOn(s) ? '' : ' (no heat yet: ' + this.heatWhy(s) + ')'}`; }
    return r;
  }

  /* ------------------------------------------------ visuals */
  syncVisuals() {
    const live = new Set();
    for (const s of this.B.structures) {
      if (!s.done || !s.farm || !this.W.root) continue;
      live.add(s.id);
      let v = this.vis.get(s.id);
      if (!v || v.s !== s) { if (v) this._dropVis(v); v = { s, root: new Node(null, { pos: s.pos.slice(), rot: [0, s.rot, 0] }), cells: [], animals: new Map(), sig: '' }; this.W.root.add(v.root); this.vis.set(s.id, v); s._dirty = true; }
      v.root.pos = s.pos.slice(); v.root.rot = [0, s.rot, 0]; v.root.visible = s.node.visible !== false;
      if (s.farm.kind === 'plot' && s._dirty) this._plotVis(v, s);
      else if (s.farm.kind === 'pen') this._penVis(v, s);
      else if (s.farm.kind === 'cook') this._cookVis(v, s);
      s._dirty = false;
    }
    for (const [id, v] of this.vis) if (!live.has(id)) { this._dropVis(v); this.vis.delete(id); }
  }
  _dropVis(v) {
    if (v.root.parent) v.root.parent.remove(v.root);
    if (v.fx) this._fx(v, false);
  }
  _plotVis(v, s) {
    const M = this.game.models, P = PLOT_TYPES[s.type], top = s.type === 'raised_bed' ? 0.36 : 0.09;
    P.cells.forEach(([x, z], i) => {
      const c = s.farm.cells[i];
      let cv = v.cells[i];
      if (!cv) {
        cv = v.cells[i] = { soil: v.root.add(new Node(M.get('farm_tilled', () => { const g = new GeoBuilder(); g.jitter = 0.03; g.box(0.8, 0.05, 0.8, SOIL_TILL, [0, 0, 0]); for (const k of [-0.25, 0, 0.25]) g.box(0.75, 0.03, 0.08, H(0x3c2818), [0, 0.04, k]); return g; }), { pos: [x, top - 0.02, z], castShadow: false })), crop: null, key: '' };
      }
      cv.soil.visible = c.tilled || !!c.crop;
      // wet soil is darker; dry soil turns pale
      const w = c.m / 100;
      cv.soil.tint = c.m < 15 ? [1.55, 1.35, 1.15] : [1.25 - w * 0.55, 1.2 - w * 0.55, 1.15 - w * 0.5];
      const st = c.crop ? Farm.stageOf(c.g) : -1;
      const key = c.crop ? c.crop + '_' + st : '';
      if (key !== cv.key) {
        if (cv.crop) v.root.remove(cv.crop);
        cv.crop = c.crop ? v.root.add(new Node(M.get('crop_' + key, () => CropModels.stage(c.crop, st)), { pos: [x, top, z], rot: [0, (i * 1.7) % 6.28, 0], sway: 0.35 })) : null;
        cv.key = key;
      }
      if (cv.crop) {
        // smooth growth within a stage
        const a = CROP_STAGE_AT[st], b = CROP_STAGE_AT[Math.min(5, st + 1)];
        const t = st >= 5 ? 1 : MathU.clamp((c.g - a) / Math.max(0.01, b - a), 0, 1);
        cv.crop.scale = st >= 5 ? 1 : 0.8 + 0.2 * t;
        cv.crop.tint = c.dead ? [0.55, 0.42, 0.28] : c.h < 40 ? [1.15, 1.05, 0.6] : [1, 1, 1];
      }
    });
  }
  _cookVis(v, s) {
    const on = s.farm.job && !s.farm.job.burnt && this.heatOn(s) && COOK_STATIONS[s.type] && COOK_STATIONS[s.type].heat === 'own';
    this._fx(v, on, s);
  }
  _fx(v, on, s) {
    const W = this.W;
    if (on && !v.fx) {
      const off = s.type === 'kitchen' ? [0.5, 0.95, 0] : s.type === 'cook_house' ? [1.8, 0.75, -2.4] : [0, 0.65, 0]; // Part 23/24: the cooking house's stove
      const c = Math.cos(s.rot), sn = Math.sin(s.rot);
      v.fx = W._fireFx(W.root, [s.pos[0] + c * off[0] + sn * off[2], s.pos[1] + off[1], s.pos[2] - sn * off[0] + c * off[2]]);
      v.fx.size = 0.35; v.fx.lit = true; W.fires.push(v.fx);
    } else if (!on && v.fx) {
      for (const n of [v.fx.flame, ...v.fx.sparks]) W.root.remove(n);
      W.fires = W.fires.filter((f) => f !== v.fx); v.fx = null;
    }
  }
  /* ---- farm animals: pooled rigs from the Part 6 creature builder ---- */
  _rig(kind) {
    const A = FARM_ANIMALS[kind], M = this.game.models;
    this._geo = this._geo || {};
    const geo = this._geo[kind] || (this._geo[kind] = Creature.build(A));
    const L = geo.layout, mesh = (part) => M.get('fa_' + kind + '_' + part, () => geo.parts[part]);
    const root = new Node(), body = root.add(new Node(mesh('body')));
    const r = { root, body, legs: [], wings: [], layout: L };
    if (geo.parts.head) r.head = body.add(new Node(mesh('head'), { pos: L.head }));
    if (geo.parts.tail) r.tail = body.add(new Node(mesh('tail'), { pos: L.tail }));
    if (geo.parts.leg) for (const p of L.legs || []) r.legs.push(body.add(new Node(mesh('leg'), { pos: p.slice(0, 3), rot: [0, p[3] || 0, 0] })));
    if (geo.parts.wing) (L.wings || []).forEach((p, i) => r.wings.push(body.add(new Node(mesh('wing'), { pos: p, rot: [0, i ? Math.PI : 0, 0] }))));
    return r;
  }
  _penVis(v, pen) {
    const want = new Set(pen.farm.animals.map((a) => a.id));
    for (const [id, e] of v.animals) if (!want.has(id)) { v.root.remove(e.r.root); v.animals.delete(id); }
    const P = PEN_TYPES[pen.type];
    for (const a of pen.farm.animals) {
      if (v.animals.has(a.id)) continue;
      const r = this._rig(a.kind);
      const e = { a, r, x: (Math.random() - 0.5) * (P.hw - 1), z: (Math.random() - 0.5) * (P.hd - 1), yaw: Math.random() * 6.28, state: 'idle', t: Math.random() * 3, phase: Math.random() * 6, speed: 0, tx: 0, tz: 0, pen };
      v.root.add(r.root);
      v.animals.set(a.id, e);
    }
    for (const e of v.animals.values()) e.a = pen.farm.animals.find((x) => x.id === e.a.id) || e.a;
  }
  _localOf(pen, pos) { const dx = pos[0] - pen.pos[0], dz = pos[2] - pen.pos[2], c = Math.cos(pen.rot), s = Math.sin(pen.rot); return [c * dx - s * dz, s * dx + c * dz]; }
  animateAnimals(dt) {
    const p = this.game.player, night = this.game.dayNight.isNight;
    if (!p) return;
    for (const v of this.vis.values()) {
      if (!v.animals.size) continue;
      const pen = v.s, P = PEN_TYPES[pen.type], far = V3.dist2D(p.pos, pen.pos) > 70;
      v.root.visible = !far;
      if (far) continue;
      v._parts = v._parts && v._partsT > performance.now() ? v._parts : null;
      if (!v._parts) { const all = this.allStructs(); const pp = Farm.penParts(pen, all); v._parts = { feeders: all.filter((o) => o.type === 'feeder' && Farm.inside(pen, o.pos)), troughs: all.filter((o) => o.type === 'water_trough' && Farm.inside(pen, o.pos)), shelter: all.find((o) => o.type === 'animal_shelter' && Farm.inside(pen, o.pos)), pp }; v._partsT = performance.now() + 2000; }
      for (const e of v.animals.values()) {
        const A = FARM_ANIMALS[e.a.kind], a = e.a;
        e.t -= dt;
        if (e.t <= 0) {
          // choose behaviour from real needs
          const feeder = a.food < 60 && v._parts.feeders.find((f) => f.farm.food > 0);
          const trough = a.water < 60 && v._parts.troughs.find((t) => t.farm.water > 0);
          if (night || a.rest < 15) { e.state = 'sleep'; const sh = v._parts.shelter; if (sh) [e.tx, e.tz] = this._localOf(pen, sh.pos).map((q) => q + (Math.random() - 0.5)); else { e.tx = e.x; e.tz = e.z; } e.t = 6; }
          else if (trough) { e.state = 'drink'; [e.tx, e.tz] = this._localOf(pen, trough.pos); e.tx += (Math.random() - 0.5) * 0.8; e.tz += 0.6; e.t = 5; }
          else if (feeder) { e.state = 'eat'; [e.tx, e.tz] = this._localOf(pen, feeder.pos); e.tx += (Math.random() - 0.5) * 0.8; e.tz += 0.6; e.t = 6; }
          else if (Math.random() < 0.55) { e.state = 'walk'; e.tx = (Math.random() * 2 - 1) * (P.hw - 0.7); e.tz = (Math.random() * 2 - 1) * (P.hd - 0.7); e.t = 4 + Math.random() * 4; }
          else { e.state = 'idle'; e.t = 2 + Math.random() * 4; }
          if (Math.random() < 0.12 && V3.dist2D(p.pos, pen.pos) < 25) this.game.audio.creature(A.sound, 0.35);
        }
        const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz);
        const sp = (a.sick ? 0.4 : 1) * A.speed * (e.state === 'sleep' ? 0.7 : 1);
        if (d > 0.15 && e.state !== 'idle') {
          e.speed = sp;
          e.x += (dx / d) * sp * dt; e.z += (dz / d) * sp * dt;
          const yaw = Math.atan2(dx, dz);
          e.yaw += Math.atan2(Math.sin(yaw - e.yaw), Math.cos(yaw - e.yaw)) * Math.min(1, dt * 5);
        } else e.speed = 0;
        e.x = MathU.clamp(e.x, -P.hw + 0.5, P.hw - 0.5); e.z = MathU.clamp(e.z, -P.hd + 0.5, P.hd - 0.5);
        const lying = e.state === 'sleep' && d <= 0.15, head = (e.state === 'eat' || e.state === 'drink') && d <= 0.15;
        const R = e.r, L = R.layout;
        // root is a child of the pen visual (already rotated); terrain height in pen-local frame
        const c = Math.cos(pen.rot), s = Math.sin(pen.rot);
        const wx = pen.pos[0] + c * e.x + s * e.z, wz = pen.pos[2] - s * e.x + c * e.z;
        R.root.pos = [e.x, this.W.groundAt(wx, wz, pen.pos[1] + 1) - pen.pos[1], e.z];
        R.root.rot = [0, e.yaw, 0];
        { const stg = ANIMAL_STAGE(a); R.root.scale = stg === 'baby' ? 0.45 : stg === 'young' ? 0.72 : 1; } // Part 23/24: animals grow up
        e.phase += dt * (2 + e.speed * 6);
        R.body.pos = lying && !L.bird ? [0, -(L.height || 0.5) * 0.42, 0] : [0, lying ? -0.08 : 0, 0];
        R.body.tint = a.sick ? [1.1, 0.95, 0.8] : [1, 1, 1];
        R.legs.forEach((leg, i) => { const side = i % 2 ? 1 : -1, front = i < 2 ? 1 : -1; let ang = Math.sin(e.phase + (side * front > 0 ? 0 : Math.PI)) * Math.min(0.7, e.speed * 0.6); if (lying && !L.bird) ang = front * 1.2; leg.rot = [ang, leg.rot[1], 0]; });
        if (R.head) R.head.rot = [MathU.lerp(R.head.rot[0], head ? 0.9 + Math.sin(this.game.time * 3 + e.phase) * 0.12 : lying ? 0.5 : 0, Math.min(1, dt * 5)), Math.sin(this.game.time * 0.6 + e.phase) * (e.state === 'idle' ? 0.35 : 0), 0];
        if (R.tail) R.tail.rot = [-0.3, Math.sin(this.game.time * 3 + e.phase) * 0.25, 0];
        R.wings.forEach((w) => (w.rot = [0, w.rot[1], e.state === 'walk' && e.speed > 0 ? Math.sin(this.game.time * 9 + e.phase) * 0.25 - 0.1 : -0.1]));
        e.world = [wx, R.root.pos[1] + pen.pos[1], wz];
      }
    }
  }

  /* ------------------------------------------------ interaction provider */
  _cellWorld(s, i) {
    const [x, z] = PLOT_TYPES[s.type].cells[i], c = Math.cos(s.rot), sn = Math.sin(s.rot);
    return [s.pos[0] + c * x + sn * z, s.pos[1], s.pos[2] - sn * x + c * z];
  }
  cellInfo(s, i) {
    const c = s.farm.cells[i];
    if (!c.crop) return { name: c.tilled ? 'Tilled soil' : 'Untilled soil', detail: `Moisture ${Math.round(c.m)}% · Soil ${Math.round(s.farm.soil)}%${c.fert ? ' · ' + FERTILIZERS[c.fert].name : ''}` };
    const C = CROPS[c.crop], st = Farm.stageOf(c.g), env = this.env();
    const { why } = Farm.growthFactor(c, s.farm, s.type, env);
    const eta = Farm.eta(c, s.farm, s.type, env);
    const stName = c.dead ? 'Withered' : CROP_STAGES[st];
    return {
      name: `${C.name} — ${stName}${c.dead || st >= 5 ? '' : ` (${Math.round(c.g * 100)}%)`}`,
      detail: `💧 ${Math.round(c.m)}% · ❤ ${Math.round(c.h)}%${c.fert ? ' · 🧪' : ''}${!c.dead && st < 5 ? (eta === Infinity ? ' · ⛔ growth stopped' : ` · ~${Math.ceil(eta)} h left`) : ''}`,
      hint: c.dead ? 'Clear it and replant' : why.length ? '⚠ ' + why.join(', ') : '',
    };
  }
  _act(r) { return r && typeof r.then === 'function' ? (r.then((x) => this.game.interaction._run({ run: () => x }, null)), {}) : r; }
  interactables(pos, facing, out) {
    if (this.B.active || this.game.state !== 'game') return;
    const inv = this.game.inventory;
    const near = (s, d) => V3.dist2D(s.pos, pos) < d && Math.abs(s.pos[1] - pos[1]) < 2.5;
    for (const s of this.B.structures) {
      if (!s.done || !s.farm || s.hp <= 0) continue;
      const f = s.farm;
      if (f.kind === 'plot') {
        if (!near(s, 4.5)) continue;
        f.cells.forEach((c, i) => {
          const wp = this._cellWorld(s, i), dx = wp[0] - pos[0], dz = wp[2] - pos[2], d = Math.hypot(dx, dz);
          if (d > 1.5) return;
          const dot = d > 0.3 ? (dx * facing[0] + dz * facing[2]) / d : 1;
          if (dot < -0.1) return;
          const info = this.cellInfo(s, i);
          const it = { key: 'fc' + s.id + '_' + i, name: info.name, detail: info.detail, hint: info.hint || '', pos: wp, score: d - dot * 0.8 - 0.4, actions: [] };
          const A = (label, run, disabled) => ({ key: 'interact', label, run: () => this._act(run()), disabled });
          if (c.crop && c.dead) it.actions.push(A('Clear withered plant', () => this.clear(s, i)));
          else if (c.crop && c.g >= 1) it.actions.push(A('Harvest', () => this.harvest(s, i)));
          else if (!c.tilled && !c.crop) it.actions.push(A(this.toolStack('hoe') ? 'Till soil (hoe)' : 'Till soil — needs a hoe', () => this.till(s, i), !this.toolStack('hoe')));
          else if (!c.crop) { const sd = this.currentSeed(); it.actions.push(A(sd ? `Plant ${ITEMS[sd].name} (${inv.count(sd)})` : 'Plant — no seeds', () => this.plant(s, i), !sd)); }
          else { const w = this.canWater(); it.actions.push(A(this.toolStack(CAN_ID) ? (w ? `Water (can ${w}/${ITEMS[CAN_ID].durability})` : 'Water — can is empty') : 'Water — needs a watering can', () => this.water(s, i), !w || c.m >= 99)); }
          it.actions.push({ key: 'alt', label: 'Plot details', run: () => { this.game.ui.farm.openPlot(s, i); return {}; } });
          out.push(it);
        });
      } else if (f.kind === 'pen') {
        if (!near(s, PEN_TYPES[s.type].hw + 1.5)) continue;
        const v = this.vis.get(s.id);
        if (v) for (const e of v.animals.values()) {
          if (!e.world) continue;
          const dx = e.world[0] - pos[0], dz = e.world[2] - pos[2], d = Math.hypot(dx, dz);
          if (d > 2.2) continue;
          const dot = d > 0.3 ? (dx * facing[0] + dz * facing[2]) / d : 1;
          if (dot < 0) continue;
          const a = e.a, A = FARM_ANIMALS[a.kind], prod = ITEMS[A.product].name.toLowerCase();
          const it = { key: 'fa' + a.id, name: `${A.icon} ${a.name} the ${A.name}`, detail: `${ANIMAL_STAGE(a) === 'adult' ? '' : ANIMAL_STAGE(a) === 'baby' ? '🍼 Baby · ' : '🌱 Young · '}❤ ${Math.round(a.health)}% · 🍗 ${Math.round(a.food)}% · 💧 ${Math.round(a.water)}% · 😊 ${Math.round(a.happy)}%`, hint: a.ready ? `${ITEMS[A.product].name} ready ×${a.ready}` : a.blocked ? `No ${prod}: ${a.blocked}` : `Producing ${prod}… ${Math.round(a.prod * 100)}%`, pos: e.world, score: d - dot - 0.6, actions: [] };
          if (a.ready) {
            const need = A.tool ? (this.toolStack(A.tool) ? '' : ` — needs ${ITEMS[A.tool].name}`) : A.needs ? (inv.count(A.needs) ? '' : ` — needs an ${ITEMS[A.needs].name}`) : '';
            it.actions.push({ key: 'interact', label: (A.tool ? 'Shear wool' : A.product === 'milk' ? 'Milk' : `Collect ${prod}`) + need, disabled: !!need, run: () => this._act(this.collect(s, a.id)) });
          } else it.actions.push({ key: 'interact', label: 'Pet', run: () => this._act(this.pet(s, a.id)) });
          it.actions.push({ key: 'alt', label: 'Animal care', run: () => { this.game.ui.farm.openPen(s); return {}; } });
          out.push(it);
        }
        const d = V3.dist2D(s.pos, pos);
        const I = this.penInfo(s);
        const it = { key: 'fp' + s.id, name: s.piece.name, detail: `${s.farm.animals.length} animals · space ${I.space}/${I.cap} · clean ${Math.round(s.farm.clean)}%`, hint: !I.feeders.length ? 'Build a feeding station inside the pen' : !I.troughs.length ? 'Build a water trough inside the pen' : '', pos: s.pos, score: d * 0.5 + 1.5, actions: [] };
        it.actions.push({ key: 'interact', label: 'Animal care', run: () => { this.game.ui.farm.openPen(s); return {}; } });
        const cr = this.cratesInBag()[0];
        if (cr) it.actions.push({ key: 'alt', label: `Release ${FARM_ANIMALS[ITEMS[cr].animal].name.toLowerCase()} from crate`, run: () => this._act(this.release(s, cr)) });
        else it.actions.push({ key: 'alt', label: 'Clean pen', disabled: s.farm.clean > 85, run: () => this._act(this.clean(s)) });
        out.push(it);
      } else {
        const reach = s.type === 'kitchen' ? 2.6 : s.type === 'cook_house' ? 3.2 : 2.2;
        if (!near(s, reach)) continue;
        const dx = s.pos[0] - pos[0], dz = s.pos[2] - pos[2], d = Math.hypot(dx, dz);
        const dot = d > 0.4 ? (dx * facing[0] + dz * facing[2]) / d : 1;
        if (dot < 0) continue;
        const it = { key: 'ff' + s.id, name: s.piece.name, detail: '', hint: '', pos: s.pos, score: d - dot - 0.3, actions: [] };
        if (f.kind === 'barrel') {
          it.detail = `Water ${Math.floor(f.water)}/${BARREL_CAP} · fills with rain`;
          it.actions.push({ key: 'interact', label: this.toolStack(CAN_ID) ? 'Refill watering can' : 'Refill — needs a watering can', disabled: !this.toolStack(CAN_ID) || f.water < 1, run: () => this._act(this.barrelDraw(s)) });
          it.actions.push({ key: 'alt', label: `Pour in clean water (${inv.count('bottle_clean')})`, disabled: !inv.count('bottle_clean'), run: () => this._act(this.barrelPour(s)) });
        } else if (f.kind === 'hive') { // Part 23/24
          it.detail = `Honey ${f.honey}/${HIVE.cap} · ${f.honey >= HIVE.cap ? 'full' : `next in ~${Math.max(1, Math.round((1 - f.prog) * HIVE.hours / (0.6 + Math.min(1.2, (f.flowers || 0) * 0.15)) / 2))} h of daylight`}`;
          it.hint = f.flowers ? `${f.flowers} flower points within 10 m` : 'Plant flower beds or crops within 10 m — the bees work faster';
          it.actions.push({ key: 'interact', label: f.honey ? `Collect honey (${f.honey})` : 'No honey yet', disabled: !f.honey, run: () => this._act(this.op(s, 'hive_collect')) });
        } else if (f.kind === 'tower') {
          it.detail = `Water ${Math.floor(f.water)}/${TOWER.cap} · waters crops and troughs within ${TOWER.range} m`;
          it.hint = f.used ? `Has watered ${f.used} times` : 'Fills with rain; pour clean water bottles in';
          it.actions.push({ key: 'interact', label: this.toolStack(CAN_ID) ? 'Refill watering can' : 'Refill — needs a watering can', disabled: !this.toolStack(CAN_ID) || f.water < 1, run: () => this._act(this.towerDraw(s)) });
          it.actions.push({ key: 'alt', label: `Pour in clean water (${inv.count('bottle_clean')})`, disabled: !inv.count('bottle_clean'), run: () => this._act(this.op(s, 'tower_pour', { qty: inv.count('bottle_clean') })) });
        } else if (f.kind === 'feeder') {
          it.detail = `Food ${Math.round(f.food)}/${FEEDER_CAP}`;
          if (!this.penOf(s)) it.hint = 'Not inside a pen — animals cannot reach it';
          const feed = Object.keys(FEEDS).find((k) => inv.count(k) > 0);
          it.actions.push({ key: 'interact', label: feed ? `Fill with ${ITEMS[feed].name.toLowerCase()} (${inv.count(feed)})` : 'Fill — no animal food', disabled: !feed, run: () => this._act(this.fillFeeder(s)) });
          const pen = this.penOf(s); if (pen) it.actions.push({ key: 'alt', label: 'Animal care', run: () => { this.game.ui.farm.openPen(pen); return {}; } });
        } else if (f.kind === 'trough') {
          it.detail = `Water ${Math.round(f.water)}/${TROUGH_CAP} · fills with rain`;
          if (!this.penOf(s)) it.hint = 'Not inside a pen — animals cannot reach it';
          const w = this.canWater(), b = inv.count('bottle_clean');
          it.actions.push({ key: 'interact', label: w ? `Fill from watering can (${w})` : b ? `Pour clean water (${b} bottles)` : 'Fill — bring water', disabled: !w && !b, run: () => this._act(this.fillTrough(s)) });
          const pen = this.penOf(s); if (pen) it.actions.push({ key: 'alt', label: 'Animal care', run: () => { this.game.ui.farm.openPen(pen); return {}; } });
        } else if (f.kind === 'cook') {
          const j = f.job, R = j && Farm.recipe(j.r);
          it.detail = j ? (j.burnt ? `${R.name} — BURNT` : j.prog >= 1 ? `${R.name} ready!` : `${R.name} ${Math.round(j.prog * 100)}%${this.heatOn(s) ? '' : ' · paused'}`) : COOK_STATIONS[s.type].heat === 'own' ? `Fuel ${f.fuel.toFixed(1)} h` : 'Ready to cook';
          it.hint = j && !this.heatOn(s) ? this.heatWhy(s) : '';
          it.actions.push({ key: 'interact', label: j && (j.prog >= 1 || j.burnt) ? 'Collect food' : 'Cook', run: () => { if (j && (j.prog >= 1 || j.burnt)) return this._act(this.op(s, 'cook_collect')); this.game.ui.farm.openCook(s); return {}; } });
          if (COOK_STATIONS[s.type].heat === 'own') it.actions.push({ key: 'alt', label: `Add wood (${inv.count('wood')})`, disabled: !inv.count('wood'), run: () => this._act(this.op(s, 'cook_fuel').then((r) => (r.error ? r : { msg: `Firebox: ${s.farm.fuel.toFixed(1)} h of fuel` }))) });
        }
        if (it.actions.length) out.push(it);
      }
    }
    // compost bin & animal shelter are plain stations (no farm state)
    for (const s of this.B.structures) {
      if (!s.done || s.type !== 'compost_bin' || !near(s, 2.2)) continue;
      const d = V3.dist2D(s.pos, pos);
      out.push({ key: 'fcb' + s.id, name: 'Compost Bin', detail: 'Turns crop waste into fertilizer', hint: '', pos: s.pos, score: d - 0.3, actions: [{ key: 'interact', label: 'Make compost & fertilizer', run: () => { this.game.ui.openCrafting('compost_bin'); this.game.ui.invCat = 'all'; return {}; } }] });
    }
  }

  /* ------------------------------------------------ persistence */
  serialize() { return { known: [...this.known], seedPref: this.seedPref }; }
  restore(d) { this.known = new Set((d && d.known) || []); this.seedPref = (d && d.seedPref) || null; this.clearVisuals(); }
  clearVisuals() { for (const v of this.vis.values()) this._dropVis(v); this.vis.clear(); }
}

/* =========================================================
   Part 10: CONTENT SCHEMA — one definition, used by both the
   server (admin validation, catalog) and the game client
   (applying admin changes). Admin changes are stored as
   "overrides" on top of the shipped game data:
     { rev, entries: { "<type>:<id>": { type, id, op, data } }, config }
   op = edit (field values) | create (new record) | disable.
   Base game data is never deleted: core records can only be
   edited or disabled; only admin-created records can be removed.
   Content.apply() is idempotent: it first restores every field it
   changed before (snapshots), then applies the current overrides.
   Requires the game data globals (gamedata, farmdata, storydata,
   itemdb, islanddata, NPCManager, QuestManager, ResourceManager).
   ========================================================= */
/* ---------- game configuration (admin settings) ---------- */
const CONFIG_SCHEMA = {
  game: {
    difficulty: { type: 'enum', opts: ['easy', 'normal', 'hard', 'custom'], def: 'normal', label: 'Difficulty preset' },
    hungerRate: { type: 'num', min: 0.25, max: 3, def: 1, label: 'Hunger drain ×' },
    thirstRate: { type: 'num', min: 0.25, max: 3, def: 1, label: 'Thirst drain ×' },
    damageTaken: { type: 'num', min: 0.25, max: 3, def: 1, label: 'Damage taken ×' },
    dayMinutes: { type: 'int', min: 4, max: 60, def: 12, label: 'Default day length (real minutes)' },
    weatherFrequency: { type: 'num', min: 0.25, max: 3, def: 1, label: 'Bad-weather frequency ×' },
    aiRaids: { type: 'bool', def: true, label: 'AI raider attacks on player bases' }, // Part 17
    raidStrength: { type: 'num', min: 0.5, max: 2, def: 1, label: 'AI raid size ×' }, // Part 17
    seasonDays: { type: 'int', min: 5, max: 60, def: 25, label: 'Season length (game days; 25 = four seasons in 100 days)' }, // Part 16
    wildlifeSpawn: { type: 'num', min: 0, max: 3, def: 1, label: 'Wildlife spawn ×' },
    resourceRespawn: { type: 'num', min: 0.25, max: 4, def: 1, label: 'Resource regrowth time ×' },
    farmGrowth: { type: 'num', min: 0.25, max: 4, def: 1, label: 'Crop growth speed ×' },
    npcPrices: { type: 'num', min: 0.5, max: 2, def: 1, label: 'NPC shop prices ×' },
    npcFriendship: { type: 'num', min: 0.5, max: 3, def: 1, label: 'NPC friendship gain ×' },
    npcWander: { type: 'bool', def: true, label: 'NPCs walk around the camp' },
    eventFrequency: { type: 'num', min: 0, max: 3, def: 1, label: 'World event frequency × (0 = off)' },
    xpRate: { type: 'num', min: 0.25, max: 4, def: 1, label: 'Player XP rate ×' },
  },
  server: {
    motd: { type: 'str', max: 160, def: '', label: 'Message of the day' },
    chatEnabled: { type: 'bool', def: true, label: 'Player chat enabled' },
    registrations: { type: 'bool', def: true, label: 'New player registrations' },
    reportsEnabled: { type: 'bool', def: true, label: 'Player reports enabled' },
    maxRoomPlayers: { type: 'int', min: 2, max: 8, def: 8, label: 'Max players per room' },
    sharedWeather: { type: 'bool', def: true, label: 'Server weather in shared worlds' },
    sharedEvents: { type: 'bool', def: true, label: 'Server world events in shared worlds' },
    globalChat: { type: 'bool', def: true, label: 'Global chat channel' },
    localChatRange: { type: 'int', min: 10, max: 200, def: 40, label: 'Local chat range (metres)' },
    globalSlowMode: { type: 'int', min: 0, max: 60, def: 3, label: 'Global chat slow mode (seconds between messages)' },
    aiFill: { type: 'bool', def: true, label: 'Fill match slots with AI participants (clearly labelled)' }, // Parts 29–31
  },
};
const DIFFICULTY_PRESETS = {
  easy: { hungerRate: 0.7, thirstRate: 0.7, damageTaken: 0.6, wildlifeSpawn: 0.7, resourceRespawn: 0.7 },
  normal: { hungerRate: 1, thirstRate: 1, damageTaken: 1, wildlifeSpawn: 1, resourceRespawn: 1 },
  hard: { hungerRate: 1.4, thirstRate: 1.4, damageTaken: 1.5, wildlifeSpawn: 1.5, resourceRespawn: 1.5 },
};
const GAME_CFG = {};
const SERVER_CFG = {};
const cfgDefaults = (sec) => Object.fromEntries(Object.entries(CONFIG_SCHEMA[sec]).map(([k, f]) => [k, f.def]));
Object.assign(GAME_CFG, cfgDefaults('game'));
Object.assign(SERVER_CFG, cfgDefaults('server'));

/* stat names quest objectives may count (plus every item id: gathering an item records a stat with its id) */
const QUEST_STATS = ['crafted', 'structures', 'upgrades', 'repaired', 'tools_upgraded', 'harvested', 'planted', 'tilled', 'watered', 'meals_cooked', 'ate', 'drank', 'freshWater',
  'discoveries', 'explored_cells', 'islands_visited', 'trips', 'npc_trades', 'npc_talks', 'npc_friend_levels', 'events', 'storms_survived', 'predators_repelled', 'vehicle_repairs',
  'containers_opened', 'quests', 'main_quests', 'missions_done', 'dailies_done', 'story_discoveries', 'notes_read', 'farm_plots', 'blueprints', 'charts', 'days'];
const OBJ_TYPES = ['stat', 'deliver', 'talk', 'island', 'discover', 'day'];

const ContentRules = (() => {
  const npcIds = () => NPC_DEFS.map((n) => n.id);
  const itemIds = () => Object.keys(ITEMS);
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const byIdArr = (arr, key = 'id') => ({ all: () => arr.map((o) => ({ id: String(o[key]), obj: o })), find: (id) => arr.find((o) => String(o[key]) === id), insert: (id, o) => arr.push(o), remove: (id) => { const i = arr.findIndex((o) => String(o[key]) === id); if (i >= 0) arr.splice(i, 1); } });
  const byMap = (m) => ({ all: () => Object.keys(m).map((id) => ({ id, obj: m[id] })), find: (id) => m[id], insert: (id, o) => { m[id] = o; }, remove: (id) => { delete m[id]; } });
  const plain = (f) => ({ get: (o) => o[f], set: (o, v) => { o[f] = v; } });
  const npcIsland = (id) => Object.keys(ISLAND_CONTENT).find((k) => (ISLAND_CONTENT[k].npcs || []).includes(id)) || null;
  const locStore = {
    all: () => Object.entries(ISLAND_CONTENT).flatMap(([isl, C]) => (C.locations || []).map((l) => ({ id: `${isl}/${l.id}`, obj: l }))),
    find: (id) => { const [isl, l] = id.split('/'); return ((ISLAND_CONTENT[isl] || {}).locations || []).find((x) => x.id === l); },
    insert() {}, remove() {},
  };
  /* ---------- the content types admins can manage ---------- */
  const T = {
    items: {
      label: 'Items', store: byMap(ITEMS), frozen: true, idPattern: /^[a-z][a-z0-9_]{2,30}$/,
      fields: {
        name: { type: 'str', max: 40 }, desc: { type: 'text', max: 300 }, stack: { type: 'int', min: 1, max: 999 },
        rarity: { type: 'enum', opts: () => RARITIES.map((r) => r.id) }, category: { type: 'enum', opts: () => CATEGORIES.map((c) => c.id) },
        value: { type: 'int', min: 0, max: 1000000 }, weight: { type: 'num', min: 0, max: 200 },
      },
      create: {
        type: { type: 'enum', opts: ['resource', 'material', 'food'] },
        model: { type: 'enum', opts: () => Array.from(new Set(Object.values(ITEMS).map((i) => i.model).filter(Boolean))).sort() },
        hunger: { type: 'int', min: -50, max: 60, optional: true }, thirst: { type: 'int', min: -50, max: 60, optional: true }, health: { type: 'int', min: -50, max: 60, optional: true },
      },
      build(id, d) {
        const eat = d.type === 'food' ? { hunger: d.hunger || 0, thirst: d.thirst || 0, health: d.health || 0 } : undefined;
        const props = eat ? { eat, custom: true } : { custom: true };
        return Object.freeze({ id, name: d.name, desc: d.desc || '', category: d.category || (d.type === 'food' ? 'food' : d.type), rarity: d.rarity || 'common', weight: d.weight ?? 0.5, value: d.value ?? 5, type: d.type, stack: d.stack || 20, model: d.model, props, ...props });
      },
      inUse(id) {
        const out = [];
        for (const r of RECIPES) if (r.out === id || (r.cost && r.cost[id])) out.push('recipe ' + r.id);
        for (const q of QUESTS) if (JSON.stringify(q.reward || {}).includes(`"${id}"`) || q.obj.some((o) => o.item === id)) out.push('quest ' + q.id);
        for (const k in LOOT_TABLES) if ((LOOT_TABLES[k].items || []).some((e) => e[0] === id)) out.push('loot ' + k);
        for (const k in NPC_SHOP) if (NPC_SHOP[k].some((e) => e[0] === id)) out.push('shop ' + k);
        return out;
      },
    },
    categories: { label: 'Item categories', store: byIdArr(CATEGORIES), fields: { name: { type: 'str', max: 30 } } },
    recipes: {
      label: 'Crafting recipes', store: byIdArr(RECIPES), disable: true, idPattern: /^[a-z][a-z0-9_]{2,30}$/,
      fields: { out: { type: 'item' }, qty: { type: 'int', min: 1, max: 99 }, cost: { type: 'itemMap' }, time: { type: 'num', min: 0.5, max: 600 }, station: { type: 'enum', opts: ['', 'campfire', 'workbench'], nullable: true }, cat: { type: 'str', max: 24 } },
      create: {},
      build(id, d) { return { id, out: d.out, qty: d.qty || 1, cost: d.cost, time: d.time || 2, cat: d.cat || 'Custom', station: d.station || undefined, custom: true }; },
      check(id, o) { const e = []; if (o.cost && o.cost[o.out]) e.push('A recipe cannot use its own product'); if (!o.cost || !Object.keys(o.cost).length) e.push('A recipe needs at least one ingredient'); return e; },
    },
    resources: { label: 'Resources', store: byMap(RES_TYPES), fields: { qty: { type: 'int', min: 1, max: 100, ifPresent: true }, respawn: { type: 'num', min: 0, max: 2000 }, amount: { type: 'range', min: 1, max: 50, ifPresent: true } } },
    buildings: { label: 'Buildings', store: byIdArr(BUILD_PIECES), fields: { name: { type: 'str', max: 40 }, desc: { type: 'text', max: 200 }, cost: { type: 'itemMap' }, time: { type: 'num', min: 0.5, max: 300 }, hp: { type: 'int', min: 1, max: 10000 } } },
    crops: { label: 'Farming crops', store: byMap(CROPS), fields: { name: { type: 'str', max: 30 }, hours: { type: 'num', min: 1, max: 1000 }, water: { type: 'num', min: 0, max: 10 }, yield: { type: 'range', min: 1, max: 30 } } },
    animals: { label: 'Farm animals', store: byMap(FARM_ANIMALS), fields: { name: { type: 'str', max: 30 }, prodHours: { type: 'num', min: 1, max: 500 } } },
    npcs: {
      label: 'NPCs', store: byIdArr(NPC_DEFS), idPattern: /^[a-z][a-z0-9_]{2,20}$/,
      fields: {
        name: { type: 'str', max: 24 }, role: { type: 'str', max: 24 }, personality: { type: 'str', max: 60 }, icon: { type: 'str', max: 4 },
        greet: { type: 'lines4' }, lore: { type: 'strList', max: 8, maxLen: 200 }, favorites: { type: 'itemList', max: 6 },
        island: { type: 'enum', opts: () => ISLANDS.map((i) => i.id), virtual: { get: (o) => npcIsland(o.id), set: (o, v) => { for (const k in ISLAND_CONTENT) ISLAND_CONTENT[k].npcs = (ISLAND_CONTENT[k].npcs || []).filter((x) => x !== o.id); if (v) ISLAND_CONTENT[v].npcs.push(o.id); } } },
        shop: { type: 'shop', virtual: { get: (o) => NPC_SHOP[o.id] || null, set: (o, v) => { if (v && v.length) NPC_SHOP[o.id] = v; else delete NPC_SHOP[o.id]; } } },
      },
      create: { look: { type: 'look' } },
      build(id, d) { const o = { id, name: d.name, role: d.role || 'Survivor', icon: d.icon || '🙂', look: d.look || ['kai', 0, 'none'], personality: d.personality || 'friendly', favorites: d.favorites || [], greet: d.greet || [['Hello.', 'Hi.'], ['Hello again.', 'Hey.'], ['Good to see you!', 'Friend!'], ['My trusted friend!', 'Welcome back!']], lore: d.lore && d.lore.length ? d.lore : ['This island has many secrets.'], custom: true }; return o; },
      afterInsert(id, d) { if (d.island) ISLAND_CONTENT[d.island].npcs.push(id); if (d.shop && d.shop.length) NPC_SHOP[id] = d.shop; },
      beforeRemove(id) { for (const k in ISLAND_CONTENT) ISLAND_CONTENT[k].npcs = (ISLAND_CONTENT[k].npcs || []).filter((x) => x !== id); delete NPC_SHOP[id]; },
      inUse(id) { return QUESTS.filter((q) => q.npc === id).map((q) => 'quest ' + q.id); },
    },
    relationship: { label: 'Relationship levels', store: byIdArr(FRIEND_LEVELS.map((l, i) => Object.assign(l, { lv: i })), 'lv'), fields: { name: { type: 'str', max: 20 }, min: { type: 'int', min: 0, max: 100 } }, check() { const e = []; for (let i = 1; i < FRIEND_LEVELS.length; i++) if (FRIEND_LEVELS[i].min <= FRIEND_LEVELS[i - 1].min) e.push('Relationship thresholds must increase level by level'); if (FRIEND_LEVELS[0].min !== 0) e.push('Stranger must start at 0'); return e; } },
    quests: {
      label: 'Quests & missions', store: byIdArr(QUESTS), disable: true, idPattern: /^(q|mb)_c_[a-z0-9_]{2,24}$/,
      fields: {
        name: { type: 'str', max: 50 }, desc: { type: 'text', max: 400 }, cat: { type: 'enum', opts: ['Survival', 'Gathering', 'Exploration', 'Building', 'Farming', 'Cooking', 'Community', 'Mission'] },
        npc: { type: 'enum', opts: () => ['board', ...npcIds()] }, obj: { type: 'objectives' }, reward: { type: 'reward' }, req: { type: 'req' },
        repeat: { type: 'bool', optional: true }, timed: { type: 'int', min: 0, max: 30, optional: true },
      },
      // main story quests keep their structure: only text and rewards may change
      locked: (o) => (o.cat === 'Main Story' ? ['cat', 'npc', 'obj', 'req', 'repeat', 'timed', 'disabled'] : []),
      create: {},
      build(id, d) { return { id, npc: d.npc, cat: d.cat, name: d.name, desc: d.desc || '', obj: d.obj, reward: d.reward || {}, req: d.req || {}, repeat: !!d.repeat, timed: d.timed || undefined, custom: true }; },
      check(id, o) {
        const e = [];
        if (!o.obj || !o.obj.length) e.push('A quest needs at least one objective');
        if (o.npc === 'board' && o.cat !== 'Mission') e.push('Mission-board quests must use the Mission category');
        if (o.cat === 'Mission' && o.npc !== 'board') e.push('Missions are given by the Mission Board');
        // progression: requirements must exist and never loop back to this quest
        const seen = new Set(), walk = (qid) => { if (seen.has(qid)) return; seen.add(qid); const q = qid === id ? o : QUESTS.find((x) => x.id === qid); for (const r of (q && q.req && q.req.quests) || []) { if (r === id) e.push('Quest requirements form a loop'); else walk(r); } };
        walk(id);
        if (o.reward && !Object.keys(o.reward).some((k) => ['coins', 'xp', 'items', 'friend', 'chart', 'blueprint'].includes(k))) e.push('Give the quest a reward');
        return Array.from(new Set(e));
      },
      inUse(id) { return QUESTS.filter((q) => q.id !== id && ((q.req && q.req.quests) || []).includes(id)).map((q) => 'required by ' + q.id); },
    },
    chapters: { label: 'Story chapters', store: byIdArr(STORY_CHAPTERS, 'n'), fields: { name: { type: 'str', max: 40 }, intro: { type: 'text', max: 400 }, goals: { type: 'strList', max: 6, maxLen: 80 } } },
    islands: {
      label: 'Islands', store: byIdArr(ISLANDS),
      fields: {
        name: { type: 'str', max: 30 }, env: { type: 'text', max: 120 }, difficulty: { type: 'int', min: 1, max: 5 }, unlockText: { type: 'str', max: 80 }, resources: { type: 'strList', max: 8, maxLen: 20 },
        unlockDays: { type: 'int', min: 0, max: 200, virtual: { get: (o) => (o.unlock && o.unlock.days) || 0, set: (o, v) => { if (o.id === 'desert') return; o.unlock = Object.assign({}, o.unlock || {}, { days: v || undefined }); } } },
        unlockStructures: { type: 'int', min: 0, max: 500, virtual: { get: (o) => (o.unlock && o.unlock.structures) || 0, set: (o, v) => { if (o.id === 'desert') return; o.unlock = Object.assign({}, o.unlock || {}, { structures: v || undefined }); } } },
        resCount: { type: 'int', min: 0, max: 60, virtual: { get: (o) => ((ISLAND_CONTENT[o.id] || {}).resource || {}).count || 0, set: (o, v) => { const r = (ISLAND_CONTENT[o.id] || {}).resource; if (r) r.count = v; } } },
        hunger: { type: 'num', min: 0.25, max: 3, virtual: { get: (o) => ((ISLAND_CONTENT[o.id] || {}).survival || {}).hunger || 1, set: (o, v) => { const s = (ISLAND_CONTENT[o.id] || {}).survival; if (s) s.hunger = v; } } },
        thirst: { type: 'num', min: 0.25, max: 3, virtual: { get: (o) => ((ISLAND_CONTENT[o.id] || {}).survival || {}).thirst || 1, set: (o, v) => { const s = (ISLAND_CONTENT[o.id] || {}).survival; if (s) s.thirst = v; } } },
      },
    },
    locations: { label: 'Exploration locations', store: locStore, fields: { name: { type: 'str', max: 40 }, reward: { type: 'reward' } } },
    vehicles: { label: 'Vehicles', store: byMap(VEHICLE_TYPES), fields: { name: { type: 'str', max: 30 }, maxSpeed: { type: 'num', min: 1, max: 60 }, fuelCap: { type: 'int', min: 1, max: 500 }, storage: { type: 'int', min: 0, max: 60 } } },
    loot: { label: 'Loot tables', store: byMap(LOOT_TABLES), fields: { rolls: { type: 'range', min: 0, max: 10 }, chance: { type: 'num', min: 0, max: 1, ifPresent: true }, items: { type: 'lootItems' } } },
    events: { label: 'World events', store: byMap(EVENT_TYPES), disable: true, fields: { name: { type: 'str', max: 40 }, weight: { type: 'num', min: 0, max: 20 }, cooldown: { type: 'num', min: 1, max: 500 }, hours: { type: 'num', min: 0.5, max: 48 } } },
  };
  /* ---------- value validation ---------- */
  function checkValue(f, v, ctx) {
    const err = (m) => { throw new Error(m); };
    const isInt = (x) => Number.isInteger(x);
    const opts = typeof f.opts === 'function' ? f.opts() : f.opts;
    switch (f.type) {
      case 'str': case 'text': { if (typeof v !== 'string') err('must be text'); const s = v.replace(/[\u0000-\u0008\u000b-\u001f<>]/g, '').trim(); if (!s.length && !f.optional && f.type === 'str') err('cannot be empty'); if (s.length > f.max) err(`max ${f.max} characters`); return s; }
      case 'int': if (!isInt(v) || v < f.min || v > f.max) err(`must be a whole number ${f.min}–${f.max}`); return v;
      case 'num': if (typeof v !== 'number' || !isFinite(v) || v < f.min || v > f.max) err(`must be a number ${f.min}–${f.max}`); return Math.round(v * 1000) / 1000;
      case 'bool': if (typeof v !== 'boolean') err('must be true or false'); return v;
      case 'enum': if (f.nullable && (v === '' || v == null)) return ''; if (!opts.includes(v)) err(`must be one of: ${opts.slice(0, 12).join(', ')}${opts.length > 12 ? '…' : ''}`); return v;
      case 'item': if (!ctx.items.has(v)) err(`unknown item "${v}"`); return v;
      case 'itemList': if (!Array.isArray(v) || v.length > f.max) err(`must be a list of up to ${f.max} items`); for (const x of v) if (!ctx.items.has(x)) err(`unknown item "${x}"`); return Array.from(new Set(v));
      case 'itemMap': { if (!v || typeof v !== 'object' || Array.isArray(v)) err('must be item → quantity'); const o = {}; for (const k in v) { if (!ctx.items.has(k)) err(`unknown item "${k}"`); if (!isInt(v[k]) || v[k] < 1 || v[k] > 999) err(`quantity of ${k} must be 1–999`); o[k] = v[k]; } return o; }
      case 'range': if (!Array.isArray(v) || v.length !== 2 || !v.every(isInt) || v[0] < f.min || v[1] > f.max || v[0] > v[1]) err(`must be [min, max] whole numbers ${f.min}–${f.max}, min ≤ max`); return [v[0], v[1]];
      case 'strList': if (!Array.isArray(v) || v.length > f.max) err(`up to ${f.max} lines`); return v.map((s) => checkValue({ type: 'str', max: f.maxLen }, s, ctx));
      case 'lines4': if (!Array.isArray(v) || v.length !== 4) err('needs 4 relationship levels'); return v.map((l) => { if (!Array.isArray(l) || !l.length || l.length > 4) err('each level needs 1–4 lines'); return l.map((s) => checkValue({ type: 'str', max: 120 }, s, ctx)); });
      case 'look': if (!Array.isArray(v) || v.length !== 3 || !['kai', 'maya', 'rafi', 'zara'].includes(v[0]) || !isInt(v[1]) || v[1] < 0 || v[1] > 3 || typeof v[2] !== 'string') err('look must be [character, outfit 0–3, accessory]'); return v;
      case 'shop': if (v === null) return null; if (!Array.isArray(v) || v.length > 30) err('up to 30 shop entries'); return v.map((e) => { if (!Array.isArray(e) || e.length !== 3 || !ctx.items.has(e[0]) || !isInt(e[1]) || e[1] < 1 || e[1] > 99 || !isInt(e[2]) || e[2] < 1 || e[2] > 100000) err('shop entries are [item, stock 1–99, price 1–100000]'); if (ITEMS[e[0]] && ITEMS[e[0]].category === 'quest') err('quest items cannot be sold'); return [e[0], e[1], e[2]]; });
      case 'lootItems': if (!Array.isArray(v) || !v.length || v.length > 40) err('needs 1–40 entries'); return v.map((e) => { if (!Array.isArray(e) || e.length !== 4 || !ctx.items.has(e[0]) || !isInt(e[1]) || !isInt(e[2]) || e[1] < 1 || e[2] < e[1] || e[2] > 99 || typeof e[3] !== 'number' || e[3] <= 0 || e[3] > 100) err('loot entries are [item, min, max ≥ min, weight > 0]'); return [e[0], e[1], e[2], e[3]]; });
      case 'reward': {
        if (!v || typeof v !== 'object') err('must be a reward object');
        const o = {};
        for (const k in v) try {
          if (k === 'coins' || k === 'xp') o[k] = checkValue({ type: 'int', min: 0, max: 100000 }, v[k], ctx);
          else if (k === 'friend') o[k] = checkValue({ type: 'int', min: 0, max: 50 }, v[k], ctx);
          else if (k === 'items') o[k] = checkValue({ type: 'itemMap' }, v[k], ctx);
          else if (k === 'chart') o[k] = checkValue({ type: 'enum', opts: ISLANDS.map((i) => i.id) }, v[k], ctx);
          else if (k === 'blueprint') o[k] = checkValue({ type: 'enum', opts: Object.keys(BLUEPRINTS) }, v[k], ctx);
          else if (['unlock', 'reveal', 'npc', 'loot', 'flag', 'recipe', 'everyone'].includes(k)) o[k] = v[k]; // shipped reward fields (kept as they were)
          else err(`unknown reward field "${k}"`);
        } catch (e) { err(e.message.startsWith('unknown reward') ? e.message : `${k} ${e.message}`); }
        return o;
      }
      case 'req': {
        if (!v || typeof v !== 'object') err('must be a requirement object');
        const o = {};
        if (v.quests !== undefined) { if (!Array.isArray(v.quests)) err('required quests must be a list'); for (const q of v.quests) if (!ctx.quests.has(q)) err(`required quest "${q}" does not exist`); o.quests = Array.from(new Set(v.quests)); }
        if (v.day !== undefined) o.day = checkValue({ type: 'int', min: 1, max: 100 }, v.day, ctx);
        if (v.friend !== undefined) o.friend = checkValue({ type: 'int', min: 0, max: 3 }, v.friend, ctx);
        for (const k in v) if (!['quests', 'day', 'friend'].includes(k)) err(`unknown requirement "${k}"`);
        return o;
      }
      case 'objectives': {
        if (!Array.isArray(v) || !v.length || v.length > 6) err('needs 1–6 objectives');
        return v.map((o) => {
          if (!o || !OBJ_TYPES.includes(o.type)) err(`objective type must be one of ${OBJ_TYPES.join(', ')}`);
          const label = checkValue({ type: 'str', max: 60 }, o.label || '', ctx), out = { type: o.type, label };
          if (o.type === 'stat') { if (!QUEST_STATS.includes(o.stat) && !ctx.items.has(o.stat)) err(`unknown statistic "${o.stat}"`); out.stat = o.stat; out.goal = checkValue({ type: 'int', min: 1, max: 10000 }, o.goal, ctx); }
          if (o.type === 'deliver') { out.item = checkValue({ type: 'item' }, o.item, ctx); if (ITEMS[o.item] && ITEMS[o.item].category === 'quest') err('quest items cannot be delivery objectives'); out.qty = checkValue({ type: 'int', min: 1, max: 999 }, o.qty, ctx); }
          if (o.type === 'talk') out.npc = checkValue({ type: 'enum', opts: npcIds() }, o.npc, ctx);
          if (o.type === 'island') out.island = checkValue({ type: 'enum', opts: ISLANDS.map((i) => i.id) }, o.island, ctx);
          if (o.type === 'discover') out.id = checkValue({ type: 'enum', opts: DISCOVERIES.map((d) => d.id) }, o.id, ctx);
          if (o.type === 'day') out.day = checkValue({ type: 'int', min: 1, max: 100 }, o.day, ctx);
          return out;
        });
      }
    }
    err('unsupported field');
  }
  const getF = (t, f, o) => (t.fields[f] && t.fields[f].virtual ? t.fields[f].virtual.get(o) : o[f]);
  /* ---------- apply overrides (idempotent) ---------- */
  let snaps = [], created = [], applied = { rev: 0 };
  function setField(t, type, id, f, v) {
    const store = t.store, o = store.find(id);
    if (!o) return;
    const fs = t.fields[f];
    if (fs && fs.virtual) { fs.virtual.set(o, clone(v)); return; }
    if (t.frozen) { const p = Object.assign({}, o.props || {}); if (f in p) p[f] = v; store.insert(id, Object.freeze(Object.assign({}, o, { [f]: v, props: p }))); return; }
    if (v === undefined) delete o[f]; else o[f] = clone(v);
  }
  function undo() {
    for (let i = snaps.length - 1; i >= 0; i--) { const s = snaps[i]; setField(T[s.type], s.type, s.id, s.f, s.v); }
    for (let i = created.length - 1; i >= 0; i--) { const c = created[i], t = T[c.type]; if (t.beforeRemove) t.beforeRemove(c.id); t.store.remove(c.id); }
    snaps = []; created = [];
  }
  function apply(ov) {
    undo();
    ov = ov || {};
    const entries = Object.values(ov.entries || {});
    // creations first (so edits and references to new records work), then edits / disables
    for (const e of entries.filter((x) => x.op === 'create')) {
      const t = T[e.type];
      if (!t || !t.build || t.store.find(e.id)) continue;
      t.store.insert(e.id, t.build(e.id, e.data));
      if (t.afterInsert) t.afterInsert(e.id, e.data);
      created.push({ type: e.type, id: e.id });
    }
    for (const e of entries.filter((x) => x.op !== 'create')) {
      const t = T[e.type], o = t && t.store.find(e.id);
      if (!o) continue;
      const data = e.op === 'disable' ? { disabled: true } : e.data || {};
      for (const f in data) { snaps.push({ type: e.type, id: e.id, f, v: clone(getF(t, f, o)) }); setField(t, e.type, e.id, f, data[f]); }
    }
    // configuration (validated on the server; clamped again here)
    for (const sec of ['game', 'server']) {
      const tgt = sec === 'game' ? GAME_CFG : SERVER_CFG, src = (ov.config || {})[sec] || {};
      Object.assign(tgt, cfgDefaults(sec));
      for (const k in src) { try { tgt[k] = checkValue(CONFIG_SCHEMA[sec][k], src[k], {}); } catch (e) { /* ignore invalid */ } }
    }
    applied = { rev: ov.rev || 0 };
    return applied;
  }
  /* ---------- validate one admin change against the current (applied) content ---------- */
  function validate(type, id, op, data) {
    const t = T[type], errors = [];
    if (!t) return { errors: ['Unknown content type'] };
    id = String(id || '');
    const cur = t.store.find(id);
    const ctx = { items: new Set(itemIds()), quests: new Set(QUESTS.map((q) => q.id)) };
    if (op === 'create') {
      if (!t.build) return { errors: [`New ${t.label.toLowerCase()} cannot be created`] };
      if (!t.idPattern.test(id)) errors.push(`ID must match ${t.idPattern}`);
      if (cur) errors.push(`ID "${id}" already exists`);
      if (type === 'items' && ctx.items.has(id)) errors.push('Duplicate item ID');
      ctx.items.add(id); ctx.quests.add(id);
    } else if (!cur) return { errors: [`${t.label}: "${id}" not found`] };
    if (op === 'disable') { if (!t.disable) errors.push('This content cannot be disabled'); if (t.locked && cur && t.locked(cur).includes('disabled')) errors.push('Main story quests cannot be disabled'); return { errors, clean: { disabled: true } }; }
    if (!data || typeof data !== 'object') return { errors: ['No data'] };
    const clean = {};
    const spec = Object.assign({}, t.fields, op === 'create' ? t.create || {} : {});
    const locked = op === 'edit' && t.locked ? t.locked(cur) : [];
    for (const f in data) {
      if (!spec[f]) { errors.push(`Field "${f}" cannot be changed`); continue; }
      if (locked.includes(f)) { errors.push(`"${f}" is locked for this record (main story structure)`); continue; }
      if (spec[f].ifPresent && op === 'edit' && cur[f] === undefined) { errors.push(`"${f}" does not apply to this record`); continue; }
      if (data[f] === null && (spec[f].optional || spec[f].type === 'shop')) { clean[f] = spec[f].type === 'shop' ? null : undefined; continue; }
      try { clean[f] = checkValue(spec[f], data[f], ctx); } catch (e) { errors.push(`${f}: ${e.message}`); }
    }
    if (op === 'create') for (const f of ['name']) if (spec[f] && clean[f] === undefined) errors.push(`${f} is required`);
    if (op === 'create' && type === 'items') { if (!clean.type) errors.push('type is required'); if (!clean.model) errors.push('model is required'); }
    if (op === 'create' && type === 'recipes' && !clean.out) errors.push('out (product item) is required');
    if (op === 'create' && type === 'quests') { for (const f of ['npc', 'cat', 'obj']) if (!clean[f]) errors.push(`${f} is required`); }
    if (op === 'create' && type === 'npcs' && !clean.island) errors.push('island is required');
    if (!errors.length && t.check) {
      // run cross-record checks on the would-be record
      const would = op === 'create' ? t.build(id, clean) : Object.assign({}, cur, clean);
      if (type === 'relationship') { const old = cur.min; cur.min = would.min; errors.push(...t.check()); cur.min = old; } else errors.push(...t.check(id, would));
    }
    return { errors, clean };
  }
  /* ---------- catalog for the admin panel ---------- */
  function describe(f) { const o = Object.assign({}, f); if (typeof o.opts === 'function') o.opts = o.opts(); delete o.virtual; return o; }
  function schema() { return Object.fromEntries(Object.entries(T).map(([k, t]) => [k, { label: t.label, fields: Object.fromEntries(Object.entries(t.fields).map(([f, s]) => [f, describe(s)])), create: t.build ? Object.fromEntries(Object.entries(t.create || {}).map(([f, s]) => [f, describe(s)])) : null, disable: !!t.disable, idPattern: t.idPattern ? String(t.idPattern) : null }])); }
  function list(type) {
    const t = T[type];
    return t.store.all().map(({ id, obj }) => {
      const row = { id };
      for (const f in t.fields) row[f] = clone(getF(t, f, obj));
      if (obj.disabled) row.disabled = true;
      if (obj.custom) row.custom = true;
      if (type === 'quests') Object.assign(row, { mainStory: obj.cat === 'Main Story', locked: t.locked(obj) });
      if (type === 'items') Object.assign(row, { type: obj.type });
      return row;
    });
  }
  function inUse(type, id) { const t = T[type]; return t && t.inUse ? t.inUse(id) : []; }
  return { TYPES: T, apply, validate, schema, list, inUse, applied: () => applied, checkConfig: (sec, k, v) => checkValue(CONFIG_SCHEMA[sec][k], v, {}) };
})();

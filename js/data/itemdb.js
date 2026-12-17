/* =========================================================
   Part 8: ItemDatabase — one access point over the central
   ITEMS table (gamedata.js) for every system: category,
   rarity, weight, value, crafting requirements, unlocks,
   usage, equipment slots, conditions — plus the loot tables
   and the loot roller used by every loot source.
   Never define items anywhere else: ITEMS is the only list.
   ========================================================= */
const GEAR_SLOTS = [
  { id: 'head', name: 'Head', icon: '🧢', accepts: 'head' },
  { id: 'body', name: 'Body', icon: '👕', accepts: 'body' },
  { id: 'hands', name: 'Hands', icon: '🧤', accepts: 'hands' },
  { id: 'legs', name: 'Legs', icon: '👖', accepts: 'legs' },
  { id: 'feet', name: 'Feet', icon: '🥾', accepts: 'feet' },
  { id: 'acc1', name: 'Accessory', icon: '📿', accepts: 'accessory' },
  { id: 'acc2', name: 'Accessory', icon: '📿', accepts: 'accessory' },
];
const STAT_INFO = {
  armor: { name: 'Armor', fmt: (v) => `−${Math.round(v * 100)} % damage taken` },
  cold: { name: 'Cold protection', fmt: (v) => `+${v} °C` },
  heat: { name: 'Heat protection', fmt: (v) => `+${v} °C` },
  wet: { name: 'Rain protection', fmt: (v) => `−${Math.round(v * 100)} % soaking` },
  speed: { name: 'Move speed', fmt: (v) => `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))} %` },
  stamina: { name: 'Sprint stamina', fmt: (v) => `−${Math.round(v * 100)} % drain` },
  gather: { name: 'Gathering', fmt: (v) => `+${Math.round(v * 100)} % bonus finds` },
  wear: { name: 'Tool wear', fmt: (v) => `−${Math.round(v * 100)} %` },
  luck: { name: 'Luck', fmt: (v) => `+${Math.round(v * 100)} % rare loot` },
  carry: { name: 'Carry', fmt: (v) => `+${v} kg` },
  attack: { name: 'Attack', fmt: (v) => `+${v} damage` },
  // Part 20: footwear terrain effects (keep your normal pace)
  wade: { name: 'Water & mud', fmt: () => 'normal pace' },
  grip: { name: 'Snow grip', fmt: () => 'normal pace' },
  climb: { name: 'Climbing', fmt: () => 'normal pace on slopes' },
  block: { name: 'Block', fmt: (v) => `stops ${Math.round((COMBAT.block.reduce + v) * 100)} % when blocking` }, // Part 21
};
const BASE_CARRY = 60; // kg without backpack/clothing bonuses

const ItemDB = {
  get(id) { return ITEMS[id] || null; },
  exists(id) { return !!ITEMS[id]; },
  all() { return Object.values(ITEMS); },
  byCategory(cat) { return Object.values(ITEMS).filter((it) => it.category === cat); },
  rarity(id) { return RARITIES.find((r) => r.id === (ITEMS[id] ? ITEMS[id].rarity : 'common')) || RARITIES[0]; },
  rarityIndex(id) { return RARITIES.findIndex((r) => r.id === (ITEMS[id] ? ITEMS[id].rarity : 'common')); },
  category(id) { return CATEGORIES.find((c) => c.id === ITEMS[id].category); },
  weight(id, qty = 1) { return (ITEMS[id] ? ITEMS[id].weight : 0) * qty; },
  value(id) { return ITEMS[id] ? ITEMS[id].value : 0; },
  /* equipment slot kind: head/body/hands/legs/feet/accessory/back or null */
  slotKind(id) { const it = ITEMS[id]; return it && (it.type === 'clothing' || it.type === 'accessory' || it.type === 'equipment') ? it.slot : null; },
  isWearable(id) { return !!this.slotKind(id); },
  isQuest(id) { return !!ITEMS[id] && ITEMS[id].category === 'quest'; },
  canDrop(id) { return !this.isQuest(id); },
  canTrade(id) { return !this.isQuest(id); },
  canStore(id) { return !this.isQuest(id); },
  repairable(id) { const it = ITEMS[id]; return !!(it && it.durability && !it.liquid && !it.burns && !it.beam); },
  condition(st) {
    const it = st && ITEMS[st.id];
    if (!it || !it.durability || st.dur === undefined) return null;
    const f = st.dur / it.durability;
    if (it.liquid) return { f, label: `${Math.floor(st.dur)}/${it.durability} water` };
    if (it.burns || it.beam) return { f, label: `${Math.round(f * 100)} % fuel` };
    return { f, label: f > 0.85 ? 'Pristine' : f > 0.55 ? 'Good' : f > 0.25 ? 'Worn' : f > 0.08 ? 'Damaged' : 'About to break' };
  },
  /* where an item comes from */
  recipesFor(id) {
    const out = RECIPES.filter((r) => r.out === id).map((r) => ({ kind: 'craft', r }));
    if (typeof COOK_RECIPES !== 'undefined') for (const r of COOK_RECIPES) if (r.out === id) out.push({ kind: 'cook', r });
    return out;
  },
  /* what an item is used for */
  usedIn(id) {
    const out = [];
    for (const r of RECIPES) if (r.cost[id]) out.push(ITEMS[r.out].name);
    if (typeof COOK_RECIPES !== 'undefined') for (const r of COOK_RECIPES) if (r.in[id]) out.push(r.name);
    for (const p of BUILD_PIECES) if (p.cost && p.cost[id]) out.push(p.name);
    return [...new Set(out)];
  },
  /* short human text: what using / equipping does */
  usage(id) {
    const it = ITEMS[id], u = [];
    if (it.eat) u.push('Eat: ' + Object.entries(it.eat).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', '));
    if (it.drink) u.push('Drink: ' + Object.entries(it.drink).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', '));
    if (it.heal) u.push(`Heals ${it.heal} health`);
    if (it.gather) { const g = Object.entries(it.gather).filter(([, v]) => v > 0); if (g.length) u.push('Gathers ' + g.map(([k, v]) => `${v} ${k}`).join(', ') + ' per swing'); }
    if (it.buildSpeed) u.push(`Builds ${Math.round((it.buildSpeed - 1) * 100)} % faster`);
    if (it.build) u.push('Required to build');
    if (it.slot === 'back') u.push(`Backpack: +${it.bagSlots} slots, +${it.carry} kg`);
    if (it.stats) u.push(Object.entries(it.stats).map(([k, v]) => `${STAT_INFO[k].name} ${STAT_INFO[k].fmt(v)}`).join(' · '));
    if (it.light && it.slot) u.push('Lamp: lights the way at night');
    if (it.repair) u.push(`Repairs ${Math.round(it.repair * 100)} % of an item's condition`);
    if (it.storagePlus) u.push(`+${it.storagePlus} slots for a storage container`);
    if (it.learns) u.push(`Teaches: ${BLUEPRINTS[it.learns].name}`);
    if (it.crop) u.push(`Plant it to grow ${CROPS[it.crop].name}`);
    if (it.fert) u.push('Fertilizer for farm plots');
    if (it.animal) u.push('Release it into an animal pen');
    if (it.places) u.push('Place it from the Build menu (B)');
    if (it.quest) u.push('Quest item — kept safe in your quest pouch');
    return u;
  },
  /* requirements text for crafting this item (first recipe) */
  requirements(id, game) {
    const out = [];
    for (const { kind, r } of this.recipesFor(id).slice(0, 2)) {
      const cost = kind === 'craft' ? r.cost : r.in;
      let lock = '';
      if (kind === 'craft' && game && !game.crafting.unlocked(r)) lock = ' 🔒 ' + game.crafting.lockText(r);
      if (kind === 'cook' && game && !game.farm.recipeKnown(r)) lock = ' 🔒 ' + game.farm.learnText(r);
      const where = kind === 'cook' ? r.stations.map((x) => COOK_STATIONS[x].name).join('/') : r.station ? (BUILD_PIECES.find((p) => p.id === r.station) || { name: r.station }).name : 'by hand';
      out.push(`${kind === 'cook' ? 'Cook' : 'Craft'} (${where}): ${Object.entries(cost).map(([k, n]) => `${n} ${ITEMS[k].name}`).join(', ')}${lock}`);
    }
    return out;
  },
};

/* =========================================================
   LOOT TABLES — every loot source has one. Entry: [item, min,
   max, weight]. Rarer items get their weight multiplied by
   (1 + luck * rarityIndex) so luck really shifts the odds.
   rolls: [min, max] picks; tier adds picks on harder islands.
   ========================================================= */
const LOOT_TABLES = {
  // resource locations (world crates & chests)
  crate: { rolls: [2, 3], items: [['rope', 1, 2, 10], ['fiber', 2, 5, 10], ['bottle_empty', 1, 1, 8], ['bandage', 1, 1, 8], ['scrap', 1, 3, 10], ['coconut', 1, 2, 8], ['nails', 2, 4, 6], ['repair_kit', 1, 1, 3], ['work_gloves', 1, 1, 2], ['straw_hat', 1, 1, 2], ['shell_necklace', 1, 1, 1]] },
  chest: { rolls: [2, 3], items: [['gold', 2, 4, 10], ['map_piece', 1, 1, 6], ['bandage', 1, 2, 6], ['rope', 2, 3, 6], ['repair_kit', 1, 2, 4], ['lucky_charm', 1, 1, 1], ['sun_goggles', 1, 1, 2], ['blueprint_armor', 1, 1, 1]] },
  // bonus finds while gathering (chance per swing — raised by Gathering gear)
  find_tree: { chance: 0.03, rolls: [1, 1], items: [['branch', 1, 2, 10], ['fiber', 1, 2, 8], ['shell_necklace', 1, 1, 1]] },
  find_rock: { chance: 0.04, rolls: [1, 1], items: [['flint', 1, 1, 10], ['iron_ore', 1, 1, 3], ['gold', 1, 1, 1]] },
  find_scrap: { chance: 0.06, rolls: [1, 1], items: [['nails', 2, 4, 10], ['scrap', 1, 2, 8], ['repair_kit', 1, 1, 2], ['car_battery', 1, 1, 1]] },
  // exploration locations (rolled once per location, on top of its fixed loot)
  loc_camp: { rolls: [1, 2], items: [['bandage', 1, 2, 8], ['rope', 1, 3, 8], ['palm_tunic', 1, 1, 3], ['cargo_pants', 1, 1, 3], ['sandals', 1, 1, 3], ['repair_kit', 1, 1, 4], ['basic_backpack', 1, 1, 2]] },
  loc_cave: { rolls: [1, 2], items: [['iron_ore', 2, 4, 8], ['flint', 1, 3, 8], ['gold', 1, 2, 4], ['miner_helmet', 1, 1, 1], ['blueprint_armor', 1, 1, 1], ['lucky_charm', 1, 1, 1]] },
  loc_secret: { rolls: [1, 2], items: [['gold', 2, 4, 8], ['lucky_charm', 1, 1, 3], ['blueprint_pack', 1, 1, 3], ['golden_idol', 1, 1, 1], ['captains_compass', 1, 1, 0.25]] },
  loc_supply: { rolls: [1, 2], items: [['nails', 4, 8, 8], ['metal_plate', 1, 2, 6], ['repair_kit', 1, 2, 6], ['storage_upgrade', 1, 1, 2], ['hiking_boots', 1, 1, 2], ['rain_poncho', 1, 1, 2]] },
  loc_other: { rolls: [1, 1], items: [['rope', 1, 2, 8], ['scrap', 1, 3, 8], ['bandage', 1, 1, 6], ['repair_kit', 1, 1, 3]] },
  // world events: supply drops and abandoned camps
  event_supply: { rolls: [3, 4], items: [['fuel_can', 1, 2, 8], ['bandage', 2, 3, 8], ['bottle_clean', 1, 2, 8], ['car_battery', 1, 1, 3], ['tire', 1, 1, 3], ['nails', 4, 8, 6], ['cooked_meat', 1, 2, 6], ['repair_kit', 1, 2, 5], ['storage_upgrade', 1, 1, 2], ['medium_backpack', 1, 1, 1]] },
  event_camp: { rolls: [3, 4], items: [['rope', 2, 3, 8], ['engine_part', 1, 1, 3], ['gold', 1, 2, 6], ['bandage', 1, 2, 6], ['animal_hide', 1, 2, 6], ['leather_gloves', 1, 1, 2], ['wool_cap', 1, 1, 2], ['blueprint_pack', 1, 1, 1]] },
  // world discoveries: hidden caches on every island (one-time)
  discovery_cache: { rolls: [2, 3], items: [['gold', 1, 3, 8], ['repair_kit', 1, 2, 6], ['map_piece', 1, 1, 3], ['shark_tooth', 1, 1, 3], ['lucky_charm', 1, 1, 2], ['storage_upgrade', 1, 1, 2], ['golden_idol', 1, 1, 0.5], ['captains_compass', 1, 1, 0.15]] },
  // quest reward bonus (exploration & survival quests) and NPC gifts
  quest_bonus: { rolls: [1, 1], items: [['repair_kit', 1, 2, 10], ['bandage', 1, 2, 10], ['gold', 1, 1, 5], ['shell_necklace', 1, 1, 3], ['storage_upgrade', 1, 1, 2]] },
  npc_gift: { rolls: [1, 1], items: [['coconut', 2, 3, 10], ['berries', 3, 6, 10], ['bandage', 1, 2, 6], ['bottle_clean', 1, 1, 6], ['repair_kit', 1, 1, 3], ['straw_hat', 1, 1, 1]] },
};
const ISLAND_TIER = { desert: 0, jungle: 1, mountain: 1, forgotten: 2, snow: 2, danger: 3 };
const Loot = {
  /* roll a table: ctx = { luck, island, rand } -> { id: qty } */
  roll(tableId, ctx = {}) {
    const T = LOOT_TABLES[tableId];
    if (!T) return {};
    const rand = ctx.rand || Math.random, luck = ctx.luck || 0;
    const tier = ISLAND_TIER[ctx.island] || 0;
    const w = T.items.map(([id, , , wt]) => wt * (1 + luck * 2 * ItemDB.rarityIndex(id)) * (1 + tier * 0.15 * ItemDB.rarityIndex(id)));
    const total = w.reduce((a, b) => a + b, 0);
    const n = T.rolls[0] + Math.floor(rand() * (T.rolls[1] - T.rolls[0] + 1)) + (tier >= 2 && T.rolls[1] > 1 ? 1 : 0);
    const out = {};
    for (let k = 0; k < n; k++) {
      let x = rand() * total, i = 0;
      while (i < w.length - 1 && x > w[i]) x -= w[i++];
      const [id, a, b] = T.items[i];
      // unique gear (stack 1 wearables) at most once per roll
      if (ITEMS[id].stack === 1 && out[id]) continue;
      out[id] = (out[id] || 0) + a + Math.floor(rand() * (b - a + 1));
    }
    return out;
  },
  /* chance-based bonus finds */
  find(tableId, ctx = {}) {
    const T = LOOT_TABLES[tableId];
    if (!T) return null;
    const rand = ctx.rand || Math.random;
    return rand() < T.chance * (1 + (ctx.gather || 0) * 2 + (ctx.luck || 0)) ? this.roll(tableId, ctx) : null;
  },
  /* odds summary for the UI: [{id, pct}] */
  odds(tableId, luck = 0, island) {
    const T = LOOT_TABLES[tableId], tier = ISLAND_TIER[island] || 0;
    const w = T.items.map(([id, , , wt]) => wt * (1 + luck * 2 * ItemDB.rarityIndex(id)) * (1 + tier * 0.15 * ItemDB.rarityIndex(id)));
    const total = w.reduce((a, b) => a + b, 0);
    return T.items.map(([id], i) => ({ id, pct: (w[i] / total) * 100 }));
  },
};

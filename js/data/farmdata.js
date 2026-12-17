/* =========================================================
   Part 7: farming, animal husbandry & cooking — shared data
   and PURE simulation functions. This file is loaded by the
   browser and by the game server (shared worlds), so the same
   rules decide crop growth, animal care and cooking results.
   Time unit: game hours. No DOM, no randomness without a seed
   source passed in (the caller supplies `rand`).
   ========================================================= */

/* ---------------- crops ---------------- */
// hours: total growth time in ideal conditions · water: soil moisture used per hour
// temp: [min, max] °C for growth · yield/seeds: [min, max] · seedChance: chance to recover seeds
// tier: farming level needed to buy the seeds · regrow: perennial plants return to this growth after harvest
const CROPS = {
  wheat: { name: 'Wheat', seed: 'seed_wheat', item: 'wheat', kind: 'grain', hours: 36, water: 2.2, temp: [4, 34], yield: [3, 5], seeds: [1, 2], seedChance: 0.75, tier: 1, color: 0xd8b048 },
  carrot: { name: 'Carrot', seed: 'seed_carrot', item: 'carrot', kind: 'root', hours: 30, water: 2.0, temp: [2, 30], yield: [2, 4], seeds: [1, 2], seedChance: 0.6, tier: 1, color: 0xe8802a },
  potato: { name: 'Potato', seed: 'seed_potato', item: 'potato', kind: 'root', hours: 40, water: 2.0, temp: [3, 30], yield: [3, 6], seeds: [1, 2], seedChance: 0.7, tier: 1, color: 0xc8a060 },
  berry: { name: 'Berry Bush', seed: 'seed_berry', item: 'berries', kind: 'berry', hours: 34, water: 2.2, temp: [0, 32], yield: [3, 5], seeds: [0, 1], seedChance: 0.35, tier: 1, regrow: 0.55, color: 0xc02848 },
  cabbage: { name: 'Cabbage', seed: 'seed_cabbage', item: 'cabbage', kind: 'head', hours: 42, water: 2.6, temp: [2, 28], yield: [1, 2], seeds: [1, 2], seedChance: 0.6, tier: 2, color: 0x8ac060 },
  tomato: { name: 'Tomato', seed: 'seed_tomato', item: 'tomato', kind: 'fruitbush', hours: 44, water: 3.0, temp: [10, 35], yield: [3, 5], seeds: [1, 2], seedChance: 0.5, tier: 2, regrow: 0.6, color: 0xd83a2a },
  corn: { name: 'Corn', seed: 'seed_corn', item: 'corn', kind: 'corn', hours: 48, water: 2.8, temp: [10, 36], yield: [2, 4], seeds: [1, 3], seedChance: 0.7, tier: 2, color: 0xf0d040 },
  rice: { name: 'Rice', seed: 'seed_rice', item: 'rice', kind: 'grain', hours: 50, water: 4.5, temp: [16, 38], yield: [3, 6], seeds: [1, 2], seedChance: 0.7, tier: 3, minMoist: 50, color: 0xe8e0c0 },
  pumpkin: { name: 'Pumpkin', seed: 'seed_pumpkin', item: 'pumpkin', kind: 'vine', hours: 64, water: 3.2, temp: [10, 34], yield: [1, 2], seeds: [2, 4], seedChance: 0.9, tier: 3, color: 0xe8801a },
  // Part 23/24
  banana: { name: 'Banana Plant', seed: 'seed_banana', item: 'banana', kind: 'tree', hours: 70, water: 3.0, temp: [16, 40], yield: [3, 6], seeds: [0, 1], seedChance: 0.25, tier: 3, regrow: 0.5, color: 0xf0d040 },
  onion: { name: 'Onion', seed: 'seed_onion', item: 'onion', kind: 'root', hours: 34, water: 1.8, temp: [0, 30], yield: [2, 4], seeds: [1, 2], seedChance: 0.65, tier: 1, color: 0xc88a5a },
  sugarcane: { name: 'Sugarcane', seed: 'seed_sugarcane', item: 'sugarcane', kind: 'cane', hours: 56, water: 3.4, temp: [14, 40], yield: [3, 5], seeds: [1, 2], seedChance: 0.7, tier: 2, color: 0x9ac060 },
  watermelon: { name: 'Watermelon', seed: 'seed_watermelon', item: 'watermelon', kind: 'vine', hours: 60, water: 3.6, temp: [16, 40], yield: [1, 2], seeds: [2, 3], seedChance: 0.85, tier: 3, color: 0x3a8a3a },
};
const CROP_STAGES = ['Seed', 'Sprout', 'Small plant', 'Growing plant', 'Mature plant', 'Harvestable'];
const CROP_STAGE_AT = [0, 0.08, 0.25, 0.5, 0.8, 1];

const FERTILIZERS = {
  compost: { item: 'compost', name: 'Basic Compost', growth: 0.15, soil: 12, quality: 0, hours: 30 },
  organic: { item: 'organic_fertilizer', name: 'Organic Fertilizer', growth: 0.3, soil: 22, quality: 0.1, hours: 40 },
  advanced: { item: 'advanced_fertilizer', name: 'Advanced Fertilizer', growth: 0.5, soil: 30, quality: 0.25, hours: 48 },
};

/* plot pieces: cell layout (local x, z), soil bonus, moisture retention (lower = keeps water longer) */
const PLOT_TYPES = {
  farm_plot: { cells: [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]], soil: 40, retain: 1 },
  crop_row: { cells: [[0, -1.5], [0, -0.5], [0, 0.5], [0, 1.5]], soil: 40, retain: 1 },
  raised_bed: { cells: [[-0.7, 0], [0, 0], [0.7, 0]], soil: 60, retain: 0.75 },
  farm_field: { cells: [[-1.2, -1.2], [0, -1.2], [1.2, -1.2], [-1.2, 0], [0, 0], [1.2, 0], [-1.2, 1.2], [0, 1.2], [1.2, 1.2]], soil: 45, retain: 0.95 },
  greenhouse: { cells: [[-1.1, -1.1], [0, -1.1], [1.1, -1.1], [-1.1, 0], [0, 0], [1.1, 0], [-1.1, 1.1], [0, 1.1], [1.1, 1.1]], soil: 55, retain: 0.8, greenhouse: true },
};

/* ---------------- farm animals ---------------- */
// eat / drink: need points lost per hour · prodHours: hours between products in good care
// space: pen capacity used · needs: item consumed per product collection · tool: required tool
const FARM_ANIMALS = {
  chicken: { name: 'Chicken', crate: 'crate_chicken', product: 'egg', prodHours: 10, eat: 4, drink: 5, dirt: 1.2, space: 1, icon: '🐔', sound: 'cluck', names: ['Clucky', 'Nugget', 'Pepper', 'Daisy', 'Henrietta', 'Goldie'],
    model: { kind: 'chicken', len: 0.45, col: 0xf0ece0, wing: 0xe0d8c8 }, speed: 0.8, tier: 3 },
  goat: { name: 'Goat', crate: 'crate_goat', product: 'milk', needs: 'bottle_empty', prodHours: 14, eat: 4, drink: 4, dirt: 1.5, space: 2, icon: '🐐', sound: 'bleat', names: ['Billy', 'Nanny', 'Pebble', 'Bramble', 'Clover'],
    model: { kind: 'quad', len: 0.8, h: 0.45, w: 0.32, head: 0.24, neck: 0.25, col: 0xd8ccb8, belly: 0xf0e8dc, ears: true, horns: true, tail: 0.1 }, speed: 0.9, tier: 3 },
  sheep: { name: 'Sheep', crate: 'crate_sheep', product: 'wool', tool: 'shears', prodHours: 30, eat: 4.5, drink: 4, dirt: 1.5, space: 2, icon: '🐑', sound: 'bleat', names: ['Woolly', 'Cotton', 'Fluff', 'Snowball', 'Dolly'],
    model: { kind: 'quad', len: 0.95, h: 0.42, w: 0.55, head: 0.24, neck: 0.18, col: 0xf2efe6, belly: 0xe8e4da, ears: true, tail: 0.08 }, speed: 0.7, tier: 4 },
  cow: { name: 'Cow', crate: 'crate_cow', product: 'milk', needs: 'bottle_empty', prodHours: 16, eat: 6, drink: 7, dirt: 2.4, space: 3, icon: '🐄', sound: 'moo', names: ['Bessie', 'Buttercup', 'Moo-na', 'Clarabelle', 'Duke'],
    model: { kind: 'quad', len: 1.6, h: 0.75, w: 0.7, head: 0.38, neck: 0.25, col: 0xf0ece4, belly: 0xf0ece4, ears: true, horns: true, spots: true, tail: 0.5 }, speed: 0.6, tier: 4 },
  // Part 23/24
  duck: { name: 'Duck', crate: 'crate_duck', product: 'egg', prodHours: 12, eat: 3.5, drink: 7, dirt: 1.4, space: 1, icon: '🦆', sound: 'squawk', names: ['Puddles', 'Quackers', 'Waddle', 'Dot', 'Mallory'],
    model: { kind: 'chicken', len: 0.5, col: 0xe8e4d8, wing: 0x7a8a5a }, speed: 0.7, tier: 3, waterLover: true },
};
/* Part 23/24: animals grow up (hours of age) — babies are born in the pen; only adults give products or breed */
const ANIMAL_GROWTH = { young: 24, adult: 60, breedHours: 48, breedCooldown: 72 };
const ANIMAL_STAGE = (a) => (a.age === undefined || a.age === null || a.age >= ANIMAL_GROWTH.adult ? 'adult' : a.age >= ANIMAL_GROWTH.young ? 'young' : 'baby');
const PEN_TYPES = { animal_pen: { space: 6, hw: 3, hd: 3 }, large_pen: { space: 12, hw: 4.5, hd: 4.5 } };
// food points per unit put into a feeder
const FEEDS = { animal_feed: 30, wheat: 10, corn: 12, cabbage: 12, carrot: 8, crop_waste: 5, sugarcane: 8, banana: 6 };
const FEEDER_CAP = 300, TROUGH_CAP = 300, BARREL_CAP = 40, CAN_CAP = 12;

/* ---------------- cooking ---------------- */
// heat: 'fire' needs a lit campfire; 'own' burns its own fuel (wood); null = no heat (preparation)
const COOK_STATIONS = {
  campfire: { name: 'Campfire', heat: 'fire', outdoor: true },
  cooking_pot: { name: 'Cooking Pot', heat: 'fire', nearFire: true, outdoor: true },
  grill: { name: 'Basic Grill', heat: 'own', outdoor: true },
  kitchen: { name: 'Improved Kitchen', heat: 'own' },
  prep_station: { name: 'Food Preparation Station', heat: null },
  cook_house: { name: 'Cooking House', heat: 'own', speed: 1.2 }, // Part 23/24: indoor, faster
};
const HEAT_LEVELS = { low: { name: 'Low', speed: 0.7, burn: 1.0 }, medium: { name: 'Medium', speed: 1, burn: 0.5 }, high: { name: 'High', speed: 1.45, burn: 0.2 } };
// time: game hours at medium heat (1 game hour = 30 s at the default day length)
// learn: null = known from the start · 'pip' = taught by Pip the cook · 'level:N' = farming level N
const COOK_RECIPES = [
  { id: 'c_fish', name: 'Cooked Fish', stations: ['campfire', 'grill', 'kitchen'], in: { raw_fish: 1 }, out: 'cooked_fish', qty: 1, time: 0.4, learn: null },
  { id: 'c_meat', name: 'Roast Meat', stations: ['campfire', 'grill', 'kitchen'], in: { raw_meat: 1 }, out: 'cooked_meat', qty: 1, time: 0.5, learn: null },
  { id: 'c_potato', name: 'Baked Potatoes', stations: ['campfire', 'grill', 'kitchen'], in: { potato: 2 }, out: 'baked_potato', qty: 2, time: 0.5, learn: null },
  { id: 'c_corn', name: 'Grilled Corn', stations: ['grill', 'campfire', 'kitchen'], in: { corn: 1 }, out: 'grilled_corn', qty: 1, time: 0.35, learn: null },
  { id: 'c_veg', name: 'Grilled Vegetables', stations: ['grill', 'kitchen'], in: { potato: 1, carrot: 1, tomato: 1 }, out: 'grilled_veg', qty: 2, time: 0.5, learn: 'level:2' },
  { id: 'c_survival', name: 'Survival Meal', stations: ['campfire', 'cooking_pot', 'kitchen'], in: { coconut: 1, berries: 3, bottle_clean: 1 }, out: 'survival_meal', qty: 2, time: 0.6, learn: null, returns: { bottle_empty: 1 } },
  { id: 'c_soup', name: 'Vegetable Soup', stations: ['cooking_pot', 'kitchen'], in: { potato: 1, carrot: 1, cabbage: 1, bottle_clean: 1 }, out: 'veg_soup', qty: 2, time: 0.8, delicate: true, learn: 'level:2', returns: { bottle_empty: 1 } },
  { id: 'c_berrymeal', name: 'Berry Porridge', stations: ['cooking_pot', 'kitchen'], in: { berries: 4, wheat: 2, bottle_clean: 1 }, out: 'berry_meal', qty: 2, time: 0.6, delicate: true, learn: null, returns: { bottle_empty: 1 } },
  { id: 'c_cornmeal', name: 'Corn Meal', stations: ['cooking_pot', 'kitchen'], in: { corn: 2, milk: 1 }, out: 'corn_meal', qty: 2, time: 0.7, delicate: true, learn: 'pip', returns: { bottle_empty: 1 } },
  { id: 'c_eggs', name: 'Boiled Eggs', stations: ['cooking_pot', 'kitchen'], in: { egg: 2, bottle_clean: 1 }, out: 'boiled_eggs', qty: 2, time: 0.3, learn: null, returns: { bottle_empty: 1 } },
  { id: 'c_rice', name: 'Rice Bowl', stations: ['cooking_pot', 'kitchen'], in: { rice: 2, bottle_clean: 1 }, out: 'rice_bowl', qty: 2, time: 0.6, learn: 'level:3', returns: { bottle_empty: 1 } },
  { id: 'c_pumpkinsoup', name: 'Pumpkin Soup', stations: ['cooking_pot', 'kitchen'], in: { pumpkin: 1, milk: 1, bottle_clean: 1 }, out: 'pumpkin_soup', qty: 3, time: 1.0, delicate: true, learn: 'pip', returns: { bottle_empty: 2 } },
  { id: 'c_salad', name: 'Garden Salad', stations: ['prep_station', 'kitchen'], in: { tomato: 1, cabbage: 1, carrot: 1 }, out: 'garden_salad', qty: 2, time: 0.2, learn: null },
  { id: 'c_fruit', name: 'Fruit Salad', stations: ['prep_station', 'kitchen'], in: { watermelon: 1, berries: 4 }, out: 'fruit_salad', qty: 3, time: 0.2, learn: 'level:3' },
  { id: 'c_flour', name: 'Flour', stations: ['prep_station', 'kitchen'], in: { wheat: 3 }, out: 'flour', qty: 1, time: 0.25, learn: null },
  { id: 'c_feed', name: 'Animal Feed', stations: ['prep_station', 'kitchen'], in: { wheat: 2, crop_waste: 2 }, out: 'animal_feed', qty: 3, time: 0.2, learn: null },
  { id: 'c_feed2', name: 'Animal Feed (corn)', stations: ['prep_station', 'kitchen'], in: { corn: 1, crop_waste: 2 }, out: 'animal_feed', qty: 3, time: 0.2, learn: null },
  { id: 'c_bread', name: 'Bread', stations: ['kitchen'], in: { flour: 2, egg: 1, bottle_clean: 1 }, out: 'bread', qty: 2, time: 0.9, learn: 'pip', returns: { bottle_empty: 1 } },
  { id: 'c_omelette', name: 'Garden Omelette', stations: ['kitchen'], in: { egg: 2, tomato: 1, milk: 1 }, out: 'omelette', qty: 1, time: 0.4, delicate: true, learn: 'pip', returns: { bottle_empty: 1 } },
  { id: 'c_stew', name: 'Hunter\'s Stew', stations: ['cooking_pot', 'kitchen'], in: { cooked_meat: 1, potato: 1, carrot: 1, bottle_clean: 1 }, out: 'hunters_stew', qty: 2, time: 1.1, learn: 'level:3', returns: { bottle_empty: 1 } },
  { id: 'c_friedrice', name: 'Fried Rice', stations: ['kitchen'], in: { rice: 2, egg: 1, carrot: 1 }, out: 'fried_rice', qty: 2, time: 0.6, learn: 'level:4' },
  // Part 23/24
  { id: 'c_sugar', name: 'Sugar', stations: ['prep_station', 'kitchen'], in: { sugarcane: 2 }, out: 'sugar', qty: 1, time: 0.3, learn: null },
  { id: 'c_jam', name: 'Berry Jam', stations: ['cooking_pot', 'kitchen'], in: { berries: 5, sugar: 1, bottle_empty: 1 }, out: 'berry_jam', qty: 2, time: 0.8, learn: 'level:2' },
  { id: 'c_cheese', name: 'Cheese', stations: ['kitchen'], in: { milk: 2 }, out: 'cheese', qty: 1, time: 1.2, learn: 'level:3', returns: { bottle_empty: 2 } },
  { id: 'c_onionsoup', name: 'Onion Soup', stations: ['cooking_pot', 'kitchen'], in: { onion: 2, potato: 1, bottle_clean: 1 }, out: 'onion_soup', qty: 2, time: 0.8, delicate: true, learn: null, returns: { bottle_empty: 1 } },
  { id: 'c_honeybread', name: 'Honey Bread', stations: ['kitchen'], in: { flour: 2, honey: 1, egg: 1 }, out: 'honey_bread', qty: 2, time: 1.0, learn: 'level:3' },
  { id: 'c_smoothie', name: 'Banana Smoothie', stations: ['prep_station', 'kitchen'], in: { banana: 2, milk: 1 }, out: 'banana_smoothie', qty: 1, time: 0.15, learn: null },
  { id: 'c_pie', name: 'Pumpkin Pie', stations: ['kitchen'], in: { pumpkin: 1, flour: 2, egg: 1, milk: 1 }, out: 'pumpkin_pie', qty: 3, time: 1.4, delicate: true, learn: 'level:5', returns: { bottle_empty: 1 } },
];

// Part 23/24: the Cooking House cooks everything the kitchen does
for (const R of COOK_RECIPES) if (R.stations.includes('kitchen') && !R.stations.includes('cook_house')) R.stations.push('cook_house');

/* farming levels (XP from planting, harvesting, animal care and cooking) */
const FARM_LEVELS = [
  { level: 1, xp: 0, name: 'Beginner Grower', unlocks: 'Farm plots, crop rows, hoe, watering can, water barrel, wheat, carrot, potato and berry seeds' },
  { level: 2, xp: 60, name: 'Gardener', unlocks: 'Raised beds, compost bin, cooking pot, grill, prep station, cabbage, tomato and corn seeds, soup & grilled vegetables' },
  { level: 3, xp: 180, name: 'Homesteader', unlocks: 'Animal pens, feeders, troughs, chickens & goats, organic fertilizer, seed box, crop crate, pantry, rice bowl & stew' },
  { level: 4, xp: 360, name: 'Rancher', unlocks: 'Greenhouse, farm field, large pen, cows & sheep, shears, rice, pumpkin & watermelon seeds, advanced fertilizer, kitchen, storage shed' },
  { level: 5, xp: 620, name: 'Master Farmer', unlocks: 'Scarecrow & farm decorations, pumpkin pie, best seed prices' },
];
const FARM_XP = { till: 1, plant: 2, water: 1, fertilize: 2, harvest: 5, seeds: 1, feed: 2, collect: 3, clean: 2, cook: 4, release: 5 };

/* ---------------- pure simulation ---------------- */
const Farm = {
  levelFor(xp) { let l = FARM_LEVELS[0]; for (const L of FARM_LEVELS) if (xp >= L.xp) l = L; return l; },
  stageOf(g) { let s = 0; for (let i = 0; i < CROP_STAGE_AT.length; i++) if (g >= CROP_STAGE_AT[i]) s = i; return s; },
  newPlot(type, soilBase) {
    const P = PLOT_TYPES[type];
    return { kind: 'plot', soil: Math.round(soilBase !== undefined ? soilBase : P.soil), cells: P.cells.map(() => ({ tilled: false, crop: null, g: 0, m: 30, h: 100, fert: null, fh: 0, q: 0 })) };
  },
  /* growth multiplier for one cell under env; returns { rate, why } (rate 0 = stopped) */
  growthFactor(cell, plot, ptype, env) {
    const C = CROPS[cell.crop], P = PLOT_TYPES[ptype] || {};
    const why = [];
    let f = 1;
    const minM = C.minMoist || 15;
    if (cell.m < minM) { why.push(C.minMoist ? 'needs flooded soil' : 'too dry'); return { rate: 0, why }; }
    if (cell.m > 96 && !C.minMoist) { f *= 0.6; why.push('waterlogged'); }
    const t = P.greenhouse ? Math.max(env.temp, 18) : env.temp;
    if (t < C.temp[0]) { why.push('too cold'); return { rate: 0, why }; }
    if (t > C.temp[1]) { f *= 0.5; why.push('too hot'); }
    f *= 0.55 + 0.45 * (plot.soil / 100);
    if (cell.fert && cell.fh > 0) f *= 1 + FERTILIZERS[cell.fert].growth;
    if (P.greenhouse) f *= 1.15;
    f *= 0.4 + 0.6 * (cell.h / 100);
    if (env.island === 'danger' && !P.greenhouse) f *= 0.75;
    if (env.bonus) f *= env.bonus; // scarecrow nearby
    // Part 16: the season (a greenhouse is never slowed by winter) and the harvest-season event
    if (env.seasonGrowth) { const sg = P.greenhouse ? Math.max(1, env.seasonGrowth) : env.seasonGrowth; f *= sg; if (sg < 0.95) why.push(`${env.season || 'season'}: slower growth`); else if (sg > 1.05) why.push(`${env.season || 'season'}: faster growth`); }
    if (env.eventGrowth && env.eventGrowth !== 1) f *= env.eventGrowth;
    return { rate: (f / C.hours) * (typeof GAME_CFG !== 'undefined' ? GAME_CFG.farmGrowth : 1), why };
  },
  /* advance one plot by `hours` (split into ≤1 h steps by the caller for long gaps) */
  tickPlot(plot, ptype, hours, env) {
    const P = PLOT_TYPES[ptype] || {}, ev = [];
    const rain = P.greenhouse ? 0 : env.rain || 0;
    const hot = (env.temp > 30 ? 1.4 : env.temp < 8 ? 0.7 : 1) * (P.greenhouse ? 1 : env.dry || 1); // Part 16: dry, sunny or windy weather and summer dry soil faster
    for (const c of plot.cells) {
      // soil moisture: evaporation / crop use, rainwater
      const use = (c.crop ? CROPS[c.crop].water : 0.8) * hot * (P.retain || 1);
      c.m = Math.max(0, Math.min(100, c.m - use * hours + rain * 22 * hours));
      if (c.fert) { c.fh -= hours; if (c.fh <= 0) { c.fert = null; c.fh = 0; } }
      if (!c.crop || c.dead) continue;
      const C = CROPS[c.crop];
      const before = Farm.stageOf(c.g);
      const { rate } = Farm.growthFactor(c, plot, ptype, env);
      if (c.g < 1) c.g = Math.min(1, c.g + rate * hours);
      // crop condition: drought, frost and neglect hurt; good care heals
      const t = P.greenhouse ? Math.max(env.temp, 18) : env.temp;
      let dh = 0;
      if (c.m < (C.minMoist ? C.minMoist - 25 : 8)) dh -= 4;
      if (t < C.temp[0] - 6) dh -= 3;
      else if (env.frost && !P.greenhouse && C.temp[0] > 0) dh -= 1; // Part 16: frost nips crops that need warmth
      if (env.storm && !P.greenhouse) dh -= 1.5;
      if (c.g >= 1) dh -= 0.35; // overripe crops slowly spoil if never harvested
      if (dh === 0 && c.m >= 20) dh = 1.5;
      c.h = Math.max(0, Math.min(100, c.h + dh * hours));
      if (c.fert && c.fh > 0) c.q = Math.min(1, c.q + FERTILIZERS[c.fert].quality * hours / 24);
      if (c.h <= 0) { c.dead = true; ev.push({ type: 'withered', crop: c.crop }); }
      const after = Farm.stageOf(c.g);
      if (after !== before) ev.push({ type: 'stage', crop: c.crop, stage: after });
    }
    return ev;
  },
  harvest(cell, plot, rand) {
    const C = CROPS[cell.crop];
    if (!C || cell.dead || cell.g < 1) return null;
    const qual = 0.5 + 0.5 * (cell.h / 100) + cell.q * 0.6;
    const base = C.yield[0] + Math.floor(rand() * (C.yield[1] - C.yield[0] + 1));
    const items = { [C.item]: Math.max(1, Math.round(base * qual)) };
    let seeds = 0;
    if (rand() < C.seedChance) seeds = Math.max(1, C.seeds[0] + Math.floor(rand() * (C.seeds[1] - C.seeds[0] + 1)));
    if (seeds) items[C.seed] = seeds;
    items.crop_waste = 1 + Math.floor(rand() * 2);
    plot.soil = Math.max(10, plot.soil - 8);
    if (C.regrow) { cell.g = C.regrow; cell.h = Math.min(100, cell.h + 10); }
    else { cell.crop = null; cell.g = 0; cell.q = 0; cell.tilled = cell.h > 30; cell.h = 100; }
    return { items, seeds, crop: C };
  },
  /* animals: pen state + feeder/trough state objects (shared between pen animals) */
  newPen() { return { kind: 'pen', animals: [], clean: 100, seq: 0 }; },
  tickPen(pen, feeders, troughs, hours, env) {
    const ev = [];
    const night = env.night, sheltered = !!env.shelter;
    let dirt = 0;
    for (const a of pen.animals) {
      const A = FARM_ANIMALS[a.kind];
      a.food = Math.max(0, a.food - A.eat * hours);
      a.water = Math.max(0, a.water - A.drink * hours);
      // eat and drink from the stations when hungry/thirsty
      if (a.food < 60) for (const f of feeders) { if (f.food <= 0) continue; const take = Math.min(f.food, 100 - a.food); f.food -= take; a.food += take; if (a.food >= 99) break; }
      if (a.water < 60) for (const t of troughs) { if (t.water <= 0) continue; const take = Math.min(t.water, 100 - a.water); t.water -= take; a.water += take; if (a.water >= 99) break; }
      a.rest = Math.max(0, Math.min(100, a.rest + (night ? (sheltered ? 14 : 6) : -2.5) * hours));
      dirt += A.dirt * hours;
      // health & happiness respond to care
      let dh = 0;
      if (a.food <= 0) dh -= 4;
      if (a.water <= 0) dh -= 5;
      if (pen.clean < 20) dh -= 1;
      if (env.storm && !sheltered) dh -= 1;
      if (dh === 0 && a.food > 30 && a.water > 30) dh = 1;
      a.health = Math.max(0, Math.min(100, a.health + dh * hours));
      const target = Math.min(100, (a.food * 0.3 + a.water * 0.3 + a.rest * 0.2 + pen.clean * 0.2) * (a.health / 100) + (a.pet || 0) + (env.decor ? 6 : 0));
      a.happy = a.happy + (target - a.happy) * Math.min(1, hours * 0.25);
      a.pet = Math.max(0, (a.pet || 0) - 2 * hours);
      // Part 23/24: growing up (babies and young animals give nothing yet); ducks are happiest with plenty of water
      if (a.age !== undefined && a.age !== null && a.age < ANIMAL_GROWTH.adult) a.age = Math.min(ANIMAL_GROWTH.adult, a.age + hours * (a.food > 25 && a.water > 25 ? 1 : 0.3));
      const adult = ANIMAL_STAGE(a) === 'adult';
      // products only when every need is met
      const ok = adult && a.food > 25 && a.water > 25 && a.health > 50 && a.happy > 40 && a.rest > 15;
      a.blocked = !adult ? 'too young' : ok ? null : a.food <= 25 ? 'hungry' : a.water <= 25 ? 'thirsty' : a.health <= 50 ? 'unwell' : a.rest <= 15 ? 'tired' : 'unhappy';
      if (ok && a.ready < 2) {
        a.prod += (hours / A.prodHours) * (0.6 + 0.4 * a.happy / 100);
        if (a.prod >= 1) { a.prod -= 1; a.ready++; ev.push({ type: 'product', id: a.id, kind: a.kind }); }
      }
      if (a.health <= 0 && !a.sick) { a.sick = true; ev.push({ type: 'sick', id: a.id }); }
      if (a.health > 30) a.sick = false;
    }
    pen.clean = Math.max(0, pen.clean - dirt * 0.35);
    // Part 23/24: breeding — two happy, healthy adults of a kind slowly raise a baby if the pen has room (no randomness: same on client and server)
    if (env.space !== undefined) {
      const used = pen.animals.reduce((n, a) => n + FARM_ANIMALS[a.kind].space, 0);
      for (const kind in FARM_ANIMALS) {
        const A = FARM_ANIMALS[kind], ad = pen.animals.filter((a) => a.kind === kind && ANIMAL_STAGE(a) === 'adult');
        if (ad.length < 2) continue;
        const good = ad.filter((a) => a.happy > 65 && a.health > 75 && a.food > 40 && a.water > 40 && !(a.breedCd > 0));
        for (const a of ad) if (a.breedCd > 0) a.breedCd = Math.max(0, a.breedCd - hours);
        if (good.length < 2 || used + A.space > env.space || pen.animals.length >= 12) continue;
        const mom = good[0];
        mom.breed = (mom.breed || 0) + hours / ANIMAL_GROWTH.breedHours;
        if (mom.breed >= 1) {
          mom.breed = 0; mom.breedCd = ANIMAL_GROWTH.breedCooldown; good[1].breedCd = ANIMAL_GROWTH.breedCooldown;
          const names = new Set(pen.animals.map((x) => x.name)), name = A.names.find((n) => !names.has(n + ' Jr.')) ? A.names.find((n) => !names.has(n + ' Jr.')) + ' Jr.' : A.name + ' ' + (pen.seq + 1);
          const baby = Farm.newAnimal(kind, (env.penId || 'pen') + '_' + (++pen.seq), name, 0);
          baby.food = 80; baby.water = 80; baby.happy = 70;
          pen.animals.push(baby);
          ev.push({ type: 'born', kind, name, id: baby.id });
          break;
        }
      }
    }
    return ev;
  },
  /* initial farm state for a newly built farm piece (client and server) */
  initState(type) {
    if (type === 'campfire') return { kind: 'cook', ing: {}, job: null, out: null, fuel: 0, heat: 'medium' };
    const p = BUILD_PIECES.find((x) => x.id === type);
    if (!p || !p.farm) return null;
    switch (p.farm) {
      case 'plot': return Farm.newPlot(type);
      case 'pen': return Farm.newPen();
      case 'barrel': return { kind: 'barrel', water: 0 };
      case 'trough': return { kind: 'trough', water: 0 };
      case 'feeder': return { kind: 'feeder', food: 0 };
      case 'cook': return { kind: 'cook', ing: {}, job: null, out: null, fuel: 0, heat: 'medium' };
      case 'hive': return { kind: 'hive', honey: 0, prog: 0, wax: 0 }; // Part 23/24
      case 'tower': return { kind: 'tower', water: 0 };
      default: return null;
    }
  },
  /* pure cooking-station rules shared by client and server */
  recipe(id) { return COOK_RECIPES.find((r) => r.id === id); },
  newAnimal(kind, id, name, age) { const a = { id, kind, name, food: 70, water: 70, rest: 70, health: 100, happy: 60, prod: 0, ready: 0, pet: 0 }; if (age !== undefined) a.age = age; return a; },
  /* cooking: job = { r, prog 0..1, over (hours past done), heat, burnt } */
  tickCook(job, hours, heatOn, noBurn) {
    if (!job || job.burnt || !heatOn) return null;
    const R = COOK_RECIPES.find((x) => x.id === job.r), H = HEAT_LEVELS[job.heat] || HEAT_LEVELS.medium;
    if (job.prog < 1) {
      job.prog = Math.min(1, job.prog + (hours / R.time) * H.speed);
      if (job.prog >= 1 && R.delicate && job.heat === 'high' && !noBurn) { job.burnt = true; return 'burnt'; }
      return job.prog >= 1 ? 'done' : null;
    }
    if (noBurn) return null;
    job.over += hours;
    if (job.over > R.time * H.burn) { job.burnt = true; return 'burnt'; }
    return null;
  },
};

/* =========================================================
   Shared structure simulation & operations. `st` is a placed
   structure ({ id, type, pos, rot, lit, farm }); `all` is the
   list of structures on the island. Used by FarmManager (single
   player) and by the server (shared worlds) — one rule set.
   ========================================================= */
const FARM_CAN_WATER = 35;   // soil moisture added per watering-can unit
const FARM_TROUGH_UNIT = 25; // trough water per can unit / clean bottle
const FARM_BARREL_BOTTLE = 3; // barrel units per clean bottle poured in
const FARM_FUEL_HOURS = 2;   // grill / kitchen burn time per wood (game hours)
Object.assign(Farm, {
  piece(type) { return BUILD_PIECES.find((p) => p.id === type); },
  /* point inside a pen (rotated rectangle) */
  inside(pen, pos, margin = 0) {
    const P = PEN_TYPES[pen.type]; if (!P) return false;
    const dx = pos[0] - pen.pos[0], dz = pos[2] - pen.pos[2], c = Math.cos(-pen.rot), s = Math.sin(-pen.rot);
    const lx = c * dx + s * dz, lz = -s * dx + c * dz;
    return Math.abs(lx) <= P.hw - margin && Math.abs(lz) <= P.hd - margin && Math.abs(pos[1] - pen.pos[1]) < 2;
  },
  penParts(pen, all) {
    const r = { feeders: [], troughs: [], shelter: false, decor: false };
    for (const o of all) {
      if (!o.farm && o.type !== 'animal_shelter' && o.type !== 'flower_bed' && o.type !== 'barn') continue;
      if (o.type === 'flower_bed') { if (Math.hypot(o.pos[0] - pen.pos[0], o.pos[2] - pen.pos[2]) < PEN_TYPES[pen.type].hw + 6) r.decor = true; continue; }
      if (o.type === 'barn' && o.done !== false && Math.hypot(o.pos[0] - pen.pos[0], o.pos[2] - pen.pos[2]) < 12 + PEN_TYPES[pen.type].hw) { r.shelter = true; r.barn = true; continue; } // Part 23/24
      if (!Farm.inside(pen, o.pos)) continue;
      if (o.type === 'feeder') r.feeders.push(o.farm);
      else if (o.type === 'water_trough') r.troughs.push(o.farm);
      else if (o.type === 'animal_shelter') r.shelter = true;
    }
    return r;
  },
  penSpace(pen) { return pen.farm.animals.reduce((n, a) => n + FARM_ANIMALS[a.kind].space, 0); },
  /* simple roof test shared by client & server: a roof / upper floor / shelter / greenhouse over the spot */
  covered(pos, all) {
    for (const o of all) {
      const d = Math.hypot(o.pos[0] - pos[0], o.pos[2] - pos[2]);
      if ((o.type === 'roof' || o.type === 'roof_corner' || (o.type === 'floor' && o.upper)) && d < 2.6 && o.pos[1] > pos[1] + 1.2) return true;
      if ((o.type === 'shelter' || o.type === 'greenhouse' || o.type === 'storage_shed') && d < 1.8) return true;
      if ((o.type === 'cook_house' || o.type === 'barn' || o.type === 'food_store') && d < 3) return true; // Part 23/24 buildings have roofs
    }
    return false;
  },
  /* is the cooking station's heat source on? */
  heatOn(st, all, env) {
    const type = st.type, S = COOK_STATIONS[type];
    if (!S || !S.heat) return true;
    if (S.outdoor && env.rain > 0.3 && !Farm.covered(st.pos, all)) return false; // rain puts the fire out
    if (type === 'campfire') return st.lit !== false;
    if (type === 'cooking_pot') return all.some((o) => o.type === 'campfire' && o.lit !== false && o.done !== false && Math.hypot(o.pos[0] - st.pos[0], o.pos[2] - st.pos[2]) < 2.2);
    return st.farm.fuel > 0;
  },
  heatWhy(st, all, env) {
    const S = COOK_STATIONS[st.type];
    if (!S || !S.heat) return '';
    if (S.outdoor && env.rain > 0.3 && !Farm.covered(st.pos, all)) return 'Rain is putting out the fire — build a roof over it';
    if (st.type === 'campfire') return st.lit === false ? 'The campfire is out — add wood' : '';
    if (st.type === 'cooking_pot') return Farm.heatOn(st, all, env) ? '' : 'Place the pot within 2 m of a lit campfire';
    return st.farm.fuel > 0 ? '' : 'No fuel — add wood';
  },
  /* advance one structure; returns events [{type, ...}] */
  tick(st, hours, env, all) {
    const f = st.farm; if (!f || hours <= 0) return [];
    let ev = [];
    if (f.kind === 'plot') {
      const bonus = all.some((o) => o.type === 'scarecrow' && Math.hypot(o.pos[0] - st.pos[0], o.pos[2] - st.pos[2]) < 8) ? 1.05 : 1;
      ev = Farm.tickPlot(f, st.type, hours, { ...env, bonus });
    } else if (f.kind === 'barrel') f.water = Math.min(BARREL_CAP, f.water + (env.rain || 0) * 6 * hours);
    else if (f.kind === 'trough') f.water = Math.min(TROUGH_CAP, f.water + (env.rain || 0) * 20 * hours);
    else if (f.kind === 'hive') ev = Farm.tickHive(st, hours, env, all); // Part 23/24
    else if (f.kind === 'tower') ev = Farm.tickTower(st, hours, env, all);
    else if (f.kind === 'pen') {
      const P = Farm.penParts(st, all);
      ev = Farm.tickPen(f, P.feeders, P.troughs, hours, { ...env, shelter: P.shelter, decor: P.decor, space: PEN_TYPES[st.type].space, penId: st.id });
    } else if (f.kind === 'cook' && f.job) {
      const on = Farm.heatOn(st, all, env), own = COOK_STATIONS[st.type] && COOK_STATIONS[st.type].heat === 'own';
      if (on && own) f.fuel = Math.max(0, f.fuel - hours);
      const r = Farm.tickCook(f.job, hours * (COOK_STATIONS[st.type].speed || 1), on, !COOK_STATIONS[st.type].heat);
      if (r) ev.push({ type: r, recipe: f.job.r });
    }
    return ev;
  },
  /* how many hours of ideal growth are left (for the UI) */
  eta(cell, plot, ptype, env) {
    if (!cell.crop || cell.g >= 1) return 0;
    const { rate } = Farm.growthFactor(cell, plot, ptype, env);
    return rate > 0 ? (1 - cell.g) / rate : Infinity;
  },
  /* -------- operations: validate & mutate; never touch inventories --------
     a = args from the client; ctx = { all, rand, hours }
     returns { give, take, xp:{key:n}, stats:{key:n}, msg } or { err } */
  apply(st, op, a, ctx) {
    const f = st.farm, out = { give: {}, take: {}, xp: {}, stats: {} };
    const err = (e) => ({ err: e });
    const add = (o, k, n) => { if (n > 0) o[k] = (o[k] || 0) + n; };
    if (!f) return err('Nothing to do here');
    const cellOf = () => { const c = f.cells && f.cells[a.cell | 0]; return c || null; };
    switch (op) {
      case 'till': {
        const c = cellOf(); if (!c) return err('No such spot');
        if (c.crop) return err('Something is growing here');
        if (c.tilled) return err('Already tilled');
        c.tilled = true; c.m = Math.max(c.m, 25); add(out.xp, 'till', 1); add(out.stats, 'tilled', 1);
        return out;
      }
      case 'plant': {
        const c = cellOf(); if (!c) return err('No such spot');
        const id = Object.keys(CROPS).find((k) => CROPS[k].seed === a.seed);
        if (!id) return err('That is not a seed');
        if (!c.tilled) return err('Till the soil first (hoe)');
        if (c.crop) return err('Something is already planted here');
        if (st.type !== 'greenhouse' && ctx.island === 'snow') { /* allowed, but it will not grow outdoors in the cold — the UI warns */ }
        Object.assign(c, { crop: id, g: 0, h: 100, q: 0, dead: false });
        add(out.take, a.seed, 1); add(out.xp, 'plant', 1); add(out.stats, 'planted', 1);
        return out;
      }
      case 'water': {
        let units = Math.max(0, Math.floor(a.units || 0)), used = 0, cells = 0;
        if (!units) return err('Your watering can is empty — refill it at a spring, collector or water barrel');
        const list = a.cell === 'all' ? f.cells.filter((c) => c.tilled || c.crop) : [cellOf()].filter(Boolean);
        for (const c of list) {
          if (!units) break;
          if (c.m >= (a.cell === 'all' ? 80 : 99)) continue;
          c.m = Math.min(100, c.m + FARM_CAN_WATER); units--; used++; cells++;
        }
        if (!used) return err('The soil is already wet');
        out.used = used; add(out.xp, 'water', cells); add(out.stats, 'watered', cells);
        return out;
      }
      case 'fert': {
        const c = cellOf(); if (!c) return err('No such spot');
        const key = Object.keys(FERTILIZERS).find((k) => FERTILIZERS[k].item === a.item);
        if (!key) return err('That is not a fertilizer');
        if (!c.tilled && !c.crop) return err('Till the soil first');
        const F = FERTILIZERS[key];
        if (c.fert && c.fh > F.hours * 0.5 && FERTILIZERS[c.fert].growth >= F.growth) return err('Still fertilized');
        c.fert = key; c.fh = F.hours; f.soil = Math.min(100, f.soil + F.soil / f.cells.length);
        add(out.take, a.item, 1); add(out.xp, 'fertilize', 1); add(out.stats, 'fertilized', 1);
        return out;
      }
      case 'harvest': {
        const c = cellOf(); if (!c) return err('No such spot');
        if (!c.crop || c.dead) return err('Nothing to harvest');
        if (c.g < 1) return err('Not ready yet');
        const crop = c.crop, r = Farm.harvest(c, f, ctx.rand);
        out.give = r.items; add(out.xp, 'harvest', 1); add(out.stats, 'harvested', 1); add(out.stats, 'crop_' + crop, 1);
        if (r.seeds) { add(out.xp, 'seeds', 1); add(out.stats, 'seeds_collected', r.seeds); }
        return out;
      }
      case 'clear': {
        const c = cellOf(); if (!c) return err('No such spot');
        if (!c.crop) return err('Nothing to clear');
        if (!c.dead && c.g >= 1) return err('Harvest it instead');
        const wasDead = c.dead;
        Object.assign(c, { crop: null, g: 0, q: 0, dead: false, h: 100 });
        if (wasDead) add(out.give, 'crop_waste', 1);
        return out;
      }
      case 'feed': {
        if (f.kind !== 'feeder') return err('Not a feeder');
        const per = FEEDS[a.item]; if (!per) return err('Animals cannot eat that');
        const room = FEEDER_CAP - f.food; if (room < per * 0.5) return err('The feeder is full');
        const n = Math.max(1, Math.min(Math.floor(a.qty || 1), Math.ceil(room / per)));
        f.food = Math.min(FEEDER_CAP, f.food + per * n);
        add(out.take, a.item, n); add(out.xp, 'feed', 1); add(out.stats, 'animals_fed', 1);
        return out;
      }
      case 'trough': {
        if (f.kind !== 'trough') return err('Not a trough');
        const room = TROUGH_CAP - f.water; if (room < 5) return err('The trough is full');
        const n = Math.max(0, Math.min(Math.floor(a.units || 0), Math.ceil(room / FARM_TROUGH_UNIT)));
        if (!n) return err(a.src === 'bottle' ? 'You need clean water bottles' : 'Your watering can is empty');
        f.water = Math.min(TROUGH_CAP, f.water + n * FARM_TROUGH_UNIT);
        out.used = n;
        if (a.src === 'bottle') { add(out.take, 'bottle_clean', n); add(out.give, 'bottle_empty', n); }
        add(out.stats, 'animals_watered', 1);
        return out;
      }
      case 'barrel_pour': {
        if (f.kind !== 'barrel') return err('Not a barrel');
        const room = Math.floor((BARREL_CAP - f.water) / FARM_BARREL_BOTTLE);
        const n = Math.min(room, Math.floor(a.qty || 0));
        if (n <= 0) return err(room <= 0 ? 'The barrel is full' : 'You need clean water bottles');
        f.water += n * FARM_BARREL_BOTTLE; add(out.take, 'bottle_clean', n); add(out.give, 'bottle_empty', n);
        return out;
      }
      case 'barrel_draw': {
        if (f.kind !== 'barrel') return err('Not a barrel');
        const n = Math.min(Math.floor(f.water), Math.floor(a.space || 0));
        if (n <= 0) return err(f.water < 1 ? 'The barrel is empty — wait for rain or pour water in' : 'Your watering can is already full');
        f.water -= n; out.got = n;
        return out;
      }
      case 'release': {
        if (f.kind !== 'pen') return err('Not a pen');
        const kind = Object.keys(FARM_ANIMALS).find((k) => FARM_ANIMALS[k].crate === a.crate);
        if (!kind) return err('That is not an animal');
        const A = FARM_ANIMALS[kind], cap = PEN_TYPES[st.type].space;
        if (Farm.penSpace(st) + A.space > cap) return err(`Not enough room — ${A.name} needs ${A.space} space (${cap - Farm.penSpace(st)} left)`);
        const used = new Set(f.animals.map((x) => x.name));
        const name = A.names.find((n) => !used.has(n)) || A.name + ' ' + (f.seq + 1);
        f.animals.push(Farm.newAnimal(kind, st.id + '_' + (++f.seq), name));
        add(out.take, a.crate, 1); add(out.xp, 'release', 1); add(out.stats, 'animals', 1); add(out.stats, 'animal_' + kind, 1);
        out.msg = `${A.icon} ${name} the ${A.name.toLowerCase()} moved into the pen`;
        return out;
      }
      case 'collect': {
        const an = f.animals && f.animals.find((x) => x.id === a.aid); if (!an) return err('Animal not found');
        const A = FARM_ANIMALS[an.kind];
        if (an.ready < 1) return err(an.blocked ? `${an.name} is ${an.blocked} — no ${ITEMS[A.product].name.toLowerCase()} until all needs are met` : `${an.name} has nothing for you yet`);
        if (A.tool && !a.hasTool) return err(`You need ${ITEMS[A.tool].name} to collect ${ITEMS[A.product].name.toLowerCase()}`);
        if (A.needs && !a.hasNeed) return err(`You need an ${ITEMS[A.needs].name}`);
        an.ready--;
        add(out.give, A.product, A.product === 'wool' ? 2 : 1);
        if (A.needs) add(out.take, A.needs, 1);
        add(out.xp, 'collect', 1); add(out.stats, 'products', 1); add(out.stats, 'product_' + A.product, 1);
        return out;
      }
      case 'pet': {
        const an = f.animals && f.animals.find((x) => x.id === a.aid); if (!an) return err('Animal not found');
        if ((an.petAt || -99) > ctx.hours - 1) return err(`${an.name} was petted recently`);
        an.petAt = ctx.hours; an.pet = 12; an.happy = Math.min(100, an.happy + 6);
        out.msg = `${an.name} looks happier`;
        return out;
      }
      case 'pickup': {
        const i = f.animals ? f.animals.findIndex((x) => x.id === a.aid) : -1; if (i < 0) return err('Animal not found');
        const an = f.animals[i]; f.animals.splice(i, 1);
        add(out.give, FARM_ANIMALS[an.kind].crate, 1); out.msg = `${an.name} is back in a crate`;
        return out;
      }
      case 'clean': {
        if (f.kind !== 'pen') return err('Not a pen');
        if (f.clean > 85) return err('The pen is already clean');
        const manure = Math.max(1, Math.floor((100 - f.clean) / 22));
        f.clean = 100; add(out.give, 'manure', manure); add(out.xp, 'clean', 1); add(out.stats, 'pens_cleaned', 1);
        return out;
      }
      /* ---- cooking ---- */
      case 'cook_put': {
        if (f.kind !== 'cook') return err('Not a cooking station');
        if (!ITEMS[a.item]) return err('Unknown item');
        const kinds = Object.keys(f.ing);
        if (!f.ing[a.item] && kinds.length >= 6) return err('The station holds up to 6 different ingredients');
        const n = Math.max(1, Math.min(20, Math.floor(a.qty || 1)));
        // Part 23/24: remember how fresh the ingredients are (average per ingredient) — it decides the dish's quality
        const fr = Math.max(0, Math.min(100, typeof a.fr === 'number' ? a.fr : 100)), have = f.ing[a.item] || 0;
        f.frs = f.frs || {}; f.frs[a.item] = (((f.frs[a.item] ?? 100) * have) + fr * n) / (have + n);
        f.ing[a.item] = have + n; add(out.take, a.item, n);
        return out;
      }
      case 'cook_take': {
        if (f.kind !== 'cook') return err('Not a cooking station');
        const ids = a.item ? [a.item] : Object.keys(f.ing);
        for (const id of ids) if (f.ing[id]) { add(out.give, id, f.ing[id]); out.fr = out.fr || {}; out.fr[id] = Math.round(f.frs && f.frs[id] !== undefined ? f.frs[id] : 100); delete f.ing[id]; if (f.frs) delete f.frs[id]; }
        if (!Object.keys(out.give).length) return err('Nothing to take');
        return out;
      }
      case 'cook_start': {
        if (f.kind !== 'cook') return err('Not a cooking station');
        if (f.job) return err('Something is already cooking — collect it first');
        const R = Farm.recipe(a.r); if (!R) return err('Unknown recipe');
        if (!R.stations.includes(st.type)) return err(`${R.name} cannot be made here`);
        const miss = Object.keys(R.in).filter((k) => (f.ing[k] || 0) < R.in[k]);
        if (miss.length) return err('Missing ingredients: ' + miss.map((k) => `${R.in[k] - (f.ing[k] || 0)} ${ITEMS[k].name}`).join(', '));
        let frSum = 0, frN = 0;
        for (const k in R.in) { if (Food.perishable(k)) { frSum += (f.frs && f.frs[k] !== undefined ? f.frs[k] : 100) * R.in[k]; frN += R.in[k]; } f.ing[k] -= R.in[k]; if (f.ing[k] <= 0) { delete f.ing[k]; if (f.frs) delete f.frs[k]; } }
        const heat = COOK_STATIONS[st.type].heat ? (HEAT_LEVELS[a.heat] ? a.heat : f.heat || 'medium') : 'medium';
        f.heat = heat; f.job = { r: R.id, prog: 0, over: 0, heat, burnt: false, fr: frN ? Math.round(frSum / frN) : 100 };
        return out;
      }
      case 'cook_heat': {
        if (f.kind !== 'cook' || !HEAT_LEVELS[a.heat]) return err('Invalid heat');
        f.heat = a.heat; if (f.job) f.job.heat = a.heat;
        return out;
      }
      case 'cook_fuel': {
        if (f.kind !== 'cook' || COOK_STATIONS[st.type].heat !== 'own') return err('This station has no firebox');
        if (f.fuel > 10) return err('The firebox is full');
        f.fuel += FARM_FUEL_HOURS; add(out.take, 'wood', 1);
        return out;
      }
      case 'cook_collect': {
        if (f.kind !== 'cook' || !f.job) return err('Nothing is cooking');
        const R = Farm.recipe(f.job.r);
        if (!f.job.burnt && f.job.prog < 1) return err('Not done yet');
        if (f.job.burnt) { add(out.give, 'burnt_food', R.qty); add(out.stats, 'burnt', 1); out.msg = `Your ${R.name} burnt!`; }
        else {
          // Part 23/24: dish quality from ingredient freshness and the right heat
          const q = Food.quality(f.job, R);
          const n = Math.max(1, R.qty + q.bonus);
          add(out.give, R.out, n); add(out.xp, 'cook', 1); add(out.stats, 'meals_cooked', 1); add(out.stats, 'cooked_' + R.out, n);
          if (q.id === 'excellent') add(out.stats, 'meals_excellent', 1);
          out.quality = q.id; out.fr = { [R.out]: q.fresh }; out.msg = `${q.icon} ${q.name} ${R.name}${q.bonus > 0 ? ' — an extra portion!' : q.bonus < 0 ? ' — stale ingredients, one portion less' : ''}`;
        }
        if (R.returns) for (const k in R.returns) add(out.give, k, R.returns[k]);
        f.job = null;
        return out;
      }
      case 'cook_cancel': {
        if (f.kind !== 'cook' || !f.job) return err('Nothing is cooking');
        const R = Farm.recipe(f.job.r);
        if (f.job.prog < 0.25 && !f.job.burnt) { for (const k in R.in) f.ing[k] = (f.ing[k] || 0) + R.in[k]; out.msg = 'Cooking stopped — ingredients returned to the station'; }
        else out.msg = 'Cooking stopped — the half-cooked ingredients are ruined';
        f.job = null;
        return out;
      }
    }
    return err('Unknown farm action');
  },
});

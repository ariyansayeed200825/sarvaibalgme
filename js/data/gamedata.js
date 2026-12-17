/* =========================================================
   Static game data: items, recipes, build pieces, islands,
   missions, shop catalogue, daily rewards, tips.
   ========================================================= */

/* ---------------------------------------------------------
   ITEM DATABASE — the single source of truth for every item.
   Inventory, hotbar, storage, crafting, building, loot, shop,
   pickups and save files all reference items by id here.
   --------------------------------------------------------- */
// Part 8: 14 item categories (every item belongs to exactly one; the inventory filters use them)
const CATEGORIES = [
  { id: 'resource', name: 'Resources', icon: '🪵' },
  { id: 'tool', name: 'Tools', icon: '🔨' },
  { id: 'food', name: 'Food & Medicine', icon: '🍖' },
  { id: 'water', name: 'Water & Drinks', icon: '💧' },
  { id: 'seed', name: 'Seeds', icon: '🌱' },
  { id: 'farm', name: 'Farming', icon: '🌾' },
  { id: 'building', name: 'Building Materials', icon: '🧱' },
  { id: 'material', name: 'Crafting Materials', icon: '🧵' },
  { id: 'equipment', name: 'Equipment', icon: '🎒' },
  { id: 'clothing', name: 'Clothing', icon: '👕' },
  { id: 'storage', name: 'Storage Items', icon: '📦' },
  { id: 'vehicle', name: 'Vehicle Parts', icon: '⚙' },
  { id: 'collectible', name: 'Collectibles', icon: '💎' },
  { id: 'quest', name: 'Quest Items', icon: '📜' },
];
// Part 8: item rarity — affects presentation, discovery alerts, sell value, loot odds and progression (see itemdb.js)
const RARITIES = [
  { id: 'common', name: 'Common', color: '#c8ccd2', value: 1, weight: 100 },
  { id: 'uncommon', name: 'Uncommon', color: '#6be27a', value: 1.6, weight: 40 },
  { id: 'rare', name: 'Rare', color: '#4aa8ff', value: 2.8, weight: 14 },
  { id: 'epic', name: 'Epic', color: '#b46bff', value: 5, weight: 4 },
  { id: 'legendary', name: 'Legendary', color: '#ffb02e', value: 10, weight: 1 },
];
/* per-item overrides: r = rarity, w = weight (kg per unit), v = base value (coins), c = category */
const ITEM_META = {
  wood: { w: 0.4 }, stone: { w: 0.5 }, flint: { w: 0.2, v: 2 }, scrap: { w: 0.4, v: 2 }, branch: { w: 0.15 }, fiber: { w: 0.05 },
  planks: { w: 0.3, v: 1 }, rope: { w: 0.1, c: 'material', v: 2 }, stone_bricks: { w: 0.6, v: 2 }, metal_plate: { r: 'uncommon', w: 0.8, v: 8 }, nails: { w: 0.02, v: 1 },
  iron_ore: { w: 0.7, v: 6 }, sulfur: { w: 0.3, v: 8 }, ice_chunk: { w: 0.5 }, animal_hide: { w: 0.6, c: 'material', v: 6 }, wool: { c: 'material', w: 0.2 },
  shell: { w: 0.05, v: 5 }, gold: { r: 'uncommon', w: 0.02, v: 50 }, map_piece: { r: 'rare', w: 0.01, v: 40 }, ancient_relic: { r: 'epic', w: 1.5, v: 120 },
  engine_part: { r: 'uncommon', w: 5, v: 60 }, car_battery: { r: 'uncommon', w: 8, v: 45 }, tire: { w: 6, v: 25 }, fuel_can: { w: 4, v: 12 }, key_sedan: { r: 'rare', w: 0.05 }, key_truck: { r: 'rare', w: 0.05 },
  flashlight: { r: 'rare', w: 0.6, v: 40 }, torch: { w: 0.6 }, watering_can: { w: 1.2 }, shears: { r: 'uncommon', w: 0.4 },
  advanced_fertilizer: { r: 'rare' }, organic_fertilizer: { r: 'uncommon' }, crate_cow: { r: 'rare', w: 25 }, crate_goat: { r: 'uncommon', w: 15 }, crate_sheep: { r: 'uncommon', w: 15 }, crate_chicken: { w: 4 },
  hunters_stew: { r: 'uncommon' }, pumpkin_pie: { r: 'rare' }, fried_rice: { r: 'uncommon' }, pumpkin_soup: { r: 'uncommon' }, omelette: { r: 'uncommon' }, bread: { r: 'uncommon' },
  campfire_kit: { w: 4 }, storage_kit: { w: 5 }, workbench_kit: { w: 8 }, shelter_frame: { w: 10 }, collector_kit: { w: 4 },
  crop_waste: { c: 'farm' }, manure: { c: 'farm' }, flour: { c: 'food' },
};
const CAT_DEFAULTS = { resource: [0.3, 1], tool: [1.5, 10], food: [0.3, 3], water: [0.6, 3], seed: [0.02, 2], farm: [0.4, 3], building: [0.5, 2], material: [0.2, 2], equipment: [1.2, 20], clothing: [0.8, 15], storage: [0.3, 2], vehicle: [3, 15], collectible: [0.1, 10], quest: [0, 0] };
// derive the Part 8 category from an item's type (and explicit overrides)
function itemCategory(id, d) {
  if (ITEM_META[id] && ITEM_META[id].c) return ITEM_META[id].c;
  const t = d.type;
  if (d.category === 'quest' || t === 'quest') return 'quest';
  if (t === 'tool' || t === 'repair') return 'tool';
  if (t === 'seed') return 'seed';
  if (t === 'drink') return 'water';
  if (t === 'clothing') return 'clothing';
  if (t === 'equipment' || t === 'accessory') return 'equipment';
  if (t === 'part' || t === 'key') return 'vehicle';
  if (t === 'treasure' || t === 'blueprint') return 'collectible';
  if (t === 'container' || t === 'upgrade' || (t === 'building' && d.props && d.props.places === 'storage')) return 'storage';
  if (t === 'building') return 'building';
  if (t === 'material') return 'building';
  if (t === 'food' || t === 'medical' || t === 'ingredient') return 'food';
  if (t === 'crop' || t === 'fertilizer' || t === 'feed' || t === 'animal' || d.category === 'farm') return 'farm';
  return d.category === 'material' ? 'material' : 'resource';
}

function defineItems(defs) {
  const out = {};
  for (const id in defs) {
    const d = defs[id];
    const props = d.props || {};
    const M = ITEM_META[id] || {};
    const category = itemCategory(id, d);
    const rarity = d.rarity || M.r || 'common';
    const R = RARITIES.find((x) => x.id === rarity);
    const [w, v] = CAT_DEFAULTS[category];
    // id, name, category, rarity, weight, value, stack, type, model, desc + properties (also mirrored top-level for convenience)
    out[id] = Object.freeze({ id, name: d.name, category, rarity, weight: M.w ?? d.weight ?? w, value: M.v ?? d.value ?? Math.round(v * R.value), type: d.type, stack: d.stack, model: d.model, desc: d.desc, props, ...props });
  }
  return out; // entries are frozen; the map stays open so admin content (Part 10) can add or replace records
}

const ITEMS = defineItems({
  // ---- tools (stack 1, durability) ----
  stone_hammer: { name: 'Stone Hammer', category: 'tool', type: 'tool', stack: 1, model: 'stoneHammer', desc: 'Construction tool. Required to build. Can also gather wood, stone and scrap slowly.',
    props: { toolType: 'hammer', durability: 150, gather: { wood: 1, stone: 1, scrap: 1 }, build: true } },
  stone_axe: { name: 'Stone Axe', category: 'tool', type: 'tool', stack: 1, model: 'stoneAxe', desc: 'Gathering tool. Chops trees twice as fast as a hammer.',
    props: { toolType: 'axe', durability: 90, gather: { wood: 2, stone: 1, scrap: 1 } } },
  pickaxe: { name: 'Stone Pickaxe', category: 'tool', type: 'tool', stack: 1, model: 'pickaxe', desc: 'Gathering tool. Breaks rock and scrap efficiently, with a good chance of flint.',
    props: { toolType: 'pickaxe', durability: 90, gather: { wood: 1, stone: 2, scrap: 2 } } },
  stone_knife: { name: 'Stone Knife', category: 'tool', type: 'tool', stack: 1, model: 'stoneKnife', desc: 'Gathering tool. Harvests extra fiber and berries from plants.',
    props: { toolType: 'knife', durability: 70, gather: {}, plantBonus: 2 } },
  torch: { name: 'Torch', category: 'tool', type: 'tool', stack: 1, model: 'torch', desc: 'Lights the area around you while equipped. Burns down over time.',
    props: { toolType: 'torch', durability: 240, light: true, burns: true } },
  // ---- raw resources ----
  wood: { name: 'Wood', category: 'resource', type: 'resource', stack: 50, model: 'log', desc: 'Raw logs from trees. Saw into planks or burn as fuel.' },
  stone: { name: 'Stone', category: 'resource', type: 'resource', stack: 50, model: 'stoneItem', desc: 'Gathered from rocks. Used for tools, fire pits and workbenches.' },
  flint: { name: 'Flint', category: 'resource', type: 'resource', stack: 30, model: 'flint', desc: 'Sharp stone found while mining. Needed for better tools.' },
  scrap: { name: 'Scrap Metal', category: 'resource', type: 'resource', stack: 40, model: 'scrapItem', desc: 'Rusty metal salvaged from wrecks.' },
  branch: { name: 'Branch', category: 'resource', type: 'resource', stack: 40, model: 'stick', desc: 'Light wood for torches and tool handles.' },
  fiber: { name: 'Palm Fiber', category: 'resource', type: 'resource', stack: 50, model: 'fiber', desc: 'Plant material from agave and palms. Twist it into rope.' },
  // ---- processed materials ----
  planks: { name: 'Wooden Planks', category: 'material', type: 'material', stack: 50, model: 'planks', desc: 'Sawn boards. The main material for floors, walls and furniture.' },
  rope: { name: 'Rope', category: 'material', type: 'material', stack: 30, model: 'rope', desc: 'Binds building parts together.' },
  stone_bricks: { name: 'Stone Bricks', category: 'material', type: 'material', stack: 50, model: 'bricks', desc: 'Cut at a workbench. Used for advanced (level 3) construction.' },
  metal_plate: { name: 'Metal Plate', category: 'material', type: 'material', stack: 30, model: 'metalPlate', desc: 'Hammered scrap. Reinforces level 3 structures.' },
  nails: { name: 'Scrap Nails', category: 'material', type: 'material', stack: 60, model: 'nails', desc: 'Hammered from scrap metal at a workbench. Needed for doors.' },
  // ---- food & drink ----
  coconut: { name: 'Coconut', category: 'food', type: 'food', stack: 10, model: 'coconutItem', desc: 'Sweet flesh and water. Restores hunger and some thirst.', props: { eat: { hunger: 20, thirst: 12 } } },
  berries: { name: 'Wild Berries', category: 'food', type: 'food', stack: 20, model: 'berries', desc: 'A quick snack.', props: { eat: { hunger: 9, thirst: 4 } } },
  crab_raw: { name: 'Raw Crab', category: 'food', type: 'food', stack: 10, model: 'crab', desc: 'Cook it at a campfire. Eating it raw makes you sick.', props: { eat: { hunger: 8, health: -8 } } },
  crab_cooked: { name: 'Cooked Crab', category: 'food', type: 'food', stack: 10, model: 'cookedCrab', desc: 'A hearty meal that also heals a little.', props: { eat: { hunger: 38, health: 6 } } },
  bottle_sea: { name: 'Seawater', category: 'food', type: 'drink', stack: 5, model: 'bottleSea', desc: 'Salty. Boil it at a campfire before drinking.', props: { drink: { thirst: -5, health: -4 }, returns: 'bottle_empty' } },
  bottle_clean: { name: 'Clean Water', category: 'food', type: 'drink', stack: 5, model: 'bottleClean', desc: 'Safe drinking water. Restores thirst.', props: { drink: { thirst: 40 }, returns: 'bottle_empty' } },
  // ---- equipment ----
  // backpacks (Part 8 tiers): extra slots and carry capacity. fiber_backpack keeps its id from older saves.
  basic_backpack: { name: 'Basic Backpack', category: 'equipment', type: 'equipment', stack: 1, model: 'packBasic', desc: 'A simple fiber sling bag: +3 slots, +15 kg carry capacity.', props: { slot: 'back', bagSlots: 3, carry: 15, tier: 1 } },
  fiber_backpack: { name: 'Small Backpack', category: 'equipment', type: 'equipment', stack: 1, model: 'backpackItem', desc: 'Woven pack with a frame: +6 slots, +25 kg carry capacity.', props: { slot: 'back', bagSlots: 6, carry: 25, tier: 2 } },
  medium_backpack: { name: 'Medium Backpack', category: 'equipment', type: 'equipment', stack: 1, rarity: 'uncommon', model: 'packMedium', desc: 'Hide pack with side pouches: +10 slots, +40 kg carry capacity.', props: { slot: 'back', bagSlots: 10, carry: 40, tier: 3 } },
  large_backpack: { name: 'Large Backpack', category: 'equipment', type: 'equipment', stack: 1, rarity: 'rare', model: 'packLarge', desc: 'Expedition pack: +14 slots, +60 kg carry capacity.', props: { slot: 'back', bagSlots: 14, carry: 60, tier: 4 } },
  advanced_backpack: { name: 'Advanced Backpack', category: 'equipment', type: 'equipment', stack: 1, rarity: 'epic', model: 'packAdvanced', desc: 'Metal-framed pack with load lifters: +20 slots, +90 kg carry capacity.', props: { slot: 'back', bagSlots: 20, carry: 90, tier: 5 } },
  // ---- building items (placed with the Build menu) ----
  campfire_kit: { name: 'Campfire Kit', category: 'building', type: 'building', stack: 5, model: 'campfire', desc: 'Stones and logs ready to arrange. Place it from the Build menu (B).', props: { places: 'campfire' } },
  storage_kit: { name: 'Storage Box', category: 'building', type: 'building', stack: 5, model: 'storageBox', desc: 'A 20-slot storage box. Place it from the Build menu (B).', props: { places: 'storage' } },
  workbench_kit: { name: 'Workbench', category: 'building', type: 'building', stack: 2, model: 'workbench', desc: 'Crafting station for advanced recipes. Place it from the Build menu (B).', props: { places: 'workbench' } },
  shelter_frame: { name: 'Shelter Components', category: 'building', type: 'building', stack: 2, model: 'shelter', desc: 'Frame, beams and thatch for a lean-to shelter. Place it from the Build menu (B).', props: { places: 'shelter' } },
  collector_kit: { name: 'Rain Collector', category: 'building', type: 'building', stack: 3, model: 'collector', desc: 'Collects fresh water over time. Place it from the Build menu (B).', props: { places: 'collector' } },
  // ---- misc ----
  bottle_empty: { name: 'Empty Bottle', category: 'misc', type: 'container', stack: 5, model: 'bottle', desc: 'Fill it at a spring, a rain collector or the sea shore.' },
  bandage: { name: 'Bandage', category: 'misc', type: 'medical', stack: 10, model: 'bandage', desc: 'Restores 25 health.', props: { heal: 25 } },
  shell: { name: 'Sea Shell', category: 'misc', type: 'treasure', stack: 30, model: 'shell', desc: 'Traders pay 5 coins each in the lobby.' },
  gold: { name: 'Old Gold Coins', category: 'misc', type: 'treasure', stack: 99, model: 'goldCoin', desc: 'Ruin treasure. Worth 50 coins each in the lobby.' },
  map_piece: { name: 'Torn Map', category: 'misc', type: 'treasure', stack: 5, model: 'map', desc: 'Marks hidden places on your compass while you carry it.' },
  // ---- Part 5: vehicle parts ----
  engine_part: { name: 'Engine Parts', category: 'misc', type: 'part', stack: 5, model: 'enginePart', desc: 'Pistons, gaskets and belts. Needed to rebuild a vehicle or boat engine.' },
  car_battery: { name: 'Car Battery', category: 'misc', type: 'part', stack: 2, model: 'carBattery', desc: 'A 12 V battery. Vehicles need a charged battery to start.' },
  tire: { name: 'Tire', category: 'misc', type: 'part', stack: 4, model: 'tire', desc: 'A usable tire. Land vehicles need all their wheels.' },
  fuel_can: { name: 'Fuel Can', category: 'misc', type: 'part', stack: 4, model: 'fuelCan', desc: 'Holds 20 L of fuel. Use it at a vehicle to refuel.' },
  key_sedan: { name: 'Sedan Keys', category: 'misc', type: 'key', stack: 1, model: 'keyItem', desc: 'Keys on a faded keyring. They unlock an abandoned sedan.' },
  key_truck: { name: 'Truck Keys', category: 'misc', type: 'key', stack: 1, model: 'keyItem', desc: 'Heavy keys stamped "SUPPLY". They unlock a supply truck.' },
  // ---- Part 5: island resources ----
  wild_herbs: { name: 'Wild Herbs', category: 'food', type: 'food', stack: 20, model: 'herbItem', desc: 'Jungle herbs. Chew them to heal a little, or make bandages.', props: { eat: { hunger: 3, health: 10 } } },
  iron_ore: { name: 'Iron Ore', category: 'resource', type: 'resource', stack: 30, model: 'oreItem', desc: 'Mountain ore. Smelts into metal plates at a workbench.' },
  ancient_relic: { name: 'Ancient Relic', category: 'misc', type: 'treasure', stack: 10, model: 'relicItem', desc: 'A carved figure from the Forgotten Island. Traders pay well for it.' },
  ice_chunk: { name: 'Ice Chunk', category: 'resource', type: 'resource', stack: 20, model: 'iceItem', desc: 'Snow Island ice. Melt it at a campfire for clean water.' },
  sulfur: { name: 'Sulfur', category: 'resource', type: 'resource', stack: 30, model: 'sulfurItem', desc: 'Yellow volcanic crystals. Burns hot — useful for fuel.' },
  // ---- Part 6: wildlife & survival ----
  raw_meat: { name: 'Raw Meat', category: 'food', type: 'food', stack: 10, model: 'meatRaw', desc: 'From hunting. Cook it at a campfire — raw meat makes you sick.', props: { eat: { hunger: 10, health: -10 } } },
  cooked_meat: { name: 'Cooked Meat', category: 'food', type: 'food', stack: 10, model: 'meatCooked', desc: 'A filling meal. Restores hunger and a little health.', props: { eat: { hunger: 45, health: 8 } } },
  animal_hide: { name: 'Animal Hide', category: 'resource', type: 'resource', stack: 20, model: 'hideItem', desc: 'Tough hide. Traders buy it; also used for warm bedding.' },
  herbal_tea: { name: 'Herbal Tea', category: 'food', type: 'drink', stack: 5, model: 'teaItem', desc: 'Hot herbal tea. Restores thirst and keeps you warm for a few hours.', props: { drink: { thirst: 30 }, warm: 4, returns: 'bottle_empty' } },
  flashlight: { name: 'Flashlight', category: 'tool', type: 'tool', stack: 1, model: 'flashlightItem', desc: 'Bright beam that lights the way ahead at night and keeps predators wary. Battery drains while equipped.',
    props: { toolType: 'light', durability: 600, light: true, beam: true, gather: { wood: 0, stone: 0, scrap: 0 } } },
  // ---- Part 7: farming ----
  hoe: { name: 'Garden Hoe', category: 'tool', type: 'tool', stack: 1, model: 'hoeItem', desc: 'Prepares soil for planting. Equip it and use a farm plot.', props: { toolType: 'hoe', durability: 120 } },
  watering_can: { name: 'Watering Can', category: 'tool', type: 'tool', stack: 1, model: 'canItem', desc: 'Holds 12 water. Fill it at a spring, rain collector or water barrel; equip it to water plots.', props: { toolType: 'can', durability: 12, liquid: true } },
  shears: { name: 'Shears', category: 'tool', type: 'tool', stack: 1, model: 'shearsItem', desc: 'Shear wool from happy sheep.', props: { toolType: 'shears', durability: 80 } },
  seed_wheat: { name: 'Wheat Seeds', category: 'farm', type: 'seed', stack: 40, model: 'seedWheat', desc: 'Plant in tilled soil. Grows in ~36 h. Hardy, mild water.', props: { crop: 'wheat' } },
  seed_carrot: { name: 'Carrot Seeds', category: 'farm', type: 'seed', stack: 40, model: 'seedCarrot', desc: 'Plant in tilled soil. Grows in ~30 h. Likes cool weather.', props: { crop: 'carrot' } },
  seed_potato: { name: 'Seed Potatoes', category: 'farm', type: 'seed', stack: 40, model: 'seedPotato', desc: 'Plant in tilled soil. Grows in ~40 h. High yield.', props: { crop: 'potato' } },
  seed_berry: { name: 'Berry Cuttings', category: 'farm', type: 'seed', stack: 40, model: 'seedBerry', desc: 'Grows into a berry bush that can be harvested again and again.', props: { crop: 'berry' } },
  seed_cabbage: { name: 'Cabbage Seeds', category: 'farm', type: 'seed', stack: 40, model: 'seedCabbage', desc: 'Grows in ~42 h. Thirsty, dislikes heat.', props: { crop: 'cabbage' } },
  seed_tomato: { name: 'Tomato Seeds', category: 'farm', type: 'seed', stack: 40, model: 'seedTomato', desc: 'Grows in ~44 h and keeps fruiting after harvest. Needs warmth.', props: { crop: 'tomato' } },
  seed_corn: { name: 'Corn Seeds', category: 'farm', type: 'seed', stack: 40, model: 'seedCorn', desc: 'Grows in ~48 h. Needs warmth.', props: { crop: 'corn' } },
  seed_rice: { name: 'Rice Seeds', category: 'farm', type: 'seed', stack: 40, model: 'seedRice', desc: 'Grows in ~50 h — only in flooded soil (keep moisture above 50 %).', props: { crop: 'rice' } },
  seed_pumpkin: { name: 'Pumpkin Seeds', category: 'farm', type: 'seed', stack: 40, model: 'seedPumpkin', desc: 'Grows in ~64 h. Big harvest, many seeds.', props: { crop: 'pumpkin' } },
  seed_watermelon: { name: 'Watermelon Seeds', category: 'farm', type: 'seed', stack: 40, model: 'seedWatermelon', desc: 'Grows in ~60 h. Loves heat and water.', props: { crop: 'watermelon' } },
  wheat: { name: 'Wheat', category: 'farm', type: 'crop', stack: 40, model: 'wheatItem', desc: 'Grain. Grind into flour, cook porridge or feed animals.' },
  rice: { name: 'Rice', category: 'farm', type: 'crop', stack: 40, model: 'riceItem', desc: 'Grain. Cook it in a pot.' },
  carrot: { name: 'Carrot', category: 'food', type: 'food', stack: 30, model: 'carrotItem', desc: 'Crunchy vegetable.', props: { eat: { hunger: 8, thirst: 2 } } },
  potato: { name: 'Potato', category: 'food', type: 'food', stack: 30, model: 'potatoItem', desc: 'Better baked than raw.', props: { eat: { hunger: 5, health: -1 } } },
  tomato: { name: 'Tomato', category: 'food', type: 'food', stack: 30, model: 'tomatoItem', desc: 'Juicy fruit.', props: { eat: { hunger: 6, thirst: 6 } } },
  cabbage: { name: 'Cabbage', category: 'food', type: 'food', stack: 20, model: 'cabbageItem', desc: 'Leafy vegetable.', props: { eat: { hunger: 10, thirst: 3 } } },
  corn: { name: 'Corn', category: 'food', type: 'food', stack: 30, model: 'cornItem', desc: 'Sweet corn. Grill it, or grind it for meal and feed.', props: { eat: { hunger: 6 } } },
  pumpkin: { name: 'Pumpkin', category: 'food', type: 'food', stack: 10, model: 'pumpkinItem', desc: 'A big squash for soups and pies.', props: { eat: { hunger: 12 } } },
  watermelon: { name: 'Watermelon', category: 'food', type: 'food', stack: 10, model: 'watermelonItem', desc: 'Mostly water — great on hot days.', props: { eat: { hunger: 10, thirst: 28 } } },
  crop_waste: { name: 'Crop Waste', category: 'farm', type: 'resource', stack: 50, model: 'cropWasteItem', desc: 'Stalks and leaves. Compost it or mix it into animal feed.' },
  manure: { name: 'Manure', category: 'farm', type: 'resource', stack: 50, model: 'manureItem', desc: 'Collected when you clean an animal pen. Turns compost into organic fertilizer.' },
  compost: { name: 'Basic Compost', category: 'farm', type: 'fertilizer', stack: 30, model: 'compostItem', desc: 'Fertilizer: +15 % growth for ~30 h and improves soil.', props: { fert: 'compost' } },
  organic_fertilizer: { name: 'Organic Fertilizer', category: 'farm', type: 'fertilizer', stack: 30, model: 'organicItem', desc: 'Fertilizer: +30 % growth for ~40 h, better soil and crop quality.', props: { fert: 'organic' } },
  advanced_fertilizer: { name: 'Advanced Fertilizer', category: 'farm', type: 'fertilizer', stack: 30, model: 'advancedItem', desc: 'Fertilizer: +50 % growth for ~48 h, rich soil and top quality.', props: { fert: 'advanced' } },
  egg: { name: 'Egg', category: 'food', type: 'food', stack: 20, model: 'eggItem', desc: 'Fresh from your chickens. Better cooked.', props: { eat: { hunger: 5, health: -1 } } },
  milk: { name: 'Milk', category: 'food', type: 'drink', stack: 5, model: 'milkItem', desc: 'Fresh milk in a bottle.', props: { drink: { thirst: 22, hunger: 8 }, returns: 'bottle_empty' } },
  wool: { name: 'Wool', category: 'farm', type: 'resource', stack: 30, model: 'woolItem', desc: 'Sheared from sheep. Traders pay well; weave it into bedding.' },
  animal_feed: { name: 'Animal Feed', category: 'farm', type: 'feed', stack: 40, model: 'feedItem', desc: 'Nutritious feed. One sack fills a feeder by 30.' },
  flour: { name: 'Flour', category: 'food', type: 'ingredient', stack: 30, model: 'flourItem', desc: 'Ground wheat for bread and pies.' },
  raw_fish: { name: 'Raw Fish', category: 'food', type: 'food', stack: 10, model: 'fishRawItem', desc: 'Cook it first.', props: { eat: { hunger: 6, health: -6 } } },
  crate_chicken: { name: 'Chicken (crate)', category: 'farm', type: 'animal', stack: 4, model: 'crateAnimal', desc: 'Release it into an animal pen.', props: { animal: 'chicken' } },
  crate_goat: { name: 'Goat (crate)', category: 'farm', type: 'animal', stack: 2, model: 'crateAnimal', desc: 'Release it into an animal pen.', props: { animal: 'goat' } },
  crate_sheep: { name: 'Sheep (crate)', category: 'farm', type: 'animal', stack: 2, model: 'crateAnimal', desc: 'Release it into an animal pen.', props: { animal: 'sheep' } },
  crate_cow: { name: 'Cow (crate)', category: 'farm', type: 'animal', stack: 1, model: 'crateAnimal', desc: 'Release it into an animal pen.', props: { animal: 'cow' } },
  // meals: eat = instant effects; buff = faster stamina recovery for some hours
  cooked_fish: { name: 'Cooked Fish', category: 'food', type: 'food', stack: 10, model: 'fishCookedItem', desc: 'Simple and filling.', props: { eat: { hunger: 30, health: 4 } } },
  baked_potato: { name: 'Baked Potato', category: 'food', type: 'food', stack: 10, model: 'bakedPotatoItem', desc: 'Warm and filling.', props: { eat: { hunger: 22, stamina: 10 } } },
  grilled_corn: { name: 'Grilled Corn', category: 'food', type: 'food', stack: 10, model: 'grilledCornItem', desc: 'Smoky and sweet.', props: { eat: { hunger: 18, stamina: 12 } } },
  grilled_veg: { name: 'Grilled Vegetables', category: 'food', type: 'food', stack: 10, model: 'grilledVegItem', desc: 'Faster stamina recovery for 2 h.', props: { eat: { hunger: 28, health: 4, stamina: 15 }, buff: { stamina: 1.25, hours: 2 } } },
  survival_meal: { name: 'Survival Meal', category: 'food', type: 'food', stack: 10, model: 'survivalMealItem', desc: 'Basic but reliable.', props: { eat: { hunger: 26, thirst: 8 } } },
  veg_soup: { name: 'Vegetable Soup', category: 'food', type: 'food', stack: 10, model: 'soupVegItem', desc: 'Hearty soup. Faster stamina recovery for 3 h.', props: { eat: { hunger: 32, thirst: 15, health: 6, stamina: 20 }, buff: { stamina: 1.3, hours: 3 } } },
  berry_meal: { name: 'Berry Porridge', category: 'food', type: 'food', stack: 10, model: 'berryMealItem', desc: 'Sweet energy boost.', props: { eat: { hunger: 26, thirst: 6, stamina: 25 } } },
  corn_meal: { name: 'Corn Meal', category: 'food', type: 'food', stack: 10, model: 'cornMealItem', desc: 'Creamy corn porridge. Faster stamina recovery for 3 h.', props: { eat: { hunger: 32, thirst: 6, stamina: 20 }, buff: { stamina: 1.3, hours: 3 } } },
  boiled_eggs: { name: 'Boiled Eggs', category: 'food', type: 'food', stack: 10, model: 'boiledEggItem', desc: 'Protein snack.', props: { eat: { hunger: 18, health: 5, stamina: 8 } } },
  rice_bowl: { name: 'Rice Bowl', category: 'food', type: 'food', stack: 10, model: 'riceBowlItem', desc: 'Filling staple.', props: { eat: { hunger: 30, thirst: 5, stamina: 12 } } },
  pumpkin_soup: { name: 'Pumpkin Soup', category: 'food', type: 'food', stack: 10, model: 'soupPumpkinItem', desc: 'Velvety soup. Faster stamina recovery for 4 h.', props: { eat: { hunger: 34, thirst: 14, health: 8, stamina: 20 }, buff: { stamina: 1.35, hours: 4 } } },
  garden_salad: { name: 'Garden Salad', category: 'food', type: 'food', stack: 10, model: 'saladItem', desc: 'Fresh and light.', props: { eat: { hunger: 18, thirst: 10, health: 4, stamina: 10 } } },
  fruit_salad: { name: 'Fruit Salad', category: 'food', type: 'food', stack: 10, model: 'fruitSaladItem', desc: 'Refreshing — very hydrating.', props: { eat: { hunger: 14, thirst: 26, stamina: 15 } } },
  bread: { name: 'Bread', category: 'food', type: 'food', stack: 10, model: 'breadItem', desc: 'Freshly baked. Faster stamina recovery for 4 h.', props: { eat: { hunger: 28, stamina: 10 }, buff: { stamina: 1.25, hours: 4 } } },
  omelette: { name: 'Garden Omelette', category: 'food', type: 'food', stack: 10, model: 'omeletteItem', desc: 'Rich breakfast.', props: { eat: { hunger: 32, health: 8, stamina: 22 } } },
  hunters_stew: { name: 'Hunter\'s Stew', category: 'food', type: 'food', stack: 10, model: 'stewItem', desc: 'The best survival meal. Faster stamina recovery for 5 h.', props: { eat: { hunger: 50, thirst: 8, health: 12, stamina: 30 }, buff: { stamina: 1.4, hours: 5 } } },
  fried_rice: { name: 'Fried Rice', category: 'food', type: 'food', stack: 10, model: 'friedRiceItem', desc: 'Quick, tasty, filling.', props: { eat: { hunger: 40, stamina: 25 } } },
  pumpkin_pie: { name: 'Pumpkin Pie', category: 'food', type: 'food', stack: 10, model: 'pieItem', desc: 'A feast. Faster stamina recovery for 6 h.', props: { eat: { hunger: 44, health: 10, stamina: 30 }, buff: { stamina: 1.4, hours: 6 } } },
  burnt_food: { name: 'Burnt Food', category: 'food', type: 'food', stack: 10, model: 'burntItem', desc: 'Charred. Edible — barely. Compost it instead.', props: { eat: { hunger: 4, health: -3 } } },
  // ---- Part 8: clothing (slot, stats, look) — stats: armor (damage taken −%), cold/heat (°C protection), wet (rain soak −%),
  //      speed (+%), stamina (sprint drain −%), gather (bonus yield chance), wear (tool wear −%), luck (rarer loot), carry (kg), attack (+dmg)
  straw_hat: { name: 'Straw Hat', category: 'clothing', type: 'clothing', stack: 1, model: 'hatStraw', desc: 'Woven palm hat. Shades you from the sun.', props: { slot: 'head', durability: 120, stats: { heat: 4 }, look: { hat: 'straw' } } },
  wool_cap: { name: 'Wool Cap', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'hatWool', desc: 'Knitted from sheep wool. Keeps your head warm.', props: { slot: 'head', durability: 160, stats: { cold: 5 }, look: { hat: 'beanie', col: 0x9a3a32 } } },
  miner_helmet: { name: 'Miner Helmet', category: 'clothing', type: 'clothing', stack: 1, rarity: 'rare', model: 'hatHelmet', desc: 'Hard hat with a lamp that lights up at night (keeps predators wary).', props: { slot: 'head', durability: 260, stats: { armor: 0.08 }, light: true, look: { hat: 'helmet' } } },
  palm_tunic: { name: 'Palm Tunic', category: 'clothing', type: 'clothing', stack: 1, model: 'shirtTunic', desc: 'Light fiber shirt. A little protection, keeps you cool.', props: { slot: 'body', durability: 120, stats: { armor: 0.03, heat: 2 }, look: { shirt: 0xb8a66a } } },
  leather_vest: { name: 'Leather Vest', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'shirtVest', desc: 'Tough hide vest. Reduces damage from attacks.', props: { slot: 'body', durability: 220, stats: { armor: 0.1 }, look: { body: 'vest', bodyCol: 0x6a4428, bodyTrim: 0x3a2414 } } },
  wool_sweater: { name: 'Wool Sweater', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'shirtSweater', desc: 'Thick and warm — for snow and mountain nights.', props: { slot: 'body', durability: 180, stats: { cold: 7 }, look: { body: 'sweater', bodyCol: 0x9a8a78, bodyTrim: 0x6a5a4a } } },
  rain_poncho: { name: 'Rain Poncho', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'shirtPoncho', desc: 'Waxed cape. You get soaked far more slowly in rain and snow.', props: { slot: 'body', durability: 160, stats: { wet: 0.65 }, look: { body: 'poncho', bodyCol: 0xe0b020, bodyTrim: 0xb08010 } } },
  scrap_armor: { name: 'Scrap Armor', category: 'clothing', type: 'clothing', stack: 1, rarity: 'rare', model: 'shirtArmor', desc: 'Hammered metal plates over hide. Heavy but very protective.', props: { slot: 'body', durability: 400, stats: { armor: 0.2, speed: -0.05 }, look: { body: 'armor', bodyCol: 0x7a7f85, bodyTrim: 0x4a4f55 } } },
  work_gloves: { name: 'Work Gloves', category: 'clothing', type: 'clothing', stack: 1, model: 'glovesWork', desc: 'Protect your hands: more bonus finds while gathering and less tool wear.', props: { slot: 'hands', durability: 150, stats: { gather: 0.15, wear: 0.2 }, look: { gloves: 0xb08850 } } },
  leather_gloves: { name: 'Leather Gloves', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'glovesLeather', desc: 'Hide gloves: better gathering, less tool wear, a little warmth.', props: { slot: 'hands', durability: 220, stats: { gather: 0.2, wear: 0.25, cold: 2, armor: 0.03 }, look: { gloves: 0x5a3a20 } } },
  cargo_pants: { name: 'Cargo Pants', category: 'clothing', type: 'clothing', stack: 1, model: 'pantsCargo', desc: 'Lots of pockets: +8 kg carry capacity.', props: { slot: 'legs', durability: 160, stats: { carry: 8 }, look: { legs: 'cargo', pants: 0x6b6a45 } } },
  leather_pants: { name: 'Leather Pants', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'pantsLeather', desc: 'Hide trousers. Reduce damage taken.', props: { slot: 'legs', durability: 220, stats: { armor: 0.06 }, look: { pants: 0x4a3020 } } },
  wool_trousers: { name: 'Wool Trousers', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'pantsWool', desc: 'Warm trousers for cold islands.', props: { slot: 'legs', durability: 180, stats: { cold: 4 }, look: { pants: 0x5a5a6a } } },
  sandals: { name: 'Sandals', category: 'clothing', type: 'clothing', stack: 1, model: 'shoesSandals', desc: 'Light footwear: walk and run a little faster.', props: { slot: 'feet', durability: 140, stats: { speed: 0.03 }, look: { feet: 'sandals', shoes: 0x8a6a40 } } },
  hiking_boots: { name: 'Hiking Boots', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'shoesBoots', desc: 'Sturdy boots: faster and sprinting uses less stamina.', props: { slot: 'feet', durability: 240, stats: { speed: 0.06, stamina: 0.15, climb: 1 }, look: { feet: 'boots', shoes: 0x4a3a2a } } },
  snow_boots: { name: 'Snow Boots', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'shoesSnow', desc: 'Fur-lined boots for snow and ice.', props: { slot: 'feet', durability: 220, stats: { cold: 4, speed: 0.02, grip: 1 }, look: { feet: 'snow', shoes: 0xe2dcd0 } } },
  // ---- Part 23/24: more crops, animal products, preserved food, spoilage ----
  seed_banana: { name: 'Banana Sapling', category: 'farm', type: 'seed', stack: 20, model: 'seedBanana', desc: 'A banana plant: ~70 h to its first bunch, then fruits again. Tropical — needs warmth.', props: { crop: 'banana' } },
  seed_onion: { name: 'Onion Sets', category: 'farm', type: 'seed', stack: 40, model: 'seedOnion', desc: 'Grows in ~34 h. Hardy, keeps for weeks.', props: { crop: 'onion' } },
  seed_sugarcane: { name: 'Sugarcane Cuttings', category: 'farm', type: 'seed', stack: 30, model: 'seedSugarcane', desc: 'Grows in ~56 h. Thirsty and warm-loving. Press it into sugar.', props: { crop: 'sugarcane' } },
  banana: { name: 'Banana', category: 'food', type: 'food', stack: 20, model: 'bananaItem', desc: 'Sweet energy. Ripens fast, spoils fast.', props: { eat: { hunger: 12, stamina: 8 } } },
  onion: { name: 'Onion', category: 'food', type: 'ingredient', stack: 30, model: 'onionItem', desc: 'Flavour for soups and fried dishes. Keeps a long time.' },
  sugarcane: { name: 'Sugarcane', category: 'farm', type: 'crop', stack: 30, model: 'sugarcaneItem', desc: 'Press it into sugar at a preparation station or kitchen.' },
  sugar: { name: 'Sugar', category: 'food', type: 'ingredient', stack: 30, model: 'sugarItem', desc: 'Preserves fruit as jam. Never spoils.' },
  honey: { name: 'Honey', category: 'food', type: 'food', stack: 20, model: 'honeyItem', desc: 'From your beehives. A quick boost that never spoils.', props: { eat: { hunger: 6, stamina: 18, health: 2 } } },
  beeswax: { name: 'Beeswax', category: 'farm', type: 'resource', stack: 30, model: 'beeswaxItem', desc: 'From beehives. Traders buy it for candles and polish.' },
  cheese: { name: 'Cheese', category: 'food', type: 'food', stack: 10, model: 'cheeseItem', desc: 'Aged milk: very filling and keeps for weeks.', props: { eat: { hunger: 24, health: 4, stamina: 10 } } },
  berry_jam: { name: 'Berry Jam', category: 'food', type: 'food', stack: 10, model: 'jamItem', desc: 'Preserved berries — keeps for a month.', props: { eat: { hunger: 16, stamina: 15 } } },
  honey_bread: { name: 'Honey Bread', category: 'food', type: 'food', stack: 10, model: 'honeyBreadItem', desc: 'Sweet bread. Faster stamina recovery for 5 h.', props: { eat: { hunger: 32, stamina: 20 }, buff: { stamina: 1.4, hours: 5 } } },
  onion_soup: { name: 'Onion Soup', category: 'food', type: 'food', stack: 10, model: 'onionSoupItem', desc: 'Warming soup. Faster stamina recovery for 3 h.', props: { eat: { hunger: 30, thirst: 16, health: 5, stamina: 15 }, buff: { stamina: 1.3, hours: 3 } } },
  banana_smoothie: { name: 'Banana Smoothie', category: 'food', type: 'drink', stack: 5, model: 'smoothieItem', desc: 'Banana and milk: quenches thirst and refuels you.', props: { drink: { thirst: 26, hunger: 14 }, returns: 'bottle_empty' } },
  spoiled_food: { name: 'Spoiled Food', category: 'farm', type: 'resource', stack: 50, model: 'spoiledItem', desc: 'Rotten — not safe to eat. Compost it.' },
  crate_duck: { name: 'Duck (crate)', category: 'farm', type: 'animal', stack: 4, model: 'crateAnimal', desc: 'Release it into an animal pen. Ducks lay eggs and love a full trough.', props: { animal: 'duck' } },
  // ---- Part 22: vehicles, fuel and maintenance ----
  fuel_can_empty: { name: 'Empty Fuel Can', category: 'misc', type: 'part', stack: 4, model: 'fuelCanEmpty', desc: 'An empty 20 L can. Fill it at a fuel drum, siphon a vehicle into it, or refine bio-fuel into it at a campfire.' },
  paint_can: { name: 'Paint Can', category: 'misc', type: 'part', stack: 5, model: 'paintCan', desc: 'Enough paint for one vehicle paint job in any colour (vehicle menu → Customize).' },
  tire_patch: { name: 'Tire Patch Kit', category: 'misc', type: 'part', stack: 6, model: 'tirePatch', desc: 'Patches a worn or flat tire back to full condition (vehicle menu → Maintenance).' },
  bicycle: { name: 'Bicycle', category: 'misc', type: 'part', stack: 1, model: 'bicycleItem', desc: 'Folded bicycle. Use it to set it up beside you; pack it up again from its menu. No fuel — pedalling uses stamina.', props: { deploys: 'bicycle' } },
  canoe: { name: 'Wooden Canoe', category: 'misc', type: 'part', stack: 1, model: 'canoeItem', desc: 'A light canoe. Use it near the water to launch it; pack it up again from its menu. Paddling uses stamina.', props: { deploys: 'canoe' } },
  // ---- Part 21: fictional combat equipment (all crafted, all wear out; nothing is unlimited) ----
  training_club: { name: 'Training Club', category: 'tool', type: 'tool', stack: 1, model: 'trainingClub', desc: 'Padded hardwood club for fighting. Solid hits, no gathering use.', props: { toolType: 'club', durability: 140, gather: {} } },
  bamboo_staff: { name: 'Bamboo Staff', category: 'tool', type: 'tool', stack: 1, model: 'bambooStaff', desc: 'Long staff: the longest reach, quick thrusts, lighter hits.', props: { toolType: 'staff', durability: 120, gather: {} } },
  wooden_shield: { name: 'Wooden Shield', category: 'equipment', type: 'accessory', stack: 1, rarity: 'uncommon', model: 'woodenShield', desc: 'Strapped to your left arm (accessory slot): blocks stop more damage. Wears down as it takes hits.', props: { slot: 'accessory', durability: 160, stats: { block: 0.15 }, look: { shield: 0x8a5a30 } } },
  hand_wraps: { name: 'Hand Wraps', category: 'clothing', type: 'clothing', stack: 1, model: 'handWraps', desc: 'Cloth wraps for bare-handed fighting: harder punches.', props: { slot: 'hands', durability: 120, stats: { attack: 2 }, look: { gloves: 0xe8e2d2 } } },
  // ---- Part 20: weather clothing (balanced: each piece helps in one kind of weather, none is best at everything) ----
  rain_jacket: { name: 'Rain Jacket', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'jacketRain', desc: 'Waxed hooded jacket: keeps rain out and a little warmth in. Not as waterproof as a poncho.', props: { slot: 'body', durability: 200, stats: { wet: 0.45, cold: 2 }, look: { body: 'raincoat', bodyCol: 0x2f7a5a, bodyTrim: 0xe0c040 } } },
  rain_hat: { name: "Sou'wester Hat", category: 'clothing', type: 'clothing', stack: 1, model: 'hatRain', desc: 'Wide waxed rain hat. Water runs off the brim instead of down your neck.', props: { slot: 'head', durability: 140, stats: { wet: 0.12, heat: 1 }, look: { hat: 'souwester', col: 0xe0b020 } } },
  rain_boots: { name: 'Rain Boots', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'shoesRain', desc: 'Tall rubbery boots: you keep your pace through shallow water and mud, and stay a bit drier.', props: { slot: 'feet', durability: 200, stats: { wet: 0.08, wade: 1 }, look: { feet: 'rain', shoes: 0x2f5a2a } } },
  fur_parka: { name: 'Fur Parka', category: 'clothing', type: 'clothing', stack: 1, rarity: 'rare', model: 'jacketParka', desc: 'Heavy fur-lined parka for blizzards. Very warm, but bulky (slightly slower).', props: { slot: 'body', durability: 260, stats: { cold: 10, wet: 0.15, speed: -0.03 }, look: { body: 'parka', bodyCol: 0x8a4a2a, bodyTrim: 0x5a3018 } } },
  fur_hat: { name: 'Fur Hat', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'hatFur', desc: 'Warm fur hat with ear flaps.', props: { slot: 'head', durability: 180, stats: { cold: 6 }, look: { hat: 'furhat', col: 0x6a4a2a } } },
  wool_mittens: { name: 'Wool Mittens', category: 'clothing', type: 'clothing', stack: 1, model: 'glovesMitts', desc: 'Warm mittens. Cosy, but too clumsy for the gathering bonus of work gloves.', props: { slot: 'hands', durability: 140, stats: { cold: 3 }, look: { gloves: 0xc04a3a, hands: 'mitts' } } },
  survival_jacket: { name: 'Survival Jacket', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'jacketSurvival', desc: 'All-round field jacket: a little protection from bites, wind and showers.', props: { slot: 'body', durability: 240, stats: { armor: 0.05, cold: 3, wet: 0.2 }, look: { body: 'survival', bodyCol: 0x4a5a3a, bodyTrim: 0x2a2a2a } } },
  survival_trousers: { name: 'Survival Trousers', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'pantsSurvival', desc: 'Reinforced field trousers with pockets.', props: { slot: 'legs', durability: 220, stats: { armor: 0.03, carry: 4, cold: 1 }, look: { legs: 'survival', pants: 0x3a3a30 } } },
  // ---- Part 8: accessories (two accessory slots) ----
  shell_necklace: { name: 'Shell Necklace', category: 'equipment', type: 'accessory', stack: 1, model: 'neckShell', desc: 'Lucky charm of the beach: slightly better loot.', props: { slot: 'accessory', stats: { luck: 0.05 }, look: { neck: 0xf0e0c8 } } },
  shark_tooth: { name: 'Shark Tooth Pendant', category: 'equipment', type: 'accessory', stack: 1, rarity: 'uncommon', model: 'neckTooth', desc: 'Your strikes hit harder (+4 damage).', props: { slot: 'accessory', stats: { attack: 4 }, look: { neck: 0xf4f4ea } } },
  sun_goggles: { name: 'Sun Goggles', category: 'equipment', type: 'accessory', stack: 1, rarity: 'uncommon', model: 'goggles', desc: 'Tinted lenses: better heat tolerance in the glare.', props: { slot: 'accessory', stats: { heat: 3 }, look: { goggles: true } } },
  lucky_charm: { name: 'Lucky Charm', category: 'equipment', type: 'accessory', stack: 1, rarity: 'rare', model: 'charmLucky', desc: 'A carved four-leaf token. Noticeably better loot.', props: { slot: 'accessory', stats: { luck: 0.15 }, look: { neck: 0x5ac85a } } },
  golden_idol: { name: 'Golden Idol', category: 'equipment', type: 'accessory', stack: 1, rarity: 'epic', model: 'idolGold', desc: 'An ancient idol. Great luck and it somehow lightens your load (+10 kg).', props: { slot: 'accessory', stats: { luck: 0.25, carry: 10 }, look: { neck: 0xe8c040 } } },
  captains_compass: { name: "Captain's Compass", category: 'equipment', type: 'accessory', stack: 1, rarity: 'legendary', model: 'compassLegend', desc: 'The compass of the ship that brought you here. Faster, tireless and lucky.', props: { slot: 'accessory', stats: { speed: 0.08, stamina: 0.2, luck: 0.2 }, look: { neck: 0xffb02e } } },
  // ---- Part 8: improved tools (upgrades) ----
  iron_axe: { name: 'Iron Axe', category: 'tool', type: 'tool', stack: 1, rarity: 'uncommon', model: 'ironAxe', desc: 'Upgraded axe: chops 3 wood per swing and lasts much longer.', props: { toolType: 'axe', durability: 260, gather: { wood: 3, stone: 1, scrap: 1 }, tier: 2 } },
  iron_pickaxe: { name: 'Iron Pickaxe', category: 'tool', type: 'tool', stack: 1, rarity: 'uncommon', model: 'ironPickaxe', desc: 'Upgraded pickaxe: 3 stone or scrap per swing, more flint.', props: { toolType: 'pickaxe', durability: 260, gather: { wood: 1, stone: 3, scrap: 3 }, flint: 0.5, tier: 2 } },
  iron_hammer: { name: 'Iron Hammer', category: 'tool', type: 'tool', stack: 1, rarity: 'uncommon', model: 'ironHammer', desc: 'Builder\'s hammer: construction goes 60 % faster. Gathers better too.', props: { toolType: 'hammer', durability: 320, gather: { wood: 2, stone: 2, scrap: 2 }, build: true, buildSpeed: 1.6, tier: 2 } },
  machete: { name: 'Machete', category: 'tool', type: 'tool', stack: 1, rarity: 'uncommon', model: 'machete', desc: 'Upgraded knife: even more fiber and berries, and a strong weapon.', props: { toolType: 'knife', durability: 220, gather: {}, plantBonus: 3, tier: 2 } },
  iron_hoe: { name: 'Iron Hoe', category: 'tool', type: 'tool', stack: 1, rarity: 'uncommon', model: 'ironHoe', desc: 'Upgraded hoe: barely wears and lasts 300 uses.', props: { toolType: 'hoe', durability: 300, tier: 2 } },
  large_can: { name: 'Large Watering Can', category: 'tool', type: 'tool', stack: 1, rarity: 'uncommon', model: 'canLarge', desc: 'Holds 24 water — twice the old can.', props: { toolType: 'can', durability: 24, liquid: true, tier: 2 } },
  repair_kit: { name: 'Repair Kit', category: 'tool', type: 'repair', stack: 10, model: 'repairKit', desc: 'Restores 40 % condition of a tool, clothing or backpack. Select the item and press REPAIR.', props: { repair: 0.4 } },
  // ---- Part 8: upgrades, blueprints, storage ----
  storage_upgrade: { name: 'Storage Expansion Kit', category: 'storage', type: 'upgrade', stack: 5, rarity: 'uncommon', model: 'upgradeKit', desc: 'Fit it to a storage box, crate, pantry or shed: +10 slots (twice per container).', props: { storagePlus: 10 } },
  blueprint_pack: { name: 'Pack Blueprint', category: 'collectible', type: 'blueprint', stack: 1, rarity: 'rare', model: 'blueprintItem', desc: 'Plans for an Advanced Backpack. Study it to learn the recipe.', props: { learns: 'bp_pack' } },
  blueprint_armor: { name: 'Armor Blueprint', category: 'collectible', type: 'blueprint', stack: 1, rarity: 'rare', model: 'blueprintItem', desc: 'Plans for Scrap Armor and the Miner Helmet. Study it to learn the recipes.', props: { learns: 'bp_armor' } },
  // ---- Part 8: quest items (kept in the quest pouch; cannot be dropped, stored, traded or sold) ----
  mira_locket: { name: "Mira's Locket", category: 'quest', type: 'quest', stack: 1, model: 'locketItem', desc: 'A silver locket with a faded photo. Mira lost it on the beach.', props: { quest: 'q_locket', noDrop: true } },
  sealed_letter: { name: 'Sealed Letter', category: 'quest', type: 'quest', stack: 1, model: 'letterItem', desc: "Tom's letter for Rusty. Do not open it.", props: { quest: 'q_letter', noDrop: true } },
  // ---- Part 9: main-story items ----
  keeper_badge: { name: "Keeper's Badge", category: 'quest', type: 'quest', stack: 1, rarity: 'rare', model: 'badgeItem', desc: 'A brass lighthouse badge: HALDEN EXPEDITION — KEEPER. The back is engraved with beacon codes.', props: { quest: 'ms_10', noDrop: true } },
  tide_shard: { name: 'Tidestone Shard', category: 'quest', type: 'quest', stack: 3, rarity: 'epic', model: 'shardItem', desc: 'A splinter of glowing blue crystal. It hums the note you heard on your first night.', props: { quest: 'ms_23', noDrop: true } },
  beacon_core: { name: 'Beacon Core', category: 'quest', type: 'quest', stack: 1, rarity: 'legendary', model: 'coreItem', desc: 'Rusty\'s cage of metal and wire holding the three shards. Use it in the Caldera Vault on the Dangerous Island.', props: { quest: 'ms_25', noDrop: true, useAt: 'x_secret@danger', setsFlag: 'tidestone_mended' } },
  old_logbook: { name: 'Old Logbook', category: 'quest', type: 'quest', stack: 3, model: 'logbookItem', desc: 'Water-stained pages of the ship\'s log. Koa wants all three.', props: { quest: 'q_logbook', noDrop: true } },
});

/* ---------------------------------------------------------
   RECIPE DATABASE. station: null (hand) | 'campfire' | 'workbench'
   unlock: progression milestone id (see MILESTONES) or null
   --------------------------------------------------------- */
const RECIPES = [
  { id: 'planks', out: 'planks', qty: 2, cost: { wood: 1 }, time: 1, cat: 'Materials' },
  { id: 'rope', out: 'rope', qty: 1, cost: { fiber: 3 }, time: 1, cat: 'Materials' },
  { id: 'torch', out: 'torch', qty: 1, cost: { branch: 2, fiber: 1 }, time: 1, cat: 'Tools' },
  { id: 'stone_knife', out: 'stone_knife', qty: 1, cost: { stone: 2, branch: 1, fiber: 1 }, time: 1.5, cat: 'Tools' },
  { id: 'stone_axe', out: 'stone_axe', qty: 1, cost: { wood: 3, stone: 3, fiber: 2 }, time: 1.5, cat: 'Tools' },
  { id: 'stone_hammer', out: 'stone_hammer', qty: 1, cost: { wood: 2, stone: 3, fiber: 2 }, time: 1.5, cat: 'Tools' },
  { id: 'bandage', out: 'bandage', qty: 1, cost: { fiber: 4 }, time: 1, cat: 'Survival' },
  { id: 'campfire_kit', out: 'campfire_kit', qty: 1, cost: { wood: 3, stone: 5 }, time: 2, cat: 'Building' },
  { id: 'workbench_kit', out: 'workbench_kit', qty: 1, cost: { wood: 6, stone: 4, planks: 4, rope: 2 }, time: 3, cat: 'Building', unlock: 'gatherer' },
  { id: 'storage_kit', out: 'storage_kit', qty: 1, cost: { planks: 8, scrap: 2, rope: 1 }, time: 3, cat: 'Building', station: 'workbench', unlock: 'workbench' },
  { id: 'shelter_frame', out: 'shelter_frame', qty: 1, cost: { wood: 6, planks: 6, rope: 3, fiber: 6 }, time: 4, cat: 'Building', station: 'workbench', unlock: 'campfire' },
  { id: 'collector_kit', out: 'collector_kit', qty: 1, cost: { planks: 4, scrap: 3, fiber: 4 }, time: 3, cat: 'Building', station: 'workbench', unlock: 'water' },
  { id: 'nails', out: 'nails', qty: 6, cost: { scrap: 2 }, time: 1.5, cat: 'Materials', station: 'workbench', unlock: 'workbench' },
  { id: 'stone_bricks', out: 'stone_bricks', qty: 2, cost: { stone: 3 }, time: 2, cat: 'Materials', station: 'workbench', unlock: 'workbench' },
  { id: 'metal_plate', out: 'metal_plate', qty: 1, cost: { scrap: 3, nails: 2 }, time: 2.5, cat: 'Materials', station: 'workbench', unlock: 'workbench' },
  { id: 'pickaxe', out: 'pickaxe', qty: 1, cost: { wood: 3, stone: 4, flint: 1, rope: 1 }, time: 2, cat: 'Tools', station: 'workbench', unlock: 'workbench' },
  { id: 'basic_backpack', out: 'basic_backpack', qty: 1, cost: { fiber: 8, rope: 2 }, time: 3, cat: 'Equipment', unlock: 'gatherer' },
  { id: 'fiber_backpack', out: 'fiber_backpack', qty: 1, cost: { fiber: 12, rope: 4, planks: 2 }, time: 4, cat: 'Equipment', station: 'workbench', unlock: 'crafter' },
  { id: 'medium_backpack', out: 'medium_backpack', qty: 1, cost: { animal_hide: 4, rope: 4, planks: 2, nails: 4 }, time: 5, cat: 'Equipment', station: 'workbench', unlock: 'hunter' },
  { id: 'large_backpack', out: 'large_backpack', qty: 1, cost: { animal_hide: 6, wool: 4, rope: 6, metal_plate: 2 }, time: 6, cat: 'Equipment', station: 'workbench', unlock: 'collector' },
  { id: 'advanced_backpack', out: 'advanced_backpack', qty: 1, cost: { animal_hide: 6, metal_plate: 4, rope: 8, nails: 10, wool: 4 }, time: 8, cat: 'Equipment', station: 'workbench', blueprint: 'bp_pack' },
  { id: 'crab_cooked', out: 'crab_cooked', qty: 1, cost: { crab_raw: 1 }, time: 3, cat: 'Cooking', station: 'campfire' },
  { id: 'bottle_clean', out: 'bottle_clean', qty: 1, cost: { bottle_sea: 1 }, time: 3, cat: 'Cooking', station: 'campfire' },
  // ---- Part 5: blueprint recipes (blueprints are exploration rewards) ----
  { id: 'car_battery', out: 'car_battery', qty: 1, cost: { scrap: 6, metal_plate: 1, bottle_sea: 1 }, time: 4, cat: 'Vehicle', station: 'workbench', blueprint: 'bp_battery' },
  { id: 'tire', out: 'tire', qty: 1, cost: { rope: 3, scrap: 4, fiber: 8 }, time: 4, cat: 'Vehicle', station: 'workbench', blueprint: 'bp_tire' },
  { id: 'fuel_can', out: 'fuel_can', qty: 1, cost: { coconut: 3, fiber: 4, bottle_empty: 1 }, time: 5, cat: 'Vehicle', station: 'campfire', blueprint: 'bp_biofuel' },
  { id: 'fuel_can_sulfur', out: 'fuel_can', qty: 1, cost: { sulfur: 2, coconut: 1, bottle_empty: 1 }, time: 4, cat: 'Vehicle', station: 'campfire', blueprint: 'bp_biofuel' },
  { id: 'engine_part', out: 'engine_part', qty: 1, cost: { metal_plate: 3, nails: 6, iron_ore: 2 }, time: 6, cat: 'Vehicle', station: 'workbench', blueprint: 'bp_engine' },
  { id: 'metal_plate_ore', out: 'metal_plate', qty: 2, cost: { iron_ore: 2, scrap: 1 }, time: 2.5, cat: 'Materials', station: 'workbench', unlock: 'workbench' },
  { id: 'bottle_clean_ice', out: 'bottle_clean', qty: 1, cost: { ice_chunk: 1, bottle_empty: 1 }, time: 2, cat: 'Cooking', station: 'campfire' },
  { id: 'bandage_herbs', out: 'bandage', qty: 2, cost: { wild_herbs: 2, fiber: 1 }, time: 1.5, cat: 'Survival' },
  // ---- Part 6 ----
  { id: 'cooked_meat', out: 'cooked_meat', qty: 1, cost: { raw_meat: 1 }, time: 3, cat: 'Cooking', station: 'campfire' },
  { id: 'herbal_tea', out: 'herbal_tea', qty: 1, cost: { bottle_clean: 1, wild_herbs: 1 }, time: 2, cat: 'Cooking', station: 'campfire' },
  { id: 'herbal_tea_berry', out: 'herbal_tea', qty: 1, cost: { bottle_clean: 1, berries: 3 }, time: 2, cat: 'Cooking', station: 'campfire' },
  // ---- Part 7: farming tools & fertilizers ----
  { id: 'hoe', out: 'hoe', qty: 1, cost: { wood: 2, stone: 2, rope: 1 }, time: 2.5, cat: 'Farming' },
  { id: 'watering_can', out: 'watering_can', qty: 1, cost: { scrap: 3, rope: 1 }, time: 3, cat: 'Farming', station: 'workbench', unlock: 'workbench' },
  { id: 'shears', out: 'shears', qty: 1, cost: { scrap: 2, flint: 1 }, time: 2.5, cat: 'Farming', station: 'workbench', unlock: 'farm4' },
  { id: 'seed_berry', out: 'seed_berry', qty: 2, cost: { berries: 5 }, time: 1.5, cat: 'Farming' },
  { id: 'compost', out: 'compost', qty: 2, cost: { crop_waste: 3, fiber: 2 }, time: 4, cat: 'Farming', station: 'compost_bin', unlock: 'farm2' },
  { id: 'compost_plants', out: 'compost', qty: 1, cost: { fiber: 6, berries: 2, coconut: 1 }, time: 4, cat: 'Farming', station: 'compost_bin', unlock: 'farm2' },
  { id: 'compost_burnt', out: 'compost', qty: 1, cost: { burnt_food: 2, fiber: 2 }, time: 3, cat: 'Farming', station: 'compost_bin', unlock: 'farm2' },
  { id: 'organic_fertilizer', out: 'organic_fertilizer', qty: 2, cost: { compost: 1, manure: 2 }, time: 5, cat: 'Farming', station: 'compost_bin', unlock: 'farm3' },
  { id: 'advanced_fertilizer', out: 'advanced_fertilizer', qty: 2, cost: { organic_fertilizer: 1, shell: 3, sulfur: 1 }, time: 5, cat: 'Farming', station: 'workbench', unlock: 'farm4' },
  { id: 'advanced_fertilizer_ore', out: 'advanced_fertilizer', qty: 2, cost: { organic_fertilizer: 1, shell: 3, iron_ore: 1 }, time: 5, cat: 'Farming', station: 'workbench', unlock: 'farm4' },
  // ---- Part 8: clothing & accessories ----
  { id: 'straw_hat', out: 'straw_hat', qty: 1, cost: { fiber: 10 }, time: 2, cat: 'Clothing', unlock: 'gatherer' },
  { id: 'palm_tunic', out: 'palm_tunic', qty: 1, cost: { fiber: 14, rope: 2 }, time: 3, cat: 'Clothing', unlock: 'gatherer' },
  { id: 'sandals', out: 'sandals', qty: 1, cost: { fiber: 6, planks: 1, rope: 1 }, time: 2, cat: 'Clothing', unlock: 'gatherer' },
  { id: 'work_gloves', out: 'work_gloves', qty: 1, cost: { fiber: 8, rope: 2 }, time: 2, cat: 'Clothing', unlock: 'crafter' },
  { id: 'cargo_pants', out: 'cargo_pants', qty: 1, cost: { fiber: 16, rope: 3 }, time: 3, cat: 'Clothing', station: 'workbench', unlock: 'crafter' },
  { id: 'shell_necklace', out: 'shell_necklace', qty: 1, cost: { shell: 6, fiber: 2 }, time: 2, cat: 'Clothing' },
  { id: 'leather_vest', out: 'leather_vest', qty: 1, cost: { animal_hide: 3, rope: 2 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'hunter' },
  { id: 'leather_gloves', out: 'leather_gloves', qty: 1, cost: { animal_hide: 2, rope: 1 }, time: 3, cat: 'Clothing', station: 'workbench', unlock: 'hunter' },
  { id: 'leather_pants', out: 'leather_pants', qty: 1, cost: { animal_hide: 3, rope: 2 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'hunter' },
  { id: 'hiking_boots', out: 'hiking_boots', qty: 1, cost: { animal_hide: 2, rope: 2, nails: 4 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'hunter' },
  { id: 'rain_poncho', out: 'rain_poncho', qty: 1, cost: { fiber: 12, animal_hide: 1, sulfur: 1 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'wool_cap', out: 'wool_cap', qty: 1, cost: { wool: 2 }, time: 3, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'wool_sweater', out: 'wool_sweater', qty: 1, cost: { wool: 5, rope: 1 }, time: 5, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'wool_trousers', out: 'wool_trousers', qty: 1, cost: { wool: 4, rope: 1 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'snow_boots', out: 'snow_boots', qty: 1, cost: { wool: 2, animal_hide: 2 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  // Part 23/24: compost from spoiled food
  { id: 'compost_spoiled', out: 'compost', qty: 1, cost: { spoiled_food: 3, fiber: 1 }, time: 3, cat: 'Farming', station: 'compost_bin', unlock: 'farm2' },
  // Part 22: vehicles, fuel and maintenance
  { id: 'fuel_can_empty', out: 'fuel_can_empty', qty: 1, cost: { scrap: 3, nails: 2 }, time: 3, cat: 'Vehicle', station: 'workbench' },
  { id: 'fuel_can_refill', out: 'fuel_can', qty: 1, cost: { fuel_can_empty: 1, coconut: 3, fiber: 2 }, time: 4, cat: 'Vehicle', station: 'campfire', blueprint: 'bp_biofuel' },
  { id: 'fuel_can_refill_s', out: 'fuel_can', qty: 1, cost: { fuel_can_empty: 1, sulfur: 2, coconut: 1 }, time: 3, cat: 'Vehicle', station: 'campfire', blueprint: 'bp_biofuel' },
  { id: 'paint_can', out: 'paint_can', qty: 1, cost: { berries: 3, fiber: 2, bottle_empty: 1 }, time: 3, cat: 'Vehicle' },
  { id: 'tire_patch', out: 'tire_patch', qty: 1, cost: { fiber: 4, scrap: 1, rope: 1 }, time: 3, cat: 'Vehicle', station: 'workbench' },
  { id: 'bicycle', out: 'bicycle', qty: 1, cost: { scrap: 8, metal_plate: 2, rope: 3, nails: 6, fiber: 6 }, time: 8, cat: 'Vehicle', station: 'workbench' },
  { id: 'canoe', out: 'canoe', qty: 1, cost: { planks: 14, rope: 4, fiber: 6 }, time: 8, cat: 'Vehicle', station: 'workbench' },
  // Part 21: combat equipment
  { id: 'training_club', out: 'training_club', qty: 1, cost: { wood: 6, fiber: 3 }, time: 3, cat: 'Tools', station: 'workbench' },
  { id: 'bamboo_staff', out: 'bamboo_staff', qty: 1, cost: { wood: 4, rope: 1 }, time: 3, cat: 'Tools', station: 'workbench' },
  { id: 'wooden_shield', out: 'wooden_shield', qty: 1, cost: { planks: 4, rope: 2, nails: 2 }, time: 5, cat: 'Tools', station: 'workbench' },
  { id: 'hand_wraps', out: 'hand_wraps', qty: 1, cost: { fiber: 6 }, time: 2, cat: 'Clothing' },
  // Part 20: weather clothing
  { id: 'rain_jacket', out: 'rain_jacket', qty: 1, cost: { fiber: 10, animal_hide: 2, sulfur: 1 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'rain_hat', out: 'rain_hat', qty: 1, cost: { fiber: 6, sulfur: 1 }, time: 3, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'rain_boots', out: 'rain_boots', qty: 1, cost: { animal_hide: 2, sulfur: 1, rope: 1 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'fur_parka', out: 'fur_parka', qty: 1, cost: { wool: 4, animal_hide: 4, rope: 2 }, time: 6, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'fur_hat', out: 'fur_hat', qty: 1, cost: { wool: 2, animal_hide: 1 }, time: 3, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'wool_mittens', out: 'wool_mittens', qty: 1, cost: { wool: 2 }, time: 2, cat: 'Clothing', station: 'workbench', unlock: 'tailor' },
  { id: 'survival_jacket', out: 'survival_jacket', qty: 1, cost: { animal_hide: 2, fiber: 8, rope: 2, nails: 2 }, time: 5, cat: 'Clothing', station: 'workbench', unlock: 'hunter' },
  { id: 'survival_trousers', out: 'survival_trousers', qty: 1, cost: { fiber: 10, animal_hide: 1, rope: 2 }, time: 4, cat: 'Clothing', station: 'workbench', unlock: 'hunter' },
  { id: 'shark_tooth', out: 'shark_tooth', qty: 1, cost: { shell: 4, flint: 2, rope: 1 }, time: 3, cat: 'Clothing', station: 'workbench', unlock: 'hunter' },
  { id: 'sun_goggles', out: 'sun_goggles', qty: 1, cost: { scrap: 2, bottle_empty: 1, rope: 1 }, time: 3, cat: 'Clothing', station: 'workbench', unlock: 'smith' },
  { id: 'scrap_armor', out: 'scrap_armor', qty: 1, cost: { metal_plate: 4, animal_hide: 2, nails: 8 }, time: 6, cat: 'Clothing', station: 'workbench', blueprint: 'bp_armor' },
  { id: 'miner_helmet', out: 'miner_helmet', qty: 1, cost: { metal_plate: 2, car_battery: 1, bottle_empty: 1 }, time: 5, cat: 'Clothing', station: 'workbench', blueprint: 'bp_armor' },
  // ---- Part 8: tool upgrades (consume the old tool) & repair ----
  { id: 'iron_axe', out: 'iron_axe', qty: 1, cost: { stone_axe: 1, metal_plate: 2, iron_ore: 2 }, time: 5, cat: 'Upgrades', station: 'workbench', unlock: 'smith', upgrade: 'stone_axe' },
  { id: 'iron_pickaxe', out: 'iron_pickaxe', qty: 1, cost: { pickaxe: 1, metal_plate: 2, iron_ore: 3 }, time: 5, cat: 'Upgrades', station: 'workbench', unlock: 'smith', upgrade: 'pickaxe' },
  { id: 'iron_hammer', out: 'iron_hammer', qty: 1, cost: { stone_hammer: 1, metal_plate: 3, nails: 6 }, time: 5, cat: 'Upgrades', station: 'workbench', unlock: 'smith', upgrade: 'stone_hammer' },
  { id: 'machete', out: 'machete', qty: 1, cost: { stone_knife: 1, metal_plate: 1, scrap: 3 }, time: 4, cat: 'Upgrades', station: 'workbench', unlock: 'smith', upgrade: 'stone_knife' },
  { id: 'iron_hoe', out: 'iron_hoe', qty: 1, cost: { hoe: 1, metal_plate: 2 }, time: 4, cat: 'Upgrades', station: 'workbench', unlock: 'farm3', upgrade: 'hoe' },
  { id: 'large_can', out: 'large_can', qty: 1, cost: { watering_can: 1, metal_plate: 1, scrap: 3 }, time: 4, cat: 'Upgrades', station: 'workbench', unlock: 'farm3', upgrade: 'watering_can' },
  { id: 'repair_kit', out: 'repair_kit', qty: 2, cost: { scrap: 2, rope: 1, planks: 1 }, time: 2, cat: 'Upgrades', station: 'workbench', unlock: 'workbench' },
  { id: 'storage_upgrade', out: 'storage_upgrade', qty: 1, cost: { planks: 8, nails: 6, metal_plate: 1 }, time: 4, cat: 'Upgrades', station: 'workbench', unlock: 'smith' },
  // ---- Part 9: main story ----
  { id: 'beacon_core', out: 'beacon_core', qty: 1, cost: { tide_shard: 3, metal_plate: 4, car_battery: 1, engine_part: 1 }, time: 8, cat: 'Story', station: 'workbench' },
  { id: 'flashlight', out: 'flashlight', qty: 1, cost: { scrap: 3, metal_plate: 1, bottle_empty: 1, car_battery: 1 }, time: 4, cat: 'Tools', station: 'workbench', unlock: 'workbench' },
];

/* ---------------------------------------------------------
   PART 6: climate, weather and world events. Shared with the
   game server (server/server.js), which uses the same tables
   to drive weather and events in shared worlds.
   --------------------------------------------------------- */
const WEATHER_TYPES = {
  clear: { name: 'Clear', icon: '☀', fog: 1, dim: 0, rain: 0, snow: 0, ash: 0, wind: 0.3, temp: 0, wet: 0 },
  cloudy: { name: 'Overcast', icon: '☁', fog: 0.85, dim: 0.25, rain: 0, snow: 0, ash: 0, wind: 0.5, temp: -2, wet: 0 },
  rain: { name: 'Rain', icon: '🌧', fog: 0.55, dim: 0.4, rain: 0.6, snow: 0, ash: 0, wind: 0.6, temp: -4, wet: 1, alert: 'Rain — find shelter or you will get wet and cold' },
  storm: { name: 'Storm', icon: '⛈', fog: 0.38, dim: 0.6, rain: 1, snow: 0, ash: 0, wind: 1, temp: -6, wet: 1.6, thunder: true, alert: 'Storm! Heavy rain, lightning and strong wind — take shelter' },
  fog: { name: 'Fog', icon: '🌫', fog: 0.16, dim: 0.25, rain: 0, snow: 0, ash: 0, wind: 0.15, temp: -2, wet: 0.2, alert: 'Thick fog — visibility is low, predators can get close unseen' },
  snow: { name: 'Snowfall', icon: '🌨', fog: 0.5, dim: 0.3, rain: 0, snow: 0.6, ash: 0, wind: 0.5, temp: -6, wet: 0.5, alert: 'Snowfall — stay warm' },
  snowstorm: { name: 'Snowstorm', icon: '❄', fog: 0.18, dim: 0.5, rain: 0, snow: 1, ash: 0, wind: 1, temp: -14, wet: 0.8, alert: 'Snowstorm! Freezing wind and near-zero visibility — get to a fire or shelter' },
  heatwave: { name: 'Heatwave', icon: '🔥', fog: 0.9, dim: -0.1, rain: 0, snow: 0, ash: 0, wind: 0.2, temp: 10, wet: 0, alert: 'Heatwave — you will dehydrate fast in the sun; rest in the shade' },
  ashfall: { name: 'Ashfall', icon: '🌋', fog: 0.3, dim: 0.45, rain: 0, snow: 0, ash: 1, wind: 0.7, temp: 4, wet: 0, toxic: true, alert: 'Ashfall — toxic ash hurts you outside; take shelter' },
};
/* island climate: base air temperature (day / night) and weather weights */
const CLIMATE = {
  desert: { day: 34, night: 16, weights: { clear: 6, cloudy: 2, heatwave: 2.5, rain: 0.5, storm: 0.3 } },
  jungle: { day: 29, night: 22, weights: { clear: 3, cloudy: 2, rain: 4, storm: 1.5, fog: 2 } },
  mountain: { day: 11, night: 1, weights: { clear: 4, cloudy: 3, fog: 2, rain: 1, snow: 1.5 } },
  forgotten: { day: 20, night: 11, weights: { clear: 3, cloudy: 2, fog: 3.5, rain: 2, storm: 1 } },
  snow: { day: -6, night: -16, weights: { clear: 3, cloudy: 2, snow: 3.5, snowstorm: 2, fog: 1.5 } },
  danger: { day: 37, night: 25, weights: { clear: 2, ashfall: 3.5, heatwave: 2, storm: 1.5, cloudy: 1 } },
};
/* world events: weight, minimum gap per type (game hours), duration (game hours) */
const EVENT_TYPES = {
  storm: { name: 'Heavy Storm', icon: '⛈', weight: 3, cooldown: 30, hours: 2.5 },
  migration: { name: 'Wildlife Migration', icon: '🦌', weight: 2.5, cooldown: 30, hours: 2 },
  supply: { name: 'Supply Drop', icon: '📦', weight: 3, cooldown: 24, hours: 8 },
  camp: { name: 'Abandoned Camp Found', icon: '⛺', weight: 2, cooldown: 36, hours: 10 },
  rare: { name: 'Rare Animal Sighting', icon: '✨', weight: 1.5, cooldown: 40, hours: 2.5 },
  mystery: { name: 'Mysterious Lights', icon: '🔮', weight: 1.2, cooldown: 48, hours: 4, night: true },
  expedition: { name: 'NPC Expedition', icon: '🧭', weight: 1.5, cooldown: 48, hours: 10 },
  environment: { name: 'Environmental Event', icon: '🌍', weight: 1.5, cooldown: 36, hours: 3 },
};
const BLUEPRINTS = {
  bp_battery: { name: 'Battery Blueprint', desc: 'Build car batteries at a workbench.' },
  bp_tire: { name: 'Tire Blueprint', desc: 'Make tires from rope, scrap and fiber at a workbench.' },
  bp_biofuel: { name: 'Bio-fuel Recipe', desc: 'Distil fuel from coconuts (or sulfur) at a campfire.' },
  bp_engine: { name: 'Engine Blueprint', desc: 'Machine engine parts from metal and ore at a workbench.' },
  bp_pack: { name: 'Pack Blueprint', desc: 'Craft the Advanced Backpack at a workbench.' },
  bp_armor: { name: 'Armor Blueprint', desc: 'Craft Scrap Armor and the Miner Helmet at a workbench.' },
};

/* ---------------------------------------------------------
   BUILDING DATABASE (Part 3)
   snap: platform | edge | corner | roof | stairs | ramp | balcony | free
   Platforms are built from 4 m grid cells. Walls & wall-like
   pieces snap to cell edges, pillars to corners, roofs onto
   walled cells. size scales upgrade/repair cost and durability.
   --------------------------------------------------------- */
const BUILD_CATEGORIES = [
  { id: 'foundation', name: 'Foundation', icon: '⬛' },
  { id: 'floor', name: 'Floors', icon: '▭' },
  { id: 'wall', name: 'Walls', icon: '▯' },
  { id: 'door', name: 'Doors', icon: '🚪' },
  { id: 'window', name: 'Windows', icon: '🪟' },
  { id: 'roof', name: 'Roofs', icon: '⌂' },
  { id: 'structure', name: 'Structures', icon: '🪜' },
  { id: 'furniture', name: 'Furniture', icon: '🛏' },
  { id: 'farm', name: 'Farm', icon: '🌾' },
];

const BUILD_LEVELS = [
  { level: 1, name: 'Basic Wood', hpMul: 1, decay: 3 },
  { level: 2, name: 'Reinforced Wood', hpMul: 2.5, decay: 1.5, cost: { planks: 3, nails: 3 } },
  { level: 3, name: 'Advanced Construction', hpMul: 5, decay: 0.5, cost: { stone_bricks: 4, metal_plate: 1 } },
];

const BUILD_CONFIG = { refundRatio: 0.5, fullRefundSeconds: 30, wallHeight: 3, cell: 4, maxDistance: 10, gridStep: 0.5 };

const BUILD_PIECES = [
  // ---- FOUNDATION (solid stone & timber base, walkable, walls snap on top) ----
  { id: 'foundation_s', name: 'Small Foundation', cat: 'foundation', snap: 'platform', cells: [[0, 0]], solid: true, cost: { stone: 6, wood: 4 }, time: 3, model: 'foundationS', hp: 300, size: 1, upgradable: true, unlock: 'gatherer', desc: '4×4 m base. Walls, pillars and roofs snap to it.' },
  { id: 'foundation_m', name: 'Medium Foundation', cat: 'foundation', snap: 'platform', cells: [[-2, 0], [2, 0]], solid: true, cost: { stone: 12, wood: 8 }, time: 5, model: 'foundationM', hp: 300, size: 2, upgradable: true, unlock: 'gatherer', desc: '8×4 m base for a medium house.' },
  { id: 'foundation_l', name: 'Large Foundation', cat: 'foundation', snap: 'platform', cells: [[-2, -2], [2, -2], [-2, 2], [2, 2]], solid: true, cost: { stone: 24, wood: 16 }, time: 8, model: 'foundationL', hp: 300, size: 4, upgradable: true, unlock: 'gatherer', desc: '8×8 m base. Room for interior walls.' },
  // ---- FLOORS ----
  { id: 'floor', name: 'Wooden Floor', cat: 'floor', snap: 'platform', cells: [[0, 0]], cost: { planks: 6 }, time: 3, model: 'floor', hp: 150, size: 1, upgradable: true, unlock: 'planks', desc: 'Raised deck on the ground, or an upper storey on top of walls.' },
  { id: 'floor_r', name: 'Reinforced Floor', cat: 'floor', snap: 'platform', cells: [[0, 0]], level: 2, cost: { planks: 6, nails: 4 }, time: 4, model: 'floor', hp: 150, size: 1, upgradable: true, unlock: 'workbench', desc: 'Starts at Reinforced level (2.5× durability).' },
  // ---- WALLS ----
  { id: 'wall', name: 'Wooden Wall', cat: 'wall', snap: 'edge', cost: { planks: 5, rope: 1 }, time: 3, model: 'wall', hp: 150, size: 1, upgradable: true, unlock: 'planks', desc: 'Snaps to any edge of a foundation or floor — inside too.' },
  { id: 'wall_r', name: 'Reinforced Wall', cat: 'wall', snap: 'edge', level: 2, cost: { planks: 5, nails: 4 }, time: 4, model: 'wall', hp: 150, size: 1, upgradable: true, unlock: 'workbench', desc: 'Starts at Reinforced level.' },
  { id: 'half_wall', name: 'Half Wall', cat: 'wall', snap: 'edge', cost: { planks: 3 }, time: 2, model: 'halfWall', hp: 100, size: 0.5, upgradable: true, unlock: 'planks', desc: 'Waist-high railing wall.' },
  // ---- DOORS ----
  { id: 'door_frame', name: 'Door Frame', cat: 'door', snap: 'edge', cost: { planks: 4, rope: 1 }, time: 3, model: 'doorwall', hp: 140, size: 1, upgradable: true, unlock: 'planks', desc: 'Wall with an open doorway.' },
  { id: 'door', name: 'Wooden Door', cat: 'door', snap: 'edge', cost: { planks: 6, nails: 2 }, time: 4, model: 'doorwall', parts: 'door', hp: 140, size: 1, upgradable: true, unlock: 'workbench', desc: 'Door frame with a door that opens and closes (E).' },
  { id: 'double_door', name: 'Double Door', cat: 'door', snap: 'edge', cost: { planks: 10, nails: 4 }, time: 5, model: 'doubleDoorWall', parts: 'double', hp: 140, size: 1.2, upgradable: true, unlock: 'workbench', desc: 'Wide entrance with two doors.' },
  // ---- WINDOWS ----
  { id: 'window_frame', name: 'Window Frame', cat: 'window', snap: 'edge', cost: { planks: 4, rope: 1 }, time: 3, model: 'windowFrameWall', hp: 130, size: 1, upgradable: true, unlock: 'planks', desc: 'Wall with a large open window.' },
  { id: 'window_s', name: 'Small Window', cat: 'window', snap: 'edge', cost: { planks: 5, fiber: 2 }, time: 3, model: 'windowSmallWall', parts: 'paneS', hp: 140, size: 1, upgradable: true, unlock: 'planks', desc: 'Wall with a small shuttered window.' },
  { id: 'window_l', name: 'Large Window', cat: 'window', snap: 'edge', cost: { planks: 5, fiber: 4, nails: 2 }, time: 4, model: 'windowLargeWall', parts: 'paneL', hp: 130, size: 1, upgradable: true, unlock: 'workbench', desc: 'Wall with a wide glazed window.' },
  // ---- ROOFS ----
  { id: 'roof_flat', name: 'Flat Roof', cat: 'roof', snap: 'roof', platformTop: true, cost: { planks: 6, fiber: 2 }, time: 3, model: 'flatRoof', hp: 150, size: 1, upgradable: true, unlock: 'planks', desc: 'Walkable roof deck. You can build another storey on it.' },
  { id: 'roof', name: 'Sloped Roof', cat: 'roof', snap: 'roof', cost: { planks: 4, fiber: 6 }, time: 3, model: 'roof', hp: 150, size: 1, upgradable: true, unlock: 'planks', desc: 'Gable roof over one cell. R rotates the ridge.' },
  { id: 'roof_corner', name: 'Corner Roof', cat: 'roof', snap: 'roof', cost: { planks: 5, fiber: 8 }, time: 3, model: 'cornerRoof', hp: 150, size: 1, upgradable: true, unlock: 'planks', desc: 'Pyramid roof for corners and towers.' },
  // ---- STRUCTURES ----
  { id: 'pillar', name: 'Pillar', cat: 'structure', snap: 'corner', cost: { wood: 3 }, time: 2, model: 'pillar', hp: 150, size: 0.5, upgradable: true, unlock: 'planks', desc: 'Snaps to corners. Supports floors and roofs without walls.' },
  { id: 'stairs', name: 'Stairs', cat: 'structure', snap: 'stairs', cost: { planks: 8, rope: 2 }, time: 4, model: 'stairs', hp: 150, size: 1, upgradable: true, unlock: 'planks', desc: 'Climb 3 m to the next storey. Place inside a cell or on the ground.' },
  { id: 'ramp', name: 'Ramp', cat: 'structure', snap: 'ramp', cost: { planks: 6 }, time: 3, model: 'ramp', hp: 150, size: 1, upgradable: true, unlock: 'planks', desc: 'Snaps to the outside edge of a foundation to walk up onto it.' },
  { id: 'balcony', name: 'Balcony', cat: 'structure', snap: 'balcony', cost: { planks: 6, rope: 2 }, time: 4, model: 'balcony', hp: 150, size: 1, upgradable: true, unlock: 'planks', desc: '4×2 m deck with railing on an outside edge.' },
  { id: 'fence', name: 'Fence', cat: 'structure', snap: 'edge', freeEdge: true, cost: { wood: 2, rope: 1 }, time: 2, model: 'fence', hp: 100, size: 0.5, upgradable: true, unlock: 'gatherer', desc: '4 m fence. Snaps to edges or to the end of another fence.' },
  { id: 'gate', name: 'Gate', cat: 'structure', snap: 'edge', freeEdge: true, parts: 'gate', cost: { wood: 3, rope: 1, nails: 2 }, time: 3, model: 'gatePosts', hp: 100, size: 0.5, upgradable: true, unlock: 'workbench', desc: 'Fence gate that opens (E).' },
  { id: 'shelter', name: 'Lean-To Shelter', cat: 'structure', snap: 'free', cost: { shelter_frame: 1 }, time: 6, model: 'shelter', hp: 120, size: 1, foot: 1.7, unlock: 'campfire', desc: 'Sleep through the night (E at night).' },
  { id: 'collector', name: 'Rain Collector', cat: 'structure', snap: 'free', cost: { collector_kit: 1 }, time: 3, model: 'collector', hp: 120, size: 0.5, foot: 0.6, unlock: 'water', desc: 'Fills with fresh water over time.' },
  // ---- FURNITURE (free placement on floors or ground, optional 0.5 m grid) ----
  { id: 'bed', name: 'Bed', cat: 'furniture', snap: 'free', furniture: true, cost: { planks: 6, fiber: 10 }, time: 3, model: 'bed', hp: 100, size: 0.5, foot: 0.5, unlock: 'campfire', desc: 'Sleep through the night and set your respawn point.' },
  { id: 'chair', name: 'Chair', cat: 'furniture', snap: 'free', furniture: true, cost: { planks: 3 }, time: 1.5, model: 'chair', hp: 60, size: 0.3, foot: 0.35, unlock: 'planks', desc: 'Sit and rest — recovers stamina faster.' },
  { id: 'table', name: 'Table', cat: 'furniture', snap: 'free', furniture: true, cost: { planks: 5 }, time: 2, model: 'table', hp: 80, size: 0.4, foot: 0.45, unlock: 'planks', desc: 'A sturdy table.' },
  { id: 'shelf', name: 'Shelf', cat: 'furniture', snap: 'free', furniture: true, storage: 10, cost: { planks: 6, nails: 2 }, time: 2, model: 'shelf', hp: 80, size: 0.4, foot: 0.25, unlock: 'workbench', desc: 'Wall shelf with 10 storage slots.' },
  { id: 'storage', name: 'Storage Box', cat: 'furniture', snap: 'free', furniture: true, storage: 20, cost: { storage_kit: 1 }, time: 3, model: 'storageBox', hp: 120, size: 0.5, foot: 0.4, unlock: 'workbench', desc: '20 slots of storage.' },
  { id: 'workbench', name: 'Workbench', cat: 'furniture', snap: 'free', furniture: true, cost: { workbench_kit: 1 }, time: 3, model: 'workbench', hp: 120, size: 0.5, foot: 0.5, unlock: 'gatherer', desc: 'Crafting station for advanced recipes.' },
  { id: 'campfire', name: 'Campfire', cat: 'furniture', snap: 'free', furniture: true, cost: { campfire_kit: 1 }, time: 2, model: 'campfire', hp: 100, size: 0.3, foot: 0.65, desc: 'Cook food, boil water, light and warmth.' },
  { id: 'torch_stand', name: 'Torch Stand', cat: 'furniture', snap: 'free', furniture: true, cost: { wood: 2, branch: 2, fiber: 2 }, time: 1.5, model: 'torchStand', hp: 60, size: 0.2, foot: 0.25, desc: 'Lights your base at night.' },
  { id: 'rug', name: 'Woven Rug', cat: 'furniture', snap: 'free', furniture: true, flat: true, cost: { fiber: 8 }, time: 1.5, model: 'rug', hp: 40, size: 0.2, foot: 0, desc: 'Decoration.' },
  // ---- FARM (Part 7): plots, water, animals, cooking, storage, decoration ----
  { id: 'farm_plot', name: 'Farm Plot', cat: 'farm', snap: 'free', furniture: true, flat: true, farm: 'plot', cost: { wood: 2, stone: 2 }, time: 2, model: 'farmPlot', hp: 80, size: 0.4, foot: 1.2, unlock: 'gatherer', desc: '2×2 m bed with 4 crop spots. Till it with a hoe, then plant seeds.' },
  { id: 'crop_row', name: 'Crop Row', cat: 'farm', snap: 'free', furniture: true, flat: true, farm: 'plot', cost: { wood: 2, fiber: 4 }, time: 2, model: 'cropRow', hp: 70, size: 0.4, foot: 1.0, unlock: 'gatherer', desc: 'A 4 m row with 4 crop spots.' },
  { id: 'raised_bed', name: 'Raised Bed', cat: 'farm', snap: 'free', furniture: true, farm: 'plot', cost: { planks: 4, stone: 3 }, time: 2.5, model: 'raisedBed', hp: 90, size: 0.4, foot: 1.0, unlock: 'farm2', desc: '3 spots with richer soil that holds water longer.' },
  { id: 'farm_field', name: 'Farm Field', cat: 'farm', snap: 'free', furniture: true, flat: true, farm: 'plot', cost: { wood: 6, stone: 6, fiber: 6 }, time: 4, model: 'farmField', hp: 120, size: 0.5, foot: 2.0, unlock: 'farm4', desc: 'Large 4×4 m field with 9 crop spots.' },
  { id: 'greenhouse', name: 'Greenhouse', cat: 'farm', snap: 'free', furniture: true, farm: 'plot', parts: 'glass', cost: { planks: 12, nails: 8, metal_plate: 2, fiber: 10 }, time: 6, model: 'greenhouse', hp: 160, size: 0.6, foot: 2.3, unlock: 'farm4', desc: '9 spots that stay warm (≥18 °C), are sheltered from storms and frost, and grow 15 % faster. No rain inside — water it yourself.' },
  { id: 'water_barrel', name: 'Water Barrel', cat: 'farm', snap: 'free', furniture: true, farm: 'barrel', cost: { planks: 4, nails: 2, rope: 1 }, time: 2, model: 'waterBarrel', hp: 80, size: 0.3, foot: 0.45, unlock: 'gatherer', desc: 'Stores 40 water. Fills with rain; pour clean water in. Refill your watering can here.' },
  { id: 'compost_bin', name: 'Compost Bin', cat: 'farm', snap: 'free', furniture: true, farm: 'station', cost: { planks: 4, nails: 2 }, time: 2, model: 'compostBin', hp: 80, size: 0.4, foot: 0.6, unlock: 'farm2', desc: 'Turns crop waste and plant matter into compost and fertilizer.' },
  { id: 'animal_pen', name: 'Animal Pen', cat: 'farm', snap: 'free', furniture: true, flat: true, farm: 'pen', cost: { wood: 12, rope: 4, nails: 4 }, time: 5, model: 'animalPen', hp: 140, size: 0.6, foot: 3.1, unlock: 'farm3', desc: '6×6 m fenced pen for 6 space of animals (chicken 1, goat/sheep 2, cow 3).' },
  { id: 'large_pen', name: 'Large Pen', cat: 'farm', snap: 'free', furniture: true, flat: true, farm: 'pen', cost: { wood: 20, rope: 6, nails: 8 }, time: 7, model: 'largePen', hp: 180, size: 0.7, foot: 4.6, unlock: 'farm4', desc: '9×9 m pen with 12 space of animals.' },
  { id: 'feeder', name: 'Feeding Station', cat: 'farm', snap: 'free', furniture: true, farm: 'feeder', cost: { planks: 3, nails: 2 }, time: 1.5, model: 'feeder', hp: 60, size: 0.3, foot: 0.4, unlock: 'farm3', desc: 'Put it inside a pen and fill it with feed, grain or vegetables.' },
  { id: 'water_trough', name: 'Water Trough', cat: 'farm', snap: 'free', furniture: true, farm: 'trough', cost: { planks: 3, stone: 4 }, time: 1.5, model: 'waterTrough', hp: 60, size: 0.3, foot: 0.45, unlock: 'farm3', desc: 'Put it inside a pen. Fills with rain; fill it from your watering can or bottles.' },
  { id: 'animal_shelter', name: 'Animal Shelter', cat: 'farm', snap: 'free', furniture: true, farm: 'shelter', cost: { planks: 8, nails: 4, fiber: 6 }, time: 3, model: 'animalShelter', hp: 100, size: 0.4, foot: 0.9, unlock: 'farm3', desc: 'Put it inside a pen: animals rest much better at night and stay safe in storms.' },
  { id: 'cooking_pot', name: 'Cooking Pot', cat: 'farm', snap: 'free', furniture: true, farm: 'cook', cost: { stone: 2, metal_plate: 1, scrap: 2 }, time: 2, model: 'cookingPot', hp: 80, size: 0.3, foot: 0.4, unlock: 'farm2', desc: 'Place it next to a lit campfire to cook soups, porridge and stews.' },
  { id: 'grill', name: 'Basic Grill', cat: 'farm', snap: 'free', furniture: true, farm: 'cook', cost: { stone: 6, scrap: 4 }, time: 2.5, model: 'grill', hp: 90, size: 0.3, foot: 0.5, unlock: 'farm2', desc: 'Burns wood to grill meat, fish, corn and vegetables.' },
  { id: 'prep_station', name: 'Food Preparation Station', cat: 'farm', snap: 'free', furniture: true, farm: 'cook', cost: { planks: 5, stone: 1 }, time: 2, model: 'prepStation', hp: 70, size: 0.3, foot: 0.55, unlock: 'farm2', desc: 'No heat needed: salads, flour and animal feed.' },
  { id: 'kitchen', name: 'Improved Kitchen', cat: 'farm', snap: 'free', furniture: true, farm: 'cook', cost: { planks: 8, stone: 8, metal_plate: 3, nails: 6 }, time: 5, model: 'kitchen', hp: 140, size: 0.5, foot: 0.9, unlock: 'farm4', desc: 'Stove, oven and counter: cooks every recipe, including bread, omelettes and pies.' },
  { id: 'seed_box', name: 'Seed Box', cat: 'farm', snap: 'free', furniture: true, storage: 24, accept: ['seed'], cost: { planks: 4, nails: 2 }, time: 2, model: 'seedBox', hp: 70, size: 0.3, foot: 0.4, unlock: 'farm3', desc: '24 slots — seeds only.' },
  { id: 'crop_crate', name: 'Crop Crate', cat: 'farm', snap: 'free', furniture: true, storage: 30, accept: ['crop', 'food', 'ingredient'], cost: { planks: 5, nails: 2 }, time: 2, model: 'cropCrate', hp: 80, size: 0.3, foot: 0.45, unlock: 'farm3', desc: '30 slots — crops, vegetables and fruit.' },
  { id: 'pantry', name: 'Pantry', cat: 'farm', snap: 'free', furniture: true, storage: 30, accept: ['food', 'drink', 'ingredient', 'crop'], cost: { planks: 8, nails: 4 }, time: 3, model: 'pantry', hp: 90, size: 0.4, foot: 0.4, unlock: 'farm3', desc: '30 slots — food, drinks, ingredients and animal products.' },
  { id: 'tool_rack', name: 'Farm Tool Rack', cat: 'farm', snap: 'free', furniture: true, storage: 8, accept: ['tool', 'fertilizer', 'feed'], cost: { planks: 3, nails: 2 }, time: 1.5, model: 'toolRack', hp: 60, size: 0.3, foot: 0.3, unlock: 'farm2', desc: '8 slots — tools, fertilizer and feed.' },
  { id: 'storage_shed', name: 'Storage Shed', cat: 'farm', snap: 'free', furniture: true, storage: 60, cost: { planks: 16, nails: 8, wood: 6 }, time: 5, model: 'storageShed', hp: 160, size: 0.6, foot: 1.4, unlock: 'farm4', desc: '60 slots of storage for anything.' },
  { id: 'scarecrow', name: 'Scarecrow', cat: 'farm', snap: 'free', furniture: true, cost: { wood: 2, fiber: 6, wool: 1 }, time: 1.5, model: 'scarecrow', hp: 50, size: 0.2, foot: 0.25, unlock: 'farm5', desc: 'Keeps birds off: crops within 8 m grow 5 % faster.' },
  { id: 'flower_bed', name: 'Flower Bed', cat: 'farm', snap: 'free', furniture: true, flat: true, cost: { stone: 3, fiber: 4, berries: 2 }, time: 1.5, model: 'flowerBed', hp: 40, size: 0.2, foot: 0.5, unlock: 'farm2', desc: 'Decoration. Animals within 6 m are a little happier.' },
  { id: 'farm_sign', name: 'Farm Sign', cat: 'farm', snap: 'free', furniture: true, cost: { planks: 2 }, time: 1, model: 'farmSign', hp: 40, size: 0.2, foot: 0.2, unlock: 'gatherer', desc: 'Decoration for your farm.' },
  // ---- Part 23/24: farm buildings (all with interiors) ----
  { id: 'barn', name: 'Barn', cat: 'farm', snap: 'free', storage: 40, accept: ['feed', 'crop', 'fertilizer', 'resource'], cost: { planks: 30, wood: 14, nails: 16, rope: 4 }, time: 12, model: 'barn', hp: 420, size: 1.6, foot: 3.8, unlock: 'farm3',
    walls: [[0, -4, 3.6, 0.15, 3.6], [-3.6, 0, 0.15, 4, 3.6], [3.6, 0, 0.15, 4, 3.6], [-2.4, 4, 1.2, 0.15, 3.6], [2.4, 4, 1.2, 0.15, 3.6]], desc: '7×8 m barn with stalls and a hay loft. Counts as a shelter for every pen within 12 m (better rest, storm-safe), and stores 40 slots of feed, crops and fertilizer.' },
  { id: 'food_store', name: 'Food Storeroom', cat: 'farm', snap: 'free', storage: 60, accept: ['food', 'drink', 'ingredient', 'crop'], preserve: 0.3, cost: { stone: 20, planks: 14, nails: 8 }, time: 8, model: 'foodStore', hp: 300, size: 1, foot: 2.4, unlock: 'farm3',
    walls: [[0, -2.5, 2.5, 0.2, 2.8], [-2.5, 0, 0.2, 2.5, 2.8], [2.5, 0, 0.2, 2.5, 2.8], [-1.6, 2.5, 0.9, 0.2, 2.8], [1.6, 2.5, 0.9, 0.2, 2.8]], desc: 'Cool stone storeroom with shelves: 60 slots of food. Food spoils 3× slower in here.' },
  { id: 'cook_house', name: 'Cooking House', cat: 'farm', snap: 'free', farm: 'cook', cost: { planks: 24, stone: 16, nails: 10, metal_plate: 3 }, time: 10, model: 'cookHouse', hp: 320, size: 1.2, foot: 2.8, unlock: 'farm4',
    walls: [[0, -3, 3, 0.15, 3], [-3, 0, 0.15, 3, 3], [3, 0, 0.15, 3, 3], [-1.9, 3, 1.1, 0.15, 3], [1.9, 3, 1.1, 0.15, 3]], desc: 'A roofed kitchen with a stove, counter and table: cooks every recipe 20 % faster, never rained out. Burns wood.' },
  { id: 'water_tower', name: 'Water Tower', cat: 'farm', snap: 'free', furniture: true, farm: 'tower', cost: { planks: 16, wood: 8, nails: 8, metal_plate: 2 }, time: 6, model: 'waterTower', hp: 220, size: 0.6, foot: 1.0, unlock: 'farm3', dims: [0.9, 0.9, 4.2],
    desc: 'Holds 200 water, fills with rain or poured bottles, and automatically waters crops and fills troughs within 10 m — only while it has water.' },
  { id: 'beehive', name: 'Beehive', cat: 'farm', snap: 'free', furniture: true, farm: 'hive', cost: { planks: 6, nails: 2, fiber: 4 }, time: 3, model: 'beehive', hp: 80, size: 0.3, foot: 0.5, unlock: 'farm2', dims: [0.35, 0.35, 1.1],
    desc: 'Bees make honey and beeswax over about a day — faster with flower beds and flowering crops within 10 m. Holds 3 honey.' },
  // ---- Part 22: vehicle buildings ----
  { id: 'garage', name: 'Vehicle Garage', cat: 'structure', snap: 'free', garage: 2, cost: { planks: 24, wood: 10, nails: 12, metal_plate: 2 }, time: 10, model: 'garage', hp: 400, size: 1.5, foot: 3.4, unlock: 'workbench',
    walls: [[0, -3.4, 3.1, 0.15, 3], [-3.1, 0, 0.15, 3.4, 3], [3.1, 0, 0.15, 3.4, 3]], desc: 'Covered 6×7 m bay for 2 land vehicles (open front). Store vehicles safely and take them out again; repairs here need no hammer and are twice as fast.' },
  { id: 'fuel_drum', name: 'Fuel Drum', cat: 'furniture', snap: 'free', furniture: true, fuelStore: 200, cost: { scrap: 6, metal_plate: 2, nails: 4 }, time: 3, model: 'fuelDrum', hp: 120, size: 0.4, foot: 0.45, unlock: 'workbench', dims: [0.42, 0.42, 1.15], desc: 'Stores up to 200 L of fuel. Pour fuel cans in, fill empty cans, and refuel vehicles parked within 8 m.' },
  { id: 'plant_pot', name: 'Potted Plant', cat: 'furniture', snap: 'free', furniture: true, cost: { stone: 2, fiber: 2 }, time: 1.5, model: 'plantPot', hp: 40, size: 0.2, foot: 0.3, desc: 'Decoration.' },
];
// pieces whose models are wall-like (4 m long, occupy an edge)
const EDGE_PIECES = new Set(BUILD_PIECES.filter((p) => p.snap === 'edge').map((p) => p.id));

/* Progression milestones: unlocked by real gameplay events only */
const MILESTONES = {
  gatherer: { name: 'Gatherer', desc: 'Collect 10 wood and 5 stone', test: (w) => w.wood >= 10 && w.stone >= 5 },
  planks: { name: 'Carpenter', desc: 'Craft your first wooden planks', test: (w) => (w.made_planks || 0) >= 1 },
  campfire: { name: 'Fire Keeper', desc: 'Build a campfire', test: (w) => (w.built_campfire || 0) >= 1 },
  water: { name: 'Water Finder', desc: 'Collect fresh water from a spring or rain collector', test: (w) => (w.freshWater || 0) >= 1 },
  workbench: { name: 'Craftsman', desc: 'Build a workbench', test: (w) => (w.built_workbench || 0) >= 1 },
  crafter: { name: 'Handyman', desc: 'Craft 8 items', test: (w) => (w.crafted || 0) >= 8 },
  explorer: { name: 'Explorer', desc: 'Find a torn map piece', test: (w) => (w.maps || 0) >= 1 },
  smith: { name: 'Smith', desc: 'Craft 3 metal plates', test: (w) => (w.made_metal_plate || 0) + (w.made_metal_plate_ore || 0) >= 3 },
  tailor: { name: 'Tailor', desc: 'Craft 2 pieces of clothing', test: (w) => (w.clothing_made || 0) >= 2 },
  collector: { name: 'Collector', desc: 'Find 3 rare (or better) items', test: (w) => (w.rare_found || 0) >= 3 },
  hunter: { name: 'Hunter', desc: 'Collect 4 animal hides', test: (w) => (w.animal_hide || 0) >= 4 },
  farm2: { name: 'Gardener', desc: 'Reach farming level 2 (60 farm XP)', test: (w) => (w.farm_xp || 0) >= 60 },
  farm3: { name: 'Homesteader', desc: 'Reach farming level 3 (180 farm XP)', test: (w) => (w.farm_xp || 0) >= 180 },
  farm4: { name: 'Rancher', desc: 'Reach farming level 4 (360 farm XP)', test: (w) => (w.farm_xp || 0) >= 360 },
  farm5: { name: 'Master Farmer', desc: 'Reach farming level 5 (620 farm XP)', test: (w) => (w.farm_xp || 0) >= 620 },
};

/* Journal objectives (shown in the HUD tracker and the Journal) */
const OBJECTIVES = [
  { chapter: 'Getting Settled', items: [
    { id: 'o_wood', text: 'Collect wood', stat: 'wood', goal: 10 },
    { id: 'o_stone', text: 'Collect stone', stat: 'stone', goal: 5 },
    { id: 'o_planks', text: 'Craft wooden planks', stat: 'made_planks', goal: 1 },
    { id: 'o_fire', text: 'Craft and build a campfire', stat: 'built_campfire', goal: 1 },
  ] },
  { chapter: 'Food & Water', items: [
    { id: 'o_spring', text: 'Find the fresh water spring', stat: 'found_spring', goal: 1 },
    { id: 'o_drink', text: 'Drink water', stat: 'drank', goal: 1 },
    { id: 'o_eat', text: 'Eat food', stat: 'ate', goal: 2 },
    { id: 'o_knife', text: 'Craft a stone knife', stat: 'made_stone_knife', goal: 1 },
  ] },
  { chapter: 'Making Camp', items: [
    { id: 'o_bench', text: 'Build a workbench', stat: 'built_workbench', goal: 1 },
    { id: 'o_store', text: 'Build a storage box', stat: 'built_storage', goal: 1 },
    { id: 'o_walls', text: 'Build walls', stat: 'walls', goal: 2 },
    { id: 'o_pick', text: 'Craft a stone pickaxe', stat: 'made_pickaxe', goal: 1 },
  ] },
  { chapter: 'Settling In', items: [
    { id: 'o_shelter', text: 'Build a lean-to shelter', stat: 'built_shelter', goal: 1 },
    { id: 'o_rain', text: 'Build a rain collector', stat: 'built_collector', goal: 1 },
    { id: 'o_pack', text: 'Craft a fiber backpack', stat: 'made_fiber_backpack', goal: 1 },
    { id: 'o_explore', text: 'Discover hidden locations', stat: 'discoveries', goal: 2 },
  ] },
  { chapter: 'Home Builder', items: [
    { id: 'o_found', text: 'Place a foundation', stat: 'foundations', goal: 1 },
    { id: 'o_doorwin', text: 'Build a door and a window', stat: 'doorwin', goal: 2 },
    { id: 'o_bed', text: 'Build a bed', stat: 'built_bed', goal: 1 },
    { id: 'o_upgrade', text: 'Upgrade a structure', stat: 'upgrades', goal: 1 },
  ] },
];


const ISLANDS = [
  { id: 'desert', name: 'Desert Island', env: 'Sun-bleached beach, dunes, ancient sandstone ruins', difficulty: 1, resources: ['Wood', 'Stone', 'Scrap', 'Coconut', 'Crab', 'Fiber'],
    unlock: null, unlockText: 'Available from the start', seed: 11,
    palette: { sand: 0xe3cf9c, sand2: 0xd4b981, grass: 0xa8a65a, rock: 0xa88456, deep: 0x05405e, shallow: 0x23b5b0 }, trees: ['palm'], treeCount: 110, rockColor: 0xa88a6a, ruins: true,
    sky: { zenith: [0.2, 0.47, 0.86], horizon: [0.78, 0.88, 0.96] } },
  { id: 'jungle', name: 'Jungle Island', env: 'Dense canopy, rivers, wildlife', difficulty: 2, resources: ['Hardwood', 'Fiber', 'Berries', 'Stone'],
    unlock: { days: 5 }, unlockText: 'Survive 5 days on any island', seed: 23,
    palette: { sand: 0xd9c38f, sand2: 0x6a8f3a, grass: 0x4f8a2e, rock: 0x6f6a5a, deep: 0x053a4a, shallow: 0x1f9a88 }, trees: ['broad', 'palm'], treeCount: 220, rockColor: 0x75706a,
    sky: { zenith: [0.25, 0.5, 0.78], horizon: [0.75, 0.86, 0.88] } },
  { id: 'mountain', name: 'Mountain Island', env: 'Steep cliffs, pine forest, cold winds', difficulty: 3, resources: ['Stone', 'Pine Wood', 'Flint', 'Scrap'],
    unlock: { structures: 10 }, unlockText: 'Build 10 structures', seed: 37,
    palette: { sand: 0xbfb6a0, sand2: 0x6f7a55, grass: 0x56713e, rock: 0x7d7d7d, deep: 0x0a3550, shallow: 0x2a8090 }, trees: ['pine'], treeCount: 150, rockColor: 0x8a8a8a, height: 1.9,
    sky: { zenith: [0.28, 0.45, 0.72], horizon: [0.78, 0.84, 0.9] } },
  { id: 'forgotten', name: 'Forgotten Island', env: 'Overgrown ruins of a lost civilisation', difficulty: 3, resources: ['Ancient Stone', 'Gold', 'Fiber', 'Wood'],
    unlock: { days: 15, maps: 3 }, unlockText: 'Survive 15 days and find 3 torn map pieces', seed: 41,
    palette: { sand: 0xcfc29a, sand2: 0x7c8a4a, grass: 0x667a3a, rock: 0x8d8576, deep: 0x103848, shallow: 0x3a8f86 }, trees: ['dead', 'broad'], treeCount: 120, rockColor: 0x8d8576, ruins: true,
    sky: { zenith: [0.35, 0.42, 0.55], horizon: [0.72, 0.74, 0.76] } },
  { id: 'snow', name: 'Snow Island', env: 'Frozen tundra, blizzards, ice shelves', difficulty: 4, resources: ['Pine Wood', 'Ice', 'Stone', 'Scrap'],
    unlock: { days: 30 }, unlockText: 'Survive 30 days', seed: 53,
    palette: { sand: 0xe8eef2, sand2: 0xdfe8ee, grass: 0xf2f6f8, rock: 0x8a9098, deep: 0x0a2a44, shallow: 0x4a90a8 }, trees: ['snowpine'], treeCount: 140, rockColor: 0x9098a0,
    sky: { zenith: [0.45, 0.58, 0.75], horizon: [0.85, 0.9, 0.95] } },
  { id: 'danger', name: 'Dangerous Island', env: 'Volcanic rock, ash storms, scarce food', difficulty: 5, resources: ['Obsidian', 'Sulfur', 'Scrap', 'Stone'],
    unlock: { days: 60, structures: 30 }, unlockText: 'Survive 60 days and build 30 structures', seed: 67,
    palette: { sand: 0x4a4440, sand2: 0x38322e, grass: 0x5a4a3a, rock: 0x2e2a28, deep: 0x1a1a24, shallow: 0x4a3a3a }, trees: ['dead'], treeCount: 60, rockColor: 0x3a3430, height: 1.5,
    sky: { zenith: [0.35, 0.25, 0.25], horizon: [0.7, 0.45, 0.35] } },
];

const MISSIONS = [
  { id: 'm_guard', name: 'Hold the Line', desc: 'Block 10 attacks', stat: 'blocks', goal: 10, reward: { coins: 200 } }, // Part 21
  { id: 'm_garage', name: 'Motor Pool', desc: 'Store a vehicle in a garage', stat: 'garage_stores', goal: 1, reward: { coins: 250 } }, // Part 22
  { id: 'm_drive', name: 'Long Haul', desc: 'Drive 2 km', stat: 'driven_m', goal: 2000, reward: { coins: 250, gems: 5 } },
  { id: 'm_spar', name: 'Friendly Fight', desc: 'Win a sparring match in a shared world', stat: 'spar_wins', goal: 1, reward: { coins: 250, gems: 5 } },
  { id: 'm_wood', name: 'Lumberjack', desc: 'Collect 25 wood', stat: 'wood', goal: 25, reward: { coins: 150 } },
  { id: 'm_stone', name: 'Rock Breaker', desc: 'Collect 20 stone', stat: 'stone', goal: 20, reward: { coins: 150 } },
  { id: 'm_fire', name: 'First Light', desc: 'Build a campfire', stat: 'campfires', goal: 1, reward: { coins: 200, gems: 5 } },
  { id: 'm_craft', name: 'Toolmaker', desc: 'Craft 3 items', stat: 'crafted', goal: 3, reward: { coins: 150 } },
  { id: 'm_build', name: 'Homestead', desc: 'Build 6 structures', stat: 'structures', goal: 6, reward: { coins: 300, gems: 10 } },
  { id: 'm_day3', name: 'Castaway', desc: 'Survive 3 days', stat: 'days', goal: 3, reward: { coins: 300, gems: 10 } },
  { id: 'm_eat', name: 'Beach Chef', desc: 'Cook 3 crabs', stat: 'cooked', goal: 3, reward: { coins: 200 } },
  { id: 'm_ruins', name: 'Archaeologist', desc: 'Discover 3 hidden locations', stat: 'discoveries', goal: 3, reward: { coins: 400, gems: 20 } },
  { id: 'm_map', name: 'Cartographer', desc: 'Map 80% of an island', stat: 'islands_mapped', goal: 1, reward: { coins: 400, gems: 20 } }, // Part 15
  { id: 'm_nature', name: 'Weather the Storm', desc: 'Survive a natural event', stat: 'disasters_survived', goal: 1, reward: { coins: 350, gems: 15 } }, // Part 16
];

const SHOP = [
  { id: 'outfit_kai_2', name: 'Storm Gear (Kai)', kind: 'outfit', char: 'kai', idx: 2, price: { coins: 800 } },
  { id: 'outfit_maya_2', name: 'Jungle Ops (Maya)', kind: 'outfit', char: 'maya', idx: 2, price: { coins: 800 } },
  { id: 'outfit_rafi_2', name: 'Blaze (Rafi)', kind: 'outfit', char: 'rafi', idx: 2, price: { gems: 40 } },
  { id: 'outfit_zara_2', name: 'Night Raid (Zara)', kind: 'outfit', char: 'zara', idx: 2, price: { gems: 40 } },
  { id: 'acc_cap', name: 'Cap', kind: 'accessory', acc: 'cap', price: { coins: 400 } },
  { id: 'acc_goggles', name: 'Goggles', kind: 'accessory', acc: 'goggles', price: { gems: 25 } },
  { id: 'pack_starter', name: 'Starter Supply Pack', kind: 'stash', items: { coconut: 3, bottle_clean: 2, bandage: 2, rope: 2 }, price: { coins: 300 }, repeat: true },
  { id: 'pack_builder', name: 'Builder Pack', kind: 'stash', items: { wood: 20, rope: 4, fiber: 10 }, price: { coins: 500 }, repeat: true },
  { id: 'pack_axe', name: 'Stone Axe', kind: 'stash', items: { stone_axe: 1 }, price: { gems: 15 }, repeat: true },
];

const DAILY_REWARDS = [
  { coins: 100 }, { items: { coconut: 3 } }, { coins: 200 }, { gems: 10 }, { items: { rope: 3, bandage: 2 } }, { coins: 400 }, { gems: 30, coins: 500 },
];

const TIPS = [
  'Thirst drains faster than hunger. Fill bottles at the spring or a rain collector.',
  'Hold Shift to sprint. Sprinting and jumping use stamina, which recovers when you walk.',
  'Saw wood into planks (Tab → Crafting). Planks build floors, walls and roofs.',
  'Tools wear out. Watch the durability bar and craft a replacement in time.',
  'Follow the Journal (J) to unlock the workbench, storage and better tools.',
  'Find the fresh water spring — you can drink there and fill empty bottles (Q).',
  'Raw crab can make you sick. Cook it at a campfire first.',
  'Walls snap to the edges of wooden floors. Press R to rotate a piece before placing it.',
  'A Stone Axe chops trees twice as fast as your hammer.',
  'Nights are dark. Light a campfire or carry a torch.',
  'Look for sandstone ruins. Some hold forgotten treasure.',
  'Storage boxes keep your loot safe. Build one near your shelter.',
  'Sleep in a shelter at night to skip to morning.',
  'Survive longer to unlock new islands.',
];

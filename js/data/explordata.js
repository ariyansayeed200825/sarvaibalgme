/* =========================================================
   Parts 25 + 26: exploration data — shared by the client and
   the server (pure data + pure functions, no DOM).
   - new world places (abandoned settlements, ancient ruins,
     dense forests, resource-rich areas, hidden places, lakes
     and rivers) and their names per island
   - underwater sites, sea plants, underwater resources
   - marine life
   - cave interiors (entered through the existing caves)
   - exploration equipment (items, recipes)
   - treasure (sites, clues, maps, loot tables)
   - dynamic exploration missions (XMission: generator,
     validator and reward formula used by both sides)
   - exploration world events
   ========================================================= */

/* ---------------- items ---------------- */
Object.assign(ITEMS, defineItems({
  diving_mask: { name: 'Diving Mask', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'divingMaskItem', desc: 'Clear vision underwater: you see much farther below the surface.', props: { slot: 'head', durability: 500, stats: { vision: 1 }, look: { goggles: 0x2a9ac0 } } },
  swim_fins: { name: 'Swim Fins', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'finsItem', desc: 'Swim and dive 40 % faster. Wears down while swimming.', props: { slot: 'feet', durability: 500, stats: { swim: 0.4 } } },
  oxygen_tank: { name: 'Oxygen Tank', category: 'equipment', type: 'accessory', stack: 1, rarity: 'rare', model: 'oxygenTankItem', desc: 'Worn as an accessory: +60 seconds of air underwater. Air is used up as durability.', props: { slot: 'accessory', durability: 600, stats: { oxygen: 60 } } },
  dive_light: { name: 'Dive Light', category: 'equipment', type: 'accessory', stack: 1, rarity: 'uncommon', model: 'diveLightItem', desc: 'Accessory lamp that lights up underwater and in caves. The battery drains while it shines.', props: { slot: 'accessory', durability: 900, stats: {}, diveLight: true } },
  wetsuit: { name: 'Wetsuit', category: 'clothing', type: 'clothing', stack: 1, rarity: 'uncommon', model: 'wetsuitItem', desc: 'Keeps you warm in the water (no cold while diving) and a little faster.', props: { slot: 'body', durability: 400, stats: { swim: 0.1, cold: 4 }, look: { shirt: 0x1a2a3a } } },
  shovel: { name: 'Shovel', category: 'tool', type: 'tool', stack: 1, model: 'shovelItem', desc: 'Dig up buried treasure where a map or clue marks the spot.', props: { toolType: 'shovel', durability: 60, gather: { wood: 0, stone: 0, scrap: 0 } } },
  spyglass: { name: 'Spyglass', category: 'tool', type: 'misc', stack: 1, rarity: 'uncommon', model: 'spyglassItem', desc: 'Use it to scan the horizon: marks the nearest unknown place within 140 m on your map.', props: { durability: 25, xuse: 'spyglass' } },
  dry_bag: { name: 'Dry Bag', category: 'equipment', type: 'equipment', stack: 1, rarity: 'uncommon', model: 'dryBagItem', desc: 'Waterproof explorer bag: +4 slots and +18 kg carry.', props: { slot: 'back', bagSlots: 4, carry: 18, tier: 2 } },
  treasure_map: { name: 'Treasure Map', category: 'collectible', type: 'treasure', stack: 5, rarity: 'rare', model: 'treasureMapItem', desc: 'Use it on an island to mark one buried treasure on your map. Dig there with a shovel.', props: { xuse: 'treasure_map' } },
  seaweed: { name: 'Seaweed', category: 'food', type: 'food', stack: 20, model: 'seaweedItem', desc: 'Salty, chewy and filling enough. Also a crafting fiber.', props: { eat: { hunger: 6, thirst: -2 } } },
  coral_fragment: { name: 'Coral Fragment', category: 'material', type: 'material', stack: 20, rarity: 'uncommon', model: 'coralItem', desc: 'Hard, colourful coral. Used for diving gear and decorations.' },
  pearl: { name: 'Pearl', category: 'collectible', type: 'treasure', stack: 20, rarity: 'rare', model: 'pearlItem', desc: 'A lustrous pearl from an oyster. Traders pay well for it.' },
  crystal_shard: { name: 'Cave Crystal', category: 'material', type: 'material', stack: 20, rarity: 'uncommon', model: 'crystalItem', desc: 'Glowing crystal from deep caves. Crafting material for lights and lenses.' },
  cave_mushroom: { name: 'Cave Mushroom', category: 'food', type: 'food', stack: 20, model: 'mushroomItem', desc: 'Grows in damp caves. Edible raw.', props: { eat: { hunger: 8, thirst: 1 } } },
  ancient_coin: { name: 'Ancient Coin', category: 'collectible', type: 'treasure', stack: 50, rarity: 'rare', model: 'ancientCoinItem', desc: 'Old gold coin from a lost civilisation. Valuable to collectors and traders.' },
}));
Object.assign(ITEM_META, { diving_mask: { w: 0.5, v: 45 }, swim_fins: { w: 0.8, v: 40 }, oxygen_tank: { w: 4, v: 120 }, dive_light: { w: 0.6, v: 60 }, wetsuit: { w: 1.5, v: 50 }, shovel: { w: 2, v: 25 }, spyglass: { w: 0.5, v: 55 }, dry_bag: { w: 0.8, v: 60 }, treasure_map: { w: 0.05, v: 80 },
  seaweed: { w: 0.1, v: 2 }, coral_fragment: { w: 0.3, v: 8 }, pearl: { w: 0.02, v: 45 }, crystal_shard: { w: 0.3, v: 12 }, cave_mushroom: { w: 0.1, v: 3 }, ancient_coin: { w: 0.02, v: 30 } });
STAT_INFO.vision = { name: 'Underwater vision', fmt: () => 'see far underwater' };
STAT_INFO.swim = { name: 'Swim speed', fmt: (v) => `+${Math.round(v * 100)} %` };
STAT_INFO.oxygen = { name: 'Air underwater', fmt: (v) => `+${v} s` };
RECIPES.push(
  { id: 'diving_mask', out: 'diving_mask', qty: 1, cost: { bottle_empty: 2, rope: 1, fiber: 3 }, time: 3, cat: 'Exploration', station: 'workbench' },
  { id: 'swim_fins', out: 'swim_fins', qty: 1, cost: { tire: 1, rope: 2 }, time: 3, cat: 'Exploration', station: 'workbench' },
  { id: 'swim_fins_coral', out: 'swim_fins', qty: 1, cost: { scrap: 3, coral_fragment: 3, rope: 2 }, time: 3, cat: 'Exploration', station: 'workbench' },
  { id: 'oxygen_tank', out: 'oxygen_tank', qty: 1, cost: { metal_plate: 3, scrap: 5, rope: 1 }, time: 5, cat: 'Exploration', station: 'workbench' },
  { id: 'dive_light', out: 'dive_light', qty: 1, cost: { flashlight: 1, bottle_empty: 1, rope: 1 }, time: 3, cat: 'Exploration', station: 'workbench' },
  { id: 'dive_light_crystal', out: 'dive_light', qty: 1, cost: { crystal_shard: 3, bottle_empty: 1, scrap: 2 }, time: 3, cat: 'Exploration', station: 'workbench' },
  { id: 'wetsuit', out: 'wetsuit', qty: 1, cost: { tire: 1, fiber: 6, rope: 2 }, time: 4, cat: 'Exploration', station: 'workbench' },
  { id: 'shovel', out: 'shovel', qty: 1, cost: { wood: 4, scrap: 3, rope: 1 }, time: 2, cat: 'Exploration' },
  { id: 'spyglass', out: 'spyglass', qty: 1, cost: { bottle_empty: 2, metal_plate: 1, rope: 1 }, time: 3, cat: 'Exploration', station: 'workbench' },
  { id: 'spyglass_crystal', out: 'spyglass', qty: 1, cost: { crystal_shard: 2, scrap: 2, rope: 1 }, time: 3, cat: 'Exploration', station: 'workbench' },
  { id: 'dry_bag', out: 'dry_bag', qty: 1, cost: { seaweed: 8, fiber: 6, rope: 3 }, time: 4, cat: 'Exploration', station: 'workbench' },
);

/* ---------------- loot tables ---------------- */
Object.assign(LOOT_TABLES, {
  sunken_crate: { rolls: [2, 3], items: [['scrap', 2, 4, 10], ['rope', 1, 3, 8], ['gold', 1, 2, 5], ['ancient_coin', 1, 3, 5], ['metal_plate', 1, 1, 4], ['car_battery', 1, 1, 1], ['oxygen_tank', 1, 1, 0.6], ['treasure_map', 1, 1, 1.2], ['pearl', 1, 1, 2]] },
  cave_cache: { rolls: [2, 3], items: [['iron_ore', 2, 4, 10], ['crystal_shard', 1, 3, 9], ['gold', 1, 2, 5], ['flint', 1, 3, 6], ['ancient_coin', 1, 2, 3], ['miner_helmet', 1, 1, 0.8], ['treasure_map', 1, 1, 1], ['dive_light', 1, 1, 0.6]] },
  treasure_land: { rolls: [3, 4], items: [['gold', 3, 6, 10], ['ancient_coin', 2, 5, 9], ['rope', 2, 4, 5], ['repair_kit', 1, 2, 5], ['metal_plate', 1, 3, 5], ['bandage', 2, 3, 5], ['pearl', 1, 2, 3], ['lucky_charm', 1, 1, 1], ['golden_idol', 1, 1, 0.6], ['spyglass', 1, 1, 1.2]] },
  treasure_sea: { rolls: [3, 4], items: [['pearl', 2, 4, 10], ['ancient_coin', 2, 5, 9], ['gold', 2, 5, 8], ['coral_fragment', 2, 4, 6], ['oxygen_tank', 1, 1, 1], ['swim_fins', 1, 1, 1.5], ['captains_compass', 1, 1, 0.3], ['treasure_map', 1, 1, 1]] },
  xdebris: { rolls: [2, 3], items: [['planks', 2, 4, 10], ['rope', 1, 3, 8], ['scrap', 2, 4, 8], ['nails', 2, 4, 6], ['bottle_empty', 1, 2, 6], ['treasure_map', 1, 1, 1], ['metal_plate', 1, 1, 3]] },
});
LOOT_TABLES.loc_secret.items.push(['treasure_map', 1, 1, 2]);
LOOT_TABLES.chest.items.push(['treasure_map', 1, 1, 1]);

/* ---------------- resources (underwater and caves) ---------------- */
Object.assign(RES_TYPES, {
  kelp: { verb: 'Harvest', item: 'seaweed', amount: [2, 3], respawn: 24, sfx: 'pickup', radius: 0, plant: true },
  coral: { verb: 'Break off', item: 'coral_fragment', amount: [1, 2], respawn: 72, sfx: 'stone', radius: 0 },
  oyster: { verb: 'Pry open', item: 'shell', amount: [1, 1], respawn: 48, sfx: 'pickup', radius: 0, bonus: ['pearl', 0.18] },
  sunken: { verb: 'Search', loot: true, respawn: 0, sfx: 'door', radius: 0 },
  crystal: { verb: 'Mine', item: 'crystal_shard', amount: [1, 2], respawn: 96, sfx: 'stone', radius: 0 },
  mushroom: { verb: 'Pick', item: 'cave_mushroom', amount: [1, 2], respawn: 36, sfx: 'pickup', radius: 0, plant: true },
});

/* ---------------- world places ---------------- */
Object.assign(LOC_TYPES, {
  settlement: { icon: '🏚', label: 'Abandoned settlement', radius: 15 },
  oldruins: { icon: '🏛', label: 'Ancient ruins', radius: 14 },
  forest: { icon: '🌲', label: 'Dense forest', radius: 18 },
  resfield: { icon: '⛏', label: 'Resource-rich area', radius: 14 },
  hidden: { icon: '✦', label: 'Hidden place', radius: 5, hidden: true },
  lake: { icon: '🏞', label: 'Lake', radius: 16 },
  river: { icon: '〰', label: 'River', radius: 10 },
  // underwater
  sea_wreck: { icon: '⚓', label: 'Sunken ship', radius: 12, under: true },
  sea_ruins: { icon: '🏺', label: 'Sunken ruins', radius: 12, under: true },
  sea_cave: { icon: '🌀', label: 'Underwater cave', radius: 9, under: true },
  sea_lab: { icon: '🛰', label: 'Abandoned underwater station', radius: 11, under: true },
  reef: { icon: '🪸', label: 'Coral reef', radius: 14, under: true },
  // inside a cave
  cave_deep: { icon: '💎', label: 'Deep cave chamber', radius: 4, inCave: true },
});
const UNDER_TYPES = ['sea_wreck', 'sea_ruins', 'sea_cave', 'sea_lab', 'reef'];
const XLOC_TYPES = ['settlement', 'oldruins', 'forest', 'resfield', 'hidden', 'lake', 'river', ...UNDER_TYPES];
/* names per island; rewards scale with the island tier */
const XLOC_NAMES = {
  desert: { settlement: 'Dune Hamlet', oldruins: 'Sunstone Colonnade', forest: 'Palm Thicket', resfield: 'Scrap Flats', hidden: 'Sand-Buried Door', lake: 'Mirage Lake', river: 'Dry Wash Creek', sea_wreck: 'Wreck of the Marisol', sea_ruins: 'Drowned Obelisks', sea_cave: 'Blue Hollow', sea_lab: 'Station Coral-1', reef: 'Sunlit Reef', cave_deep: 'Sandstone Depths' },
  jungle: { settlement: 'Vine-Choked Village', oldruins: 'Serpent Steps', forest: 'Green Cathedral', resfield: 'Herb Terraces', hidden: 'Waterfall Nook', lake: 'Jade Lagoon', river: 'Monkey River', sea_wreck: 'Wreck of the Tamarind', sea_ruins: 'Sunken Shrine', sea_cave: 'Grotto of Echoes', sea_lab: 'Hydrolab Verde', reef: 'Parrotfish Reef', cave_deep: 'Root Hollow' },
  mountain: { settlement: 'Miners’ Row', oldruins: 'Watchers’ Arch', forest: 'Old Pine Stand', resfield: 'Ore Scree', hidden: 'Hermit’s Ledge', lake: 'Glacier Tarn', river: 'Cold Run', sea_wreck: 'Ore Barge Wreck', sea_ruins: 'Fallen Pier Stones', sea_cave: 'Kelp Chimney', sea_lab: 'Depth Station North', reef: 'Kelp Forest', cave_deep: 'Iron Vault' },
  forgotten: { settlement: 'Lost Quarter', oldruins: 'Hall of Faces', forest: 'Whispering Grove', resfield: 'Relic Field', hidden: 'The Sealed Gate', lake: 'Moon Pool', river: 'Ghost Stream', sea_wreck: 'Galleon Graveyard', sea_ruins: 'Drowned Plaza', sea_cave: 'Tidal Sanctum', sea_lab: 'Archive Dome', reef: 'Statue Reef', cave_deep: 'Ancestor Crypt' },
  snow: { settlement: 'Whaler’s Huts', oldruins: 'Frost Menhirs', forest: 'Snowbound Pines', resfield: 'Ice Quarry', hidden: 'Ice Crevasse', lake: 'Frozen Mere', river: 'Meltwater Brook', sea_wreck: 'Icebreaker Wreck', sea_ruins: 'Sunken Cairns', sea_cave: 'Ice Throat', sea_lab: 'Polar Lab Sigma', reef: 'Cold Reef', cave_deep: 'Crystal Ice Hall' },
  danger: { settlement: 'Ashen Outpost', oldruins: 'Obsidian Altar', forest: 'Charred Woods', resfield: 'Sulfur Vents', hidden: 'Lava Tube Gap', lake: 'Steaming Pool', river: 'Black Creek', sea_wreck: 'Wreck of the Cinder', sea_ruins: 'Basalt Columns', sea_cave: 'Vent Cavern', sea_lab: 'Geo Station Ember', reef: 'Thermal Reef', cave_deep: 'Magma Chamber' },
};
const XLOC_REWARD = {
  settlement: { xp: 70, coins: 50 }, oldruins: { xp: 90, coins: 60, items: { ancient_coin: 2 } }, forest: { xp: 40 }, resfield: { xp: 50 }, hidden: { xp: 120, coins: 100, items: { ancient_coin: 3 } },
  lake: { xp: 40 }, river: { xp: 30 }, sea_wreck: { xp: 110, coins: 80 }, sea_ruins: { xp: 110, coins: 70, items: { ancient_coin: 2 } }, sea_cave: { xp: 120, coins: 60 }, sea_lab: { xp: 140, coins: 100 }, reef: { xp: 60, items: { coral_fragment: 2 } },
  cave_deep: { xp: 100, coins: 60, items: { crystal_shard: 2 } },
};
const XLOC_LOOT = { settlement: 'loc_camp', oldruins: 'loc_secret', hidden: 'loc_secret', sea_wreck: 'sunken_crate', sea_ruins: 'sunken_crate', sea_cave: 'sunken_crate', sea_lab: 'sunken_crate', cave_deep: 'cave_cache' };

/* ---------------- diving ---------------- */
const DIVE = {
  air: 35,               // seconds of breath without a tank
  swimSpeed: 2.4,        // m/s on the surface
  diveSpeed: 2.0,        // m/s underwater (horizontal and vertical)
  surfaceY: -1.15,       // player feet height while floating at the surface (water level 0)
  drownDamage: 6,        // health per second with no air left
  visibility: { base: 16, mask: 34 },  // metres underwater
  deepPerMetre: 0.04,    // extra air use per metre of depth
  coldWater: { snow: 1.6, mountain: 1.25 }, // body cools faster in cold seas (wetsuit protects)
};
/* sea plants, rocks and underwater resources are placed between these depths */
const SEABED = { min: -1.6, max: -15, kelp: 70, coral: 45, rocks: 50, oyster: 9, kelpRes: 14, coralRes: 10 };

/* ---------------- marine life ---------------- */
const MARINE = {
  reefish: { name: 'Reef Fish', icon: '🐠', count: 6, school: [5, 9], depth: [-2, -9], speed: 1.6, col: [0xf0a030, 0x3aa0e0, 0xe85a8a, 0xf0e040], len: 0.28, flee: 4, info: 'Colourful schools that dart away when you come close.' },
  turtle: { name: 'Sea Turtle', icon: '🐢', count: 2, school: [1, 1], depth: [-1.5, -8], speed: 0.9, col: [0x6a7a3a], len: 0.9, flee: 0, glide: true, info: 'Glides slowly over the reef and comes up to breathe.' },
  dolphin: { name: 'Dolphin', icon: '🐬', count: 1, school: [2, 4], depth: [-0.6, -4], speed: 5.5, col: [0x7a8a9a], len: 2.0, flee: 0, surface: true, offshore: true, info: 'Playful pods that swim fast offshore and leap from the waves.' },
  manta: { name: 'Manta Ray', icon: '🦈', count: 1, school: [1, 1], depth: [-4, -12], speed: 1.4, col: [0x2a3040], len: 2.4, flee: 0, glide: true, offshore: true, info: 'A huge, gentle ray gliding over deep water.' },
  jelly: { name: 'Jellyfish', icon: '🪼', count: 3, school: [2, 4], depth: [-1.5, -7], speed: 0.3, col: [0xe0a0f0, 0xa0d8f0], len: 0.5, flee: 0, sting: 4, drift: true, info: 'Drifts with the current. Touching one stings (−4 health).' },
  shark: { name: 'Reef Shark', icon: '🦈', count: 1, school: [1, 1], depth: [-3, -12], speed: 2.4, col: [0x8a9aa8], len: 1.8, flee: 0, offshore: true, patrol: true, bite: 12, info: 'Patrols deep water. Keeps its distance — unless you are badly hurt (below 30 % health).' },
};
const MARINE_ISLAND = { desert: ['reefish', 'turtle', 'dolphin', 'jelly', 'manta'], jungle: ['reefish', 'turtle', 'dolphin', 'manta', 'jelly'], mountain: ['reefish', 'dolphin', 'shark', 'jelly'], forgotten: ['reefish', 'turtle', 'manta', 'shark', 'jelly'], snow: ['reefish', 'dolphin', 'shark'], danger: ['reefish', 'shark', 'jelly'] };
const MARINE_RANGE = { active: 70, think: 0.25 }; // animals beyond 70 m are not simulated or drawn

/* ---------------- cave interiors ---------------- */
const CAVE = {
  pocketX: 640,          // interiors are built far outside the island, below sea level, and entered by fading in/out
  pocketY: -60,
  spacing: 80,
  chambers: 3,           // entrance hall → tunnel → deep chamber
  fog: { col: [0.06, 0.05, 0.05], near: 4, far: 34 },
  amb: { sky: [0.07, 0.07, 0.08], ground: [0.03, 0.025, 0.02], sun: [0.02, 0.02, 0.02] },
};

/* ---------------- treasure ---------------- */
const TREASURE = { landSites: 3, seaSites: 1, clues: 2, digTime: 3, mapPrice: 90 };

/* ---------------- dynamic exploration missions ----------------
   Templates are picked only when they can actually be completed now (the target exists, is reachable
   and is not done yet), never twice at the same time, and with the reward shown before you accept. */
const XM_TEMPLATES = {
  island: { name: 'New Horizons', icon: '🏝', kind: 'visit', desc: 'Sail to {target} and set foot on it.', reward: { xp: 220, coins: 150 }, minLevel: 3, sp: true },
  hidden: { name: 'Hidden Places', icon: '✦', kind: 'discover', desc: 'Find {target} on {island}. Look for clues near the island’s landmarks.', reward: { xp: 140, coins: 90 }, minLevel: 1 },
  cave: { name: 'Into the Dark', icon: '🕳', kind: 'discover', desc: 'Go inside {target} and reach its deepest chamber. Bring a light.', reward: { xp: 160, coins: 100 }, minLevel: 1 },
  underwater: { name: 'Beneath the Waves', icon: '🌊', kind: 'discover', desc: 'Dive down and discover {target}.', reward: { xp: 150, coins: 110 }, minLevel: 1 },
  settlement: { name: 'Ghost Town', icon: '🏚', kind: 'discover', desc: 'Visit {target} and see what the settlers left behind.', reward: { xp: 110, coins: 70 }, minLevel: 1 },
  place: { name: 'Off the Map', icon: '🧭', kind: 'discover', desc: 'Discover {target} ({type}).', reward: { xp: 90, coins: 60 }, minLevel: 1 },
  rare: { name: 'Rare Finds', icon: '💎', kind: 'collect', desc: 'Collect {goal}× {item}.', reward: { xp: 120, coins: 80 }, minLevel: 2 },
  treasure: { name: 'X Marks the Spot', icon: '💰', kind: 'dig', desc: 'Dig up {goal} buried treasure with a shovel.', reward: { xp: 180, coins: 120 }, minLevel: 2 },
  survey: { name: 'Survey Expedition', icon: '🗺', kind: 'count', desc: 'Discover {goal} new places (any island).', reward: { xp: 160, coins: 100 }, minLevel: 2 },
  marine: { name: 'Ocean Watch', icon: '🐬', kind: 'observe', desc: 'Spot {goal} different kinds of sea animals underwater or from the shore.', reward: { xp: 100, coins: 60 }, minLevel: 1 },
};
const XM_RARE_ITEMS = { pearl: [2, 4], coral_fragment: [4, 8], crystal_shard: [3, 6], seaweed: [8, 14], ancient_coin: [3, 6] };
const XM = { offers: 3, active: 3, refreshHours: 24, expireHours: 72, levelBonus: 0.06, sharedBonus: 0.25 };
const XMission = {
  /* reward shown before accepting (the server computes the same numbers) */
  reward(tpl, level, goal, shared) {
    const T = XM_TEMPLATES[tpl];
    if (!T) return null;
    const lv = Math.max(1, Math.min(50, Math.floor(level || 1)));
    const k = (1 + XM.levelBonus * (lv - 1)) * (T.kind === 'collect' || T.kind === 'count' ? 1 + Math.max(0, (goal || 1) - 3) * 0.05 : 1) * (shared ? 1 + XM.sharedBonus : 1);
    return { xp: Math.round(T.reward.xp * k), coins: Math.round(T.reward.coins * k) };
  },
  /* the shape of a mission (shared validator: templates, targets and goals must be sane) */
  valid(m) {
    const T = m && XM_TEMPLATES[m.tpl];
    if (!T) return 'Unknown mission';
    if (typeof m.id !== 'string' || m.id.length > 60) return 'Bad mission id';
    const goal = Math.floor(m.goal);
    if (!(goal >= 1 && goal <= 20)) return 'Bad goal';
    if (T.kind === 'collect' && !XM_RARE_ITEMS[m.item]) return 'Bad item';
    if (T.kind === 'collect') { const [a, b] = XM_RARE_ITEMS[m.item]; if (goal < a || goal > b) return 'Bad goal'; }
    if (['discover', 'visit'].includes(T.kind) && (typeof m.target !== 'string' || !/^[a-z0-9_:-]{2,40}$/.test(m.target))) return 'Bad target';
    if (T.kind === 'visit' && !ISLANDS.some((i) => i.id === m.target)) return 'Bad island';
    return null;
  },
  /* candidate missions that can be completed right now. ctx = { level, island, islandName, places:[{id,name,type,found}], unvisited:[{id,name}],
     hasShovel, treasureLeft, active:[keys], done:[keys], sp } */
  candidates(ctx) {
    const out = [], lv = ctx.level || 1, key = (m) => m.tpl + ':' + (m.target || m.item || '');
    const add = (m) => { const T = XM_TEMPLATES[m.tpl]; if (lv < T.minLevel) return; const k = key(m); if (ctx.active.includes(k) || ctx.done.includes(k)) return; m.key = k; out.push(m); };
    if (ctx.sp) for (const i of ctx.unvisited || []) add({ tpl: 'island', target: i.id, targetName: i.name, goal: 1 });
    for (const p of ctx.places || []) {
      if (p.found) continue;
      const tpl = p.type === 'hidden' || p.type === 'secret' ? 'hidden' : p.type === 'cave_deep' ? 'cave' : UNDER_TYPES.includes(p.type) ? 'underwater' : p.type === 'settlement' ? 'settlement' : 'place';
      add({ tpl, target: p.id, targetName: p.name, type: p.type, goal: 1, island: ctx.island });
    }
    for (const it in XM_RARE_ITEMS) if (ctx.sources ? ctx.sources[it] : true) add({ tpl: 'rare', item: it, goal: XM_RARE_ITEMS[it][0] });
    if (ctx.treasureLeft > 0) add({ tpl: 'treasure', item: 'dig', goal: 1 });
    if ((ctx.undiscovered || 0) >= 3) add({ tpl: 'survey', item: 'places', goal: 3 });
    if ((ctx.marineLeft || 0) >= 2) add({ tpl: 'marine', item: 'kinds', goal: 2 });
    return out;
  },
  /* pick a few offers deterministically from the candidates (rng from the day and the player), mixing kinds */
  offers(ctx, rng, n = XM.offers) {
    const c = XMission.candidates(ctx), picked = [], kinds = new Set();
    while (picked.length < n && c.length) {
      let i = Math.floor(rng() * c.length);
      for (let k = 0; k < c.length && kinds.has(c[i].tpl) && kinds.size < 5; k++) i = (i + 1) % c.length;
      const m = c.splice(i, 1)[0];
      if (m.tpl === 'rare') { const [a, b] = XM_RARE_ITEMS[m.item]; m.goal = a + Math.floor(rng() * (b - a + 1)); }
      kinds.add(m.tpl);
      picked.push(m);
    }
    return picked;
  },
  describe(m) {
    const T = XM_TEMPLATES[m.tpl];
    return T.desc.replace('{target}', m.targetName || m.target || '').replace('{island}', m.islandName || m.island || '').replace('{goal}', m.goal).replace('{type}', m.type ? (LOC_TYPES[m.type] || {}).label || m.type : '').replace('{item}', m.item && ITEMS[m.item] ? ITEMS[m.item].name : '');
  },
};

/* ---------------- exploration world events ---------------- */
Object.assign(EVENT_TYPES, {
  pod: { name: 'Dolphin Pod Sighting', icon: '🐬', weight: 1.4, cooldown: 30, hours: 2.5 },
  debris: { name: 'Washed-up Wreckage', icon: '🪵', weight: 1.6, cooldown: 30, hours: 6 },
  bloom: { name: 'Glowing Tide', icon: '✨', weight: 1, cooldown: 40, hours: 4, night: true },
  xoffer: { name: 'Special Expedition', icon: '🧭', weight: 1, cooldown: 36, hours: 8 },
});
const XEVENT_REWARD = { pod: { xp: 70, coins: 40 }, debris: { xp: 30 }, bloom: { xp: 50 }, xoffer: { xp: 0 } };
/* clan exploration event (server, shared worlds): clan members discover places together before the deadline */
const CLAN_XEVENT = { goal: 4, minutes: 40, clanXp: 160, reward: { xp: 120, coins: 80 }, cooldownMin: 90 };

/* ---------------- progression links ---------------- */
if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'a_diver', cat: 'Exploration', name: 'Deep Diver', desc: 'Discover 3 underwater sites', goal: 3, val: (C) => C.s.found_under || 0, badge: '🌊', reward: { xp: 220, coins: 140, gems: 15 } },
  { id: 'a_treasure', cat: 'Exploration', name: 'Treasure Hunter', desc: 'Dig up 3 treasures', goal: 3, val: (C) => C.s.treasures_dug || 0, badge: '💰', reward: { xp: 250, coins: 160, gems: 15 } },
  { id: 'a_caveDeep', cat: 'Exploration', name: 'Into the Depths', desc: 'Reach the deep chamber of 2 caves', goal: 2, val: (C) => C.s.found_cave_deep || 0, badge: '💎', reward: { xp: 200, coins: 120, gems: 10 } },
  { id: 'a_xmission', cat: 'Exploration', name: 'Expedition Leader', desc: 'Complete 5 exploration missions', goal: 5, val: (C) => C.s.xmissions_done || 0, badge: '🧭', reward: { xp: 260, coins: 180, gems: 20 } },
  { id: 'a_marine', cat: 'Exploration', name: 'Marine Biologist', desc: 'Record 5 kinds of sea animals', goal: 5, val: (C) => C.s.marine_kinds || 0, badge: '🐬', reward: { xp: 180, coins: 100, gems: 10 } },
);
/* explorer cosmetics (given by treasure and missions; no new unlock rule needed) */
if (typeof _COS_LIST !== 'undefined') {
  const add = (id, name, cat, slot, rar, icon, v, desc) => { if (COSMETIC_BY_ID[id]) return; const c = { id, name, cat, slot, rarity: rar, icon, v, unlock: { t: 'treasure' }, desc }; _COS_LIST.push(c); COSMETIC_BY_ID[id] = c; };
  add('shirt_diver', 'Diver’s Wetsuit Top', 'outfits', 'shirt', 'rare', '🤿', { shirt: 0x1f3448, trim: 0x2ab0c0 }, 'Found in buried treasure or earned on expeditions.');
  add('pants_diver', 'Diver’s Wetsuit Legs', 'outfits', 'pants', 'rare', '🤿', { pants: 0x1f3448 }, 'Found in buried treasure or earned on expeditions.');
  add('shirt_cartographer', 'Cartographer’s Coat', 'outfits', 'shirt', 'epic', '🗺', { shirt: 0x6a4a2a, trim: 0xd8b060, pat: 'pockets', pcol: 0x4a3218 }, 'Found in buried treasure or earned on expeditions.');
  add('back_treasure', 'Treasure Hunter’s Pack', 'backpacks', 'back', 'epic', '💰', { back: 'explorer', col: 0x8a6a2a }, 'Found in buried treasure.');
}
const XCOSMETICS = ['shirt_diver', 'pants_diver', 'shirt_cartographer', 'back_treasure'];

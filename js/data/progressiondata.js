/* =========================================================
   Part 12 — PLAYER PROGRESSION DATA (one place for all of it)
   XP values & caps, level formula, level rewards, skill tree,
   achievements (with titles, badges and rewards).
   Progression belongs to the player profile (it carries across
   worlds); every number here is read by the progression managers.
   ========================================================= */
const XP_CONFIG = {
  maxAward: 2500, // a single award larger than this is invalid
  // level n -> n+1 needs: base + growth * (n-1)^power  (approachable early, rewarding late)
  level: { base: 150, growth: 55, power: 1.3, max: 50 },
  // repeatable activities: XP per unit, and the activity category (daily cap below)
  stats: {
    wood: [1, 'gathering'], stone: [1, 'gathering'], fiber: [1, 'gathering'], branch: [1, 'gathering'], scrap: [2, 'gathering'], flint: [2, 'gathering'], coconut: [1, 'gathering'],
    iron_ore: [3, 'gathering'], clay: [1, 'gathering'], herbs: [2, 'gathering'], wild_herbs: [2, 'gathering'], ice: [1, 'gathering'], crystal: [4, 'gathering'], animal_hide: [3, 'gathering'],
    crafted: [8, 'crafting'], structures: [12, 'building'], upgrades: [15, 'building'], repaired: [4, 'building'],
    planted: [2, 'farming'], harvested: [6, 'farming'], meals_cooked: [6, 'farming'], animal_products: [4, 'farming'],
    npc_trades: [5, 'npc'], npc_friend_levels: [40, 'npc'], vehicle_repairs: [30, 'vehicles'], trips: [25, 'vehicles'], explored_cells: [0.25, 'exploration'],
  },
  // most XP one activity category can give per in-game day in one world (anti-farming)
  caps: { gathering: 220, crafting: 280, building: 340, farming: 300, combat: 300, npc: 180, vehicles: 220, exploration: 260, events: 500 },
  // one-time events (each key only ever pays once)
  once: { location: 40, secret: 60, island: 150, day: 40, story: 30 },
};
const levelNeed = (n) => Math.round(XP_CONFIG.level.base + XP_CONFIG.level.growth * Math.pow(n - 1, XP_CONFIG.level.power));
/* total XP needed to reach level L */
const levelStart = (L) => { let t = 0; for (let n = 1; n < L; n++) t += levelNeed(n); return t; };
function levelFromTotal(total) { let L = 1; while (L < XP_CONFIG.level.max && total >= levelStart(L + 1)) L++; return L; }

/* rewards for reaching a level (granted once; items, recipes, blueprints and charts are claimed in a world) */
const LEVEL_REWARDS = {
  2: { coins: 50, items: { rope: 4, bandage: 2 } },
  3: { items: { seed_carrot: 4, seed_potato: 4 }, note: 'Farming starter seeds' },
  4: { recipe: 'c_soup', note: 'Cooking recipe: Vegetable Soup' },
  5: { coins: 200, sp: 1, items: { blueprint_pack: 1 }, note: 'Backpack blueprint' },
  6: { items: { straw_hat: 1, sandals: 1 }, note: 'Cosmetic outfit' },
  7: { items: { medium_backpack: 1 }, note: 'Backpack upgrade' },
  8: { items: { seed_tomato: 4, seed_corn: 4 }, note: 'More crops' },
  9: { items: { iron_axe: 1 }, note: 'Equipment unlock' },
  10: { coins: 300, sp: 1, items: { blueprint_armor: 1 }, note: 'Armor blueprint' },
  12: { chart: 'mountain', note: 'Island access: Mountain Island chart' },
  13: { recipe: 'c_stew', note: 'Cooking recipe: Hunter\'s Stew' },
  14: { items: { iron_pickaxe: 1 }, note: 'Equipment unlock' },
  15: { coins: 400, sp: 1, items: { large_backpack: 1, shell_necklace: 1 }, note: 'Backpack upgrade & necklace' },
  18: { items: { leather_vest: 1, hiking_boots: 1 }, note: 'Explorer outfit' },
  20: { coins: 600, sp: 1, items: { lucky_charm: 1 }, note: 'Lucky charm' },
  22: { chart: 'snow', note: 'Island access: Snow Island chart' },
  25: { coins: 800, sp: 1, items: { advanced_backpack: 1 }, note: 'Advanced backpack' },
  30: { coins: 1000, sp: 1, items: { captains_compass: 1 } },
  35: { coins: 1200, sp: 1 }, 40: { coins: 1500, sp: 1 }, 45: { coins: 1800, sp: 1 }, 50: { coins: 2500, sp: 2 },
};
/* major quests that award a skill point (once per profile) */
const SP_QUESTS = ['ms_05', 'ms_10', 'ms_15', 'ms_20', 'ms_25'];

/* ---------------- skill tree ---------------- */
const SKILL_CATEGORIES = [
  ['survival', '❤ Survival'], ['gathering', '🪓 Gathering'], ['building', '🔨 Building'], ['farming', '🌾 Farming'], ['crafting', '🧰 Crafting'], ['exploration', '🧭 Exploration'],
];
/* each level costs `cost` points; tier-2 skills need player level and a tier-1 skill of the same tree */
const SKILLS = [
  { id: 's_hardy', cat: 'survival', name: 'Hardy', desc: 'Hunger and thirst drain 8% slower per level.', max: 3, cost: 1, req: {}, eff: (l) => `−${8 * l}% hunger & thirst drain` },
  { id: 's_wind', cat: 'survival', name: 'Second Wind', desc: 'Stamina recovers 15% faster per level.', max: 3, cost: 1, req: {}, eff: (l) => `+${15 * l}% stamina regeneration` },
  { id: 's_tough', cat: 'survival', name: 'Thick Skin', desc: 'Take 6% less damage per level.', max: 3, cost: 2, req: { level: 5, any: ['s_hardy', 's_wind'] }, eff: (l) => `−${6 * l}% damage taken` },
  { id: 's_weather', cat: 'survival', name: 'Weather-wise', desc: 'Environmental awareness: cold and wind penalties are halved per level.', max: 2, cost: 2, req: { level: 8, any: ['s_hardy', 's_wind'] }, eff: (l) => `−${50 * l}% cold & wind penalties` },
  { id: 'g_swing', cat: 'gathering', name: 'Strong Swing', desc: 'Tool efficiency: 20% chance per level to gather one extra resource.', max: 3, cost: 1, req: {}, eff: (l) => `${20 * l}% chance of +1 resource` },
  { id: 'g_care', cat: 'gathering', name: 'Tool Care', desc: 'Tools lose durability 15% less often per level.', max: 3, cost: 1, req: {}, eff: (l) => `${15 * l}% less tool wear` },
  { id: 'g_eye', cat: 'gathering', name: 'Keen Eye', desc: 'Resource discovery: bonus finds while gathering are 25% more likely per level.', max: 2, cost: 2, req: { level: 5, any: ['g_swing', 'g_care'] }, eff: (l) => `+${25 * l}% bonus-find chance` },
  { id: 'g_forager', cat: 'gathering', name: 'Forager', desc: 'Gathering unlocks: fiber, branches, coconuts and flint drop 30% more often per level.', max: 2, cost: 2, req: { level: 7, any: ['g_swing', 'g_care'] }, eff: (l) => `+${30 * l}% secondary drops` },
  { id: 'b_quick', cat: 'building', name: 'Quick Builder', desc: 'Construction is 15% faster per level.', max: 3, cost: 1, req: {}, eff: (l) => `+${15 * l}% build speed` },
  { id: 'b_sturdy', cat: 'building', name: 'Sturdy Frames', desc: 'New structures get 12% more health per level.', max: 3, cost: 1, req: {}, eff: (l) => `+${12 * l}% structure health` },
  { id: 'b_salvage', cat: 'building', name: 'Salvager', desc: 'Removing a structure refunds 15% more materials per level.', max: 2, cost: 2, req: { level: 6, any: ['b_quick', 'b_sturdy'] }, eff: (l) => `+${15 * l}% refund` },
  { id: 'b_mason', cat: 'building', name: 'Master Mason', desc: 'Advanced building: weather wear on your structures is 40% lower per level.', max: 2, cost: 2, req: { level: 10, any: ['b_quick', 'b_sturdy'] }, eff: (l) => `−${40 * l}% daily weather wear` },
  { id: 'f_thumb', cat: 'farming', name: 'Green Thumb', desc: '20% chance per level to harvest one extra crop.', max: 3, cost: 1, req: {}, eff: (l) => `${20 * l}% chance of +1 crop` },
  { id: 'f_hand', cat: 'farming', name: 'Farm Hand', desc: 'Farming progression: farm XP +25% per level (unlocks crops and plots sooner).', max: 3, cost: 1, req: {}, eff: (l) => `+${25 * l}% farm XP` },
  { id: 'f_seed', cat: 'farming', name: 'Seed Saver', desc: 'Farm expansion: 25% chance per level to get a seed back when harvesting.', max: 2, cost: 2, req: { level: 5, any: ['f_thumb', 'f_hand'] }, eff: (l) => `${25 * l}% chance of a seed back` },
  { id: 'f_rancher', cat: 'farming', name: 'Rancher', desc: 'Agricultural improvement: 25% chance per level of an extra animal product.', max: 2, cost: 2, req: { level: 8, any: ['f_thumb', 'f_hand'] }, eff: (l) => `${25 * l}% chance of +1 product` },
  { id: 'c_swift', cat: 'crafting', name: 'Swift Hands', desc: 'Crafting is 12% faster per level.', max: 3, cost: 1, req: {}, eff: (l) => `−${12 * l}% crafting time` },
  { id: 'c_thrift', cat: 'crafting', name: 'Thrifty', desc: '8% chance per level to get one ingredient back after crafting.', max: 3, cost: 1, req: {}, eff: (l) => `${8 * l}% chance of a refund` },
  { id: 'c_tinker', cat: 'crafting', name: 'Tinkerer', desc: 'Repair kits restore 25% more durability per level.', max: 2, cost: 2, req: { level: 6, any: ['c_swift', 'c_thrift'] }, eff: (l) => `+${25 * l}% repair` },
  { id: 'c_artisan', cat: 'crafting', name: 'Artisan', desc: 'Recipe unlocks: learn three efficient artisan recipes (rope, metal plates, bandages).', max: 1, cost: 3, req: { level: 10, any: ['c_swift', 'c_thrift'] }, eff: () => 'Artisan recipes unlocked' },
  { id: 'e_path', cat: 'exploration', name: 'Pathfinder', desc: 'Move 4% faster per level.', max: 3, cost: 1, req: {}, eff: (l) => `+${4 * l}% movement speed` },
  { id: 'e_carto', cat: 'exploration', name: 'Cartographer', desc: 'Map progression: reveal 25% more of the map around you per level.', max: 2, cost: 1, req: {}, eff: (l) => `+${25 * l}% map reveal radius` },
  { id: 'e_treasure', cat: 'exploration', name: 'Treasure Hunter', desc: 'Exploration rewards: discovering locations gives 25% more coins and XP per level.', max: 2, cost: 2, req: { level: 5, any: ['e_path', 'e_carto'] }, eff: (l) => `+${25 * l}% discovery rewards` },
  { id: 'e_nav', cat: 'exploration', name: 'Navigator', desc: 'New locations within reach: vehicles and boats burn 15% less fuel per level.', max: 2, cost: 2, req: { level: 8, any: ['e_path', 'e_carto'] }, eff: (l) => `−${15 * l}% fuel use` },
];

/* ---------------- achievements ----------------
   val(C) reads real data: C.s = lifetime stats (profile), C.p = progression record, C.level, C.social (server state) */
const ACH_CATS = ['Survival', 'Exploration', 'Building', 'Crafting', 'Farming', 'Wildlife', 'Combat', 'Quests', 'NPC', 'Vehicles', 'Multiplayer', 'Collection', 'Milestones'];
const st = (k) => (C) => C.s[k] || 0;
const ACHIEVEMENTS = [
  // Survival
  { id: 'a_day1', cat: 'Survival', name: 'First Sunrise', desc: 'Survive the first day', goal: 2, val: (C) => C.p.bestDay, badge: '🌅', reward: { xp: 40, coins: 20 } },
  { id: 'a_day10', cat: 'Survival', name: 'Ten Days Strong', desc: 'Reach Day 10 in a world', goal: 10, val: (C) => C.p.bestDay, badge: '🔥', title: 'Survivor', reward: { xp: 150, coins: 100 } },
  { id: 'a_day50', cat: 'Survival', name: 'Halfway Home', desc: 'Reach Day 50 in a world', goal: 50, val: (C) => C.p.bestDay, badge: '🏕', reward: { xp: 500, coins: 400, sp: 1 } },
  { id: 'a_day100', cat: 'Survival', name: 'One Hundred Days', desc: 'Complete 100 days', goal: 100, val: (C) => C.p.bestDay, badge: '👑', title: 'Master Survivor', reward: { xp: 1500, coins: 1500, sp: 2 } },
  { id: 'a_storm', cat: 'Survival', name: 'Weathered', desc: 'Survive 3 storms', goal: 3, val: st('storms_survived'), badge: '⛈', reward: { xp: 80 } },
  { id: 'a_seasons', cat: 'Survival', name: 'Four Seasons', desc: 'Live through all four seasons', goal: 4, val: st('seasons_seen'), badge: '🍂', reward: { xp: 400, coins: 200 } }, // Part 16
  { id: 'a_disaster', cat: 'Survival', name: 'Force of Nature', desc: 'Survive 3 natural events (floods, heatwaves, cold waves, fog, blizzards)', goal: 3, val: st('disasters_survived'), badge: '🌪', reward: { xp: 300, coins: 150 } }, // Part 16
  { id: 'a_lightning', cat: 'Survival', name: 'Storm Watcher', desc: 'See 25 lightning strikes', goal: 25, val: st('lightning_seen'), badge: '⚡', reward: { xp: 60 } }, // Part 16
  // Exploration
  { id: 'a_landmark', cat: 'Exploration', name: 'Landmark', desc: 'Discover your first landmark', goal: 1, val: st('discoveries'), badge: '🗿', reward: { xp: 30 } },
  { id: 'a_island2', cat: 'Exploration', name: 'Island Pioneer', desc: 'Explore a new island', goal: 2, val: (C) => C.p.islands.length, badge: '🏝', title: 'Island Pioneer', reward: { xp: 150, coins: 100 } },
  { id: 'a_hidden', cat: 'Exploration', name: 'Hidden Places', desc: 'Discover 3 hidden locations', goal: 3, val: st('secrets_found'), badge: '🗝', reward: { xp: 200, items: { captains_compass: 1 } } },
  { id: 'a_complete', cat: 'Exploration', name: 'Every Corner', desc: 'Discover every location on one island', goal: 1, val: (C) => C.p.islandsComplete.length, badge: '🗺', reward: { xp: 300, sp: 1 } },
  { id: 'a_explorer', cat: 'Exploration', name: 'Explorer', desc: 'Visit all six islands', goal: 6, val: (C) => C.p.islands.length, badge: '🧭', title: 'Explorer', reward: { xp: 800, coins: 600, sp: 1 } },
  { id: 'a_caver', cat: 'Exploration', name: 'Spelunker', desc: 'Discover 4 caves', goal: 4, val: st('found_cave'), badge: '🕳', reward: { xp: 200, coins: 120 } }, // Part 15
  { id: 'a_mapped', cat: 'Exploration', name: 'Cartographer', desc: 'Map 80% of an island', goal: 1, val: st('islands_mapped'), badge: '🗺', reward: { xp: 250, coins: 150 } }, // Part 15
  { id: 'a_mapped3', cat: 'Exploration', name: 'Map Maker', desc: 'Map 80% of three islands', goal: 3, val: st('islands_mapped'), badge: '🧭', reward: { xp: 600, sp: 1 } }, // Part 15
  { id: 'a_markers', cat: 'Exploration', name: 'Pathfinder', desc: 'Place 5 map markers', goal: 5, val: st('markers_placed'), badge: '📌', reward: { xp: 60 } }, // Part 15
  { id: 'a_loc25', cat: 'Exploration', name: 'Wayfinder', desc: 'Discover 25 locations', goal: 25, val: st('discoveries'), badge: '📍', reward: { xp: 250, sp: 1 } },
  // Building
  { id: 'a_shelter', cat: 'Building', name: 'A Roof Overhead', desc: 'Build your first shelter', goal: 1, val: st('built_shelter'), badge: '⛺', reward: { xp: 50 } },
  { id: 'a_base', cat: 'Building', name: 'Permanent Base', desc: 'Build 50 structures', goal: 50, val: st('structures'), badge: '🏠', title: 'Builder', reward: { xp: 300, coins: 200 } },
  { id: 'a_settle', cat: 'Building', name: 'Settlement', desc: 'Build 150 structures', goal: 150, val: st('structures'), badge: '🏘', reward: { xp: 700, coins: 500, sp: 1 } },
  { id: 'a_upgrade', cat: 'Building', name: 'Stronger Walls', desc: 'Upgrade 10 structures', goal: 10, val: st('upgrades'), badge: '🧱', reward: { xp: 150 } },
  // Crafting
  { id: 'a_craft1', cat: 'Crafting', name: 'Handmade', desc: 'Craft your first item', goal: 1, val: st('crafted'), badge: '🛠', reward: { xp: 30 } },
  { id: 'a_smith', cat: 'Crafting', name: 'Advanced Recipes', desc: 'Unlock the Smith milestone (metal plates)', goal: 1, val: (C) => (C.ach.includes('smith') ? 1 : 0), badge: '⚒', reward: { xp: 150, items: { repair_kit: 1 } } },
  { id: 'a_craft50', cat: 'Crafting', name: 'Craftsman', desc: 'Craft 50 items', goal: 50, val: st('crafted'), badge: '🧰', title: 'Craftsman', reward: { xp: 250, coins: 150 } },
  { id: 'a_craft250', cat: 'Crafting', name: 'Master Artisan', desc: 'Craft 250 items', goal: 250, val: st('crafted'), badge: '💎', reward: { xp: 800, sp: 1 } },
  // Farming
  { id: 'a_plant', cat: 'Farming', name: 'First Seed', desc: 'Plant your first crop', goal: 1, val: st('planted'), badge: '🌱', reward: { xp: 30, items: { seed_berry: 3 } } },
  { id: 'a_harvest', cat: 'Farming', name: 'Harvest Time', desc: 'Harvest 25 crops', goal: 25, val: st('harvested'), badge: '🧺', reward: { xp: 150 } },
  { id: 'a_farm', cat: 'Farming', name: 'Established Farm', desc: 'Reach farming level 3', goal: 180, val: st('farm_xp'), badge: '🚜', title: 'Farmer', reward: { xp: 300, coins: 200, recipe: 'c_pie' } },
  { id: 'a_cook', cat: 'Farming', name: 'Island Chef', desc: 'Cook 20 meals', goal: 20, val: st('meals_cooked'), badge: '🍲', reward: { xp: 150 } },
  // Combat (Part 21)
  { id: 'a_guard', cat: 'Combat', name: 'Steady Guard', desc: 'Block 25 attacks', goal: 25, val: st('blocks'), badge: '🛡', reward: { xp: 120 } },
  { id: 'a_dodge', cat: 'Combat', name: 'Light Feet', desc: 'Dodge 25 attacks', goal: 25, val: st('dodges'), badge: '💨', reward: { xp: 120 } },
  { id: 'a_combo', cat: 'Combat', name: 'One-Two-Three', desc: 'Finish 20 three-hit combos', goal: 20, val: st('combos'), badge: '👊', reward: { xp: 150 } },
  { id: 'a_spar1', cat: 'Combat', name: 'First Bout', desc: 'Win a sparring match', goal: 1, val: st('spar_wins'), badge: '🥊', reward: { xp: 100, coins: 50 } },
  { id: 'a_spar10', cat: 'Combat', name: 'Ring Veteran', desc: 'Win 10 sparring matches', goal: 10, val: st('spar_wins'), badge: '🏆', title: 'Champion', reward: { xp: 500, coins: 300, sp: 1 } },
  // Wildlife
  { id: 'a_predator', cat: 'Wildlife', name: 'Stand Your Ground', desc: 'Drive off a predator', goal: 1, val: st('predators_repelled'), badge: '🐺', reward: { xp: 60 } },
  { id: 'a_predator25', cat: 'Wildlife', name: 'Apex', desc: 'Drive off 25 predators', goal: 25, val: st('predators_repelled'), badge: '🦈', title: 'Hunter', reward: { xp: 400, sp: 1 } },
  { id: 'a_hides', cat: 'Wildlife', name: 'Tanner', desc: 'Collect 10 animal hides', goal: 10, val: st('animal_hide'), badge: '🦌', reward: { xp: 120 } },
  // Quests
  { id: 'a_quest1', cat: 'Quests', name: 'Helping Hand', desc: 'Complete a quest', goal: 1, val: st('quests'), badge: '📜', reward: { xp: 40 } },
  { id: 'a_quest25', cat: 'Quests', name: 'Reliable', desc: 'Complete 25 quests', goal: 25, val: st('quests'), badge: '📚', reward: { xp: 400, coins: 300 } },
  { id: 'a_story10', cat: 'Quests', name: 'Unravelling', desc: 'Complete 10 main story quests', goal: 10, val: st('main_quests'), badge: '📖', reward: { xp: 500, sp: 1 } },
  { id: 'a_daily10', cat: 'Quests', name: 'Daily Grind', desc: 'Finish 10 daily missions', goal: 10, val: st('dailies_done'), badge: '📅', reward: { xp: 200 } },
  // NPC
  { id: 'a_talk', cat: 'NPC', name: 'Good Listener', desc: 'Talk to survivors 15 times', goal: 15, val: st('npc_talks'), badge: '💬', reward: { xp: 80 } },
  { id: 'a_friends', cat: 'NPC', name: 'Trusted', desc: 'Raise survivors\' friendship 6 times', goal: 6, val: st('npc_friend_levels'), badge: '💛', title: 'Friend of the Islands', reward: { xp: 300 } },
  { id: 'a_trader', cat: 'NPC', name: 'Trader', desc: 'Trade with survivors 15 times', goal: 15, val: st('npc_trades'), badge: '⚖', reward: { xp: 200, coins: 150 } },
  // Vehicles
  { id: 'a_repair', cat: 'Vehicles', name: 'Mechanic', desc: 'Repair a vehicle', goal: 1, val: st('vehicle_repairs'), badge: '🔧', reward: { xp: 100 } },
  { id: 'a_vehicles', cat: 'Vehicles', name: 'Motor Pool', desc: 'Discover 3 different vehicles', goal: 3, val: (C) => C.p.vehicles.length, badge: '🚙', reward: { xp: 200 } },
  { id: 'a_sailor', cat: 'Vehicles', name: 'Sailor', desc: 'Make 5 boat trips between islands', goal: 5, val: st('trips'), badge: '⛵', title: 'Navigator', reward: { xp: 300 } },
  // Part 22
  { id: 'a_tire', cat: 'Vehicles', name: 'Pit Stop', desc: 'Patch or fit 3 tires', goal: 3, val: st('tires_patched'), badge: '🛞', reward: { xp: 120, coins: 40 } },
  { id: 'a_garage', cat: 'Vehicles', name: 'Safe and Sound', desc: 'Store a vehicle in a garage', goal: 1, val: st('garage_stores'), badge: '🅿', reward: { xp: 120 } },
  { id: 'a_paint', cat: 'Vehicles', name: 'Custom Job', desc: 'Paint or decorate a vehicle 3 times', goal: 3, val: (C) => (C.s.vehicle_paints || 0) + (C.s.vehicle_decor || 0), badge: '🎨', reward: { xp: 150, coins: 60 } },
  { id: 'a_road', cat: 'Vehicles', name: 'Road Trip', desc: 'Drive 5 km on land', goal: 5000, val: st('driven_m'), badge: '🛣', title: 'Road Warrior', reward: { xp: 300, coins: 120 } },
  { id: 'a_jump', cat: 'Vehicles', name: 'Airtime', desc: 'Land 5 vehicle jumps', goal: 5, val: st('vehicle_jumps'), badge: '🦘', reward: { xp: 150 } },
  { id: 'a_pedal', cat: 'Vehicles', name: 'Pedal Power', desc: 'Ride a bicycle or paddle a canoe 1 km', goal: 1000, val: (C) => (C.s.dist_bicycle || 0) + (C.s.dist_canoe || 0), badge: '🚲', reward: { xp: 200, coins: 80 } },
  // Multiplayer (validated on the server before it accepts them on your profile)
  { id: 'a_friend', cat: 'Multiplayer', mp: true, name: 'Not Alone', desc: 'Have a friend on the server', goal: 1, val: (C) => C.social.friends, badge: '🤝', reward: { xp: 50 } },
  { id: 'a_clan', cat: 'Multiplayer', mp: true, name: 'Clansman', desc: 'Belong to a clan', goal: 1, val: (C) => C.social.clan, badge: '🛡', reward: { xp: 80 } },
  { id: 'a_shared', cat: 'Multiplayer', name: 'Shared Shores', desc: 'Play in a shared world', goal: 1, val: st('mp_worlds'), badge: '🌐', reward: { xp: 80 } },
  { id: 'a_ptrade', cat: 'Multiplayer', name: 'Fair Deal', desc: 'Complete a trade with another player', goal: 1, val: st('player_trades'), badge: '🔁', reward: { xp: 80 } },
  // Collection
  { id: 'a_rare', cat: 'Collection', name: 'Lucky Find', desc: 'Find a rare item', goal: 1, val: st('rare_found'), badge: '✨', reward: { xp: 60 } },
  { id: 'a_epic', cat: 'Collection', name: 'Treasure', desc: 'Find an epic or legendary item', goal: 1, val: st('epic_found'), badge: '💠', reward: { xp: 200, items: { shell_necklace: 1 } } },
  { id: 'a_codex', cat: 'Collection', name: 'Collector', desc: 'Discover 60 different items', goal: 60, val: (C) => C.p.seen.length, badge: '🗃', title: 'Collector', reward: { xp: 300 } },
  { id: 'a_lore', cat: 'Collection', name: 'Keeper of Stories', desc: 'Record 15 story discoveries', goal: 15, val: st('story_discoveries'), badge: '📓', reward: { xp: 300, sp: 1 } },
  // Milestones
  { id: 'a_lv5', cat: 'Milestones', name: 'Getting Started', desc: 'Reach level 5', goal: 5, val: (C) => C.level, badge: '⭐', reward: { coins: 100 } },
  { id: 'a_lv10', cat: 'Milestones', name: 'Veteran', desc: 'Reach level 10', goal: 10, val: (C) => C.level, badge: '🌟', title: 'Veteran', reward: { coins: 300 } },
  { id: 'a_lv25', cat: 'Milestones', name: 'Legend', desc: 'Reach level 25', goal: 25, val: (C) => C.level, badge: '🏆', title: 'Legend', reward: { coins: 1000, sp: 1 } },
  { id: 'a_skills', cat: 'Milestones', name: 'Specialist', desc: 'Learn 10 skill levels', goal: 10, val: (C) => C.skillLevels, badge: '🎓', reward: { xp: 200 } },
  { id: 'a_ach20', cat: 'Milestones', name: 'Overachiever', desc: 'Unlock 20 achievements', goal: 20, val: (C) => C.achCount, badge: '🎖', reward: { xp: 400, sp: 1 } },
];
/* artisan recipes unlocked by the Artisan skill (real recipes, gated in CraftingManager) */
const SKILL_RECIPES = [
  { id: 'artisan_rope', out: 'rope', qty: 3, cost: { fiber: 4 }, time: 2, cat: 'Artisan', skill: 'c_artisan' },
  { id: 'artisan_plate', out: 'metal_plate', qty: 2, cost: { scrap: 5 }, time: 4, cat: 'Artisan', skill: 'c_artisan', station: 'workbench' },
  { id: 'artisan_bandage', out: 'bandage', qty: 3, cost: { fiber: 3, wild_herbs: 1 }, time: 2, cat: 'Artisan', skill: 'c_artisan' },
];
if (typeof RECIPES !== 'undefined') for (const r of SKILL_RECIPES) if (!RECIPES.some((x) => x.id === r.id)) RECIPES.push(r);

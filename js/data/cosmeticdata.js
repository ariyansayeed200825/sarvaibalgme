/* =========================================================
   Part 14 — cosmetic database (CosmeticDatabase data).
   Everything here is VISUAL ONLY: no item changes damage, speed,
   durability, gathering or any other gameplay number. Every item
   has a clear, fixed way to get it — no loot boxes, no random paid
   rewards, no real-money purchases (gems are earned by playing).
   Read by the client and by the server (ownership validation).
   ========================================================= */
const COS_RARITY = [
  { id: 'common', name: 'Common', color: '#b8c2cc' },
  { id: 'uncommon', name: 'Uncommon', color: '#5fd17a' },
  { id: 'rare', name: 'Rare', color: '#4aa8ff' },
  { id: 'epic', name: 'Epic', color: '#b36bff' },
  { id: 'legendary', name: 'Legendary', color: '#ffb02e' },
];
const COS_RARITY_BY = Object.fromEntries(COS_RARITY.map((r, i) => [r.id, { ...r, i }]));

/* currencies — all earned in play. "coins" and "gems" existed before Part 14; they now go through the CurrencyManager */
const CURRENCIES = {
  coins: { id: 'coins', name: 'Coins', icon: '◉', desc: 'Earned almost everywhere. Used for NPC trading, supplies and common cosmetics.' },
  gems: { id: 'gems', name: 'Gems', icon: '◆', desc: 'Earned from survival days, missions, chapters, islands, achievements, events, NPCs, building and hidden places. Gems cannot be bought.' },
};

/* how gems are earned (one-time keys and daily caps stop repeats from paying twice) */
const GEM_SOURCES = {
  day: 2, dayMilestones: { 10: 10, 25: 20, 50: 40, 75: 60, 100: 100 },
  chapter: 15, island: 25, islandComplete: 40, secret: 8, levelUp: 5,
  dailyMission: 3, groupMission: 5, event: 5, npcQuest: 4, npcLevel: 6, ending: 50,
  buildEvery: 10, buildGems: 4, upgradeEvery: 5, upgradeGems: 3,
  caps: { dailyMission: 15, groupMission: 15, event: 20, npcQuest: 20, day: 10 },
  maxAward: 500,
};

/* equipment slots (what can be worn at the same time) */
const COS_SLOTS = [
  { id: 'hat', name: 'Head', group: 'char' }, { id: 'hair', name: 'Hair style', group: 'char' }, { id: 'haircolor', name: 'Hair colour', group: 'char' },
  { id: 'face', name: 'Face accessory', group: 'char' }, { id: 'glasses', name: 'Glasses', group: 'char' },
  { id: 'shirt', name: 'Shirt', group: 'char' }, { id: 'jacket', name: 'Jacket', group: 'char' }, { id: 'pants', name: 'Pants', group: 'char' },
  { id: 'shoes', name: 'Shoes', group: 'char' }, { id: 'gloves', name: 'Gloves', group: 'char' }, { id: 'back', name: 'Back / backpack', group: 'char' },
  { id: 'idle', name: 'Idle animation', group: 'char' },
  { id: 'skin_hammer', name: 'Hammer skin', group: 'tool', tool: 'hammer' }, { id: 'skin_axe', name: 'Axe skin', group: 'tool', tool: 'axe' },
  { id: 'skin_pickaxe', name: 'Pickaxe skin', group: 'tool', tool: 'pickaxe' }, { id: 'skin_knife', name: 'Knife skin', group: 'tool', tool: 'knife' },
  { id: 'skin_hoe', name: 'Hoe skin', group: 'tool', tool: 'hoe' },
];
const COS_SLOT_BY = Object.fromEntries(COS_SLOTS.map((s) => [s.id, s]));
const EMOTE_WHEEL_SIZE = 8;

const STORE_CATEGORIES = [
  { id: 'featured', name: 'Featured', icon: '⭐' },
  { id: 'outfits', name: 'Character Outfits', icon: '👕' },
  { id: 'hair', name: 'Hair Styles', icon: '💇' },
  { id: 'accessories', name: 'Accessories', icon: '🎩' },
  { id: 'backpacks', name: 'Backpacks', icon: '🎒' },
  { id: 'emotes', name: 'Emotes', icon: '👋' },
  { id: 'animations', name: 'Animations', icon: '🕺' },
  { id: 'decor', name: 'Building Decorations', icon: '🪴' },
  { id: 'toolskins', name: 'Tool Skins', icon: '🔨' },
  { id: 'vehicles', name: 'Vehicle Cosmetics', icon: '🚙' },
  { id: 'island', name: 'Island Decorations', icon: '🏝' },
  { id: 'seasonal', name: 'Seasonal', icon: '❄' },
  { id: 'supplies', name: 'Supplies', icon: '📦' },
];

/* emotes: real animations in CharacterModel (see character.js) */
const EMOTES = {
  wave: { name: 'Wave', icon: '👋', dur: 2.6 },
  point: { name: 'Point', icon: '👉', dur: 2.2 },
  sit: { name: 'Sit', icon: '🪑', dur: 0, loop: true },
  greet: { name: 'Friendly Greeting', icon: '🙇', dur: 2.2 },
  celebrate: { name: 'Celebrate', icon: '🙌', dur: 3 },
  dance: { name: 'Island Dance', icon: '💃', dur: 0, loop: true },
  laugh: { name: 'Laugh', icon: '😂', dur: 2.6 },
  victory: { name: 'Victory', icon: '🏆', dur: 3.2 },
  clap: { name: 'Clap', icon: '👏', dur: 2.4 },
  salute: { name: 'Salute', icon: '🫡', dur: 2.2 },
  shrug: { name: 'Shrug', icon: '🤷', dur: 1.8 },
  flex: { name: 'Flex', icon: '💪', dur: 2.6 },
};
const EMOTE_COOLDOWN = 1.5;

/* building decorations: placed through the BuildingManager (category "Decor"). decor: true → no collider, no storage, no gameplay use */
const DECOR_PIECES = [
  { id: 'dec_pot_plant', name: 'Potted Plant', model: 'decPotPlant', foot: 0.3 },
  { id: 'dec_palm_pot', name: 'Potted Palm', model: 'decPalmPot', foot: 0.4 },
  { id: 'dec_flower_bed', name: 'Flower Bed', model: 'decFlowerBed', foot: 0.8, flat: true },
  { id: 'dec_lantern', name: 'Hanging Lantern', model: 'decLantern', foot: 0.3, light: [1, 0.75, 0.4] },
  { id: 'dec_lamp_post', name: 'Lamp Post', model: 'decLampPost', foot: 0.3, light: [1, 0.85, 0.55] },
  { id: 'dec_string_lights', name: 'String Lights', model: 'decStringLights', foot: 0.3, light: [1, 0.8, 0.5] },
  { id: 'dec_flag_island', name: 'Island Flag', model: 'decFlagIsland', foot: 0.3 },
  { id: 'dec_flag_pirate', name: 'Jolly Roger', model: 'decFlagPirate', foot: 0.3 },
  { id: 'dec_banner', name: 'Wall Banner', model: 'decBanner', foot: 0.2 },
  { id: 'dec_painting', name: 'Sunset Painting', model: 'decPainting', foot: 0.2 },
  { id: 'dec_trophy', name: 'Driftwood Trophy', model: 'decTrophy', foot: 0.3 },
  { id: 'dec_bench', name: 'Garden Bench', model: 'decBench', foot: 0.6 },
  { id: 'dec_hammock', name: 'Hammock', model: 'decHammock', foot: 1.2 },
  { id: 'dec_gnome', name: 'Garden Gnome', model: 'decGnome', foot: 0.25 },
  { id: 'dec_birdbath', name: 'Bird Bath', model: 'decBirdbath', foot: 0.35 },
  { id: 'dec_shell_arch', name: 'Shell Arch', model: 'decShellArch', foot: 0.4 },
  { id: 'dec_totem', name: 'Carved Totem', model: 'decTotem', foot: 0.35 },
  { id: 'dec_path_stone', name: 'Stepping Stones', model: 'decPathStone', foot: 0.9, flat: true },
  { id: 'dec_path_plank', name: 'Boardwalk Path', model: 'decPathPlank', foot: 1.0, flat: true },
  { id: 'dec_snowman', name: 'Snowman', model: 'decSnowman', foot: 0.4 },
  { id: 'dec_cactus', name: 'Cactus Planter', model: 'decCactus', foot: 0.3 },
  { id: 'dec_tiki', name: 'Tiki Torch', model: 'decTiki', foot: 0.25, light: [1, 0.6, 0.25] },
  { id: 'dec_cake', name: 'Anniversary Cake', model: 'decCake', foot: 0.35 },
  { id: 'dec_wreath', name: 'Winter Wreath', model: 'decWreath', foot: 0.2 },
];
const DECOR_LIMIT = 80; // per world, keeps bases light to render

/* ---------------------------------------------------------------
   Items. unlock rules (u):
   default · store{coins|gems} · level{n} · ach{id} · chapter{n} · island{id} · explore{id}
   event{n} · mission{n} · collection{n} · craft{stat,n} · npc{npc,lvl} · stat{k,n}
   season{s} (seasonal mission reward) · daily{day} (daily calendar)
   --------------------------------------------------------------- */
const _COS_LIST = [];
const _cosAdd = (id, name, cat, slot, rar, icon, v, u, desc, x = {}) => _COS_LIST.push({ id, name, cat, slot, rarity: rar, icon, v, unlock: u, desc, ...x });
const _cosBuy = (gems, coins) => (coins ? { t: 'store', coins } : { t: 'store', gems });
// ---- character outfits (shirts, jackets, pants, shoes, gloves)
_cosAdd('shirt_white_tee', 'White Tee', 'outfits', 'shirt', 'common', '👕', { shirt: 0xe8e6e0, trim: 0xb8b4aa }, { t: 'default' }, 'A clean white T-shirt.');
_cosAdd('shirt_striped', 'Sailor Stripes', 'outfits', 'shirt', 'common', '👕', { shirt: 0xf2f0ea, trim: 0x1f3f7a, pat: 'stripes', pcol: 0x1f3f7a }, _cosBuy(0, 300), 'Blue and white sailor stripes.');
_cosAdd('shirt_hawaiian', 'Hibiscus Shirt', 'outfits', 'shirt', 'uncommon', '🌺', { shirt: 0x1aa0a8, trim: 0xffd25a, pat: 'floral', pcol: 0xff5a7a }, _cosBuy(60), 'Loud, proud and full of flowers.');
_cosAdd('shirt_flannel', 'Red Flannel', 'outfits', 'shirt', 'uncommon', '👔', { shirt: 0xa82a2a, trim: 0x2a1a1a, pat: 'check', pcol: 0x3a1010 }, _cosBuy(0, 700), 'Warm checked flannel.');
_cosAdd('shirt_explorer', 'Explorer Shirt', 'outfits', 'shirt', 'rare', '🧭', { shirt: 0xc9b58a, trim: 0x6a5230, pat: 'pockets', pcol: 0x8a744c }, { t: 'island', id: 'jungle' }, 'Given to survivors who reach Jungle Island.', { isl: 'jungle' });
_cosAdd('shirt_desert_robe', 'Dune Wrap', 'outfits', 'shirt', 'rare', '🏜', { shirt: 0xe0c48a, trim: 0x9a4a22, pat: 'stripes', pcol: 0xb8743a }, { t: 'explore', id: 'desert' }, 'Explore every place on Desert Island.', { isl: 'desert' });
_cosAdd('shirt_captain', 'Captain\'s Coat', 'outfits', 'shirt', 'epic', '⚓', { shirt: 0x1a2a4a, trim: 0xe0b44a, pat: 'buttons', pcol: 0xe0b44a }, { t: 'ach', id: 'a_sailor' }, 'Achievement reward: Sea Legs.', { ach: 1 });
_cosAdd('shirt_tank_neon', 'Neon Tank', 'outfits', 'shirt', 'uncommon', '🎽', { shirt: 0x3aff9a, trim: 0x0a3a2a }, { t: 'season', s: 'summer' }, 'Summer Island event reward.', { season: 'summer' });
_cosAdd('shirt_ugly_sweater', 'Festive Sweater', 'outfits', 'shirt', 'rare', '🎄', { shirt: 0x1f6a3a, trim: 0xd02a2a, pat: 'stripes', pcol: 0xf0f0f0 }, { t: 'season', s: 'winter' }, 'Winter Survival event reward.', { season: 'winter' });
_cosAdd('shirt_party', 'Anniversary Tee', 'outfits', 'shirt', 'epic', '🎉', { shirt: 0x7a3aff, trim: 0xffd25a, pat: 'floral', pcol: 0xffd25a }, { t: 'season', s: 'anniv' }, 'Anniversary event reward.', { season: 'anniv' });
_cosAdd('jacket_denim', 'Denim Jacket', 'outfits', 'jacket', 'uncommon', '🧥', { jacket: 0x3a5a8a, style: 'open' }, _cosBuy(80), 'A faded denim jacket, worn open.');
_cosAdd('jacket_leather', 'Leather Jacket', 'outfits', 'jacket', 'rare', '🧥', { jacket: 0x3a2418, style: 'open' }, { t: 'level', n: 12 }, 'Reach level 12.');
_cosAdd('jacket_vest', 'Utility Vest', 'outfits', 'jacket', 'uncommon', '🦺', { jacket: 0x6a6a3a, style: 'vest' }, { t: 'craft', k: 'clothing_made', n: 5 }, 'Craft 5 pieces of clothing.');
_cosAdd('jacket_hood', 'Storm Hoodie', 'outfits', 'jacket', 'rare', '🧥', { jacket: 0x2d4a5a, style: 'hood' }, { t: 'stat', k: 'storms_survived', n: 3 }, 'Survive 3 storms.', { blocks: ['hat'] });
_cosAdd('jacket_parka', 'Arctic Parka', 'outfits', 'jacket', 'epic', '🧥', { jacket: 0xd8572a, style: 'coat' }, { t: 'island', id: 'snow' }, 'Reach Snow Island.', { isl: 'snow' });
_cosAdd('jacket_ranger', 'Ranger Coat', 'outfits', 'jacket', 'epic', '🧥', { jacket: 0x3a4a2a, style: 'coat' }, { t: 'npc', npc: 'koa', lvl: 3 }, 'Earn Koa\'s full trust.', { npc: 'koa' });
_cosAdd('jacket_winter', 'Snowflake Jacket', 'outfits', 'jacket', 'rare', '❄', { jacket: 0xeaf2ff, style: 'coat' }, { t: 'season', s: 'winter' }, 'Winter Survival event reward.', { season: 'winter' });
_cosAdd('pants_cargo', 'Cargo Pants', 'outfits', 'pants', 'common', '👖', { pants: 0x5a5a3a }, { t: 'default' }, 'Plenty of pockets.');
_cosAdd('pants_jeans', 'Blue Jeans', 'outfits', 'pants', 'common', '👖', { pants: 0x2f4a7a }, _cosBuy(0, 300), 'Classic blue denim.');
_cosAdd('pants_shorts', 'Beach Shorts', 'outfits', 'pants', 'uncommon', '🩳', { pants: 0xe07a3a, shorts: true }, _cosBuy(40), 'Sunny-day shorts.');
_cosAdd('pants_board', 'Board Shorts', 'outfits', 'pants', 'rare', '🩳', { pants: 0x1a7aa8, shorts: true }, { t: 'season', s: 'summer' }, 'Summer Island event reward.', { season: 'summer' });
_cosAdd('pants_explorer', 'Expedition Trousers', 'outfits', 'pants', 'uncommon', '👖', { pants: 0x8a744c }, { t: 'island', id: 'mountain' }, 'Reach Mountain Island.', { isl: 'mountain' });
_cosAdd('pants_black', 'Night Trousers', 'outfits', 'pants', 'uncommon', '👖', { pants: 0x1a1a22 }, _cosBuy(50), 'Dark and quiet.');
_cosAdd('shoes_sandals', 'Beach Sandals', 'outfits', 'shoes', 'common', '🩴', { shoes: 0x8a5a2a }, { t: 'default' }, 'Simple sandals.');
_cosAdd('shoes_sneakers', 'White Sneakers', 'outfits', 'shoes', 'common', '👟', { shoes: 0xf0f0f0 }, _cosBuy(0, 250), 'Bright white sneakers.');
_cosAdd('shoes_boots', 'Hiking Boots', 'outfits', 'shoes', 'uncommon', '🥾', { shoes: 0x5a3a22, boots: true }, { t: 'level', n: 5 }, 'Reach level 5.');
_cosAdd('shoes_snow', 'Snow Boots', 'outfits', 'shoes', 'rare', '🥾', { shoes: 0xd8d8e0, boots: true }, { t: 'explore', id: 'snow' }, 'Explore every place on Snow Island.', { isl: 'snow' });
_cosAdd('shoes_gold', 'Golden Kicks', 'outfits', 'shoes', 'legendary', '👟', { shoes: 0xe8b830 }, { t: 'collection', n: 60 }, 'Own 60 cosmetics.');
_cosAdd('gloves_work', 'Work Gloves', 'accessories', 'gloves', 'common', '🧤', { gloves: 0xb08a4a }, { t: 'stat', k: 'structures', n: 20 }, 'Build 20 structures.');
_cosAdd('gloves_leather', 'Leather Gloves', 'accessories', 'gloves', 'uncommon', '🧤', { gloves: 0x4a2a1a }, _cosBuy(50), 'Soft brown leather.');
_cosAdd('gloves_winter', 'Mittens', 'accessories', 'gloves', 'rare', '🧤', { gloves: 0xc0302a }, { t: 'season', s: 'winter' }, 'Winter Survival event reward.', { season: 'winter' });
// ---- base character outfits from Parts 1–13 (bought in the old shop; ownership is migrated)
_cosAdd('outfit_kai_2', 'Storm Gear (Kai)', 'outfits', 'base', 'rare', '🧥', { base: ['kai', 2] }, _cosBuy(0, 800), 'Kai\'s third base outfit.', { char: 'kai' });
_cosAdd('outfit_maya_2', 'Jungle Ops (Maya)', 'outfits', 'base', 'rare', '🧥', { base: ['maya', 2] }, _cosBuy(0, 800), 'Maya\'s third base outfit.', { char: 'maya' });
_cosAdd('outfit_rafi_2', 'Blaze (Rafi)', 'outfits', 'base', 'rare', '🧥', { base: ['rafi', 2] }, _cosBuy(40), 'Rafi\'s third base outfit.', { char: 'rafi' });
_cosAdd('outfit_zara_2', 'Night Raid (Zara)', 'outfits', 'base', 'rare', '🧥', { base: ['zara', 2] }, _cosBuy(40), 'Zara\'s third base outfit.', { char: 'zara' });
_cosAdd('acc_cap', 'Cap (classic accessory)', 'accessories', 'baseacc', 'common', '🧢', { acc: 'cap' }, _cosBuy(0, 400), 'Classic accessory for the survivor screen.');
_cosAdd('acc_goggles', 'Goggles (classic accessory)', 'accessories', 'baseacc', 'uncommon', '🥽', { acc: 'goggles' }, _cosBuy(25), 'Classic accessory for the survivor screen.');
// ---- hair
_cosAdd('hair_buzz', 'Buzz Cut', 'hair', 'hair', 'common', '💈', { hair: 'buzz' }, { t: 'default' }, 'Short and practical.');
_cosAdd('hair_long', 'Long Waves', 'hair', 'hair', 'common', '💇', { hair: 'long' }, _cosBuy(0, 300), 'Long, loose hair.');
_cosAdd('hair_bun', 'Top Bun', 'hair', 'hair', 'uncommon', '💇', { hair: 'bun' }, _cosBuy(40), 'Tied up and out of the way.');
_cosAdd('hair_curly', 'Curls', 'hair', 'hair', 'uncommon', '💇', { hair: 'curly' }, _cosBuy(50), 'Big, bouncy curls.');
_cosAdd('hair_mohawk', 'Mohawk', 'hair', 'hair', 'rare', '🤘', { hair: 'mohawk' }, { t: 'level', n: 8 }, 'Reach level 8.');
_cosAdd('hair_spiky', 'Spikes', 'hair', 'hair', 'uncommon', '⚡', { hair: 'spiky' }, { t: 'mission', n: 3 }, 'Claim 3 lobby missions.');
_cosAdd('hair_braids', 'Island Braids', 'hair', 'hair', 'rare', '💇', { hair: 'braids' }, { t: 'npc', npc: 'tala', lvl: 3 }, 'Earn Tala\'s full trust.', { npc: 'tala' });
_cosAdd('hc_sun', 'Sun-bleached', 'hair', 'haircolor', 'common', '🎨', { hairCol: 0xd8b878 }, { t: 'default' }, 'Blond from the sun.');
_cosAdd('hc_ginger', 'Ginger', 'hair', 'haircolor', 'common', '🎨', { hairCol: 0xa8481a }, _cosBuy(0, 200), 'Fiery ginger.');
_cosAdd('hc_silver', 'Silver', 'hair', 'haircolor', 'uncommon', '🎨', { hairCol: 0xc8c8d0 }, _cosBuy(40), 'Distinguished silver.');
_cosAdd('hc_ocean', 'Ocean Blue', 'hair', 'haircolor', 'rare', '🎨', { hairCol: 0x1a7ad8 }, { t: 'season', s: 'summer' }, 'Summer Island event reward.', { season: 'summer' });
_cosAdd('hc_jungle', 'Jungle Green', 'hair', 'haircolor', 'rare', '🎨', { hairCol: 0x2a9a3a }, { t: 'season', s: 'jungle' }, 'Jungle Explorer event reward.', { season: 'jungle' });
_cosAdd('hc_flame', 'Flame Red', 'hair', 'haircolor', 'epic', '🔥', { hairCol: 0xe02a1a }, { t: 'ach', id: 'a_predator25' }, 'Achievement reward: Apex.', { ach: 1 });
// ---- head / face / glasses
_cosAdd('hat_straw_wide', 'Wide Straw Hat', 'accessories', 'hat', 'common', '👒', { hat: 'straw', col: 0xd8b56a }, { t: 'default' }, 'Keeps the sun off.');
_cosAdd('hat_bucket', 'Bucket Hat', 'accessories', 'hat', 'common', '🧢', { hat: 'bucket', col: 0x6a8a5a }, _cosBuy(0, 300), 'Floppy and comfy.');
_cosAdd('hat_beanie', 'Knit Beanie', 'accessories', 'hat', 'common', '🧶', { hat: 'beanie', col: 0x3a6aa8 }, _cosBuy(0, 350), 'Warm wool beanie.');
_cosAdd('hat_cowboy', 'Ranch Hat', 'accessories', 'hat', 'uncommon', '🤠', { hat: 'cowboy', col: 0x7a5230 }, _cosBuy(70), 'For the wild frontier.');
_cosAdd('hat_safari', 'Safari Helmet', 'accessories', 'hat', 'rare', '⛑', { hat: 'safari', col: 0xd8c89a }, { t: 'island', id: 'desert' }, 'Start your first island.', { isl: 'desert' });
_cosAdd('hat_captain', 'Captain\'s Hat', 'accessories', 'hat', 'rare', '⚓', { hat: 'captain', col: 0xf0f0f0 }, { t: 'stat', k: 'trips', n: 5 }, 'Sail between islands 5 times.');
_cosAdd('hat_pirate', 'Tricorn', 'accessories', 'hat', 'epic', '🏴‍☠️', { hat: 'tricorn', col: 0x1a1a1a }, { t: 'island', id: 'forgotten' }, 'Reach the Forgotten Island.', { isl: 'forgotten' });
_cosAdd('hat_headband', 'Sweatband', 'accessories', 'hat', 'common', '🎽', { hat: 'headband', col: 0xd02a2a }, { t: 'stat', k: 'days', n: 3 }, 'Survive 3 days.');
_cosAdd('hat_flower', 'Flower Crown', 'accessories', 'hat', 'uncommon', '🌸', { hat: 'flowers', col: 0xff6a9a }, { t: 'stat', k: 'harvested', n: 10 }, 'Harvest 10 crops.');
_cosAdd('hat_miner', 'Miner\'s Helmet', 'accessories', 'hat', 'uncommon', '⛑', { hat: 'miner', col: 0xe0b020 }, { t: 'explore', id: 'mountain' }, 'Explore every place on Mountain Island.', { isl: 'mountain' });
_cosAdd('hat_viking', 'Horned Helm', 'accessories', 'hat', 'epic', '🪖', { hat: 'viking', col: 0x9aa2aa }, { t: 'npc', npc: 'bjorn', lvl: 3 }, 'Earn Bjorn\'s full trust.', { npc: 'bjorn' });
_cosAdd('hat_warden', 'Warden\'s Helm', 'accessories', 'hat', 'epic', '🛡', { hat: 'viking', col: 0x2f6a4a }, { t: 'territory', badge: 'tb_warden' }, 'Part 18: defend a clan territory from an AI raid.');
_cosAdd('back_warbanner', 'War Banner Cape', 'backpacks', 'back', 'epic', '⚔', { back: 'cape', col: 0x1f4a8a }, { t: 'territory', badge: 'tb_warbanner' }, 'Part 18: win a clan war.');
_cosAdd('shirt_pioneer', 'Pioneer Jacket', 'outfits', 'shirt', 'rare', '🚩', { shirt: 0x6a4a2a, trim: 0xe0b44a, pat: 'buttons', pcol: 0xe0b44a }, { t: 'territory', badge: 'tb_pioneer' }, 'Part 18: help your clan claim a territory.');
_cosAdd('hat_crown', 'Castaway Crown', 'accessories', 'hat', 'legendary', '👑', { hat: 'crown', col: 0xe8b830 }, { t: 'ach', id: 'a_day100' }, 'Achievement reward: survive 100 days.', { ach: 1 });
_cosAdd('hat_santa', 'Winter Cap', 'accessories', 'hat', 'rare', '🎅', { hat: 'santa', col: 0xd02a2a }, { t: 'season', s: 'winter' }, 'Winter Survival event reward.', { season: 'winter' });
_cosAdd('hat_party', 'Party Hat', 'accessories', 'hat', 'rare', '🥳', { hat: 'party', col: 0x7a3aff }, { t: 'season', s: 'anniv' }, 'Anniversary event reward.', { season: 'anniv' });
_cosAdd('hat_keffiyeh', 'Desert Wrap', 'accessories', 'hat', 'rare', '🧕', { hat: 'wrap', col: 0xe8dcc0 }, { t: 'season', s: 'desert' }, 'Desert Adventure event reward.', { season: 'desert' });
_cosAdd('hat_jungle', 'Leaf Crown', 'accessories', 'hat', 'rare', '🍃', { hat: 'leaves', col: 0x3a8a2a }, { t: 'season', s: 'jungle' }, 'Jungle Explorer event reward.', { season: 'jungle' });
_cosAdd('face_beard', 'Castaway Beard', 'accessories', 'face', 'common', '🧔', { face: 'beard' }, { t: 'stat', k: 'days', n: 7 }, 'Survive 7 days.');
_cosAdd('face_mustache', 'Mustache', 'accessories', 'face', 'common', '👨', { face: 'mustache' }, _cosBuy(0, 250), 'A fine mustache.');
_cosAdd('face_paint', 'War Paint', 'accessories', 'face', 'uncommon', '🎨', { face: 'paint', col: 0xd02a2a }, { t: 'stat', k: 'predators_repelled', n: 5 }, 'Drive off 5 predators.');
_cosAdd('face_bandaid', 'Plaster', 'accessories', 'face', 'common', '🩹', { face: 'plaster' }, { t: 'stat', k: 'deaths', n: 1 }, 'Everyone falls once.');
_cosAdd('face_mask', 'Diving Mask', 'accessories', 'face', 'rare', '🤿', { face: 'mask', col: 0x2a9fd6 }, { t: 'event', n: 5 }, 'Complete 5 world events.', { blocks: ['glasses'] });
_cosAdd('glasses_round', 'Round Glasses', 'accessories', 'glasses', 'common', '👓', { glasses: 'round', col: 0x2a2a2a }, _cosBuy(0, 300), 'Thin round frames.');
_cosAdd('glasses_sun', 'Sunglasses', 'accessories', 'glasses', 'uncommon', '🕶', { glasses: 'sun', col: 0x111111 }, _cosBuy(40), 'Cool in the sun.');
_cosAdd('glasses_aviator', 'Aviators', 'accessories', 'glasses', 'rare', '🕶', { glasses: 'aviator', col: 0xc8a040 }, { t: 'level', n: 15 }, 'Reach level 15.');
_cosAdd('glasses_star', 'Star Shades', 'accessories', 'glasses', 'epic', '🌟', { glasses: 'star', col: 0xffd25a }, { t: 'season', s: 'anniv' }, 'Anniversary event reward.', { season: 'anniv' });
_cosAdd('glasses_monocle', 'Monocle', 'accessories', 'glasses', 'rare', '🧐', { glasses: 'monocle', col: 0xe0b44a }, { t: 'npc', npc: 'ada', lvl: 3 }, 'Earn Ada\'s full trust.', { npc: 'ada' });
_cosAdd('glasses_snow', 'Snow Goggles', 'accessories', 'glasses', 'rare', '🥽', { glasses: 'goggles', col: 0xff8a2a }, { t: 'season', s: 'winter' }, 'Winter Survival event reward.', { season: 'winter' });
// ---- backpacks / back
_cosAdd('back_canvas', 'Canvas Pack', 'backpacks', 'back', 'common', '🎒', { back: 'canvas', col: 0x8a7a5a }, { t: 'default' }, 'A plain canvas pack.');
_cosAdd('back_explorer', 'Explorer Pack', 'backpacks', 'back', 'uncommon', '🎒', { back: 'explorer', col: 0x5a6a3a }, _cosBuy(70), 'Bedroll and all.');
_cosAdd('back_shell', 'Turtle Shell', 'backpacks', 'back', 'rare', '🐢', { back: 'shell', col: 0x4a7a3a }, { t: 'stat', k: 'observed_species', n: 6 }, 'Observe 6 animal species.');
_cosAdd('back_cape', 'Sail Cape', 'backpacks', 'back', 'epic', '🦸', { back: 'cape', col: 0xd02a2a }, { t: 'ach', id: 'a_lv25' }, 'Achievement reward: Legend.', { ach: 1 });
_cosAdd('back_quiver', 'Hunter\'s Quiver', 'backpacks', 'back', 'rare', '🏹', { back: 'quiver', col: 0x6a4a2a }, { t: 'npc', npc: 'echo', lvl: 3 }, 'Earn Echo\'s full trust.', { npc: 'echo' });
_cosAdd('back_surf', 'Surfboard', 'backpacks', 'back', 'rare', '🏄', { back: 'surf', col: 0x1ab0c8 }, { t: 'season', s: 'summer' }, 'Summer Island event reward.', { season: 'summer' });
_cosAdd('back_chest', 'Treasure Chest Pack', 'backpacks', 'back', 'legendary', '💰', { back: 'chest', col: 0x7a4a22 }, { t: 'stat', k: 'secrets_found', n: 5 }, 'Discover 5 hidden locations.');
_cosAdd('back_jungle', 'Vine Satchel', 'backpacks', 'back', 'rare', '🌿', { back: 'satchel', col: 0x2a6a2a }, { t: 'explore', id: 'jungle' }, 'Explore every place on Jungle Island.', { isl: 'jungle' });
_cosAdd('back_desert', 'Nomad Bags', 'backpacks', 'back', 'rare', '🐫', { back: 'satchel', col: 0xc0803a }, { t: 'season', s: 'desert' }, 'Desert Adventure event reward.', { season: 'desert' });
_cosAdd('back_ruins', 'Relic Pack', 'backpacks', 'back', 'epic', '🗿', { back: 'explorer', col: 0x6a6a7a }, { t: 'explore', id: 'forgotten' }, 'Explore every place on the Forgotten Island.', { isl: 'forgotten' });
// ---- emotes
for (const [id, E] of Object.entries(EMOTES)) {
  const u = { wave: { t: 'default' }, point: { t: 'default' }, sit: { t: 'default' }, greet: { t: 'default' }, celebrate: { t: 'level', n: 3 }, dance: _cosBuy(80), laugh: _cosBuy(0, 400), victory: { t: 'ach', id: 'a_day10' }, clap: { t: 'mission', n: 1 }, salute: { t: 'npc', npc: 'tom', lvl: 2 }, shrug: _cosBuy(30), flex: { t: 'stat', k: 'structures', n: 50 } }[id];
  const rar = { celebrate: 'uncommon', dance: 'rare', laugh: 'uncommon', victory: 'epic', clap: 'common', salute: 'uncommon', shrug: 'common', flex: 'rare' }[id] || 'common';
  _cosAdd('emote_' + id, E.name, 'emotes', 'emote', rar, E.icon, { emote: id }, u, `Emote: ${E.name}.`, u.t === 'ach' ? { ach: 1 } : u.t === 'npc' ? { npc: u.npc } : {});
}
// ---- animations (idle styles)
_cosAdd('idle_relaxed', 'Relaxed Idle', 'animations', 'idle', 'common', '😌', { idle: 'relaxed' }, { t: 'default' }, 'Hands on hips, easy stance.');
_cosAdd('idle_heroic', 'Heroic Stance', 'animations', 'idle', 'rare', '🦸', { idle: 'heroic' }, _cosBuy(90), 'Chest out, chin up.');
_cosAdd('idle_lookout', 'Lookout', 'animations', 'idle', 'uncommon', '🔭', { idle: 'lookout' }, { t: 'stat', k: 'explored_cells', n: 400 }, 'Explore a large part of the map.');
_cosAdd('idle_stretch', 'Morning Stretch', 'animations', 'idle', 'uncommon', '🙆', { idle: 'stretch' }, { t: 'daily', day: 14 }, 'Daily reward calendar, day 14.');
_cosAdd('idle_shiver', 'Shiver', 'animations', 'idle', 'rare', '🥶', { idle: 'shiver' }, { t: 'season', s: 'winter' }, 'Winter Survival event reward.', { season: 'winter' });
// ---- tool skins (appearance only — the tool keeps every stat)
const SKIN_PALETTES = {
  gilded: [0x5a3a10, 0xc89020, 0xffe080], obsidian: [0x0a0a12, 0x2a2a3a, 0x6a5aa8], coral: [0x8a2a3a, 0xff6a6a, 0xffd0b0],
  frost: [0x3a5a7a, 0x9ad0ff, 0xf0faff], jungle: [0x1a3a1a, 0x4a9a3a, 0xc0f080], ember: [0x3a0a00, 0xd04010, 0xffb040], driftwood: [0x5a4a3a, 0xb8a888, 0xf0e8d8],
};
for (const [tool, nm] of [['hammer', 'Hammer'], ['axe', 'Axe'], ['pickaxe', 'Pickaxe'], ['knife', 'Knife'], ['hoe', 'Hoe']]) {
  const list = { hammer: [['gilded', 'legendary', { t: 'ach', id: 'a_base' }], ['driftwood', 'common', { t: 'default' }], ['coral', 'rare', _cosBuy(110)]],
    axe: [['ember', 'epic', { t: 'stat', k: 'wood', n: 1000 }], ['jungle', 'rare', { t: 'season', s: 'jungle' }], ['frost', 'rare', _cosBuy(110)]],
    pickaxe: [['obsidian', 'epic', { t: 'stat', k: 'stone', n: 800 }], ['gilded', 'legendary', { t: 'level', n: 30 }], ['frost', 'rare', { t: 'season', s: 'winter' }]],
    knife: [['coral', 'uncommon', _cosBuy(60)], ['obsidian', 'rare', { t: 'npc', npc: 'vex', lvl: 3 }]],
    hoe: [['jungle', 'uncommon', { t: 'stat', k: 'harvested', n: 40 }], ['gilded', 'epic', { t: 'npc', npc: 'rosa', lvl: 3 }]] }[tool];
  for (const [pal, rar, u] of list) _cosAdd(`skin_${tool}_${pal}`, `${pal[0].toUpperCase() + pal.slice(1)} ${nm}`, 'toolskins', 'skin_' + tool, rar, { hammer: '🔨', axe: '🪓', pickaxe: '⛏', knife: '🔪', hoe: '🌱' }[tool], { pal: SKIN_PALETTES[pal] }, u, `${nm} skin. Only changes how the tool looks.`, { tool, ...(u.t === 'season' ? { season: u.s } : u.t === 'ach' ? { ach: 1 } : u.t === 'npc' ? { npc: u.npc } : {}) });
}
// ---- vehicle paint jobs (applied to a vehicle with "Paint job")
for (const [id, name, kind, rar, paint, u, x] of [
  ['veh_sand', 'Desert Sand', 'land', 'common', 0xd8b878, { t: 'default' }],
  ['veh_racing', 'Racing Red', 'land', 'uncommon', 0xd02020, _cosBuy(70)],
  ['veh_camo', 'Jungle Camo', 'land', 'rare', 0x3a5a2a, { t: 'island', id: 'jungle' }, { isl: 'jungle' }],
  ['veh_midnight', 'Midnight', 'land', 'rare', 0x1a1a3a, _cosBuy(120)],
  ['veh_gold', 'Gold Rush', 'land', 'legendary', 0xe0b030, { t: 'stat', k: 'vehicles_restored', n: 3 }],
  ['veh_arctic', 'Arctic White', 'land', 'rare', 0xf0f4f8, { t: 'season', s: 'winter' }, { season: 'winter' }],
  ['boat_reef', 'Reef Teal', 'boat', 'uncommon', 0x1ab0a8, _cosBuy(60)],
  ['boat_sunset', 'Sunset Orange', 'boat', 'rare', 0xf07a2a, { t: 'season', s: 'summer' }, { season: 'summer' }],
  ['boat_navy', 'Navy Blue', 'boat', 'rare', 0x1a2a5a, { t: 'ach', id: 'a_sailor' }, { ach: 1 }],
  ['boat_classic', 'Classic White', 'boat', 'common', 0xf0ece0, { t: 'default' }],
]) _cosAdd(id, name, 'vehicles', kind === 'boat' ? 'veh_boat' : 'veh_land', rar, kind === 'boat' ? '🚤' : '🚙', { paint }, u, `${kind === 'boat' ? 'Boat' : 'Vehicle'} paint job. Appearance only.`, x || {});
// ---- house paint (applied to a structure with "Paint")
for (const [id, name, rar, tint, u, x] of [
  ['paint_whitewash', 'Whitewash', 'common', [1.35, 1.35, 1.3], { t: 'default' }],
  ['paint_ocean', 'Ocean Blue', 'uncommon', [0.7, 0.95, 1.35], _cosBuy(0, 400)],
  ['paint_sunset', 'Sunset Red', 'uncommon', [1.35, 0.75, 0.65], _cosBuy(45)],
  ['paint_jungle', 'Jungle Green', 'rare', [0.75, 1.25, 0.7], { t: 'season', s: 'jungle' }, { season: 'jungle' }],
  ['paint_sand', 'Sandstone', 'common', [1.25, 1.12, 0.85], { t: 'stat', k: 'structures', n: 10 }],
  ['paint_royal', 'Royal Purple', 'epic', [1.0, 0.75, 1.3], { t: 'collection', n: 40 }],
  ['paint_frost', 'Frost', 'rare', [1.0, 1.15, 1.4], { t: 'season', s: 'winter' }, { season: 'winter' }],
]) _cosAdd(id, name, 'decor', 'paint', rar, '🎨', { paint: tint }, u, 'House paint — use "Paint" on any wall, floor, roof or furniture.', x || {});
// ---- building & island decorations (one cosmetic per decoration piece)
for (const [pid, cat, rar, u, x] of [
  ['dec_pot_plant', 'decor', 'common', { t: 'default' }], ['dec_palm_pot', 'decor', 'uncommon', _cosBuy(0, 450)], ['dec_lantern', 'decor', 'uncommon', _cosBuy(45)],
  ['dec_banner', 'decor', 'uncommon', { t: 'chapter', n: 2 }], ['dec_painting', 'decor', 'rare', { t: 'npc', npc: 'mira', lvl: 3 }, { npc: 'mira' }], ['dec_trophy', 'decor', 'rare', { t: 'stat', k: 'predators_repelled', n: 10 }],
  ['dec_string_lights', 'decor', 'rare', _cosBuy(90)], ['dec_wreath', 'decor', 'uncommon', { t: 'season', s: 'winter' }, { season: 'winter' }], ['dec_cake', 'decor', 'epic', { t: 'season', s: 'anniv' }, { season: 'anniv' }],
  ['dec_flower_bed', 'island', 'common', { t: 'stat', k: 'planted', n: 10 }], ['dec_lamp_post', 'island', 'uncommon', _cosBuy(0, 600)], ['dec_flag_island', 'island', 'common', { t: 'default' }],
  ['dec_flag_pirate', 'island', 'rare', { t: 'island', id: 'forgotten' }, { isl: 'forgotten' }], ['dec_bench', 'island', 'common', _cosBuy(0, 350)], ['dec_hammock', 'island', 'rare', { t: 'daily', day: 21 }],
  ['dec_gnome', 'island', 'uncommon', { t: 'npc', npc: 'pip', lvl: 3 }, { npc: 'pip' }], ['dec_birdbath', 'island', 'uncommon', { t: 'stat', k: 'observed_species', n: 3 }], ['dec_shell_arch', 'island', 'rare', { t: 'season', s: 'summer' }, { season: 'summer' }],
  ['dec_totem', 'island', 'epic', { t: 'explore', id: 'jungle' }, { isl: 'jungle' }], ['dec_path_stone', 'island', 'common', { t: 'default' }], ['dec_path_plank', 'island', 'uncommon', _cosBuy(30)],
  ['dec_snowman', 'island', 'rare', { t: 'island', id: 'snow' }, { isl: 'snow' }], ['dec_cactus', 'island', 'uncommon', { t: 'season', s: 'desert' }, { season: 'desert' }], ['dec_tiki', 'island', 'uncommon', { t: 'island', id: 'jungle' }, { isl: 'jungle' }],
]) { const P = DECOR_PIECES.find((d) => d.id === pid); _cosAdd('cos_' + pid, P.name, cat, 'decor', rar, '🪴', { piece: pid }, u, `${cat === 'island' ? 'Island' : 'Building'} decoration. Place it from Build mode → Decor. Purely decorative: no collision, storage or gameplay effect.`, x || {}); }
// ---- daily calendar exclusives
_cosAdd('hat_calendar', 'Sunrise Cap', 'accessories', 'hat', 'uncommon', '🌅', { hat: 'cap2', col: 0xff8a3a }, { t: 'daily', day: 7 }, 'Daily reward calendar, day 7.');
_cosAdd('back_calendar', 'Loyal Pack', 'backpacks', 'back', 'epic', '🎒', { back: 'explorer', col: 0xb02a6a }, { t: 'daily', day: 28 }, 'Daily reward calendar, day 28.');
// ---- NPC quest gifts (granted by the quest reward itself)
_cosAdd('hat_tom', 'Old Tom\'s Hat', 'accessories', 'hat', 'rare', '👒', { hat: 'straw', col: 0x9a7440 }, { t: 'quest', id: 'q_roof' }, 'Old Tom\'s spare hat — his thanks for "A Roof Overhead".', { npc: 'tom' });
_cosAdd('back_mira', 'Trader\'s Satchel', 'backpacks', 'back', 'rare', '👜', { back: 'satchel', col: 0xb8743a }, { t: 'quest', id: 'q_shells' }, 'Mira\'s gift for "Shell Collector".', { npc: 'mira' });
_cosAdd('gloves_koa', 'Guide\'s Gloves', 'accessories', 'gloves', 'uncommon', '🧤', { gloves: 0x6a8a3a }, { t: 'quest', id: 'q_tools' }, 'Koa\'s gift for "Proper Tools".', { npc: 'koa' });
// ---- more island-collection items
_cosAdd('glasses_dune', 'Dune Goggles', 'accessories', 'glasses', 'uncommon', '🥽', { glasses: 'goggles', col: 0xc8903a }, { t: 'stat', k: 'drank', n: 30 }, 'Drink 30 times — desert survival basics.', { isl: 'desert' });
_cosAdd('gloves_climber', 'Climber\'s Gloves', 'accessories', 'gloves', 'uncommon', '🧗', { gloves: 0x3a6aa8 }, { t: 'island', id: 'mountain' }, 'Reach Mountain Island.', { isl: 'mountain' });
// ---- story & mission rewards
_cosAdd('shirt_survivor', 'Survivor\'s Shirt', 'outfits', 'shirt', 'uncommon', '🏝', { shirt: 0x9a7a5a, trim: 0x5a3a22, pat: 'torn', pcol: 0x6a4a2a }, { t: 'chapter', n: 3 }, 'Reach story chapter 3.');
_cosAdd('jacket_founder', 'Founder\'s Coat', 'outfits', 'jacket', 'legendary', '🏛', { jacket: 0x5a1a1a, style: 'coat' }, { t: 'chapter', n: 6 }, 'Reach the final story chapter.');
_cosAdd('gloves_mission', 'Mission Gloves', 'accessories', 'gloves', 'uncommon', '🧤', { gloves: 0x2a5a8a }, { t: 'stat', k: 'dailies_done', n: 10 }, 'Finish 10 daily missions.');

const COSMETICS = _COS_LIST;
const COSMETIC_BY_ID = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));
const COS_DEFAULT_WHEEL = ['wave', 'point', 'sit', 'greet'];

/* ---------------- daily reward calendar (28 days, then it starts again) ----------------
   Missing a day never loses progress on the calendar — you simply continue where you were.
   The streak only counts consecutive days for the small streak bonus. */
const DAILY_CALENDAR = Array.from({ length: 28 }, (_, i) => {
  const d = i + 1;
  if (d === 7) return { cosmetic: 'hat_calendar', gems: 10 };
  if (d === 14) return { cosmetic: 'idle_stretch', gems: 15 };
  if (d === 21) return { cosmetic: 'cos_dec_hammock', gems: 20 };
  if (d === 28) return { cosmetic: 'back_calendar', gems: 40 };
  if (d % 7 === 4) return { gems: 15, xp: 120 };
  if (d % 3 === 0) return { gems: 5, coins: 150 };
  if (d % 2 === 0) return { coins: 100 + d * 10, xp: 60 };
  return { coins: 150 + d * 5, items: d % 5 === 1 ? { bandage: 2, rope: 2 } : undefined, xp: 40 };
});
const DAILY_STREAK_BONUS = { 3: { gems: 5 }, 7: { gems: 15 }, 14: { gems: 25 }, 30: { gems: 50 } };
const DAILY_DUPLICATE_GEMS = 40; // calendar cosmetic you already own → gems instead (never a duplicate)

/* ---------------- seasonal collections (modular: add an entry to add a season) ----------------
   from/to are month-day (recurring every year; a range may wrap over New Year).
   Missions count progress made AFTER the season started (profile statistics). */
const SEASONS = [
  { id: 'winter', name: 'Winter Survival', icon: '❄', color: '#9ad0ff', from: '12-01', to: '02-28', desc: 'Cold nights, warm fires. Survive the winter season for frosty rewards.',
    missions: [
      { id: 'w_days', label: 'Survive 5 days', stat: 'days', goal: 5, reward: { gems: 20, cosmetic: 'hat_santa' } },
      { id: 'w_fire', label: 'Build 3 campfires', stat: 'campfires', goal: 3, reward: { gems: 15, cosmetic: 'gloves_winter' } },
      { id: 'w_cook', label: 'Cook 10 meals', stat: 'cooked', goal: 10, reward: { gems: 15, cosmetic: 'cos_dec_wreath' } },
      { id: 'w_build', label: 'Build 15 structures', stat: 'structures', goal: 15, reward: { gems: 20, cosmetic: 'paint_frost' } },
      { id: 'w_storm', label: 'Survive 2 storms', stat: 'storms_survived', goal: 2, reward: { gems: 20, cosmetic: 'glasses_snow' } },
      { id: 'w_stone', label: 'Mine 150 stone', stat: 'stone', goal: 150, reward: { gems: 25, cosmetic: 'skin_pickaxe_frost' } },
      { id: 'w_trip', label: 'Drive or sail 2 trips', stat: 'trips', goal: 2, reward: { gems: 25, cosmetic: 'veh_arctic' } },
      { id: 'w_days2', label: 'Survive 15 days', stat: 'days', goal: 15, reward: { gems: 30, cosmetic: 'idle_shiver' } },
    ], final: { gems: 60, cosmetics: ['shirt_ugly_sweater', 'jacket_winter'] } },
  { id: 'anniv', name: 'Anniversary', icon: '🎉', color: '#c79bff', from: '01-10', to: '01-31', desc: 'Celebrating a year of survivors on the islands.',
    missions: [
      { id: 'a_days', label: 'Survive 3 days', stat: 'days', goal: 3, reward: { gems: 20, cosmetic: 'hat_party' } },
      { id: 'a_quests', label: 'Complete 5 quests', stat: 'quests', goal: 5, reward: { gems: 25, cosmetic: 'glasses_star' } },
      { id: 'a_friends', label: 'Raise 2 NPC friendship levels', stat: 'npc_friend_levels', goal: 2, reward: { gems: 25, cosmetic: 'cos_dec_cake' } },
    ], final: { gems: 50, cosmetics: ['shirt_party'] } },
  { id: 'desert', name: 'Desert Adventure', icon: '🏜', color: '#ffc46b', from: '03-01', to: '05-31', desc: 'Sun, sand and secrets under the dunes.',
    missions: [
      { id: 'd_secret', label: 'Discover 2 hidden places', stat: 'secrets_found', goal: 2, reward: { gems: 25, cosmetic: 'hat_keffiyeh' } },
      { id: 'd_drink', label: 'Drink 20 times', stat: 'drank', goal: 20, reward: { gems: 15, cosmetic: 'cos_dec_cactus' } },
      { id: 'd_days', label: 'Survive 8 days', stat: 'days', goal: 8, reward: { gems: 25 } },
    ], final: { gems: 50, cosmetics: ['back_desert'] } },
  { id: 'summer', name: 'Summer Island', icon: '🌞', color: '#ffe066', from: '06-01', to: '08-31', desc: 'Beach days, boat trips and endless sun.',
    missions: [
      { id: 's_trips', label: 'Sail 3 trips', stat: 'trips', goal: 3, reward: { gems: 20, cosmetic: 'boat_sunset' } },
      { id: 's_fish', label: 'Eat 15 times', stat: 'ate', goal: 15, reward: { gems: 15, cosmetic: 'shirt_tank_neon' } },
      { id: 's_build', label: 'Build 10 structures', stat: 'structures', goal: 10, reward: { gems: 20, cosmetic: 'cos_dec_shell_arch' } },
      { id: 's_days', label: 'Survive 10 days', stat: 'days', goal: 10, reward: { gems: 25, cosmetic: 'pants_board' } },
      { id: 's_hair', label: 'Explore 300 map cells', stat: 'explored_cells', goal: 300, reward: { gems: 20, cosmetic: 'hc_ocean' } },
    ], final: { gems: 60, cosmetics: ['back_surf'] } },
  { id: 'jungle', name: 'Jungle Explorer', icon: '🌿', color: '#7bd66b', from: '09-01', to: '11-30', desc: 'Into the green — vines, ruins and wildlife.',
    missions: [
      { id: 'j_wood', label: 'Chop 200 wood', stat: 'wood', goal: 200, reward: { gems: 20, cosmetic: 'skin_axe_jungle' } },
      { id: 'j_obs', label: 'Observe 4 animal species', stat: 'observed_species', goal: 4, reward: { gems: 20, cosmetic: 'hc_jungle' } },
      { id: 'j_farm', label: 'Harvest 15 crops', stat: 'harvested', goal: 15, reward: { gems: 20, cosmetic: 'paint_jungle' } },
    ], final: { gems: 50, cosmetics: ['hat_jungle'] } },
];

/* ---------------- collections ---------------- */
const COLLECTIONS = [
  { id: 'isl_desert', group: 'Island Explorer', name: 'Desert Collection', icon: '🏜', filter: (c) => c.isl === 'desert', reward: { gems: 30 } },
  { id: 'isl_jungle', group: 'Island Explorer', name: 'Jungle Collection', icon: '🌴', filter: (c) => c.isl === 'jungle', reward: { gems: 40 } },
  { id: 'isl_mountain', group: 'Island Explorer', name: 'Mountain Collection', icon: '⛰', filter: (c) => c.isl === 'mountain', reward: { gems: 40 } },
  { id: 'isl_snow', group: 'Island Explorer', name: 'Snow Collection', icon: '❄', filter: (c) => c.isl === 'snow', reward: { gems: 50 } },
  { id: 'isl_forgotten', group: 'Island Explorer', name: 'Forgotten Island Collection', icon: '🗿', filter: (c) => c.isl === 'forgotten', reward: { gems: 60 } },
  ...SEASONS.map((S) => ({ id: 'season_' + S.id, group: 'Seasonal', name: S.name + ' Collection', icon: S.icon, filter: (c) => c.season === S.id, reward: { gems: 40 } })),
  { id: 'achievements', group: 'Rewards', name: 'Achievement Rewards', icon: '🏅', filter: (c) => !!c.ach, reward: { gems: 80 } },
  { id: 'friends', group: 'Rewards', name: 'Friends of the Islands', icon: '💛', filter: (c) => !!c.npc, reward: { gems: 80 } },
  { id: 'character', group: 'Character', name: 'Character Customization', icon: '🧍', filter: (c) => ['outfits', 'hair', 'accessories', 'backpacks'].includes(c.cat), reward: { gems: 100 } },
  { id: 'moves', group: 'Character', name: 'Emotes & Animations', icon: '💃', filter: (c) => ['emotes', 'animations'].includes(c.cat), reward: { gems: 40 } },
  { id: 'decor', group: 'Base', name: 'Building Decorations', icon: '🪴', filter: (c) => c.cat === 'decor' || c.cat === 'island', reward: { gems: 60 } },
  { id: 'skins', group: 'Base', name: 'Tool & Vehicle Skins', icon: '🎨', filter: (c) => c.cat === 'toolskins' || c.cat === 'vehicles', reward: { gems: 60 } },
];

/* legacy supply packs (Part 1 shop) — repeatable, go to the Stash */
const SUPPLY_PACKS = [
  { id: 'pack_starter', name: 'Starter Supply Pack', items: { coconut: 3, bottle_clean: 2, bandage: 2, rope: 2 }, price: { coins: 300 } },
  { id: 'pack_builder', name: 'Builder Pack', items: { wood: 20, rope: 4, fiber: 10 }, price: { coins: 500 } },
  { id: 'pack_axe', name: 'Stone Axe', items: { stone_axe: 1 }, price: { gems: 15 } },
];

/* featured rotation: picks change every week from items that can be bought (deterministic, no randomness in prices) */
function COS_FEATURED(weekIndex) {
  const pool = COSMETICS.filter((c) => c.unlock.t === 'store');
  const out = [];
  for (let k = 0; out.length < 6 && k < pool.length * 2; k++) { const c = pool[(weekIndex * 7 + k * 5) % pool.length]; if (!out.includes(c)) out.push(c); }
  return out;
}

/* decorations become real building pieces (category "Decor"), shared by client and server */
if (typeof BUILD_PIECES !== 'undefined' && !BUILD_PIECES.some((p) => p.decor)) {
  BUILD_CATEGORIES.push({ id: 'decor', name: 'Decor', icon: '🪴' });
  for (const D of DECOR_PIECES) BUILD_PIECES.push({ id: D.id, name: D.name, cat: 'decor', snap: 'free', furniture: true, decor: true, flat: !!D.flat, cosmetic: 'cos_' + D.id, light: D.light, cost: {}, time: 1, model: D.model, hp: 60, size: 0.2, foot: 0, desc: 'Decoration — free to place once unlocked. No collision, storage or gameplay effect.' });
}
/* achievements also pay gems (scaled to the achievement) */
if (typeof ACHIEVEMENTS !== 'undefined') for (const A of ACHIEVEMENTS) if (A.reward && A.reward.gems == null) A.reward.gems = Math.max(5, Math.min(100, Math.round((A.reward.xp || 0) / 20)));

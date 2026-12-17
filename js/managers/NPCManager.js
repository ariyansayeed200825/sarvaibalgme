/* =========================================================
   NPCManager: the Survivors' Camp. Seven NPCs with distinct
   personalities, daily schedules (idle, walking, looking
   around, working, sitting by the fire, sleeping), greetings,
   reactions to the time of day and the player, friendship
   progression, context-aware dialogue, trading stock and
   services. NPCs are local (single-player) characters — they
   are not presented as online players.
   ========================================================= */
const FRIEND_LEVELS = [
  { name: 'Stranger', min: 0 },
  { name: 'Acquaintance', min: 10 },
  { name: 'Friendly', min: 30 },
  { name: 'Trusted', min: 60 },
];

const NPC_DEFS = [
  { id: 'tom', name: 'Old Tom', role: 'Survivor', icon: '🧔', look: ['rafi', 1, 'straw'], personality: 'gruff but kind',
    favorites: ['coconut', 'crab_cooked', 'rope'], service: 'bandages',
    greet: [['Hmph. Another castaway.', 'Watch your step, stranger.'], ['Oh, it\'s you again.', 'Still breathing? Good.'], ['Good to see you, friend.', 'Pull up a log, kid.'], ['There\'s my favourite survivor!', 'Glad you\'re here. Really.']],
    lore: ['I washed up here eleven winters ago. Or twelve. Stopped counting.', 'Those ruins? Folks lived here long before us. Built to last, they did.', 'Keep a fire going at night. The dark plays tricks on you.', 'If you ever leave this rock, take me with you. Ha! Only joking. Mostly.'],
  },
  { id: 'mira', name: 'Mira', role: 'Trader', icon: '👩‍🦰', look: ['zara', 1, 'bandana'], personality: 'cheerful haggler',
    favorites: ['shell', 'gold'], trader: true,
    greet: [['Welcome, welcome! Mira\'s Market is open!', 'Looking to buy? Looking to sell?'], ['My favourite customer returns!', 'Fresh stock today!'], ['Ah, my friend! I saved something for you.', 'For you? Special prices.'], ['Partner! Best prices on the island, just for you.', 'You and me, we keep this camp running.']],
    lore: ['Shells are currency here. Well — they are with me.', 'Shipwrecks wash up treasure after storms. Keep your eyes open.', 'Gold from the ruins? I pay well. No questions asked.', 'One day I\'ll open a proper shop. With a roof, even!'],
  },
  { id: 'jonas', name: 'Jonas', role: 'Explorer', icon: '🧭', look: ['kai', 2, 'cap'], personality: 'restless adventurer',
    favorites: ['map_piece', 'torch', 'bottle_clean'], service: 'reveal',
    greet: [['A new face! Have you explored yet?', 'Don\'t mind me, just planning an expedition.'], ['Hey! Been anywhere interesting?', 'The horizon\'s calling, can you hear it?'], ['My expedition partner!', 'Ready for another adventure?'], ['Best explorer I know — after me, of course!', 'Let\'s map this whole island together.']],
    lore: ['There\'s a peak to the north with a strange statue. Best view on the island.', 'The temple ruins hide more than stone. Trust me.', 'I\'ve seen other islands from the lookout. Jungle, snow… one with smoke.', 'Torn maps keep turning up. Someone wanted these places found.'],
  },
  { id: 'ada', name: 'Ada', role: 'Builder', icon: '👷‍♀️', look: ['maya', 0, 'cap'], personality: 'precise perfectionist',
    favorites: ['planks', 'nails', 'stone_bricks'], service: 'repair_base',
    greet: [['Measure twice, cut once.', 'Mind the scaffolding.'], ['Back for building advice?', 'How\'s your foundation holding up?'], ['My apprentice returns!', 'Show me what you\'ve built lately.'], ['Master builder! The camp is proud of you.', 'Let\'s build something that outlasts us.']],
    lore: ['A good house starts with a level foundation. Everything else is detail.', 'Walls need floors, roofs need walls. Respect the order.', 'Reinforce your walls before the storms. Nails and planks, nails and planks.', 'Stone bricks and metal plates — that\'s how you build for a hundred days.'],
  },
  { id: 'lena', name: 'Lena', role: 'Farmer', icon: '👩‍🌾', look: ['maya', 1, 'straw'], personality: 'gentle and patient',
    favorites: ['berries', 'coconut', 'fiber'], service: 'basket', trader: true, farmRole: 'farmer',
    greet: [['Oh! Hello there. Careful of my seedlings.', 'The berries are almost ripe.'], ['Nice to see you again.', 'The garden is doing well today.'], ['Hello, dear! Hungry?', 'I always set aside a little extra for you.'], ['My dear friend! Come, sit with me.', 'You\'ve become family to us.']],
    lore: ['Berry bushes regrow in less than a day if you leave the roots.', 'Water is life. The spring never runs dry, thank goodness.', 'Coconuts are food and drink both. Nature is generous.', 'Till the soil with a hoe, plant, and keep it wet. A dry plot stops growing — and plants that stay dry too long wither.', 'Compost from crop waste makes everything grow faster. Manure makes it even better.', 'Wheat, carrots and potatoes are forgiving. Tomatoes and corn want warmth. Rice wants its feet wet.'],
  },
  /* ---- Part 7: farm NPCs at the home camp ---- */
  { id: 'pip', name: 'Pip', role: 'Cook', icon: '🧑‍🍳', look: ['kai', 0, 'cap'], personality: 'cheerful foodie', favorites: ['egg', 'milk', 'tomato'], trader: true, service: 'recipe', farmRole: 'cook',
    intro: 'Hi! I\'m Pip. I cook for the camp — and I can teach you a thing or two about a hot pan.', idle: 'Needs more salt. Everything needs more salt.', small: ['Fish again? Fish again.', 'Have you tried grilling corn? Life-changing.', 'Your cooking is getting good!', 'You cook better than me now. Almost.'],
    greet: [['Hungry? You look hungry.', 'Mind the pot, it bites.'], ['Back for a taste?', 'Smell that? Soup!'], ['My favourite taster!', 'I saved you a bowl.'], ['Chef! Come cook with me.', 'Best kitchen partner on the island!']],
    lore: ['A cooking pot needs a fire right under it. Within a couple of steps of a lit campfire.', 'Soups and porridge are delicate — never on high heat, or they burn.', 'Collect your food when it is done. Leave it on the fire and it chars.', 'Hearty meals keep your stamina up for hours. Raw food just fills a hole.'] },
  { id: 'rosa', name: 'Rosa', role: 'Animal Caretaker', icon: '🐄', look: ['zara', 0, 'straw'], personality: 'warm and practical', favorites: ['wheat', 'corn', 'carrot'], trader: true, service: 'vet', farmRole: 'caretaker',
    intro: 'Hello! I\'m Rosa. I raise chickens, goats — anything with four legs or two wings. Need animals?', idle: 'Who left the gate open?', small: ['The hens are laying well.', 'Goats eat everything. Everything.', 'Your animals look happy!', 'You\'re a natural with animals.'],
    greet: [['Shoo, chicken. Oh — hello!', 'Careful, the goat headbutts.'], ['Hello again!', 'The animals remember you.'], ['There you are!', 'The hens were asking for you.'], ['My dear! The whole barn loves you.', 'Come, help me with the feeding.']],
    lore: ['Animals need a feeder and a trough inside their pen. They eat and drink on their own.', 'Hungry, thirsty, tired or unhappy animals give you nothing. Look after them first.', 'A shelter in the pen lets them sleep well, and keeps them safe in storms.', 'Clean the pen now and then — the manure makes the best fertilizer.'] },
  { id: 'rusty', name: 'Rusty', role: 'Mechanic', icon: '🔧', look: ['rafi', 0, 'goggles'], personality: 'sarcastic tinkerer',
    favorites: ['scrap', 'metal_plate', 'nails'], trader: true, service: 'repair_tool',
    greet: [['Don\'t touch anything.', 'If it ain\'t broke, I didn\'t fix it.'], ['Oh, you again. Broke something?', 'Need a repair? Of course you do.'], ['Hey, my favourite customer. Don\'t tell Mira.', 'Brought me scrap? You\'re a legend.'], ['Pal! Anything you need, it\'s yours.', 'You and me, we could build a boat.']],
    lore: ['That jeep on the beach? Ran on hope. And diesel. Mostly hope.', 'Scrap is gold if you know what to do with it.', 'A dull tool is a dangerous tool. Bring it here before it snaps.', 'Some day I\'ll get the radio working. Some day.'],
  },
  { id: 'koa', name: 'Koa', role: 'Guide', icon: '🧙', look: ['kai', 1, 'none'], personality: 'calm and wise',
    favorites: ['bandage', 'bottle_clean', 'berries'], service: 'hint',
    greet: [['Welcome, traveller. Breathe. You\'re safe here.', 'The island tests everyone.'], ['Ah, the newcomer finds their feet.', 'I see you are learning.'], ['Welcome back, friend. You are growing strong.', 'The island begins to trust you.'], ['You have become part of this place.', 'Teach others what you\'ve learned.']],
    lore: ['Day by day. A hundred days is just one day, a hundred times.', 'Fire, water, food, shelter. In that order.', 'Talk to everyone in camp. Each of us knows something.', 'The island gives to those who give back.'],
  },
  /* ---- Part 5: island NPCs (join the camp after you find them) ---- */
  { id: 'tala', name: 'Tala', role: 'Herbalist', icon: '🌿', look: ['maya', 2, 'bandana'], personality: 'quiet healer', favorites: ['wild_herbs', 'berries', 'bottle_clean'], service: 'herbs', island: 'jungle', unlock: true,
    intro: 'You found my hollow. I am Tala — the jungle heals those who listen to it.', idle: 'Every leaf here is medicine, or poison.', small: ['The rain was kind today.', 'The herbs are thick this season.', 'Better, now there are more of us.', 'You walk the jungle like you were born here.'],
    greet: [['Careful where you step.', 'Shh. Listen.'], ['Back again?', 'The jungle remembers you.'], ['Welcome, friend.', 'Sit, rest your feet.'], ['My friend! The leaves told me you were coming.', 'Always welcome here.']],
    lore: ['The waterfall hides a cave. Things wash up in there.', 'The lighthouse still stands. From it, you can see the mountain island.', 'Herbs and fiber make better bandages than fiber alone.', 'Someone left a buggy at the outpost. It needs parts.'] },
  { id: 'bjorn', name: 'Bjorn', role: 'Miner', icon: '⛏', look: ['rafi', 2, 'cap'], personality: 'loud and hearty', favorites: ['crab_cooked', 'iron_ore', 'rope'], service: 'ore', island: 'mountain', unlock: true,
    intro: 'HA! A visitor in my mine! Name\'s Bjorn. Mind the loose rocks.', idle: 'Ore doesn\'t dig itself!', small: ['Cold enough to freeze your beard.', 'My pick broke again. Third time.', 'Good! The vein is rich today.', 'You\'re the best partner I\'ve ever had!'],
    greet: [['Who goes there?', 'Hmph. Stranger.'], ['Ah, you again!', 'Back for more ore?'], ['My friend! Grab a pick!', 'Good to see you!'], ['Partner! The mountain is ours!', 'HA! Welcome back!']],
    lore: ['The supply truck at the logging depot still has its keys somewhere. I dropped them in the mine.', 'Iron ore makes metal plates — and engine parts, if you have the blueprint.', 'Wrap up warm. The wind here eats your food.', 'The summit mast picks up signals from an island nobody remembers.'] },
  { id: 'echo', name: 'Echo', role: 'Archivist', icon: '📜', look: ['zara', 2, 'goggles'], personality: 'curious scholar', favorites: ['ancient_relic', 'map_piece', 'gold'], service: 'lore', island: 'forgotten', unlock: true,
    intro: 'Oh! A living person! I\'m Echo. I study the people who built all this.', idle: 'Fascinating… simply fascinating.', small: ['I\'ve catalogued forty relics. Forty!', 'The inscriptions speak of a frozen island.', 'Your finds are invaluable.', 'You\'re the best field partner I could ask for.'],
    greet: [['Don\'t touch the inscriptions!', 'Hm? Oh. Hello.'], ['Back from the ruins?', 'Found anything?'], ['My favourite explorer!', 'Come, look at this!'], ['Partner in discovery!', 'History will remember you.']],
    lore: ['The catacombs go deep. There is a vault beyond them.', 'The relics are carved from jade. Traders pay handsomely.', 'The sunken lighthouse once guided ships to the snow island.', 'Everything here was abandoned in a single day. Why?'] },
  { id: 'nanuq', name: 'Nanuq', role: 'Ice Fisher', icon: '🎣', look: ['kai', 2, 'straw'], personality: 'patient and dry-humoured', favorites: ['fuel_can', 'crab_cooked', 'bandage'], service: 'fish', island: 'snow', unlock: true,
    intro: 'Hm. Another frozen face. I\'m Nanuq. I fish the ice. You look hungry.', idle: 'Fish bite best when it\'s coldest.', small: ['Cold. As always.', 'The ice is thick. Good for fishing.', 'Good. Caught three today.', 'You\'re alright. For a southerner.'],
    greet: [['Mind the thin ice.', 'Hm.'], ['Still alive, eh?', 'Back for fish?'], ['Friend. Warm yourself.', 'Sit by the fire.'], ['Ah, my friend!', 'You\'re family here now.']],
    lore: ['The polar beacon still blinks. It points to the volcano island.', 'Melt ice at a fire for clean water.', 'Hunger is the killer here. Eat often.', 'A buggy sits at the polar station. Tough little thing.'] },
  { id: 'vex', name: 'Vex', role: 'Scavenger', icon: '🦂', look: ['zara', 1, 'goggles'], personality: 'sharp and greedy', favorites: ['gold', 'ancient_relic', 'sulfur'], trader: true, service: null, island: 'danger', unlock: true,
    intro: 'Well, well. Someone actually made it here. I\'m Vex. Everything has a price.', idle: 'Got anything shiny?', small: ['Business is… volcanic.', 'Ash in everything. Even my teeth.', 'Not bad. You bring good stuff.', 'You\'re the only one I trust. Don\'t tell anyone.'],
    greet: [['Buying or wasting my time?', 'Keep your hands where I see them.'], ['You again.', 'Got coin?'], ['My best customer!', 'Special stock today.'], ['Partner! Best prices, just for you.', 'Anything you need.']],
    lore: ['The lava tube hides engine parts. Hot work.', 'The caldera vault is the richest place on any island.', 'Sulfur makes good fuel at a campfire, if you know how.', 'Nobody leaves this island empty-handed. Or alive, usually.'] },
];

const NPC_SHOP = {
  mira: [['coconut', 6, 8], ['berries', 10, 4], ['bottle_empty', 3, 15], ['bottle_clean', 4, 30], ['bandage', 4, 25], ['rope', 6, 18], ['fiber', 20, 3], ['planks', 20, 5], ['straw_hat', 2, 25], ['sandals', 2, 30], ['repair_kit', 3, 35], ['basic_backpack', 1, 60]],
  rusty: [['stone_axe', 1, 90], ['pickaxe', 1, 140], ['stone_knife', 1, 50], ['nails', 30, 4], ['metal_plate', 4, 45], ['scrap', 12, 8], ['torch', 3, 20], ['fuel_can', 2, 45], ['tire', 1, 120], ['car_battery', 1, 220], ['engine_part', 1, 380]],
  vex: [['engine_part', 2, 300], ['car_battery', 2, 180], ['tire', 3, 100], ['fuel_can', 4, 40], ['bandage', 4, 30]],
  // Part 7 farm traders (locked items unlock with your farming level — see NPC_SHOP_LOCK)
  lena: [['seed_wheat', 10, 4], ['seed_carrot', 10, 4], ['seed_potato', 10, 5], ['seed_berry', 6, 5], ['seed_cabbage', 8, 7], ['seed_tomato', 8, 8], ['seed_corn', 8, 8], ['seed_rice', 6, 12], ['seed_pumpkin', 5, 14], ['seed_watermelon', 5, 14], ['hoe', 1, 30], ['watering_can', 1, 45], ['compost', 6, 10]],
  pip: [['raw_fish', 6, 8], ['egg', 6, 7], ['flour', 4, 12], ['bottle_clean', 4, 30], ['cooked_fish', 3, 20]],
  rosa: [['crate_chicken', 3, 60], ['crate_goat', 1, 140], ['crate_sheep', 1, 160], ['crate_cow', 1, 260], ['animal_feed', 12, 6], ['shears', 1, 55], ['bottle_empty', 4, 15]],
};
const NPC_SHOP_LOCK = Object.fromEntries([
  ...Object.values(CROPS).map((C) => [C.seed, C.tier <= 1 ? 1 : C.tier === 2 ? 2 : 4]),
  ...Object.values(FARM_ANIMALS).map((A) => [A.crate, A.tier]), ['shears', 4],
]);
// base sell prices for farm goods (before friendship bonus)
const FARM_SELL = { wheat: 3, carrot: 3, potato: 3, tomato: 4, cabbage: 6, corn: 5, rice: 4, pumpkin: 12, watermelon: 12, berries: 1, egg: 4, milk: 9, wool: 10, manure: 2, flour: 6,
  cooked_fish: 8, baked_potato: 8, grilled_corn: 7, grilled_veg: 14, survival_meal: 10, veg_soup: 16, berry_meal: 12, corn_meal: 16, boiled_eggs: 9, rice_bowl: 12, pumpkin_soup: 22, garden_salad: 12, fruit_salad: 16, bread: 15, omelette: 18, hunters_stew: 26, fried_rice: 20, pumpkin_pie: 30 };
const NPC_BUYS = {
  mira: ['shell', 'gold', 'coconut', 'berries', 'fiber', 'wood', 'stone', 'crab_cooked', 'map_piece'],
  rusty: ['scrap', 'flint', 'metal_plate', 'nails', 'wood', 'stone', 'iron_ore'],
  vex: ['gold', 'ancient_relic', 'sulfur', 'scrap', 'shell'],
  lena: ['wheat', 'carrot', 'potato', 'tomato', 'cabbage', 'corn', 'rice', 'pumpkin', 'watermelon', 'berries'],
  pip: ['cooked_fish', 'baked_potato', 'grilled_corn', 'grilled_veg', 'survival_meal', 'veg_soup', 'berry_meal', 'corn_meal', 'boiled_eggs', 'rice_bowl', 'pumpkin_soup', 'garden_salad', 'fruit_salad', 'bread', 'omelette', 'hunters_stew', 'fried_rice', 'pumpkin_pie', 'flour'],
  rosa: ['egg', 'milk', 'wool', 'manure'],
};
// Part 8: Mira also buys clothing, accessories and repair kits; Rusty buys tools
NPC_BUYS.mira.push(...Object.values(ITEMS).filter((it) => it.category === 'clothing' || it.type === 'accessory').map((it) => it.id), 'repair_kit');
NPC_BUYS.rusty = (NPC_BUYS.rusty || []).concat(['iron_axe', 'iron_pickaxe', 'iron_hammer', 'machete', 'stone_axe', 'pickaxe', 'stone_knife', 'repair_kit', 'storage_upgrade']);
NPC_BUYS.mira.push('wheat', 'carrot', 'potato', 'tomato', 'corn', 'pumpkin', 'watermelon', 'egg');

class NPCManager {
  constructor(game) {
    this.game = game;
    this.npcs = [];
    this.camp = null;
    this.revealed = [];
  }
  get list() { return this.npcs; }
  get(id) { return this.npcs.find((n) => n.id === id); }
  level(n) { let l = 0; for (let i = 0; i < FRIEND_LEVELS.length; i++) if (n.friend >= FRIEND_LEVELS[i].min) l = i; return l; }
  levelName(n) { return FRIEND_LEVELS[this.level(n)].name; }
  _day() { return this.game.dayNight.day; }

  /* ---------------- camp & spawning ---------------- */
  _findCamp() {
    const W = this.game.world, sp = W.spawn;
    let best = null;
    for (let k = 0; k < 600; k++) {
      const a = (k / 600) * Math.PI * 2 * 3, d = 18 + (k % 20);
      const x = sp[0] + Math.cos(a) * d, z = sp[2] - Math.abs(Math.sin(a)) * d;
      const h = W.heightAt(x, z);
      if (h < 1.2) continue;
      let lo = 1e9, hi = -1e9;
      for (let i = -8; i <= 8; i += 4) for (let j = -8; j <= 8; j += 4) { const hh = W.heightAt(x + i, z + j); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
      if (lo < 0.6) continue;
      const blocked = [...W.nearbyColliders(x, z, 9)].length;
      const score = hi - lo + blocked * 0.6 + Math.abs(d - 26) * 0.02;
      if (!best || score < best.score) best = { x, z, score };
    }
    return best ? [best.x, W.heightAt(best.x, best.z), best.z] : [sp[0], sp[1], sp[2] - 25];
  }
  spawn(saved) {
    this.despawn();
    const g = this.game, W = g.world, M = g.models;
    this.revealed = (saved && saved._revealed) || [];
    const c = this._findCamp();
    this.camp = c;
    const at = (dx, dz) => { const x = c[0] + dx, z = c[2] + dz; return [x, W.heightAt(x, z), z]; };
    this.props = [];
    const prop = (model, fn, pos, rot = 0, col) => { const n = new Node(M.get(model, fn), { pos, rot: [0, rot, 0] }); W.root.add(n); this.props.push(n); if (col) W.addCollider({ type: 'circle', x: pos[0], z: pos[2], r: col, y0: pos[1] - 1, y1: pos[1] + 2.5, camp: true }); return n; };
    // central fire
    const fire = at(0, 0);
    prop('campfire', () => Models.campfire(), fire, 0, 0.6);
    this.fire = W._fireFx(W.root, fire);
    W.fires.push(this.fire);
    // tents (lean-tos), trader stall, workbench, garden, sign
    prop('b_shelter_L1', () => Models.shelter(), at(-6, -4), 0.6, null);
    prop('b_shelter_L1', () => Models.shelter(), at(6, -5), -0.6, null);
    prop('b_shelter_L1', () => Models.shelter(), at(0, -8), 0, null);
    prop('npc_table', () => Models.table(), at(6, 3), 0.3, 0.7);
    prop('crate', () => Models.crate(), at(7.4, 4.2), 0.5, 0.5);
    prop('barrel', () => Models.barrel(), at(5, 4.6), 0, 0.4);
    prop('workbench', () => Models.workbench(), at(-6, 3.5), -0.4, 0.9);
    for (let i = 0; i < 5; i++) prop('berrybush' + (i % 3), () => Models.bush(i % 3 + 1, true), at(-2 + i * 1.3, 7.5), i, null);
    prop('signpost', () => { const gg = new GeoBuilder(); gg.cylinder(0.08, 0.07, 2.2, 6, PAL.woodDark, [0, 0, 0]); gg.box(1.4, 0.45, 0.08, PAL.woodLight, [0.4, 1.6, 0]); gg.box(1.0, 0.35, 0.08, PAL.wood, [-0.3, 1.1, 0], [0, 0.4, 0]); return gg; }, at(2.5, -2.5), 0.3, 0.2);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; prop('npc_log', () => Models.log(), at(Math.cos(a) * 2.4, Math.sin(a) * 2.4), a + Math.PI / 2, null); }
    W.locations.push({ id: 'camp', name: "Survivors' Camp", pos: c, radius: 12, camp: true });
    const L = g.npcLife; // Part 19: cabins with furniture, kitchen, pantry and market around the camp
    L.restoreCamp(saved && saved._life);
    L.buildVillage(c, prop);
    // NPC spots
    const slots = [
      { home: at(-6, -2.5), work: at(-3, 4), sit: 0 }, { home: at(6, -3.5), work: at(6, 1.8), sit: 1 }, { home: at(0, -6.4), work: at(2.4, -3.4), sit: 2 },
      { home: at(-4.5, -5), work: at(-6, 2.4), sit: 3 }, { home: at(-1.5, -6), work: at(0, 6.6), sit: 4 }, { home: at(4.5, -6), work: at(-4.8, 3.2), sit: 5 }, { home: at(1.5, -6), work: at(1.6, -1.6), sit: 0.5 },
      { home: at(-7.5, 0), work: at(-3.2, 6.8), sit: 1.5 }, { home: at(7.5, -1), work: at(4.2, 5.6), sit: 2.5 },
      // Part 10: room for admin-created NPCs
      { home: at(-8.5, 3.5), work: at(-5.5, 6), sit: 3.5 }, { home: at(8.5, 3), work: at(5.8, 7.2), sit: 4.5 }, { home: at(0, 8.5), work: at(-1.5, 7.5), sit: 5.5 },
    ];
    this.slots = slots;
    this.savedAll = saved ? { ...saved } : {};
    // which NPCs live on this island (island NPCs only after you have found them)
    const isl = W.def.id, C = ISLAND_CONTENT[isl];
    const ids = (C ? C.npcs : NPC_DEFS.map((d) => d.id)).filter((id) => { const d = NPC_DEFS.find((x) => x.id === id); return d && (!d.unlock || g.explore.s.npcs.includes(id)); });
    for (const id of ids) this._spawnOne(NPC_DEFS.find((d) => d.id === id), saved);
    L.assignHomes();
  }
  addNpc(id) {
    const C = ISLAND_CONTENT[this.game.world.def.id];
    if (!this.camp || this.get(id) || !C || !C.npcs.includes(id)) return;
    this._spawnOne(NPC_DEFS.find((d) => d.id === id), this.savedAll);
    this.game.npcLife.assignHomes();
  }
  _spawnOne(def, saved) {
    const g = this.game, W = g.world, c = this.camp;
    const at = (dx, dz) => { const x = c[0] + dx, z = c[2] + dz; return [x, W.heightAt(x, z), z]; };
    const sp = this.slots[this.npcs.length % this.slots.length];
    {
      const st = (saved && saved[def.id]) || {};
      const model = new CharacterModel(g.renderer.gl, def.look[0], def.look[1], def.look[2], g.npcLife.lookFor(def)); // Part 19: climate clothing, faces & hair
      W.root.add(model.root);
      const sa = (sp.sit / 6) * Math.PI * 2;
      const n = {
        id: def.id, def, model, spots: { ...sp, sitPos: at(Math.cos(sa) * 2.4, Math.sin(sa) * 2.4) },
        pos: sp.home.slice(), yaw: 0, target: null, act: 'idle', actT: 0, wait: Math.random() * 3,
        friend: st.friend || 0, talks: st.talks || 0, lastTalkDay: st.lastTalkDay || 0, smallTalkDay: st.smallTalkDay || 0, smallTalkN: st.smallTalkN || 0,
        history: st.history || [], trades: st.trades || [], flags: st.flags || {}, stock: st.stock || this._stock(def.id), stockDay: st.stockDay || 0, sold: st.sold || {}, wants: st.wants || null, wantsDay: st.wantsDay || 0, lastVisitDay: st.lastVisitDay || 0,
        greetT: 0, bubble: null, bubbleT: 0,
      };
      // shops added in later parts (e.g. Lena's seeds) appear in older saves too
      for (const it of this._stock(def.id)) if (!n.stock.some((x) => x.item === it.item)) n.stock.push(it);
      n.tag = document.createElement('div');
      n.tag.className = 'nametag npc';
      document.getElementById('scr-game').appendChild(n.tag);
      g.npcLife.attach(n, st.life); // Part 19: profession, needs, memory, work
      this.npcs.push(n);
      this._place(n);
      if (this.away && this.away[def.id]) this.setAway(n, true);
    }
  }
  /* NPC expeditions (world event): hidden while away */
  setAway(n, away) {
    n.away = away;
    n.model.root.visible = !away;
    if (away) n.tag.style.display = 'none';
  }
  despawn() {
    for (const n of this.npcs) { if (n.model.root.parent) n.model.root.parent.remove(n.model.root); n.model.dispose(); n.tag.remove(); }
    this.npcs = [];
    if (this.props) for (const p of this.props) if (p.parent) p.parent.remove(p);
    this.props = [];
    if (this.game.npcLife) this.game.npcLife.clearVillage();
  }
  _stock(id) { return (NPC_SHOP[id] || []).map(([item, qty]) => ({ item, qty })); }
  _place(n) { n.model.root.pos = n.pos.slice(); n.model.root.rot = [0, n.yaw, 0]; }

  /* ---------------- schedule & behaviour ---------------- */
  scheduleFor(n) {
    const h = this.game.dayNight.time;
    if (h >= 22 || h < 6) return 'sleep';
    if (h < 8) return 'morning';
    if (h < 17) return 'work';
    return 'evening';
  }
  _goto(n, p) { n.target = p.slice(); n.act = 'walk'; }
  _say(n, text, secs = 4) { n.bubble = text; n.bubbleT = performance.now() + secs * 1000; }
  update(dt) {
    const g = this.game, p = g.player, L = g.npcLife;
    if (!p || !this.npcs.length) return;
    const day = this._day();
    // visiting the camp each day builds friendship with everyone a little
    if (this.camp && V3.dist2D(p.pos, this.camp) < 12) for (const n of this.npcs) if (n.lastVisitDay !== day) { n.lastVisitDay = day; n.friend = Math.min(100, n.friend + 1); }
    L.frame(dt); // Part 19: clock, needs, reactions, conversations (throttled)
    const counts = { full: 0, mid: 0, far: 0, hidden: 0 };
    for (const n of this.npcs) {
      if (n.away) continue;
      const dist = V3.dist2D(n.pos, p.pos);
      // Part 19 performance: nearby active NPCs every frame, others less often, far ones coarse and without animation
      const tier = L.tier(n, dist);
      counts[['full', 'mid', 'far', 'hidden'][tier]]++;
      n._acc = (n._acc || 0) + dt;
      const every = tier === 0 ? 0 : tier === 1 ? 0.2 : 1;
      if (n._acc < every) continue;
      const sdt = Math.min(n._acc, 2);
      n._acc = 0;
      n.model.root.visible = tier < 3;
      if (tier >= 2 && n.tag.style.display !== 'none') n.tag.style.display = 'none';
      this._tick(n, sdt, dist, tier, day);
    }
    L.stats = counts;
  }
  _tick(n, dt, dist, tier, day) {
    const g = this.game, p = g.player, L = g.npcLife;
    const sched = this.scheduleFor(n);
    if (n.stockDay !== day) { this.restock(n, day); }
    if (n.wantsDay !== day) { n.wantsDay = day; const f = n.def.favorites[day % n.def.favorites.length]; n.wants = { item: f, qty: 2 + (day % 3) }; }
    n.wait -= dt;
    if (n.sched !== sched) { n.sched = sched; n.wait = Math.random() * 1.5; if (n.act !== 'walk' && n.act !== 'greet') n.act = 'idle'; }
    // greeting the player (not while asleep; wary NPCs keep it short)
    if (tier === 0 && n.life.act !== 'sleep' && n.act !== 'sleep' && dist < 5 && performance.now() > n.greetT && !g.ui.npcDialogOpen && !n.chat) {
      n.greetT = performance.now() + 45000;
      n.act = 'greet'; n.actT = 2.6; n.target = null; n.path = []; n.final = null;
      n.model.play('wave');
      const att = L.attitude(n), mem = L.memoryLine(n);
      this._say(n, att === 'wary' ? NPC_LINES.wary[n.talks % NPC_LINES.wary.length] : mem && Math.random() < 0.35 ? mem : L.news && Math.random() < 0.4 ? NPC_LINES.clanNews[0].replace('{news}', L.news.text) : this.greeting(n));
    }
    if (n.act === 'greet') {
      n.actT -= dt;
      n.yaw = MathU.angleLerp(n.yaw, Math.atan2(p.pos[0] - n.pos[0], p.pos[2] - n.pos[2]), Math.min(1, dt * 6));
      if (n.actT <= 0) { n.act = 'idle'; n.wait = Math.min(n.wait, 0.5); }
    } else if (n.act === 'walk' && n.target) {
      const dx = n.target[0] - n.pos[0], dz = n.target[2] - n.pos[2], d = Math.hypot(dx, dz);
      if (d < 0.25) { if (!L.nextLeg(n)) { n.target = null; n.act = 'arrived'; } }
      else {
        const sp = (n.run ? 3.4 : 1.5) * dt;
        n.pos[0] += (dx / d) * Math.min(sp, d); n.pos[2] += (dz / d) * Math.min(sp, d);
        n.pos[1] = g.world.groundAt(n.pos[0], n.pos[2], n.pos[1] + 0.5);
        n.yaw = MathU.angleLerp(n.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
      }
    } else if (n.chat) {
      if (n.talkTo) n.yaw = MathU.angleLerp(n.yaw, Math.atan2(n.talkTo.pos[0] - n.pos[0], n.talkTo.pos[2] - n.pos[2]), Math.min(1, dt * 5));
    } else if (n.wait <= 0) {
      // Part 19: the routine, needs, weather, danger and profession decide the next activity
      n.wait = 4 + Math.random() * 6;
      if (L.busy(n)) n.wait = 1; // Part 19: finish the job first
      else {
        n.seat = false;
        const said = n.life.lineT;
        L.decide(n);
        // small talk only when the situation (storm, raid, hunger…) did not already make them speak
        if (n.life.lineT === said && tier === 0 && dist < 9 && n.life.act !== 'sleep' && Math.random() < 0.25) this._say(n, this.reaction(n));
      }
    }
    if (n.act === 'arrived') n.act = L.arrived(n);
    L.tick(n, dt, tier);
    // animation per activity
    const m = n.model, anim = L.anim(n);
    const lie = n.act === 'sleep';
    if (n.act === 'sleep' && (!n.bubble || n.bubble === 'Zzz…') && tier === 0) this._say(n, 'Zzz…', 2);
    if (n.act === 'sit' && !n.seat && this.camp) n.yaw = MathU.angleLerp(n.yaw, Math.atan2(this.camp[0] - n.pos[0], this.camp[2] - n.pos[2]), dt * 3);
    else if (n.act === 'look') n.yaw += Math.sin(performance.now() / 900) * dt * 0.8;
    if (n.act !== 'greet' && !(m.anim === 'wave' || (m.anim || '').startsWith('e_'))) m.play(anim);
    else if (n.act !== 'greet' && m.emoting === false) m.play(anim);
    if (tier <= 1) L.setHeld(n);
    // lying down: the body is centred on the bed (or the shelter bedroll)
    m.root.pos = lie ? [n.pos[0] + Math.sin(n.yaw) * 0.9, n.pos[1] + 0.22, n.pos[2] + Math.cos(n.yaw) * 0.9] : [n.pos[0], n.pos[1], n.pos[2]]; // feet at the foot end, head on the pillow
    m.root.rot = [lie ? -Math.PI / 2 : 0, n.yaw, 0];
    if (tier <= 1 && dist < 70) {
      // Part 20: detail by distance; faces talk while a speech bubble or dialogue line is showing; moods from needs
      m.setLod(CharacterModel.lodFor(dist));
      if (m.lod === 0) {
        m.talking = !!(n.bubble && performance.now() < n.bubbleT && n.bubble !== 'Zzz…') || g.ui.npc.speaking(n);
        const nd = n.life && n.life.needs;
        m.expr = lie ? 'sleeping' : n.act === 'cower' ? 'surprised' : n.act === 'greet' ? 'happy' : nd && (nd.energy < 22 || nd.rest < 18) ? 'tired' : nd && (nd.hunger < 18 || nd.safety < 35) ? 'sad' : null;
      }
      m.update(dt, n.act === 'walk' ? (n.run ? 3.4 : 1.5) : 0);
    }
    // name tag + speech bubble
    const sp = tier === 0 && dist < 16 && g.renderer.project([n.pos[0], n.pos[1] + (lie ? 0.9 : 2.3), n.pos[2]]);
    if (sp) {
      n.tag.style.display = '';
      n.tag.style.transform = `translate(${sp[0]}px, ${sp[1]}px) translate(-50%, -100%)`;
      const bubble = n.bubble && performance.now() < n.bubbleT && g.save.settings.subtitles !== false ? `<span class="bubble">${esc(n.bubble)}</span>` : ''; // Parts 27/28: subtitles setting
      const P = L.P(n), key = n.def.name + this.level(n) + bubble + P.icon;
      if (n._tagKey !== key) { n._tagKey = key; n.tag.innerHTML = `${bubble}<b translate="no">${esc(n.def.name)}</b><small>${P.icon} ${esc(n.def.role)} · ${'♥'.repeat(this.level(n) + 1)}</small>`; }
    } else n.tag.style.display = 'none';
  }
  greeting(n) {
    const lv = this.level(n), lines = n.def.greet[lv], h = this.game.dayNight.time;
    const timeLine = h < 10 ? 'Morning! ' : h > 19 ? 'Evening. ' : '';
    return timeLine + lines[(n.talks + this._day()) % lines.length];
  }
  reaction(n) {
    const g = this.game, p = g.player, h = g.dayNight.time;
    if (p.health < 35) return 'You look hurt! Use a bandage.';
    if (p.thirst < 25) return 'You look parched. The spring is close by.';
    if (p.hunger < 25) return 'Your stomach is growling from here!';
    if (h > 18.5) return 'Getting dark. Stay near the fire.';
    if (g.inventory.equippedTool && g.inventory.equippedTool.id === 'torch' && h > 17) return 'Nice torch. Smart.';
    const opts = { tom: 'Back in my day, we had nets.', mira: 'Shells! Get your shells here!', jonas: 'I wonder what\'s past the ridge…', ada: 'That beam is crooked. Mine, I mean.', lena: 'Grow, little berries, grow.', rusty: 'Where did I put that wrench…', koa: 'Listen to the waves. They tell the time.' };
    return opts[n.id] || n.def.idle;
  }
  /* ---------------- friendship ---------------- */
  addFriendship(n, amt, reason) {
    if (amt > 0) amt *= GAME_CFG.npcFriendship; // Part 10: admin setting
    const before = this.level(n);
    n.friend = MathU.clamp(n.friend + amt, 0, 100);
    const after = this.level(n);
    if (after > before) {
      this.game.ui.toast(`💛 ${n.def.name} now sees you as ${FRIEND_LEVELS[after].name}!`, 'good', true);
      this.game.audio.sfx('reward');
      this.game.stats('npc_friend_levels', 1);
      if (this.game.cos) this.game.cos.onNpcLevel(n.def.id, after); // Part 14: gems + friendship cosmetics
    } else if (amt > 0 && reason) this.game.ui.toast(`+${amt} friendship with ${n.def.name} (${reason})`, 'info');
  }
  log(n, who, text) { n.history.push({ who, text, day: this._day(), t: this.game.dayNight.clockString() }); if (n.history.length > 40) n.history.shift(); }
  /* ---------------- interaction provider ---------------- */
  interactables(pos, facing, out) {
    if (this.game.building.active) return;
    for (const n of this.npcs) {
      if (n.away) continue;
      const dx = n.pos[0] - pos[0], dz = n.pos[2] - pos[2], d = Math.hypot(dx, dz);
      if (d > 2.6) continue;
      const dot = d > 0.3 ? (dx * facing[0] + dz * facing[2]) / d : 1;
      if (dot < 0.1) continue;
      const asleep = n.act === 'sleep';
      const acts = [{ key: 'interact', label: asleep ? 'Wake & talk' : 'Talk', run: () => { this.game.ui.npc.openDialogue(n); return {}; } }];
      if (n.def.trader) acts.push({ key: 'alt', label: 'Trade', run: () => { this.game.ui.npc.openTrade(n); return {}; } });
      out.push({ key: 'npc' + n.id, name: `${n.def.name} — ${n.def.role}`, detail: `${this.levelName(n)} · ${n.friend}/100`, hint: asleep ? 'Sleeping' : '', pos: n.pos, score: d - dot - 0.6, actions: acts });
    }
  }
  /* ---------------- trading (coins = profile currency) ---------------- */
  priceMul(n) { if (this.game.mp && this.game.mp.inWorld) return GAME_CFG.npcPrices; return [1, 0.97, 0.93, 0.85][this.level(n)] * GAME_CFG.npcPrices; } // Part 19: the server prices shared-world trades
  lockedFor(item) { const lv = NPC_SHOP_LOCK[item]; return lv && this.game.farm && this.game.farm.level < lv ? `Farming level ${lv}` : null; }
  /* Part 23/24: a market that moves — each day traders restock half of what is missing (not a full reset),
     buying gets dearer as stock runs low, and selling lots of one thing on one day lowers what they pay.
     In shared worlds the server's prices (from npc_stock) are shown and charged. */
  restock(n, day) {
    const list = NPC_SHOP[n.id] || [], stock = {};
    for (const st of n.stock) stock[st.item] = st.qty;
    const days = n.stockDay ? Math.max(1, day - n.stockDay) : 99;
    Econ.restock(stock, list, days);
    for (const it of this._stock(n.id)) { const st = n.stock.find((x) => x.item === it.item); if (st) st.qty = stock[it.item]; else n.stock.push({ item: it.item, qty: stock[it.item] }); }
    n.stockDay = day; n.sold = {};
  }
  buyPrice(n, item) {
    if (n.srvPrices && n.srvPrices[item] && this.game.mp && this.game.mp.inWorld) return n.srvPrices[item];
    const e = (NPC_SHOP[n.id] || []).find((x) => x[0] === item); if (!e) return null;
    const st = n.stock.find((x) => x.item === item);
    return Math.max(1, Math.round(Econ.buyUnit(e[2], st ? st.qty : e[1], e[1]) * this.priceMul(n)));
  }
  basePrice(n, item) { const e = (NPC_SHOP[n.id] || []).find((x) => x[0] === item); return e ? e[2] : null; }
  sellPrice(n, item) {
    if (!(NPC_BUYS[n.id] || []).includes(item) || ItemDB.isQuest(item)) return null;
    if (n.srvSells && n.srvSells[item] && this.game.mp && this.game.mp.inWorld) return n.srvSells[item];
    // Part 8: base price from the item database (rarity raises the value); a few hand-tuned prices stay
    const base = { shell: 5, gold: 50, map_piece: 40, ancient_relic: 120, iron_ore: 6, sulfur: 8, ...FARM_SELL }[item] || Math.max(1, Math.round(ItemDB.value(item) * 0.6));
    return Math.max(1, Math.round(Econ.sellUnit(base, (n.sold || {})[item]) * (2 - this.priceMul(n))));
  }
  buy(n, item, qty) {
    qty = Math.floor(qty);
    if (!(qty >= 1)) return { error: 'Invalid amount' };
    const st = n.stock.find((x) => x.item === item), price = this.buyPrice(n, item), prof = this.game.save.profile, inv = this.game.inventory;
    if (!st || !price) return { error: 'Not for sale' };
    if (this.lockedFor(item)) return { error: `${ITEMS[item].name} unlocks at ${this.lockedFor(item)}` };
    if (qty < 1 || qty > st.qty) return { error: `Only ${st.qty} in stock` };
    const total = price * qty;
    if (prof.coins < total) return { error: `You need ${total} coins (you have ${prof.coins})` };
    if (!inv.bag.canAdd({ [item]: qty })) return { error: 'Not enough inventory space' };
    if (!this.game.currency.spend('coins', total, 'npc trade', `${qty}× ${ITEMS[item].name} from ${n.def.name}`)) return { error: 'Payment failed' };
    st.qty -= qty;
    inv.addItems({ [item]: qty });
    this.game.save.saveProfile();
    this.log(n, 'you', `Bought ${qty}× ${ITEMS[item].name} for ${total} coins`);
    this.game.stats('npc_trades', 1);
    this.trade(n, 'buy', item, qty, total);
    return { ok: true, total };
  }
  sell(n, item, qty) {
    qty = Math.floor(qty);
    const price = this.sellPrice(n, item), inv = this.game.inventory, prof = this.game.save.profile;
    if (!price) return { error: `${n.def.name} doesn't buy that` };
    if (qty < 1 || inv.count(item) < qty) return { error: 'You do not have that many' };
    inv.consume({ [item]: qty });
    this.game.currency.add('coins', price * qty, 'npc trade', { note: `Sold ${qty}× ${ITEMS[item].name} to ${n.def.name}` });
    const st = n.stock.find((x) => x.item === item);
    if (st) st.qty = Math.min(((NPC_SHOP[n.id] || []).find((x) => x[0] === item) || [0, 99])[1] * 2, st.qty + qty);
    n.sold = n.sold || {}; n.sold[item] = (n.sold[item] || 0) + qty;
    this.game.save.saveProfile();
    this.log(n, 'you', `Sold ${qty}× ${ITEMS[item].name} for ${price * qty} coins`);
    this.game.stats('npc_trades', 1);
    this.trade(n, 'sell', item, qty, price * qty);
    return { ok: true, total: price * qty };
  }
  /* Part 19: trade history (also kept by the server in shared worlds) and NPC memory */
  trade(n, side, item, qty, total) {
    n.trades = n.trades || [];
    n.trades.unshift({ side, item, qty, total, day: this._day(), t: this.game.dayNight.clockString(), at: Date.now() });
    if (n.trades.length > 30) n.trades.length = 30;
    this.game.npcLife.onTrade(n, `${side === 'buy' ? 'bought' : 'sold'} ${qty}× ${ITEMS[item].name}`);
  }
  /* shared worlds: the server checks the trader, the item, the stock and the price, then the client applies it */
  async tradeShared(n, side, item, qty) {
    const g = this.game, inv = g.inventory, prof = g.save.profile;
    qty = Math.floor(qty);
    if (!(qty >= 1)) return { error: 'Invalid amount' };
    if (side === 'buy') {
      const price = this.buyPrice(n, item);
      if (!price) return { error: 'Not for sale' };
      if (this.lockedFor(item)) return { error: `${ITEMS[item].name} unlocks at ${this.lockedFor(item)}` };
      if (!inv.bag.canAdd({ [item]: qty })) return { error: 'Not enough inventory space' };
      if (prof.coins < price * qty) return { error: `You need ${price * qty} coins (you have ${prof.coins})` };
    } else if (!this.sellPrice(n, item) || inv.count(item) < qty) return { error: !this.sellPrice(n, item) ? `${n.def.name} doesn't buy that` : 'You do not have that many' };
    let r;
    try { r = await g.net.request('npc_trade', { npc: n.id, side, item, qty, coins: prof.coins }); } catch (e) { return { error: e.message }; }
    const st = n.stock.find((x) => x.item === item);
    if (st && typeof r.stock === 'number') st.qty = r.stock;
    g.net.request('npc_stock', { npc: n.id }).then((s2) => { n.srvPrices = s2.prices; n.srvSells = s2.sells; }).catch(() => {}); // prices moved
    if (side === 'buy') {
      if (!g.currency.spend('coins', r.total, 'npc trade', `${qty}× ${ITEMS[item].name} from ${n.def.name} (server-checked)`)) return { error: 'Payment failed' };
      inv.addItems({ [item]: qty });
    } else { inv.consume({ [item]: qty }); g.currency.add('coins', r.total, 'npc trade', { note: `Sold ${qty}× ${ITEMS[item].name} to ${n.def.name} (server-checked)` }); }
    g.save.saveProfile();
    this.log(n, 'you', `${side === 'buy' ? 'Bought' : 'Sold'} ${qty}× ${ITEMS[item].name} for ${r.total} coins (server-checked)`);
    g.stats('npc_trades', 1);
    this.trade(n, side, item, qty, r.total);
    return { ok: true, total: r.total, server: true };
  }
  /* ---------------- services unlocked by friendship ---------------- */
  service(n) {
    const g = this.game, lv = this.level(n), day = this._day(), inv = g.inventory, prof = g.save.profile;
    const once = (key) => { if (n.flags[key] === day) return false; n.flags[key] = day; return true; };
    switch (n.def.service) {
      case 'bandages':
        if (lv < 2) return { error: 'Tom only patches up people he trusts (Friendly).' };
        if (!once('svc')) return { error: 'Come back tomorrow.' };
        inv.addItems({ bandage: 2 }); return { items: { bandage: 2 }, msg: 'Tom hands you two clean bandages.' };
      case 'basket':
        if (lv < 2) return { error: 'Lena shares her harvest with friends (Friendly).' };
        if (!once('svc')) return { error: 'The next basket will be ready tomorrow.' };
        { const items = { berries: 4, coconut: 2 }; const extra = Loot.roll('npc_gift', { luck: inv.stat('luck') }); for (const k in extra) items[k] = (items[k] || 0) + extra[k]; if (!inv.canAdd(items)) { n.flags.svc = 0; return { error: 'Your bag is full.' }; } inv.addItems(items); return { items, msg: 'Lena gives you a basket of food (and a little extra).' }; }
      case 'repair_tool': {
        const t = inv.equippedTool;
        if (!t || t.dur === undefined) return { error: 'Equip the tool you want repaired.' };
        const max = ITEMS[t.id].durability, missing = max - t.dur;
        if (missing < 1) return { error: 'That tool is in perfect shape.' };
        const cost = Math.max(5, Math.round(missing * 0.4 * this.priceMul(n)));
        if (prof.coins < cost) return { error: `Repair costs ${cost} coins.` };
        if (!g.currency.spend('coins', cost, 'npc service', `Tool repair by ${n.def.name}`)) return { error: 'Payment failed' };
        t.dur = max; inv.changed(); g.save.saveProfile();
        return { msg: `Rusty repaired your ${ITEMS[t.id].name} for ${cost} coins.` };
      }
      case 'repair_base': {
        if (lv < 3) return { error: 'Ada repairs bases only for people she trusts (Trusted).' };
        if (!once('svc')) return { error: 'Ada has already worked today.' };
        let k = 0;
        for (const s of g.building.structures) if (s.done && s.hp < s.maxHp && V3.dist2D(s.pos, g.player.pos) < 30) { s.hp = s.maxHp; g.building._applyProgress(s); k++; }
        return { msg: k ? `Ada repaired ${k} structures near you.` : 'Ada found nothing to repair near you.' };
      }
      case 'reveal': {
        if (lv < 2) return { error: 'Jonas shares his maps with friends (Friendly).' };
        const loc = g.world.locations.find((l) => !g.player.discovered.includes(l.id) && !l.camp);
        if (!loc) return { msg: 'You have already found every place I know.' };
        const dx = loc.pos[0] - g.player.pos[0], dz = loc.pos[2] - g.player.pos[2];
        const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
        const a = Math.atan2(dx, -dz), dir = dirs[(Math.round(a / (Math.PI / 4)) + 8) % 8];
        if (!this.revealed.includes(loc.id)) this.revealed.push(loc.id);
        return { msg: `${loc.name} lies to the ${dir}, about ${Math.round(Math.hypot(dx, dz))} m from here. I marked it on your compass.` };
      }
      case 'herbs': case 'ore': case 'fish': {
        if (lv < 2) return { error: `${n.def.name} shares with friends (Friendly).` };
        if (!once('svc')) return { error: 'Come back tomorrow.' };
        const items = { herbs: { wild_herbs: 3, bandage: 1 }, ore: { iron_ore: 4 }, fish: { crab_cooked: 2 } }[n.def.service];
        if (!inv.bag.canAdd(items)) { n.flags.svc = 0; return { error: 'Your bag is full.' }; }
        inv.addItems(items);
        return { items, msg: `${n.def.name} hands you something useful.` };
      }
      case 'lore': {
        const loc = g.world.locations.find((l) => !g.player.discovered.includes(l.id) && !this.revealed.includes(l.id) && !g.explore.isRevealed(l.id) && !l.camp);
        if (lv < 1) return { error: 'Echo only shares findings with acquaintances.' };
        if (!loc) return { msg: 'You have found every site I know of.' };
        g.explore.reveal(loc.id);
        return { msg: `My notes mention "${loc.name}". I marked it on your map.` };
      }
      case 'recipe': {
        // Pip teaches cooking recipes (friendship + coins)
        const next = COOK_RECIPES.find((R) => R.learn === 'pip' && !g.farm.known.has(R.id));
        if (!next) return { msg: 'You know every recipe I can teach. Now go cook for everyone!' };
        if (lv < 1) return { error: 'Pip teaches recipes to people he knows (Acquaintance). Chat with him or bring him eggs, milk or tomatoes.' };
        const cost = Math.round(40 * this.priceMul(n));
        if (prof.coins < cost) return { error: `Pip's lesson for ${next.name} costs ${cost} coins.` };
        if (!g.currency.spend('coins', cost, 'npc service', `Recipe lesson: ${next.name}`)) return { error: 'Payment failed' };
        g.save.saveProfile();
        g.farm.learn(next.id);
        g.stats('recipes_learned', 1);
        return { msg: `Pip taught you ${next.name}! (−${cost} coins) Ingredients: ${Object.entries(next.in).map(([k, q]) => `${q} ${ITEMS[k].name}`).join(', ')} · at ${next.stations.map((x) => COOK_STATIONS[x].name).join(' / ')}.` };
      }
      case 'vet': {
        // Rosa nurses your sick or unhappy animals once a day
        if (lv < 1) return { error: 'Rosa helps people she knows (Acquaintance).' };
        if (!once('svc')) return { error: 'Rosa has done her rounds today. Come back tomorrow.' };
        let k = 0;
        for (const s of g.building.structures) if (s.done && s.farm && s.farm.kind === 'pen') for (const a of s.farm.animals) if (a.health < 90 || a.happy < 70) { if (!g.mp || !g.mp.inWorld) { a.health = Math.max(a.health, 90); a.happy = Math.max(a.happy, 70); a.sick = false; } k++; }
        if (g.mp && g.mp.inWorld) return { msg: 'In a shared world your animals are cared for on the server — keep their feeders and troughs full.' };
        return { msg: k ? `Rosa checked ${k} animal${k > 1 ? 's' : ''}: healthy and content again.` : 'Your animals are all in good shape. Well done!' };
      }
      case 'hint': {
        const ch = g.progress.currentChapter();
        const next = ch && ch.items.find((o) => !g.progress.done.has(o.id));
        return { msg: next ? `Your next step: ${next.text.toLowerCase()}. ${g.dayNight.isNight ? 'But rest first — the night is dangerous.' : 'Go now, while it is light.'}` : 'You have learned all I can teach. Help others now.' };
      }
    }
    return { error: 'Nothing to offer.' };
  }
  gift(n) {
    const w = n.wants, inv = this.game.inventory;
    if (!w) return { error: 'Nothing requested today.' };
    if (n.flags.giftDay === this._day()) return { error: 'You already helped today. Thank you!' };
    if (inv.count(w.item) < w.qty) return { error: `${n.def.name} asked for ${w.qty}× ${ITEMS[w.item].name} (you have ${inv.count(w.item)}).` };
    inv.consume({ [w.item]: w.qty });
    n.flags.giftDay = this._day();
    this.game.currency.add('coins', 10 * w.qty, 'npc gift', { note: `Helped ${n.def.name}` });
    this.addFriendship(n, 6, 'gift');
    this.game.stats('npc_gifts', 1);
    this.game.npcLife.onHelped(n, `brought ${w.qty}× ${ITEMS[w.item].name}`); // Part 19: remembered
    return { msg: `${n.def.name} is delighted! (+${10 * w.qty} coins)` };
  }
  serialize() {
    const o = { ...(this.savedAll || {}), _revealed: this.revealed, _life: this.game.npcLife.saveCamp() };
    for (const n of this.npcs) o[n.id] = { friend: n.friend, talks: n.talks, lastTalkDay: n.lastTalkDay, smallTalkDay: n.smallTalkDay, smallTalkN: n.smallTalkN, history: n.history, flags: n.flags, stock: n.stock, stockDay: n.stockDay, sold: n.sold || {}, wants: n.wants, wantsDay: n.wantsDay, lastVisitDay: n.lastVisitDay, trades: n.trades || [], life: this.game.npcLife.save(n) };
    return o;
  }
}

/* =========================================================
   Part 19 data: NPC professions, daily routines, needs,
   settlers, original dialogue, social topics, reactions and
   NPC request (mission) templates. Loaded by the client and
   by the server sandbox (work caps, merchant rules), so the
   same limits apply on both sides.
   All dialogue here is original.
   ========================================================= */
const NPC_PROFESSIONS = {
  farmer: { icon: '🌾', label: 'Farmer', anim: 'water', tool: 'hoe', work: 'farm', cap: 12, desc: 'Waters dry crops, harvests ripe ones and replants with seeds from the assigned storage.' },
  builder: { icon: '🔨', label: 'Builder', anim: 'build', tool: 'stone_hammer', work: 'construct', cap: 0, desc: 'Helps finish your unfinished constructions near the assigned storage.' },
  woodcutter: { icon: '🪓', label: 'Wood collector', anim: 'gather', tool: 'stone_axe', work: 'collect', node: 'tree', carry: 6, cap: 18, desc: 'Chops real trees (they regrow on the normal timer) and carries the wood to the assigned storage.' },
  stonecutter: { icon: '⛏', label: 'Stone collector', anim: 'gather', tool: 'pickaxe', work: 'collect', node: 'rock', carry: 6, cap: 18, desc: 'Breaks real rocks and carries the stone to the assigned storage.' },
  cook: { icon: '🍳', label: 'Cook', anim: 'stir', tool: null, work: 'cook', cap: 8, desc: 'Cooks raw food from the camp pantry or the assigned storage at the camp kitchen.' },
  merchant: { icon: '💰', label: 'Merchant', anim: 'talk', tool: null, work: 'stall', cap: 0, desc: 'Keeps the market stall open during the day.' },
  guard: { icon: '🛡', label: 'Guard', anim: 'alert', tool: 'torch', work: 'patrol', cap: 0, night: true, desc: 'Patrols the camp at night, warns about animals and raids and drives predators off.' },
  repair: { icon: '🔧', label: 'Repair worker', anim: 'build', tool: 'stone_hammer', work: 'repair', cap: 4, desc: 'Repairs damaged structures near the assigned storage with materials from that storage.' },
  fisher: { icon: '🎣', label: 'Fisher', anim: 'fish', tool: 'rod', work: 'fish', cap: 6, desc: 'Fishes at the shore; the catch feeds the camp pantry first, then the assigned storage.' },
  clanworker: { icon: '🏴', label: 'Clan worker', anim: 'carry', tool: null, work: 'haul', cap: 40, desc: 'In a shared world: carries items from the assigned storage into your clan storage (server-checked).' },
  // roles of the earlier NPCs that do not produce goods
  scout: { icon: '🧭', label: 'Scout', anim: 'look', tool: null, work: 'scout', cap: 0, desc: 'Knows the island; gives exploration requests.' },
  guide: { icon: '🧙', label: 'Guide', anim: 'look', tool: null, work: 'guide', cap: 0, desc: 'Advises newcomers; gives help requests.' },
  herbalist: { icon: '🌿', label: 'Herbalist', anim: 'gather', tool: null, work: 'collect', node: 'herb', carry: 4, cap: 8, desc: 'Picks wild herbs and brings them to the assigned storage.' },
  archivist: { icon: '📜', label: 'Archivist', anim: 'look', tool: null, work: 'scout', cap: 0, desc: 'Studies the ruins; gives exploration requests.' },
};
const NPC_PROFESSION_OF = { tom: 'fisher', mira: 'merchant', jonas: 'scout', ada: 'builder', lena: 'farmer', pip: 'cook', rosa: 'farmer', rusty: 'repair', koa: 'guide', tala: 'herbalist', bjorn: 'stonecutter', echo: 'archivist', nanuq: 'fisher', vex: 'merchant', hana: 'woodcutter', dario: 'guard', sefa: 'clanworker', milo: 'stonecutter' };
// shared-world NPC work the server accepts (per player, per NPC, per day)
const NPC_WORK_RULES = {
  collect: { tree: { wood: 6 }, rock: { stone: 6 }, herb: { wild_herbs: 2 } },
  fish: { raw_fish: 1 },
  haulPerDay: 40,
};
const NPC_COOK = { raw_fish: 'cooked_fish', raw_meat: 'cooked_meat', potato: 'baked_potato', corn: 'grilled_corn', crab_raw: 'crab_cooked' };
const NPC_FOOD_RESTORE = 45;
const NPC_PANTRY_CAP = 40;
const NPC_PANTRY_START = { coconut: 6, berries: 8, cooked_fish: 3 };
const NPC_CFG = {
  // needs drift per in-game hour (100 = full)
  hunger: 6.5, energyWork: 9, energyRest: 25, restAwake: 4.2, restSleep: 15, safetyRecover: 30,
  eatBelow: 38, tiredBelow: 25, sleepyBelow: 15, unsafeBelow: 40,
  // performance: distances (m) and how many NPCs run full AI at once
  near: 40, mid: 90, far: 160, maxActive: 8, maxActiveMobile: 5, mobileNear: 30, mobileMid: 70,
  chatEvery: 25, chatRange: 3.5, maxChats: 2,
  requestMax: 3, requestDays: 3,
};
/* daily routine blocks (start hour). Each NPC shifts it by a personal offset (−0.75 … +0.75 h). Guards work nights. */
const NPC_ROUTINE = [[0, 'sleep'], [6, 'wake'], [6.5, 'eat'], [7.5, 'work'], [12, 'eat'], [13, 'work'], [16.5, 'market'], [17.5, 'social'], [19, 'eat'], [20, 'rest'], [22, 'sleep']];
const NPC_ROUTINE_NIGHT = [[0, 'work'], [7, 'eat'], [8, 'sleep'], [15, 'social'], [17, 'eat'], [18, 'rest'], [19.5, 'work']];
const NPC_ACT_LABEL = { sleep: 'Sleeping', wake: 'Getting up', eat: 'Eating', work: 'Working', market: 'At the market', social: 'Chatting', rest: 'Resting', shelter: 'Sheltering', flee: 'Taking cover', alert: 'On alert' };
/* new settlers (Part 19) — they live in the camp on every island */
const NPC_SETTLERS = [
  { id: 'hana', name: 'Hana', role: 'Wood Collector', icon: '🪓', look: ['maya', 1, 'none'], hair: 'bun', skin: 0xb07a52, personality: 'steady and practical', favorites: ['rope', 'coconut', 'berries'], service: null,
    intro: 'I\'m Hana. I keep the camp in firewood and planks. Give me an axe and a quiet morning and I\'m happy.', idle: 'Good grain on that palm.',
    small: ['Busy. The fire eats wood faster than I can chop it.', 'The palms by the dunes are coming back nicely.', 'Good day. Three full loads before lunch.', 'Honestly? Working near you makes the days go faster.'],
    greet: [['Mind the axe.', 'Hm? Oh, hello.'], ['Back again?', 'Need wood? I might have some.'], ['Good to see you!', 'Come, sit a moment.'], ['My favourite neighbour!', 'There you are — I saved you a seat.']],
    lore: ['Never chop the young palms. Give them a few days and they double.', 'Dry wood burns clean. Wet wood just smokes.', 'Branches make good kindling — don\'t leave them lying around.', 'The biggest trees grow far from the beach.'] },
  { id: 'dario', name: 'Dario', role: 'Guard', icon: '🛡', look: ['rafi', 1, 'none'], hair: 'buzz', skin: 0x7a4a30, personality: 'watchful and dry', favorites: ['torch', 'bandage', 'cooked_fish'], service: null,
    intro: 'Dario. I keep watch at night so the rest of you can sleep. Anything moves near camp, I see it first.', idle: 'Quiet. I like quiet.',
    small: ['Long night. Nothing came close.', 'Saw tracks near the dunes. Kept my distance.', 'All quiet. That\'s the best report there is.', 'With you around I sleep a little easier on my day off.'],
    greet: [['Halt. Oh — a survivor.', 'Keep to the paths.'], ['You again. Good.', 'Stay where the fire\'s lit.'], ['Evening, friend.', 'All clear tonight.'], ['Good to have you back.', 'The camp\'s safer with you here.']],
    lore: ['Animals avoid fire and light. Keep a torch close after dark.', 'Raiders go for storage first. Lock your boxes.', 'A watchtower sees trouble long before it arrives.', 'If the bell rings, get indoors. Let the guards do their job.'] },
  { id: 'sefa', name: 'Sefa', role: 'Clan Worker', icon: '🏴', look: ['zara', 0, 'none'], hair: 'long', skin: 0x9a6440, personality: 'loyal and energetic', favorites: ['planks', 'rope', 'bread'], service: null,
    intro: 'Hi! I\'m Sefa. I carry supplies for clans — if you belong to one, I can haul your goods to the clan storage.', idle: 'Who needs something carried?',
    small: ['Tired legs, happy heart.', 'Carried forty planks yesterday. Forty!', 'Great — the clan storage is filling up nicely.', 'I\'d carry anything for you. Well, almost anything.'],
    greet: [['Hello! Need a hand?', 'Coming through!'], ['Hey, it\'s you!', 'Anything to carry today?'], ['My favourite clanmate!', 'Ready when you are.'], ['There you are!', 'Let\'s make the clan proud.']],
    lore: ['A clan is only as strong as its storage.', 'Territory gives a clan resources every cycle — if someone keeps the storage clear.', 'Clan wars are won by the ones who show up.', 'Leaders plan, members carry. Everyone matters.'] },
  { id: 'milo', name: 'Milo', role: 'Stone Collector', icon: '⛏', look: ['kai', 1, 'none'], hair: 'short', skin: 0xd8a882, personality: 'cheerful and chatty', favorites: ['bread', 'coconut', 'rope'], service: null,
    intro: 'Milo! Rocks are my thing. Big ones, small ones, flinty ones. Need stone? I\'m your man.', idle: 'That one looks promising.',
    small: ['My hands are full of dust. Good dust.', 'Found a flint vein near the cliffs.', 'Great day! The rocks practically split themselves.', 'You know, you\'re the only one who listens to my rock facts.'],
    greet: [['Watch out, chips fly!', 'Oh, hi there!'], ['Hey hey!', 'Need stone?'], ['Friend! Look at this one!', 'Pull up a boulder.'], ['My rock-solid friend!', 'Best neighbour on the island.']],
    lore: ['Flint comes out of ordinary rock if you hit it right. A pickaxe helps.', 'Rocks take three days to come back. Be patient.', 'Stone walls stop raiders better than wood.', 'The mountain island has iron in its rocks.'] },
];
/* climate clothing (Part 19): what NPCs wear on each island (appearance only) */
const NPC_CLIMATE_LOOK = {
  desert: { hat: 'straw', hatCol: 0xd8c08a },
  jungle: { hat: 'safari', hatCol: 0x7a6a40 },
  mountain: { jacket: 0x5a4a3a, jacketStyle: 'open', hat: 'beanie', hatCol: 0x7a3a2a, gloves: 0x3a2a1e },
  forgotten: { hat: 'bucket', hatCol: 0x8a7a5a },
  snow: { jacket: 0x2f4a6a, jacketStyle: 'coat', hat: 'beanie', hatCol: 0xd0d0d0, gloves: 0x202020 },
  danger: { jacket: 0x3a3a3a, jacketStyle: 'vest', goggles: true },
};
/* original lines: reactions (weather, night, danger, raids, clan news, damage, food, completed missions) */
const NPC_LINES = {
  rain: ['This rain! Everyone under a roof.', 'Wet again. My boots will never dry.', 'Rain\'s good for the crops, bad for my back.'],
  storm: ['Storm\'s here — get inside!', 'Hold onto something, the wind is wild.', 'Nobody works in this. Shelter!'],
  cold: ['Brr. Can\'t feel my fingers.', 'Keep moving or freeze.', 'I\'d trade anything for a warm fire.'],
  heat: ['Too hot to work. Find some shade.', 'Drink water. Lots of it.', 'The sand is burning through my sandals.'],
  ash: ['The ash stings — cover your face and get inside.', 'Toxic air. Back to the cabins!'],
  night: ['Getting dark. Time to head home.', 'Lanterns on — the night\'s coming.', 'Long day. Bed is calling.'],
  morning: ['Morning! Sleep well?', 'Another day on the island.', 'Up with the sun, as always.'],
  danger: ['Something\'s out there — stay close!', 'Wild animal! Back to the camp!', 'Did you hear that? Get behind me.'],
  guardWarn: ['Predator near the camp! Everyone back!', 'I see it. Stay behind the fire.', 'Easy… easy. Off you go.'],
  guardDrive: ['Go on, get out of here!', 'Shoo! Back to the hills!', 'That one won\'t be back tonight.'],
  raid: ['Raiders spotted! Everyone inside!', 'The bell! Get to the cabins!', 'Raid! Lock your doors and stay down.'],
  raidGuard: ['To the base — I\'ll keep watch.', 'Stay inside, I\'ve got this.', 'Nobody touches those walls on my watch.'],
  damage: ['That wall\'s cracked. Someone should fix it.', 'The storm left a mess of the buildings.', 'Broken boards everywhere. Needs a repair.'],
  repairNeed: ['I\'d fix that, but there are no materials in my storage.', 'Bring planks to the storage and I\'ll patch it up.'],
  hungry: ['My stomach is growling. Is there anything to eat?', 'I could eat a whole coconut tree.', 'Lunch can\'t come soon enough.'],
  shortage: ['The pantry is empty. Nobody\'s eaten properly today.', 'We\'re out of food. Could you spare something?', 'Empty pantry, empty bellies.'],
  tired: ['I need to sit down for a bit.', 'My arms are like jelly.', 'Five minutes. Just five minutes.'],
  celebrate: ['You did it! Thank you!', 'The whole camp will hear about this.', 'That\'s what I call a good neighbour!'],
  clanNews: ['Heard about your clan: {news}', 'Everyone\'s talking about it — {news}', 'News from the clans: {news}'],
  hurt: ['Hey! Watch it!', 'Ow — what was that for?', 'Keep your hands to yourself!'],
  wary: ['I\'m keeping an eye on you.', 'Hmph. You again.', 'Don\'t make trouble.'],
  remember: { helped: 'Thanks again for helping me out.', quest: 'I still think about how you helped with "{q}".', trade: 'Good trading with you last time.', hit: 'I haven\'t forgotten that swing of yours.' },
  remoteHello: ['Hello, {name}!', 'Welcome to the camp, {name}.', 'Good to see you, {name}.'],
  remoteClan: ['Good to see the [{tag}] crew, {name}!', '{name}! How\'s the clan doing?', 'Clanmate on site! Hi, {name}.'],
  merchantCall: ['Fresh stock today — come and look!', 'Best prices on the island!', 'Buying and selling, right here!'],
};
/* NPC-to-NPC conversations: topic → pairs of lines (A says, B answers). {p} = the player's name / "the newcomer" */
const NPC_CHATS = {
  weather: [['Think the weather will hold?', 'Clouds over the ridge say no.'], ['Nice day for once.', 'Don\'t jinx it.'], ['Cold this morning.', 'Colder tonight, I bet.']],
  work: [['How much did you get done?', 'Two loads. You?'], ['My tools need sharpening.', 'Ask Rusty, he loves that.'], ['Busy day?', 'Busier than a crab at low tide.']],
  food: [['What\'s for dinner?', 'Fish. It\'s always fish.'], ['Is the pantry stocked?', 'For now. Eat while you can.'], ['I could eat a whole pot of soup.', 'Ask the cook nicely.']],
  player: [['Have you seen what {p} built?', 'Not bad for a castaway.'], ['{p} helped me yesterday.', 'Good. We need more like that.'], ['Is {p} staying long?', 'I hope so.']],
  playerWary: [['Keep an eye on {p}.', 'I always do.'], ['{p} has been rough with people.', 'Then we stay careful.']],
  safety: [['Any animals last night?', 'Dario chased one off near the dunes.'], ['Raiders again?', 'Lock your storage, just in case.']],
  clan: [['Heard the clans are fighting over the islands.', 'As long as they leave the camp alone.'], ['{news}', 'Big news. The whole island is talking.']],
};
/* NPC requests (missions) — generated per NPC, checked against the real world so nothing impossible or duplicate is offered */
const NPC_REQUESTS = {
  collect: [['wood', 12, 'I\'m behind on firewood. Could you bring me {n} wood?'], ['stone', 10, 'The fire pit needs new stones. {n} stone would do it.'], ['fiber', 8, 'I need fiber for rope — {n} bundles, please.'], ['planks', 6, 'Planks for a new shelf: {n}, if you can.']],
  food: [['cooked_fish', 3, 'The pantry is low. Could you cook {n} fish for the camp?'], ['berries', 10, 'Berries for everyone — {n} would feed the camp tonight.'], ['coconut', 4, 'Bring {n} coconuts? We\'re thirsty and hungry.']],
  repair: [[2, 'Some of your buildings are damaged. Repair {n} of them before the next storm.']],
  farm: [[4, 'The fields need tending. Harvest {n} crops from your farm.']],
  explore: [[1, 'I keep hearing about {loc}. Could you find it and tell me what\'s there?']],
  help: [['rope', 3, '{other} needs rope and is too proud to ask. Bring {n} rope to {other} for me?'], ['bandage', 2, '{other} cut a hand yesterday. Could you take {n} bandages to {other}?'], ['nails', 6, '{other} is short on nails. Bring {n} nails to {other}, would you?']],
};
// which request kinds each profession tends to give
const NPC_REQUEST_KINDS = { farmer: ['farm', 'food', 'collect'], builder: ['collect', 'repair'], woodcutter: ['collect', 'help'], stonecutter: ['collect', 'help'], cook: ['food', 'collect'], merchant: ['help', 'collect'], guard: ['repair', 'help'], repair: ['repair', 'collect'], fisher: ['food', 'help'], clanworker: ['help', 'collect'], scout: ['explore'], guide: ['explore', 'help'], herbalist: ['help', 'food'], archivist: ['explore'] };

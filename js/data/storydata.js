/* =========================================================
   Part 9: story data — the 100-day storyline. Ten chapters,
   the main quest chain, structured missions, the daily
   mission pool, story discoveries (notes, journals, ruins,
   conversations…), story events, NPC storylines and endings.
   Everything here is data; StoryManager, QuestManager,
   MissionManager, DiscoveryManager, RewardManager and
   EndingManager (js/managers/StoryManager.js) run it against
   real gameplay events.

   THE MYSTERY (revealed piece by piece, never all at once):
   Forty years ago the Halden Expedition came to these islands
   chasing a radio signal nobody could explain. They found
   the Wayfarers' "Tidestone" — an ancient machine under the
   Dangerous Island caldera that raises a ring of storms (the
   Storm Wall) around the archipelago and hides it from the
   world. The expedition split: the Keepers wanted to protect
   it, the Salvagers wanted to sell it. The Salvagers cracked
   the stone; the storms grew wild, ships vanished, and the
   expedition scattered across the islands. Old Tom is the
   last Keeper. Your ship, the Meridian, was dragged in when
   the failing Tidestone flared again. The radio towers and
   lighthouses are the expedition's relay beacons — and the
   Storm Wall will tear itself apart before Day 100 unless the
   stone is mended. Mend it and the Storm Wall falls quiet:
   rescue can come, or you can stay.
   ========================================================= */
const STORY_CHAPTERS = [
  { n: 1, name: 'The Beginning', days: [1, 10], intro: 'You wake on hot sand with salt in your mouth. The Meridian is gone. Somewhere inland, something hums on a frequency no radio should catch.', goals: ['Survive your first days', 'Build a shelter', 'Find out what the humming is'] },
  { n: 2, name: 'Establishing a Base', days: [11, 20], intro: 'The others from the Meridian look to you now. A real base, food that grows, tools that last — and the question of who lived here before you.', goals: ['Build a stronger base', 'Grow your own food', 'Search the abandoned camp', 'Learn who Old Tom really is'] },
  { n: 3, name: 'The Unknown', days: [21, 30], intro: 'The ruins are older than any map. The logbook pages, the carved stones, a badge with a lighthouse on it — none of it is an accident.', goals: ['Explore the hidden places', 'Recover the ship\'s log', 'Find the expedition badge'] },
  { n: 4, name: 'Beyond the Desert', days: [31, 40], intro: 'The Storm Wall lets small boats through on calm days. If the radio tower points to the jungle, the jungle is where the answers are.', goals: ['Restore a vehicle', 'Reach Jungle Island', 'Meet whoever lives there'] },
  { n: 5, name: 'The Lost Survivors', days: [41, 50], intro: 'You are not the first castaways. Herbalists, miners, scholars — scattered groups, each holding a piece of the past.', goals: ['Meet the survivor groups', 'Earn their trust', 'Face what hunts the islands'] },
  { n: 6, name: 'Island Secrets', days: [51, 60], intro: 'The Forgotten Island remembers everything. Its catacombs are full of the Wayfarers\' story — and the expedition\'s mistakes.', goals: ['Reach the Forgotten Island', 'Recover ancient relics', 'Master advanced crafting'] },
  { n: 7, name: 'Expansion', days: [61, 70], intro: 'Five islands, one people. If the archipelago is going to survive the coming storms, your settlement has to grow.', goals: ['Build a strong settlement', 'Connect the islands', 'Survive the great storms'] },
  { n: 8, name: 'The Mystery', days: [71, 80], intro: 'The Polar Beacon still transmits. The Tidestone is cracked in three places — and its shards are scattered where the Salvagers fled.', goals: ['Reach the snow and the beacon', 'Recover the three Tidestone shards', 'Learn the whole truth'] },
  { n: 9, name: 'Final Preparation', days: [81, 90], intro: 'Rusty says he can build a core that fits the shards — if you bring him everything. The storms are already worse every night.', goals: ['Build the Beacon Core', 'Fortify your base', 'Gather supplies for the last voyage'] },
  { n: 10, name: 'The Final Chapter', days: [91, 100], intro: 'The caldera glows red at night. Mend the Tidestone, and survive until the hundredth sunrise.', goals: ['Reach the Caldera Vault', 'Mend the Tidestone', 'Survive 100 days'] },
];
const chapterOfDay = (day) => STORY_CHAPTERS.find((c) => day >= c.days[0] && day <= c.days[1]) || STORY_CHAPTERS[STORY_CHAPTERS.length - 1];

/* ---------------------------------------------------------
   MAIN STORY QUESTS — npc 'story' (given by the story itself;
   auto-accepted when available). req.day = earliest day; the
   chain also requires the previous main quest. Objectives use
   the same QuestManager types as every other quest.
   loc = where the journal and map point you.
   --------------------------------------------------------- */
const STORY_QUESTS = [
  // ---- Chapter 1 ----
  { id: 'ms_01', npc: 'story', cat: 'Main Story', chapter: 1, name: 'Washed Ashore', desc: 'You are alive. Gather what you can, make a tool and find fresh water before the sun wins.', obj: [{ type: 'stat', stat: 'wood', goal: 8, label: 'Collect wood' }, { type: 'stat', stat: 'stone', goal: 5, label: 'Collect stone' }, { type: 'stat', stat: 'freshWater', goal: 1, label: 'Find fresh water' }], reward: { xp: 60, items: { bottle_clean: 2, coconut: 2 } }, abandon: false, req: { day: 1 } },
  { id: 'ms_02', npc: 'story', cat: 'Main Story', chapter: 1, name: 'Shelter from the Storm', desc: 'The first storm will come at night. Build a campfire and a shelter before it does.', obj: [{ type: 'stat', stat: 'built_campfire', goal: 1, label: 'Build a campfire' }, { type: 'stat', stat: 'built_shelter', goal: 1, label: 'Build a lean-to shelter' }], reward: { xp: 80, items: { rope: 3, bandage: 2 } }, abandon: false, req: { quests: ['ms_01'], day: 1 } },
  { id: 'ms_03', npc: 'story', cat: 'Main Story', chapter: 1, name: 'A Strange Signal', desc: 'At night a low hum comes from the hills, and the camp radio crackles with the same rhythm. Find where it comes from.', loc: { island: 'desert', loc: 'x_landmark' }, obj: [{ type: 'loc', island: 'desert', loc: 'x_landmark', label: 'Find the source of the signal (Old Radio Tower)' }, { type: 'discover', id: 'd_radio_log', label: 'Read the radio operator\'s log' }], reward: { xp: 120, coins: 60, items: { map_piece: 1 } }, abandon: false, req: { quests: ['ms_02'], day: 2 } },
  // ---- Chapter 2 ----
  { id: 'ms_04', npc: 'story', cat: 'Main Story', chapter: 2, name: 'Putting Down Roots', desc: 'A lean-to will not survive the season. Build a real base and a workbench.', obj: [{ type: 'stat', stat: 'structures', goal: 15, label: 'Build structures' }, { type: 'stat', stat: 'built_workbench', goal: 1, label: 'Build a workbench' }], reward: { xp: 150, items: { nails: 10, storage_kit: 1 } }, abandon: false, req: { quests: ['ms_03'], day: 11 } },
  { id: 'ms_05', npc: 'story', cat: 'Main Story', chapter: 2, name: 'Food That Grows', desc: 'Lena says the soil here is better than it looks. Grow your own food.', obj: [{ type: 'stat', stat: 'harvested', goal: 4, label: 'Harvest crops' }], reward: { xp: 150, items: { seed_potato: 4, compost: 2 } }, abandon: false, req: { quests: ['ms_04'], day: 11 } },
  { id: 'ms_06', npc: 'story', cat: 'Main Story', chapter: 2, name: 'The Abandoned Camp', desc: 'Inland, someone left tents, a fire pit and supplies — years ago. Search the camp.', loc: { island: 'desert', loc: 'x_camp' }, obj: [{ type: 'loc', island: 'desert', loc: 'x_camp', label: 'Find the Abandoned Beach Camp' }, { type: 'discover', id: 'd_camp_diary', label: 'Read the diary left at the camp' }], reward: { xp: 160, coins: 80 }, abandon: false, req: { quests: ['ms_04'], day: 12 } },
  { id: 'ms_07', npc: 'tom', cat: 'Main Story', chapter: 2, name: 'The Old Man\'s Secret', desc: 'The diary mentions a "T. Halden, Keeper". Old Tom flinched when you said that name. Earn his trust and ask him.', obj: [{ type: 'friend', npc: 'tom', level: 2, label: 'Become Friendly with Old Tom' }, { type: 'discover', id: 'd_tom_keeper', label: 'Hear Tom\'s story' }], reward: { xp: 200, friend: 10, items: { map_piece: 1 } }, abandon: false, req: { quests: ['ms_06'], day: 14 } },
  // ---- Chapter 3 ----
  { id: 'ms_08', npc: 'story', cat: 'Main Story', chapter: 3, name: 'Echoes in the Sand', desc: 'Tom spoke of "the Wayfarers" who built the temple and the lookout. Visit their ruins.', obj: [{ type: 'visit', loc: 'temple', label: 'Explore the sandstone temple' }, { type: 'visit', loc: 'lookout', label: 'Climb the old lookout' }, { type: 'discover', id: 'd_wayfarer_glyphs', label: 'Study the Wayfarer glyphs' }], reward: { xp: 220, coins: 100 }, abandon: false, req: { quests: ['ms_07'], day: 21 } },
  { id: 'ms_09', npc: 'story', cat: 'Main Story', chapter: 3, name: 'What the Log Remembers', desc: 'The Meridian\'s logbook pages hold the last hours of the voyage. Help Koa recover them.', obj: [{ type: 'quest', quest: 'q_logbook', label: 'Complete "The Ship\'s Log" for Koa' }, { type: 'discover', id: 'd_meridian_log', label: 'Read the Meridian\'s final entry' }], reward: { xp: 220, items: { repair_kit: 2 } }, abandon: false, req: { quests: ['ms_08'], day: 22 } },
  { id: 'ms_10', npc: 'story', cat: 'Main Story', chapter: 3, name: 'The Keeper\'s Badge', desc: 'Tom lost his expedition badge in a hidden stash when the Salvagers ran. It carries the beacon codes.', give: null, loc: { island: 'desert', loc: 'x_secret' }, spawn: [{ item: 'keeper_badge', island: 'desert', near: 'secret', count: 1 }], obj: [{ type: 'qitem', item: 'keeper_badge', qty: 1, label: 'Find the Keeper\'s badge (Smuggler\'s Stash)' }, { type: 'give', npc: 'tom', item: 'keeper_badge', label: 'Return it to Tom' }], reward: { xp: 260, coins: 150, chart: 'jungle', items: { blueprint_armor: 1 } }, abandon: false, req: { quests: ['ms_09'], day: 24 } },
  // ---- Chapter 4 ----
  { id: 'ms_11', npc: 'story', cat: 'Main Story', chapter: 4, name: 'Wheels and Keels', desc: 'Rusty can make something run again. Restore a vehicle or a boat.', obj: [{ type: 'vehicle', what: 'restored', goal: 1, label: 'Restore a vehicle or boat' }], reward: { xp: 260, items: { fuel_can: 2 } }, abandon: false, req: { quests: ['ms_10'], day: 31 } },
  { id: 'ms_12', npc: 'story', cat: 'Main Story', chapter: 4, name: 'Beyond the Desert', desc: 'The radio tower\'s chart points to the jungle. Sail there.', obj: [{ type: 'island', island: 'jungle', label: 'Reach Jungle Island' }, { type: 'discover', id: 'd_jungle_relay', label: 'Find the expedition relay in the jungle' }], reward: { xp: 300, coins: 150 }, abandon: false, req: { quests: ['ms_11'], day: 31 } },
  { id: 'ms_13', npc: 'story', cat: 'Main Story', chapter: 4, name: 'The Herbalist', desc: 'Smoke rises from the research camp. Someone survived out here.', obj: [{ type: 'talk', npc: 'tala', label: 'Find and talk to Tala' }, { type: 'friend', npc: 'tala', level: 1, label: 'Earn Tala\'s acquaintance' }], reward: { xp: 260, chart: 'mountain', items: { wild_herbs: 6, bandage: 3 } }, abandon: false, req: { quests: ['ms_12'], day: 32 } },
  // ---- Chapter 5 ----
  { id: 'ms_14', npc: 'story', cat: 'Main Story', chapter: 5, name: 'The Lost Survivors', desc: 'Tala says other groups survived: miners in the mountains, a scholar among the ruins. Find them.', obj: [{ type: 'island', island: 'mountain', label: 'Reach Mountain Island' }, { type: 'talk', npc: 'bjorn', label: 'Meet Bjorn the miner' }, { type: 'stat', stat: 'npc_friend_levels', goal: 4, label: 'Raise friendships (any NPCs)' }], reward: { xp: 320, coins: 180 }, abandon: false, req: { quests: ['ms_13'], day: 41 } },
  { id: 'ms_15', npc: 'story', cat: 'Main Story', chapter: 5, name: 'What Hunts Us', desc: 'Predators have grown bolder since the storms worsened. Bjorn wants proof you can hold your ground.', obj: [{ type: 'stat', stat: 'predators_repelled', goal: 2, label: 'Drive off predators' }, { type: 'discover', id: 'd_salvager_camp', label: 'Find what the Salvagers left behind' }], reward: { xp: 320, chart: 'forgotten', items: { leather_vest: 1 } }, abandon: false, req: { quests: ['ms_14'], day: 42 } },
  // ---- Chapter 6 ----
  { id: 'ms_16', npc: 'story', cat: 'Main Story', chapter: 6, name: 'The Forgotten Island', desc: 'The summit mast points to an island no chart shows. Its catacombs hold the Wayfarers\' story.', obj: [{ type: 'island', island: 'forgotten', label: 'Reach the Forgotten Island' }, { type: 'talk', npc: 'echo', label: 'Meet Echo the archivist' }, { type: 'discover', id: 'd_catacomb_mural', label: 'Read the catacomb mural' }], reward: { xp: 360, coins: 220 }, abandon: false, req: { quests: ['ms_15'], day: 51 } },
  { id: 'ms_17', npc: 'echo', cat: 'Main Story', chapter: 6, name: 'Relics of the Wayfarers', desc: 'Echo can read the Tidestone\'s design from Wayfarer relics. Bring three.', obj: [{ type: 'deliver', item: 'ancient_relic', qty: 3, label: 'Bring Ancient Relics' }], reward: { xp: 380, friend: 15, chart: 'snow', items: { blueprint_pack: 1 } }, abandon: false, req: { quests: ['ms_16'], day: 52 } },
  { id: 'ms_18', npc: 'story', cat: 'Main Story', chapter: 6, name: 'Better Tools', desc: 'The Wayfarers worked metal. So must you: upgrade your tools at a workbench.', obj: [{ type: 'stat', stat: 'tools_upgraded', goal: 2, label: 'Upgrade tools (Iron)' }], reward: { xp: 300, items: { metal_plate: 4 } }, abandon: false, req: { quests: ['ms_16'], day: 53 } },
  // ---- Chapter 7 ----
  { id: 'ms_19', npc: 'story', cat: 'Main Story', chapter: 7, name: 'A Settlement, Not a Camp', desc: 'Build a settlement that can survive the season of storms.', obj: [{ type: 'stat', stat: 'structures', goal: 60, label: 'Build structures' }, { type: 'stat', stat: 'upgrades', goal: 10, label: 'Upgrade structures' }, { type: 'stat', stat: 'farm_plots', goal: 4, label: 'Build farm plots' }], reward: { xp: 400, items: { storage_upgrade: 2 } }, abandon: false, req: { quests: ['ms_18'], day: 61 } },
  { id: 'ms_20', npc: 'story', cat: 'Main Story', chapter: 7, name: 'The Season of Storms', desc: 'The Storm Wall is pressing in. Survive its storms and keep sailing between the islands.', obj: [{ type: 'stat', stat: 'storms_survived', goal: 2, label: 'Survive storms' }, { type: 'stat', stat: 'trips', goal: 4, label: 'Sail between islands' }], reward: { xp: 400, coins: 300 }, abandon: false, req: { quests: ['ms_18'], day: 62 } },
  // ---- Chapter 8 ----
  { id: 'ms_21', npc: 'story', cat: 'Main Story', chapter: 8, name: 'The Polar Beacon', desc: 'The last relay still transmits from the snow. The Salvagers fled there with the first shard.', obj: [{ type: 'island', island: 'snow', label: 'Reach Snow Island' }, { type: 'discover', id: 'd_polar_beacon', label: 'Listen to the Polar Beacon' }], reward: { xp: 420, coins: 250, chart: 'danger' }, abandon: false, req: { quests: ['ms_20'], day: 71 } },
  { id: 'ms_22', npc: 'story', cat: 'Main Story', chapter: 8, name: 'Shards of the Tidestone', desc: 'Three shards of the broken Tidestone lie where the Salvagers died: in the snow, among the catacombs, and on the Dangerous Island.', spawn: [{ item: 'tide_shard', island: 'snow', near: 'secret', count: 1, key: 0 }, { item: 'tide_shard', island: 'forgotten', near: 'cave', count: 1, key: 1 }, { item: 'tide_shard', island: 'danger', near: 'camp', count: 1, key: 2 }], obj: [{ type: 'qitem', item: 'tide_shard', qty: 3, label: 'Recover the Tidestone shards' }, { type: 'discover', id: 'd_truth', label: 'Learn the whole truth' }], reward: { xp: 500, coins: 300 }, abandon: false, req: { quests: ['ms_21'], day: 72 } },
  // ---- Chapter 9 ----
  { id: 'ms_23', npc: 'rusty', cat: 'Main Story', chapter: 9, name: 'The Beacon Core', desc: 'Rusty drew up a core that holds the shards together. Craft it at a workbench.', obj: [{ type: 'stat', stat: 'made_beacon_core', goal: 1, label: 'Craft the Beacon Core' }], reward: { xp: 500, friend: 15 }, abandon: false, req: { quests: ['ms_22'], day: 81 } },
  { id: 'ms_24', npc: 'story', cat: 'Main Story', chapter: 9, name: 'Ready for the Last Voyage', desc: 'Stock up and harden the base. Whatever happens at the caldera, the camp must hold.', obj: [{ type: 'stat', stat: 'meals_cooked', goal: 10, label: 'Cook meals for the voyage' }, { type: 'stat', stat: 'repaired', goal: 3, label: 'Repair your gear' }, { type: 'stat', stat: 'upgrades', goal: 20, label: 'Upgrade structures' }], reward: { xp: 450, items: { hunters_stew: 3, repair_kit: 3 } }, abandon: false, req: { quests: ['ms_22'], day: 82 } },
  // ---- Chapter 10 ----
  { id: 'ms_25', npc: 'story', cat: 'Main Story', chapter: 10, name: 'Heart of the Storm', desc: 'Carry the Beacon Core into the Caldera Vault on the Dangerous Island and mend the Tidestone.', loc: { island: 'danger', loc: 'x_secret' }, obj: [{ type: 'island', island: 'danger', label: 'Reach the Dangerous Island' }, { type: 'loc', island: 'danger', loc: 'x_secret', label: 'Enter the Caldera Vault' }, { type: 'flag', flag: 'tidestone_mended', label: 'Mend the Tidestone (use the Beacon Core in the vault)' }], reward: { xp: 800, coins: 600 }, abandon: false, req: { quests: ['ms_23', 'ms_24'], day: 91 } },
  { id: 'ms_26', npc: 'story', cat: 'Main Story', chapter: 10, name: 'The Hundredth Sunrise', desc: 'Survive until Day 100.', obj: [{ type: 'day', day: 100, label: 'Survive 100 days' }], reward: { xp: 1000, coins: 1000 }, abandon: false, req: { quests: ['ms_03'], day: 1 } },
];

/* ---------------------------------------------------------
   MISSION BOARD — structured missions (accept in the Journal).
   Every mission type from the brief, chapter-gated. Shared
   worlds also get GROUP missions (camp stockpile, server-side).
   --------------------------------------------------------- */
const MISSION_QUESTS = [
  { id: 'mb_wood', npc: 'board', cat: 'Mission', mtype: 'Collect resources', name: 'Timber Run', desc: 'The camp needs timber.', obj: [{ type: 'stat', stat: 'wood', goal: 40, label: 'Collect wood' }], reward: { coins: 60, items: { rope: 4 } }, req: { day: 1 }, repeat: true },
  { id: 'mb_craft', npc: 'board', cat: 'Mission', mtype: 'Craft items', name: 'Busy Hands', desc: 'Craft anything useful.', obj: [{ type: 'stat', stat: 'crafted', goal: 10, label: 'Craft items' }], reward: { coins: 80, items: { repair_kit: 1 } }, req: { day: 3 }, repeat: true },
  { id: 'mb_build', npc: 'board', cat: 'Mission', mtype: 'Build structures', name: 'Raise the Walls', desc: 'Build up the base.', obj: [{ type: 'stat', stat: 'structures', goal: 10, label: 'Build structures' }], reward: { coins: 100, items: { nails: 8 } }, req: { day: 5 }, repeat: true },
  { id: 'mb_discover', npc: 'board', cat: 'Mission', mtype: 'Discover locations', name: 'Cartographer', desc: 'Discover new places.', obj: [{ type: 'stat', stat: 'discoveries', goal: 3, label: 'Discover locations' }], reward: { coins: 120, xp: 80 }, req: { day: 6 } },
  { id: 'mb_explore', npc: 'board', cat: 'Mission', mtype: 'Explore islands', name: 'Fog Lifter', desc: 'Map more of the islands.', obj: [{ type: 'stat', stat: 'explored_cells', goal: 60, label: 'Explore map areas' }], reward: { coins: 120, items: { map_piece: 1 } }, req: { day: 10 }, repeat: true },
  { id: 'mb_npcs', npc: 'board', cat: 'Mission', mtype: 'Find NPCs', name: 'Friends Across the Water', desc: 'Find survivors on other islands.', obj: [{ type: 'stat', stat: 'islands_visited', goal: 2, label: 'Visit other islands' }, { type: 'stat', stat: 'npc_friend_levels', goal: 3, label: 'Raise friendships' }], reward: { coins: 200, xp: 150 }, req: { day: 30 } },
  { id: 'mb_trade', npc: 'board', cat: 'Mission', mtype: 'Complete trades', name: 'Barter Master', desc: 'Trade with the camp\'s merchants.', obj: [{ type: 'stat', stat: 'npc_trades', goal: 5, label: 'Complete trades' }], reward: { coins: 150 }, req: { day: 8 }, repeat: true },
  { id: 'mb_farm', npc: 'board', cat: 'Mission', mtype: 'Farm crops', name: 'Harvest Festival', desc: 'Bring in a big harvest.', obj: [{ type: 'stat', stat: 'harvested', goal: 12, label: 'Harvest crops' }], reward: { coins: 150, items: { organic_fertilizer: 2 } }, req: { day: 12 }, repeat: true },
  { id: 'mb_food', npc: 'board', cat: 'Mission', mtype: 'Gather food', name: 'Full Pantry', desc: 'Gather and cook food.', obj: [{ type: 'stat', stat: 'coconut', goal: 6, label: 'Gather coconuts' }, { type: 'stat', stat: 'meals_cooked', goal: 4, label: 'Cook meals' }], reward: { coins: 100, items: { bottle_clean: 2 } }, req: { day: 4 }, repeat: true },
  { id: 'mb_vehicle', npc: 'board', cat: 'Mission', mtype: 'Restore vehicles', name: 'Grease Monkey', desc: 'Get engines running.', obj: [{ type: 'stat', stat: 'vehicle_repairs', goal: 6, label: 'Repair vehicle parts' }], reward: { coins: 200, items: { fuel_can: 2 } }, req: { day: 25 } },
  { id: 'mb_survive', npc: 'board', cat: 'Mission', mtype: 'Survival challenge', name: 'Weather the Storm', desc: 'Survive a storm without dying.', obj: [{ type: 'stat', stat: 'storms_survived', goal: 1, label: 'Survive a storm' }], reward: { coins: 180, items: { herbal_tea: 2 } }, req: { day: 15 }, repeat: true, failOnDeath: true },
  { id: 'mb_event', npc: 'board', cat: 'Mission', mtype: 'World events', name: 'First on the Scene', desc: 'Take part in world events.', obj: [{ type: 'stat', stat: 'events', goal: 2, label: 'Complete world events' }], reward: { coins: 200, items: { storage_upgrade: 1 } }, req: { day: 9 }, repeat: true },
  { id: 'mb_supply', npc: 'board', cat: 'Mission', mtype: 'Timed survival challenge', name: 'Supply Rush', desc: 'Open 3 containers within 3 days of accepting. Fails if the time runs out.', obj: [{ type: 'stat', stat: 'containers_opened', goal: 3, label: 'Open containers' }], reward: { coins: 220, items: { lucky_charm: 1 } }, req: { day: 7 }, timed: 3 },
];

/* DAILY MISSIONS — three per day, picked deterministically from this pool (seeded by the world + day).
   Progress counts only from the start of that day. Unclaimed completed dailies are paid out once at reset. */
const DAILY_POOL = [
  { id: 'd_block', label: 'Block attacks', stat: 'blocks', goal: [4, 8], reward: { coins: 30 } }, // Part 21
  { id: 'd_dodge', label: 'Dodge attacks', stat: 'dodges', goal: [3, 6], reward: { coins: 30 } },
  { id: 'd_drive', label: 'Drive on land (metres)', stat: 'driven_m', goal: [400, 900], reward: { coins: 30 } }, // Part 22
  { id: 'd_refuel', label: 'Refuel a vehicle', stat: 'refuels', goal: [1, 2], reward: { coins: 25 } },
  { id: 'd_wood', label: 'Gather wood', stat: 'wood', goal: [15, 30], reward: { coins: 25, items: { rope: 1 } } },
  { id: 'd_stone', label: 'Gather stone', stat: 'stone', goal: [10, 20], reward: { coins: 25, items: { nails: 3 } } },
  { id: 'd_fiber', label: 'Gather fiber', stat: 'fiber', goal: [10, 20], reward: { coins: 20 } },
  { id: 'd_food', label: 'Eat a meal', stat: 'ate', goal: [3, 5], reward: { coins: 20, items: { coconut: 1 } } },
  { id: 'd_craft', label: 'Craft items', stat: 'crafted', goal: [3, 6], reward: { coins: 30 } },
  { id: 'd_build', label: 'Build structures', stat: 'structures', goal: [2, 5], reward: { coins: 35, items: { planks: 4 } } },
  { id: 'd_explore', label: 'Explore new map areas', stat: 'explored_cells', goal: [8, 16], reward: { coins: 30 } },
  { id: 'd_discover', label: 'Discover a location', stat: 'discoveries', goal: [1, 1], reward: { coins: 50, items: { map_piece: 1 } }, minDay: 3 },
  { id: 'd_npc', label: 'Talk with camp NPCs', stat: 'npc_talks', goal: [3, 5], reward: { coins: 25 } },
  { id: 'd_farm', label: 'Water crops', stat: 'watered', goal: [4, 8], reward: { coins: 25, items: { compost: 1 } }, minDay: 8 },
  { id: 'd_harvest', label: 'Harvest crops', stat: 'harvested', goal: [2, 4], reward: { coins: 35 }, minDay: 10 },
  { id: 'd_cook', label: 'Cook meals', stat: 'meals_cooked', goal: [2, 3], reward: { coins: 35 }, minDay: 6 },
  { id: 'd_drink', label: 'Drink clean water', stat: 'drank', goal: [3, 4], reward: { coins: 15, items: { bottle_clean: 1 } } },
];

/* ---------------------------------------------------------
   STORY DISCOVERIES — every one recorded in the Discovery
   Journal. trigger: loc (world/exploration location id on an
   island), note (a readable object placed in the world), npc
   (conversation at a friendship level), quest (claimed),
   item (obtained), weather (experienced), day (reached).
   --------------------------------------------------------- */
const DISCOVERIES = [
  // Desert
  { id: 'd_wreck', type: 'Environmental clue', island: 'desert', title: 'The Meridian\'s Lifeboat', trigger: { day: 1 }, text: 'Your lifeboat lies split on the rocks. Its compass spins slowly, as if something under the sea is pulling it.' },
  { id: 'd_radio_log', type: 'Note', island: 'desert', title: 'Radio Operator\'s Log', trigger: { note: 'desert', at: 'x_landmark' }, text: '"Day 211. Relay 1 still answering. Halden says the Tidestone sings louder at night. I hear it in my teeth. — Operator M. Vos, Halden Expedition"' },
  { id: 'd_camp_diary', type: 'Journal', island: 'desert', title: 'Diary at the Abandoned Camp', trigger: { note: 'desert', at: 'x_camp' }, text: '"They took the boats. T. Halden, Keeper, stayed behind to watch the light. If anyone reads this: do not follow the Salvagers to the fire mountain."' },
  { id: 'd_cave_marks', type: 'Environmental clue', island: 'desert', title: 'Tally Marks', trigger: { loc: 'x_cave', island: 'desert' }, text: 'Hundreds of tally marks scratched into the sandstone. Someone counted days here for years — and stopped at 3,650.' },
  { id: 'd_temple', type: 'Ruins', island: 'desert', title: 'The Sandstone Temple', trigger: { loc: 'temple', island: 'desert' }, text: 'Carvings of tall ships passing through a ring of storms. In the centre, a glowing stone held up by many hands.' },
  { id: 'd_wayfarer_glyphs', type: 'Historical object', island: 'desert', title: 'Wayfarer Glyphs', trigger: { note: 'desert', at: 'lookout' }, text: 'The same symbol over and over: a circle of waves around a stone. Echo would later translate it as "We hide so we may live."' },
  { id: 'd_tom_keeper', type: 'NPC conversation', island: 'desert', title: 'Tom\'s Confession', trigger: { npc: 'tom', level: 2 }, text: '"Thomas Halden. Yes. The last Keeper. We came for a signal and found a stone that holds back the sea. My brother\'s people cracked it. I stayed to watch it die."' },
  { id: 'd_meridian_log', type: 'Special quest item', island: 'desert', title: 'The Meridian\'s Final Entry', trigger: { quest: 'q_logbook' }, text: '"02:14 — compass failing, radio full of a humming tone. 02:31 — wall of cloud dead ahead, no storm on any forecast. Turning back. Engines not responding."' },
  { id: 'd_secret_stash', type: 'Hidden location', island: 'desert', title: 'The Smuggler\'s Stash', trigger: { loc: 'x_secret', island: 'desert' }, text: 'Crates stamped SALVAGE — HALDEN EXP. Someone sorted Wayfarer artefacts here by price.' },
  // Jungle
  { id: 'd_jungle_relay', type: 'Abandoned structure', island: 'jungle', title: 'Relay Station 2', trigger: { note: 'jungle', at: 'x_landmark' }, text: 'The lighthouse lamp has been rebuilt into a radio dish. A plaque: "Relay 2 — keep the Storm Wall listening."' },
  { id: 'd_research_camp', type: 'Abandoned structure', island: 'jungle', title: 'The Research Camp', trigger: { loc: 'x_camp', island: 'jungle' }, text: 'Seed trays, herbarium sheets and a chalkboard: "Plants grow 30 % faster inside the ring. WHY?"' },
  { id: 'd_tala_story', type: 'NPC conversation', island: 'jungle', title: 'Tala\'s Family', trigger: { npc: 'tala', level: 2 }, text: '"My mother was the expedition botanist. She said the stone makes the islands kind — warm, fertile, safe. When it cracked, the jungle started to bite."' },
  { id: 'd_shrine', type: 'Ruins', island: 'jungle', title: 'Jaguar Shrine', trigger: { loc: 'x_secret', island: 'jungle' }, text: 'A Wayfarer shrine with a carved jaguar guarding a stone. Offerings: shells, a compass, a child\'s shoe.' },
  // Mountain
  { id: 'd_mine', type: 'Abandoned structure', island: 'mountain', title: 'The Iron Mine', trigger: { loc: 'x_cave', island: 'mountain' }, text: 'Rails, carts and a chalk note: "Salvagers want MORE ore. For what? They won\'t say."' },
  { id: 'd_bjorn_story', type: 'NPC conversation', island: 'mountain', title: 'Bjorn\'s Debt', trigger: { npc: 'bjorn', level: 2 }, text: '"I dug for the Salvagers. They paid in food. Then they built a drill to cut the Tidestone into pieces they could carry. I helped. I have been sorry for thirty years."' },
  { id: 'd_salvager_camp', type: 'Abandoned structure', island: 'mountain', title: 'Salvager Camp', trigger: { note: 'mountain', at: 'x_camp' }, text: 'Burnt tents and a crate of drill bits. A ledger: "Shard A — north (snow). Shard B — catacombs. Shard C — caldera. Buyers waiting beyond the Wall."' },
  // Forgotten
  { id: 'd_catacomb_mural', type: 'Ruins', island: 'forgotten', title: 'The Catacomb Mural', trigger: { note: 'forgotten', at: 'x_cave' }, text: 'The Wayfarers sailed from a dying world and built the Tidestone to hide their new home in storms. "Mend the stone and the sea will rest; break it and the sea will hunt."' },
  { id: 'd_vault_echoes', type: 'Hidden location', island: 'forgotten', title: 'The Vault of Echoes', trigger: { loc: 'x_secret', island: 'forgotten' }, text: 'Whispering walls. Every sound returns as the same tone your radio caught on the first night.' },
  { id: 'd_echo_story', type: 'NPC conversation', island: 'forgotten', title: 'Echo\'s Translation', trigger: { npc: 'echo', level: 2 }, text: '"The Tidestone is not a weapon, it is a lullaby. It tells the storms where to sleep. Cracked, it screams — and the storms come to it."' },
  // Snow
  { id: 'd_polar_beacon', type: 'Abandoned structure', island: 'snow', title: 'The Polar Beacon', trigger: { note: 'snow', at: 'x_landmark' }, text: 'An automated voice loops: "Relay 5 to Keeper. Tidestone resonance failing. Estimated Storm Wall collapse: one hundred days from flare." The date of the flare matches the night the Meridian sank.' },
  { id: 'd_whalers', type: 'Journal', island: 'snow', title: 'Whalers\' Journal', trigger: { loc: 'x_camp', island: 'snow' }, text: '"The Salvager girl came across the ice with a glowing shard in her coat. She froze before morning. We buried her by the aurora ledge."' },
  { id: 'd_nanuq_story', type: 'NPC conversation', island: 'snow', title: 'Nanuq\'s Watch', trigger: { npc: 'nanuq', level: 2 }, text: '"Every winter the aurora pulses with the beacon. My grandfather said: when it beats out of rhythm, the Wall is dying. It has been out of rhythm since your ship came."' },
  // Danger
  { id: 'd_burnt_outpost', type: 'Abandoned structure', island: 'danger', title: 'The Burnt Outpost', trigger: { loc: 'x_camp', island: 'danger' }, text: 'The last Salvager camp, scorched black. Their drill still stands pointed at the caldera.' },
  { id: 'd_vex_story', type: 'NPC conversation', island: 'danger', title: 'Vex\'s Price', trigger: { npc: 'vex', level: 2 }, text: '"My parents were Salvagers. They sold pieces of a miracle and got the storm for it. I kept the drill running to buy their way out. There is no way out — only through."' },
  { id: 'd_caldera', type: 'Hidden location', island: 'danger', title: 'The Caldera Vault', trigger: { loc: 'x_secret', island: 'danger' }, text: 'At the bottom of the vault, the Tidestone: a column of blue crystal with three wounds in it, humming the note you have heard for months.' },
  // Story-wide
  { id: 'd_storm_wall', type: 'Environmental clue', island: 'any', title: 'The Storm Wall', trigger: { weather: 'storm' }, text: 'The storm circles the island instead of crossing it — a wall of cloud on every horizon at once.' },
  { id: 'd_truth', type: 'Special quest item', island: 'any', title: 'The Whole Truth', trigger: { item: 'tide_shard', qty: 3 }, text: 'Held together, the three shards sing in harmony. You understand: the Wayfarers hid here, the expedition broke the stone, and the hundred days are the time the Storm Wall has left. Mend it, and the sea will rest — and let rescue in.' },
  { id: 'd_mended', type: 'Special quest item', island: 'danger', title: 'The Tidestone Mended', trigger: { flag: 'tidestone_mended' }, text: 'The core slides into place. The hum drops to a calm, low note — and for the first time, the horizon is clear.' },
];

/* readable story notes placed in the world (resource type 'note'), by island and location anchor */
const STORY_NOTES = DISCOVERIES.filter((d) => d.trigger.note).map((d) => ({ id: d.id, island: d.trigger.note, at: d.trigger.at }));

/* ---------------------------------------------------------
   STORY EVENTS — major moments, each fires once, connected to
   day, progress, location and quests (shown as a story card).
   --------------------------------------------------------- */
const STORY_EVENTS = [
  { id: 'ev_arrival', title: 'A Beach on No Chart', when: { day: 1 }, text: 'You wake on a beach that is on no chart, with the wreck of the Meridian\'s lifeboat beside you. A small camp of fellow survivors waves from the dunes.' },
  { id: 'ev_first_mystery', title: 'The First Mystery', when: { discovery: 'd_radio_log' }, text: 'The radio tower was built by people who came here decades ago — and it is still listening to something.' },
  { id: 'ev_abandoned_camp', title: 'Someone Was Here', when: { discovery: 'd_camp_diary' }, text: 'An expedition camped here long before you. They left in a hurry — and one of them stayed.' },
  { id: 'ev_first_survivor', title: 'The Last Keeper', when: { discovery: 'd_tom_keeper' }, text: 'Old Tom is no castaway. He is Thomas Halden, the last Keeper of the expedition — and he has been waiting for someone like you.' },
  { id: 'ev_new_island', title: 'A New Shore', when: { islandsVisited: 2 }, text: 'Beyond the Storm Wall\'s calm lane lies another island — and someone has been keeping a fire burning there.' },
  { id: 'ev_survivor_groups', title: 'The Lost Survivors', when: { quest: 'ms_14' }, text: 'Herbalists, miners, scholars: the expedition\'s children scattered across the islands. Together, they might be enough.' },
  { id: 'ev_storms', title: 'The Season of Storms', when: { day: 61 }, text: 'The storms are coming more often now, circling every island. The Storm Wall is tightening.' },
  { id: 'ev_hidden', title: 'The Vault of Echoes', when: { discovery: 'd_vault_echoes' }, text: 'Beneath the Forgotten Island, the walls answer in the voice of the Tidestone.' },
  { id: 'ev_truth', title: 'The Truth', when: { discovery: 'd_truth' }, text: 'The hundred days are a countdown. Mend the stone, or the islands will be swallowed by the storm.' },
  { id: 'ev_final', title: 'The Sea Rests', when: { flag: 'tidestone_mended' }, text: 'The Tidestone hums a calm note again. Far out at sea, for the first time in forty years, a ship\'s horn answers.' },
];

/* ---------------------------------------------------------
   NPC STORYLINES — background, one story line per relationship
   level (Stranger → Trusted), memories of completed quests and
   chapter-aware lines. Shown in conversation and the Story tab.
   --------------------------------------------------------- */
const NPC_STORY = {
  tom: { background: 'A weathered old man who knows the island too well for a castaway.', stages: ['Says he was a fisherman. His hands say otherwise.', 'Knows every path on the island — "from years of walking".', 'Admits he came with an expedition, long ago.', 'Thomas Halden, the last Keeper. He trusts you with the beacon codes.'], memory: { q_firewood: 'That fire you helped with burned all night. First good sleep I\'ve had in years.', q_letter: 'Rusty read my letter. We haven\'t spoken in twenty years. Thank you.', ms_10: 'My badge. I never thought I\'d hold it again.' }, chapter: { 3: 'The Wayfarers built more than temples. Look closely at the lookout.', 8: 'If you find the shards… the core must fit all three. Rusty will know how.' } },
  mira: { background: 'The Meridian\'s purser, now the camp\'s trader.', stages: ['Counts everything. Twice.', 'Kept the Meridian\'s books for six years.', 'Lost her daughter\'s photo in the wreck — in her locket.', 'Will follow you to any island. "Someone has to keep you in rope."'], memory: { q_locket: 'I look at the locket every night. I can\'t thank you enough.', q_tour: 'You found the spring on your first day. I knew you\'d do fine.' }, chapter: { 4: 'If you sail, take rope. And bandages. And more rope.' } },
  jonas: { background: 'A young deckhand who wanted to see the world.', stages: ['Nervous and eager.', 'Practices knots every evening.', 'Dreams of building a real boat.', 'Asks you to name the first boat after the Meridian.'], memory: {}, chapter: { 4: 'A boat! You actually fixed a boat!' } },
  ada: { background: 'Ship\'s doctor, calm under pressure.', stages: ['Professional and brief.', 'Worries about the camp\'s water.', 'Keeps a record of every injury on the island.', 'Trusts you with her medical supplies.'], memory: {}, chapter: { 5: 'Tala\'s herbs are better than half my kit.' } },
  lena: { background: 'A botanist who never stopped gardening, even in a shipwreck.', stages: ['Talks to her plants.', 'Notices the soil grows things too fast.', 'Suspects the island itself is "helping".', 'Shares her seed collection with you.'], memory: { q_farm_start: 'Your first plot! I may have cried a little.', q_greenhouse: 'A greenhouse. Now we can grow on the snow island too.' }, chapter: { 2: 'Plant something. It helps — the soil and you.' } },
  rusty: { background: 'The Meridian\'s mechanic, gruff and brilliant.', stages: ['Barely looks up from the engine.', 'Respects anyone who can hold a wrench.', 'Was once Tom\'s apprentice — before the expedition split.', 'Builds the Beacon Core with you.'], memory: { q_letter: 'So the old man finally wrote. Hmph. Good.', q_wheels: 'You found a car! I knew it.' }, chapter: { 9: 'Bring me everything. Shards, plates, a battery. We only get one try.' } },
  koa: { background: 'The camp\'s guide, a swimmer who reads the sea.', stages: ['Friendly and curious.', 'Maps every reef around the island.', 'Collects anything the sea brings in.', 'Teaches you to read the Storm Wall.'], memory: { q_logbook: 'Those pages… the Meridian never stood a chance.' }, chapter: { 7: 'The storms come in circles now. Count them.' } },
  pip: { background: 'Cook, optimist, firm believer in salt.', stages: ['Feeds everyone.', 'Collects recipes from every island.', 'Lost his restaurant before the voyage.', 'Plans a feast for the day the storms end.'], memory: { q_soup: 'Everyone still talks about that soup.' }, chapter: { 10: 'When this is over, I am cooking for a hundred.' } },
  rosa: { background: 'Farmer who keeps the camp\'s animals alive.', stages: ['Brisk and practical.', 'Raised goats on three continents.', 'Believes animals sense the storms first.', 'Trusts you with her whole herd.'], memory: { q_pen: 'Best pen on the island. The goats agree.' }, chapter: { 7: 'The hens stopped laying before the last storm. Watch them.' } },
  tala: { background: 'A herbalist raised by the expedition\'s botanist.', stages: ['Silent, watchful.', 'Knows which plants heal and which kill.', 'Her mother studied why the islands are so fertile.', 'Gives you her mother\'s notes on the Tidestone.'], memory: {}, chapter: { 5: 'There are others. In the mountains, in the ruins. Find them.' } },
  bjorn: { background: 'A miner who dug for the Salvagers.', stages: ['Loud and welcoming.', 'Can smell ore through rock.', 'Helped build the drill that cracked the stone.', 'Swears to help mend it.'], memory: {}, chapter: { 8: 'The snow shard — the Salvager girl carried it north.' } },
  echo: { background: 'An archivist who has read every wall on the Forgotten Island.', stages: ['Distracted, always reading.', 'Translates Wayfarer glyphs.', 'Knows the Tidestone\'s purpose.', 'Gives you the design for the core.'], memory: { ms_17: 'With these relics I can finally read the design.' }, chapter: { 6: 'The mural. Read the mural.' } },
  nanuq: { background: 'An ice fisher who keeps watch over the Polar Beacon.', stages: ['Patient, dry humour.', 'Counts the aurora\'s pulses.', 'His grandfather met the Keepers.', 'Guides you to the snow shard.'], memory: {}, chapter: { 8: 'The aurora is beating wrong. Hurry.' } },
  vex: { background: 'A scavenger, child of Salvagers, still running their drill.', stages: ['Greedy and sharp.', 'Sells anything for gold.', 'Haunted by what her parents did.', 'Shuts down the drill for you.'], memory: {}, chapter: { 10: 'Go. Mend it. I\'ll keep the caldera path clear.' } },
};

/* ---------------------------------------------------------
   ENDINGS — evaluated from real progress at Day 100 (or after
   the final mission). Several can be earned together.
   --------------------------------------------------------- */
const ENDINGS = [
  { id: 'journey', name: 'The Survivor', icon: '🌅', desc: 'Complete the main survival journey: finish the main story and survive 100 days.', text: 'A rescue ship finds the camp on the hundredth morning. You step aboard — and look back at the islands that kept you alive.' },
  { id: 'truth', name: 'The Keeper', icon: '🔮', desc: 'Discover the full island mystery: mend the Tidestone and record at least 24 story discoveries.', text: 'You know what no one else alive knows. Tom gives you his badge: the islands have a new Keeper.' },
  { id: 'settlement', name: 'The Founder', icon: '🏘', desc: 'Establish a thriving settlement: 80+ structures, 6 NPCs Friendly or better, farming level 3.', text: 'The camp has become a village. When the rescue ship comes, half the survivors choose to stay — and so might you.' },
  { id: 'explorer', name: 'The Navigator', icon: '🧭', desc: 'Complete major island exploration: visit all six islands and discover 35 locations.', text: 'Your charts are the first true map of the archipelago. Sailors will use them for a hundred years.' },
  { id: 'legend', name: 'Legend of the Islands', icon: '👑', desc: 'Special completion: earn all four other endings without dying more than 3 times.', text: 'Songs will be sung about the castaway who mended the sea.' },
];

// main-story quest items
const STORY_ITEMS = ['keeper_badge', 'tide_shard'];

/* GROUP MISSIONS (shared worlds): a camp stockpile kept on the server; shared with server.js */
const GROUP_MISSIONS = [
  { id: 'gm_well', name: 'The Great Well', desc: 'The whole world builds a well together.', need: { stone: 60, planks: 30 }, reward: { coins: 200, xp: 150, items: { bottle_clean: 3 } } },
  { id: 'gm_granary', name: 'The Granary', desc: 'Fill the shared granary for the storm season.', need: { wheat: 20, corn: 10, potato: 10 }, reward: { coins: 250, xp: 200, items: { bread: 2 } } },
  { id: 'gm_signal', name: 'Signal Fire', desc: 'Build a signal fire big enough to be seen beyond the Storm Wall.', need: { wood: 80, sulfur: 6, fuel_can: 2 }, reward: { coins: 300, xp: 250, items: { repair_kit: 2 } } },
];

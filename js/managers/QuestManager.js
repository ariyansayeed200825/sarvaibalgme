/* =========================================================
   QuestManager: NPC quests connected to real gameplay.
   Objectives: stat (gameplay counters since acceptance),
   deliver (items handed in at the NPC), visit (discover a
   location), talk (speak to an NPC). Status flow:
   available → active → completed → claimed.
   Rewards go to the real inventory, coins, XP and NPC
   friendship.
   ========================================================= */
const QUESTS = [
  { id: 'q_firewood', npc: 'tom', cat: 'Gathering', name: 'Firewood for the Night', desc: 'Old Tom wants the camp fire to burn all night.', obj: [{ type: 'stat', stat: 'wood', goal: 15, label: 'Chop wood' }], reward: { coins: 60, items: { bandage: 2 }, xp: 40, friend: 12 } },
  { id: 'q_roof', npc: 'tom', cat: 'Building', name: 'A Roof Overhead', desc: 'Tom thinks you need proper walls before the storms come.', obj: [{ type: 'stat', stat: 'walls', goal: 3, label: 'Build walls, doors or windows' }], req: { quests: ['q_firewood'] }, reward: { coins: 120, items: { nails: 6 }, xp: 80, friend: 12, cosmetic: 'hat_tom' } },
  { id: 'q_tour', npc: 'koa', cat: 'Exploration', name: 'Know Your Island', desc: 'Koa asks you to find the fresh water spring and introduce yourself to Mira.', obj: [{ type: 'visit', loc: 'spring', label: 'Find the Fresh Water Spring' }, { type: 'talk', npc: 'mira', label: 'Talk to Mira the trader' }], reward: { coins: 50, items: { bottle_empty: 2 }, xp: 40, friend: 10 }, abandon: false },
  { id: 'q_tools', npc: 'koa', cat: 'NPC Assistance', name: 'Proper Tools', desc: 'A survivor is only as good as their tools. Craft an axe and a knife.', obj: [{ type: 'stat', stat: 'made_stone_axe', goal: 1, label: 'Craft a Stone Axe' }, { type: 'stat', stat: 'made_stone_knife', goal: 1, label: 'Craft a Stone Knife' }], reward: { coins: 80, xp: 60, friend: 10, cosmetic: 'gloves_koa' } },
  { id: 'q_shells', npc: 'mira', cat: 'Resource Collection', name: 'Shell Collector', desc: 'Mira needs shells for her necklace business.', obj: [{ type: 'deliver', item: 'shell', qty: 8, label: 'Bring Sea Shells' }], reward: { coins: 120, xp: 50, friend: 14, cosmetic: 'back_mira' } },
  { id: 'q_gold', npc: 'mira', cat: 'Resource Collection', name: 'Ruin Gold', desc: 'Mira has a buyer for ancient gold. She trusts you to find some.', obj: [{ type: 'deliver', item: 'gold', qty: 2, label: 'Bring Old Gold Coins' }], req: { friend: 2 }, reward: { coins: 250, items: { rope: 4 }, xp: 120, friend: 15 } },
  { id: 'q_ruins', npc: 'jonas', cat: 'Exploration', name: 'Echoes of the Temple', desc: 'Jonas wants a first-hand report from the sandstone ruins.', obj: [{ type: 'visit', loc: 'temple', label: 'Discover the Sunken Temple Ruins' }], reward: { coins: 100, items: { torch: 1 }, xp: 80, friend: 14 } },
  { id: 'q_lookout', npc: 'jonas', cat: 'Island Discovery', name: 'The Lookout', desc: 'Climb to the highest point and look for other islands.', obj: [{ type: 'visit', loc: 'lookout', label: 'Reach Lookout Peak' }, { type: 'visit', loc: 'cove', label: "Find Smuggler's Cove" }], req: { friend: 1 }, reward: { coins: 180, items: { map_piece: 1 }, xp: 120, friend: 15 } },
  { id: 'q_horizon', npc: 'jonas', cat: 'Island Discovery', name: 'Beyond the Horizon', desc: 'Survive long enough to sail for Jungle Island.', obj: [{ type: 'stat', stat: 'days', goal: 5, label: 'Survive days' }], req: { quests: ['q_lookout'] }, reward: { coins: 400, xp: 300, friend: 20 } },
  { id: 'q_found', npc: 'ada', cat: 'Building', name: 'Solid Ground', desc: 'Ada will only talk shop once you have laid a foundation.', obj: [{ type: 'stat', stat: 'foundations', goal: 1, label: 'Place a foundation' }], reward: { coins: 80, items: { planks: 10 }, xp: 60, friend: 12 } },
  { id: 'q_house', npc: 'ada', cat: 'Building', name: 'A Real House', desc: 'Doors, windows and a roof — show Ada a proper house.', obj: [{ type: 'stat', stat: 'built_door', goal: 1, label: 'Build a Wooden Door' }, { type: 'stat', stat: 'doorwin', goal: 2, label: 'Build a door and a window' }, { type: 'stat', stat: 'built_roof', goal: 1, label: 'Build a Sloped Roof' }], req: { quests: ['q_found'] }, reward: { coins: 200, items: { nails: 10 }, xp: 150, friend: 15 } },
  { id: 'q_upgrade', npc: 'ada', cat: 'Building', name: 'Built to Last', desc: 'Upgrade any structure to Reinforced Wood.', obj: [{ type: 'stat', stat: 'upgrades', goal: 1, label: 'Upgrade a structure' }], req: { friend: 2 }, reward: { coins: 150, items: { stone_bricks: 6 }, xp: 120, friend: 15 } },
  { id: 'q_berries', npc: 'lena', cat: 'Gathering', name: 'Berry Season', desc: 'Lena is making jam for the whole camp.', obj: [{ type: 'deliver', item: 'berries', qty: 8, label: 'Bring Wild Berries' }], reward: { coins: 70, items: { coconut: 3 }, xp: 50, friend: 14 } },
  { id: 'q_water', npc: 'lena', cat: 'NPC Assistance', name: 'Thirsty Garden', desc: 'The garden needs clean water during the dry spell.', obj: [{ type: 'deliver', item: 'bottle_clean', qty: 2, label: 'Bring Clean Water' }], req: { friend: 1 }, reward: { coins: 90, items: { bottle_empty: 2 }, xp: 60, friend: 14 } },
  { id: 'q_scrap', npc: 'rusty', cat: 'Resource Collection', name: 'Scrap Run', desc: 'Rusty needs scrap for his radio project.', obj: [{ type: 'deliver', item: 'scrap', qty: 8, label: 'Bring Scrap Metal' }], reward: { coins: 110, items: { nails: 8 }, xp: 60, friend: 14 } },
  { id: 'q_nails', npc: 'rusty', cat: 'Gathering', name: 'Hammer Time', desc: 'Make nails at a workbench to prove you know your way around metal.', obj: [{ type: 'stat', stat: 'made_nails', goal: 2, label: 'Craft Scrap Nails' }], req: { quests: ['q_scrap'] }, reward: { coins: 120, items: { metal_plate: 2 }, xp: 80, friend: 12 } },
  /* ---- Part 5: vehicles, exploration & islands ---- */
  { id: 'q_wheels', npc: 'rusty', cat: 'Vehicles', name: 'Wheels in the Sand', desc: 'Rusty says the island is littered with abandoned vehicles. Find one and he will teach you how engines work.', obj: [{ type: 'vehicle', what: 'found', goal: 1, label: 'Find an abandoned vehicle' }], reward: { coins: 80, xp: 60, friend: 10, flag: 'mechanic' } },
  { id: 'q_restore', npc: 'rusty', cat: 'Vehicles', name: 'Back on the Road', desc: 'Get a land vehicle running again: unlock it, fix the body, battery, engine and wheels.', obj: [{ type: 'vehicle', what: 'restored', kind: 'land', goal: 1, label: 'Restore a land vehicle' }], req: { quests: ['q_wheels'] }, reward: { coins: 250, xp: 150, friend: 12, items: { fuel_can: 1 } } },
  { id: 'q_seaworthy', npc: 'ada', cat: 'Vehicles', name: 'Seaworthy', desc: 'Ada wants to see the old motor boat at the dock float again. Patch the hull and rebuild the outboard.', obj: [{ type: 'vehicle', what: 'restored', vtype: 'boat', goal: 1, label: 'Restore a transport boat' }], req: { quests: ['q_wheels'] }, reward: { coins: 200, xp: 150, friend: 12, items: { nails: 10 } } },
  { id: 'q_newisland', npc: 'jonas', cat: 'Island Discovery', name: 'New Horizons', desc: 'Find a sea chart, sail your boat to another island and set foot on it.', obj: [{ type: 'island', count: 2, label: 'Discover a new island' }], reward: { coins: 300, xp: 250, friend: 15 } },
  { id: 'q_oldcamp', npc: 'tom', cat: 'Exploration', name: 'Ghosts of the Old Camp', desc: 'Tom remembers survivors who camped somewhere inland and vanished. Find their camp.', obj: [{ type: 'explore', ltype: 'camp', goal: 1, label: 'Explore an abandoned camp' }], reward: { coins: 80, xp: 60, friend: 10, items: { bandage: 2 } } },
  { id: 'q_hidden', npc: 'lena', cat: 'Exploration', name: 'The Hidden Grove', desc: 'Lena heard of a grove where food grows wild. Find a hidden resource area.', obj: [{ type: 'explore', ltype: 'grove', goal: 1, label: 'Locate a hidden resource area' }], reward: { coins: 70, xp: 50, friend: 10, items: { coconut: 3 } } },
  { id: 'q_signal', npc: 'koa', cat: 'Exploration', name: 'Signal on the Hill', desc: 'Koa sees a tall structure on the horizon. Discover a landmark — they often hold sea charts.', obj: [{ type: 'explore', ltype: 'landmark', goal: 1, label: 'Discover a landmark' }], reward: { coins: 120, xp: 100, friend: 10 } },
  { id: 'q_caves', npc: 'jonas', cat: 'Exploration', name: 'Underground', desc: 'Jonas wants maps of the island caves. Explore two caves (on any islands).', obj: [{ type: 'explore', ltype: 'cave', goal: 2, label: 'Explore caves' }], req: { friend: 1 }, reward: { coins: 150, xp: 120, friend: 12 } },
  { id: 'q_depot', npc: 'koa', cat: 'Exploration', name: 'The Fuel Depot', desc: 'Reach the Abandoned Fuel Depot on Desert Island. Vehicles need what is stored there.', obj: [{ type: 'loc', island: 'desert', loc: 'x_supply', label: 'Reach the Abandoned Fuel Depot' }], reward: { coins: 60, xp: 50, friend: 8 } },
  { id: 'q_tala_herbs', npc: 'tala', cat: 'NPC Assistance', name: 'Healing Leaves', desc: 'Tala needs herbs and fiber to make medicine for the camp.', obj: [{ type: 'deliver', item: 'wild_herbs', qty: 8, label: 'Bring Wild Herbs' }, { type: 'deliver', item: 'fiber', qty: 10, label: 'Bring Plant Fiber' }], reward: { coins: 120, xp: 90, friend: 14, items: { bandage: 3 } } },
  { id: 'q_tala_falls', npc: 'tala', cat: 'Exploration', name: 'Behind the Waterfall', desc: 'Tala heard something glinting behind the waterfall.', obj: [{ type: 'loc', island: 'jungle', loc: 'x_cave', label: 'Explore the Waterfall Cave' }], reward: { coins: 150, xp: 100, friend: 12 } },
  { id: 'q_bjorn_ore', npc: 'bjorn', cat: 'Resource Collection', name: 'Heavy Load', desc: 'Bjorn needs ore to fix the mine cart.', obj: [{ type: 'deliver', item: 'iron_ore', qty: 10, label: 'Bring Iron Ore' }], reward: { coins: 150, xp: 100, friend: 14, items: { metal_plate: 2 } } },
  { id: 'q_bjorn_truck', npc: 'bjorn', cat: 'Vehicles', name: 'The Supply Truck', desc: 'Restore the supply truck at the logging depot. The keys are somewhere in the mine.', obj: [{ type: 'vehicle', what: 'restored', vtype: 'truck', goal: 1, label: 'Restore the Supply Truck' }], reward: { coins: 400, xp: 300, friend: 15 } },
  { id: 'q_echo_relics', npc: 'echo', cat: 'Resource Collection', name: 'For the Archive', desc: 'Echo wants relics for her collection.', obj: [{ type: 'deliver', item: 'ancient_relic', qty: 3, label: 'Bring Ancient Relics' }], reward: { coins: 300, xp: 150, friend: 14 } },
  { id: 'q_echo_vault', npc: 'echo', cat: 'Island Discovery', name: 'The Vault of Echoes', desc: 'Somewhere on the Forgotten Island lies a sealed vault.', obj: [{ type: 'loc', island: 'forgotten', loc: 'x_secret', label: 'Find the Vault of Echoes' }], reward: { coins: 300, xp: 200, friend: 15 } },
  { id: 'q_nanuq_fuel', npc: 'nanuq', cat: 'NPC Assistance', name: 'Keep the Fire Burning', desc: 'Nanuq\'s stove is running dry.', obj: [{ type: 'deliver', item: 'fuel_can', qty: 2, label: 'Bring Fuel Cans' }], reward: { coins: 200, xp: 120, friend: 14, items: { crab_cooked: 3 } } },
  { id: 'q_nanuq_beacon', npc: 'nanuq', cat: 'Island Discovery', name: 'The Polar Beacon', desc: 'Reach the Polar Beacon — it shows the way to the volcano.', obj: [{ type: 'loc', island: 'snow', loc: 'x_landmark', label: 'Reach the Polar Beacon' }], reward: { coins: 200, xp: 150, friend: 12 } },
  { id: 'q_vex_parts', npc: 'vex', cat: 'NPC Assistance', name: 'Spare Parts', desc: 'Vex is building something. Don\'t ask.', obj: [{ type: 'deliver', item: 'engine_part', qty: 1, label: 'Bring Engine Parts' }, { type: 'deliver', item: 'car_battery', qty: 1, label: 'Bring a Car Battery' }], reward: { coins: 500, xp: 250, friend: 15 } },
  { id: 'q_vex_caldera', npc: 'vex', cat: 'Island Discovery', name: 'Into the Caldera', desc: 'Find the Caldera Vault — Vex will pay for the location.', obj: [{ type: 'loc', island: 'danger', loc: 'x_secret', label: 'Find the Caldera Vault' }], reward: { coins: 500, xp: 300, friend: 15 } },
  /* ---- Part 6: wildlife & survival threats ---- */
  { id: 'q_naturalist', npc: 'koa', cat: 'Wildlife', name: 'The Naturalist', desc: 'Koa wants you to study the island\'s animals. Hold V to observe three different species.', obj: [{ type: 'journal', count: 3, label: 'Observe animal species' }], reward: { coins: 90, xp: 80, friend: 10 } },
  { id: 'q_habitat', npc: 'lena', cat: 'Wildlife', name: 'Where They Live', desc: 'Lena wants to know where the animals gather. Discover a wildlife habitat.', obj: [{ type: 'explore', ltype: 'hab', goal: 1, label: 'Discover a wildlife habitat' }], reward: { coins: 70, xp: 60, friend: 10 } },
  { id: 'q_rare', npc: 'jonas', cat: 'Wildlife', name: 'Once in a Lifetime', desc: 'Legends speak of rare animals on every island. Find one during a sighting and observe it.', obj: [{ type: 'journal', count: 1, rare: true, label: 'Observe a rare animal' }], req: { quests: ['q_naturalist'] }, reward: { coins: 250, xp: 200, friend: 15 } },
  { id: 'q_storm', npc: 'tom', cat: 'Survival', name: 'Weather the Storm', desc: 'Tom says you are not a real islander until you have lived through a storm.', obj: [{ type: 'stat', stat: 'storms_survived', goal: 1, label: 'Survive a storm' }], reward: { coins: 120, xp: 100, friend: 12, items: { herbal_tea: 1 } } },
  { id: 'q_predator', npc: 'ada', cat: 'Survival', name: 'Stand Your Ground', desc: 'Ada needs to know the camp is safe. Drive off a predator — fire, light or a good swing will do.', obj: [{ type: 'stat', stat: 'predators_repelled', goal: 1, label: 'Make a predator back off' }], reward: { coins: 150, xp: 120, friend: 12 } },
  { id: 'q_hunt', npc: 'lena', cat: 'NPC Assistance', name: 'A Hearty Stew', desc: 'Lena wants to cook for everyone. Hunt or trade for meat and cook it.', obj: [{ type: 'deliver', item: 'cooked_meat', qty: 2, label: 'Bring Cooked Meat' }], reward: { coins: 100, xp: 70, friend: 14, everyone: 3 } },
  { id: 'q_uncharted', npc: 'jonas', cat: 'Exploration', name: 'Uncharted Territory', desc: 'Fill in the map: explore at least 40 % of an island.', obj: [{ type: 'fog', pct: 40, label: 'Explore 40 % of the island map' }], reward: { coins: 160, xp: 120, friend: 12 } },
  { id: 'q_eventcamp', npc: 'tom', cat: 'Exploration', name: 'Smoke on the Horizon', desc: 'When smoke rises somewhere on the island, someone camped there. Find such a camp during a world event.', obj: [{ type: 'stat', stat: 'found_eventcamp', goal: 1, label: 'Search an abandoned camp (world event)' }], reward: { coins: 120, xp: 90, friend: 10 } },
  /* ---- Part 7: farming, animals & cooking (progress updates automatically from real farm actions) ---- */
  { id: 'q_farm_start', npc: 'lena', cat: 'Farming', name: 'First Seeds', desc: 'Lena will teach you to grow food. Build a farm plot, till it with a hoe and plant seeds.', obj: [{ type: 'stat', stat: 'built_farm_plot', goal: 1, label: 'Build a Farm Plot' }, { type: 'stat', stat: 'tilled', goal: 2, label: 'Till soil' }, { type: 'stat', stat: 'planted', goal: 3, label: 'Plant seeds' }], reward: { coins: 60, items: { seed_wheat: 4, seed_carrot: 4 }, xp: 60, friend: 12 } },
  { id: 'q_farm_water', npc: 'lena', cat: 'Farming', name: 'Keep It Wet', desc: 'Dry soil stops growth. Water your crops with a watering can.', obj: [{ type: 'stat', stat: 'watered', goal: 8, label: 'Water crop spots' }], req: { quests: ['q_farm_start'] }, reward: { coins: 70, items: { compost: 3 }, xp: 60, friend: 12 } },
  { id: 'q_farm_harvest', npc: 'lena', cat: 'Farming', name: 'First Harvest', desc: 'Grow crops to the Harvestable stage, harvest them and keep the seeds.', obj: [{ type: 'stat', stat: 'harvested', goal: 4, label: 'Harvest crops' }, { type: 'stat', stat: 'seeds_collected', goal: 2, label: 'Recover seeds' }], req: { quests: ['q_farm_water'] }, reward: { coins: 120, items: { seed_potato: 4, seed_berry: 2 }, xp: 100, friend: 14 } },
  { id: 'q_farm_fert', npc: 'lena', cat: 'Farming', name: 'Rich Soil', desc: 'Make compost at a compost bin and work fertilizer into your soil.', obj: [{ type: 'stat', stat: 'compost_made', goal: 1, label: 'Make compost or fertilizer' }, { type: 'stat', stat: 'fertilized', goal: 3, label: 'Fertilize crop spots' }], req: { quests: ['q_farm_harvest'] }, reward: { coins: 100, items: { seed_tomato: 3, seed_corn: 3 }, xp: 90, friend: 12 } },
  { id: 'q_farm_expand', npc: 'lena', cat: 'Farming', name: 'A Growing Farm', desc: 'One plot will not feed a camp. Expand to four farm plots, rows or beds.', obj: [{ type: 'stat', stat: 'farm_plots', goal: 4, label: 'Build farm plots, rows or beds' }], req: { quests: ['q_farm_harvest'] }, reward: { coins: 160, items: { organic_fertilizer: 2 }, xp: 140, friend: 14 } },
  { id: 'q_market', npc: 'lena', cat: 'Farming', name: 'Market Day', desc: 'Lena is preparing a market for the camp. Bring fresh produce.', obj: [{ type: 'deliver', item: 'wheat', qty: 6, label: 'Bring Wheat' }, { type: 'deliver', item: 'carrot', qty: 4, label: 'Bring Carrots' }], req: { quests: ['q_farm_harvest'] }, reward: { coins: 180, xp: 120, friend: 15, everyone: 3 } },
  { id: 'q_greenhouse', npc: 'lena', cat: 'Farming', name: 'Under Glass', desc: 'With a greenhouse you can grow anything, anywhere — even in the snow.', obj: [{ type: 'stat', stat: 'built_greenhouse', goal: 1, label: 'Build a Greenhouse' }], req: { quests: ['q_farm_expand'], friend: 2 }, reward: { coins: 300, items: { seed_watermelon: 3, seed_pumpkin: 3 }, xp: 220, friend: 15 } },
  { id: 'q_pen', npc: 'rosa', cat: 'Animals', name: 'A Home for Animals', desc: 'Rosa will only sell animals to someone with a proper pen: fence, feeder and water trough.', obj: [{ type: 'stat', stat: 'built_animal_pen', goal: 1, label: 'Build an Animal Pen' }, { type: 'stat', stat: 'built_feeder', goal: 1, label: 'Build a Feeding Station' }, { type: 'stat', stat: 'built_water_trough', goal: 1, label: 'Build a Water Trough' }], reward: { coins: 100, items: { animal_feed: 6 }, xp: 100, friend: 12 } },
  { id: 'q_feed', npc: 'rosa', cat: 'Animals', name: 'Feeding Time', desc: 'Move an animal into your pen and keep its feeder full.', obj: [{ type: 'stat', stat: 'animals', goal: 1, label: 'Release an animal into a pen' }, { type: 'stat', stat: 'animals_fed', goal: 3, label: 'Fill feeders' }], req: { quests: ['q_pen'] }, reward: { coins: 90, items: { animal_feed: 8 }, xp: 90, friend: 12 } },
  { id: 'q_products', npc: 'rosa', cat: 'Animals', name: 'Happy Animals', desc: 'Well-kept animals give eggs, milk and wool. Collect animal products.', obj: [{ type: 'stat', stat: 'products', goal: 5, label: 'Collect animal products' }, { type: 'stat', stat: 'pens_cleaned', goal: 1, label: 'Clean a pen' }], req: { quests: ['q_feed'] }, reward: { coins: 150, items: { crate_chicken: 1 }, xp: 140, friend: 14 } },
  { id: 'q_ranch', npc: 'rosa', cat: 'Animals', name: 'Room to Roam', desc: 'Expand your animal facilities with a large pen and a shelter.', obj: [{ type: 'stat', stat: 'built_large_pen', goal: 1, label: 'Build a Large Pen' }, { type: 'stat', stat: 'built_animal_shelter', goal: 1, label: 'Build an Animal Shelter' }], req: { quests: ['q_products'] }, reward: { coins: 250, xp: 200, friend: 15 } },
  { id: 'q_cook1', npc: 'pip', cat: 'Cooking', name: 'Kitchen Basics', desc: 'Pip wants to see you cook. Use a campfire, pot, grill or prep station — and do not burn it!', obj: [{ type: 'stat', stat: 'meals_cooked', goal: 3, label: 'Cook meals' }], reward: { coins: 80, items: { egg: 2, raw_fish: 2 }, xp: 80, friend: 12 } },
  { id: 'q_soup', npc: 'pip', cat: 'Cooking', name: 'Soup for the Camp', desc: 'A cold night calls for soup. Cook vegetable soup in a pot (gently — it burns on high heat).', obj: [{ type: 'deliver', item: 'veg_soup', qty: 2, label: 'Bring Vegetable Soup' }], req: { quests: ['q_cook1'] }, reward: { coins: 160, xp: 120, friend: 15, everyone: 3 } },
  { id: 'q_feast', npc: 'pip', cat: 'Cooking', name: 'Island Feast', desc: 'Pip is planning a feast. Cook ten meals and learn a recipe from him.', obj: [{ type: 'stat', stat: 'meals_cooked', goal: 10, label: 'Cook meals' }, { type: 'stat', stat: 'recipes_learned', goal: 1, label: 'Learn a recipe from Pip' }], req: { quests: ['q_cook1'], friend: 1 }, reward: { coins: 300, xp: 250, friend: 15, everyone: 5 } },
  /* ---- Part 8: quests with quest items (kept in the quest pouch, removed when the quest ends) ---- */
  { id: 'q_locket', npc: 'mira', cat: 'Survival', name: "Mira's Locket", desc: 'Mira lost her silver locket somewhere near Turtle Beach during the storm. Find it and bring it back.', obj: [{ type: 'deliver', item: 'mira_locket', qty: 1, label: 'Find and return the locket' }], spawn: { item: 'mira_locket', island: 'desert', near: 'beach', count: 1 }, reward: { coins: 90, xp: 70, friend: 15, items: { shell_necklace: 1 } } },
  { id: 'q_letter', npc: 'tom', cat: 'Survival', name: 'A Letter for Rusty', desc: 'Tom asks you to carry a sealed letter to Rusty the mechanic. Do not lose it.', give: { sealed_letter: 1 }, obj: [{ type: 'give', npc: 'rusty', item: 'sealed_letter', label: 'Hand the letter to Rusty' }], reward: { coins: 50, xp: 40, friend: 10, items: { repair_kit: 2 } } },
  { id: 'q_logbook', npc: 'koa', cat: 'Exploration', name: 'The Ship\'s Log', desc: 'Pages of the shipwreck\'s logbook washed ashore across the island. Koa wants all three.', obj: [{ type: 'qitem', item: 'old_logbook', qty: 3, label: 'Collect logbook pages' }], spawn: { item: 'old_logbook', island: 'desert', near: 'random', count: 3 }, req: { quests: ['q_tour'] }, reward: { coins: 140, xp: 110, friend: 15, items: { lucky_charm: 1 } } },
  { id: 'q_well', npc: 'koa', cat: 'Community', name: 'The Camp Well', desc: 'The whole camp is building a stone well. Everyone contributes.', obj: [{ type: 'deliver', item: 'stone', qty: 20, label: 'Donate Stone' }, { type: 'deliver', item: 'planks', qty: 10, label: 'Donate Wooden Planks' }], req: { friend: 1 }, reward: { coins: 300, xp: 200, friend: 10, everyone: 6 } },
];

// Part 9: the main story chain and the mission board run on this same engine
if (typeof STORY_QUESTS !== 'undefined') QUESTS.push(...STORY_QUESTS, ...MISSION_QUESTS);
/* journal grouping (Part 9 quest categories) */
const QUEST_KINDS = ['Main Story', 'Chapters', 'Side Quests', 'Survival', 'Exploration', 'Building', 'Farming', 'NPC', 'Island', 'Missions'];
const questKind = (q) => q.cat === 'Main Story' ? 'Main Story' : q.cat === 'Chapter Challenge' ? 'Chapters' : q.cat === 'Mission' ? 'Missions' : (NPC_DEFS.find((d) => d.id === q.npc) || {}).island ? 'Island' : ['Survival'].includes(q.cat) ? 'Survival' : ['Exploration', 'Vehicles', 'Wildlife'].includes(q.cat) ? 'Exploration' : ['Building', 'Community'].includes(q.cat) ? 'Building' : ['Farming', 'Animals', 'Cooking'].includes(q.cat) ? 'Farming' : ['Gathering'].includes(q.cat) ? 'NPC' : 'Side Quests';

class QuestManager {
  constructor(game) {
    this.game = game;
    this.state = {}; // id -> {status, base:{}, flags:{}, tracked}
  }
  def(id) { return QUESTS.find((q) => q.id === id); }
  st(id) { return this.state[id] || { status: 'locked' }; }
  restore(d) { this.state = d ? JSON.parse(JSON.stringify(d)) : {}; this.tracked = Object.keys(this.state).find((k) => this.state[k].tracked) || null; }
  serialize() { return this.state; }
  /* requirements: friendship level with the giver and prerequisite quests */
  meetsReq(q) {
    if (q.disabled) return false; // Part 10: disabled by an admin (already active quests continue)
    const r = q.req || {}, N = this.game.npcs, npc = N.get(q.npc);
    const lv = npc ? N.level(npc) : N.level({ friend: ((N.savedAll || {})[q.npc] || {}).friend || 0 });
    if (r.friend && lv < r.friend) return false;
    if (r.quests && !r.quests.every((id) => this.st(id).status === 'claimed' || (this.st(id).times || 0) > 0)) return false;
    if (r.day && this.game.dayNight.day < r.day) return false;
    return true;
  }
  /* statuses: locked · available · active · completed · claimed · failed (repeatable missions return to available) */
  status(id) {
    const s = this.state[id], q = this.def(id);
    if (s && (s.status === 'claimed' || s.status === 'failed') && (q.repeat || q.timed) && this.meetsReq(q)) return s.status === 'failed' ? 'failed' : 'available';
    if (s) return s.status;
    return this.meetsReq(q) ? 'available' : 'locked';
  }
  giverName(q) { return q.npc === 'story' ? 'The Story' : q.npc === 'board' ? 'Mission Board' : this.npcName(q.npc); }
  /* where the journal / map should point for a quest: [{ island, pos, label }] */
  locations(q) {
    const g = this.game, W = g.world, out = [];
    const at = (island, locId, label) => { if (island && W.def && island !== W.def.id) { out.push({ island, label }); return; } const l = W.locations.find((x) => x.id === locId); if (l) out.push({ island: W.def.id, pos: l.pos, label, known: g.player.discovered.includes(l.id) || g.explore.isRevealed(l.id) }); };
    if (q.loc) at(q.loc.island, q.loc.loc, q.name);
    for (const o of q.obj) {
      if (o.type === 'visit') at(W.def && W.def.id, o.loc, o.label);
      if (o.type === 'loc') at(o.island, o.loc, o.label);
      if (o.type === 'island') out.push({ island: o.island, label: o.label });
    }
    // quest-item pickups waiting in the world
    for (const n of g.resources.nodes) if (n.type === 'drop' && n.id.startsWith('qi_' + q.id + '_')) out.push({ island: W.def.id, pos: n.pos, label: `${ITEMS[n.stack.id].name}`, known: true });
    return out;
  }
  objProgress(q, o, i) {
    const s = this.state[q.id] || {};
    if (o.type === 'stat') return Math.min(o.goal, Math.max(0, this.game.progress.get(o.stat) - ((s.base || {})[o.stat] || 0)));
    if (o.type === 'deliver') return Math.min(o.qty, this.game.inventory.count(o.item));
    if (o.type === 'qitem') {
      // items you picked up count even after they were handed over (give objective) or used
      const f = s.flags || {}, handed = q.obj.some((x) => x.type === 'give' && x.item === o.item && f['give_' + x.npc]);
      return handed ? o.qty : Math.min(o.qty, Math.max(this.game.inventory.count(o.item), Object.keys(f).filter((k) => k.startsWith('got_')).length));
    }
    if (o.type === 'give') return (s.flags || {})['give_' + o.npc] ? 1 : 0;
    // Part 9 objective types
    const ST = this.game.story;
    if (o.type === 'discover') return ST && ST.discoveries.has(o.id) ? 1 : 0;
    if (o.type === 'friend') return this.game.npcs.level(this.game.npcs.get(o.npc) || { friend: ((this.game.npcs.savedAll || {})[o.npc] || {}).friend || 0 }) >= o.level ? 1 : 0;
    if (o.type === 'quest') return this.st(o.quest).status === 'claimed' ? 1 : 0;
    if (o.type === 'day') return this.game.dayNight.day >= o.day ? 1 : 0;
    if (o.type === 'flag') return ST && ST.flags[o.flag] ? 1 : 0;
    if (o.type === 'visit') return this.game.player && this.game.player.discovered.includes(o.loc) ? 1 : 0;
    if (o.type === 'talk') return (s.flags || {})['talk_' + o.npc] ? 1 : 0;
    const E = this.game.explore;
    if (o.type === 'explore') return Math.min(o.goal, E.countType(o.ltype));
    if (o.type === 'loc') return (E.s.discovered[o.island] || []).includes(o.loc) ? 1 : 0;
    if (o.type === 'island') return o.island ? (E.s.visited.includes(o.island) ? 1 : 0) : Math.min(1, E.s.visited.length >= o.count ? 1 : 0);
    if (o.type === 'vehicle') return Math.min(o.goal, this.game.vehicles.count(o.what, o));
    if (o.type === 'journal') return Math.min(o.count, this.game.wildlife.journalCount(o.rare));
    if (o.type === 'fog') return this.game.explore.fogPct() >= o.pct ? 1 : 0;
    if (o.type === 'clanOrCamp') { // Parts 27/28: clan story event — in a clan, or friends with enough camp survivors
      const g = this.game; if (g.net && g.net.online && g.net.clan) return 1;
      return (g.npcs.list || []).filter((n) => g.npcs.level(n) >= 1).length >= (o.friends || 3) ? 1 : 0;
    }
    return 0;
  }
  objGoal(o) { return o.type === 'stat' || o.type === 'explore' || o.type === 'vehicle' ? o.goal : o.type === 'deliver' || o.type === 'qitem' ? o.qty : o.type === 'journal' ? o.count : 1; }
  npcName(id) { const d = NPC_DEFS.find((x) => x.id === id); return d ? d.name : id; }
  allDone(q) { return q.obj.every((o, i) => this.objProgress(q, o, i) >= this.objGoal(o)); }
  forNpc(npcId) { return QUESTS.filter((q) => q.npc === npcId); }
  accept(id) {
    const q = this.def(id);
    const cur = this.status(id);
    if (cur !== 'available' && !(cur === 'failed' && (q.repeat || q.timed) && this.meetsReq(q))) return { error: 'This quest is not available' };
    const base = {};
    for (const o of q.obj) if (o.type === 'stat') base[o.stat] = this.game.progress.get(o.stat);
    // Part 8: quest items handed to you go to the quest pouch; world pickups appear for search quests
    if (q.give && !this.game.inventory.canAdd(q.give)) return { error: 'Your quest pouch is full' };
    const prev = this.state[id];
    this.state[id] = { status: 'active', base, flags: {}, tracked: false, times: prev ? prev.times || 0 : 0, day: this.game.dayNight.day };
    if (q.timed) this.state[id].deadline = this.game.dayNight.day + q.timed;
    if (q.give) { this.game.inventory.addItems(q.give); this.game.ui.toast(`📜 Received: ${Object.keys(q.give).map((k) => ITEMS[k].name).join(', ')} (quest pouch)`, 'info'); }
    if (q.spawn) this.spawnItems();
    if (!this.tracked) this.track(id);
    this.game.audio.sfx('open');
    this.game.ui.toast(`${q.cat === 'Main Story' ? '📖 Main story' : '📜 Quest accepted'}: ${q.name}`, 'good');
    this.game.notify('quest', `${q.cat === 'Main Story' ? '📖 New main quest' : '📜 Quest accepted'}: ${q.name}`, { quest: id });
    this.check();
    return { ok: true };
  }
  abandon(id) {
    const q = this.def(id), s = this.state[id];
    if (!s || s.status !== 'active') return { error: 'Not active' };
    if (q.abandon === false) return { error: 'This quest cannot be abandoned' };
    delete this.state[id];
    this.clearQuestItems(id);
    if (this.game.npcLife) this.game.npcLife.onQuestAbandoned(q); // Part 19
    if (this.tracked === id) this.tracked = null;
    this.game.ui.renderObjectives();
    return { ok: true };
  }
  track(id) {
    for (const k in this.state) this.state[k].tracked = false;
    if (this.state[id]) { this.state[id].tracked = true; this.tracked = id; }
    this.game.ui.renderObjectives();
  }
  // called on gameplay events
  onStat() { this.check(); }
  onTalk(npcId) {
    for (const id in this.state) {
      const s = this.state[id], q = this.def(id);
      if (s.status === 'active' && q.obj.some((o) => o.type === 'talk' && o.npc === npcId)) { s.flags['talk_' + npcId] = true; }
      // Part 8: hand a quest item to an NPC
      for (const o of q.obj) if (s.status === 'active' && o.type === 'give' && o.npc === npcId && !s.flags['give_' + npcId] && this.game.inventory.count(o.item)) {
        this.game.inventory.consume({ [o.item]: 1 }); s.flags['give_' + npcId] = true;
        this.game.ui.toast(`📜 You handed over the ${ITEMS[o.item].name}`, 'good');
      }
    }
    this.check();
  }
  check() {
    if (this._checking) return;
    this._checking = true;
    // Part 9: the main story offers itself — available main quests start automatically
    for (const q of QUESTS) if (q.cat === 'Main Story' && !this.state[q.id] && this.meetsReq(q)) this.accept(q.id);
    const day = this.game.dayNight.day;
    for (const id in this.state) {
      const s = this.state[id], q = this.def(id);
      if (!q || s.status !== 'active') continue;
      // timed missions fail when their deadline passes
      if (s.deadline && day > s.deadline && !this.allDone(q)) { this.fail(id, 'Time ran out'); continue; }
      // delivery quests complete only when handed in; others complete automatically
      if (q.obj.every((o) => o.type !== 'deliver') && this.allDone(q)) {
        s.status = 'completed';
        if (q.npc === 'story') continue; // story chapters pay out on their own (below)
        this.game.ui.toast(`✔ Quest complete: ${q.name} — ${q.npc === 'board' ? 'claim it in the Journal' : 'claim your reward from ' + this.giverName(q)}`, 'good', true);
        this.game.notify('quest', `✔ Quest complete: ${q.name} — claim the reward`, { quest: id });
        this.game.audio.sfx('reward');
      }
    }
    this._checking = false;
    // story quests have no giver to return to: claim them as soon as they are complete
    const auto = Object.keys(this.state).find((id) => this.state[id].status === 'completed' && (this.def(id) || {}).npc === 'story');
    if (auto) { this.claim(auto); return; }
    this.game.ui.renderObjectives && this.game.ui.renderObjectives();
  }
  fail(id, why) {
    const s = this.state[id], q = this.def(id);
    if (!s || s.status !== 'active') return;
    s.status = 'failed'; s.why = why; s.tracked = false;
    if (this.tracked === id) this.tracked = null;
    this.clearQuestItems(id);
    this.game.stats('quests_failed', 1);
    this.game.ui.toast(`✖ ${q.name} failed — ${why}${q.repeat || q.timed ? ' (you can try again)' : ''}`, 'warn', true);
    this.game.notify(q.cat === 'Mission' ? 'mission' : 'quest', `✖ ${q.name} failed — ${why}`, { quest: id });
  }
  onDeath() { for (const id in this.state) { const q = this.def(id); if (this.state[id].status === 'active' && q.failOnDeath) this.fail(id, 'you died'); } }
  /* ---------- Part 8: quest items ---------- */
  // remove every quest item that belongs to a quest (on claim or abandon) and its world pickups
  clearQuestItems(id) {
    const inv = this.game.inventory;
    for (const st of inv.quest.slots.slice()) if (st && ITEMS[st.id].quest === id) inv.quest.remove(st.id, st.qty);
    const R = this.game.resources;
    for (const n of R.nodes.slice()) if (n.type === 'drop' && n.id.startsWith('qi_' + id + '_')) R._removeNode(n);
    inv.changed();
  }
  onQuestPickup(nodeId) {
    const m = /^qi_([a-z]+_[a-z0-9]+)_(\d+)$/.exec(nodeId);
    if (!m || !this.state[m[1]]) return;
    this.state[m[1]].flags['got_' + m[2]] = true;
    this.game.stats('quest_items_found', 1);
    this.check();
  }
  // place the world pickups of active search quests (deterministic spots; picked ones never come back)
  spawnItems() {
    const g = this.game, W = g.world, R = g.resources;
    if (!W.def || !W.terrain || !g.explore.anchors) return;
    for (const id in this.state) {
      const s = this.state[id], q = this.def(id);
      if (!q || !q.spawn || s.status !== 'active') continue;
      const specs = Array.isArray(q.spawn) ? q.spawn : [q.spawn];
      const total = specs.reduce((n, x) => n + x.count, 0);
      for (const sp of specs) {
      if (sp.island !== W.def.id) continue;
      const rng = MathU.rng(id.length * 131 + W.def.seed + (sp.key || 0));
      for (let k0 = 0; k0 < sp.count; k0++) {
        const k = (sp.key || 0) + k0;
        const nid = `qi_${id}_${k}`;
        let pos = null;
        for (let t = 0; t < 400 && !pos; t++) {
          const a = sp.near !== 'random' && g.explore.anchors[sp.near];
          const x = a ? a[0] + (rng() - 0.5) * 24 : (rng() - 0.5) * W.terrain.size * 0.7, z = a ? a[2] + (rng() - 0.5) * 24 : (rng() - 0.5) * W.terrain.size * 0.7;
          const h = W.terrain.heightAt(x, z);
          if (h > 0.4 && h < 14 && !W.nearbyColliders(x, z, 1.2).size) pos = [x, h + 0.05, z];
        }
        if (!pos || s.flags['got_' + k] || R.byId.has(nid) || this.game.inventory.count(sp.item) >= total) continue;
        R.addDrop(makeStack(sp.item, 1), pos, nid);
      }
      }
    }
  }
  /* hand in delivery items (at the NPC) */
  handIn(id) {
    const q = this.def(id), s = this.state[id];
    if (!s || s.status !== 'active') return { error: 'Quest not active' };
    if (!this.allDone(q)) return { error: 'You do not have everything yet' };
    const items = {};
    for (const o of q.obj) if (o.type === 'deliver') items[o.item] = (items[o.item] || 0) + o.qty;
    if (!this.game.inventory.consume(items)) return { error: 'Missing items' };
    s.status = 'completed';
    return this.claim(id);
  }
  claim(id) {
    const q = this.def(id), s = this.state[id];
    if (!s) return { error: 'Not started' };
    if (s.status === 'active' && q.obj.some((o) => o.type === 'deliver')) return this.handIn(id);
    if (s.status !== 'completed') return { error: s.status === 'claimed' ? 'Already claimed' : 'Objectives not complete' };
    const g = this.game, r = q.reward;
    // Part 9: every reward goes through the RewardManager ledger — paid exactly once per completion
    const key = `quest:${id}#${(s.times || 0) + 1}`;
    if (g.story.rewards.has(key)) { s.status = 'claimed'; return { error: 'Reward already claimed' }; }
    this.clearQuestItems(id);
    const res = g.story.rewards.grant(key, { ...r, loot: 'quest_bonus' }, { npc: q.npc, reason: 'quest' });
    if (res.error) return res;
    s.status = 'claimed'; s.tracked = false; s.times = (s.times || 0) + 1; s.claimedDay = g.dayNight.day;
    if (this.tracked === id) { this.tracked = null; const next = Object.keys(this.state).find((k) => this.state[k].status === 'active' && this.def(k).cat === 'Main Story') || Object.keys(this.state).find((k) => this.state[k].status === 'active'); if (next) this.track(next); }
    g.stats('quests', 1);
    if (q.cat === 'Main Story') g.stats('main_quests', 1);
    if (q.cat === 'Mission') g.stats('missions_done', 1);
    g.audio.sfx('reward');
    g.ui.toast(`🏆 ${q.name}: ${res.lines.join(' · ') || 'done'}`, 'good', true);
    g.notify(q.cat === 'Mission' ? 'mission' : 'quest', `🏆 ${q.cat === 'Mission' ? 'Mission reward' : 'Quest reward'} — ${q.name}: ${res.lines.join(' · ') || 'done'}`, { quest: id });
    // Parts 27/28: important missions get a cinematic moment (main story and chapter challenges)
    if (g.cine && (q.cat === 'Main Story' || q.cat === 'Chapter Challenge')) g.cine.play('mission', { title: (q.cat === 'Chapter Challenge' && CHALLENGE_TR[L.lang] && CHALLENGE_TR[L.lang][id]) || q.name, lines: res.lines.slice(0, 3), key: 'mission:' + (g.worldUid || '') + ':' + id });
    g.story.onQuestClaimed(id);
    g.prog.onQuestClaimed(id);
    if (g.npcLife) g.npcLife.onQuestClaimed(q); // Part 19: NPCs remember and celebrate
    if (g.appearance) g.appearance.react('happy', 2.5); // Part 20
    this.check();
    g.ui.renderObjectives();
    return { ok: true };
  }
}

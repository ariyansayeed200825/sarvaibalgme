/* =========================================================
   Part 5 data: vehicles, per-island exploration content,
   survival conditions, charts (island unlocks) and the
   island-specific NPCs that join the Survivors' Camps.
   ========================================================= */

/* ---------- vehicle catalogue ----------
   land vehicles need: unlocked, body ≥ 50 %, a working engine,
   a charged battery and all wheels. Boats need: hull ≥ 50 %,
   an engine (outboard motor) and a battery. Both need fuel to move. */
const VEHICLE_TYPES = {
  jeep: { name: 'Old Jeep', kind: 'land', model: 'vJeep', paint: 0x5b6b3a, wheels: [[-0.88, 1.15], [0.88, 1.15], [-0.88, -1.15], [0.88, -1.15]], wheelR: 0.44,
    maxSpeed: 17, accel: 6.5, reverse: 5, turn: 0.6, wheelBase: 2.3, fuelCap: 40, burn: 0.11, storage: 12, seat: [-0.35, 0.95, -0.3], cam: 7.5, radius: 1.25, len: 1.7, engineParts: 1 },
  sedan: { name: 'Abandoned Sedan', kind: 'land', model: 'vSedan', paint: 0x2f6f9a, wheels: [[-0.85, 1.35], [0.85, 1.35], [-0.85, -1.35], [0.85, -1.35]], wheelR: 0.38,
    maxSpeed: 21, accel: 7.5, reverse: 5, turn: 0.55, wheelBase: 2.7, fuelCap: 45, burn: 0.09, storage: 10, seat: [-0.4, 0.55, -0.1], cam: 7.5, radius: 1.2, len: 1.9, engineParts: 1, key: 'key_sedan' },
  buggy: { name: 'Off-road Buggy', kind: 'land', model: 'vBuggy', paint: 0xd07a1a, wheels: [[-0.82, 0.95], [0.82, 0.95], [-0.82, -0.95], [0.82, -0.95]], wheelR: 0.48,
    maxSpeed: 19, accel: 9, reverse: 6, turn: 0.7, wheelBase: 1.9, fuelCap: 25, burn: 0.1, storage: 6, seat: [0, 0.55, -0.25], cam: 6.5, radius: 1.0, len: 1.3, engineParts: 1 },
  truck: { name: 'Supply Truck', kind: 'land', model: 'vTruck', paint: 0x8a2a22, wheels: [[-1.0, 2.2], [1.0, 2.2], [-1.0, -0.6], [1.0, -0.6], [-1.0, -2.1], [1.0, -2.1]], wheelR: 0.5,
    maxSpeed: 13, accel: 4, reverse: 4, turn: 0.45, wheelBase: 3.8, fuelCap: 80, burn: 0.17, storage: 30, seat: [-0.5, 0.85, 1.8], cam: 10, radius: 1.4, len: 2.8, engineParts: 2, key: 'key_truck' },
  boat: { name: 'Motor Boat', kind: 'boat', model: 'vBoat', paint: 0xe8e2d0, wheels: [],
    maxSpeed: 14, accel: 4.5, reverse: 3, turn: 0.75, wheelBase: 3.2, fuelCap: 60, burn: 0.12, storage: 16, seat: [0, 0.2, -1.6], cam: 9, radius: 1.3, len: 2.4, engineParts: 1 },
};

/* starting condition of a vehicle when first found (per vehicle id below) */
const VEHICLE_START = {
  jeep: { body: 35, engine: 55, battery: null, wheels: 2, fuel: 0, locked: false },
  sedan: { body: 45, engine: 70, battery: 20, wheels: 4, fuel: 6, locked: true },
  buggy: { body: 30, engine: 0, battery: null, wheels: 3, fuel: 0, locked: false },
  truck: { body: 40, engine: 0, battery: null, wheels: 4, fuel: 10, locked: true },
  boat: { body: 25, engine: 0, battery: null, wheels: 0, fuel: 0, locked: false },
};

const LOC_TYPES = {
  dock: { icon: '⚓', label: 'Transport dock', radius: 12 },
  camp: { icon: '⛺', label: 'Abandoned camp', radius: 13 },
  cave: { icon: '🕳', label: 'Cave', radius: 11 },
  grove: { icon: '🌳', label: 'Hidden resource area', radius: 14 },
  beach: { icon: '🏖', label: 'Beach', radius: 16 },
  secret: { icon: '✦', label: 'Secret area', radius: 5, hidden: true },
  supply: { icon: '📦', label: 'Supply location', radius: 13 },
  landmark: { icon: '🗼', label: 'Landmark', radius: 18 },
  ruins: { icon: '🏛', label: 'Ruins', radius: 14 },
  // locations from earlier parts
  spring: { icon: '💧', label: 'Water source', radius: 12 },
  cove: { icon: '⚓', label: 'Hidden cove', radius: 14 },
  lookout: { icon: '⛰', label: 'Lookout', radius: 10 },
  temple: { icon: '🏛', label: 'Ruins', radius: 14 },
  npccamp: { icon: '🔥', label: "Survivors' camp", radius: 12 },
  habitat: { icon: '🐾', label: 'Wildlife habitat', radius: 16 },
  den: { icon: '☠', label: 'Predator territory', radius: 16 },
};

/* island order for charts: the landmark of an island reveals the sea route to the next */
const ISLAND_ROUTE = ['desert', 'jungle', 'mountain', 'forgotten', 'snow', 'danger'];

/* ---------- per-island content ----------
   reward: coins, xp, items, blueprint, chart (island id), npc (joins the camp), reveal (location id) */
const ISLAND_CONTENT = {
  desert: {
    survival: { hunger: 1, thirst: 1, note: 'Hot sun — thirst is your main danger.' },
    resource: null,
    npcs: ['tom', 'mira', 'jonas', 'ada', 'lena', 'rusty', 'koa', 'pip', 'rosa'],
    locations: [
      { id: 'dock', type: 'dock', name: 'Driftwood Dock', reward: { xp: 20 } },
      { id: 'camp', type: 'camp', name: 'Abandoned Beach Camp', reward: { coins: 40, xp: 50, blueprint: 'bp_battery' }, loot: { key_sedan: 1, rope: 2, bandage: 1 } },
      { id: 'cave', type: 'cave', name: 'Sandstone Cave', reward: { xp: 60, blueprint: 'bp_tire', reveal: 'secret' }, loot: { tire: 2, scrap: 4 } },
      { id: 'grove', type: 'grove', name: 'Oasis Grove', reward: { xp: 40, items: { coconut: 3 } } },
      { id: 'beach', type: 'beach', name: 'Turtle Beach', reward: { xp: 30, items: { shell: 4 } } },
      { id: 'secret', type: 'secret', name: "Smuggler's Stash", reward: { coins: 120, xp: 80, items: { gold: 2 } }, loot: { fuel_can: 2, engine_part: 1 } },
      { id: 'supply', type: 'supply', name: 'Abandoned Fuel Depot', reward: { xp: 60, blueprint: 'bp_biofuel' }, loot: { fuel_can: 2, car_battery: 1 } },
      { id: 'landmark', type: 'landmark', model: 'radioTower', name: 'Old Radio Tower', reward: { xp: 100, coins: 80, chart: 'jungle' } },
    ],
    vehicles: [{ id: 'jeep', type: 'jeep', at: 'spawn' }, { id: 'sedan', type: 'sedan', at: 'camp' }, { id: 'boat', type: 'boat', at: 'dock' }],
  },
  jungle: {
    survival: { hunger: 0.9, thirst: 0.85, note: 'Humid and green — food and water are easier to find.' },
    resource: { type: 'herb', count: 16 },
    npcs: ['tala', 'koa', 'mira'],
    locations: [
      { id: 'dock', type: 'dock', name: 'Mangrove Pier', reward: { xp: 20 } },
      { id: 'camp', type: 'camp', name: 'Overgrown Research Camp', reward: { xp: 80, blueprint: 'bp_engine' }, loot: { engine_part: 1, nails: 6 } },
      { id: 'cave', type: 'cave', name: 'Waterfall Cave', reward: { xp: 70, coins: 60, reveal: 'secret' }, loot: { car_battery: 1, gold: 1 } },
      { id: 'grove', type: 'grove', name: "Herbalist's Hollow", reward: { xp: 60, npc: 'tala', items: { wild_herbs: 4 } } },
      { id: 'beach', type: 'beach', name: 'Mangrove Shore', reward: { xp: 30, items: { coconut: 2 } } },
      { id: 'secret', type: 'secret', name: 'Hidden Jaguar Shrine', reward: { coins: 150, xp: 90, items: { gold: 3 } }, loot: { tire: 2 } },
      { id: 'supply', type: 'supply', name: 'Jungle Supply Outpost', reward: { xp: 60 }, loot: { fuel_can: 2, tire: 1 } },
      { id: 'landmark', type: 'landmark', model: 'lighthouse', name: 'Jungle Lighthouse', reward: { xp: 120, coins: 100, chart: 'mountain' } },
    ],
    vehicles: [{ id: 'buggy', type: 'buggy', at: 'supply' }, { id: 'boat', type: 'boat', at: 'dock' }],
  },
  mountain: {
    survival: { hunger: 1.2, thirst: 1, note: 'Cold winds — you get hungry faster.' },
    resource: { type: 'ore', count: 14 },
    npcs: ['bjorn', 'rusty', 'ada'],
    locations: [
      { id: 'dock', type: 'dock', name: 'Stone Jetty', reward: { xp: 20 } },
      { id: 'camp', type: 'camp', name: "Climbers' Camp", reward: { xp: 70, coins: 50 }, loot: { rope: 4, car_battery: 1 } },
      { id: 'cave', type: 'cave', name: 'Iron Mine Entrance', reward: { xp: 90, npc: 'bjorn', reveal: 'secret' }, loot: { key_truck: 1, iron_ore: 6 } },
      { id: 'grove', type: 'grove', name: 'Pine Hollow', reward: { xp: 50, items: { iron_ore: 4 } } },
      { id: 'beach', type: 'beach', name: 'Pebble Beach', reward: { xp: 30, items: { flint: 2 } } },
      { id: 'secret', type: 'secret', name: 'Frozen Waterfall', reward: { coins: 160, xp: 100 }, loot: { engine_part: 2 } },
      { id: 'supply', type: 'supply', name: 'Logging Depot', reward: { xp: 60 }, loot: { fuel_can: 3, tire: 2 } },
      { id: 'landmark', type: 'landmark', model: 'radioTower', name: 'Summit Radio Mast', reward: { xp: 140, coins: 120, chart: 'forgotten' } },
    ],
    vehicles: [{ id: 'truck', type: 'truck', at: 'supply' }, { id: 'boat', type: 'boat', at: 'dock' }],
  },
  forgotten: {
    survival: { hunger: 1.1, thirst: 1.1, note: 'Ancient and eerie — supplies are scarce.' },
    resource: { type: 'relic', count: 10 },
    npcs: ['echo', 'jonas', 'tom'],
    locations: [
      { id: 'dock', type: 'dock', name: 'Sunken Quay', reward: { xp: 20 } },
      { id: 'camp', type: 'camp', name: "Archaeologists' Camp", reward: { xp: 80, npc: 'echo' }, loot: { ancient_relic: 1, bandage: 2 } },
      { id: 'cave', type: 'cave', name: 'Catacomb Entrance', reward: { xp: 90, coins: 80, reveal: 'secret' }, loot: { gold: 3, engine_part: 1 } },
      { id: 'grove', type: 'grove', name: 'Whispering Grove', reward: { xp: 50, items: { berries: 6 } } },
      { id: 'beach', type: 'beach', name: 'Bone-white Beach', reward: { xp: 30, items: { shell: 5 } } },
      { id: 'secret', type: 'secret', name: 'Vault of Echoes', reward: { coins: 250, xp: 150, items: { ancient_relic: 2 } }, loot: { gold: 4 } },
      { id: 'supply', type: 'supply', name: 'Expedition Cache', reward: { xp: 60 }, loot: { fuel_can: 2, car_battery: 1 } },
      { id: 'landmark', type: 'landmark', model: 'lighthouse', name: 'Sunken Lighthouse', reward: { xp: 160, coins: 140, chart: 'snow' } },
    ],
    vehicles: [{ id: 'jeep', type: 'jeep', at: 'camp' }, { id: 'boat', type: 'boat', at: 'dock' }],
  },
  snow: {
    survival: { hunger: 1.5, thirst: 0.8, note: 'Freezing — hunger drains fast. Stay near fires.' },
    resource: { type: 'ice', count: 14 },
    npcs: ['nanuq', 'lena', 'rusty'],
    locations: [
      { id: 'dock', type: 'dock', name: 'Ice-crusted Pier', reward: { xp: 20 } },
      { id: 'camp', type: 'camp', name: 'Whalers\' Camp', reward: { xp: 80, coins: 60 }, loot: { fuel_can: 2, crab_cooked: 2 } },
      { id: 'cave', type: 'cave', name: 'Glacier Cave', reward: { xp: 100, reveal: 'secret' }, loot: { engine_part: 1, tire: 2 } },
      { id: 'grove', type: 'grove', name: 'Snow-pine Hollow', reward: { xp: 60, npc: 'nanuq', items: { ice_chunk: 3 } } },
      { id: 'beach', type: 'beach', name: 'Iceberg Bay', reward: { xp: 30, items: { ice_chunk: 4 } } },
      { id: 'secret', type: 'secret', name: 'Aurora Ledge', reward: { coins: 280, xp: 160 }, loot: { car_battery: 1, gold: 3 } },
      { id: 'supply', type: 'supply', name: 'Polar Station', reward: { xp: 70 }, loot: { fuel_can: 3, metal_plate: 3 } },
      { id: 'landmark', type: 'landmark', model: 'radioTower', name: 'Polar Beacon', reward: { xp: 180, coins: 160, chart: 'danger' } },
    ],
    vehicles: [{ id: 'buggy', type: 'buggy', at: 'supply' }, { id: 'boat', type: 'boat', at: 'dock' }],
  },
  danger: {
    survival: { hunger: 1.3, thirst: 1.4, note: 'Volcanic ash — thirst and hunger both drain fast.' },
    resource: { type: 'sulfur', count: 14 },
    npcs: ['vex', 'koa', 'jonas'],
    locations: [
      { id: 'dock', type: 'dock', name: 'Ash-black Wharf', reward: { xp: 20 } },
      { id: 'camp', type: 'camp', name: 'Burnt Outpost', reward: { xp: 100, npc: 'vex' }, loot: { sulfur: 4, fuel_can: 1 } },
      { id: 'cave', type: 'cave', name: 'Lava Tube', reward: { xp: 120, coins: 100, reveal: 'secret' }, loot: { engine_part: 2, gold: 2 } },
      { id: 'grove', type: 'grove', name: 'Sulfur Springs', reward: { xp: 60, items: { sulfur: 5 } } },
      { id: 'beach', type: 'beach', name: 'Obsidian Shore', reward: { xp: 40, items: { scrap: 6 } } },
      { id: 'secret', type: 'secret', name: 'Caldera Vault', reward: { coins: 400, xp: 250, items: { gold: 6 } }, loot: { ancient_relic: 2 } },
      { id: 'supply', type: 'supply', name: 'Abandoned Mining Camp', reward: { xp: 80 }, loot: { fuel_can: 3, car_battery: 1 } },
      { id: 'landmark', type: 'landmark', model: 'lighthouse', name: 'Volcano Watchtower', reward: { xp: 250, coins: 300, items: { gold: 5 } } },
    ],
    vehicles: [{ id: 'truck', type: 'truck', at: 'supply' }, { id: 'boat', type: 'boat', at: 'dock' }],
  },
};

/* island resource node types (spawned at the hidden resource area and scattered) */
const ISLAND_RES = {
  herb: { item: 'wild_herbs', model: 'herbPatch', name: 'Wild Herbs', verb: 'Harvest' },
  ore: { item: 'iron_ore', model: 'oreRock', name: 'Iron Ore Vein', verb: 'Mine' },
  relic: { item: 'ancient_relic', model: 'relicShrine', name: 'Relic Shrine', verb: 'Take' },
  ice: { item: 'ice_chunk', model: 'iceBlock', name: 'Ice Block', verb: 'Chip' },
  sulfur: { item: 'sulfur', model: 'sulfurVent', name: 'Sulfur Vent', verb: 'Collect' },
};

/* travel by boat: fuel (litres) and hours at sea, per destination */
const TRAVEL = {
  desert: { fuel: 12, hours: 2 }, jungle: { fuel: 15, hours: 3 }, mountain: { fuel: 18, hours: 3 },
  forgotten: { fuel: 22, hours: 4 }, snow: { fuel: 26, hours: 4 }, danger: { fuel: 30, hours: 5 },
};

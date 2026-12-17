/* =========================================================
   Part 22 data: advanced vehicles, boats, fuel, damage,
   storage weight, customization, garages and NPC transport.
   Loaded by the client and the server (rules shared by both).
   It extends the Part 5 catalogue (VEHICLE_TYPES /
   VEHICLE_START in islanddata.js) — nothing is replaced.
   ========================================================= */

/* ---- new vehicle types (same fields as Part 5, plus the Part 22 fields below) ---- */
Object.assign(VEHICLE_TYPES, {
  pickup: { name: 'Pickup Truck', kind: 'land', model: 'vPickup', paint: 0x3d6e8c, wheels: [[-0.9, 1.45], [0.9, 1.45], [-0.9, -1.35], [0.9, -1.35]], wheelR: 0.45,
    maxSpeed: 19, accel: 6.5, reverse: 5, turn: 0.55, wheelBase: 2.8, fuelCap: 55, burn: 0.12, storage: 20, seat: [-0.4, 0.95, 0.35], cam: 8.5, radius: 1.25, len: 2.2, engineParts: 1 },
  utv: { name: 'Utility Vehicle', kind: 'land', model: 'vUtv', paint: 0x5a7330, wheels: [[-0.75, 1.0], [0.75, 1.0], [-0.75, -1.0], [0.75, -1.0]], wheelR: 0.4,
    maxSpeed: 15, accel: 7, reverse: 5, turn: 0.7, wheelBase: 2.0, fuelCap: 30, burn: 0.08, storage: 14, seat: [-0.32, 0.72, 0.15], cam: 7, radius: 1.0, len: 1.5, engineParts: 1 },
  motorbike: { name: 'Dirt Motorcycle', kind: 'land', model: 'vMotorbike', paint: 0xc0392b, wheels: [[0, 0.72], [0, -0.68]], wheelR: 0.36, wheelW: 0.14,
    maxSpeed: 23, accel: 10, reverse: 2, turn: 0.62, wheelBase: 1.4, fuelCap: 14, burn: 0.06, storage: 3, seat: [0, 0.66, -0.12], cam: 5.5, radius: 0.55, len: 0.95, engineParts: 1 },
  bicycle: { name: 'Bicycle', kind: 'land', model: 'vBicycle', paint: 0x2c7fb8, wheels: [[0, 0.56], [0, -0.52]], wheelR: 0.34, wheelW: 0.06,
    maxSpeed: 8.5, accel: 3.2, reverse: 1.2, turn: 0.7, wheelBase: 1.08, fuelCap: 0, burn: 0, storage: 2, seat: [0, 0.58, -0.18], cam: 5, radius: 0.45, len: 0.7, engineParts: 0 },
  canoe: { name: 'Wooden Canoe', kind: 'boat', model: 'vCanoe', paint: 0x8a5a32, wheels: [],
    maxSpeed: 4.8, accel: 1.8, reverse: 1.5, turn: 0.9, wheelBase: 2.4, fuelCap: 0, burn: 0, storage: 4, seat: [0, -0.1, -0.7], cam: 6, radius: 0.7, len: 1.8, engineParts: 0 },
  fishboat: { name: 'Fishing Boat', kind: 'boat', model: 'vFishBoat', paint: 0x2f5f7f, wheels: [],
    maxSpeed: 11.5, accel: 3.2, reverse: 2.5, turn: 0.55, wheelBase: 4, fuelCap: 90, burn: 0.14, storage: 30, seat: [0, 0.45, -0.75], cam: 11, radius: 1.6, len: 3.2, engineParts: 2 },
});
Object.assign(VEHICLE_START, {
  pickup: { body: 40, engine: 60, battery: 15, wheels: 3, fuel: 8, locked: false },
  utv: { body: 55, engine: 0, battery: null, wheels: 4, fuel: 0, locked: false },
  motorbike: { body: 45, engine: 50, battery: null, wheels: 2, fuel: 2, locked: false },
  fishboat: { body: 30, engine: 0, battery: null, wheels: 0, fuel: 0, locked: false },
  // crafted vehicles start new
  bicycle: { body: 100, engine: 100, battery: 100, wheels: 2, fuel: 0, locked: false },
  canoe: { body: 100, engine: 100, battery: 100, wheels: 0, fuel: 0, locked: false },
});

/* ---- Part 22 fields for every type:
   cls      what the vehicle is for (shown in menus)
   power    'fuel' (engine + battery + fuel) | 'pedal' (stamina, bicycle) | 'paddle' (stamina, canoe)
   seats    passenger seats [x, y, z] (the driver uses `seat`)
   maxLoad  storage weight limit (kg); a full load also slows the vehicle a little
   offroad  0 … 1: how well it keeps speed on sand, snow, rough and steep ground
   susp     suspension spring stiffness / damping (body bounce on bumps and landings)
   lean     two-wheelers lean into turns
   travel   boats that can cross to other islands
   craft    deployed from an inventory item (owned by whoever deploys it, can be packed back up)
   roofY / front   where cosmetic decorations attach */
const VEH_EXTRA = {
  jeep: { cls: 'Off-road vehicle', power: 'fuel', seats: [[0.35, 0.95, -0.3]], maxLoad: 220, offroad: 0.85, susp: [42, 6], roofY: 1.78, front: 1.85 },
  sedan: { cls: 'Small car', power: 'fuel', seats: [[0.4, 0.55, -0.1], [-0.4, 0.55, -1.0], [0.4, 0.55, -1.0]], maxLoad: 160, offroad: 0.35, susp: [70, 10], roofY: 1.43, front: 2.15 },
  buggy: { cls: 'Off-road buggy', power: 'fuel', seats: [], maxLoad: 90, offroad: 1, susp: [36, 5], roofY: 2.05, front: 1.5 },
  truck: { cls: 'Utility truck — the biggest load', power: 'fuel', seats: [[0.5, 0.85, 1.8]], maxLoad: 900, offroad: 0.6, susp: [85, 13], roofY: 2.6, front: 3.5 },
  boat: { cls: 'Motor boat — island crossings', power: 'fuel', seats: [[0, 0.2, 0.2], [0, 0.2, 1.2]], maxLoad: 320, travel: true },
  pickup: { cls: 'Pickup truck — hauls resources', power: 'fuel', seats: [[0.4, 0.95, 0.35]], maxLoad: 450, offroad: 0.65, susp: [60, 9], roofY: 1.82, front: 2.45 },
  utv: { cls: 'Utility vehicle — tough and nimble', power: 'fuel', seats: [[0.32, 0.72, 0.15]], maxLoad: 260, offroad: 0.95, susp: [40, 6], roofY: 1.95, front: 1.6 },
  motorbike: { cls: 'Motorcycle — fastest on land', power: 'fuel', seats: [[0, 0.74, -0.55]], maxLoad: 40, offroad: 0.85, susp: [48, 6], lean: true, roofY: 1.05, front: 1.0 },
  bicycle: { cls: 'Bicycle — no fuel, uses stamina', power: 'pedal', seats: [], maxLoad: 15, offroad: 0.45, susp: [55, 8], lean: true, craft: 'bicycle', roofY: 0.95, front: 0.8 },
  canoe: { cls: 'Canoe — paddle along the coast', power: 'paddle', seats: [[0, -0.1, 0.65]], maxLoad: 70, craft: 'canoe' },
  fishboat: { cls: 'Fishing boat — big hold, island crossings', power: 'fuel', seats: [[-0.6, 0.35, 0.6], [0.6, 0.35, 0.6], [0, 0.35, 1.6]], maxLoad: 600, travel: true },
};
for (const id in VEHICLE_TYPES) Object.assign(VEHICLE_TYPES[id], { power: 'fuel', seats: [], maxLoad: 200, offroad: 0.6, susp: [60, 9], roofY: 1.6, front: 1.8 }, VEH_EXTRA[id] || {});

/* ---- tuning shared by client and server ---- */
const VEH_RULES = {
  lowFuel: [0.2, 0.1],          // warnings at 20 % and 10 % of the tank
  idleBurn: 0.12,               // share of the burn rate used while the engine idles
  engineWear: 0.012,            // engine % lost per second at full throttle
  wheelWear: 0.0025,            // tire % lost per metre driven (more off-road, more when braking hard)
  flatAt: 0,                    // a tire at 0 % is flat: pulls to one side and caps speed
  flatSpeed: 0.55,
  stallBelow: 25,               // engines under 25 % can stall when you accelerate
  landingHurt: 6.5,             // vertical speed (m/s) above which a landing damages tires and body
  repairSecs: 1.6,              // repair animation time (halved in a garage)
  garageRange: 6.5,             // a vehicle within this distance of a garage's centre is "inside"
  drumRange: 8,                 // refuel from a fuel drum within 8 m
  drumCap: 200,
  canLiters: 20,
  maxCrafted: 3,                // deployed bicycles / canoes per player per world
  pedalStamina: 3.2,            // stamina per second while pedalling / paddling hard
  passengerRange: 4,
  netDist: 140,                 // other players' vehicles further than this update less often
  repairStep: { body: 25, service: 35 },
};

/* ---- cosmetic paint colours (paid with a Paint Can, never with real money) ---- */
const VEH_PAINTS = [
  { id: 'red', name: 'Signal Red', c: 0xb8322a }, { id: 'orange', name: 'Sunset Orange', c: 0xd9782a }, { id: 'yellow', name: 'Sand Yellow', c: 0xd8b84a },
  { id: 'green', name: 'Jungle Green', c: 0x3f7a3a }, { id: 'olive', name: 'Army Olive', c: 0x5b6b3a }, { id: 'teal', name: 'Lagoon Teal', c: 0x23898a },
  { id: 'blue', name: 'Ocean Blue', c: 0x2c64a8 }, { id: 'navy', name: 'Night Navy', c: 0x23324f }, { id: 'white', name: 'Salt White', c: 0xe6e2d6 },
  { id: 'grey', name: 'Rock Grey', c: 0x7d7f80 }, { id: 'black', name: 'Lava Black', c: 0x262426 }, { id: 'pink', name: 'Coral Pink', c: 0xd8788a },
];
const VEH_PAINT_BY_ID = Object.fromEntries(VEH_PAINTS.map((p) => [p.id, p]));

/* ---- cosmetic decorations: appearance only, no stats (kinds: land / boat / two = two-wheelers) ---- */
const VEH_DECOR = [
  { id: 'roof_rack', name: 'Roof Rack', icon: '🧳', model: 'decRoofRack', at: 'roof', kinds: ['land'], cost: { wood: 4, rope: 2 }, desc: 'Bamboo rack with a rolled tarp.' },
  { id: 'bull_bar', name: 'Bull Bar', icon: '🛡', model: 'decBullBar', at: 'front', kinds: ['land'], cost: { scrap: 4, nails: 2 }, desc: 'Welded scrap bar on the front.' },
  { id: 'light_bar', name: 'Spot Lights', icon: '💡', model: 'decLightBar', at: 'roof', kinds: ['land', 'boat'], cost: { scrap: 3, bottle_empty: 2 }, desc: 'A row of salvaged lamps (decorative).' },
  { id: 'flag', name: 'Island Flag', icon: '🚩', model: 'decFlag', at: 'flag', kinds: ['land', 'boat', 'two'], cost: { branch: 1, fiber: 4 }, desc: 'A woven flag on a pole.' },
  { id: 'stripes', name: 'Racing Stripes', icon: '〰', model: 'decStripes', at: 'body', kinds: ['land'], cost: { paint_can: 1 }, desc: 'Two painted stripes over the body.' },
  { id: 'shells', name: 'Shell Garland', icon: '🐚', model: 'decShells', at: 'body', kinds: ['land', 'boat', 'two'], cost: { shell: 6, fiber: 2 }, desc: 'Strung sea shells.' },
  { id: 'seat_covers', name: 'Woven Seat Covers', icon: '🪑', model: 'decSeats', at: 'seat', kinds: ['land', 'boat', 'two'], interior: true, cost: { fiber: 8 }, desc: 'Interior: patterned covers on the seats.' },
  { id: 'dash_charm', name: 'Dashboard Charm', icon: '🧿', model: 'decCharm', at: 'dash', kinds: ['land', 'boat'], interior: true, cost: { shell: 2, rope: 1 }, desc: 'Interior: a little charm that swings as you drive.' },
];
const VEH_DECOR_BY_ID = Object.fromEntries(VEH_DECOR.map((d) => [d.id, d]));
function vehDecorKind(T) { return T.kind === 'boat' ? 'boat' : T.lean ? 'two' : 'land'; }

/* ---- NPC transport: NPCs that drive their own vehicle on a fixed route (not ownable, not synced) ----
   from / to: 'camp' = the survivors' camp, otherwise an exploration location id.
   Departures are in-game hours; the trip waits `park` hours at the far end, then returns. */
const TRANSPORT_ROUTES = {
  desert: [{ id: 'supply_run', npc: 'rosa', type: 'utv', paint: 0x8a6a2a, from: 'camp', to: 'supply', depart: [9, 14], park: 1.2, speed: 7, label: 'Fuel depot supply run' }],
  jungle: [{ id: 'supply_run', npc: 'koa', type: 'utv', paint: 0x8a6a2a, from: 'camp', to: 'supply', depart: [10, 15], park: 1, speed: 6, label: 'Jungle outpost supply run' }],
  mountain: [{ id: 'logging', npc: 'rusty', type: 'pickup', paint: 0x6a4a2a, from: 'camp', to: 'supply', depart: [9, 13], park: 1.5, speed: 6, label: 'Logging depot run' }],
  forgotten: [{ id: 'dig_run', npc: 'jonas', type: 'utv', paint: 0x8a6a2a, from: 'camp', to: 'supply', depart: [10, 15], park: 1, speed: 6, label: 'Expedition cache run' }],
  snow: [{ id: 'station_run', npc: 'rusty', type: 'utv', paint: 0x8a6a2a, from: 'camp', to: 'supply', depart: [11], park: 2, speed: 5, label: 'Polar station run' }],
  danger: [{ id: 'mine_run', npc: 'koa', type: 'pickup', paint: 0x5a3a2a, from: 'camp', to: 'supply', depart: [10], park: 2, speed: 6, label: 'Mining camp run' }],
};

/* ---- Part 22 vehicles found on the islands (added to the Part 5 lists) ---- */
{
  const add = { desert: [{ id: 'pickup', type: 'pickup', at: 'supply' }, { id: 'motorbike', type: 'motorbike', at: 'beach' }],
    jungle: [{ id: 'motorbike', type: 'motorbike', at: 'camp' }, { id: 'fishboat', type: 'fishboat', at: 'dock' }],
    mountain: [{ id: 'utv', type: 'utv', at: 'camp' }], forgotten: [{ id: 'pickup', type: 'pickup', at: 'grove' }],
    snow: [{ id: 'utv', type: 'utv', at: 'camp' }], danger: [{ id: 'motorbike', type: 'motorbike', at: 'beach' }, { id: 'fishboat', type: 'fishboat', at: 'dock' }] };
  for (const k in add) if (ISLAND_CONTENT[k]) for (const d of add[k]) if (!ISLAND_CONTENT[k].vehicles.some((x) => x.id === d.id)) ISLAND_CONTENT[k].vehicles.push(d);
}

/* vehicle ids: <island>_<type> for vehicles found on an island, <island>_<type>_<tag> for deployed (crafted) ones */
const VEH_ID_RE = /^([a-z]+)_([a-z]+)(?:_([a-z0-9]{4,10}))?$/;
function vehTypeOf(id) { const m = VEH_ID_RE.exec(String(id || '')); return m && VEHICLE_TYPES[m[2]] ? m[2] : null; }

/* storage weight of a slot list ([id, qty, dur] or {id, qty}) */
function vehLoadKg(slots) {
  let w = 0;
  for (const s of slots || []) {
    if (!s) continue;
    const id = Array.isArray(s) ? s[0] : s.id, q = Array.isArray(s) ? s[1] : s.qty;
    if (ITEMS[id]) w += (ITEMS[id].weight || 0) * q;
  }
  return Math.round(w * 10) / 10;
}

/* Part 22 character poses while riding (synced to other players) */
const VEH_ANIMS = ['drive', 'ride', 'pedal', 'paddle', 'passenger', 'fix', 'getIn'];
if (typeof SYNC_ANIMS !== 'undefined') for (const a of VEH_ANIMS) if (!SYNC_ANIMS.includes(a)) SYNC_ANIMS.push(a);

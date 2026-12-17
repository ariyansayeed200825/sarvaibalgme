/* =========================================================
   Part 18 data: clan territory, zones, territory events and
   clan wars. Loaded by the client AND by the server sandbox
   (server/server.js), so every rule here is the same on both
   sides. The server is the only authority on ownership.

   Zones: every public island (ISLANDS) is split into 7 zones —
   a central zone plus 6 outer sectors of 60°. Zone shapes are
   pure geometry, so the server can check where a player stands
   from the speed-validated positions it already receives.
   A clan's HOME ISLAND is its clan-base world (Part 11): it is
   private to the clan and can never be contested.
   ========================================================= */

const TERRITORY = {
  coreR: 52,            // central zone radius (m)
  outerR: 215,          // outer edge of the sector zones
  sectors: 6,
  captureR: 9,          // capture point radius (m)
  // zone kinds — every island has exactly one zone of each kind
  kinds: {
    mountain: { icon: '⛰', label: 'Mountain', color: '#9aa3ad', res: { stone: 6, flint: 3 } },
    beach: { icon: '🏖', label: 'Beach', color: '#e6c66a', res: { coconut: 4, shell: 4, fiber: 4 } },
    forest: { icon: '🌲', label: 'Forest', color: '#5fae5a', res: { wood: 8, branch: 4, fiber: 3 } },
    resource: { icon: '💎', label: 'Resource-rich area', color: '#46c3d6', res: null }, // island resource below
    ruins: { icon: '🏚', label: 'Abandoned buildings', color: '#b08a6a', res: { scrap: 5, nails: 4, metal_plate: 1 } },
    market: { icon: '🏪', label: 'Market & settlement', color: '#d68a46', res: { rope: 3, planks: 4 } },
    mission: { icon: '⭐', label: 'Special mission site', color: '#c38ad6', res: { gold: 1, scrap: 3 } },
  },
  sectorOrder: ['beach', 'forest', 'resource', 'ruins', 'market', 'mission'],
  islandResource: { desert: { scrap: 5, gold: 1 }, jungle: { wild_herbs: 5, berries: 4 }, mountain: { iron_ore: 5, flint: 2 }, forgotten: { ancient_relic: 1, gold: 1, stone: 4 }, snow: { ice_chunk: 5, stone: 3 }, danger: { sulfur: 4, scrap: 3 } },
  names: {
    desert: { mountain: 'Sandstone Heights', beach: 'Sunbleached Shore', forest: 'Palm Thicket', resource: 'Scrap Dunes', ruins: 'Buried Ruins', market: 'Driftwood Bazaar', mission: 'Old Signal Site' },
    jungle: { mountain: 'Canopy Ridge', beach: 'Mangrove Coast', forest: 'Deep Canopy', resource: 'Herb Gardens', ruins: 'Vine-choked Station', market: 'River Trading Post', mission: 'Jaguar Trail' },
    mountain: { mountain: 'Summit Plateau', beach: 'Pebble Strand', forest: 'Pinewood Slopes', resource: 'Iron Seams', ruins: 'Collapsed Mine Camp', market: "Climbers' Exchange", mission: 'Avalanche Pass' },
    forgotten: { mountain: 'Temple Mount', beach: 'Bone-white Sands', forest: 'Whispering Woods', resource: 'Relic Fields', ruins: 'Sunken Quarter', market: 'Pilgrim Market', mission: 'Vault Approach' },
    snow: { mountain: 'Glacier Crown', beach: 'Iceberg Shelf', forest: 'Snow-pine Woods', resource: 'Ice Quarry', ruins: 'Frozen Outpost', market: "Whalers' Market", mission: 'Aurora Field' },
    danger: { mountain: 'Caldera Rim', beach: 'Black Sand Beach', forest: 'Ashwood', resource: 'Sulfur Vents', ruins: 'Burnt Settlement', market: 'Smugglers\' Den', mission: 'Lava Flow Crossing' },
  },
  maxZones: (clanLevel) => Math.min(7, 2 + Math.floor((clanLevel || 1) / 2)), // expansion slots grow with clan level
  // territory control mission (neutral zone → owned): every objective is checked on the server
  claim: {
    supplies: { mountain: { stone: 20, wood: 10 }, beach: { wood: 20, fiber: 10 }, forest: { wood: 15, rope: 2 }, resource: { stone: 15, rope: 3 }, ruins: { planks: 8, nails: 6 }, market: { planks: 10, rope: 4 }, mission: { planks: 10, rope: 4, scrap: 6 } },
    holdSecs: 60,          // seconds the clan must hold the capture point with no AI defender on it
    timeLimitSecs: 600,    // the mission fails after this
    warmupSecs: 45,        // time for members to join before the mission starts
    aiDefenders: [2, 2, 3, 3, 4, 5], // AI defenders by island difficulty (1..6)
    cooldownMins: 20,      // a failed claim on a zone can be retried after this
  },
  // clan wars
  war: {
    minClanLevel: 1,
    levelGap: 4,           // fair matchmaking: clan levels may differ by at most this
    inviteMins: 60,        // a war invitation expires after this
    warmupSecs: 90,
    durationSecs: 600,
    scoreToWin: 300,       // 1 point per second holding the point alone, +ko per knockout
    ko: 5,
    maxPlayers: 20,        // players per war match (both clans, real players + AI)
    aiFillMax: 6,          // AI participants added to the smaller side, at most
    shieldHours: 12,       // a zone that was just fought over cannot be attacked again for this long
    cooldownMins: 60,      // an attacker must wait this long between war declarations
    respawnSecs: 10,       // a knocked-out participant is back after this
  },
  // Part 17 integration: AI raids on owned zones
  defend: { warnSecs: 60, durationSecs: 420, raiders: [2, 3, 3, 4, 4, 5], holdSecs: 45, everyHours: 20, weakHours: 24, firstAfterHours: 6 },
  ai: { speed: 3.2, hp: 60, dmg: 7, reach: 2.2, hitEvery: 1.6, aggro: 14, leash: 26, playerHitReach: 3.5, maxPlayerDmg: 40 },
  // facilities a leader can build in an owned zone (costs come out of clan storage)
  facilities: {
    collect: { icon: '⛏', name: 'Resource collection area', cost: { wood: 20, stone: 15, rope: 2 }, desc: 'Gathers this zone\'s resources into clan storage every production cycle.' },
    storage: { icon: '📦', name: 'Storage facility', cost: { planks: 15, nails: 8 }, desc: '+6 clan storage slots (clan-wide, up to +12).' },
    crafting: { icon: '🔨', name: 'Crafting station', cost: { planks: 12, stone: 10, nails: 6 }, desc: 'Members craft 15 % faster (clan-wide, does not stack).' },
    farming: { icon: '🌾', name: 'Farming area', cost: { wood: 15, fiber: 10 }, desc: 'Grows wheat, carrots and potatoes into clan storage every production cycle.' },
    repair: { icon: '🔧', name: 'Repair station', cost: { scrap: 10, nails: 6, planks: 6 }, desc: 'Makes 1 repair kit for clan storage every second production cycle.' },
    explore: { icon: '🔭', name: 'Exploration point', cost: { wood: 10, rope: 2 }, desc: 'Reveals this zone\'s exploration locations on members\' maps.' },
  },
  maxFacilities: 2,        // per zone
  farmYield: { wheat: 3, carrot: 2, potato: 2 },
  prod: { everyMins: 60, perDay: 8 }, // production cycles: every hour, at most 8 per zone per day
  rewards: {
    minSecs: 30,             // participation needed for a reward (seconds inside the active event)
    claimWin: { xp: 300, coins: 100, rep: 20 }, claimTry: { xp: 80, coins: 0, rep: 0 },
    warWin: { xp: 400, coins: 150, rep: 40 }, warLose: { xp: 120, coins: 0, rep: 5 }, warDraw: { xp: 200, coins: 50, rep: 15 },
    defendWin: { xp: 250, coins: 100, rep: 20 }, defendLose: { xp: 60, coins: 0, rep: 0 },
    resources: 0.5,          // a won zone event adds half of one production cycle of its resources to clan storage (once)
  },
  badges: {
    tb_pioneer: { icon: '🚩', name: 'Pioneer', desc: 'Helped your clan claim a territory.' },
    tb_warbanner: { icon: '⚔', name: 'War Banner', desc: 'Won a clan war.' },
    tb_warden: { icon: '🛡', name: 'Warden', desc: 'Defended a territory from an AI raid.' },
    tb_archipelago: { icon: '🏝', name: 'Archipelago', desc: 'Your clan held zones on 3 different islands.' },
  },
  // badge → cosmetic unlocked with it (granted by the server, see cosmeticdata.js)
  badgeCos: { tb_warbanner: 'back_warbanner', tb_warden: 'hat_warden', tb_pioneer: 'shirt_pioneer' },
};

/* ---------------------------------------------------------------
   Geometry. The island shape mirrors Terrain.heightFn (IslandManager)
   exactly — the p18a test checks they agree — so the server can find
   capture points on dry land without the client's terrain mesh.
   --------------------------------------------------------------- */
const Territory = (() => {
  const isl = (id) => ISLANDS.find((i) => i.id === id);
  const height = (def, x, z) => {
    const sx = def.seed * 17.31, sz = def.seed * 9.71, hm = def.height || 1;
    const a = Math.atan2(z, x);
    const coast = Noise.fbm(Math.cos(a) * 1.3 + sx, Math.sin(a) * 1.3 + sz, 3);
    const R = 128 + coast * 70;
    const t = Math.hypot(x, z) / R;
    const shape = MathU.smooth(MathU.clamp((1.1 - t) / 0.35, 0, 1));
    const hills = Noise.fbm(x * 0.011 + sx, z * 0.011 + sz, 4);
    const dunes = Math.sin(x * 0.05 + Noise.perlin(x * 0.02, z * 0.02) * 3) * 0.6;
    const inner = MathU.smooth(MathU.clamp((0.85 - t) / 0.5, 0, 1));
    let land = 1.0 + dunes * 0.8 * inner + Math.max(0, hills + 0.15) * 26 * hm * inner;
    const ridge = 1 - Math.abs(Noise.perlin(x * 0.02 + sz, z * 0.02 + sx));
    land += Math.pow(ridge, 4) * 6 * hm * inner;
    return MathU.lerp(-16, land, shape) + (1 - shape) * Noise.perlin(x * 0.05, z * 0.05) * 2;
  };
  // coastline radius for a direction (where the height crosses ~0.3 m)
  const coastR = (def, a) => { let lo = 20, hi = 240; const c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (height(def, c * m, s * m) > 0.3) lo = m; else hi = m; } return lo; };
  const zones = [], byId = {};
  for (const I of ISLANDS) {
    const rot = I.seed % 6;
    const add = (z) => { zones.push(z); byId[z.id] = z; };
    add({ id: `${I.id}:mountain`, island: I.id, kind: 'mountain', name: TERRITORY.names[I.id].mountain, core: true, a0: 0, a1: Math.PI * 2, r0: 0, r1: TERRITORY.coreR });
    for (let k = 0; k < TERRITORY.sectors; k++) {
      const kind = TERRITORY.sectorOrder[(k + rot) % 6];
      const a0 = -Math.PI + (k * Math.PI * 2) / TERRITORY.sectors;
      add({ id: `${I.id}:${kind}`, island: I.id, kind, name: TERRITORY.names[I.id][kind], core: false, a0, a1: a0 + (Math.PI * 2) / TERRITORY.sectors, r0: TERRITORY.coreR, r1: TERRITORY.outerR });
    }
  }
  const angIn = (a, a0, a1) => { let d = a - a0; while (d < 0) d += Math.PI * 2; while (d >= Math.PI * 2) d -= Math.PI * 2; return d < a1 - a0; };
  const zoneAt = (island, x, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    for (const Z of zones) if (Z.island === island && r >= Z.r0 && r < Z.r1 && (Z.core || angIn(a, Z.a0, Z.a1))) return Z;
    return null;
  };
  // capture point: flat, dry, deterministic spot inside the zone
  const cache = {};
  const slope = (def, x, z) => { const e = 1.2; return Math.hypot(height(def, x + e, z) - height(def, x - e, z), height(def, x, z + e) - height(def, x, z - e)) / (2 * e); };
  const point = (zid) => {
    if (cache[zid]) return cache[zid];
    const Z = byId[zid], def = isl(Z.island), rng = MathU.rng(def.seed * 131 + zid.length * 17 + Z.kind.charCodeAt(0));
    let best = null;
    const crs = Z.core ? null : [0.25, 0.4, 0.55, 0.7].map((f) => coastR(def, Z.a0 + f * (Z.a1 - Z.a0)));
    for (let k = 0; k < 220; k++) {
      let x, zz;
      if (Z.core) { const a = rng() * Math.PI * 2, r = 6 + rng() * (Z.r1 - 14); x = Math.cos(a) * r; zz = Math.sin(a) * r; }
      else { const f = 0.2 + rng() * 0.6, a = Z.a0 + f * (Z.a1 - Z.a0), cr = crs[Math.min(3, Math.floor((f - 0.2) / 0.15))], r = Z.r0 + 10 + rng() * Math.max(5, cr * 0.82 - Z.r0 - 10); x = Math.cos(a) * r; zz = Math.sin(a) * r; }
      const h = height(def, x, zz);
      if (h < 1.6 || h > 22) continue;
      const sl = slope(def, x, zz);
      const sc = -sl * 3 - Math.abs(h - 5) * 0.05;
      if (!best || sc > best[3]) best = [x, h, zz, sc];
    }
    if (!best) { const a = (Z.a0 + Z.a1) / 2, r = Z.core ? 0 : 80; best = [Math.cos(a) * r, height(def, Math.cos(a) * r, Math.sin(a) * r), Math.sin(a) * r]; }
    return (cache[zid] = [Math.round(best[0] * 10) / 10, Math.round(best[1] * 10) / 10, Math.round(best[2] * 10) / 10]);
  };
  // dry spots on a ring around a point (AI spawns, side entry points)
  const ring = (island, p, r, n, phase = 0) => {
    const def = isl(island), out = [];
    for (let i = 0; i < n; i++) {
      let a = phase + (i / n) * Math.PI * 2, got = null;
      for (let k = 0; k < 12 && !got; k++) { const rr = r * (1 - k * 0.06), aa = a + (k % 2 ? 1 : -1) * k * 0.12, x = p[0] + Math.cos(aa) * rr, z = p[2] + Math.sin(aa) * rr; if (height(def, x, z) > 0.8) got = [Math.round(x * 10) / 10, Math.round(z * 10) / 10]; }
      out.push(got || [p[0], p[2]]);
    }
    return out;
  };
  const outline = (island, n = 72) => { const def = isl(island); return Array.from({ length: n }, (_, i) => { const a = -Math.PI + (i / n) * Math.PI * 2; return [a, coastR(def, a)]; }); };
  const res = (zid) => { const Z = byId[zid]; return (Z.kind === 'resource' ? TERRITORY.islandResource[Z.island] : TERRITORY.kinds[Z.kind].res) || {}; };
  const difficulty = (island) => (isl(island) || { difficulty: 1 }).difficulty;
  return { zones, byId, zoneAt, point, ring, outline, height, coastR, res, difficulty, of: (island) => zones.filter((z) => z.island === island) };
})();

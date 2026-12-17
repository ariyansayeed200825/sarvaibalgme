/* =========================================================
   Parts 23 + 24 shared data: food freshness & spoilage, dish
   quality, beehives, water towers, NPC ranchers and the game
   economy (NPC market prices that react to supply and demand,
   player marketplace and clan economy rules).
   Loaded by the browser AND the server, after farmdata.js and
   NPCManager.js (NPC_SHOP / NPC_BUYS / FARM_SELL), so the same
   rules run in single player and in shared worlds.
   ========================================================= */

/* ---------------- food freshness ----------------
   hours: how long a perishable item stays edible (100 % → 0 %) when carried; anything not listed keeps.
   At 0 % it turns into Spoiled Food. Storage slows it down (piece.preserve), the cold too. */
const PERISH = {
  raw_fish: 36, raw_meat: 36, crab: 36, crab_cooked: 72, egg: 120, milk: 48, berries: 96, tomato: 120, banana: 84, watermelon: 144, cabbage: 120, carrot: 240,
  potato: 480, onion: 480, corn: 168, pumpkin: 480, coconut: 480,
  cooked_fish: 72, cooked_meat: 72, baked_potato: 96, grilled_corn: 96, grilled_veg: 72, survival_meal: 120, veg_soup: 72, berry_meal: 72, corn_meal: 72,
  boiled_eggs: 96, rice_bowl: 72, pumpkin_soup: 72, garden_salad: 48, fruit_salad: 48, bread: 120, omelette: 48, hunters_stew: 96, fried_rice: 72, pumpkin_pie: 96,
  cheese: 600, berry_jam: 720, honey_bread: 144, onion_soup: 72, banana_smoothie: 36,
};
const FOOD_QUALITY = {
  excellent: { id: 'excellent', name: 'Excellent', icon: '⭐', bonus: 1, fresh: 100 },
  good: { id: 'good', name: 'Good', icon: '🍽', bonus: 0, fresh: 92 },
  poor: { id: 'poor', name: 'Poor', icon: '😕', bonus: -1, fresh: 60 },
};
const FOOD_RULES = { stale: 35, staleHunger: 0.6, sickChance: 0.3, sickHealth: 6, islandMul: { snow: 0.55, mountain: 0.85, desert: 1.15, danger: 1.2 } };
const Food = {
  perishable(id) { return !!PERISH[id]; },
  hours(id) { return PERISH[id] || 0; },
  /* % lost per game hour in a container with this multiplier (1 = carried) */
  rate(id, mul = 1) { const h = PERISH[id]; return h ? (100 / h) * mul : 0; },
  label(fr) { return fr >= 75 ? 'Fresh' : fr >= FOOD_RULES.stale ? 'Good' : fr > 10 ? 'Stale' : 'Spoiling'; },
  /* how long until it spoils (hours) */
  left(id, fr, mul = 1) { const r = Food.rate(id, mul); return r ? fr / r : Infinity; },
  quality(job, R) {
    const fr = job.fr ?? 100;
    if (fr >= 85 && (job.heat || 'medium') === 'medium') return FOOD_QUALITY.excellent;
    if (fr >= 45) return FOOD_QUALITY.good;
    return { ...FOOD_QUALITY.poor, bonus: R.qty > 1 ? -1 : 0 };
  },
  /* age a list of slots — client stacks {id, qty, fr} or server arrays [id, qty, dur, fr] — by `hours`.
     Returns { id: qty } of what spoiled (those slots become Spoiled Food). */
  decay(slots, hours, mul = 1) {
    const spoiled = {};
    if (!(hours > 0)) return spoiled;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (!s) continue;
      const arr = Array.isArray(s), id = arr ? s[0] : s.id;
      if (!PERISH[id]) continue;
      const fr0 = arr ? (s[3] ?? 100) : (s.fr ?? 100), fr = fr0 - Food.rate(id, mul) * hours;
      if (fr > 0) { if (arr) { while (s.length < 3) s.push(null); s[3] = Math.round(fr * 10) / 10; } else s.fr = fr; continue; }
      const q = arr ? s[1] : s.qty;
      spoiled[id] = (spoiled[id] || 0) + q;
      slots[i] = arr ? ['spoiled_food', q] : { id: 'spoiled_food', qty: q };
    }
    return spoiled;
  },
  /* container multiplier: storage pieces that preserve food, the island's climate */
  mul(piece, island) { return (piece && piece.preserve ? piece.preserve : 1) * (FOOD_RULES.islandMul[island] || 1); },
};
// storage pieces that keep food better (the new Food Storeroom keeps it best)
for (const P of BUILD_PIECES) { if (P.id === 'pantry') P.preserve = 0.5; if (P.id === 'crop_crate') P.preserve = 0.7; if (P.id === 'barn') P.preserve = 0.8; }

/* ---------------- beehives and water towers (shared simulation + operations) ---------------- */
const HIVE = { cap: 3, hours: 24, range: 10, waxPer: 2 };
const TOWER = { cap: 200, range: 10, rain: 30, waterAt: 35, trough: 25 };
Object.assign(Farm, {
  /* bees work in daylight and dry weather; flower beds and flowering crops nearby speed them up */
  tickHive(st, hours, env, all) {
    const f = st.farm, ev = [];
    if (f.honey >= HIVE.cap) return ev;
    if (env.night || (env.rain || 0) > 0.3 || env.temp < 6) return ev;
    let flowers = 0;
    for (const o of all) {
      const d = Math.hypot(o.pos[0] - st.pos[0], o.pos[2] - st.pos[2]);
      if (d > HIVE.range) continue;
      if (o.type === 'flower_bed') flowers += 2;
      else if (o.farm && o.farm.kind === 'plot') flowers += o.farm.cells.filter((c) => c.crop && !c.dead && c.g >= 0.5).length * 0.25;
    }
    f.flowers = Math.round(flowers * 10) / 10;
    f.prog += (hours / HIVE.hours) * (0.6 + Math.min(1.2, flowers * 0.15)) * 2; // daylight is about half the day
    while (f.prog >= 1 && f.honey < HIVE.cap) { f.prog -= 1; f.honey++; f.wax = (f.wax || 0) + 1; ev.push({ type: 'honey' }); }
    if (f.honey >= HIVE.cap) f.prog = 0;
    return ev;
  },
  /* the tower fills with rain; it waters dry crops and tops up troughs in range — only while it has water */
  tickTower(st, hours, env, all) {
    const f = st.farm;
    f.water = Math.min(TOWER.cap, f.water + (env.rain || 0) * TOWER.rain * hours);
    for (const o of all) {
      if (!o.farm || f.water < 1 || Math.hypot(o.pos[0] - st.pos[0], o.pos[2] - st.pos[2]) > TOWER.range) continue;
      if (o.farm.kind === 'plot') for (const c of o.farm.cells) if ((c.crop || c.tilled) && c.m < TOWER.waterAt && f.water >= 1) { c.m = Math.min(100, c.m + FARM_CAN_WATER); f.water -= 1; f.used = (f.used || 0) + 1; }
      if (o.farm.kind === 'trough' && o.farm.water < TROUGH_CAP - TOWER.trough && f.water >= 1) { o.farm.water += TOWER.trough; f.water -= 1; f.used = (f.used || 0) + 1; }
    }
    return [];
  },
});
{
  const apply0 = Farm.apply;
  Farm.apply = function (st, op, a, ctx) {
    const f = st.farm, out = { give: {}, take: {}, xp: {}, stats: {} };
    if (op === 'hive_collect') {
      if (!f || f.kind !== 'hive') return { err: 'Not a beehive' };
      if (f.honey < 1) return { err: f.flowers ? 'The bees are still working — come back later' : 'No honey yet — bees need flowers or crops within 10 m' };
      out.give.honey = f.honey; const wax = Math.floor((f.wax || 0) / HIVE.waxPer); if (wax) { out.give.beeswax = wax; f.wax -= wax * HIVE.waxPer; }
      out.stats.honey = f.honey; f.honey = 0; out.xp.collect = 1;
      out.msg = '🍯 Honey collected';
      return out;
    }
    if (op === 'tower_pour') {
      if (!f || f.kind !== 'tower') return { err: 'Not a water tower' };
      const room = Math.floor((TOWER.cap - f.water) / FARM_BARREL_BOTTLE), n = Math.min(room, Math.floor(a.qty || 0));
      if (n <= 0) return { err: room <= 0 ? 'The tower is full' : 'You need clean water bottles' };
      f.water += n * FARM_BARREL_BOTTLE; out.take.bottle_clean = n; out.give.bottle_empty = n;
      return out;
    }
    if (op === 'tower_draw') {
      if (!f || f.kind !== 'tower') return { err: 'Not a water tower' };
      const n = Math.min(Math.floor(f.water), Math.floor(a.space || 0));
      if (n <= 0) return { err: f.water < 1 ? 'The tower is empty — wait for rain or pour water in' : 'Your watering can is already full' };
      f.water -= n; out.got = n;
      return out;
    }
    return apply0.call(Farm, st, op, a, ctx);
  };
}

/* ---------------- NPC ranchers (Part 19 workers, Part 23/24 job) ---------------- */
if (typeof NPC_PROFESSIONS !== 'undefined') {
  NPC_PROFESSIONS.rancher = { icon: '🐄', label: 'Rancher', anim: 'water', tool: null, work: 'ranch', cap: 14, desc: 'Fills feeders and troughs from the assigned storage, collects eggs, milk and wool into it, and cleans pens.' };
  NPC_PROFESSION_OF.rosa = 'rancher';
}

/* ---------------- shops: new goods ---------------- */
if (typeof NPC_SHOP !== 'undefined') {
  NPC_SHOP.lena.push(['seed_onion', 10, 4], ['seed_sugarcane', 6, 9], ['seed_banana', 4, 18]);
  NPC_SHOP.rosa.push(['crate_duck', 2, 70]);
  NPC_SHOP.pip.push(['sugar', 4, 10], ['honey', 2, 22]);
  NPC_SHOP_LOCK.crate_duck = 3;
  Object.assign(FARM_SELL, { banana: 3, onion: 3, sugarcane: 3, sugar: 6, honey: 14, beeswax: 8, cheese: 20, berry_jam: 15, honey_bread: 22, onion_soup: 16, banana_smoothie: 14 });
  NPC_BUYS.lena.push('banana', 'onion', 'sugarcane');
  NPC_BUYS.pip.push('cheese', 'berry_jam', 'honey_bread', 'onion_soup', 'banana_smoothie', 'honey');
  NPC_BUYS.rosa.push('beeswax', 'honey');
  NPC_BUYS.mira.push('banana', 'honey', 'cheese');
}

/* ---------------- economy ----------------
   NPC traders: stock runs down as players buy and refills by half of what is missing each day; prices rise when stock is
   low (up to +60 %) and fall a little when it is full. Buying back what players sell: each unit an NPC bought today lowers
   its price by 4 %, down to 45 % — selling the same thing over and over stops paying (no endless coin farms). */
const ECON = {
  restock: 0.5, buyLow: 1, buyHigh: 1.6, sellStep: 0.04, sellFloor: 0.45,
  market: { fee: 0.05, maxListings: 10, hours: 72, minPrice: 1, maxMul: 12, maxQty: 200, history: 200, mailbox: 60 },
  clan: { treasuryMax: 1000000, requests: 40, log: 200 },
};
const Econ = {
  buyUnit(base, stock, max) { const f = max ? Math.max(0, Math.min(1, stock / max)) : 1; return Math.max(1, Math.round(base * (ECON.buyHigh - (ECON.buyHigh - ECON.buyLow) * f))); },
  sellUnit(base, sold) { return Math.max(1, Math.round(base * Math.max(ECON.sellFloor, 1 - ECON.sellStep * (sold || 0)))); },
  /* daily partial restock: { item: stock } against the shop list [[item, max, price]] */
  restock(stock, list, days = 1) {
    for (const [item, max] of list) { let s = stock[item] ?? max; for (let i = 0; i < Math.min(days, 5); i++) s += Math.ceil((max - s) * ECON.restock); stock[item] = Math.min(max, s); }
    return stock;
  },
  /* item value used by the marketplace and the price guide */
  value(id) { return (typeof FARM_SELL !== 'undefined' && FARM_SELL[id]) || (ITEMS[id] ? Math.max(1, ITEMS[id].value || 1) : 1); },
  canList(id) { const it = ITEMS[id]; return !!it && it.type !== 'quest' && it.category !== 'quest' && id !== 'spoiled_food'; },
  priceBounds(id) { return [ECON.market.minPrice, Math.max(10, Math.round(Econ.value(id) * ECON.market.maxMul))]; },
  fee(total) { return Math.max(0, Math.floor(total * ECON.market.fee)); },
};

/* =========================================================
   InventoryManager: slot containers backed by the central
   ITEMS database — stacking, per-item durability, atomic
   multi-item add/remove, drag & drop moves, sorting,
   equipment (hand tool + back slot), item use and drop.
   Part 8: clothing & accessory slots with real stats, backpack
   tiers that resize the bag safely, carry weight, condition &
   repair, a separate quest-item pouch, discovery/rarity alerts,
   stack splitting by amount and sort modes.
   ========================================================= */
const BASE_BAG = 24;

function makeStack(id, qty = 1, dur, fr) {
  const it = ITEMS[id];
  const s = { id, qty };
  if (it && it.durability) s.dur = dur ?? it.durability;
  if (PERISH[id]) s.fr = typeof fr === 'number' ? Math.max(0, Math.min(100, fr)) : 100; // Part 23/24: freshness %
  return s;
}
/* Part 23/24: merging perishable stacks keeps the average freshness */
function mixFresh(a, qa, b, qb) { return qa + qb > 0 ? ((a ?? 100) * qa + (b ?? 100) * qb) / (qa + qb) : 100; }

class Container {
  constructor(size, name = 'Container', accept = null) { this.size = size; this.name = name; this.slots = new Array(size).fill(null); this.accept = accept; }
  // farm storage filters (Part 7): only these item types may be stored
  accepts(id) { return !this.accept || (ITEMS[id] && this.accept.includes(ITEMS[id].type)); }
  count(id) { let n = 0; for (const x of this.slots) if (x && x.id === id) n += x.qty; return n; }
  used() { let n = 0; for (const x of this.slots) if (x) n++; return n; }
  freeSlots() { return this.size - this.used(); }
  // Part 22: optional weight limit (vehicle storage): maxWeight in kg
  weight() { let w = 0; for (const x of this.slots) if (x && ITEMS[x.id]) w += (ITEMS[x.id].weight || 0) * x.qty; return w; }
  roomKg() { return this.maxWeight ? this.maxWeight - this.weight() : Infinity; }
  // simulate adding a map {id: qty}; returns the simulated slot array and leftovers
  _plan(items, frs = {}) {
    const sim = this.slots.map((s) => (s ? { ...s } : null));
    const left = {};
    for (const id in items) {
      let q = items[id];
      if (!ITEMS[id] || q <= 0) continue;
      if (!this.accepts(id)) { left[id] = q; continue; }
      const max = ITEMS[id].stack || 1;
      if (this.maxWeight) { const w = ITEMS[id].weight || 0, room = this.maxWeight - sim.reduce((t, x) => t + (x && ITEMS[x.id] ? (ITEMS[x.id].weight || 0) * x.qty : 0), 0); if (w > 0 && q * w > room + 1e-6) { const fit = Math.max(0, Math.floor((room + 1e-6) / w)); left[id] = q - fit; q = fit; } }
      for (const s of sim) if (q > 0 && s && s.id === id && s.qty < max) { const t = Math.min(max - s.qty, q); if (s.fr !== undefined) s.fr = mixFresh(s.fr, s.qty, frs[id], t); s.qty += t; q -= t; }
      for (let i = 0; i < sim.length && q > 0; i++) if (!sim[i]) { const t = Math.min(max, q); sim[i] = makeStack(id, t, undefined, frs[id]); q -= t; }
      if (q > 0) left[id] = (left[id] || 0) + q;
    }
    return { sim, left };
  }
  canAdd(items) { return Object.keys(this._plan(items).left).length === 0; }
  add(items, frs) {
    const { sim, left } = this._plan(items, frs);
    if (Object.keys(left).length) return { ok: false, left };
    // keep identity of untouched stacks (equipped tool references)
    for (let i = 0; i < sim.length; i++) {
      const o = this.slots[i], n = sim[i];
      if (o && n && o.id === n.id) { o.qty = n.qty; if (n.fr !== undefined) o.fr = n.fr; } else this.slots[i] = n;
    }
    return { ok: true };
  }
  // add an existing stack object (keeps durability). Merges where possible.
  addStack(st) {
    if (!this.accepts(st.id)) return false;
    if (this.maxWeight && (ITEMS[st.id].weight || 0) * st.qty > this.roomKg() + 1e-6) return false; // Part 22: too heavy
    const max = ITEMS[st.id].stack || 1;
    if (max > 1) {
      if (!this.canAdd({ [st.id]: st.qty })) return false;
      this.add({ [st.id]: st.qty }, st.fr !== undefined ? { [st.id]: st.fr } : undefined);
      return true;
    }
    const i = this.slots.indexOf(null);
    if (i < 0) return false;
    this.slots[i] = st;
    return true;
  }
  remove(id, qty) {
    if (this.count(id) < qty) return false;
    for (const i of this._order(id)) {
      if (qty <= 0) break;
      const s = this.slots[i];
      const t = Math.min(s.qty, qty); s.qty -= t; qty -= t; if (s.qty <= 0) this.slots[i] = null;
    }
    return true;
  }
  /* slots holding `id` in the order they are used up: the least fresh food first (Part 23/24), otherwise from the end */
  _order(id) {
    const idx = []; for (let i = this.slots.length - 1; i >= 0; i--) if (this.slots[i] && this.slots[i].id === id) idx.push(i);
    if (PERISH[id]) idx.sort((a, b) => (this.slots[a].fr ?? 100) - (this.slots[b].fr ?? 100));
    return idx;
  }
  /* average freshness of the `qty` units remove() would take */
  freshOf(id, qty) {
    if (!(PERISH[id])) return 100;
    let sum = 0, n = 0;
    for (const i of this._order(id)) { if (n >= qty) break; const s = this.slots[i], t = Math.min(s.qty, qty - n); sum += (s.fr ?? 100) * t; n += t; }
    return n ? sum / n : 100;
  }
  resize(n) {
    if (n > this.size) this.slots.push(...new Array(n - this.size).fill(null));
    else this.slots.length = n;
    this.size = n;
  }
  // merge stacks then order by category and name (Part 8: or by rarity / weight / quantity / name)
  sort(fromIndex = 0, mode = 'category') {
    const order = CATEGORIES.map((c) => c.id);
    const fixed = this.slots.slice(0, fromIndex);
    const items = this.slots.slice(fromIndex).filter(Boolean);
    const merged = [];
    for (const s of items) {
      const max = ITEMS[s.id].stack || 1;
      let q = s.qty;
      if (max > 1) for (const m of merged) if (q > 0 && m.id === s.id && m.qty < max) { const t = Math.min(max - m.qty, q); m.qty += t; q -= t; }
      if (q > 0) { s.qty = q; merged.push(s); }
    }
    const A = (s) => ITEMS[s.id];
    const by = {
      category: (a, b) => order.indexOf(A(a).category) - order.indexOf(A(b).category),
      rarity: (a, b) => ItemDB.rarityIndex(b.id) - ItemDB.rarityIndex(a.id),
      weight: (a, b) => A(b).weight * b.qty - A(a).weight * a.qty,
      quantity: (a, b) => b.qty - a.qty,
      name: () => 0,
    }[mode] || (() => 0);
    merged.sort((a, b) => by(a, b) || A(a).name.localeCompare(A(b).name) || b.qty - a.qty);
    this.slots = fixed.concat(merged, new Array(this.size - fromIndex - merged.length).fill(null));
  }
  serialize() { return this.slots.map((s) => (s ? (s.fr !== undefined ? [s.id, s.qty, s.dur !== undefined ? Math.round(s.dur * 10) / 10 : null, Math.round(s.fr * 10) / 10] : s.dur !== undefined ? [s.id, s.qty, Math.round(s.dur * 10) / 10] : [s.id, s.qty]) : 0)); }
  restore(arr) {
    this.slots = new Array(this.size).fill(null);
    (arr || []).forEach((s, i) => { if (s && i < this.size && ITEMS[s[0]]) this.slots[i] = makeStack(s[0], s[1], s[2] ?? undefined, s[3]); });
  }
}

class InventoryManager {
  constructor(game) {
    this.game = game;
    this.bag = new Container(BASE_BAG, 'Backpack');
    this.selected = 0;
    this.equipped = null; // stack object in the bag (hand tool)
    this.back = null; // stack object worn on the back (backpack)
    this.gear = InventoryManager.emptyGear(); // Part 8: worn clothing & accessories (stack objects, outside the bag)
    this.quest = new Container(12, 'Quest Pouch', ['quest']); // Part 8: quest items live here, never in the bag
    this.seen = new Set(); // every item id ever obtained (discoveries)
    this.outfits = [null, null, null]; // saved outfit presets: { name, gear: { slot: itemId } }
    this.sortMode = 'category';
    this.listeners = [];
    this._stats = null;
  }
  static emptyGear() { return { head: null, body: null, hands: null, legs: null, feet: null, acc1: null, acc2: null }; }
  onChange(fn) { this.listeners.push(fn); }
  changed() {
    if (this.equipped && !this.bag.slots.includes(this.equipped)) this.equipped = null;
    this._stats = null; this._weight = null;
    for (const f of this.listeners) f();
  }
  reset(starter = true) {
    this.bag = new Container(BASE_BAG, 'Backpack');
    this.selected = 0; this.equipped = null; this.back = null;
    this.gear = InventoryManager.emptyGear(); this.quest = new Container(12, 'Quest Pouch', ['quest']);
    this.seen = new Set(); this.outfits = [null, null, null];
    if (starter) {
      this.bag.add({ stone_hammer: 1, coconut: 2, bottle_clean: 1, fiber: 3, bandage: 1 });
      this.equipped = this.bag.slots[0];
    }
    this.changed();
  }
  count(id) { return ItemDB.isQuest(id) ? this.quest.count(id) : this.bag.count(id); }
  // split a map into quest items (pouch) and normal items (bag)
  _split(items) { const q = {}, b = {}; for (const id in items) (ItemDB.isQuest(id) ? q : b)[id] = items[id]; return { q, b }; }
  canAdd(items) { const { q, b } = this._split(items); return this.bag.canAdd(b) && this.quest.canAdd(q); }
  addItems(items, frs) {
    const { q, b } = this._split(items);
    // all-or-nothing: nothing is added unless everything fits (callers drop the rest on the ground)
    if (!this.bag.canAdd(b) || !this.quest.canAdd(q)) return { ok: false, left: { ...this.bag._plan(b).left, ...this.quest._plan(q).left } };
    this.bag.add(b, frs); this.quest.add(q);
    this.changed();
    this.gained(items);
    if (typeof XM_RARE_ITEMS !== 'undefined') for (const id in items) if (XM_RARE_ITEMS[id] && items[id] > 0) this.game.stats('xgot_' + id, items[id]); // Parts 25/26: rare finds for collect missions
    return { ok: true };
  }
  has(cost) { for (const id in cost) if (this.count(id) < cost[id]) return false; return true; }
  missing(cost) { const m = {}; for (const id in cost) { const d = cost[id] - this.count(id); if (d > 0) m[id] = d; } return m; }
  consume(cost) {
    if (!this.has(cost)) return false;
    for (const id in cost) (ItemDB.isQuest(id) ? this.quest : this.bag).remove(id, cost[id]);
    this.changed();
    return true;
  }
  /* Part 23/24: food ages in your backpack, in storage and in vehicles (game hours); rotten food becomes Spoiled Food */
  tickFood() {
    const g = this.game, now = g.farm ? g.farm.now() : 0;
    if (this._foodT === undefined || now < this._foodT) { this._foodT = now; return; }
    const h = now - this._foodT;
    if (h < 0.25) return;
    this._foodT = now;
    const isl = g.world && g.world.def ? g.world.def.id : '', spoiled = {};
    const age = (c, piece) => { const r = Food.decay(c.slots, Math.min(h, 240), Food.mul(piece, isl)); for (const k in r) spoiled[k] = (spoiled[k] || 0) + r[k]; };
    age(this.bag, null);
    for (const st of g.building.structures) if (st.storage && !st.storage.remote) age(st.storage, st.piece);
    for (const v of g.vehicles.list) age(v.storage, null);
    if (Object.keys(spoiled).length) {
      g.ui.toast(`🤢 Spoiled: ${Object.entries(spoiled).map(([k, n]) => `${n}× ${ITEMS[k].name}`).join(', ')} — store food in a pantry or Food Storeroom to keep it longer`, 'warn', true);
      g.stats('food_spoiled', Object.values(spoiled).reduce((a, b) => a + b, 0));
      this.changed();
    } else if (g.ui.openWindow === 'panel-inventory' && (this._frUi = (this._frUi || 0) + h) > 1) { this._frUi = 0; g.ui.renderInventory(); }
  }
  /* Part 8: discovery & rarity — every gain of items passes through here */
  gained(items) {
    const g = this.game;
    for (const id in items) {
      if (!ITEMS[id] || !(items[id] > 0)) continue;
      const first = !this.seen.has(id), ri = ItemDB.rarityIndex(id), R = RARITIES[ri];
      if (first) { this.seen.add(id); g.stats('items_discovered', 1); }
      if (g.prog) g.prog.onItemSeen(id); // Part 12: collection progress (across worlds)
      if (ri >= 3) g.stats('epic_found', 1);
      if (ri >= 2) { g.stats('rare_found', 1); g.stats('found_' + R.id, 1); if (g.ui.rareFind) g.ui.rareFind(id, first); }
      else if (first && ri === 1 && g.ui.toast) g.ui.toast(`✦ New find: ${ITEMS[id].name} (Uncommon)`, 'good');
    }
    if (g.story) g.story.discoveries.onItems();
  }
  /* ---------- Part 8: weight & carry capacity ---------- */
  weight() {
    if (this._weight != null) return this._weight;
    let w = 0;
    for (const s of this.bag.slots) if (s) w += ITEMS[s.id].weight * s.qty;
    for (const k in this.gear) if (this.gear[k]) w += ITEMS[this.gear[k].id].weight;
    if (this.back) w += ITEMS[this.back.id].weight;
    return (this._weight = Math.round(w * 10) / 10);
  }
  capacity() { return BASE_CARRY + (this.back ? ITEMS[this.back.id].carry || 0 : 0) + (this.stats().carry || 0); }
  load() { return this.weight() / this.capacity(); }
  /* speed / stamina modifiers from the load */
  loadEffects() { const l = this.load(); return l > 1.5 ? { speed: 0.6, stamina: 1.6, noSprint: true, label: 'Overloaded' } : l > 1 ? { speed: 0.85, stamina: 1.3, noSprint: false, label: 'Heavy load' } : { speed: 1, stamina: 1, noSprint: false, label: '' }; }
  /* ---------- Part 8: worn gear stats (worn-out pieces give nothing until repaired) ---------- */
  stats() {
    if (this._stats) return this._stats;
    const out = {};
    for (const k in this.gear) {
      const st = this.gear[k];
      if (!st) continue;
      const it = ITEMS[st.id];
      if (it.durability && st.dur <= 0) continue;
      for (const s in it.stats || {}) out[s] = (out[s] || 0) + it.stats[s];
    }
    if (out.armor) out.armor = Math.min(0.6, out.armor);
    return (this._stats = out);
  }
  stat(k) { return this.stats()[k] || 0; }
  lightGear() { const h = this.gear.head; return h && ITEMS[h.id].light && h.dur > 0 ? h : null; }
  /* wear worn gear: slots = ['body', ...] */
  wearGear(slots, n) {
    let broke = null;
    for (const k of slots) {
      const st = this.gear[k];
      if (!st || st.dur === undefined || st.dur <= 0) continue;
      st.dur = Math.max(0, st.dur - n);
      if (st.dur <= 0) broke = ITEMS[st.id].name;
    }
    if (broke) { this.changed(); this.game.ui.toast(`🧵 Your ${broke} is worn out — repair it to get its bonuses back`, 'warn', true); }
    else this._stats = null;
  }
  appearance() {
    const look = {};
    for (const k in this.gear) { const st = this.gear[k]; if (st) Object.assign(look, ITEMS[st.id].look || {}); }
    if (this.back) look.pack = ITEMS[this.back.id].tier || 2;
    return look;
  }
  gearIds() { const o = {}; for (const k in this.gear) if (this.gear[k]) o[k] = this.gear[k].id; if (this.back) o.back = this.back.id; return o; }
  get selectedItem() { return this.bag.slots[this.selected]; }
  /* ---------- equipment ---------- */
  get equippedTool() { return this.equipped && this.bag.slots.includes(this.equipped) ? this.equipped : null; }
  equippedIndex() { return this.equipped ? this.bag.slots.indexOf(this.equipped) : -1; }
  equip(i) {
    const s = this.bag.slots[i];
    if (!s) return 'Nothing to equip';
    const it = ITEMS[s.id];
    if (it.type === 'equipment' && it.slot === 'back') return this.equipBack(i);
    if (it.type === 'clothing' || it.type === 'accessory') { const r = this.equipGear(i); return r.error || r.msg; }
    if (it.type !== 'tool') return `${it.name} is not a tool`;
    this.equipped = s;
    this.game.audio.sfx('click');
    this.changed();
    return `Equipped ${it.name}`;
  }
  unequip() {
    if (!this.equipped) return null;
    const n = ITEMS[this.equipped.id].name;
    this.equipped = null;
    this.changed();
    return `Unequipped ${n}`;
  }
  /* backpacks: swap safely — items beyond the new size must fit into free slots first */
  _setBack(newBack, fromIndex) {
    const size = BASE_BAG + (newBack ? ITEMS[newBack.id].bagSlots : 0);
    const slots = this.bag.slots.slice();
    if (fromIndex !== undefined) slots[fromIndex] = null;
    const extra = slots.slice(size).filter(Boolean);
    const keep = slots.slice(0, size);
    const old = this.back;
    const need = extra.length + (old ? 1 : 0);
    if (keep.filter((x) => !x).length < need) return { error: `Not enough room: free ${need - keep.filter((x) => !x).length} more slot(s) in the first ${size} slots first` };
    for (const e of extra) keep[keep.indexOf(null)] = e;
    if (old) keep[keep.indexOf(null)] = old;
    this.bag.slots = keep; this.bag.size = size;
    this.back = newBack;
    this.game.audio.sfx('pickup');
    this.changed();
    return { ok: true };
  }
  equipBack(i) {
    const s = this.bag.slots[i];
    if (!s || ITEMS[s.id].slot !== 'back') return 'That is not a backpack';
    const old = this.back;
    const r = this._setBack(s, i);
    if (r.error) return r.error;
    return `Wearing ${ITEMS[s.id].name}: ${this.bag.size} slots, carry ${this.capacity()} kg${old ? ` (swapped ${ITEMS[old.id].name})` : ''}`;
  }
  unequipBack() {
    if (!this.back) return null;
    const n = ITEMS[this.back.id].name;
    const r = this._setBack(null);
    if (r.error) return { error: r.error };
    return `Removed ${n}`;
  }
  /* ---------- Part 8: clothing & accessories ---------- */
  slotFor(id, prefer) {
    const kind = ItemDB.slotKind(id);
    if (!kind || kind === 'back') return null;
    if (kind === 'accessory') { if (prefer === 'acc1' || prefer === 'acc2') return prefer; return !this.gear.acc1 ? 'acc1' : !this.gear.acc2 ? 'acc2' : 'acc1'; }
    return kind;
  }
  /* equip clothing/accessory from a bag slot; validates the slot, swaps out what was worn */
  equipGear(i, prefer) {
    const s = this.bag.slots[i];
    if (!s) return { error: 'Nothing to wear' };
    const it = ITEMS[s.id];
    const slot = this.slotFor(s.id, prefer);
    if (!slot) return { error: `${it.name} cannot be worn` };
    if (prefer && GEAR_SLOTS.find((g) => g.id === prefer) && slot !== prefer) return { error: `${it.name} goes in the ${GEAR_SLOTS.find((g) => g.id === slot).name} slot, not ${GEAR_SLOTS.find((g) => g.id === prefer).name}` };
    const other = slot === 'acc1' ? 'acc2' : slot === 'acc2' ? 'acc1' : null;
    if (other && this.gear[other] && this.gear[other].id === s.id) return { error: `You are already wearing a ${it.name}` };
    const old = this.gear[slot];
    this.bag.slots[i] = old || null;
    if (this.equipped === s) this.equipped = null;
    this.gear[slot] = s;
    this.game.audio.sfx('pickup');
    this.game.stats('equipped_gear', 1);
    this.changed();
    return { ok: true, msg: `Wearing ${it.name}${old ? ` (took off ${ITEMS[old.id].name})` : ''}` };
  }
  unequipGear(slot) {
    const st = this.gear[slot];
    if (!st) return { error: 'Nothing worn there' };
    const j = this.bag.slots.indexOf(null);
    if (j < 0) return { error: 'Inventory full — make room to take it off' };
    this.bag.slots[j] = st; this.gear[slot] = null;
    this.game.audio.sfx('click');
    this.changed();
    return { ok: true, msg: `Took off ${ITEMS[st.id].name}` };
  }
  /* outfit presets: remember which clothing ids are worn; applying pulls them from the bag */
  saveOutfit(k, name) { this.outfits[k] = { name: name || `Outfit ${k + 1}`, gear: Object.fromEntries(Object.entries(this.gear).filter(([, v]) => v).map(([s, v]) => [s, v.id])) }; this.changed(); return { ok: true, msg: `Saved ${this.outfits[k].name}` }; }
  applyOutfit(k) {
    const o = this.outfits[k];
    if (!o) return { error: 'Empty outfit slot' };
    const missing = [];
    for (const slot of GEAR_SLOTS.map((g) => g.id)) {
      const want = o.gear[slot];
      if (!want) { if (this.gear[slot]) { const r = this.unequipGear(slot); if (r.error) return r; } continue; }
      if (this.gear[slot] && this.gear[slot].id === want) continue;
      const i = this.bag.slots.findIndex((x) => x && x.id === want);
      if (i < 0) { missing.push(ITEMS[want].name); continue; }
      const r = this.equipGear(i, slot);
      if (r.error) return r;
    }
    return { ok: true, msg: `${o.name} on${missing.length ? ` — missing: ${missing.join(', ')}` : ''}` };
  }
  /* ---------- Part 8: repair (repair kit anywhere, full repair at a workbench with materials) ---------- */
  repairCost(st) {
    const it = ITEMS[st.id];
    const miss = 1 - st.dur / it.durability;
    const r = RECIPES.find((x) => x.out === st.id);
    const base = r ? Object.fromEntries(Object.entries(r.cost).filter(([k]) => !ItemDB.isWearable(k) && ITEMS[k].type !== 'tool')) : { scrap: 2, rope: 1 };
    const cost = {};
    for (const k in base) cost[k] = Math.max(1, Math.ceil(base[k] * miss * 0.5));
    if (!Object.keys(cost).length) cost.scrap = Math.max(1, Math.ceil(3 * miss));
    return cost;
  }
  repair(st, mode) {
    const it = st && ITEMS[st.id];
    if (!it || !ItemDB.repairable(st.id)) return { error: 'This item cannot be repaired' };
    if (st.dur >= it.durability) return { error: `${it.name} is already in perfect condition` };
    if (mode === 'kit') {
      if (!this.count('repair_kit')) return { error: 'You need a Repair Kit (craft it at a workbench)' };
      this.bag.remove('repair_kit', 1);
      st.dur = Math.min(it.durability, st.dur + it.durability * ITEMS.repair_kit.repair * (1 + 0.25 * this.game.prog.sk('c_tinker'))); // Part 12: Tinkerer
    } else {
      if (!this.game.crafting.nearStation('workbench')) return { error: 'Full repairs need a workbench nearby (or use a Repair Kit)' };
      const cost = this.repairCost(st);
      if (!this.has(cost)) return { error: 'Missing: ' + Object.entries(this.missing(cost)).map(([k, n]) => `${n} ${ITEMS[k].name}`).join(', ') };
      for (const k in cost) this.bag.remove(k, cost[k]);
      st.dur = it.durability;
    }
    this.game.stats('repaired', 1);
    this.game.audio.sfx('craft');
    const p = this.game.player; if (p) { p.gathering = true; p.gatherAnim = 'build'; if (this.game.interaction) this.game.interaction.animT = 0.8; }
    this.changed();
    return { ok: true, msg: `${it.name} repaired (${Math.round((st.dur / it.durability) * 100)} %)` };
  }
  // auto-equip the best tool for a gather type (if the hand tool can't do it)
  ensureToolFor(type) {
    const cur = this.equippedTool;
    const amt = (s) => (s && ITEMS[s.id].gather ? ITEMS[s.id].gather[type] || 0 : 0);
    let best = cur, bestAmt = amt(cur);
    for (const s of this.bag.slots) if (amt(s) > bestAmt) { best = s; bestAmt = amt(s); }
    if (best && best !== cur) { this.equipped = best; this.changed(); return { tool: best, switched: true }; }
    return { tool: bestAmt > 0 ? best : null, switched: false };
  }
  /* wear the equipped tool; returns true if it broke */
  damageEquipped(n = 1) {
    const s = this.equippedTool;
    if (!s || s.dur === undefined) return false;
    if (ITEMS[s.id].liquid) { s.dur = Math.max(0, s.dur - n); this.changed(); return false; } // watering can: durability = water left, never breaks
    // gloves reduce tool wear (and slowly wear out themselves)
    const wear = this.stat('wear');
    if (wear && !ITEMS[s.id].burns && !ITEMS[s.id].beam) { n *= 1 - wear; this.wearGear(['hands'], 0.25); }
    s.dur = Math.max(0, s.dur - n);
    if (s.dur <= 0) {
      const name = ITEMS[s.id].name;
      const i = this.bag.slots.indexOf(s);
      if (i >= 0) this.bag.slots[i] = null;
      this.equipped = null;
      this.changed();
      this.game.ui.toast(`💥 Your ${name} broke!`, 'warn', true);
      this.game.audio.sfx('error');
      return true;
    }
    return false;
  }
  /* ---------- drag & drop ---------- */
  move(fromC, fi, toC, ti) {
    if (fromC === toC && fi === ti) return;
    const a = fromC.slots[fi], b = toC.slots[ti];
    if (!a) return;
    if (ti < 0 || ti >= toC.size || a.qty <= 0) return; // invalid target / corrupt stack
    if (fromC !== toC && ((!ItemDB.canStore(a.id) && toC !== this.bag) || (b && !ItemDB.canStore(b.id) && fromC !== this.bag))) { this.game.ui.toast('Quest items stay in your quest pouch', 'warn'); return; }
    if (!toC.accepts(a.id) || (b && b.id !== a.id && !fromC.accepts(b.id))) { this.game.ui.toast(`${toC.accepts(a.id) ? fromC.name : toC.name} only stores ${(toC.accepts(a.id) ? fromC : toC).accept.join(', ')} items`, 'warn'); this.game.audio.sfx('error'); return; }
    // Part 22: weight-limited storage (vehicles): the move may not push it over its limit
    if (fromC !== toC) {
      const w = (st) => (st && ITEMS[st.id] ? (ITEMS[st.id].weight || 0) * st.qty : 0);
      const merge = b && b.id === a.id && (ITEMS[a.id].stack || 1) > 1, moved = merge ? Math.min(ITEMS[a.id].stack - b.qty, a.qty) * (ITEMS[a.id].weight || 0) : w(a) - w(b);
      if (toC.maxWeight && moved > 0 && moved > toC.roomKg() + 1e-6) { this.game.ui.toast(`${toC.name}: too heavy (${Math.round(toC.weight())}/${toC.maxWeight} kg)`, 'warn'); this.game.audio.sfx('error'); return; }
      if (fromC.maxWeight && !merge && -moved > 0 && -moved > fromC.roomKg() + 1e-6) { this.game.ui.toast(`${fromC.name}: too heavy (${Math.round(fromC.weight())}/${fromC.maxWeight} kg)`, 'warn'); this.game.audio.sfx('error'); return; }
    }
    if (b && b.id === a.id && (ITEMS[a.id].stack || 1) > 1) {
      const max = ITEMS[a.id].stack;
      const t = Math.min(max - b.qty, a.qty);
      if (b.fr !== undefined) b.fr = mixFresh(b.fr, b.qty, a.fr, t);
      b.qty += t; a.qty -= t;
      if (a.qty <= 0) fromC.slots[fi] = null;
    } else { toC.slots[ti] = a; fromC.slots[fi] = b; }
    this.changed();
  }
  // split n units off a stack into the first free slot (default: half)
  split(c, i, n) {
    const s = c.slots[i];
    if (!s || s.qty < 2) return false;
    const j = c.slots.indexOf(null);
    if (j < 0) { this.game.ui.toast('No free slot to split into', 'warn'); return false; }
    const h = Math.max(1, Math.min(s.qty - 1, Math.floor(n || s.qty / 2)));
    s.qty -= h; c.slots[j] = makeStack(s.id, h, undefined, s.fr);
    this.changed();
    return true;
  }
  take(c, i) {
    const s = c.slots[i];
    if (!s) return null;
    c.slots[i] = null;
    this.changed();
    return s;
  }
  sortBag(mode) { if (mode) this.sortMode = mode; this.bag.sort(6, this.sortMode); this.changed(); }
  // move every stack from one container into another (stacking); returns moved count
  transferAll(from, to, filterIds) {
    let moved = 0;
    for (let i = 0; i < from.slots.length; i++) {
      const s = from.slots[i];
      if (!s || s === this.equipped || (filterIds && !filterIds.has(s.id))) continue;
      if (to.addStack(s)) { from.slots[i] = null; moved++; }
    }
    if (moved) this.changed();
    return moved;
  }
  /* ---------- use ---------- */
  use(i) {
    const s = this.bag.slots[i];
    if (!s) return null;
    const it = ITEMS[s.id];
    const p = this.game.player;
    if (!p) return null;
    if (it.type === 'tool' || it.type === 'equipment' || it.type === 'clothing' || it.type === 'accessory') return this.equippedTool === s ? this.unequip() : this.equip(i);
    if (it.type === 'building') return `${it.name}: open the Build menu (B) to place it.`;
    if (it.deploys) { this.game.vehicles.deploy(s.id).then((r) => this.game.ui.toast(r.error ? r.error : `🚲 ${ITEMS[s.id].name} set up — E to ${VEHICLE_TYPES[it.deploys].kind === 'boat' ? 'board' : 'ride'}`, r.error ? 'warn' : 'good')); return null; } // Part 22
    if (it.useAt) return this.game.story.useStoryItem(s.id);
    if (it.xuse && this.game.expedition) return this.game.expedition.useItem(s.id, i); // Parts 25/26: treasure maps, spyglass
    if (it.type === 'repair') return 'Select a damaged tool or piece of clothing and press REPAIR.';
    if (it.type === 'upgrade') return 'Open a storage container and press EXPAND to fit this kit.';
    if (it.learns) {
      const E = this.game.explore;
      if (E.hasBlueprint(it.learns)) return `You already know the ${BLUEPRINTS[it.learns].name}`;
      E.s.blueprints.push(it.learns);
      this.bag.remove(s.id, 1);
      this.game.stats('blueprints', 1);
      this.game.audio.sfx('reward');
      this.changed();
      return `📘 Learned: ${BLUEPRINTS[it.learns].name} — ${BLUEPRINTS[it.learns].desc}`;
    }
    const before = { hunger: p.hunger, thirst: p.thirst, health: p.health };
    const A = this.game.audio;
    if ((it.eat || it.drink) && p.act) { p.act(it.drink || it.type === 'drink' ? 'drink' : 'eatStand', 1.6); if (this.game.appearance) this.game.appearance.react('happy', 1.2, 1.3); } // Part 20: eat / drink animation
    // Part 23/24: stale food fills you less and can upset your stomach
    const fr = PERISH[s.id] ? (s.fr ?? 100) : 100, stale = fr < FOOD_RULES.stale, fm = stale ? FOOD_RULES.staleHunger : 1;
    if (stale && (it.eat || it.drink)) {
      this.game.stats('ate_stale', 1);
      if (Math.random() < FOOD_RULES.sickChance) { p.health = MathU.clamp(p.health - FOOD_RULES.sickHealth, 0, 100); this.game.ui.toast(`🤢 That ${it.name.toLowerCase()} was stale — upset stomach (−${FOOD_RULES.sickHealth} health)`, 'warn'); }
      else this.game.ui.toast(`😕 Stale ${it.name.toLowerCase()} (${Math.round(fr)} % fresh) — less filling`, 'info');
    }
    if (it.eat) {
      p.hunger = MathU.clamp(p.hunger + (it.eat.hunger || 0) * fm, 0, 100);
      p.thirst = MathU.clamp(p.thirst + (it.eat.thirst || 0) * fm, 0, 100);
      p.health = MathU.clamp(p.health + (it.eat.health || 0), 0, 100);
      if (it.eat.stamina) p.stamina = Math.min(p.stamMax || 100, p.stamina + it.eat.stamina);
      if (it.buff && this.game.weather) { p.foodBuff = { mul: it.buff.stamina, until: this.game.weather.hours() + it.buff.hours, name: it.name }; this.game.ui.toast(`🍲 ${it.name}: stamina recovers ${Math.round((it.buff.stamina - 1) * 100)} % faster for ${it.buff.hours} h`, 'good'); }
      if ((it.eat.health || 0) < 0) A.sfx('hurt');
      A.sfx('eat');
      this.game.stats('ate', 1);
    } else if (it.drink) {
      p.thirst = MathU.clamp(p.thirst + (it.drink.thirst || 0) * fm, 0, 100);
      p.hunger = MathU.clamp(p.hunger + (it.drink.hunger || 0) * fm, 0, 100);
      p.health = MathU.clamp(p.health + (it.drink.health || 0), 0, 100);
      A.sfx('drink');
      if (it.drink.thirst > 0) this.game.stats('drank', 1);
      if (it.warm && this.game.weather) { this.game.weather.warmUntil = this.game.weather.hours() + it.warm; this.game.ui.toast(`☕ Warm for ${it.warm} hours`, 'good'); }
    } else if (it.heal) {
      if (p.health >= 100) return 'Already at full health';
      p.health = MathU.clamp(p.health + it.heal, 0, 100);
      A.sfx('craft');
    } else return `${it.name} can't be used directly.`;
    if (this.bag.slots[i] === s) { s.qty--; if (s.qty <= 0) this.bag.slots[i] = null; } else this.bag.remove(s.id, 1); // the portion you picked
    if (it.returns) this.bag.add({ [it.returns]: 1 });
    this.changed();
    this.game.ui.statPopups(before, p);
    return `Used ${it.name}`;
  }
  serialize() {
    const gear = {};
    for (const k in this.gear) { const s = this.gear[k]; if (s) gear[k] = s.dur !== undefined ? [s.id, 1, Math.round(s.dur * 10) / 10] : [s.id, 1]; }
    return { slots: this.bag.serialize(), size: this.bag.size, selected: this.selected, equipped: this.equippedIndex(), back: this.back ? [this.back.id, this.back.qty] : null,
      gear, quest: this.quest.serialize(), seen: [...this.seen], outfits: this.outfits, sortMode: this.sortMode };
  }
  restore(d) {
    this.back = d.back && ITEMS[d.back[0]] ? makeStack(d.back[0], d.back[1]) : null;
    this.bag = new Container(BASE_BAG + (this.back ? ITEMS[this.back.id].bagSlots : 0), 'Backpack');
    this.bag.restore(d.slots);
    this.gear = InventoryManager.emptyGear();
    for (const k in d.gear || {}) { const g = d.gear[k]; if (k in this.gear && g && ITEMS[g[0]] && this.slotFor(g[0], k) === k) this.gear[k] = makeStack(g[0], 1, g[2]); }
    this.quest = new Container(12, 'Quest Pouch', ['quest']);
    this.quest.restore(d.quest);
    // quest items saved in the bag by older versions move into the pouch
    this.bag.slots.forEach((st, i) => { if (st && ItemDB.isQuest(st.id)) { this.quest.addStack(st); this.bag.slots[i] = null; } });
    this.seen = new Set(d.seen || this.bag.slots.filter(Boolean).map((x) => x.id));
    this.outfits = Array.isArray(d.outfits) ? d.outfits.slice(0, 3).concat([null, null, null]).slice(0, 3) : [null, null, null];
    this.sortMode = d.sortMode || 'category';
    this.selected = d.selected || 0;
    this.equipped = d.equipped !== undefined && d.equipped >= 0 ? this.bag.slots[d.equipped] : null;
    if (d.equipped === undefined) { const h = this.bag.slots.find((s) => s && ITEMS[s.id].type === 'tool'); this.equipped = h || null; }
    this.changed();
  }
}

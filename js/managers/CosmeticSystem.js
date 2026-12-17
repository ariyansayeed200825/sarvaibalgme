/* =========================================================
   Part 14 — store, cosmetics, currency, rewards & collections.
   game.cos (CosmeticSystem) owns these modular managers:
     db        CosmeticDatabase          item lookup, rarity, requirement text
     currency  CurrencyManager           coins & gems: balance, validation, one-time keys,
                                         daily caps, transaction history (game.currency)
     cos       CosmeticManager           ownership, unlock conditions, unlock notifications
     equip     CosmeticEquipmentManager  equip / unequip / preview / incompatible combos
     store     StoreManager              categories, featured rotation, buying
     collections CollectionManager       collection progress + completion rewards
     daily     DailyRewardManager        28-day calendar, streak, history, server check online
     seasons   SeasonalEventManager      seasonal collections & event missions
     emotes    EmoteManager              emote wheel, cooldown, conflicts, multiplayer
   Profile data: profile.cos (cosmetics/rewards) and profile.wallet (transactions).
   All cosmetics are appearance only.
   ========================================================= */
const COS_DAY = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

class CosmeticDatabase {
  get(id) { return COSMETIC_BY_ID[id] || null; }
  all() { return COSMETICS; }
  rarity(C) { return COS_RARITY_BY[C.rarity] || COS_RARITY_BY.common; }
  byCat(cat) { return COSMETICS.filter((c) => c.cat === cat); }
  price(C) { return C && C.unlock.t === 'store' ? (C.unlock.gems ? { gems: C.unlock.gems } : { coins: C.unlock.coins }) : null; }
  priceStr(pr) { return pr ? Object.entries(pr).map(([c, n]) => `${CURRENCIES[c].icon} ${n}`).join(' + ') : ''; }
  seasonOf(id) { return SEASONS.find((S) => S.id === id); }
  /* human-readable unlock requirement */
  req(C) {
    const u = C.unlock, isl = (id) => (ISLANDS.find((i) => i.id === id) || { name: id }).name, npc = (id) => (NPC_DEFS.find((n) => n.id === id) || { name: id }).name;
    switch (u.t) {
      case 'default': return 'Owned by every survivor';
      case 'store': return `Store: ${this.priceStr(this.price(C))}`;
      case 'level': return `Reach player level ${u.n}`;
      case 'ach': { const A = ACHIEVEMENTS.find((a) => a.id === u.id); return `Achievement: ${A ? A.name : u.id}`; }
      case 'chapter': return `Reach story chapter ${u.n}`;
      case 'island': return `Visit ${isl(u.id)}`;
      case 'explore': return `Explore every place on ${isl(u.id)}`;
      case 'event': return `Complete ${u.n} world events`;
      case 'mission': return `Claim ${u.n} lobby mission${u.n > 1 ? 's' : ''}`;
      case 'collection': return `Own ${u.n} cosmetics (collection milestone)`;
      case 'craft': return `Crafting: ${this.statText(u.k, u.n)}`;
      case 'npc': return `Friendship: ${FRIEND_LEVELS[u.lvl].name} with ${npc(u.npc)}`;
      case 'stat': return this.statText(u.k, u.n);
      case 'season': { const S = this.seasonOf(u.s); return `${S.icon} ${S.name} season reward (${S.from.replace('-', '/')}–${S.to.replace('-', '/')})`; }
      case 'daily': return `Daily rewards calendar, day ${u.day}`;
      case 'quest': { const Q = typeof QUESTS !== 'undefined' && QUESTS.find((q) => q.id === u.id); return `Quest reward: “${Q ? Q.name : u.id}”${Q && Q.npc ? ' from ' + npc(Q.npc) : ''}`; }
    }
    return '—';
  }
  statText(k, n) {
    const L = { days: 'Survive # days', structures: 'Build # structures', storms_survived: 'Survive # storms', harvested: 'Harvest # crops', planted: 'Plant # crops', predators_repelled: 'Drive off # predators', deaths: 'Collapse # time(s) and get back up', observed_species: 'Observe # animal species', explored_cells: 'Explore # map areas', trips: 'Make # trips between islands', secrets_found: 'Discover # hidden locations', wood: 'Chop # wood', stone: 'Mine # stone', vehicles_restored: 'Restore # vehicles', drank: 'Drink # times', dailies_done: 'Finish # daily missions', clothing_made: 'Craft # pieces of clothing' }[k];
    return L ? L.replace('#', n) : `${k.replace(/_/g, ' ')}: ${n}`;
  }
  source(C) { return { default: 'Starter', store: 'Store', level: 'Level', ach: 'Achievement', chapter: 'Story', island: 'Island', explore: 'Exploration', event: 'Event', mission: 'Mission', collection: 'Collection', craft: 'Crafting', npc: 'NPC', stat: 'Milestone', season: 'Season', daily: 'Daily', quest: 'NPC quest', territory: 'Territory' }[C.unlock.t] || '—'; }
}

class CurrencyManager {
  constructor(sys) { this.sys = sys; this.game = sys.game; this.rejected = 0; }
  get w() {
    const p = this.game.save.profile;
    if (!p.wallet || typeof p.wallet !== 'object') p.wallet = {};
    const w = p.wallet;
    if (!Array.isArray(w.tx)) w.tx = [];
    if (!w.keys || typeof w.keys !== 'object') w.keys = {};
    if (!w.caps || typeof w.caps !== 'object') w.caps = {};
    return w;
  }
  /* corrupted saves: a balance that is not a finite, non-negative whole number is repaired to 0 */
  sanitize() { const p = this.game.save.profile; for (const c in CURRENCIES) if (!Number.isFinite(p[c]) || p[c] < 0) p[c] = 0; else p[c] = Math.floor(p[c]); this.w; }
  balance(c) { const v = this.game.save.profile[c]; return Number.isFinite(v) ? v : 0; }
  max(c) { return c === 'gems' ? GEM_SOURCES.maxAward : 100000; }
  valid(c, n) { return !!CURRENCIES[c] && typeof n === 'number' && Number.isFinite(n) && Math.floor(n) > 0 && n <= this.max(c); }
  paid(key) { return !!this.w.keys[key]; }
  /* add earned currency. opt.key = one-time key (never pays twice), opt.cap = daily limit for this source */
  add(c, n, src = 'misc', opt = {}) {
    if (!this.valid(c, n)) { this.rejected++; return 0; }
    n = Math.floor(n);
    const w = this.w;
    if (opt.key && w.keys[opt.key]) return 0;
    if (opt.cap) {
      const dk = COS_DAY();
      if (!w.caps[dk]) w.caps = { [dk]: {} }; // only today's counters are kept
      const used = w.caps[dk][c + ':' + src] || 0;
      n = Math.min(n, opt.cap - used);
      if (n <= 0) return 0;
      w.caps[dk][c + ':' + src] = used + n;
    }
    if (opt.key) w.keys[opt.key] = Date.now();
    this.game.save.profile[c] = this.balance(c) + n;
    this._tx(c, n, src, opt.note);
    return n;
  }
  canAfford(price) { return !!price && Object.entries(price).every(([c, n]) => CURRENCIES[c] && this.balance(c) >= n); }
  /* atomic: either every currency in the price is paid or nothing changes */
  pay(price, src, note) {
    if (!price || !Object.entries(price).every(([c, n]) => CURRENCIES[c] && Number.isFinite(n) && n >= 0)) return false;
    if (!this.canAfford(price)) return false;
    for (const [c, n] of Object.entries(price)) if (n > 0) { this.game.save.profile[c] = this.balance(c) - n; this._tx(c, -n, src, note); }
    return true;
  }
  spend(c, n, src, note) { return this.pay({ [c]: n }, src, note); }
  _tx(c, n, src, note) {
    const w = this.w;
    this._seq = (this._seq || 0) + 1;
    w.tx.unshift({ id: 'T' + Date.now().toString(36) + this._seq, c, n, bal: this.balance(c), src, note: note || '', at: Date.now() });
    if (w.tx.length > 300) w.tx.length = 300;
    this.sys.changed();
  }
  history(c) { return this.w.tx.filter((t) => !c || t.c === c); }
}

class CosmeticManager {
  constructor(sys) { this.sys = sys; this.game = sys.game; this.dirty = true; }
  get p() { return this.sys.p; }
  has(id) { const C = COSMETIC_BY_ID[id]; return !!C && (C.unlock.t === 'default' || !!this.p.owned[id]); }
  ownedList() { return COSMETICS.filter((C) => this.has(C.id)); }
  count() { return this.ownedList().length; }
  /* the only way an item becomes owned (purchase, condition, reward). Never creates a duplicate record. */
  grant(id, src, opt = {}) {
    const C = COSMETIC_BY_ID[id];
    if (!C || this.has(id)) return false;
    this.p.owned[id] = { at: Date.now(), src: String(src || C.unlock.t).slice(0, 40) };
    if (!this.p.fresh.includes(id)) this.p.fresh.push(id);
    this.sys.log('unlock', `${C.icon} ${C.name} unlocked — ${src}`);
    if (!opt.silent && this.sys.ui) this.sys.ui.unlocked(C);
    this.dirty = true;
    this.sys.changed(true);
    return true;
  }
  ctx() {
    const g = this.game, pr = g.save.profile, P = g.prog.p;
    return { level: P.level, ach: P.ach, chapter: this.p.chapter || 0, islands: P.islands || [], explored: P.islandsComplete || [], s: pr.stats || {}, missions: (pr.missionsClaimed || []).length, owned: this.count(), npc: this.p.npc };
  }
  /* progress toward an unlock condition: [have, need] (null when it is not a condition) */
  value(C, X = this.ctx()) {
    const u = C.unlock;
    switch (u.t) {
      case 'level': return [X.level, u.n];
      case 'ach': return [X.ach[u.id] ? 1 : 0, 1];
      case 'chapter': return [X.chapter, u.n];
      case 'island': return [X.islands.includes(u.id) ? 1 : 0, 1];
      case 'explore': return [X.explored.includes(u.id) ? 1 : 0, 1];
      case 'event': return [X.s.events_completed || 0, u.n];
      case 'mission': return [X.missions, u.n];
      case 'collection': return [X.owned, u.n];
      case 'craft': case 'stat': return [Math.floor(X.s[u.k] || 0), u.n];
      case 'npc': return [X.npc[u.npc] || 0, u.lvl];
    }
    return null;
  }
  /* unlock every item whose real condition is met */
  check(force) {
    if (!this.dirty && !force) return [];
    this.dirty = false;
    const X = this.ctx(), fresh = [];
    for (let pass = 0; pass < 2; pass++) { // collection milestones can be reached by the first pass
      for (const C of COSMETICS) {
        if (this.has(C.id)) continue;
        const v = this.value(C, X);
        if (!v || v[0] < v[1]) continue;
        if (this.grant(C.id, this.sys.db.source(C))) { fresh.push(C); X.owned++; }
      }
    }
    return fresh;
  }
}

class CosmeticEquipmentManager {
  constructor(sys) { this.sys = sys; this.game = sys.game; this.previewEq = null; }
  get p() { return this.sys.p; }
  slotOf(C) { return C.slot; }
  equipped(id) { const C = COSMETIC_BY_ID[id]; if (!C) return false; if (C.slot === 'emote') return this.p.wheel.includes(C.v.emote); if (C.slot === 'base') { const pr = this.game.save.profile; return pr.character === C.v.base[0] && pr.outfit === C.v.base[1]; } if (C.slot === 'baseacc') return this.game.save.profile.accessory === C.v.acc; return this.p.eq[C.slot] === id; }
  canEquip(C) { return !!C && (COS_SLOT_BY[C.slot] || C.slot === 'emote' || C.slot === 'base' || C.slot === 'baseacc'); }
  /* items that cannot be worn together with C */
  conflicts(C, eq = this.p.eq) {
    const out = [];
    for (const s in eq) {
      const O = COSMETIC_BY_ID[eq[s]];
      if (!O || O.id === C.id || s === C.slot) continue;
      if ((C.blocks || []).includes(s) || (O.blocks || []).includes(C.slot)) out.push(O);
    }
    return out;
  }
  /* equip into a loadout (the real one or a preview copy); replaces the item in the same slot and removes incompatible ones */
  _put(eq, C) { const removed = this.conflicts(C, eq); for (const O of removed) delete eq[O.slot]; eq[C.slot] = C.id; return removed; }
  equip(id) {
    const C = COSMETIC_BY_ID[id], cm = this.sys.cos;
    if (!C) return { error: 'Unknown item' };
    if (!cm.has(id)) return { error: 'You do not own this item yet' };
    if (C.slot === 'emote') {
      if (this.p.wheel.includes(C.v.emote)) return { ok: true, msg: `${C.name} is already on your emote wheel` };
      if (this.p.wheel.length >= EMOTE_WHEEL_SIZE) return { error: `Your emote wheel is full (${EMOTE_WHEEL_SIZE}). Remove an emote first.` };
      this.p.wheel.push(C.v.emote); this.sys.changed(true); this.sys.syncSoon();
      return { ok: true, msg: `${C.name} added to your emote wheel` };
    }
    if (C.slot === 'base') {
      const pr = this.game.save.profile, [ch, idx] = C.v.base;
      if (pr.character !== ch) return { error: `${C.name} is for ${CHARACTERS.find((x) => x.id === ch).name} — choose that survivor first` };
      pr.outfit = idx; this.game.characters.sel.outfit = idx;
      if (this.game.character) this.game.character.outfit = idx;
      this.apply(); return { ok: true, msg: `${C.name} equipped` };
    }
    if (C.slot === 'baseacc') { const pr = this.game.save.profile; pr.accessory = C.v.acc; this.game.characters.sel.accessory = C.v.acc; if (this.game.character) this.game.character.accessory = C.v.acc; this.apply(); return { ok: true, msg: `${C.name} equipped` }; }
    if (!COS_SLOT_BY[C.slot]) return { error: C.slot === 'decor' ? 'Place decorations from Build mode → Decor' : C.slot === 'paint' ? 'Use "Paint" on a structure to apply house paint' : 'Use "Paint job" on a vehicle to apply this' };
    const removed = this._put(this.p.eq, C);
    this.apply();
    return { ok: true, msg: `${C.name} equipped${removed.length ? ` — removed ${removed.map((r) => r.name).join(', ')} (doesn't fit together)` : ''}`, removed };
  }
  unequip(idOrSlot) {
    const C = COSMETIC_BY_ID[idOrSlot];
    if (C && C.slot === 'emote') { const i = this.p.wheel.indexOf(C.v.emote); if (i < 0) return { error: 'Not on your wheel' }; this.p.wheel.splice(i, 1); this.sys.changed(true); this.sys.syncSoon(); return { ok: true, msg: `${C.name} removed from your emote wheel` }; }
    if (C && C.slot === 'baseacc') { this.game.save.profile.accessory = 'none'; this.game.characters.sel.accessory = 'none'; if (this.game.character) this.game.character.accessory = 'none'; this.apply(); return { ok: true, msg: 'Accessory removed' }; }
    if (C && C.slot === 'base') { this.game.save.profile.outfit = 0; this.game.characters.sel.outfit = 0; if (this.game.character) this.game.character.outfit = 0; this.apply(); return { ok: true, msg: 'Back to the first base outfit' }; }
    const slot = C ? C.slot : idOrSlot;
    if (!this.p.eq[slot]) return { error: 'Nothing equipped there' };
    delete this.p.eq[slot];
    this.apply();
    return { ok: true, msg: 'Unequipped' };
  }
  /* remove anything unknown, unowned or in the wrong slot (corrupted saves, removed items) */
  sanitize() {
    const eq = this.p.eq;
    for (const s in eq) { const C = COSMETIC_BY_ID[eq[s]]; if (!COS_SLOT_BY[s] || !C || C.slot !== s || !this.sys.cos.has(C.id)) delete eq[s]; }
    for (const s in eq) { const C = COSMETIC_BY_ID[eq[s]]; if (C && this.conflicts(C, eq).length && (C.blocks || []).length === 0) delete eq[s]; }
    this.p.wheel = [...new Set(this.p.wheel.filter((e) => EMOTES[e] && this.sys.cos.has('emote_' + e)))].slice(0, EMOTE_WHEEL_SIZE);
  }
  /* the visual parameters CharacterModel reads (look.c) */
  resolve(eq = this.p.eq) {
    const c = {}, blocked = new Set();
    for (const s in eq) { const C = COSMETIC_BY_ID[eq[s]]; if (C) for (const b of C.blocks || []) blocked.add(b); }
    for (const s in eq) {
      if (blocked.has(s)) continue;
      const C = COSMETIC_BY_ID[eq[s]];
      if (!C || C.slot !== s) continue;
      const v = C.v;
      if (s === 'shirt') Object.assign(c, { shirt: v.shirt, trim: v.trim, pat: v.pat, pcol: v.pcol });
      else if (s === 'jacket') Object.assign(c, { jacket: v.jacket, jacketStyle: v.style });
      else if (s === 'pants') Object.assign(c, { pants: v.pants, shorts: !!v.shorts });
      else if (s === 'shoes') Object.assign(c, { shoes: v.shoes, boots: !!v.boots });
      else if (s === 'gloves') c.gloves = v.gloves;
      else if (s === 'hat') Object.assign(c, { hat: v.hat, hatCol: v.col });
      else if (s === 'hair') c.hair = v.hair;
      else if (s === 'haircolor') c.hairCol = v.hairCol;
      else if (s === 'face') Object.assign(c, { face: v.face, faceCol: v.col });
      else if (s === 'glasses') Object.assign(c, { glasses: v.glasses, glassesCol: v.col });
      else if (s === 'back') Object.assign(c, { back: v.back, backCol: v.col });
      else if (s === 'idle') c.idle = v.idle;
    }
    for (const k in c) if (c[k] === undefined) delete c[k];
    return c;
  }
  toolSkin(toolType, eq = this.p.eq) { const id = eq['skin_' + toolType]; const C = id && COSMETIC_BY_ID[id]; return C && this.sys.cos.has(id) ? C : null; }
  /* ---- preview (store / wardrobe): a copy of the loadout that is only shown, never saved until confirmed ---- */
  startPreview() { this.previewEq = { ...this.p.eq }; this.sys.changed(); }
  tryOn(id) {
    const C = COSMETIC_BY_ID[id];
    if (!C || !COS_SLOT_BY[C.slot]) return false;
    if (!this.previewEq) this.startPreview();
    if (this.previewEq[C.slot] === id) delete this.previewEq[C.slot]; else this._put(this.previewEq, C);
    this.sys.refreshPreview();
    return true;
  }
  resetPreview() { this.previewEq = { ...this.p.eq }; this.sys.refreshPreview(); }
  clearPreview() { this.previewEq = { }; this.sys.refreshPreview(); }
  /* confirm: equips every previewed item the player owns; items not owned stay out */
  confirmPreview() {
    if (!this.previewEq) return { error: 'Nothing to confirm' };
    const next = {}, skipped = [];
    for (const s in this.previewEq) { const id = this.previewEq[s]; if (this.sys.cos.has(id)) next[s] = id; else skipped.push(COSMETIC_BY_ID[id].name); }
    this.p.eq = next;
    this.sanitize();
    this.previewEq = { ...this.p.eq };
    this.apply();
    return { ok: true, msg: skipped.length ? `Saved — not owned yet: ${skipped.join(', ')}` : 'Look saved', skipped };
  }
  /* push the loadout to every character model that shows it */
  apply() {
    const g = this.game;
    g.save.saveProfile();
    if (g.state === 'game') { g.refreshLook(true); g.onHotbarChange(true); }
    this.sys.refreshPreview();
    this.sys.changed(true);
    this.sys.syncSoon();
  }
}

class StoreManager {
  constructor(sys) { this.sys = sys; this.game = sys.game; }
  week() { return Math.floor(Date.now() / (7 * 864e5)); }
  featured() { return COS_FEATURED(this.week()); }
  items(cat) {
    if (cat === 'featured') return this.featured();
    if (cat === 'seasonal') return COSMETICS.filter((c) => c.season);
    return COSMETICS.filter((c) => c.cat === cat);
  }
  status(C) {
    const cm = this.sys.cos;
    if (cm.has(C.id)) return this.sys.equip.equipped(C.id) ? 'equipped' : 'owned';
    if (C.unlock.t === 'store') return this.sys.currency.canAfford(this.sys.db.price(C)) ? 'buy' : 'expensive';
    return 'locked';
  }
  buy(id) {
    const C = COSMETIC_BY_ID[id], cur = this.sys.currency;
    if (!C) return { error: 'Unknown item' };
    if (C.unlock.t !== 'store') return { error: `This item cannot be bought — ${this.sys.db.req(C)}` };
    if (this.sys.cos.has(id)) return { error: 'Already owned' };
    const price = this.sys.db.price(C);
    if (!cur.canAfford(price)) return { error: 'Not enough ' + Object.keys(price).map((c) => CURRENCIES[c].name.toLowerCase()).join(' / ') };
    if (this._busy) return { error: 'Purchase in progress' };
    this._busy = true; // a double click can never buy twice
    try {
      if (!cur.pay(price, 'store', C.name)) return { error: 'Payment failed' };
      this.sys.cos.grant(id, 'Store', { silent: true });
      this.sys.log('purchase', `Bought ${C.name} for ${this.sys.db.priceStr(price)}`);
      this.game.save.saveProfile();
      return { ok: true, msg: `Purchased ${C.name}` };
    } finally { this._busy = false; }
  }
  /* repeatable supply packs (from the Part 1 shop) go to the Stash */
  buyPack(id) {
    const P = SUPPLY_PACKS.find((x) => x.id === id), cur = this.sys.currency;
    if (!P) return { error: 'Unknown pack' };
    if (!cur.pay(P.price, 'supplies', P.name)) return { error: 'Not enough currency' };
    const st = this.game.save.profile.stash;
    for (const k in P.items) st[k] = (st[k] || 0) + P.items[k];
    this.game.save.saveProfile();
    return { ok: true, msg: `Purchased ${P.name} — added to your Stash` };
  }
}

class CollectionManager {
  constructor(sys) { this.sys = sys; }
  list() {
    return COLLECTIONS.map((K) => {
      const items = COSMETICS.filter(K.filter), have = items.filter((C) => this.sys.cos.has(C.id)).length;
      return { ...K, items, have, total: items.length, pct: items.length ? have / items.length : 0, complete: items.length > 0 && have === items.length, claimed: !!this.sys.p.claimed['col:' + K.id] };
    });
  }
  total() { const n = this.sys.cos.count(); return { have: n, total: COSMETICS.length, pct: n / COSMETICS.length }; }
  claim(id) {
    const K = this.list().find((k) => k.id === id);
    if (!K) return { error: 'Unknown collection' };
    if (!K.complete) return { error: `Collect all ${K.total} items first (${K.have}/${K.total})` };
    const r = this.sys.reward('col:' + id, { ...K.reward, badge: id }, `${K.icon} ${K.name} complete`);
    return r;
  }
}

class DailyRewardManager {
  constructor(sys) { this.sys = sys; this.game = sys.game; }
  get d() { return this.sys.p.daily; }
  /* migrate Part 1 daily data ({streak,lastClaim}) once */
  migrate() {
    const old = this.game.save.profile.daily, d = this.d;
    if (!d.migrated) { d.migrated = true; if (old && old.lastClaim) { d.last = old.lastClaim; d.streak = old.streak || 0; d.pos = old.streak || 0; d.lastTs = Date.now() - 864e5; } }
  }
  _yesterday() { const y = new Date(); y.setDate(y.getDate() - 1); return COS_DAY(y); }
  available() { return this.d.last !== COS_DAY() && Date.now() >= (this.d.lastTs || 0) - 60000; }
  index() { return this.d.pos % DAILY_CALENDAR.length; }
  dayNumber() { return this.index() + 1; }
  rewardFor(i) { return DAILY_CALENDAR[i % DAILY_CALENDAR.length]; }
  nextStreak() { return this.d.last === this._yesterday() ? this.d.streak + 1 : 1; }
  /* claim today's reward. Online: the server records the claim date first (stops clock tricks); offline: device clock, never backwards */
  async claim() {
    if (this._busy) return { error: 'Claim in progress' };
    if (!this.available()) return { error: 'Already claimed today — come back tomorrow' };
    this._busy = true;
    try {
      const n = this.game.net;
      if (n && n.online) { try { await n.request('daily_claim', { day: COS_DAY() }); } catch (e) { return { error: e.message || 'The server refused the claim' }; } }
      if (!this.available()) return { error: 'Already claimed today' };
      const d = this.d, idx = this.index(), r = { ...this.rewardFor(idx) };
      const streak = this.nextStreak();
      d.last = COS_DAY(); d.lastTs = Date.now(); d.pos++; d.streak = streak; d.best = Math.max(d.best || 0, streak);
      // the old data stays in step so Parts 1–13 code that reads it keeps working
      this.game.save.profile.daily = { streak, lastClaim: d.last };
      if (r.cosmetic && this.sys.cos.has(r.cosmetic)) { r.gems = (r.gems || 0) + DAILY_DUPLICATE_GEMS; r.note = `${COSMETIC_BY_ID[r.cosmetic].name} already owned → ◆ ${DAILY_DUPLICATE_GEMS}`; delete r.cosmetic; }
      const res = this.sys.reward(`daily:${d.pos}:${d.lastTs}`, r, `Daily reward — day ${idx + 1}`);
      const bonus = DAILY_STREAK_BONUS[streak];
      if (bonus) this.sys.reward(`streak:${d.last}:${streak}`, bonus, `${streak}-day streak bonus`);
      d.history.unshift({ at: Date.now(), day: idx + 1, streak, lines: res.lines || [] });
      if (d.history.length > 60) d.history.length = 60;
      this.game.save.saveProfile();
      return { ok: true, day: idx + 1, streak, lines: [...(res.lines || []), ...(bonus ? [`🔥 Streak bonus ◆ ${bonus.gems}`] : [])], reward: r };
    } finally { this._busy = false; }
  }
}

class SeasonalEventManager {
  constructor(sys) { this.sys = sys; this.game = sys.game; }
  md(d = new Date()) { return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  isActive(S, d = new Date()) { const m = this.md(d); return S.from <= S.to ? m >= S.from && m <= S.to : m >= S.from || m <= S.to; }
  instanceId(S, d = new Date()) { const y = d.getFullYear(), m = this.md(d); return `${S.id}_${S.from > S.to && m <= S.to ? y - 1 : y}`; }
  active(d = new Date()) { return SEASONS.filter((S) => this.isActive(S, d)); }
  /* progress only counts from the moment the season starts for this player (a snapshot of the statistics) */
  inst(S) {
    const id = this.instanceId(S), st = this.game.save.profile.stats || {};
    let I = this.sys.p.seasons[id];
    if (!I) { I = this.sys.p.seasons[id] = { base: {}, done: {}, started: Date.now() }; for (const m of S.missions) I.base[m.stat] = st[m.stat] || 0; }
    for (const m of S.missions) if (I.base[m.stat] === undefined) I.base[m.stat] = st[m.stat] || 0;
    return I;
  }
  progress(S, m) { const I = this.inst(S); return Math.max(0, Math.min(m.goal, Math.floor((this.game.save.profile.stats[m.stat] || 0) - I.base[m.stat]))); }
  claimMission(sid, mid) {
    const S = SEASONS.find((x) => x.id === sid);
    if (!S || !this.isActive(S)) return { error: 'This season is not running' };
    const m = S.missions.find((x) => x.id === mid), I = this.inst(S);
    if (!m) return { error: 'Unknown mission' };
    if (I.done[mid]) return { error: 'Already claimed' };
    if (this.progress(S, m) < m.goal) return { error: `Not finished yet (${this.progress(S, m)}/${m.goal})` };
    I.done[mid] = Date.now();
    return this.sys.reward(`season:${this.instanceId(S)}:${mid}`, m.reward, `${S.icon} ${S.name}: ${m.label}`);
  }
  claimFinal(sid) {
    const S = SEASONS.find((x) => x.id === sid);
    if (!S || !this.isActive(S)) return { error: 'This season is not running' };
    const I = this.inst(S);
    if (I.final) return { error: 'Already claimed' };
    if (!S.missions.every((m) => I.done[m.id])) return { error: 'Claim every event mission first' };
    I.final = Date.now();
    return this.sys.reward(`season:${this.instanceId(S)}:final`, { gems: S.final.gems, cosmetics: S.final.cosmetics }, `${S.icon} ${S.name} complete`);
  }
  summary(S) { const I = this.inst(S); const done = S.missions.filter((m) => I.done[m.id]).length; return { done, total: S.missions.length, final: !!I.final }; }
  /* when a season item can be earned next */
  nextWindow(S) { return this.isActive(S) ? 'running now' : `returns ${S.from.replace('-', '/')}`; }
}

class EmoteManager {
  constructor(sys) { this.sys = sys; this.game = sys.game; this.cool = 0; }
  wheel() { return this.sys.p.wheel.filter((e) => EMOTES[e]); }
  /* why an emote can't be played right now (animation conflicts) */
  blocked() {
    const g = this.game, P = g.player;
    if (['lobby', 'store', 'character'].includes(g.state)) return null;
    if (g.state !== 'game' || !P) return 'Not now';
    if (P.dead) return 'You are down';
    if (g.vehicles && g.vehicles.driving) return 'Not while driving';
    if (P.inWater) return 'Not while swimming';
    if (P.sitting) return 'Not while sitting on furniture';
    if (g.building && g.building.active) return 'Not in build mode';
    if (P.gathering) return 'Not while gathering';
    if (!P.onGround) return 'Not in the air';
    return null;
  }
  model() { const g = this.game; return g.state === 'game' ? g.playerModel : g.lobbyChar; }
  play(id) {
    if (!EMOTES[id]) return { error: 'Unknown emote' };
    if (!this.sys.cos.has('emote_' + id)) return { error: 'You do not own this emote' };
    if (this.cool > 0) return { error: 'Wait a moment' };
    const why = this.blocked();
    if (why) return { error: why };
    const m = this.model();
    if (!m || !m.emote(id)) return { error: 'Not now' };
    this.cool = EMOTE_COOLDOWN;
    this.current = id;
    const g = this.game;
    if (g.state === 'game' && g.mp && g.mp.inWorld && g.net.online) g.net.request('emote', { e: id }).catch(() => {});
    g.stats('emotes', 1);
    return { ok: true };
  }
  update(dt) { this.cool = Math.max(0, this.cool - dt); }
}

class CosmeticSystem {
  constructor(game) {
    this.game = game;
    this.db = new CosmeticDatabase();
    this.currency = new CurrencyManager(this);
    this.cos = new CosmeticManager(this);
    this.equip = new CosmeticEquipmentManager(this);
    this.store = new StoreManager(this);
    this.collections = new CollectionManager(this);
    this.daily = new DailyRewardManager(this);
    this.seasons = new SeasonalEventManager(this);
    this.emotes = new EmoteManager(this);
    this.ui = null; // StoreUI sets itself here
    this._t = 0;
    this.load();
  }
  get p() { const pr = this.game.save.profile; if (!pr.cos || !pr.cos.daily) this.load(); return pr.cos; } // a replaced / reset profile is rebuilt safely
  /* create / repair / migrate profile.cos (after a profile reset too) */
  load() {
    const pr = this.game.save.profile;
    const def = { v: 1, owned: {}, eq: {}, wheel: COS_DEFAULT_WHEEL.slice(), claimed: {}, history: [], fresh: [], seasons: {}, npc: {}, chapter: 0, badges: [], daily: { pos: 0, streak: 0, best: 0, last: null, lastTs: 0, history: [] } };
    if (!pr.cos || typeof pr.cos !== 'object') pr.cos = {};
    const p = pr.cos;
    for (const k in def) if (p[k] === undefined || typeof p[k] !== typeof def[k] || Array.isArray(def[k]) !== Array.isArray(p[k])) p[k] = JSON.parse(JSON.stringify(def[k]));
    for (const k in def.daily) if (p.daily[k] === undefined) p.daily[k] = JSON.parse(JSON.stringify(def.daily[k]));
    for (const id in p.owned) if (!COSMETIC_BY_ID[id] || !p.owned[id] || typeof p.owned[id] !== 'object') delete p.owned[id];
    p.fresh = p.fresh.filter((id) => COSMETIC_BY_ID[id]);
    this.currency.sanitize();
    // Parts 1–13 shop ownership becomes cosmetics ownership (one record each)
    const old = pr.owned || {};
    for (const id of old.outfits || []) if (COSMETIC_BY_ID[id] && !p.owned[id]) p.owned[id] = { at: Date.now(), src: 'Shop (earlier)' };
    for (const a of old.accessories || []) if (COSMETIC_BY_ID['acc_' + a] && !p.owned['acc_' + a]) p.owned['acc_' + a] = { at: Date.now(), src: 'Shop (earlier)' };
    this.daily.migrate();
    // no fake ownership: items earned by a condition must still match real progress (levels, achievements and
    // statistics never go down), so a hand-edited record is dropped. Bought / rewarded items keep their record.
    const X = this.cos.ctx();
    for (const id in p.owned) { const v = this.cos.value(COSMETIC_BY_ID[id], X); if (v && v[0] < v[1]) delete p.owned[id]; }
    this.equip.sanitize();
    this.cos.dirty = true;
  }
  log(kind, text) { this.p.history.unshift({ at: Date.now(), kind, text }); if (this.p.history.length > 200) this.p.history.length = 200; }
  changed(save) { if (save) this._save = true; if (this.ui) this.ui.changed(); }
  refreshPreview() { if (this.ui) this.ui.refreshModel(); }
  /* send the equipped look to the server (validated there) — only when it changes */
  syncSoon() { clearTimeout(this._syncT); this._syncT = setTimeout(() => this.syncMP(), 300); }
  payload() {
    return { owned: Object.keys(this.p.owned).slice(0, 400), eq: { ...this.p.eq }, wheel: this.p.wheel.slice() };
  }
  syncMP() {
    const n = this.game.net;
    if (!n || !n.online) return;
    const pl = this.payload(), key = JSON.stringify(pl);
    if (key === this._lastSync) return;
    this._lastSync = key;
    n.request('cos_set', pl).then((r) => { this.serverEq = r && r.eq; }).catch(() => { this._lastSync = null; });
  }
  /* one place for profile-level rewards (daily, seasons, collections): paid once per key, saved immediately */
  reward(key, r, label) {
    if (!r) return { error: 'No reward' };
    if (this.p.claimed[key]) return { error: 'Reward already claimed' };
    this.p.claimed[key] = Date.now();
    const g = this.game, lines = [], cur = this.currency;
    if (r.coins) { const n = cur.add('coins', r.coins, 'reward', { key: 'c:' + key, note: label }); if (n) lines.push(`◉ ${n}`); }
    if (r.gems) { const n = cur.add('gems', r.gems, 'reward', { key: 'g:' + key, note: label }); if (n) lines.push(`◆ ${n}`); }
    if (r.xp) { const n = g.prog.xp.add(r.xp, 'rewards', { key: 'xp:' + key }); if (n) lines.push(`⭐ ${n} XP`); }
    for (const id of [r.cosmetic, ...(r.cosmetics || [])].filter(Boolean)) {
      const C = COSMETIC_BY_ID[id];
      if (!C) continue;
      if (this.cos.grant(id, label || 'Reward')) lines.push(`${C.icon} ${C.name}`);
      else { const n = cur.add('gems', 20, 'reward', { key: 'dup:' + key + ':' + id, note: `${C.name} already owned` }); if (n) lines.push(`◆ ${n} (${C.name} already owned)`); }
    }
    if (r.items) {
      const inGame = g.state === 'game' && g.inventory.canAdd(r.items);
      if (inGame) g.inventory.addItems(r.items); else { const st = g.save.profile.stash; for (const k in r.items) st[k] = (st[k] || 0) + r.items[k]; }
      lines.push(...Object.entries(r.items).map(([k, n]) => `${n}× ${ITEMS[k] ? ITEMS[k].name : k}${inGame ? '' : ' (Stash)'}`));
    }
    if (r.badge && !this.p.badges.includes(r.badge)) { this.p.badges.push(r.badge); lines.push('🎖 Collection badge'); }
    if (r.note) lines.push(r.note);
    this.log('reward', `${label}: ${lines.join(', ')}`);
    g.save.saveProfile();
    if (this.ui) this.ui.rewardToast(label, lines);
    this.changed(true);
    return { ok: true, lines };
  }
  /* ---------------- gem earning hooks (called by the game systems) ---------------- */
  gems(n, src, key, note, cap) { const got = this.currency.add('gems', n, src, { key, note, cap }); if (got && this.ui) this.ui.earned(got, note); return got; }
  onNewDay(day) {
    const u = this.game.worldUid;
    this.gems(GEM_SOURCES.day, 'day', `day:${u}:${day}`, `Survived day ${day - 1}`, GEM_SOURCES.caps.day);
    const m = GEM_SOURCES.dayMilestones[day - 1];
    if (m) this.gems(m, 'milestone', `daymile:${u}:${day - 1}`, `Day ${day - 1} milestone`);
    this.cos.dirty = true;
  }
  onChapter(n) { if (n > (this.p.chapter || 0)) this.p.chapter = n; this.gems(GEM_SOURCES.chapter, 'chapter', 'chapter:' + n, `Story chapter ${n}`); this.cos.dirty = true; }
  onIsland(id) { this.gems(GEM_SOURCES.island, 'island', 'island:' + id, `First visit: ${(ISLANDS.find((i) => i.id === id) || {}).name || id}`); this.cos.dirty = true; }
  onIslandExplored(id) { this.gems(GEM_SOURCES.islandComplete, 'island', 'explored:' + id, `Explored all of ${(ISLANDS.find((i) => i.id === id) || {}).name || id}`); this.cos.dirty = true; }
  onSecret(loc, isl) { this.gems(GEM_SOURCES.secret, 'discovery', `secret:${isl}:${loc}`, 'Hidden location found'); }
  onLevel(L) { this.gems(GEM_SOURCES.levelUp, 'level', 'level:' + L, `Level ${L}`); this.cos.dirty = true; }
  onNpcLevel(npc, lvl) { if (lvl > (this.p.npc[npc] || 0)) this.p.npc[npc] = lvl; this.gems(GEM_SOURCES.npcLevel, 'npc', `npc:${npc}:${lvl}`, `${(NPC_DEFS.find((n) => n.id === npc) || {}).name || npc}: ${FRIEND_LEVELS[lvl].name}`); this.cos.dirty = true; }
  onEvent(type) { this.gems(GEM_SOURCES.event, 'event', null, `World event: ${(EVENT_TYPES[type] || {}).name || type}`, GEM_SOURCES.caps.event); }
  onStat(key) {
    this.cos.dirty = true;
    const st = this.game.save.profile.stats || {};
    const steps = key === 'structures' ? [GEM_SOURCES.buildEvery, GEM_SOURCES.buildGems, 'build'] : key === 'upgrades' ? [GEM_SOURCES.upgradeEvery, GEM_SOURCES.upgradeGems, 'upgrade'] : null;
    if (!steps) return;
    const reached = Math.floor((st[key] || 0) / steps[0]);
    for (let k = Math.max(1, reached - 2); k <= reached; k++) this.gems(steps[1], 'building', `${steps[2]}:${k}`, `${k * steps[0]} ${key === 'structures' ? 'structures built' : 'upgrades'}`);
  }
  /* gems for rewards paid by the Part 9 RewardManager (world ledger keys keep them unique) */
  gemsForReward(key, r, opts = {}) {
    if (r.gems) return this.gems(r.gems, 'reward', 'rwg:' + this.game.worldUid + ':' + key, key);
    if (key.startsWith('daily:')) return this.gems(GEM_SOURCES.dailyMission, 'daily mission', 'rwg:' + this.game.worldUid + ':' + key, 'Daily mission', GEM_SOURCES.caps.dailyMission);
    if (key.startsWith('group:')) return this.gems(GEM_SOURCES.groupMission, 'group mission', 'rwg:' + key, 'Group mission', GEM_SOURCES.caps.groupMission);
    if (key.startsWith('ending:')) return this.gems(GEM_SOURCES.ending, 'ending', 'rwg:' + key, 'Story ending');
    if (opts.npc && opts.reason === 'quest') return this.gems(GEM_SOURCES.npcQuest, 'npc quest', 'rwg:' + this.game.worldUid + ':' + key, 'Helped an NPC survivor', GEM_SOURCES.caps.npcQuest);
    return 0;
  }
  update(dt) {
    this.emotes.update(dt);
    this._t -= dt;
    if (this._t <= 0) {
      this._t = 1;
      if (((this._n = (this._n || 0) + 1) % 5) === 0) this.cos.dirty = true;
      this.cos.check();
      if (this._save) { this._save = false; this.game.save.saveProfile(); }
    }
  }
}

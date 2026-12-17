/* =========================================================
   NPCLifeManager (Part 19): the inner life of the camp NPCs.
   It extends the existing NPCManager (Parts 4–10) — same NPCs,
   same models, friendship, shops and quests — with:
   - a village: cabins with beds, tables, chairs and chests,
     a camp kitchen, pantry and market stall
   - professions and a daily routine per NPC (wake, eat, work,
     market, social, rest, sleep) shaped by time and weather
   - lightweight needs: hunger, energy, rest, safety, work status
   - real work: collectors chop/mine real resource nodes, fishers
     fish, cooks cook, farmers tend plots, repair workers and
     builders fix and finish structures — using the assigned
     storage and the existing rules, with daily caps
   - NPC↔NPC conversations, greetings to other players and clan
     members, reactions to weather, night, danger, raids, clan
     news, building damage, food shortages and finished missions
   - memory of verified events and a camp reputation
   - NPC requests (missions) on the existing quest engine
   - distance-based update rates and a cap on fully active NPCs
   Owned by GameManager as game.npcLife.
   ========================================================= */
// Part 19 settlers join the NPC definitions and every island's camp
for (const d of NPC_SETTLERS) if (!NPC_DEFS.some((x) => x.id === d.id)) NPC_DEFS.push(d);
for (const k in ISLAND_CONTENT) for (const d of NPC_SETTLERS) if (ISLAND_CONTENT[k].npcs && !ISLAND_CONTENT[k].npcs.includes(d.id)) ISLAND_CONTENT[k].npcs.push(d.id);

class NPCLifeManager {
  constructor(game) {
    this.game = game;
    this.village = null;
    this.pantry = {};
    this.requests = [];
    this.news = null;
    this.chats = [];
    this.t = 0; this.slowT = 0; this.chatT = 10; this.remoteT = 0;
    this.stats = { full: 0, mid: 0, far: 0 };
    this.lastClock = null;
    this.hours = 0;
    this.taken = new Map(); // resource node id → NPC id (two NPCs never chop the same tree)
    this.props = []; this.cols = []; this.surfs = []; this.active = new Set(); this.env = { threats: [] };
    const n = game.net;
    if (n && n.on) n.on('tw_end', (d) => { if (d && d.text) this.news = { text: d.text, day: this.game.dayNight.day }; });
    if (n && n.on) n.on('npc_stock', (d) => { const npc = this.N.get(d.npc); if (npc) for (const st of npc.stock) if (d.items[st.item] !== undefined) st.qty = d.items[st.item]; });
  }
  get N() { return this.game.npcs; }
  get mobile() { return !!(this.game.touch && this.game.touch.active); }
  get shared() { return !!(this.game.mp && this.game.mp.inWorld); }
  profOf(n) { return NPC_PROFESSION_OF[n.id] || n.def.profession || 'guide'; }
  P(n) { return NPC_PROFESSIONS[this.profOf(n)] || NPC_PROFESSIONS.guide; }
  hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
  /* ------------------------------------------------ appearance (NPCManager._spawnOne asks for it) */
  lookFor(def) {
    const isl = this.game.world && this.game.world.def ? this.game.world.def.id : 'desert', K = NPC_CLIMATE_LOOK[isl] || {};
    const h = this.hash(def.id);
    const hairs = ['short', 'buzz', 'long', 'bun', 'ponytail', 'bob', 'locs'];
    const c = { hat: K.hat || null, hatCol: K.hatCol, jacket: K.jacket ?? null, jacketStyle: K.jacketStyle, gloves: K.gloves ?? null };
    if (def.hair) c.hair = def.hair; else if (NPC_SETTLERS.every((s) => s.id !== def.id) && h % 3 === 0) c.hair = hairs[h % hairs.length];
    if (def.look && def.look[2] && def.look[2] !== 'none' && !K.jacket) c.hat = null; // keep their own straw hat / cap / goggles
    for (const k in c) if (c[k] == null) delete c[k];
    const look = { c };
    if (def.skin) look.skin = def.skin;
    if (K.goggles) look.goggles = true;
    return look;
  }
  /* ------------------------------------------------ village (cabins with furniture, kitchen, pantry, market) */
  buildVillage(camp, prop) {
    const g = this.game, W = g.world, M = g.models;
    const cabins = [], c = camp;
    const flat = (x, z, r) => { let lo = 1e9, hi = -1e9; for (let i = -r; i <= r; i += r / 2) for (let j = -r; j <= r; j += r / 2) { const h = W.heightAt(x + i, z + j); lo = Math.min(lo, h); hi = Math.max(hi, h); } return [lo, hi]; };
    const want = 5;
    const blocked = (x, z) => [...W.nearbyColliders(x, z, 4)].some((col) => col.active !== false && (col.type === 'circle' ? Math.hypot(col.x - x, col.z - z) - col.r < 2.9 : Math.hypot(col.x - x, col.z - z) < 3.5 + Math.hypot(col.hw, col.hd)));
    for (let ring = 0; ring < 8 && cabins.length < want; ring++) {
      for (let k = 0; k < 48 && cabins.length < want; k++) {
        const a = (k / 48) * Math.PI * 2 + ring * 0.07, r = 13 + ring * 3;
        const x = c[0] + Math.cos(a) * r, z = c[2] + Math.sin(a) * r;
        const [lo, hi] = flat(x, z, 3);
        if (lo < 0.6 || hi - lo > 1.3) continue;
        if (cabins.some((o) => Math.hypot(o.pos[0] - x, o.pos[2] - z) < 7.5)) continue;
        if (blocked(x, z)) continue;
        if ((this.N.props || []).some((pr) => Math.hypot(pr.pos[0] - x, pr.pos[2] - z) < 4)) continue;
        if (W.locations.some((l) => !l.camp && Math.hypot(l.pos[0] - x, l.pos[2] - z) < (l.radius || 8) + 3)) continue;
        if (Math.hypot(W.spawn[0] - x, W.spawn[2] - z) < 6) continue;
        const y = (lo + hi) / 2 + 0.05, yaw = Math.atan2(c[0] - x, c[2] - z);
        cabins.push({ pos: [x, y, z], yaw, beds: [], idx: cabins.length });
      }
    }
    const L2W = (cb, lx, lz, dy = 0) => { const co = Math.cos(cb.yaw), si = Math.sin(cb.yaw); return [cb.pos[0] + lx * co + lz * si, cb.pos[1] + dy, cb.pos[2] - lx * si + lz * co]; };
    for (const cb of cabins) {
      const add = (key, fn, lx, lz, ry = 0, dy = 0.1) => { const p = L2W(cb, lx, lz, dy); const nd = new Node(M.get(key, fn), { pos: p, rot: [0, cb.yaw + ry, 0] }); W.root.add(nd); this.props.push(nd); return p; };
      add('npcCabin' + (cb.idx % 3), () => Models.npcCabin(cb.idx), 0, 0, 0, 0);
      const b1 = add('bed', () => Models.bed(), -1.6, -0.75), b2 = add('bed', () => Models.bed(), 1.6, -0.75);
      add('table', () => Models.table(), 0, 0.75);
      const ch1 = add('chair', () => Models.chair(), -1.0, 0.75, Math.PI / 2), ch2 = add('chair', () => Models.chair(), 1.0, 0.75, -Math.PI / 2);
      const chest = add('chest', () => Models.chest(), 0, -1.75, 0);
      add('rug', () => Models.rug(), 0, -0.2);
      // beds: lie along the bed (head at the back wall); chairs face the table
      cb.beds = [{ pos: [b1[0], cb.pos[1] + 0.68, b1[2]], yaw: cb.yaw, chair: { pos: ch1, yaw: cb.yaw + Math.PI / 2 } }, { pos: [b2[0], cb.pos[1] + 0.68, b2[2]], yaw: cb.yaw, chair: { pos: ch2, yaw: cb.yaw - Math.PI / 2 } }];
      cb.chest = L2W(cb, 0, -1.15, 0.1); cb.inside = L2W(cb, 0, 0.2, 0.1); cb.door = L2W(cb, 0, 3.4, 0);
      cb.door[1] = W.heightAt(cb.door[0], cb.door[2]);
      // walls block the player (open front); the floor is walkable
      const wall = (lx, lz, hw, hd) => { const p = L2W(cb, lx, lz); this.cols.push(W.addCollider({ type: 'box', x: p[0], z: p[2], hw, hd, rot: cb.yaw, y0: cb.pos[1] - 1, y1: cb.pos[1] + 3 })); };
      wall(0, -2.2, 2.6, 0.12); wall(-2.5, 0, 0.12, 2.25); wall(2.5, 0, 0.12, 2.25); wall(-2.0, 2.2, 0.42, 0.12); wall(2.0, 2.2, 0.42, 0.12);
      this.surfs.push(W.addSurface({ x: cb.pos[0], z: cb.pos[2], hw: 2.45, hd: 2.15, rot: cb.yaw, top: cb.pos[1] + 0.12, active: true }));
    }
    // kitchen by the fire, pantry, prep table and the market awning over the trading table
    const at = (dx, dz) => { const x = c[0] + dx, z = c[2] + dz; return [x, W.heightAt(x, z), z]; };
    prop('cookingPot', () => Models.cookingPot(), at(0.9, 0.9), 0.4, null);
    prop('pantry', () => Models.pantry(), at(3.6, -2.6), -0.6, 0.6);
    prop('prepStation', () => Models.prepStation(), at(-3.4, -2.4), 0.6, 0.6);
    prop('marketAwning', () => Models.marketAwning(), at(6.3, 3.3), 0.3, null);
    this.village = { cabins, kitchen: at(1.6, 1.7), pantry: at(3.0, -1.9), stall: at(6.2, 2.0), board: at(-2.4, 1.6), ring: Array.from({ length: 8 }, (_, i) => at(Math.cos((i / 8) * Math.PI * 2) * 10, Math.sin((i / 8) * Math.PI * 2) * 10)) };
    this.shore = null;
  }
  clearVillage() {
    const W = this.game.world;
    if (this.cols) for (const col of this.cols) { col.active = false; const i = W.colliders.indexOf(col); if (i >= 0) W.colliders.splice(i, 1); for (const k of col._cells || []) { const a = W.grid.get(k); if (a) { const j = a.indexOf(col); if (j >= 0) a.splice(j, 1); } } }
    if (this.surfs) for (const s of this.surfs) W.removeSurface(s);
    if (this.props) for (const p of this.props) if (p.parent) p.parent.remove(p);
    this.cols = []; this.surfs = []; this.props = []; this.village = null; this.chats = []; this.taken.clear();
  }
  /* homes: the first NPCs get cabin beds (2 per cabin), the others keep their camp shelter spot */
  assignHomes() {
    const V = this.village; if (!V) return;
    let k = 0;
    for (const n of this.N.npcs) {
      const cb = V.cabins[Math.floor(k / 2)];
      if (cb) { const b = cb.beds[k % 2]; n.life.home = { cabin: cb.idx, bed: b.pos, bedYaw: b.yaw, chair: b.chair.pos, chairYaw: b.chair.yaw, door: cb.door, inside: cb.inside, chest: cb.chest }; }
      else n.life.home = { cabin: -1, bed: n.spots.home, bedYaw: 0, chair: n.spots.sitPos, chairYaw: 0, door: null, inside: null, chest: null };
      k++;
    }
  }
  /* ------------------------------------------------ per-NPC state (saved with the NPC) */
  attach(n, saved) {
    const s = saved || {};
    n.life = {
      prof: this.profOf(n), offset: ((this.hash(n.id) % 7) - 3) * 0.25,
      needs: { hunger: 80, energy: 85, rest: 80, safety: 100, ...(s.needs || {}) },
      mem: { helped: 0, quests: 0, trades: 0, hits: 0, refused: 0, last: [], ...(s.mem || {}) },
      assign: s.assign || null, work: { day: 0, done: 0, ...(s.work || {}) },
      act: 'idle', status: '', carry: {}, job: null, lineT: 0, said: {}, chatCd: 0, hitT: 0, greetR: {},
    };
    if (!Array.isArray(n.life.mem.last)) n.life.mem.last = [];
  }
  save(n) { const L = n.life; return L ? { needs: L.needs, mem: L.mem, assign: L.assign, work: { day: L.work.day, done: L.work.done } } : null; }
  restoreCamp(d) {
    d = d || {};
    this.pantry = d.pantry && typeof d.pantry === 'object' ? { ...d.pantry } : { ...NPC_PANTRY_START };
    this.news = d.news || null;
    this.requests = Array.isArray(d.requests) ? d.requests.filter((q) => q && /^nr_/.test(q.id)) : [];
    this.reqSeq = d.reqSeq || 0;
    for (const q of this.requests) if (!QUESTS.some((x) => x.id === q.id)) QUESTS.push(q);
  }
  saveCamp() { return { pantry: this.pantry, news: this.news, requests: this.requests, reqSeq: this.reqSeq || 0 }; }
  /* ------------------------------------------------ helpers */
  pantryFood() { let k = 0; for (const id in this.pantry) if (ITEMS[id] && ITEMS[id].props && ITEMS[id].props.eat && !NPC_COOK[id]) k += this.pantry[id]; return k; }
  pantryTotal() { let k = 0; for (const id in this.pantry) k += this.pantry[id]; return k; }
  pantryAdd(items) { let room = NPC_PANTRY_CAP - this.pantryTotal(), added = 0; for (const [id, q0] of Object.entries(items)) { const q = Math.min(q0, room); if (q > 0) { this.pantry[id] = (this.pantry[id] || 0) + q; room -= q; added += q; } } return added; }
  pantryTake(id, q = 1) { if ((this.pantry[id] || 0) < q) return false; this.pantry[id] -= q; if (!this.pantry[id]) delete this.pantry[id]; return true; }
  storageOf(n) { const a = n.life.assign; if (!a) return null; const s = this.game.building.byId.get(a.storage); return s && s.done && s.storage ? s : null; }
  say(n, key, vars) {
    const arr = typeof key === 'string' ? NPC_LINES[key] : key;
    if (!arr) return;
    const now = performance.now();
    if (now < n.life.lineT) return;
    n.life.lineT = now + 18000;
    let t = Array.isArray(arr) ? arr[Math.floor(Math.random() * arr.length)] : arr;
    for (const k in vars || {}) t = t.split('{' + k + '}').join(vars[k]);
    this.N._say(n, t, 4);
  }
  remember(n, kind, text) {
    const m = n.life.mem;
    if (kind in m && typeof m[kind] === 'number') m[kind]++;
    m.last.push({ k: kind, t: String(text).slice(0, 80), d: this.game.dayNight.day });
    if (m.last.length > 8) m.last.shift();
  }
  score(n) { const m = n.life.mem; return n.friend + 6 * m.quests + 3 * m.helped + Math.min(10, m.trades) - 10 * m.hits - 4 * m.refused; }
  attitude(n) { const s = this.score(n); return s >= 45 ? 'friendly' : s >= 0 ? 'neutral' : 'wary'; }
  campRep() { const L = this.N.npcs.filter((n) => n.life); if (!L.length) return { score: 0, label: 'Unknown' }; const s = Math.round(L.reduce((a, n) => a + this.score(n), 0) / L.length); return { score: s, label: s >= 45 ? 'Respected' : s >= 15 ? 'Welcome' : s >= 0 ? 'Newcomer' : 'Distrusted' }; }
  memoryLine(n) {
    const m = n.life.mem, last = m.last[m.last.length - 1];
    if (!last) return null;
    const R = NPC_LINES.remember;
    if (last.k === 'hits') return R.hit;
    if (last.k === 'quests') return R.quest.replace('{q}', last.t);
    if (last.k === 'helped') return R.helped;
    if (last.k === 'trades') return R.trade;
    return null;
  }
  /* ------------------------------------------------ routine */
  block(n) {
    const h = (this.game.dayNight.time - n.life.offset + 24) % 24, R = n.life.prof === 'guard' ? NPC_ROUTINE_NIGHT : NPC_ROUTINE;
    let b = R[0][1];
    for (const [s, a] of R) if (h >= s) b = a;
    return b;
  }
  weatherKind() {
    const W = this.game.weather; if (!W || !W.type) return null;
    const t = W.type;
    if (t === 'storm' || t === 'snowstorm') return 'storm';
    if (t === 'ashfall') return 'ash';
    if (t === 'rain' || t === 'drizzle') return 'rain';
    if (t === 'snow') return 'cold';
    if (t === 'heatwave') return 'heat';
    return null;
  }
  raidActive() { const D = this.game.defense; if (!D) return false; return !!(D.raid || (D.pvp && D.pvp.status === 'active') || (D.alertUntil && D.alertUntil > this.game.time)); }
  threats() {
    const V = this.village, Wl = this.game.wildlife;
    if (!V || !Wl || !Wl.list) return [];
    const c = this.N.camp;
    return Wl.list.filter((e) => e.S && (e.S.type === 'predator' || e.S.type === 'enemy') && e.state !== 'dead' && e.state !== 'flee' && V3.dist2D(e.pos, c) < 26);
  }
  /* ------------------------------------------------ performance: update tier per NPC */
  tier(n, dist) {
    const near = this.mobile ? NPC_CFG.mobileNear : NPC_CFG.near, mid = this.mobile ? NPC_CFG.mobileMid : NPC_CFG.mid;
    if (dist <= near && this.active.has(n)) return 0;
    if (dist <= mid) return 1;
    if (dist <= NPC_CFG.far) return 2;
    return 3;
  }
  /* global work once per frame: clock, needs (1 Hz), active set, reactions, chats, remote greetings */
  frame(dt) {
    const g = this.game, D = g.dayNight;
    if (this.lastClock === null) this.lastClock = D.day * 24 + D.time;
    const clk = D.day * 24 + D.time;
    this.hours += Math.max(0, Math.min(6, clk - this.lastClock));
    this.lastClock = clk;
    this.t += dt;
    const p = g.player, list = this.N.npcs;
    // the closest NPCs run full AI (others are simplified)
    this._actT = (this._actT || 0) - dt;
    if (this._actT <= 0 || !this.active) {
      this._actT = 0.5;
      const max = this.mobile ? NPC_CFG.maxActiveMobile : NPC_CFG.maxActive;
      this.active = new Set(list.filter((n) => !n.away).sort((a, b) => V3.dist2D(a.pos, p.pos) - V3.dist2D(b.pos, p.pos)).slice(0, max));
    }
    this.slowT -= dt;
    if (this.slowT <= 0) {
      this.slowT = 1;
      const h = this.hours; this.hours = 0;
      this.env = { weather: this.weatherKind(), night: D.isNight, raid: this.raidActive(), threats: this.threats(), shortage: this.pantryFood() === 0 };
      this._dmgT = (this._dmgT || 0) - 1;
      if (this._dmgT <= 0) { this._dmgT = 10; this.damaged = g.building.structures.filter((s) => s.done && !s.piece.decor && s.maxHp && s.hp < s.maxHp * 0.6 && V3.dist2D(s.pos, this.N.camp || p.pos) < 70); }
      if (this.dayMark !== D.day) { this.dayMark = D.day; this.onNewDay(); }
      for (const n of list) if (n.life && !n.away) this.needs(n, h);
    }
    this.chatT -= dt;
    if (this.chatT <= 0) { this.chatT = NPC_CFG.chatEvery * (0.6 + Math.random() * 0.8); this.startChat(); }
    this.stepChats(dt);
    this.remoteT -= dt;
    if (this.remoteT <= 0) { this.remoteT = 1; this.greetRemotes(); }
  }
  needs(n, h) {
    const L = n.life, N = L.needs, C = NPC_CFG, a = n.act;
    const resting = ['sit', 'eat', 'rest', 'sleep', 'talk'].includes(a) || L.act === 'rest';
    const working = L.act === 'work' && !resting;
    N.hunger = MathU.clamp(N.hunger - C.hunger * h * (working ? 1.3 : 1), 0, 100);
    N.energy = MathU.clamp(N.energy + (resting ? C.energyRest : -(working ? C.energyWork : 3)) * h, 0, 100);
    N.rest = MathU.clamp(N.rest + (a === 'sleep' ? C.restSleep : -C.restAwake) * h, 0, 100);
    const danger = this.env.raid || this.env.threats.some((e) => V3.dist2D(e.pos, n.pos) < 20) || this.env.weather === 'storm';
    N.safety = MathU.clamp(danger ? Math.min(N.safety, this.env.raid ? 25 : 35) : N.safety + C.safetyRecover * h, 0, 100);
  }
  onNewDay() {
    for (const n of this.N.npcs) if (n.life && n.life.work.day !== this.game.dayNight.day) { n.life.work.day = this.game.dayNight.day; n.life.work.done = 0; }
    if (this.news && this.game.dayNight.day - this.news.day > 1) this.news = null;
    this.pruneRequests();
  }
  /* an NPC in the middle of a job keeps at it (no re-deciding) unless something urgent happens */
  busy(n) {
    const L = n.life, J = L.job, E = this.env || {};
    if (!J || L.act !== 'work' || !['collect', 'fish', 'cook', 'farm', 'repair', 'clanhaul', 'haul', 'deliver', 'drive'].includes(J.kind)) return false;
    if (n.act !== 'walk' && !['collect', 'fish', 'cook', 'farm', 'repair'].includes(J.kind) && !(J.kind === 'drive' && J.at)) return false;
    const urgent = J.kind === 'drive' ? false : E.raid || (E.threats || []).some((e) => V3.dist2D(e.pos, n.pos) < 22) || (['storm', 'ash', 'rain'].includes(E.weather) && L.prof !== 'guard') || this.block(n) !== 'work';
    if (urgent) { this.abortJob(n); return false; }
    // interrupted by a greeting or a chat: pick the job back up
    const G = L.goal;
    if (G && !n.chat && n.act !== 'greet' && n.act !== 'walk') {
      if (V3.dist2D(n.pos, G.dest) > 0.6) this.go(n, G.dest, G.then);
      else if (n.act === 'idle' && G.then !== 'idle') n.act = G.then;
    }
    return true;
  }
  /* a job that is interrupted gives back what it took (nothing is lost or created) */
  abortJob(n) {
    const L = n.life, J = L.job;
    if (!J) return;
    if (J.kind === 'cook' && J.raw && !J.cooked) this.pantryAdd({ [J.raw]: 1 });
    if (J.kind === 'collect' && J.node) this.taken.delete(J.node.id);
    L.job = null;
  }
  /* ------------------------------------------------ decisions (NPCManager asks when an NPC is free) */
  decide(n) {
    const L = n.life, E = this.env || {}, C = NPC_CFG, needs = L.needs, P = this.P(n);
    if (this.busy(n)) return;
    if (L.job) this.abortJob(n);
    let b = this.block(n);
    const out = ['work', 'market', 'social'].includes(b);
    // safety first: raids and nearby predators send people indoors (guards respond instead)
    if (E.raid) { if (L.prof === 'guard') return this.guardRaid(n); this.say(n, 'raid'); return this.goHome(n, 'shelter'); }
    const near = (E.threats || []).find((e) => V3.dist2D(e.pos, n.pos) < 22);
    if (near) { if (L.prof === 'guard') return this.guardDrive(n, near); this.say(n, 'danger'); return this.goHome(n, 'flee'); }
    // weather: no outdoor work in storms, heavy rain or ash
    if (E.weather && ['storm', 'ash', 'rain'].includes(E.weather) && out && L.prof !== 'guard' && b !== 'social') { this.say(n, E.weather === 'ash' ? 'ash' : E.weather === 'storm' ? 'storm' : 'rain'); return this.goHome(n, 'shelter'); }
    // needs
    if (b !== 'sleep' && needs.hunger < C.eatBelow) b = 'eat';
    else if (b !== 'sleep' && needs.rest < C.sleepyBelow && L.prof !== 'guard') b = 'sleep';
    else if (out && needs.energy < C.tiredBelow) { this.say(n, 'tired'); b = 'rest'; }
    L.act = b;
    switch (b) {
      case 'sleep': if (E.night && Math.random() < 0.2) this.say(n, 'night'); return this.go(n, L.home.bed, 'sleep');
      case 'wake': { if (Math.random() < 0.3) this.say(n, 'morning'); n.model.cos = { ...(n.model.cos || {}), idle: 'stretch' }; return this.go(n, L.home.inside || n.spots.home, 'idle'); }
      case 'eat': return this.go(n, Math.random() < 0.6 ? L.home.chair : n.spots.sitPos, 'eat');
      case 'work': return this.work(n);
      case 'market': if (L.prof === 'merchant') return this.work(n); return this.go(n, this.jitter(this.village ? this.village.stall : n.spots.work, 2.2), 'idle');
      case 'social': return this.go(n, n.spots.sitPos, 'sit');
      case 'rest': return this.go(n, Math.random() < 0.5 ? L.home.chair : n.spots.sitPos, 'sit');
    }
    return this.go(n, n.spots.work, 'idle');
  }
  jitter(p, r) { const W = this.game.world, x = p[0] + (Math.random() - 0.5) * r, z = p[2] + (Math.random() - 0.5) * r; return [x, W.heightAt(x, z), z]; }
  goHome(n, why) { n.life.act = why; n.run = why === 'flee'; return this.go(n, n.life.home.chair || n.spots.home, why === 'flee' ? 'cower' : 'sit'); }
  /* walk somewhere (through the cabin door when needed, around other cabins) and then do `then` */
  go(n, dest, then) {
    n.life.then = then;
    n.life.goal = dest ? { dest: dest.slice(), then } : null;
    if (!dest) { n.act = then; return; }
    if (V3.dist2D(n.pos, dest) < 0.35) { n.act = this.arrived(n); return; }
    const V = this.village, pts = [];
    if (V) {
      const inCab = V.cabins.find((cb) => V3.dist2D(n.pos, cb.pos) < 2.6), toCab = V.cabins.find((cb) => V3.dist2D(dest, cb.pos) < 2.6);
      if (inCab && inCab !== toCab) pts.push(inCab.door);
      if (toCab && inCab !== toCab) pts.push(toCab.door);
      // detour around cabins that block a straight leg
      const legs = [n.pos, ...pts, dest], out = [];
      for (let i = 1; i < legs.length; i++) {
        const a = legs[i - 1], b = legs[i];
        for (const cb of V.cabins) {
          if (cb === inCab && i === 1) continue;
          if (cb === toCab && i === legs.length - 1) continue;
          const t = this.segHit(a, b, cb.pos, 3.4);
          if (t !== null) { const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L, side = (cb.pos[0] - a[0]) * px + (cb.pos[2] - a[2]) * pz > 0 ? -1 : 1; out.push([cb.pos[0] + px * 4.6 * side, 0, cb.pos[2] + pz * 4.6 * side]); }
        }
        if (i < legs.length - 1) out.push(legs[i]);
      }
      pts.length = 0; pts.push(...out);
    }
    n.path = pts.map((q) => q.slice());
    n.target = dest.slice();
    if (n.path.length) { n.final = n.target; n.target = n.path.shift(); } else n.final = null;
    n.act = 'walk';
  }
  segHit(a, b, c, r) {
    const dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz || 1;
    const t = MathU.clamp(((c[0] - a[0]) * dx + (c[2] - a[2]) * dz) / L2, 0, 1);
    const x = a[0] + dx * t - c[0], z = a[2] + dz * t - c[2];
    return x * x + z * z < r * r && t > 0.02 && t < 0.98 ? t : null;
  }
  /* NPCManager: the walk leg ended — next waypoint or the activity */
  nextLeg(n) {
    if (n.path && n.path.length) { n.target = n.path.shift(); return true; }
    if (n.final) { n.target = n.final; n.final = null; return true; }
    return false;
  }
  arrived(n) {
    const L = n.life, then = L.then || 'idle';
    n.run = false;
    if (then === 'sleep') { n.yaw = L.home.bedYaw; n.pos = L.home.bed.slice(); }
    if (then === 'eat' || then === 'sit') { if (L.home.chair && V3.dist2D(n.pos, L.home.chair) < 0.6) { n.yaw = L.home.chairYaw; n.pos = [L.home.chair[0], L.home.chair[1], L.home.chair[2]]; n.seat = true; } }
    if (then === 'eat') this.eat(n);
    if (L.job && L.job.arrive) { const f = L.job.arrive; L.job.arrive = null; f(); }
    return then;
  }
  eat(n) {
    const L = n.life;
    const food = Object.keys(this.pantry).find((id) => ITEMS[id] && ITEMS[id].props && ITEMS[id].props.eat && !NPC_COOK[id] && this.pantry[id] > 0);
    if (food) { this.pantryTake(food, 1); L.needs.hunger = Math.min(100, L.needs.hunger + NPC_FOOD_RESTORE); L.needs.energy = Math.min(100, L.needs.energy + 10); L.ate = ITEMS[food].name; }
    else { L.hungryNoFood = true; this.say(n, this.env && this.env.shortage ? 'shortage' : 'hungry'); }
  }
  /* ------------------------------------------------ work per profession */
  work(n) {
    const L = n.life, P = this.P(n), g = this.game;
    const capped = P.cap && L.work.done >= P.cap;
    L.status = '';
    if (P.work === 'collect') return capped ? this.idleWork(n, 'Done for today (daily limit reached)') : this.collect(n);
    if (P.work === 'fish') return capped ? this.idleWork(n, 'Done for today (daily limit reached)') : this.fish(n);
    if (P.work === 'cook') return capped ? this.idleWork(n, 'Done for today (daily limit reached)') : this.cook(n);
    if (P.work === 'farm') return capped ? this.idleWork(n, 'Done for today (daily limit reached)') : this.farm(n);
    if (P.work === 'ranch') return capped ? this.idleWork(n, 'Done for today (daily limit reached)') : this.ranch(n); // Part 23/24
    if (P.work === 'repair' || P.work === 'construct') return this.repairWork(n);
    if (P.work === 'patrol') return this.patrol(n);
    if (P.work === 'stall') { L.status = 'Market stall open'; return this.go(n, this.village ? this.village.stall : n.spots.work, 'talk'); }
    if (P.work === 'haul') return this.haul(n);
    L.status = P.work === 'guide' ? 'Advising the camp' : 'Studying the island';
    return this.go(n, this.jitter(this.village ? this.village.board : n.spots.work, 3), 'look');
  }
  idleWork(n, why) { n.life.status = why; return this.go(n, n.spots.work, 'idle'); }
  needAssign(n, why) { n.life.status = why || 'No storage assigned — talk to me: "Work for me"'; return this.go(n, n.spots.work, this.P(n).anim === 'gather' ? 'gather' : 'idle'); }
  deposit(n, items) {
    const st = this.storageOf(n);
    if (!st) return false;
    if (!st.storage.add(items).ok) { n.life.status = 'Blocked: the assigned storage is full'; return false; }
    this.game.inventory.changed && this.game.inventory.changed();
    this.game.stats('npc_work_items', Object.values(items).reduce((a, b) => a + b, 0));
    return true;
  }
  /* collectors: chop / mine REAL nodes near the assigned storage (they regrow on the normal timer) */
  collect(n) {
    const L = n.life, P = this.P(n), R = this.game.resources, st = this.storageOf(n);
    if (!st) return this.needAssign(n);
    const carry = Object.values(L.carry).reduce((a, b) => a + b, 0);
    if (carry >= P.carry || (carry && this._noNode(n, st))) return this.haulHome(n, st);
    const node = this.pickNode(n, P.node, st);
    if (!node) { L.status = `No ${RES_TYPES[P.node] ? RES_TYPES[P.node].label || P.node : P.node} left near the storage (they regrow)`; return carry ? this.haulHome(n, st) : this.go(n, n.spots.work, 'idle'); }
    this.taken.set(node.id, n.id);
    L.status = `${P.label}: ${node.name}`;
    L.job = { kind: 'collect', node, t: 0, arrive: null };
    const stand = this.standNear(node.pos, n.pos, (node.def.radius || 0.5) + 0.9);
    this.go(n, stand, 'gather');
  }
  _noNode(n, st) { return !this.pickNode(n, this.P(n).node, st); }
  pickNode(n, type, st) {
    const R = this.game.resources, c = st.pos;
    let best = null, bd = 45;
    for (const node of R.nodes) {
      if (node.type !== type || !R.available(node) || node.qty <= 0) continue;
      const who = this.taken.get(node.id); if (who && who !== n.id) continue;
      const d = V3.dist2D(node.pos, c);
      if (d < bd) { bd = d; best = node; }
    }
    return best;
  }
  standNear(p, from, r) { const dx = from[0] - p[0], dz = from[2] - p[2], d = Math.hypot(dx, dz) || 1, x = p[0] + (dx / d) * r, z = p[2] + (dz / d) * r; return [x, this.game.world.heightAt(x, z), z]; }
  haulHome(n, st) {
    const L = n.life;
    L.status = 'Carrying goods to the storage';
    n.model.carry = true;
    L.job = { kind: 'haul', t: 0, arrive: () => {
      n.model.carry = false;
      const items = { ...L.carry };
      if (!Object.keys(items).length) return;
      if (this.shared) { L.carry = {}; return; } // shared worlds: the server already stored it when the node was finished
      if (this.deposit(n, items)) { L.carry = {}; L.status = `Delivered ${Object.entries(items).map(([k, v]) => `${v}× ${ITEMS[k].name}`).join(', ')}`; }
    } };
    this.go(n, this.standNear(st.pos, n.pos, 1.3), 'idle');
  }
  /* called every work tick while the NPC stands at its job (NPCManager → tick) */
  workStep(n, dt) {
    const L = n.life, J = L.job, P = this.P(n);
    if (!J || L.act !== 'work') return;
    J.t += dt;
    if (J.kind === 'collect' && n.act === 'gather') {
      const node = J.node, R = this.game.resources;
      if (!R.available(node) || node.qty <= 0) { this.taken.delete(node.id); L.job = null; n.wait = 0; return; }
      if (J.t < 2.6) return;
      J.t = 0;
      if (this.shared) {
        // shared world: the finished node and the deposit are checked by the server
        J.hits = (J.hits || 0) + 1; node.shake = 0.25; R.shaking.add(node);
        if (J.hits < 4 || J.sent) return;
        J.sent = true;
        const st = this.storageOf(n);
        this.game.net.request('npc_work', { npc: n.id, prof: L.prof, kind: 'collect', node: node.id, storage: st ? st.id : null }).then((r) => {
          R._deplete(node, true); node.qty = 0; this.taken.delete(node.id);
          L.work.done += Object.values(r.items || {}).reduce((a, b) => a + b, 0); this.game.stats('npc_work_items', Object.values(r.items || {}).reduce((a, b) => a + b, 0));
          L.status = `Stored ${Object.entries(r.items || {}).map(([k, v]) => `${v}× ${ITEMS[k].name}`).join(', ')} (server)`;
          L.carry = { ...(r.items || {}) }; L.job = null; n.wait = 0;
        }).catch((e) => { L.status = e.message; this.taken.delete(node.id); L.job = null; n.wait = 3; });
        return;
      }
      const item = node.def.gather || node.def.item, take = 1;
      node.qty -= take; node.shake = 0.25; R.shaking.add(node);
      if (node.qty <= 0) { R._deplete(node); this.taken.delete(node.id); }
      L.carry[item] = (L.carry[item] || 0) + take;
      L.work.done += take;
      const carry = Object.values(L.carry).reduce((a, b) => a + b, 0);
      if (carry >= P.carry || node.qty <= 0 || L.work.done >= P.cap) { L.job = null; n.wait = 0; }
    }
    if (J.kind === 'drive' && J.at) {
      // the guard faces the animal for a moment, then drives it off with light and noise (it flees — nothing graphic)
      const e = J.e;
      n.yaw = Math.atan2(e.pos[0] - n.pos[0], e.pos[2] - n.pos[2]);
      if (J.t < 1.8) return;
      if (e.state !== 'dead' && this.game.wildlife.list.includes(e) && V3.dist2D(e.pos, n.pos) < 12) { this.game.wildlife._startFlee(e, n.pos, 8); L.needs.safety = 100; L.lineT = 0; this.say(n, 'guardDrive'); this.game.stats('npc_guard_drives', 1); L.status = 'Drove a wild animal away'; }
      L.job = null; n.wait = 0;
      return;
    }
    if (J.kind === 'fish' && n.act === 'fish') {
      if (J.t < 22) return;
      J.t = 0;
      if (Math.random() < 0.55) {
        if (this.shared) {
          const st = this.storageOf(n);
          this.game.net.request('npc_work', { npc: n.id, prof: L.prof, kind: 'fish', storage: st ? st.id : null }).then((r) => { L.work.done += 1; L.status = r.to === 'storage' ? 'Caught a fish (stored, server)' : 'Caught a fish'; if (r.to !== 'storage') this.pantryAdd({ raw_fish: 1 }); }).catch((e) => { L.status = e.message; L.work.done = P.cap; });
        } else { L.carry.raw_fish = (L.carry.raw_fish || 0) + 1; L.work.done += 1; L.status = 'Caught a fish!'; }
      }
      if ((L.carry.raw_fish || 0) >= 2 || L.work.done >= P.cap) { L.job = null; n.wait = 0; }
    }
    if (J.kind === 'cook' && n.act === 'stir') {
      if (J.t < 15) return;
      J.cooked = true;
      const out = NPC_COOK[J.raw];
      if (this.pantryFood() < 12 && this.pantryAdd({ [out]: 1 })) L.status = `Cooked ${ITEMS[out].name} for the pantry`;
      else if (!this.deposit(n, { [out]: 1 })) { this.pantryAdd({ [J.raw]: 1 }); L.status = 'Nowhere to put the food'; L.job = null; n.wait = 4; return; }
      else L.status = `Cooked ${ITEMS[out].name} (stored)`;
      L.work.done++; this.game.stats('npc_meals', 1);
      L.job = null; n.wait = 0;
    }
    if (J.kind === 'farm' && (n.act === 'water' || n.act === 'gather')) {
      if (J.t < 3) return;
      this.farmApply(n, J); L.job = null; n.wait = 0.5;
    }
    if (J.kind === 'repair' && n.act === 'build') {
      const s = J.s, B = this.game.building;
      if (!s || !B.byId.has(s.id)) { L.job = null; n.wait = 0; return; }
      if (J.build) {
        // builder: helps an unfinished construction along (materials were paid when it was placed)
        s.progress = Math.min(1, s.progress + (dt / s.piece.time) * 0.5); B._applyProgress(s);
        if (s.progress >= 1) { B._finish(s, true); this.game.ui.toast(`🔨 ${n.def.name} finished your ${s.piece.name}`, 'good'); L.work.done++; L.job = null; n.wait = 0; }
        return;
      }
      if (J.t < 5) return;
      const st = this.storageOf(n), cost = B.repairCost(s);
      if (!cost) { L.job = null; n.wait = 0; return; }
      if (!st || !Object.entries(cost).every(([k, q]) => st.storage.count(k) >= q)) { L.status = 'Needs materials in the assigned storage'; this.say(n, 'repairNeed'); L.job = null; n.wait = 8; return; }
      for (const [k, q] of Object.entries(cost)) st.storage.remove(k, q);
      s.hp = s.maxHp; B._applyProgress(s);
      L.work.done++; this.game.stats('npc_repairs', 1);
      L.status = `Repaired ${s.piece.name}`;
      this.game.ui.toast(`🔧 ${n.def.name} repaired your ${s.piece.name} (materials from the storage)`, 'info');
      L.job = null; n.wait = 0;
    }
  }
  fish(n) {
    const L = n.life;
    if ((L.carry.raw_fish || 0) > 0) {
      const toPantry = this.pantryFood() < 8 || !this.storageOf(n);
      L.status = toPantry ? 'Bringing fish to the pantry' : 'Bringing fish to the storage';
      L.job = { kind: 'deliver', arrive: () => { const q = L.carry.raw_fish || 0; if (!q) return; if (toPantry) { this.pantryAdd({ raw_fish: q }); L.carry = {}; } else if (this.deposit(n, { raw_fish: q })) L.carry = {}; } };
      return this.go(n, toPantry ? this.village.pantry : this.standNear(this.storageOf(n).pos, n.pos, 1.3), 'idle');
    }
    const s = this.shoreSpot();
    if (!s) { L.status = 'No reachable shore near the camp'; return this.go(n, n.spots.work, 'idle'); }
    L.status = 'Fishing at the shore';
    L.job = { kind: 'fish', t: 0 };
    this.go(n, s, 'fish');
  }
  shoreSpot() {
    if (this.shore !== null) return this.shore;
    const W = this.game.world, c = this.N.camp;
    let best = null, bd = 1e9;
    for (let k = 0; k < 720; k++) {
      const a = (k / 120) * Math.PI * 2, r = 12 + (k / 720) * 90, x = c[0] + Math.cos(a) * r, z = c[2] + Math.sin(a) * r, h = W.heightAt(x, z);
      if (h < 0.15 || h > 0.9) continue;
      if ([...W.nearbyColliders(x, z, 1.2)].length) continue;
      const d = Math.hypot(x - c[0], z - c[2]);
      if (d < bd) { bd = d; best = [x, h, z]; }
    }
    this.shore = best || false;
    return this.shore || null;
  }
  cook(n) {
    const L = n.life;
    let raw = Object.keys(NPC_COOK).find((id) => this.pantry[id] > 0), from = 'pantry';
    const st = !this.shared && this.storageOf(n);
    if (!raw && st) { raw = Object.keys(NPC_COOK).find((id) => st.storage.count(id) > 0); from = 'storage'; }
    if (!raw) { L.status = this.env && this.env.shortage ? 'Nothing to cook — the pantry is empty' : 'Waiting for raw food (pantry or storage)'; return this.go(n, this.village ? this.village.kitchen : n.spots.work, 'idle'); }
    if (from === 'pantry') this.pantryTake(raw, 1); else st.storage.remove(raw, 1);
    L.status = `Cooking ${ITEMS[raw].name}`;
    L.job = { kind: 'cook', raw, t: 0 };
    this.go(n, this.village ? this.village.kitchen : n.spots.work, 'stir');
  }
  farm(n) {
    const L = n.life, st = this.storageOf(n), B = this.game.building;
    if (!st) return this.needAssign(n);
    // Part 23/24: in shared worlds the same choices are made, and the server does the work (npc_farm) with the storage's real items
    const plots = B.structures.filter((s) => s.done && s.farm && s.farm.kind === 'plot' && V3.dist2D(s.pos, st.pos) < 30);
    if (!plots.length) return this.idleWork(n, 'No farm plots within 30 m of the assigned storage');
    for (const s of plots) {
      const cells = s.farm.cells;
      let i = cells.findIndex((c) => c.crop && !c.dead && c.g >= 1);
      if (i >= 0) return this.farmGo(n, s, 'harvest', i);
      i = cells.findIndex((c) => c.crop && !c.dead && c.m < 40);
      if (i >= 0) return this.farmGo(n, s, 'water', i);
      i = cells.findIndex((c) => c.tilled && !c.crop);
      const seed = this.shared ? 'any' : Object.values(CROPS).map((C) => C.seed).find((sd) => st.storage.count(sd) > 0);
      if (i >= 0 && seed) return this.farmGo(n, s, 'plant', i, seed);
    }
    return this.idleWork(n, 'Fields tended — nothing to do right now');
  }
  /* Part 23/24: rancher — collects products into the assigned storage, fills feeders and troughs from it, cleans pens */
  ranch(n) {
    const L = n.life, st = this.storageOf(n), B = this.game.building;
    if (!st) return this.needAssign(n);
    const near = (o) => o.done && o.farm && V3.dist2D(o.pos, st.pos) < 30;
    const pens = B.structures.filter((o) => near(o) && o.farm.kind === 'pen' && o.farm.animals.length);
    if (!pens.length) return this.idleWork(n, 'No animal pens within 30 m of the assigned storage');
    const has = (id) => this.shared || st.storage.count(id) > 0;
    for (const pen of pens) {
      const a = pen.farm.animals.find((x) => x.ready >= 1 && (!FARM_ANIMALS[x.kind].tool || has(FARM_ANIMALS[x.kind].tool)) && (!FARM_ANIMALS[x.kind].needs || has(FARM_ANIMALS[x.kind].needs)));
      if (a) return this.farmGo(n, pen, 'collect', 0, null, a.id);
    }
    for (const fd of B.structures.filter((o) => near(o) && o.farm.kind === 'feeder' && o.farm.food < FEEDER_CAP * 0.4)) {
      const feed = this.shared ? 'any' : Object.keys(FEEDS).find((k) => st.storage.count(k) > 0);
      if (feed) return this.farmGo(n, fd, 'feed', 0, feed);
    }
    for (const tr of B.structures.filter((o) => near(o) && o.farm.kind === 'trough' && o.farm.water < TROUGH_CAP * 0.4)) if (has('bottle_clean')) return this.farmGo(n, tr, 'trough', 0);
    const dirty = pens.find((p) => p.farm.clean < 45);
    if (dirty) return this.farmGo(n, dirty, 'clean', 0);
    return this.idleWork(n, 'Animals cared for — nothing to do right now');
  }
  farmGo(n, s, op, cell, seed, aid) { n.life.status = { harvest: 'Harvesting', water: 'Watering crops', plant: 'Planting', collect: 'Collecting from the animals', feed: 'Filling a feeder', trough: 'Filling a trough', clean: 'Cleaning a pen' }[op]; if (aid) seed = aid; n.life.job = { kind: 'farm', s, op, cell, seed, t: 0 }; this.go(n, this.standNear(s.pos, n.pos, 1.6), op === 'water' ? 'water' : 'gather'); }
  farmApply(n, J) {
    const g = this.game, st = this.storageOf(n), L = n.life;
    if (!st) return;
    // Part 23/24: shared worlds — the server checks the NPC, the daily cap, the storage and the farm rules, and moves the items
    if (this.shared) {
      L.busyNet = true;
      g.net.request('npc_farm', { npc: n.id, id: J.s.id, op: J.op, cell: J.cell, aid: J.op === 'collect' ? J.seed : undefined, storage: st.id }).then((r) => {
        if (r.farm) { J.s.farm = r.farm; J.s._dirty = true; }
        L.work.done++; g.stats('npc_farm_work', 1);
        L.status = r.msg || 'Done (checked by the server)';
      }).catch((e) => { L.status = e.message; if (/limit/i.test(e.message)) L.work.done = this.P(n).cap; }).finally(() => { L.busyNet = false; });
      return;
    }
    const ctx = { all: g.farm.allStructs(), rand: Math.random, hours: g.farm.now(), island: g.world.def.id };
    if (['collect', 'feed', 'trough', 'clean'].includes(J.op)) return this.ranchApply(n, J, st, ctx);
    if (J.op === 'plant') { if (!st.storage.count(J.seed)) return; const r = Farm.apply(J.s, 'plant', { cell: J.cell, seed: J.seed }, ctx); if (!r.err) st.storage.remove(J.seed, 1); }
    else if (J.op === 'water') Farm.apply(J.s, 'water', { cell: J.cell, units: 1 }, ctx);
    else if (J.op === 'harvest') {
      const r = Farm.apply(J.s, 'harvest', { cell: J.cell }, ctx);
      if (r.err) return;
      if (!this.deposit(n, r.give)) { for (const k in r.give) g.resources.addDrop(makeStack(k, r.give[k]), st.pos.slice()); }
      L.work.done++; g.stats('npc_harvests', 1);
      L.status = `Harvested ${Object.entries(r.give).map(([k, v]) => `${v}× ${ITEMS[k].name}`).join(', ')}`;
    }
    J.s._dirty = true;
    if (g.farm.syncVisuals) g.farm.syncVisuals();
  }
  ranchApply(n, J, st, ctx) {
    const g = this.game, L = n.life, S = st.storage;
    if ((J.op === 'collect' || J.op === 'clean') && !S.freeSlots() && !S.canAdd({ egg: 1, milk: 1, wool: 2, manure: 4 })) { L.status = 'Blocked: the assigned storage is full'; return; }
    let r;
    if (J.op === 'collect') {
      const a = J.s.farm.animals.find((x) => x.id === J.seed), A = a && FARM_ANIMALS[a.kind];
      if (!a) return;
      r = Farm.apply(J.s, 'collect', { aid: a.id, hasTool: !A.tool || S.count(A.tool) > 0, hasNeed: !A.needs || S.count(A.needs) > 0 }, ctx);
    } else if (J.op === 'feed') { const n2 = Math.min(4, S.count(J.seed)); if (!n2) return; r = Farm.apply(J.s, 'feed', { item: J.seed, qty: n2 }, ctx); }
    else if (J.op === 'trough') { const b = Math.min(4, S.count('bottle_clean')); if (!b) return; r = Farm.apply(J.s, 'trough', { units: b, src: 'bottle' }, ctx); }
    else r = Farm.apply(J.s, 'clean', {}, ctx);
    if (!r || r.err) { L.status = r ? r.err : 'Nothing to do'; return; }
    for (const k in r.take || {}) S.remove(k, r.take[k]);
    if (!S.add(r.give || {}).ok) for (const k in r.give) g.resources.addDrop(makeStack(k, r.give[k]), st.pos.slice()); // never lost
    L.work.done++; g.stats('npc_ranch_work', 1);
    L.status = Object.keys(r.give || {}).length ? `Stored ${Object.entries(r.give).map(([k, v]) => `${v}× ${ITEMS[k].name}`).join(', ')}` : { feed: 'Filled a feeder from the storage', trough: 'Filled a trough from the storage' }[J.op] || 'Done';
    J.s._dirty = true; if (g.inventory.changed) g.inventory.changed();
  }
  repairWork(n) {
    const L = n.life, P = this.P(n), st = this.storageOf(n), B = this.game.building;
    if (!st) return this.needAssign(n);
    if (this.shared) return this.idleWork(n, 'Repairs in shared worlds are not available yet');
    if (P.work === 'construct') {
      const s = B.structures.find((x) => !x.done && V3.dist2D(x.pos, st.pos) < 35);
      if (s) { L.status = `Building ${s.piece.name}`; L.job = { kind: 'repair', s, build: true, t: 0 }; return this.go(n, this.standNear(s.pos, n.pos, 1.8), 'build'); }
    }
    if (L.work.done >= (P.cap || 4)) return this.idleWork(n, 'Done for today (daily limit reached)');
    const s = B.structures.filter((x) => x.done && !x.piece.decor && x.hp < x.maxHp * 0.9 && V3.dist2D(x.pos, st.pos) < 35).sort((a, b) => B.hpFrac(a) - B.hpFrac(b))[0];
    if (!s) return this.idleWork(n, P.work === 'construct' ? 'No construction or repairs needed near the storage' : 'Everything near the storage is in good repair');
    L.status = `Repairing ${s.piece.name}`;
    L.job = { kind: 'repair', s, t: 0 };
    this.go(n, this.standNear(s.pos, n.pos, 1.8), 'build');
  }
  /* guards: patrol the camp ring at night; respond to animals and raids */
  patrol(n) {
    const V = this.village, L = n.life;
    if (!V) return this.go(n, n.spots.work, 'alert');
    L.pi = ((L.pi || 0) + 1) % V.ring.length;
    L.status = 'On patrol';
    this.go(n, V.ring[L.pi], 'alert');
  }
  guardDrive(n, e) {
    const L = n.life;
    L.act = 'work'; L.status = 'Driving off a wild animal';
    this.say(n, 'guardWarn');
    L.job = { kind: 'drive', e, t: 0, arrive: () => { L.job.at = true; L.job.t = 0; } };
    n.run = true;
    this.go(n, this.standNear(e.pos, n.pos, 5), 'alert');
  }
  guardRaid(n) {
    const D = this.game.defense, L = n.life;
    L.act = 'work'; L.status = 'Guarding the base during the raid';
    this.say(n, 'raidGuard');
    const p = (D && D.alertPos) || (D && D.raid && D.raid.target && D.raid.target.pos) || this.N.camp;
    n.run = true;
    this.go(n, this.jitter(p, 4), 'alert');
  }
  /* clan worker: moves items from the assigned world storage into the clan storage (server-checked) */
  haul(n) {
    const L = n.life, g = this.game;
    if (!this.shared || !g.net.clan) return this.idleWork(n, 'Needs a shared world and a clan (I carry goods to clan storage)');
    const st = this.storageOf(n);
    if (!st) return this.needAssign(n, 'Assign a storage in this world and I will carry it to the clan storage');
    if (L.work.done >= NPC_WORK_RULES.haulPerDay) return this.idleWork(n, 'Done for today (daily limit reached)');
    L.status = 'Carrying goods to the clan storage';
    L.job = { kind: 'clanhaul', arrive: () => {
      n.model.carry = true;
      g.net.request('npc_haul', { npc: n.id, storage: st.id }).then((r) => { L.work.done += r.moved || 0; L.status = r.moved ? `Moved ${r.moved} items to the clan storage` : 'Nothing to carry'; g.stats('npc_work_items', r.moved || 0); setTimeout(() => (n.model.carry = false), 4000); })
        .catch((e) => { L.status = e.message; n.model.carry = false; });
    } };
    this.go(n, this.standNear(st.pos, n.pos, 1.3), 'carry');
  }
  /* ------------------------------------------------ per-tick hook from NPCManager (after movement) */
  tick(n, dt, tier) {
    const L = n.life;
    if (!L) return;
    if (L.act === 'work') this.workStep(n, dt);
    // far away NPCs do their work in coarse steps without walking (simplified AI)
    if (tier >= 2 && L.act === 'work' && n.act === 'walk' && n.target && L.job) { n.pos = (n.final || n.target).slice(); n.path = []; n.final = null; n.target = null; n.act = this.arrived(n); }
    if (n.act !== 'idle' && n.model.cos && n.model.cos.idle === 'stretch' && L.act !== 'wake') n.model.cos = { ...n.model.cos, idle: null };
    // cold weather: shivering idle
    if (this.env && this.env.weather === 'cold' && n.act === 'idle') n.model.cos = { ...(n.model.cos || {}), idle: 'shiver' };
    if (L.hitT > 0) L.hitT -= dt;
    if (n.seat && n.act === 'walk') n.seat = false;
  }
  /* animation & held item per activity */
  anim(n) {
    const a = n.act, L = n.life || {};
    const map = { sit: 'sit', eat: 'eat', sleep: 'sleep', talk: 'talk', fish: 'fish', stir: 'stir', water: 'water', alert: 'alert', cower: 'cower', gather: 'gather', build: 'build', carry: 'idle', look: 'idle', idle: 'idle', work: this.P(n).anim, shelter: 'sit', flee: 'cower' };
    if (L.hitT > 0) return 'cower';
    return map[a] || (a === 'walk' ? (n.run ? 'run' : 'walk') : 'idle');
  }
  held(n) {
    const a = n.act, P = this.P(n), night = this.env && this.env.night;
    if (a === 'fish') return 'rod';
    if (['gather', 'build'].includes(a)) return P.tool || (a === 'build' ? 'stone_hammer' : 'stone_axe');
    if (a === 'water') return 'watering_can';
    if ((a === 'walk' || a === 'alert') && (night || P.tool === 'torch') && n.life.prof === 'guard') return 'torch';
    if (a === 'walk' && night) return 'torch';
    return null;
  }
  setHeld(n) {
    const want = this.held(n);
    if (n._held === want) return;
    n._held = want;
    const M = this.game.models;
    const mesh = !want ? null : want === 'rod' ? M.get('fishingRod', () => Models.fishingRod()) : want === 'torch' ? M.get('torch', () => Models.torch()) : want === 'stone_axe' ? M.get('stoneAxe', () => Models.stoneAxe()) : want === 'pickaxe' ? M.get('pickaxe', () => Models.pickaxe()) : want === 'stone_hammer' ? M.get('stoneHammer', () => Models.stoneHammer()) : want === 'hoe' ? M.get('hoeItem', () => Models.hoeItem()) : null;
    n.model.setHeld(mesh);
  }
  /* ------------------------------------------------ social */
  free(n) { return !n.away && ['idle', 'sit', 'look', 'rest'].includes(n.act) && !n.chat && n.life && !n.life.job && n.life.act !== 'sleep' && n.life.chatCd < performance.now(); }
  startChat() {
    if (this.chats.length >= NPC_CFG.maxChats) return;
    const p = this.game.player, cand = this.N.npcs.filter((n) => this.active && this.active.has(n) && this.free(n) && V3.dist2D(n.pos, p.pos) < 35);
    for (const a of cand) {
      const b = cand.find((x) => x !== a && V3.dist2D(x.pos, a.pos) < 6);
      if (!b) continue;
      const E = this.env || {}, rep = this.campRep();
      const name = this.game.save.profile.name || 'the newcomer';
      const topic = this.news && Math.random() < 0.5 ? 'clan' : E.weather ? 'weather' : E.shortage ? 'food' : rep.score < 0 ? 'playerWary' : ['work', 'food', 'player', 'safety', 'weather'][Math.floor(Math.random() * 5)];
      const pool = NPC_CHATS[topic], i1 = Math.floor(Math.random() * pool.length), i2 = pool.length > 1 ? (i1 + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length : i1, pairs = i1 === i2 ? [pool[i1]] : [pool[i1], pool[i2]];
      const fill = (t) => t.split('{p}').join(name).split('{news}').join(this.news ? this.news.text : 'big news from the clans');
      const lines = []; for (const [x, y] of pairs) { lines.push([a, fill(x)]); lines.push([b, fill(y)]); }
      const ch = { a, b, lines, i: 0, t: 0, topic };
      a.chat = ch; b.chat = ch;
      for (const [s, o] of [[a, b], [b, a]]) { s.prevAct = s.act; s.act = s.act === 'sit' ? 'sit' : 'talk'; s.talkTo = o; }
      this.chats.push(ch);
      this.game.stats('npc_conversations', 1);
      return ch;
    }
    return null;
  }
  stepChats(dt) {
    for (const ch of this.chats.slice()) {
      ch.t -= dt;
      if (ch.t > 0) continue;
      if (ch.i >= ch.lines.length || ch.a.away || ch.b.away || !this.N.npcs.includes(ch.a)) { this.endChat(ch); continue; }
      const [who, text] = ch.lines[ch.i++];
      const other = who === ch.a ? ch.b : ch.a;
      other.bubble = null; // one speaker at a time
      this.N._say(who, text, 2.9);
      ch.t = 3;
    }
  }
  endChat(ch) {
    for (const s of [ch.a, ch.b]) { s.chat = null; s.talkTo = null; if (s.act === 'talk') s.act = s.prevAct === 'talk' ? 'idle' : s.prevAct || 'idle'; if (s.life) s.life.chatCd = performance.now() + 40000; }
    const i = this.chats.indexOf(ch); if (i >= 0) this.chats.splice(i, 1);
  }
  /* other players and clan members passing by (shared worlds) */
  greetRemotes() {
    const g = this.game;
    if (!this.shared || !g.mp.remotes || !g.mp.remotes.size) return;
    const clan = g.net.clan, mates = new Set(clan ? clan.members.map((m) => m.id) : []), now = performance.now();
    for (const n of this.N.npcs) {
      if (!this.active || !this.active.has(n) || !n.life || n.life.act === 'sleep' || n.chat) continue;
      for (const rp of g.mp.remotes.values()) {
        if (!rp.pos || V3.dist2D(rp.pos, n.pos) > 6) continue;
        if ((n.life.greetR[rp.id] || 0) > now) continue;
        n.life.greetR[rp.id] = now + 90000;
        const same = mates.has(rp.id), name = rp.name || 'friend';
        const pool = same ? NPC_LINES.remoteClan : n.life.prof === 'merchant' ? NPC_LINES.merchantCall : NPC_LINES.remoteHello;
        this.N._say(n, pool[Math.floor(Math.random() * pool.length)].split('{name}').join(name).split('{tag}').join(clan ? clan.tag : ''), 4);
        n.model.play(same && n.life.prof === 'guard' ? 'e_salute' : 'wave');
        n.act = 'greet'; n.actT = 2.2;
        this.game.stats('npc_remote_greets', 1);
        break;
      }
    }
  }
  /* ------------------------------------------------ reactions to the player's actions (verified events) */
  onTrade(n, text) { this.remember(n, 'trades', text); }
  onHelped(n, text) { this.remember(n, 'helped', text); }
  onQuestClaimed(q) {
    const g = this.game, ids = [q.npc, q.giver].filter((x, i, a) => x && a.indexOf(x) === i);
    for (const id of ids) { const n = this.N.get(id); if (!n || !n.life) continue; this.remember(n, 'quests', q.name); n.model.emote ? n.model.emote('celebrate') : n.model.play('wave'); n.act = 'greet'; n.actT = 2.5; n.life.lineT = 0; this.say(n, 'celebrate'); }
    if (/^nr_/.test(q.id)) { g.stats('npc_requests', 1); q.disabled = true; const r = this.requests.find((x) => x.id === q.id); if (r) { r.doneDay = g.dayNight.day; r.disabled = true; } } // a finished request never reopens
  }
  onQuestAbandoned(q) { const n = this.N.get(q.giver || q.npc); if (n && n.life && /^nr_/.test(q.id)) { this.remember(n, 'refused', q.name); this.N.addFriendship(n, -3); } }
  /* the player swings at an NPC: no damage (non-graphic), but they remember */
  swingTargets(inFront, dmg, targets) {
    for (const n of this.N.npcs) {
      if (n.away || !n.life) continue;
      const d = inFront(n.pos, 2.2);
      if (d !== null) targets.push({ d, run: () => this.onHit(n) });
    }
  }
  onHit(n) {
    const L = n.life;
    if (L.hitT > 0) return;
    L.hitT = 1.6;
    this.remember(n, 'hits', 'was hit by you');
    this.N.addFriendship(n, -5);
    L.lineT = 0; this.say(n, 'hurt');
    for (const o of this.N.npcs) if (o !== n && o.life && o.life.prof === 'guard' && V3.dist2D(o.pos, n.pos) < 25) { o.life.lineT = 0; this.N._say(o, 'Hey! Leave them alone!', 4); }
    this.game.stats('npc_hits', 1);
    return true;
  }
  /* ------------------------------------------------ NPC requests (missions on the quest engine) */
  activeRequests() { const Q = this.game.quests; return this.requests.filter((q) => ['available', 'active', 'completed'].includes(Q.status(q.id))); }
  requestFor(n) { const Q = this.game.quests; return this.requests.find((q) => q.giver === n.id && ['available', 'active', 'completed'].includes(Q.status(q.id))); }
  pruneRequests() {
    const Q = this.game.quests, day = this.game.dayNight.day;
    this.requests = this.requests.filter((q) => {
      const st = Q.status(q.id);
      const stale = (st === 'claimed' && day - (q.doneDay || q.day) > 2) || (st === 'available' && day - q.day > NPC_CFG.requestDays) || (st === 'failed');
      if (stale) { const i = QUESTS.findIndex((x) => x.id === q.id); if (i >= 0) QUESTS.splice(i, 1); delete Q.state[q.id]; }
      return !stale;
    });
  }
  /* make (or return) this NPC's request — every candidate is checked against the real world */
  makeRequest(n) {
    const have = this.requestFor(n);
    if (have) return { quest: have };
    if (this.attitude(n) === 'wary') return { error: `${n.def.name} doesn't trust you enough to ask for help.` };
    if (this.activeRequests().length >= NPC_CFG.requestMax) return { error: 'The camp already has enough open requests — finish one first.' };
    if (this.requests.some((q) => q.giver === n.id && q.doneDay === this.game.dayNight.day)) return { error: `${n.def.name} has nothing else today. Ask again tomorrow.` };
    const g = this.game, W = g.world, R = g.resources, B = g.building, kinds = NPC_REQUEST_KINDS[n.life.prof] || ['collect'];
    const used = new Set(this.activeRequests().map((q) => q.key));
    const has = (type) => R.nodes.some((x) => x.type === type);
    const obtainable = { wood: has('tree'), stone: has('rock'), fiber: has('fiber'), planks: has('tree'), berries: has('berry'), coconut: has('coconut'), cooked_fish: true, rope: has('fiber'), bandage: has('fiber'), nails: true };
    const rng = (a) => a[Math.floor(Math.random() * a.length)];
    let def = null;
    for (const kind of kinds) {
      if (kind === 'collect' || kind === 'food') {
        const opts = NPC_REQUESTS[kind].filter(([item]) => obtainable[item] && !used.has('item:' + item));
        if (!opts.length) continue;
        const [item, qty, text] = rng(opts);
        def = { key: 'item:' + item, name: `${n.def.name} needs ${ITEMS[item].name}`, desc: text.replace('{n}', qty), obj: [{ type: 'deliver', item, qty, label: `Bring ${ITEMS[item].name}` }], npc: n.id, cat: kind === 'food' ? 'NPC Request' : 'NPC Request', rw: 1 + qty / 10 };
      } else if (kind === 'repair') {
        const dmg = B.structures.filter((s) => s.done && !s.piece.decor && s.hp < s.maxHp).length;
        if (dmg < 2 || used.has('repair')) continue;
        const [qty, text] = NPC_REQUESTS.repair[0];
        def = { key: 'repair', name: `${n.def.name}: storm damage`, desc: text.replace('{n}', qty), obj: [{ type: 'stat', stat: 'repairs', goal: qty, label: 'Repair damaged structures' }], npc: n.id, cat: 'NPC Request', rw: 1.4 };
      } else if (kind === 'farm') {
        if (!g.progress.get('farm_plots') || used.has('farm')) continue;
        const [qty, text] = NPC_REQUESTS.farm[0];
        def = { key: 'farm', name: `${n.def.name}: tend the fields`, desc: text.replace('{n}', qty), obj: [{ type: 'stat', stat: 'harvested', goal: qty, label: 'Harvest crops' }], npc: n.id, cat: 'NPC Request', rw: 1.3 };
      } else if (kind === 'explore') {
        const loc = W.locations.find((l) => !l.camp && l.type !== 'secret' && !l.id.startsWith('den_') && !g.player.discovered.includes(l.id) && !g.explore.isRevealed(l.id) && !used.has('loc:' + l.id));
        if (!loc) continue;
        const [, text] = NPC_REQUESTS.explore[0];
        def = { key: 'loc:' + loc.id, name: `${n.def.name} asks about ${loc.name}`, desc: text.replace('{loc}', loc.name), obj: [{ type: 'visit', loc: loc.id, label: `Find ${loc.name}` }], npc: n.id, cat: 'NPC Request', rw: 1.5 };
      } else if (kind === 'help') {
        const others = this.N.npcs.filter((o) => o !== n && !o.away);
        const opts = NPC_REQUESTS.help.filter(([item]) => obtainable[item] && !used.has('item:' + item));
        if (!others.length || !opts.length) continue;
        const o = rng(others), [item, qty, text] = rng(opts);
        const t = text.split('{other}').join(o.def.name).replace('{n}', qty);
        def = { key: 'item:' + item, name: `Help ${o.def.name}`, desc: `${n.def.name}: “${t}”`, obj: [{ type: 'deliver', item, qty, label: `Bring ${ITEMS[item].name} to ${o.def.name}` }], npc: o.id, cat: 'NPC Request', rw: 1.4 };
      }
      if (def) break;
    }
    if (!def) return { error: `${n.def.name} can't think of anything you could help with right now.` };
    this.reqSeq = (this.reqSeq || 0) + 1;
    const coins = Math.round(25 * def.rw), xp = Math.round(60 * def.rw);
    const q = { id: `nr_${n.id}_${this.reqSeq}`, giver: n.id, day: g.dayNight.day, timed: NPC_CFG.requestDays, abandon: true, reward: { coins, xp, friend: 5 }, npcReq: true, ...def };
    delete q.rw;
    this.requests.push(q);
    QUESTS.push(q);
    return { quest: q, fresh: true };
  }
}

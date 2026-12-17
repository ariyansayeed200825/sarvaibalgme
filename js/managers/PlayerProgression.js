/* =========================================================
   Part 12 — PLAYER PROGRESSION
   The progression record lives on the player profile
   (profile.prog), so level, skills, achievements, titles and
   statistics carry across worlds. Modules:
     XPManager               validated XP awards, one-time keys, daily caps
     LevelManager            formula, level-ups, level history
     SkillTreeManager        points, unlock/upgrade rules, effects
     AchievementManager      conditions, progress, unlocks
     PlayerRewardManager     level/achievement rewards (claim once)
     PlayerStatisticsManager real lifetime statistics
     TitleManager            titles & badges
   ProgressionSystem (game.prog) ties them together and receives
   the gameplay hooks. All numbers come from progressiondata.js.
   ========================================================= */
class XPManager {
  constructor(sys) { this.sys = sys; }
  get p() { return this.sys.p; }
  /* the only way XP is added. Returns the XP actually granted. */
  add(amount, source = 'misc', opt = {}) {
    const g = this.sys.game, p = this.p;
    if (typeof amount !== 'number' || !isFinite(amount) || amount <= 0 || amount > XP_CONFIG.maxAward) { this.sys.rejected++; return 0; } // invalid value
    if (opt.key) { if (p.once[opt.key]) return 0; p.once[opt.key] = 1; } // one-time event already paid
    let x = amount * (typeof GAME_CFG !== 'undefined' ? GAME_CFG.xpRate || 1 : 1);
    const cat = opt.cat, cap = cat && XP_CONFIG.caps[cat];
    if (cap) {
      // daily cap per activity in this world (stops farming one activity for XP)
      const dk = this.sys.dayKey(), d = (p.daily[dk] = p.daily[dk] || {});
      const room = Math.max(0, cap - (d[cat] || 0));
      x = Math.min(x, room);
      d[cat] = (d[cat] || 0) + x;
      const keys = Object.keys(p.daily); if (keys.length > 30) delete p.daily[keys[0]];
    }
    // fractional values (e.g. 0.25 XP per explored map cell) accumulate until a whole point is earned
    const acc = (p.frac[source] || 0) + x, whole = Math.floor(acc);
    p.frac[source] = acc - whole;
    if (whole <= 0) return 0;
    p.total += whole;
    p.xpBy[source] = (p.xpBy[source] || 0) + whole;
    g.save.profile.xp = p.total;
    this.sys.levels.check();
    this.sys.dirty();
    return whole;
  }
}
class LevelManager {
  constructor(sys) { this.sys = sys; }
  get p() { return this.sys.p; }
  need(L) { return levelNeed(L); }
  start(L) { return levelStart(L); }
  progress() { const L = this.p.level, a = levelStart(L), n = L >= XP_CONFIG.level.max ? 0 : levelNeed(L); return { level: L, into: this.p.total - a, need: n, pct: n ? Math.min(1, (this.p.total - a) / n) : 1, max: L >= XP_CONFIG.level.max }; }
  check(silent) {
    const p = this.p, to = levelFromTotal(p.total);
    while (p.level < to) {
      p.level++;
      const L = p.level;
      p.levels.push({ level: L, at: Date.now() });
      this.sys.game.save.profile.level = L;
      // skill points: one per level (+ level reward bonus) — paid once per level
      this.sys.skills.grantPoints(1 + ((LEVEL_REWARDS[L] || {}).sp || 0), `Reached level ${L}`, 'level:' + L);
      if (this.sys.game.cos) this.sys.game.cos.onLevel(L); // Part 14: gems per level
      this.sys.rewards.levelUp(L);
      this.sys.log('level', `Reached level ${L}`);
      if (!silent) { this.sys.ui.levelUp(L); const gm = this.sys.game; if (gm && gm.platform) gm.platform.buzz([60, 60, 120]); }
      if (!silent && this.sys.game.appearance) this.sys.game.appearance.react('happy', 3); // Part 20
      this.sys.ach.dirty = true;
    }
  }
}
class SkillTreeManager {
  constructor(sys) { this.sys = sys; }
  get p() { return this.sys.p; }
  def(id) { return SKILLS.find((s) => s.id === id); }
  lvl(id) { return this.p.skills[id] || 0; }
  available() { return this.p.sp; }
  totalLevels() { return Object.values(this.p.skills).reduce((a, b) => a + b, 0); }
  grantPoints(n, why, key) {
    const p = this.p;
    if (!(n > 0) || !Number.isInteger(n)) return false;
    if (key) { if (p.spKeys[key]) return false; p.spKeys[key] = 1; } // duplicate skill point reward
    p.sp += n; p.spEarned += n;
    p.spHistory.unshift({ at: Date.now(), n, why });
    p.spHistory = p.spHistory.slice(0, 80);
    this.sys.dirty();
    return true;
  }
  /* can this skill go up one level? returns { ok } or { why } */
  canUpgrade(id) {
    const S = this.def(id);
    if (!S) return { why: 'Unknown skill' };
    const l = this.lvl(id);
    if (l >= S.max) return { why: 'Maximum level reached' };
    const r = S.req || {};
    if (r.level && this.p.level < r.level) return { why: `Requires player level ${r.level}` };
    if (r.any && !r.any.some((x) => this.lvl(x) > 0)) return { why: `Requires ${r.any.map((x) => this.def(x).name).join(' or ')}` };
    if (this.p.sp < S.cost) return { why: `Needs ${S.cost} skill point${S.cost > 1 ? 's' : ''}` };
    return { ok: true };
  }
  upgrade(id) {
    const c = this.canUpgrade(id);
    if (!c.ok) return { error: c.why };
    const S = this.def(id);
    this.p.sp -= S.cost;
    this.p.skills[id] = this.lvl(id) + 1;
    this.p.spHistory.unshift({ at: Date.now(), n: -S.cost, why: `${S.name} → level ${this.p.skills[id]}` });
    this.sys.log('skill', `${S.name} level ${this.p.skills[id]}`);
    this.sys.game.audio.sfx('reward');
    this.sys.ach.dirty = true;
    this.sys.dirty();
    return { ok: true, level: this.p.skills[id] };
  }
  /* effect multipliers used by the gameplay systems */
  e(id) { return this.lvl(id); }
}
class AchievementManager {
  constructor(sys) { this.sys = sys; this.dirty = true; }
  get p() { return this.sys.p; }
  ctx() {
    const g = this.sys.game, pr = g.save.profile, n = g.net;
    return {
      s: pr.stats || {}, p: this.p, level: this.p.level, ach: pr.achievements || [], skillLevels: this.sys.skills.totalLevels(), achCount: Object.keys(this.p.ach).length,
      social: { friends: n && n.social ? n.social.friends.length : 0, clan: n && n.clan ? 1 : 0 },
    };
  }
  progress(A, C = this.ctx()) { const v = Math.max(0, A.val(C) || 0); return { have: Math.min(v, A.goal), goal: A.goal, pct: Math.min(1, v / A.goal) }; }
  unlocked(id) { return !!this.p.ach[id]; }
  check() {
    if (!this.dirty) return [];
    this.dirty = false;
    const C = this.ctx(), fresh = [];
    for (const A of ACHIEVEMENTS) {
      if (this.p.ach[A.id]) continue;
      if (A.mp && !(this.sys.game.net && this.sys.game.net.online)) continue; // multiplayer achievements need the server's view
      if ((A.val(C) || 0) < A.goal) continue;
      this.p.ach[A.id] = { at: Date.now(), claimed: false };
      C.achCount++;
      fresh.push(A);
      this.sys.log('achievement', `Achievement: ${A.name}`);
    }
    if (fresh.length) {
      this.sys.dirty();
      for (const A of fresh) this.sys.ui.achievement(A);
      this.dirty = true; // achievements can unlock achievements (Overachiever)
      this.sys.syncProfile();
    }
    return fresh;
  }
}
class PlayerRewardManager {
  constructor(sys) { this.sys = sys; }
  get p() { return this.sys.p; }
  claimed(key) { return this.p.claimed.includes(key); }
  /* level reached: coins now; items / recipes / charts wait in the claim list (granted into a world) */
  levelUp(L) {
    const R = LEVEL_REWARDS[L];
    if (!R || this.claimed('levelcoins:' + L)) return;
    this.p.claimed.push('levelcoins:' + L);
    if (R.coins) { this.sys.game.currency.add('coins', R.coins, 'level', { key: 'levelcoins:' + L, note: `Level ${L}` }); this.sys.log('reward', `Level ${L}: ◉ ${R.coins} coins`); }
    if (R.items || R.recipe || R.chart) this.p.pending.push({ key: 'level:' + L, label: `Level ${L} reward`, note: R.note || '', reward: { items: R.items, recipe: R.recipe, chart: R.chart } });
  }
  /* everything waiting to be claimed */
  list() {
    const out = this.p.pending.filter((x) => !this.claimed(x.key));
    for (const A of ACHIEVEMENTS) if (this.p.ach[A.id] && !this.claimed('ach:' + A.id)) out.push({ key: 'ach:' + A.id, label: `${A.badge} ${A.name}`, note: A.desc, reward: A.reward, ach: A.id });
    return out;
  }
  describe(r) {
    const out = [];
    if (r.xp) out.push(`⭐ ${r.xp} XP`); if (r.coins) out.push(`◉ ${r.coins}`); if (r.gems) out.push(`◆ ${r.gems}`); if (r.sp) out.push(`🎓 ${r.sp} skill point${r.sp > 1 ? 's' : ''}`);
    for (const k in r.items || {}) out.push(`${r.items[k]}× ${ITEMS[k] ? ITEMS[k].name : k}`);
    if (r.recipe) out.push(`🍳 Recipe: ${(COOK_RECIPES.find((c) => c.id === r.recipe) || { name: r.recipe }).name}`);
    if (r.chart) out.push(`🧭 Chart: ${(ISLANDS.find((i) => i.id === r.chart) || { name: r.chart }).name}`);
    return out;
  }
  needsWorld(r) { return !!((r.items && Object.keys(r.items).length) || r.chart); }
  claim(key) {
    const g = this.sys.game, item = this.list().find((x) => x.key === key);
    if (!item) return { error: this.claimed(key) ? 'Reward already claimed' : 'Nothing to claim' };
    const r = item.reward || {};
    if (this.needsWorld(r) && g.state !== 'game') return { error: 'Enter a world to receive these items' };
    if (r.items && !g.inventory.canAdd(r.items)) return { error: 'Not enough space in your backpack' };
    this.p.claimed.push(key); // recorded first: a second click can never pay twice
    if (r.items) g.inventory.addItems(r.items);
    if (r.coins) g.currency.add('coins', r.coins, 'achievement', { key: 'c:' + key, note: item.label });
    if (r.gems) g.currency.add('gems', r.gems, 'achievement', { key: 'g:' + key, note: item.label }); // Part 14
    if (r.xp) this.sys.xp.add(r.xp, 'achievements', { key: 'xp:' + key });
    if (r.sp) this.sys.skills.grantPoints(r.sp, item.label, 'sp:' + key);
    if (r.recipe && !this.p.recipes.includes(r.recipe)) this.p.recipes.push(r.recipe);
    if (r.chart) {
      const pr = g.save.profile;
      if (!pr.unlockedIslands.includes(r.chart)) pr.unlockedIslands.push(r.chart);
      if (g.state === 'game' && !g.explore.s.charts.includes(r.chart)) g.explore.s.charts.push(r.chart);
    }
    if (item.ach && this.p.ach[item.ach]) this.p.ach[item.ach].claimed = true;
    this.sys.log('reward', `Claimed ${item.label}: ${this.describe(r).join(', ')}`);
    g.audio.sfx('reward');
    this.sys.dirty();
    g.save.saveProfile();
    if (g.state === 'game') g.saveGame();
    return { ok: true, lines: this.describe(r) };
  }
}
class PlayerStatisticsManager {
  constructor(sys) { this.sys = sys; }
  rows() {
    const g = this.sys.game, s = g.save.profile.stats || {}, p = this.sys.p, sum = (ks) => ks.reduce((a, k) => a + (s[k] || 0), 0);
    return [
      ['Survival days', s.days || 0], ['Best day reached', p.bestDay], ['Resources collected', s.resources_gathered || 0], ['Items crafted', s.crafted || 0],
      ['Buildings constructed', s.structures || 0], ['Crops harvested', s.harvested || 0], ['Locations discovered', s.discoveries || 0], ['Islands explored', `${p.islands.length} / 6`],
      ['Quests completed', s.quests || 0], ['NPC interactions', sum(['npc_talks', 'npc_trades'])], ['Vehicles discovered', p.vehicles.length], ['Achievements unlocked', `${Object.keys(p.ach).length} / ${ACHIEVEMENTS.length}`],
      ['XP earned', p.total], ['Current level', p.level], ['Skill points earned', p.spEarned], ['Items discovered', p.seen.length], ['Predators driven off', s.predators_repelled || 0], ['Deaths', s.deaths || 0],
    ];
  }
}
class TitleManager {
  constructor(sys) { this.sys = sys; }
  unlocked() { return ACHIEVEMENTS.filter((A) => A.title && this.sys.p.ach[A.id]); }
  badges() { return ACHIEVEMENTS.filter((A) => this.sys.p.ach[A.id]); }
  current() { return this.sys.p.title; }
  select(id) {
    if (id && !this.unlocked().some((A) => A.id === id)) return { error: 'Title not unlocked yet' };
    this.sys.p.title = id || '';
    this.sys.dirty();
    const n = this.sys.game.net;
    if (n && n.online) n.request('profile_update', { ...n.profilePayload(), title: id || '' }).catch(() => {});
    return { ok: true };
  }
}
class ProgressionSystem {
  constructor(game) {
    this.game = game; this.rejected = 0;
    this.xp = new XPManager(this); this.levels = new LevelManager(this); this.skills = new SkillTreeManager(this);
    this.ach = new AchievementManager(this); this.rewards = new PlayerRewardManager(this); this.stats = new PlayerStatisticsManager(this); this.titles = new TitleManager(this);
    this.ui = null; // ProgressionUI attaches itself
    this.load();
  }
  /* profile record (created / migrated from the old level & XP) */
  load() {
    const pr = this.game.save.profile;
    if (!pr.prog) {
      const total = Math.max(pr.xp || 0, levelStart(Math.min(pr.level || 1, XP_CONFIG.level.max)));
      pr.prog = { total, level: 1, sp: 0, spEarned: 0, spKeys: {}, spHistory: [], skills: {}, ach: {}, claimed: [], pending: [], history: [], levels: [], title: pr.title || '', bestDay: pr.stats && pr.stats.days ? Math.min(100, pr.stats.days) : 1, islands: [], islandsComplete: [], vehicles: [], seen: [], once: {}, daily: {}, frac: {}, xpBy: {}, recipes: [] };
      this.p.migrated = true;
      this.levels.check(true); // levels earned before Part 12 still give their skill points and rewards
    }
    const p = this.p;
    for (const [k, v] of Object.entries({ spKeys: {}, spHistory: [], skills: {}, ach: {}, claimed: [], pending: [], history: [], levels: [], islands: [], islandsComplete: [], vehicles: [], seen: [], once: {}, daily: {}, frac: {}, xpBy: {}, recipes: [] })) if (p[k] === undefined) p[k] = v;
    pr.level = p.level; pr.xp = p.total;
    this.ach.dirty = true;
  }
  get p() { return this.game.save.profile.prog; }
  dayKey() { const g = this.game; return `${g.worldUid || 'w'}:${g.dayNight ? g.dayNight.day : 0}`; }
  wkey(k) { return `${this.game.worldUid || 'w'}:${k}`; }
  log(kind, text) { this.p.history.unshift({ at: Date.now(), kind, text }); if (this.p.history.length > 150) this.p.history.length = 150; }
  dirty() { this._dirty = true; this.game._profileDirty = true; if (this.ui) this.ui.changed(); }
  syncProfile() { const n = this.game.net; if (n && n.online) n.syncProfile(); }
  update(dt) {
    this._t = (this._t || 0) - dt;
    if (this._t > 0) return;
    this._t = 1;
    if (((this._n = (this._n || 0) + 1) % 5) === 0) this.ach.dirty = true; // friends / clan / online state change outside gameplay hooks
    this.ach.check();
    if (this._dirty) { this._dirty = false; this.game.save.saveProfile(); }
  }
  /* ---------------- gameplay hooks ---------------- */
  onStat(key, n) {
    const x = XP_CONFIG.stats[key];
    if (x && n > 0 && this.game.state === 'game') this.xp.add(x[0] * n, x[1], { cat: x[1] });
    if (XP_CONFIG.stats[key] && x[1] === 'gathering' && n > 0) this.game.save.profile.stats.resources_gathered = (this.game.save.profile.stats.resources_gathered || 0) + n;
    this.ach.dirty = true;
  }
  onNewDay(day) {
    const p = this.p;
    if (day > p.bestDay) p.bestDay = Math.min(day, 100);
    this.xp.add(XP_CONFIG.once.day, 'survival', { key: this.wkey('day:' + day) });
    this.ach.dirty = true;
  }
  onLocation(id, island, type) {
    const secret = type === 'secret';
    this.xp.add(secret ? XP_CONFIG.once.secret : XP_CONFIG.once.location, 'exploration', { key: this.wkey('loc:' + island + ':' + id) });
    if (secret && !this.p.once[this.wkey('secret:' + island + ':' + id)]) { this.p.once[this.wkey('secret:' + island + ':' + id)] = 1; this.game.stats('secrets_found', 1); } // each hidden place counts once
    // whole island explored?
    const g = this.game, all = g.world.locations.filter((l) => l.def).map((l) => l.id);
    if (all.length && all.every((x) => g.player.discovered.includes(x)) && !this.p.islandsComplete.includes(island)) {
      this.p.islandsComplete.push(island); this.log('exploration', `Explored every location on ${island}`);
      if (this.game.cos) this.game.cos.onIslandExplored(island); // Part 14
      this.skills.grantPoints(1, `Exploration milestone: every location on ${(ISLANDS.find((i) => i.id === island) || {}).name || island}`, 'explored:' + island);
    }
    this.ach.dirty = true;
  }
  onIsland(island) {
    if (!this.p.islands.includes(island)) {
      this.p.islands.push(island); this.log('exploration', `First visit: ${(ISLANDS.find((i) => i.id === island) || {}).name || island}`);
      if (this.p.islands.length === 3) this.skills.grantPoints(1, 'Exploration milestone: 3 islands visited', 'islands:3');
      if (this.p.islands.length === 6) this.skills.grantPoints(1, 'Exploration milestone: all 6 islands visited', 'islands:6');
    }
    this.xp.add(XP_CONFIG.once.island, 'exploration', { key: 'island:' + island }); // once per profile
    this.ach.dirty = true;
  }
  onVehicle(type) { if (type && !this.p.vehicles.includes(type)) { this.p.vehicles.push(type); this.ach.dirty = true; this.dirty(); } }
  onItemSeen(id) { if (!this.p.seen.includes(id)) { this.p.seen.push(id); this.ach.dirty = true; } }
  onQuestClaimed(id) { if (SP_QUESTS.includes(id)) this.skills.grantPoints(1, `Main story: ${(QUESTS.find((q) => q.id === id) || {}).name || id}`, 'quest:' + id); }
  /* skill effect helpers (level of a skill) */
  sk(id) { return this.skills.lvl(id); }
  chance(id, perLevel) { const l = this.sk(id); return l > 0 && Math.random() < l * perLevel; }
}

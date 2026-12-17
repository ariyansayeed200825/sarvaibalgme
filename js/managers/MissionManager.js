/* =========================================================
   MissionManager (Part 9): daily missions and group missions.
   (Mission-board missions are quests with npc 'board' and run
   on QuestManager — one quest engine, no duplicated logic.)

   Daily missions: three per day, chosen deterministically from
   DAILY_POOL by world seed + day. Progress = gameplay counters
   since the start of that day. At the daily reset, completed
   but unclaimed dailies are paid once (RewardManager ledger),
   unfinished ones become 'failed'. No double resets: a day's
   list is generated only once and saved.

   Group missions (shared worlds only): a camp stockpile kept on
   the SERVER; players with build permission donate items, the
   server tracks contributors and pays each contributor once.
   ========================================================= */
class MissionManager {
  constructor(game, story) { this.game = game; this.story = story; this.daily = null; this.history = []; this.group = null; }
  get g() { return this.game; }
  /* deterministic pick for a day */
  _pick(day) {
    const seed = (this.g.world.def ? this.g.world.def.seed : 1) * 131 + day * 7919;
    const rng = MathU.rng(seed);
    const pool = DAILY_POOL.filter((m) => !m.minDay || day >= m.minDay);
    const out = [];
    while (out.length < 3 && pool.length) {
      const m = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      const goal = m.goal[0] + Math.floor(rng() * (m.goal[1] - m.goal[0] + 1));
      out.push({ id: m.id, label: m.label, stat: m.stat, goal, base: this.g.progress.get(m.stat), reward: m.reward, claimed: false, status: 'active' });
    }
    return out;
  }
  ensureDaily() {
    const day = this.g.dayNight.day;
    if (this.daily && this.daily.day === day) return;
    if (this.daily && this.daily.day < day) this._closeDay();
    this.daily = { day, list: this._pick(day) };
  }
  progress(m) { return Math.min(m.goal, Math.max(0, this.g.progress.get(m.stat) - m.base)); }
  done(m) { return this.progress(m) >= m.goal; }
  claim(i) {
    this.ensureDaily();
    const m = this.daily.list[i];
    if (!m) return { error: 'No such mission' };
    if (m.claimed) return { error: 'Already claimed' };
    if (!this.done(m)) return { error: 'Not complete yet' };
    const r = this.g.story.rewards.grant(`daily:${this.daily.day}:${m.id}`, m.reward);
    if (r.error) return r;
    m.claimed = true; m.status = 'claimed';
    this.g.stats('dailies_done', 1);
    this.g.audio.sfx('reward');
    this.g.notify('mission', `📅 Daily mission reward: ${m.label} — ${r.lines.join(', ')}`);
    return { ok: true, msg: `Daily mission complete: ${r.lines.join(', ')}` };
  }
  // daily reset: pay completed-but-unclaimed once, fail the rest, archive
  _closeDay() {
    const D = this.daily;
    let paid = 0;
    for (const m of D.list) {
      if (m.claimed) continue;
      if (this.done(m)) { const r = this.g.story.rewards.grant(`daily:${D.day}:${m.id}`, m.reward); if (r.ok) { m.claimed = true; m.status = 'claimed'; paid++; this.g.stats('dailies_done', 1); } }
      else m.status = 'failed';
    }
    this.history.unshift({ day: D.day, list: D.list.map((m) => ({ id: m.id, label: m.label, goal: m.goal, status: m.status })) });
    this.history = this.history.slice(0, 10);
    if (paid) { this.g.ui.toast(`📅 ${paid} finished daily mission${paid > 1 ? 's' : ''} from Day ${D.day} paid out`, 'good'); this.g.notify('mission', `📅 ${paid} daily mission reward${paid > 1 ? 's' : ''} from Day ${D.day} paid out`); }
  }
  onNewDay() { this.ensureDaily(); this.g.ui.toast('📅 New daily missions are available (Journal → Story)', 'info'); }

  /* ---------------- group missions (server-side in shared worlds) ---------------- */
  async refreshGroup() {
    if (!this.g.mp.inWorld) { this.group = null; return; }
    try { this.group = await this.g.net.request('group_status', {}); } catch (e) { this.group = null; }
  }
  async contribute(mid, item, qty) {
    const inv = this.g.inventory;
    qty = Math.floor(qty);
    if (!(qty > 0) || inv.count(item) < qty) return { error: 'You do not have that many' };
    try {
      const r = await this.g.net.request('group_give', { mission: mid, item, qty });
      inv.consume({ [item]: r.accepted }); // only what the server accepted leaves your bag
      this.group = r.status;
      this.g.stats('group_contributions', r.accepted);
      return { ok: true, msg: `Donated ${r.accepted} ${ITEMS[item].name}` };
    } catch (e) { return { error: e.message }; }
  }
  async claimGroup(mid) {
    const M = GROUP_MISSIONS.find((m) => m.id === mid);
    try {
      const r = await this.g.net.request('group_claim', { mission: mid });
      const res = this.g.story.rewards.grant(`group:${r.world}:${mid}`, M.reward);
      this.group = r.status;
      if (res.ok) this.g.stats('group_missions', 1);
      return res.ok ? { ok: true, msg: `${M.name}: ${res.lines.join(', ')}` } : res;
    } catch (e) { return { error: e.message }; }
  }
  serialize() { return { daily: this.daily, history: this.history }; }
  restore(d) { this.daily = d && d.daily || null; this.history = d && d.history || []; }
}

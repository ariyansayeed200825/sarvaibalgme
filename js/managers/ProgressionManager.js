/* =========================================================
   ProgressionManager: per-world survival progression.
   Tracks gameplay statistics for the current save, unlocks
   milestones (which gate recipes, building pieces, tools,
   storage and map locations) only from real achievements,
   and drives the Journal objectives.
   ========================================================= */
class ProgressionManager {
  constructor(game) {
    this.game = game;
    this.reset();
  }
  reset() {
    this.w = {}; // world stats for this save
    this.unlocked = new Set();
    this.done = new Set();
  }
  get(key) { return this.w[key] || 0; }
  isUnlocked(id) { return !id || this.unlocked.has(id); }
  /* what a milestone unlocks (for notifications and the Journal) */
  unlocksOf(id) {
    return [
      ...RECIPES.filter((r) => r.unlock === id).map((r) => ITEMS[r.out].name + ' recipe'),
      ...BUILD_PIECES.filter((b) => b.unlock === id).map((b) => b.name + ' (build)'),
      ...(id === 'explorer' ? ['Hidden locations shown on the compass'] : []),
    ];
  }
  event(key, n = 1, silent = false) {
    this.w[key] = (this.w[key] || 0) + n;
    this.check(silent);
  }
  check(silent) {
    const ui = this.game.ui;
    for (const id in MILESTONES) {
      if (this.unlocked.has(id) || !MILESTONES[id].test(this.w)) continue;
      this.unlocked.add(id);
      const pr = this.game.save.profile; // Part 11: achievements shown on the social profile
      pr.achievements = pr.achievements || [];
      if (!pr.achievements.includes(id)) { pr.achievements.push(id); this.game.save.saveProfile(); }
      if (!silent) {
        const list = this.unlocksOf(id);
        ui.toast(`🔓 ${MILESTONES[id].name}: ${list.slice(0, 3).join(', ')}`, 'good', true);
        this.game.audio.sfx('reward');
        this.game.addXP(30, 'milestones', { key: this.game.prog.wkey('ms:' + id) });
      }
    }
    let changed = false;
    for (const ch of OBJECTIVES) for (const o of ch.items) {
      if (this.done.has(o.id) || this.get(o.stat) < o.goal) continue;
      this.done.add(o.id); changed = true;
      if (!silent) { ui.toast(`✔ ${o.text}`, 'good'); this.game.addXP(20, 'milestones', { key: this.game.prog.wkey('obj:' + o.id) }); }
    }
    if (changed || !silent) ui.renderObjectives && ui.renderObjectives();
  }
  /* current chapter = first chapter with unfinished objectives */
  currentChapter() { return OBJECTIVES.find((c) => c.items.some((o) => !this.done.has(o.id))) || null; }
  serialize() { return { w: this.w, unlocked: [...this.unlocked], done: [...this.done] }; }
  restore(d) {
    this.reset();
    if (d) { this.w = { ...d.w }; (d.unlocked || []).forEach((x) => this.unlocked.add(x)); (d.done || []).forEach((x) => this.done.add(x)); }
    this.check(true);
  }
}

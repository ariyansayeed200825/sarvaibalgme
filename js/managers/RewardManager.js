/* =========================================================
   RewardManager (Part 9): the single place rewards are paid.
   Every reward has a unique key (quest:<id>#<n>, daily:<day>:<id>,
   event:<id>, ending:<id>, group:<world>:<id>…) recorded in a
   ledger that is saved with the world, so a reward can never
   be paid twice — not by double clicks, reloads or races.
   Reward fields: coins, xp, items, friend (npc), everyone,
   flag, blueprint, chart (island access), recipe (cooking),
   unlock (progression milestone), loot (bonus loot table).
   ========================================================= */
class RewardManager {
  constructor(game) { this.game = game; this.ledger = new Set(); }
  has(key) { return this.ledger.has(key); }
  /* pay a reward once; returns { ok, items, lines } or { error } */
  grant(key, r, opts = {}) {
    if (!r) return { error: 'No reward' };
    if (this.ledger.has(key)) return { error: 'Reward already claimed' };
    this.ledger.add(key);
    const g = this.game, inv = g.inventory, lines = [];
    const items = { ...(r.items || {}) };
    if (r.loot) { const b = Loot.roll(r.loot, { luck: inv.stat('luck'), island: g.world.def && g.world.def.id }); for (const k in b) items[k] = (items[k] || 0) + b[k]; }
    if (Object.keys(items).length) {
      const res = inv.addItems(items);
      // never lose a reward: what doesn't fit is dropped at your feet
      if (!res.ok && g.player) { for (const k in items) g.resources.addDrop(makeStack(k, items[k]), g.player.pos.slice()); g.ui.toast('Bag full — your reward was placed at your feet', 'warn'); }
      if (g.ui.feedback) g.ui.feedback(items);
      lines.push(...Object.entries(items).map(([k, n]) => `${n}× ${ITEMS[k].name}`));
    }
    if (r.coins) { const c = g.currency.add('coins', r.coins, opts.reason || 'reward', { key: 'rw:' + (g.worldUid || '') + ':' + key, note: key }); if (c) lines.push(`◉ ${c} coins`); }
    // Part 14: gems for daily / group missions, NPC quests, endings (one-time keys + daily caps) and cosmetic rewards
    if (g.cos) { const gm = g.cos.gemsForReward(key, r, opts); if (gm) lines.push(`◆ ${gm} gems`); }
    for (const id of [r.cosmetic, ...(r.cosmetics || [])].filter(Boolean)) if (g.cos && g.cos.cos.grant(id, opts.npc ? `Gift from ${(NPC_DEFS.find((n) => n.id === opts.npc) || {}).name || 'an NPC'}` : 'Reward')) lines.push(`${COSMETIC_BY_ID[id].icon} ${COSMETIC_BY_ID[id].name}`);
    if (r.xp) { g.addXP(r.xp, opts.reason === 'quest' ? 'quests' : 'story'); lines.push(`⭐ ${r.xp} XP`); }
    const npc = opts.npc && g.npcs.get(opts.npc);
    if (npc && r.friend) { g.npcs.addFriendship(npc, r.friend, opts.reason || 'quest'); lines.push(`💛 ${npc.def.name} +${r.friend}`); }
    if (r.everyone) for (const n of g.npcs.list) if (n !== npc) g.npcs.addFriendship(n, r.everyone);
    if (r.flag && !g.explore.s.flags[r.flag]) { g.explore.s.flags[r.flag] = true; if (r.flag === 'mechanic') lines.push('⚙ Engine repair learned'); }
    if (r.blueprint && !g.explore.hasBlueprint(r.blueprint)) { g.explore.s.blueprints.push(r.blueprint); lines.push(`📘 ${BLUEPRINTS[r.blueprint].name}`); }
    if (r.chart && !g.explore.s.charts.includes(r.chart)) { // island access, exactly like charts found while exploring
      g.explore.s.charts.push(r.chart);
      const pr = g.save.profile;
      if (!pr.unlockedIslands.includes(r.chart)) pr.unlockedIslands.push(r.chart);
      g.stats('charts', 1); lines.push(`🧭 Sea chart: ${ISLANDS.find((i) => i.id === r.chart).name} (sail there by boat)`);
    }
    if (r.recipe && g.farm.learn(r.recipe)) lines.push(`🍳 Recipe: ${Farm.recipe(r.recipe).name}`);
    if (r.unlock && MILESTONES[r.unlock] && !g.progress.isUnlocked(r.unlock)) { g.progress.unlocked.add(r.unlock); lines.push(`🔓 ${MILESTONES[r.unlock].name}`); }
    g.save.saveProfile();
    g.stats('rewards_claimed', 1);
    return { ok: true, items, lines };
  }
  serialize() { return [...this.ledger]; }
  restore(d) { this.ledger = new Set(d || []); }
}

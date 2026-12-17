/* =========================================================
   CraftingManager: recipe database checks (materials,
   stations, progression unlocks), timed crafting queue that
   consumes materials up-front and delivers the product, plus
   crafting feedback and statistics.
   ========================================================= */
class CraftingManager {
  constructor(game) {
    this.game = game;
    this.queue = [];
  }
  get recipes() { return RECIPES; }
  recipe(id) { return RECIPES.find((r) => r.id === id); }
  nearStation(type) {
    const p = this.game.player;
    if (!p) return false;
    return this.game.building.structures.some((s) => s.type === type && s.done && (type !== 'campfire' || s.lit) && V3.dist2D(s.pos, p.pos) < 4.5);
  }
  unlocked(r) { return this.game.progress.isUnlocked(r.unlock) && (!r.blueprint || (this.game.explore && this.game.explore.hasBlueprint(r.blueprint))); }
  lockText(r) { return !this.game.progress.isUnlocked(r.unlock) ? MILESTONES[r.unlock].desc : `Needs the ${BLUEPRINTS[r.blueprint].name} (find it while exploring)`; }
  /* full status used by the UI: ok + reason + per-ingredient have/need */
  status(r, times = 1) {
    const inv = this.game.inventory;
    if (r.disabled) return { ok: false, why: 'This recipe is disabled on this server', parts: [] };
    if (r.skill && !this.game.prog.sk(r.skill)) return { ok: false, why: `Requires the ${(SKILLS.find((S) => S.id === r.skill) || {}).name} skill`, parts: [] }; // Part 12
    const parts = Object.entries(r.cost).map(([id, n]) => ({ id, need: n * times, have: inv.count(id) }));
    if (!this.unlocked(r)) return { ok: false, locked: true, why: `Locked — ${this.lockText(r)}`, parts };
    if (r.station === 'campfire' && !this.nearStation('campfire')) return { ok: false, why: 'Stand next to a lit campfire', parts };
    if (r.station === 'workbench' && !this.nearStation('workbench')) return { ok: false, why: 'Requires a workbench nearby', parts };
    if (r.station && r.station !== 'campfire' && r.station !== 'workbench' && !this.nearStation(r.station)) return { ok: false, why: `Requires a ${(BUILD_PIECES.find((p) => p.id === r.station) || { name: r.station }).name} nearby`, parts };
    if (parts.some((p) => p.have < p.need)) return { ok: false, why: 'Missing materials', parts };
    return { ok: true, parts };
  }
  canCraft(r) { return this.status(r); }
  craft(id, times = 1) {
    const r = this.recipe(id);
    if (!r) return { ok: false, why: 'Unknown recipe' };
    const st = this.status(r, times);
    if (!st.ok) return st;
    const inv = this.game.inventory;
    const cost = {};
    for (const k in r.cost) cost[k] = r.cost[k] * times;
    // the product must fit once the materials are removed
    const sim = new Container(inv.bag.size); sim.restore(inv.bag.serialize());
    for (const k in cost) sim.remove(k, cost[k]);
    for (const q of this.queue) sim.add({ [q.r.out]: q.r.qty });
    if (!sim.canAdd({ [r.out]: r.qty * times })) return { ok: false, why: 'Not enough inventory space for the result' };
    inv.consume(cost);
    for (let i = 0; i < times; i++) this.queue.push({ r, t: 0 });
    return { ok: true };
  }
  get current() { return this.queue[0] || null; }
  update(dt) {
    const q = this.queue[0];
    if (!q) return;
    q.t += dt * (1 / (1 - 0.12 * this.game.prog.sk('c_swift'))) / (this.game.territory ? this.game.territory.craftMult() : 1); // Part 12: Swift Hands · Part 18: clan crafting station
    if (q.t >= q.r.time) {
      const res = this.game.inventory.addItems({ [q.r.out]: q.r.qty });
      if (!res.ok) { q.t = q.r.time; if (!this._warned) { this.game.ui.toast('Inventory full — crafting paused until you make room', 'warn'); this._warned = true; } return; }
      this._warned = false;
      this.queue.shift();
      this.game.audio.sfx('craft');
      this.game.ui.feedback({ [q.r.out]: q.r.qty });
      this.game.ui.toast(`Crafted ${q.r.qty > 1 ? q.r.qty + '× ' : ''}${ITEMS[q.r.out].name}`, 'good');
      this.game.stats('crafted', 1);
      this.game.stats('made_' + q.r.id, 1);
      if (ITEMS[q.r.out].category === 'clothing') this.game.stats('clothing_made', q.r.qty);
      // Part 12: Thrifty — chance to get one ingredient back
      if (q.r.cost && this.game.prog.chance('c_thrift', 0.08)) { const k = Object.keys(q.r.cost)[0]; if (ITEMS[k] && this.game.inventory.addItems({ [k]: 1 }).ok) this.game.ui.toast(`🧰 Thrifty: got 1 ${ITEMS[k].name} back`, 'info'); }
      if (q.r.upgrade) this.game.stats('tools_upgraded', 1);
      if (['compost', 'organic_fertilizer', 'advanced_fertilizer'].includes(q.r.out)) this.game.stats('compost_made', q.r.qty);
      if (q.r.out === 'crab_cooked') this.game.stats('cooked', 1);
    }
  }
  serialize() { return this.queue.map((q) => [q.r.id, Math.round(q.t * 10) / 10]); }
  restore(list) { this.queue = (list || []).map(([id, t]) => ({ r: this.recipe(id), t })).filter((q) => q.r); }
}

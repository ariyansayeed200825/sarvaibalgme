/* =========================================================
   ResourceManager: every harvestable world object (trees,
   rocks, scrap, plants, food, collectables, loot) and world
   item pickups (dropped items). Quantities, tool rules,
   durability wear, hit effects, timed regeneration with
   world persistence, and an interaction provider.
   ========================================================= */
// respawn in in-game hours (0 = permanently removed once used)
const RES_TYPES = {
  tree: { verb: 'Chop', gather: 'wood', qty: 6, respawn: 48, sfx: 'chop', tool: true, radius: 0.45, label: 'Wood' },
  rock: { verb: 'Mine', gather: 'stone', qty: 6, respawn: 72, sfx: 'stone', tool: true, radius: 1.0, label: 'Stone' },
  scrap: { verb: 'Salvage', gather: 'scrap', qty: 4, respawn: 96, sfx: 'metal', tool: true, radius: 0.8, label: 'Scrap' },
  wreck: { verb: 'Salvage', gather: 'scrap', qty: 14, respawn: 0, sfx: 'metal', tool: true, radius: 2.2, label: 'Scrap' },
  fiber: { verb: 'Harvest', item: 'fiber', amount: [2, 3], respawn: 24, sfx: 'pickup', radius: 0.4, plant: true },
  berry: { verb: 'Pick', item: 'berries', amount: [2, 3], respawn: 18, sfx: 'pickup', radius: 0.6, plant: true },
  branch: { verb: 'Pick up', item: 'branch', amount: [2, 3], respawn: 24, sfx: 'pickup', radius: 0 },
  coconut: { verb: 'Pick up', item: 'coconut', amount: [1, 1], respawn: 30, sfx: 'pickup', radius: 0 },
  crab: { verb: 'Catch', item: 'crab_raw', amount: [1, 1], respawn: 20, sfx: 'pickup', radius: 0 },
  shell: { verb: 'Pick up', item: 'shell', amount: [1, 2], respawn: 36, sfx: 'pickup', radius: 0 },
  bottle: { verb: 'Pick up', item: 'bottle_empty', amount: [1, 1], respawn: 0, sfx: 'pickup', radius: 0 },
  crate: { verb: 'Search', loot: true, respawn: 0, sfx: 'door', radius: 0.6 },
  chest: { verb: 'Open', loot: true, respawn: 0, sfx: 'reward', radius: 0.6 },
  drop: { verb: 'Pick up', respawn: 0, sfx: 'pickup', radius: 0 },
  // Part 5: island-specific resources
  herb: { verb: 'Harvest', item: 'wild_herbs', amount: [1, 2], respawn: 24, sfx: 'pickup', radius: 0.4, plant: true },
  ore: { verb: 'Mine', item: 'iron_ore', amount: [1, 2], respawn: 48, sfx: 'stone', radius: 0.8 },
  note: { verb: 'Read', respawn: 0, sfx: 'pickup', radius: 0 }, // Part 9: story notes, journals and glyphs
  cache: { verb: 'Dig up', loot: true, respawn: 0, sfx: 'reward', radius: 0.4 }, // Part 8: hidden world discoveries
  relic: { verb: 'Take', item: 'ancient_relic', amount: [1, 1], respawn: 0, sfx: 'reward', radius: 0.55 },
  ice: { verb: 'Chip', item: 'ice_chunk', amount: [1, 2], respawn: 30, sfx: 'stone', radius: 0.6 },
  sulfur: { verb: 'Collect', item: 'sulfur', amount: [1, 2], respawn: 36, sfx: 'stone', radius: 0.6 },
};


class ResourceManager {
  constructor(game) {
    this.game = game;
    this.clear();
  }
  clear() {
    this.nodes = []; this.byId = new Map(); this.falling = []; this.shaking = new Set(); this.regrowing = [];
    this.grid = new Map(); this.dropSeq = 0; this._regenT = 0;
    if (this.chips) for (const c of this.chips) c.visible = false;
    this.chips = null;
  }
  _cell(x, z) { return Math.floor(x / 10) + ',' + Math.floor(z / 10); }
  _index(n) { const k = this._cell(n.pos[0], n.pos[2]); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(n); n._cell = k; }
  _unindex(n) { const a = this.grid.get(n._cell); if (a) { const i = a.indexOf(n); if (i >= 0) a.splice(i, 1); } }
  near(x, z) {
    const out = [], cx = Math.floor(x / 10), cz = Math.floor(z / 10);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) { const a = this.grid.get(i + ',' + j); if (a) out.push(...a); }
    return out;
  }
  add(type, sceneNode, pos, extra = {}) {
    const def = RES_TYPES[type];
    const id = extra.id || type + '_' + this.nodes.length;
    const max = extra.qty ?? def.qty ?? 1;
    const n = { id, type, def, node: sceneNode, pos, qty: max, max, depletedAt: null, opened: false, name: extra.name || type, collider: null, kind: extra.kind, loot: extra.loot, table: extra.table, baseScale: sceneNode.scale };
    if (def.radius && extra.collide !== false) n.collider = this.game.world.addCollider({ type: 'circle', x: pos[0], z: pos[2], r: extra.radius ?? def.radius * (sceneNode.scale || 1), y0: pos[1] - 1, y1: pos[1] + (extra.height || 6) });
    this.nodes.push(n);
    this.byId.set(id, n);
    this._index(n);
    return n;
  }
  /* ---------- world item pickups (dropped items) ---------- */
  addDrop(stack, pos, id) {
    const M = this.game.models, it = ITEMS[stack.id];
    const mesh = M.get('drop_' + stack.id, () => Models[it.model]());
    const node = new Node(mesh, { pos, rot: [0, Math.random() * 6, 0], scale: Math.min(1.4, 0.55 / Math.max(0.15, mesh.radius)) });
    this.game.world.root.add(node);
    const n = this.add('drop', node, pos, { id: id || 'drop_' + Date.now().toString(36) + '_' + this.dropSeq++, name: `${it.name}${stack.qty > 1 ? ' ×' + stack.qty : ''}`, collide: false });
    n.stack = stack;
    return n;
  }
  _removeNode(n) {
    this._unindex(n);
    this.byId.delete(n.id);
    const i = this.nodes.indexOf(n); if (i >= 0) this.nodes.splice(i, 1);
    if (n.node.parent) n.node.parent.remove(n.node);
  }
  available(n) { return n.qty > 0 && !n.opened && !n.picked; }
  label(n) { return n.def.gather ? `${n.def.verb} ${n.name}` : `${n.def.verb} ${n.name}`; }

  /* ---------- interaction provider ---------- */
  interactables(pos, facing, out) {
    const tool = this.game.inventory.equippedTool;
    for (const n of this.near(pos[0], pos[2])) {
      if (!this.available(n)) continue;
      if (Math.abs(n.pos[1] - pos[1]) > 3.5) continue;
      const dx = n.pos[0] - pos[0], dz = n.pos[2] - pos[2], dd = Math.hypot(dx, dz);
      const d = dd - (n.def.radius ? n.def.radius * (n.node.scale || 1) : 0);
      if (d > 2.2) continue;
      const dot = dd > 0.3 ? (dx * facing[0] + dz * facing[2]) / dd : 1;
      if (dot < 0.15) continue;
      const def = n.def;
      let detail = '', hint = '';
      if (def.gather) {
        detail = `${def.label} ${n.qty}/${n.max}`;
        const amt = tool && ITEMS[tool.id].gather ? ITEMS[tool.id].gather[def.gather] || 0 : 0;
        if (amt) hint = `${ITEMS[tool.id].name} · ${Math.ceil((tool.dur / ITEMS[tool.id].durability) * 100)}%`;
        else {
          const alt = this.game.inventory.bag.slots.find((s) => s && ITEMS[s.id].gather && ITEMS[s.id].gather[def.gather]);
          hint = alt ? `Will equip ${ITEMS[alt.id].name}` : 'Needs an Axe, Pickaxe or Hammer';
        }
      } else if (def.loot) detail = n.rolled ? `${Object.values(n.rolled).reduce((a, b) => a + b, 0)} items left` : n.type === 'cache' ? 'Something is buried here…' : 'Unsearched container';
      else if (n.type === 'drop') detail = ITEMS[n.stack.id].name;
      out.push({
        key: n.id, name: n.name, detail, hint, pos: n.pos, score: d - dot,
        actions: [{ key: 'interact', label: def.verb + (def.gather ? ' (hold)' : ''), hold: !!def.gather, interval: 0.55, anim: def.gather === 'wood' ? 'chop' : def.gather === 'stone' ? 'mine' : def.gather ? 'gather' : def.loot ? 'use' : 'pick', run: () => this.hit(n) }], // Part 20: action-specific animation
      });
    }
  }
  /* one interaction with a node. returns {items, depleted} or {error} */
  hit(n) {
    if (!this.available(n)) return { error: 'Nothing left here' };
    const def = n.def, inv = this.game.inventory, A = this.game.audio;
    if (def.gather) {
      const r = inv.ensureToolFor(def.gather);
      if (!r.tool) return { error: 'You need a tool: craft a Stone Axe or use your Stone Hammer.' };
      if (r.switched) this.game.ui.toast(`Equipped ${ITEMS[r.tool.id].name}`, 'info');
      const PG = this.game.prog, fr = 1 + 0.3 * PG.sk('g_forager'); // Part 12 skills: Strong Swing, Forager
      const amt = ITEMS[r.tool.id].gather[def.gather] + (PG.chance('g_swing', 0.2) ? 1 : 0);
      const take = Math.min(amt, n.qty);
      const items = { [def.gather]: take };
      if (n.type === 'tree' && Math.random() < 0.3 * fr) items.fiber = 1;
      if (n.type === 'tree' && Math.random() < 0.25 * fr) items.branch = 1;
      if (n.type === 'tree' && n.kind === 'palm' && Math.random() < 0.12 * fr) items.coconut = 1;
      if (n.type === 'rock' && Math.random() < (ITEMS[r.tool.id].flint || (ITEMS[r.tool.id].toolType === 'pickaxe' ? 0.35 : 0.1)) * fr) items.flint = 1;
      if (n.type === 'wreck' && Math.random() < 0.3) items.wood = 1;
      // Part 8: bonus finds from the resource's loot table (gloves & luck raise the chance)
      const bonus = Loot.find('find_' + (def.gather === 'wood' ? 'tree' : def.gather === 'stone' ? 'rock' : 'scrap'), { gather: inv.stat('gather'), luck: inv.stat('luck') + 0.25 * PG.sk('g_eye'), island: this.game.world.def && this.game.world.def.id }); // Keen Eye
      if (bonus) for (const k in bonus) items[k] = (items[k] || 0) + bonus[k];
      if (!inv.canAdd(items)) return { error: 'Inventory full — drop or store something first.' };
      inv.addItems(items);
      n.qty -= take;
      for (const k in items) this.game.stats(k, items[k]);
      A.sfx(def.sfx);
      this._effects(n);
      if (!PG.chance('g_care', 0.15)) inv.damageEquipped(1); // Tool Care
      if (n.qty <= 0) this._deplete(n);
      return { items, depleted: n.qty <= 0 };
    }
    if (n.type === 'note') { const r = this.game.story.discoveries.read(n); A.sfx('reward'); return r; }
    if (def.loot) {
      // Part 8: roll the container once (fixed contents + its loot table), then open the loot window.
      // What is left stays in the container (saved); it counts as opened only when emptied.
      // shared worlds: the first player to open a container claims it on the server (no duplicate loot)
      if (this.game.mp && this.game.mp.inWorld && !n.claimed) {
        this.game.mp.req('res_deplete', { id: n.id }).then(() => { n.claimed = true; this.hit(n); }).catch((e) => { this.game.ui.toast(e.message === 'Already gathered by someone else' ? 'Someone already looted this' : e.message, 'warn'); n.opened = true; n.qty = 0; this._swapOpened(n); });
        return {};
      }
      if (!n.rolled) {
        const rolled = Loot.roll(n.table || n.type, { luck: inv.stat('luck'), island: this.game.world.def && this.game.world.def.id });
        n.rolled = { ...(n.loot || {}) };
        for (const k in rolled) n.rolled[k] = (n.rolled[k] || 0) + rolled[k];
        this.game.stats('containers_opened', 1);
        if (n.type === 'cache') this.game.stats('caches_found', 1);
      }
      A.sfx(def.sfx);
      this.game.ui.loot.open({
        title: n.name, sub: n.type === 'cache' ? 'Hidden cache' : n.type === 'chest' ? 'Chest' : 'Container', items: n.rolled,
        onTake: (taken) => { if (taken.map_piece) this.game.stats('maps', taken.map_piece); },
        onEmpty: () => { n.opened = true; this._swapOpened(n); this._deplete(n); },
      });
      return {};
    }
    if (n.type === 'drop') {
      if (ItemDB.isQuest(n.stack.id) ? !inv.quest.addStack({ ...n.stack }) : !inv.bag.addStack({ ...n.stack })) return { error: 'Inventory full — the item stays on the ground.' };
      n.picked = true;
      inv.changed();
      inv.gained({ [n.stack.id]: n.stack.qty });
      if (n.id.startsWith('qi_')) this.game.quests.onQuestPickup(n.id);
      this._removeNode(n);
      A.sfx('pickup');
      return { items: { [n.stack.id]: n.stack.qty }, depleted: true };
    }
    const [a, b] = def.amount;
    let q = a + Math.floor(Math.random() * (b - a + 1));
    const tool = inv.equippedTool;
    if (def.plant && tool && ITEMS[tool.id].plantBonus) { q += ITEMS[tool.id].plantBonus; inv.damageEquipped(1); }
    const items = { [def.item]: q };
    if (def.bonus && Math.random() < def.bonus[1] * (def.bonus[0] === 'pearl' && this.game.expedition ? this.game.expedition.pearlBoost() : 1)) items[def.bonus[0]] = 1; // Parts 25/26: pearls in oysters
    if (!inv.bag.canAdd(items)) return { error: 'Inventory full — the item stays where it is.' };
    inv.addItems(items);
    for (const k in items) this.game.stats(k, items[k]);
    n.qty = 0;
    A.sfx(def.sfx);
    this._deplete(n);
    return { items, depleted: true };
  }
  /* hit feedback: shake + pooled chips (no per-hit allocations) */
  _effects(n) {
    n.shake = 0.25;
    this.shaking.add(n);
    if (!this.chips) {
      const W = this.game.world;
      this.chips = [];
      for (let i = 0; i < 10; i++) { const c = new Node(this.game.models.get('chip', () => Models.chip()), { castShadow: false }); c.visible = false; c.userData = { v: [0, 0, 0], life: 0 }; W.root.add(c); this.chips.push(c); }
    }
    const tint = n.type === 'tree' || n.type === 'wreck' && n.name.includes('Boat') ? [1, 1, 1] : n.type === 'rock' ? [0.75, 0.73, 0.7] : [0.7, 0.45, 0.3];
    const p = this.game.player.pos;
    for (let i = 0; i < 5; i++) {
      const c = this.chips.find((x) => !x.visible) || this.chips[i];
      const dir = V3.norm([p[0] - n.pos[0] + (Math.random() - 0.5) * 2, 0, p[2] - n.pos[2] + (Math.random() - 0.5) * 2]);
      c.pos = [n.pos[0] + dir[0] * 0.5, p[1] + 1.1, n.pos[2] + dir[2] * 0.5];
      c.userData.v = [dir[0] * 2 + (Math.random() - 0.5), 2.5 + Math.random() * 2, dir[2] * 2 + (Math.random() - 0.5)];
      c.userData.life = 0.8; c.visible = true; c.tint = tint;
    }
  }
  _now() { const d = this.game.dayNight; return (d.day - 1) * 24 + d.time; }
  _deplete(n, fromServer) {
    n.depletedAt = this._now();
    if (!fromServer && !n.claimed && n.type !== 'drop' && this.game.mp && this.game.mp.inWorld) this.game.mp.req('res_deplete', { id: n.id }).catch(() => {});
    if (n.def.loot) { n.opened = true; n.qty = 0; this._swapOpened(n); return; } // searched containers stay visible, opened
    if (n.collider) n.collider.active = false;
    if (n.type === 'tree') { n.fall = 0; n.fallDir = Math.random() * Math.PI * 2; this.falling.push(n); }
    else n.node.visible = false;
  }
  _swapOpened(n) {
    if (n.type === 'cache') n.node.mesh = this.game.models.get('cache_open', () => Models.cacheOpen());
    if (n.type === 'crate') n.node.mesh = this.game.models.get('crate_open', () => Models.crate(1, true));
    if (n.type === 'chest') n.node.tint = [0.6, 0.6, 0.6];
  }
  _restore(n, animate) {
    n.qty = n.max; n.depletedAt = null; n.node.visible = true; n.node.rot = [0, n.node.rot[1], 0];
    if (n.collider) n.collider.active = true;
    if (animate) { n.grow = 0; n.node.scale = 0.05; this.regrowing.push(n); }
    else n.node.scale = n.baseScale;
  }
  /* timed regeneration (checked every few seconds, not per frame) */
  regenerate(silent) {
    const now = this._now(), p = this.game.player;
    let nearby = 0;
    for (const n of this.nodes) {
      if (n.depletedAt === null || !n.def.respawn) continue;
      if (now - n.depletedAt >= n.def.respawn * this.game.cfg('resourceRespawn')) {
        const close = p && V3.dist2D(p.pos, n.pos) < 45;
        this._restore(n, close && !silent);
        if (close) nearby++;
      }
    }
    if (nearby && !silent) this.game.ui.toast(`🌱 ${nearby} resource${nearby > 1 ? 's have' : ' has'} regrown nearby`, 'info');
  }
  update(dt) {
    for (const n of this.shaking) {
      n.shake -= dt;
      n.node.rot[2] = Math.sin(n.shake * 60) * 0.03 * Math.max(0, n.shake / 0.25);
      if (n.shake <= 0) { n.node.rot[2] = 0; this.shaking.delete(n); }
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const n = this.falling[i];
      n.fall += dt;
      const t = Math.min(1, n.fall / 1.4);
      n.node.rot[0] = Math.cos(n.fallDir) * t * t * 1.5;
      n.node.rot[2] = Math.sin(n.fallDir) * t * t * 1.5;
      if (n.fall > 2.2) { n.node.visible = false; this.falling.splice(i, 1); }
    }
    for (let i = this.regrowing.length - 1; i >= 0; i--) {
      const n = this.regrowing[i];
      n.grow += dt / 1.5;
      n.node.scale = n.baseScale * MathU.smooth(Math.min(1, n.grow));
      if (n.grow >= 1) { n.node.scale = n.baseScale; this.regrowing.splice(i, 1); }
    }
    if (this.chips) for (const c of this.chips) {
      if (!c.visible) continue;
      const u = c.userData;
      u.life -= dt; u.v[1] -= 12 * dt;
      c.pos = [c.pos[0] + u.v[0] * dt, c.pos[1] + u.v[1] * dt, c.pos[2] + u.v[2] * dt];
      c.rot[0] += dt * 8; c.rot[2] += dt * 6;
      if (u.life <= 0) c.visible = false;
    }
    this._regenT += dt;
    if (this._regenT > 3) { this._regenT = 0; this.regenerate(); }
  }
  serialize() {
    const out = {}, drops = [];
    for (const n of this.nodes) {
      if (n.type === 'drop') { drops.push({ id: n.id, s: [n.stack.id, n.stack.qty, n.stack.dur], p: n.pos.map((v) => Math.round(v * 100) / 100) }); continue; }
      if (n.qty !== n.max || n.opened || n.rolled || n.depletedAt !== null) out[n.id] = { q: n.qty, t: n.depletedAt, o: n.opened, r: n.rolled };
    }
    return { nodes: out, drops };
  }
  restore(data) {
    if (!data) return;
    const nodes = data.nodes || data; // v1 saves stored the map directly
    for (const id in nodes) {
      const n = this.byId.get(id);
      if (!n) continue;
      const s = nodes[id];
      n.qty = s.q; n.opened = s.o; n.rolled = s.r;
      n.depletedAt = s.t !== undefined ? s.t : s.d != null ? (s.d - 1) * 24 : null;
      if (n.opened) this._swapOpened(n);
      if (n.qty <= 0 && !n.def.loot) { n.node.visible = false; if (n.collider) n.collider.active = false; }
    }
    for (const d of data.drops || []) if (ITEMS[d.s[0]]) this.addDrop(makeStack(d.s[0], d.s[1], d.s[2]), d.p, d.id);
    this.regenerate(true);
  }
}

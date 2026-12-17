/* =========================================================
   ExplorationManager (Part 5): exploration locations on every
   island (docks, abandoned camps, caves, hidden resource
   groves, beaches, secret areas, supply locations, landmarks),
   one-time discovery rewards, map fog of war, waypoints, GPS,
   custom markers, blueprints, sea charts (island unlocks),
   island-specific resources and boat travel between islands.

   State that spans islands lives here and is saved with the
   world slot:  discovered / rewarded / revealed / fog /
   markers / waypoint / charts / visited / blueprints / flags.
   ========================================================= */
const FOG_N = 72;
/* Part 15: custom marker types, map regions, discovery scan */
const MARKER_TYPES = {
  home: { icon: '🏠', name: 'Home', color: '#6be27a' }, camp: { icon: '⛺', name: 'Camp', color: '#ffb347' }, resource: { icon: '🪵', name: 'Resource', color: '#c8a26a' },
  danger: { icon: '⚠', name: 'Danger', color: '#ff5b5b' }, quest: { icon: '❗', name: 'Quest', color: '#ffd27a' }, npc: { icon: '🧑', name: 'NPC', color: '#9ad0ff' },
  cave: { icon: '🕳', name: 'Cave', color: '#b0a090' }, treasure: { icon: '💰', name: 'Treasure', color: '#ffe066' }, island: { icon: '🏝', name: 'Island', color: '#46d3ff' }, custom: { icon: '📌', name: 'Custom', color: '#ffd27a' },
};
const MARKER_LIMIT = 50;        // per island (keeps map and mini-map drawing light)
const REGION_N = 6;             // map regions: 6 × 6 sectors, A1 … F6
const SCAN_R = 32;              // resources / NPCs within this range are "seen"
/* what the resource map groups nodes into (only nodes the player has actually seen) */
const RES_MAP = {
  tree: { cat: 'trees', icon: '🌳', name: 'Trees' }, rock: { cat: 'stone', icon: '🪨', name: 'Stone' }, ore: { cat: 'iron', icon: '⛏', name: 'Iron ore' },
  fiber: { cat: 'plants', icon: '🌾', name: 'Fiber plants' }, herb: { cat: 'plants', icon: '🌿', name: 'Wild herbs' }, berry: { cat: 'food', icon: '🫐', name: 'Berry bushes' },
  coconut: { cat: 'food', icon: '🥥', name: 'Coconuts' }, crab: { cat: 'food', icon: '🦀', name: 'Crabs' }, scrap: { cat: 'rare', icon: '⚙', name: 'Scrap' }, wreck: { cat: 'rare', icon: '⚓', name: 'Wreck' },
  sulfur: { cat: 'rare', icon: '🟡', name: 'Sulfur' }, ice: { cat: 'rare', icon: '🧊', name: 'Ice' }, relic: { cat: 'rare', icon: '🏺', name: 'Relic' }, shell: { cat: 'food', icon: '🐚', name: 'Shells' },
};
const SETTLEMENT_TYPES = ['npccamp'];
const LANDMARK_TYPES = ['landmark', 'lookout', 'temple', 'ruins'];

class ExplorationManager {
  constructor(game) {
    this.game = game;
    this.reset();
  }
  reset() {
    this.s = { discovered: {}, rewarded: [], revealed: {}, fog: {}, markers: {}, waypoint: null, charts: [], visited: [], blueprints: [], flags: {}, npcs: [], stats: { driven: 0, sailed: 0, trips: 0 },
      resSeen: {}, npcSeen: {}, primaryBase: null, islandStats: {}, mapped: [], mapFilters: null }; // Part 15
    this.fog = null;
  }
  restore(d) {
    this.reset();
    if (d) for (const k in this.s) if (d[k] !== undefined) this.s[k] = JSON.parse(JSON.stringify(d[k]));
  }
  serialize() {
    if (this.fog && this.island) { this.s.fog[this.island] = this._packFog(); this.snapshotIsland(); }
    return JSON.parse(JSON.stringify(this.s));
  }
  get island() { return this.game.world.def && this.game.world.def.id; }
  /* the player's discovered list for the current island (shared array) */
  discoveredList(island, legacy) {
    if (!this.s.discovered[island]) this.s.discovered[island] = legacy ? legacy.slice() : [];
    return this.s.discovered[island];
  }
  hasBlueprint(id) { return this.s.blueprints.includes(id); }
  flag(k) { return !!this.s.flags[k]; }
  isRevealed(id) { return (this.s.revealed[this.island] || []).includes(id); }
  reveal(id) { const a = (this.s.revealed[this.island] = this.s.revealed[this.island] || []); if (!a.includes(id)) a.push(id); }
  knowsIsland(id) { return this.s.charts.includes(id) || this.game.save.profile.unlockedIslands.includes(id); }

  /* ---------------------------------------------------- world generation */
  build() {
    const g = this.game, W = g.world, T = W.terrain, def = W.def, isl = def.id;
    const content = ISLAND_CONTENT[isl];
    this.content = content;
    this.props = [];
    for (const l of W.locations) l.type = l.type || ({ spring: 'spring', cove: 'cove', lookout: 'lookout', temple: 'temple', camp: 'npccamp' })[l.id] || 'ruins';
    const rng = MathU.rng(def.seed * 97 + 5);
    this.anchors = { spawn: W.spawn };
    const taken = W.locations.map((l) => [l.pos[0], l.pos[2], (l.radius || 10) + 8]);
    taken.push([W.spawn[0], W.spawn[2], 10]);
    this._taken = taken;
    const R = g.resources;
    const free = (x, z, r) => {
      for (const t of taken) if (Math.hypot(t[0] - x, t[1] - z) < t[2] + r) return false;
      const rr = Math.min(r, 5);
      for (const n of R.near(x, z)) if (Math.hypot(n.pos[0] - x, n.pos[2] - z) < rr) return false;
      for (const c of W.nearbyColliders(x, z, r)) {
        const ext = c.type === 'circle' ? c.r : Math.hypot(c.hw, c.hd);
        if (Math.hypot(c.x - x, c.z - z) < ext + rr) return false;
      }
      return true;
    };
    this._free = free;
    const flat = (x, z) => T.normalAt(x, z)[1];
    const dSpawn = (x, z) => Math.hypot(x - W.spawn[0], z - W.spawn[2]);
    const search = (r, ok, tries = 900) => {
      let best = null;
      for (let k = 0; k < tries; k++) {
        const x = (rng() - 0.5) * T.size * 0.86, z = (rng() - 0.5) * T.size * 0.86, h = T.heightAt(x, z);
        const sc = ok(x, z, h);
        if (sc === false || sc === null || !free(x, z, r)) continue;
        if (!best || sc > best[3]) best = [x, h, z, sc];
        if (sc === true) break;
      }
      return best ? [best[0], best[1], best[2]] : null;
    };
    this.locs = [];
    for (const L of content.locations) {
      const type = L.type, lt = LOC_TYPES[type];
      let pos = null, yaw = 0;
      if (type === 'dock') { const d = this._placeDock(T, W); if (d) { pos = d.pos; yaw = d.yaw; this.dock = d; } }
      else if (type === 'beach') {
        const a0 = Math.atan2(W.spawn[2], W.spawn[0]);
        for (let k = 0; k < 80 && !pos; k++) { const b = T.findBeach(a0 + Math.PI * 0.8 + (k % 2 ? 1 : -1) * Math.floor(k / 2) * 0.06); const h = T.heightAt(b[0], b[1]); if (h > 0.2 && free(b[0], b[1], 6)) pos = [b[0], h, b[1]]; }
        yaw = rng() * 6;
      } else if (type === 'landmark') pos = search(5, (x, z, h) => (h > 3 && flat(x, z) > 0.8 && dSpawn(x, z) > 50 ? h : false), 1400);
      else if (type === 'cave') pos = search(6, (x, z, h) => (h > 2.5 && h < 22 && flat(x, z) > 0.5 && flat(x, z) < 0.97 && dSpawn(x, z) > 45 ? 1 - flat(x, z) : false), 1600);
      else if (type === 'camp') pos = search(7, (x, z, h) => (h > 1.5 && h < 12 && flat(x, z) > 0.88 && dSpawn(x, z) > 55 ? flat(x, z) + rng() * 0.05 : false));
      else if (type === 'supply') pos = search(8, (x, z, h) => (h > 1.2 && h < 10 && flat(x, z) > 0.88 && dSpawn(x, z) > 45 ? flat(x, z) + rng() * 0.05 : false));
      else if (type === 'grove') pos = search(9, (x, z, h) => (h > 1.8 && h < 16 && flat(x, z) > 0.82 && dSpawn(x, z) > 40 ? flat(x, z) + rng() * 0.05 : false));
      else if (type === 'secret') pos = search(4, (x, z, h) => (h > 1.2 && h < 20 && flat(x, z) > 0.75 ? Math.min(...taken.map((t) => Math.hypot(t[0] - x, t[1] - z))) : false), 1400);
      if (!pos) { console.warn('Could not place location', isl, L.id); continue; }
      if (type === 'cave') { const n = T.normalAt(pos[0], pos[2]); yaw = Math.atan2(n[0], n[2]); }
      if (type !== 'dock') taken.push([pos[0], pos[2], lt.radius + 6]);
      const loc = { id: 'x_' + L.id, name: L.name, pos, radius: lt.radius, type, hidden: !!lt.hidden, def: L, yaw };
      W.locations.push(loc);
      this.locs.push(loc);
      this.anchors[L.id] = pos;
      this._decorate(loc, rng);
    }
    if (content.resource) this._scatterResource(content.resource, rng, search);
    // Part 8: hidden caches — one-time world discoveries with their own loot table
    for (let i = 0; i < 3; i++) {
      const cp = search(2, (x, z, h) => (h > 1 && h < 18 && flat(x, z) > 0.8 && dSpawn(x, z) > 35 ? rng() : false), 700);
      if (!cp) continue;
      const node = this._node('cache', () => Models.cache(), cp, rng() * 6);
      g.resources.add('cache', node, cp, { id: `cache_${isl}_${i}`, name: 'Hidden Cache', table: 'discovery_cache', radius: 0.4, height: 1 });
      taken.push([cp[0], cp[2], 4]);
    }
    this._initFog();
    if (!this.s.visited.includes(isl)) {
      this.s.visited.push(isl); if (this.s.visited.length > 1) g.stats('islands_visited', 1);
      // Part 15: island discovery updates the exploration journal and the map
      if (g.story && g.story.addLog) g.story.addLog(`🏝 Discovered ${def.name}`);
      g.notify && g.notify('discovery', `🏝 New island discovered: ${def.name}`);
    }
    this._seenSet = null; this._npcSet = null; this._resGroups = null;
    const wp = this.s.waypoint; // Part 15: a course set to this island ends when you land here
    if (wp && wp.kind === 'island' && wp.island === isl) { this.s.waypoint = null; setTimeout(() => g.ui.toast(`🏁 Arrived: ${def.name}`, 'good'), 600); }
  }
  _placeDock(T, W) {
    const a0 = Math.atan2(W.spawn[2], W.spawn[0]);
    for (let k = 0; k < 40; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * (0.12 + Math.floor(k / 2) * 0.035);
      const dx = Math.cos(a), dz = Math.sin(a);
      let start = null;
      for (let d = 40; d < T.size / 2; d += 0.5) { const x = dx * d, z = dz * d; if (T.heightAt(x, z) < 0.45) { start = [x - dx * 2, z - dz * 2]; break; } }
      if (!start) continue;
      const end = [start[0] + dx * 15, start[1] + dz * 15];
      if (T.heightAt(end[0], end[1]) > -1.4) continue;
      if (Math.hypot(start[0] - W.spawn[0], start[1] - W.spawn[2]) < 9) continue;
      if (W.nearbyColliders(start[0], start[1], 4).size) continue;
      const yaw = Math.atan2(dx, dz);
      const top = Math.max(0.55, T.heightAt(start[0], start[1]) + 0.15);
      return { pos: [start[0], top, start[1]], yaw, dir: [dx, 0, dz], top, end: [end[0], 0, end[1]],
        moor: [start[0] + dx * 11 + dz * 2.6, 0, start[1] + dz * 11 - dx * 2.6], moor2: [start[0] + dx * 11 - dz * 2.6, 0, start[1] + dz * 11 + dx * 2.6],
        arrival: [start[0] - dx * 2.5, 0, start[1] - dz * 2.5] };
    }
    return null;
  }
  _node(model, fn, pos, rot = 0, opts = {}) {
    const W = this.game.world;
    const n = new Node(this.game.models.get(model, fn), { pos, rot: [0, rot, 0], ...opts });
    W.root.add(n);
    this.props.push(n);
    return n;
  }
  _col(x, z, r, y, h = 4) { this.game.world.addCollider({ type: 'circle', x, z, r, y0: y - 2, y1: y + h }); }
  _crate(loc, loot, off, chest) {
    const W = this.game.world, T = W.terrain;
    const c = Math.cos(loc.yaw), s = Math.sin(loc.yaw);
    const x = loc.pos[0] + off[0] * c + off[1] * s, z = loc.pos[2] - off[0] * s + off[1] * c;
    const p = [x, T.heightAt(x, z), z];
    const n = this._node(chest ? 'chest' : 'crate', () => (chest ? Models.chest() : Models.crate()), p, loc.yaw);
    // Part 8: fixed location loot + a roll from the location type's loot table (once, saved with the node)
    const table = LOOT_TABLES['loc_' + loc.type] ? 'loc_' + loc.type : 'loc_other';
    this.game.resources.add(chest ? 'chest' : 'crate', n, p, { id: 'xl_' + loc.id, name: `${loc.name} ${chest ? 'Chest' : 'Supplies'}`, loot: { ...loot }, table, radius: 0.6, height: 1 });
  }
  _decorate(loc, rng) {
    const g = this.game, W = g.world, T = W.terrain, L = loc.def, p = loc.pos, def = W.def;
    const at = (dx, dz) => { const c = Math.cos(loc.yaw), s = Math.sin(loc.yaw); const x = p[0] + dx * c + dz * s, z = p[2] - dx * s + dz * c; return [x, T.heightAt(x, z), z]; };
    switch (loc.type) {
      case 'dock': {
        const d = this.dock;
        const len = 15;
        this._node('pier' + len, () => Models.pier(len), [p[0], d.top - 0.12, p[2]], d.yaw);
        W.addSurface({ x: p[0] + d.dir[0] * len / 2, z: p[2] + d.dir[2] * len / 2, hw: 1.5, hd: len / 2, rot: d.yaw, top: d.top, active: true });
        const sp = [d.arrival[0] + d.dir[2] * 2.4, 0, d.arrival[2] - d.dir[0] * 2.4]; sp[1] = T.heightAt(sp[0], sp[2]);
        this._node('dockSign', () => Models.dockSign(), sp, d.yaw + Math.PI);
        this._col(sp[0], sp[2], 0.2, sp[1], 2.5);
        d.sign = sp;
        break;
      }
      case 'camp': {
        this._node('tentCollapsed', () => Models.tentCollapsed(), at(-3, 1), loc.yaw + 0.4);
        this._node('tentCollapsed', () => Models.tentCollapsed(), at(3.2, -1.5), loc.yaw - 1.2);
        this._node('campRemains', () => Models.campRemains(), at(0, 0), 0);
        this._node('barrel', () => Models.barrel(), at(-1.5, -3), 0); const b = at(-1.5, -3); this._col(b[0], b[2], 0.4, b[1], 1.2);
        if (L.loot) this._crate(loc, L.loot, [1.4, 2.6]);
        break;
      }
      case 'cave': {
        this._node('caveArch', () => Models.caveArch(), [p[0], p[1] - 0.6, p[2]], loc.yaw + Math.PI);
        for (const [dx, dz, r] of [[-2.6, 0, 2.1], [2.6, 0, 2.1], [0, -3.4, 2.8]]) { const q = at(dx, -dz); this._col(q[0], q[2], r, q[1], 6); }
        if (L.loot) this._crate(loc, L.loot, [0, 1.6], true);
        break;
      }
      case 'grove': {
        const kind = def.trees[0];
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + rng() * 0.3, r = 7 + rng() * 2;
          const q = [p[0] + Math.cos(a) * r, 0, p[2] + Math.sin(a) * r]; q[1] = T.heightAt(q[0], q[2]);
          const seed = (i % 6) + 1;
          this._node(kind + seed, () => WorldManager.treeGeo(kind, seed), q, rng() * 6, { scale: 1 + rng() * 0.3, sway: 1 });
          this._col(q[0], q[2], 0.45, q[1], 6);
        }
        const R = g.resources;
        for (let i = 0; i < 5; i++) {
          const a = rng() * Math.PI * 2, r = 1.5 + rng() * 3.5;
          const q = [p[0] + Math.cos(a) * r, 0, p[2] + Math.sin(a) * r]; q[1] = T.heightAt(q[0], q[2]);
          const n = this._node('berrybush' + (i % 3), () => Models.bush(i % 3 + 1, true), q, rng() * 6, { sway: 0.6 });
          R.add('berry', n, q, { id: 'xg_berry_' + i, name: 'Berry Bush', collide: false });
        }
        if (this.content.resource) for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4, q = [p[0] + Math.cos(a) * 4.2, 0, p[2] + Math.sin(a) * 4.2]; q[1] = T.heightAt(q[0], q[2]);
          this._resNode(this.content.resource.type, q, 'xg_res_' + i, rng);
        }
        break;
      }
      case 'beach': {
        this._node('beachSign', () => Models.beachSign(), p, loc.yaw);
        this._col(p[0], p[2], 0.2, p[1], 2);
        break;
      }
      case 'secret': {
        this._node('cairn', () => Models.cairn(), at(-1.2, 0), 0);
        const q = at(-1.2, 0); this._col(q[0], q[2], 0.45, q[1], 2);
        if (L.loot) this._crate(loc, L.loot, [0.8, 0.4], true);
        break;
      }
      case 'supply': {
        this._node('supplyTarp', () => Models.supplyTarp(), p, loc.yaw);
        for (const [dx, dz] of [[-0.9, -0.4], [0.6, -0.6]]) { const q = at(dx, dz); this._node('barrel', () => Models.barrel(H(0x2a5a8a)), q, rng() * 6); this._col(q[0], q[2], 0.4, q[1], 1.2); }
        const c2 = at(-2.8, 2); this._node('crate', () => Models.crate(), c2, loc.yaw); this._col(c2[0], c2[2], 0.6, c2[1], 1.1);
        if (L.loot) this._crate(loc, L.loot, [0.8, 1.0]);
        break;
      }
      case 'landmark': {
        const model = L.model || 'radioTower';
        this._node(model, () => Models[model](), [p[0], p[1] - 0.2, p[2]], loc.yaw);
        this._col(p[0], p[2], model === 'lighthouse' ? 1.6 : 1.0, p[1], 14);
        break;
      }
    }
  }
  _resNode(type, q, id, rng) {
    const R = this.game.resources, info = ISLAND_RES[type];
    const n = this._node(info.model, () => Models[info.model](), q, rng() * 6);
    R.add(type, n, q, { id, name: info.name, collide: type === 'ore' || type === 'ice' || type === 'relic' ? undefined : false });
  }
  _scatterResource(res, rng, search) {
    for (let i = 0; i < res.count; i++) {
      const q = search(1.5, (x, z, h) => (h > 1 && h < 18 ? true : false), 200);
      if (!q) continue;
      this._taken.push([q[0], q[2], 2]);
      this._resNode(res.type, q, 'xr_' + res.type + '_' + i, rng);
    }
  }

  /* ---------------------------------------------------- discovery & rewards */
  check(dt) {
    const g = this.game, p = g.player;
    // fog of war
    this._fogT = (this._fogT || 0) - dt;
    if (this._fogT <= 0) { this._fogT = 0.5; this._revealFog(p.pos, this.viewRadius()); } // Part 12: Cartographer
    this._scanT = (this._scanT || 0) - dt;
    if (this._scanT <= 0) { this._scanT = 1; this.scan(p.pos); } // Part 15: resources & NPCs you actually see
    const l = g.world.checkDiscoveries(p.pos, p.discovered);
    if (l) this.onDiscover(l);
    // GPS arrival
    const w = this.s.waypoint;
    if (w && w.island === this.island && V3.dist2D(w.pos, p.pos) < 6) { g.ui.toast(`🏁 Arrived: ${w.label}`, 'good'); this.s.waypoint = null; g.audio.sfx('reward'); }
  }
  onDiscover(l) {
    const g = this.game, isl = this.island;
    const lt = LOC_TYPES[l.type] || {};
    if (l.spring) g.stats('found_spring', 1); else g.stats('discoveries', 1);
    g.stats('found_' + (l.type || 'place'), 1);
    const key = isl + ':' + l.id;
    let lines = [];
    if (l.def && l.def.reward && !this.s.rewarded.includes(key)) {
      this.s.rewarded.push(key);
      lines = this.giveReward(l.def.reward);
    }
    g.audio.sfx('reward');
    // Parts 27/28: hidden places get a cinematic reveal (the discovery card follows in the spotlight queue)
    if ((l.hidden || lt.hidden || l.type === 'secret' || l.type === 'hidden') && g.cine) g.cine.play('hidden', { title: l.name, target: l.pos, lines: lines.slice(0, 2), key: 'hidden:' + (g.worldUid || '') + ':' + key });
    g.ui.map && g.ui.map.discoveryCard(l, lt, lines);
    g.notify('discovery', `🧭 Discovered ${l.name} (${(ISLANDS.find((i) => i.id === isl) || {}).name || isl})`);
    if (g.story) g.story.discoveries.onLocation(l.id, isl);
    g.prog.onLocation(l.id, isl, l.type);
    if (l.type === 'secret') g.cos.onSecret(l.id, isl); // Part 14: gems for hidden locations
    if (g.expedition) g.expedition.onDiscover(l); // Parts 25/26
    g.quests.check();
    if (g.mp.inWorld && g.net.online) g.net.request('discover', { loc: l.id, name: l.name, pos: l.pos.map((v) => Math.round(v)) }).catch(() => {});
    g.saveGame();
  }
  giveReward(r) {
    const g = this.game, lines = [];
    const th = 1 + 0.25 * g.prog.sk('e_treasure'); // Part 12: Treasure Hunter
    if (r.coins) { const c = g.currency.add('coins', Math.round(r.coins * th), 'exploration', { note: 'Discovery reward' }); if (c) lines.push(`◉ ${c} coins`); }
    if (r.xp) { const x = Math.round(r.xp * th); g.addXP(x, 'exploration'); lines.push(`⭐ ${x} XP`); }
    if (r.items) {
      const res = g.inventory.addItems(r.items);
      if (!res.ok) for (const k in r.items) g.resources.addDrop(makeStack(k, r.items[k]), g.player.pos.slice());
      g.ui.feedback(r.items);
      for (const k in r.items) lines.push(`${r.items[k]}× ${ITEMS[k].name}`);
    }
    if (r.blueprint && !this.hasBlueprint(r.blueprint)) { this.s.blueprints.push(r.blueprint); lines.push(`📘 ${BLUEPRINTS[r.blueprint].name} — ${BLUEPRINTS[r.blueprint].desc}`); g.stats('blueprints', 1); }
    if (r.chart && !this.s.charts.includes(r.chart)) {
      this.s.charts.push(r.chart);
      const pr = g.save.profile;
      if (!pr.unlockedIslands.includes(r.chart)) pr.unlockedIslands.push(r.chart);
      lines.push(`🧭 Sea chart: ${g.islands.get(r.chart).name} (travel there by boat)`);
      g.stats('charts', 1);
    }
    if (r.npc && !this.s.npcs.includes(r.npc)) {
      this.s.npcs.push(r.npc);
      const d = NPC_DEFS.find((x) => x.id === r.npc);
      lines.push(`🧑 ${d.name} (${d.role}) will join the Survivors' Camp`);
      g.npcs.addNpc && g.npcs.addNpc(r.npc);
    }
    if (r.reveal) {
      const id = 'x_' + r.reveal;
      const loc = g.world.locations.find((x) => x.id === id);
      if (loc && !g.player.discovered.includes(id)) { this.reveal(id); lines.push(`❔ A new place was marked on your map`); }
    }
    g.save.saveProfile();
    return lines;
  }
  /* progress for the current island */
  progress(island = this.island) {
    const W = this.game.world;
    const total = island === this.island ? W.locations.length : (ISLAND_CONTENT[island].locations.length + 5);
    const found = (this.s.discovered[island] || []).length;
    return { found, total, fog: island === this.island ? this.fogPct() : null };
  }
  countType(type) {
    let n = 0;
    for (const isl in this.s.discovered) for (const id of this.s.discovered[isl]) if (id === 'x_' + type || id.startsWith(type + '_')) n++;
    return n;
  }

  /* ---------------------------------------------------- fog of war */
  _initFog() {
    const T = this.game.world.terrain;
    this.fog = new Uint8Array(FOG_N * FOG_N);
    const saved = this.s.fog[this.island];
    if (saved) { try { const b = atob(saved); for (let i = 0; i < this.fog.length; i++) this.fog[i] = (b.charCodeAt(i >> 3) >> (i & 7)) & 1; } catch (e) {} }
    this.land = new Uint8Array(FOG_N * FOG_N);
    this.landCount = 0;
    const cs = T.size / FOG_N;
    for (let j = 0; j < FOG_N; j++) for (let i = 0; i < FOG_N; i++) {
      const h = T.heightAt(-T.size / 2 + (i + 0.5) * cs, -T.size / 2 + (j + 0.5) * cs);
      if (h > 0) { this.land[j * FOG_N + i] = 1; this.landCount++; }
    }
    this.fogDirty = true;
  }
  _packFog() {
    let s = '';
    for (let i = 0; i < this.fog.length; i += 8) { let b = 0; for (let k = 0; k < 8; k++) if (this.fog[i + k]) b |= 1 << k; s += String.fromCharCode(b); }
    return btoa(s);
  }
  _revealFog(pos, r) {
    if (!this.fog) return;
    const T = this.game.world.terrain, cs = T.size / FOG_N;
    const ci = Math.floor((pos[0] + T.size / 2) / cs), cj = Math.floor((pos[2] + T.size / 2) / cs), rc = Math.ceil(r / cs);
    let changed = 0;
    for (let j = cj - rc; j <= cj + rc; j++) for (let i = ci - rc; i <= ci + rc; i++) {
      if (i < 0 || j < 0 || i >= FOG_N || j >= FOG_N) continue;
      if ((i - ci) ** 2 + (j - cj) ** 2 > rc * rc) continue;
      const k = j * FOG_N + i;
      if (!this.fog[k]) { this.fog[k] = 1; changed++; }
    }
    if (changed) {
      this.fogDirty = true; this.fogVer = (this.fogVer || 0) + 1; this.game.stats('explored_cells', changed);
      // Part 15: mapping 80 % of an island counts once per island (achievement, mission)
      const isl = this.island;
      if (!this.s.mapped.includes(isl) && this.fogPct() >= 80) { this.s.mapped.push(isl); this.game.stats('islands_mapped', 1); this.game.notify && this.game.notify('discovery', `🗺 ${(ISLANDS.find((i) => i.id === isl) || {}).name} is 80 % mapped`); }
    }
  }
  fogPct() {
    if (!this.fog) return 0;
    let n = 0;
    for (let i = 0; i < this.fog.length; i++) if (this.fog[i] && this.land[i]) n++;
    return Math.round((n / Math.max(1, this.landCount)) * 100);
  }
  fogAt(x, z) {
    const T = this.game.world.terrain, cs = T.size / FOG_N;
    const i = Math.floor((x + T.size / 2) / cs), j = Math.floor((z + T.size / 2) / cs);
    return i >= 0 && j >= 0 && i < FOG_N && j < FOG_N && this.fog[j * FOG_N + i] === 1;
  }

  /* ---------------------------------------------------- waypoints & markers */
  setWaypoint(pos, label, opts = {}) {
    if (!Array.isArray(pos) || !Number.isFinite(pos[0]) || !Number.isFinite(pos[2])) return;
    this.s.waypoint = { island: opts.island || this.island, pos: [pos[0], 0, pos[2]], label: (label || 'Waypoint').slice(0, 40), marker: opts.marker || undefined, kind: opts.kind || undefined };
    this.game.ui.toast(`📍 GPS set: ${this.s.waypoint.label}`, 'info');
  }
  clearWaypoint() { this.s.waypoint = null; }
  markers(island = this.island) { return (this.s.markers[island] = this.s.markers[island] || []); }
  /* Part 15: custom markers have a type (icon), a name and a short note; positions are real world coordinates */
  _cleanMarker(o) {
    const type = MARKER_TYPES[o.type] ? o.type : 'custom';
    return { type, label: String(o.label || MARKER_TYPES[type].name).replace(/[<>]/g, '').trim().slice(0, 24) || MARKER_TYPES[type].name, note: String(o.note || '').replace(/[<>]/g, '').trim().slice(0, 120), color: MARKER_TYPES[type].color };
  }
  addMarker(pos, label, color, opts = {}) {
    const list = this.markers();
    if (list.length >= MARKER_LIMIT) return { error: `Marker limit reached (${MARKER_LIMIT} per island)` };
    if (!Array.isArray(pos) || !Number.isFinite(pos[0]) || !Number.isFinite(pos[2])) return { error: 'Invalid position' };
    const S = this.game.world.terrain.size / 2;
    if (Math.abs(pos[0]) > S || Math.abs(pos[2]) > S) return { error: 'Outside the map' };
    this._mseq = (this._mseq || 0) + 1;
    const m = { id: 'm' + Date.now().toString(36) + this._mseq, pos: [Math.round(pos[0]), 0, Math.round(pos[2])], ...this._cleanMarker({ ...opts, label }), at: Date.now() };
    if (color && !opts.type) m.color = color;
    list.push(m);
    this.game.stats('markers_placed', 1);
    return { ok: true, m };
  }
  updateMarker(id, patch) {
    const m = this.markers().find((x) => x.id === id);
    if (!m) return { error: 'Marker not found' };
    Object.assign(m, this._cleanMarker({ ...m, ...patch }));
    if (patch.pos) m.pos = [Math.round(patch.pos[0]), 0, Math.round(patch.pos[2])];
    if (this.s.waypoint && this.s.waypoint.marker === id) this.s.waypoint.label = m.label;
    return { ok: true, m };
  }
  removeMarker(id) { const l = this.markers(); const i = l.findIndex((m) => m.id === id); if (i >= 0) { l.splice(i, 1); if (this.s.waypoint && this.s.waypoint.marker === id) this.s.waypoint = null; return true; } return false; }

  /* Part 15: markers shared with everyone in the multiplayer world (server-validated, synced through 'wop') */
  sharedMarkers(island = this.island) { const mp = this.game.mp; return mp.inWorld && mp.world ? (mp.world.markers || []).filter((m) => m.island === island) : []; }
  async shareMarker(id) {
    const m = this.markers().find((x) => x.id === id), g = this.game;
    if (!m) return { error: 'Marker not found' };
    if (!g.mp.inWorld || !g.net.online) return { error: 'Join a multiplayer world to share markers' };
    try { const r = await g.net.request('map_marker', { op: 'add', island: this.island, pos: m.pos, type: m.type, label: m.label, note: m.note }); g.stats('markers_shared', 1); return r; } catch (e) { return { error: e.message || String(e) }; }
  }
  async editShared(id, op, patch = {}) {
    const g = this.game;
    if (!g.mp.inWorld || !g.net.online) return { error: 'Not connected' };
    try { return await g.net.request('map_marker', { op, id, ...patch }); } catch (e) { return { error: e.message || String(e) }; }
  }
  /* ---------------------------------------------------- Part 15: what the player has actually seen */
  viewRadius() { return 28 * (1 + 0.25 * this.game.prog.sk('e_carto')); }
  /* currently visible = inside the reveal radius around the player right now */
  visibleAt(x, z) { const p = this.game.player; return !!p && Math.hypot(x - p.pos[0], z - p.pos[2]) <= this.viewRadius(); }
  seenSet() { if (!this._seenSet) this._seenSet = new Set(this.s.resSeen[this.island] || []); return this._seenSet; }
  npcSet() { if (!this._npcSet) this._npcSet = new Set(this.s.npcSeen[this.island] || []); return this._npcSet; }
  scan(pos) {
    const R = this.game.resources, seen = this.seenSet(), cs = 10, r = Math.ceil(SCAN_R / cs);
    let added = 0;
    const cx = Math.floor(pos[0] / cs), cz = Math.floor(pos[2] / cs);
    for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
      const a = R.grid.get(i + ',' + j);
      if (a) for (const n of a) if (RES_MAP[n.type] && !seen.has(n.id) && Math.hypot(n.pos[0] - pos[0], n.pos[2] - pos[2]) <= SCAN_R) { seen.add(n.id); added++; }
    }
    if (added && seen.size <= 4000) { this.s.resSeen[this.island] = [...seen]; this._resGroups = null; }
    const ns = this.npcSet();
    for (const n of this.game.npcs.list || []) if (!ns.has(n.def.id) && Math.hypot(n.pos[0] - pos[0], n.pos[2] - pos[2]) <= SCAN_R) { ns.add(n.def.id); this.s.npcSeen[this.island] = [...ns]; }
  }
  /* resource map: seen nodes grouped by kind in 20 m cells; counts follow depletion / regrowth live */
  resourceGroups() {
    const R = this.game.resources, seen = this.seenSet(), cell = 20, groups = new Map();
    for (const id of seen) {
      const n = R.byId.get(id);
      if (!n) continue;
      const M = RES_MAP[n.type];
      if (!M) continue;
      const k = M.cat + ':' + n.type + ':' + Math.floor(n.pos[0] / cell) + ',' + Math.floor(n.pos[2] / cell);
      let G = groups.get(k);
      if (!G) { G = { cat: M.cat, type: n.type, icon: M.icon, name: M.name, pos: [0, 0, 0], total: 0, avail: 0 }; groups.set(k, G); }
      G.pos[0] += n.pos[0]; G.pos[2] += n.pos[2]; G.total++;
      if (R.available(n)) G.avail++;
    }
    for (const G of groups.values()) { G.pos[0] /= G.total; G.pos[2] /= G.total; }
    return [...groups.values()];
  }
  /* bases: your finished structures grouped into clusters (real saved coordinates) */
  bases() {
    const now = performance.now(), B0 = this.game.building, key = B0.structures.length + ':' + B0.structures.filter((s) => s.done).length + ':' + this.island + ':' + JSON.stringify(this.s.primaryBase);
    if (this._bases && this._basesKey === key && now - this._basesT < 1000) return this._bases;
    this._basesKey = key; this._basesT = now;
    return (this._bases = this._computeBases());
  }
  _computeBases() {
    const B = this.game.building, me = this.game.net && this.game.net.me && this.game.net.me.id;
    const list = B.structures.filter((s) => s.done && !s.piece.decor);
    const parent = list.map((_, i) => i), find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (V3.dist2D(list[i].pos, list[j].pos) < 16) parent[find(i)] = find(j);
    const by = new Map();
    for (let i = 0; i < list.length; i++) { const r = find(i); if (!by.has(r)) by.set(r, []); by.get(r).push(list[i]); }
    const out = [];
    for (const group of by.values()) {
      const c = group.reduce((a, s) => [a[0] + s.pos[0], 0, a[2] + s.pos[2]], [0, 0, 0]).map((v) => v / group.length);
      const key = group.map((s) => s.id).sort()[0];
      out.push({ id: key, pos: c, count: group.length, structures: group, shelters: group.filter((s) => ['shelter', 'bed'].includes(s.type)), storage: group.filter((s) => s.piece.storage), mine: !this.game.mp.inWorld || group.some((s) => !s.owner || s.owner === me) });
    }
    out.sort((a, b) => b.count - a.count);
    const pb = this.s.primaryBase && this.s.primaryBase.island === this.island && this.s.primaryBase.id;
    const prim = out.find((b) => b.structures.some((s) => s.id === pb)) || out.find((b) => b.mine) || null;
    for (const b of out) b.primary = b === prim;
    return out;
  }
  setPrimaryBase(baseId) {
    const b = this.bases().find((x) => x.id === baseId);
    if (!b) return { error: 'Base not found' };
    this.s.primaryBase = { island: this.island, id: b.id, pos: b.pos.map(Math.round) };
    return { ok: true, base: b };
  }
  primaryBase() { return this.bases().find((b) => b.primary) || null; }
  /* GPS shortcuts (real coordinates only; other islands route through the dock and the boat) */
  navigateHome() {
    const b = this.primaryBase();
    if (b) { this.setWaypoint(b.pos, 'Home base', { kind: 'home' }); return { ok: true, pos: b.pos }; }
    const pb = this.s.primaryBase, st = Object.entries(this.s.islandStats).find(([id, v]) => id !== this.island && v.base);
    const isl = pb && pb.island !== this.island && pb.pos ? pb.island : st && st[0], pos = pb && pb.island === isl && pb.pos ? pb.pos : st && st[1].base;
    if (isl && pos) { this.setWaypoint(pos, `Home base (${ISLANDS.find((i) => i.id === isl).name})`, { island: isl, kind: 'home' }); return { ok: true, island: isl }; }
    return { error: 'You have not built a base yet' };
  }
  /* Part 15: a quest's destination — the nearest known place on this island, else the island it is on */
  questTarget(q) {
    const L = this.game.quests.locations(q), P = this.game.player;
    const here = L.filter((l) => l.pos && l.known !== false).sort((a, b) => V3.dist2D(a.pos, P.pos) - V3.dist2D(b.pos, P.pos))[0];
    if (here) return { pos: here.pos, label: `${q.name}: ${here.label}` };
    const other = L.find((l) => l.island && l.island !== this.island && this.knowsIsland(l.island));
    return other ? { island: other.island, label: `${q.name}: ${other.label}` } : null;
  }
  navigateQuest(q) {
    const t = this.questTarget(q);
    if (!t) return { error: 'No known destination for this quest yet' };
    if (t.pos) this.setWaypoint(t.pos, t.label, { kind: 'quest' });
    else { const st = this.s.islandStats[t.island]; this.setWaypoint(st && st.dock ? st.dock : [0, 0, 0], t.label, { island: t.island, kind: 'island' }); }
    this.game.stats('gps_routes', 1);
    return { ok: true, t };
  }
  navigateIsland(id) {
    const d = ISLANDS.find((i) => i.id === id);
    if (!d || id === this.island) return { error: 'You are already here' };
    if (!this.knowsIsland(id)) return { error: 'You do not know the route to this island yet' };
    const st = this.s.islandStats[id];
    this.setWaypoint(st && st.dock ? st.dock : [0, 0, 0], d.name, { island: id, kind: 'island' });
    return { ok: true };
  }
  /* map regions (sectors A1 … F6) that contain land, and how many are explored (more than half of their land seen) */
  regions(all = false) {
    const out = [];
    if (!this.fog) return out;
    const step = FOG_N / REGION_N;
    for (let rj = 0; rj < REGION_N; rj++) for (let ri = 0; ri < REGION_N; ri++) {
      let land = 0, seen = 0;
      for (let j = Math.floor(rj * step); j < Math.floor((rj + 1) * step); j++) for (let i = Math.floor(ri * step); i < Math.floor((ri + 1) * step); i++) { const k = j * FOG_N + i; if (this.land[k]) { land++; if (this.fog[k]) seen++; } }
      out.push({ name: 'ABCDEF'[ri] + (rj + 1), land, seen, isLand: land > 3, explored: land > 3 && seen / land > 0.5 });
    }
    return all ? out : out.filter((r) => r.isLand);
  }
  /* per-island summary kept with the save, so the world view knows islands you are not on right now */
  snapshotIsland() {
    const isl = this.island, W = this.game.world;
    if (!isl || !this.fog) return;
    const disc = this.s.discovered[isl] || [], locs = W.locations || [];
    const count = (pred) => locs.filter((l) => pred(l) && disc.includes(l.id)).length, total = (pred) => locs.filter(pred).length;
    const reg = this.regions();
    this.s.islandStats[isl] = {
      fog: this.fogPct(), places: disc.length, placesTotal: locs.length,
      caves: count((l) => l.type === 'cave'), cavesTotal: total((l) => l.type === 'cave'),
      landmarks: count((l) => LANDMARK_TYPES.includes(l.type)), landmarksTotal: total((l) => LANDMARK_TYPES.includes(l.type)),
      settlements: count((l) => SETTLEMENT_TYPES.includes(l.type)), settlementsTotal: total((l) => SETTLEMENT_TYPES.includes(l.type)),
      hidden: count((l) => l.type === 'secret'), hiddenTotal: total((l) => l.type === 'secret'),
      regions: reg.filter((r) => r.explored).length, regionsTotal: reg.length, at: Date.now(),
      dock: this.dock ? [Math.round(this.dock.pos[0]), 0, Math.round(this.dock.pos[2])] : null, base: (() => { const b = this.primaryBase(); return b ? b.pos.map(Math.round) : null; })(),
    };
  }
  /* whole-world exploration (islands you have been to; unvisited islands count as 0 %) */
  worldStats() {
    if (this.fog) this.snapshotIsland();
    const S = this.s.islandStats, ids = ISLAND_ROUTE, sum = (k) => ids.reduce((a, id) => a + ((S[id] && S[id][k]) || 0), 0);
    return {
      worldPct: Math.round(ids.reduce((a, id) => a + ((S[id] && S[id].fog) || 0), 0) / ids.length),
      islands: this.s.visited.length, islandsTotal: ids.length, charted: ids.filter((id) => this.knowsIsland(id)).length,
      places: sum('places'), landmarks: sum('landmarks'), caves: sum('caves'), settlements: sum('settlements'), hidden: sum('hidden'), regions: sum('regions'), regionsSeen: sum('regionsTotal'),
      markers: Object.values(this.s.markers).reduce((a, l) => a + l.length, 0), mapped: this.s.mapped.length,
    };
  }

  /* ---------------------------------------------------- dock interaction (transport location) */
  interactables(pos, facing, out) {
    const d = this.dock, g = this.game;
    if (!d || !d.sign || g.building.active || g.vehicles.driving) return;
    const dd = Math.hypot(d.sign[0] - pos[0], d.sign[2] - pos[2]);
    if (dd > 2.8) return;
    const boat = g.vehicles.myBoat();
    out.push({ key: 'dock', name: `${this.dockLoc.name} — Transport`, detail: boat ? 'Your boat is moored here' : boat === false ? 'Your boat is not at the dock' : 'No seaworthy boat', hint: 'Sail to other islands', pos: d.sign, score: dd - 1,
      actions: [{ key: 'interact', label: 'Travel by boat', run: () => { g.ui.map.openTravel(); return {}; } }, { key: 'alt', label: 'Island map', run: () => { g.ui.map.open(); return {}; } }] });
  }
  /* ---------------------------------------------------- island travel */
  get dockLoc() { return this.game.world.locations.find((l) => l.type === 'dock'); }
  travelInfo(dest) {
    const g = this.game, V = g.vehicles, dock = this.dockLoc, p = g.player;
    const boat = V.myBoat();
    const t = TRAVEL[dest];
    const reqs = [];
    const atDock = !!(dock && V3.dist2D(p.pos, dock.pos) < 25);
    reqs.push({ ok: !g.mp.inWorld, label: 'Single-player world', why: 'Travel between islands is not available in shared multiplayer worlds yet (pending)' });
    reqs.push({ ok: atDock && p.discovered.includes(dock.id), label: 'At this island\'s dock', why: 'Go to the dock (⚓ on the map)' });
    reqs.push({ ok: !!boat, label: 'A restored boat moored at the dock', why: boat === null ? 'Restore a Motor Boat first' : 'Bring your restored boat to the dock' });
    reqs.push({ ok: this.knowsIsland(dest), label: 'Sea route known (chart or island unlocked)', why: 'Find the sea chart at a landmark' });
    reqs.push({ ok: !!boat && boat.st.fuel >= t.fuel, label: `Boat fuel ≥ ${t.fuel} L`, why: boat ? `The boat has ${Math.floor(boat.st.fuel)} L` : '' });
    const h = g.dayNight.time;
    reqs.push({ ok: h >= 5 && h <= 19, label: 'Daylight (05:00–19:00)', why: 'Sailing at night is too dangerous' });
    reqs.push({ ok: dest !== this.island, label: 'Different island', why: 'You are already here' });
    return { reqs, ok: reqs.every((r) => r.ok), t, boat };
  }
  /* sail: called by the travel UI after it finishes its progress animation */
  async travel(dest) {
    const g = this.game, info = this.travelInfo(dest);
    if (!info.ok) return { error: info.reqs.find((r) => !r.ok).why };
    const boat = info.boat;
    boat.st.fuel = Math.max(0, boat.st.fuel - info.t.fuel);
    // the boat goes with you
    boat.st.island = dest;
    boat.arrive = true;
    this.s.stats.trips++;
    this.s.stats.sailed += info.t.fuel * 40;
    g.stats('trips', 1);
    await g.travelTo(dest, info.t.hours);
    return { ok: true };
  }
}

/* =========================================================
   BuildingManager: modular survival construction.
   - Build Mode (catalogue, select/manage tool, placement tool)
   - Snap engine on a 4 m grid: platforms (foundations, floors,
     flat roofs) expose cells, edges and corners; walls, doors,
     windows, fences snap to edges, pillars to corners, roofs and
     upper floors onto supported cells, stairs into cells, ramps
     and balconies onto outer edges, furniture freely (0.5 m grid).
   - Validation: distance, collision, terrain, support, occupancy,
     resources. Placement deducts materials only on success.
   - Structures: id, type, level (1-3), durability, construction
     progress, support links (protects load-bearing pieces),
     upgrade, repair, move, remove with refund policy, daily wear.
   - Interactions for doors, gates, storage, shelves, workbench,
     campfire, rain collector, shelter, bed, chair.
   ========================================================= */
class BuildingManager {
  constructor(game) {
    this.game = game;
    this.structures = [];
    this.byId = new Map();
    this.uid = 1;
    this.mode = null; // placement preview {piece, preview, rot, valid, reason, place, moving}
    this.active = false; // Build Mode
    this.tool = 'select';
    this.catalogOpen = false;
    this.gridSnap = true;
    this.selected = null;
    this._removeArm = null;
  }
  get world() { return this.game.world; }
  pieceDef(id) { return BUILD_PIECES.find((p) => p.id === id); }
  _rotXZ(x, z, a) { const c = Math.cos(a), s = Math.sin(a); return [c * x + s * z, -s * x + c * z]; }
  cost(piece) {
    const c = { ...piece.cost };
    if (this.game.character && this.game.character.id === 'rafi') for (const k in c) c[k] = Math.max(1, Math.floor(c[k] * 0.9));
    return c;
  }
  levelOf(piece) { return piece.level || 1; }
  /* Part 14: decorations unlock with their cosmetic; everything else with its milestone */
  pieceUnlocked(piece) { return piece.decor ? this.game.cos.cos.has(piece.cosmetic) : this.game.progress.isUnlocked(piece.unlock); }
  lockText(piece) { return piece.decor ? this.game.cos.db.req(COSMETIC_BY_ID[piece.cosmetic]) : MILESTONES[piece.unlock].desc; }
  decorCount() { return this.structures.filter((s) => s.piece.decor).length; }
  maxHp(piece, level) { return Math.round(piece.hp * BUILD_LEVELS[level - 1].hpMul * (1 + 0.12 * this.game.prog.sk('b_sturdy'))); } // Part 12: Sturdy Frames
  /* model cache per piece model + level (+ upper-floor variant) */
  modelFor(type, level = 1, upper = false) {
    const piece = this.pieceDef(type);
    const name = upper && (type === 'floor' || type === 'floor_r') ? 'floorDeck' : piece.model;
    return this.game.models.get(`b_${name}_L${level}`, () => Models.levelize(Models[name](), level));
  }
  // any building tool counts (Stone Hammer, Iron Hammer — Part 8); the best one is used
  bestHammer() { let b = null; for (const x of this.game.inventory.bag.slots) if (x && ITEMS[x.id].build && (!b || (ITEMS[x.id].buildSpeed || 1) > (ITEMS[b.id].buildSpeed || 1))) b = x; return b; }
  hasHammer() { return !!this.bestHammer(); }
  buildSpeed() { const h = this.bestHammer(); return (h ? ITEMS[h.id].buildSpeed || 1 : 1) * (1 + 0.15 * this.game.prog.sk('b_quick')); } // Part 12: Quick Builder
  _equipHammer() {
    const inv = this.game.inventory;
    if (!inv.equippedTool || !ITEMS[inv.equippedTool.id].build) { const h = this.bestHammer(); if (h) { inv.equipped = h; inv.changed(); } }
  }
  clear() {
    for (const s of this.structures) this._destroyNode(s);
    this.structures = []; this.byId.clear();
    this.cancel();
    this.selected = null;
  }

  /* ================= BUILD MODE ================= */
  enterMode(pieceId) {
    if (!this.hasHammer()) { this.game.ui.toast('You need a Stone Hammer to build. Craft one (Tab → Crafting).', 'warn'); this.game.audio.sfx('error'); return false; }
    this._equipHammer();
    this.active = true;
    this.tool = 'select';
    this.game.ui.showBuildDock(true);
    if (pieceId) this.selectTool(pieceId); else this.openCatalog(true);
    this.game.audio.sfx('open');
    return true;
  }
  exitMode() {
    if (!this.active) return;
    this.cancel();
    this._highlight(null);
    this.active = false;
    this.catalogOpen = false;
    this.game.ui.showBuildDock(false);
    this.game.requestPointer();
    this.game.audio.sfx('close');
  }
  toggleMode() { if (this.active) this.exitMode(); else this.enterMode(); }
  openCatalog(open) {
    this.catalogOpen = open;
    this.game.ui.renderBuildDock();
    if (open) this.game.releasePointer(); else this.game.requestPointer();
  }
  selectTool(id) {
    if (id === 'select') { this.cancel(); this.tool = 'select'; this.openCatalog(false); return true; }
    const pd = this.pieceDef(id);
    if (!this.pieceUnlocked(pd)) { this.game.ui.toast(`Locked — ${this.lockText(pd)}`, 'warn'); this.game.audio.sfx('error'); return false; }
    this.begin(id);
    this.tool = id;
    this.openCatalog(false);
    return true;
  }
  /* compatibility: begin placement of a piece (also used from the inventory) */
  begin(pieceId, moving = null) {
    if (!this.hasHammer()) { this.game.ui.toast('You need a Stone Hammer to build.', 'warn'); return false; }
    const piece = this.pieceDef(pieceId);
    if (!moving && !this.pieceUnlocked(piece)) { this.game.ui.toast(`Locked — ${this.lockText(piece)}`, 'warn'); return false; }
    this._equipHammer();
    this.cancel();
    const level = moving ? moving.level : this.levelOf(piece);
    const preview = new Node(this.modelFor(pieceId, level), { alpha: 0.5, castShadow: false });
    this._attachParts(preview, piece, level, true);
    this.world.root.add(preview);
    const p = this.game.player;
    this.mode = { piece, preview, rot: moving ? moving.rot : p ? Math.round(this.game.camera.yaw / (Math.PI / 2)) * (Math.PI / 2) + Math.PI : 0, valid: false, reason: '', moving, level };
    if (!this.active) { this.active = true; this.game.ui.showBuildDock(true); }
    this.tool = pieceId;
    this.game.ui.renderBuildDock();
    return true;
  }
  cancel() {
    if (this.mode) {
      this.world.root.remove(this.mode.preview);
      if (this.mode.moving) { this.mode.moving.node.visible = true; }
      this.mode = null;
    }
    if (this.active) this.tool = 'select';
  }
  rotStep(piece) {
    if (piece.snap === 'free') return this.gridSnap ? Math.PI / 4 : Math.PI / 12;
    if (piece.snap === 'edge' || piece.snap === 'balcony' || piece.snap === 'ramp') return Math.PI;
    return Math.PI / 2;
  }
  rotate(dir = 1) { if (this.mode) { this.mode.rot += dir * this.rotStep(this.mode.piece); this.game.audio.sfx('hover'); } }
  toggleGrid() { this.gridSnap = !this.gridSnap; this.game.ui.toast(`Grid snapping ${this.gridSnap ? 'ON' : 'OFF'}`, 'info'); this.game.ui.renderBuildDock(); }

  /* per-frame Build Mode handling (called by GameManager) */
  updateMode(dt, input) {
    const K = this.game.save.settings.keys, ui = this.game.ui;
    if (input.pressed(K.build)) { this.openCatalog(!this.catalogOpen); return; }
    if (input.pressed(K.grid)) this.toggleGrid(); // Part 13: build-mode keys follow the bindings
    if (this.catalogOpen) { this._highlight(null); ui.setBuildInfo(null); if (this.mode) this.mode.preview.visible = false; return; }
    for (let i = 0; i < 9; i++) if (input.pressed('Digit' + (i + 1))) { const list = ui.buildDockPieces(); if (list[i]) this.selectTool(list[i].id); }
    const hit = this.game.camera.rayHit(16);
    if (this.mode) {
      this.mode.preview.visible = true;
      if (input.pressed(K.rotate)) this.rotate(input.key('ShiftLeft') || input.key('ShiftRight') ? -1 : 1);
      if (input.wheel) this.rotate(Math.sign(input.wheel));
      this.updatePreview(hit);
      if (input.clicked(0)) this.confirm();
      if (input.clicked(2)) { this.cancel(); ui.toast('Placement cancelled', 'info'); ui.renderBuildDock(); }
      ui.setBuildStatus();
      ui.setBuildInfo(null);
      this._highlight(null);
      return;
    }
    // select / manage tool
    const s = this.pickStructure();
    this._highlight(s);
    ui.setBuildInfo(s);
    if (!s) return;
    if (input.pressed(K.bUpgrade)) this.upgrade(s);
    if (input.pressed(K.bRepair)) this.repair(s);
    if (input.pressed(K.bMove)) this.startMove(s);
    if (input.pressed(K.bRemove) || input.pressed('Delete')) this.requestRemove(s);
    if (K.bPaint && input.pressed(K.bPaint)) this.cyclePaint(s);
  }
  /* Part 14: house paint — cycles through the paints you own (and back to unpainted). Appearance only. */
  ownedPaints() { return COSMETICS.filter((c) => c.slot === 'paint' && this.game.cos.cos.has(c.id)); }
  cyclePaint(s) {
    if (!s.done) return this._err('Finish building it first');
    const list = [null, ...this.ownedPaints().map((c) => c.id)];
    const next = list[(list.indexOf(s.paint || null) + 1) % list.length];
    return this.setPaint(s, next);
  }
  setPaint(s, paint) {
    if (paint && !this.game.cos.cos.has(paint)) return this._err('You do not own that paint');
    const apply = () => { s.paint = paint; this._applyProgress(s); this.game.audio.sfx('click'); this.game.ui.toast(paint ? `🎨 ${COSMETIC_BY_ID[paint].name}` : '🎨 Paint removed', 'info'); this.game.ui._biKey = ''; this.game.ui.setBuildInfo(s); };
    if (this.shared) return this._serverOp('paint', s, { paint: paint || '' }, apply);
    apply();
    return true;
  }
  /* aimed structure (camera ray vs structure bounds) */
  pickStructure() {
    const cam = this.game.camera, dir = V3.norm(V3.sub(cam.target, cam.pos));
    let best = null, bt = 12;
    for (const s of this.structures) {
      const m = s.node.mesh;
      if (!m || V3.dist2D(s.pos, this.game.player.pos) > 14) continue;
      const c = M4.transformPoint(s.node.world, m.center);
      const rad = Math.min(m.radius, s.piece.snap === 'platform' ? 2.2 : 2.4);
      const oc = V3.sub(c, cam.target);
      const t = V3.dot(oc, dir);
      if (t < -0.5 || t > bt) continue;
      const closest = V3.add(cam.target, V3.scale(dir, t));
      const d = V3.len(V3.sub(c, closest));
      const r = s.piece.snap === 'platform' ? rad * 0.75 : EDGE_PIECES.has(s.type) ? 1.6 : Math.max(0.6, rad * 0.9);
      if (d < r && t < bt) { bt = t; best = s; }
    }
    return best;
  }
  _highlight(s) {
    if (this.selected === s) return;
    if (this.selected) this._applyProgress(this.selected);
    this.selected = s;
    if (s) { s.node.emissive = [0.15, 0.25, 0.35]; for (const c of s.node.children) if (c.alpha === 1) c.emissive = [0.15, 0.25, 0.35]; }
  }

  /* ================= SNAP ENGINE ================= */
  isPlatform(s) { return s.done && (s.piece.snap === 'platform' || s.piece.platformTop); }
  platTop(s) { return s.pos[1] + (s.piece.solid ? 0 : 0.2); }
  cells(s) {
    const cl = s.piece.cells || [[0, 0]], top = this.platTop(s);
    return cl.map(([x, z]) => { const [ox, oz] = this._rotXZ(x, z, s.rot); return { x: s.pos[0] + ox, z: s.pos[2] + oz, top, s }; });
  }
  _platforms(near, r = 24) { return this.structures.filter((s) => this.isPlatform(s) && (!near || V3.dist2D(s.pos, near) < r)); }
  /* edge slots: shared edges deduplicated; `outer` true when only one cell touches it */
  edgeSlots(near) {
    const map = new Map();
    for (const p of this._platforms(near)) for (const c of this.cells(p)) {
      for (const [lx, lz, ra] of [[0, 2, 0], [2, 0, Math.PI / 2], [0, -2, 0], [-2, 0, Math.PI / 2]]) {
        const [ox, oz] = this._rotXZ(lx, lz, p.rot);
        const x = c.x + ox, z = c.z + oz, key = Math.round(x * 2) + ',' + Math.round(z * 2) + ',' + Math.round(c.top * 2);
        const e = map.get(key);
        if (e) { e.count++; e.cells.push(c); } else map.set(key, { x, z, top: c.top, rot: p.rot + ra, count: 1, cells: [c], plat: p });
      }
    }
    return [...map.values()];
  }
  cornerSlots(near) {
    const map = new Map();
    for (const p of this._platforms(near)) for (const c of this.cells(p)) for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const [ox, oz] = this._rotXZ(a, b, p.rot);
      const x = c.x + ox, z = c.z + oz, key = Math.round(x * 2) + ',' + Math.round(z * 2) + ',' + Math.round(c.top * 2);
      if (!map.has(key)) map.set(key, { x, z, top: c.top, plat: p });
    }
    return [...map.values()];
  }
  edgeOccupant(x, z, y, filter) {
    return this.structures.find((s) => EDGE_PIECES.has(s.type) && Math.hypot(s.pos[0] - x, s.pos[2] - z) < 0.4 && Math.abs(s.pos[1] - y) < 0.35 && (!filter || filter(s)));
  }
  /* walls (full height) + pillars around a cell, used for roof/upper floor support */
  cellSupport(c) {
    let n = 0;
    const p = c.s;
    for (const [lx, lz] of [[0, 2], [2, 0], [0, -2], [-2, 0]]) {
      const [ox, oz] = this._rotXZ(lx, lz, p.rot);
      if (this.edgeOccupant(c.x + ox, c.z + oz, c.top, (s) => s.done && !['half_wall', 'fence', 'gate'].includes(s.type))) n++;
    }
    for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const [ox, oz] = this._rotXZ(a, b, p.rot);
      if (this.structures.some((s) => s.type === 'pillar' && s.done && Math.hypot(s.pos[0] - c.x - ox, s.pos[2] - c.z - oz) < 0.4 && Math.abs(s.pos[1] - c.top) < 0.35)) n += 0.5;
    }
    return n;
  }
  cellAt(x, z, top, tol = 0.35) {
    for (const p of this._platforms([x, 0, z])) for (const c of this.cells(p)) {
      const [lx, lz] = this._rotXZ(x - c.x, z - c.z, -p.rot);
      if (Math.abs(lx) <= 2 && Math.abs(lz) <= 2 && (top === undefined || Math.abs(c.top - top) < tol)) return c;
    }
    return null;
  }
  // structure that occupies a cell slot at a given height (roof, upper floor, flat roof, stairs)
  cellOccupied(x, z, top, types) {
    return this.structures.find((s) => types.includes(s.type) && Math.hypot(s.pos[0] - x, s.pos[2] - z) < 1 && Math.abs(s.pos[1] - top) < 0.5);
  }
  _blocked(x, z, r, ignore = () => false, y0 = -1e9, y1 = 1e9) {
    for (const c of this.world.nearbyColliders(x, z, r + 2)) {
      if (c.owner && ignore(c.owner)) continue;
      if (c.y1 < y0 || c.y0 > y1) continue;
      if (c.type === 'circle') { if (Math.hypot(c.x - x, c.z - z) < c.r + r) return c; }
      else { const [lx, lz] = this._rotXZ(x - c.x, z - c.z, -c.rot); if (Math.abs(lx) < c.hw + r && Math.abs(lz) < c.hd + r) return c; }
    }
    return null;
  }
  _snapRot(baseRot, userRot, step = Math.PI / 2) { return baseRot + Math.round((userRot - baseRot) / step) * step; }

  /* compute snapped placement for the aim point */
  computePlacement(hit) {
    const m = this.mode, piece = m.piece, W = this.world, p = this.game.player;
    const res = { pos: hit.slice(), rot: m.rot, valid: true, reason: '', support: null, upper: false };
    const fail = (r) => { if (res.valid) { res.valid = false; res.reason = r; } };
    const snap = piece.snap;
    const isOwn = (o) => m.moving && o === m.moving;
    if (snap === 'platform') this._placePlatform(hit, res, fail);
    else if (snap === 'edge') {
      let best = null, bd = 3.2;
      for (const e of this.edgeSlots(hit)) {
        if (this.edgeOccupant(e.x, e.z, e.top, (s) => s !== m.moving)) continue;
        const d = Math.hypot(e.x - hit[0], e.z - hit[2]) + Math.abs(e.top - hit[1]) * 0.45;
        if (d < bd) { bd = d; best = e; }
      }
      if (best) {
        res.pos = [best.x, best.top, best.z];
        res.rot = this._snapRot(best.rot, m.rot, Math.PI);
        res.support = best.plat.id;
        if (piece.id === 'fence' || piece.id === 'gate') { /* fences may sit on platform edges too */ }
      } else if (piece.freeEdge) this._placeFence(hit, res, fail);
      else { fail('Aim at a free edge of a foundation or floor'); res.pos[1] = W.groundAt(hit[0], hit[2], hit[1] + 1); }
    } else if (snap === 'corner') {
      let best = null, bd = this.gridSnap ? 1.8 : 0;
      for (const c of this.cornerSlots(hit)) {
        if (this.structures.some((s) => s.type === 'pillar' && s !== m.moving && Math.hypot(s.pos[0] - c.x, s.pos[2] - c.z) < 0.4 && Math.abs(s.pos[1] - c.top) < 0.35)) continue;
        const d = Math.hypot(c.x - hit[0], c.z - hit[2]) + Math.abs(c.top - hit[1]) * 0.4;
        if (d < bd) { bd = d; best = c; }
      }
      if (best) { res.pos = [best.x, best.top, best.z]; res.rot = best.plat.rot; res.support = best.plat.id; }
      else {
        res.pos[1] = W.groundAt(hit[0], hit[2], hit[1] + 0.5);
        if (res.pos[1] < 0.1) fail('Cannot build in water');
        if (this._blocked(res.pos[0], res.pos[2], 0.25, (o) => ['floor', 'floor_r'].includes(o.type) || isOwn(o), res.pos[1] + 0.1, res.pos[1] + 2.8)) fail('Something is in the way');
        const c = this.cellAt(hit[0], hit[2]); if (c) res.support = c.s.id;
      }
    } else if (snap === 'roof') this._placeRoof(hit, res, fail);
    else if (snap === 'stairs') this._placeStairs(hit, res, fail);
    else if (snap === 'ramp' || snap === 'balcony') this._placeOuter(hit, res, fail, snap);
    else this._placeFree(hit, res, fail);
    if (V3.dist2D(res.pos, p.pos) > BUILD_CONFIG.maxDistance) fail('Too far away — move closer');
    if (!m.moving && !this.game.inventory.has(this.cost(piece))) fail('Not enough materials');
    return res;
  }
  _placePlatform(hit, res, fail) {
    const m = this.mode, piece = m.piece, W = this.world;
    const isFloor = !piece.solid;
    let snapped = false;
    // (a) upper floor on top of a supported (walled) cell
    if (isFloor) {
      const c = this.cellAt(hit[0], hit[2]);
      if (c && this.cellSupport(c) >= 2) {
        const top = c.top + BUILD_CONFIG.wallHeight;
        res.pos = [c.x, top - 0.2, c.z];
        res.rot = this._snapRot(c.s.rot, m.rot);
        res.upper = true; res.support = c.s.id; snapped = true;
        if (this.cellOccupied(c.x, c.z, top - 0.2, ['floor', 'floor_r']) || this.cellOccupied(c.x, c.z, top, ['roof', 'roof_corner']) || this.cellOccupied(c.x, c.z, top - 0.2, ['roof_flat'])) fail('There is already a floor or roof above this cell');
        if (this.cellOccupied(c.x, c.z, c.top, ['stairs'])) fail('Leave the cell above stairs open');
      }
    }
    // (b) neighbour snapping onto the grid of an existing platform
    if (!snapped && this.gridSnap) {
      let best = null, bd = 6;
      for (const P of this._platforms(hit, 16)) {
        if (piece.solid && !P.piece.solid && !P.upper) { /* foundations align with ground decks too */ }
        if (piece.solid && P.upper) continue;
        const [lx, lz] = this._rotXZ(hit[0] - P.pos[0], hit[2] - P.pos[2], -P.rot);
        const r = this._snapRot(0, m.rot - P.rot);
        // first-cell offset of the new piece in P's frame, so all of its cells land on P's lattice
        const c0 = piece.cells[0], [cx0, cz0] = this._rotXZ(c0[0], c0[1], r);
        const p0 = (P.piece.cells || [[0, 0]])[0];
        const gx = Math.round((lx + cx0 - p0[0]) / 4) * 4 - cx0 + p0[0], gz = Math.round((lz + cz0 - p0[1]) / 4) * 4 - cz0 + p0[1];
        const d = Math.hypot(gx - lx, gz - lz) + (P.upper ? Math.abs(this.platTop(P) - hit[1]) * 0.3 : 0);
        if (d > bd) continue;
        const [ox, oz] = this._rotXZ(gx, gz, P.rot);
        const top = this.platTop(P);
        const cand = { pos: [P.pos[0] + ox, piece.solid ? top : top - 0.2, P.pos[2] + oz], rot: P.rot + r, P };
        // must not overlap the platform's own cells
        const tmp = { piece, pos: cand.pos, rot: cand.rot };
        if (this.cells(tmp).some((cc) => this.cellAt(cc.x, cc.z, top))) continue;
        bd = d; best = cand;
      }
      if (best) {
        res.pos = best.pos; res.rot = best.rot; snapped = true; res.support = best.P.upper ? best.P.id : null;
        res.upper = !!best.P.upper;
      }
    }
    if (!snapped) res.rot = m.rot;
    const tmp = { piece, pos: res.pos, rot: res.rot };
    const cells = this.cells(tmp);
    const corners = [];
    for (const c of cells) for (const [a, b] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9], [0, 0]]) { const [ox, oz] = this._rotXZ(a, b, res.rot); corners.push(W.heightAt(c.x + ox, c.z + oz)); }
    const hi = Math.max(...corners), lo = Math.min(...corners);
    if (!res.upper) {
      const depth = piece.solid ? 2.5 : 1.4;
      if (!snapped) res.pos[1] = piece.solid ? hi + 0.3 : hi + 0.25;
      const top = res.pos[1] + (piece.solid ? 0 : 0.2);
      if (hi > top - 0.05) fail('Terrain is in the way');
      if (top - lo > depth + 0.4) fail(piece.solid ? 'Too steep — foundation would float' : 'Too steep — deck legs cannot reach');
      if (lo < -0.6) fail('Cannot build in water');
    }
    const top = res.pos[1] + (piece.solid ? 0 : 0.2);
    for (const c of cells) {
      if (this.cellAt(c.x, c.z, top, 1.5) && !(this.mode.moving)) { fail('Overlaps another foundation or floor'); break; }
      if (!res.upper && this._blocked(c.x, c.z, 1.7, (o) => !['furniture'].includes(o.piece.cat) && o.piece.snap !== 'free', top - 3, top + 2)) { fail('Something is in the way'); break; }
    }
  }
  _placeFence(hit, res, fail) {
    const m = this.mode, W = this.world;
    res.rot = m.rot;
    res.pos = [hit[0], W.heightAt(hit[0], hit[2]), hit[2]];
    if (this.gridSnap) {
      let best = null, bd = 1.8;
      for (const f of this.structures) {
        if (!['fence', 'gate'].includes(f.type) || f === m.moving) continue;
        for (const sgn of [-1, 1]) {
          const ex = f.pos[0] + Math.cos(f.rot) * 2 * sgn, ez = f.pos[2] - Math.sin(f.rot) * 2 * sgn;
          const d = Math.hypot(ex - hit[0], ez - hit[2]);
          if (d >= bd) continue;
          // continue the line (straight or 90° turn depending on rotation)
          const rel = this._snapRot(0, m.rot - f.rot);
          const r = f.rot + rel;
          const nx = ex + Math.cos(r) * 2 * sgn * (Math.abs(Math.cos(rel)) > 0.5 ? 1 : 0) + (Math.abs(Math.cos(rel)) > 0.5 ? 0 : Math.cos(r) * 2),
            nz = ez - Math.sin(r) * 2 * sgn * (Math.abs(Math.cos(rel)) > 0.5 ? 1 : 0) - (Math.abs(Math.cos(rel)) > 0.5 ? 0 : Math.sin(r) * 2);
          bd = d; best = { x: nx, z: nz, rot: r };
        }
      }
      if (best) res.pos = [best.x, W.heightAt(best.x, best.z), best.z], (res.rot = best.rot);
    }
    if (res.pos[1] < 0) fail('Cannot build in water');
    const ends = [-1.8, 0, 1.8].map((t) => W.heightAt(res.pos[0] + Math.cos(res.rot) * t, res.pos[2] - Math.sin(res.rot) * t));
    if (Math.max(...ends) - Math.min(...ends) > 1.2) fail('Ground too uneven');
    for (const t of [-1.5, 0, 1.5]) if (this._blocked(res.pos[0] + Math.cos(res.rot) * t, res.pos[2] - Math.sin(res.rot) * t, 0.2, (o) => ['fence', 'gate'].includes(o.type) || o.piece.snap === 'platform' || o === this.mode.moving, res.pos[1] + 0.1, res.pos[1] + 1.2)) { fail('Something is in the way'); break; }
  }
  _placeRoof(hit, res, fail) {
    const m = this.mode, piece = m.piece;
    // the highest walled cell under the aim point
    let best = null;
    for (const P of this._platforms(hit)) for (const c of this.cells(P)) {
      const [lx, lz] = this._rotXZ(hit[0] - c.x, hit[2] - c.z, -P.rot);
      if (Math.abs(lx) > 2.3 || Math.abs(lz) > 2.3 || c.top > hit[1] + 0.8) continue;
      if (!best || c.top > best.top) best = c;
    }
    if (!best) { fail('Aim inside a walled room (cell) to place a roof'); return; }
    const base = best.top + BUILD_CONFIG.wallHeight;
    res.pos = [best.x, piece.platformTop ? base - 0.2 : base, best.z];
    res.rot = this._snapRot(best.s.rot, m.rot);
    res.support = best.s.id;
    if (this.cellSupport(best) < 2) fail('Roof needs at least 2 walls or pillars around the cell');
    if (this.cellOccupied(best.x, best.z, base, ['roof', 'roof_corner']) || this.cellOccupied(best.x, best.z, base - 0.2, ['roof_flat', 'floor', 'floor_r'])) fail('This cell already has a roof or floor above');
  }
  _placeStairs(hit, res, fail) {
    const m = this.mode, W = this.world;
    const c = this.gridSnap ? this.cellAt(hit[0], hit[2]) : null;
    if (c && c.top <= hit[1] + 0.8) {
      res.pos = [c.x, c.top, c.z];
      res.rot = this._snapRot(c.s.rot, m.rot);
      res.support = c.s.id;
      if (this.cellOccupied(c.x, c.z, c.top, ['stairs']) && !m.moving) fail('Stairs already here');
      if (this.cellOccupied(c.x, c.z, c.top + 2.8, ['floor', 'floor_r', 'roof_flat', 'roof', 'roof_corner'])) fail('The cell above must be open for headroom');
    } else {
      res.rot = m.rot;
      res.pos = [hit[0], W.groundAt(hit[0], hit[2], hit[1] + 0.5), hit[2]];
      const ends = [-1.8, 1.8].map((t) => W.heightAt(res.pos[0] + Math.sin(res.rot) * t, res.pos[2] + Math.cos(res.rot) * t));
      if (Math.abs(ends[0] - ends[1]) > 0.8) fail('Ground too uneven for stairs');
      if (res.pos[1] < 0.1) fail('Cannot build in water');
      if (this._blocked(res.pos[0], res.pos[2], 0.9, (o) => o.piece.snap === 'platform' || o === m.moving, res.pos[1] + 0.1, res.pos[1] + 3)) fail('Something is in the way');
    }
  }
  _placeOuter(hit, res, fail, kind) {
    const m = this.mode, W = this.world;
    let best = null, bd = 3.5;
    for (const e of this.edgeSlots(hit)) {
      if (e.count !== 1) continue; // outer edges only
      const d = Math.hypot(e.x - hit[0], e.z - hit[2]) + Math.abs(e.top - hit[1]) * 0.4;
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) { fail(`Aim at an outside edge of a ${kind === 'ramp' ? 'foundation' : 'floor'}`); return; }
    // orient local +z away from the cell
    const c = best.cells[0];
    let r = best.rot;
    const out = [best.x - c.x, best.z - c.z];
    if (Math.sin(r) * out[0] + Math.cos(r) * out[1] < 0) r += Math.PI;
    res.pos = [best.x, kind === 'ramp' ? best.top : best.top - 0.2, best.z];
    res.rot = r; res.support = best.plat.id;
    const fx = best.x + Math.sin(r) * 2.9, fz = best.z + Math.cos(r) * 2.9;
    const ground = W.heightAt(fx, fz);
    if (kind === 'ramp') {
      const drop = best.top - ground;
      if (drop < 0.2) fail('Ground is level with the floor — no ramp needed');
      else if (drop > 2.2) fail('Too high for a ramp — use stairs');
      if (this.structures.some((s) => s.type === 'ramp' && s !== m.moving && Math.hypot(s.pos[0] - best.x, s.pos[2] - best.z) < 0.5)) fail('There is already a ramp here');
    } else {
      if (this.structures.some((s) => s.type === 'balcony' && s !== m.moving && Math.hypot(s.pos[0] - best.x, s.pos[2] - best.z) < 0.5 && Math.abs(s.pos[1] - res.pos[1]) < 0.5)) fail('There is already a balcony here');
      if (ground > best.top - 0.3) fail('Not enough space below the balcony');
    }
    if (this._blocked(fx, fz, 0.8, (o) => o.piece.snap === 'platform' || EDGE_PIECES.has(o.type) || o === m.moving, res.pos[1] - 2, res.pos[1] + 1.5)) fail('Something is in the way');
  }
  _placeFree(hit, res, fail) {
    const m = this.mode, piece = m.piece, W = this.world;
    res.rot = m.rot;
    let x = hit[0], z = hit[2];
    const c = this.cellAt(x, z);
    if (c && this.gridSnap) {
      // align to the platform's grid in 0.5 m steps
      const [lx, lz] = this._rotXZ(x - c.s.pos[0], z - c.s.pos[2], -c.s.rot);
      const st = BUILD_CONFIG.gridStep;
      const [ox, oz] = this._rotXZ(Math.round(lx / st) * st, Math.round(lz / st) * st, c.s.rot);
      x = c.s.pos[0] + ox; z = c.s.pos[2] + oz;
      res.rot = this._snapRot(c.s.rot, m.rot, Math.PI / 4);
    }
    res.pos = [x, W.groundAt(x, z, hit[1] + 0.6), z];
    const onPlat = this.cellAt(x, z, res.pos[1], 0.25);
    if (onPlat) res.support = onPlat.s.id;
    else {
      if (W.terrain.normalAt(x, z)[1] < 0.82) fail('Ground too steep');
      if (res.pos[1] < 0.15) fail('Cannot build in water');
    }
    if (piece.foot > 0 && this._blocked(x, z, piece.foot, (o) => o.piece.snap === 'platform' || o.type === 'rug' || o === m.moving || o.type === 'stairs', res.pos[1] + 0.15, res.pos[1] + 1.8)) fail('Something is in the way');
  }
  updatePreview(hit) {
    const m = this.mode;
    if (!m) return;
    const r = this.computePlacement(hit);
    m.place = r;
    m.valid = r.valid; m.reason = r.reason;
    if (m.upper !== r.upper) { m.upper = r.upper; m.preview.mesh = this.modelFor(m.piece.id, m.level, r.upper); }
    m.preview.pos = r.pos; m.preview.rot = [0, r.rot, 0];
    const tint = r.valid ? [0.4, 1.3, 0.5] : [1.4, 0.35, 0.3];
    m.preview.tint = tint;
    m.preview.emissive = r.valid ? [0.05, 0.2, 0.08] : [0.25, 0.04, 0.03];
    for (const c of m.preview.children) { c.tint = tint; c.emissive = m.preview.emissive; }
  }
  confirm() {
    const m = this.mode;
    if (!m || !m.place) return false;
    if (!m.valid) { this.game.audio.sfx('error'); this.game.ui.toast(m.reason || 'Cannot place here', 'warn'); return false; }
    if (m.moving) return this._finishMove();
    if (m.piece.decor && this.decorCount() >= DECOR_LIMIT) return this._err(`Decoration limit reached (${DECOR_LIMIT} per world)`);
    const cost = this.cost(m.piece);
    if (!this.game.inventory.has(cost)) { this.game.audio.sfx('error'); this.game.ui.toast('Not enough materials', 'warn'); return false; }
    const mp = this.game.mp;
    if (mp && mp.inWorld) {
      // shared world: the server validates permission and assigns the structure ID first
      if (!mp.world.canBuild) return this._err('You do not have building permission in this world');
      if (m.pending) return false;
      m.pending = true;
      const piece = m.piece, place = m.place;
      mp.req('build_place', { type: piece.id, pos: place.pos, rot: place.rot, upper: place.upper, support: place.support })
        .then((st) => {
          this.game.inventory.consume(cost);
          if (!mp.world.structures.some((x) => x.id === st.id)) mp.world.structures.push(st);
          const ex = this.byId.get(st.id);
          if (ex) { ex.invested = cost; ex.placedAt = performance.now(); this._afterPlace(piece, cost); }
          else this._placed(piece, st.pos, st.rot, { id: st.id, support: place.support, upper: place.upper, invested: cost });
        })
        .catch((e) => this._err(e.message))
        .finally(() => { if (this.mode) this.mode.pending = false; });
      return true;
    }
    if (!this.game.inventory.consume(cost)) { this.game.audio.sfx('error'); return false; }
    return this._placed(m.piece, m.place.pos, m.place.rot, { support: m.place.support, upper: m.place.upper, invested: cost });
  }
  _placed(piece, pos, rot, extra) {
    const s = this.create(piece.id, pos, rot, { progress: 0, done: false, placedAt: performance.now(), ...extra });
    this._afterPlace(piece, extra.invested);
    return s;
  }
  _afterPlace(piece, cost) {
    this.game.audio.sfx('place');
    this.game.player.gathering = true; this.game.player.gatherAnim = 'build'; this.game.interaction.animT = 0.8;
    if (!piece.decor) this.game.inventory.damageEquipped(2); // Part 14: decorations are free — no tool wear either
    this.game.ui.renderBuildDock();
    if (this.mode && (!this.game.inventory.has(cost) || !this.hasHammer())) { this.cancel(); this.game.ui.toast(`Out of materials for ${piece.name}`, 'info'); this.game.ui.renderBuildDock(); }
  }
  get shared() { return this.game.mp && this.game.mp.inWorld; }
  /* shared worlds: send a structure operation and apply it locally only once the server confirms */
  _serverOp(op, s, extra, apply) {
    const mp = this.game.mp;
    if (s.pendingOp) return false;
    s.pendingOp = true;
    mp.req('build_update', { id: s.id, op, ...extra }).then(apply).catch((e) => this._err(e.message)).finally(() => { s.pendingOp = false; });
    return true;
  }

  /* ================= STRUCTURES ================= */
  create(type, pos, rot, st = {}) {
    const piece = this.pieceDef(type);
    if (!piece) return null;
    const n = st.id ? parseInt(String(st.id).slice(1)) || this.uid : this.uid;
    const id = st.id || 'b' + this.uid;
    this.uid = Math.max(this.uid, n) + 1;
    const level = st.level || this.levelOf(piece);
    const maxHp = this.maxHp(piece, level);
    const s = {
      id, type, piece, pos: pos.slice(), rot, level, maxHp, hp: st.hp ?? maxHp, done: !!st.done, progress: st.progress ?? 1,
      support: st.support || null, upper: !!st.upper, invested: st.invested || this.cost(piece), placedAt: st.placedAt || 0,
      lit: st.lit ?? true, fuel: st.fuel ?? 300, open: !!st.open, water: st.water ?? 1, colliders: [], surface: null, parts: {},
      paint: st.paint && COSMETIC_BY_ID[st.paint] && COSMETIC_BY_ID[st.paint].slot === 'paint' ? st.paint : null,
    };
    s.owner = st.owner || null; // Parts 29–31: who placed it (shared worlds / matches; AI bases are "ai:<clan>")
    if (st.groundSnap && this.world.groundAt) { pos = pos.slice(); pos[1] = this.world.groundAt(pos[0], pos[2], 60); s.pos = pos.slice(); }
    s.node = new Node(this.modelFor(type, level, s.upper), { pos, rot: [0, rot, 0] });
    this._attachParts(s.node, piece, level, false, s);
    // Part 8: storage expansions (+10 slots each, up to 2) are saved on the structure
    if (st.hpf !== undefined && st.hpf !== null) s.hp = Math.max(0, Math.min(1, +st.hpf || 0)) * maxHp; // Part 17: shared-world damage (server keeps a fraction)
    if (piece.storage) s.lock = Math.max(0, Math.min(DEFENSE.lockMax, st.lock | 0)); // Part 17: storage protection
    if (piece.fuelStore) s.liters = Math.max(0, Math.min(piece.fuelStore, +st.liters || 0)); // Part 22: fuel drum contents
    if (piece.storage) { s.upgrades = Math.min(2, st.upgrades || 0); s.storage = new Container(piece.storage + s.upgrades * ITEMS.storage_upgrade.storagePlus, piece.name, piece.accept || null); if (st.storage) s.storage.restore(st.storage); }
    // Part 7: farm state (plots, pens, feeders, cooking stations…) travels with the structure
    if (piece.farm || type === 'campfire') s.farm = st.farm ? JSON.parse(JSON.stringify(st.farm)) : Farm.initState(type);
    this.world.root.add(s.node);
    this.structures.push(s);
    this.byId.set(id, s);
    if (s.done) this._finish(s, true);
    else this._applyProgress(s);
    return s;
  }
  _attachParts(node, piece, level, ghost, s) {
    const M = this.game.models, a = ghost ? 0.5 : 1;
    const add = (key, fn, opts) => { const n = new Node(M.get(`${key}_L${level}`, () => Models.levelize(fn(), level)), { castShadow: !ghost, alpha: a, ...opts }); node.add(n); return n; };
    if (piece.parts === 'door') { const d = add('doorLeaf', () => Models.door(), { pos: [-0.5, 0, 0] }); if (s) s.parts.leaves = [{ n: d, open: -1.5 }]; }
    if (piece.parts === 'double') {
      const l = add('doorWide', () => Models.doorLeafWide(), { pos: [-1.12, 0, 0] });
      const r = add('doorWide', () => Models.doorLeafWide(), { pos: [1.12, 0, 0], rot: [0, Math.PI, 0] });
      if (s) s.parts.leaves = [{ n: l, open: -1.5, base: 0 }, { n: r, open: Math.PI + 1.5, base: Math.PI }];
    }
    if (piece.parts === 'gate') { const fort = piece.id === 'gate_f', g = add(fort ? 'gateLeafFort' : 'gateLeaf', () => (fort ? Models.gateLeafFort() : Models.gateLeaf()), { pos: [-0.98, 0, 0] }); if (s) s.parts.leaves = [{ n: g, open: -1.5 }]; }
    if (piece.parts === 'glass') node.add(new Node(M.get('greenhouseGlass', () => Models.greenhouseGlass()), { alpha: 0.35, castShadow: false, emissive: [0.05, 0.08, 0.1] }));
    if (piece.parts === 'paneS' || piece.parts === 'paneL') {
      const pn = new Node(M.get(piece.parts, () => Models[piece.parts]()), { alpha: 0.35, castShadow: false, emissive: [0.05, 0.1, 0.15] });
      node.add(pn);
    }
  }
  _applyProgress(s) {
    const t = MathU.clamp(s.progress, 0, 1);
    const n = s.node;
    n.alpha = s.done ? 1 : 0.35 + t * 0.4;
    const worn = s.done ? MathU.clamp(s.hp / s.maxHp, 0, 1) : 1;
    const wear = worn < 0.35 ? 0.55 + worn : 1;
    n.tint = s.done ? (s.hp <= 0 ? [0.4, 0.35, 0.33] : [wear, wear * 0.97, wear * 0.95]) : [0.75, 0.9, 1.1];
    const pt = s.done && s.paint && COSMETIC_BY_ID[s.paint]; // Part 14: house paint (appearance only)
    if (pt) n.tint = n.tint.map((v, i) => v * pt.v.paint[i]);
    n.emissive = s.done ? [0, 0, 0] : [0.05, 0.12, 0.2];
    const height = s.piece.snap === 'platform' ? 1.4 : s.piece.cat === 'furniture' ? 0.8 : 3;
    n.pos = [s.pos[0], s.pos[1] - height * (1 - t) * (s.done ? 0 : 1), s.pos[2]];
    // Part 17: damage states — cracked (< 35 %) leans a little; broken (0 HP) collapses into rubble and stops blocking until repaired
    const broken = s.done && s.hp <= 0 && !!s.piece.defense && s.piece.snap !== 'platform';
    if (s.done) {
      n.rot = [broken ? 0.5 : worn < 0.35 && s.piece.defense ? 0.06 : 0, s.rot, 0];
      if (broken) n.pos[1] -= (s.piece.wallH || 3) * 0.55;
      for (const c of s.colliders) c.active = !broken && (c !== s.doorCol || !s.open);
      s.broken = broken;
    }
    for (const c of n.children) { if (c.alpha !== 0.35) c.alpha = n.alpha; c.tint = n.tint; c.emissive = n.emissive; }
  }
  _finish(s, silent) {
    s.done = true; s.progress = 1;
    this._applyProgress(s);
    this._buildPhysics(s);
    if (s.hp <= 0) this._applyProgress(s); // Part 17: a broken piece loaded from a save stays passable
    if (!silent) {
      this.game.audio.sfx('build');
      this.game.ui.toast(`${s.piece.name} built!`, 'good');
      this.game.stats('structures', 1);
      this.game.stats('built_' + s.type, 1);
      if (s.type === 'campfire') this.game.stats('campfires', 1);
      if (s.piece.farm === 'plot') this.game.stats('farm_plots', 1);
      if (s.piece.cat === 'farm') this.game.stats('farm_buildings', 1);
      if (EDGE_PIECES.has(s.type) && !['fence', 'gate'].includes(s.type)) this.game.stats('walls', 1);
      if (s.piece.cat === 'foundation') this.game.stats('foundations', 1);
      if (s.piece.cat === 'door' || s.piece.cat === 'window') this.game.progress.w['doorwin_' + s.piece.cat] || (this.game.progress.w['doorwin_' + s.piece.cat] = 1, this.game.stats('doorwin', 1));
      this.game.ui.renderBuildDock();
    }
  }
  _buildPhysics(s) {
    if (s.piece.decor) return; // Part 14: decorations never block movement, building or storage
    const W = this.world, [px, py, pz] = s.pos, rot = s.rot, piece = s.piece;
    const add = (c) => { c.owner = s; s.colliders.push(W.addCollider(c)); return c; };
    const off = (lx, lz) => { const [ox, oz] = this._rotXZ(lx, lz, rot); return [px + ox, pz + oz]; };
    if (piece.snap === 'platform' || piece.platformTop) {
      const top = this.platTop(s);
      for (const c of this.cells(s)) {
        s.surfaces = s.surfaces || [];
        s.surfaces.push(W.addSurface({ x: c.x, z: c.z, hw: 2, hd: 2, rot, top, active: true }));
        if (piece.solid) add({ type: 'box', x: c.x, z: c.z, hw: 2, hd: 2, rot, y0: top - 4, y1: top - 0.3 });
        else if (s.upper || piece.platformTop) add({ type: 'box', x: c.x, z: c.z, hw: 2, hd: 2, rot, y0: top - 0.35, y1: top - 0.05 });
        else add({ type: 'box', x: c.x, z: c.z, hw: 2, hd: 2, rot, y0: top - 3, y1: top - 0.5 });
      }
    } else if (EDGE_PIECES.has(s.type)) {
      const h = piece.wallH || (s.type === 'half_wall' ? 1.5 : ['fence', 'gate'].includes(s.type) ? 1.3 : 3); // Part 17: palisade / fortified gate heights
      const opening = piece.opening ?? { door: 0.55, door_frame: 0.55, double_door: 1.15, gate: 1.0 }[s.type];
      const thin = piece.thin || ['fence', 'gate'].includes(s.type);
      if (opening) {
        const half = (4 - opening * 2) / 4;
        for (const sx of [-1, 1]) { const [x, z] = off(sx * (opening + half), 0); add({ type: 'box', x, z, hw: half, hd: 0.17, rot, y0: py - 0.3, y1: py + h }); }
        if (s.parts.leaves) { s.doorCol = add({ type: 'box', x: px, z: pz, hw: opening, hd: 0.12, rot, y0: py - 0.3, y1: py + (piece.leafH || (s.type === 'gate' ? 1.2 : 2.3)) }); this.setDoor(s, s.open, true); }
      } else add({ type: 'box', x: px, z: pz, hw: 2, hd: ['fence', 'gate'].includes(s.type) ? 0.1 : thin ? 0.12 : 0.17, rot, y0: py - 0.3, y1: py + h });
    } else if (s.type === 'pillar') add({ type: 'circle', x: px, z: pz, r: 0.22, y0: py - 0.3, y1: py + 3 });
    else if (s.type === 'stairs') {
      const [cx, cz] = off(0, 0);
      s.surfaces = [W.addSurface({ x: cx, z: cz, hw: 0.85, hd: 2, rot, slope: [py, py + 3], active: true })];
      for (const sx of [-0.95, 0.95]) { const [x, z] = off(sx, 0); add({ type: 'box', x, z, hw: 0.05, hd: 2, rot, y0: py + 0.2, y1: py + 3.8 }); }
    } else if (s.type === 'ramp') {
      const [cx, cz] = off(0, 1.5);
      s.surfaces = [W.addSurface({ x: cx, z: cz, hw: 2, hd: 1.5, rot, slope: [py, py - 1.2], active: true })];
    } else if (s.type === 'balcony') {
      const [cx, cz] = off(0, 1);
      s.surfaces = [W.addSurface({ x: cx, z: cz, hw: 2, hd: 1, rot, top: py + 0.2, active: true })];
      const [rx, rz] = off(0, 1.95); add({ type: 'box', x: rx, z: rz, hw: 2, hd: 0.08, rot, y0: py, y1: py + 1.3 });
      for (const sx of [-1.95, 1.95]) { const [x, z] = off(sx, 1); add({ type: 'box', x, z, hw: 0.08, hd: 1, rot, y0: py, y1: py + 1.3 }); }
    } else if (s.type === 'roof' || s.type === 'roof_corner') { /* decorative, no collision */ }
    else if (piece.cat === 'furniture' || piece.snap === 'free') {
      const dims = { watchtower: [1.25, 1.25, 5.8], alarm_bell: [0.55, 0.15, 2.2], guard_post: [1.2, 1.0, 2.3], bed: [0.55, 1.05, 0.7], chair: [0.25, 0.25, 1], table: [0.72, 0.5, 0.85], shelf: [0.65, 0.22, 1.85], storage: [0.6, 0.4, 0.9], workbench: [1.0, 0.5, 1], torch_stand: [0.15, 0.15, 1.8], plant_pot: [0.3, 0.3, 0.9], collector: [0.6, 0.6, 2], campfire: [0.6, 0.6, 0.6] }[s.type];
      const farmDims = { water_barrel: [0.4, 0.4, 1], compost_bin: [0.58, 0.58, 0.9], feeder: [0.56, 0.24, 0.6], water_trough: [0.62, 0.3, 0.4], grill: [0.52, 0.32, 0.75], prep_station: [0.72, 0.4, 0.95], kitchen: [1.3, 0.38, 1.2], seed_box: [0.47, 0.32, 0.56], crop_crate: [0.52, 0.37, 0.65], pantry: [0.62, 0.27, 1.85], tool_rack: [0.56, 0.12, 1.4], storage_shed: [1.22, 1.02, 2.4], cooking_pot: [0.28, 0.28, 0.7] }[s.type];
      if (PEN_TYPES[s.type] || s.type === 'greenhouse') {
        // fences / glass walls on four sides with a 1.4 m (pen) or 1 m (greenhouse) opening at the front
        const h = PEN_TYPES[s.type] ? PEN_TYPES[s.type].hw : 2, gap = PEN_TYPES[s.type] ? 0.7 : 0.5, top = PEN_TYPES[s.type] ? 1.1 : 2.4;
        for (const [lx, lz, hw, hd] of [[0, -h, h, 0.08], [-h, 0, 0.08, h], [h, 0, 0.08, h], [-(h + gap) / 2, h, (h - gap) / 2, 0.08], [(h + gap) / 2, h, (h - gap) / 2, 0.08]]) { const [x, z] = off(lx, lz); add({ type: 'box', x, z, hw, hd, rot, y0: py - 0.3, y1: py + top }); }
      } else if (s.type === 'animal_shelter') for (const [a, b] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]]) { const [x, z] = off(a, b); add({ type: 'circle', x, z, r: 0.08, y0: py - 0.3, y1: py + 1.3 }); }
      else if (s.type === 'scarecrow') add({ type: 'circle', x: px, z: pz, r: 0.12, y0: py - 0.3, y1: py + 1.9 });
      else if (farmDims) { const [x, z] = s.type === 'kitchen' ? off(0.33, 0) : [px, pz]; add({ type: 'box', x, z, hw: farmDims[0], hd: farmDims[1], rot, y0: py - 0.3, y1: py + farmDims[2] }); }
      if (piece.walls) for (const [lx, lz, hw, hd, h] of piece.walls) { const [x, z] = off(lx, lz); add({ type: 'box', x, z, hw, hd, rot, y0: py - 0.3, y1: py + h }); } // Part 22: garage walls (open front)
      else if (piece.dims) add({ type: 'box', x: px, z: pz, hw: piece.dims[0], hd: piece.dims[1], rot, y0: py - 0.3, y1: py + piece.dims[2] });
      if (s.type === 'shelter') for (const [a, b] of [[-1.7, -1.5], [1.7, -1.5], [-1.7, 1.5], [1.7, 1.5]]) { const [x, z] = off(a, b); add({ type: 'circle', x, z, r: 0.2, y0: py - 0.3, y1: py + 2.5 }); }
      else if (dims) add({ type: 'box', x: px, z: pz, hw: dims[0], hd: dims[1], rot, y0: py - 0.3, y1: py + dims[2] });
      if (s.type === 'campfire' || s.type === 'torch_stand') {
        const fpos = s.type === 'campfire' ? s.pos : [px, py + 1.72, pz];
        s.fx = W._fireFx(W.root, fpos);
        if (s.type === 'torch_stand') { s.fx.size = 0.32; s.lit = true; }
        s.fx.lit = s.lit;
        W.fires.push(s.fx);
      }
    }
  }
  _clearPhysics(s) {
    for (const c of s.colliders) this.world.removeCollider(c);
    s.colliders = []; s.doorCol = null;
    for (const sf of s.surfaces || []) this.world.removeSurface(sf);
    s.surfaces = [];
    if (s.fx) { for (const n of [s.fx.flame, ...s.fx.sparks]) this.world.root.remove(n); this.world.fires = this.world.fires.filter((f) => f !== s.fx); s.fx = null; }
  }
  toggleDoor(s) {
    if (this.game.player && this.game.player.act) this.game.player.act('door', 0.7); // Part 20: push / pull the door
    if (this.shared) return this._serverOp('door', s, { open: !s.open }, () => this.setDoor(s, !s.open));
    this.setDoor(s, !s.open);
  }
  setDoor(s, open, silent) {
    s.open = open;
    for (const l of s.parts.leaves || []) l.n.rot[1] = open ? l.open : l.base || 0;
    if (s.doorCol) s.doorCol.active = !open;
    if (!silent) this.game.audio.sfx('door');
  }
  _destroyNode(s) {
    if (s.node.parent) s.node.parent.remove(s.node);
    this._clearPhysics(s);
  }

  /* ================= MANAGE: info, upgrade, repair, move, remove ================= */
  status(s) {
    if (!s.done) return { label: `Under construction ${Math.floor(s.progress * 100)}%`, cls: 'info' };
    const f = s.hp / s.maxHp;
    if (s.hp <= 0) return { label: 'Broken — repair needed', cls: 'bad' };
    if (f < 0.35) return { label: 'Badly damaged', cls: 'bad' };
    if (f < 0.75) return { label: 'Worn', cls: 'warn' };
    return { label: 'Good condition', cls: 'good' };
  }
  dependents(s) { return this.structures.filter((o) => o.support === s.id); }
  upgradeCost(s) {
    if (!s.piece.upgradable || s.level >= 3) return null;
    const base = BUILD_LEVELS[s.level].cost, out = {};
    for (const k in base) out[k] = Math.max(1, Math.ceil(base[k] * s.piece.size));
    return out;
  }
  repairCost(s) {
    if (!s.done || s.hp >= s.maxHp) return null;
    const missing = 1 - s.hp / s.maxHp;
    const base = Object.keys(s.piece.cost).some((k) => ITEMS[k].type === 'building') ? { planks: 3 } : s.piece.cost;
    const out = {};
    for (const k in base) out[k] = Math.ceil(base[k] * missing * 0.5);
    if (s.level >= 2) for (const k in BUILD_LEVELS[1].cost) out[k] = (out[k] || 0) + Math.ceil(BUILD_LEVELS[1].cost[k] * s.piece.size * missing * 0.5);
    if (s.level >= 3) for (const k in BUILD_LEVELS[2].cost) out[k] = (out[k] || 0) + Math.ceil(BUILD_LEVELS[2].cost[k] * s.piece.size * missing * 0.5);
    for (const k in out) if (out[k] <= 0) delete out[k];
    if (!Object.keys(out).length) { const k = Object.keys(base)[0]; out[k] = 1; }
    return out;
  }
  refund(s) {
    if (!s.done || (s.placedAt && performance.now() - s.placedAt < BUILD_CONFIG.fullRefundSeconds * 1000)) return { ...s.invested };
    const out = {};
    const ratio = Math.min(1, BUILD_CONFIG.refundRatio + 0.15 * this.game.prog.sk('b_salvage')); // Part 12: Salvager
    for (const k in s.invested) { const v = Math.floor(s.invested[k] * ratio); if (v > 0) out[k] = v; }
    return out;
  }
  removalBlock(s) {
    const deps = this.dependents(s);
    if (deps.length) return `Protected: supports ${deps.length} other piece${deps.length > 1 ? 's' : ''} (remove ${deps[0].piece.name} first)`;
    if (s.storage && s.storage.used()) return 'Protected: empty the storage first';
    const f = s.farm;
    if (f && f.kind === 'pen' && f.animals.length) return 'Protected: move the animals out first (Animal care → Put in crate)';
    if (f && f.kind === 'cook' && (f.job || Object.keys(f.ing).length)) return 'Protected: take the food and ingredients out first';
    if (f && f.kind === 'plot' && f.cells.some((c) => c.crop && !c.dead)) return 'Protected: harvest or clear the crops first';
    return null;
  }
  upgrade(s) {
    const ui = this.game.ui, inv = this.game.inventory;
    if (!s.done) return this._err('Finish construction first');
    const cost = this.upgradeCost(s);
    if (!cost) return this._err(s.piece.upgradable ? 'Already at the highest level' : `${s.piece.name} cannot be upgraded`);
    if (!inv.has(cost)) return this._err('Not enough materials: ' + Object.entries(inv.missing(cost)).map(([k, v]) => `${v} ${ITEMS[k].name}`).join(', '));
    if (this.shared && !this._fromServer) { if (!this.game.mp.world.canBuild) return this._err('You do not have building permission in this world'); return this._serverOp('upgrade', s, {}, () => { this._fromServer = true; try { this.upgrade(s); } finally { this._fromServer = false; } }); }
    inv.consume(cost);
    for (const k in cost) s.invested[k] = (s.invested[k] || 0) + cost[k];
    s.level++;
    s.maxHp = this.maxHp(s.piece, s.level);
    s.hp = s.maxHp;
    this._rebuildVisual(s);
    inv.damageEquipped(3);
    this.game.audio.sfx('build');
    this.game.player.gathering = true; this.game.player.gatherAnim = 'build'; this.game.interaction.animT = 0.9;
    ui.toast(`${s.piece.name} upgraded to ${BUILD_LEVELS[s.level - 1].name}`, 'good');
    this.game.stats('upgrades', 1);
    return true;
  }
  repair(s) {
    const inv = this.game.inventory;
    const cost = this.repairCost(s);
    if (!cost) return this._err(s.done ? 'Already in perfect condition' : 'Still under construction');
    if (!inv.has(cost)) return this._err('Not enough materials to repair: ' + Object.entries(inv.missing(cost)).map(([k, v]) => `${v} ${ITEMS[k].name}`).join(', '));
    if (this.shared && !this._fromServer) { if (!this.game.mp.world.canBuild) return this._err('You do not have building permission in this world'); return this._serverOp('repair', s, {}, () => { this._fromServer = true; try { this.repair(s); } finally { this._fromServer = false; } }); }
    inv.consume(cost);
    s.hp = s.maxHp;
    this._applyProgress(s);
    inv.damageEquipped(1);
    this.game.audio.sfx('build');
    this.game.player.gathering = true; this.game.player.gatherAnim = 'build'; this.game.interaction.animT = 0.7;
    this.game.ui.toast(`${s.piece.name} repaired`, 'good');
    this.game.stats('repairs', 1);
    return true;
  }
  /* Part 17: raid damage — never below 0; at 0 a defensive piece breaks (stops blocking) until it is repaired */
  damage(s, dmg) {
    if (!s || !s.done || s.hp <= 0 || !(dmg > 0)) return false;
    s.hp = Math.max(0, s.hp - dmg);
    this._applyProgress(s);
    if (s.hp <= 0) { this.game.audio.sfx('hit'); this.game.stats('structures_broken', 1); }
    // Parts 27/28: base alerts (a structure badly damaged or broken) — at most one every 20 s
    const fr = s.maxHp ? s.hp / s.maxHp : 1, now = performance.now();
    if ((fr <= 0 || (fr < 0.3 && (s._alertFr ?? 1) >= 0.3)) && this.game.ui.note && now - (this._baseAlertT || 0) > 20000) { this._baseAlertT = now; this.game.ui.note('base', `${s.piece.name} ${fr <= 0 ? 'broken' : 'badly damaged'} at ${Math.round(s.pos[0])}, ${Math.round(s.pos[2])}`); }
    s._alertFr = fr;
    return true;
  }
  setHpFrac(s, f) { if (!s) return; s.hp = MathU.clamp(f, 0, 1) * s.maxHp; this._applyProgress(s); }
  hpFrac(s) { return s.maxHp ? MathU.clamp(s.hp / s.maxHp, 0, 1) : 1; }
  /* Part 17: storage protection — fit a Storage Lock kit (up to level 3) */
  async fitLock(s) {
    const inv = this.game.inventory, ui = this.game.ui;
    if (!s || !s.storage) return this._err('Only storage containers take a lock');
    if ((s.lock || 0) >= DEFENSE.lockMax) return this._err('This container already has the strongest lock');
    if (!inv.count('lock_kit')) return this._err('You need a Storage Lock (craft it at a workbench)');
    if (this.shared) {
      try { const r = await this.game.mp.req('storage_lock', { id: s.id }); s.lock = r.lock; } catch (e) { return this._err(e.message); }
    } else s.lock = (s.lock || 0) + 1;
    inv.consume({ lock_kit: 1 });
    this.game.audio.sfx('craft');
    this.game.stats('locks_fitted', 1);
    ui.toast(`🔒 ${s.piece.name}: lock level ${s.lock} — ${Math.round(Defense.protect(s.lock) * 100)}% of every stack is safe from raiders`, 'good');
    return true;
  }
  _rebuildVisual(s) {
    const kids = s.node.children.slice();
    for (const k of kids) s.node.remove(k);
    s.node.mesh = this.modelFor(s.type, s.level, s.upper);
    this._attachParts(s.node, s.piece, s.level, false, s);
    if (s.parts.leaves) this.setDoor(s, s.open, true);
    this._applyProgress(s);
  }
  requestRemove(s) {
    const block = this.removalBlock(s);
    if (block) return this._err(block);
    const now = performance.now();
    if (!this._removeArm || this._removeArm.s !== s || now - this._removeArm.t > 3000) {
      this._removeArm = { s, t: now };
      const r = this.refund(s);
      this.game.ui.toast(`Press X again to remove ${s.piece.name} (returns ${Object.entries(r).map(([k, v]) => `${v} ${ITEMS[k].name}`).join(', ') || 'nothing'})`, 'warn');
      return false;
    }
    this._removeArm = null;
    return this.remove(s);
  }
  remove(s, force) {
    if (!force && this.removalBlock(s)) return this._err(this.removalBlock(s));
    if (this.shared) {
      if (s.pendingOp) return false;
      s.pendingOp = true;
      this.game.mp.req('build_remove', { id: s.id }).then(() => this._removeLocal(s)).catch((e) => this._err(e.message)).finally(() => { s.pendingOp = false; });
      return true;
    }
    return this._removeLocal(s);
  }
  _removeLocal(s) {
    const r = this.refund(s);
    const inv = this.game.inventory;
    if (Object.keys(r).length && !inv.bag.canAdd(r)) {
      // never lose items: drop what doesn't fit
      const p = this.game.player;
      for (const k in r) { const st = makeStack(k, r[k]); if (!inv.bag.addStack(st)) this.game.resources.addDrop(st, [s.pos[0], this.world.groundAt(s.pos[0], s.pos[2], s.pos[1] + 1) + 0.02, s.pos[2]]); }
      inv.changed();
    } else if (Object.keys(r).length) inv.addItems(r);
    if (this.selected === s) this.selected = null;
    if (this.game.respawnBed === s.id) this.game.respawnBed = null;
    this._destroyNode(s);
    if (this.structures.includes(s)) this.structures.splice(this.structures.indexOf(s), 1);
    this.byId.delete(s.id);
    this.game.audio.sfx('chop');
    this.game.ui.toast(`${s.piece.name} removed`, 'info');
    if (Object.keys(r).length) this.game.ui.feedback(r);
    return true;
  }
  startMove(s) {
    if (!s.piece.furniture && s.piece.snap !== 'free') return this._err('Only furniture can be moved. Remove and rebuild structural pieces.');
    if (!s.done) return this._err('Finish construction first');
    if (this.dependents(s).length) return this._err('Something rests on this piece');
    this.begin(s.type, s);
    s.node.visible = false;
    this.game.ui.toast(`Moving ${s.piece.name} — left-click to place, right-click to cancel`, 'info');
    return true;
  }
  _finishMove() {
    const m = this.mode, s = m.moving;
    if (this.shared && !this._fromServer) {
      const place = { pos: m.place.pos.slice(), rot: m.place.rot, support: m.place.support };
      return this._serverOp('move', s, { pos: place.pos, rot: place.rot }, () => { if (this.mode && this.mode.moving === s) { this.mode.place = { ...this.mode.place, ...place }; this._fromServer = true; try { this._finishMove(); } finally { this._fromServer = false; } } });
    }
    this._clearPhysics(s);
    s.pos = m.place.pos.slice(); s.rot = m.place.rot; s.support = m.place.support;
    s.node.pos = s.pos.slice(); s.node.rot = [0, s.rot, 0];
    s.node.visible = true;
    this._buildPhysics(s);
    m.moving = null;
    this.cancel();
    this.game.audio.sfx('place');
    this.game.ui.toast(`${s.piece.name} moved`, 'good');
    return s;
  }
  _err(msg) { this.game.ui.toast(msg, 'warn'); this.game.audio.sfx('error'); return false; }
  /* weather wear: once per in-game day */
  weather() {
    let bad = 0;
    for (const s of this.structures) {
      if (!s.done || s.hp <= 0 || s.piece.decor) continue;
      s.hp = Math.max(0, s.hp - s.maxHp * (BUILD_LEVELS[s.level - 1].decay / 100) * (1 - 0.4 * this.game.prog.sk('b_mason'))); // Part 12: Master Mason
      if (s.hp / s.maxHp < 0.35) bad++;
      this._applyProgress(s);
    }
    if (bad) this.game.ui.toast(`🔧 ${bad} structure${bad > 1 ? 's need' : ' needs'} repair (Build Mode → aim → F)`, 'warn');
  }

  /* ================= simulation ================= */
  update(dt) {
    const p = this.game.player;
    const hours = dt * (24 / (this.game.dayMinutes() * 60));
    for (const s of this.structures) {
      if (!s.done) {
        if (p && V3.dist2D(p.pos, s.pos) < 14) {
          s.progress += (dt / s.piece.time) * this.buildSpeed();
          if (s.progress >= 1) this._finish(s);
          else this._applyProgress(s);
        }
      } else if (s.type === 'campfire' && s.lit) {
        s.fuel -= dt;
        if (s.fuel <= 0) { s.fuel = 0; s.lit = false; s.fx.lit = false; }
      } else if (s.type === 'collector' && s.water < 4) s.water = Math.min(4, s.water + hours / 2);
      else if (s.type === 'torch_stand' && s.fx) s.fx.lit = this.game.dayNight.time > 17.5 || this.game.dayNight.time < 6.5;
    }
    // Part 14: lamps, lanterns and string lights glow at night (the renderer keeps only the nearest lights)
    if (p && this.game.dayNight.isNight) for (const s of this.structures) if (s.done && s.piece.decor && s.piece.light && V3.dist2D(p.pos, s.pos) < 40) this.game.renderer.points.push({ pos: [s.pos[0], s.pos[1] + 1.6, s.pos[2]], intensity: 3, color: s.piece.light });
  }
  constructing() {
    const p = this.game.player;
    return this.structures.filter((s) => !s.done && p && V3.dist2D(p.pos, s.pos) < 14);
  }

  /* ================= interaction provider ================= */
  interactables(pos, facing, out) {
    if (this.active) return;
    const inv = this.game.inventory;
    for (const s of this.structures) {
      if (!s.done) continue;
      const t = s.type;
      if (!(s.parts.leaves || s.storage || ['campfire', 'shelter', 'workbench', 'collector', 'bed', 'chair', 'guard_post', 'alarm_bell', 'watchtower'].includes(t))) continue;
      const dx = s.pos[0] - pos[0], dz = s.pos[2] - pos[2], d = Math.hypot(dx, dz);
      const reach = t === 'shelter' || t === 'double_door' ? 3 : t === 'workbench' || t === 'bed' ? 2.6 : t === 'watchtower' || t === 'guard_post' ? 3.2 : 2.3;
      if (d > reach || Math.abs(s.pos[1] - pos[1]) > 2.5) continue;
      const dot = d > 0.4 ? (dx * facing[0] + dz * facing[2]) / d : 1;
      if (dot < 0 && t !== 'shelter') continue;
      const lvl = s.piece.upgradable ? ` · Lv ${s.level}` : '';
      const it = { key: 's' + s.id, name: s.piece.name, detail: '', hint: s.hp <= 0 ? 'Broken — repair it in Build Mode' : '', pos: s.pos, score: d - dot - 0.3, actions: [] };
      const act = (key, label, run, extra = {}) => it.actions.push({ key, label, run, ...extra });
      if (s.parts.leaves) { it.detail = (s.open ? 'Open' : 'Closed') + lvl; act('interact', s.open ? 'Close' : 'Open', () => { this.toggleDoor(s); return {}; }); }
      else if (s.storage) {
        it.detail = this.shared ? 'Shared storage (server)' : `${s.storage.used()}/${s.storage.size} slots used`;
        const pv = this.game.defense.pvp; // Part 17: a raider loots instead of opening
        const M = this.game.ui.match; // Parts 29–31: another team's storage in a match is looted (server-checked), never opened
        if (this.shared && M && M.isEnemyStorage(s)) { it.detail = M.ownerLabel(s); act('interact', `⚔ Raid ${s.piece.name.toLowerCase()}`, () => { M.openLoot(s); return {}; }); out.push(it); continue; }
        if (this.shared && pv && pv.role === 'attacker' && pv.status === 'active') { act('interact', pv.breached ? `⚔ Loot ${s.piece.name.toLowerCase()}` : '⚔ Break in first (wall, gate or door)', () => { this.game.mp.raidLootOpen(s); return {}; }, { disabled: !pv.breached }); out.push(it); continue; }
        act('interact', `Open ${s.piece.name.toLowerCase()}`, () => { if (this.game.player.act) this.game.player.act('use', 0.6); if (this.shared) this.game.mp.openStorage(s); else this.game.ui.toggleInventory(s.storage); return {}; });
        if (s.piece.accept) it.hint = 'Holds: ' + s.piece.accept.join(', ');
        if (!this.shared) act('alt', 'Sort contents', () => { s.storage.sort(); inv.changed(); return { msg: `${s.piece.name} sorted` }; }, { disabled: s.storage.used() < 2 });
      } else if (t === 'workbench') {
        it.detail = 'Crafting station';
        act('interact', 'Use workbench', () => { this.game.ui.openCrafting('workbench'); return {}; });
      } else if (t === 'campfire') {
        it.detail = s.lit ? `Burning · ${Math.ceil(s.fuel / 60)} min of fuel` : 'Out of fuel';
        const job = s.farm && s.farm.job, R = job && Farm.recipe(job.r);
        if (job) it.detail = job.burnt ? `${R.name} — BURNT` : job.prog >= 1 ? `${R.name} ready!` : `Cooking ${R.name} ${Math.round(job.prog * 100)}%`;
        if (job && (job.prog >= 1 || job.burnt)) act('interact', 'Collect food', () => this.game.farm._act(this.game.farm.op(s, 'cook_collect')));
        else act('interact', 'Cook', () => { this.game.ui.farm.openCook(s); return {}; });
        act(s.lit ? 'alt' : 'interact', s.lit ? 'Add wood' : 'Relight (1 wood)', () => (this.addFuel(s) ? { msg: 'Fire stoked' } : { error: 'Need 1 wood' }));
      } else if (t === 'collector') {
        const w = Math.floor(s.water);
        it.detail = `Fresh water ${w}/4`;
        const can = inv.equippedTool && inv.equippedTool.id === 'watering_can';
        if (can) act('interact', 'Refill watering can', () => this.game.farm.refillCan('collector', s), { disabled: !w, anim: 'gather' });
        else act('interact', `Fill bottle (${inv.count('bottle_empty')} empty)`, () => this.collectWater(s, 'fill'), { disabled: !w || !inv.count('bottle_empty'), anim: 'use' });
        act('alt', 'Drink', () => this.collectWater(s, 'drink'), { disabled: !w });
      } else if (t === 'shelter' || t === 'bed') {
        const night = this.game.dayNight.isNight;
        it.detail = night ? 'Rest until morning' : 'You can sleep here at night';
        act('interact', 'Sleep', () => this.game.sleep(s), { disabled: !night });
        if (t === 'bed') act('alt', this.game.respawnBed === s.id ? 'Respawn point set ✓' : 'Set respawn point', () => { this.game.respawnBed = s.id; return { msg: 'You will wake up here after you collapse' }; }, { disabled: this.game.respawnBed === s.id });
      } else if (t === 'guard_post') { // Part 17
        const D = this.game.defense, n = D.guardsAt(s.id).length, cap = D.postCap(s), err = D.canRecruit(s);
        it.detail = `${n}/${cap} guards · Lv ${s.level}`;
        act('interact', `Recruit a guard (${DEFENSE.guard.cost.coins} coins)`, () => { D.recruit(s); return {}; }, { disabled: !!err });
        act('alt', 'Manage guards', () => { this.game.ui.defense.open('guards'); return {}; });
        if (err) it.hint = err;
      } else if (t === 'alarm_bell') {
        it.detail = `Detects intruders within ${Defense.alarmRange(s.level)} m · Lv ${s.level}`;
        act('interact', 'Ring the bell (rally your guards)', () => { const D = this.game.defense; D.ringT = 2.5; D.ringStruct = s; this.game.audio.sfx('alert'); for (const gd of D.guards) if (gd.status === 'ok') gd.alerted = null, gd.targetT = 0; return { msg: '🔔 The alarm rings — your guards are on alert' }; });
        act('alt', 'Security status', () => { this.game.ui.defense.open('base'); return {}; });
      } else if (t === 'watchtower') {
        it.detail = `Spots trouble within ${Defense.towerRange(s.level)} m · +${DEFENSE.towerWarn[s.level - 1]} h raid warning`;
        act('interact', 'Security status', () => { this.game.ui.defense.open('base'); return {}; });
      } else if (t === 'chair') {
        it.detail = 'Rest to recover stamina quickly';
        act('interact', 'Sit', () => { this.game.player.sit(s); return {}; });
      }
      out.push(it);
    }
  }
  collectWater(s, mode) {
    if (s.water < 1) return { error: 'The collector is empty. Wait for more rain.' };
    const p = this.game.player, inv = this.game.inventory;
    if (mode === 'fill') {
      if (!inv.count('bottle_empty')) return { error: 'You need an empty bottle' };
      inv.bag.remove('bottle_empty', 1);
      inv.addItems({ bottle_clean: 1 });
      s.water -= 1;
      this.game.audio.sfx('drink');
      this.game.stats('freshWater', 1);
      return { items: { bottle_clean: 1 } };
    }
    const before = { thirst: p.thirst, hunger: p.hunger, health: p.health };
    p.thirst = Math.min(100, p.thirst + 30);
    s.water -= 1;
    this.game.audio.sfx('drink');
    this.game.stats('drank', 1); this.game.stats('freshWater', 1);
    this.game.ui.statPopups(before, p);
    return { msg: 'You drink fresh rainwater' };
  }
  addFuel(s) {
    if (!this.game.inventory.consume({ wood: 1 })) return false;
    s.fuel = Math.min(s.fuel + 240, 1200);
    s.lit = true; s.fx.lit = true;
    this.game.audio.sfx('ignite');
    if (this.shared) this.game.mp.req('build_update', { id: s.id, op: 'state', fuel: s.fuel, lit: true }).catch(() => {});
    return true;
  }

  /* ================= persistence ================= */
  serialize() {
    return this.structures.map((s) => ({
      id: s.id, type: s.type, pos: s.pos.map((v) => Math.round(v * 1000) / 1000), rot: Math.round(s.rot * 10000) / 10000, level: s.level, hp: Math.round(s.hp * 10) / 10,
      done: s.done, progress: s.progress, support: s.support, upper: s.upper || undefined, invested: s.invested,
      lit: s.lit, fuel: s.fuel, open: s.open, water: s.type === 'collector' ? Math.round(s.water * 100) / 100 : undefined,
      storage: s.storage ? s.storage.serialize() : undefined, upgrades: s.upgrades || undefined, farm: s.farm || undefined, paint: s.paint || undefined, lock: s.lock || undefined, liters: s.piece.fuelStore ? Math.round((s.liters || 0) * 10) / 10 : undefined,
    }));
  }
  restore(list) {
    this.clear();
    const order = (t) => { const p = this.pieceDef(t); if (!p) return 9; return p.snap === 'platform' ? (p.solid ? 0 : 1) : EDGE_PIECES.has(t) || t === 'pillar' ? 2 : p.snap === 'roof' ? 3 : 4; };
    const items = (list || []).filter((d) => this.pieceDef(d.type));
    // platforms by height so upper floors come after their supports
    items.sort((a, b) => order(a.type) - order(b.type) || a.pos[1] - b.pos[1]);
    for (const d of items) {
      if (d.type === 'floor' && d.upper === undefined && d.pos[1] > this.world.heightAt(d.pos[0], d.pos[2]) + 2.2) d.upper = true;
      this.create(d.type, d.pos, d.rot, d);
    }
  }
}

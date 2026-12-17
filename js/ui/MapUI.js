/* =========================================================
   MapUI (Part 5, extended in Part 15): the island map — terrain
   rendered from the real heightmap, three-state fog of war
   (unknown / explored / visible now), zoom & pan (mouse wheel,
   drag, pinch, keyboard, controller), clustered markers built
   only from things the player has really discovered or seen,
   typed custom markers with notes, shared team markers, bases,
   resources, NPCs, quests, GPS to anywhere (other islands route
   through the dock), the world (island) view and exploration
   statistics. Also the GPS HUD, discovery cards and the boat
   travel screen. Owned by UIManager as ui.map.
   ========================================================= */
const MAP_PX = 560; // logical size of the map canvas (whole island at zoom 1)
const MAP_FILTERS = [
  ['locations', '📍 Discovered places'], ['caves', '🕳 Caves'], ['settlements', '🔥 Settlements'], ['islands', '🏝 Islands & routes'],
  ['bases', '🏠 Bases'], ['npcs', '🧑 NPCs'], ['resources', '🌳 Resources'], ['quests', '❗ Quests'],
  ['markers', '📌 Custom markers'], ['players', '👥 Teammates'], ['vehicles', '🚙 Vehicles'], ['events', '✨ Events'],
  ['underwater', '🌊 Underwater places'], ['treasure', '💰 Treasure'], ['xmissions', '🧭 Expedition missions'], // Parts 25/26
];
const MAP_TABS = [['map', '🗺 ISLAND'], ['world', '🌐 WORLD'], ['markers', '📌 MARKERS & BASES'], ['explore', '🧭 EXPLORATION']];
/* these may be grouped into a numbered cluster when zoomed out */
const MAP_CLUSTER = { res: 1, loc: 1, npc: 1, mark: 1, smark: 1, note: 1, veh: 1 };

class MapUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this.filters = Object.fromEntries(MAP_FILTERS.map(([k]) => [k, true]));
    this.markMode = false;
    this.tab = 'map';
    this.view = { z: 1, cx: MAP_PX / 2, cy: MAP_PX / 2 };
    this.sel = null; // selected marker (details panel)
    this.form = null; // marker editor {id?, pos, type, label, note, shared?}
    this.dirty = true;
    window.addEventListener('keydown', (e) => this.onKey(e));
  }
  get E() { return this.game.explore; }
  toggle() { if (this.ui.openWindow === 'panel-map') this.ui.closeWindow(); else this.open(); }
  open(tab) {
    if (this.game.state !== 'game') return;
    // filters are kept with the world save
    if (this.E.s.mapFilters !== this.filters) { this.filters = Object.fromEntries(MAP_FILTERS.map(([k]) => [k, true])); if (this.E.s.mapFilters) Object.assign(this.filters, this.E.s.mapFilters); }
    this.E.s.mapFilters = this.filters;
    if (tab) this.tab = tab;
    this.ui.openWin('panel-map');
    this.game.audio.sfx('open');
    if (this._viewIsl !== this.E.island) { this._viewIsl = this.E.island; this.centerOnPlayer(this.view.z); }
    this.renderAll();
  }
  /* ---------------- coordinates ---------------- */
  get size() { return this.game.world.terrain.size; }
  // world ↔ map pixels at zoom 1 (kept from Part 5)
  toMap(x, z) { const s = this.size; return [((x + s / 2) / s) * MAP_PX, ((z + s / 2) / s) * MAP_PX]; }
  toWorld(mx, my) { const s = this.size; return [(mx / MAP_PX) * s - s / 2, 0, (my / MAP_PX) * s - s / 2]; }
  // map pixels ↔ the zoomed / panned view on the canvas
  toView(mx, my) { const v = this.view; return [(mx - v.cx) * v.z + MAP_PX / 2, (my - v.cy) * v.z + MAP_PX / 2]; }
  fromView(sx, sy) { const v = this.view; return [(sx - MAP_PX / 2) / v.z + v.cx, (sy - MAP_PX / 2) / v.z + v.cy]; }
  worldToView(p) { const m = this.toMap(p[0], p[2]); return this.toView(m[0], m[1]); }
  clampView() {
    const v = this.view, half = MAP_PX / (2 * v.z);
    v.z = Math.max(1, Math.min(8, v.z));
    v.cx = Math.max(half, Math.min(MAP_PX - half, v.cx)); v.cy = Math.max(half, Math.min(MAP_PX - half, v.cy));
  }
  zoomAt(f, sx, sy) {
    if (sx === undefined) { const P = this.game.player, p = P && this.worldToView(P.pos); if (p && p[0] > 0 && p[1] > 0 && p[0] < MAP_PX && p[1] < MAP_PX && !this.padCursor) [sx, sy] = p; else [sx, sy] = [MAP_PX / 2, MAP_PX / 2]; }
    const v = this.view, before = this.fromView(sx, sy);
    v.z *= f; this.clampView();
    const after = this.fromView(sx, sy);
    v.cx += before[0] - after[0]; v.cy += before[1] - after[1];
    this.clampView(); this.requestDraw();
  }
  pan(dx, dy) { this.view.cx -= dx / this.view.z; this.view.cy -= dy / this.view.z; this.clampView(); this.requestDraw(); }
  centerOn(pos, z) { const m = this.toMap(pos[0], pos[2]); this.view.cx = m[0]; this.view.cy = m[1]; if (z) this.view.z = z; this.clampView(); this.requestDraw(); }
  centerOnPlayer(z) { if (this.game.player) this.centerOn(this.game.player.pos, z); }
  /* redraws are coalesced to one per animation frame, and only happen when something changed */
  requestDraw() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; if (this.ui.openWindow === 'panel-map' && this.tab === 'map') { this.drawMap(); this.positionMarkers(); } });
  }
  /* ---------------- terrain image (once per island, cached) ---------------- */
  baseImage() {
    const W = this.game.world, isl = W.def.id;
    if (this._base && this._baseIsl === isl && this._baseSeed === W.def.seed) return this._base;
    const T = W.terrain, pal = W.def.palette, N = 280;
    const c = document.createElement('canvas'); c.width = N; c.height = N;
    const ctx = c.getContext('2d'), img = ctx.createImageData(N, N);
    const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    const deep = rgb(pal.deep), shallow = rgb(pal.shallow), sand = rgb(pal.sand), sand2 = rgb(pal.sand2), grass = rgb(pal.grass), rock = rgb(W.def.rockColor);
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -T.size / 2 + ((i + 0.5) / N) * T.size, z = -T.size / 2 + ((j + 0.5) / N) * T.size;
      const h = T.heightAt(x, z);
      let col;
      if (h < 0) col = mix(shallow, deep, -h / 8);
      else if (h < 1.2) col = sand;
      else if (h < 6) col = mix(sand, mix(sand2, grass, 0.5), (h - 1.2) / 4.8);
      else if (h < 16) col = mix(mix(sand2, grass, 0.5), grass, (h - 6) / 10);
      else col = mix(grass, rock, (h - 16) / 10);
      if (h >= 0 && W.waterLevelAt && W.waterLevelAt(x, z) !== null) col = mix(shallow, deep, 0.25); // Parts 25/26: lakes and rivers
      else if (h >= 0) {
        const n = T.normalAt(x, z), shade = 0.75 + 0.35 * (n[0] * -0.5 + n[1] * 0.7 + n[2] * -0.5);
        col = col.map((v) => v * shade);
      }
      const k = (j * N + i) * 4;
      img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    this._base = c; this._baseIsl = isl; this._baseSeed = W.def.seed;
    return c;
  }
  /* three fog states per cell: unknown (dark), explored earlier (dimmed), visible right now (clear) */
  fogImage() {
    const E = this.E, P = this.game.player;
    if (!E.fog || !P) return null;
    const S = this.size, cell = S / FOG_N, pr = E.viewRadius();
    const pc = Math.floor((P.pos[0] + S / 2) / cell) + ',' + Math.floor((P.pos[2] + S / 2) / cell);
    const key = (E.fogVer || 0) + '|' + pc + '|' + E.island + '|' + Math.round(pr);
    if (this._fogKey === key && this._fogCv) return this._fogCv;
    if (!this._fogCv) { this._fogCv = document.createElement('canvas'); this._fogCv.width = FOG_N; this._fogCv.height = FOG_N; }
    const fc = this._fogCv.getContext('2d'), img = fc.createImageData(FOG_N, FOG_N);
    for (let j = 0; j < FOG_N; j++) for (let i = 0; i < FOG_N; i++) {
      const k = j * FOG_N + i, x = -S / 2 + (i + 0.5) * cell, z = -S / 2 + (j + 0.5) * cell;
      const a = !E.fog[k] ? 236 : Math.hypot(x - P.pos[0], z - P.pos[2]) <= pr ? 0 : 78;
      img.data[k * 4] = 8; img.data[k * 4 + 1] = 16; img.data[k * 4 + 2] = 26; img.data[k * 4 + 3] = a;
    }
    fc.putImageData(img, 0, 0);
    this._fogKey = key;
    return this._fogCv;
  }
  drawMap() {
    const cv = $('#map-canvas');
    if (!cv) return;
    const ctx = cv.getContext('2d'), E = this.E, v = this.view;
    ctx.save();
    ctx.fillStyle = '#08101a'; ctx.fillRect(0, 0, MAP_PX, MAP_PX);
    ctx.translate(MAP_PX / 2, MAP_PX / 2); ctx.scale(v.z, v.z); ctx.translate(-v.cx, -v.cy);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.baseImage(), 0, 0, MAP_PX, MAP_PX);
    const fog = this.fogImage();
    if (fog) ctx.drawImage(fog, 0, 0, MAP_PX, MAP_PX);
    // region grid (A1 … F6)
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1 / v.z;
    for (let k = 1; k < REGION_N; k++) { const p = (k / REGION_N) * MAP_PX; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, MAP_PX); ctx.moveTo(0, p); ctx.lineTo(MAP_PX, p); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.font = `${11 / v.z}px sans-serif`;
    for (let k = 0; k < REGION_N; k++) { const p = ((k + 0.5) / REGION_N) * MAP_PX; ctx.fillText('ABCDEF'[k], p - 3 / v.z, 12 / v.z); ctx.fillText(String(k + 1), 4 / v.z, p + 4 / v.z); }
    // Part 18: territory zones of this island (borders + owner tags from the server's territory state)
    const TS = this.game.territory && this.game.territory.s, isl = E.island;
    if (TS && typeof Territory !== 'undefined' && Territory.of(isl).length) {
      const c0 = this.toMap(0, 0), k = MAP_PX / this.size;
      ctx.strokeStyle = 'rgba(255,224,138,0.35)'; ctx.lineWidth = 1.5 / v.z; ctx.setLineDash([5 / v.z, 4 / v.z]);
      ctx.beginPath(); ctx.arc(c0[0], c0[1], TERRITORY.coreR * k, 0, Math.PI * 2); ctx.stroke();
      for (const Z of Territory.of(isl)) if (!Z.core) { const a = Z.a0, r = Territory.coastR(this.game.world.def, a); const p0 = this.toMap(Math.cos(a) * Z.r0, Math.sin(a) * Z.r0), p1 = this.toMap(Math.cos(a) * r, Math.sin(a) * r); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.font = `bold ${10 / v.z}px sans-serif`; ctx.textAlign = 'center';
      for (const Z of Territory.of(isl)) {
        const z = TS.zones.find((q) => q.id === Z.id); if (!z) continue;
        const am = (Z.a0 + Z.a1) / 2, r = Z.core ? 0 : Z.r0 + 30, p = this.toMap(Math.cos(am) * r, Math.sin(am) * r);
        ctx.fillStyle = z.owner ? z.owner.color : 'rgba(255,255,255,0.45)';
        ctx.fillText(`${TERRITORY.kinds[Z.kind].icon} ${z.owner ? '[' + z.owner.tag + ']' : Z.name}${z.status === 'contested' ? ' ⚔' : ''}`, p[0], p[1]);
      }
      ctx.textAlign = 'start';
    }
    // Part 22: NPC transport routes (dotted) — the roads NPC drivers follow
    if (this.filters.vehicles && this.game.transport) {
      ctx.strokeStyle = 'rgba(255,190,90,0.7)'; ctx.lineWidth = 2 / v.z; ctx.setLineDash([3 / v.z, 4 / v.z]);
      for (const R of this.game.transport.mapRoutes()) { ctx.beginPath(); R.path.forEach((q, i) => { const m = this.toMap(q[0], q[2]); if (i) ctx.lineTo(m[0], m[1]); else ctx.moveTo(m[0], m[1]); }); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    // GPS line (on another island: to this island's dock)
    const w = E.s.waypoint, P = this.game.player, tgt = this.gpsTarget();
    if (w && tgt && P) {
      const a = this.toMap(P.pos[0], P.pos[2]), b = this.toMap(tgt.pos[0], tgt.pos[2]);
      ctx.strokeStyle = 'rgba(255,210,122,0.9)'; ctx.setLineDash([6 / v.z, 5 / v.z]); ctx.lineWidth = 2 / v.z;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    }
    // current view radius
    if (P) { const a = this.toMap(P.pos[0], P.pos[2]); ctx.strokeStyle = 'rgba(70,211,255,0.35)'; ctx.lineWidth = 1 / v.z; ctx.beginPath(); ctx.arc(a[0], a[1], (E.viewRadius() / this.size) * MAP_PX, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    this.drawn = (this.drawn || 0) + 1;
  }
  /* where the GPS points on this island: the waypoint itself, or the dock when the destination is on another island */
  gpsTarget() {
    const w = this.E.s.waypoint;
    if (!w) return null;
    if (w.island === this.E.island) return w.kind === 'island' ? null : { pos: w.pos, label: w.label };
    const d = this.E.dock;
    return d ? { pos: d.pos, label: `Dock → ${(ISLANDS.find((i) => i.id === w.island) || {}).name}: ${w.label}`, viaDock: true } : null;
  }
  /* every marker shown on the map — only real positions of things discovered, seen or owned */
  collectMarkers() {
    const g = this.game, E = this.E, W = g.world, P = g.player, F = this.filters, out = [];
    const disc = P.discovered, Q = g.quests;
    const TW = g.territory; // Part 18: the capture point of the territory event you are in
    if (TW && TW.inEvent) out.push({ kind: 'loc', pos: TW.ev.point, icon: '⚑', label: 'Capture point', sub: TW.ev.zoneName, cls: 'm-loc' });
    for (const l of W.locations) {
      const lt = LOC_TYPES[l.type] || { icon: '◆', label: '' };
      const f = l.type === 'cave' || l.type === 'cave_deep' ? F.caves : (LOC_TYPES[l.type] || {}).under ? F.underwater !== false : SETTLEMENT_TYPES.includes(l.type) || l.type === 'settlement' ? F.settlements : l.type === 'dock' ? F.locations || F.islands : F.locations;
      if (!f) continue;
      if (disc.includes(l.id)) out.push({ kind: 'loc', pos: l.mapPos || l.pos, icon: lt.icon, label: l.name, sub: lt.label, cls: 'm-loc' + (l.type === 'den' ? ' m-den' : ''), loc: l.id, type: l.type });
      else if (E.isRevealed(l.id) || (g.npcs.revealed || []).includes(l.id)) out.push({ kind: 'loc', pos: l.mapPos || l.pos, icon: '❔', label: 'Unexplored place', sub: 'Revealed by a hint', cls: 'm-unk', loc: l.id, type: l.type });
    }
    if (F.vehicles) {
      const VM = g.vehicles;
      for (const v of VM.list) if ((v.st.found || VM.driving === v || VM.isMine(v)) && !v.st.garage) {
        const T = VM.type(v), S = VM.status(v), mine = VM.isMine(v), cur = VM.driving === v || (VM.riding && VM.riding.v === v);
        const icon = T.kind === 'boat' ? (T.power === 'paddle' ? '🛶' : '⛵') : T.power === 'pedal' ? '🚲' : T.lean ? '🏍' : '🚙';
        out.push({ kind: cur ? 'vehcur' : 'veh', pos: v.pos, icon, label: T.name + (mine ? ' (yours)' : ''), sub: cur ? 'You are in it' : `${S.label}${VM.motor(v) ? ` · fuel ${Math.floor(v.st.fuel)} L` : ''}${v.remoteDriver ? ' · being driven' : ''}`, cls: 'm-veh' + (mine ? ' m-mine' : '') + (cur ? ' m-cur' : '') });
      }
      // Part 22: transport points — garages, fuel drums, NPC vehicles
      for (const s of g.building.structures) if (s.done && s.type === 'garage') out.push({ kind: 'veh', pos: s.pos, icon: '🅿', label: 'Garage', sub: `${VM.storedIn(s).length}/${s.piece.garage} stored`, cls: 'm-veh m-gar' });
      else if (s.done && s.type === 'fuel_drum') out.push({ kind: 'veh', pos: s.pos, icon: '⛽', label: 'Fuel drum', sub: `${Math.floor(s.liters || 0)}/${VEH_RULES.drumCap} L`, cls: 'm-veh' });
      for (const R of g.transport.mapRoutes()) if (disc.includes('camp') || E.npcSet().has(R.npcId)) out.push({ kind: 'veh', pos: R.pos, icon: '🛻', label: `${R.npc}'s ${R.type}`, sub: R.label, cls: 'm-veh m-npcveh' });
    }
    // NPCs at their live positions, once you have seen them (or found their camp)
    if (F.npcs) {
      const seen = E.npcSet(), camp = disc.includes('camp');
      for (const n of g.npcs.list) {
        if (!seen.has(n.def.id) && !camp) continue;
        const qs = Q.forNpc(n.def.id).filter((q) => Q.status(q.id) === 'available' && !q.repeat).length;
        const trader = n.def.trader || (n.stock && n.stock.length);
        out.push({ kind: 'npc', pos: n.pos, icon: n.def.icon || '🧑', label: n.def.name, sub: n.def.role + (trader ? ' · trader' : '') + (qs ? ` · ${qs} quest${qs > 1 ? 's' : ''}` : ''), cls: 'm-npc' + (qs ? ' m-qnpc' : ''), npc: n.def.id });
      }
    }
    if (F.quests) {
      // tracked quest first, then every other active quest with a known place on this island
      const ids = Object.keys(Q.state).filter((id) => Q.state[id].status === 'active' && Q.def(id)).sort((a, b) => (b === Q.tracked) - (a === Q.tracked));
      for (const id of ids) {
        const q = Q.def(id), tracked = id === Q.tracked;
        for (const o of q.obj) {
          const lid = o.type === 'visit' ? o.loc : o.type === 'loc' && o.island === E.island ? o.loc : null;
          const l = lid && W.locations.find((x) => x.id === lid);
          if (l && (disc.includes(l.id) || E.isRevealed(l.id)) && !out.some((m) => m.kind === 'quest' && V3.dist2D(m.pos, l.pos) < 2)) out.push({ kind: 'quest', pos: l.pos, icon: '❗', label: q.name, sub: o.label, cls: 'm-quest' + (tracked ? '' : ' m-dim'), quest: id });
        }
        for (const l of Q.locations(q)) if (l.pos && l.known !== false && !out.some((m) => m.kind === 'quest' && V3.dist2D(m.pos, l.pos) < 2)) out.push({ kind: 'quest', pos: l.pos, icon: q.cat === 'Main Story' ? '📖' : '❗', label: q.name, sub: l.label, cls: 'm-quest' + (tracked ? '' : ' m-dim'), quest: id });
        const npc = g.npcs.get(q.npc);
        if (tracked && npc && (Q.status(q.id) === 'completed' || q.obj.some((o) => o.type === 'deliver'))) out.push({ kind: 'quest', pos: npc.pos, icon: '❗', label: q.name, sub: `Return to ${npc.def.name}`, cls: 'm-quest', quest: id });
      }
      // Part 9: story notes you have already found nearby stay marked; unread ones show once their place is discovered
      for (const n of g.resources.nodes) if (n.type === 'note') { const near = W.locations.find((l) => V3.dist2D(l.pos, n.pos) < 14); const read = g.story.discoveries.has(n.story); if (read || (near && disc.includes(near.id))) out.push({ kind: 'note', pos: n.pos, icon: read ? '📓' : '📖', label: n.name, sub: read ? 'Story note (read)' : 'Unread story note', cls: 'm-quest' }); }
    }
    // resources you have actually seen, grouped; counts follow depletion and regrowth
    if (F.resources) for (const G of E.resourceGroups()) out.push({ kind: 'res', pos: G.pos, icon: G.icon, label: G.name, sub: G.avail ? `${G.avail}/${G.total} available` : `Depleted (0/${G.total}) — regrowing`, cls: 'm-res' + (G.avail ? '' : ' m-dep'), n: G.total });
    if (F.markers) {
      for (const m of E.markers()) { const T = MARKER_TYPES[m.type] || MARKER_TYPES.custom; out.push({ kind: 'mark', pos: m.pos, icon: T.icon, label: m.label, sub: (m.note || T.name + ' marker'), cls: 'm-mark', color: m.color, id: m.id }); }
      for (const m of E.sharedMarkers()) { const T = MARKER_TYPES[m.type] || MARKER_TYPES.custom; out.push({ kind: 'smark', pos: m.pos, icon: T.icon, label: m.label, sub: `Shared by ${m.byName}${m.note ? ' · ' + m.note : ''}`, cls: 'm-mark m-shared', color: T.color, id: m.id, by: m.by }); }
    }
    // bases: your finished structures grouped by distance (primary base is home)
    if (F.bases) {
      const clan = g.mp.inWorld && g.mp.world && g.mp.world.ownerType === 'clan';
      for (const b of E.bases()) {
        out.push({ kind: 'base', pos: b.pos, icon: b.primary ? (clan ? '🛡' : '🏠') : '🏚', label: b.primary ? (clan ? 'Clan base' : g.mp.inWorld ? 'Shared base' : 'Home base') : 'Outpost', sub: `${b.count} structures · ${b.shelters.length} shelter · ${b.storage.length} storage`, cls: 'm-base' + (b.primary ? ' m-home' : ''), base: b.id });
        if (this.view.z >= 2.5) for (const s of b.storage) out.push({ kind: 'store', pos: s.pos, icon: '📦', label: s.piece.name, sub: 'Storage', cls: 'm-small' });
      }
    }
    if (F.players && g.mp.inWorld) for (const r of g.mp.remotes.values()) out.push({ kind: 'player', pos: r.pos, icon: '👤', label: r.name || 'Player', sub: r.gone ? 'Reconnecting' : r.driving ? 'Driving' : 'Online', cls: 'm-player', yaw: r.yaw });
    if (g.expedition) g.expedition.mapMarkers(out, F); // Parts 25/26: treasure, expedition missions, the cave you are in
    const ev = g.events && g.events.active;
    if (F.events && ev && ev.pos && !ev.claimed) out.push({ kind: 'event', pos: ev.pos, icon: EVENT_TYPES[ev.type].icon, label: EVENT_TYPES[ev.type].name, sub: 'World event', cls: 'm-event' });
    const w = E.s.waypoint, t = this.gpsTarget();
    if (w && t) out.push({ kind: 'wp', pos: t.pos, icon: '🚩', label: t.label, sub: 'GPS destination', cls: 'm-wp' });
    return out;
  }
  /* collect data (throttled), then place / cluster against the current view */
  drawMarkers() { this._markers = this.collectMarkers(); this.dirty = false; this.positionMarkers(); }
  positionMarkers() {
    const layer = $('#map-markers');
    if (!layer || !this._markers) return;
    const P = this.game.player, list = this._markers, v = this.view, cl = new Map(), singles = [];
    const k = (layer.clientWidth || MAP_PX) / MAP_PX, cellPx = 26 / k; // marker layer is in CSS pixels; the stage may be scaled down
    list.forEach((m, i) => {
      const [x, y] = this.worldToView(m.pos);
      if (x < -20 || y < -20 || x > MAP_PX + 20 || y > MAP_PX + 20) return; // off screen
      if (MAP_CLUSTER[m.kind] && v.z < 4) {
        const k = Math.floor(x / cellPx) + ',' + Math.floor(y / cellPx);
        let c = cl.get(k); if (!c) { c = { items: [], x: 0, y: 0 }; cl.set(k, c); }
        c.items.push(i); c.x += x; c.y += y;
      } else singles.push([i, x, y]);
    });
    const lbl = (m) => m.kind === 'wp' || m.kind === 'mark' || m.kind === 'smark' || m.kind === 'event' || m.kind === 'base' || (m.kind === 'loc' && v.z >= 1.6) || (m.kind === 'npc' && v.z >= 2.5);
    const one = (i, x, y) => { const m = list[i]; return `<div class="mk2 ${m.cls}${this.sel && this.sel.i === i ? ' m-sel' : ''}" data-mi="${i}" style="left:${x * k}px;top:${y * k}px;${m.color ? `color:${m.color}` : ''}" title="${esc(m.label)} — ${esc(m.sub)}">${m.kind === 'player' ? `<i class="mk-dir" style="transform:rotate(${(-m.yaw * 180) / Math.PI + 180}deg)">▲</i>` : ''}${m.icon}${lbl(m) ? `<small>${esc(m.label)}</small>` : ''}</div>`; };
    let html = '';
    for (const c of cl.values()) {
      if (c.items.length === 1) { const [x, y] = this.worldToView(list[c.items[0]].pos); html += one(c.items[0], x, y); continue; }
      const x = c.x / c.items.length, y = c.y / c.items.length, first = list[c.items[0]];
      html += `<div class="mk2 m-cluster" data-cl="${c.items.join('.')}" data-x="${x}" data-y="${y}" style="left:${x * k}px;top:${y * k}px" title="${c.items.length} markers — click to zoom in">${first.icon}<b>${c.items.length}</b></div>`;
    }
    for (const [i, x, y] of singles) html += one(i, x, y);
    if (P) { const [px, py] = this.worldToView(P.pos); html += `<div class="mk2 m-me" style="left:${px * k}px;top:${py * k}px;transform:translate(-50%,-50%) rotate(${(-P.yaw * 180) / Math.PI + 180}deg)">▲</div>`; }
    if (this.padCursor) html += '<div class="map-cross"></div>';
    layer.innerHTML = html;
    layer.querySelectorAll('[data-mi]').forEach((el) => {
      el.onclick = (e) => { e.stopPropagation(); if (this._dragged) return; this.select(+el.dataset.mi); };
      el.ondblclick = (e) => { e.stopPropagation(); this.navigateTo(list[+el.dataset.mi]); };
    });
    layer.querySelectorAll('[data-cl]').forEach((el) => (el.onclick = (e) => {
      e.stopPropagation(); if (this._dragged) return;
      this.zoomAt(2, +el.dataset.x, +el.dataset.y);
    }));
  }
  /* ---------------- selection, navigation, marker editing ---------------- */
  select(i) {
    const m = this._markers[i];
    if (!m) return;
    this.sel = { i, m };
    this.form = null;
    this.renderSide();
    this.positionMarkers();
  }
  navigateTo(m) {
    if (!m) return;
    if (m.kind === 'wp') { this.E.clearWaypoint(); this.ui.toast('GPS cleared', 'info'); }
    else this.E.setWaypoint(m.pos, m.label, { marker: m.kind === 'mark' ? m.id : undefined, kind: m.kind });
    this.game.stats('gps_routes', 1);
    this.dirty = true; this.renderSide(); this.drawMap(); this.drawMarkers();
  }
  openForm(o) {
    this.form = { type: 'custom', label: '', note: '', ...o };
    this.markMode = false;
    this.tab = 'map';
    this.renderAll();
    const inp = $('#mf-label'); if (inp) inp.focus();
  }
  saveForm() {
    const f = this.form, E = this.E;
    if (!f) return;
    const type = f.type, label = $('#mf-label').value, note = $('#mf-note').value;
    if (f.shared) {
      E.editShared(f.id, 'edit', { type, label, note }).then((r) => { if (r.error) this.ui.toast(r.error, 'warn'); else this.ui.toast('📌 Shared marker updated', 'good'); this.dirty = true; this.renderAll(); });
      this.form = null; return;
    }
    const res = f.id ? E.updateMarker(f.id, { type, label, note }) : E.addMarker(f.pos, label, null, { type, note });
    if (res.error) { this.ui.toast(res.error, 'warn'); return; }
    this.ui.toast(f.id ? '📌 Marker updated' : `${MARKER_TYPES[type].icon} Marker added`, 'good');
    this.form = null; this.sel = null; this.dirty = true;
    this.renderAll();
  }
  deleteMarker(id, shared) {
    if (shared) { this.E.editShared(id, 'del').then((r) => { if (r.error) this.ui.toast(r.error, 'warn'); this.dirty = true; this.renderAll(); }); }
    else { this.E.removeMarker(id); this.ui.toast('Marker removed', 'info'); }
    this.form = null; this.sel = null; this.dirty = true;
    this.renderAll();
  }
  /* ---------------- window ---------------- */
  renderAll() {
    const body = $('#map-body');
    if (!body) return;
    const tabs = `<div class="tabs map-tabs">${MAP_TABS.map(([k, l]) => `<button class="tab ${this.tab === k ? 'active' : ''}" data-mtab="${k}">${l}</button>`).join('')}</div>`;
    if (this.tab === 'map') {
      body.innerHTML = `${tabs}<div class="map-wrap"><div class="map-stage-col"><div class="map-stage ${this.markMode ? 'marking' : ''}" id="map-stage"><canvas id="map-canvas" width="${MAP_PX}" height="${MAP_PX}"></canvas><div id="map-markers"></div>
        <div class="map-zoom"><button data-mz="in" title="Zoom in (+)">＋</button><button data-mz="out" title="Zoom out (−)">－</button><button data-mz="me" title="Center on you (C)">◎</button></div></div>
        <div class="map-help muted small">Wheel / pinch / + − zoom · drag or arrow keys pan · click a marker for details · double-click to navigate${this.markMode ? ' · <b>click the map to place your marker</b>' : ''}</div></div>
        <div class="map-side" id="map-side"></div></div>`;
      this.bindStage();
      this.renderSide();
      this.drawMap();
      this.drawMarkers();
    } else {
      body.innerHTML = `${tabs}<div class="map-page" id="map-page">${this.tab === 'world' ? this.worldHtml() : this.tab === 'markers' ? this.markersHtml() : this.exploreHtml()}</div>`;
      this.bindPage();
    }
    $$('#map-body [data-mtab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.mtab; this.form = null; this.renderAll(); }));
  }
  bindStage() {
    const stage = $('#map-stage'), pts = new Map();
    const toLocal = (e) => { const r = stage.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * MAP_PX, ((e.clientY - r.top) / r.height) * MAP_PX]; };
    let last = null, pinch = null, down = null;
    stage.onpointerdown = (e) => {
      if (e.target.closest('.map-zoom')) return;
      pts.set(e.pointerId, toLocal(e)); down = toLocal(e); this._dragged = false;
      if (pts.size === 1) last = toLocal(e);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    };
    stage.onpointermove = (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = toLocal(e); pts.set(e.pointerId, p);
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d > 4) { this.zoomAt(d / pinch.d, pinch.c[0], pinch.c[1]); pinch.d = d; this._dragged = true; }
      } else if (last) {
        if (Math.hypot(p[0] - down[0], p[1] - down[1]) > 5) this._dragged = true;
        if (this._dragged) this.pan(p[0] - last[0], p[1] - last[1]);
        last = p;
      }
    };
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) last = null; setTimeout(() => (this._dragged = false), 0); };
    stage.onpointerup = up; stage.onpointercancel = up;
    stage.onwheel = (e) => { e.preventDefault(); const p = toLocal(e); this.zoomAt(e.deltaY < 0 ? 1.25 : 0.8, p[0], p[1]); };
    stage.onclick = (e) => {
      if (this._dragged || e.target.closest('.map-zoom')) return;
      const [sx, sy] = toLocal(e), [mx, my] = this.fromView(sx, sy), wp = this.toWorld(mx, my);
      if (this.markMode) { this.openForm({ pos: wp }); return; }
      this.E.setWaypoint(wp, 'Map waypoint'); this.game.stats('gps_routes', 1);
      this.sel = null; this.dirty = true; this.renderSide(); this.drawMap(); this.drawMarkers();
    };
    $$('#map-body [data-mz]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const k = b.dataset.mz; if (k === 'me') this.centerOnPlayer(); else this.zoomAt(k === 'in' ? 1.5 : 1 / 1.5); }));
  }
  /* right-hand panel of the island map: selection / marker editor / GPS / legend & filters */
  renderSide() {
    const side = $('#map-side');
    if (!side) return;
    const g = this.game, E = this.E, isl = g.world.def, C = ISLAND_CONTENT[isl.id], pr = E.progress(), w = E.s.waypoint, P = g.player;
    let top = '';
    if (this.form) {
      const f = this.form;
      top = `<div class="map-card"><div class="sub-title">${f.id ? 'EDIT MARKER' : 'NEW MARKER'}${f.pos ? ` · ${Math.round(f.pos[0])}, ${Math.round(f.pos[2])}` : ''}</div>
        <div class="mk-types">${Object.entries(MARKER_TYPES).map(([k, T]) => `<button class="chip ${f.type === k ? 'sel' : ''}" data-mft="${k}" title="${T.name}">${T.icon}<small>${T.name}</small></button>`).join('')}</div>
        <input id="mf-label" maxlength="24" placeholder="Name" value="${esc(f.label || '')}"><textarea id="mf-note" maxlength="120" rows="2" placeholder="Note (optional)">${esc(f.note || '')}</textarea>
        <div class="row" style="justify-content:flex-end;gap:6px"><button class="btn-sm" id="mf-cancel">CANCEL</button>${f.id ? `<button class="btn-sm danger" id="mf-del">DELETE</button>` : ''}<button class="btn-sm btn-primary" id="mf-save">SAVE</button></div></div>`;
    } else if (this.sel) {
      const m = this.sel.m, d = P ? Math.round(V3.dist2D(m.pos, P.pos)) : 0;
      const mine = m.kind === 'mark', shared = m.kind === 'smark', canShared = shared && (m.by === (g.net.me && g.net.me.id) || (g.mp.world && g.mp.world.myRole === 'owner'));
      top = `<div class="map-card"><div class="row between"><b class="map-sel-t">${m.icon} ${esc(m.label)}</b><button class="btn-sm" id="ms-close">✕</button></div>
        <div class="muted small">${esc(m.sub)}</div><div class="small">📏 ${d < 1000 ? d + ' m' : (d / 1000).toFixed(1) + ' km'} · ${this.cardinal(m.pos)} · ${Math.round(m.pos[0])}, ${Math.round(m.pos[2])} · region ${this.regionOf(m.pos)}</div>
        <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap"><button class="btn-sm btn-primary" id="ms-go">🧭 NAVIGATE</button>
        ${mine ? '<button class="btn-sm" id="ms-edit">✎ EDIT</button><button class="btn-sm danger" id="ms-del">DELETE</button>' : ''}${mine && g.mp.inWorld ? '<button class="btn-sm" id="ms-share">👥 SHARE</button>' : ''}
        ${canShared ? '<button class="btn-sm" id="ms-sedit">✎ EDIT</button><button class="btn-sm danger" id="ms-sdel">DELETE</button>' : ''}
        ${m.kind === 'base' && !/Home|Clan|Shared/.test(m.label) ? '<button class="btn-sm" id="ms-prim">🏠 MAKE PRIMARY</button>' : ''}
        ${!mine && !shared && m.kind !== 'wp' ? '<button class="btn-sm" id="ms-mark">📌 MARK</button>' : ''}</div></div>`;
    }
    const tgt = this.gpsTarget(), wd = tgt && P ? Math.round(V3.dist2D(tgt.pos, P.pos)) : 0;
    const gps = w ? `<div class="li sm"><span>🚩</span><span class="grow">${esc(w.label)}${w.island !== E.island ? ` <span class="muted">(${esc((ISLANDS.find((i) => i.id === w.island) || {}).name)} — sail from the dock)</span>` : ''}${tgt ? ` · ${wd} m ${this.cardinal(tgt.pos)}` : ''}</span><button class="btn-sm" id="map-clear">CLEAR</button></div>` : '<p class="muted small">Click the map or a marker to set a destination.</p>';
    side.innerHTML = `${top}
      <h3 style="margin:0">${esc(isl.name)}</h3><div class="muted small">${esc(C.survival.note)} · difficulty ${'★'.repeat(isl.difficulty || 1)}</div>
      <div class="vbar"><span>Places</span><div class="pbar"><div style="width:${(pr.found / pr.total) * 100}%"></div></div><b>${pr.found}/${pr.total}</b></div>
      <div class="vbar"><span>Map</span><div class="pbar"><div style="width:${pr.fog}%"></div></div><b>${pr.fog}%</b></div>
      <div class="sub-title" style="margin-top:10px">GPS</div>${gps}
      <div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap"><button class="btn-sm ${this.markMode ? 'active-btn' : ''}" id="map-mark">${this.markMode ? 'CLICK THE MAP…' : '📌 ADD MARKER'}</button><button class="btn-sm" id="map-here">📍 MARK MY SPOT</button><button class="btn-sm" id="map-home">🏠 GO HOME</button></div>
      <div class="sub-title" style="margin-top:10px">SHOW</div>
      <div class="map-filters">${MAP_FILTERS.map(([k, l]) => `<label><input type="checkbox" data-mf="${k}" ${this.filters[k] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
      <div class="map-legend muted small">Fog: <i class="fl unk"></i> unknown <i class="fl exp"></i> explored <i class="fl vis"></i> in view</div>`;
    const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
    on('map-clear', () => { E.clearWaypoint(); this.dirty = true; this.renderSide(); this.drawMap(); this.drawMarkers(); });
    on('map-mark', () => { this.markMode = !this.markMode; this.form = null; this.renderAll(); });
    on('map-here', () => this.openForm({ pos: P.pos.slice() }));
    on('map-home', () => { const r = E.navigateHome(); if (r.error) this.ui.toast(r.error, 'warn'); this.dirty = true; this.renderSide(); this.drawMap(); this.drawMarkers(); });
    $$('#map-side [data-mf]').forEach((c) => (c.onchange = () => { this.filters[c.dataset.mf] = c.checked; this.E.s.mapFilters = this.filters; this.sel = null; this.drawMarkers(); }));
    if (this.form) {
      $$('#map-side [data-mft]').forEach((b) => (b.onclick = () => { this.form.label = $('#mf-label').value; this.form.note = $('#mf-note').value; this.form.type = b.dataset.mft; this.renderSide(); }));
      on('mf-cancel', () => { this.form = null; this.renderSide(); });
      on('mf-save', () => this.saveForm());
      on('mf-del', () => this.deleteMarker(this.form.id, this.form.shared));
    }
    if (this.sel) {
      const m = this.sel.m;
      on('ms-close', () => { this.sel = null; this.renderSide(); this.positionMarkers(); });
      on('ms-go', () => this.navigateTo(m));
      on('ms-edit', () => { const x = E.markers().find((k) => k.id === m.id); if (x) this.openForm({ id: x.id, pos: x.pos, type: x.type || 'custom', label: x.label, note: x.note }); });
      on('ms-del', () => this.deleteMarker(m.id));
      on('ms-sedit', () => { const x = E.sharedMarkers().find((k) => k.id === m.id); if (x) this.openForm({ id: x.id, pos: x.pos, type: x.type, label: x.label, note: x.note, shared: true }); });
      on('ms-sdel', () => this.deleteMarker(m.id, true));
      on('ms-share', () => E.shareMarker(m.id).then((r) => this.ui.toast(r.error || '👥 Marker shared with this world', r.error ? 'warn' : 'good')));
      on('ms-prim', () => { const r = E.setPrimaryBase(m.base); this.ui.toast(r.error || '🏠 Primary base set', r.error ? 'warn' : 'good'); this.sel = null; this.dirty = true; this.renderSide(); this.drawMarkers(); });
      on('ms-mark', () => this.openForm({ pos: m.pos.slice(), label: m.label.slice(0, 24), type: { loc: m.type === 'cave' ? 'cave' : 'island', npc: 'npc', res: 'resource', quest: 'quest', base: 'home' }[m.kind] || 'custom' }));
    }
  }
  cardinal(pos) {
    const P = this.game.player; if (!P) return '';
    const dx = pos[0] - P.pos[0], dz = pos[2] - P.pos[2];
    return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
  }
  regionOf(pos) { const [mx, my] = this.toMap(pos[0], pos[2]), i = Math.max(0, Math.min(REGION_N - 1, Math.floor((mx / MAP_PX) * REGION_N))), j = Math.max(0, Math.min(REGION_N - 1, Math.floor((my / MAP_PX) * REGION_N))); return 'ABCDEF'[i] + (j + 1); }
  /* ---------------- world view: islands as they really are (no invented sea chart positions) ---------------- */
  worldHtml() {
    const g = this.game, E = this.E, W = E.worldStats(), cur = E.island, w = E.s.waypoint;
    const cards = ISLAND_ROUTE.map((id) => {
      const d = g.islands.get(id), C = ISLAND_CONTENT[id], here = id === cur, visited = E.s.visited.includes(id), known = E.knowsIsland(id), st = E.s.islandStats[id], t = TRAVEL[id];
      const npcs = NPC_DEFS.filter((n) => (n.island || 'desert') === id), qs = QUESTS.filter((q) => q.obj.some((o) => o.island === id) || (q.loc && q.loc.island === id));
      const img = visited || known ? g.islands.previews[id] : null;
      const status = here ? '📍 You are here' : visited ? '✔ Visited' : known ? '🧭 Charted (route known)' : '🔒 Undiscovered';
      return `<div class="wm-card ${here ? 'here' : ''} ${visited || known ? '' : 'locked'}"><div class="wm-img" data-wimg="${id}">${img ? `<img src="${img}" alt="">` : visited || known ? '<span class="muted small">loading…</span>' : '<span class="big-ico">❔</span>'}</div>
        <div class="wm-info"><div class="row between"><b>${visited || known ? esc(d.name) : 'Unknown island'}</b><small>${'★'.repeat(d.difficulty || 1)}</small></div><div class="small">${status}</div>
        ${visited ? `<div class="vbar"><span>Map</span><div class="pbar"><div style="width:${st ? st.fog : 0}%"></div></div><b>${st ? st.fog : 0}%</b></div>
          <div class="small muted">Places ${st ? st.places : 0}/${st ? st.placesTotal : '?'} · landmarks ${st ? st.landmarks : 0}/${st ? st.landmarksTotal : '?'} · caves ${st ? st.caves : 0}/${st ? st.cavesTotal : '?'} · regions ${st ? st.regions : 0}/${st ? st.regionsTotal : '?'}</div>` : ''}
        ${visited || known ? `<div class="small muted">${esc(d.env || '')}</div><div class="small">Resources: ${esc((d.resources || []).join(', '))}</div><div class="small">NPCs: ${npcs.length ? npcs.map((n) => (visited ? esc(n.name) : '?')).join(', ') : 'none'} · quests ${qs.length}</div>` : '<div class="small muted">Find a sea chart or ask the islanders to learn the route.</div>'}
        ${!here && t ? `<div class="small">Crossing ⛽ ${t.fuel} L · ⏱ ${t.hours} h</div>` : ''}
        ${(() => { const b = g.vehicles.owned().filter((o) => o.st.island === id && VEHICLE_TYPES[o.st.type].travel); return b.length ? `<div class="small good">⛵ Your boat${b.length > 1 ? 's' : ''} here: ${b.map((o) => esc(VEHICLE_TYPES[o.st.type].name)).join(', ')}</div>` : ''; })()}
        <div class="row" style="gap:6px;margin-top:4px">${!here && known ? `<button class="btn-sm ${w && w.island === id && w.kind === 'island' ? 'active-btn' : ''}" data-wnav="${id}">🧭 SET COURSE</button>` : ''}${!here && known ? '<button class="btn-sm" data-wtravel>⛵ TRAVEL…</button>' : ''}</div></div></div>`;
    }).join('');
    return `<div class="wm-sum"><b>World explored ${W.worldPct}%</b> · islands visited ${W.islands}/${W.islandsTotal} · routes known ${W.charted}/${W.islandsTotal}<span class="muted small"> — the islands are separate sea crossings; there is no shared sea chart, so this view lists them by route instead of placing them on an invented map.</span></div><div class="wm-grid">${cards}</div>`;
  }
  /* ---------------- markers & bases list (all islands) ---------------- */
  markersHtml() {
    const g = this.game, E = this.E, bases = E.bases();
    const isl = (id) => (ISLANDS.find((i) => i.id === id) || {}).name || id;
    const groups = Object.entries(E.s.markers).filter(([, l]) => l.length).map(([id, l]) => `<div class="sub-title" style="margin-top:8px">${esc(isl(id))} (${l.length}/${MARKER_LIMIT})</div>${l.map((m) => { const T = MARKER_TYPES[m.type] || MARKER_TYPES.custom; return `<div class="li sm"><span style="color:${esc(m.color)}">${T.icon}</span><span class="grow">${esc(m.label)}${m.note ? `<small class="muted"> — ${esc(m.note)}</small>` : ''}</span><button class="btn-sm" data-mgo="${id}|${m.id}">GPS</button>${id === E.island ? `<button class="btn-sm" data-medit="${m.id}">✎</button>` : ''}<button class="btn-sm danger" data-mdel="${id}|${m.id}">✕</button></div>`; }).join('')}`).join('') || '<p class="muted small">No markers yet. Use 📌 ADD MARKER on the island map.</p>';
    const shared = g.mp.inWorld ? `<div class="sub-title" style="margin-top:12px">SHARED WITH THIS WORLD</div>${(g.mp.world.markers || []).map((m) => `<div class="li sm"><span>${(MARKER_TYPES[m.type] || MARKER_TYPES.custom).icon}</span><span class="grow">${esc(m.label)} <small class="muted">${esc(isl(m.island))} · by ${esc(m.byName)}</small></span><button class="btn-sm" data-sgo="${m.id}">GPS</button></div>`).join('') || '<p class="muted small">No shared markers. Select one of your markers on the map and press SHARE.</p>'}` : '<p class="muted small" style="margin-top:12px">👥 Shared team markers appear here when you play in a multiplayer world.</p>';
    const b = bases.map((x) => `<div class="li sm"><span>${x.primary ? '🏠' : '🏚'}</span><span class="grow">${x.primary ? '<b>Primary base</b>' : 'Base'} · ${x.count} structures · ${x.shelters.length} shelter · ${x.storage.length} storage <small class="muted">(${Math.round(x.pos[0])}, ${Math.round(x.pos[2])})</small></span><button class="btn-sm" data-bgo="${x.id}">GPS</button>${x.primary ? '' : `<button class="btn-sm" data-bprim="${x.id}">MAKE PRIMARY</button>`}</div>`).join('') || '<p class="muted small">No bases on this island yet — build a shelter and it appears here automatically.</p>';
    return `<div class="map-cols"><div><div class="sub-title">BASES ON ${esc(g.world.def.name.toUpperCase())}</div>${b}<div class="row" style="margin-top:6px"><button class="btn-sm btn-primary" id="mm-home">🏠 NAVIGATE HOME</button></div>${shared}</div><div><div class="sub-title">YOUR MARKERS</div>${groups}</div></div>`;
  }
  /* ---------------- exploration statistics (only real discoveries count) ---------------- */
  exploreHtml() {
    const g = this.game, E = this.E, W = E.worldStats(), st = E.s.islandStats[E.island] || {}, s = E.s.stats, reg = E.regions(true);
    const bar = (l, a, b) => `<div class="vbar"><span>${l}</span><div class="pbar"><div style="width:${b ? (a / b) * 100 : 0}%"></div></div><b>${a}/${b}</b></div>`;
    const achs = (typeof ACHIEVEMENTS !== 'undefined' ? ACHIEVEMENTS : []).filter((a) => a.cat === 'Exploration').map((a) => { const A = g.prog.ach, done = A.unlocked(a.id), v = Math.min(a.goal, Math.floor(a.val(A.ctx()) || 0)); return `<div class="li sm ${done ? 'done' : ''}"><span>${a.badge}</span><span class="grow">${esc(a.name)} <small class="muted">${esc(a.desc)}</small></span><b class="small">${done ? '✔' : `${v}/${a.goal}`}</b></div>`; }).join('');
    return `<div class="map-cols"><div>
      <div class="sub-title">WORLD</div>${bar('World', W.worldPct, 100)}${bar('Islands', W.islands, W.islandsTotal)}${bar('Mapped 80%', W.mapped, W.islandsTotal)}
      <div class="small muted">Places ${W.places} · landmarks ${W.landmarks} · caves ${W.caves} · settlements ${W.settlements} · hidden places ${W.hidden} · regions ${W.regions}/${W.regionsSeen} · markers ${W.markers}</div>
      <div class="small muted">Driven ${(s.driven / 1000).toFixed(2)} km · sailed ${(s.sailed / 1000).toFixed(2)} km · trips ${s.trips} · vehicles found ${g.vehicles.list.filter((v) => v.st.found).length}/${g.vehicles.list.length} · blueprints ${E.s.blueprints.length}/${Object.keys(BLUEPRINTS).length}</div>
      <div class="sub-title" style="margin-top:10px">${esc(g.world.def.name.toUpperCase())}</div>
      ${bar('Map', st.fog || 0, 100)}${bar('Places', st.places || 0, st.placesTotal || 0)}${bar('Landmarks', st.landmarks || 0, st.landmarksTotal || 0)}${bar('Caves', st.caves || 0, st.cavesTotal || 0)}${bar('Settlement', st.settlements || 0, st.settlementsTotal || 0)}${bar('Hidden', st.hidden || 0, st.hiddenTotal || 0)}${bar('Regions', st.regions || 0, st.regionsTotal || 0)}
      <div class="map-regions">${reg.map((r) => (r.isLand ? `<span class="${r.explored ? 'ok' : ''}" title="${r.seen}/${r.land} land cells seen">${r.name}</span>` : '<span class="sea">≈</span>')).join('')}</div>
      <div class="small muted">Resources seen ${E.seenSet().size} · NPCs met here ${E.npcSet().size}</div></div>
      <div><div class="sub-title">EXPLORATION ACHIEVEMENTS</div><div class="list">${achs}</div></div></div>`;
  }
  bindPage() {
    const E = this.E, on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
    const refresh = () => { this.dirty = true; this.renderAll(); };
    $$('#map-page [data-wnav]').forEach((b) => (b.onclick = () => { const r = E.navigateIsland(b.dataset.wnav); if (r.error) this.ui.toast(r.error, 'warn'); refresh(); }));
    $$('#map-page [data-wtravel]').forEach((b) => (b.onclick = () => { this.ui.closeWindow(true); if (E.dock && V3.dist2D(E.dock.pos, this.game.player.pos) < 30) this.openTravel(); else { this.E.setWaypoint(E.dock.pos, 'Dock — boat travel', { kind: 'loc' }); this.ui.toast('⛵ Boats leave from the dock — GPS set', 'info'); } }));
    $$('#map-page [data-mgo]').forEach((b) => (b.onclick = () => { const [isl, id] = b.dataset.mgo.split('|'), m = E.markers(isl).find((x) => x.id === id); if (m) E.setWaypoint(m.pos, m.label, { island: isl, marker: m.id, kind: 'mark' }); refresh(); }));
    $$('#map-page [data-mdel]').forEach((b) => (b.onclick = () => { const [isl, id] = b.dataset.mdel.split('|'), L = E.markers(isl), i = L.findIndex((x) => x.id === id); if (i >= 0) L.splice(i, 1); refresh(); }));
    $$('#map-page [data-medit]').forEach((b) => (b.onclick = () => { const x = E.markers().find((k) => k.id === b.dataset.medit); if (x) this.openForm({ id: x.id, pos: x.pos, type: x.type || 'custom', label: x.label, note: x.note }); }));
    $$('#map-page [data-sgo]').forEach((b) => (b.onclick = () => { const m = (this.game.mp.world.markers || []).find((x) => x.id === b.dataset.sgo); if (m) E.setWaypoint(m.pos, m.label, { island: m.island, kind: 'smark' }); refresh(); }));
    $$('#map-page [data-bgo]').forEach((b) => (b.onclick = () => { const x = E.bases().find((k) => k.id === b.dataset.bgo); if (x) E.setWaypoint(x.pos, x.primary ? 'Home base' : 'Base', { kind: 'base' }); refresh(); }));
    $$('#map-page [data-bprim]').forEach((b) => (b.onclick = () => { E.setPrimaryBase(b.dataset.bprim); refresh(); }));
    on('mm-home', () => { const r = E.navigateHome(); if (r.error) this.ui.toast(r.error, 'warn'); refresh(); });
    // lazy island previews: rendered one at a time, only for islands you know
    if (this.tab === 'world') {
      const todo = ISLAND_ROUTE.filter((id) => (E.s.visited.includes(id) || E.knowsIsland(id)) && !this.game.islands.previews[id]);
      const next = () => {
        const id = todo.shift();
        if (!id || this.tab !== 'world' || this.ui.openWindow !== 'panel-map') return;
        const url = this.game.islands.renderPreview(this.game.islands.get(id)), el = document.querySelector(`[data-wimg="${id}"]`);
        if (el && url) el.innerHTML = `<img src="${url}" alt="">`;
        setTimeout(next, 30);
      };
      setTimeout(next, 30);
    }
  }
  /* ---------------- keyboard / controller ---------------- */
  onKey(e) {
    if (this.ui.openWindow !== 'panel-map' || this.tab !== 'map') return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = e.key, step = 60;
    if (k === '+' || k === '=') this.zoomAt(1.4);
    else if (k === '-' || k === '_') this.zoomAt(1 / 1.4);
    else if (k === 'ArrowLeft') this.pan(step, 0);
    else if (k === 'ArrowRight') this.pan(-step, 0);
    else if (k === 'ArrowUp') this.pan(0, step);
    else if (k === 'ArrowDown') this.pan(0, -step);
    else if (k === 'c' || k === 'C') this.centerOnPlayer();
    else return;
    e.preventDefault();
  }
  padInput(dt) {
    const I = this.game.input, A = I && I.pad && I.pad.connected && I.pad.uiAxes;
    if (!A) return;
    const sp = 420 * dt;
    if (Math.abs(A.lx) > 0.2 || Math.abs(A.ly) > 0.2) { this.pan(-A.lx * sp, -A.ly * sp); this.padCursor = true; }
    if (A.zin || A.ry < -0.5) this.zoomAt(1 + 1.6 * dt);
    if (A.zout || A.ry > 0.5) this.zoomAt(1 / (1 + 1.6 * dt));
    if (I.pad.uiEdges.has('ok') && this.padCursor) { const wp = this.toWorld(this.view.cx, this.view.cy); this.E.setWaypoint(wp, 'Map waypoint'); this.dirty = true; this.renderSide(); this.drawMap(); this.drawMarkers(); }
    if (A.y) this.centerOnPlayer();
    if (A.x && this.padCursor) this.openForm({ pos: this.toWorld(this.view.cx, this.view.cy) });
  }
  /* live refresh while open: data every 0.4 s, view changes on the next frame */
  tick(dt = 0.016) {
    if (this.ui.openWindow !== 'panel-map' || this.tab !== 'map') return;
    this.padInput(dt);
    const now = performance.now();
    if (this._t && now - this._t < 400) return;
    this._t = now;
    this.drawMap();
    this.drawMarkers();
  }
  /* ---------------- GPS HUD ---------------- */
  updateGps() {
    const el = $('#gps-hud'), g = this.game, w = this.E.s.waypoint, P = g.player, t = this.gpsTarget();
    if (!el) return;
    if (!w || !P || (!t && w.island === this.E.island)) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    if (!t) { el.innerHTML = `<span class="gps-arrow">⛵</span><b>${esc((ISLANDS.find((i) => i.id === w.island) || {}).name || '')}</b> <small>${esc(w.label)} · find a dock</small>`; return; }
    const dx = t.pos[0] - P.pos[0], dz = t.pos[2] - P.pos[2], d = Math.hypot(dx, dz);
    const bearing = Math.atan2(dx, dz);
    const rel = MathU.angleLerp(0, bearing - g.camera.yaw, 1);
    const card = this.cardinal(t.pos);
    el.innerHTML = `<span class="gps-arrow" style="transform:rotate(${(-rel * 180) / Math.PI}deg)">➤</span><b>${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'}</b> <span>${card}</span> <small>${esc(t.label)}</small>`;
  }
  /* ---------------- discovery card ---------------- */
  discoveryCard(l, lt, lines) {
    const pr = this.E.progress();
    const el = $('#discovery-card');
    el.innerHTML = `<div class="dc-ico">${lt.icon || '📍'}</div><div><div class="dc-top">DISCOVERED${lt.label ? ' · ' + esc(lt.label.toUpperCase()) : ''}</div><div class="dc-name">${esc(l.name)}</div>
      ${lines.length ? `<div class="dc-rew">${lines.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
      <div class="dc-prog">Exploration ${pr.found}/${pr.total} places · map ${pr.fog}%</div></div>`;
    el.classList.remove('hidden');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._dcT);
    this._dcT = setTimeout(() => el.classList.add('hidden'), 6500);
    if (this.ui.openWindow === 'panel-map') { if (this.form) this.dirty = true; else this.renderAll(); } // never wipe a marker form being filled in
  }
  /* ---------------- boat travel ---------------- */
  openTravel() {
    this.ui.openWin('panel-travel');
    this.game.audio.sfx('open');
    this.sel = this.sel && this.sel !== this.E.island ? this.sel : ISLAND_ROUTE.find((id) => id !== this.E.island && this.E.knowsIsland(id)) || ISLAND_ROUTE.find((id) => id !== this.E.island);
    this.renderTravel();
  }
  renderTravel() {
    const g = this.game, E = this.E, cur = E.island;
    const cards = ISLAND_ROUTE.map((id) => {
      const d = g.islands.get(id), C = ISLAND_CONTENT[id], here = id === cur, known = E.knowsIsland(id);
      return `<button class="tv-card ${this.sel === id ? 'sel' : ''} ${here ? 'here' : ''}" data-tv="${id}"><b>${esc(d.name)}</b><small>${here ? '📍 HERE' : known ? (E.s.visited.includes(id) ? '✔ VISITED' : '🧭 CHARTED') : '🔒 ROUTE UNKNOWN'}</small><small>Difficulty ${'★'.repeat(d.difficulty)}</small></button>`;
    }).join('');
    const id = this.sel, d = g.islands.get(id), C = ISLAND_CONTENT[id], info = E.travelInfo(id);
    $('#travel-body').innerHTML = `<div class="tv-cards">${cards}</div>
      <div class="tv-detail"><h3 style="margin:0">${esc(d.name)}</h3><p class="muted">${esc(d.env)}</p>
        <div class="small">Survival: ${esc(C.survival.note)} <span class="muted">(hunger ×${C.survival.hunger}, thirst ×${C.survival.thirst})</span></div>
        <div class="small">Resources: ${esc(d.resources.join(', '))}${C.resource ? ' · ' + esc(ITEMS[ISLAND_RES[C.resource.type].item].name) : ''}</div>
        <div class="small">Crossing: ⛽ ${info.t.fuel} L · ⏱ ${info.t.hours} h at sea · arrive at the island's dock</div>
        <div class="sub-title" style="margin-top:12px">REQUIREMENTS</div>
        ${info.reqs.map((r) => `<div class="req-line ${r.ok ? 'have' : 'miss'}">${r.ok ? '✔' : '✖'} ${esc(r.label)}${!r.ok && r.why ? ` <span>${esc(r.why)}</span>` : ''}</div>`).join('')}
        <div id="tv-progress" class="hidden"><div class="sub-title" style="margin-top:12px">SAILING…</div><div class="pbar big"><div id="tv-bar"></div></div><div class="small muted" id="tv-text"></div></div>
        <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn-ghost" id="tv-cancel">CLOSE</button><button class="btn-primary" id="tv-go" ${info.ok ? '' : 'disabled'}>⛵ SET SAIL</button></div></div>`;
    $$('#travel-body [data-tv]').forEach((b) => (b.onclick = () => { this.sel = b.dataset.tv; this.renderTravel(); }));
    $('#tv-cancel').onclick = () => { if (this.sailing) { this.sailing.cancel = true; return; } this.ui.closeWindow(); };
    $('#tv-go').onclick = () => this.sail(id);
  }
  sail(dest) {
    const info = this.E.travelInfo(dest);
    if (!info.ok) return;
    const g = this.game, dur = 5000, t0 = performance.now(), name = g.islands.get(dest).name;
    this.sailing = { cancel: false };
    $('#tv-progress').classList.remove('hidden');
    $('#tv-go').disabled = true;
    $('#tv-cancel').textContent = 'TURN BACK';
    g.audio.engine(true, 'boat');
    const step = async () => {
      const f = Math.min(1, (performance.now() - t0) / dur);
      if (this.sailing.cancel && f < 0.6) { this.sailing = null; g.audio.engine(false); this.ui.toast('You turned back to the dock', 'info'); this.renderTravel(); return; }
      g.audio.engineSet(0.7, 1, true);
      $('#tv-bar').style.width = f * 100 + '%';
      $('#tv-text').textContent = `Sailing to ${name}… ${Math.round(f * 100)}% · fuel ${Math.round(info.t.fuel * f)}/${info.t.fuel} L`;
      if (f < 1) return requestAnimationFrame(step);
      this.sailing = null;
      g.audio.engine(false);
      this.ui.closeWindow(true);
      const r = await this.E.travel(dest);
      if (r && r.error) this.ui.toast(r.error, 'warn');
    };
    requestAnimationFrame(step);
  }
}

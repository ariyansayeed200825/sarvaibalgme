/* =========================================================
   MiniMapUI (Part 13): small map around the player, drawn from
   the same terrain image and fog of war as the big map (only
   explored land and discovered places are shown). North-up or
   rotating with the camera (settings). Redrawn 5 times a second
   and only while it is visible.
   ========================================================= */
class MiniMapUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game; this.t = 0; this.range = 90;
    const c = document.createElement('div');
    c.id = 'minimap'; c.className = 'minimap';
    c.innerHTML = '<canvas width="150" height="150"></canvas><i class="mm-n">N</i><div class="mm-zoom"><button data-mmz="in" title="Zoom in">＋</button><button data-mmz="out" title="Zoom out">－</button></div>';
    c.title = 'Mini-map (M opens the full map)';
    c.onclick = (e) => { if (!e.target.closest('.mm-zoom')) this.ui.map.open(); };
    c.querySelectorAll('[data-mmz]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); this.zoom(b.dataset.mmz === 'in' ? -1 : 1); }));
    document.getElementById('scr-game').appendChild(c);
    this.el = c; this.cv = c.querySelector('canvas'); this.nEl = c.querySelector('.mm-n');
  }
  /* Part 15: zoom levels follow the setting */
  zoom(dir) {
    const S = this.game.settings, L = ['near', 'normal', 'far'], i = L.indexOf(this.game.save.settings.minimapZoom || 'normal');
    const v = L[Math.max(0, Math.min(2, i + dir))];
    if (S && S.set) S.set('minimapZoom', v); else this.game.save.settings.minimapZoom = v;
    this.t = 0;
  }
  tick(dt) {
    const g = this.game, s = g.save.settings;
    if (g.state !== 'game' || !g.player || !s.minimap || !s.hud) return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.2;
    this.range = { near: 50, normal: 90, far: 150 }[s.minimapZoom] || 90;
    if (g.touch && g.touch.active) { this._t2 = (this._t2 || 0) - 0.2; if (this._t2 <= 0) { this._t2 = 1; g.touch.layoutHud(); } this.draw(); return; } // touch: placed beside the clock panel
    // sit under the clock / GPS panel on the right
    const tr = document.querySelector('.hud-tr'), gps = document.getElementById('gps-hud');
    let top = tr ? tr.getBoundingClientRect().bottom + 8 : 200;
    if (gps && !gps.classList.contains('hidden')) top = Math.max(top, gps.getBoundingClientRect().bottom + 8);
    this.el.style.top = top / (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1) + 'px';
    this.draw();
  }
  /* the fog image of the full map (shared and cached: rebuilt only when exploration or your cell changes) */
  _fog() { return this.ui.map.fogImage(); }
  draw() {
    const g = this.game, s = g.save.settings, P = g.player, W = g.world, M = this.ui.map, E = g.explore;
    const ctx = this.cv.getContext('2d'), R = 75, S = W.terrain.size, base = M.baseImage(), N = base.width;
    const f = (R / this.range) * (S / N); // base-image pixels → canvas pixels
    const bx = ((P.pos[0] + S / 2) / S) * N, by = ((P.pos[2] + S / 2) / S) * N;
    const yaw = g.camera.yaw, fwdAng = Math.atan2(Math.cos(yaw), Math.sin(yaw));
    const rot = s.minimapRotate ? -Math.PI / 2 - fwdAng : 0;
    ctx.clearRect(0, 0, 150, 150);
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#08101a'; ctx.fillRect(0, 0, 150, 150);
    ctx.translate(R, R); ctx.rotate(rot); ctx.scale(f, f); ctx.translate(-bx, -by);
    ctx.drawImage(base, 0, 0);
    const fog = this._fog(); if (fog) { ctx.imageSmoothingEnabled = true; ctx.drawImage(fog, 0, 0, N, N); }
    // only nearby things are drawn (distance culling); nothing undiscovered is revealed
    const toB = (p) => [((p[0] + S / 2) / S) * N, ((p[2] + S / 2) / S) * N], near = (p) => Math.abs(p[0] - P.pos[0]) < this.range * 1.5 && Math.abs(p[2] - P.pos[2]) < this.range * 1.5;
    const dot = (p, col, r = 3.2) => { if (!near(p)) return; const [x, y] = toB(p); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r / f, 0, Math.PI * 2); ctx.fill(); };
    const icon = (p, ch, size = 11) => { if (!near(p)) return; const [x, y] = toB(p); ctx.save(); ctx.translate(x, y); ctx.scale(1 / f, 1 / f); ctx.rotate(-rot); ctx.font = `${size}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ch, 0, 0); ctx.restore(); };
    for (const l of W.locations) if (P.discovered.includes(l.id)) dot(l.pos, l.type === 'cave' ? '#c8b8a0' : l.type === 'npccamp' ? '#ff9a4a' : '#ffd27a');
    const F = M.filters;
    if (F.npcs) { const seen = E.npcSet(), camp = P.discovered.includes('camp'); for (const n of g.npcs.list) if (seen.has(n.def.id) || camp) dot(n.pos, '#9ad0ff', 2.6); }
    if (F.bases) for (const b of E.bases()) icon(b.pos, b.primary ? '🏠' : '🏚', b.primary ? 12 : 10);
    if (F.markers) { for (const m of E.markers()) icon(m.pos, (MARKER_TYPES[m.type] || MARKER_TYPES.custom).icon, 10); for (const m of E.sharedMarkers()) icon(m.pos, (MARKER_TYPES[m.type] || MARKER_TYPES.custom).icon, 10); }
    if (F.quests) { const Q = g.quests, q = Q.tracked && Q.def(Q.tracked); if (q) for (const l of Q.locations(q)) if (l.pos && l.known !== false) icon(l.pos, '❗', 11); }
    const t = M.gpsTarget();
    if (t) { const [x, y] = toB(t.pos); ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2 / f; ctx.beginPath(); ctx.arc(x, y, 5 / f, 0, Math.PI * 2); ctx.stroke(); }
    // teammates with their facing (only players actually in your world)
    if (F.players && g.mp.inWorld) for (const r of g.mp.remotes.values()) {
      if (!near(r.pos)) continue;
      const [x, y] = toB(r.pos);
      ctx.save(); ctx.translate(x, y); ctx.scale(1 / f, 1 / f); ctx.rotate(Math.PI - (r.yaw || 0));
      ctx.fillStyle = r.gone ? '#888' : '#46d3ff'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.5, 4.5); ctx.lineTo(-4.5, 4.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    // GPS target beyond the rim: arrow on the edge
    if (t) {
      const dx = t.pos[0] - P.pos[0], dz = t.pos[2] - P.pos[2], d = Math.hypot(dx, dz);
      if (d > this.range * 0.95) { const a = Math.atan2(dz, dx) + rot; ctx.save(); ctx.translate(R + Math.cos(a) * (R - 8), R + Math.sin(a) * (R - 8)); ctx.rotate(a); ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill(); ctx.restore(); }
    }
    // player arrow (points where the camera looks)
    ctx.save(); ctx.translate(R, R); ctx.rotate(s.minimapRotate ? 0 : fwdAng + Math.PI / 2);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(120,200,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.stroke();
    // north marker on the rim
    const na = -Math.PI / 2 + rot;
    this.nEl.style.transform = `translate(${Math.cos(na) * (R - 9)}px, ${Math.sin(na) * (R - 9)}px)`;
    this.drawn = (this.drawn || 0) + 1;
  }
}

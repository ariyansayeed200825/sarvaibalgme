/* =========================================================
   ThreatUI (Part 6): player warning interface.
   - alert stack: de-duplicated, rate-limited messages from
     real game events (weather, temperature, wildlife, events)
   - danger indicators around the crosshair pointing at
     hostile creatures that noticed you (alert / chase)
   - target status bar for the creature you are fighting
   - conditions chip (weather, air and body temperature)
   - world event tracker, observe progress, damage feedback
   - Wildlife journal (Journal → WILDLIFE tab)
   Owned by UIManager as ui.alerts.
   ========================================================= */
class ThreatUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this.last = {};
    this.items = [];
    this.shakeT = 0;
  }
  /* ---------------- alert stack ---------------- */
  push(key, text, level = 'info', cooldown = 15) {
    const now = performance.now() / 1000;
    if (this.last[key] && now - this.last[key] < cooldown) return false;
    this.last[key] = now;
    const box = $('#alert-stack');
    if (!box) return false;
    // one alert per key on screen at a time
    for (const it of this.items) if (it.key === key) { it.el.remove(); }
    this.items = this.items.filter((it) => it.key !== key && it.el.isConnected);
    const el = document.createElement('div');
    el.className = 'alert-item ' + level;
    el.textContent = text;
    box.prepend(el);
    this.items.unshift({ key, el });
    while (this.items.length > 3) this.items.pop().el.remove();
    setTimeout(() => { el.classList.add('fade'); setTimeout(() => el.remove(), 500); }, level === 'danger' ? 6000 : 4500);
    if (level === 'danger' && (!this._dangerSfx || now - this._dangerSfx > 4)) { this._dangerSfx = now; this.game.audio.sfx('alert'); }
    return true;
  }
  hurt(dmg, src, pos) {
    if (this.game && this.game.platform) this.game.platform.buzz(Math.min(120, 30 + dmg * 4)); // Android haptics
    const v = $('#hurt-vignette');
    if (v) { v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); }
    this.push('hurt_' + src, `🩸 ${src} hit you (−${Math.round(dmg)} health)`, 'danger', 3);
    this.shake(0.25);
  }
  shake(t) { this.shakeT = Math.max(this.shakeT, t); }
  /* ---------------- per-frame HUD ---------------- */
  update(dt) {
    const g = this.game;
    if (g.state !== 'game' || !g.player) return;
    this._dangerT = (this._dangerT || 0) - dt;
    if (this._dangerT <= 0) { this._dangerT = 0.1; this.drawDanger(); }
    this._condT = (this._condT || 0) - dt;
    if (this._condT <= 0) { this._condT = 0.5; this.refreshConditions(); this.drawEvent(); }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const S = g.save.settings; // Part 13: camera shake toggle & intensity (off with reduced camera movement)
      if (S.camShake && !S.reduceCamera) {
        const c = g.camera, a = Math.min(1, this.shakeT) * 0.25 * S.shakeIntensity;
        c.pos = c.pos.map((v) => v + (Math.random() - 0.5) * a);
      }
    }
  }
  drawDanger() {
    const g = this.game, el = $('#danger-ring'), tb = $('#target-bar');
    const list = (g.wildlife.dangerList || []).filter((e) => e.state !== 'dead');
    if (!el) return;
    let html = '';
    const cy = g.camera.yaw, p = g.player;
    let chasing = 0, nearest = null;
    for (const e of list) {
      const dx = e.pos[0] - p.pos[0], dz = e.pos[2] - p.pos[2], d = Math.hypot(dx, dz);
      const rel = Math.atan2(dx, dz) - cy;
      const deg = (-rel * 180) / Math.PI;
      const chase = e.state === 'chase' || e.state === 'attack';
      if (chase) chasing++;
      if (!nearest || d < nearest.d) nearest = { e, d };
      html += `<div class="dg ${chase ? 'chase' : 'warn'}" style="transform:rotate(${deg}deg) translateY(-110px)"><span style="transform:rotate(${-deg}deg)">${e.S.icon}<small>${Math.round(d)}m</small></span></div>`;
    }
    el.innerHTML = html;
    if (chasing) this.push('chase', `⚠ ${list.find((e) => e.state === 'chase').S.name} is chasing you! Fight back (left click), run, or use fire/light`, 'danger', 12);
    else if (list.length) { const e = list[0]; this.push('aware_' + e.sp, `👁 ${e.S.name} has noticed you (${e.state}) — back away slowly`, 'warn', 25); }
    // target status: the hostile creature closest to you
    if (tb) {
      if (nearest && nearest.d < 25) {
        const e = nearest.e;
        tb.classList.remove('hidden');
        tb.innerHTML = `<b>${e.S.icon} ${esc(e.S.name)}</b><span class="st">${esc(e.state.toUpperCase())}</span><div class="pbar"><div style="width:${(e.hp / e.maxHp) * 100}%;background:var(--red)"></div></div><small>${Math.round(e.hp)}/${e.maxHp} · ${e.S.type === 'enemy' ? 'guards its post' : e.S.fearsFire === false ? 'not afraid of fire' : 'afraid of fire & light'}</small>`;
      } else tb.classList.add('hidden');
    }
  }
  refreshConditions() {
    const g = this.game, W = g.weather, el = $('#cond-chip');
    if (!el || !W || !g.player) return;
    el.innerHTML = g.ui.weather.hud(); // Part 16: season, weather, temperatures, wind, warnings
    if (!el.onclick) el.onclick = () => g.ui.weather.open();
  }
  evName(ev) { const D = ev.type === 'disaster' && DISASTERS[ev.data.kind]; return D ? { icon: D.icon, name: D.name } : EVENT_TYPES[ev.type]; } // Part 16
  event(ev) { this.drawEvent(); if (ev) { const N = this.evName(ev); this.push('ev_' + ev.id, `${N.icon} WORLD EVENT — ${N.name}: ${ev.data.text}`, ev.type === 'storm' || (ev.type === 'disaster' && !DISASTERS[ev.data.kind].seasonal) ? 'danger' : 'event', 60); } }
  drawEvent() {
    const g = this.game, el = $('#event-hud');
    if (!el) return;
    const ev = g.events.active;
    if (!ev) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const t = Math.round(g.events.timeLeft(ev)), m = Math.floor(t / 60), s = String(t % 60).padStart(2, '0');
    const dist = ev.pos && !ev.claimed ? ` · ${Math.round(V3.dist2D(ev.pos, g.player.pos))} m` : '';
    const N = this.evName(ev);
    el.innerHTML = `<div class="ob-title">${N.icon} ${esc(N.name)} <small>${m}:${s}${dist}</small></div><div class="ev-text">${esc(ev.data.text || '')}${ev.claimed || ev.success ? ' <b class="good">✔</b>' : ''}</div>`;
  }
  observe(o) {
    const el = $('#observe-hud');
    if (!el) return;
    if (!o) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = `<div class="obs-ring" style="--f:${(o.f || 0) * 360}deg"></div><span>${esc(o.text)}</span>`;
  }
  /* ---------------- Wildlife journal ---------------- */
  renderWildlife(elx) {
    const g = this.game, isl = g.world.def.id, J = g.wildlife.s.journal, W = g.weather, Lv = THREAT_LEVEL[isl];
    const here = Object.keys(SPECIES).filter((sp) => SPECIES[sp].islands[isl] || (SPECIES[sp].rare && RARE_BY_ISLAND[isl] === sp));
    const others = Object.keys(J).filter((sp) => !here.includes(sp));
    const card = (sp) => {
      const S = SPECIES[sp], j = J[sp];
      if (!j) return `<div class="wl-card unknown"><div class="wl-ico">?</div><div><b>Unknown ${S.type === 'prey' ? 'animal' : S.type}</b><small>${S.rare ? 'Rare — only appears during sightings' : 'Not yet seen on this island'}</small></div></div>`;
      const danger = S.type === 'prey' ? (S.defensive ? 'Defensive' : 'Harmless') : S.type === 'predator' ? 'Predator' : 'Enemy';
      return `<div class="wl-card ${j.observed ? '' : 'seen'} ${S.type}"><div class="wl-ico">${S.icon}</div><div><b>${esc(S.name)}</b> <span class="tag ${S.type === 'prey' ? '' : 'warn'}">${danger}</span>${S.rare ? ' <span class="tag good">RARE</span>' : ''}${S.protected ? ' <span class="tag">PROTECTED</span>' : ''}
        <small>${j.observed ? '📓 Observed' : '👁 Seen — hold V to observe'} · active ${S.active === 'any' ? 'day & night' : 'at ' + S.active} · ${esc(S.biomes.join(', '))}${S.dmg ? ` · hits for ~${Math.round(S.dmg * Lv.mul)}` : ''}</small>
        <small class="muted">${j.observed ? esc(S.info + (S.diet ? ' ' + S.diet + '.' : '')) : ''}</small></div></div>`;
    };
    elx.innerHTML = `<div class="wl-top"><div><div class="sub-title">CONDITIONS — ${esc(g.world.def.name.toUpperCase())}</div>
        <div class="small">${esc(Lv.label)} · ${W.def.icon} ${esc(W.def.name)} · air ${Math.round(W.air)}°C · body ${W.body.toFixed(1)}°C · ${W.sheltered ? 'sheltered' : 'exposed'}</div>
        <div class="small muted">Predator strength ×${Lv.mul} · up to ${Lv.predators} predator group(s), more at night</div></div>
        <div class="tag">${g.wildlife.journalCount()} species observed · ${g.wildlife.journalCount(true)} rare</div></div>
      <div class="sub-title" style="margin-top:12px">WILDLIFE OF THIS ISLAND</div><div class="wl-grid">${here.map(card).join('')}</div>
      ${others.length ? `<div class="sub-title" style="margin-top:12px">FROM OTHER ISLANDS</div><div class="wl-grid">${others.map(card).join('')}</div>` : ''}
      <p class="muted small">Hold <kbd>${kbk('observe')}</kbd> and keep an animal in the centre of the screen to observe it. Crouch (<kbd>${kbk('crouch')}</kbd>) to get closer without scaring wildlife. Left click swings your tool. Torches, flashlights and campfires keep most predators away.</p>`;
  }
}

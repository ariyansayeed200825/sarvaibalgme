/* =========================================================
   CombatUI (Part 21): the combat HUD and the Combat window.
   HUD: weapon + switch key, guard / stagger / dodge state,
   the health bar of what you are fighting, floating hit words
   (pooled, at most 8 at once) and the sparring scoreboard.
   Window (F2, pause menu, Social): challenge players in your
   world to a duel, team bout or clan bout, answer challenges,
   forfeit, your record, and the controls for your device.
   ========================================================= */
class CombatUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    const hud = document.createElement('div');
    hud.id = 'combat-hud'; hud.className = 'combat-hud hidden';
    hud.innerHTML = `<div class="cb-target hidden" id="cb-target"><b id="cb-tname"></b><span class="cb-bar"><i id="cb-thp"></i></span></div>
      <div class="cb-match hidden" id="cb-match"></div>
      <div class="cb-self" id="cb-self"></div>`;
    document.getElementById('scr-game').appendChild(hud);
    this.hud = hud;
    this.floats = [];
    for (let i = 0; i < 8; i++) { const f = document.createElement('div'); f.className = 'cb-float hidden'; document.getElementById('scr-game').appendChild(f); this.floats.push({ el: f, t: 0 }); }
    this._t = 0;
  }
  get C() { return this.game.combat; }
  /* ---------------- floating words / numbers ---------------- */
  float(pos, text, kind = 'hit') {
    if ((this.game.save.settings.combatFx || 'full') === 'off' && kind === 'hit') return;
    const f = this.floats.find((x) => x.t <= 0) || this.floats.reduce((a, b) => (a.t < b.t ? a : b));
    f.pos = [pos[0] + (Math.random() - 0.5) * 0.4, pos[1] + 1.9, pos[2] + (Math.random() - 0.5) * 0.4];
    f.t = 1.0; f.el.textContent = text; f.el.className = 'cb-float ' + kind;
  }
  /* ---------------- per frame ---------------- */
  tick(dt) {
    const g = this.game, C = this.C;
    if (g.state !== 'game' || !C) { this.hud.classList.add('hidden'); return; }
    for (const f of this.floats) {
      if (f.t <= 0) continue;
      f.t -= dt;
      const sp = g.renderer.project([f.pos[0], f.pos[1] + (1 - f.t) * 0.7, f.pos[2]]);
      if (!sp || f.t <= 0) { f.el.classList.add('hidden'); if (f.t <= 0) f.t = 0; continue; }
      f.el.classList.remove('hidden');
      f.el.style.transform = `translate(${sp[0]}px, ${sp[1]}px) translate(-50%, -50%)`;
      f.el.style.opacity = Math.min(1, f.t * 2.5);
    }
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.1;
    const eqT = g.inventory.equippedTool, weaponOut = !!(eqT && ['club', 'staff'].includes(ITEMS[eqT.id].toolType));
    if (g.touch) { g.touch.combatVisible(C.engaged || weaponOut); g.touch.swimMode(g.dive && g.dive.swimming && !(g.vehicles && g.vehicles.driving)); }
    const M = C.match, live = M && (M.status === 'countdown' || M.status === 'live' || (M.status === 'over' && Date.now() - (M.endShown || (M.endShown = Date.now())) < 6000));
    const show = C.engaged || live;
    this.hud.classList.toggle('hidden', !show);
    document.body.classList.toggle('in-combat', !!(C.engaged || live));
    if (!show) return;
    // target bar
    const T = C.lastTarget, tEl = $('#cb-target');
    if (T && C.now - T.at < 4 && g.save.settings.targetBars !== false) { tEl.classList.remove('hidden'); $('#cb-tname').textContent = T.name; $('#cb-thp').style.width = T.hp == null ? '100%' : Math.round(T.hp * 100) + '%'; tEl.classList.toggle('unknown', T.hp == null); }
    else tEl.classList.add('hidden');
    // self: weapon, guard / stagger / dodge
    const W = C.weapon(), K = g.save.settings.keys, kn = (a) => (K[a] ? KEY_NAME(K[a]) : '—');
    const dodgeCd = Math.max(0, C.dodgeNext - C.now), chips = [];
    if (C.blocking) chips.push('<span class="cb-chip guard">🛡 Guard</span>');
    if (C.phase === 'stagger') chips.push('<span class="cb-chip bad">💫 Staggered</span>');
    if (C.phase === 'dodge' || C.now < C.iframesUntil) chips.push('<span class="cb-chip good">💨 Dodging</span>');
    if (g.player.stamina < 18) chips.push('<span class="cb-chip bad">😮‍💨 Low stamina</span>');
    const touch = g.touch.active;
    $('#cb-self').innerHTML = `<span class="cb-weapon">${W.cls === 'fists' ? '👊 Fists' : '⚔ ' + esc(W.name)} <small>${touch ? '🔄' : kn('weaponSwap')}</small></span>
      <span class="cb-cd ${dodgeCd > 0 ? 'cool' : ''}">💨 ${dodgeCd > 0 ? dodgeCd.toFixed(1) + 's' : touch ? 'ready' : kn('dodge')}</span>${chips.join('')}`;
    // match scoreboard
    const mEl = $('#cb-match');
    if (live) {
      mEl.classList.remove('hidden');
      const side = (k) => `<div class="cb-side ${k}">${M.clans && M.clans[k] ? `<b>[${esc(M.clans[k].tag)}]</b> ` : ''}${M.sides[k].map((pid) => `<div class="cb-f ${M.out.includes(pid) ? 'out' : ''}"><span>${esc(M.names[pid] || '?')}</span><span class="cb-bar"><i style="width:${Math.round(((M.hp[pid] ?? COMBAT.spar.hp) / COMBAT.spar.hp) * 100)}%"></i></span></div>`).join('')}</div>`;
      const now = Date.now() + (g.net.clockOffset || 0);
      const mid = M.status === 'countdown' ? `<div class="cb-count">${Math.max(1, Math.ceil((M.startAt - now) / 1000))}</div>` : M.status === 'live' ? `<div class="cb-time">${Math.max(0, Math.ceil((M.endsAt - now) / 1000))}s</div>` : `<div class="cb-time">${M.result === 'win' ? '🏆 Win' : M.result === 'draw' ? '🤝 Draw' : 'Defeat'}</div>`;
      mEl.innerHTML = side('A') + `<div class="cb-mid"><small>${M.mode === 'duel' ? 'DUEL' : M.mode === 'team' ? 'TEAM BOUT' : 'CLAN BOUT'}</small>${mid}</div>` + side('B');
    } else mEl.classList.add('hidden');
  }
  /* ---------------- the window ---------------- */
  toggle() { if (this.ui.openWindow === 'panel-combat') this.ui.closeWindow(); else this.open(); }
  open() { this.ui.openWin('panel-combat'); this.render(); this.game.audio.sfx('open'); }
  refresh() { if (this.ui.openWindow === 'panel-combat') this.render(); }
  render() {
    const el = $('#combat-body');
    if (!el) return;
    const g = this.game, C = this.C, M = C.match, me = g.net.me && g.net.me.id, mp = g.mp.inWorld && g.net.online;
    const K = g.save.settings.keys, kn = (a) => (K[a] ? KEY_NAME(K[a]) : '—');
    let html = '';
    if (M && M.status === 'invite') {
      const mine = M.leaderB === me;
      html += `<div class="cb-card"><b>🥊 ${esc(M.names[M.by])} challenges ${mine ? 'you' : esc(M.names[M.leaderB])} to a ${M.mode === 'duel' ? 'duel' : M.mode === 'team' ? 'team bout' : 'clan bout'}</b>
        <div class="muted small">${esc(M.sides.A.map((p) => M.names[p]).join(', '))} vs ${esc(M.sides.B.map((p) => M.names[p]).join(', '))} · ${COMBAT.spar.secs / 60} minutes · match health only, nobody gets hurt</div>
        ${mine ? '<button class="btn-sm good-btn" id="cb-yes">Accept</button> <button class="btn-sm btn-ghost" id="cb-no">Decline</button>' : '<button class="btn-sm btn-ghost" id="cb-cancel">Cancel</button>'}</div>`;
    } else if (M && (M.status === 'countdown' || M.status === 'live')) {
      html += `<div class="cb-card"><b>🥊 Match in progress</b> <button class="btn-sm warn" id="cb-forfeit">Forfeit</button></div>`;
    }
    if (!mp) html += '<p class="muted">Sparring matches (duels, team bouts and clan bouts) are played in shared worlds. Fights against wildlife, island enemies and raiders work everywhere.</p>';
    else {
      const rows = [...g.mp.remotes.values()].filter((r) => !r.gone).map((r) => {
        const d = Math.round(V3.dist2D(r.pos, g.player.pos));
        return `<div class="cb-row"><span class="grow">${r.ct ? `<b>[${esc(r.ct)}]</b> ` : ''}${esc(r.name || '?')} <small class="muted">${d} m</small></span>
          <button class="btn-sm" data-ch="${r.id}" data-mode="duel">Duel</button><button class="btn-sm btn-ghost" data-ch="${r.id}" data-mode="team">Team bout</button><button class="btn-sm btn-ghost" data-ch="${r.id}" data-mode="clan">Clan bout</button></div>`;
      }).join('');
      html += `<div class="sub-title">CHALLENGE A PLAYER</div>${rows || '<p class="muted">Nobody else is in this world right now.</p>'}
        <p class="muted small">Stand within ${COMBAT.spar.startDist} m. Team bouts put your team against theirs; clan bouts put the members of both clans who are here against each other. The server keeps score, so every hit is checked. Rewards: ${COMBAT.spar.xp.win} XP for a win, ${COMBAT.spar.xp.lose} for a loss (${COMBAT.spar.dailyRewarded} rewarded matches a day, ${COMBAT.spar.pairDaily} against the same opponents).</p>`;
    }
    html += `<div class="sub-title">YOUR RECORD</div><p>🏆 ${C.stats.wins} wins · ${C.stats.losses} losses · ${C.stats.draws} draws · 🛡 ${g.progress.get ? g.progress.get('blocks') || 0 : 0} blocks · 💨 ${g.progress.get ? g.progress.get('dodges') || 0 : 0} dodges</p>`;
    html += `<div class="sub-title">CONTROLS</div>${g.touch.active ? `<p class="small">⚔ tap: light attack (3-hit combo) · 💥 heavy attack · 🛡 hold: block · 💨 dodge (with the stick for direction) · 🔄 switch weapon. Move the buttons in Settings → Controls → Button positions; Settings → Combat for the side, effects and assistance.</p>`
      : `<p class="small">Left click: light attack (3-hit combo) · hold left click or ${kn('heavy')}: heavy attack · hold right click or ${kn('block')}: block · ${kn('dodge')} + direction: dodge · ${kn('weaponSwap')}: switch weapon / fists · controller: RT attack (hold = heavy), LT block, B dodge. Keys can be changed in Settings → Controls.</p>`}
      <p class="muted small">Blocking stops ${Math.round(COMBAT.block.reduce * 100)} % of a hit from the front (more with a shield) and costs stamina; an empty guard breaks. Heavy hits and three quick hits stagger. Dodging makes you untouchable for a moment. Everything is fictional and non-graphic.</p>
      <button class="btn-sm btn-ghost" id="cb-settings">⚔ Combat settings</button>`;
    el.innerHTML = html;
    const msg = (p) => p.then(() => this.render()).catch((e) => { this.ui.toast(e.message, 'warn'); this.render(); });
    $$('#combat-body [data-ch]').forEach((b) => (b.onclick = () => msg(C.challenge(b.dataset.ch, b.dataset.mode))));
    const y = $('#cb-yes'); if (y) y.onclick = () => msg(C.answer(true));
    const n = $('#cb-no'); if (n) n.onclick = () => msg(C.answer(false));
    const c = $('#cb-cancel'); if (c) c.onclick = () => msg(C.forfeit());
    const f = $('#cb-forfeit'); if (f) f.onclick = () => msg(C.forfeit());
    $('#cb-settings').onclick = () => { this.ui.closeWindow(true); this.ui.openSettings('combat'); };
  }
}

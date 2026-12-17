/* =========================================================
   DefenseUI (Part 17): the Security window (Z) — base status
   dashboard, guards, raids (AI + player raids in shared worlds)
   and the raid history. Owned by UIManager as ui.defense.
   ========================================================= */
const DEF_TABS = [['base', '🛡 BASE'], ['guards', '👥 GUARDS'], ['raids', '⚔ RAIDS'], ['history', '📜 HISTORY']];
class DefenseUI {
  constructor(ui) { this.ui = ui; this.game = ui.game; this.tab = 'base'; this._t = 0; }
  get D() { return this.game.defense; }
  toggle() { if (this.ui.openWindow === 'panel-defense') this.ui.closeWindow(); else this.open(); }
  open(tab) {
    if (this.game.state !== 'game') return;
    if (tab) this.tab = tab;
    this.ui.openWin('panel-defense');
    this.game.audio.sfx('open');
    if (this.game.mp.inWorld) this.game.mp.raidRefresh();
    this.render();
  }
  refresh() { if (this.ui.openWindow === 'panel-defense') this.render(); }
  tick(dt) { if (this.ui.openWindow !== 'panel-defense' || this.loot) return; this._t -= dt; if (this._t > 0) return; this._t = 1; if (!document.activeElement || !/INPUT|SELECT/.test(document.activeElement.tagName)) this.render(); }
  items(o) { return Object.entries(o || {}).filter(([, v]) => v > 0).map(([k, v]) => `${v}× ${esc((ITEMS[k] || { name: k }).name)}`).join(', ') || '—'; }
  render() {
    const body = $('#defense-body');
    if (!body) return;
    this.loot = null;
    const tabs = `<div class="tabs">${DEF_TABS.map(([k, l]) => `<button class="tab ${this.tab === k ? 'active' : ''}" data-dtab="${k}">${l}</button>`).join('')}</div>`;
    body.innerHTML = tabs + `<div class="def-page">${this[this.tab + 'Html']()}</div>`;
    $$('#defense-body [data-dtab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.dtab; this.render(); }));
    this.bind();
  }
  /* ---------------- base status dashboard */
  baseHtml() {
    const D = this.D, bases = D.bases(), g = this.game;
    if (!bases.length) return '<p class="muted">You have no base yet. Build walls, a door and storage — then add defenses from Build Mode → 🛡 Defense.</p>';
    const R = D.raid, ev = g.events.active;
    const raidBox = R && !R.ended ? `<div class="def-alert">⚔ RAID ${g.weather.hours() < R.arriveH ? `incoming — raiders arrive in ~${Math.max(1, Math.round(((R.arriveH - g.weather.hours()) * g.dayMinutes()) / 24))} min` : 'in progress'} · ${R.raiders.filter((r) => D._alive(r)).length}/${R.raiders.length} raiders · goods taken so far: ${this.items(R.lost)}</div>` : ev && ev.type === 'raid' ? `<div class="def-alert">⚔ ${esc(ev.data.text || 'Raid')}</div>` : '';
    const pv = D.pvp && D.pvp.status !== 'ended' ? `<div class="def-alert">⚔ PLAYER RAID ${esc(D.pvp.status.toUpperCase())}: ${esc(D.pvp.attackerName)} → ${esc(D.pvp.defenderName)}${D.pvp.breached ? ' · defenses breached' : ''}</div>` : '';
    return raidBox + pv + bases.map((b) => {
      const S = D.status(b), bar = (v) => `<div class="pbar"><div style="width:${v}%"></div></div>`;
      return `<div class="def-card"><div class="row between"><b>${b.primary ? '🏠 Home base' : '🏚 Base'} · ${b.count} structures <small class="muted">(${Math.round(b.pos[0])}, ${Math.round(b.pos[2])})</small></b><span class="def-rate r${S.rating >= 70 ? 3 : S.rating >= 45 ? 2 : S.rating >= 20 ? 1 : 0}">${S.label} · ${S.rating}/100</span></div>
        <div class="def-grid">
          <div>🧱 Walls & fences <b>${S.walls}</b>${S.walls ? bar(S.wallHp) : ''}</div><div>🚪 Gates & doors <b>${S.gates}</b>${S.gates ? bar(S.gateHp) : ''}</div>
          <div>🗼 Watchtowers <b>${S.towers}</b></div><div>🔔 Alarm bells <b>${S.alarms}</b></div>
          <div>👁 Detection <b>${S.detect ? S.detect + ' m' : 'none'}</b></div><div>⏱ Extra raid warning <b>${S.warnBonus ? '+' + S.warnBonus + ' h' : '—'}</b></div>
          <div>🛡 Guards <b>${S.guardsReady}/${S.guards}</b> <small class="muted">(posts hold ${S.guardCap})</small></div><div>🔒 Locked storage <b>${S.locked}/${S.storage}</b></div>
          <div>💥 Broken <b class="${S.broken ? 'bad' : ''}">${S.broken}</b></div><div>⚠ Below half <b class="${S.weak ? 'warn' : ''}">${S.weak}</b></div>
        </div>
        ${S.warn.length ? `<ul class="def-warn">${S.warn.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : '<p class="small good">No weaknesses found.</p>'}
        <div class="row" style="gap:6px"><button class="btn-sm" data-drep="${b.id}">🔧 REPAIR ALL DEFENSES</button><button class="btn-sm" data-dgo="${b.id}">🧭 GPS</button></div></div>`;
    }).join('') + `<p class="small muted">Entries detected so far: ${D.s.entries}. Upgrade walls, gates, towers, alarms and guard posts in Build Mode (aim → U). Fit 🔒 Storage Locks from a container's window.</p>`;
  }
  /* ---------------- guards */
  guardsHtml() {
    const D = this.D, posts = D.posts();
    if (!posts.length) return '<p class="muted">Build a 🛡 Guard Post (Build Mode → Defense) to recruit guards.</p>';
    const postOpts = (sel) => posts.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>Post ${p.id} · Lv ${p.level} (${D.guardsAt(p.id).length}/${D.postCap(p)})</option>`).join('');
    const list = D.guards.map((gd) => `<div class="def-guard ${gd.status === 'down' ? 'down' : ''}"><div class="row between"><b>🛡 <input class="def-name" data-gname="${gd.id}" value="${esc(gd.name)}" maxlength="16"></b><small>${gd.status === 'down' ? '💤 recovering' : esc(gd.state || 'idle')} · ${Math.round(gd.hp)}/${gd.maxHp} HP · ${gd.kills || 0} defeated · since day ${gd.since}</small></div>
      <div class="pbar"><div style="width:${(gd.hp / gd.maxHp) * 100}%"></div></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px"><select data-gpost="${gd.id}">${postOpts(gd.post)}</select>
        <button class="btn-sm ${gd.mode === 'post' ? 'active-btn' : ''}" data-gmode="${gd.id}|post">STAY AT POST</button><button class="btn-sm ${gd.mode === 'follow' ? 'active-btn' : ''}" data-gmode="${gd.id}|follow">FOLLOW ME</button>
        <button class="btn-sm" data-gheal="${gd.id}">🩹 TREAT (food)</button><button class="btn-sm danger" data-gdis="${gd.id}">DISMISS</button></div></div>`).join('') || '<p class="muted small">No guards yet.</p>';
    const rec = posts.map((p) => { const err = D.canRecruit(p); return `<div class="li sm"><span>🛡</span><span class="grow">Guard post ${p.id} · Lv ${p.level} · ${D.guardsAt(p.id).length}/${D.postCap(p)} guards${p.hp <= 0 ? ' · BROKEN' : ''}</span><button class="btn-sm btn-primary" data-grec="${p.id}" ${err ? `disabled title="${esc(err)}"` : ''}>RECRUIT (${DEFENSE.guard.cost.coins} ◉)</button></div>`; }).join('');
    return `${rec}<div class="sub-title" style="margin-top:10px">YOUR GUARDS (${D.guards.length})</div>${list}<p class="small muted">Guards engage raiders and dangerous animals inside their base (or near you when following). A knocked-down guard recovers at the post after about a game hour.${this.game.mp.inWorld ? ' In shared worlds the host simulates guards; the roster is kept on the server.' : ''}</p>`;
  }
  /* ---------------- raids */
  raidsHtml() {
    const g = this.game, D = this.D, mp = g.mp, P = D.pvp;
    const T = D.aiTarget();
    const ai = `<div class="def-card"><b>🏴 AI raider attacks</b><p class="small">${T.error ? esc(T.error) + '.' : `Your base with the most supplies (${T.goods} items raiders could take) can be targeted.`} Raiders only come as a world event, with a warning first; they break defenses in their way, take resources, food and supplies (never tools, gear or story items), and retreat when beaten. A defeated raider's loot goes back to your storage.</p></div>`;
    if (!mp.inWorld) return ai + '<div class="def-card"><b>⚔ Player raids</b><p class="small muted">Player raids happen in shared multiplayer worlds whose owners have switched raids on. Join or host a shared world to take part.</p></div>';
    const W = mp.world || {}, owner = W.myRole === 'owner';
    const st = mp.raidInfo || {};
    const cur = P && P.status !== 'ended' ? `<div class="def-alert">⚔ ${esc(P.attackerName)} vs ${esc(P.defenderName)} — ${esc(P.status.toUpperCase())}${P.status === 'warning' ? ` (starts in ${Math.max(0, Math.round((P.startAt - Date.now()) / 1000))} s)` : P.status === 'active' ? ` (${Math.max(0, Math.round((P.endAt - Date.now()) / 1000))} s left)` : ''}${P.breached ? ' · BREACHED' : ''}<br><small>Loot taken: ${this.items(P.lost)}</small>
      ${P.role === 'attacker' && P.status === 'warning' && !P.joined ? '<br><button class="btn-sm btn-primary" id="rd-join">⚔ ENTER THE RAID</button>' : ''}${P.role === 'attacker' && P.status === 'active' ? '<br><button class="btn-sm" id="rd-leave">🏃 RETREAT WITH LOOT</button>' : ''}</div>` : '';
    const opt = `<div class="def-card"><b>⚔ Player raids in this world</b><p class="small">${W.raids ? 'ON — other players can declare raids on this world while a defender is present.' : 'OFF — nobody can raid this world.'} ${st.shieldUntil > Date.now() ? `🛡 Raid shield for ${Math.round((st.shieldUntil - Date.now()) / 60000)} more min.` : ''}</p>
      ${owner ? `<button class="btn-sm" id="rd-toggle">${W.raids ? 'TURN RAIDS OFF' : 'TURN RAIDS ON'}</button><span class="small muted"> Only the ${W.ownerType === 'clan' ? 'clan leader' : 'world owner'} can change this. You can only raid others if your own world allows raids.</span>` : ''}</div>`;
    const targets = (st.targets || []).map((t) => `<div class="li sm"><span>🏴</span><span class="grow">${esc(t.name)} <small class="muted">${esc(t.ownerName)} · ${esc(t.island)} · ${t.defenders} defender${t.defenders === 1 ? '' : 's'} online</small></span><button class="btn-sm danger" data-rdecl="${esc(t.id)}">DECLARE RAID</button></div>`).join('') || `<p class="small muted">${esc(st.targetsNote || 'No eligible targets right now.')}</p>`;
    return ai + cur + opt + `<div class="def-card"><div class="row between"><b>🎯 Eligible targets</b><button class="btn-sm" id="rd-refresh">↻ REFRESH</button></div>${targets}
      <p class="small muted">Rules: both worlds must allow raids · level ${DEFENSE.pvp.minLevel}+ · not your friends or clan · someone who can defend is in that world · no raid shield · ${DEFENSE.pvp.warnSecs} s warning, ${Math.round(DEFENSE.pvp.activeSecs / 60)} min raid · loot only after breaking a wall, gate or door · at most ${DEFENSE.pvp.lootCapItems} items · locks protect a share · ownership, levels and progress are never affected.</p></div>`;
  }
  /* ---------------- history */
  historyHtml() {
    const D = this.D, g = this.game, L = [...(g.mp.inWorld ? (g.mp.raidInfo && g.mp.raidInfo.log) || [] : []), ...D.s.history].sort((a, b) => b.at - a.at);
    if (!L.length) return '<p class="muted">No raids yet.</p>';
    const res = { defended: ['good', '🛡 Defended'], repelled: ['good', '🛡 Repelled'], raided: ['bad', '⚔ Raided'], failed: ['good', '🛡 Attack failed'], success: ['bad', '⚔ Raid succeeded'] };
    return L.map((r) => { const R = res[r.result] || ['', r.result]; return `<div class="def-hist"><div class="row between"><b>${r.kind === 'ai' ? '🏴' : '⚔'} ${esc(r.attacker)} → ${esc(r.defender)}</b><span class="${R[0]}">${R[1]}</span></div>
      <div class="small muted">${new Date(r.at).toLocaleString()} · ${r.day ? `day ${r.day} · ` : ''}${esc(r.island || '')}${r.warning ? ` · warning ${r.warning} h` : ''}</div>
      <div class="small">Lost: ${this.items(r.lost)}</div><div class="small">Protected by locks / rules: ${this.items(r.protected)}</div>${r.recovered && Object.keys(r.recovered).length ? `<div class="small">Recovered: ${this.items(r.recovered)}</div>` : ''}
      <div class="small muted">Defense: ${r.breaches || 0} breach${r.breaches === 1 ? '' : 'es'} · ${r.damaged || 0} pieces damaged · attackers down ${r.attackersDown || 0}${r.attackersEscaped !== undefined ? ` · escaped ${r.attackersEscaped}` : ''} · guards down ${r.guardsDown || 0}${r.defendersDown !== undefined ? ` · defenders down ${r.defendersDown}` : ''}</div></div>`; }).join('');
  }
  /* raider loot window (shared worlds): what this storage can still lose in this raid */
  openLoot(s, data) {
    this.loot = { s, data };
    this.tab = 'raids';
    this.ui.openWin('panel-defense');
    const body = $('#defense-body'), left = data.left || {};
    body.innerHTML = `<h3>⚔ Loot: ${esc(s.piece.name)}</h3><p class="small muted">You can still carry ${data.cap} items from this raid. Locks keep part of each stack safe; tools, gear and story items cannot be taken.</p>
      ${Object.keys(left).length ? Object.entries(left).map(([id, q]) => `<div class="li sm"><span>${esc((ITEMS[id] || {}).name || id)}</span><span class="grow muted">${q} available</span><button class="btn-sm" data-lt="${id}|1">TAKE 1</button><button class="btn-sm btn-primary" data-lt="${id}|${Math.min(q, data.cap)}">TAKE ${Math.min(q, data.cap)}</button></div>`).join('') : '<p class="muted">Nothing here can be taken.</p>'}
      <p class="small">Protected: ${this.items(data.kept)}</p>`;
    $$('#defense-body [data-lt]').forEach((b) => (b.onclick = async () => { const [id, q] = b.dataset.lt.split('|'); const r = await this.game.mp.raidLootTake(s, id, +q); if (r) this.openLoot(s, { ...data, left: r.left, cap: r.cap }); }));
  }
  bind() {
    const D = this.D, g = this.game, on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
    const find = (id) => D.guards.find((x) => x.id === id);
    $$('#defense-body [data-drep]').forEach((b) => (b.onclick = () => { const base = D.bases().find((x) => x.id === b.dataset.drep); const r = D.repairAll(base); g.ui.toast(`🔧 Repaired ${r.repaired} piece${r.repaired === 1 ? '' : 's'}${r.skipped ? ` · ${r.skipped} need more materials` : ''}`, r.repaired ? 'good' : 'warn'); this.render(); }));
    $$('#defense-body [data-dgo]').forEach((b) => (b.onclick = () => { const base = D.bases().find((x) => x.id === b.dataset.dgo); if (base) g.explore.setWaypoint(base.pos, 'Base'); }));
    $$('#defense-body [data-grec]').forEach((b) => (b.onclick = async () => { await D.recruit(g.building.byId.get(b.dataset.grec)); this.render(); }));
    $$('#defense-body [data-gmode]').forEach((b) => (b.onclick = () => { const [id, m] = b.dataset.gmode.split('|'); const gd = find(id); if (gd) D.setMode(gd, m); this.render(); }));
    $$('#defense-body [data-gheal]').forEach((b) => (b.onclick = () => { const gd = find(b.dataset.gheal); if (gd) D.heal(gd); this.render(); }));
    $$('#defense-body [data-gdis]').forEach((b) => (b.onclick = async () => { const gd = find(b.dataset.gdis); if (gd) await D.dismiss(gd); this.render(); }));
    $$('#defense-body [data-gpost]').forEach((s) => (s.onchange = () => { const gd = find(s.dataset.gpost); if (gd) D.assign(gd, s.value); this.render(); }));
    $$('#defense-body [data-gname]').forEach((i) => (i.onchange = () => { const gd = find(i.dataset.gname); if (gd) D.rename(gd, i.value); }));
    on('rd-toggle', async () => { try { await g.mp.req('raid_settings', { enabled: !g.mp.world.raids }); } catch (e) { g.ui.toast(e.message, 'warn'); } await g.mp.raidRefresh(); this.render(); });
    on('rd-refresh', async () => { await g.mp.raidRefresh(true); this.render(); });
    $$('#defense-body [data-rdecl]').forEach((b) => (b.onclick = async () => { try { await g.mp.raidDeclare(b.dataset.rdecl); } catch (e) { g.ui.toast(e.message, 'warn'); } this.render(); }));
    on('rd-join', () => g.mp.raidJoin());
    on('rd-leave', () => g.mp.raidLeave());
  }
}

/* =========================================================
   ExpeditionUI (Parts 25 + 26): the expedition journal
   (key , — comma; pause menu → EXPEDITIONS; journal button).
   Tabs: missions (offers with rewards shown before you accept,
   active missions with progress, claim / abandon, shared
   missions in multiplayer), treasure (marked sites + history),
   discoveries (new places, underwater sites, caves, marine
   life), clan expedition (multiplayer) and exploration gear.
   Mouse, keyboard and touch.
   ========================================================= */
const XUI_TABS = [['missions', '🧭 MISSIONS'], ['treasure', '💰 TREASURE'], ['found', '🌊 DISCOVERIES'], ['clan', '🛡 CLAN EXPEDITION'], ['gear', '🤿 GEAR']];
class ExpeditionUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game; this.tab = 'missions'; this.busy = false;
    const n = this.game.net;
    if (n && n.on) n.on('xm_upd', (d) => { this.game.expedition.onServerXm(d); if (this.isOpen) this.render(); });
  }
  get X() { return this.game.expedition; }
  get isOpen() { return this.ui.openWindow === 'panel-expedition'; }
  toggle() { if (this.isOpen) this.ui.closeWindow(); else this.open(); }
  open(tab) {
    if (this.game.state !== 'game') return;
    if (tab) this.tab = tab;
    this.ui.openWin('panel-expedition');
    this.game.audio.sfx('open');
    this.render();
    if (this.tab === 'missions' && this.game.mp.inWorld) this.X.sharedList().then(() => this.isOpen && this.render());
    if (this.tab === 'clan') this.loadClan();
  }
  async act(fn, ok) {
    if (this.busy) return;
    this.busy = true;
    try { const r = await fn(); if (r && r.error) this.ui.toast(r.error, 'warn'); else if (ok) this.ui.toast(typeof ok === 'function' ? ok(r) : ok, 'good'); } finally { this.busy = false; }
    if (this.isOpen) this.render();
  }
  rw(r) { return `<span class="xm-rw">⭐ ${r.xp} XP · ◉ ${r.coins}</span>`; }
  render() {
    const b = $('#expedition-body');
    if (!b) return;
    const tabs = `<div class="tabs xm-tabs">${XUI_TABS.map(([k, l]) => `<button class="tab ${this.tab === k ? 'active' : ''}" data-xtab="${k}">${l}</button>`).join('')}</div>`;
    b.innerHTML = tabs + `<div class="xm-page">${this[this.tab + 'Html']()}</div>`;
    $$('#expedition-body [data-xtab]').forEach((x) => (x.onclick = () => { this.tab = x.dataset.xtab; this.render(); if (this.tab === 'clan') this.loadClan(); if (this.tab === 'missions' && this.game.mp.inWorld) this.X.sharedList().then(() => this.isOpen && this.render()); }));
    this.bind(b);
  }
  missionsHtml() {
    const X = this.X, x = X.s.xm, offers = X.offers(), mp = this.game.mp.inWorld;
    const act = x.active.map((m) => {
      const pr = X.progress(m), pct = Math.round((pr / m.goal) * 100), done = pr >= m.goal || m.srvDone;
      return `<div class="xm-card ${done ? 'done' : ''}"><div class="row"><b class="grow">${m.icon} ${esc(m.name)}${m.shared ? ' <span class="tag">👥 shared</span>' : ''}${m.bonus ? ' <span class="tag">✨ special</span>' : ''}</b>${this.rw(m.reward)}</div>
        <div class="small">${esc(m.desc)}</div><div class="bar"><i style="width:${pct}%"></i></div><div class="row small"><span class="grow">${Math.min(pr, m.goal)}/${m.goal}${m.mp ? ' · checked by the server' : ''}</span>
        ${done ? `<button class="btn-sm btn-primary" data-xclaim="${esc(m.id)}">CLAIM</button>` : ''}<button class="btn-sm" data-xab="${esc(m.id)}">ABANDON</button></div></div>`;
    }).join('') || '<p class="muted small">No active expeditions. Pick one below.</p>';
    const off = offers.map((m, i) => `<div class="xm-card offer"><div class="row"><b class="grow">${m.icon} ${esc(m.name)}${m.bonus ? ' <span class="tag">✨ special</span>' : ''}</b>${this.rw(m.reward)}</div><div class="small">${esc(m.desc)}</div>
        <div class="row"><span class="grow small muted">Reward shown before you accept · expires ${XM.expireHours} h after accepting</span>${mp ? `<button class="btn-sm" data-xacc="${i}" data-share="1">ACCEPT & SHARE</button>` : ''}<button class="btn-sm btn-primary" data-xacc="${i}">ACCEPT</button></div></div>`).join('') || '<p class="muted small">No new expeditions right now — explore, and new ones appear each day.</p>';
    const sh = mp ? (X.s.shared || []).filter((s) => !x.active.some((a) => (a.srvId || a.id) === s.id)).map((s) => `<div class="xm-card"><div class="row"><b class="grow">${XM_TEMPLATES[s.tpl].icon} ${esc(XM_TEMPLATES[s.tpl].name)} <span class="tag">by ${esc(s.byName)}</span></b>${this.rw(s.reward)}</div><div class="small">${esc(XMission.describe(s))} · ${s.progress}/${s.goal} · ${s.participants} joined</div><div class="row"><span class="grow"></span><button class="btn-sm btn-primary" data-xjoin="${esc(s.id)}">JOIN</button></div></div>`).join('') : '';
    const hist = x.history.slice(0, 8).map((h) => `<div class="li sm"><span class="grow">${h.icon || '🧭'} ${esc(h.name || '')}</span><small class="muted">${h.status}</small></div>`).join('');
    return `<div class="sub-title" style="margin-top:0">ACTIVE (${x.active.length}/${XM.active})</div>${act}
      <div class="sub-title">AVAILABLE EXPEDITIONS</div>${off}${mp ? `<div class="sub-title">SHARED BY OTHER PLAYERS</div>${sh || '<p class="muted small">No shared expeditions in this world.</p>'}` : ''}
      ${hist ? `<div class="sub-title">HISTORY</div><div class="list">${hist}</div>` : ''}`;
  }
  treasureHtml() {
    const X = this.X, T = X.s.treasure, isl = X.island;
    const marked = X.digs.filter((d) => X.revealed().includes(d.id) && !X.dug().includes(d.id));
    const left = X.digs.filter((d) => !X.revealed().includes(d.id) && !X.dug().includes(d.id)).length;
    return `<div class="tw-card"><b>${this.game.world.def.name}</b> — ${X.dug().length}/${X.digs.length} treasures dug up · ${marked.length} marked · ${left} still unknown<p class="small muted">Read carved clue stones (settlements, ruins, deep caves) or use a <b>Treasure Map</b> to mark a treasure. Dig there with a <b>Shovel</b> (hold E). Each treasure pays out once.</p>
      <div class="row">${marked.map((d) => `<button class="btn-sm" data-xgps="${esc(d.id)}">🧭 ${esc(d.name)}${d.sea ? ' (underwater)' : ''}</button>`).join('')}<button class="btn-sm" data-xmap="1" ${this.game.inventory.count('treasure_map') ? '' : 'disabled'}>🗺 USE TREASURE MAP (${this.game.inventory.count('treasure_map')})</button></div></div>
      <div class="sub-title">TREASURE HISTORY</div><div class="list scroll-list">${T.history.map((h) => `<div class="li sm"><small class="muted">Day ${h.day}</small><span class="grow">${h.kind === 'dug' ? '💰 Dug up' : '✖ Marked'} ${esc(h.name)} · ${esc((ISLANDS.find((i) => i.id === h.island) || {}).name || h.island)}${h.how ? ` (${esc(h.how)})` : ''}${h.items && h.items.length ? ` — ${esc(h.items.join(', '))}` : ''}</span></div>`).join('') || '<div class="li muted">Nothing yet.</div>'}</div>`;
  }
  foundHtml() {
    const g = this.game, X = this.X, disc = g.player.discovered, D = g.dive;
    const rows = X.sites.map((l) => `<div class="li sm"><span>${(LOC_TYPES[l.type] || {}).icon || '◆'}</span><span class="grow">${disc.includes(l.id) ? `<b>${esc(l.name)}</b>` : l.hidden ? '???' : `<span class="muted">${esc((LOC_TYPES[l.type] || {}).label || l.type)}</span>`}</span><small class="${disc.includes(l.id) ? 'good' : 'muted'}">${disc.includes(l.id) ? 'found' : l.under ? 'underwater' : l.type === 'cave_deep' ? 'inside a cave' : 'not found'}</small></div>`).join('');
    const marine = (MARINE_ISLAND[X.island] || []).map((k) => `<span class="mk-chip ${D.seen[k] ? '' : 'down'}">${MARINE[k].icon} ${D.seen[k] ? MARINE[k].name : '???'}</span>`).join('');
    const under = X.sites.filter((l) => l.under), uf = under.filter((l) => disc.includes(l.id)).length;
    return `<div class="tags"><span class="tag">🌊 Underwater ${uf}/${under.length}</span><span class="tag">🕳 Caves entered ${X.list(X.s.caves).length}/${X.caves.length}</span><span class="tag">⬇ Deepest dive ${(D.deepest || 0).toFixed(1)} m</span><span class="tag">⏱ Underwater ${Math.round((g.save.profile.stats.underwater_sec || 0) / 60)} min</span></div>
      <div class="sub-title">PLACES ON ${esc(g.world.def.name.toUpperCase())}</div><div class="list">${rows}</div>
      <div class="sub-title">MARINE LIFE</div><div class="mk-chips">${marine}</div><p class="small muted">Sea animals are recorded when you see them up close underwater (dolphins also from the shore or a boat).</p>`;
  }
  clanHtml() {
    const g = this.game, c = g.net && g.net.clan, C = this.clan;
    if (!g.mp.inWorld || !g.net.online) return '<p class="muted">Clan expeditions run on the multiplayer server: join a shared world with your clan.</p>';
    if (!c) return '<p class="muted">Join a clan (Social → Clan) to take part in clan expeditions.</p>';
    if (!C) return '<p class="muted"><span class="spinner"></span> Loading…</p>';
    const ev = C.event, role = C.role;
    if (!ev) return `<div class="tw-card"><b>No clan expedition running.</b><p class="small">Clan members discover ${CLAN_XEVENT.goal} places together (any shared world) within ${CLAN_XEVENT.minutes} minutes. Success gives the clan ${CLAN_XEVENT.clanXp} XP and every contributor ⭐ ${CLAN_XEVENT.reward.xp} XP · ◉ ${CLAN_XEVENT.reward.coins} (claimed once).</p>
      ${role === 'leader' || role === 'officer' ? `<button class="btn-primary" data-xcstart="1" ${C.cooldown ? 'disabled' : ''}>START CLAN EXPEDITION</button>${C.cooldown ? `<p class="small muted">Next one in ${Math.ceil(C.cooldown / 60000)} min</p>` : ''}` : '<p class="small muted">An officer or the leader starts it.</p>'}</div>`;
    const left = Math.max(0, Math.ceil((ev.end - Date.now() - (g.net.clockOffset || 0)) / 60000));
    return `<div class="tw-card"><b>🛡 Clan expedition — ${ev.progress}/${ev.goal} places</b><div class="bar"><i style="width:${Math.round((ev.progress / ev.goal) * 100)}%"></i></div><p class="small">${ev.done ? '✅ Completed!' : `${left} min left`} · contributors: ${Object.values(ev.names || {}).map(esc).join(', ') || 'none yet'}</p>
      ${ev.done && ev.mine && !ev.claimed ? '<button class="btn-primary" data-xcclaim="1">CLAIM YOUR REWARD</button>' : ev.claimed ? '<p class="small good">Reward claimed.</p>' : ''}</div>`;
  }
  async loadClan() { const g = this.game; if (!g.mp.inWorld || !g.net.online || !g.net.clan) return; try { this.clan = await g.net.request('clan_xevent', { op: 'status' }); } catch (e) { this.clan = null; } if (this.isOpen && this.tab === 'clan') this.render(); }
  gearHtml() {
    const inv = this.game.inventory, ids = ['diving_mask', 'swim_fins', 'wetsuit', 'oxygen_tank', 'dive_light', 'shovel', 'spyglass', 'dry_bag', 'treasure_map'];
    const has = (id) => inv.count(id) > 0 || Object.values(inv.gear).some((s) => s && s.id === id) || (inv.back && inv.back.id === id);
    return `<div class="list">${ids.map((id) => { const it = ITEMS[id], rc = RECIPES.find((r) => r.out === id); return `<div class="li"><img class="ico-sm" src="${this.ui.icon(id)}" alt=""><span class="grow"><b>${esc(it.name)}</b><small>${esc(it.desc)}</small></span><small class="${has(id) ? 'good' : 'muted'}">${has(id) ? 'owned' : rc ? 'craft: ' + Object.entries(rc.cost).map(([k, v]) => `${v} ${ITEMS[k].name}`).join(', ') + (rc.station ? ' @ ' + rc.station : '') : 'found in treasure & chests'}</small></div>`; }).join('')}</div>
      <p class="small muted">Swim: walk into deep water. Space swims up, C (or Ctrl) dives. Watch the air bar. Caves: walk up to a cave arch and press E.</p>`;
  }
  bind(b) {
    const X = this.X;
    $$('[data-xacc]', b).forEach((e) => (e.onclick = () => { const m = X.offers()[+e.dataset.xacc]; if (m) this.act(() => X.accept(m, { shared: !!e.dataset.share }), (r) => `Accepted: ${r.m.name}`); }));
    $$('[data-xclaim]', b).forEach((e) => (e.onclick = () => this.act(() => X.claim(e.dataset.xclaim), (r) => `Reward: ${r.lines.join(', ')}`)));
    $$('[data-xab]', b).forEach((e) => (e.onclick = () => this.act(() => X.abandon(e.dataset.xab), 'Expedition abandoned')));
    $$('[data-xjoin]', b).forEach((e) => (e.onclick = () => { const s = (X.s.shared || []).find((q) => q.id === e.dataset.xjoin); if (s) this.act(() => X.joinShared(s), 'Joined the shared expedition'); }));
    $$('[data-xgps]', b).forEach((e) => (e.onclick = () => { const d = X.digs.find((q) => q.id === e.dataset.xgps); if (d) this.game.explore.setWaypoint(d.pos, d.name); }));
    $$('[data-xmap]', b).forEach((e) => (e.onclick = () => { const i = this.game.inventory.bag.slots.findIndex((s) => s && s.id === 'treasure_map'); if (i >= 0) { const r = X.useItem('treasure_map', i); this.ui.toast(r, 'info'); this.render(); } }));
    $$('[data-xcstart]', b).forEach((e) => (e.onclick = () => this.act(() => this.game.net.request('clan_xevent', { op: 'start' }).then(() => this.loadClan()).catch((er) => ({ error: er.message })), 'Clan expedition started!')));
    $$('[data-xcclaim]', b).forEach((e) => (e.onclick = () => this.act(async () => { try { const r = await this.game.net.request('clan_xevent', { op: 'claim', tx: 'cx' + Date.now().toString(36) }); const res = this.game.story.rewards.grant('clanx:' + r.key, r.reward, { reason: 'mission' }); if (!res.error && this.game.cine) this.game.cine.play('clan', { title: 'Clan expedition', lines: res.lines.slice(0, 3), key: 'clanx:' + r.key }); await this.loadClan(); return res.error ? res : { lines: res.lines }; } catch (er) { return { error: er.message }; } }, (r) => `Clan expedition reward: ${r.lines.join(', ')}`)));
  }
  tick() { if (this.isOpen && this.tab === 'missions' && Math.random() < 0.02) this.render(); }
}

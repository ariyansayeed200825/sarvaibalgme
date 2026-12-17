/* =========================================================
   TerritoryUI (Part 18): the Clan Territory & Wars window (Y,
   lobby → TERRITORY, pause menu, clan panel) and the in-event
   HUD. Shows only what the server sent (tw_state); every button
   is a request the server checks. Owned by UIManager as
   ui.territory. Works with mouse and touch (PC + Android).
   ========================================================= */
const TW_TABS = [['map', '🗺 MAP'], ['clan', '🛡 MY CLAN'], ['wars', '⚔ WARS'], ['events', '⚑ EVENTS'], ['history', '📜 HISTORY']];
const TW_STATUS = { owned: ['Your clan', '#3ad17a'], enemy: ['Enemy clan', '#e0564a'], neutral: ['Neutral', '#8a96a3'], contested: ['Contested', '#ff9a2a'] };
const TW_TYPE = { claim: ['⚑', 'Territory mission'], war: ['⚔', 'Clan war'], defend: ['🏴', 'AI raid defense'] };
class TerritoryUI {
  constructor(ui) { this.ui = ui; this.game = ui.game; this.tab = 'map'; this.island = null; this.sel = null; this._out = {}; this._hudT = 0; this.busy = false; setInterval(() => this.tick(1), 1000); }
  get T() { return this.game.territory; }
  get S() { return this.T.s; }
  get isOpen() { return this.ui.openWindow === 'panel-territory'; }
  toggle() { if (this.isOpen) this.ui.closeWindow(); else this.open(); }
  open(tab) {
    if (tab) this.tab = tab;
    if (!this.island) { const g = this.game, cur = g.state === 'game' && g.world && g.world.def && g.world.def.id; this.island = ISLANDS.some((i) => i.id === cur) ? cur : 'desert'; }
    this.ui.openWin('panel-territory');
    this.game.audio.sfx('open');
    this.render();
    this.T.fetch();
  }
  refresh() { if (this.isOpen && !this._typing()) this.render(); }
  _typing() { const a = document.activeElement; return a && a.closest && a.closest('#panel-territory') && /INPUT|SELECT/.test(a.tagName); }
  tick(dt) { if (!this.isOpen) return; this._t = (this._t || 0) - dt; if (this._t > 0) return; this._t = 1; $$('#territory-body [data-left]').forEach((e) => (e.textContent = this.left(+e.dataset.left))); }
  /* server time → "12 min" (the server clock is used for every timer) */
  now() { return Date.now() + ((this.S && this.S._off) || 0); }
  left(ts) { const s = Math.max(0, Math.round((ts - this.now()) / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60}s` : `${s}s`; }
  items(o, have) { return Object.entries(o || {}).map(([id, n]) => { const h = have ? have[id] || 0 : null; return `<span class="tw-item ${have && h < n ? 'bad' : ''}"><img src="${this.ui.icon(id)}" alt="">${n}× ${esc((ITEMS[id] || { name: id }).name)}${have ? ` <small>(${h})</small>` : ''}</span>`; }).join(' ') || '—'; }
  clanStore() { const c = this.game.net.clan, out = {}; if (c && c.storage) for (const s of c.storage) if (s) out[s[0]] = (out[s[0]] || 0) + s[1]; return out; }
  tag(o) { return o ? `<span class="clan-tag" style="border-color:${esc(o.color || '#888')}">${esc(o.tag || '')}</span> ${esc(o.name)}` : '<span class="muted">nobody</span>'; }
  render() {
    const body = $('#territory-body');
    if (!body) return;
    const net = this.game.net, S = this.S;
    if (S && !S._off) S._off = S.t - Date.now();
    const tabs = `<div class="tabs">${TW_TABS.map(([k, l]) => `<button class="tab ${this.tab === k ? 'active' : ''}" data-ttab="${k}">${l}${k === 'wars' && S && S.wars.some((w) => w.status === 'invited' && S.clan && w.defender === S.clan.id) ? ' <i class="badge">!</i>' : ''}</button>`).join('')}</div>`;
    let page;
    if (!net.online) page = '<div class="tw-card"><b>Clan territory lives on the multiplayer server.</b><p class="small muted">Connect from the lobby (MULTIPLAYER) — territory ownership, events and wars are stored and checked by the server, so they are not available offline.</p></div>';
    else if (!S) page = '<p class="muted"><span class="spinner"></span> Loading territory…</p>';
    else page = this[this.tab + 'Html']();
    const inEv = this.T.inEvent ? `<div class="tw-alert">⚑ You are in a territory event (${esc(this.T.ev.zoneName)}). <button class="btn-sm" id="tw-leave">LEAVE EVENT</button></div>` : '';
    body.innerHTML = tabs + inEv + `<div class="tw-page">${page}</div>`;
    $$('#territory-body [data-ttab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.ttab; this.render(); }));
    this.bind(body);
  }
  /* ------------------------------------------------ MAP */
  outline(isl) { return this._out[isl] || (this._out[isl] = Territory.outline(isl, 72)); }
  coast(isl, a) { const o = this.outline(isl), n = o.length; let f = ((a + Math.PI) / (Math.PI * 2)) * n; const i = Math.floor(f) % n, j = (i + 1) % n; f -= Math.floor(f); return o[i][1] * (1 - f) + o[j][1] * f; }
  zoneOf(id) { return this.S && this.S.zones.find((z) => z.id === id); }
  mapHtml() {
    const S = this.S, isl = this.island;
    const chips = ISLANDS.map((I) => { const own = S.clan ? S.zones.filter((z) => z.id.startsWith(I.id + ':') && z.owner && z.owner.id === S.clan.id).length : 0; return `<button class="chip ${isl === I.id ? 'active' : ''}" data-tisl="${I.id}">${esc(I.name)}${own ? ` <b class="good">${own}</b>` : ''}</button>`; }).join('') + `<button class="chip ${isl === 'home' ? 'active' : ''}" data-tisl="home">🏠 HOME ISLAND</button>`;
    if (isl === 'home') return `<div class="tw-chips">${chips}</div>${this.homeHtml()}`;
    const P = (r, a) => `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
    const out = this.outline(isl).map(([a, r]) => P(r, a)).join(' ');
    let zones = '', labels = '';
    const evIds = new Set(S.events.map((e) => e.zone));
    for (const Z of Territory.of(isl)) {
      const z = this.zoneOf(Z.id) || { status: 'neutral', fac: [] }, st = TW_STATUS[z.status] || TW_STATUS.neutral;
      const col = z.owner && z.status !== 'contested' ? z.owner.color : st[1];
      let d;
      if (Z.core) d = `M ${Z.r1} 0 A ${Z.r1} ${Z.r1} 0 1 0 ${-Z.r1} 0 A ${Z.r1} ${Z.r1} 0 1 0 ${Z.r1} 0 Z`;
      else { const pts = []; for (let k = 0; k <= 12; k++) { const a = Z.a0 + (k / 12) * (Z.a1 - Z.a0); pts.push(P(this.coast(isl, a), a)); } d = `M ${P(Z.r0, Z.a0)} L ${pts.join(' L ')} L ${P(Z.r0, Z.a1)} A ${Z.r0} ${Z.r0} 0 0 0 ${P(Z.r0, Z.a0)} Z`; }
      const fill = z.status === 'contested' ? 'url(#tw-hatch)' : col;
      zones += `<path class="tw-zone ${this.sel === Z.id ? 'sel' : ''}" data-tzone="${Z.id}" d="${d}" fill="${fill}" fill-opacity="${z.status === 'neutral' ? 0.22 : 0.42}" stroke="${z.status === 'enemy' ? '#ff6b5a' : z.status === 'owned' ? '#7dffb0' : 'rgba(255,255,255,0.35)'}" stroke-width="${this.sel === Z.id ? 3 : 1.2}"><title>${esc(Z.name)}</title></path>`;
      const am = (Z.a0 + Z.a1) / 2, lr = Z.core ? 0 : (Z.r0 + this.coast(isl, am)) / 2, lx = Math.cos(am) * lr, ly = Math.sin(am) * lr - (Z.core ? 8 : 0);
      const K = TERRITORY.kinds[Z.kind], cp = Territory.point(Z.id);
      labels += `<g class="tw-lbl" data-tzone="${Z.id}"><text x="${lx}" y="${ly}" text-anchor="middle" font-size="15">${K.icon}</text><text x="${lx}" y="${ly + 14}" text-anchor="middle" class="tw-zname">${esc(Z.name)}</text>${z.owner ? `<text x="${lx}" y="${ly + 26}" text-anchor="middle" class="tw-zown" fill="${esc(z.owner.color)}">[${esc(z.owner.tag)}]</text>` : ''}${z.fac.length ? `<text x="${lx}" y="${ly + 38}" text-anchor="middle" font-size="10">${z.fac.map((f) => TERRITORY.facilities[f].icon).join(' ')}</text>` : ''}</g>`;
      labels += `<circle cx="${cp[0]}" cy="${cp[2]}" r="3.2" class="tw-cp"/>`;
      if (evIds.has(Z.id)) labels += `<text x="${cp[0]}" y="${cp[2] - 6}" text-anchor="middle" font-size="16" class="tw-pulse">${TW_TYPE[S.events.find((e) => e.zone === Z.id).type][0]}</text>`;
    }
    const VR = Math.ceil(Math.max(...this.outline(isl).map((o) => o[1])) + 16), V = `${-VR} ${-VR} ${VR * 2} ${VR * 2}`;
    const svg = `<svg class="tw-map" viewBox="${V}" preserveAspectRatio="xMidYMid meet">
      <defs><pattern id="tw-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#ff9a2a" fill-opacity="0.35"/><line x1="0" y1="0" x2="0" y2="8" stroke="#ffcf7a" stroke-width="3"/></pattern></defs>
      <rect x="${-VR}" y="${-VR}" width="${VR * 2}" height="${VR * 2}" fill="#0a2a3e"/>
      <polygon points="${out}" fill="#2c3a2a" stroke="#d8c890" stroke-width="2"/>${zones}${labels}</svg>`;
    const legend = Object.entries(TW_STATUS).map(([k, [l, c]]) => `<span><i style="background:${k === 'contested' ? 'repeating-linear-gradient(45deg,#ff9a2a,#ff9a2a 3px,#ffcf7a 3px,#ffcf7a 6px)' : c}"></i>${l}</span>`).join('') + '<span>● capture point</span><span>⚑ ⚔ 🏴 live event</span>';
    return `<div class="tw-chips">${chips}</div><div class="tw-mapwrap"><div class="tw-mapcol">${svg}<div class="tw-legend">${legend}</div></div><div class="tw-detail">${this.zoneHtml()}</div></div>`;
  }
  homeHtml() {
    const S = this.S;
    if (!S.clan) return `<div class="tw-card"><b>🏠 Home island</b><p class="small">Every clan has a private home island — its clan base world. Join or create a clan to get one.</p><button class="btn-sm btn-primary" id="tw-goclan">🛡 OPEN CLAN</button></div>`;
    const I = ISLANDS.find((i) => i.id === S.clan.home.island) || ISLANDS[0];
    return `<div class="tw-card"><b>🏠 ${esc(S.clan.name)} — home island</b><p>Your clan's home island is the clan base world on the server (<code>${esc(S.clan.home.world)}</code>, ${esc(I.name)} terrain).</p>
      <ul class="small"><li>Protection: <b class="good">always protected</b> — a home island can never be contested, raided by other clans through territory wars, or change hands.</li><li>Building and storage rules follow your clan settings.</li><li>Territory zones on the six public islands are separate from your home island and from every member's personal bases.</li></ul>
      <button class="btn-sm btn-primary" id="tw-gobase">🏗 OPEN A ROOM AT THE CLAN BASE</button></div>`;
  }
  zoneHtml() {
    const S = this.S, id = this.sel;
    if (!id || !id.startsWith(this.island + ':')) return '<p class="muted small">Tap a zone on the map to see its owner, resources, facilities, missions and history.</p>';
    const Z = Territory.byId[id], z = this.zoneOf(id) || { status: 'neutral', fac: [], hist: [] }, K = TERRITORY.kinds[Z.kind], st = TW_STATUS[z.status];
    const c = S.clan, lead = c && c.role === 'leader', now = this.now();
    const ev = z.event && S.events.find((e) => e.id === z.event);
    let act = '';
    if (ev) {
      const mine = c && ev.sides.some((x) => x.clan === c.id);
      act = `<div class="tw-alert">${TW_TYPE[ev.type][0]} ${TW_TYPE[ev.type][1]} · ${esc(ev.status.toUpperCase())}${ev.status === 'warmup' ? ` — starts in <span data-left="${now + ev.startsIn * 1000}">${ev.startsIn}s</span>` : ''}<br>${ev.sides.map((x) => `${this.tag(x)} (${x.players.length} player${x.players.length === 1 ? '' : 's'}${x.ai.length ? ` + ${x.ai.length} 🤖 AI` : ''})`).join(' vs ')}
        ${mine && !(this.T.inEvent && this.T.ev.id === ev.id) ? `<br><button class="btn-sm btn-primary" data-tjoin="${ev.id}">⚑ JOIN THIS EVENT</button>` : mine ? '' : '<br><small class="muted">Only members of the clans involved can join.</small>'}</div>`;
    } else if (!c) act = '<p class="small muted">Join or create a clan to take part in territory control.</p>';
    else if (z.status === 'neutral') {
      const sup = TERRITORY.claim.supplies[Z.kind], have = this.clanStore();
      const why = z.cd ? `Your clan can retry in <span data-left="${z.cd}">${this.left(z.cd)}</span>` : c.zones.length >= c.maxZones ? `No free expansion slot (${c.zones.length}/${c.maxZones} — clan level ${c.level})` : '';
      act = `<div class="tw-card"><b>⚑ Territory control mission</b><p class="small">Supplies from clan storage: ${this.items(sup, have)}</p><p class="small">Objectives (checked by the server): defeat ${TERRITORY.claim.aiDefenders[Territory.difficulty(Z.island) - 1]} 🤖 AI defenders and hold the capture point for ${S.cfg.claim.holdSecs}s within ${Math.round(S.cfg.claim.timeLimitSecs / 60)} min.</p>
        ${lead ? (why ? `<p class="small warn">${why}</p>` : '<button class="btn-sm btn-primary" data-tclaim="1">⚑ START TERRITORY MISSION</button>') : '<p class="small muted">Only your clan leader can start a territory mission. Members join it from here or the EVENTS tab.</p>'}</div>`;
    } else if (z.status === 'enemy' || (z.status === 'contested' && z.owner && z.owner.id !== c.id && !z.war)) {
      const shielded = z.shield && !z.weak;
      act = `<div class="tw-card"><b>⚔ Clan war</b><p class="small">Controlled by ${this.tag(z.owner)}. Control can change only by winning a clan war the other leader accepts. Houses, shops, bases and storage are never transferred.</p>
        ${shielded ? `<p class="small">🛡 Protected for <span data-left="${z.shield}">${this.left(z.shield)}</span></p>` : ''}
        ${lead ? (shielded ? '' : c.warCd ? `<p class="small warn">War cooldown: <span data-left="${c.warCd}">${this.left(c.warCd)}</span></p>` : '<button class="btn-sm danger" data-twar="1">⚔ DECLARE WAR (sends an invitation)</button>') : '<p class="small muted">Only your clan leader can declare a war.</p>'}</div>`;
    } else if (z.owner && z.owner.id === c.id) {
      const have = this.clanStore();
      const fac = Object.entries(TERRITORY.facilities).map(([k, F]) => { const built = z.fac.includes(k); return `<div class="li sm"><span>${F.icon}</span><span class="grow"><b>${esc(F.name)}</b>${built ? ' <span class="good">✔ built</span>' : ''}<br><small class="muted">${esc(F.desc)}</small>${built ? '' : `<br><small>Cost: ${this.items(F.cost, have)}</small>`}</span>${lead ? (built ? `<button class="btn-sm" data-tfac="${k}" data-rm="1">REMOVE</button>` : z.fac.length < TERRITORY.maxFacilities ? `<button class="btn-sm" data-tfac="${k}">BUILD</button>` : '') : ''}</div>`; }).join('');
      act = `<div class="tw-card"><b>🏗 Zone facilities (${z.fac.length}/${TERRITORY.maxFacilities})</b>${lead ? '' : '<p class="small muted">Only the clan leader manages territory facilities.</p>'}<div class="list">${fac}</div>
        <p class="small muted">Production cycles today: ${z.prod.n}/${z.prod.max} (every ${S.cfg.prod.everyMins} min, into clan storage).${z.weak ? ` <b class="warn">Weakened — no production for <span data-left="${z.weak}">${this.left(z.weak)}</span>.</b>` : ''}${z.shield ? ` 🛡 War protection: <span data-left="${z.shield}">${this.left(z.shield)}</span>.` : ''}</p></div>`;
    }
    // exploration locations inside the zone (only on the island you are on, from your own discoveries)
    const g = this.game;
    let locs = '';
    if (g.state === 'game' && g.world && g.world.def && g.world.def.id === Z.island && g.world.locations) {
      const L = g.world.locations.filter((l) => { const q = Territory.zoneAt(Z.island, l.pos[0], l.pos[2]); return q && q.id === id; });
      const known = L.filter((l) => g.player.discovered.includes(l.id) || g.explore.isRevealed(l.id));
      locs = `<p class="small"><b>Places here:</b> ${known.map((l) => `${(LOC_TYPES[l.type] || { icon: '◆' }).icon} ${esc(l.name)}`).join(', ') || '—'}${L.length > known.length ? ` · ${L.length - known.length} unexplored` : ''}</p>`;
    }
    return `<h3 style="margin:0">${K.icon} ${esc(Z.name)}</h3><small class="muted">${esc(K.label)} · ${esc((ISLANDS.find((i) => i.id === Z.island) || {}).name)}</small>
      <p><span class="tw-st" style="background:${st[1]}">${st[0].toUpperCase()}</span> Owner: ${this.tag(z.owner)}${z.since ? ` <small class="muted">since ${new Date(z.since).toLocaleDateString()}</small>` : ''}</p>
      <p class="small"><b>Resources:</b> ${this.items(Territory.res(id))} <small class="muted">(per production cycle with a collection area)</small></p>${locs}
      ${act}
      <div class="sub-title" style="margin-top:8px">HISTORY</div><div class="list">${(z.hist || []).map((h) => `<div class="li sm"><small class="muted">${new Date(h.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small><span class="grow">${esc(h.text)}</span></div>`).join('') || '<p class="small muted">No changes yet.</p>'}</div>`;
  }
  /* ------------------------------------------------ MY CLAN */
  clanHtml() {
    const S = this.S, c = S.clan, now = this.now();
    if (!c) return `<div class="tw-card"><b>You are not in a clan.</b><p class="small">Clans claim zones, build facilities and fight clan wars. Create or join one with the existing clan system.</p><button class="btn-sm btn-primary" id="tw-goclan">🛡 OPEN CLAN</button></div>` + this.boardHtml();
    const zones = c.zones.map((id) => { const Z = Territory.byId[id], z = this.zoneOf(id); return `<div class="li sm"><span>${TERRITORY.kinds[Z.kind].icon}</span><span class="grow"><b>${esc(Z.name)}</b> <small class="muted">${esc((ISLANDS.find((i) => i.id === Z.island) || {}).name)}</small><br><small>${z.weak ? `<b class="warn">⚠ weakened</b> (<span data-left="${z.weak}">${this.left(z.weak)}</span>)` : z.status === 'contested' ? '<b class="warn">contested</b>' : z.shield ? `🛡 protected <span data-left="${z.shield}">${this.left(z.shield)}</span>` : 'controlled'} · ${z.fac.map((f) => TERRITORY.facilities[f].icon + ' ' + TERRITORY.facilities[f].name).join(', ') || 'no facilities'}</small></span><button class="btn-sm" data-tgo="${id}">🗺</button></div>`; }).join('') || '<p class="small muted">No zones yet — pick a neutral zone on the MAP and your leader can start a territory mission.</p>';
    const facAll = Object.keys(c.fac || {}).map((k) => `${TERRITORY.facilities[k].icon} ${TERRITORY.facilities[k].name} ×${c.fac[k].length}`).join(' · ') || '—';
    const badges = Object.entries(TERRITORY.badges).map(([k, B]) => `<span class="tw-badge ${S.badges.includes(k) ? 'got' : ''}" title="${esc(B.desc)}">${B.icon} ${esc(B.name)}</span>`).join('');
    return `<div class="tw-card"><div class="row between"><b>${this.tag(c)} · Level ${c.level}</b><span>Your role: <b>${esc(c.role)}</b></span></div>
      <div class="tw-grid"><div>⭐ Reputation <b>${c.rep}</b></div><div>🗺 Zones <b>${c.zones.length}/${c.maxZones}</b></div><div>📦 Clan storage <b>${c.storage} slots</b></div><div>⚔ War cooldown <b>${c.warCd ? `<span data-left="${c.warCd}">${this.left(c.warCd)}</span>` : 'ready'}</b></div></div>
      <p class="small">Facilities: ${facAll}</p>
      <p class="small">🏠 Home island: clan base world — always protected (<a href="#" id="tw-home">view</a>).</p></div>
      <div class="sub-title">CONTROLLED ZONES</div><div class="list">${zones}</div>
      <div class="sub-title" style="margin-top:10px">YOUR TERRITORY BADGES</div><div class="tw-badges">${badges}</div><p class="small muted">Badges unlock cosmetics (War Banner Cape, Warden's Helm, Pioneer Jacket) — granted by the server, never sold.</p>
      <div class="sub-title" style="margin-top:10px">PERMISSIONS</div><ul class="small"><li><b>Leader:</b> manages members and invites (Clan window), starts territory missions, declares and answers wars, builds or removes zone facilities, sees all clan reports.</li><li><b>Members & officers:</b> join approved events, complete their objectives, defend zones, take permitted items from clan storage, view all clan territory information.</li></ul>
      ${this.boardHtml()}`;
  }
  boardHtml() { const L = this.S.clans || []; return `<div class="sub-title" style="margin-top:10px">CLANS BY TERRITORY</div><div class="list">${L.map((k, i) => `<div class="li sm"><span>${i + 1}.</span><span class="grow">${this.tag(k)} <small class="muted">Lv ${k.level}</small></span><span>${k.zones} zones · ⭐ ${k.rep}</span></div>`).join('') || '<p class="small muted">No clan controls a zone yet.</p>'}</div>`; }
  /* ------------------------------------------------ WARS */
  warsHtml() {
    const S = this.S, c = S.clan, lead = c && c.role === 'leader', W = S.cfg.war;
    const rules = `<div class="tw-card small"><b>Rules & fair matchmaking</b><ul><li>Only clan leaders declare wars, and only on another clan's zone that is not protected. The other leader must ACCEPT — no surprise attacks.</li><li>Clan levels may differ by at most ${W.levelGap}. One war per clan at a time; ${W.cooldownMins} min between declarations; zones are protected for ${W.shieldHours} h after a fight.</li><li>Up to ${W.maxPlayers} participants. If one side has fewer real players, up to ${W.aiFillMax} 🤖 AI participants (clearly labelled, never shown as players) fill the gap.</li><li>Everyone fights with a fresh event character (the same footing for all). Win by holding the capture point (1 point/s) and knock-outs (+${W.ko}); first to ${W.scoreToWin} or the higher score after ${Math.round(W.durationSecs / 60)} min. Only the ZONE changes hands.</li></ul></div>`;
    if (!c) return rules + '<p class="muted small">Join a clan to take part in wars.</p>';
    const card = (w) => {
      const incoming = w.defender === c.id, other = incoming ? w.attackerInfo : w.defenderInfo;
      const btns = w.status === 'invited' ? (incoming && lead ? `<button class="btn-sm btn-primary" data-twresp="${w.id}" data-ok="1">ACCEPT</button><button class="btn-sm" data-twresp="${w.id}">REJECT</button>` : !incoming && lead ? `<button class="btn-sm" data-twcancel="${w.id}">WITHDRAW</button>` : '') : w.event && ['scheduled', 'active'].includes(w.status) ? `<button class="btn-sm btn-primary" data-tjoin="${w.event}">⚔ JOIN</button>` : '';
      const res = w.status === 'ended' ? ` · <b class="${(w.result === 'win') === (w.attacker === c.id) && w.result !== 'draw' ? 'good' : w.result === 'draw' ? '' : 'bad'}">${w.result === 'draw' ? 'DRAW' : (w.result === 'win') === (w.attacker === c.id) ? 'VICTORY' : 'DEFEAT'}</b> ${w.score ? `${w.score.A}–${w.score.B}` : ''}` : '';
      return `<div class="li"><span>⚔</span><span class="grow"><b>${incoming ? 'From' : 'Against'} ${this.tag(other)}</b> for ${esc(w.zoneName)}<br><small>${esc(w.status.toUpperCase())}${w.status === 'invited' ? ` · expires in <span data-left="${w.expires}">${this.left(w.expires)}</span>` : ''}${res}</small></span>${btns}</div>`;
    };
    const open = S.wars.filter((w) => ['invited', 'scheduled', 'active'].includes(w.status)), past = S.wars.filter((w) => !open.includes(w));
    return `<div class="sub-title">OPEN WARS & INVITATIONS</div><div class="list">${open.map(card).join('') || '<p class="small muted">None. Leaders declare wars from an enemy zone on the MAP.</p>'}</div>
      <div class="sub-title" style="margin-top:10px">WAR HISTORY</div><div class="list">${past.map(card).join('') || '<p class="small muted">No wars yet.</p>'}</div>${rules}`;
  }
  /* ------------------------------------------------ EVENTS */
  eventsHtml() {
    const S = this.S, c = S.clan, now = this.now();
    const list = S.events.map((e) => {
      const mine = c && e.sides.some((x) => x.clan === c.id), here = this.T.inEvent && this.T.ev.id === e.id;
      const sides = e.sides.map((x) => `<div class="tw-side"><b>${this.tag(x)}</b><div class="small">${x.players.map((p) => `👤 ${esc(p.name)}${p.online ? '' : ' <span class="muted">(away)</span>'}`).join(' · ') || '<span class="muted">no players yet</span>'}</div>${x.ai.length ? `<div class="small tw-ai">${x.ai.map((a) => `🤖 ${esc(a.name.replace(/^🤖\s*/, ''))} <i>AI · computer-controlled</i>${a.down ? ' (down)' : ''}`).join(' · ')}</div>` : ''}</div>`).join('<div class="tw-vs">VS</div>');
      return `<div class="tw-card"><div class="row between"><b>${TW_TYPE[e.type][0]} ${TW_TYPE[e.type][1]} — ${esc(e.zoneName)}</b><span>${e.status === 'warmup' ? `starts in <b data-left="${now + e.startsIn * 1000}">${e.startsIn}s</b>` : e.status === 'active' ? `<b class="warn">LIVE</b> · <span data-left="${now + (e.endsIn || 0) * 1000}">${e.endsIn}s</span> left` : esc(e.status)}</span></div>${sides}
        <div class="row" style="gap:6px;margin-top:6px">${mine && !here ? `<button class="btn-sm btn-primary" data-tjoin="${e.id}">⚑ JOIN</button>` : here ? '<span class="good small">You are in this event</span>' : '<small class="muted">Members of the clans involved only</small>'}<button class="btn-sm" data-tgo="${e.zone}">🗺 MAP</button></div></div>`;
    }).join('');
    return (list || '<p class="muted small">No territory events are running. Leaders start territory missions on neutral zones; AI raids hit controlled zones while a member is online; wars start when an invitation is accepted.</p>') + '<p class="small muted">Real players and 🤖 AI participants are always listed separately. Participation (time in the event, knock-outs) is measured by the server and decides rewards.</p>';
  }
  /* ------------------------------------------------ HISTORY */
  historyHtml() {
    const S = this.S;
    const L = S.log.map((e) => { const R = e.myReward; return `<div class="li"><span>${(TW_TYPE[e.type] || ['⚑'])[0]}</span><span class="grow"><b>${esc(e.zoneName || '')}</b> <small class="muted">${new Date(e.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small><br><small>${esc(e.text || '')}</small>${R ? `<br><small class="good">Your reward: +${R.xp} XP${R.coins ? ` · +${R.coins} coins` : ''}${R.badges && R.badges.length ? ' · ' + R.badges.map((b) => TERRITORY.badges[b].icon + ' ' + TERRITORY.badges[b].name).join(', ') : ''}${R.claimed ? ' ✔ claimed' : ''}</small>` : ''}</span>${R && !R.claimed ? `<button class="btn-sm btn-primary" data-tclaimr="${e.id}">CLAIM</button>` : ''}</div>`; }).join('');
    return `<div class="list">${L || '<p class="small muted">No territory events yet.</p>'}</div><div class="sub-title" style="margin-top:10px">ACROSS ALL CLANS</div><div class="list">${S.recent.map((e) => `<div class="li sm"><small class="muted">${new Date(e.at).toLocaleDateString()}</small><span class="grow">${esc(e.text || '')}</span></div>`).join('') || '<p class="small muted">—</p>'}</div>`;
  }
  /* ------------------------------------------------ actions */
  async call(t, d, ok) {
    if (this.busy) return null;
    this.busy = true;
    try { const r = await this.T.req(t, d); if (ok) this.ui.toast(ok, 'good'); await this.T.fetch(); return r; } catch (e) { this.ui.toast(e.message, 'warn'); return null; } finally { this.busy = false; }
  }
  bind(b) {
    const on = (sel, f) => $$(sel, b).forEach((e) => (e.onclick = (ev) => { ev.preventDefault(); f(e); }));
    on('[data-tisl]', (e) => { this.island = e.dataset.tisl; this.sel = null; this.render(); });
    on('[data-tzone]', (e) => { this.sel = e.dataset.tzone; this.render(); });
    on('[data-tgo]', (e) => { const id = e.dataset.tgo; this.island = id.split(':')[0]; this.sel = id; this.tab = 'map'; this.render(); });
    on('[data-ttab]', () => {});
    on('#tw-goclan', () => this.ui.social.open('clan'));
    on('#tw-home', () => { this.island = 'home'; this.tab = 'map'; this.render(); });
    on('#tw-gobase', () => { this.ui.social.clanSub = 'base'; this.ui.social.open('clan'); });
    on('#tw-leave', () => { this.T.leave(); this.ui.closeWindow(true); });
    on('[data-tclaim]', () => this.call('tw_claim_start', { zone: this.sel }, '⚑ Territory mission started — join it now!'));
    on('[data-twar]', (e) => { if (this._confirm !== this.sel) { this._confirm = this.sel; e.textContent = '⚔ TAP AGAIN TO SEND THE WAR INVITATION'; return; } this._confirm = null; this.call('tw_war_declare', { zone: this.sel }, '⚔ War invitation sent'); });
    on('[data-tfac]', (e) => this.call('tw_facility', { zone: this.sel, type: e.dataset.tfac, remove: !!e.dataset.rm }, e.dataset.rm ? 'Facility removed' : '🏗 Facility built'));
    on('[data-tjoin]', (e) => this.T.join(e.dataset.tjoin));
    on('[data-twresp]', (e) => this.call('tw_war_respond', { id: e.dataset.twresp, accept: !!e.dataset.ok }, e.dataset.ok ? '⚔ War accepted — join it from EVENTS' : 'War rejected'));
    on('[data-twcancel]', (e) => this.call('tw_war_cancel', { id: e.dataset.twcancel }, 'Invitation withdrawn'));
    on('[data-tclaimr]', (e) => this.T.claim(e.dataset.tclaimr));
  }
  /* ------------------------------------------------ in-event HUD */
  hud() {
    const el = $('#tw-hud'), T = this.T;
    if (!el) return;
    if (!T.inEvent || this.game.state !== 'game') { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; }
    const t = performance.now();
    if (t - this._hudT < 250) return;
    this._hudT = t;
    el.classList.remove('hidden');
    const ev = T.ev, L = T.live, me = ev.mySide || 'A', A = ev.sides[0], B = ev.sides[1];
    const bar = (v, max, col) => `<div class="tw-bar"><i style="width:${Math.min(100, (v / max) * 100)}%;background:${col}"></i></div>`;
    let body = '';
    if (ev.status === 'ended') body = `<b>${T.endInfo ? esc(T.endInfo.text) : 'Event over'}</b><small>Returning to the lobby…</small>`;
    else if (!L || ev.status === 'warmup') body = `<small>Get ready — the event starts in <b>${Math.max(0, Math.round(((ev._startAt || 0) - Date.now()) / 1000))}s</b>. Head to the ⚑ capture point (GPS set).</small>`;
    else if (ev.type === 'war') {
      const g = ev.goal.score;
      body = `<div class="tw-score"><span style="color:${esc(A.color)}">[${esc(A.tag)}] ${Math.floor(L.score.A)}</span>${bar(L.score.A, g, A.color)}</div><div class="tw-score"><span style="color:${esc(B.color)}">[${esc(B.tag)}] ${Math.floor(L.score.B)}</span>${bar(L.score.B, g, B.color)}</div>
        <small>On the point: ${L.on.A} vs ${L.on.B} · first to ${g} · ${L.left}s left · you are [${esc(me === 'A' ? A.tag : B.tag)}]</small>`;
    } else if (ev.type === 'claim') body = `<small>${L.alive.B ? '☐' : '☑'} Defeat the 🤖 AI defenders (${L.alive.B} left)</small><small>${L.hold.A >= ev.goal.hold ? '☑' : '☐'} Hold the capture point ${Math.floor(L.hold.A)}/${ev.goal.hold}s${L.on.B ? ' — <b class="warn">blocked by AI</b>' : ''}</small>${bar(L.hold.A, ev.goal.hold, '#3ad17a')}<small>${L.left}s left</small>`;
    else body = `<small>☐ Defeat the 🤖 AI raiders (${L.alive.B} left)</small><small>Raiders holding the point: ${Math.floor(L.hold.B)}/${ev.goal.hold}s${L.on.B && !L.on.A ? ' — <b class="warn">get on the point!</b>' : ''}</small>${bar(L.hold.B, ev.goal.hold, '#e0564a')}<small>${L.left}s left</small>`;
    const html = `<div class="row between"><b>${TW_TYPE[ev.type][0]} ${esc(ev.zoneName)}</b><button class="btn-sm" id="tw-hud-leave">LEAVE</button></div>${body}`;
    if (this._hudHtml !== html) { el.innerHTML = html; this._hudHtml = html; const b = $('#tw-hud-leave'); if (b) b.onclick = () => T.leave(); }
  }
}

/* =========================================================
   Island Survival — Admin Console (Part 10)
   Single-page admin panel. Every action calls the server's
   admin API, which checks the session and the role permission
   itself: hiding menu items here is only a convenience.
   No inline scripts/styles (strict Content-Security-Policy).
   ========================================================= */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmtT = (t) => (t ? new Date(t).toLocaleString() : '—');
  const ago = (t) => { if (!t) return '—'; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`; };
  const dur = (s) => (s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${(s / 3600).toFixed(1)} h` : `${(s / 86400).toFixed(1)} days`);
  const S = { token: sessionStorage.getItem('adm_token') || null, me: null, route: 'dashboard', schema: null };

  /* ---------------- API ---------------- */
  async function api(method, path, body) {
    let res;
    try { res = await fetch('/api/admin/' + path, { method, headers: { 'content-type': 'application/json', ...(S.token ? { authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
    catch (e) { setDot(false); throw new Error('Cannot reach the server'); }
    setDot(true);
    let j = {};
    try { j = await res.json(); } catch (e) { /* empty */ }
    if (res.status === 401 && S.token && path !== 'login') { signOutLocal(j.error || 'Session expired'); throw new Error(j.error || 'Session expired'); }
    if (!res.ok) { const e = new Error(j.error || `Request failed (${res.status})`); e.errors = j.errors; e.status = res.status; throw e; }
    return j;
  }
  const setDot = (on) => { const d = $('#srv-dot'); if (d) d.className = 'dot ' + (on ? 'on' : 'off'); };
  const can = (p) => !!(S.me && S.me.perms.includes(p));

  /* ---------------- toasts & dialogs ---------------- */
  function toast(msg, kind = '') { const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), kind === 'bad' ? 7000 : 4000); }
  function dialog({ title, html = '', okText = 'Confirm', danger = false, collect }) {
    return new Promise((resolve) => {
      $('#m-title').textContent = title; $('#m-body').innerHTML = html;
      const ok = $('#m-ok'); ok.textContent = okText; ok.className = 'btn ' + (danger ? 'danger' : 'primary');
      $('#modal').classList.remove('hidden');
      const done = (v) => { $('#modal').classList.add('hidden'); ok.onclick = null; $('#m-cancel').onclick = null; resolve(v); };
      ok.onclick = () => { const v = collect ? collect($('#m-body')) : true; if (v === undefined) return; done(v); };
      $('#m-cancel').onclick = () => done(null);
      const f = $('#m-body input, #m-body select, #m-body textarea'); if (f) f.focus();
    });
  }
  const errHtml = (e) => `<div class="errbox">${esc(e.message)}${e.errors ? '<ul>' + e.errors.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>' : ''}</div>`;
  const fail = (e) => toast(e.message + (e.errors ? ': ' + e.errors.join('; ') : ''), 'bad');
  async function load(el, fn) { el.innerHTML = '<div class="loading">Loading…</div>'; try { await fn(); } catch (e) { if (e.status !== 401) el.innerHTML = errHtml(e); } }

  /* ---------------- auth ---------------- */
  async function showAuth(msg) {
    $('#app').classList.add('hidden'); $('#auth').classList.remove('hidden');
    let st = { setup: false };
    try { st = await api('GET', 'state'); } catch (e) { $('#auth-err').textContent = e.message; $('#auth-err').classList.remove('hidden'); }
    S.setup = st.setup;
    $('#auth-title').textContent = st.setup ? 'Create the owner account' : 'Sign in';
    $('#auth-help').textContent = st.setup ? 'First run: enter the one-time setup code from server/data/admin-setup-code.txt and choose the owner’s username and password (10+ characters, letters and digits).' : 'Administrators only. All activity is logged.';
    $('#code-wrap').classList.toggle('hidden', !st.setup);
    $('#auth-btn').textContent = st.setup ? 'Create owner' : 'Sign in';
    $('#auth-pass').autocomplete = st.setup ? 'new-password' : 'current-password';
    if (msg) { $('#auth-err').textContent = msg; $('#auth-err').classList.remove('hidden'); }
  }
  $('#auth-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const b = $('#auth-btn'); b.disabled = true; $('#auth-err').classList.add('hidden');
    try {
      const u = $('#auth-user').value, p = $('#auth-pass').value;
      if (S.setup) { await api('POST', 'setup', { code: $('#auth-code').value, username: u, password: p }); toast('Owner account created', 'good'); }
      const r = await api('POST', 'login', { username: u, password: p });
      S.token = r.token; sessionStorage.setItem('adm_token', r.token); S.me = r.admin;
      $('#auth-pass').value = '';
      start();
    } catch (e) { $('#auth-err').textContent = e.message + (e.errors ? ' — ' + e.errors.join('; ') : ''); $('#auth-err').classList.remove('hidden'); }
    b.disabled = false;
  });
  function signOutLocal(msg) { S.token = null; S.me = null; sessionStorage.removeItem('adm_token'); showAuth(msg); }
  $('#logout-btn').onclick = async () => { try { await api('POST', 'logout'); } catch (e) { /* ignore */ } signOutLocal('Signed out.'); };
  $('#menu-btn').onclick = () => $('#side').classList.toggle('open');
  $('#refresh-btn').onclick = () => render();

  /* ---------------- navigation ---------------- */
  const NAV = [
    ['Overview'], ['dashboard', '📊', 'Dashboard', 'dashboard.view'],
    ['Players'], ['players', '👥', 'Players', 'players.view'], ['reports', '🚩', 'Reports', 'reports.view'], ['modlog', '🛡', 'Moderation log', 'players.view'],
    ['Game'], ['islands', '🏝', 'Islands', 'content.view'], ['npcs', '🧑', 'NPCs', 'content.view'], ['quests', '📜', 'Quests & missions', 'content.view'], ['items', '🎒', 'Items & economy', 'content.view'], ['content', '🗂', 'All content', 'content.view'], ['events', '⛈', 'World events', 'events.view'], ['settings', '⚙', 'Settings', 'settings.view'],
    ['Data'], ['matches', '🎮', 'Matches', 'dashboard.view'], ['analytics', '📈', 'Analytics', 'analytics.view'], ['audit', '🧾', 'Audit log', 'audit.view'],
    ['System'], ['admins', '🔐', 'Admins', 'admins.view'], ['backups', '💾', 'Backups', 'backup.manage'], ['profile', '👤', 'My profile', null],
  ];
  function buildNav() {
    let html = '', grp = null;
    for (const n of NAV) {
      if (n.length === 1) { grp = n[0]; continue; }
      if (n[3] && !can(n[3])) continue;
      if (grp) { html += `<div class="grp">${grp}</div>`; grp = null; }
      html += `<a data-r="${n[0]}" class="${S.route === n[0] ? 'on' : ''}"><span>${n[1]}</span>${n[2]}</a>`;
    }
    $('#nav').innerHTML = html;
    $$('#nav a').forEach((a) => (a.onclick = () => { location.hash = '#/' + a.dataset.r; $('#side').classList.remove('open'); }));
    $('#me').innerHTML = `<b>${esc(S.me.username)}</b>${esc(S.me.roleName)}`;
  }
  window.addEventListener('hashchange', () => { S.route = (location.hash.replace(/^#\//, '').split('/')[0]) || 'dashboard'; render(); });
  async function start() {
    try { const r = await api('GET', 'me'); S.me = r.admin; } catch (e) { return; }
    $('#auth').classList.add('hidden'); $('#app').classList.remove('hidden');
    S.route = (location.hash.replace(/^#\//, '').split('/')[0]) || 'dashboard';
    render();
  }
  function render() {
    buildNav();
    const n = NAV.find((x) => x[0] === S.route && x.length > 1) || NAV[1];
    $('#page-title').textContent = n[2];
    const el = $('#view');
    if (n[3] && !can(n[3])) { el.innerHTML = '<div class="errbox">Your role does not have access to this section.</div>'; return; }
    (V[n[0]] || V.dashboard)(el);
  }

  /* ---------------- small builders ---------------- */
  const table = (cols, rows, opts = {}) => rows.length ? `<div class="tbl-wrap"><table><thead><tr>${cols.map((c) => `<th>${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${opts.click ? 'click' : ''} ${opts.sel && opts.sel(r) ? 'sel' : ''}" data-i="${i}">${cols.map((c) => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="empty">${esc(opts.empty || 'Nothing here yet.')}</div>`;
  const stat = (label, v, sub) => `<div class="card stat"><span>${esc(label)}</span><b>${v === null || v === undefined ? '<span class="muted">n/a</span>' : esc(v)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  const tag = (t, k = '') => `<span class="tag ${k}">${esc(t)}</span>`;
  const statusTag = (s) => tag(s.replace('_', ' '), { pending: 'warn', under_review: 'acc', resolved: 'good', rejected: '' }[s] || '');
  const bars = (series, key, key2) => {
    if (!series.length) return '<div class="unavail">No data recorded yet.</div>';
    const max = Math.max(1, ...series.map((d) => Math.max(d[key] || 0, key2 ? d[key2] || 0 : 0))), w = 100 / series.length;
    return `<div class="chart"><svg viewBox="0 0 100 60" preserveAspectRatio="none">${series.map((d, i) => { const h = ((d[key] || 0) / max) * 50, h2 = key2 ? ((d[key2] || 0) / max) * 50 : 0; return `<rect x="${i * w + w * 0.1}" y="${55 - h}" width="${w * (key2 ? 0.4 : 0.8)}" height="${h}"><title>${esc(d.day)}: ${d[key] || 0}</title></rect>${key2 ? `<rect class="b2" x="${i * w + w * 0.5}" y="${55 - h2}" width="${w * 0.4}" height="${h2}"><title>${esc(d.day)}: ${d[key2] || 0}</title></rect>` : ''}`; }).join('')}</svg></div><p class="small muted">${esc(series[0].day)} → ${esc(series[series.length - 1].day)} · blue: ${esc(key)}${key2 ? ' · orange: ' + esc(key2) : ''}</p>`;
  };
  const hbars = (obj) => { const e = Object.entries(obj || {}); if (!e.length) return '<div class="unavail">No data recorded yet.</div>'; const max = Math.max(1, ...e.map((x) => x[1])); return e.map(([k, v]) => `<div class="hb"><span>${esc(k)}</span><svg viewBox="0 0 100 10" preserveAspectRatio="none"><rect x="0" y="0" height="10" width="${(v / max) * 100}"></rect></svg><b>${esc(v)}</b></div>`).join(''); };

  /* =========================================================
     VIEWS
     ========================================================= */
  const V = {};
  V.dashboard = (el) => load(el, async () => {
    const d = await api('GET', 'dashboard'), t = d.totals, h = d.health;
    el.innerHTML = `<div class="cards">
      ${stat('Registered players', t.players)}${stat('Online now', t.online)}${stat('Islands', t.islands)}${stat('Active quests', t.activeQuests, t.activeQuestsReporters ? `reported by ${t.activeQuestsReporters} players · ${t.questDefinitions} defined` : `${t.questDefinitions} quests defined · no player data yet`)}
      ${stat('Active world events', t.activeEvents, `${t.inGame} shared worlds running`)}${stat('NPCs', t.npcs)}${stat('Items', t.items)}${stat('Active clans', t.clans)}
      ${stat('Open reports', t.openReports)}${stat('Restricted players', t.restricted)}${stat('Shared worlds', t.worlds)}${stat('Rooms', t.rooms)}</div>
      <div class="grid3">
        <div class="panel"><h3>Server status</h3><div class="kv"><span>Status</span><span class="good">● ${esc(d.server.status)}</span><span>Uptime</span><span>${dur(d.server.uptime)}</span><span>Protocol</span><span>v${esc(d.server.version)}</span><span>Node.js</span><span>${esc(d.server.node)}</span><span>Content revision</span><span>${esc(d.server.contentRev)}</span></div></div>
        <div class="panel"><h3>System health</h3><div class="kv"><span>Memory</span><span>${h.memoryMB} MB (heap ${h.heapMB} MB)</span><span>Event-loop lag</span><span class="${h.eventLoopLagMs > 200 ? 'warn' : ''}">${h.eventLoopLagMs} ms</span><span>Database</span><span>${h.dbSizeKB === null ? 'not saved yet' : h.dbSizeKB + ' KB'}</span><span>Last save</span><span class="${h.lastSave.ok === false ? 'bad' : ''}">${h.lastSave.at ? ago(h.lastSave.at) + (h.lastSave.ok ? ' ✓' : ' ✗ ' + esc(h.lastSave.error)) : '—'}</span><span>Audit log</span><span class="${h.auditIntact ? 'good' : 'bad'}">${h.auditIntact ? 'intact' : 'TAMPERED'}</span><span>Admin sessions</span><span>${h.adminSessions}</span></div></div>
        <div class="panel"><h3>Online players</h3>${d.onlinePlayers.length ? `<div class="feed">${d.onlinePlayers.map((p) => `<div><a data-player="${esc(p.id)}">${esc(p.name)}</a> <small>${esc(p.id)}</small></div>`).join('')}</div>` : '<div class="empty">Nobody is online.</div>'}</div>
      </div>
      <div class="grid3">
        <div class="panel"><h3>Recent activity</h3>${d.activity.length ? `<div class="feed">${d.activity.map((a) => `<div><small>${ago(a.at)}</small>${esc(a.text)}</div>`).join('')}</div>` : '<div class="empty">No activity since the server started.</div>'}</div>
        <div class="panel"><h3>Admin activity</h3>${d.adminActivity.length ? `<div class="feed">${d.adminActivity.map((a) => `<div><small>${ago(a.at)}</small>${esc(a.adminName)} · ${esc(a.action)} ${esc(a.target)} ${a.result !== 'ok' ? tag(a.result, 'bad') : ''}</div>`).join('')}</div>` : '<div class="empty">No admin actions yet.</div>'}</div>
        <div class="panel"><h3>Latest reports</h3>${d.reports.length ? `<div class="feed">${d.reports.map((r) => `<div>${statusTag(r.status)} <a data-report="${esc(r.id)}">${esc(r.category)}</a> against ${esc(r.againstName)} <small>${ago(r.at)}</small></div>`).join('')}</div>` : '<div class="empty">No reports.</div>'}</div>
      </div>`;
    $$('[data-player]', el).forEach((a) => (a.onclick = () => { S.openPlayer = a.dataset.player; location.hash = '#/players'; }));
    $$('[data-report]', el).forEach((a) => (a.onclick = () => { S.openReport = a.dataset.report; location.hash = '#/reports'; }));
  });

  /* ---------------- players ---------------- */
  V.players = (el) => {
    el.innerHTML = `<div class="bar"><input id="p-q" placeholder="Search name or player ID" value="${esc(S.pq || '')}"><select id="p-f"><option value="all">All players</option><option value="online">Online</option><option value="restricted">Restricted</option><option value="reported">With open reports</option></select><span class="grow"></span><span id="p-count" class="muted small"></span></div><div class="split"><div id="p-list"></div><div id="p-detail" class="detail"></div></div>`;
    $('#p-f').value = S.pf || 'all';
    const list = $('#p-list');
    const refresh = () => load(list, async () => {
      const r = await api('GET', `players?q=${encodeURIComponent(S.pq || '')}&filter=${S.pf || 'all'}`);
      $('#p-count').textContent = `${r.total} player${r.total === 1 ? '' : 's'}`;
      list.innerHTML = table([['Name', (p) => `<b>${esc(p.name)}</b><br><small class="muted">${esc(p.id)}</small>`], ['Status', (p) => `${p.online ? tag('online', 'good') : tag('offline')}${p.muted ? tag('muted', 'warn') : ''}${p.suspended ? tag('suspended', 'bad') : ''}`], ['Level', (p) => esc(p.level)], ['Day', (p) => esc(p.day || '—')], ['Clan', (p) => esc(p.clan || '—')], ['Reports', (p) => (p.reports ? tag(p.reports, 'warn') : '0')], ['Last seen', (p) => ago(p.lastSeen)]], r.rows, { click: true, empty: 'No players match.', sel: (p) => p.id === S.openPlayer });
      $$('tbody tr', list).forEach((tr) => (tr.onclick = () => { S.openPlayer = r.rows[+tr.dataset.i].id; refresh(); }));
      if (S.openPlayer) playerDetail($('#p-detail'), S.openPlayer, refresh); else $('#p-detail').innerHTML = '<div class="empty">Select a player to see their profile.</div>';
    });
    let tm; $('#p-q').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { S.pq = e.target.value; refresh(); }, 250); };
    $('#p-f').onchange = (e) => { S.pf = e.target.value; refresh(); };
    refresh();
  };
  function playerDetail(el, id, refreshList) {
    load(el, async () => {
      const p = await api('GET', 'players/' + encodeURIComponent(id)), s = p.summary || {};
      const tab = S.ptab || 'overview';
      const body = {
        overview: `<div class="kv"><span>Player ID</span><span>${esc(p.id)}</span><span>Account</span><span>${p.suspended ? '<b class="bad">Suspended</b>' : p.muted ? '<b class="warn">Chat restricted</b>' : '<span class="good">Good standing</span>'}</span><span>Created</span><span>${fmtT(p.created)}</span><span>Last seen</span><span>${p.online ? '<span class="good">online now</span>' : fmtT(p.lastSeen)}</span><span>Character</span><span>${esc(p.character)} · level ${esc(p.level)}</span><span>Clan</span><span>${p.clanInfo ? `${esc(p.clanInfo.name)} [${esc(p.clanInfo.tag)}] · ${esc(p.clanInfo.role)} · ${p.clanInfo.members} members` : '—'}</span><span>Friends</span><span>${p.friends} (blocked ${p.blocked})</span><span>Shared worlds owned</span><span>${p.worlds.length ? p.worlds.map((w) => `${esc(w.name)} (${w.structures} pieces)`).join(', ') : '—'}</span><span>Privacy</span><span>profile ${esc(p.privacy.profile)} · joins ${esc(p.privacy.joinWorld)} · messages ${esc(p.privacy.allowPM)}</span></div>
          ${p.restrictions.mute ? `<p class="warn small">Muted ${p.restrictions.mute.until ? 'until ' + fmtT(p.restrictions.mute.until) : 'permanently'}: ${esc(p.restrictions.mute.reason)}</p>` : ''}${p.restrictions.suspend ? `<p class="bad small">Suspended ${p.restrictions.suspend.until ? 'until ' + fmtT(p.restrictions.suspend.until) : 'permanently'}: ${esc(p.restrictions.suspend.reason)}</p>` : ''}`,
        progress: p.summary ? `<p class="small muted">${esc(p.summaryNote)} Last report ${ago(s.at)}.</p><div class="kv"><span>Day</span><span>${esc(s.day ?? '—')} / 100 · chapter ${esc(s.chapter ?? '—')}</span><span>Current island</span><span>${esc(s.island || '—')}</span><span>Islands visited</span><span>${esc((s.islands || []).join(', ') || '—')}</span><span>Main story</span><span>${esc(s.mainStory ?? '—')} / 26</span><span>Quests</span><span>${esc(s.questsDone ?? 0)} completed · ${esc(s.questsActive ?? 0)} active · ${esc(s.dailies ?? 0)} dailies</span><span>Discoveries</span><span>${esc(s.discoveries ?? 0)} locations · ${esc(s.storyDiscoveries ?? 0)} story</span><span>Endings</span><span>${esc(s.endings ?? 0)}</span><span>Health / hunger / thirst</span><span>${esc(s.health ?? '—')} / ${esc(s.hunger ?? '—')} / ${esc(s.thirst ?? '—')}</span><span>Deaths</span><span>${esc(s.deaths ?? 0)}</span><span>Built</span><span>${esc(s.structures ?? 0)} structures · ${esc(s.upgrades ?? 0)} upgrades</span><span>Gathered</span><span>wood ${esc(s.wood ?? 0)} · stone ${esc(s.stone ?? 0)} · scrap ${esc(s.scrap ?? 0)} · fiber ${esc(s.fiber ?? 0)}</span><span>Farming</span><span>${esc(s.planted ?? 0)} planted · ${esc(s.harvested ?? 0)} harvested · ${esc(s.meals ?? 0)} meals</span><span>Vehicles</span><span>${esc(s.vehicleRepairs ?? 0)} repairs · ${esc(s.trips ?? 0)} boat trips</span><span>NPCs</span><span>${esc(s.npcTalks ?? 0)} talks · ${esc(s.npcTrades ?? 0)} trades</span><span>Play time</span><span>${esc(s.playMinutes ?? 0)} min</span></div>` : '<div class="unavail">This player has not reported progress yet (they need to play while connected to the server).</div>',
        reports: `<h4>Reports against this player</h4>${table([['Status', (r) => statusTag(r.status)], ['Category', (r) => esc(r.category)], ['By', (r) => esc(r.byName)], ['When', (r) => ago(r.at)]], p.reportsAgainst, { empty: 'None.' })}<h4>Reports filed by this player</h4>${table([['Status', (r) => statusTag(r.status)], ['Category', (r) => esc(r.category)], ['Against', (r) => esc(r.againstName)], ['When', (r) => ago(r.at)]], p.reportsBy, { empty: 'None.' })}`,
        history: table([['When', (m) => fmtT(m.at)], ['Action', (m) => tag(m.action, ['suspend', 'mute', 'kick'].includes(m.action) ? 'bad' : '')], ['Duration', (m) => (['mute', 'suspend'].includes(m.action) ? (m.minutes ? dur(m.minutes * 60) : 'permanent') : '—')], ['Reason', (m) => esc(m.reason)], ['Admin', (m) => esc(m.adminName)]], p.history, { empty: 'No moderation history.' }),
      };
      const mods = can('players.moderate') ? `<div class="acts">${[['warn', 'Warn'], ['mute', 'Restrict chat'], ['unmute', 'Lift chat restriction'], ['kick', 'Kick'], ...(can('players.suspend') ? [['suspend', 'Suspend'], ['unsuspend', 'Lift suspension']] : [])].filter(([a]) => (a === 'unmute' ? p.muted : a === 'unsuspend' ? p.suspended : a === 'kick' ? p.online : true)).map(([a, l]) => `<button class="btn sm ${['suspend', 'kick'].includes(a) ? 'danger' : ''}" data-mod="${a}">${l}</button>`).join('')}</div>` : '<p class="muted small">Your role can view players but not moderate them.</p>';
      el.innerHTML = `<div class="panel"><h3><span class="grow">${esc(p.name)}</span>${p.online ? tag('online', 'good') : ''}</h3><div class="tabs">${['overview', 'progress', 'reports', 'history'].map((t) => `<button data-pt="${t}" class="${t === tab ? 'on' : ''}">${t}</button>`).join('')}</div>${body[tab]}${mods}</div>`;
      $$('[data-pt]', el).forEach((b) => (b.onclick = () => { S.ptab = b.dataset.pt; playerDetail(el, id, refreshList); }));
      $$('[data-mod]', el).forEach((b) => (b.onclick = () => moderateDialog(p, b.dataset.mod, null, () => { refreshList ? refreshList() : playerDetail(el, id); })));
    });
  }
  async function moderateDialog(p, action, report, after) {
    const timed = ['mute', 'suspend'].includes(action);
    const v = await dialog({
      title: `${{ warn: 'Warn', mute: 'Restrict chat for', unmute: 'Lift chat restriction for', kick: 'Kick', suspend: 'Suspend', unsuspend: 'Lift suspension for' }[action]} ${p.name}`, danger: ['suspend', 'kick'].includes(action), okText: 'Apply',
      html: `<p class="muted small">Player ID ${esc(p.id)}. The action is recorded with your admin ID, the reason and the time.</p>${timed ? `<label>Duration<select id="md-dur"><option value="60">1 hour</option><option value="1440" selected>1 day</option><option value="4320">3 days</option><option value="10080">7 days</option><option value="43200">30 days</option><option value="permanent">Permanent</option></select></label>` : ''}<label>Reason (required)<textarea id="md-reason" maxlength="300"></textarea></label>`,
      collect: (b) => { const reason = $('#md-reason', b).value.trim(); if (reason.length < 3) { toast('Enter a reason', 'bad'); return undefined; } return { reason, dur: timed ? $('#md-dur', b).value : null }; },
    });
    if (!v) return;
    try {
      await api('POST', 'moderate', { player: p.id, action, reason: v.reason, minutes: v.dur === 'permanent' ? null : v.dur ? +v.dur : undefined, confirm: true, report: report || undefined });
      toast('Moderation action applied', 'good');
      if (after) after();
    } catch (e) { fail(e); }
  }

  /* ---------------- reports ---------------- */
  V.reports = (el) => {
    el.innerHTML = `<div class="bar"><select id="r-st"><option value="">All statuses</option><option value="pending">Pending</option><option value="under_review">Under review</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option></select><select id="r-cat"><option value="">All categories</option></select><span class="grow"></span></div><div class="split"><div id="r-list"></div><div id="r-detail" class="detail"></div></div>`;
    $('#r-st').value = S.rst || '';
    const list = $('#r-list');
    const refresh = () => load(list, async () => {
      const r = await api('GET', `reports?status=${S.rst || ''}&category=${S.rcat || ''}`);
      if ($('#r-cat').options.length === 1) { $('#r-cat').innerHTML += r.categories.map((c) => `<option value="${c}">${c.replace('_', ' ')}</option>`).join(''); $('#r-cat').value = S.rcat || ''; }
      list.innerHTML = table([['Status', (x) => statusTag(x.status)], ['Category', (x) => esc(x.category.replace('_', ' '))], ['Reported player', (x) => `${esc(x.againstName)}<br><small class="muted">${esc(x.against)}</small>`], ['Reporter', (x) => esc(x.byName)], ['When', (x) => ago(x.at)]], r.rows, { click: true, empty: 'No reports match.', sel: (x) => x.id === S.openReport });
      $$('tbody tr', list).forEach((tr) => (tr.onclick = () => { S.openReport = r.rows[+tr.dataset.i].id; refresh(); }));
      if (S.openReport) reportDetail($('#r-detail'), S.openReport, refresh); else $('#r-detail').innerHTML = '<div class="empty">Select a report.</div>';
    });
    $('#r-st').onchange = (e) => { S.rst = e.target.value; refresh(); };
    $('#r-cat').onchange = (e) => { S.rcat = e.target.value; refresh(); };
    refresh();
  };
  function reportDetail(el, id, refresh) {
    load(el, async () => {
      const r = await api('GET', 'reports/' + id);
      const closed = ['resolved', 'rejected'].includes(r.status);
      el.innerHTML = `<div class="panel"><h3><span class="grow">Report ${esc(r.id)}</span>${statusTag(r.status)}</h3>
        <div class="kv"><span>Category</span><span>${esc(r.category.replace('_', ' '))}</span><span>Reported player</span><span><a data-player="${esc(r.against)}">${esc(r.againstName)}</a> (${esc(r.against)})</span><span>Reporter</span><span>${esc(r.byName)} (${esc(r.by)})</span><span>Filed</span><span>${fmtT(r.at)}</span><span>Details</span><span>${esc(r.text || '—')}</span>${r.resolution ? `<span>Resolution</span><span>${esc(r.resolution)}</span>` : ''}</div>
        ${r.message ? `<h4>Reported message</h4><div class="feed">${r.context.map((c) => `<div class="muted"><small>${fmtT(c.at)} · ${esc(c.channel)}</small> <b>${esc(c.name)}</b>: ${esc(c.text)}</div>`).join('')}<div><small>${fmtT(r.message.at)} · ${esc(r.message.channel)}</small> <b>${esc(r.message.name)}</b>: <span class="${r.message.removed ? 'muted' : 'warn'}">${esc(r.message.text)}</span>${r.message.removed ? ` ${tag('removed by ' + r.message.removed.by)}` : ''}</div></div>${!r.message.removed && can('players.moderate') ? '<button class="btn sm danger" id="r-delmsg">Remove this message…</button>' : ''}` : ''}
        <h4>Investigation notes</h4>${r.notes.length ? `<div class="feed">${r.notes.map((n) => `<div><small>${fmtT(n.at)} · ${esc(n.byName)}</small><br>${esc(n.text)}</div>`).join('')}</div>` : '<p class="muted small">No notes yet.</p>'}
        ${can('reports.note') ? '<label>Add a note<textarea id="rn-text" maxlength="500"></textarea></label><button class="btn sm" id="rn-add">Add note</button>' : ''}
        <h4>Status history</h4><div class="feed">${r.history.map((h) => `<div><small>${fmtT(h.at)}</small>${esc(h.byName || h.by)} → ${statusTag(h.status)}</div>`).join('')}</div>
        <h4>Moderation history of the reported player</h4>${table([['When', (m) => fmtT(m.at)], ['Action', (m) => esc(m.action)], ['Reason', (m) => esc(m.reason)], ['Admin', (m) => esc(m.adminName)]], r.againstHistory, { empty: 'None.' })}
        <div class="acts">${r.status === 'pending' && can('reports.note') ? '<button class="btn sm" data-st="under_review">Start review</button>' : ''}${!closed && can('reports.manage') ? '<button class="btn sm primary" data-st="resolved">Resolve</button><button class="btn sm" data-st="rejected">Reject</button>' : ''}${closed && can('reports.manage') ? '<button class="btn sm" data-st="under_review">Reopen</button>' : ''}${can('players.moderate') ? '<button class="btn sm danger" id="r-mod">Moderate player…</button>' : ''}</div></div>`;
      $$('[data-player]', el).forEach((a) => (a.onclick = () => { S.openPlayer = a.dataset.player; location.hash = '#/players'; }));
      const add = $('#rn-add', el);
      if (add) add.onclick = async () => { try { await api('POST', 'reports/' + id, { note: $('#rn-text', el).value }); toast('Note added', 'good'); reportDetail(el, id, refresh); } catch (e) { fail(e); } };
      $$('[data-st]', el).forEach((b) => (b.onclick = async () => {
        const st = b.dataset.st; let resolution;
        if (['resolved', 'rejected'].includes(st)) { resolution = await dialog({ title: st === 'resolved' ? 'Resolve report' : 'Reject report', html: '<label>Resolution (required)<textarea id="rs" maxlength="300"></textarea></label>', okText: st === 'resolved' ? 'Resolve' : 'Reject', collect: (m) => { const v = $('#rs', m).value.trim(); if (v.length < 3) { toast('Enter a resolution', 'bad'); return undefined; } return v; } }); if (!resolution) return; }
        try { await api('POST', 'reports/' + id, { status: st, resolution }); toast('Report updated', 'good'); refresh(); } catch (e) { fail(e); }
      }));
      const dm = $('#r-delmsg', el);
      if (dm) dm.onclick = async () => { const why = await dialog({ title: 'Remove this message?', danger: true, okText: 'Remove', html: '<p>The message is replaced with “[message removed by a moderator]” in the stored history and on every open chat.</p><label>Reason<input id="dmr"></label>', collect: (b) => { const v = $('#dmr', b).value.trim(); if (v.length < 3) { toast('Enter a reason', 'bad'); return undefined; } return v; } }); if (!why) return; try { await api('POST', 'messages/delete', { id: r.message.id, player: r.against, report: r.id, reason: why, confirm: true }); toast('Message removed', 'good'); reportDetail(el, id, refresh); } catch (e) { fail(e); } };
      const m = $('#r-mod', el);
      if (m) m.onclick = async () => { const act = await dialog({ title: 'Choose an action', html: `<label>Action<select id="ma"><option value="warn">Warn</option><option value="mute">Restrict chat</option><option value="kick">Kick (if online)</option>${can('players.suspend') ? '<option value="suspend">Suspend</option>' : ''}</select></label>`, okText: 'Next', collect: (b) => $('#ma', b).value }); if (act) moderateDialog({ id: r.against, name: r.againstName }, act, r.id, () => reportDetail(el, id, refresh)); };
    });
  }
  V.modlog = (el) => load(el, async () => {
    const rows = await api('GET', 'modlog');
    el.innerHTML = `<p class="muted small">Every moderation action with the admin who applied it. Entries cannot be edited or removed.</p>` + table([['When', (m) => fmtT(m.at)], ['Player', (m) => `${esc(m.playerName)}<br><small class="muted">${esc(m.player)}</small>`], ['Action', (m) => tag(m.action, ['suspend', 'mute', 'kick'].includes(m.action) ? 'bad' : '')], ['Duration', (m) => (['mute', 'suspend'].includes(m.action) ? (m.minutes ? dur(m.minutes * 60) : 'permanent') : '—')], ['Reason', (m) => esc(m.reason)], ['Admin', (m) => `${esc(m.adminName)}<br><small class="muted">${esc(m.admin)}</small>`], ['Report', (m) => esc(m.report || '—')]], rows, { empty: 'No moderation actions yet.' });
  });

  /* ---------------- content editor (shared by content / npcs / quests / items) ---------------- */
  async function schema() { if (!S.schema) S.schema = await api('GET', 'content/schema'); return S.schema; }
  const SIMPLE = ['str', 'text', 'int', 'num', 'enum', 'bool'];
  const HINT = { itemMap: '{"wood": 3, "rope": 1}', itemList: '["coconut", "rope"]', range: '[1, 3]', strList: '["line one", "line two"]', lines4: '[["Stranger line"], ["Acquaintance"], ["Friendly"], ["Trusted"]]', look: '["kai", 0, "none"]', shop: '[["rope", 6, 18]]  (item, stock, price)', lootItems: '[["rope", 1, 2, 10]]  (item, min, max, weight)', reward: '{"coins": 50, "xp": 40, "items": {"rope": 2}, "friend": 5}', req: '{"quests": ["q_tour"], "day": 3, "friend": 1}', objectives: '[{"type":"stat","stat":"wood","goal":10,"label":"Collect wood"}]  types: stat, deliver(item,qty), talk(npc), island(island), discover(id), day(day)', item: 'item id' };
  function fieldInput(name, f, val, locked) {
    const dis = locked ? 'disabled' : '';
    const lab = `${esc(name)}${f.min !== undefined ? ` <small>(${f.min}–${f.max})</small>` : ''}${locked ? ' <small>🔒 locked</small>' : ''}`;
    if (f.type === 'text') return `<label>${lab}<textarea data-f="${name}" data-t="text" ${dis} maxlength="${f.max}">${esc(val ?? '')}</textarea></label>`;
    if (f.type === 'str' || f.type === 'item') return `<label>${lab}<input data-f="${name}" data-t="${f.type}" ${dis} value="${esc(val ?? '')}" ${f.max ? `maxlength="${f.max}"` : ''} ${f.type === 'item' ? 'placeholder="item id"' : ''}></label>`;
    if (f.type === 'int' || f.type === 'num') return `<label>${lab}<input type="number" data-f="${name}" data-t="${f.type}" ${dis} value="${esc(val ?? '')}" min="${f.min}" max="${f.max}" step="${f.type === 'int' ? 1 : 'any'}"></label>`;
    if (f.type === 'enum') return `<label>${lab}<select data-f="${name}" data-t="enum" ${dis}>${f.nullable ? '<option value="">(none)</option>' : ''}${(val === undefined || val === null) && !f.nullable ? '<option value="">— choose —</option>' : ''}${f.opts.filter((o) => o !== '').map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    if (f.type === 'bool') return `<label>${lab}<select data-f="${name}" data-t="bool" ${dis}><option value="">(unset)</option><option value="true" ${val === true ? 'selected' : ''}>yes</option><option value="false" ${val === false ? 'selected' : ''}>no</option></select></label>`;
    return `<label>${lab} <small class="muted">JSON · e.g. ${esc(HINT[f.type] || '')}</small><textarea data-f="${name}" data-t="json" ${dis}>${esc(val === undefined || val === null ? '' : JSON.stringify(val, null, f.type === 'objectives' || f.type === 'lines4' ? 1 : 0))}</textarea></label>`;
  }
  function collect(form, orig, onlyChanged) {
    const out = {}, errs = [];
    for (const i of $$('[data-f]', form)) {
      if (i.disabled) continue;
      const f = i.dataset.f, t = i.dataset.t, raw = i.value;
      let v;
      if (t === 'int' || t === 'num') { if (raw === '') continue; v = Number(raw); }
      else if (t === 'bool') { if (raw === '') continue; v = raw === 'true'; }
      else if (t === 'enum') v = raw;
      else if (t === 'json') { if (!raw.trim()) { if (orig && orig[f] !== undefined && orig[f] !== null) errs.push(`${f}: cannot be empty`); continue; } try { v = JSON.parse(raw); } catch (e) { errs.push(`${f}: invalid JSON (${e.message})`); continue; } }
      else v = raw;
      if (onlyChanged && orig && JSON.stringify(orig[f]) === JSON.stringify(v)) continue;
      if (onlyChanged && orig && (orig[f] === undefined || orig[f] === null) && (v === '' || v === undefined)) continue;
      out[f] = v;
    }
    return { data: out, errs };
  }
  function questPreview(q) {
    const r = q.reward || {};
    return `<div class="preview"><small class="muted">${esc(q.cat || '')} · given by ${esc(q.npc === 'board' ? 'Mission Board' : q.npc || '?')}</small><h4>${esc(q.name || '(no name)')}</h4><p class="small">${esc(q.desc || '')}</p>${(Array.isArray(q.obj) ? q.obj : []).map((o) => `<div class="ob"><span>${esc(o.label || o.type)}</span><span>0/${esc(o.goal || o.qty || 1)}</span></div>`).join('')}<p class="small">Reward: ${[r.coins ? `◉ ${r.coins}` : '', r.xp ? `⭐ ${r.xp} XP` : '', r.friend ? `💛 +${r.friend}` : '', ...Object.entries(r.items || {}).map(([k, v]) => `${v}× ${k}`), r.chart ? `chart ${r.chart}` : ''].filter(Boolean).map(esc).join(' · ') || '—'}</p>${q.req && (q.req.quests || q.req.day || q.req.friend) ? `<p class="small muted">Requires: ${esc([...(q.req.quests || []), q.req.day ? 'day ' + q.req.day : '', q.req.friend ? 'friendship ' + q.req.friend : ''].filter(Boolean).join(', '))}</p>` : ''}</div>`;
  }
  async function contentEditor(el, opts) {
    const sc = await schema();
    // a different section starts with a clean search (unless a link set the type to open)
    const viewKey = opts.types.join(',');
    if (S.cview !== viewKey) { if (!S.keepSearch) { S.cq = ''; S.cfilter = ''; if (!S.ctype || !opts.types.includes(S.ctype)) S.cid = null; } S.cview = viewKey; S.keepSearch = false; }
    const types = opts.types, type = (S.ctype && types.includes(S.ctype)) ? S.ctype : types[0];
    S.ctype = type;
    const T = sc.schema[type];
    el.innerHTML = `<div class="bar">${types.length > 1 ? `<select id="c-type">${types.map((t) => `<option value="${t}" ${t === type ? 'selected' : ''}>${esc(sc.schema[t].label)}</option>`).join('')}</select>` : ''}<input id="c-q" placeholder="Search" value="${esc(S.cq || '')}">${opts.filters ? `<select id="c-filter">${opts.filters.map(([v, l]) => `<option value="${v}" ${v === (S.cfilter || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}<span class="grow"></span>${T.create && can('content.edit') ? '<button class="btn primary" id="c-new">+ New</button>' : ''}<button class="btn ghost" id="c-hist">Change history</button></div><div class="split"><div id="c-list"></div><div id="c-detail" class="detail"></div></div>`;
    if ($('#c-type')) $('#c-type').onchange = (e) => { S.ctype = e.target.value; S.cid = null; S.cq = ''; contentEditor(el, opts); };
    const listEl = $('#c-list');
    let rows = [];
    const cols = (opts.cols && opts.cols[type]) || [['ID', (r) => `<b>${esc(r.id)}</b>`], ['Name', (r) => esc(r.name || r.label || '')]];
    const drawList = () => {
      const q = (S.cq || '').toLowerCase(), f = S.cfilter || '';
      const vis = rows.filter((r) => (!q || JSON.stringify([r.id, r.name]).toLowerCase().includes(q)) && (!opts.filter || opts.filter(r, f)));
      listEl.innerHTML = `<p class="small muted">${vis.length} of ${rows.length} · ${esc(T.label)}</p>` + table([...cols, ['', (r) => `${r.override ? tag(r.override === 'create' ? 'custom' : r.override === 'disable' ? 'disabled' : 'edited', r.override === 'disable' ? 'bad' : 'acc') : ''}`]], vis, { click: true, sel: (r) => r.id === S.cid, empty: 'No records match.' });
      $$('tbody tr', listEl).forEach((tr) => (tr.onclick = () => { S.cid = vis[+tr.dataset.i].id; drawList(); detail(); }));
    };
    const refresh = async (keep) => { await load(listEl, async () => { rows = (await api('GET', 'content/' + type)).rows; drawList(); }); if (keep) detail(); };
    const detail = () => {
      const d = $('#c-detail');
      if (S.cid === '__new') return createForm(d);
      const r = rows.find((x) => x.id === S.cid);
      if (!r) { d.innerHTML = '<div class="empty">Select a record to view or edit it.</div>'; return; }
      const locked = r.locked || [], ro = !can('content.edit') || r.override === 'disable';
      d.innerHTML = `<div class="panel"><h3><span class="grow">${esc(T.label)} · ${esc(r.id)}</span>${r.disabled ? tag('disabled', 'bad') : ''}${r.custom ? tag('admin-created', 'acc') : ''}${r.mainStory ? tag('main story', 'acc') : ''}</h3>
        ${r.override === 'disable' ? '<p class="warn small">This record is disabled. Enable it to edit.</p>' : ''}${r.mainStory ? '<p class="muted small">Main-story structure (objectives, requirements, giver) is locked to keep the story progression valid; text and rewards can be edited.</p>' : ''}
        <form id="c-form">${Object.entries(T.fields).filter(([f]) => r[f] !== undefined || !T.fields[f].ifPresent).map(([f, s]) => fieldInput(f, s, r[f], ro || locked.includes(f))).join('')}</form>
        ${type === 'quests' ? '<h4>Preview</h4><div id="q-prev"></div>' : ''}
        <div id="c-errs" class="errs"></div>${can('content.edit') && r.override !== 'disable' ? '<label>Reason for the change (audit log)<input id="c-reason" maxlength="300"></label>' : ''}
        <div class="acts">${can('content.edit') && r.override !== 'disable' ? '<button class="btn primary" id="c-save">Save changes</button><button class="btn" id="c-check">Validate</button>' : ''}${T.disable && can('content.edit') && !locked.includes('disabled') ? (r.override === 'disable' ? '<button class="btn" id="c-enable">Enable</button>' : '<button class="btn danger" id="c-disable">Disable</button>') : ''}${r.override === 'create' && can('content.delete') ? '<button class="btn danger" id="c-del">Delete…</button>' : ''}</div></div>`;
      const form = $('#c-form', d), prev = () => { const p = $('#q-prev', d); if (p) { const c = collect(form, null, false).data; p.innerHTML = questPreview({ ...r, ...c }); } };
      prev(); form.oninput = prev;
      const send = async (op, data, extra = {}) => { $('#c-errs', d).innerHTML = ''; try { await api('POST', 'content', { type, id: r.id, op, data, reason: ($('#c-reason', d) || {}).value, ...extra }); toast('Saved — players receive the change immediately', 'good'); refresh(true); } catch (e) { $('#c-errs', d).innerHTML = (e.errors || [e.message]).map((x) => `<div>✖ ${esc(x)}</div>`).join(''); } };
      const on = (id, fn) => { const b = $('#' + id, d); if (b) b.onclick = fn; };
      on('c-save', () => { const c = collect(form, r, true); if (c.errs.length) { $('#c-errs', d).innerHTML = c.errs.map((x) => `<div>✖ ${esc(x)}</div>`).join(''); return; } if (!Object.keys(c.data).length) return toast('No changes'); send('edit', c.data); });
      on('c-check', async () => { const c = collect(form, r, true); if (c.errs.length) { $('#c-errs', d).innerHTML = c.errs.map((x) => `<div>✖ ${esc(x)}</div>`).join(''); return; } try { const v = await api('POST', 'content/validate', { type, id: r.id, op: 'edit', data: c.data }); $('#c-errs', d).innerHTML = v.errors.length ? v.errors.map((x) => `<div>✖ ${esc(x)}</div>`).join('') : '<div class="good">✔ Valid</div>'; } catch (e) { fail(e); } });
      on('c-disable', async () => { if (await dialog({ title: `Disable ${r.id}?`, html: '<p>Disabled content is hidden from players (recipes, quests not yet started, events). It can be enabled again later.</p>', okText: 'Disable', danger: true })) send('disable'); });
      on('c-enable', () => send('enable'));
      on('c-del', async () => { const ok = await dialog({ title: `Delete ${r.id}?`, danger: true, okText: 'Delete', html: `<p>This permanently removes the admin-created record. The ID can never be reused. Type <b>${esc(r.id)}</b> to confirm.</p><label>ID<input id="del-id"></label>`, collect: (b) => $('#del-id', b).value }); if (ok !== null) send('delete', undefined, { confirm: ok }); });
    };
    const createForm = (d) => {
      const fields = Object.assign({}, T.fields, T.create);
      const tmpl = type === 'quests' ? { npc: 'board', cat: 'Mission', obj: [{ type: 'stat', stat: 'wood', goal: 20, label: 'Collect wood' }], reward: { coins: 50 }, req: {} } : {};
      d.innerHTML = `<div class="panel"><h3>New ${esc(T.label.toLowerCase())}</h3><form id="n-form"><label>ID <small class="muted">${esc(T.idPattern || '')}</small><input id="n-id" ${type === 'quests' ? 'placeholder="q_c_my_quest or mb_c_my_mission"' : ''}></label>${Object.entries(fields).filter(([, s]) => !s.ifPresent).map(([f, s]) => fieldInput(f, s, tmpl[f])).join('')}</form>${type === 'quests' ? '<h4>Preview</h4><div id="q-prev"></div>' : ''}<div id="c-errs" class="errs"></div><label>Reason (audit log)<input id="c-reason" maxlength="300"></label><div class="acts"><button class="btn primary" id="n-save">Create</button><button class="btn ghost" id="n-cancel">Cancel</button></div></div>`;
      const form = $('#n-form', d), prev = () => { const p = $('#q-prev', d); if (p) p.innerHTML = questPreview(collect(form, null, false).data); };
      prev(); form.oninput = prev;
      $('#n-cancel', d).onclick = () => { S.cid = null; detail(); };
      $('#n-save', d).onclick = async () => {
        const c = collect(form, null, false), data = Object.fromEntries(Object.entries(c.data).filter(([, v]) => v !== ''));
        if (c.errs.length) { $('#c-errs', d).innerHTML = c.errs.map((x) => `<div>✖ ${esc(x)}</div>`).join(''); return; }
        const id = $('#n-id', d).value.trim();
        try { await api('POST', 'content', { type, id, op: 'create', data, reason: $('#c-reason', d).value }); toast('Created', 'good'); S.cid = id; refresh(true); }
        catch (e) { $('#c-errs', d).innerHTML = (e.errors || [e.message]).map((x) => `<div>✖ ${esc(x)}</div>`).join(''); }
      };
    };
    $('#c-q').oninput = (e) => { S.cq = e.target.value; drawList(); };
    if ($('#c-filter')) $('#c-filter').onchange = (e) => { S.cfilter = e.target.value; drawList(); };
    if ($('#c-new')) $('#c-new').onclick = () => { S.cid = '__new'; drawList(); detail(); };
    $('#c-hist').onclick = () => historyView($('#c-detail'), () => refresh(true));
    await refresh(true);
  }
  async function historyView(d, after) {
    await load(d, async () => {
      const h = await api('GET', 'content/history');
      d.innerHTML = `<div class="panel"><h3>Change history</h3>${table([['#', (c) => esc(c.n)], ['When', (c) => fmtT(c.at)], ['Change', (c) => `${tag(c.op)} ${esc(c.key)}`], ['Admin', (c) => esc(c.adminName)], ['Reason', (c) => esc(c.reason || '')], ['', (c) => (can('content.edit') && c.op !== 'revert' && c.op !== 'settings' ? `<button class="btn sm" data-rv="${c.n}">Revert</button>` : '')]], h, { empty: 'No content changes yet.' })}</div>`;
      $$('[data-rv]', d).forEach((b) => (b.onclick = async () => { if (!(await dialog({ title: `Revert change #${b.dataset.rv}?`, html: '<p>The record goes back to how it was before that change.</p>', okText: 'Revert' }))) return; try { await api('POST', 'content/revert', { change: +b.dataset.rv, confirm: true }); toast('Reverted', 'good'); after(); } catch (e) { fail(e); } }));
    });
  }
  V.content = (el) => load(el, async () => { const sc = await schema(); await contentEditor(el, { types: Object.keys(sc.schema) }); });
  V.items = (el) => load(el, async () => contentEditor(el, { types: ['items', 'recipes', 'categories', 'loot', 'resources'], cols: { items: [['ID', (r) => `<b>${esc(r.id)}</b>`], ['Name', (r) => esc(r.name)], ['Category', (r) => esc(r.category)], ['Rarity', (r) => esc(r.rarity)], ['Stack', (r) => esc(r.stack)], ['Value', (r) => esc(r.value)]], recipes: [['ID', (r) => `<b>${esc(r.id)}</b>`], ['Makes', (r) => `${esc(r.qty)}× ${esc(r.out)}`], ['Cost', (r) => esc(Object.entries(r.cost || {}).map(([k, v]) => `${v} ${k}`).join(', '))], ['Station', (r) => esc(r.station || 'hand')]] } }));
  V.npcs = (el) => load(el, async () => contentEditor(el, { types: ['npcs', 'relationship'], cols: { npcs: [['ID', (r) => `<b>${esc(r.id)}</b>`], ['Name', (r) => `${esc(r.icon || '')} ${esc(r.name)}`], ['Role', (r) => esc(r.role)], ['Island', (r) => esc(r.island || '—')], ['Shop', (r) => (r.shop ? r.shop.length + ' items' : '—')]], relationship: [['Level', (r) => esc(r.id)], ['Name', (r) => esc(r.name)], ['From', (r) => esc(r.min)]] } }));
  V.quests = (el) => load(el, async () => contentEditor(el, {
    types: ['quests', 'chapters'],
    filters: [['', 'All quests'], ['main', 'Main story'], ['missions', 'Mission board'], ['side', 'Side & NPC quests'], ['custom', 'Admin-created'], ['disabled', 'Disabled']],
    filter: (r, f) => !f || (f === 'main' ? r.mainStory : f === 'missions' ? r.npc === 'board' : f === 'side' ? !r.mainStory && r.npc !== 'board' : f === 'custom' ? r.custom : f === 'disabled' ? r.disabled : true) || r.cat === undefined,
    cols: { quests: [['ID', (r) => `<b>${esc(r.id)}</b>`], ['Name', (r) => esc(r.name)], ['Category', (r) => esc(r.mainStory ? 'Main Story' : r.cat)], ['Giver', (r) => esc(r.npc)], ['Objectives', (r) => esc((r.obj || []).length)]], chapters: [['#', (r) => esc(r.id)], ['Name', (r) => esc(r.name)]] },
  }));

  /* ---------------- islands ---------------- */
  V.islands = (el) => load(el, async () => {
    const [isl, loc, npcs, quests, ev, an] = await Promise.all([api('GET', 'content/islands'), api('GET', 'content/locations'), api('GET', 'content/npcs'), api('GET', 'content/quests'), can('events.view') ? api('GET', 'events') : null, can('analytics.view') ? api('GET', 'analytics') : null]);
    const visited = an && an.clients ? an.clients.exploration.islands : null;
    el.innerHTML = `<p class="muted small">Island records come from the game data on the server; editing opens the content editor. Changes reach players immediately (new layouts of resources apply when an island is generated or loaded again).</p><div class="grid2">${isl.rows.map((I) => {
      const ln = npcs.rows.filter((n) => n.island === I.id), lq = quests.rows.filter((q) => ln.some((n) => n.id === q.npc));
      const worlds = ev ? [...ev.active, ...ev.upcoming].filter((w) => w.island === I.id) : [];
      return `<div class="panel island-card"><h3><span class="grow">${esc(I.name)}</span>${tag('difficulty ' + I.difficulty)}${I.override ? tag('edited', 'acc') : ''}</h3><p class="small">${esc(I.env)}</p>
        <div class="kv"><span>Status</span><span>${visited ? `${visited[I.id] || 0} players have visited` : 'player data unavailable'}${worlds.length ? ` · ${worlds.length} shared world(s) running` : ''}</span><span>Unlock</span><span>${esc(I.unlockText)}${I.unlockDays ? ` (days ${I.unlockDays})` : ''}${I.unlockStructures ? ` (structures ${I.unlockStructures})` : ''}</span><span>Resources</span><span>${esc((I.resources || []).join(', '))}${I.resCount ? ` · special nodes: ${I.resCount}` : ''}</span><span>Survival</span><span>hunger ×${esc(I.hunger)} · thirst ×${esc(I.thirst)}</span><span>NPCs</span><span>${ln.map((n) => esc(n.name)).join(', ') || '—'}</span><span>Quests</span><span>${lq.length} from island NPCs</span><span>Events</span><span>${worlds.filter((w) => w.type).map((w) => esc(w.name)).join(', ') || 'none running'}</span></div>
        <details><summary class="small">${loc.rows.filter((l) => l.id.startsWith(I.id + '/')).length} exploration locations</summary><ul>${loc.rows.filter((l) => l.id.startsWith(I.id + '/')).map((l) => `<li>${esc(l.name)} <small class="muted">${esc(l.id)}</small></li>`).join('')}</ul></details>
        ${can('content.edit') ? `<div class="acts"><button class="btn sm" data-edit="islands:${I.id}">Edit island</button><button class="btn sm" data-edit="locations:${I.id}/">Locations</button><button class="btn sm" data-goto="npcs">NPCs</button><button class="btn sm" data-goto="events">Events</button></div>` : ''}</div>`;
    }).join('')}</div>`;
    $$('[data-edit]', el).forEach((b) => (b.onclick = () => { const [t, id] = b.dataset.edit.split(':'); S.ctype = t; S.cid = id.endsWith('/') ? null : id; S.cq = id.endsWith('/') ? id : ''; S.keepSearch = true; S.cview = null; location.hash = '#/content'; }));
    $$('[data-goto]', el).forEach((b) => (b.onclick = () => { location.hash = '#/' + b.dataset.goto; }));
  });

  /* ---------------- world events ---------------- */
  V.events = (el) => load(el, async () => {
    const e = await api('GET', 'events');
    el.innerHTML = `<div class="panel"><h3>Active events (shared worlds)</h3>${table([['World', (x) => `${esc(x.worldName)}<br><small class="muted">${esc(x.island)} · ${x.players} players</small>`], ['Event', (x) => esc(x.name)], ['Ends in', (x) => dur(x.endsIn)], ['Claims', (x) => esc(x.claims)], ['Started by', (x) => esc(x.by)], ['', (x) => (can('events.manage') ? `<button class="btn sm danger" data-end="${esc(x.room)}">End</button>` : '')]], e.active, { empty: 'No events are running.' })}</div>
      <div class="panel"><h3>Upcoming</h3>${e.config.sharedEvents && e.config.eventFrequency > 0 ? '' : '<p class="warn small">Automatic events are switched off in Settings.</p>'}${table([['World', (x) => `${esc(x.worldName)}<br><small class="muted">${esc(x.island)} · ${x.players} players</small>`], ['Next event', (x) => (x.in === null ? '—' : 'in ' + dur(x.in))], ['', (x) => (can('events.manage') ? `<button class="btn sm" data-start="${esc(x.room)}">Start event…</button>` : '')]], e.upcoming, { empty: 'No shared world is running right now. Single-player events run on each player’s device using the event configuration below.' })}</div>
      <div class="panel"><h3><span class="grow">Event configuration</span>${can('content.edit') ? '<button class="btn sm" id="ev-cfg">Edit event types</button>' : ''}</h3>${table([['Event', (x) => esc(x.name)], ['Weight', (x) => esc(x.weight)], ['Duration (game h)', (x) => esc(x.hours)], ['Cooldown (h)', (x) => esc(x.cooldown)], ['Shared worlds', (x) => (x.sharedWorlds ? 'yes' : 'single-player only')], ['State', (x) => (x.disabled ? tag('disabled', 'bad') : tag('enabled', 'good'))]], e.types)}</div>
      <div class="panel"><h3>History</h3>${table([['When', (x) => fmtT(x.at)], ['World', (x) => esc(x.world)], ['Event', (x) => esc(x.type)], ['Started by', (x) => esc(x.by)], ['Claims', (x) => esc(x.claims)], ['Ended', (x) => esc(x.ended)]], e.history, { empty: 'No events recorded yet.' })}</div>`;
    const cfg = $('#ev-cfg', el); if (cfg) cfg.onclick = () => { S.ctype = 'events'; S.cid = null; location.hash = '#/content'; };
    $$('[data-end]', el).forEach((b) => (b.onclick = async () => { const r = await dialog({ title: 'End this event?', danger: true, okText: 'End event', html: '<label>Reason<input id="er"></label>', collect: (m) => $('#er', m).value }); if (r === null) return; try { await api('POST', 'events/end', { room: b.dataset.end, confirm: true, reason: r }); toast('Event ended', 'good'); V.events(el); } catch (x) { fail(x); } }));
    $$('[data-start]', el).forEach((b) => (b.onclick = async () => {
      const v = await dialog({ title: 'Start a world event', okText: 'Start', html: `<label>Event<select id="et">${e.types.filter((t) => t.sharedWorlds && !t.disabled).map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label><label>Duration (real minutes, 1–30; empty = default)<input id="em" type="number" min="1" max="30"></label><label>Reason<input id="er"></label>`, collect: (m) => ({ type: $('#et', m).value, minutes: $('#em', m).value ? +$('#em', m).value : undefined, reason: $('#er', m).value }) });
      if (!v) return;
      try { await api('POST', 'events/start', { room: b.dataset.start, confirm: true, ...v }); toast('Event started', 'good'); V.events(el); } catch (x) { fail(x); }
    }));
  });

  /* ---------------- settings ---------------- */
  V.settings = (el) => load(el, async () => {
    const s = await api('GET', 'settings'), ro = !can('settings.edit');
    const sec = (name, title, note) => `<div class="panel"><h3>${title}</h3><p class="muted small">${note}</p><form data-sec="${name}" novalidate><div class="form-row">${Object.entries(s.schema[name]).map(([k, f]) => fieldInput(k, f, s.values[name][k], ro).replace(`>${esc(k)}`, `>${esc(f.label)}`)).join('')}</div>${ro ? '' : `<label>Reason (audit log)<input class="reason" maxlength="300"></label><div class="errs"></div><div class="acts"><button class="btn primary" type="submit">Save ${title.toLowerCase()}</button></div>`}</form></div>`;
    el.innerHTML = sec('game', 'Game settings', 'Difficulty, survival, day length, weather, wildlife, resources, farming, NPCs and world events. Sent to every connected player at once and cached on their device for single-player games. Choosing easy / normal / hard sets the survival values to that preset.') + sec('server', 'Server & multiplayer', 'Chat, registrations, reports, room size and the server-driven weather/events of shared worlds.');
    $$('form[data-sec]', el).forEach((f) => (f.onsubmit = async (ev) => {
      ev.preventDefault();
      const name = f.dataset.sec, c = collect(f, s.values[name], true);
      if (c.errs.length) { $('.errs', f).innerHTML = c.errs.map((x) => `<div>✖ ${esc(x)}</div>`).join(''); return; }
      if (!Object.keys(c.data).length) return toast('No changes');
      try { await api('POST', 'settings', { section: name, values: c.data, reason: $('.reason', f).value }); toast('Settings saved and sent to players', 'good'); V.settings(el); } catch (e) { $('.errs', f).innerHTML = (e.errors || [e.message]).map((x) => `<div>✖ ${esc(x)}</div>`).join(''); }
    }));
  });

  /* ---------------- Parts 29–31: live matches and matchmaking queues (read-only monitoring) ---------------- */
  V.matches = (el) => load(el, async () => {
    const d = await api('GET', 'matches');
    const q = Object.entries(d.queues || {}).map(([k, n]) => `${esc(k)}: ${n} waiting`).join(' · ') || 'nobody waiting';
    const rows = (d.matches || []).map((m) => `<tr><td>${esc(m.id)}</td><td>${esc(m.island)}</td><td>${esc(m.status)}</td><td>${m.humans}</td><td>${m.ais} 🤖</td><td>${m.clans.length}</td><td>${m.loot}</td><td>${new Date(m.started).toLocaleString()}</td></tr>`).join('');
    el.innerHTML = `<h2>Matches</h2><p class="muted">Queues: ${q} · live matches: ${(d.matches || []).length} / ${d.max || '?'}</p>
      <table class="tbl"><tr><th>Match</th><th>Island</th><th>Status</th><th>Players</th><th>AI</th><th>Clans</th><th>Loot actions</th><th>Started</th></tr>${rows || '<tr><td colspan="8" class="muted">No live matches</td></tr>'}</table>`;
  });

  /* ---------------- analytics ---------------- */
  V.analytics = (el) => load(el, async () => {
    const a = await api('GET', 'analytics'), c = a.clients, srv = a.server;
    const counters = ['logins', 'newPlayers', 'activePlayers', 'peakOnline', 'chat', 'trades', 'worldsStarted', 'builds', 'farmActions', 'resourcesGathered', 'vehicleRides', 'locationsDiscovered', 'worldEvents', 'eventClaims', 'storyDiscoveries', 'reports'];
    const totals = Object.fromEntries(counters.map((k) => [k, srv.reduce((n, d) => n + (d[k] || 0), 0)]).filter(([, v]) => v));
    el.innerHTML = `<div class="grid2"><div class="panel"><h3>Player activity (server, last ${srv.length} days)</h3>${srv.length ? bars(srv, 'activePlayers', 'logins') : '<div class="unavail">No activity recorded yet. The server records logins, chat, trades, building, farming and events from now on.</div>'}</div>
      <div class="panel"><h3>Recorded server activity (totals)</h3>${Object.keys(totals).length ? hbars(totals) : '<div class="unavail">No data recorded yet.</div>'}</div></div>
      ${c ? `<p class="muted small">The panels below add up the progress summaries that ${c.reporters} player client(s) sent to the server (single-player progress lives on each device).</p><div class="grid3">
        <div class="panel"><h3>Progression</h3><div class="kv"><span>Average day (players in a game)</span><span>${c.progression.avgDay ?? '—'} (${c.progression.inGame} players)</span><span>Main-story steps</span><span>${c.progression.mainStory}</span><span>Endings earned</span><span>${c.progression.endings}</span></div><h4 class="small muted">Players per chapter</h4>${hbars(c.progression.chapters)}</div>
        <div class="panel"><h3>Island exploration</h3>${hbars(c.exploration.islands)}<div class="kv"><span>Locations discovered</span><span>${c.exploration.discoveries}</span><span>Story discoveries</span><span>${c.exploration.storyDiscoveries}</span></div></div>
        <div class="panel"><h3>Quests</h3>${hbars({ completed: c.quests.completed, active: c.quests.active, dailies: c.quests.dailies })}</div>
        <div class="panel"><h3>Farming</h3>${hbars(c.farming)}</div><div class="panel"><h3>Building</h3>${hbars(c.building)}</div><div class="panel"><h3>Resources collected</h3>${hbars(c.resources)}</div>
        <div class="panel"><h3>Vehicles</h3>${hbars(c.vehicles)}</div><div class="panel"><h3>NPC interactions</h3>${hbars(c.npcs)}</div><div class="panel"><h3>World events & survival</h3>${hbars({ 'events completed': c.events.completed, deaths: c.survival.deaths })}</div></div>` : '<div class="unavail">Player progress analytics are unavailable: no player has reported progress to this server yet.</div>'}`;
  });

  /* ---------------- audit ---------------- */
  V.audit = (el) => {
    el.innerHTML = `<div class="bar"><input id="a-act" placeholder="Action starts with (e.g. content, moderation, admin.login)" value="${esc(S.aact || '')}"><input id="a-adm" placeholder="Admin username" value="${esc(S.aadm || '')}"><span class="grow"></span><span id="a-ver" class="small"></span><button class="btn" id="a-verify">Verify integrity</button></div><div id="a-list"></div>`;
    const list = $('#a-list');
    const refresh = (page = 0) => load(list, async () => {
      const r = await api('GET', `audit?action=${encodeURIComponent(S.aact || '')}&admin=${encodeURIComponent(S.aadm || '')}&page=${page}`);
      list.innerHTML = `<p class="small muted">${r.total} entries · append-only, hash-chained</p>` + table([['#', (e) => esc(e.seq)], ['When', (e) => fmtT(e.at)], ['Admin', (e) => `${esc(e.adminName)}<br><small class="muted">${esc(e.admin)}</small>`], ['Action', (e) => esc(e.action)], ['Target', (e) => esc(e.target)], ['Result', (e) => tag(e.result, e.result === 'ok' ? 'good' : 'bad')], ['Reason', (e) => esc(e.reason)]], r.rows, { empty: 'No entries.' }) + `<div class="acts">${page ? '<button class="btn sm" id="a-prev">← Newer</button>' : ''}${(page + 1) * 100 < r.total ? '<button class="btn sm" id="a-next">Older →</button>' : ''}</div>`;
      if ($('#a-prev')) $('#a-prev').onclick = () => refresh(page - 1);
      if ($('#a-next')) $('#a-next').onclick = () => refresh(page + 1);
    });
    let tm; const deb = () => { clearTimeout(tm); tm = setTimeout(() => refresh(0), 300); };
    $('#a-act').oninput = (e) => { S.aact = e.target.value; deb(); };
    $('#a-adm').oninput = (e) => { S.aadm = e.target.value; deb(); };
    $('#a-verify').onclick = async () => { try { const v = await api('GET', 'audit/verify'); $('#a-ver').innerHTML = v.ok ? `<span class="good">✔ ${v.entries} entries intact</span>` : `<span class="bad">✖ chain broken at entry ${v.brokenAt}</span>`; } catch (e) { fail(e); } };
    refresh();
  };

  /* ---------------- admins ---------------- */
  V.admins = (el) => load(el, async () => {
    const r = await api('GET', 'admins'), rank = Object.fromEntries(r.roles.map((x) => [x.id, x.rank])), my = rank[S.me.role];
    const canTouch = (a) => can('admins.manage') && a.id !== S.me.id && (rank[a.role] < my || S.me.role === 'owner');
    const grantable = r.roles.filter((x) => x.rank < my || S.me.role === 'owner');
    el.innerHTML = `<div class="split"><div><div class="panel"><h3>Admin accounts</h3>${table([['Username', (a) => `<b>${esc(a.username)}</b><br><small class="muted">${esc(a.id)}</small>`], ['Role', (a) => tag(a.roleName, a.role === 'owner' ? 'acc' : '')], ['State', (a) => (a.disabled ? tag('disabled', 'bad') : tag('active', 'good'))], ['Last sign-in', (a) => ago(a.lastLogin)], ['', (a) => (canTouch(a) ? `<button class="btn sm" data-ad="${esc(a.id)}">Manage</button>` : '')]], r.rows)}</div>
      <div class="panel"><h3>Roles & permissions</h3>${table([['Role', (x) => esc(x.name)], ['Permissions', (x) => x.perms.map((p) => tag(p)).join(' ')]], r.roles)}</div></div>
      <div>${can('admins.manage') ? `<div class="panel"><h3>New admin</h3><form id="na"><label>Username<input id="na-u" autocomplete="off"></label><label>Temporary password (10+ chars, letters & digits)<input id="na-p" type="password" autocomplete="new-password"></label><label>Role<select id="na-r">${grantable.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label><div class="errs"></div><div class="acts"><button class="btn primary" type="submit">Create admin</button></div></form></div>` : '<p class="muted">Your role can view admins but not manage them.</p>'}</div></div>`;
    const f = $('#na', el);
    if (f) f.onsubmit = async (ev) => { ev.preventDefault(); try { await api('POST', 'admins', { username: $('#na-u').value, password: $('#na-p').value, role: $('#na-r').value }); toast('Admin created', 'good'); V.admins(el); } catch (e) { $('.errs', f).innerHTML = `<div>✖ ${esc(e.message)}</div>`; } };
    $$('[data-ad]', el).forEach((b) => (b.onclick = async () => {
      const a = r.rows.find((x) => x.id === b.dataset.ad);
      const v = await dialog({ title: `Manage ${a.username}`, okText: 'Apply', html: `<label>Role<select id="ma-r">${grantable.map((x) => `<option value="${x.id}" ${x.id === a.role ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><label>Account<select id="ma-d"><option value="false" ${!a.disabled ? 'selected' : ''}>Active</option><option value="true" ${a.disabled ? 'selected' : ''}>Disabled</option></select></label><label>Reset password (leave empty to keep)<input id="ma-p" type="password" autocomplete="new-password"></label><label>Reason (audit log)<input id="ma-why"></label>`, collect: (m) => { const o = { reason: $('#ma-why', m).value }; if ($('#ma-r', m).value !== a.role) o.role = $('#ma-r', m).value; const dis = $('#ma-d', m).value === 'true'; if (dis !== a.disabled) o.disabled = dis; if ($('#ma-p', m).value) o.password = $('#ma-p', m).value; return o; } });
      if (!v) return;
      try { await api('POST', 'admins/' + a.id, v); toast('Admin updated', 'good'); V.admins(el); } catch (e) { fail(e); }
    }));
  });

  /* ---------------- backups ---------------- */
  V.backups = (el) => load(el, async () => {
    const list = await api('GET', 'backups');
    el.innerHTML = `<div class="panel"><h3><span class="grow">Database backups</span><button class="btn primary" id="bk-new">Create backup now</button></h3><p class="muted small">A backup is made automatically every time the server starts; the newest 30 are kept in server/data/backups. Restoring (owners only) first makes a safety backup; admin accounts and the audit log are never overwritten by a restore.</p>${table([['Backup', (b) => esc(b.name)], ['Created', (b) => fmtT(b.at)], ['Size', (b) => Math.round(b.size / 1024) + ' KB'], ['', (b) => (S.me.role === 'owner' ? `<button class="btn sm danger" data-rs="${esc(b.name)}">Restore…</button>` : '')]], list, { empty: 'No backups yet.' })}</div>`;
    $('#bk-new', el).onclick = async () => { try { const r = await api('POST', 'backups', {}); toast('Backup created: ' + r.name, 'good'); V.backups(el); } catch (e) { fail(e); } };
    $$('[data-rs]', el).forEach((b) => (b.onclick = async () => {
      const v = await dialog({ title: 'Restore this backup?', danger: true, okText: 'Restore', html: `<p>All player, world, clan, report and content data will be replaced by <b>${esc(b.dataset.rs)}</b>. A safety backup of the current data is made first. Type <b>RESTORE</b> to confirm.</p><label>Confirmation<input id="rs-c"></label><label>Reason<input id="rs-w"></label>`, collect: (m) => ({ confirm: $('#rs-c', m).value, reason: $('#rs-w', m).value }) });
      if (!v) return;
      try { const r = await api('POST', 'backups/restore', { name: b.dataset.rs, ...v }); toast('Restored. Safety backup: ' + r.safetyBackup, 'good'); V.backups(el); } catch (e) { fail(e); }
    }));
  });

  /* ---------------- profile ---------------- */
  V.profile = (el) => load(el, async () => {
    const r = await api('GET', 'me'), a = r.admin;
    el.innerHTML = `<div class="grid2"><div class="panel"><h3>My account</h3><div class="kv"><span>Username</span><span>${esc(a.username)}</span><span>Admin ID</span><span>${esc(a.id)}</span><span>Role</span><span>${esc(a.roleName)}</span><span>Created</span><span>${fmtT(a.created)}</span><span>Last sign-in</span><span>${fmtT(a.lastLogin)}</span></div><h4>Permissions</h4><div>${a.perms.map((p) => tag(p)).join(' ')}</div><h4>Active sessions</h4>${table([['Signed in', (s) => fmtT(s.created)], ['Last activity', (s) => ago(s.last)], ['IP', (s) => esc(s.ip)]], r.sessions)}</div>
      <div class="panel"><h3>Change password</h3><form id="pw"><label>Current password<input id="pw-o" type="password" autocomplete="current-password"></label><label>New password (10+ chars, letters & digits)<input id="pw-n" type="password" autocomplete="new-password"></label><div class="errs"></div><div class="acts"><button class="btn primary" type="submit">Change password</button></div></form><p class="muted small">Changing your password signs out your other sessions.</p></div></div>
      <div class="panel"><h3>My recent actions</h3>${table([['When', (e) => fmtT(e.at)], ['Action', (e) => esc(e.action)], ['Target', (e) => esc(e.target)], ['Result', (e) => tag(e.result, e.result === 'ok' ? 'good' : 'bad')]], r.recent)}</div>`;
    $('#pw', el).onsubmit = async (ev) => { ev.preventDefault(); try { await api('POST', 'me/password', { old: $('#pw-o').value, password: $('#pw-n').value }); toast('Password changed', 'good'); $('#pw-o').value = $('#pw-n').value = ''; } catch (e) { $('.errs', el).innerHTML = `<div>✖ ${esc(e.message)}</div>`; } };
  });

  /* ---------------- boot ---------------- */
  if (S.token) start(); else showAuth();
})();

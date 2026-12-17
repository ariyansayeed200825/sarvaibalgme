/* =========================================================
   SocialUI: every online screen — connection, multiplayer
   lobby & rooms, friends, player profiles, clans (members,
   roles, requests, settings, storage, chat, base), teams,
   chat (overlay + history), world permissions, invites and
   player trades. All data shown here comes from the server;
   when it is unreachable the screens say so instead of
   showing placeholder players.
   ========================================================= */
const CLAN_SYMBOLS = { shield: '🛡', palm: '🌴', skull: '💀', sun: '☀', wave: '🌊', star: '⭐' };
const CHANNEL_LABEL = { global: 'GLOBAL', local: 'LOCAL', team: 'TEAM', clan: 'CLAN', private: 'PM', system: 'SYS' };

class SocialUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this.tab = 'play';
    this.sub = 'friends';
    this.chat = [];
    this.unread = 0;
    this.channel = 'local';
    this.pmTo = null;
    this.cache = {};
    this.busy = false;
    this.err = '';
    this.viewId = null;
    // personal mutes now live on the server (Part 11); a list kept on this device by older versions is moved there on sign-in
    try { this.legacyMuted = JSON.parse(this.game.save._get('muted') || '[]'); } catch (e) { this.legacyMuted = []; }
    this.chatUI = new ChatUI(this);
    this.net.onChange((what) => { this.updateBadge(); this.refresh(what); });
    this._chatOverlay();
  }
  get net() { return this.game.net; }
  get isOpen() { return this.ui.openWindow === 'panel-social'; }
  isMuted(id) { const s = this.net.social; return !!(s && (s.muted || []).some((m) => m.id === id)); }
  /* signed in (or resumed): new identity resets chat; move old device-only mutes to the server */
  onSignedIn(r) {
    if (this._who !== r.id) { this.chatUI.reset(); this.chat = []; this._who = r.id; }
    this.chatUI.unread.private = r.pmUnread || 0;
    if (this.legacyMuted.length) { const ids = this.legacyMuted; this.legacyMuted = []; this.game.save._set('muted', '[]'); ids.forEach((id) => this.net.request('mute_set', { id, muted: true }).catch(() => {})); }
    if (this.ui.notify) { this.ui.notify.serverList = null; this.ui.notify.badge(); }
    this.updateBadge();
  }
  chatDeleted(id) { this.chatUI.removed(id); for (const m of this.chat) if (m.id === id) { m.deleted = true; m.text = '[message removed by a moderator]'; } this.renderChatLog(); this.refresh(); }

  /* ------------------------------------------------ requests with loading / error state */
  async call(t, d, okMsg) {
    if (!this.net.online) { this.ui.toast('Server offline — this needs the multiplayer server', 'warn'); return null; }
    this.busy = true; this.err = ''; this._busyMark();
    try {
      const r = await this.net.request(t, d);
      if (okMsg) this.ui.toast(okMsg, 'good');
      return r ?? {};
    } catch (e) { this.err = e.message; this.ui.toast(e.message, 'warn'); this.game.audio.sfx('error'); return null; }
    finally { this.busy = false; this._busyMark(); if (this.isOpen) this.render(); }
  }
  _busyMark() { const el = $('#social-busy'); if (el) el.classList.toggle('hidden', !this.busy); }

  /* ------------------------------------------------ window */
  open(tab, opts = {}) {
    if (tab) this.tab = tab;
    if (opts.sub) this.sub = opts.sub;
    if (opts.view !== undefined) this.viewId = opts.view;
    this.ui.openWin('panel-social');
    this.game.audio.sfx('open');
    this.err = '';
    this.render();
    this.fetchTab();
    this.updateBadge();
  }
  refresh(what) {
    if (!this.isOpen) return;
    clearTimeout(this._rt);
    this._rt = setTimeout(() => { if (this.isOpen && !this._typing()) this.render(); }, 60);
  }
  _typing() { const a = document.activeElement; return a && a.closest && a.closest('#panel-social') && a.tagName === 'INPUT' && a.type !== 'color' && a.value; }
  async fetchTab() {
    if (!this.net.online) return;
    const t = this.tab;
    try {
      if (t === 'play') { const [rooms, players] = await Promise.all([this.net.request('room_list'), this.net.request('online_players')]); this.cache.rooms = rooms; this.cache.players = players; }
      else if (t === 'clan' && !this.net.clan) this.cache.clans = await this.net.request('clan_list', { q: this.cache.clanQ || '' });
      else if (t === 'profile' && this.viewId && this.viewId !== this.net.me.id) this.cache.profile = await this.net.request('profile_get', { id: this.viewId });
      else if (t === 'team') this.cache.players = await this.net.request('online_players');
      else if (t === 'chat') this.chatUI.view(this.chatUI.ch);
      else if (t === 'notifs') this.ui.notify.load();
      else if (t === 'clan' && this.net.clan && this.clanSub === 'chat') this.chatUI.view('clan');
    } catch (e) { this.err = e.message; }
    if (this.isOpen) this.render();
  }
  statusHtml() {
    const n = this.net, st = n.status;
    const lbl = { offline: 'OFFLINE', connecting: 'CONNECTING…', online: 'ONLINE', reconnecting: 'RECONNECTING…', error: 'UNAVAILABLE' }[st];
    return `<div class="net-bar ${st}"><i class="net-dot"></i><b>${lbl}</b><span class="muted small grow">${st === 'online' ? `Signed in as <b>${esc(n.me.name)}</b> · ID <code>${esc(n.me.id)}</code> · ${esc(n.url)}` : st === 'error' ? esc(n.error) : st === 'offline' ? 'Online features are unavailable until you connect to a game server.' : esc(n.url)}</span>
      ${st === 'online' || st === 'reconnecting' ? '<button class="btn-sm" id="net-off">DISCONNECT</button>' : `<input class="input" id="net-url" value="${esc(n.url)}" style="width:230px;padding:5px 8px;font-size:13px"><button class="btn-sm" id="net-on" ${st === 'connecting' ? 'disabled' : ''}>CONNECT</button>`}
      <span id="social-busy" class="spinner ${this.busy ? '' : 'hidden'}"></span></div>`;
  }
  offlineHtml(what) {
    const st = this.net.status;
    if (st === 'connecting' || st === 'reconnecting') return `<div class="empty-state"><span class="spinner big"></span><p>${st === 'connecting' ? 'Connecting to the server…' : 'Connection lost — reconnecting…'}</p></div>`;
    return `<div class="empty-state"><div class="big-ico">📡</div><h3>${esc(what)} is unavailable offline</h3>
      <p class="muted">Island Survival does not show fake online players. To play online, someone has to run the included game server:</p>
      <pre class="code">node server/server.js</pre><p class="muted small">Then open <b>http://localhost:8787</b> (or the host's address) and press CONNECT. NPCs, quests and single-player worlds keep working without a server.</p></div>`;
  }
  render() {
    const body = $('#social-body');
    if (!body) return;
    const n = this.net, inClan = !!n.clan;
    const cu = this.chatUI.totalUnread(), nu = this.ui.notify ? this.ui.notify.unread() : 0;
    const tabs = [['play', '🌐 MULTIPLAYER'], ['friends', `👥 FRIENDS${n.social && n.social.requestsIn.length ? ` <i class="badge">${n.social.requestsIn.length}</i>` : ''}`], ['profile', '🪪 PROFILE'], ['clan', '🛡 CLAN'], ['team', '🤝 TEAM'], ['chat', `💬 CHAT${cu ? ` <i class="badge">${cu}</i>` : ''}`], ['notifs', `🔔 ALERTS${nu ? ` <i class="badge">${nu}</i>` : ''}`]];
    if (this.game.mp.inWorld) tabs.push(['world', '🏝 WORLD']);
    if (this.tab === 'trade') tabs.push(['trade', '⇄ TRADE']);
    let html;
    if (!n.online && !['chat', 'notifs'].includes(this.tab)) html = this.offlineHtml({ play: 'Multiplayer', friends: 'Friends', profile: 'Online profile', clan: 'Clans', team: 'Teams', world: 'Shared world', trade: 'Trading' }[this.tab] || 'This feature');
    else html = this['tab_' + this.tab]();
    body.innerHTML = this.statusHtml() + `<div class="tabs social-tabs">${tabs.map(([id, l]) => `<button class="tab ${this.tab === id ? 'active' : ''}" data-stab="${id}">${l}</button>`).join('')}</div>`
      + (this.err ? `<div class="err-line">⚠ ${esc(this.err)}</div>` : '') + `<div class="social-content">${html}</div>`;
    $$('#social-body [data-stab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.stab; this.err = ''; if (this.tab === 'profile') this.viewId = null; this.render(); this.fetchTab(); }));
    const on = (id, f) => { const e = $('#' + id, body); if (e) e.onclick = f; };
    on('net-on', () => { this.net.connect($('#net-url', body).value); this.render(); });
    on('net-off', () => { if (this.game.mp.inWorld && !confirm('Disconnecting leaves the shared world. Continue?')) return; this.game.mp.leaveWorld(); this.net.disconnect(); });
    const bind = this['bind_' + this.tab];
    if (n.online || ['chat', 'notifs'].includes(this.tab)) if (bind) bind.call(this, body);
    // generic player action buttons
    $$('[data-pa]', body).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); this.playerAction(b.dataset.pa, b.dataset.id, b.dataset.name); }));
  }

  /* ------------------------------------------------ shared player helpers */
  avatar(p, size = 34) {
    const ch = (p.name || '?').charAt(0).toUpperCase();
    return `<div class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px;background:${esc(p.avatar || '#2a9fd6')}">${esc(ch)}${p.online !== undefined ? `<i class="on-dot ${p.online ? 'on' : ''}"></i>` : ''}</div>`;
  }
  clanTag(c) { return c ? `<span class="clan-tag" style="border-color:${esc(c.logo ? c.logo.color : '#2a9fd6')}">${CLAN_SYMBOLS[c.logo && c.logo.symbol] || '🛡'} ${esc(c.tag)}</span>` : ''; }
  seen(p) {
    if (p.online) return '<span class="good">Online</span>';
    if (!p.lastSeen) return 'Offline';
    const m = Math.round((Date.now() - p.lastSeen) / 60000);
    return 'Offline · ' + (m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`);
  }
  pBtn(act, p, label, cls = '') { return `<button class="btn-sm ${cls}" data-pa="${act}" data-id="${esc(p.id)}" data-name="${esc(p.name)}">${label}</button>`; }
  async playerAction(act, id, name) {
    const n = this.net;
    switch (act) {
      case 'profile': this.open('profile', { view: id }); break;
      case 'add': await this.call('friend_request', { id }, `Friend request sent to ${name}`); break;
      case 'accept': await this.call('friend_accept', { id }, `You and ${name} are now friends`); break;
      case 'decline': await this.call('friend_decline', { id }); break;
      case 'cancel': await this.call('friend_cancel', { id }); break;
      case 'remove': if (confirm(`Remove ${name} from your friends?`)) await this.call('friend_remove', { id }, `${name} removed`); break;
      case 'block': if (confirm(`Block ${name}? They will be removed from your friends and cannot message or invite you.`)) await this.call('block', { id }, `${name} blocked`); break;
      case 'unblock': await this.call('unblock', { id }, `${name} unblocked`); break;
      case 'join': { const r = await this.call('join_friend', { id }); if (r) { this.tab = 'play'; this.ui.toast(`Joined ${name}'s room`, 'good'); if (r.world) this.closeAndEnter(r); } break; }
      case 'invite': await this.call('room_invite', { id }, `Invited ${name} to your room`); break;
      case 'team': {
        if (!n.team) { const t = await this.call('team_create'); if (!t) return; n.team = t; }
        await this.call('team_invite', { id }, `Team invite sent to ${name}`); break;
      }
      case 'clan_invite': await this.call('clan_invite', { id }, `Clan invite sent to ${name}`); break;
      case 'pm': this.channel = 'private'; this.pmTo = { id, name }; this.chatUI.pmName = name; this.tab = 'chat'; this.chatUI.view('private', id); if (!this.isOpen) this.ui.openWin('panel-social'); this.render(); break;
      case 'mute': { const m = !this.isMuted(id); const r = await this.call('mute_set', { id, muted: m }, m ? `${name} muted — their messages are hidden everywhere` : `${name} unmuted`); if (r && n.social) n.social.muted = r.muted.map((x) => ({ id: x, name: x === id ? name : ((n.social.muted || []).find((y) => y.id === x) || { name: x }).name })); this.renderChatLog(); this.render(); break; }
      case 'unmute': { const r = await this.call('mute_set', { id, muted: false }, `${name} unmuted`); if (r && n.social) n.social.muted = (n.social.muted || []).filter((x) => x.id !== id); this.render(); break; }
      case 'report': this.openReport(id, name); break;
      case 'trade': this.openTradeOffer(id, name); break;
      case 'kick_room': if (confirm(`Remove ${name} from the room?`)) await this.call('room_kick', { id }); break;
      case 'kick_team': await this.call('team_kick', { id }); break;
      case 'perm_build': await this.call('world_access', { player: id, level: 'build' }, `${name} can now build here`); break;
      case 'perm_visit': await this.call('world_access', { player: id, level: 'visit' }, `${name} is now a visitor`); break;
      case 'perm_none': await this.call('world_access', { player: id, level: 'none' }, `${name}'s access removed`); break;
    }
  }
  openReport(id, name) {
    this.tab = 'report'; this.reportTarget = { id, name };
    if (!this.isOpen) this.ui.openWin('panel-social');
    const body = $('#social-body');
    body.innerHTML = this.statusHtml() + `<div class="social-content"><h3>Report ${esc(name)}</h3><p class="muted">Reports are stored on the server for the server owner to review.</p>
      <label class="field-label">REASON</label><select class="input" id="rp-reason"><option value="spam">Spam</option><option value="harassment">Harassment</option><option value="cheating">Cheating</option><option value="offensive_name">Offensive name</option><option value="griefing">Griefing</option><option value="other">Other</option></select>
      <label class="field-label">DETAILS (OPTIONAL)</label><input class="input" id="rp-text" maxlength="300">
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn-ghost" id="rp-cancel">CANCEL</button><button class="btn-primary" id="rp-send">SEND REPORT</button></div></div>`;
    $('#rp-cancel').onclick = () => { this.tab = 'friends'; this.render(); };
    $('#rp-send').onclick = async () => { const r = await this.call('report', { id, category: $('#rp-reason').value, reason: $('#rp-reason').value, text: $('#rp-text').value }, 'Report sent. Thank you.'); if (r) { this.tab = 'friends'; this.render(); } };
  }

  /* ------------------------------------------------ MULTIPLAYER (rooms) */
  tab_play() {
    const n = this.net, r = n.room;
    if (r) {
      const me = r.players.find((p) => p.id === n.me.id) || {}, host = r.host === n.me.id, isl = this.game.islands.get(r.island);
      const friendsOnline = (n.social ? n.social.friends : []).filter((f) => f.online && !r.players.some((p) => p.id === f.id));
      return `<div class="room-card"><div class="row between"><div><h3 style="margin:0">${esc(r.name)}</h3>
        <div class="muted small">Host <b>${esc(r.hostName)}</b> · ${r.players.length}/${r.maxPlayers} players · ${esc(isl ? isl.name : r.island)} · ${r.mode === 'clanbase' ? 'Clan base' : 'Co-op survival'} · ${r.visibility === 'private' ? '🔒 Private' : '🌐 Public'}</div></div>
        <div class="tag ${r.status === 'in_game' ? 'good' : ''}">${r.status === 'in_game' ? 'IN GAME' : 'WAITING'}</div></div>
        ${r.code ? `<div class="row" style="margin-top:8px"><span class="muted small">ROOM CODE</span><span class="tag code-tag">${esc(r.code)}</span><button class="btn-sm" id="rm-copy">COPY</button></div>` : ''}
        <div class="sub-title" style="margin-top:14px">PLAYERS</div><div class="list">${r.players.map((p) => `<div class="li">${this.avatar({ ...p, online: p.connected })}<div class="grow"><b>${p.platform ? `<span class="plat-badge" title="${PLATFORM_KIND[p.platform] === 'mobile' ? 'Android / mobile' : 'PC'}">${PLATFORM_KIND[p.platform] === 'mobile' ? '📱' : '🖥'}</span>` : ''}${esc(p.name)}${p.id === r.host ? ' <span class="tag">HOST</span>' : ''}${p.id === n.me.id ? ' <span class="muted">(you)</span>' : ''}</b><small>${p.connected ? 'Connected' : '<span class="warn">Disconnected — may reconnect</span>'}</small></div>
          <span class="tag ${p.ready || p.id === r.host ? 'good' : ''}">${p.id === r.host ? 'HOST' : p.ready ? 'READY' : 'NOT READY'}</span>${host && p.id !== n.me.id ? this.pBtn('kick_room', p, 'KICK', 'danger') : ''}${p.id !== n.me.id ? this.pBtn('profile', p, 'PROFILE') : ''}</div>`).join('')}</div>
        <div class="row" style="margin-top:12px;flex-wrap:wrap">${friendsOnline.length ? `<select class="input" id="rm-inv" style="width:200px">${friendsOnline.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select><button class="btn-sm" id="rm-invite">INVITE FRIEND</button>` : '<span class="muted small">No friends online to invite.</span>'}</div>
        <div class="row" style="margin-top:14px;justify-content:flex-end">
          <button class="btn-ghost danger" id="rm-leave">LEAVE ROOM</button>
          ${!host && r.status !== 'in_game' ? `<button class="btn-ghost" id="rm-ready">${me.ready ? 'NOT READY' : 'READY'}</button>` : ''}
          ${host && r.status !== 'in_game' ? '<button class="btn-primary" id="rm-start">START GAME</button>' : ''}
          ${r.status === 'in_game' && !this.game.mp.inWorld ? '<button class="btn-primary" id="rm-enter">ENTER WORLD</button>' : ''}</div></div>`;
    }
    const isl = this.game.save.profile.unlockedIslands;
    const rooms = this.cache.rooms;
    const roomRows = !rooms ? '<div class="li muted"><span class="spinner"></span> Loading rooms…</div>' : rooms.length ? rooms.map((x) => `<div class="li"><div class="grow"><b>${x.visibility === 'private' ? '🔒 ' : ''}${esc(x.name)}</b><small>Host ${esc(x.hostName)} · ${esc((this.game.islands.get(x.island) || {}).name || x.island)} · ${x.mode === 'clanbase' ? 'Clan base' : 'Co-op'} · ${x.status === 'in_game' ? 'In game' : 'Waiting'}</small></div><span class="tag">${x.players.length}/${x.maxPlayers}</span><button class="btn-sm" data-join="${esc(x.id)}" ${x.players.length >= x.maxPlayers ? 'disabled' : ''}>JOIN</button></div>`).join('') : '<div class="li muted">No open rooms right now. Create one!</div>';
    const pl = this.cache.players;
    const plRows = !pl ? '' : pl.length ? pl.map((p) => `<div class="li">${this.avatar(p)}<div class="grow"><b>${esc(p.name)}</b><small>Lv ${p.level} ${p.clan ? '· ' + this.clanTag(p.clan) : ''}</small></div>${this.pBtn('profile', p, 'PROFILE')}${(this.net.social.friends.some((f) => f.id === p.id)) ? this.pBtn('join', p, 'JOIN') : ''}</div>`).join('') : '<div class="li muted">None of your friends or clan mates are online.</div>';
    return `<div class="mp-grid"><div><div class="sub-title">CREATE ROOM</div>
      <label class="field-label" style="margin-top:0">ROOM NAME</label><input class="input" id="rc-name" maxlength="24" placeholder="${esc(this.net.me.name)}'s room">
      <div class="row"><div class="grow"><label class="field-label">VISIBILITY</label><select class="input" id="rc-vis"><option value="public">Public</option><option value="private">Private (code / friends)</option></select></div>
      <div><label class="field-label">MAX</label><select class="input" id="rc-max">${[2, 3, 4, 6, 8].map((m) => `<option ${m === 4 ? 'selected' : ''}>${m}</option>`).join('')}</select></div></div>
      <div class="row"><div class="grow"><label class="field-label">ISLAND</label><select class="input" id="rc-isl">${isl.map((i) => `<option value="${i}">${esc(this.game.islands.get(i).name)}</option>`).join('')}</select></div>
      <div class="grow"><label class="field-label">MODE</label><select class="input" id="rc-mode"><option value="coop">Co-op survival (your world)</option>${this.net.clan ? '<option value="clanbase">Clan base</option>' : ''}</select></div></div>
      <button class="btn-primary" id="rc-create" style="margin-top:12px;width:100%">CREATE ROOM</button>
      <div class="sub-title" style="margin-top:18px">JOIN WITH CODE</div><div class="row"><input class="input" id="rj-code" maxlength="6" placeholder="ABCDE" style="text-transform:uppercase"><button class="btn-sm" id="rj-go">JOIN</button></div></div>
      <div><div class="row between"><div class="sub-title">ROOMS</div><button class="btn-sm" id="rl-refresh">↻ REFRESH</button></div><div class="list scroll-list">${roomRows}</div>
      <div class="sub-title" style="margin-top:16px">ONLINE FRIENDS &amp; CLAN</div><div class="list scroll-list">${plRows}</div></div></div>`;
  }
  bind_play(b) {
    const on = (id, f) => { const e = $('#' + id, b); if (e) e.onclick = f; };
    on('rc-create', async () => {
      const r = await this.call('room_create', { name: $('#rc-name', b).value, visibility: $('#rc-vis', b).value, maxPlayers: +$('#rc-max', b).value, island: $('#rc-isl', b).value, mode: $('#rc-mode', b).value }, 'Room created');
      if (r) { this.net.room = r; this.render(); }
    });
    on('rj-go', () => this.joinRoom({ code: $('#rj-code', b).value.trim().toUpperCase() }));
    on('rl-refresh', () => { this.cache.rooms = null; this.render(); this.fetchTab(); });
    $$('[data-join]', b).forEach((x) => (x.onclick = () => this.joinRoom({ id: x.dataset.join })));
    on('rm-copy', () => { const c = this.net.room.code; (navigator.clipboard ? navigator.clipboard.writeText(c) : Promise.reject()).then(() => this.ui.toast('Code copied', 'good')).catch(() => this.ui.toast(c, 'info')); });
    on('rm-invite', () => { const id = $('#rm-inv', b).value; const f = this.net.social.friends.find((x) => x.id === id); this.playerAction('invite', id, f ? f.name : id); });
    on('rm-leave', async () => { if (this.game.mp.inWorld) { if (!confirm('Leave the shared world and return to the lobby?')) return; this.ui.closeWindow(true); this.game.mp.leaveWorld(); return; } const r = await this.call('room_leave'); if (r) { this.net.room = null; this.cache.rooms = null; this.render(); this.fetchTab(); } });
    on('rm-ready', () => { const me = this.net.room.players.find((p) => p.id === this.net.me.id); this.call('room_ready', { ready: !me.ready }); });
    on('rm-start', () => this.call('room_start'));
    on('rm-enter', async () => { const r = await this.call('room_join', { id: this.net.room.id }); if (r && r.world) this.closeAndEnter(r); });
  }
  async joinRoom(q) {
    if (q.code !== undefined && q.code.length < 4) return this.ui.toast('Enter the 5-letter room code', 'warn');
    const r = await this.call('room_join', q, 'Joined room');
    if (!r) return;
    this.net.room = r.room;
    if (r.world) this.closeAndEnter(r);
    else this.render();
  }
  closeAndEnter(r) { this.ui.closeWindow(true); this.game.mp.enterWorld(r.room, r.world); }

  /* ------------------------------------------------ FRIENDS */
  tab_friends() {
    const s = this.net.social || { friends: [], requestsIn: [], requestsOut: [], blocked: [] };
    const sub = this.sub, inRoom = !!this.net.room;
    const subs = [['friends', `FRIENDS (${s.friends.length})`], ['requests', `REQUESTS (${s.requestsIn.length})`], ['sent', `SENT (${s.requestsOut.length})`], ['blocked', `BLOCKED (${s.blocked.length})`]];
    let rows = '';
    const friendsSorted = s.friends.slice().sort((a, b) => b.online - a.online || a.name.localeCompare(b.name));
    if (sub === 'friends') rows = friendsSorted.map((p) => `<div class="li">${this.avatar(p)}<div class="grow"><b>${esc(p.name)} ${this.clanTag(p.clan)}</b><small>Lv ${p.level} · ${this.seen(p)} · <code>${esc(p.id)}</code></small></div>
      ${this.pBtn('profile', p, 'PROFILE')}${p.online ? this.pBtn('pm', p, 'MESSAGE') + this.pBtn('join', p, 'JOIN WORLD') + (inRoom ? this.pBtn('invite', p, 'INVITE') : '') + this.pBtn('team', p, 'TEAM') : ''}${this.pBtn('remove', p, '✕', 'danger')}</div>`).join('') || '<div class="li muted">No friends yet — search for players by name or ID below.</div>';
    if (sub === 'requests') rows = s.requestsIn.map((p) => `<div class="li">${this.avatar(p)}<div class="grow"><b>${esc(p.name)}</b><small>Lv ${p.level} · wants to be your friend</small></div>${this.pBtn('accept', p, 'ACCEPT')}${this.pBtn('decline', p, 'DECLINE')}${this.pBtn('block', p, 'BLOCK', 'danger')}</div>`).join('') || '<div class="li muted">No incoming requests.</div>';
    if (sub === 'sent') rows = s.requestsOut.map((p) => `<div class="li">${this.avatar(p)}<div class="grow"><b>${esc(p.name)}</b><small>Waiting for a response</small></div>${this.pBtn('cancel', p, 'CANCEL')}</div>`).join('') || '<div class="li muted">No pending requests.</div>';
    if (sub === 'blocked') rows = s.blocked.map((p) => `<div class="li"><div class="grow"><b>${esc(p.name)}</b><small><code>${esc(p.id)}</code></small></div>${this.pBtn('unblock', p, 'UNBLOCK')}</div>`).join('') || '<div class="li muted">Nobody is blocked.</div>';
    const res = this.cache.search;
    const resRows = res ? (res.length ? res.map((p) => {
      const rel = s.friends.some((f) => f.id === p.id) ? '<span class="tag good">FRIEND</span>' : s.requestsOut.some((f) => f.id === p.id) ? '<span class="tag">REQUEST SENT</span>' : s.requestsIn.some((f) => f.id === p.id) ? this.pBtn('accept', p, 'ACCEPT REQUEST') : this.pBtn('add', p, '+ ADD FRIEND');
      return `<div class="li">${this.avatar(p)}<div class="grow"><b>${esc(p.name)} ${this.clanTag(p.clan)}</b><small>Lv ${p.level} · ${this.seen(p)} · <code>${esc(p.id)}</code></small></div>${this.pBtn('profile', p, 'PROFILE')}${rel}</div>`;
    }).join('') : '<div class="li muted">No players found.</div>') : '';
    return `<div class="row"><input class="input" id="fs-q" maxlength="20" placeholder="Search players by name or ID" value="${esc(this.cache.searchQ || '')}"><button class="btn-sm" id="fs-go">SEARCH</button></div>
      ${res ? `<div class="sub-title" style="margin-top:12px">SEARCH RESULTS</div><div class="list scroll-list">${resRows}</div>` : ''}
      <div class="tabs" style="margin-top:14px">${subs.map(([id, l]) => `<button class="tab ${sub === id ? 'active' : ''}" data-sub="${id}">${l}</button>`).join('')}</div>
      <div class="list scroll-list" style="margin-top:8px">${rows}</div>`;
  }
  bind_friends(b) {
    $$('[data-sub]', b).forEach((x) => (x.onclick = () => { this.sub = x.dataset.sub; this.render(); }));
    const go = async () => { const q = $('#fs-q', b).value.trim(); this.cache.searchQ = q; const r = await this.call('search', { q }); if (r) { this.cache.search = r; this.render(); } };
    $('#fs-go', b).onclick = go;
    $('#fs-q', b).onkeydown = (e) => { if (e.key === 'Enter') go(); };
  }

  /* ------------------------------------------------ PROFILE */
  tab_profile() {
    const n = this.net, mine = !this.viewId || this.viewId === n.me.id;
    const box = (v, l) => `<div class="stat-box"><b>${v}</b><small>${l}</small></div>`;
    const achList = (ids) => (ids || []).map((a) => ACHIEVEMENT_NAME(a)).filter(Boolean);
    if (mine) {
      const p = this.game.save.profile, pr = (n.social && n.social.privacy) || {}, st = p.stats;
      const ach = this.game.prog.titles.unlocked().map((A) => A.id); // Part 12: titles come from progression achievements
      const allAch = [...(p.achievements || []), ...(p.endings || []).map((e) => 'ending_' + e), ...Object.keys(this.game.prog.p.ach)];
      const me = this.cache.me || {};
      const sel = (id, label, opts, val) => `<div class="pv"><label class="field-label">${label}</label><select class="input" id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
      return `<div class="row">${this.avatar({ name: p.name, avatar: p.avatarColor, online: true }, 64)}<div class="grow"><h3 style="margin:0">${esc(n.me.name)} ${this.clanTag(n.clan)} ${me.title ? `<span class="chat-title">${esc(ACHIEVEMENT_NAME(me.title))}</span>` : ''}</h3>
        <div class="muted small">Player ID <code>${esc(n.me.id)}</code> <button class="btn-sm" id="pf-copy">COPY ID</button></div><div class="small">Level ${p.level} · ${esc((CHARACTERS.find((c) => c.id === p.character) || {}).name || p.character)}${n.clan ? ` · Clan ${esc(n.clan.name)} (${esc(n.clan.myRole)})` : ''}</div></div>
        <div><label class="field-label" style="margin-top:0">AVATAR COLOUR</label><input type="color" id="pf-col" value="${esc(p.avatarColor || '#2a9fd6')}"></div></div>
        <div class="row" style="margin-top:10px"><div class="grow"><label class="field-label">ABOUT ME (140)</label><input class="input" id="pf-bio" maxlength="140" value="${esc(me.bio || '')}" placeholder="A few words other players see"></div>
        <div><label class="field-label">SHOWN TITLE</label><select class="input" id="pf-title"><option value="">(none)</option>${ach.map((a) => `<option value="${esc(a)}" ${this.game.prog.p.title === a ? 'selected' : ''}>${esc(ACHIEVEMENT_NAME(a))}</option>`).join('')}</select></div><button class="btn-sm" id="pf-save" style="align-self:flex-end">SAVE</button></div>
        <div class="sub-title" style="margin-top:14px">PUBLIC SURVIVAL STATS</div><div class="grid4">${box(st.days, 'DAYS SURVIVED')}${box(st.discoveries, 'DISCOVERIES')}${box(p.unlockedIslands.length, 'ISLANDS')}${box(ach.length, 'ACHIEVEMENTS')}</div>
        ${allAch.length ? `<div class="tags" style="margin-top:8px">${achList(allAch).map((a) => `<span class="tag">🏅 ${esc(a)}</span>`).join('')}</div>` : '<p class="muted small">Achievements you unlock while playing appear here.</p>'}
        <div class="sub-title" style="margin-top:14px">PRIVACY</div><div class="pv-grid">
          ${sel('pv-profile', 'WHO CAN SEE MY PROFILE', [['public', 'Everyone'], ['friends', 'Friends only'], ['private', 'Nobody']], pr.profile)}
          ${sel('pv-online', 'WHO SEES WHEN I AM ONLINE', [['everyone', 'Everyone'], ['friends', 'Friends only'], ['nobody', 'Nobody (appear offline)']], pr.online)}
          ${sel('pv-fr', 'FRIEND REQUESTS FROM', [['anyone', 'Anyone'], ['friends_of_friends', 'Friends of friends'], ['none', 'Nobody']], pr.friendRequests)}
          ${sel('pv-pm', 'PRIVATE MESSAGES FROM', [['anyone', 'Anyone'], ['friends', 'Friends only'], ['none', 'Nobody']], pr.allowPM)}
          ${sel('pv-team', 'TEAM INVITATIONS FROM', [['anyone', 'Anyone'], ['friends', 'Friends only'], ['none', 'Nobody']], pr.teamInvites)}
          ${sel('pv-clan', 'CLAN INVITATIONS FROM', [['anyone', 'Anyone'], ['friends', 'Friends only'], ['none', 'Nobody']], pr.clanInvites)}
          ${sel('pv-join', 'WHO CAN JOIN MY WORLD', [['friends', 'Friends'], ['anyone', 'Anyone with access'], ['none', 'Nobody']], pr.joinWorld)}</div>
        <p class="muted small">The server enforces these settings. Notification preferences are under 🔔 ALERTS → SETTINGS. Muted players: ${(n.social.muted || []).length ? n.social.muted.map((m) => `<button class="tag" data-pa="unmute" data-id="${esc(m.id)}" data-name="${esc(m.name)}">${esc(m.name)} ✕</button>`).join(' ') : 'none'}.</p>`;
    }
    const p = this.cache.profile;
    if (!p || p.id !== this.viewId) return '<div class="empty-state"><span class="spinner big"></span><p>Loading profile…</p></div>';
    const s = n.social, isFriend = s.friends.some((f) => f.id === p.id), sent = s.requestsOut.some((f) => f.id === p.id), blocked = s.blocked.some((f) => f.id === p.id);
    const inRoomTogether = n.room && n.room.players.some((x) => x.id === p.id);
    const ach = achList(p.achievements);
    return `<div class="row">${this.avatar(p, 64)}<div class="grow"><h3 style="margin:0"><span translate="no">${esc(p.name)}</span> ${this.clanTag(p.clan)} ${p.title && ACHIEVEMENT_NAME(p.title) ? `<span class="chat-title">${esc(ACHIEVEMENT_NAME(p.title))}</span>` : ''}</h3><div class="muted small">ID <code>${esc(p.id)}</code> · ${this.seen(p)}${p.team ? ' · In a team' : ''}</div><div class="small">Level ${p.level} · ${esc((CHARACTERS.find((c) => c.id === p.character) || {}).name || p.character || '')}${p.clan ? ` · Clan ${esc(p.clan.name)}` : ''}${p.created ? ` · playing since ${new Date(p.created).toLocaleDateString()}` : ''}</div>${p.bio ? `<div class="bio" translate="no">“${esc(p.bio)}”</div>` : ''}</div></div>
      <div class="sub-title" style="margin-top:14px">SURVIVAL</div>${p.private ? '<p class="muted">This player keeps their profile private.</p>' : `<div class="grid4">${box(p.stats.days || 0, 'DAYS SURVIVED')}${box(p.stats.discoveries || 0, 'DISCOVERIES')}${box(p.stats.islands || 1, 'ISLANDS')}${box(ach.length, 'ACHIEVEMENTS')}</div>${ach.length ? `<div class="tags" style="margin-top:8px">${ach.map((a) => `<span class="tag">🏅 ${esc(a)}</span>`).join('')}</div>` : ''}<p class="muted small">${p.friendsCount} friends</p>`}
      <div class="row" style="margin-top:16px;flex-wrap:wrap">
        ${blocked ? this.pBtn('unblock', p, 'UNBLOCK') : `${isFriend ? '<span class="tag good">FRIEND</span>' + this.pBtn('remove', p, 'REMOVE FRIEND') : sent ? '<span class="tag">REQUEST SENT</span>' : this.pBtn('add', p, '+ ADD FRIEND')}
        ${this.pBtn('pm', p, 'MESSAGE')}${p.online ? this.pBtn('team', p, 'INVITE TO TEAM') : ''}${isFriend && p.online ? this.pBtn('join', p, 'JOIN WORLD') : ''}${isFriend && p.online && n.room ? this.pBtn('invite', p, 'INVITE TO ROOM') : ''}
        ${n.clan && ['leader', 'officer'].includes(n.clan.myRole) && !p.clan ? this.pBtn('clan_invite', p, 'INVITE TO CLAN') : ''}
        ${inRoomTogether && this.game.mp.inWorld ? this.pBtn('trade', p, 'OFFER TRADE') : ''}
        ${this.game.mp.inWorld && this.game.mp.world.myRole === 'owner' && this.game.mp.world.ownerType === 'player' ? this.pBtn('perm_build', p, 'ALLOW BUILDING') : ''}
        ${this.pBtn('mute', p, this.isMuted(p.id) ? 'UNMUTE' : 'MUTE')}${this.pBtn('block', p, 'BLOCK', 'danger')}${this.pBtn('report', p, 'REPORT', 'danger')}`}</div>`;
  }
  bind_profile(b) {
    const n = this.net;
    if (this.viewId && this.viewId !== n.me.id) return;
    if (!this.cache.me && !this._meLoading) { this._meLoading = true; n.request('profile_get', { id: n.me.id }).then((r) => { this.cache.me = r; this._meLoading = false; this.render(); }).catch(() => { this._meLoading = false; }); }
    const keys = { profile: '#pv-profile', online: '#pv-online', friendRequests: '#pv-fr', allowPM: '#pv-pm', teamInvites: '#pv-team', clanInvites: '#pv-clan', joinWorld: '#pv-join' };
    for (const [k, sel] of Object.entries(keys)) $(sel, b).onchange = async (e) => { const r = await this.call('privacy_set', { [k]: e.target.value }, 'Privacy updated'); if (r) n.social.privacy = r; this.render(); };
    $('#pf-col', b).onchange = (e) => { this.game.save.profile.avatarColor = e.target.value; this.game.save.saveProfile(); n.syncProfile(); this.ui.toast('Avatar colour updated', 'good'); };
    $('#pf-save', b).onclick = async () => { this.game.prog.titles.select($('#pf-title', b).value); const r = await this.call('profile_update', { bio: $('#pf-bio', b).value, ...n.profilePayload(), title: this.game.prog.p.title }, 'Profile saved'); if (r) { this.cache.me = r; this.render(); } };
    $('#pf-bio', b).onkeydown = (e) => e.stopPropagation();
    $('#pf-copy', b).onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(n.me.id) : Promise.reject()).then(() => this.ui.toast('ID copied', 'good')).catch(() => this.ui.toast(n.me.id, 'info')); };
  }
  openProfile(id) { this.open('profile', { view: id }); }

  /* ------------------------------------------------ CLAN */
  tab_clan() {
    const n = this.net, c = n.clan;
    if (!c) {
      const inv = (n.social && n.social.clanInvites) || [];
      const list = this.cache.clans;
      return `<div class="mp-grid"><div><div class="sub-title">CREATE A CLAN</div>
        <label class="field-label" style="margin-top:0">CLAN NAME</label><input id="cl-name" class="input" maxlength="20">
        <div class="row"><div class="grow"><label class="field-label">TAG (2-4)</label><input id="cl-tag" class="input" maxlength="4" style="text-transform:uppercase"></div>
        <div><label class="field-label">COLOUR</label><input id="cl-col" type="color" value="#2a9fd6"></div>
        <div class="grow"><label class="field-label">LOGO</label><select class="input" id="cl-sym">${Object.entries(CLAN_SYMBOLS).map(([k, v]) => `<option value="${k}">${v} ${k}</option>`).join('')}</select></div></div>
        <label class="field-label">DESCRIPTION</label><input id="cl-desc" class="input" maxlength="200" placeholder="What is your clan about?">
        <button class="btn-primary" id="cl-create" style="margin-top:12px;width:100%">CREATE CLAN</button>
        ${inv.length ? `<div class="sub-title" style="margin-top:16px">INVITATIONS</div><div class="list">${inv.map((x) => `<div class="li">${this.clanTag(x)}<b class="grow">${esc(x.name)}</b><button class="btn-sm" data-cinv="${esc(x.id)}" data-ok="1">ACCEPT</button><button class="btn-sm" data-cinv="${esc(x.id)}">DECLINE</button></div>`).join('')}</div>` : ''}</div>
        <div><div class="row"><input class="input" id="cl-q" placeholder="Search clans" value="${esc(this.cache.clanQ || '')}"><button class="btn-sm" id="cl-search">SEARCH</button></div>
        <div class="list scroll-list" style="margin-top:10px">${!list ? '<div class="li muted"><span class="spinner"></span> Loading clans…</div>' : list.length ? list.map((x) => `<div class="li"><div class="emblem sm" style="background:${esc(x.logo.color)}">${CLAN_SYMBOLS[x.logo.symbol]}</div><div class="grow"><b>${esc(x.name)} [${esc(x.tag)}]</b><small>Lv ${x.level} · ${x.members}/30 members · Leader ${esc(x.leaderName)} · ${x.joinMode === 'open' ? 'Open' : 'Request to join'}</small><small>${esc(x.desc || '')}</small></div><button class="btn-sm" data-cjoin="${esc(x.id)}">${x.joinMode === 'open' ? 'JOIN' : 'REQUEST'}</button></div>`).join('') : '<div class="li muted">No clans found.</div>'}</div></div></div>`;
    }
    const role = c.myRole, lead = role === 'leader', staff = lead || role === 'officer';
    const sub = this.clanSub || 'members';
    const subs = [['members', `MEMBERS (${c.members.length})`], ['chat', `CHAT${this.chatUI.unread.clan ? ` <i class="badge">${this.chatUI.unread.clan}</i>` : ''}`], ['activity', 'ACTIVITY'], ['storage', 'STORAGE'], ['economy', `🪙 ECONOMY${staff && (c.takeReqs || []).length ? ` <i class="badge">${c.takeReqs.length}</i>` : ''}`], ['base', 'BASE'], ['territory', '🗺 TERRITORY']];
    if (staff) subs.push(['requests', `REQUESTS (${c.requests.length})`]);
    if (lead) subs.push(['settings', 'SETTINGS']);
    let body = '';
    if (sub === 'members') {
      const order = { leader: 0, officer: 1, member: 2 };
      body = `<div class="list scroll-list">${c.members.slice().sort((a, b) => order[a.role] - order[b.role] || b.online - a.online).map((m) => `<div class="li">${this.avatar(m)}<div class="grow"><b>${esc(m.name)}${m.id === n.me.id ? ' <span class="muted">(you)</span>' : ''}</b><small>${m.role.toUpperCase()} · Lv ${m.level} · ${this.seen(m)} · contributed ${m.contributed}</small></div>
        ${m.id !== n.me.id ? this.pBtn('profile', m, 'PROFILE') : ''}${lead && m.id !== n.me.id ? `${m.role === 'member' ? `<button class="btn-sm" data-crole="officer" data-id="${esc(m.id)}">PROMOTE</button>` : `<button class="btn-sm" data-crole="member" data-id="${esc(m.id)}">DEMOTE</button>`}<button class="btn-sm" data-crole="leader" data-id="${esc(m.id)}" data-name="${esc(m.name)}">MAKE LEADER</button><button class="btn-sm danger" data-ckick="${esc(m.id)}" data-name="${esc(m.name)}">KICK</button>` : ''}${role === 'officer' && m.role === 'member' && m.id !== n.me.id ? `<button class="btn-sm danger" data-ckick="${esc(m.id)}" data-name="${esc(m.name)}">REMOVE</button>` : ''}</div>`).join('')}</div>
        ${staff ? `<div class="row" style="margin-top:10px">${(n.social.friends.filter((f) => !f.clan)).length ? `<select class="input" id="cl-inv" style="width:220px">${n.social.friends.filter((f) => !f.clan).map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select><button class="btn-sm" id="cl-invite">INVITE FRIEND</button>` : '<span class="muted small">Friends without a clan can be invited here.</span>'}</div>` : ''}`;
    } else if (sub === 'chat') {
      const cu = this.chatUI;
      if (!cu.loaded.clan && !cu.loading.clan) cu.loadOlder('clan', null, true);
      const canPost = !(c.settings.chat === 'officers' && role === 'member');
      body = `<div class="chat-hist" id="clan-chat">${cu.store.clan.map((m) => this.chatLine(m)).join('') || (cu.loading.clan ? '<p class="muted"><span class="spinner"></span> Loading…</p>' : '<p class="muted">No messages yet. Say hello!</p>')}</div>
        <div class="row" style="margin-top:8px"><input class="input" id="cc-text" maxlength="200" placeholder="${canPost ? 'Message your clan' : 'Only officers can post in this clan'}" ${canPost ? '' : 'disabled'}><button class="btn-sm" id="cc-send" ${canPost ? '' : 'disabled'}>SEND</button><button class="btn-sm" id="cc-open">OPEN IN CHAT ↗</button></div>
        <p class="muted small">Visible only to members of ${esc(c.name)}.</p>`;
    } else if (sub === 'activity') {
      body = `<div class="list scroll-list">${(c.activity || []).map((a) => `<div class="li sm"><small class="muted">${new Date(a.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small><span class="grow">${esc(a.text)}</span></div>`).join('') || '<div class="li muted">No clan activity yet.</div>'}</div>`;
    } else if (sub === 'storage') {
      const canTake = staff || c.settings.storage === 'members', ask = !staff && c.settings.storage === 'approval';
      const inv = this.game.inventory, own = {};
      if (inv && inv.bag) for (const s of inv.bag.slots) if (s) own[s.id] = (own[s.id] || 0) + s.qty;
      body = `<p class="muted small">Shared clan storage lives on the server. Donations add clan XP. ${canTake ? 'You can take items.' : ask ? 'Withdrawals need approval: tap an item to request it (an officer approves, the items arrive in your marketplace mailbox).' : 'Only officers can take items.'}</p>
        <div class="grid storage-grid">${c.storage.map((s, i) => s ? `<div class="slot" title="${esc(ITEMS[s[0]].name)}" ${canTake ? `data-ctake="${i}"` : ask ? `data-creq="${i}"` : ''}><img src="${this.ui.icon(s[0])}" alt=""><span class="q">${s[1]}</span>${s[3] !== undefined && s[3] !== null ? `<i class="fresh ${s[3] < FOOD_RULES.stale ? 'stale' : s[3] < 65 ? 'mid' : ''}" style="width:${Math.max(4, s[3])}%"></i>` : ''}</div>` : '<div class="slot empty"></div>').join('')}</div>
        <div class="sub-title" style="margin-top:12px">DONATE FROM YOUR BAG</div>${this.ui.screen !== 'game' ? '<p class="muted small">Donations are made from your in-game backpack — open this panel while playing.</p>' : Object.keys(own).length ? `<div class="row"><select class="input" id="cd-item">${Object.entries(own).map(([k, v]) => `<option value="${k}">${esc(ITEMS[k].name)} (${v})</option>`).join('')}</select><input class="input" type="number" id="cd-qty" min="1" value="1" style="width:90px"><button class="btn-sm" id="cd-go">DONATE</button></div>` : '<p class="muted small">Your bag is empty.</p>'}`;
    } else if (sub === 'economy') { // Part 23/24: treasury, withdrawal approvals, contribution history (all server-side)
      const reqs = c.takeReqs || [], led = c.ledger || [];
      const typ = { deposit: '⬇ deposited', withdraw: '⬆ took', coins_in: '🪙 added', coins_out: '🪙 received' };
      body = `<div class="grid2"><div class="tw-card"><div class="sub-title" style="margin-top:0">TREASURY</div><div class="mk-big">◉ ${c.treasury || 0}</div>
          <div class="row"><input class="input" type="number" id="ce-dep" min="1" value="50" style="width:110px"><button class="btn-sm" id="ce-depgo">ADD COINS</button></div>
          ${lead ? `<div class="row" style="margin-top:6px"><select class="input" id="ce-to">${c.members.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select><input class="input" type="number" id="ce-pay" min="1" value="50" style="width:90px"><button class="btn-sm" id="ce-paygo">PAY</button></div>` : '<p class="small muted">Only the leader pays out of the treasury.</p>'}
          <p class="small muted">Who may take from clan storage: <b>${esc(c.settings.storage)}</b>${c.settings.storage === 'approval' ? ' (members request, officers approve)' : ''}.</p></div>
        <div class="tw-card"><div class="sub-title" style="margin-top:0">${staff ? 'WITHDRAWAL REQUESTS' : 'MY REQUESTS'} (${reqs.length})</div><div class="list">${reqs.map((q) => `<div class="li sm"><img class="ico-sm" src="${this.ui.icon(q.item)}" alt=""><span class="grow"><b>${esc(q.name)}</b> ${q.qty}× ${esc(ITEMS[q.item].name)}${q.note ? ` — <i>${esc(q.note)}</i>` : ''}</span>${staff ? `<button class="btn-sm" data-cappr="${esc(q.id)}" data-ok="1">APPROVE</button><button class="btn-sm" data-cappr="${esc(q.id)}">DECLINE</button>` : '<small class="muted">waiting</small>'}</div>`).join('') || '<div class="li muted">No open requests.</div>'}</div></div></div>
        <div class="sub-title">CONTRIBUTIONS &amp; HISTORY</div><div class="list scroll-list">${led.map((e) => `<div class="li sm"><small class="muted">${new Date(e.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small><span class="grow"><b>${esc(e.name)}</b> ${typ[e.type] || e.type} ${e.coins ? e.coins + ' coins' : Object.entries(e.items || {}).map(([k, q]) => `${q}× ${esc(ITEMS[k] ? ITEMS[k].name : k)}`).join(', ')}${e.by ? ` <small class="muted">(by ${esc(e.by)})</small>` : ''}</span></div>`).join('') || '<div class="li muted">Nothing yet.</div>'}</div>`;
    } else if (sub === 'base') {
      body = `<p>Your clan base is a shared world on the server (<code>${esc(c.baseWorld)}</code>). Members build together and share its storage boxes.</p>
        <ul class="small muted"><li>Who can build: <b>${esc(c.settings.build)}</b></li><li>Who can take from storage: <b>${esc(c.settings.storage)}</b></li><li>Contributions are tracked per member (see Members).</li></ul>
        <button class="btn-primary" id="cb-open">OPEN A ROOM AT THE CLAN BASE</button>`;
    } else if (sub === 'territory') { // Part 18
      body = `<p>Your clan's zones, territory missions, clan wars and AI raid defenses live in the <b>Clan Territory &amp; Wars</b> window (key <b>Y</b>, lobby → 🗺 TERRITORY, or the pause menu).</p>
        <button class="btn-primary" id="ct-open">🗺 OPEN CLAN TERRITORY &amp; WARS</button>`;
    } else if (sub === 'requests') {
      body = `<div class="list">${c.requests.map((p) => `<div class="li">${this.avatar(p)}<div class="grow"><b>${esc(p.name)}</b><small>Lv ${p.level}</small></div>${this.pBtn('profile', p, 'PROFILE')}<button class="btn-sm" data-cdec="${esc(p.id)}" data-ok="1">APPROVE</button><button class="btn-sm" data-cdec="${esc(p.id)}">DECLINE</button></div>`).join('') || '<div class="li muted">No join requests.</div>'}</div>`;
    } else if (sub === 'settings') {
      const st = c.settings;
      body = `<div class="row"><div class="grow"><label class="field-label" style="margin-top:0">JOINING</label><select class="input" id="cs-join"><option value="request" ${st.joinMode === 'request' ? 'selected' : ''}>By request</option><option value="open" ${st.joinMode === 'open' ? 'selected' : ''}>Open to everyone</option></select></div>
        <div class="grow"><label class="field-label" style="margin-top:0">BASE BUILDING</label><select class="input" id="cs-build">${['leader', 'officers', 'members'].map((v) => `<option value="${v}" ${st.build === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="grow"><label class="field-label" style="margin-top:0">TAKE FROM STORAGE</label><select class="input" id="cs-store">${[['officers', 'officers'], ['members', 'members'], ['approval', 'members with approval']].map(([v, l]) => `<option value="${v}" ${st.storage === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="grow"><label class="field-label" style="margin-top:0">CLAN CHAT</label><select class="input" id="cs-chat"><option value="members" ${st.chat !== 'officers' ? 'selected' : ''}>Everyone can post</option><option value="officers" ${st.chat === 'officers' ? 'selected' : ''}>Officers only</option></select></div></div>
        <div class="row"><div><label class="field-label">COLOUR</label><input type="color" id="cs-col" value="${esc(c.logo.color)}"></div><div class="grow"><label class="field-label">LOGO</label><select class="input" id="cs-sym">${Object.entries(CLAN_SYMBOLS).map(([k, v]) => `<option value="${k}" ${c.logo.symbol === k ? 'selected' : ''}>${v} ${k}</option>`).join('')}</select></div></div>
        <label class="field-label">DESCRIPTION</label><input class="input" id="cs-desc" maxlength="200" value="${esc(c.desc || '')}">
        <div class="row" style="margin-top:14px;justify-content:space-between"><button class="btn-ghost danger" id="cs-disband">DISBAND CLAN</button><button class="btn-primary" id="cs-save">SAVE SETTINGS</button></div>`;
    }
    const xpPct = (c.xp / (c.level * 200)) * 100;
    return `<div class="row"><div class="emblem" style="background:${esc(c.logo.color)}">${CLAN_SYMBOLS[c.logo.symbol]}</div><div class="grow"><h3 style="margin:0">${esc(c.name)} <span class="muted">[${esc(c.tag)}]</span></h3><small class="muted">Level ${c.level} · ${c.xp}/${c.level * 200} XP · You are ${role.toUpperCase()} · founded ${new Date(c.created).toLocaleDateString()}</small><div class="pbar"><div style="width:${xpPct}%"></div></div><small>${esc(c.desc || '')}</small></div>
      ${lead ? '' : '<button class="btn-ghost danger" id="cl-leave">LEAVE</button>'}${lead && c.members.length === 1 ? '<button class="btn-ghost danger" id="cl-leave">LEAVE</button>' : ''}</div>
      <div class="tabs" style="margin-top:12px">${subs.map(([id, l]) => `<button class="tab ${sub === id ? 'active' : ''}" data-csub="${id}">${l}</button>`).join('')}</div><div style="margin-top:10px">${body}</div>`;
  }
  bind_clan(b) {
    const n = this.net, on = (id, f) => { const e = $('#' + id, b); if (e) e.onclick = f; };
    on('cl-create', async () => {
      const r = await this.call('clan_create', { name: $('#cl-name', b).value, tag: $('#cl-tag', b).value, desc: $('#cl-desc', b).value, logo: { color: $('#cl-col', b).value, symbol: $('#cl-sym', b).value } }, 'Clan created!');
      if (r) { n.clan = r; this.game.audio.sfx('reward'); this.render(); }
    });
    on('cl-search', async () => { this.cache.clanQ = $('#cl-q', b).value; this.cache.clans = null; this.render(); this.fetchTab(); });
    $$('[data-cjoin]', b).forEach((x) => (x.onclick = async () => { const r = await this.call('clan_join', { id: x.dataset.cjoin }); if (r) { if (r.requested) this.ui.toast('Join request sent', 'good'); else { n.clan = r; this.ui.toast(`Welcome to ${r.name}!`, 'good'); } this.render(); } }));
    $$('[data-cinv]', b).forEach((x) => (x.onclick = async () => { const r = await this.call('clan_invite_respond', { id: x.dataset.cinv, accept: !!x.dataset.ok }); if (r && r.id) { n.clan = r; this.ui.toast(`Welcome to ${r.name}!`, 'good'); } this.render(); }));
    $$('[data-csub]', b).forEach((x) => (x.onclick = () => { this.clanSub = x.dataset.csub; this.render(); }));
    on('ct-open', () => this.ui.territory.open()); // Part 18
    on('cl-leave', async () => { if (!confirm('Leave this clan?')) return; const r = await this.call('clan_leave', {}, 'You left the clan'); if (r) { n.clan = null; this.cache.clans = null; this.render(); this.fetchTab(); } });
    $$('[data-crole]', b).forEach((x) => (x.onclick = async () => { if (x.dataset.crole === 'leader' && !confirm(`Make ${x.dataset.name} the clan leader? You will become an officer.`)) return; await this.call('clan_role', { id: x.dataset.id, role: x.dataset.crole }, 'Role updated'); }));
    $$('[data-ckick]', b).forEach((x) => (x.onclick = async () => { if (confirm(`Kick ${x.dataset.name} from the clan?`)) await this.call('clan_kick', { id: x.dataset.ckick }, `${x.dataset.name} was removed`); }));
    on('cl-invite', () => { const id = $('#cl-inv', b).value, f = n.social.friends.find((y) => y.id === id); this.playerAction('clan_invite', id, f ? f.name : id); });
    $$('[data-ctake]', b).forEach((x) => (x.onclick = async () => {
      const s = n.clan.storage[+x.dataset.ctake], inv = this.game.inventory;
      if (this.ui.screen !== 'game') return this.ui.toast('Take items while playing — they go into your backpack', 'warn');
      if (!inv.bag.canAdd({ [s[0]]: s[1] })) return this.ui.toast('Inventory full', 'warn');
      const r = await this.call('clan_take', { index: +x.dataset.ctake, qty: s[1] });
      if (r) { inv.bag.addStack(makeStack(r.taken[0], r.taken[1], r.taken[2] ?? undefined, r.taken[3])); inv.changed(); inv.gained({ [r.taken[0]]: r.taken[1] }); this.ui.feedback({ [r.taken[0]]: r.taken[1] }); }
    }));
    // Part 23/24: clan economy
    $$('[data-creq]', b).forEach((x) => (x.onclick = async () => {
      const s = n.clan.storage[+x.dataset.creq]; if (!s) return;
      const q = Math.floor(+prompt(`Request how many ${ITEMS[s[0]].name}? (max ${s[1]})`, String(s[1])) || 0);
      if (q > 0) await this.call('clan_request_take', { item: s[0], qty: Math.min(q, s[1]) }, 'Request sent to the officers');
    }));
    $$('[data-cappr]', b).forEach((x) => (x.onclick = () => this.call('clan_approve', { id: x.dataset.cappr, ok: !!x.dataset.ok }, x.dataset.ok ? 'Approved — sent to their mailbox' : 'Request declined')));
    const txid = () => 'tx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    on('ce-depgo', async () => {
      const amt = Math.floor(+$('#ce-dep', b).value) || 0, cur = this.game.currency;
      if (amt < 1 || cur.balance('coins') < amt) return this.ui.toast(`You have ${cur.balance('coins')} coins`, 'warn');
      await n.syncNow();
      const r = await this.call('clan_treasury', { op: 'deposit', coins: amt, tx: txid() });
      if (r && r.ok && !r.duplicate) { cur.spend('coins', amt, 'clan', `Clan treasury (server)`); this.game.save.saveProfile(); this.ui.toast(`Added ${amt} coins to the treasury`, 'good'); }
    });
    on('ce-paygo', async () => { const amt = Math.floor(+$('#ce-pay', b).value) || 0; if (amt > 0 && confirm(`Pay ${amt} coins from the treasury?`)) await this.call('clan_treasury', { op: 'pay', coins: amt, to: $('#ce-to', b).value, tx: txid() }, 'Paid — the coins are in their mailbox'); });
    $$('#ce-dep, #ce-pay', b).forEach((i) => (i.onkeydown = (e) => e.stopPropagation()));
    on('cd-go', async () => {
      const item = $('#cd-item', b).value, qty = Math.floor(+$('#cd-qty', b).value) || 1, inv = this.game.inventory;
      if (inv.count(item) < qty) return this.ui.toast('You do not have that many', 'warn');
      const r = await this.call('clan_donate', { items: { [item]: qty }, frs: PERISH[item] ? { [item]: inv.bag.freshOf(item, qty) } : undefined });
      // items leave the backpack only after the server confirmed the donation
      if (r && r.ok) { inv.consume(r.items); this.ui.toast(`Donated ${qty}× ${ITEMS[item].name} to the clan`, 'good'); }
    });
    on('cb-open', async () => { const r = await this.call('room_create', { name: `${n.clan.name} Base`, visibility: 'private', maxPlayers: 8, mode: 'clanbase' }, 'Clan base room created — invite clan mates or start'); if (r) { n.room = r; this.tab = 'play'; this.render(); } });
    $$('[data-cdec]', b).forEach((x) => (x.onclick = () => this.call('clan_decide', { id: x.dataset.cdec, accept: !!x.dataset.ok }, x.dataset.ok ? 'Member approved' : 'Request declined')));
    on('cc-open', () => { this.tab = 'chat'; this.chatUI.view('clan'); this.render(); });
    const sendClan = async () => { const i = $('#cc-text', b), t = i.value.trim(); if (!t) return; if (await this.sendChat(t, 'clan')) { const j = $('#cc-text'); if (j) { j.value = ''; j.focus(); } } };
    on('cc-send', sendClan);
    const cc = $('#cc-text', b); if (cc) { cc.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') sendClan(); }; const h = $('#clan-chat', b); h.scrollTop = h.scrollHeight; this._bindNames(h); }
    on('cs-save', async () => { const r = await this.call('clan_settings', { joinMode: $('#cs-join', b).value, build: $('#cs-build', b).value, storage: $('#cs-store', b).value, chat: $('#cs-chat', b).value, desc: $('#cs-desc', b).value, logo: { color: $('#cs-col', b).value, symbol: $('#cs-sym', b).value } }, 'Clan settings saved'); if (r) { n.clan = r; this.render(); } });
    on('cs-disband', async () => { if (!confirm('Disband the clan permanently? Clan storage will be lost.')) return; const r = await this.call('clan_disband', {}, 'Clan disbanded'); if (r) { n.clan = null; this.clanSub = 'members'; this.render(); this.fetchTab(); } });
  }

  /* ------------------------------------------------ TEAM */
  tab_team() {
    const n = this.net, t = n.team;
    if (!t) return `<div class="empty-state"><div class="big-ico">🤝</div><h3>You are not in a team</h3><p class="muted">Teams are small groups (up to 6) for this play session, with a private team chat. Invite online players (their privacy settings decide who can invite them).</p><button class="btn-primary" id="tm-create">CREATE TEAM</button></div>`;
    const lead = t.leader === n.me.id, canInvite = lead || (t.settings || {}).invite === 'members';
    const avail = (n.social.friends || []).filter((f) => f.online && !t.members.some((m) => m.id === f.id));
    return `<div class="row between"><div class="sub-title">TEAM MEMBERS (${t.members.length}/6)</div><button class="btn-sm" id="tm-chat">💬 TEAM CHAT${this.chatUI.unread.team ? ` <i class="badge">${this.chatUI.unread.team}</i>` : ''}</button></div>
      <div class="list">${t.members.map((m) => `<div class="li">${this.avatar(m)}<div class="grow"><b>${esc(m.name)}${m.id === t.leader ? ' <span class="tag">LEADER</span>' : ''}${m.id === n.me.id ? ' <span class="muted">(you)</span>' : ''}</b><small>Lv ${m.level} · ${m.online ? '<span class="good">Online</span>' : 'Disconnected'}</small></div>${m.id !== n.me.id ? this.pBtn('profile', m, 'PROFILE') + this.pBtn('pm', m, 'MESSAGE') : ''}${lead && m.id !== n.me.id ? `<button class="btn-sm" data-tlead="${esc(m.id)}" data-name="${esc(m.name)}">MAKE LEADER</button>` + this.pBtn('kick_team', m, 'REMOVE', 'danger') : ''}</div>`).join('')}</div>
      ${t.invited.length ? `<p class="muted small">Invited, waiting for an answer: ${t.invited.map((x) => esc(x.name)).join(', ')}</p>` : ''}
      ${canInvite ? `<div class="row" style="margin-top:10px">${avail.length ? `<select class="input" id="tm-inv" style="width:220px">${avail.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select><button class="btn-sm" id="tm-invite">INVITE FRIEND</button>` : '<span class="muted small">No online friends to invite.</span>'}<input class="input" id="tm-id" maxlength="12" placeholder="…or player ID" style="width:140px"><button class="btn-sm" id="tm-invid">INVITE</button></div>` : '<p class="muted small">Only the leader can invite new members.</p>'}
      ${lead ? `<div class="row" style="margin-top:10px"><label class="field-label" style="margin:0">WHO CAN INVITE</label><select class="input" id="tm-perm" style="width:200px"><option value="leader" ${(t.settings || {}).invite !== 'members' ? 'selected' : ''}>Leader only</option><option value="members" ${(t.settings || {}).invite === 'members' ? 'selected' : ''}>All members</option></select></div>` : ''}
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn-ghost danger" id="tm-leave">LEAVE TEAM</button></div>`;
  }
  bind_team(b) {
    const on = (id, f) => { const e = $('#' + id, b); if (e) e.onclick = f; };
    on('tm-create', async () => { const r = await this.call('team_create', {}, 'Team created'); if (r) { this.net.team = r; this.render(); } });
    on('tm-invite', () => { const id = $('#tm-inv', b).value, f = this.net.social.friends.find((x) => x.id === id); this.playerAction('team', id, f ? f.name : id); });
    on('tm-invid', () => { const id = $('#tm-id', b).value.trim().toUpperCase(); if (id) this.playerAction('team', id, id); });
    on('tm-leave', async () => { const r = await this.call('team_leave', {}, 'You left the team'); if (r) { this.net.team = null; this.render(); } });
    on('tm-chat', () => { this.tab = 'chat'; this.chatUI.view('team'); this.render(); });
    const pm = $('#tm-perm', b); if (pm) pm.onchange = async () => { const r = await this.call('team_settings', { invite: pm.value }, 'Team setting saved'); if (r) { this.net.team = r; this.render(); } };
    $$('[data-tlead]', b).forEach((x) => (x.onclick = async () => { if (!confirm(`Make ${x.dataset.name} the team leader?`)) return; const r = await this.call('team_promote', { id: x.dataset.tlead }, 'Leadership handed over'); if (r) { this.net.team = r; this.render(); } }));
    const ti = $('#tm-id', b); if (ti) ti.onkeydown = (e) => e.stopPropagation();
  }

  /* ------------------------------------------------ WORLD permissions */
  tab_world() {
    const mp = this.game.mp, w = mp.world;
    if (!mp.inWorld || !w) return '<div class="empty-state"><p class="muted">You are not in a shared world.</p></div>';
    const owner = w.myRole === 'owner' && w.ownerType === 'player';
    const room = this.net.room;
    const others = room ? room.players.filter((p) => p.id !== this.net.me.id) : [];
    const lvl = (id) => (w.allowed || {})[id] || (owner ? 'default' : '');
    return `<h3 style="margin-top:0">${esc(w.name)}</h3><div class="muted small">${w.ownerType === 'clan' ? 'Clan base' : 'Player world'} · Your role: <b>${esc(w.myRole)}</b> · Build: ${w.canBuild ? '<span class="good">allowed</span>' : '<span class="warn">not allowed</span>'} · Storage: ${w.canStorage ? '<span class="good">allowed</span>' : '<span class="warn">not allowed</span>'}</div>
      <p class="small">The world, its structures, storage boxes and harvested resources are saved on the server and persist between sessions. Your own character, backpack and stats are saved on this device.</p>
      ${owner ? `<div class="sub-title">WHO MAY ENTER</div><select class="input" id="wa-access" style="width:260px"><option value="private">Only people I allow</option><option value="friends">Friends</option><option value="public">Anyone in my rooms</option></select>
      <div class="sub-title" style="margin-top:14px">PLAYERS IN THIS WORLD</div><div class="list">${others.map((p) => `<div class="li">${this.avatar({ ...p, online: p.connected })}<div class="grow"><b>${esc(p.name)}</b><small>Permission: ${esc(lvl(p.id))}</small></div>${this.pBtn('perm_build', p, 'CAN BUILD')}${this.pBtn('perm_visit', p, 'VISITOR')}${this.pBtn('perm_none', p, 'RESET')}</div>`).join('') || '<div class="li muted">Nobody else is here right now.</div>'}</div>`
      : `<p class="muted">Only the world owner can change permissions${w.ownerType === 'clan' ? ' (clan base rules are set by the clan leader in Clan → Settings)' : ''}.</p>`}`;
  }
  bind_world(b) {
    const s = $('#wa-access', b);
    if (s) { s.value = this.game.mp.world.access; s.onchange = () => this.call('world_access', { access: s.value }, 'World access updated'); }
  }

  /* ------------------------------------------------ TRADE (player to player) */
  openTradeOffer(id, name) { this.tradeTo = { id, name }; this.tradeItems = {}; this.open('trade'); }
  tab_trade() {
    const t = this.tradeTo, inv = this.game.inventory;
    if (!t) return '<p class="muted">Choose a player to trade with.</p>';
    if (!this.game.mp.inWorld) return '<p class="muted">Trading happens inside a shared world.</p>';
    const own = {};
    for (const s of inv.bag.slots) if (s) own[s.id] = (own[s.id] || 0) + s.qty;
    const sel = this.tradeItems;
    return `<h3 style="margin-top:0">Offer items to ${esc(t.name)}</h3><p class="muted small">Selected items are held (escrowed) until ${esc(t.name)} accepts. If they decline, or don't answer within 2 minutes, the items come back to you.</p>
      <div class="trade-pick">${Object.entries(own).map(([k, v]) => `<div class="tr-row"><img src="${this.ui.icon(k)}" alt=""><div class="grow"><b>${esc(ITEMS[k].name)}</b><small>You have ${v}</small></div><input type="number" class="input qty" min="0" max="${v}" value="${sel[k] || 0}" data-ti="${k}"></div>`).join('') || '<p class="muted">Your backpack is empty.</p>'}</div>
      <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn-ghost" id="tr-cancel">CANCEL</button><button class="btn-primary" id="tr-send">SEND OFFER</button></div>`;
  }
  bind_trade(b) {
    $$('[data-ti]', b).forEach((x) => (x.oninput = () => { const v = Math.max(0, Math.min(+x.max, Math.floor(+x.value) || 0)); if (v) this.tradeItems[x.dataset.ti] = v; else delete this.tradeItems[x.dataset.ti]; }));
    const c = $('#tr-cancel', b); if (c) c.onclick = () => { this.tab = 'play'; this.ui.closeWindow(); };
    const s = $('#tr-send', b); if (s) s.onclick = async () => {
      if (!Object.keys(this.tradeItems).length) return this.ui.toast('Choose at least one item', 'warn');
      const lines = Object.entries(this.tradeItems).map(([k, v]) => `${v}× ${ITEMS[k].name}`).join(', ');
      if (!confirm(`Offer ${lines} to ${this.tradeTo.name}?`)) return;
      await this.game.mp.offerTrade(this.tradeTo.id, { ...this.tradeItems });
      this.tab = 'play'; this.ui.closeWindow();
    };
  }
  showTradeOffer(d) {
    const lines = Object.entries(d.items).map(([k, v]) => `<span><img src="${this.ui.icon(k)}" alt="">${v} ${esc(ITEMS[k].name)}</span>`).join('');
    this.notifyCard(`⇄ <b>${esc(d.name)}</b> offers you:<div class="bd-cost" style="justify-content:flex-start">${lines}</div>`, [['ACCEPT', () => this.game.mp.respondTrade(d, true)], ['DECLINE', () => this.game.mp.respondTrade(d, false)]], 110000);
  }

  /* ------------------------------------------------ invites & notification cards */
  showInvite(d) {
    const n = this.net;
    if (d.kind === 'room') this.notifyCard(`🌐 <b>${esc(d.from)}</b> invited you to <b>${esc(d.name)}</b>`, [['JOIN', () => this.joinRoom({ id: d.room, code: d.code })], ['LATER', null]]);
    else if (d.kind === 'team') this.notifyCard(`🤝 <b>${esc(d.from)}</b> invited you to their team`, [['ACCEPT', async () => { const r = await this.call('team_respond', { id: d.team, accept: true }, 'Joined the team'); if (r) n.team = r; }], ['DECLINE', () => this.call('team_respond', { id: d.team, accept: false })]]);
    else if (d.kind === 'clan') this.notifyCard(`🛡 <b>${esc(d.from)}</b> invited you to clan <b>${esc(d.clan.name)}</b> [${esc(d.clan.tag)}]`, [['ACCEPT', async () => { const r = await this.call('clan_invite_respond', { id: d.clan.id, accept: true }); if (r && r.id) { n.clan = r; this.ui.toast(`Welcome to ${r.name}!`, 'good'); } }], ['DECLINE', () => this.call('clan_invite_respond', { id: d.clan.id, accept: false })]]);
    this.game.audio.sfx('reward');
  }
  notifyCard(html, buttons, ttl = 30000) {
    let box = $('#notify-cards');
    if (!box) { box = document.createElement('div'); box.id = 'notify-cards'; document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'notify-card';
    const keys = ['Y', 'N'];
    el.innerHTML = `<div>${html}</div><div class="row">${buttons.map(([l], i) => `<button class="btn-sm" data-nb="${i}">${l}${i < 2 ? ` <kbd>${keys[i]}</kbd>` : ''}</button>`).join('')}</div>`;
    box.appendChild(el);
    const card = { el, buttons };
    this.cards = this.cards || [];
    this.cards.push(card);
    const close = () => { el.remove(); this.cards = this.cards.filter((c) => c !== card); };
    card.answer = (i) => { const f = buttons[i] && buttons[i][1]; close(); if (f) f(); };
    $$('[data-nb]', el).forEach((b) => (b.onclick = () => card.answer(+b.dataset.nb)));
    setTimeout(close, ttl);
  }
  /* keyboard answer for the oldest card (Y / N) — works while the mouse is captured in-game */
  answerCard(i) { const c = this.cards && this.cards[0]; if (!c) return false; c.answer(i); return true; }
  get hasCards() { return !!(this.cards && this.cards.length); }

  /* ------------------------------------------------ CHAT */
  chatLine(m, withActions) {
    const time = new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const ch = m.channel === 'private' ? (m.from === (this.net.me && this.net.me.id) ? `PM → ${esc(m.toName || '')}` : 'PM') : CHANNEL_LABEL[m.channel] || m.channel;
    const mine = this.net.me && m.from === this.net.me.id;
    return `<div class="chat-line ch-${m.channel} ${m.deleted ? 'deleted' : ''}"><small>${time}</small> <i>[${ch}]</i> <b class="${mine ? '' : 'who'}" data-cw="${esc(m.from || '')}" data-cn="${esc(m.name || '')}" data-mid="${esc(m.id || '')}" data-mch="${esc(m.channel)}" data-mwith="${esc(m.channel === 'private' ? (mine ? m.to : m.from) : '')}">${esc(m.name || 'System')}</b>: <span translate="no">${esc(m.text)}</span></div>`;
  }
  addChat(m) {
    // ChatUI keeps every channel (deduplicated by message id); the overlay shows the most recent lines
    if (!this.chatUI.receive(m)) return;
    this.chat.push(m);
    if (this.chat.length > 200) this.chat.shift();
    this.updateBadge();
    this.renderChatLog();
    if (this.isOpen && (this.tab === 'chat' || (this.tab === 'clan' && m.channel === 'clan'))) this.refresh();
  }
  updateBadge() {
    const b = $('#hud-social-badge');
    const u = this.chatUI ? this.chatUI.totalUnread() : 0;
    if (b) { b.textContent = u || ''; b.classList.toggle('hidden', !u); }
    if (this.ui.notify) this.ui.notify.badge();
    const st = $('#hud-social');
    if (st) st.dataset.net = this.net.status;
    const lb = $('#lobby-net');
    if (lb) { lb.dataset.net = this.net.status; lb.textContent = { online: '● ONLINE', connecting: '◌ CONNECTING', reconnecting: '◌ RECONNECTING', offline: '○ OFFLINE', error: '○ SERVER UNAVAILABLE' }[this.net.status]; }
  }
  tab_chat() { return this.chatUI.html(); }
  bind_chat(b) { this.chatUI.bind(b); }
  tab_notifs() { return this.ui.notify.html(); }
  bind_notifs(b) { this.ui.notify.bind(b); }
  channelSelect(prefix) {
    const chs = [['global', 'Global'], ['local', 'Local'], ['team', 'Team'], ['clan', 'Clan']];
    if (this.pmTo) chs.push(['private', `PM ${this.pmTo.name}`]);
    return `<select class="input" id="${prefix}-ch" style="width:150px">${chs.map(([v, l]) => `<option value="${v}" ${this.channel === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  }
  async sendChat(text, channel) {
    text = (text || '').trim();
    if (!text) return false;
    if (!this.net.online) { this.ui.toast('Chat is unavailable — not connected to a server', 'warn'); return false; }
    this.channel = channel;
    const d = { channel, text };
    if (channel === 'private') { if (!this.pmTo) return false; d.to = this.pmTo.id; }
    try { const r = await this.net.request('chat', d); if (r && r.msg) this.addChat(r.msg); return true; }
    catch (e) { this.ui.toast(e.message, 'warn'); this.game.audio.sfx('error'); return false; }
  }
  _bindNames(root) {
    $$('[data-cw]', root).forEach((x) => (x.onclick = (e) => {
      const id = x.dataset.cw, name = x.dataset.cn;
      if (!id || (this.net.me && id === this.net.me.id)) return;
      e.stopPropagation();
      this._menuMsg = x.dataset.mid ? { id: x.dataset.mid, ch: x.dataset.mch, w: x.dataset.mwith || null } : null;
      this.nameMenu(id, name, e.clientX, e.clientY);
    }));
  }
  nameMenu(id, name, x, y) {
    let m = $('#name-menu');
    if (!m) { m = document.createElement('div'); m.id = 'name-menu'; document.body.appendChild(m); document.addEventListener('click', () => m.classList.add('hidden')); }
    m.classList.remove('hidden');
    m.style.left = x + 'px'; m.style.top = y + 'px';
    const n = this.net, s = n.social || { friends: [], requestsOut: [] }, isFriend = s.friends.some((f) => f.id === id), fr = s.friends.find((f) => f.id === id);
    const acts = [['profile', 'View profile'], ['pm', 'Send message'], ...(isFriend ? [] : s.requestsOut.some((f) => f.id === id) ? [] : [['add', 'Add friend']]), ['team', 'Invite to team'],
      ...(n.clan && ['leader', 'officer'].includes(n.clan.myRole) && !n.clan.members.some((x) => x.id === id) ? [['clan_invite', 'Invite to clan']] : []), ...(fr && fr.online ? [['join', 'Join their world']] : []),
      ['mute', this.isMuted(id) ? 'Unmute' : 'Mute'], ['block', 'Block'], ['report', 'Report player'], ...(this._menuMsg ? [['report_msg', 'Report this message']] : [])];
    m.innerHTML = `<b>${esc(name)}</b>` + acts.map(([a, l]) => `<button data-pa="${a}" data-id="${esc(id)}" data-name="${esc(name)}">${l}</button>`).join('');
    const msg = this._menuMsg; this._menuMsg = null;
    $$('[data-pa]', m).forEach((b) => (b.onclick = (e) => {
      e.stopPropagation(); m.classList.add('hidden');
      const a = b.dataset.pa;
      if (a === 'report_msg') { if (!this.isOpen) this.ui.openWin('panel-social'); this.chatUI.reportMessage(msg.id, msg.ch, msg.w, name); return; }
      if (this.ui.screen === 'game' && ['profile', 'add', 'report', 'block'].includes(a)) this.open('profile', { view: id });
      this.playerAction(a, b.dataset.id, b.dataset.name);
    }));
  }
  /* in-game chat overlay */
  _chatOverlay() {
    const g = document.getElementById('scr-game');
    if (!g || $('#chat-box')) return;
    const el = document.createElement('div');
    el.id = 'chat-box';
    el.innerHTML = `<div id="chat-log"></div><div id="chat-input" class="hidden"><select id="ci-ch"></select><input id="ci-text" maxlength="200" placeholder="Enter = send · Esc = close"></div>`;
    g.appendChild(el);
    const input = $('#ci-text', el);
    input.onkeydown = async (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { this.closeChatInput(); e.preventDefault(); }
      else if (e.key === 'Enter') { const ok = await this.sendChat(input.value, $('#ci-ch').value); if (ok) input.value = ''; this.closeChatInput(); }
    };
  }
  get chatInputOpen() { return !$('#chat-input').classList.contains('hidden'); }
  openChatInput() {
    if (!this.net.online) { this.ui.toast('Chat needs the multiplayer server (offline)', 'warn'); return; }
    const box = $('#chat-input');
    $('#ci-ch').innerHTML = this.channelSelect('x').replace(/^<select[^>]*>|<\/select>$/g, '');
    $('#ci-ch').value = this.channel;
    box.classList.remove('hidden');
    $('#chat-box').classList.add('active');
    this.game.releasePointer();
    this.game.input.down.clear();
    setTimeout(() => $('#ci-text').focus(), 0);
    this.renderChatLog();
  }
  closeChatInput() {
    $('#chat-input').classList.add('hidden');
    $('#chat-box').classList.remove('active');
    $('#ci-text').blur();
    this.game.input.down.clear();
    this.game.input.justPressed.clear();
    this.renderChatLog();
  }
  renderChatLog() {
    const log = $('#chat-log');
    if (!log) return;
    const open = this.chatInputOpen;
    const items = this.chat.slice(open ? -14 : -6).filter((m) => open || Date.now() - m.at < 20000);
    log.innerHTML = items.map((m) => this.chatLine(m)).join('');
    this._bindNames(log);
    clearTimeout(this._fade);
    if (!open && items.length) this._fade = setTimeout(() => this.renderChatLog(), 5000);
  }
}

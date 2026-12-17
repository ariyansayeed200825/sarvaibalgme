/* =========================================================
   ChatUI (Part 11): the chat system shown in the Social window
   (CHAT tab) — Global, Local, Team, Clan and Private channels.
   Messages come only from the server: live pushes plus stored,
   paginated history (chat_history). Every message has an id, so
   live pushes and loaded history never duplicate. Private
   conversations list unread counts (pm_list / pm_read) and work
   while the other player is offline. Local chat shows who is in
   range. Names open the player menu; messages can be reported.
   ========================================================= */
const CHAT_CHANNELS = [['global', '🌐 GLOBAL'], ['local', '📍 LOCAL'], ['team', '🤝 TEAM'], ['clan', '🛡 CLAN'], ['private', '✉ PRIVATE']];
class ChatUI {
  constructor(social) {
    this.s = social; this.ui = social.ui; this.game = social.game;
    this.reset();
  }
  get net() { return this.game.net; }
  reset() {
    this.store = { global: [], local: [], team: [], clan: [] };
    this.pm = {}; // other player id -> messages
    this.ids = new Set();
    this.unread = { global: 0, local: 0, team: 0, clan: 0, private: 0 };
    this.loaded = {}; this.more = {}; this.loading = {};
    this.convos = null; this.pmWith = null; this.nearby = null;
    this.ch = this.ch || 'global';
  }
  me() { return this.net.me && this.net.me.id; }
  otherOf(m) { return m.from === this.me() ? m.to : m.from; }
  listFor(ch, w) { return ch === 'private' ? (this.pm[w] = this.pm[w] || []) : this.store[ch]; }
  hidden(m) { const s = this.net.social; return m.from !== this.me() && !!s && ((s.blocked || []).some((b) => b.id === m.from) || (s.muted || []).some((b) => b.id === m.from)); }
  /* live message from the server */
  receive(m) {
    if (!m || !m.id || this.ids.has(m.id) || !this.store[m.channel] && m.channel !== 'private') return false;
    if (this.hidden(m)) return false;
    this.ids.add(m.id);
    const list = this.listFor(m.channel, m.channel === 'private' ? this.otherOf(m) : null);
    list.push(m);
    if (list.length > 400) list.splice(0, list.length - 400);
    const viewing = this.s.isOpen && this.s.tab === 'chat' && this.ch === m.channel && (m.channel !== 'private' || this.pmWith === this.otherOf(m));
    if (m.from !== this.me()) {
      if (!viewing) this.unread[m.channel]++;
      else if (m.channel === 'private') this.markRead(m.from);
    }
    if (m.channel === 'private' && this.convos) {
      const o = this.otherOf(m), c = this.convos.find((x) => x.id === o);
      if (c) { c.last = { text: m.text, at: m.at, from: m.from }; if (!viewing && m.from !== this.me()) c.unread++; this.convos.sort((a, b) => b.last.at - a.last.at); }
      else this.convos = null; // new conversation: reload the list next time
    }
    return true;
  }
  removed(id) {
    for (const l of [...Object.values(this.store), ...Object.values(this.pm)]) for (const m of l) if (m.id === id) { m.deleted = true; m.text = '[message removed by a moderator]'; }
  }
  totalUnread() { return Object.values(this.unread).reduce((a, b) => a + b, 0); }
  /* older messages from the server (paginated; inserted before what we have, without duplicates) */
  async loadOlder(ch, w, first) {
    const key = ch + (w || '');
    if (this.loading[key] || !this.net.online || ch === 'local') return;
    this.loading[key] = true; this.redraw();
    try {
      const list = this.listFor(ch, w), before = first ? null : list.length ? list[0].id : null;
      const r = await this.net.request('chat_history', { channel: ch, with: w, before });
      const fresh = r.msgs.filter((m) => !this.ids.has(m.id) && !this.hidden(m));
      fresh.forEach((m) => this.ids.add(m.id));
      list.unshift(...fresh);
      list.sort((a, b) => a.at - b.at);
      this.more[key] = r.more; this.loaded[key] = true;
    } catch (e) { this.err = e.message; }
    this.loading[key] = false; this.redraw(!first);
  }
  async loadConvos() {
    if (!this.net.online) return;
    try { this.convos = await this.net.request('pm_list'); this.unread.private = this.convos.reduce((a, c) => a + c.unread, 0); } catch (e) { this.err = e.message; }
    this.redraw();
  }
  async markRead(id) {
    try { const r = await this.net.request('pm_read', { with: id }); this.net.pmUnread = r.unread; } catch (e) { /* offline */ }
    const c = this.convos && this.convos.find((x) => x.id === id);
    if (c) c.unread = 0;
    this.unread.private = this.convos ? this.convos.reduce((a, x) => a + x.unread, 0) : 0;
    this.s.updateBadge();
  }
  async loadNearby() { try { this.nearby = await this.net.request('nearby_players'); } catch (e) { this.nearby = { players: [], range: 40, error: e.message }; } this.redraw(); }
  /* opened a channel: clear its unread count and fetch what is needed */
  view(ch, w) {
    this.ch = ch;
    if (ch === 'private') { if (w !== undefined) this.pmWith = w; if (!this.convos) this.loadConvos(); if (this.pmWith) { if (!this.loaded['private' + this.pmWith]) this.loadOlder('private', this.pmWith, true); this.markRead(this.pmWith); } }
    else { this.unread[ch] = 0; if (!this.loaded[ch] && ch !== 'local') this.loadOlder(ch, null, true); if (ch === 'local') this.loadNearby(); }
    this.s.updateBadge();
  }
  redraw(keepScroll) {
    if (!this.s.isOpen) return;
    const box = $('#chat-msgs'), prev = box ? box.scrollHeight - box.scrollTop : 0;
    this.s.refresh();
    if (keepScroll) setTimeout(() => { const b = $('#chat-msgs'); if (b) b.scrollTop = b.scrollHeight - prev; }, 80);
  }
  /* ---------------- rendering ---------------- */
  line(m) {
    const mine = m.from === this.me(), t = new Date(m.at), sameDay = new Date().toDateString() === t.toDateString();
    const time = sameDay ? t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : t.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const av = `<div class="avatar sm" style="background:${esc(m.avatar || '#2a9fd6')}">${esc((m.name || '?').charAt(0).toUpperCase())}</div>`;
    const title = m.title && ACHIEVEMENT_NAME(m.title) ? `<span class="chat-title">${esc(ACHIEVEMENT_NAME(m.title))}</span>` : '';
    return `<div class="cmsg ${mine ? 'mine' : ''} ${m.deleted ? 'deleted' : ''}" data-mid="${esc(m.id)}">${av}<div class="cbody"><div class="chead"><b class="${mine ? '' : 'who'}" data-cw="${esc(m.from)}" data-cn="${esc(m.name)}" data-mid="${esc(m.id)}" data-mch="${esc(m.channel)}" data-mwith="${esc(m.channel === 'private' ? this.otherOf(m) : '')}" translate="no">${esc(m.name)}</b>${title}<small>${time}${m.channel === 'local' && m.range ? ` · within ${m.range} m` : ''}</small>${!mine && !m.deleted ? `<button class="cact" title="Report message" data-rmsg="${esc(m.id)}" data-mch="${esc(m.channel)}" data-mwith="${esc(m.channel === 'private' ? this.otherOf(m) : '')}" data-name="${esc(m.name)}">⚑</button>` : ''}</div><div class="ctext" translate="no">${esc(m.text)}</div></div></div>`;
  }
  msgsHtml(ch, w) {
    const key = ch + (w || ''), list = this.listFor(ch, w);
    const top = ch === 'local' ? '<div class="muted small c-note">Local chat is live only — it is not stored on the server.</div>'
      : this.loading[key] ? '<div class="muted small c-note"><span class="spinner"></span> Loading messages…</div>'
        : this.more[key] ? '<button class="btn-sm c-older" id="chat-older">↑ LOAD OLDER MESSAGES</button>' : this.loaded[key] ? '<div class="muted small c-note">Beginning of the conversation</div>' : '';
    return `<div class="chat-msgs" id="chat-msgs">${top}${list.map((m) => this.line(m)).join('') || (this.loading[key] ? '' : `<p class="muted c-empty">${this.emptyText(ch)}</p>`)}</div>`;
  }
  emptyText(ch) { return { global: 'No messages yet. Everyone connected to this server can read Global chat.', local: 'Nobody nearby has said anything yet.', team: 'No team messages yet.', clan: 'No clan messages yet.', private: 'No messages yet. Say hello!' }[ch]; }
  html() {
    const n = this.net, ch = this.ch, cfg = n.chatConfig || {};
    const tabs = CHAT_CHANNELS.map(([id, l]) => `<button class="tab ${ch === id ? 'active' : ''}" data-chch="${id}">${l}${this.unread[id] ? ` <i class="badge">${this.unread[id]}</i>` : ''}</button>`).join('');
    if (!n.online) return `<div class="tabs">${tabs}</div><div class="empty-state"><div class="big-ico">💬</div><h3>Chat needs the multiplayer server</h3><p class="muted">There are no offline or simulated messages. Connect to a server (top of this window) to chat.</p></div>`;
    let side = '', main = '', canSend = true, ph = 'Type a message';
    if (ch === 'global') { if (cfg.global === false) { canSend = false; ph = 'Global chat is disabled on this server'; } main = this.msgsHtml('global'); side = `<div class="sub-title">GLOBAL</div><p class="muted small">Everyone on this server.${cfg.slowMode ? ` Slow mode: one message every ${cfg.slowMode} s.` : ''}</p>`; }
    else if (ch === 'local') {
      const nb = this.nearby;
      main = this.msgsHtml('local');
      side = `<div class="sub-title">NEARBY (${nb ? nb.players.length : '…'})</div><p class="muted small">Range ${nb ? nb.range : cfg.localRange || 40} m${nb && !nb.inWorld ? ' · lobby room: everyone in your room' : ''}</p><div class="list">${!nb ? '<span class="spinner"></span>' : nb.error ? `<p class="muted small">${esc(nb.error)}</p>` : nb.players.length ? nb.players.map((p) => `<div class="li sm"><b class="who" data-cw="${esc(p.id)}" data-cn="${esc(p.name)}">${esc(p.name)}</b><small>${p.dist === null ? 'in room' : p.dist + ' m'}</small></div>`).join('') : '<p class="muted small">Nobody is in range.</p>'}</div><button class="btn-sm" id="chat-nearby">↻ REFRESH</button>`;
      if (!n.room) { canSend = false; ph = 'Join a room or shared world to use local chat'; }
    } else if (ch === 'team') {
      const t = n.team;
      if (!t) { canSend = false; ph = 'You are not in a team'; main = `<div class="empty-state"><p class="muted">Create or join a team to use team chat.</p><button class="btn-sm" id="chat-goteam">OPEN TEAMS</button></div>`; }
      else { main = this.msgsHtml('team'); side = `<div class="sub-title">TEAM (${t.members.length}/6)</div><div class="list">${t.members.map((m) => `<div class="li sm"><b class="who" data-cw="${esc(m.id)}" data-cn="${esc(m.name)}">${esc(m.name)}</b><small>${m.id === t.leader ? 'LEADER' : 'member'}${m.online ? '' : ' · offline'}</small></div>`).join('')}</div>`; }
    } else if (ch === 'clan') {
      const c = n.clan;
      if (!c) { canSend = false; ph = 'You are not in a clan'; main = `<div class="empty-state"><p class="muted">Join or create a clan to use clan chat.</p><button class="btn-sm" id="chat-goclan">OPEN CLANS</button></div>`; }
      else {
        if (c.settings.chat === 'officers' && c.myRole === 'member') { canSend = false; ph = 'Only officers can post in this clan'; }
        main = this.msgsHtml('clan');
        side = `<div class="sub-title">${esc(c.name)} [${esc(c.tag)}]</div><div class="list">${c.members.slice().sort((a, b) => b.online - a.online).map((m) => `<div class="li sm"><b class="who" data-cw="${esc(m.id)}" data-cn="${esc(m.name)}">${esc(m.name)}</b><small>${m.role}${m.online ? ' · <span class="good">online</span>' : ''}</small></div>`).join('')}</div>`;
      }
    } else if (ch === 'private') {
      const cv = this.convos, w = this.pmWith;
      side = `<div class="row"><input class="input" id="pm-q" maxlength="20" placeholder="Find a player" value="${esc(this.pmQ || '')}"><button class="btn-sm" id="pm-find">🔍</button></div>
        ${this.pmRes ? `<div class="list">${this.pmRes.length ? this.pmRes.map((p) => `<div class="li sm click" data-pmopen="${esc(p.id)}" data-pmname="${esc(p.name)}"><b>${esc(p.name)}</b><small>${p.online ? 'online' : 'offline'}</small></div>`).join('') : '<p class="muted small">No players found.</p>'}</div>` : ''}
        <div class="sub-title">CONVERSATIONS</div><div class="list conv-list">${!cv ? '<span class="spinner"></span>' : cv.length ? cv.map((c) => `<div class="li sm click ${c.id === w ? 'sel' : ''}" data-pmopen="${esc(c.id)}" data-pmname="${esc(c.name)}"><div class="grow"><b>${c.online ? '🟢 ' : ''}${esc(c.name)}</b><small>${c.last.from === this.me() ? 'You: ' : ''}${esc(c.last.text.slice(0, 34))}</small></div>${c.unread ? `<i class="badge">${c.unread}</i>` : ''}</div>`).join('') : '<p class="muted small">No conversations yet.</p>'}</div>`;
      if (!w) { canSend = false; ph = 'Choose a conversation or find a player'; main = '<div class="empty-state"><p class="muted">Select a conversation on the left, or search for a player to start one. Messages are delivered even if they are offline.</p></div>'; }
      else { const c = cv && cv.find((x) => x.id === w), name = (c && c.name) || this.pmName || w; main = `<div class="row between conv-head"><b class="who" data-cw="${esc(w)}" data-cn="${esc(name)}">✉ ${esc(name)}</b><small class="muted">${c && c.online ? 'online' : 'offline — they will see it later'}</small></div>` + this.msgsHtml('private', w); }
    }
    return `<div class="tabs chat-tabs">${tabs}</div><div class="chat-layout"><div class="chat-main">${main}
      <div class="row chat-send"><input class="input" id="chat-text" maxlength="200" placeholder="${esc(ph)}" ${canSend ? '' : 'disabled'}><button class="btn-sm" id="chat-send" ${canSend ? '' : 'disabled'}>SEND</button></div></div><div class="chat-side">${side}</div></div>
      <p class="muted small">Click a name to view the profile, message, invite, mute, block or report. ⚑ reports a single message. Muted and blocked players are hidden.</p>`;
  }
  bind(b) {
    $$('[data-chch]', b).forEach((x) => (x.onclick = () => { this.view(x.dataset.chch); this.s.render(); }));
    const box = $('#chat-msgs', b); if (box && !this._keep) box.scrollTop = box.scrollHeight;
    const on = (id, f) => { const e = $('#' + id, b); if (e) e.onclick = f; };
    on('chat-older', () => this.loadOlder(this.ch, this.ch === 'private' ? this.pmWith : null));
    on('chat-nearby', () => this.loadNearby());
    on('chat-goteam', () => { this.s.tab = 'team'; this.s.render(); this.s.fetchTab(); });
    on('chat-goclan', () => { this.s.tab = 'clan'; this.s.render(); this.s.fetchTab(); });
    const find = async () => { const q = $('#pm-q', b).value.trim(); this.pmQ = q; if (q.length < 2) return this.ui.toast('Type at least 2 characters', 'warn'); try { this.pmRes = await this.net.request('search', { q }); } catch (e) { this.ui.toast(e.message, 'warn'); } this.s.render(); };
    on('pm-find', find);
    const q = $('#pm-q', b); if (q) q.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') find(); };
    $$('[data-pmopen]', b).forEach((x) => (x.onclick = () => { this.pmName = x.dataset.pmname; this.pmRes = null; this.view('private', x.dataset.pmopen); this.s.render(); }));
    const send = async () => {
      const i = $('#chat-text', b), text = i.value.trim();
      if (!text) return;
      const d = { channel: this.ch, text };
      if (this.ch === 'private') d.to = this.pmWith;
      $('#chat-send', b).disabled = true;
      try {
        const r = await this.net.request('chat', d);
        if (r && r.msg) this.receive(r.msg);
        const j = $('#chat-text'); if (j) j.value = '';
        if (this.ch === 'private' && !this.convos.some((c) => c.id === this.pmWith)) this.loadConvos();
        if (this.ch === 'local' && r.reached === 0) this.ui.toast('Nobody is in range to hear you', 'info');
        this.s.render(); const k = $('#chat-text'); if (k) k.focus();
      } catch (e) { this.ui.toast(e.message, 'warn'); this.game.audio.sfx('error'); const s = $('#chat-send'); if (s) s.disabled = false; }
    };
    on('chat-send', send);
    const t = $('#chat-text', b); if (t) t.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') send(); };
    $$('[data-rmsg]', b).forEach((x) => (x.onclick = (e) => { e.stopPropagation(); this.reportMessage(x.dataset.rmsg, x.dataset.mch, x.dataset.mwith, x.dataset.name); }));
    this.s._bindNames(b);
  }
  reportMessage(id, channel, w, name) {
    const list = this.listFor(channel, w || null), m = list.find((x) => x.id === id);
    this.s.tab = 'report_msg';
    const body = $('#social-body');
    body.innerHTML = this.s.statusHtml() + `<div class="social-content"><h3>Report a message from ${esc(name)}</h3><div class="quote">“${esc(m ? m.text : '')}”</div><p class="muted small">The server attaches the message and the messages before it as evidence; moderators review it in the admin panel.</p>
      <label class="field-label">REASON</label><select class="input" id="rm-cat"><option value="harassment">Harassment</option><option value="spam">Spam</option><option value="offensive_name">Offensive language / name</option><option value="cheating">Cheating</option><option value="other">Other</option></select>
      <label class="field-label">DETAILS (OPTIONAL)</label><input class="input" id="rm-text" maxlength="300">
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn-ghost" id="rm-cancel">CANCEL</button><button class="btn-primary" id="rm-send">SEND REPORT</button></div></div>`;
    $('#rm-cancel').onclick = () => { this.s.tab = 'chat'; this.s.render(); };
    $('#rm-send').onclick = async () => { const r = await this.s.call('report_message', { id, channel, with: w || undefined, category: $('#rm-cat').value, text: $('#rm-text').value }, 'Message reported. Thank you.'); if (r) { this.s.tab = 'chat'; this.s.render(); } };
  }
}
/* readable name of an achievement id (milestone or story ending) */
function ACHIEVEMENT_NAME(id) {
  if (typeof ACHIEVEMENTS !== 'undefined') { const A = ACHIEVEMENTS.find((x) => x.id === id); if (A) return A.title || A.name; }
  if (typeof MILESTONES !== 'undefined' && MILESTONES[id]) return MILESTONES[id].name;
  if (id && id.startsWith('ending_') && typeof ENDINGS !== 'undefined') { const e = ENDINGS.find((x) => 'ending_' + x.id === id); return e ? e.name : null; }
  return null;
}

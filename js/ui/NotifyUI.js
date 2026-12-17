/* =========================================================
   NotifyUI (Part 11): the notification center.
   Two real sources, one list:
   - server notifications (friend requests / accepted, clan &
     team invitations, clan activity, private messages, player
     activity, moderation) — stored on the server, so read /
     cleared state is the same on every device and session;
   - game notifications raised by actual events on this device
     (quest updates, mission rewards, island discoveries, world
     events) — stored with the local profile.
   Per-type preferences (show / sound) — the server types are
   enforced by the server, which stops creating switched-off
   notifications. Bell + unread badge on the HUD and lobby.
   ========================================================= */
const NOTIF_DEFS = {
  friend_request: ['👋', 'Friend requests', 'server'], friend_accept: ['🤝', 'Friend request accepted', 'server'], clan_invite: ['🛡', 'Clan invitations', 'server'],
  clan_activity: ['🛡', 'Clan activity', 'server'], team_invite: ['🤝', 'Team invitations', 'server'], pm: ['✉', 'Private messages', 'server'],
  player_activity: ['🟢', 'Player activity (friends online, team joins)', 'server'], moderation: ['⚠', 'Moderation notices', 'server'],
  quest: ['📜', 'Quest updates', 'local'], mission: ['🎯', 'Mission rewards', 'local'], discovery: ['🧭', 'Island discoveries', 'local'], event: ['⛈', 'World events', 'local'],
  clan: ['🛡', 'Clan events (in game)', 'local'], raid: ['⚔', 'Raid warnings', 'local'], base: ['🏠', 'Base alerts', 'local'], trade: ['💰', 'Trading', 'local'], // Parts 27/28
};
class NotifyUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game;
    this.serverList = null; this.serverMore = false;
    try { this.local = JSON.parse(this.game.save._get('notifs') || '[]'); } catch (e) { this.local = []; }
    try { this.prefs = JSON.parse(this.game.save._get('notifPrefs') || '{}'); } catch (e) { this.prefs = {}; }
    this._mount();
  }
  get net() { return this.game.net; }
  pref(t) { return Object.assign({ on: true, sound: true }, (this.net.notifPrefs || {})[t], this.prefs[t]); }
  _saveLocal() { this.game.save._set('notifs', JSON.stringify(this.local.slice(-150))); }
  /* a real game event on this device */
  add(type, text, data = {}) {
    const p = this.pref(type);
    if (!p.on) return;
    const n = { id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, text, at: Date.now(), read: false, data, local: true };
    this.local.push(n);
    if (this.local.length > 150) this.local.splice(0, this.local.length - 150);
    this._saveLocal();
    this.badge();
    if (this.open) this.render();
  }
  /* pushed by the server */
  server(d) {
    if (this.serverList) { const i = this.serverList.findIndex((x) => x.id === d.n.id); if (i >= 0) this.serverList.splice(i, 1); this.serverList.unshift(d.n); }
    const p = this.pref(d.n.type);
    if (/^clan/.test(d.n.type) && this.ui.note) { this.ui.note('clan', d.n.text, null, true); } // Parts 27/28: clan notifications in the feed
    else if (d.n.type !== 'pm' || !(this.ui.social && this.ui.social.isOpen && this.ui.social.tab === 'chat')) this.ui.toast(d.n.text, 'info');
    if (d.sound && p.sound) this.game.audio.sfx(d.n.type === 'pm' ? 'message' : 'notify');
    this.badge();
    if (this.open) this.render();
  }
  sync(d) {
    if (d.cleared) this.serverList = [];
    else if (this.serverList) for (const n of this.serverList) if (d.read === 'all' || (Array.isArray(d.read) && d.read.includes(n.id))) n.read = true;
    if (d.read === undefined && !d.cleared) this.serverList = null; // something changed elsewhere: reload when opened
    this.badge();
    if (this.open) { if (!this.serverList) this.load(); else this.render(); }
  }
  unread() { return (this.net.online ? this.net.notifUnread || 0 : 0) + this.local.filter((n) => !n.read).length; }
  badge() {
    const n = this.unread();
    for (const id of ['#hud-notif-badge', '#lobby-notif-badge']) { const b = $(id); if (b) { b.textContent = n > 99 ? '99+' : n || ''; b.classList.toggle('hidden', !n); } }
  }
  async load(page = 0) {
    if (!this.net.online) { this.serverList = null; return this.render(); }
    this.loading = true; this.render();
    try {
      const r = await this.net.request('notif_list', { page });
      this.serverList = page ? [...(this.serverList || []), ...r.items] : r.items;
      this.serverMore = r.more; this.net.notifUnread = r.unread; this.net.notifPrefs = r.prefs || {};
    } catch (e) { this.err = e.message; }
    this.loading = false; this.badge(); this.render();
  }
  /* ---------------- panel (inside the Social window) ---------------- */
  html() {
    if (this.tab === 'settings') return this.settingsHtml();
    const all = [...(this.serverList || []), ...this.local].sort((a, b) => b.at - a.at);
    const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
    const f = this.filter || 'all';
    const list = all.filter((n) => f === 'all' || (f === 'unread' ? !n.read : f === 'social' ? !n.local : n.local));
    return `<div class="row between"><div class="tabs">${[['all', 'ALL'], ['unread', `UNREAD (${this.unread()})`], ['social', 'SOCIAL'], ['game', 'GAME']].map(([k, l]) => `<button class="tab ${f === k ? 'active' : ''}" data-nf="${k}">${l}</button>`).join('')}</div>
      <div class="row"><button class="btn-sm" id="nt-read">MARK ALL READ</button><button class="btn-sm" id="nt-clear">CLEAR</button><button class="btn-sm" id="nt-set">⚙ SETTINGS</button></div></div>
      ${this.net.online ? '' : '<p class="muted small">Offline: showing notifications from this device only. Social notifications are kept on the server and appear when you connect.</p>'}
      <div class="list notif-list">${this.loading && !this.serverList ? '<div class="li muted"><span class="spinner"></span> Loading…</div>' : ''}${list.map((n) => `<div class="li notif ${n.read ? '' : 'unread'}" data-nid="${esc(n.id)}" data-nloc="${n.local ? 1 : ''}"><span class="n-ico">${(NOTIF_DEFS[n.type] || ['🔔'])[0]}</span><div class="grow"><b>${esc(n.text)}</b>${n.count > 1 ? ` <span class="tag">×${n.count}</span>` : ''}<small>${(NOTIF_DEFS[n.type] || [0, n.type])[1]} · ${ago(n.at)} ago</small></div>${this.actionsFor(n)}</div>`).join('') || (this.loading ? '' : '<div class="li muted">No notifications.</div>')}</div>
      ${this.serverMore ? '<button class="btn-sm" id="nt-more">LOAD MORE</button>' : ''}`;
  }
  actionsFor(n) {
    const d = n.data || {};
    if (n.type === 'friend_request' && !n.read) return `<button class="btn-sm" data-nact="friends">VIEW</button>`;
    if (n.type === 'pm' && d.from) return `<button class="btn-sm" data-nact="pm" data-nfrom="${esc(d.from)}">OPEN</button>`;
    if (n.type === 'clan_invite' || n.type === 'clan_activity') return `<button class="btn-sm" data-nact="clan">CLAN</button>`;
    if (n.type === 'team_invite') return `<button class="btn-sm" data-nact="team">TEAM</button>`;
    if (n.type === 'quest' || n.type === 'mission') return this.game.state === 'game' ? `<button class="btn-sm" data-nact="journal">JOURNAL</button>` : '';
    return '';
  }
  settingsHtml() {
    return `<div class="row between"><div class="sub-title">NOTIFICATION SETTINGS</div><button class="btn-sm" id="nt-back">← BACK</button></div>
      <p class="muted small">Social notifications are switched off on the server (nothing is created or sent); game notifications are kept on this device.</p>
      <div class="list">${Object.entries(NOTIF_DEFS).map(([k, [ico, label, src]]) => { const p = this.pref(k); return `<div class="li sm"><span class="n-ico">${ico}</span><span class="grow">${esc(label)} <small class="muted">${src === 'server' ? 'social · server' : 'game · this device'}</small></span><label class="chk"><input type="checkbox" data-np="${k}" data-f="on" ${p.on ? 'checked' : ''}> show</label><label class="chk"><input type="checkbox" data-np="${k}" data-f="sound" ${p.sound ? 'checked' : ''}> sound</label></div>`; }).join('')}</div>`;
  }
  render() {
    const s = this.ui.social;
    if (s && s.isOpen && s.tab === 'notifs') s.refresh();
  }
  get open() { const s = this.ui.social; return !!(s && s.isOpen && s.tab === 'notifs'); }
  bind(b) {
    const s = this.ui.social, on = (id, f) => { const e = $('#' + id, b); if (e) e.onclick = f; };
    $$('[data-nf]', b).forEach((x) => (x.onclick = () => { this.filter = x.dataset.nf; s.render(); }));
    on('nt-set', () => { this.tab = 'settings'; s.render(); });
    on('nt-back', () => { this.tab = null; s.render(); });
    on('nt-more', () => this.load(Math.ceil((this.serverList || []).length / 50)));
    on('nt-read', async () => { this.local.forEach((n) => (n.read = true)); this._saveLocal(); if (this.net.online) try { await this.net.request('notif_read', { all: true }); (this.serverList || []).forEach((n) => (n.read = true)); this.net.notifUnread = 0; } catch (e) { this.ui.toast(e.message, 'warn'); } this.badge(); s.render(); });
    on('nt-clear', async () => { if (!confirm('Clear all notifications?')) return; this.local = []; this._saveLocal(); if (this.net.online) try { await this.net.request('notif_clear'); this.serverList = []; this.net.notifUnread = 0; } catch (e) { this.ui.toast(e.message, 'warn'); } this.badge(); s.render(); });
    $$('[data-nid]', b).forEach((x) => (x.onclick = async () => {
      const id = x.dataset.nid;
      if (x.dataset.nloc) { const n = this.local.find((y) => y.id === id); if (n) n.read = true; this._saveLocal(); }
      else { const n = (this.serverList || []).find((y) => y.id === id); if (n && !n.read && this.net.online) { n.read = true; try { const r = await this.net.request('notif_read', { ids: [id] }); this.net.notifUnread = r.unread; } catch (e) { /* ignore */ } } }
      this.badge(); s.render();
    }));
    $$('[data-nact]', b).forEach((x) => (x.onclick = (e) => {
      e.stopPropagation();
      const a = x.dataset.nact;
      if (a === 'friends') s.open('friends', { sub: 'requests' });
      else if (a === 'pm') { s.tab = 'chat'; s.chatUI.view('private', x.dataset.nfrom); s.render(); }
      else if (a === 'clan' || a === 'team') { s.open(a); }
      else if (a === 'journal') { this.ui.closeWindow(true); this.ui.openJournal('quests'); }
    }));
    $$('[data-np]', b).forEach((x) => (x.onchange = async () => {
      const t = x.dataset.np, cur = this.pref(t), next = { ...cur, [x.dataset.f]: x.checked };
      if (NOTIF_DEFS[t][2] === 'server') {
        if (!this.net.online) { x.checked = !x.checked; return this.ui.toast('Connect to the server to change social notification settings', 'warn'); }
        try { this.net.notifPrefs = await this.net.request('notif_prefs', { [t]: next }); delete this.prefs[t]; } catch (e) { this.ui.toast(e.message, 'warn'); }
      } else this.prefs[t] = next;
      this.game.save._set('notifPrefs', JSON.stringify(this.prefs));
    }));
  }
  _mount() {
    const add = (parentSel, id, before) => {
      const p = $(parentSel);
      if (!p || $('#' + id)) return;
      const btn = document.createElement('button');
      btn.className = parentSel === '.hud-br' ? 'hud-btn' : 'link-btn notif-chip';
      btn.id = id;
      btn.innerHTML = `🔔${parentSel === '.hud-br' ? ' <kbd>N</kbd>' : ' ALERTS'}<i id="${id}-badge" class="badge hidden"></i>`;
      btn.onclick = () => this.ui.social.open('notifs');
      p.insertBefore(btn, before ? $(before) : p.firstChild);
    };
    add('.hud-br', 'hud-notif', '#hud-social');
    add('.lobby-right', 'lobby-notif', '#lobby-net');
    this.badge();
  }
}

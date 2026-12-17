/* =========================================================
   NetworkManager: WebSocket client for the authoritative game
   server (server/server.js). Handles connection, identity
   (player ID + secret token), request/response with timeouts,
   server pushes, heartbeat, automatic reconnection with
   session resume, and caches of server-confirmed social state.
   Nothing here simulates online data: when the server is not
   reachable every online feature reports "offline".
   ========================================================= */
class NetworkManager {
  constructor(game) {
    this.game = game;
    this.ws = null;
    this.status = 'offline'; // offline | connecting | online | reconnecting | error
    this.error = '';
    this.seq = 0;
    this.pending = new Map();
    this.handlers = {};
    this.listeners = new Set();
    this.me = null; this.social = null; this.clan = null; this.team = null; this.room = null;
    this.manual = false;
    this.retry = 0;
    const saved = this._loadCreds();
    this.creds = saved;
    this.url = saved.url || this.defaultUrl();
  }
  defaultUrl() {
    if (window.ISLAND_BUILD && window.ISLAND_BUILD.server) return window.ISLAND_BUILD.server; // packaged Android / Windows apps: the game server set at build time (changeable in Account)
    if (location.protocol.startsWith('http') && location.host) return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
    return 'ws://localhost:8787/ws';
  }
  _loadCreds() { try { return JSON.parse(localStorage.getItem('islandSurvival100.net') || '{}'); } catch (e) { return {}; } }
  _saveCreds() { try { localStorage.setItem('islandSurvival100.net', JSON.stringify({ ...this.creds, url: this.url })); } catch (e) {} }
  get online() { return this.status === 'online'; }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(what) { for (const f of this.listeners) try { f(what); } catch (e) { console.error('net listener: ' + (e.stack || e)); } }
  on(t, fn) { (this.handlers[t] = this.handlers[t] || []).push(fn); }
  _setStatus(s, err = '') { this.status = s; this.error = err; this._emit('status'); }

  connect(url) {
    if (url) { this.url = url.trim(); if (!/\/ws$/.test(this.url)) this.url = this.url.replace(/\/$/, '') + '/ws'; }
    this.manual = false;
    this._open(false);
  }
  _open(resuming) {
    try { if (this.ws) { this.ws.onclose = null; this.ws.close(); } } catch (e) {}
    this._setStatus(resuming ? 'reconnecting' : 'connecting');
    let ws;
    try { ws = new WebSocket(this.url); } catch (e) { this._setStatus('error', 'Invalid server address'); return; }
    this.ws = ws;
    const timeout = setTimeout(() => { if (ws.readyState !== 1) { ws.close(); } }, 6000);
    ws.onopen = async () => {
      clearTimeout(timeout);
      try {
        // Parts 29–31: a pending sign-in sends username + password once (never stored); otherwise the device token
        const L = this._login; this._login = null;
        const hello = L ? { v: 1, username: L.username, password: L.password, device: this.deviceName(), platform: Platform.id, profile: this.profilePayload() } : { v: 1, id: this.creds.id, token: this.creds.token, device: this.deviceName(), platform: Platform.id, profile: this.profilePayload() };
        let r;
        try { r = await this.request('hello', hello); } catch (e) { if (L && L.reject) L.reject(e); throw e; }
        if (r.token) this.creds = { id: r.id, token: r.token };
        this.account = r.account || null; this.match = r.match || null;
        if (L && L.resolve) L.resolve(r);
        this._saveCreds();
        this.me = { id: r.id, name: r.name };
        if (r.appearance && this.game.appearance) this.game.appearance.fromServer(r.appearance); // Part 20: your look from another device
        if (typeof r.serverTime === 'number') this.clockOffset = r.serverTime - Date.now(); // Part 21: match timers use the server clock
        if (r.settings && this.game.settings.fromServer) this.game.settings.fromServer(r.settings); // Part 21: settings saved to your account
        if (this.game.cos) setTimeout(() => { this.game.cos._lastSync = null; this.game.cos.syncMP(); }, 50); // Part 14: validated look for other players
        this.social = r.social; this.clan = r.clan; this.team = r.team; this.room = r.room;
        // Part 10: server-managed content/settings, message of the day, chat restriction
        if (r.content) this.game.content.apply(r.content);
        this.motd = r.motd || ''; this.muted = r.muted || null;
        // Part 11: notifications, unread private messages, personal mutes, chat configuration
        this.notifUnread = r.notifUnread || 0; this.pmUnread = r.pmUnread || 0; this.notifPrefs = r.notifPrefs || {}; this.chatConfig = r.chatConfig || {};
        if (this.game.ui.social) this.game.ui.social.onSignedIn(r);
        if (r.motd && this.game.ui && this.game.ui.toast) this.game.ui.toast(`📢 ${r.motd}`, 'info', true);
        this.retry = 0;
        this._setStatus('online'); this._bootTries = 0;
        this._emit('all');
        if (resuming && this.game.mp) this.game.mp.onResumed(r);
      } catch (e) {
        if (/Invalid credentials/.test(e.message)) { this.creds = {}; this._saveCreds(); }
        if (/Wrong username|Too many failed/.test(e.message) && this.prevCreds) { this.creds = this.prevCreds; this.prevCreds = null; this._setStatus('error', e.message); this.manual = false; ws.onclose = null; ws.close(); setTimeout(() => this._open(false), 50); return; } // back to the previous identity
        this._setStatus('error', e.message);
        this.manual = true;
        ws.close();
      }
    };
    ws.onmessage = (m) => this._message(m.data);
    ws.onerror = () => {};
    ws.onclose = () => {
      clearTimeout(timeout);
      for (const [, p] of this.pending) p.reject(new Error('Connection lost'));
      this.pending.clear();
      const was = this.status;
      if (this.manual) { if (this.status !== 'error') this._setStatus('offline'); return; }
      if (was === 'online' || was === 'reconnecting') { this._scheduleReconnect(); if (this.game.mp) this.game.mp.onConnectionLost(); }
      else {
        this._setStatus('error', `Cannot reach the server at ${this.url}. Is it running? (node server/server.js)`);
        // phones and PCs often start before the network is ready: try again a few times (3 s, 6 s, 9 s, 12 s), then wait for the player
        this._bootTries = (this._bootTries || 0) + 1;
        if (this._bootTries <= 4) { clearTimeout(this._rt); this._rt = setTimeout(() => { if (!this.manual && this.status === 'error') this._open(false); }, 3000 * this._bootTries); }
      }
    };
  }
  _scheduleReconnect() {
    this._setStatus('reconnecting');
    const delay = Math.min(15000, 1000 * Math.pow(2, this.retry++));
    clearTimeout(this._rt);
    this._rt = setTimeout(() => { if (!this.manual) this._open(true); }, delay);
  }
  disconnect() {
    this.manual = true;
    clearTimeout(this._rt);
    if (this.ws) this.ws.close();
    this.me = null; this.room = null; this.team = null;
    this._setStatus('offline');
    this._emit('all');
  }
  /* ---------- Parts 29–31: accounts ---------- */
  deviceName() { if (typeof Platform !== 'undefined' && Platform.wrapper !== 'browser') return Platform.label + ' · ' + ({ capacitor: 'Android app', electron: 'Windows app', pwa: 'installed app' })[Platform.wrapper]; const ua = navigator.userAgent || ''; return (/Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows PC' : /Mac/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux PC' : 'Device') + ' · browser'; }
  /* sign in with username + password (any device); resolves with the server's answer, rejects with its error */
  login(username, password) {
    return new Promise((resolve, reject) => {
      this.prevCreds = this.creds;
      this._login = { username: String(username || '').trim(), password: String(password || ''), resolve: (r) => { this.prevCreds = null; resolve(r); }, reject };
      this.manual = false;
      this._open(false);
    });
  }
  async register(username, password) { const r = await this.request('account_register', { username, password }); this.account = r.username; this._emit('me'); return r; }
  async logout(all) {
    await this.request('account_logout', { all: !!all });
    this.manual = true; this.creds = {}; this._saveCreds(); this.account = null;
    if (this.game.mp && this.game.mp.inWorld) this.game.mp.leaveWorld(true);
    this.disconnect();
  }
  profilePayload() {
    const p = this.game.save.profile;
    return { settings: this.game.settings ? this.game.settings.syncPayload() : undefined, appearance: this.game.appearance ? this.game.appearance.payload() : undefined, name: p.name, avatar: p.avatarColor || '#2a9fd6', character: p.character, level: p.level, stats: { days: p.stats.days, structures: p.stats.structures, discoveries: p.stats.discoveries, crafted: p.stats.crafted, islands: p.unlockedIslands.length }, summary: this.summary(), achievements: [...(p.achievements || []), ...(p.endings || []).map((e) => 'ending_' + e), ...Object.keys((p.prog || {}).ach || {})], title: (p.prog && p.prog.title) || undefined };
  }
  /* Part 10: progress summary shown to server admins (player management & analytics) */
  summary() {
    const g = this.game, st = g.save.profile.stats || {};
    const pg = g.prog && g.prog.p, prog = pg ? { level: pg.level, xpTotal: pg.total, skillPoints: pg.sp, skillLevels: g.prog.skills.totalLevels(), achievementsUnlocked: Object.keys(pg.ach).length } : {};
    if (g.cos) Object.assign(prog, { coins: g.currency.balance('coins'), gems: g.currency.balance('gems'), cosmetics: g.cos.cos.count(), collectionPct: Math.round(g.cos.collections.total().pct * 100), dailyStreak: g.cos.p.daily.streak }); // Part 14
    if (g.state !== 'game' || !g.player) return { playMinutes: Math.round((st.playtime || 0) / 60), wood: st.wood || 0, stone: st.stone || 0, ...prog };
    const Q = g.quests, P = g.progress, S = g.story, states = Object.values(Q.state);
    return {
      day: g.dayNight.day, chapter: chapterOfDay(g.dayNight.day).n, island: g.world.def.id, islands: g.explore.s.visited.slice(), mainStory: S.mainProgress(),
      questsDone: states.filter((s) => s.status === 'claimed').length, questsActive: states.filter((s) => s.status === 'active').length, dailies: P.get('dailies_done'),
      discoveries: P.get('discoveries'), storyDiscoveries: S.discoveries.count(), endings: Object.keys(S.endings.earned).length, structures: P.get('structures'), upgrades: P.get('upgrades'),
      harvested: P.get('harvested'), planted: P.get('planted'), meals: P.get('meals_cooked'), wood: P.get('wood'), stone: P.get('stone'), scrap: P.get('scrap'), fiber: P.get('fiber'),
      vehicleRepairs: P.get('vehicle_repairs'), trips: P.get('trips'), npcTalks: P.get('npc_talks'), npcTrades: P.get('npc_trades'), events: P.get('events'), deaths: P.get('deaths'),
      health: Math.round(g.player.health), hunger: Math.round(g.player.hunger), thirst: Math.round(g.player.thirst), playMinutes: Math.round((st.playtime || 0) / 60), ...prog,
    };
  }
  /* Part 23/24: wait until the server has this client's current coin balance (market buys, clan treasury) */
  syncNow() { return this.online ? this.request('profile_update', this.profilePayload()).catch(() => {}) : Promise.resolve(); }
  syncProfile() { if (this.online) this.request('profile_update', this.profilePayload()).then((r) => { if (r && this.me) { this.me.name = r.name; this._emit('me'); } }).catch(() => {}); }
  request(t, d = {}, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) return reject(new Error('Not connected to the server'));
      const id = ++this.seq;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('Server did not respond')); }, timeoutMs);
      this.pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
      this.ws.send(JSON.stringify({ t, id, d }));
    });
  }
  send(t, d) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t, d })); }
  _message(raw) {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === 'res') {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.ok) p.resolve(m.d); else p.reject(new Error(m.err || 'Request failed'));
      return;
    }
    const d = m.d;
    switch (m.t) {
      case 'social': this.social = d; this._emit('social'); break;
      case 'presence': if (this.social) { const f = this.social.friends.find((x) => x.id === d.id); if (f) f.online = d.online; } this._emit('social'); break;
      case 'clan': this.clan = d; this._emit('clan'); break;
      case 'team': this.team = d; this._emit('team'); break;
      case 'room': this.room = d; this._emit('room'); break;
      case 'chat': if (d.channel === 'clan' && this.clan) { this.clan.chat.push(d); if (this.clan.chat.length > 60) this.clan.chat.shift(); } break;
      case 'kicked': this.manual = true; this.game.ui.toast(d.reason, 'warn', true); if (this.game.errors) this.game.errors.report('login', `${d.reason}. This device was signed out of the session — sign in again to continue here.`); this.kickReason = d.reason; if (this.game.mp && this.game.mp.inWorld) this.game.mp.leaveWorld(true); break;
      case 'content': this.game.content.apply(d); break; // Part 10: an admin changed content or settings
      // Part 11: notifications & chat moderation
      case 'notif': this.notifUnread = d.unread; if (this.game.ui.notify) this.game.ui.notify.server(d); break;
      case 'notif_sync': this.notifUnread = d.unread; if (d.pmUnread !== undefined) this.pmUnread = d.pmUnread; if (this.game.ui.notify) this.game.ui.notify.sync(d); break;
      case 'chat_del': if (this.game.ui.social) this.game.ui.social.chatDeleted(d.id); break;
      case 'clan_activity': if (this.clan) { this.clan.activity = [d, ...(this.clan.activity || [])].slice(0, 30); this._emit('clan'); } break;
    }
    for (const f of this.handlers[m.t] || []) try { f(d); } catch (e) { console.error('net handler ' + m.t + ': ' + (e.stack || e)); }
  }
}

/* =====================================================================
   Part 11 — SOCIAL SERVER: chat on every channel (global, local,
   team, clan, private) with stored, paginated history; private
   conversations with unread state and offline delivery; server-side
   notifications (stored, synced to every session, per-type
   preferences); privacy settings that the server enforces (friend
   requests, private messages, online visibility, profile, invitations);
   personal mutes; message reports with evidence; spam protection
   with automatic cooldowns; team leader / permissions; clan officer
   permissions and the clan activity feed.
   Everything is validated here — the client only displays results.
   ===================================================================== */
const NOTIF_TYPES = ['friend_request', 'friend_accept', 'clan_invite', 'clan_activity', 'team_invite', 'pm', 'player_activity', 'moderation'];
const PRIV = {
  profile: ['public', 'friends', 'private'], joinWorld: ['anyone', 'friends', 'none'], allowPM: ['anyone', 'friends', 'none'],
  friendRequests: ['anyone', 'friends_of_friends', 'none'], online: ['everyone', 'friends', 'nobody'], clanInvites: ['anyone', 'friends', 'none'], teamInvites: ['anyone', 'friends', 'none'],
};
const PAGE = 40;

module.exports = function installSocial(S) {
  const { db, H, P, push, sessions, teams, rooms, persist, fail, allow, rid, now, clampStr, filterText, online, ADMIN, GD } = S;
  db.chat = db.chat || { global: [] };
  db.convos = db.convos || {};
  db.notifs = db.notifs || {};
  const localRecent = []; // last local messages with their recipients (for reports), memory only
  // migrate players to the Part 11 fields
  for (const p of Object.values(db.players)) migrate(p);
  function migrate(p) {
    p.privacy = Object.assign({ profile: 'public', joinWorld: 'friends', allowPM: 'friends', friendRequests: 'anyone', online: 'everyone', clanInvites: 'anyone', teamInvites: 'friends' }, p.privacy || {});
    p.muted = p.muted || [];
    p.notifPrefs = p.notifPrefs || {};
    p.profile.bio = p.profile.bio || '';
    p.profile.title = p.profile.title || '';
    p.profile.achievements = p.profile.achievements || [];
    return p;
  }
  for (const c of Object.values(db.clans)) c.activity = c.activity || [];

  /* ---------------- helpers ---------------- */
  const friends = (a, b) => !!(P(a) && P(a).friends.includes(b));
  const blockedEither = (a, b) => !!((P(a) && P(a).blocked.includes(b)) || (P(b) && P(b).blocked.includes(a)));
  const allowedBy = (setting, owner, other) => setting === 'anyone' || setting === 'everyone' || setting === 'public' || ((setting === 'friends') && friends(owner, other));
  /* online as another player is allowed to see it (online visibility privacy) */
  function visibleOnline(id, viewer) {
    if (!online(id)) return false;
    if (viewer === id) return true;
    const v = P(id).privacy.online;
    return v === 'everyone' || (v === 'friends' && friends(id, viewer));
  }
  const ignores = (rcpt, from) => { const r = P(rcpt); return !r || r.blocked.includes(from) || r.muted.includes(from); };
  const card = (id) => { const p = P(id); return p ? { id, name: p.name, avatar: p.profile.avatar } : { id, name: '?', avatar: '#555' }; };
  function convoKey(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }
  function convo(a, b, create) {
    const k = convoKey(a, b);
    if (!db.convos[k] && create) db.convos[k] = { a: a < b ? a : b, b: a < b ? b : a, msgs: [], read: {} };
    return db.convos[k];
  }
  function ring(arr, item, max) { arr.push(item); if (arr.length > max) arr.splice(0, arr.length - max); }
  function page(list, before, viewer, limit) {
    let end = list.length;
    if (before) { const i = list.findIndex((m) => m.id === before); if (i >= 0) end = i; }
    const n = Math.max(1, Math.min(PAGE, Math.floor(limit) || PAGE));
    const start = Math.max(0, end - n);
    return { msgs: list.slice(start, end).filter((m) => !viewer || !ignores(viewer, m.from) || m.from === viewer), more: start > 0 };
  }

  /* ---------------- notifications ---------------- */
  function notify(pid, type, text, data = {}) {
    const p = P(pid);
    if (!p || !NOTIF_TYPES.includes(type)) return null;
    const pref = p.notifPrefs[type];
    if (pref && pref.on === false) return null; // the player switched this kind off
    const list = (db.notifs[pid] = db.notifs[pid] || []);
    // collapse repeats (e.g. several messages from the same person) into one unread entry
    const same = data.key && list.find((n) => !n.read && n.type === type && n.data && n.data.key === data.key);
    let n;
    if (same) { same.count = (same.count || 1) + 1; same.text = text; same.at = now(); n = same; list.splice(list.indexOf(same), 1); list.push(same); }
    else { n = { id: rid('N', 8), type, text: clampStr(text, 160), at: now(), read: false, data }; list.push(n); if (list.length > 150) list.splice(0, list.length - 150); }
    persist();
    push(pid, 'notif', { n, unread: list.filter((x) => !x.read).length, sound: !pref || pref.sound !== false });
    return n;
  }
  const unreadNotifs = (pid) => (db.notifs[pid] || []).filter((n) => !n.read).length;
  function pmUnread(pid) {
    let n = 0;
    for (const k in db.convos) { const c = db.convos[k]; if (c.a !== pid && c.b !== pid) continue; const other = c.a === pid ? c.b : c.a; if (P(pid).blocked.includes(other)) continue; const r = c.read[pid] || 0; n += c.msgs.filter((m) => m.from !== pid && m.at > r).length; }
    return n;
  }
  /* ---------------- clan activity feed ---------------- */
  function clanLog(c, text, kind = 'info') {
    c.activity = c.activity || [];
    ring(c.activity, { at: now(), text: clampStr(text, 160), kind }, 100);
    S.clanBroadcast(c, 'clan_activity', { at: now(), text, kind });
  }

  /* ---------------- spam protection ---------------- */
  function chatMsg(conn, text, channel, extra = {}) {
    const s = sessions.get(conn.pid), me = P(conn.pid);
    if (!GD.SERVER_CFG.chatEnabled) fail('Chat is disabled on this server');
    const mute = ADMIN.mod.muted(conn.pid);
    if (mute) fail(`You are muted${mute.until ? ' until ' + new Date(mute.until).toUTCString() : ''}. Reason: ${mute.reason}`);
    if (s.cooldown && s.cooldown > now()) fail(`Slow down — you can chat again in ${Math.ceil((s.cooldown - now()) / 1000)} s`);
    if (!allow(s, 'chat', 6, 8000)) {
      // repeated flooding: automatic 60 s cooldown, recorded in the moderation log
      s.floods = (s.floods || []).filter((t) => now() - t < 60000); s.floods.push(now());
      if (s.floods.length >= 3) { s.cooldown = now() + 60000; s.floods = []; db.modlog.push({ id: rid('M', 8), at: now(), admin: 'system', adminName: 'spam filter', player: conn.pid, playerName: me.name, action: 'auto_cooldown', reason: 'Chat flooding', minutes: 1, until: s.cooldown }); persist(); }
      fail('You are sending messages too fast');
    }
    if (channel === 'global' && GD.SERVER_CFG.globalSlowMode && s.lastGlobal && now() - s.lastGlobal < GD.SERVER_CFG.globalSlowMode * 1000) fail(`Global chat slow mode: wait ${Math.ceil((GD.SERVER_CFG.globalSlowMode * 1000 - (now() - s.lastGlobal)) / 1000)} s`);
    const t = filterText(text);
    if (!t) fail('Empty message');
    const norm = t.toLowerCase().replace(/\s+/g, ' ');
    s.recent = (s.recent || []).filter((x) => now() - x.at < 30000);
    if (s.recent.filter((x) => x.t === norm).length >= 1) fail('Do not repeat the same message');
    if (/(.)\1{11,}/.test(t)) fail('Message looks like spam');
    s.recent.push({ t: norm, at: now() });
    if (channel === 'global') s.lastGlobal = now();
    return { id: rid('M', 10), channel, from: conn.pid, name: me.name, avatar: me.profile.avatar, title: me.profile.title || undefined, text: t, at: now(), ...extra };
  }

  /* ---------------- chat delivery ---------------- */
  function sendChat(conn, d) {
    const s = sessions.get(conn.pid), me = P(conn.pid), ch = String(d.channel || '');
    if (ch === 'global') {
      if (!GD.SERVER_CFG.globalChat) fail('Global chat is disabled on this server');
      const msg = chatMsg(conn, d.text, 'global');
      ring(db.chat.global, msg, 400);
      for (const [id, o] of sessions) if (o.conn && o.conn.open && (id === conn.pid || !ignores(id, conn.pid))) push(id, 'chat', msg);
      persist();
      return { ok: true, msg };
    }
    if (ch === 'clan') {
      const c = H._clanOf(conn.pid);
      if (c.settings.chat === 'officers' && S.clanRole(c, conn.pid) === 'member') fail('Only officers may post in clan chat (clan setting)');
      const msg = chatMsg(conn, d.text, 'clan', { clan: c.id });
      ring(c.chat, msg, 300);
      for (const m of c.members) if (m === conn.pid || !ignores(m, conn.pid)) push(m, 'chat', msg);
      persist();
      return { ok: true, msg };
    }
    if (ch === 'team') {
      const t = s.team && teams.get(s.team);
      if (!t || !t.members.includes(conn.pid)) fail('You are not in a team');
      const msg = chatMsg(conn, d.text, 'team', { team: t.id });
      t.chat = t.chat || []; ring(t.chat, msg, 200);
      for (const m of t.members) if (m === conn.pid || !ignores(m, conn.pid)) push(m, 'chat', msg);
      return { ok: true, msg };
    }
    if (ch === 'private') {
      const to = P(String(d.to || ''));
      if (!to || d.to === conn.pid) fail('Player not found');
      if (blockedEither(conn.pid, d.to)) fail('You cannot message this player');
      const pm = to.privacy.allowPM;
      if (pm === 'none' || (pm === 'friends' && !friends(d.to, conn.pid))) fail(`${to.name} ${pm === 'none' ? 'does not accept private messages' : 'only accepts messages from friends'}`);
      const msg = chatMsg(conn, d.text, 'private', { to: d.to, toName: to.name });
      const c = convo(conn.pid, d.to, true);
      ring(c.msgs, msg, 500);
      c.read[conn.pid] = msg.at;
      push(conn.pid, 'chat', msg);
      if (!to.muted.includes(conn.pid)) { push(d.to, 'chat', msg); notify(d.to, 'pm', `✉ ${me.name}: ${msg.text.slice(0, 80)}`, { key: 'pm:' + conn.pid, from: conn.pid }); }
      persist();
      return { ok: true, msg, delivered: online(d.to) };
    }
    if (ch === 'local') {
      const r = s.room && rooms.get(s.room);
      if (!r) fail('Local chat needs a room or shared world');
      const range = GD.SERVER_CFG.localChatRange, msg = chatMsg(conn, d.text, 'local', { range });
      const to = [];
      for (const p of r.players) {
        if (p.id !== conn.pid && ignores(p.id, conn.pid)) continue;
        const o = sessions.get(p.id);
        if (r.status === 'in_game' && p.id !== conn.pid && (!s.pos || !o || !o.pos || Math.hypot(o.pos[0] - s.pos[0], o.pos[2] - s.pos[2]) > range)) continue;
        push(p.id, 'chat', msg); to.push(p.id);
      }
      ring(localRecent, { msg, to }, 300);
      return { ok: true, msg, reached: to.length - 1 };
    }
    fail('Unknown chat channel');
  }
  /* players close enough to hear local chat (respecting online visibility) */
  function nearby(conn) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r) return { range: GD.SERVER_CFG.localChatRange, players: [], inWorld: false };
    const range = GD.SERVER_CFG.localChatRange;
    const out = [];
    for (const p of r.players) {
      if (p.id === conn.pid) continue;
      const o = sessions.get(p.id);
      const dist = r.status === 'in_game' && s.pos && o && o.pos ? Math.round(Math.hypot(o.pos[0] - s.pos[0], o.pos[2] - s.pos[2])) : null;
      if (r.status === 'in_game' && (dist === null || dist > range)) continue;
      out.push({ ...card(p.id), dist, online: online(p.id) });
    }
    return { range, players: out.sort((a, b) => (a.dist || 0) - (b.dist || 0)), inWorld: r.status === 'in_game' };
  }
  /* find a message the reporter could actually see */
  function findVisible(pid, d) {
    const id = String(d.id || ''), ch = String(d.channel || '');
    let list = null;
    if (ch === 'global') list = db.chat.global;
    else if (ch === 'clan') { const c = P(pid).clan && db.clans[P(pid).clan]; list = c ? c.chat : null; }
    else if (ch === 'team') { const s = sessions.get(pid), t = s && s.team && teams.get(s.team); list = t ? t.chat || [] : null; }
    else if (ch === 'private') { const c = convo(pid, String(d.with || ''), false); list = c ? c.msgs : null; }
    else if (ch === 'local') { const e = localRecent.find((x) => x.msg.id === id && x.to.includes(pid)); return e ? { msg: e.msg, ctx: localRecent.filter((x) => x.to.includes(pid) && x.msg.at <= e.msg.at).slice(-5, -1).map((x) => x.msg) } : null; }
    if (!list) return null;
    const i = list.findIndex((m) => m.id === id);
    return i < 0 ? null : { msg: list[i], ctx: list.slice(Math.max(0, i - 4), i) };
  }

  /* ---------------- handlers ---------------- */
  const X = {
    chat(conn, d) { return sendChat(conn, d); },
    clan_chat(conn, d) { return sendChat(conn, { ...d, channel: 'clan' }); },
    chat_history(conn, d) {
      const pid = conn.pid, ch = String(d.channel || ''), s = sessions.get(pid);
      if (!allow(s, 'hist', 30, 10000)) fail('Too many requests');
      if (ch === 'global') return page(db.chat.global, d.before, pid, d.limit);
      if (ch === 'clan') { const c = H._clanOf(pid); return page(c.chat, d.before, pid, d.limit); }
      if (ch === 'team') { const t = s.team && teams.get(s.team); if (!t || !t.members.includes(pid)) fail('You are not in a team'); return page(t.chat || [], d.before, pid, d.limit); }
      if (ch === 'private') {
        const other = String(d.with || '');
        if (!P(other)) fail('Player not found');
        const c = convo(pid, other, false); // only the two participants can open their conversation
        return c ? page(c.msgs, d.before, pid, d.limit) : { msgs: [], more: false };
      }
      if (ch === 'local') return { msgs: [], more: false, note: 'Local chat is not stored' };
      fail('Unknown chat channel');
    },
    pm_list(conn) {
      const pid = conn.pid, me = P(pid), out = [];
      for (const k in db.convos) {
        const c = db.convos[k];
        if (c.a !== pid && c.b !== pid) continue;
        const other = c.a === pid ? c.b : c.a, last = c.msgs[c.msgs.length - 1];
        if (!last || me.blocked.includes(other) || !P(other)) continue;
        out.push({ ...card(other), online: visibleOnline(other, pid), last: { text: last.text, at: last.at, from: last.from }, unread: c.msgs.filter((m) => m.from !== pid && m.at > (c.read[pid] || 0)).length });
      }
      return out.sort((a, b) => b.last.at - a.last.at).slice(0, 100);
    },
    pm_read(conn, d) {
      const c = convo(conn.pid, String(d.with || ''), false);
      if (!c) return { ok: true, unread: pmUnread(conn.pid) };
      c.read[conn.pid] = now();
      for (const n of db.notifs[conn.pid] || []) if (n.type === 'pm' && n.data && n.data.from === d.with) n.read = true;
      persist();
      push(conn.pid, 'notif_sync', { unread: unreadNotifs(conn.pid), pmUnread: pmUnread(conn.pid) });
      return { ok: true, unread: pmUnread(conn.pid) };
    },
    nearby_players(conn) { return nearby(conn); },
    mute_set(conn, d) {
      const me = P(conn.pid), id = String(d.id || '');
      if (!P(id) || id === conn.pid) fail('Player not found');
      me.muted = me.muted.filter((x) => x !== id);
      if (d.muted) { if (me.muted.length >= 200) fail('Mute list is full'); me.muted.push(id); }
      persist(); S.notifySocial(conn.pid);
      return { ok: true, muted: me.muted };
    },
    report_message(conn, d) {
      const s = sessions.get(conn.pid);
      if (!GD.SERVER_CFG.reportsEnabled) fail('Reports are disabled on this server');
      const f = findVisible(conn.pid, d);
      if (!f) fail('Message not found');
      if (f.msg.from === conn.pid) fail('You cannot report your own message');
      if (!allow(s, 'report', 5, 3600000)) fail('Too many reports — try again later');
      if (db.reports.some((r) => r.by === conn.pid && r.message && r.message.id === f.msg.id)) fail('You already reported this message');
      const category = ADMIN.REPORT_CATS.includes(d.category) ? d.category : 'harassment';
      const snap = (m) => ({ id: m.id, channel: m.channel, from: m.from, name: m.name, text: m.text, at: m.at });
      db.reports.push({ id: rid('R', 8), by: conn.pid, against: f.msg.from, category, reason: category, text: clampStr(d.text, 300), at: now(), status: 'pending', notes: [], history: [{ at: now(), by: 'system', status: 'pending' }], message: snap(f.msg), context: f.ctx.map(snap) });
      ADMIN.note(`New message report: ${category}`, 'report');
      persist();
      return { ok: true };
    },
    /* notifications */
    notif_list(conn, d) {
      const list = (db.notifs[conn.pid] || []).slice().reverse(), before = Math.floor(d.page) || 0;
      return { items: list.slice(before * 50, before * 50 + 50), unread: unreadNotifs(conn.pid), more: list.length > (before + 1) * 50, prefs: P(conn.pid).notifPrefs, pmUnread: pmUnread(conn.pid) };
    },
    notif_read(conn, d) {
      const list = db.notifs[conn.pid] || [];
      for (const n of list) if (d.all || (Array.isArray(d.ids) && d.ids.includes(n.id))) n.read = true;
      persist();
      // every open session of this player stays in sync
      push(conn.pid, 'notif_sync', { unread: unreadNotifs(conn.pid), pmUnread: pmUnread(conn.pid), read: d.all ? 'all' : d.ids });
      return { unread: unreadNotifs(conn.pid) };
    },
    notif_clear(conn) { db.notifs[conn.pid] = []; persist(); push(conn.pid, 'notif_sync', { unread: 0, cleared: true, pmUnread: pmUnread(conn.pid) }); return { ok: true }; },
    notif_prefs(conn, d) {
      const me = P(conn.pid), out = {};
      for (const t of NOTIF_TYPES) if (d[t] && typeof d[t] === 'object') out[t] = { on: d[t].on !== false, sound: d[t].sound !== false };
      Object.assign(me.notifPrefs, out);
      persist();
      return me.notifPrefs;
    },
    /* privacy (all enforced by the handlers here and in server.js) */
    privacy_set(conn, d) {
      const p = P(conn.pid);
      for (const k in PRIV) if (d[k] !== undefined) { if (!PRIV[k].includes(d[k])) fail(`Invalid value for ${k}`); p.privacy[k] = d[k]; }
      persist();
      S.presence(conn.pid);
      return p.privacy;
    },
    profile_update(conn, d) {
      const p = P(conn.pid);
      H._applyProfile(p, d);
      if (d.bio !== undefined) p.profile.bio = filterText(clampStr(d.bio, 140));
      if (d.title !== undefined) { const t = String(d.title); if (t && !p.profile.achievements.includes(t)) fail('You can only show an achievement you have earned'); p.profile.title = t; }
      persist(); S.presence(conn.pid);
      return S.publicProfile(conn.pid, conn.pid);
    },
    /* teams with leader and member permissions */
    team_create(conn, d) {
      const s = sessions.get(conn.pid);
      if (s.team) fail('Leave your current team first');
      const t = { id: rid('T', 6), leader: conn.pid, members: [conn.pid], invited: [], settings: { invite: 'leader' }, chat: [], created: now() };
      teams.set(t.id, t); s.team = t.id;
      S.teamUpdate(t);
      return S.teamView(t);
    },
    team_invite(conn, d) {
      const s = sessions.get(conn.pid), t = s.team && teams.get(s.team), them = P(String(d.id || ''));
      if (!t) fail('Create a team first');
      if (t.leader !== conn.pid && (t.settings || {}).invite !== 'members') fail('Only the team leader can invite (team setting)');
      if (!them || d.id === conn.pid) fail('Player not found');
      if (blockedEither(conn.pid, d.id)) fail('You cannot invite this player');
      const pv = them.privacy.teamInvites;
      if (pv === 'none' || (pv === 'friends' && !friends(d.id, conn.pid))) fail(`${them.name} only accepts team invitations ${pv === 'none' ? 'from nobody' : 'from friends'}`);
      if (!online(d.id)) fail('Player is offline');
      if (t.members.includes(d.id)) fail('Already in your team');
      if (t.members.length >= 6) fail('Team is full');
      if (t.invited.includes(d.id)) fail('Already invited');
      t.invited.push(d.id);
      push(d.id, 'invite', { kind: 'team', team: t.id, from: P(conn.pid).name, fromId: conn.pid });
      notify(d.id, 'team_invite', `🤝 ${P(conn.pid).name} invited you to a team`, { team: t.id, from: conn.pid });
      S.teamUpdate(t);
      return { ok: true };
    },
    team_settings(conn, d) {
      const s = sessions.get(conn.pid), t = s.team && teams.get(s.team);
      if (!t || t.leader !== conn.pid) fail('Only the team leader can change team settings');
      if (!['leader', 'members'].includes(d.invite)) fail('Invalid setting');
      t.settings = { ...(t.settings || {}), invite: d.invite };
      S.teamUpdate(t);
      return S.teamView(t);
    },
    team_promote(conn, d) {
      const s = sessions.get(conn.pid), t = s.team && teams.get(s.team);
      if (!t || t.leader !== conn.pid) fail('Only the team leader can hand over leadership');
      if (!t.members.includes(d.id) || d.id === conn.pid) fail('Not a team member');
      t.leader = d.id;
      S.teamUpdate(t);
      return S.teamView(t);
    },
    /* clan officer permissions: officers may remove plain members */
    clan_kick(conn, d) {
      const c = H._clanOf(conn.pid, ['leader', 'officer']), role = S.clanRole(c, conn.pid), target = S.clanRole(c, d.id);
      if (d.id === conn.pid || !target) fail('Not a member');
      if (role === 'officer' && target !== 'member') fail('Officers can only remove members');
      c.members = c.members.filter((x) => x !== d.id); c.officers = c.officers.filter((x) => x !== d.id);
      P(d.id).clan = null;
      push(d.id, 'clan', null);
      notify(d.id, 'clan_activity', `🛡 You were removed from ${c.name}`, { clan: c.id });
      clanLog(c, `${P(conn.pid).name} removed ${P(d.id).name}`, 'kick');
      S.clanUpdate(c);
      return { ok: true };
    },
    clan_activity(conn) { const c = H._clanOf(conn.pid); return c.activity.slice(-60).reverse(); },
  };
  // clan chat permission setting (leader): who may post
  const origSettings = H.clan_settings;
  X.clan_settings = (conn, d) => {
    const c = H._clanOf(conn.pid, ['leader']);
    if (d.chat !== undefined) { if (!['members', 'officers'].includes(d.chat)) fail('Invalid chat setting'); c.settings.chat = d.chat; }
    const r = origSettings(conn, d);
    clanLog(c, `${P(conn.pid).name} changed the clan settings`, 'settings');
    return r;
  };

  /* ---------------- wrap existing handlers: privacy checks, notifications, activity ---------------- */
  const wrap = (name, before, after) => { const orig = H[name]; X[name] = (conn, d = {}) => { if (before) before(conn, d); const r = orig(conn, d); if (after) after(conn, d, r); return r; }; };
  wrap('friend_request', (conn, d) => {
    const them = P(String(d.id || '')), me = P(conn.pid);
    if (!them || d.id === conn.pid) fail('Player not found');
    if (them.blocked.includes(conn.pid)) fail('Player not found');
    if (me.requestsIn.includes(d.id)) return; // accepting a pending request is always allowed
    if (them.requestsIn.includes(conn.pid)) fail('Request already sent');
    const pv = them.privacy.friendRequests;
    if (pv === 'none') fail(`${them.name} is not accepting friend requests`);
    if (pv === 'friends_of_friends' && !them.friends.some((f) => me.friends.includes(f))) fail(`${them.name} only accepts requests from friends of friends`);
  }, (conn, d, r) => { if (r && r.ok && P(d.id).friends.includes(conn.pid)) { notify(d.id, 'friend_accept', `🤝 ${P(conn.pid).name} accepted your friend request`, { from: conn.pid }); return; } if (r && r.ok) notify(d.id, 'friend_request', `👋 ${P(conn.pid).name} sent you a friend request`, { from: conn.pid, key: 'fr:' + conn.pid }); });
  wrap('friend_accept', null, (conn, d) => { notify(d.id, 'friend_accept', `🤝 ${P(conn.pid).name} accepted your friend request`, { from: conn.pid }); for (const n of db.notifs[conn.pid] || []) if (n.type === 'friend_request' && n.data.from === d.id) n.read = true; });
  wrap('friend_decline', null, (conn, d) => { for (const n of db.notifs[conn.pid] || []) if (n.type === 'friend_request' && n.data.from === d.id) n.read = true; });
  wrap('block', null, (conn, d) => { const me = P(conn.pid); me.muted = me.muted.filter((x) => x !== d.id); const t = sessions.get(conn.pid) && teams.get(sessions.get(conn.pid).team); if (t) t.invited = t.invited.filter((x) => x !== d.id); });
  wrap('clan_invite', (conn, d) => {
    const them = P(String(d.id || ''));
    if (!them) fail('Player not found');
    const pv = them.privacy.clanInvites;
    if (pv === 'none' || (pv === 'friends' && !friends(d.id, conn.pid))) fail(`${them.name} ${pv === 'none' ? 'does not accept clan invitations' : 'only accepts clan invitations from friends'}`);
  }, (conn, d) => { const c = db.clans[P(conn.pid).clan]; notify(d.id, 'clan_invite', `🛡 ${P(conn.pid).name} invited you to the clan ${c.name} [${c.tag}]`, { clan: c.id }); clanLog(c, `${P(conn.pid).name} invited ${P(d.id).name}`, 'invite'); });
  wrap('clan_join', null, (conn, d, r) => {
    const c = db.clans[d.id]; if (!c) return;
    if (r && r.requested) { for (const m of [c.leader, ...c.officers]) notify(m, 'clan_activity', `🛡 ${P(conn.pid).name} asked to join ${c.name}`, { clan: c.id, key: 'creq:' + c.id }); clanLog(c, `${P(conn.pid).name} asked to join`, 'request'); }
  });
  const origAdd = H._addMember;
  H._addMember = X._addMember = (c, pid) => { const r = origAdd(c, pid); clanLog(c, `${P(pid).name} joined the clan`, 'join'); for (const m of c.members) if (m !== pid) notify(m, 'clan_activity', `🛡 ${P(pid).name} joined ${c.name}`, { clan: c.id, from: pid }); return r; };
  wrap('clan_decide', null, (conn, d) => { const c = db.clans[P(conn.pid).clan]; if (c && !d.accept) clanLog(c, `${P(conn.pid).name} declined a join request`, 'request'); });
  wrap('clan_leave', (conn) => { const c = db.clans[P(conn.pid).clan]; if (c) X._leaving = c; }, (conn) => { const c = X._leaving; X._leaving = null; if (c && db.clans[c.id]) clanLog(c, `${P(conn.pid).name} left the clan`, 'leave'); });
  wrap('clan_role', null, (conn, d) => { const c = db.clans[P(conn.pid).clan]; const role = d.role === 'leader' ? 'the new leader' : d.role === 'officer' ? 'an officer' : 'a member'; clanLog(c, `${P(d.id).name} is now ${role}`, 'role'); notify(d.id, 'clan_activity', `🛡 You are now ${role} of ${c.name}`, { clan: c.id }); });
  wrap('clan_donate', null, (conn, d, r) => { const c = db.clans[P(conn.pid).clan]; if (c && r && r.items) clanLog(c, `${P(conn.pid).name} donated ${Object.entries(r.items).map(([k, v]) => `${v} ${GD.ITEMS[k] ? GD.ITEMS[k].name : k}`).join(', ')}`, 'donate'); });
  wrap('clan_take', null, (conn, d, r) => { const c = db.clans[P(conn.pid).clan], t = r && r.taken; if (c && t) clanLog(c, `${P(conn.pid).name} took ${t[1]} ${GD.ITEMS[t[0]] ? GD.ITEMS[t[0]].name : t[0]} from clan storage`, 'take'); });
  wrap('clan_disband', (conn) => { const c = db.clans[P(conn.pid).clan]; if (c) for (const m of c.members) if (m !== conn.pid) notify(m, 'clan_activity', `🛡 Clan ${c.name} was disbanded`, { clan: c.id }); });
  wrap('team_respond', (conn, d) => { const t = teams.get(d.id); X._team = t; }, (conn, d) => { const t = X._team; X._team = null; if (t && d.accept) for (const m of t.members) if (m !== conn.pid) notify(m, 'player_activity', `🤝 ${P(conn.pid).name} joined your team`, { team: t.id }); for (const n of db.notifs[conn.pid] || []) if (n.type === 'team_invite' && n.data.team === d.id) n.read = true; });
  wrap('room_invite', (conn, d) => {
    const them = P(String(d.id || ''));
    if (them && them.privacy.joinWorld === 'none') fail(`${them.name} does not accept world invitations`);
  });

  /* ---------------- presence: friends hear about logins (if allowed) ---------------- */
  function announceOnline(id) {
    const p = P(id);
    if (!p || p.privacy.online === 'nobody') return;
    for (const f of p.friends) if (online(f) && !P(f).muted.includes(id)) notify(f, 'player_activity', `🟢 ${p.name} is online`, { from: id, key: 'on:' + id });
  }
  /* admin: remove a message everywhere it is stored and on every screen */
  function deleteMessage(id, by) {
    const hide = (m) => { if (m && m.id === id && !m.deleted) { m.deleted = true; m.text = '[message removed by a moderator]'; return true; } return false; };
    let hit = db.chat.global.some(hide);
    for (const c of Object.values(db.clans)) hit = c.chat.some(hide) || hit;
    for (const c of Object.values(db.convos)) hit = c.msgs.some(hide) || hit;
    for (const t of teams.values()) hit = (t.chat || []).some(hide) || hit;
    for (const e of localRecent) hit = hide(e.msg) || hit;
    if (!hit) return false;
    for (const [pid, s] of sessions) if (s.conn && s.conn.open) push(pid, 'chat_del', { id, by });
    persist();
    return true;
  }
  return {
    handlers: X, notify, visibleOnline, migrate, announceOnline, deleteMessage, pmUnread, unreadNotifs,
    helloExtra: (id) => ({ notifUnread: unreadNotifs(id), pmUnread: pmUnread(id), mutedPlayers: P(id).muted, notifPrefs: P(id).notifPrefs, chatConfig: { global: GD.SERVER_CFG.globalChat, localRange: GD.SERVER_CFG.localChatRange, slowMode: GD.SERVER_CFG.globalSlowMode } }),
    NOTIF_TYPES, PRIV,
  };
};

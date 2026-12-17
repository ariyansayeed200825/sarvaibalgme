/* =====================================================================
   Part 10 — ADMIN SERVER: authentication, roles & permissions, audit
   log, dashboard, player management & moderation, reports, content
   management (validated overrides), world events, settings,
   analytics, admin accounts and backups.

   Security model
   - Admin accounts are completely separate from player identities.
     Passwords are hashed with scrypt (per-account salt); sessions are
     random 256-bit bearer tokens stored only as SHA-256 hashes, with
     idle (30 min) and absolute (8 h) expiry. Logout revokes the token.
   - EVERY endpoint checks the session and the role permission on the
     server. The admin web page only hides what the server refuses
     anyway. Normal players have no route to any of this: the game
     WebSocket has no admin handlers and player tokens are not accepted.
   - Login attempts and API calls are rate limited; repeated failed
     logins lock the account/IP pair for 15 minutes.
   - The audit log is append-only (no endpoint edits or deletes it)
     and hash-chained, so tampering with the stored file is detectable
     (GET /api/admin/audit/verify).
   - First run: no admin exists. A one-time setup code is written to
     server/data/admin-setup-code.txt (and the console); it creates
     the Owner account and is then destroyed.
   ===================================================================== */
const ROLES = { owner: 5, super_admin: 4, admin: 3, moderator: 2, support: 1 };
const ROLE_NAMES = { owner: 'Owner', super_admin: 'Super Admin', admin: 'Admin', moderator: 'Moderator', support: 'Support' };
const ALL_PERMS = ['dashboard.view', 'players.view', 'players.moderate', 'players.suspend', 'reports.view', 'reports.note', 'reports.manage', 'content.view', 'content.edit', 'content.delete',
  'events.view', 'events.manage', 'settings.view', 'settings.edit', 'analytics.view', 'audit.view', 'admins.view', 'admins.manage', 'backup.manage'];
const PERMS = {
  owner: ALL_PERMS,
  super_admin: ALL_PERMS,
  admin: ALL_PERMS.filter((p) => !['admins.manage', 'backup.manage'].includes(p)),
  moderator: ['dashboard.view', 'players.view', 'players.moderate', 'reports.view', 'reports.note', 'reports.manage', 'content.view', 'events.view', 'audit.view'],
  support: ['dashboard.view', 'players.view', 'reports.view', 'reports.note'],
};
const REPORT_CATS = ['cheating', 'harassment', 'spam', 'offensive_name', 'griefing', 'other'];
const REPORT_STATUS = ['pending', 'under_review', 'resolved', 'rejected'];
const IDLE_MS = 30 * 60000, ABS_MS = 8 * 3600000;

module.exports = function installAdmin(S) {
  const { crypto, fs, path, DATA_DIR, now, clampStr, GD, sessions, rooms, P, push, online, persist } = S;
  const db = S.db;
  db.admins = db.admins || {};
  db.audit = db.audit || [];
  db.content = db.content || { rev: 0, entries: {}, retired: [], history: [] };
  db.config = db.config || { game: {}, server: {} };
  db.modlog = db.modlog || [];
  db.analytics = db.analytics || { days: {} };
  db.eventHistory = db.eventHistory || [];
  db.reports = db.reports || [];
  // older reports (Part 4) get ids, status and history
  for (const r of db.reports) if (!r.id) Object.assign(r, { id: 'R' + crypto.randomBytes(4).toString('hex').toUpperCase(), category: REPORT_CATS.includes(r.reason) ? r.reason : 'other', status: 'pending', notes: [], history: [{ at: r.at, by: 'system', status: 'pending' }] });

  const adminSessions = new Map(); // tokenHash -> { adminId, created, last, ip }
  const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
  const activity = []; // recent server activity (real events, in memory)
  const started = now();
  let lag = 0, lastTick = Date.now();
  setInterval(() => { const t = Date.now(); lag = Math.max(0, t - lastTick - 1000); lastTick = t; }, 1000).unref();

  /* ---------------- helpers ---------------- */
  class AErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }
  const bad = (msg) => { throw new AErr(400, msg); };
  const deny = (msg = 'You do not have permission for this action') => { throw new AErr(403, msg); };
  const pwHash = (pw, salt) => crypto.scryptSync(String(pw), salt, 64).toString('hex');
  const strongPw = (pw) => typeof pw === 'string' && pw.length >= 10 && pw.length <= 128 && /[A-Za-z]/.test(pw) && /[0-9]/.test(pw);
  const day = (t = now()) => new Date(t).toISOString().slice(0, 10);
  const can = (a, perm) => (PERMS[a.role] || []).includes(perm);
  const need = (a, perm) => { if (!can(a, perm)) { audit(a, 'permission.denied', perm, 'denied'); deny(); } };
  const adminView = (a) => ({ id: a.id, username: a.username, role: a.role, roleName: ROLE_NAMES[a.role], disabled: !!a.disabled, created: a.created, lastLogin: a.lastLogin || null, perms: PERMS[a.role] });
  const note = (text, kind = 'info') => { activity.unshift({ at: now(), text, kind }); if (activity.length > 60) activity.pop(); };

  /* ---------------- audit log (append-only, hash chained) ---------------- */
  function audit(a, action, target, result, reason, details) {
    const prev = db.audit.length ? db.audit[db.audit.length - 1].hash : 'GENESIS';
    const e = { seq: db.audit.length + 1, at: now(), admin: a ? a.id : 'system', adminName: a ? a.username : 'system', action, target: target == null ? '' : String(target).slice(0, 120), result, reason: reason ? String(reason).slice(0, 300) : '', details: details || null };
    e.hash = sha(prev + JSON.stringify([e.seq, e.at, e.admin, e.action, e.target, e.result, e.reason, e.details]));
    db.audit.push(e);
    persist();
    return e;
  }
  function verifyAudit() {
    let prev = 'GENESIS';
    for (let i = 0; i < db.audit.length; i++) {
      const e = db.audit[i];
      if (e.seq !== i + 1 || e.hash !== sha(prev + JSON.stringify([e.seq, e.at, e.admin, e.action, e.target, e.result, e.reason, e.details]))) return { ok: false, brokenAt: i + 1, entries: db.audit.length };
      prev = e.hash;
    }
    return { ok: true, entries: db.audit.length };
  }

  /* ---------------- analytics (real counters recorded from now on) ---------------- */
  function count(key, n = 1, pid) {
    const d = (db.analytics.days[day()] = db.analytics.days[day()] || { c: {}, players: {} });
    d.c[key] = (d.c[key] || 0) + n;
    if (pid) d.players[pid] = 1;
    const on = [...sessions.values()].filter((s) => s.conn && s.conn.open).length;
    d.c.peakOnline = Math.max(d.c.peakOnline || 0, on);
    const keys = Object.keys(db.analytics.days).sort();
    while (keys.length > 90) delete db.analytics.days[keys.shift()];
  }

  /* ---------------- content & config ---------------- */
  const R = GD.ContentRules;
  function contentPayload() { return { rev: db.content.rev, entries: db.content.entries, config: db.config }; }
  function applyContent() { R.apply(contentPayload()); }
  function broadcastContent() { for (const [id, s] of sessions) if (s.conn && s.conn.open) push(id, 'content', contentPayload()); }
  // sanitize stored config against the schema (drops anything invalid) and apply
  for (const sec of ['game', 'server']) { const c = db.config[sec] = db.config[sec] || {}; for (const k in c) { try { c[k] = R.checkConfig(sec, k, c[k]); } catch (e) { delete c[k]; } } }
  applyContent();

  /* ---------------- moderation helpers (also used by the game server) ---------------- */
  function active(p, kind) { const r = p && p.restrictions && p.restrictions[kind]; return r && (r.until === null || r.until > now()) ? r : null; }
  const mod = {
    muted: (pid) => active(P(pid), 'mute'),
    suspended: (pid) => active(P(pid), 'suspend'),
  };

  /* ---------------- bootstrap: one-time owner setup code ---------------- */
  let setupCode = null;
  const setupFile = path.join(DATA_DIR, 'admin-setup-code.txt');
  if (!Object.keys(db.admins).length) {
    setupCode = crypto.randomBytes(9).toString('hex').toUpperCase();
    try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(setupFile, setupCode + '\n', { mode: 0o600 }); } catch (e) {}
    console.log(`  Admin:     no admin yet — open /admin/ and use the setup code in ${setupFile}`);
  }

  /* ---------------- rate limiting ---------------- */
  const buckets = new Map();
  function rate(key, max, windowMs) {
    const t = now(), arr = (buckets.get(key) || []).filter((x) => t - x < windowMs);
    if (arr.length >= max) { buckets.set(key, arr); return false; }
    arr.push(t); buckets.set(key, arr);
    return true;
  }
  const failed = new Map(); // "user|ip" -> [times]
  setInterval(() => { const t = now(); for (const [k, s] of adminSessions) if (t - s.last > IDLE_MS || t - s.created > ABS_MS) adminSessions.delete(k); for (const [k, v] of buckets) if (!v.some((x) => t - x < 3600000)) buckets.delete(k); }, 60000).unref();

  function session(req) {
    const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '');
    if (!m) throw new AErr(401, 'Sign in required');
    const key = sha(m[1]), s = adminSessions.get(key);
    if (!s) throw new AErr(401, 'Session expired — sign in again');
    const t = now();
    if (t - s.last > IDLE_MS || t - s.created > ABS_MS) { adminSessions.delete(key); throw new AErr(401, 'Session expired — sign in again'); }
    const a = db.admins[s.adminId];
    if (!a || a.disabled) { adminSessions.delete(key); throw new AErr(401, 'Account disabled'); }
    if (!rate('api:' + key, 300, 60000)) throw new AErr(429, 'Too many requests — slow down');
    s.last = t;
    return { a, key };
  }

  /* ---------------- data views ---------------- */
  const summaryOf = (p) => (p.profile && p.profile.summary) || null;
  function playerRow(p) {
    return { id: p.id, name: p.name, created: p.created, lastSeen: p.lastSeen, online: online(p.id), level: (p.profile || {}).level || 1, clan: p.clan && db.clans[p.clan] ? db.clans[p.clan].name : null,
      muted: !!mod.muted(p.id), suspended: !!mod.suspended(p.id), reports: db.reports.filter((r) => r.against === p.id && ['pending', 'under_review'].includes(r.status)).length, day: (summaryOf(p) || {}).day || null };
  }
  function playerDetail(p) {
    const c = p.clan && db.clans[p.clan];
    return {
      ...playerRow(p), character: (p.profile || {}).character, avatar: (p.profile || {}).avatar, stats: (p.profile || {}).stats || {}, summary: summaryOf(p), summaryNote: 'Progress and survival statistics are reported by the player\'s game client (single-player progress is stored on their device).',
      clanInfo: c ? { id: c.id, name: c.name, tag: c.tag, role: c.leader === p.id ? 'leader' : c.officers.includes(p.id) ? 'officer' : 'member', members: c.members.length, level: c.level } : null,
      friends: p.friends.length, blocked: p.blocked.length, privacy: p.privacy,
      worlds: Object.values(db.worlds).filter((w) => w.owner === p.id).map((w) => ({ id: w.id, name: w.name, island: w.island, structures: w.structures.length })),
      restrictions: { mute: mod.muted(p.id), suspend: mod.suspended(p.id) },
      reportsAgainst: db.reports.filter((r) => r.against === p.id).map(reportRow), reportsBy: db.reports.filter((r) => r.by === p.id).map(reportRow),
      history: db.modlog.filter((m) => m.player === p.id).slice(-50).reverse(),
    };
  }
  function reportRow(r) { return { id: r.id, at: r.at, by: r.by, byName: P(r.by) ? P(r.by).name : r.by, against: r.against, againstName: P(r.against) ? P(r.against).name : r.against, category: r.category, reason: r.reason, text: r.text, status: r.status, notes: r.notes, history: r.history, resolution: r.resolution || null, message: r.message || null, context: r.context || [] }; }
  function worldEvents() {
    const out = { active: [], upcoming: [] };
    for (const r of rooms.values()) {
      if (r.status !== 'in_game') continue;
      const w = db.worlds[r.worldId] || {};
      if (r.event) out.active.push({ room: r.id, world: r.worldId, worldName: w.name || r.name, island: r.island, type: r.event.type, name: (GD.EVENT_TYPES[r.event.type] || {}).name, endsIn: Math.max(0, Math.round((r.event.until - now()) / 1000)), claims: (r.event.claims || []).length, players: r.players.length, by: r.event.by || 'scheduler' });
      else out.upcoming.push({ room: r.id, world: r.worldId, worldName: w.name || r.name, island: r.island, in: r.nextEvent ? Math.max(0, Math.round((r.nextEvent - now()) / 1000)) : null, players: r.players.length, paused: !SERVER_CFG_().sharedEvents || GD.GAME_CFG.eventFrequency === 0 });
    }
    return out;
  }
  const SERVER_CFG_ = () => GD.SERVER_CFG;

  function dashboard() {
    const players = Object.values(db.players);
    const onlineIds = players.filter((p) => online(p.id)).map((p) => p.id);
    const sums = players.map(summaryOf).filter((x) => x && x.questsActive !== undefined); // summaries sent from inside a game
    let dbSize = null; try { dbSize = fs.statSync(path.join(DATA_DIR, 'db.json')).size; } catch (e) {}
    const ev = worldEvents();
    return {
      totals: {
        players: players.length, online: onlineIds.length, islands: GD.ISLANDS.length, npcs: GD.NPC_DEFS.length, items: Object.keys(GD.ITEMS).length,
        questDefinitions: GD.QUESTS.length, activeQuests: sums.length ? sums.reduce((n, s) => n + (s.questsActive || 0), 0) : null, activeQuestsReporters: sums.length,
        activeEvents: ev.active.length, clans: Object.values(db.clans).filter((c) => c.members.length).length, worlds: Object.keys(db.worlds).length,
        rooms: rooms.size, inGame: [...rooms.values()].filter((r) => r.status === 'in_game').length,
        openReports: db.reports.filter((r) => ['pending', 'under_review'].includes(r.status)).length, restricted: players.filter((p) => mod.muted(p.id) || mod.suspended(p.id)).length,
      },
      server: { status: 'online', uptime: Math.round((now() - started) / 1000), version: S.VERSION, node: process.version, contentRev: db.content.rev },
      health: { memoryMB: Math.round(process.memoryUsage().rss / 1048576), heapMB: Math.round(process.memoryUsage().heapUsed / 1048576), eventLoopLagMs: lag, dbSizeKB: dbSize === null ? null : Math.round(dbSize / 1024), lastSave: S.saveState(), auditIntact: verifyAudit().ok, adminSessions: adminSessions.size },
      activity: activity.slice(0, 15),
      adminActivity: db.audit.slice(-10).reverse().map((e) => ({ at: e.at, adminName: e.adminName, action: e.action, target: e.target, result: e.result })),
      reports: db.reports.slice(-6).reverse().map(reportRow),
      onlinePlayers: onlineIds.slice(0, 20).map((id) => ({ id, name: P(id).name })),
    };
  }
  function analytics() {
    const days = Object.keys(db.analytics.days).sort().slice(-30).map((d) => ({ day: d, ...db.analytics.days[d].c, activePlayers: Object.keys(db.analytics.days[d].players).length }));
    const sums = Object.values(db.players).map(summaryOf).filter(Boolean);
    const sum = (k) => sums.reduce((n, s) => n + (Number(s[k]) || 0), 0);
    const islands = {};
    for (const s of sums) for (const i of s.islands || []) islands[i] = (islands[i] || 0) + 1;
    const chapters = {}, inGame = sums.filter((x) => x.day);
    for (const s of sums) if (s.chapter) chapters['Chapter ' + s.chapter] = (chapters['Chapter ' + s.chapter] || 0) + 1;
    return {
      server: days, recordedDays: days.length,
      clients: sums.length ? {
        reporters: sums.length,
        progression: { avgDay: inGame.length ? Math.round(inGame.reduce((n, x) => n + x.day, 0) / inGame.length) : null, inGame: inGame.length, chapters, mainStory: sum('mainStory'), endings: sum('endings') },
        exploration: { islands, discoveries: sum('discoveries'), storyDiscoveries: sum('storyDiscoveries') },
        quests: { completed: sum('questsDone'), active: sum('questsActive'), dailies: sum('dailies') },
        farming: { harvested: sum('harvested'), planted: sum('planted'), meals: sum('meals') },
        building: { structures: sum('structures'), upgrades: sum('upgrades') },
        resources: { wood: sum('wood'), stone: sum('stone'), scrap: sum('scrap'), fiber: sum('fiber') },
        vehicles: { repairs: sum('vehicleRepairs'), trips: sum('trips') },
        npcs: { talks: sum('npcTalks'), trades: sum('npcTrades') },
        events: { completed: sum('events') },
        survival: { deaths: sum('deaths'), days: sum('day') },
      } : null,
    };
  }

  /* ---------------- moderation ---------------- */
  function moderate(a, d) {
    const p = P(String(d.player || ''));
    if (!p) bad('Player not found');
    const action = String(d.action || ''), reason = clampStr(d.reason, 300);
    if (!['warn', 'mute', 'unmute', 'suspend', 'unsuspend', 'kick'].includes(action)) bad('Unknown action');
    need(a, ['suspend', 'unsuspend'].includes(action) ? 'players.suspend' : 'players.moderate');
    if (reason.length < 3) bad('A reason is required');
    if (d.confirm !== true) bad('Confirm the action');
    let minutes = null;
    if (['mute', 'suspend'].includes(action)) {
      minutes = d.minutes === null || d.minutes === 'permanent' ? null : Math.floor(d.minutes);
      if (minutes !== null && !(minutes >= 5 && minutes <= 525600)) bad('Duration must be 5 minutes to 365 days (or permanent)');
      if (minutes === null && ROLES[a.role] < ROLES.admin) deny('Moderators can only apply temporary restrictions');
      if (minutes !== null && minutes > 10080 && ROLES[a.role] < ROLES.admin) deny('Moderators can restrict for at most 7 days');
    }
    if (action === 'kick' && !online(p.id)) bad('Player is not online');
    p.restrictions = p.restrictions || {};
    const until = minutes === null ? null : now() + minutes * 60000;
    if (action === 'mute') p.restrictions.mute = { until, reason, by: a.id, at: now() };
    if (action === 'unmute') { if (!mod.muted(p.id)) bad('Player is not muted'); delete p.restrictions.mute; }
    if (action === 'suspend') p.restrictions.suspend = { until, reason, by: a.id, at: now() };
    if (action === 'unsuspend') { if (!mod.suspended(p.id)) bad('Player is not suspended'); delete p.restrictions.suspend; }
    if (action === 'warn') push(p.id, 'notice', { text: `⚠ Warning from the moderators: ${reason}` });
    if (action === 'mute') push(p.id, 'notice', { text: `🔇 Your chat is restricted ${until ? 'until ' + new Date(until).toUTCString() : 'permanently'}. Reason: ${reason}` });
    if (['suspend', 'kick'].includes(action)) S.kick(p.id, action === 'kick' ? `Removed by a moderator: ${reason}` : `Account suspended${until ? ' until ' + new Date(until).toUTCString() : ''}. Reason: ${reason}`);
    const entry = { id: 'M' + crypto.randomBytes(4).toString('hex').toUpperCase(), at: now(), admin: a.id, adminName: a.username, player: p.id, playerName: p.name, action, reason, minutes, until, report: d.report || null };
    db.modlog.push(entry);
    audit(a, 'moderation.' + action, p.id, 'ok', reason, { minutes, report: d.report || null });
    note(`${a.username} ${action === 'kick' ? 'kicked' : action + 'd'} ${p.name}`, 'mod');
    persist();
    return entry;
  }

  /* ---------------- content changes ---------------- */
  function contentChange(a, d) {
    const type = String(d.type || ''), id = String(d.id || ''), op = String(d.op || '');
    const key = `${type}:${id}`, reason = clampStr(d.reason, 300);
    if (!R.TYPES[type]) bad('Unknown content type');
    if (!['edit', 'create', 'disable', 'enable', 'delete'].includes(op)) bad('Unknown operation');
    need(a, op === 'delete' ? 'content.delete' : 'content.edit');
    const cur = db.content.entries[key];
    const before = cur ? JSON.parse(JSON.stringify(cur)) : null;
    let after;
    if (op === 'delete') {
      if (!cur || cur.op !== 'create') bad('Only admin-created records can be deleted (shipped game data can be edited or disabled)');
      if (d.confirm !== id) bad(`Type the ID "${id}" to confirm deletion`);
      const uses = R.inUse(type, id);
      if (uses.length) bad(`Still in use: ${uses.slice(0, 6).join(', ')}`);
      delete db.content.entries[key];
      db.content.retired.push(key); // ids are never reused (reward ledgers stay unambiguous)
      after = null;
    } else if (op === 'enable') {
      if (!cur || cur.op !== 'disable') bad('This record is not disabled');
      delete db.content.entries[key];
      after = null;
    } else {
      if (op === 'create' && (cur || db.content.retired.includes(key))) bad(`ID "${id}" is already used`);
      if (op === 'edit' && cur && cur.op === 'disable') bad('Enable the record before editing it');
      const v = R.validate(type, id, op, d.data);
      if (v.errors.length) { const e = new AErr(422, 'Validation failed'); e.errors = v.errors; throw e; }
      if (op === 'create') after = { type, id, op, data: v.clean };
      else if (op === 'disable') after = { type, id, op: 'disable' };
      else if (cur && cur.op === 'create') after = { type, id, op: 'create', data: Object.assign({}, cur.data, v.clean) };
      else after = { type, id, op: 'edit', data: Object.assign({}, cur ? cur.data : {}, v.clean) };
      db.content.entries[key] = after;
    }
    // apply on the server, then make sure every record is still consistent; roll back if not
    try { applyContent(); } catch (e) { if (before) db.content.entries[key] = before; else delete db.content.entries[key]; applyContent(); bad('Change could not be applied: ' + e.message); }
    db.content.rev++;
    const change = { n: db.content.history.length + 1, rev: db.content.rev, at: now(), admin: a.id, adminName: a.username, key, op, reason, before, after };
    db.content.history.push(change);
    if (db.content.history.length > 500) db.content.history.splice(0, db.content.history.length - 500);
    audit(a, `content.${op}`, key, 'ok', reason, { rev: db.content.rev });
    note(`${a.username}: ${op} ${key}`, 'content');
    persist();
    broadcastContent();
    return { ok: true, rev: db.content.rev, change: change.n };
  }
  function contentRevert(a, d) {
    need(a, 'content.edit');
    const ch = db.content.history.find((c) => c.n === Math.floor(d.change));
    if (!ch) bad('Change not found');
    if (d.confirm !== true) bad('Confirm the revert');
    const key = ch.key, cur = db.content.entries[key] || null;
    if (JSON.stringify(cur) !== JSON.stringify(ch.after)) bad('The record changed again after this change — revert the newer change first');
    if (ch.before) db.content.entries[key] = ch.before; else delete db.content.entries[key];
    if (ch.before && ch.before.op === 'create') db.content.retired = db.content.retired.filter((k) => k !== key);
    try { applyContent(); } catch (e) { if (cur) db.content.entries[key] = cur; else delete db.content.entries[key]; applyContent(); bad('Revert failed: ' + e.message); }
    db.content.rev++;
    db.content.history.push({ n: db.content.history.length + 1, rev: db.content.rev, at: now(), admin: a.id, adminName: a.username, key, op: 'revert', reason: `revert of change #${ch.n}`, before: cur, after: ch.before });
    audit(a, 'content.revert', key, 'ok', clampStr(d.reason, 300) || `change #${ch.n}`);
    persist();
    broadcastContent();
    return { ok: true, rev: db.content.rev };
  }

  /* ---------------- admin accounts ---------------- */
  function createAdmin(a, d, bootstrap) {
    const username = clampStr(d.username, 24).toLowerCase(), role = String(d.role || '');
    if (!/^[a-z0-9_.-]{3,24}$/.test(username)) bad('Username: 3–24 letters, digits, _ . -');
    if (Object.values(db.admins).some((x) => x.username === username)) bad('Username already exists');
    if (!ROLES[role]) bad('Unknown role');
    if (!strongPw(d.password)) bad('Password: at least 10 characters with letters and digits');
    if (!bootstrap) { need(a, 'admins.manage'); if (ROLES[role] > ROLES[a.role] || (ROLES[role] === ROLES[a.role] && a.role !== 'owner')) deny('You can only create accounts below your own role'); }
    const id = 'A' + crypto.randomBytes(5).toString('hex').toUpperCase(), salt = crypto.randomBytes(16).toString('hex');
    db.admins[id] = { id, username, role, salt, pw: pwHash(d.password, salt), created: now(), disabled: false };
    audit(bootstrap ? db.admins[id] : a, bootstrap ? 'admin.setup_owner' : 'admin.create', username, 'ok', null, { role });
    persist();
    return adminView(db.admins[id]);
  }
  function updateAdmin(a, id, d) {
    need(a, 'admins.manage');
    const t = db.admins[id];
    if (!t) bad('Admin not found');
    if (t.id === a.id) bad('Change your own account in your profile');
    if (ROLES[t.role] > ROLES[a.role] || (ROLES[t.role] === ROLES[a.role] && a.role !== 'owner')) deny('You cannot change an account at or above your role');
    const owners = () => Object.values(db.admins).filter((x) => x.role === 'owner' && !x.disabled).length;
    const changes = {};
    if (d.role !== undefined) {
      if (!ROLES[d.role]) bad('Unknown role');
      if (ROLES[d.role] > ROLES[a.role] || (ROLES[d.role] === ROLES[a.role] && a.role !== 'owner')) deny('You cannot grant a role at or above your own');
      if (t.role === 'owner' && d.role !== 'owner' && owners() <= 1) bad('The last owner cannot be demoted');
      changes.role = [t.role, d.role]; t.role = d.role;
    }
    if (d.disabled !== undefined) {
      if (t.role === 'owner' && d.disabled && owners() <= 1) bad('The last owner cannot be disabled');
      changes.disabled = [!!t.disabled, !!d.disabled]; t.disabled = !!d.disabled;
      if (t.disabled) for (const [k, s] of adminSessions) if (s.adminId === t.id) adminSessions.delete(k);
    }
    if (d.password !== undefined) {
      if (!strongPw(d.password)) bad('Password: at least 10 characters with letters and digits');
      t.salt = crypto.randomBytes(16).toString('hex'); t.pw = pwHash(d.password, t.salt); changes.password = 'reset';
      for (const [k, s] of adminSessions) if (s.adminId === t.id) adminSessions.delete(k);
    }
    if (!Object.keys(changes).length) bad('Nothing to change');
    audit(a, changes.role ? 'admin.permissions' : 'admin.update', t.username, 'ok', clampStr(d.reason, 300), changes);
    persist();
    return adminView(t);
  }

  /* ---------------- backups ---------------- */
  const BK = path.join(DATA_DIR, 'backups');
  function makeBackup(label) {
    fs.mkdirSync(BK, { recursive: true });
    const name = `db-${new Date().toISOString().replace(/[:.]/g, '-')}${label ? '-' + label : ''}.json`;
    fs.writeFileSync(path.join(BK, name), JSON.stringify(db));
    const all = fs.readdirSync(BK).filter((f) => f.endsWith('.json')).sort();
    while (all.length > 30) fs.unlinkSync(path.join(BK, all.shift()));
    return name;
  }
  function listBackups() { try { return fs.readdirSync(BK).filter((f) => f.endsWith('.json')).sort().reverse().map((f) => ({ name: f, size: fs.statSync(path.join(BK, f)).size, at: fs.statSync(path.join(BK, f)).mtimeMs })); } catch (e) { return []; } }
  function restoreBackup(a, d) {
    need(a, 'backup.manage');
    if (a.role !== 'owner') deny('Only an owner can restore a backup');
    const name = String(d.name || '');
    if (!/^db-[0-9TZ-]+(-[a-z-]+)?\.json$/.test(name) || !fs.existsSync(path.join(BK, name))) bad('Backup not found');
    if (d.confirm !== 'RESTORE') bad('Type RESTORE to confirm');
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(BK, name), 'utf8')); } catch (e) { bad('Backup file is damaged'); }
    if (!data || typeof data.players !== 'object' || typeof data.worlds !== 'object') bad('Backup file is not a valid game database');
    const safety = makeBackup('pre-restore');
    // keep the current admin accounts and the full audit trail: a restore never rewrites who did what
    const keepAdmins = db.admins, keepAudit = db.audit;
    for (const k of Object.keys(db)) delete db[k];
    Object.assign(db, data, { admins: keepAdmins, audit: keepAudit });
    db.content = db.content || { rev: 0, entries: {}, retired: [], history: [] };
    db.config = db.config || { game: {}, server: {} };
    for (const k of ['modlog', 'eventHistory', 'reports']) db[k] = db[k] || [];
    db.analytics = db.analytics || { days: {} };
    applyContent();
    broadcastContent();
    audit(a, 'backup.restore', name, 'ok', clampStr(d.reason, 300), { safetyBackup: safety });
    persist();
    return { ok: true, safetyBackup: safety };
  }
  // automatic backup at start-up (when there is data)
  try { if (Object.keys(db.players).length || Object.keys(db.admins).length) makeBackup('startup'); } catch (e) { console.error('Backup failed:', e.message); }

  /* ---------------- HTTP plumbing ---------------- */
  const SEC_HEADERS = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' };
  function send(res, code, obj) { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', ...SEC_HEADERS }); res.end(JSON.stringify(obj)); }
  function body(req) {
    return new Promise((resolve, reject) => {
      let n = 0; const chunks = [];
      req.on('data', (c) => { n += c.length; if (n > 256 * 1024) { reject(new AErr(413, 'Request too large')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { if (!n) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(new AErr(400, 'Invalid JSON')); } });
      req.on('error', reject);
    });
  }
  const ip = (req) => (req.socket && req.socket.remoteAddress) || '?';

  async function api(req, res, url) {
    const m = req.method, parts = url.replace(/^\/api\/admin\/?/, '').split('/').filter(Boolean), [r0, r1, r2] = parts;
    const d = m === 'POST' ? await body(req) : {};
    const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    /* ---- public: setup state, setup, login ---- */
    if (r0 === 'state' && m === 'GET') return { setup: !!setupCode };
    if (r0 === 'setup' && m === 'POST') {
      if (!setupCode) deny('Setup is already complete');
      if (!rate('setup:' + ip(req), 10, 900000)) throw new AErr(429, 'Too many attempts');
      if (!crypto.timingSafeEqual(Buffer.from(sha(String(d.code || '').trim().toUpperCase())), Buffer.from(sha(setupCode)))) { audit(null, 'admin.setup', '', 'failed', 'wrong setup code'); deny('Wrong setup code'); }
      const a = createAdmin(null, { username: d.username, password: d.password, role: 'owner' }, true);
      setupCode = null; try { fs.unlinkSync(setupFile); } catch (e) {}
      return { ok: true, admin: a };
    }
    if (r0 === 'login' && m === 'POST') {
      const u = clampStr(d.username, 24).toLowerCase(), fk = u + '|' + ip(req);
      if (!rate('login:' + ip(req), 30, 900000)) throw new AErr(429, 'Too many login attempts — wait 15 minutes');
      const fails = (failed.get(fk) || []).filter((t) => now() - t < 900000);
      if (fails.length >= 5) { audit(null, 'admin.login', u, 'locked', 'too many failed attempts'); throw new AErr(429, 'Account temporarily locked after failed attempts — wait 15 minutes'); }
      const a = Object.values(db.admins).find((x) => x.username === u);
      const ok = a && crypto.timingSafeEqual(Buffer.from(pwHash(d.password || '', a.salt), 'hex'), Buffer.from(a.pw, 'hex'));
      if (!ok || a.disabled) {
        fails.push(now()); failed.set(fk, fails);
        audit(a || null, 'admin.login', u, 'failed', a && a.disabled ? 'account disabled' : 'wrong username or password');
        throw new AErr(401, 'Wrong username or password');
      }
      failed.delete(fk);
      const token = crypto.randomBytes(32).toString('hex');
      adminSessions.set(sha(token), { adminId: a.id, created: now(), last: now(), ip: ip(req) });
      a.lastLogin = now();
      audit(a, 'admin.login', a.username, 'ok');
      return { token, admin: adminView(a), idleMinutes: IDLE_MS / 60000 };
    }
    /* ---- everything below requires a valid session ---- */
    const { a, key } = session(req);
    if (r0 === 'logout' && m === 'POST') { adminSessions.delete(key); audit(a, 'admin.logout', a.username, 'ok'); return { ok: true }; }
    if (r0 === 'me' && m === 'GET') return { admin: adminView(a), sessions: [...adminSessions.values()].filter((s) => s.adminId === a.id).map((s) => ({ created: s.created, last: s.last, ip: s.ip })), recent: db.audit.filter((e) => e.admin === a.id).slice(-20).reverse() };
    if (r0 === 'me' && r1 === 'password' && m === 'POST') {
      if (!crypto.timingSafeEqual(Buffer.from(pwHash(d.old || '', a.salt), 'hex'), Buffer.from(a.pw, 'hex'))) { audit(a, 'admin.password', a.username, 'failed', 'wrong current password'); bad('Current password is wrong'); }
      if (!strongPw(d.password)) bad('Password: at least 10 characters with letters and digits');
      a.salt = crypto.randomBytes(16).toString('hex'); a.pw = pwHash(d.password, a.salt);
      for (const [k, s] of adminSessions) if (s.adminId === a.id && k !== key) adminSessions.delete(k);
      audit(a, 'admin.password', a.username, 'ok'); persist();
      return { ok: true };
    }
    if (r0 === 'dashboard') { need(a, 'dashboard.view'); return dashboard(); }
    if (r0 === 'players' && m === 'GET' && !r1) {
      need(a, 'players.view');
      const s = String(q.q || '').toLowerCase().trim(), f = q.filter || 'all';
      let list = Object.values(db.players).filter((p) => !s || p.id.toLowerCase().includes(s) || p.name.toLowerCase().includes(s));
      if (f === 'online') list = list.filter((p) => online(p.id));
      if (f === 'restricted') list = list.filter((p) => mod.muted(p.id) || mod.suspended(p.id));
      if (f === 'reported') list = list.filter((p) => db.reports.some((r) => r.against === p.id && ['pending', 'under_review'].includes(r.status)));
      list.sort((x, y) => (y.lastSeen || 0) - (x.lastSeen || 0));
      const page = Math.max(0, Math.floor(q.page) || 0);
      return { total: list.length, page, rows: list.slice(page * 50, page * 50 + 50).map(playerRow) };
    }
    if (r0 === 'players' && r1 && m === 'GET') { need(a, 'players.view'); const p = P(r1); if (!p) throw new AErr(404, 'Player not found'); audit(a, 'player.view', p.id, 'ok'); return playerDetail(p); }
    if (r0 === 'moderate' && m === 'POST') return moderate(a, d);
    if (r0 === 'messages' && r1 === 'delete' && m === 'POST') {
      // Part 11: remove a reported chat message everywhere (stored history and open chat windows)
      need(a, 'players.moderate');
      const id = String(d.id || ''), reason = clampStr(d.reason, 300);
      if (!/^M[A-Z0-9]{6,12}$/.test(id)) bad('Unknown message');
      if (reason.length < 3) bad('A reason is required');
      if (d.confirm !== true) bad('Confirm the action');
      if (!S.deleteMessage(id, a.username)) bad('Message not found (it may have expired)');
      for (const r of db.reports) if (r.message && r.message.id === id) r.message.removed = { by: a.username, at: now() };
      db.modlog.push({ id: 'M' + crypto.randomBytes(4).toString('hex').toUpperCase(), at: now(), admin: a.id, adminName: a.username, player: d.player || null, playerName: d.player && P(d.player) ? P(d.player).name : null, action: 'remove_message', reason, minutes: null, until: null, report: d.report || null });
      audit(a, 'moderation.remove_message', id, 'ok', reason);
      persist();
      return { ok: true };
    }
    if (r0 === 'modlog' && m === 'GET') { need(a, 'players.view'); return db.modlog.filter((x) => !q.player || x.player === q.player).slice(-200).reverse(); }
    if (r0 === 'reports' && m === 'GET' && !r1) {
      need(a, 'reports.view');
      let list = db.reports.slice().reverse();
      if (q.status) list = list.filter((r) => r.status === q.status);
      if (q.category) list = list.filter((r) => r.category === q.category);
      return { categories: REPORT_CATS, statuses: REPORT_STATUS, rows: list.slice(0, 300).map(reportRow) };
    }
    if (r0 === 'reports' && r1 && m === 'GET') { need(a, 'reports.view'); const r = db.reports.find((x) => x.id === r1); if (!r) throw new AErr(404, 'Report not found'); return { ...reportRow(r), againstHistory: db.modlog.filter((x) => x.player === r.against).slice(-20).reverse() }; }
    if (r0 === 'reports' && r1 && m === 'POST') {
      const r = db.reports.find((x) => x.id === r1);
      if (!r) throw new AErr(404, 'Report not found');
      const changes = {};
      if (d.note) { need(a, 'reports.note'); const t = clampStr(d.note, 500); if (t.length < 2) bad('Note is empty'); r.notes.push({ at: now(), by: a.id, byName: a.username, text: t }); changes.note = true; }
      if (d.status) {
        if (!REPORT_STATUS.includes(d.status)) bad('Unknown status');
        // support staff may only start reviewing; closing a report needs reports.manage
        if (!(d.status === 'under_review' && can(a, 'reports.note'))) need(a, 'reports.manage');
        if (['resolved', 'rejected'].includes(d.status)) { const res = clampStr(d.resolution, 300); if (res.length < 3) bad('A resolution note is required to close a report'); r.resolution = res; }
        if (r.status === d.status) bad('Report already has this status');
        r.history.push({ at: now(), by: a.id, byName: a.username, status: d.status, from: r.status }); changes.status = [r.status, d.status]; r.status = d.status;
      }
      if (!Object.keys(changes).length) bad('Nothing to change');
      audit(a, 'report.update', r.id, 'ok', d.resolution || d.note || '', changes);
      persist();
      return reportRow(r);
    }
    if (r0 === 'content') {
      if (r1 === 'schema') { need(a, 'content.view'); return { schema: R.schema(), stats: QUEST_STATS_(), rev: db.content.rev }; }
      if (r1 === 'history') { need(a, 'content.view'); return db.content.history.slice(-200).reverse(); }
      if (r1 === 'revert' && m === 'POST') return contentRevert(a, d);
      if (r1 === 'validate' && m === 'POST') { need(a, 'content.view'); const v = R.validate(String(d.type), String(d.id), String(d.op), d.data); return { errors: v.errors, clean: v.clean }; }
      if (r1 && m === 'GET') { need(a, 'content.view'); if (!R.TYPES[r1]) throw new AErr(404, 'Unknown content type'); return { type: r1, rows: R.list(r1).map((row) => ({ ...row, override: db.content.entries[`${r1}:${row.id}`] ? db.content.entries[`${r1}:${row.id}`].op : null })) }; }
      if (!r1 && m === 'POST') return contentChange(a, d);
    }
    if (r0 === 'events') {
      if (m === 'GET') { need(a, 'events.view'); return { ...worldEvents(), types: Object.entries(GD.EVENT_TYPES).map(([id, e]) => ({ id, name: e.name, weight: e.weight, hours: e.hours, cooldown: e.cooldown, disabled: !!e.disabled, sharedWorlds: !['expedition', 'mystery'].includes(id) })), history: db.eventHistory.slice(-100).reverse(), config: { eventFrequency: GD.GAME_CFG.eventFrequency, sharedEvents: GD.SERVER_CFG.sharedEvents } }; }
      need(a, 'events.manage');
      const room = rooms.get(String(d.room || ''));
      if (!room || room.status !== 'in_game') bad('That world is not running (no players in it)');
      if (d.confirm !== true) bad('Confirm the action');
      const reason = clampStr(d.reason, 300);
      if (r1 === 'start') {
        const type = String(d.type || '');
        if (!GD.EVENT_TYPES[type]) bad('Unknown event type');
        if (['expedition', 'mystery'].includes(type)) bad('This event is single-player only (NPCs and night are per player)');
        if (GD.EVENT_TYPES[type].disabled) bad('This event type is disabled in content settings');
        if (room.event) bad('An event is already running in this world — end it first');
        const minutes = d.minutes === undefined ? null : Math.floor(d.minutes);
        if (minutes !== null && !(minutes >= 1 && minutes <= 30)) bad('Duration must be 1–30 minutes');
        const ev = S.startRoomEvent(room, type, a.username, minutes);
        audit(a, 'event.start', `${room.worldId}:${type}`, 'ok', reason, { secs: ev.secs });
        note(`${a.username} started ${GD.EVENT_TYPES[type].name} in ${room.name}`, 'event');
        return { ok: true, event: { type, secs: ev.secs } };
      }
      if (r1 === 'end') {
        if (!room.event) bad('No event is running in this world');
        const t = room.event.type;
        S.endRoomEvent(room, 'ended by ' + a.username);
        audit(a, 'event.end', `${room.worldId}:${t}`, 'ok', reason);
        return { ok: true };
      }
    }
    if (r0 === 'settings') {
      if (m === 'GET') { need(a, 'settings.view'); return { schema: GD.CONFIG_SCHEMA, values: { game: GD.GAME_CFG, server: GD.SERVER_CFG }, stored: db.config, presets: GD.DIFFICULTY_PRESETS }; }
      need(a, 'settings.edit');
      const sec = String(d.section || '');
      if (!GD.CONFIG_SCHEMA[sec]) bad('Unknown settings section');
      const vals = d.values || {}, errors = [], clean = {};
      for (const k in vals) { if (!GD.CONFIG_SCHEMA[sec][k]) { errors.push(`Unknown setting "${k}"`); continue; } try { clean[k] = R.checkConfig(sec, k, vals[k]); } catch (e) { errors.push(`${GD.CONFIG_SCHEMA[sec][k].label}: ${e.message}`); } }
      if (sec === 'game' && clean.difficulty && GD.DIFFICULTY_PRESETS[clean.difficulty]) Object.assign(clean, GD.DIFFICULTY_PRESETS[clean.difficulty], { difficulty: clean.difficulty });
      if (errors.length) { const e = new AErr(422, 'Validation failed'); e.errors = errors; throw e; }
      if (!Object.keys(clean).length) bad('Nothing to change');
      const before = Object.fromEntries(Object.keys(clean).map((k) => [k, (sec === 'game' ? GD.GAME_CFG : GD.SERVER_CFG)[k]]));
      Object.assign(db.config[sec], clean);
      applyContent();
      db.content.rev++;
      db.content.history.push({ n: db.content.history.length + 1, rev: db.content.rev, at: now(), admin: a.id, adminName: a.username, key: 'settings:' + sec, op: 'settings', reason: clampStr(d.reason, 300), before, after: clean });
      audit(a, 'settings.change', sec, 'ok', clampStr(d.reason, 300), { before, after: clean });
      persist();
      broadcastContent();
      return { ok: true, values: { game: GD.GAME_CFG, server: GD.SERVER_CFG } };
    }
    if (r0 === 'matches') { need(a, 'dashboard.view'); return { matches: EXTRA.matches ? EXTRA.matches() : [], queues: EXTRA.queues ? EXTRA.queues() : {}, max: EXTRA.max || null }; } // Parts 29–31
    if (r0 === 'analytics') { need(a, 'analytics.view'); return analytics(); }
    if (r0 === 'audit') {
      if (m !== 'GET') throw new AErr(405, 'The audit log is read-only');
      need(a, 'audit.view');
      if (r1 === 'verify') return verifyAudit();
      let list = db.audit.slice().reverse();
      if (q.action) list = list.filter((e) => e.action.startsWith(q.action));
      if (q.admin) list = list.filter((e) => e.adminName === q.admin || e.admin === q.admin);
      const page = Math.max(0, Math.floor(q.page) || 0);
      return { total: list.length, page, rows: list.slice(page * 100, page * 100 + 100) };
    }
    if (r0 === 'admins') {
      if (m === 'GET') { need(a, 'admins.view'); return { rows: Object.values(db.admins).map(adminView), roles: Object.keys(ROLES).map((r) => ({ id: r, name: ROLE_NAMES[r], rank: ROLES[r], perms: PERMS[r] })) }; }
      if (!r1) return createAdmin(a, d);
      return updateAdmin(a, r1, d);
    }
    if (r0 === 'backups') {
      need(a, 'backup.manage');
      if (m === 'GET') return listBackups();
      if (r1 === 'restore') return restoreBackup(a, d);
      const name = makeBackup('manual');
      audit(a, 'backup.create', name, 'ok');
      return { ok: true, name };
    }
    throw new AErr(404, 'Unknown admin endpoint');
  }
  const QUEST_STATS_ = () => GD.QUEST_STATS;

  /* ---------------- request entry point ---------------- */
  function handle(req, res, url) {
    if (url === '/admin' || url === '/admin/') {
      fs.readFile(path.join(S.ROOT, 'admin', 'index.html'), (err, data) => {
        if (err) { res.writeHead(404); return res.end('Not found'); }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...SEC_HEADERS, 'content-security-policy': "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'" });
        res.end(data);
      });
      return true;
    }
    if (!url.startsWith('/api/admin')) return false;
    if (!['GET', 'POST'].includes(req.method)) { send(res, 405, { error: 'Method not allowed' }); return true; }
    api(req, res, url).then((out) => send(res, 200, out)).catch((e) => {
      if (!(e instanceof AErr)) { console.error('admin error', e); return send(res, 500, { error: 'Server error' }); }
      send(res, e.code, { error: e.message, errors: e.errors || undefined });
    });
    return true;
  }

  const EXTRA = {};
  return {
    extra: (o) => Object.assign(EXTRA, o),
    handle, contentPayload, mod, count, note, applyContent,
    eventHistory(rec) { db.eventHistory.push(rec); if (db.eventHistory.length > 1000) db.eventHistory.splice(0, db.eventHistory.length - 1000); },
    REPORT_CATS,
  };
};

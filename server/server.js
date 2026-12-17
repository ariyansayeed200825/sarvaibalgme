#!/usr/bin/env node
/* =====================================================================
   Island Survival: 100 Days — authoritative game server (Part 4)
   Zero dependencies (Node.js 18+). Provides:
     - static hosting of the game (http://host:PORT/)
     - WebSocket endpoint (ws://host:PORT/ws) implemented on RFC 6455
     - accounts (player ID + secret token), profiles, privacy
     - friends, requests, blocking, presence
     - clans (roles, permissions, requests, invites, chat, donations,
       shared storage, clan base world)
     - teams, rooms (public/private, ready, invites, start)
     - chat channels (local / team / clan / private) with rate limits,
       spam & profanity filtering, mute is client-side, block & report
     - shared persistent worlds: structures, shared storage, resource
       depletion, access control & building permissions (validated here)
     - player state relay with speed validation, disconnect grace &
       session resume
   Data is stored in server/data/db.json.
   Usage:  node server/server.js [--port 8787]
   ===================================================================== */
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PORT = +(process.argv.find((a, i) => process.argv[i - 1] === '--port') || process.env.PORT || 8787);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const GRACE_MS = 60000; // reconnection window
const VERSION = 1;

/* ---------- shared game data (single source of truth with the client) ---------- */
const GD = (() => {
  // gamedata + Part 7 farm rules (the same pure functions the browser runs)
  // Part 10: the full content catalog (items, recipes, NPCs, quests, islands, loot…) is read from the very same
  // files the browser runs, plus the shared content schema used to validate and apply admin changes
  const files = ['js/engine/math.js', 'js/data/gamedata.js', 'js/data/farmdata.js', 'js/data/climatedata.js', 'js/data/defensedata.js', 'js/data/storydata.js', 'js/data/progressiondata.js', 'js/data/itemdb.js', 'js/data/islanddata.js', 'js/managers/ResourceManager.js', 'js/managers/NPCManager.js', 'js/managers/QuestManager.js', 'js/data/contentschema.js', 'js/data/cosmeticdata.js', 'js/data/territorydata.js', 'js/data/npcdata.js', 'js/data/appearancedata.js', 'js/data/combatdata.js', 'js/data/settingsdata.js', 'js/data/vehicledata.js', 'js/data/agridata.js', 'js/data/explordata.js'];
  const code = files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
  const ctx = vm.createContext({ Object, JSON, Math, Set, Array, String });
  return vm.runInContext(code + '\n;({ PLATFORM_KIND, settingIsDeviceLocal, ITEMS, BUILD_PIECES, ISLANDS, WEATHER_TYPES, CLIMATE, EVENT_TYPES, Farm, FARM_ANIMALS, PEN_TYPES, DISCOVERIES, GROUP_MISSIONS, QUESTS, NPC_DEFS, ContentRules, CONFIG_SCHEMA, GAME_CFG, SERVER_CFG, DIFFICULTY_PRESETS, QUEST_STATS, MILESTONES, ENDINGS, ACHIEVEMENTS, XP_CONFIG, COSMETICS, COSMETIC_BY_ID, COS_SLOT_BY, EMOTES, EMOTE_WHEEL_SIZE, DECOR_LIMIT, SEASONS, Climate, CLIMATE_SEASONS, ISLAND_CLIMATE, WEATHER_HOURS, DISASTERS, DEFENSE, Defense, LOOTABLE_TYPES, BUILD_LEVELS, TERRITORY, Territory, NPC_PROFESSIONS, NPC_PROFESSION_OF, NPC_WORK_RULES, NPC_SHOP, NPC_BUYS, FARM_SELL, ItemDB, RES_TYPES, NPC_SETTLERS, APPEARANCE, appearanceDecode, appearanceEncode, EXPR_CODE, SYNC_ANIMS, STATUS_FLAGS, COMBAT, combatWeapon, combatDamage, combatMoveTime, combatInArc, SETTING_BY_ID, ACTION_BY_ID, VEHICLE_TYPES, VEHICLE_START, VEH_RULES, VEH_PAINT_BY_ID, VEH_DECOR_BY_ID, vehDecorKind, vehTypeOf, vehLoadKg, VEH_ANIMS, PERISH, Food, ECON, Econ, HIVE, TOWER, ANIMAL_GROWTH, ANIMAL_STAGE, NPC_SHOP_LOCK, CROPS, FEEDS, XM_TEMPLATES, XMission, XM, XM_RARE_ITEMS, CLAN_XEVENT, XCOSMETICS, TREASURE, Loot, ISLAND_TIER })', ctx);
})();
const PIECES = new Map(GD.BUILD_PIECES.map((p) => [p.id, p]));
const ISLAND_IDS = new Set(GD.ISLANDS.map((i) => i.id));

/* ---------- persistence ---------- */
let db = { version: VERSION, players: {}, clans: {}, worlds: {}, reports: [] };
try { if (fs.existsSync(DB_FILE)) db = Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch (e) { console.error('DB load failed, starting fresh:', e.message); }
let saveTimer = null;
const saveInfo = { at: null, ok: null, error: null };
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, DB_FILE);
      Object.assign(saveInfo, { at: Date.now(), ok: true, error: null });
    } catch (e) { console.error('DB save failed:', e.message); Object.assign(saveInfo, { at: Date.now(), ok: false, error: e.message }); }
  }, 800);
}

/* ---------- helpers ---------- */
const rid = (p, n = 6) => p + crypto.randomBytes(8).toString('base64').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, n);
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const now = () => Date.now();
const clampStr = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const isNum = (v) => typeof v === 'number' && isFinite(v);
const BAD = ['fuck', 'shit', 'bitch', 'bastard', 'asshole', 'dick', 'cunt', 'whore', 'slut'];
function filterText(t) {
  let out = clampStr(t, 200);
  for (const w of BAD) out = out.replace(new RegExp(w, 'gi'), (m) => m[0] + '*'.repeat(m.length - 1));
  return out;
}
class HttpError extends Error {}
const fail = (msg) => { throw new HttpError(msg); };

/* ---------- minimal RFC 6455 WebSocket ---------- */
class WSConn {
  constructor(socket) {
    this.socket = socket; this.buf = Buffer.alloc(0); this.frag = null; this.open = true;
    this.onmessage = null; this.onclose = null;
    socket.on('data', (d) => this._data(d));
    socket.on('close', () => this._closed());
    socket.on('error', () => this._closed());
  }
  _closed() { if (!this.open) return; this.open = false; if (this.onclose) this.onclose(); }
  _data(d) {
    this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 2) {
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0, op = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      if (len > 256 * 1024) return this.close(1009);
      if (!masked) return this.close(1002); // clients must mask
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.slice(off, off + 4);
      const payload = Buffer.alloc(len);
      for (let i = 0; i < len; i++) payload[i] = this.buf[off + 4 + i] ^ mask[i & 3];
      this.buf = this.buf.slice(off + 4 + len);
      if (op === 8) { this.close(1000); return; }
      if (op === 9) { this._send(10, payload); continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2) { if (fin) this._msg(payload); else this.frag = [payload]; }
      else if (op === 0 && this.frag) { this.frag.push(payload); if (fin) { const all = Buffer.concat(this.frag); this.frag = null; this._msg(all); } }
    }
  }
  _msg(p) { if (this.onmessage) this.onmessage(p.toString('utf8')); }
  _send(op, payload) {
    if (!this.open) return;
    const len = payload.length;
    let head;
    if (len < 126) head = Buffer.from([0x80 | op, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    try { this.socket.write(Buffer.concat([head, payload])); } catch (e) { this._closed(); }
  }
  send(obj) { this._send(1, Buffer.from(JSON.stringify(obj))); }
  close(code = 1000) {
    if (!this.open) return;
    const b = Buffer.alloc(2); b.writeUInt16BE(code, 0);
    this._send(8, b);
    try { this.socket.end(); } catch (e) {}
    this._closed();
  }
}

/* vehicle storage capacity by vehicle type (mirrors VEHICLE_TYPES in js/data/islanddata.js) */
const VEH_CAP = Object.fromEntries(Object.entries(GD.VEHICLE_TYPES).map(([k, T]) => [k, T.storage])); // Part 22: from the shared catalogue

/* ---------- runtime state (not persisted) ---------- */
const sessions = new Map(); // playerId -> {conn, room, last, pos, rate, graceTimer}
const rooms = new Map(); // roomId -> room
const teams = new Map(); // teamId -> team
const trades = new Map(); // offerId -> offer

const P = (id) => db.players[id];
const online = (id) => { const s = sessions.get(id); return !!(s && s.conn && s.conn.open); };
function push(id, t, d) { const s = sessions.get(id); if (s && s.conn && s.conn.open) s.conn.send({ t, d }); }
function publicProfile(id, viewer) {
  const p = P(id);
  if (!p) return null;
  const friendsWith = viewer && p.friends.includes(viewer);
  // Part 11: profile visibility (public / friends / private) and online visibility (everyone / friends / nobody)
  const pv = p.privacy.profile, hidden = viewer !== id && (pv === 'private' || (pv === 'friends' && !friendsWith));
  const clan = p.clan && db.clans[p.clan];
  const on = SOC ? SOC.visibleOnline(id, viewer) : online(id);
  return {
    id, name: p.name, online: on, lastSeen: on || viewer === id || p.privacy.online !== 'nobody' ? p.lastSeen : null, avatar: p.profile.avatar, character: p.profile.character,
    level: p.profile.level, clan: clan ? { id: clan.id, name: clan.name, tag: clan.tag, logo: clan.logo } : null, title: p.profile.title || null,
    stats: hidden ? null : p.profile.stats, bio: hidden ? null : p.profile.bio || '', achievements: hidden ? null : p.profile.achievements || [], private: hidden,
    friendsCount: hidden ? null : p.friends.length, created: hidden ? null : p.created, team: on && sessions.get(id) && sessions.get(id).team || null,
  };
}
function socialState(id) {
  const p = P(id);
  return {
    friends: p.friends.map((f) => publicProfile(f, id)).filter(Boolean),
    requestsIn: p.requestsIn.map((f) => publicProfile(f, id)).filter(Boolean),
    requestsOut: p.requestsOut.map((f) => publicProfile(f, id)).filter(Boolean),
    blocked: p.blocked.map((f) => ({ id: f, name: P(f) ? P(f).name : f })),
    muted: (p.muted || []).map((f) => ({ id: f, name: P(f) ? P(f).name : f })),
    privacy: p.privacy,
    clanInvites: (p.clanInvites || []).map((c) => db.clans[c] && { id: c, name: db.clans[c].name, tag: db.clans[c].tag, logo: db.clans[c].logo }).filter(Boolean),
  };
}
function notifySocial(id) { if (online(id)) push(id, 'social', socialState(id)); }
function presence(id) {
  const p = P(id);
  if (!p) return;
  for (const f of p.friends) push(f, 'presence', { id, online: SOC ? SOC.visibleOnline(id, f) : online(id) });
}

/* ---------- clans ---------- */
function clanRole(c, id) { return c.leader === id ? 'leader' : c.officers.includes(id) ? 'officer' : c.members.includes(id) ? 'member' : null; }
function clanView(c, viewer) {
  const role = clanRole(c, viewer);
  return {
    id: c.id, name: c.name, tag: c.tag, logo: c.logo, desc: c.desc, level: c.level, xp: c.xp, created: c.created,
    leader: c.leader, settings: c.settings, baseWorld: c.baseWorld, myRole: role,
    members: c.members.map((m) => ({ ...publicProfile(m, viewer), role: clanRole(c, m), contributed: c.donations[m] || 0 })),
    requests: role === 'leader' || role === 'officer' ? c.requests.map((r) => publicProfile(r, viewer)).filter(Boolean) : [],
    chat: role ? c.chat.slice(-60) : [],
    activity: role ? (c.activity || []).slice(-30).reverse() : [],
    storage: role ? c.storage : null,
    // Part 23/24: clan economy
    treasury: role ? c.treasury || 0 : null,
    ledger: role ? (c.ledger || []).slice(-40).reverse() : [],
    takeReqs: role === 'leader' || role === 'officer' ? c.takeReqs || [] : (c.takeReqs || []).filter((q) => q.pid === viewer),
  };
}
function clanBroadcast(c, t, d) { for (const m of c.members) push(m, t, d); }
function clanUpdate(c) { for (const m of c.members) push(m, 'clan', clanView(c, m)); persist(); }
function clanXp(c, n) {
  c.xp += n;
  while (c.xp >= c.level * 200) { c.xp -= c.level * 200; c.level++; clanBroadcast(c, 'notice', { text: `🛡 Clan ${c.name} reached level ${c.level}!` }); }
}

/* ---------- worlds & permissions ---------- */
function worldFor(id) { return db.worlds[id]; }
function ensureWorld(id, ownerType, owner, island, name) {
  if (!db.worlds[id]) db.worlds[id] = { id, ownerType, owner, island, name, access: ownerType === 'clan' ? 'clan' : 'friends', allowed: {}, structures: [], storages: {}, depleted: {}, created: now(), seq: 1 };
  return db.worlds[id];
}
function worldRole(w, pid) {
  if (w.ownerType === 'match') return MATCH.isParticipant(w.match, pid) ? 'builder' : null; // Parts 29–31: everyone in the match builds their own base
  if (w.ownerType === 'event') return terrEventRole(w, pid); // Part 18: territory event worlds — participants visit, nobody builds
  if (w.ownerType === 'player') {
    if (w.owner === pid) return 'owner';
    const a = w.allowed[pid];
    if (a === 'build') return 'builder';
    const owner = P(w.owner);
    if (a === 'visit' || w.access === 'public' || (w.access === 'friends' && owner && owner.friends.includes(pid))) return 'visitor';
    return null;
  }
  const c = db.clans[w.owner];
  if (!c) return null;
  const r = clanRole(c, pid);
  if (r === 'leader') return 'owner';
  const need = c.settings.build;
  if (r && (need === 'members' || (need === 'officers' && r === 'officer'))) return 'builder';
  if (r) return 'visitor';
  if (w.allowed[pid] === 'build') return 'builder';
  if (w.allowed[pid] === 'visit') return 'visitor';
  return null;
}
const canBuild = (w, pid) => ['owner', 'builder'].includes(worldRole(w, pid));
function canUseStorage(w, pid, sid) {
  if (w.ownerType === 'match') { const st = sid && w.structures.find((o) => o.id === sid); return !!st && MATCH.sameTeam(w.match, st.owner, pid); } // other teams' storage: only by looting (match_loot)
  if (w.ownerType === 'player') return ['owner', 'builder'].includes(worldRole(w, pid));
  const c = db.clans[w.owner], r = c && clanRole(c, pid);
  if (!r) return false;
  return c.settings.storage === 'members' || r !== 'member';
}
function worldSnapshot(w, pid) {
  return { id: w.id, name: w.name, island: w.island, ownerType: w.ownerType, owner: w.owner, access: w.access, allowed: w.allowed, farmMode: w.farmMode || 'shared', structures: w.structures, depleted: Object.keys(w.depleted), vehicles: w.vehicles || {}, markers: w.markers || [], myRole: worldRole(w, pid), canBuild: canBuild(w, pid), canStorage: w.ownerType === 'match' ? true : canUseStorage(w, pid), guards: w.guards || [], raids: !!w.raids, shieldUntil: w.shieldUntil || 0 };
}

/* ---------- rooms ---------- */
function roomView(r) {
  return {
    id: r.id, name: r.name, visibility: r.visibility, host: r.host, hostName: P(r.host) ? P(r.host).name : '?', maxPlayers: r.maxPlayers, island: r.island, mode: r.mode,
    status: r.status, worldId: r.worldId, code: r.visibility === 'private' ? r.code : undefined, created: r.created,
    players: r.players.map((p) => ({ id: p.id, name: P(p.id) ? P(p.id).name : '?', platform: (sessions.get(p.id) || {}).platform || (P(p.id) || {}).platform || 'desktop-web', ready: p.ready, connected: online(p.id), avatar: P(p.id) ? P(p.id).profile.avatar : null, character: P(p.id) ? P(p.id).profile.character : null })),
  };
}
function roomBroadcast(r, t, d, except) { for (const p of r.players) if (p.id !== except) push(p.id, t, d); }
function roomUpdate(r) { roomBroadcast(r, 'room', roomView(r)); }
function leaveRoom(pid, reason = 'left') {
  const s = sessions.get(pid);
  const r = s && s.room && rooms.get(s.room);
  if (s) s.room = null;
  if (!r) return;
  r.players = r.players.filter((p) => p.id !== pid);
  if (r.drivers) for (const k in r.drivers) if (r.drivers[k] === pid) { delete r.drivers[k]; roomBroadcast(r, 'wop', { op: 'vexit', id: k, st: (worldFor(r.worldId).vehicles || {})[k] || null, pid }); }
  if (r.riders) for (const k in r.riders) for (const seat in r.riders[k]) if (r.riders[k][seat] === pid) { delete r.riders[k][seat]; roomBroadcast(r, 'wop', { op: 'riders', id: k, seats: r.riders[k] }); } // Part 22
  roomBroadcast(r, 'player_left', { id: pid, reason });
  if (!r.players.length) { rooms.delete(r.id); return; }
  // Part 17: a raider never becomes the host
  if (r.host === pid) { r.host = (r.players.find((p) => !p.raider) || r.players[0]).id; roomBroadcast(r, 'notice', { text: `${P(r.host).name} is now the host` }); }
  roomUpdate(r);
}
function canJoinRoom(r, pid, code) {
  if (r.players.some((p) => p.id === pid)) return true;
  if (r.mode === 'territory') fail('Territory events are joined from the Territory window (clan members only)'); // Part 18
  if (r.players.length >= r.maxPlayers) fail('Room is full');
  const host = P(r.host);
  if (host && host.blocked.includes(pid)) fail('You cannot join this room');
  if (r.visibility === 'private' && code !== r.code && !r.invited.includes(pid) && !(host && host.friends.includes(pid))) fail('Private room: you need an invite or the room code');
  const w = worldFor(r.worldId);
  if (w && !worldRole(w, pid) && !r.invited.includes(pid) && code !== r.code && r.visibility !== 'public') fail('You do not have access to this world');
  return true;
}

/* ---------- teams ---------- */
function teamView(t) { return { id: t.id, leader: t.leader, members: t.members.map((m) => ({ ...publicProfile(m, m), online: online(m) })).filter(Boolean), invited: t.invited.map((i) => ({ id: i, name: P(i) ? P(i).name : i })), settings: t.settings || { invite: 'leader' } }; }
function teamUpdate(t) { for (const m of t.members) push(m, 'team', teamView(t)); }
function leaveTeam(pid) {
  const s = sessions.get(pid);
  const t = s && s.team && teams.get(s.team);
  if (s) s.team = null;
  if (!t) return;
  t.members = t.members.filter((m) => m !== pid);
  push(pid, 'team', null);
  if (!t.members.length) { teams.delete(t.id); return; }
  if (t.leader === pid) t.leader = t.members[0];
  teamUpdate(t);
}

/* ---------- rate limiting ---------- */
function allow(s, key, max, windowMs) {
  s.rate = s.rate || {};
  const arr = (s.rate[key] = (s.rate[key] || []).filter((t) => now() - t < windowMs));
  if (arr.length >= max) return false;
  arr.push(now());
  return true;
}

/* =====================================================================
   REQUEST HANDLERS — every one validates identity and permissions
   ===================================================================== */
const H = {
  /* ---- identity ---- */
  hello(conn, d) {
    if (d.v !== VERSION) fail('Client version mismatch — reload the game');
    let id = d.id, p = id && P(id);
    let token = null;
    if (d.username !== undefined) { const L = ACC.login(conn, d); id = L.id; p = P(id); token = L.token; } // Parts 29–31: username + password from any device
    else {
      if (id && !/^P[A-Z0-9]{3,12}$/.test(String(id))) fail('Invalid credentials for this player ID'); // AI participants and others can never sign in
      if (p && !ACC.tokenOk(p, d.token)) fail('Invalid credentials for this player ID');
    }
    conn.tokenHash = hash(token || d.token || '');
    // Part 10: moderation and registration rules (enforced here, not in the client)
    const susp = p && ADMIN.mod.suspended(id);
    if (susp) fail(`Account suspended${susp.until ? ' until ' + new Date(susp.until).toUTCString() : ''}. Reason: ${susp.reason}`);
    if (!p && !GD.SERVER_CFG.registrations) fail('New player registrations are closed on this server');
    if (!p) {
      id = rid('P', 7);
      while (P(id)) id = rid('P', 7);
      token = crypto.randomBytes(24).toString('hex'); conn.tokenHash = hash(token);
      ADMIN.count('newPlayers', 1); ADMIN.note('New player joined', 'player');
      p = db.players[id] = { id, name: 'Survivor', tokenHash: hash(token), created: now(), lastSeen: now(), profile: { avatar: '#2a9fd6', character: 'kai', level: 1, stats: {} }, privacy: { profile: 'public', joinWorld: 'friends', allowPM: 'friends' }, friends: [], requestsIn: [], requestsOut: [], blocked: [], clan: null, clanInvites: [] };
    }
    // replace any older connection for the same player (session resume)
    const old = sessions.get(id);
    if (old && old.conn && old.conn !== conn && old.conn.open) { old.conn.send({ t: 'kicked', d: { reason: d.username !== undefined ? 'Signed in on another device' : 'Signed in from another window' } }); old.conn.close(4000); }
    const s = old || { rate: {} };
    clearTimeout(s.graceTimer);
    s.conn = conn; s.id = id; s.last = now();
    s.platform = GD.PLATFORM_KIND[d.platform] ? d.platform : 'desktop-web'; // two-platform builds: whitelisted platform id (display + optional same-platform matchmaking; never grants anything)
    p.platform = s.platform;
    sessions.set(id, s);
    conn.pid = id;
    SOC.migrate(p);
    H._applyProfile(p, d.profile || {});
    const wasOnline = !!(old && old.conn && old.conn.open) || !!(old && old.graceTimer && now() - (p.lastSeen || 0) < GRACE_MS);
    p.lastSeen = now();
    persist();
    presence(id);
    if (!wasOnline) SOC.announceOnline(id);
    const r = s.room && rooms.get(s.room);
    if (r) { roomUpdate(r); roomBroadcast(r, 'notice', { text: `${p.name} reconnected` }, id); }
    return { id, token, account: p.account || null, match: H._matchOf ? H._matchOf(id) : null, name: p.name, appearance: p.profile.appearance || null, settings: p.profile.settings || null, social: socialState(id), clan: p.clan && db.clans[p.clan] ? clanView(db.clans[p.clan], id) : null, room: r ? roomView(r) : null, world: r && r.status === 'in_game' ? worldSnapshot(worldFor(r.worldId), id) : null, team: s.team && teams.get(s.team) ? teamView(teams.get(s.team)) : null, serverTime: now(), content: ADMIN.contentPayload(), motd: GD.SERVER_CFG.motd || '', muted: ADMIN.mod.muted(id) ? { until: ADMIN.mod.muted(id).until, reason: ADMIN.mod.muted(id).reason } : null, ...SOC.helloExtra(id) };
  },
  _applyProfile(p, prof) {
    if (prof.name !== undefined) {
      const n = clampStr(prof.name, 16);
      if (n.length >= 3 && /^[\p{L}\p{N} _.-]+$/u.test(n)) p.name = n;
    }
    if (/^#[0-9a-f]{6}$/i.test(prof.avatar || '')) p.profile.avatar = prof.avatar;
    if (['kai', 'maya', 'rafi', 'zara'].includes(prof.character)) p.profile.character = prof.character;
    // Part 21: settings saved to the account (controls, camera, gameplay, accessibility, audio, combat) — each value checked against the schema
    if (prof.settings && typeof prof.settings === 'object' && isNum(prof.settings.at) && prof.settings.at <= now() + 60000 && prof.settings.at > ((p.profile.settings && p.profile.settings.at) || 0) && prof.settings.v && typeof prof.settings.v === 'object') {
      const v = {}; let n = 0;
      for (const k of Object.keys(prof.settings.v).slice(0, 200)) { const x = validSetting(k, prof.settings.v[k]); if (x !== undefined) { v[k] = x; n++; } }
      if (n) p.profile.settings = { at: prof.settings.at, v };
    }
    // Part 20: the survivor's own look (validated code; the newest copy wins so another device can restore it)
    if (prof.appearance && typeof prof.appearance === 'object' && GD.appearanceDecode(prof.appearance.code) && isNum(prof.appearance.at) && prof.appearance.at <= now() + 60000 && prof.appearance.at > ((p.profile.appearance && p.profile.appearance.at) || 0)) p.profile.appearance = { code: prof.appearance.code, at: prof.appearance.at };
    // progress values are self-reported by the single-player client: clamp to sane ranges and never let them decrease
    if (isNum(prof.level)) p.profile.level = Math.max(p.profile.level || 1, Math.min(GD.XP_CONFIG.level.max, Math.floor(prof.level)));
    if (prof.stats && typeof prof.stats === 'object') {
      const st = p.profile.stats || {};
      for (const k of ['days', 'structures', 'discoveries', 'islands', 'crafted']) if (isNum(prof.stats[k])) st[k] = Math.max(st[k] || 0, Math.min(100000, Math.floor(prof.stats[k])));
      p.profile.stats = st;
    }
    // Part 11: earned achievements (milestones and story endings) shown on the social profile
    if (Array.isArray(prof.achievements)) p.profile.achievements = Array.from(new Set(prof.achievements)).filter((a) => {
      if (typeof a !== 'string') return false;
      if (GD.MILESTONES[a] || GD.ENDINGS.some((e) => 'ending_' + e.id === a)) return true;
      const A = GD.ACHIEVEMENTS.find((x) => x.id === a);
      if (!A) return false;
      // Part 12: multiplayer achievements are checked against the server's own data
      if (a === 'a_friend') return p.friends.length >= 1;
      if (a === 'a_clan') return !!p.clan;
      return true;
    }).slice(0, 150);
    if (p.profile.title && !p.profile.achievements.includes(p.profile.title)) p.profile.title = '';
    if (prof.title !== undefined && typeof prof.title === 'string' && (prof.title === '' || p.profile.achievements.includes(prof.title))) p.profile.title = prof.title;
    // Part 10: progress summary for admins/analytics (self-reported by the client; numbers clamped, lists filtered)
    if (prof.summary && typeof prof.summary === 'object') {
      const S0 = prof.summary, out = {};
      for (const k of ['level', 'xpTotal', 'skillPoints', 'skillLevels', 'achievementsUnlocked', 'coins', 'gems', 'cosmetics', 'collectionPct', 'dailyStreak', 'day', 'chapter', 'mainStory', 'questsDone', 'questsActive', 'dailies', 'discoveries', 'storyDiscoveries', 'endings', 'structures', 'upgrades', 'harvested', 'planted', 'meals', 'wood', 'stone', 'scrap', 'fiber', 'vehicleRepairs', 'trips', 'npcTalks', 'npcTrades', 'events', 'deaths', 'health', 'hunger', 'thirst', 'playMinutes'])
        if (isNum(S0[k])) out[k] = Math.max(0, Math.min(1e7, Math.floor(S0[k])));
      if (Array.isArray(S0.islands)) out.islands = S0.islands.filter((i) => ISLAND_IDS.has(i)).slice(0, 6);
      if (ISLAND_IDS.has(S0.island)) out.island = S0.island;
      out.at = now();
      p.profile.summary = out;
    }
  },
  profile_update(conn, d) { const p = P(conn.pid); H._applyProfile(p, d); persist(); presence(conn.pid); return publicProfile(conn.pid, conn.pid); },
  privacy_set(conn, d) {
    const p = P(conn.pid);
    if (['public', 'friends'].includes(d.profile)) p.privacy.profile = d.profile;
    if (['anyone', 'friends', 'none'].includes(d.joinWorld)) p.privacy.joinWorld = d.joinWorld;
    if (['anyone', 'friends'].includes(d.allowPM)) p.privacy.allowPM = d.allowPM;
    persist();
    return p.privacy;
  },
  profile_get(conn, d) { const pr = publicProfile(String(d.id), conn.pid); if (!pr) fail('Player not found'); if (P(d.id).blocked.includes(conn.pid)) fail('Player not found'); return pr; },
  online_players(conn) {
    // only friends, clan mates, room & team members are listed (privacy)
    const me = P(conn.pid), ids = new Set(me.friends);
    const c = me.clan && db.clans[me.clan];
    if (c) c.members.forEach((m) => ids.add(m));
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (r) r.players.forEach((p) => ids.add(p.id));
    ids.delete(conn.pid);
    return [...ids].filter((i) => SOC.visibleOnline(i, conn.pid)).map((i) => publicProfile(i, conn.pid));
  },
  search(conn, d) {
    const q = clampStr(d.q, 20).toLowerCase();
    if (q.length < 2) fail('Type at least 2 characters');
    const out = [];
    for (const id in db.players) {
      const p = db.players[id];
      if (id === conn.pid || p.blocked.includes(conn.pid)) continue;
      if (id.toLowerCase() === q || p.name.toLowerCase().includes(q)) out.push(publicProfile(id, conn.pid));
      if (out.length >= 20) break;
    }
    return out;
  },
  /* ---- friends ---- */
  friend_request(conn, d) {
    const me = P(conn.pid), them = P(d.id);
    if (!them || d.id === conn.pid) fail('Player not found');
    if (me.friends.includes(d.id)) fail('Already friends');
    if (me.requestsOut.includes(d.id)) fail('Request already sent');
    if (me.blocked.includes(d.id)) fail('Unblock this player first');
    if (them.blocked.includes(conn.pid)) fail('Player not found');
    if (me.requestsIn.includes(d.id)) return H.friend_accept(conn, d);
    if (me.requestsOut.length >= 50) fail('Too many pending requests');
    me.requestsOut.push(d.id); them.requestsIn.push(conn.pid);
    persist(); notifySocial(conn.pid); notifySocial(d.id);
    return { ok: true };
  },
  friend_accept(conn, d) {
    const me = P(conn.pid), them = P(d.id);
    if (!them || !me.requestsIn.includes(d.id)) fail('No such request');
    me.requestsIn = me.requestsIn.filter((x) => x !== d.id); them.requestsOut = them.requestsOut.filter((x) => x !== conn.pid);
    if (!me.friends.includes(d.id)) me.friends.push(d.id);
    if (!them.friends.includes(conn.pid)) them.friends.push(conn.pid);
    persist(); notifySocial(conn.pid); notifySocial(d.id);
    return { ok: true };
  },
  friend_decline(conn, d) {
    const me = P(conn.pid), them = P(d.id);
    me.requestsIn = me.requestsIn.filter((x) => x !== d.id);
    if (them) them.requestsOut = them.requestsOut.filter((x) => x !== conn.pid);
    persist(); notifySocial(conn.pid); notifySocial(d.id);
    return { ok: true };
  },
  friend_cancel(conn, d) {
    const me = P(conn.pid), them = P(d.id);
    me.requestsOut = me.requestsOut.filter((x) => x !== d.id);
    if (them) them.requestsIn = them.requestsIn.filter((x) => x !== conn.pid);
    persist(); notifySocial(conn.pid); notifySocial(d.id);
    return { ok: true };
  },
  friend_remove(conn, d) {
    const me = P(conn.pid), them = P(d.id);
    me.friends = me.friends.filter((x) => x !== d.id);
    if (them) them.friends = them.friends.filter((x) => x !== conn.pid);
    persist(); notifySocial(conn.pid); notifySocial(d.id);
    return { ok: true };
  },
  block(conn, d) {
    const me = P(conn.pid);
    if (!P(d.id) || d.id === conn.pid) fail('Player not found');
    H.friend_remove(conn, d); H.friend_decline(conn, d); H.friend_cancel(conn, d);
    if (!me.blocked.includes(d.id)) me.blocked.push(d.id);
    persist(); notifySocial(conn.pid);
    return { ok: true };
  },
  unblock(conn, d) { const me = P(conn.pid); me.blocked = me.blocked.filter((x) => x !== d.id); persist(); notifySocial(conn.pid); return { ok: true }; },
  social(conn) { return socialState(conn.pid); },
  report(conn, d) {
    if (!P(d.id)) fail('Player not found');
    const s = sessions.get(conn.pid);
    if (!GD.SERVER_CFG.reportsEnabled) fail('Reports are disabled on this server');
    if (d.id === conn.pid) fail('You cannot report yourself');
    if (!allow(s, 'report', 5, 3600000)) fail('Too many reports — try again later');
    const reason = clampStr(d.reason, 40), category = ADMIN.REPORT_CATS.includes(d.category) ? d.category : ADMIN.REPORT_CATS.includes(reason) ? reason : 'other';
    db.reports.push({ id: rid('R', 8), by: conn.pid, against: d.id, category, reason, text: clampStr(d.text, 300), at: now(), status: 'pending', notes: [], history: [{ at: now(), by: 'system', status: 'pending' }] });
    ADMIN.note(`New report: ${category}`, 'report');
    persist();
    return { ok: true };
  },
  /* ---- clans ---- */
  clan_create(conn, d) {
    const me = P(conn.pid);
    if (me.clan) fail('Leave your current clan first');
    const name = clampStr(d.name, 20), tag = clampStr(d.tag, 4).toUpperCase();
    if (name.length < 3) fail('Clan name needs at least 3 characters');
    if (!/^[A-Z0-9]{2,4}$/.test(tag)) fail('Tag must be 2-4 letters or numbers');
    if (Object.values(db.clans).some((c) => c.name.toLowerCase() === name.toLowerCase())) fail('That clan name is taken');
    const id = rid('C', 6);
    const logo = { color: /^#[0-9a-f]{6}$/i.test(d.logo && d.logo.color) ? d.logo.color : '#2a9fd6', symbol: ['shield', 'palm', 'skull', 'sun', 'wave', 'star'].includes(d.logo && d.logo.symbol) ? d.logo.symbol : 'shield' };
    const c = db.clans[id] = { id, name, tag, logo, desc: clampStr(d.desc, 200), leader: conn.pid, officers: [], members: [conn.pid], requests: [], invites: [], level: 1, xp: 0, created: now(),
      settings: { joinMode: 'request', build: 'members', storage: 'members' }, chat: [], donations: {}, storage: new Array(30).fill(0), baseWorld: 'c:' + id };
    ensureWorld(c.baseWorld, 'clan', id, 'desert', `${name} Base`);
    me.clan = id;
    clanUpdate(c);
    return clanView(c, conn.pid);
  },
  clan_list(conn, d) {
    const q = clampStr(d.q || '', 20).toLowerCase();
    return Object.values(db.clans).filter((c) => !q || c.name.toLowerCase().includes(q) || c.tag.toLowerCase() === q).slice(0, 30)
      .map((c) => ({ id: c.id, name: c.name, tag: c.tag, logo: c.logo, desc: c.desc, level: c.level, members: c.members.length, joinMode: c.settings.joinMode, leaderName: P(c.leader) ? P(c.leader).name : '?' }));
  },
  clan_get(conn, d) { const c = db.clans[d.id]; if (!c) fail('Clan not found'); return clanView(c, conn.pid); },
  clan_join(conn, d) {
    const me = P(conn.pid), c = db.clans[d.id];
    if (!c) fail('Clan not found');
    if (me.clan) fail('Leave your current clan first');
    if (c.members.length >= 30) fail('Clan is full');
    if (c.settings.joinMode === 'open' || (me.clanInvites || []).includes(c.id)) return H._addMember(c, conn.pid);
    if (c.requests.includes(conn.pid)) fail('Request already sent');
    c.requests.push(conn.pid);
    clanUpdate(c);
    return { requested: true };
  },
  _addMember(c, pid) {
    const p = P(pid);
    c.requests = c.requests.filter((x) => x !== pid);
    p.clanInvites = (p.clanInvites || []).filter((x) => x !== c.id);
    if (!c.members.includes(pid)) c.members.push(pid);
    p.clan = c.id;
    clanBroadcast(c, 'notice', { text: `🛡 ${p.name} joined ${c.name}` });
    clanUpdate(c); notifySocial(pid);
    return clanView(c, pid);
  },
  _clanOf(pid, roles) {
    const c = P(pid).clan && db.clans[P(pid).clan];
    if (!c) fail('You are not in a clan');
    if (roles && !roles.includes(clanRole(c, pid))) fail('Your clan role does not allow this');
    return c;
  },
  clan_decide(conn, d) {
    const c = H._clanOf(conn.pid, ['leader', 'officer']);
    if (!c.requests.includes(d.id)) fail('No such request');
    if (d.accept) { if (P(d.id).clan) { c.requests = c.requests.filter((x) => x !== d.id); clanUpdate(c); fail('Player already joined another clan'); } return H._addMember(c, d.id); }
    c.requests = c.requests.filter((x) => x !== d.id);
    clanUpdate(c);
    return { ok: true };
  },
  clan_invite(conn, d) {
    const c = H._clanOf(conn.pid, ['leader', 'officer']), them = P(d.id);
    if (!them) fail('Player not found');
    if (them.blocked.includes(conn.pid)) fail('Player not found');
    if (them.clan) fail('Player is already in a clan');
    them.clanInvites = them.clanInvites || [];
    if (them.clanInvites.includes(c.id)) fail('Already invited');
    them.clanInvites.push(c.id);
    persist(); notifySocial(d.id);
    push(d.id, 'invite', { kind: 'clan', clan: { id: c.id, name: c.name, tag: c.tag }, from: P(conn.pid).name });
    return { ok: true };
  },
  clan_invite_respond(conn, d) {
    const me = P(conn.pid), c = db.clans[d.id];
    if (!(me.clanInvites || []).includes(d.id) || !c) fail('No such invitation');
    if (!d.accept) { me.clanInvites = me.clanInvites.filter((x) => x !== d.id); persist(); notifySocial(conn.pid); return { ok: true }; }
    if (me.clan) fail('Leave your current clan first');
    return H._addMember(c, conn.pid);
  },
  clan_leave(conn) {
    const c = H._clanOf(conn.pid), me = P(conn.pid);
    if (c.leader === conn.pid && c.members.length > 1) fail('Transfer leadership before leaving (or disband)');
    c.members = c.members.filter((x) => x !== conn.pid); c.officers = c.officers.filter((x) => x !== conn.pid);
    me.clan = null;
    if (!c.members.length) { terrClanGone(c.id); delete db.clans[c.id]; }
    else clanUpdate(c);
    push(conn.pid, 'clan', null); persist();
    return { ok: true };
  },
  clan_kick(conn, d) {
    const c = H._clanOf(conn.pid, ['leader']);
    if (d.id === conn.pid || !c.members.includes(d.id)) fail('Not a member');
    c.members = c.members.filter((x) => x !== d.id); c.officers = c.officers.filter((x) => x !== d.id);
    P(d.id).clan = null;
    push(d.id, 'clan', null);
    clanUpdate(c);
    return { ok: true };
  },
  clan_role(conn, d) {
    const c = H._clanOf(conn.pid, ['leader']);
    if (!c.members.includes(d.id) || d.id === conn.pid) fail('Not a member');
    c.officers = c.officers.filter((x) => x !== d.id);
    if (d.role === 'officer') c.officers.push(d.id);
    else if (d.role === 'leader') { c.officers.push(conn.pid); c.leader = d.id; }
    else if (d.role !== 'member') fail('Unknown role');
    clanUpdate(c);
    return { ok: true };
  },
  clan_settings(conn, d) {
    const c = H._clanOf(conn.pid, ['leader']);
    if (['open', 'request'].includes(d.joinMode)) c.settings.joinMode = d.joinMode;
    if (['leader', 'officers', 'members'].includes(d.build)) c.settings.build = d.build;
    if (['officers', 'members', 'approval'].includes(d.storage)) c.settings.storage = d.storage; // Part 23/24: 'approval' = members ask, officers approve
    if (d.desc !== undefined) c.desc = clampStr(d.desc, 200);
    if (d.logo) { if (/^#[0-9a-f]{6}$/i.test(d.logo.color)) c.logo.color = d.logo.color; if (['shield', 'palm', 'skull', 'sun', 'wave', 'star'].includes(d.logo.symbol)) c.logo.symbol = d.logo.symbol; }
    clanUpdate(c);
    return clanView(c, conn.pid);
  },
  clan_disband(conn) {
    const c = H._clanOf(conn.pid, ['leader']);
    for (const m of c.members) { P(m).clan = null; push(m, 'clan', null); }
    terrClanGone(c.id); // Part 18: its zones become neutral, open wars are cancelled
    delete db.clans[c.id];
    persist();
    return { ok: true };
  },
  clan_chat(conn, d) {
    const c = H._clanOf(conn.pid);
    const msg = H._chatMsg(conn, d.text, 'clan');
    c.chat.push(msg); if (c.chat.length > 100) c.chat.shift();
    clanBroadcast(c, 'chat', msg);
    persist();
    return { ok: true };
  },
  // donation: client removes items only after this confirmation arrives
  clan_donate(conn, d) {
    const c = H._clanOf(conn.pid);
    const items = H._validItems(d.items);
    const total = Object.values(items).reduce((a, b) => a + b, 0);
    if (!total) fail('Nothing to donate');
    const slots = c.storage;
    const frs = {}; for (const k in items) if (d.frs && isNum(d.frs[k])) frs[k] = d.frs[k];
    H._decayClan(c);
    if (!H._storageAdd(slots, items, {}, frs)) fail('Clan storage is full');
    c.donations[conn.pid] = (c.donations[conn.pid] || 0) + total;
    clanLedger(c, conn.pid, 'deposit', items);
    clanXp(c, total);
    clanUpdate(c);
    return { ok: true, items };
  },
  clan_take(conn, d) {
    const c = H._clanOf(conn.pid);
    if (clanRole(c, conn.pid) === 'member' && c.settings.storage === 'approval') fail('Withdrawals need an officer\'s approval — send a request');
    if (clanRole(c, conn.pid) === 'member' && c.settings.storage !== 'members') fail('Only officers may take from clan storage');
    H._decayClan(c);
    const out = H._storageTake(c.storage, d.index, d.qty);
    clanLedger(c, conn.pid, 'withdraw', { [out.taken[0]]: out.taken[1] });
    clanUpdate(c);
    return out;
  },
  /* ---- teams ---- */
  team_create(conn) {
    const s = sessions.get(conn.pid);
    if (s.team) fail('Leave your current team first');
    const t = { id: rid('T', 6), leader: conn.pid, members: [conn.pid], invited: [] };
    teams.set(t.id, t); s.team = t.id;
    teamUpdate(t);
    return teamView(t);
  },
  team_invite(conn, d) {
    const s = sessions.get(conn.pid), t = s.team && teams.get(s.team);
    if (!t) fail('Create a team first');
    if (t.leader !== conn.pid) fail('Only the team leader can invite');
    if (!P(conn.pid).friends.includes(d.id)) fail('You can only invite friends to a team');
    if (!online(d.id)) fail('Player is offline');
    if (t.members.length >= 6) fail('Team is full');
    if (!t.invited.includes(d.id)) t.invited.push(d.id);
    push(d.id, 'invite', { kind: 'team', team: t.id, from: P(conn.pid).name, fromId: conn.pid });
    teamUpdate(t);
    return { ok: true };
  },
  team_respond(conn, d) {
    const t = teams.get(d.id), s = sessions.get(conn.pid);
    if (!t || !t.invited.includes(conn.pid)) fail('Invitation expired');
    t.invited = t.invited.filter((x) => x !== conn.pid);
    if (d.accept) { if (s.team) leaveTeam(conn.pid); if (t.members.length >= 6) fail('Team is full'); t.members.push(conn.pid); s.team = t.id; }
    teamUpdate(t);
    return d.accept ? teamView(t) : { ok: true };
  },
  team_leave(conn) { leaveTeam(conn.pid); return { ok: true }; },
  team_kick(conn, d) {
    const s = sessions.get(conn.pid), t = s.team && teams.get(s.team);
    if (!t || t.leader !== conn.pid) fail('Only the team leader can remove members');
    if (!t.members.includes(d.id) || d.id === conn.pid) fail('Not a member');
    leaveTeam(d.id);
    return { ok: true };
  },
  /* ---- rooms ---- */
  room_list(conn) {
    const me = P(conn.pid);
    return [...rooms.values()].filter((r) => r.mode !== 'territory').filter((r) => r.visibility === 'public' || r.host === conn.pid || r.players.some((p) => p.id === conn.pid) || me.friends.includes(r.host) || r.invited.includes(conn.pid)).map(roomView);
  },
  room_create(conn, d) {
    const s = sessions.get(conn.pid);
    if (s.room) leaveRoom(conn.pid);
    const me = P(conn.pid);
    const island = ISLAND_IDS.has(d.island) ? d.island : 'desert';
    const mode = ['coop', 'clanbase'].includes(d.mode) ? d.mode : 'coop';
    let worldId;
    if (mode === 'clanbase') {
      const c = H._clanOf(conn.pid);
      worldId = c.baseWorld; ensureWorld(worldId, 'clan', c.id, 'desert', `${c.name} Base`);
    } else { worldId = `w:${conn.pid}:${island}`; ensureWorld(worldId, 'player', conn.pid, island, `${me.name}'s ${island} world`); }
    const r = {
      id: rid('R', 6), name: clampStr(d.name, 24) || `${me.name}'s room`, visibility: d.visibility === 'private' ? 'private' : 'public', host: conn.pid,
      maxPlayers: Math.max(2, Math.min(GD.SERVER_CFG.maxRoomPlayers, Math.floor(d.maxPlayers) || 4)), island: mode === 'clanbase' ? 'desert' : island, mode, status: 'waiting', worldId,
      code: rid('', 5), players: [{ id: conn.pid, ready: false }], invited: [], created: now(),
    };
    rooms.set(r.id, r); s.room = r.id;
    persist();
    return roomView(r);
  },
  room_join(conn, d) {
    const r = rooms.get(d.id) || [...rooms.values()].find((x) => x.code === clampStr(d.code, 8).toUpperCase());
    if (!r) fail('Room not found');
    canJoinRoom(r, conn.pid, clampStr(d.code, 8).toUpperCase());
    const s = sessions.get(conn.pid);
    if (s.room && s.room !== r.id) leaveRoom(conn.pid);
    if (!r.players.some((p) => p.id === conn.pid)) r.players.push({ id: conn.pid, ready: false });
    s.room = r.id;
    const w = worldFor(r.worldId);
    if (w && !worldRole(w, conn.pid)) w.allowed[conn.pid] = 'visit'; // invited/code holders visit
    roomBroadcast(r, 'notice', { text: `${P(conn.pid).name} joined the room` }, conn.pid);
    roomUpdate(r);
    persist();
    if (r.status === 'in_game') setTimeout(() => { if (r.weather) push(conn.pid, 'weather', roomWeatherMsg(r)); if (r.event) push(conn.pid, 'event', { id: r.event.id, type: r.event.type, seed: r.event.seed, secs: Math.max(5, Math.round((r.event.until - now()) / 1000)) }); }, 4000);
    return { room: roomView(r), world: r.status === 'in_game' ? worldSnapshot(w, conn.pid) : null };
  },
  room_ready(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r) fail('You are not in a room');
    const me = r.players.find((p) => p.id === conn.pid);
    me.ready = !!d.ready;
    roomUpdate(r);
    return roomView(r);
  },
  room_leave(conn) { leaveRoom(conn.pid); return { ok: true }; },
  room_invite(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r) fail('You are not in a room');
    if (!P(conn.pid).friends.includes(d.id)) fail('You can only invite friends');
    if (!online(d.id)) fail('Player is offline');
    if (!r.invited.includes(d.id)) r.invited.push(d.id);
    push(d.id, 'invite', { kind: 'room', room: r.id, code: r.code, name: r.name, from: P(conn.pid).name, fromId: conn.pid });
    return { ok: true };
  },
  room_start(conn) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r) fail('You are not in a room');
    if (r.host !== conn.pid) fail('Only the host can start');
    if (r.status === 'in_game') fail('Already started');
    const notReady = r.players.filter((p) => p.id !== r.host && !p.ready);
    if (notReady.length) fail(`Waiting for ${notReady.map((p) => P(p.id).name).join(', ')} to be ready`);
    r.status = 'in_game';
    const w = worldFor(r.worldId);
    for (const p of r.players) push(p.id, 'room_start', { room: roomView(r), world: worldSnapshot(w, p.id) });
    r.nextEvent = now() + 60000; r.weather = null;
    roomUpdate(r);
    return { ok: true };
  },
  room_kick(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r || r.host !== conn.pid) fail('Only the host can remove players');
    if (d.id === conn.pid) fail('You are the host');
    push(d.id, 'notice', { text: 'You were removed from the room' });
    push(d.id, 'room', null);
    leaveRoom(d.id, 'kicked');
    return { ok: true };
  },
  join_friend(conn, d) {
    const friend = P(d.id), me = P(conn.pid);
    if (!friend || !me.friends.includes(d.id)) fail('You can only join friends');
    if (friend.privacy.joinWorld === 'none') fail(`${friend.name} does not allow joining`);
    const fs2 = sessions.get(d.id), r = fs2 && fs2.room && rooms.get(fs2.room);
    if (!r) fail(`${friend.name} is not in a room`);
    if (r.visibility === 'private' && friend.privacy.joinWorld !== 'anyone' && !friend.friends.includes(conn.pid)) fail('Not permitted');
    r.invited.push(conn.pid);
    return H.room_join(conn, { id: r.id });
  },
  /* ---- in-game state relay ---- */
  state(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r || r.status !== 'in_game') return null;
    if (!Array.isArray(d.p) || d.p.length !== 3 || !d.p.every(isNum) || Math.abs(d.p[0]) > 400 || Math.abs(d.p[2]) > 400) return null;
    const t = now();
    if (s.pos && s.posT) {
      const dt = Math.max(0.05, (t - s.posT) / 1000), dist = Math.hypot(d.p[0] - s.pos[0], d.p[2] - s.pos[2]);
      // server-side speed validation: reject impossible movement (allow respawn teleports flagged by the client)
      const driving = (r.drivers && Object.values(r.drivers).includes(conn.pid)) || (r.riders && Object.values(r.riders).some((o) => Object.values(o).includes(conn.pid))); // Part 22: passengers move with the vehicle
      if (dist / dt > (driving ? 30 : 14) && !d.tp) { conn.send({ t: 'correct', d: { p: s.pos } }); return null; }
    }
    s.pos = d.p; s.posT = t;
    let v = null;
    if (d.v && typeof d.v === 'object' && r.drivers && r.drivers[d.v.id] === conn.pid && Array.isArray(d.v.p) && d.v.p.length === 3 && d.v.p.every(isNum))
      v = { id: d.v.id, p: d.v.p, r: isNum(d.v.r) ? d.v.r : 0, s: isNum(d.v.s) ? d.v.s : 0, a: Array.isArray(d.v.a) && d.v.a.length === 2 && d.v.a.every(isNum) ? d.v.a : [0, 0] };
    let anim = clampStr(d.a, 12);
    if (anim.startsWith('e_') && !H._cosOwns(P(conn.pid), 'emote_' + anim.slice(2))) anim = 'idle'; // Part 14: no unowned emotes
    const st = { v, id: conn.pid, p: d.p.map((v) => Math.round(v * 100) / 100), r: isNum(d.r) ? d.r : 0, a: anim, h: clampStr(d.h, 20), n: P(conn.pid).name, c: d.c && typeof d.c === 'object' ? { id: clampStr(d.c.id, 8), o: d.c.o | 0, a: clampStr(d.c.a, 12), g: validGear(d.c.g), ap: GD.appearanceDecode(d.c.ap) ? d.c.ap : undefined } : null };
    // Part 20: expression, body status and bed position are checked before anyone else sees them; animations are whitelisted
    if (!GD.SYNC_ANIMS.includes(st.a) && !st.a.startsWith('e_')) st.a = 'idle';
    if (Array.isArray(d.rd) && d.rd.length === 2 && r.riders && r.riders[d.rd[0]] && r.riders[d.rd[0]][d.rd[1]] === conn.pid) st.rd = [String(d.rd[0]), d.rd[1] | 0]; // Part 22: passenger seat (only the seat the server gave you)
    const X = Object.values(GD.EXPR_CODE);
    if (typeof d.x === 'string' && X.includes(d.x)) st.x = d.x;
    if (typeof d.s === 'string') st.s = [...new Set(d.s.slice(0, 3))].filter((c) => GD.STATUS_FLAGS.includes(c)).join('');
    if (Array.isArray(d.ly) && d.ly.length === 3 && d.ly.every(isNum) && Math.hypot(d.ly[0] - d.p[0], d.ly[2] - d.p[2]) < 3 && st.a === 'sleep') st.ly = d.ly.map((v) => Math.round(v * 100) / 100);
    if (st.c) s.gear = st.c.g || {}; // worn gear the server has validated (used for PvP armor)
    // Part 21: what the server knows for combat checks; health / stamina shown to others; team and clan marks come from the server
    s.yaw = st.r;
    const hi = GD.ITEMS[st.h]; s.held = hi && hi.type === 'tool' ? st.h : null;
    if (isNum(d.hp)) { const hp = Math.max(0, Math.min(100, Math.round(d.hp))), last = isNum(s.hpShown) ? s.hpShown : hp, dt2 = s.hpT ? (t - s.hpT) / 1000 : 1; s.hpShown = Math.min(hp, last + Math.max(2, 25 * dt2)); s.hpT = t; st.hp = Math.round(s.hpShown); }
    if (isNum(d.sp)) st.sp = Math.max(0, Math.min(100, Math.round(d.sp)));
    const cbs = s.cb; if (cbs && (cbs.blocking || cbs.dodgeUntil >= t)) st.cb = (cbs.blocking ? 'b' : '') + (cbs.dodgeUntil >= t ? 'd' : '');
    const me = P(conn.pid), cl = me && me.clan && db.clans[me.clan]; if (cl) st.ct = cl.tag;
    const mid = matchOf.get(conn.pid), mm = mid && matches.get(mid); if (mm && mm.status !== 'invite') { st.mt = matchSideOf(mm, conn.pid); st.mi = mm.id; }
    st.pf = GD.PLATFORM_KIND[s.platform] === 'mobile' ? 'm' : 'p'; // platform mark (📱 / 🖥) from the server's own record
    roomBroadcast(r, 'ps', st, conn.pid);
    return null;
  },
  /* ---- Part 14: cosmetics, emotes, daily claims ---- */
  /* ownership the server can check itself: unknown ids are dropped; level and achievement items need the
     server's (validated) level / achievements; everything else is self-reported like the rest of single-player progress */
  _cosAllowed(p, C) {
    const u = C.unlock, pr = p.profile || {};
    if (u.t === 'default') return true;
    if (u.t === 'level') return (pr.level || 1) >= u.n;
    if (u.t === 'ach') return (pr.achievements || []).includes(u.id);
    if (u.t === 'territory') return (p.terrBadges || []).includes(u.badge); // Part 18: granted by the server only
    return true;
  },
  _cosOwns(p, id) { const C = GD.COSMETIC_BY_ID[id]; if (!C) return false; if (C.unlock.t === 'default') return true; return !!(p && p.cos && p.cos.owned.includes(id)); },
  cos_set(conn, d) {
    const p = P(conn.pid), s = sessions.get(conn.pid);
    if (!allow(s, 'cos', 10, 10000)) fail('Too many appearance changes');
    const prev = new Set((p.cos && p.cos.owned) || []), rejected = [];
    const owned = [];
    for (const id of Array.isArray(d.owned) ? d.owned.slice(0, 400) : []) {
      const C = typeof id === 'string' && GD.COSMETIC_BY_ID[id];
      if (!C || owned.includes(id)) continue;
      if (prev.has(id) || H._cosAllowed(p, C)) owned.push(id); else rejected.push(id);
    }
    p.cos = { owned, eq: {}, wheel: [] };
    const eq = d.eq && typeof d.eq === 'object' ? d.eq : {};
    for (const slot in eq) {
      const C = GD.COSMETIC_BY_ID[eq[slot]];
      if (!GD.COS_SLOT_BY[slot] || !C || C.slot !== slot || !H._cosOwns(p, C.id)) { if (C) rejected.push(C.id); continue; }
      p.cos.eq[slot] = C.id;
    }
    // incompatible combinations are removed (e.g. a hood blocks hats)
    for (const slot in p.cos.eq) { const C = GD.COSMETIC_BY_ID[p.cos.eq[slot]]; for (const b of C.blocks || []) delete p.cos.eq[b]; }
    p.cos.wheel = (Array.isArray(d.wheel) ? d.wheel : []).filter((e, i, a) => typeof e === 'string' && GD.EMOTES[e] && a.indexOf(e) === i && H._cosOwns(p, 'emote_' + e)).slice(0, GD.EMOTE_WHEEL_SIZE);
    persist();
    const r = s.room && rooms.get(s.room);
    if (r && r.status === 'in_game') roomBroadcast(r, 'cos', { id: conn.pid, eq: p.cos.eq }, conn.pid);
    return { eq: p.cos.eq, owned: owned.length, rejected };
  },
  cos_get(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room), out = {};
    if (!r) return out;
    for (const id of Array.isArray(d.ids) ? d.ids.slice(0, 16) : []) if (r.players.some((x) => x.id === id) && P(id)) out[id] = (P(id).cos && P(id).cos.eq) || {};
    return out;
  },
  emote(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r || r.status !== 'in_game') fail('Not in a world');
    if (!GD.EMOTES[d.e]) fail('Unknown emote');
    if (!H._cosOwns(P(conn.pid), 'emote_' + d.e)) fail('You do not own this emote');
    if (s.emoteT && now() - s.emoteT < 1200) fail('Emote cooldown');
    s.emoteT = now();
    roomBroadcast(r, 'emote', { id: conn.pid, e: d.e }, conn.pid);
    return { ok: true };
  },
  /* daily reward: the server keeps the last claim, so changing the device clock cannot claim twice.
     The client's calendar day must exist in some time zone right now (UTC−12 … UTC+14) and be newer than the last claim. */
  daily_claim(conn, d) {
    const p = P(conn.pid), m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(d.day || ''));
    if (!m) fail('Invalid date');
    const start = Date.UTC(+m[1], +m[2] - 1, +m[3]), t = now();
    if (!(t >= start - 14 * 3600e3 && t < start + 36 * 3600e3)) fail('Your device date does not match the server time');
    const last = p.dailyClaim || null;
    if (last && start <= last.start) fail('Daily reward already claimed for this day');
    if (last && t - last.at < 2 * 3600e3) fail('Daily reward already claimed — try again later');
    p.dailyClaim = { start, at: t };
    persist();
    return { ok: true };
  },
  /* ---- chat ---- */
  _chatMsg(conn, text, channel, extra = {}) {
    const s = sessions.get(conn.pid);
    if (!GD.SERVER_CFG.chatEnabled) fail('Chat is disabled on this server');
    const mute = ADMIN.mod.muted(conn.pid);
    if (mute) fail(`You are muted${mute.until ? ' until ' + new Date(mute.until).toUTCString() : ''}. Reason: ${mute.reason}`);
    if (!allow(s, 'chat', 6, 8000)) fail('You are sending messages too fast');
    const t = filterText(text);
    if (!t) fail('Empty message');
    if (s.lastMsg === t && now() - s.lastMsgT < 10000) fail('Do not repeat the same message');
    s.lastMsg = t; s.lastMsgT = now();
    return { id: rid('M', 8), channel, from: conn.pid, name: P(conn.pid).name, text: t, at: now(), ...extra };
  },
  chat(conn, d) {
    const s = sessions.get(conn.pid), me = P(conn.pid);
    if (d.channel === 'clan') return H.clan_chat(conn, d);
    if (d.channel === 'team') {
      const t = s.team && teams.get(s.team);
      if (!t) fail('You are not in a team');
      const msg = H._chatMsg(conn, d.text, 'team');
      for (const m of t.members) if (!P(m).blocked.includes(conn.pid)) push(m, 'chat', msg);
      return { ok: true };
    }
    if (d.channel === 'private') {
      const to = P(d.to);
      if (!to || to.blocked.includes(conn.pid) || me.blocked.includes(d.to)) fail('Cannot message this player');
      if (to.privacy.allowPM === 'friends' && !to.friends.includes(conn.pid)) fail(`${to.name} only accepts messages from friends`);
      if (!online(d.to)) fail('Player is offline');
      const msg = H._chatMsg(conn, d.text, 'private', { to: d.to, toName: to.name });
      push(d.to, 'chat', msg); push(conn.pid, 'chat', msg);
      return { ok: true };
    }
    // local: room members, within 40 m once in-game
    const r = s.room && rooms.get(s.room);
    if (!r) fail('Local chat needs a room or shared world');
    const msg = H._chatMsg(conn, d.text, 'local');
    for (const p of r.players) {
      if (P(p.id).blocked.includes(conn.pid)) continue;
      const o = sessions.get(p.id);
      if (r.status === 'in_game' && s.pos && o && o.pos && Math.hypot(o.pos[0] - s.pos[0], o.pos[2] - s.pos[2]) > 40) continue;
      push(p.id, 'chat', msg);
    }
    return { ok: true };
  },
  /* ---- shared world: everything validated against world permissions ---- */
  _world(conn, needBuild) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r || r.status !== 'in_game') fail('You are not in a shared world');
    const w = worldFor(r.worldId);
    if (!worldRole(w, conn.pid)) fail('No access to this world');
    if (needBuild && !canBuild(w, conn.pid)) fail(w.ownerType === 'clan' ? 'Your clan role cannot build here (leader sets permissions)' : 'The world owner has not given you building permission');
    return { w, r };
  },
  _validItems(items, allowQuest) {
    const out = {};
    for (const k in items || {}) {
      const q = Math.floor(items[k]);
      if (!GD.ITEMS[k] || !(q > 0) || q > 999) fail('Invalid item');
      // Part 8: quest items never leave their owner (no storage, clan storage, trades)
      if (!allowQuest && GD.ITEMS[k].category === 'quest') fail('Quest items cannot be stored or traded');
      if (q > (GD.ITEMS[k].stack || 1) * 40) fail('Invalid amount');
      out[k] = q;
    }
    return out;
  },
  _storageAdd(slots, items, durs = {}, frs = {}) {
    const sim = slots.map((s) => (s ? s.slice() : 0));
    for (const id in items) {
      let q = items[id];
      const max = GD.ITEMS[id].stack || 1, per = GD.PERISH[id], fr = per ? Math.max(1, Math.min(100, isNum(frs[id]) ? frs[id] : 100)) : null;
      for (const s of sim) if (q > 0 && s && s[0] === id && s[1] < max && max > 1) {
        const t = Math.min(max - s[1], q);
        if (per) { const f0 = s[3] ?? 100; while (s.length < 3) s.push(null); s[3] = Math.round(((f0 * s[1] + fr * t) / (s[1] + t)) * 10) / 10; } // Part 23/24: mixed stacks average their freshness
        s[1] += t; q -= t;
      }
      for (let i = 0; i < sim.length && q > 0; i++) if (!sim[i]) { const t = Math.min(max, q); sim[i] = per ? [id, t, durs[id] ?? null, fr] : durs[id] !== undefined ? [id, t, durs[id]] : [id, t]; q -= t; }
      if (q > 0) return false;
    }
    for (let i = 0; i < slots.length; i++) slots[i] = sim[i];
    return true;
  },
  _storageTake(slots, index, qty) {
    const i = Math.floor(index);
    const s = slots[i];
    if (!s) fail('That slot is empty');
    const q = Math.max(1, Math.min(s[1], Math.floor(qty) || s[1]));
    const taken = s.length > 3 ? [s[0], q, s[2], s[3]] : s.length > 2 ? [s[0], q, s[2]] : [s[0], q];
    s[1] -= q;
    if (s[1] <= 0) slots[i] = 0;
    return { taken };
  },
  build_place(conn, d) {
    const { w, r } = H._world(conn, true);
    const s = sessions.get(conn.pid);
    if (!allow(s, 'build', 12, 10000)) fail('Building too fast');
    const piece = PIECES.get(d.type);
    if (!piece) fail('Unknown building piece');
    if (!Array.isArray(d.pos) || d.pos.length !== 3 || !d.pos.every(isNum) || Math.abs(d.pos[0]) > 200 || Math.abs(d.pos[2]) > 200 || d.pos[1] < -5 || d.pos[1] > 80) fail('Invalid position');
    if (s.pos && Math.hypot(s.pos[0] - d.pos[0], s.pos[2] - d.pos[2]) > 16) fail('Too far from the build position');
    if (w.structures.length >= 1500) fail('World building limit reached');
    if (piece.decor) { // Part 14: decorations are cosmetics — owned (server-validated) and limited per world
      if (!H._cosOwns(P(conn.pid), piece.cosmetic)) fail('You have not unlocked this decoration');
      if (w.structures.filter((o) => PIECES.get(o.type) && PIECES.get(o.type).decor).length >= GD.DECOR_LIMIT) fail(`Decoration limit reached (${GD.DECOR_LIMIT} per world)`);
    }
    if (w.structures.some((o) => o.type === d.type && Math.hypot(o.pos[0] - d.pos[0], o.pos[2] - d.pos[2]) < 0.2 && Math.abs(o.pos[1] - d.pos[1]) < 0.2)) fail('Something is already built there');
    const st = { id: 'n' + w.seq++, type: d.type, pos: d.pos.map((v) => Math.round(v * 1000) / 1000), rot: isNum(d.rot) ? d.rot : 0, level: piece.level || 1, hp: null, done: true, upper: !!d.upper, support: typeof d.support === 'string' ? d.support : null, owner: conn.pid, placedAt: now() };
    w.structures.push(st);
    if (piece.storage) w.storages[st.id] = new Array(piece.storage).fill(0);
    if (piece.farm || d.type === 'campfire') { st.farm = GD.Farm.initState(d.type); if (st.farm) st.farm.rt = now(); }
    if (w.ownerType === 'clan') { const c = db.clans[w.owner]; if (c) { c.donations[conn.pid] = (c.donations[conn.pid] || 0) + 2; clanXp(c, 2); } }
    persist();
    roomBroadcast(r, 'wop', { op: 'place', s: st, by: conn.pid });
    return st;
  },
  build_update(conn, d) {
    const { w, r } = H._world(conn, d.op !== 'door');
    const st = w.structures.find((o) => o.id === d.id);
    if (!st) fail('Structure not found');
    if (d.op === 'door') st.open = !!d.open;
    else if (d.op === 'upgrade') { const p = PIECES.get(st.type); if (!p.upgradable || st.level >= 3) fail('Cannot upgrade'); st.level++; st.hp = null; st.hpf = null; }
    else if (d.op === 'repair') { st.hp = null; st.hpf = null; } // Part 17: repair also clears raid damage
    else if (d.op === 'move') { const p = PIECES.get(st.type); if (!p.furniture) fail('Only furniture can move'); if (!Array.isArray(d.pos) || !d.pos.every(isNum)) fail('Invalid position'); st.pos = d.pos; st.rot = isNum(d.rot) ? d.rot : st.rot; }
    else if (d.op === 'state') { if (isNum(d.fuel)) st.fuel = Math.max(0, Math.min(1200, d.fuel)); if (typeof d.lit === 'boolean') st.lit = d.lit; }
    else if (d.op === 'paint') { // Part 14: house paint (appearance only) — must be a paint the player owns
      const C = d.paint ? GD.COSMETIC_BY_ID[d.paint] : null;
      if (d.paint && (!C || C.slot !== 'paint' || !H._cosOwns(P(conn.pid), d.paint))) fail('You do not own that paint');
      st.paint = d.paint || null;
    }
    else fail('Unknown operation');
    persist();
    roomBroadcast(r, 'wop', { op: 'update', id: st.id, s: st, kind: d.op, by: conn.pid }, conn.pid);
    return st;
  },
  /* ---------- Part 9: shared story discoveries & group missions ---------- */
  story_discover(conn, d) {
    const { w, r } = H._world(conn, false);
    const s = sessions.get(conn.pid);
    if (!allow(s, 'story', 20, 10000)) fail('Too fast');
    const def = GD.DISCOVERIES.find((x) => x.id === d.id);
    if (!def) fail('Unknown discovery');
    w.discoveries = w.discoveries || {};
    if (w.discoveries[def.id]) return { known: true, by: w.discoveries[def.id].name };
    w.discoveries[def.id] = { by: conn.pid, name: P(conn.pid).name, t: now() };
    persist();
    roomBroadcast(r, 'story_shared', { id: def.id, name: P(conn.pid).name }, conn.pid);
    return { ok: true, count: Object.keys(w.discoveries).length };
  },
  _groupStatus(w, pid) {
    const G = w.group || {};
    return {
      discoveries: Object.keys(w.discoveries || {}),
      missions: GD.GROUP_MISSIONS.map((M) => {
        const g = G[M.id] || { have: {}, by: {}, claimed: [] };
        const done = Object.keys(M.need).every((k) => (g.have[k] || 0) >= M.need[k]);
        return { id: M.id, have: g.have, need: M.need, done, mine: g.by[pid] || 0, contributors: Object.keys(g.by).length, claimed: g.claimed.includes(pid) };
      }),
    };
  },
  group_status(conn) { const { w } = H._world(conn, false); return H._groupStatus(w, conn.pid); },
  group_give(conn, d) {
    const { w, r } = H._world(conn, true); // donating to the camp needs build permission
    const s = sessions.get(conn.pid);
    if (!allow(s, 'group', 30, 10000)) fail('Too fast');
    const M = GD.GROUP_MISSIONS.find((m) => m.id === d.mission);
    if (!M) fail('Unknown mission');
    const item = String(d.item || ''), qty = Math.floor(d.qty);
    if (!M.need[item]) fail('This mission does not need that item');
    if (!(qty > 0) || qty > 999) fail('Invalid amount');
    w.group = w.group || {};
    const g = w.group[M.id] = w.group[M.id] || { have: {}, by: {}, claimed: [] };
    const accepted = Math.min(qty, M.need[item] - (g.have[item] || 0)); // never over-fill
    if (accepted <= 0) fail('That part of the mission is already complete');
    g.have[item] = (g.have[item] || 0) + accepted;
    g.by[conn.pid] = (g.by[conn.pid] || 0) + accepted;
    persist();
    for (const p of r.players) if (p.id !== conn.pid) push(p.id, 'group_update', H._groupStatus(w, p.id));
    return { accepted, status: H._groupStatus(w, conn.pid) };
  },
  group_claim(conn, d) {
    const { w } = H._world(conn, false);
    const M = GD.GROUP_MISSIONS.find((m) => m.id === d.mission);
    if (!M) fail('Unknown mission');
    const g = (w.group || {})[M.id];
    if (!g || !Object.keys(M.need).every((k) => (g.have[k] || 0) >= M.need[k])) fail('The camp has not finished this mission yet');
    if (!g.by[conn.pid]) fail('Only players who contributed can claim this reward');
    if (g.claimed.includes(conn.pid)) fail('Reward already claimed');
    g.claimed.push(conn.pid);
    persist();
    return { ok: true, world: w.id, status: H._groupStatus(w, conn.pid) };
  },
  /* ---------- Part 7: farming (server-authoritative state, shared rules from farmdata.js) ---------- */
  farm_op(conn, d) {
    const { w, r } = H._world(conn, false);
    const s = sessions.get(conn.pid);
    if (!allow(s, 'farm', 40, 10000)) fail('Too fast');
    const st = w.structures.find((o) => o.id === d.id);
    if (!st) fail('Structure not found');
    if (!st.farm && st.type === 'campfire') st.farm = GD.Farm.initState('campfire');
    if (!st.farm) fail('Nothing to farm here');
    const op = String(d.op || '');
    const role = worldRole(w, conn.pid);
    const isOwner = role === 'owner' || st.owner === conn.pid;
    // visitors may look and pet; tending a farm needs build permission
    if (op !== 'pet' && !canBuild(w, conn.pid)) fail('You need building permission to work on farms in this world');
    // private farms: only the piece owner (or the world owner) harvests and collects
    if ((w.farmMode || 'shared') === 'private' && ['harvest', 'collect', 'pickup', 'cook_collect', 'cook_take', 'barrel_draw', 'clean'].includes(op) && !isOwner) fail('Private farm — only its owner can harvest or collect here');
    if (s.pos && Math.hypot(s.pos[0] - st.pos[0], s.pos[2] - st.pos[2]) > 12) fail('Too far away');
    const args = { cell: d.cell === 'all' ? 'all' : Math.floor(d.cell) || 0, seed: String(d.seed || ''), units: Math.min(20, Math.floor(d.units) || 0), item: String(d.item || ''), qty: Math.min(40, Math.floor(d.qty) || 0), crate: String(d.crate || ''), aid: String(d.aid || ''), hasTool: !!d.hasTool, hasNeed: !!d.hasNeed, r: String(d.r || ''), heat: String(d.heat || ''), space: Math.min(20, Math.floor(d.space) || 0), src: d.src === 'bottle' ? 'bottle' : 'can' };
    if (args.item && !GD.ITEMS[args.item]) fail('Unknown item');
    farmCatchUp(w, r);
    const res = GD.Farm.apply(st, op, args, { all: w.structures, rand: Math.random, hours: now() / 30000, island: w.island });
    if (res.err) fail(res.err);
    farmLog(w, conn.pid, res);
    persist();
    roomBroadcast(r, 'wop', { op: 'farm', id: st.id, farm: st.farm, by: conn.pid }, conn.pid);
    return { res, farm: st.farm };
  },
  farm_settings(conn, d) {
    const { w, r } = H._world(conn, false);
    if (worldRole(w, conn.pid) !== 'owner') fail('Only the world owner can change farm rules');
    if (!['shared', 'private'].includes(d.mode)) fail('Invalid mode');
    w.farmMode = d.mode;
    persist();
    roomBroadcast(r, 'farm_mode', { mode: w.farmMode });
    return { mode: w.farmMode };
  },
  build_remove(conn, d) {
    const { w, r } = H._world(conn, true);
    const st = w.structures.find((o) => o.id === d.id);
    if (!st) fail('Structure not found');
    const role = worldRole(w, conn.pid);
    if (role !== 'owner' && st.owner !== conn.pid && !(w.ownerType === 'clan' && clanRole(db.clans[w.owner], conn.pid) === 'officer')) fail('Only the owner of this piece, an officer or the world owner can remove it');
    if (w.structures.some((o) => o.support === st.id)) fail('Protected: other pieces rest on it');
    if (w.storages[st.id] && w.storages[st.id].some(Boolean)) fail('Protected: empty the storage first');
    const f = st.farm;
    if (f && f.kind === 'pen' && f.animals.length) fail('Protected: move the animals out first');
    if (f && f.kind === 'cook' && (f.job || Object.keys(f.ing).length)) fail('Protected: take the food and ingredients out first');
    if (f && f.kind === 'plot' && f.cells.some((c) => c.crop && !c.dead)) fail('Protected: harvest or clear the crops first');
    w.structures = w.structures.filter((o) => o !== st);
    delete w.storages[st.id];
    persist();
    roomBroadcast(r, 'wop', { op: 'remove', id: st.id, by: conn.pid });
    return { ok: true };
  },
  /* Part 23/24: food in shared storages ages with server time (lazy: applied whenever the storage is touched) */
  _decay(w, id) {
    const slots = w.storages[id];
    if (!slots) return;
    w.storageT = w.storageT || {};
    const h = now() / 30000, last = w.storageT[id];
    w.storageT[id] = h;
    if (last === undefined || !(h > last)) return;
    const host = w.structures.find((o) => o.id === id);
    GD.Food.decay(slots, Math.min(h - last, 24 * 30), GD.Food.mul(host && PIECES.get(host.type), w.island));
  },
  _decayClan(c) { const h = now() / 30000; if (c.storageT !== undefined && h > c.storageT) GD.Food.decay(c.storage, Math.min(h - c.storageT, 720), 1); c.storageT = h; },
  storage_get(conn, d) {
    const { w } = H._world(conn, false);
    H._decay(w, d.id);
    // vehicle storage is created on first use (capacity from the vehicle type)
    const vid = String(d.id || '').startsWith('veh:') ? String(d.id).slice(4) : null, vt = vid && GD.vehTypeOf(vid);
    if (vt && !w.storages[d.id] && (vid.split('_').length === 2 || (w.vehicles && w.vehicles[vid]))) w.storages[d.id] = new Array(VEH_CAP[vt]).fill(0);
    if (vt) H._vehStorageOk(w, vid, conn.pid); // Part 22: owner-only and garaged vehicles stay closed
    if (!w.storages[d.id]) fail('Storage not found');
    if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
    return { id: d.id, slots: w.storages[d.id] };
  },
  storage_put(conn, d) {
    const { w, r } = H._world(conn, false);
    const slots = w.storages[d.id];
    if (!slots) fail('Storage not found');
    if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
    const items = H._validItems({ [d.item]: d.qty });
    const host = w.structures.find((o) => o.id === d.id), hp = host && PIECES.get(host.type);
    if (hp && hp.accept && !hp.accept.includes(GD.ITEMS[d.item].type)) fail(`${hp.name} only stores ${hp.accept.join(', ')} items`);
    const durs = isNum(d.dur) ? { [d.item]: d.dur } : {};
    H._decay(w, d.id);
    const frs = isNum(d.fr) ? { [d.item]: d.fr } : {};
    const vid = String(d.id).startsWith('veh:') ? String(d.id).slice(4) : null, vt = vid && GD.vehTypeOf(vid);
    if (vt) { // Part 22: vehicle storage weight limit (checked here, so a full vehicle can't be overloaded from any client)
      H._vehStorageOk(w, vid, conn.pid);
      const T = GD.VEHICLE_TYPES[vt], kg = GD.vehLoadKg(slots) + (GD.ITEMS[d.item].weight || 0) * items[d.item];
      if (kg > T.maxLoad + 1e-6) fail(`Too heavy: ${T.name} carries up to ${T.maxLoad} kg (${GD.vehLoadKg(slots)} kg loaded)`);
    }
    if (!H._storageAdd(slots, items, durs, frs)) fail('Storage is full');
    persist();
    roomBroadcast(r, 'wop', { op: 'storage', id: d.id, slots });
    return { id: d.id, slots };
  },
  storage_take(conn, d) {
    const { w, r } = H._world(conn, false);
    const slots = w.storages[d.id];
    if (!slots) fail('Storage not found');
    if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
    if (String(d.id).startsWith('veh:')) H._vehStorageOk(w, String(d.id).slice(4), conn.pid); // Part 22
    H._decay(w, d.id);
    const out = H._storageTake(slots, d.index, d.qty);
    persist();
    roomBroadcast(r, 'wop', { op: 'storage', id: d.id, slots });
    return { ...out, id: d.id, slots };
  },
  /* Part 8: storage expansion kit (+10 slots, twice per container) — the client spends the kit after this confirms */
  storage_upgrade(conn, d) {
    const { w, r } = H._world(conn, true);
    const st = w.structures.find((o) => o.id === d.id), piece = st && PIECES.get(st.type);
    const slots = w.storages[d.id];
    if (!st || !piece || !piece.storage || !slots) fail('Storage not found');
    if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
    if ((st.upgrades || 0) >= 2) fail('This container is already fully expanded');
    st.upgrades = (st.upgrades || 0) + 1;
    slots.push(...new Array(10).fill(0));
    persist();
    roomBroadcast(r, 'wop', { op: 'storage_size', id: st.id, upgrades: st.upgrades, slots });
    return { id: st.id, upgrades: st.upgrades, slots };
  },
  res_deplete(conn, d) {
    const { w, r } = H._world(conn, false);
    const id = clampStr(d.id, 24);
    if (!/^[a-z0-9_]{3,40}$/.test(id)) fail('Invalid resource');
    if (w.depleted[id]) fail('Already gathered by someone else');
    w.depleted[id] = now();
    persist();
    roomBroadcast(r, 'wop', { op: 'deplete', id, by: conn.pid }, conn.pid);
    return { ok: true };
  },
  /* ---- Part 16: the room's weather, plan and season (a client asks once it has loaded the world) ---- */
  weather_get(conn) {
    const s = sessions.get(conn.pid), r = s && s.room && rooms.get(s.room);
    if (!r || r.status !== 'in_game') fail('Not in a shared world');
    if (!r.weather && GD.SERVER_CFG.sharedWeather) roomWeatherNext(r);
    return r.weather ? roomWeatherMsg(r) : null;
  },
  /* ---- Part 15: shared map markers of a world (everyone with access sees them; author or owner can remove) ---- */
  map_marker(conn, d) {
    const { w, r } = H._world(conn, false), s = sessions.get(conn.pid);
    if (!allow(s, 'map_marker', 20, 60000)) fail('Too many marker changes — wait a moment');
    w.markers = w.markers || [];
    const TYPES = ['home', 'camp', 'resource', 'danger', 'quest', 'npc', 'cave', 'treasure', 'island', 'custom'];
    if (d.op === 'add') {
      const x = Number(d.pos && d.pos[0]), z = Number(d.pos && d.pos[2]);
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 1000 || Math.abs(z) > 1000) fail('Invalid position');
      if (!ISLAND_IDS.has(d.island)) fail('Invalid island');
      if (w.markers.length >= 60) fail('This world already has 60 shared markers');
      const m = { id: 'sm' + (w.seq++), island: d.island, pos: [Math.round(x), 0, Math.round(z)], type: TYPES.includes(d.type) ? d.type : 'custom', label: clampStr(d.label, 24) || 'Marker', note: clampStr(d.note, 120), by: conn.pid, byName: P(conn.pid).name, at: now() };
      w.markers.push(m); persist();
      roomBroadcast(r, 'wop', { op: 'marker_add', m, by: conn.pid });
      return { ok: true, m };
    }
    const i = w.markers.findIndex((m) => m.id === d.id);
    if (i < 0) fail('Marker not found');
    if (w.markers[i].by !== conn.pid && worldRole(w, conn.pid) !== 'owner') fail('Only the player who placed it or the world owner can change this marker');
    if (d.op === 'del') { w.markers.splice(i, 1); persist(); roomBroadcast(r, 'wop', { op: 'marker_del', id: d.id, by: conn.pid }); return { ok: true }; }
    if (d.op === 'edit') {
      const m = w.markers[i];
      if (d.label !== undefined) m.label = clampStr(d.label, 24) || m.label;
      if (d.note !== undefined) m.note = clampStr(d.note, 120);
      if (TYPES.includes(d.type)) m.type = d.type;
      persist(); roomBroadcast(r, 'wop', { op: 'marker_edit', m, by: conn.pid });
      return { ok: true, m };
    }
    fail('Unknown marker operation');
  },
  world_access(conn, d) {
    const { w, r } = H._world(conn, false);
    if (worldRole(w, conn.pid) !== 'owner' || w.ownerType !== 'player') fail('Only the world owner can change access');
    if (d.access && ['private', 'friends', 'public'].includes(d.access)) w.access = d.access;
    if (d.player) {
      if (!P(d.player)) fail('Player not found');
      if (['build', 'visit'].includes(d.level)) w.allowed[d.player] = d.level; else delete w.allowed[d.player];
      push(d.player, 'notice', { text: d.level === 'build' ? `🔨 ${P(conn.pid).name} gave you building permission` : `Your permissions in ${w.name} changed` });
    }
    persist();
    for (const p of r.players) push(p.id, 'world_perm', { allowed: w.allowed, access: w.access, myRole: worldRole(w, p.id), canBuild: canBuild(w, p.id), canStorage: canUseStorage(w, p.id) });
    return { ok: true };
  },
  /* ---- Part 5: vehicles in shared worlds (owner/builders only); Part 22: validated condition, ownership, garages ---- */
  _vehId(id) { const t = GD.vehTypeOf(id); if (!t || String(id).length > 40) fail('Unknown vehicle'); return t; },
  _vehStart(type, id, w) { const s0 = GD.VEHICLE_START[type], T = GD.VEHICLE_TYPES[type]; return { type, island: w.island, body: s0.body, engine: s0.engine, battery: s0.battery, wheels: s0.wheels, fuel: s0.fuel, locked: s0.locked, owner: null, pos: null, yaw: 0, skin: null, wheelHp: T.wheels.map((_, i) => (i < s0.wheels ? 62 + ((i * 7) % 20) : 100)), paint: null, decor: [], garage: null, ownerOnly: false, crafted: false }; },
  _vehState(type, st) {
    const T = GD.VEHICLE_TYPES[type];
    const num = (v, lo, hi, def) => (isNum(v) ? Math.max(lo, Math.min(hi, v)) : def);
    const pos = Array.isArray(st.pos) && st.pos.length === 3 && st.pos.every(isNum) && Math.abs(st.pos[0]) < 400 && Math.abs(st.pos[2]) < 400 ? st.pos : null;
    const kind = GD.vehDecorKind(T);
    return { type, island: clampStr(st.island, 12), body: num(st.body, 0, 100, 0), engine: num(st.engine, 0, 100, 0), battery: st.battery === null ? null : num(st.battery, 0, 100, null),
      wheels: Math.floor(num(st.wheels, 0, T.wheels.length, 0)), fuel: num(st.fuel, 0, T.fuelCap, 0), locked: !!st.locked, owner: clampStr(st.owner || '', 12) || null, pos, yaw: num(st.yaw, -1e4, 1e4, 0),
      skin: typeof st.skin === 'string' && GD.COSMETIC_BY_ID[st.skin] && /^veh_/.test(GD.COSMETIC_BY_ID[st.skin].slot) ? st.skin : null,
      wheelHp: T.wheels.map((_, i) => num(Array.isArray(st.wheelHp) ? st.wheelHp[i] : 100, 0, 100, 100)),
      paint: typeof st.paint === 'string' && GD.VEH_PAINT_BY_ID[st.paint] ? st.paint : null,
      decor: Array.isArray(st.decor) ? [...new Set(st.decor.filter((x) => typeof x === 'string' && GD.VEH_DECOR_BY_ID[x] && GD.VEH_DECOR_BY_ID[x].kinds.includes(kind)))].slice(0, 8) : [],
      garage: typeof st.garage === 'string' && st.garage.length <= 24 ? st.garage : null, ownerOnly: !!st.ownerOnly };
  },
  /* Part 22: a change from a client is checked against the server's copy: nobody takes over someone else's vehicle, and
     condition can only go up by one repair step at a time (items are spent on the client, so the step is the most one item buys) */
  _vehMerge(w, r, id, raw, pid, mode) {
    const type = H._vehId(id), T = GD.VEHICLE_TYPES[type];
    w.vehicles = w.vehicles || {};
    const prev = w.vehicles[id] || H._vehStart(type, id, w);
    if (id.split('_').length > 2 && !w.vehicles[id]) fail('Unknown vehicle');
    const st = H._vehState(type, raw || {});
    const mine = prev.owner === pid;
    // ownership: only the owner may change or give it up; an unowned vehicle can only become yours
    if (prev.owner && !mine) { if (prev.ownerOnly) fail('Locked by its owner'); st.owner = prev.owner; st.ownerOnly = prev.ownerOnly; }
    else if (!prev.owner) { const ok = st.body >= 50 && (T.power !== 'fuel' || (st.engine > 0 && st.battery !== null && st.battery >= 10)) && (T.kind === 'boat' || st.wheels >= T.wheels.length); st.owner = st.owner === pid && ok ? pid : null; st.ownerOnly = st.owner ? st.ownerOnly : false; }
    else if (st.owner !== pid) { st.owner = null; st.ownerOnly = false; }
    if (st.garage !== (prev.garage || null) && !mine && !(st.garage && st.owner === pid)) fail('Only the owner can store or take out this vehicle');
    if (prev.garage && st.garage === prev.garage && mode === 'drive') fail('It is stored in the garage');
    if (st.garage && st.garage !== prev.garage) {
      const g = (w.structures || []).find((o) => o.id === st.garage && o.type === 'garage');
      if (!g) fail('Garage not found');
      const used = Object.entries(w.vehicles).filter(([k, x]) => k !== id && x.garage === g.id).length;
      if (used >= PIECES.get('garage').garage) fail('This garage is full');
      const pp = st.pos || prev.pos;
      if (pp && Math.hypot(pp[0] - g.pos[0], pp[2] - g.pos[2]) > 14) fail('Park it at the garage first');
    }
    // condition: decreases are always fine (wear, crashes); increases only by one repair step per change
    const up = (k, step) => { if (isNum(prev[k]) && isNum(st[k]) && st[k] > prev[k] + step + 0.01) st[k] = prev[k] + step; };
    up('body', GD.VEH_RULES.repairStep.body);
    if (!(prev.engine <= 0)) up('engine', GD.VEH_RULES.repairStep.service);
    if (st.wheels > (prev.wheels || 0) + 1) st.wheels = (prev.wheels || 0) + 1;
    if (mode === 'drive') { up('fuel', 0); st.wheelHp = st.wheelHp.map((x, i) => Math.min(x, prev.wheelHp ? prev.wheelHp[i] ?? 100 : 100)); }
    else {
      let raised = 0;
      st.wheelHp = st.wheelHp.map((x, i) => { const b = prev.wheelHp ? prev.wheelHp[i] ?? 100 : 100; if (x > b + 0.01) { if (raised++ >= Math.max(1, st.wheels - (prev.wheels || 0))) return b; } return x; });
    }
    if (prev.locked && !st.locked && mode === 'drive') st.locked = true;
    st.crafted = !!prev.crafted;
    if (!st.pos) { st.pos = prev.pos; st.yaw = prev.yaw; }
    return st;
  },
  _vehStorageOk(w, id, pid) {
    const v = (w.vehicles || {})[id];
    if (!v) return;
    if (v.garage) fail('It is stored in the garage');
    if (v.ownerOnly && v.owner && v.owner !== pid) fail('Locked by its owner');
  },
  vehicle_sync(conn, d) {
    const { w, r } = H._world(conn, true);
    const s = sessions.get(conn.pid);
    if (!allow(s, 'veh', 20, 10000)) fail('Too many vehicle changes');
    const drv = (r.drivers || {})[d.id];
    if (drv && drv !== conn.pid && online(drv)) fail('Someone else is driving this vehicle');
    const st = H._vehMerge(w, r, String(d.id || ''), d.st, conn.pid, 'work');
    w.vehicles[d.id] = st;
    persist();
    roomBroadcast(r, 'wop', { op: 'vehicle', id: d.id, st, by: conn.pid });
    return { ok: true, st };
  },
  vehicle_enter(conn, d) {
    const { w, r } = H._world(conn, true);
    H._vehId(d.id);
    const cur0 = (w.vehicles || {})[d.id];
    if (cur0 && cur0.garage) fail('It is stored in the garage');
    if (cur0 && cur0.ownerOnly && cur0.owner && cur0.owner !== conn.pid) fail('Locked by its owner');
    r.drivers = r.drivers || {};
    const cur = r.drivers[d.id];
    if (cur && cur !== conn.pid && online(cur) && r.players.some((p) => p.id === cur)) fail(`${P(cur).name} is driving this vehicle`);
    for (const k in r.drivers) if (r.drivers[k] === conn.pid) delete r.drivers[k];
    // a driver is not also a passenger
    if (r.riders) for (const k in r.riders) for (const seat in r.riders[k]) if (r.riders[k][seat] === conn.pid) { delete r.riders[k][seat]; roomBroadcast(r, 'wop', { op: 'riders', id: k, seats: r.riders[k] }); }
    r.drivers[d.id] = conn.pid;
    roomBroadcast(r, 'wop', { op: 'driver', id: d.id, pid: conn.pid });
    return { ok: true };
  },
  vehicle_exit(conn, d) {
    const { w, r } = H._world(conn, false);
    H._vehId(d.id);
    r.drivers = r.drivers || {};
    if (r.drivers[d.id] !== conn.pid) fail('You are not driving this vehicle');
    delete r.drivers[d.id];
    const st = H._vehMerge(w, r, String(d.id), d.st, conn.pid, 'drive');
    w.vehicles[d.id] = st;
    persist();
    roomBroadcast(r, 'wop', { op: 'vexit', id: d.id, st, pid: conn.pid });
    return { ok: true };
  },
  /* shared discoveries: team mates in the same world get the place marked (no reward) */
  discover(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r || r.status !== 'in_game') return { ok: true };
    if (allow(s, 'discover', 30, 60000)) xmDiscover(conn.pid, r, clampStr(d.loc, 40)); // Parts 25/26
    const t = s.team && teams.get(s.team);
    if (!t) return { ok: true, shared: 0 };
    let n = 0;
    for (const m of t.members) if (m !== conn.pid && r.players.some((p) => p.id === m)) { push(m, 'shared_discovery', { from: P(conn.pid).name, loc: clampStr(d.loc, 24), name: clampStr(d.name, 40) }); n++; }
    return { ok: true, shared: n };
  },
  /* ---- Part 6: wildlife (the room host simulates; the server checks and relays) ---- */
  _host(conn) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r || r.status !== 'in_game') fail('You are not in a shared world');
    return { r, isHost: r.host === conn.pid };
  },
  wl(conn, d) {
    const { r, isHost } = H._host(conn);
    if (!isHost || !Array.isArray(d.l) || d.l.length > 80) return null;
    roomBroadcast(r, 'wl', { l: d.l }, conn.pid);
    return null;
  },
  wl_hit(conn, d) { // a guest hit a creature: forward to the host who owns the simulation
    const { r, isHost } = H._host(conn);
    const s = sessions.get(conn.pid);
    if (!allow(s, 'wlhit', 6, 3000)) fail('Too fast');
    let dmg = Math.max(0, Math.min(30, Number(d.dmg) || 0)), heavy = false;
    if (d.move) { const A = cbAttack(s, clampStr(d.move, 8), now()); dmg = Math.min(60, A.dmg); heavy = A.heavy; } // Part 21: the server works out the damage of the move
    if (!isHost) push(r.host, 'wl_hit', { id: clampStr(d.id, 30), dmg, fire: !!d.fire, from: conn.pid, heavy });
    return { ok: true };
  },
  wl_dmg(conn, d) { // the host's predator hurt a guest
    const { r, isHost } = H._host(conn);
    if (!isHost) fail('Only the host simulates wildlife');
    if (!r.players.some((p) => p.id === d.pid)) fail('Player not in room');
    push(d.pid, 'wl_hurt', { dmg: Math.max(0, Math.min(40, Number(d.dmg) || 0)), src: clampStr(d.src, 30), from: Array.isArray(d.from) && d.from.length === 3 && d.from.every(isNum) ? d.from : undefined });
    return { ok: true };
  },
  wl_kill(conn, d) { // the host tells the guest who landed the final blow to collect the loot
    const { r, isHost } = H._host(conn);
    if (!isHost) fail('Only the host simulates wildlife');
    if (!r.players.some((p) => p.id === d.pid)) fail('Player not in room');
    push(d.pid, 'wl_loot', { sp: clampStr(d.sp, 20), pos: Array.isArray(d.pos) ? d.pos.slice(0, 3).map(Number) : [0, 0, 0] });
    return { ok: true };
  },
  /* ---- Part 6: world event rewards: once per player (or once per world for shared loot) ---- */
  event_claim(conn, d) {
    const { r } = H._host(conn);
    const ev = r.event;
    if (!ev || ev.id !== d.id) fail('This event has ended');
    ev.claims = ev.claims || [];
    if (ev.claims.includes(conn.pid)) fail('You already claimed this reward');
    if (ev.shared && ev.claims.length) fail(`Already taken by ${P(ev.claims[0]).name}`);
    ev.claims.push(conn.pid);
    if (ev.shared) roomBroadcast(r, 'event_claimed', { id: ev.id, shared: true, name: P(conn.pid).name }, conn.pid);
    return { ok: true };
  },
  /* ---- player-to-player trade (gift with acceptance) ---- */
  trade_offer(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r || !r.players.some((p) => p.id === d.to)) fail('That player is not in your room');
    if (P(d.to).blocked.includes(conn.pid)) fail('Cannot trade with this player');
    const items = H._validItems(d.items);
    if (!Object.keys(items).length) fail('Choose items to offer');
    const id = rid('X', 8);
    trades.set(id, { id, from: conn.pid, to: d.to, items, at: now() });
    push(d.to, 'trade_offer', { id, from: conn.pid, name: P(conn.pid).name, items });
    return { id };
  },
  trade_respond(conn, d) {
    const t = trades.get(d.id);
    if (!t || t.to !== conn.pid) fail('Offer expired');
    trades.delete(d.id);
    push(t.from, 'trade_result', { id: t.id, accepted: !!d.accept, items: t.items, name: P(conn.pid).name });
    return { accepted: !!d.accept, items: t.items, from: P(t.from).name };
  },
  ping() { return { t: now() }; },
};

/* ---------- connection handling ---------- */
function onConnection(conn) {
  conn.onmessage = (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return conn.close(1003); }
    if (!m || typeof m.t !== 'string' || m.t[0] === '_' || !H[m.t]) return conn.send({ t: 'res', id: m && m.id, ok: false, err: 'Unknown request' });
    if (m.t !== 'hello' && !conn.pid) return conn.send({ t: 'res', id: m.id, ok: false, err: 'Not signed in' });
    const s = conn.pid && sessions.get(conn.pid);
    if (s) { s.last = now(); if (m.t !== 'state' && m.t !== 'wl' && m.t !== 'df' && !allow(s, 'req', 60, 10000)) return conn.send({ t: 'res', id: m.id, ok: false, err: 'Too many requests' }); }
    try {
      const out = H[m.t](conn, m.d || {});
      if (m.id !== undefined) conn.send({ t: 'res', id: m.id, ok: true, d: out });
      const ak = ANALYTICS_KEYS[m.t];
      if (ak && (m.t !== 'trade_respond' || (m.d || {}).accept)) ADMIN.count(ak, 1, conn.pid);
    } catch (e) {
      if (!(e instanceof HttpError)) console.error('handler error', m.t, e);
      if (m.id !== undefined) conn.send({ t: 'res', id: m.id, ok: false, err: e instanceof HttpError ? e.message : 'Server error' });
    }
  };
  conn.onclose = () => {
    const id = conn.pid;
    if (!id) return;
    const s = sessions.get(id);
    if (!s || s.conn !== conn) return;
    const p = P(id);
    if (p) { p.lastSeen = now(); persist(); }
    presence(id);
    const r = s.room && rooms.get(s.room);
    if (r) { roomUpdate(r); roomBroadcast(r, 'player_left', { id, reason: 'disconnected', temporary: true }); }
    // keep room/team slot for a grace period so the player can reconnect
    s.graceTimer = setTimeout(() => {
      if (online(id)) return;
      leaveRoom(id, 'timed out');
      leaveTeam(id);
      sessions.delete(id);
    }, GRACE_MS);
  };
}

/* ---------- Part 10: admin system ---------- */
const ANALYTICS_KEYS = { hello: 'logins', chat: 'chat', clan_chat: 'chat', trade_respond: 'trades', room_start: 'worldsStarted', build_place: 'builds', farm_op: 'farmActions', vehicle_enter: 'vehicleRides',
  res_deplete: 'resourcesGathered', story_discover: 'storyDiscoveries', group_give: 'groupDonations', discover: 'locationsDiscovered', event_claim: 'eventClaims', clan_create: 'clansCreated', report: 'reports', storage_put: 'storageDeposits' };
function kickPlayer(pid, reason) {
  const s = sessions.get(pid);
  if (!s || !s.conn || !s.conn.open) return false;
  s.conn.send({ t: 'kicked', d: { reason } });
  s.conn.close(4003);
  return true;
}
function startRoomEvent(r, type, by, minutes) {
  const t = now(), E = GD.EVENT_TYPES[type];
  const secs = minutes ? minutes * 60 : Math.round(E.hours * 30);
  r.event = { id: rid('E', 6), type, seed: Math.floor(Math.random() * 1e9), until: t + secs * 1000, secs, shared: type === 'supply' || type === 'camp', claims: [], by: by || null, started: t };
  if (type === 'storm') { const kind = { snow: 'snowstorm', danger: 'ashfall' }[r.island] || 'storm'; roomForceWeather(r, kind, secs); }
  if (type === 'raid') { // Part 17: AI raiders only come for a base worth raiding; the server keeps the loot ledger
    const w = worldFor(r.worldId);
    if (!w || !aiRaidEligible(w)) { r.event = null; return null; }
    r.event.ledger = raidLedger(w);
  }
  if (type === 'disaster') { // Part 16: the same natural event for everyone (kind from the seed, island and season); weather after a 1-hour warning
    const kind = GD.Climate.disaster(r.island, worldCal(r).S.idx, r.event.seed), D = kind && GD.DISASTERS[kind];
    if (!D) { r.event = null; return null; }
    r.event.kind = kind;
    if (D.weather) r.event.pendingWeather = { type: D.weather, at: t + (D.warn ? HOUR_MS : 0), until: t + secs * 1000 };
    r.floodBoost = 0;
  }
  roomBroadcast(r, 'event', { id: r.event.id, type, seed: r.event.seed, secs });
  ADMIN.count('worldEvents', 1);
  return r.event;
}
function endRoomEvent(r, why) {
  const e = r.event;
  if (!e) return;
  roomBroadcast(r, 'event', { id: e.id, end: true, ok: !!(e.claims && e.claims.length) });
  ADMIN.eventHistory({ at: now(), world: r.worldId, island: r.island, type: e.type, started: e.started, by: e.by || 'scheduler', claims: (e.claims || []).length, ended: why });
  r.lastEvent = e.type; r.event = null;
  if (r.floodBoost) { r.floodBoost = 0; if (r.weather) roomBroadcast(r, 'weather', roomWeatherMsg(r)); }
  const f = GD.GAME_CFG.eventFrequency || 1;
  r.nextEvent = now() + ((90 + Math.random() * 90) * 1000) / f;
  persist();
}
const ADMIN = require('./admin')({ db, persist, GD, sessions, rooms, P, push, online, now, clampStr, crypto, fs, path, DATA_DIR, ROOT, VERSION, kick: kickPlayer, startRoomEvent, endRoomEvent, saveState: () => ({ ...saveInfo }), deleteMessage: (id, by) => SOC.deleteMessage(id, by) });
// Part 11: chat, conversations, notifications, privacy, teams & clan communication
const ACC = require('./cloud')({ db, P, persist, fail, allow, sessions, now, clampStr, crypto, fs, path, DATA_DIR, ADMIN }); // Parts 29–31: accounts + cloud saves
Object.assign(H, ACC.handlers);
const MATCH = require('./match')({ db, H, P, push, sessions, rooms, persist, fail, allow, rid, now, clampStr, GD, ensureWorld, worldSnapshot, roomView, roomBroadcast, roomUpdate, leaveRoom, online, txOnce, ADMIN, ISLAND_IDS, slotTake }); // Parts 29–31: matchmaking, AI participants, match loot
Object.assign(H, MATCH.handlers);
H._matchOf = (pid) => MATCH.matchOf(pid);
ADMIN.extra({ matches: MATCH.list, queues: MATCH.queues, max: Number(process.env.MAX_MATCHES || 10) });
const SOC = require('./social')({ db, H, P, push, sessions, teams, rooms, persist, fail, allow, rid, now, clampStr, filterText, online, ADMIN, GD, clanBroadcast, clanRole, clanUpdate, notifySocial, publicProfile, presence, teamUpdate, teamView });
Object.assign(H, SOC.handlers);

/* ---------- HTTP: static game files + health ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.md': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const httpServer = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end(JSON.stringify({ ok: true, players: sessions.size, rooms: rooms.size, version: VERSION })); }
  if (ADMIN.handle(req, res, url)) return;
  let file = path.normalize(path.join(ROOT, url === '/' ? 'index.html' : url));
  if (url === '/favicon.ico') file = path.join(ROOT, 'icons', 'icon.ico');
  if (!file.startsWith(ROOT) || file.startsWith(path.join(ROOT, 'server')) || file.startsWith(path.join(ROOT, 'tools')) || file.startsWith(path.join(ROOT, 'dist'))) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});
httpServer.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, '', ''].join('\r\n'));
  socket.setNoDelay(true);
  onConnection(new WSConn(socket));
});
// heartbeat: drop silent connections
setInterval(() => { for (const [, s] of sessions) if (s.conn && s.conn.open && now() - s.last > 45000) s.conn.close(4001); }, 15000);
// expire stale trade offers
setInterval(() => { for (const [id, t] of trades) if (now() - t.at > 120000) trades.delete(id); }, 30000);

/* ---------- Part 6: weather & world events for shared worlds (server authority) ---------- */
function pickWeighted(w) { const tot = Object.values(w).reduce((a, b) => a + b, 0); let x = Math.random() * tot; for (const k in w) { x -= w[k]; if (x <= 0) return k; } return Object.keys(w)[0]; }
/* farm growth on the server: real time since the last tick → game hours (30 s per hour), capped at 72 h.
   Rooms that are not running catch up when they start again. */
/* Part 8: worn equipment shown to other players — only real wearable items in their matching slot */
const GEAR_KIND = { head: 'head', body: 'body', hands: 'hands', legs: 'legs', feet: 'feet', acc1: 'accessory', acc2: 'accessory', back: 'back' };
/* Part 20: protection from the worn gear the server has validated (same item data and cap as the client) */
function gearArmor(g) { let a = 0; for (const k in g || {}) { const it = GD.ITEMS[g[k]]; if (it && it.stats && isNum(it.stats.armor)) a += it.stats.armor; } return Math.min(0.6, Math.max(0, a)); }
function validGear(g) {
  if (!g || typeof g !== 'object') return undefined;
  const out = {};
  for (const k in GEAR_KIND) { const id = g[k]; if (typeof id === 'string' && GD.ITEMS[id] && GD.ITEMS[id].slot === GEAR_KIND[k]) out[k] = id; }
  return out;
}
/* ---------- Part 16: world calendar and rule-based weather plan for shared worlds ----------
   30 s of real time = 1 game hour on the server (12-minute days). The season comes from the world's age, so
   everyone in a world has the same season; weather follows the shared climate rules (js/data/climatedata.js)
   and the plan is sent with the weather so every player sees the same forecast. */
const HOUR_MS = 30000, DAY_MS = 24 * HOUR_MS;
function worldCal(r) {
  const w = r && r.worldId && worldFor(r.worldId), t0 = (w && w.created) || (r && r.created) || now();
  const day = Math.floor((now() - t0) / DAY_MS) + 1, len = GD.GAME_CFG.seasonDays || 25;
  return { day, hours: day * 24 + ((now() - t0) % DAY_MS) / HOUR_MS, S: GD.Climate.season(day, len) };
}
function roomWeatherMsg(r, extra) {
  const c = worldCal(r), W = r.weather;
  return { type: W.type, secs: Math.max(5, Math.round((W.until - now()) / 1000)), queue: (r.wplan || []).slice(0, 30).map((s) => ({ type: s.type, secs: Math.round((s.end - s.start) * (HOUR_MS / 1000)) })),
    season: c.S.idx, sday: c.S.day, slen: c.S.len, dayMs: DAY_MS, flood: r.floodBoost || 0, ...(extra || {}) };
}
function roomWeatherNext(r) {
  const c = worldCal(r), island = r.island || 'desert';
  r.wst = r.wst || { rs: (Math.random() * 2147483647) | 0 };
  r.wplan = (r.wplan || []).filter((s) => s.end > c.hours);
  const cur = r.weather ? r.weather.type : 'clear';
  if (!r.wplan.length) r.wplan = GD.Climate.plan(r.wst, island, cur, c.hours, c.hours + 36, c.S.len, GD.GAME_CFG.weatherFrequency);
  const seg = r.wplan.shift(), secs = Math.max(10, Math.round((seg.end - Math.max(c.hours, seg.start)) * (HOUR_MS / 1000)));
  const last = r.wplan[r.wplan.length - 1] || seg;
  if (last.end < c.hours + 30) r.wplan.push(...GD.Climate.plan(r.wst, island, last.type, last.end, c.hours + 36, c.S.len, GD.GAME_CFG.weatherFrequency));
  r.weather = { type: seg.type, until: now() + secs * 1000, secs };
  roomBroadcast(r, 'weather', roomWeatherMsg(r));
}
/* world events override the plan; it is re-planned from the event's weather afterwards */
function roomForceWeather(r, type, secs) {
  r.weather = { type, until: now() + secs * 1000, secs, forced: true };
  r.wplan = [];
  roomBroadcast(r, 'weather', roomWeatherMsg(r, { event: true }));
}
function farmEnv(w, r) {
  const C = GD.CLIMATE[w.island] || GD.CLIMATE.desert, T = (r && r.weather && GD.WEATHER_TYPES[r.weather.type]) || GD.WEATHER_TYPES.clear;
  const hour = (now() / 30000) % 24, day = hour > 6 && hour < 19 ? 1 : 0; // server room clock
  // Part 16: the world's season, drying weather and the harvest-season event
  const S = worldCal(r || { worldId: w.id }).S, I = GD.ISLAND_CLIMATE[w.island] || {}, soft = (v) => (I.tropical ? 1 + (v - 1) * 0.5 : v);
  const D = r && r.event && r.event.kind && GD.DISASTERS[r.event.kind];
  const temp = C.night + (C.day - C.night) * day + (T.temp || 0) + GD.Climate.seasonTemp(w.island, S.idx) + (D && r.event.started2 ? D.temp || 0 : 0);
  const wt = r && r.weather && r.weather.type;
  return { rain: temp <= 0 ? 0 : T.rain || 0, temp, storm: !!(T.thunder || wt === 'snowstorm' || wt === 'sandstorm'), island: w.island, night: !day,
    season: S.id, seasonGrowth: soft(S.def.growth), dry: (1 + Math.max(0, (T.wind || 0) - 0.5) * 0.4 + (wt === 'sunny' || wt === 'heatwave' ? 0.25 : 0)) * soft(S.def.water), frost: temp <= 0, eventGrowth: D && D.growth && r.event.started2 ? D.growth : 1 };
}
function farmCatchUp(w, r) {
  const t = now(), env = farmEnv(w, r), events = [], changed = [];
  for (const st of w.structures) {
    if (!st.farm) continue;
    if (!st.farm.rt) { st.farm.rt = t; continue; }
    let h = Math.min(72, (t - st.farm.rt) / 30000);
    if (h < 0.05) continue;
    while (h > 0) { const step = Math.min(1, h); for (const e of GD.Farm.tick(st, step, env, w.structures)) events.push(e); h -= step; }
    st.farm.rt = t;
    changed.push({ id: st.id, farm: st.farm });
  }
  return { events, changed };
}
function roomWorldTick() {
  const t = now();
  for (const r of rooms.values()) {
    if (r.status !== 'in_game') continue;
    const fw = r.worldId && worldFor(r.worldId);
    if (fw) {
      const { events, changed } = farmCatchUp(fw, r);
      if (changed.length) { roomBroadcast(r, 'wop', { op: 'farm', list: changed, events }); persist(); }
    }
    const climate = GD.CLIMATE[r.island] || GD.CLIMATE.desert;
    void climate;
    // Part 16: a natural event's weather starts after its warning
    if (r.event && r.event.pendingWeather && t >= r.event.pendingWeather.at) {
      const pw = r.event.pendingWeather, D = GD.DISASTERS[r.event.kind] || {};
      r.event.pendingWeather = null; r.event.started2 = true; r.floodBoost = D.flood || 0;
      roomForceWeather(r, pw.type, Math.max(10, Math.round((pw.until - t) / 1000)));
    }
    if (GD.SERVER_CFG.sharedWeather && (!r.weather || t >= r.weather.until)) roomWeatherNext(r);
    if (r.raid) raidTick(r, t); // Part 17: player raids
    if (r.event && t >= r.event.until) endRoomEvent(r, 'finished');
    const ef = GD.GAME_CFG.eventFrequency;
    if (!r.event && GD.SERVER_CFG.sharedEvents && ef > 0 && t >= (r.nextEvent || (r.nextEvent = t + 60000 / ef))) {
      // expeditions (NPCs are per player) and night-only events (day/night is per player) are single-player only
      const types = Object.keys(GD.EVENT_TYPES).filter((k) => k !== 'expedition' && k !== 'mystery' && k !== r.lastEvent && !GD.EVENT_TYPES[k].disabled && GD.EVENT_TYPES[k].weight > 0);
      if (types.length) startRoomEvent(r, pickWeighted(Object.fromEntries(types.map((k) => [k, GD.EVENT_TYPES[k].weight]))), null);
      else r.nextEvent = t + 60000;
    }
  }
}
setInterval(roomWorldTick, 5000);
/* ======================= Part 17: base defense, guards and raids =======================
   The server is the authority for: structure damage (hpf), storage quantities, the loot
   ledger (what was taken, from where, and what went back), guard rosters, raid status,
   eligibility, results and one-time rewards. Clients only ask; every request is checked. */
const pieceMaxHp = (st) => { const p = PIECES.get(st.type); return p ? p.hp * GD.BUILD_LEVELS[Math.max(0, Math.min(2, (st.level || 1) - 1))].hpMul : 100; };
const stHpf = (st) => (st.hpf === undefined || st.hpf === null ? 1 : st.hpf);
function damageStruct(r, st, dmg) {
  const before = stHpf(st), f = Math.max(0, before - dmg / pieceMaxHp(st));
  st.hpf = Math.round(f * 1000) / 1000;
  roomBroadcast(r, 'wop', { op: 'hp', id: st.id, hpf: st.hpf });
  return before > 0 && st.hpf <= 0;
}
function storagesOf(w) { return w.structures.filter((st) => { const p = PIECES.get(st.type); return p && p.storage && Array.isArray(w.storages[st.id]); }); }
function lootableIn(w) { let n = 0; for (const st of storagesOf(w)) { const b = GD.Defense.budget(w.storages[st.id], st.lock); for (const k in b.can) n += b.can[k]; } return n; }
function aiRaidEligible(w) { return w.structures.length >= GD.DEFENSE.ai.minStructures && lootableIn(w) >= GD.DEFENSE.ai.minStored; }
/* a raid's ledger: what each storage may lose (snapshot at the start), what was taken and where it went */
function raidLedger(w) {
  const L = { budgets: {}, taken: {}, lost: {}, carry: {}, recovered: {}, breaches: 0, damaged: [], total: 0 };
  for (const st of storagesOf(w)) L.budgets[st.id] = GD.Defense.budget(w.storages[st.id], st.lock);
  return L;
}
const slotCount = (slots, id) => slots.reduce((a, s) => a + (s && s[0] === id ? s[1] : 0), 0);
function slotTake(slots, id, qty) { let left = qty; for (let i = slots.length - 1; i >= 0 && left > 0; i--) { const s = slots[i]; if (s && s[0] === id) { const t = Math.min(s[1], left); s[1] -= t; left -= t; if (s[1] <= 0) slots[i] = 0; } } return qty - left; }
function ledgerLeft(w, L, sid) { const b = L.budgets[sid], slots = w.storages[sid]; if (!b || !slots) return {}; const tk = L.taken[sid] || {}, out = {}; for (const id in b.can) { const q = Math.min(b.can[id] - (tk[id] || 0), slotCount(slots, id)); if (q > 0) out[id] = q; } return out; }
/* move items out of a storage within the budget — exact quantities, recorded in the ledger */
function ledgerTake(r, w, L, sid, want, max, who) {
  const left = ledgerLeft(w, L, sid), out = [];
  let room = Math.max(0, Math.floor(max));
  for (const id in left) {
    if (room <= 0) break;
    if (want && want !== id) continue;
    const got = slotTake(w.storages[sid], id, Math.min(left[id], room));
    if (!got) continue;
    room -= got; L.total += got;
    (L.taken[sid] = L.taken[sid] || {})[id] = ((L.taken[sid] || {})[id] || 0) + got;
    L.lost[id] = (L.lost[id] || 0) + got;
    if (who) (L.carry[who] = L.carry[who] || []).push({ sid, id, qty: got });
    out.push({ id, qty: got });
  }
  if (out.length) { roomBroadcast(r, 'wop', { op: 'storage', id: sid, slots: w.storages[sid] }); persist(); }
  return out;
}
function protectedOf(L) { const p = {}; for (const sid in L.budgets) for (const id in L.budgets[sid].kept) p[id] = (p[id] || 0) + L.budgets[sid].kept[id]; return p; }
function pushRaidLog(w, entry, attackerPid) {
  w.raidLog = w.raidLog || []; w.raidLog.unshift(entry); w.raidLog.length = Math.min(w.raidLog.length, 30);
  if (attackerPid && P(attackerPid)) { const a = P(attackerPid); a.raidLog = a.raidLog || []; a.raidLog.unshift(entry); a.raidLog.length = Math.min(a.raidLog.length, 30); }
}
/* ---------- player raids ---------- */
const isDefenderRole = (w, pid) => { const role = worldRole(w, pid); return role === 'owner' || role === 'builder' || (w.ownerType === 'clan' && !!(db.clans[w.owner] && clanRole(db.clans[w.owner], pid))); };
function raidView(R, pid) {
  return { id: R.id, status: R.status, worldId: R.worldId, roomId: R.roomId, island: R.island, attackers: R.attackers.filter((a) => !R.out.includes(a)), defenders: R.defenders, attackerName: R.attackerName, defenderName: R.defenderName,
    startAt: R.startAt, endAt: R.endAt, breached: R.breached, lost: R.ledger ? R.ledger.lost : {}, result: R.result || null, role: R.attackers.includes(pid) ? 'attacker' : 'defender', joined: R.joined.includes(pid), logId: R.logId || null };
}
function raidNotifyList(R, w) {
  const set = new Set([...R.attackers, ...R.defenders]);
  if (w.ownerType === 'player') set.add(w.owner); else { const c = db.clans[w.owner]; if (c) for (const m of c.members) set.add(m); }
  return [...set].filter((id) => online(id));
}
function raidPush(R, w) { for (const id of raidNotifyList(R, w)) push(id, 'raid', raidView(R, id)); }
function ownsRaidableWorld(pid) {
  const me = P(pid), c = me && me.clan && db.clans[me.clan];
  return Object.values(db.worlds).some((w) => w.raids && ((w.ownerType === 'player' && w.owner === pid) || (c && w.ownerType === 'clan' && w.owner === c.id)));
}
function raidTargetsFor(pid) {
  const me = P(pid), t = now(), out = [];
  let note = '';
  if ((me.profile.level || 1) < GD.DEFENSE.pvp.minLevel) note = `You need to reach level ${GD.DEFENSE.pvp.minLevel} to raid`;
  else if (!ownsRaidableWorld(pid)) note = 'Turn raids on in a world you own (or your clan base) first — only raidable players can raid';
  else if ((me.raidCooldownUntil || 0) > t) note = `Your raiders are resting: ${Math.ceil((me.raidCooldownUntil - t) / 60000)} min`;
  if (note) return { targets: [], note };
  for (const r of rooms.values()) {
    if (r.status !== 'in_game' || r.raid) continue;
    const w = worldFor(r.worldId);
    if (!w || !w.raids || (w.shieldUntil || 0) > t) continue;
    if (worldRole(w, pid)) continue; // your own, your clan's, friends' or worlds you can visit are not targets
    const ownerP = w.ownerType === 'player' ? P(w.owner) : null;
    if (ownerP && ownerP.friends.includes(pid)) continue;
    if (w.ownerType === 'clan' && me.clan === w.owner) continue;
    if (w.structures.length < 5) continue;
    const defenders = r.players.filter((p) => online(p.id) && isDefenderRole(w, p.id));
    if (!defenders.length) continue; // nobody there who could defend: protected
    out.push({ id: w.id, name: w.name, island: w.island, ownerName: ownerP ? ownerP.name : (db.clans[w.owner] || {}).name || '?', defenders: defenders.length });
  }
  return { targets: out, note: out.length ? '' : 'No raidable worlds with a defender online right now' };
}
function raidCtx(conn, needActive) {
  const s = sessions.get(conn.pid), r = s && s.room && rooms.get(s.room), R = r && r.raid;
  if (!R || R.status === 'ended') fail('There is no raid here');
  if (needActive && R.status !== 'active') fail(R.status === 'warning' ? 'The raid has not started yet' : 'The raid is over');
  return { s, r, R, w: worldFor(r.worldId) };
}
function finishRaid(r, why) {
  const R = r.raid, w = worldFor(r.worldId), t = now();
  if (!R || R.status === 'ended') return;
  R.status = 'ended';
  const L = R.ledger || raidLedger(w), lostN = Object.values(L.lost).reduce((a, b) => a + b, 0);
  R.result = R.breached && lostN > 0 ? 'success' : 'failed';
  const entry = { id: 'pv' + R.id, at: t, kind: 'pvp', attacker: R.attackerName, attackerId: R.attackers[0], defender: R.defenderName, island: w.island, worldId: w.id, result: R.result, why,
    lost: L.lost, protected: protectedOf(L), breaches: L.breaches, damaged: L.damaged.length, attackersDown: R.attackersDown, defendersDown: R.defendersDown, defenders: R.defenders.slice(), claims: [] };
  R.logId = entry.id;
  pushRaidLog(w, entry, R.attackers[0]);
  w.shieldUntil = t + GD.DEFENSE.pvp.shieldMins * 60000;
  for (const a of R.attackers) { const p = P(a); if (p) p.raidCooldownUntil = t + GD.DEFENSE.pvp.attackerCooldownMins * 60000; }
  raidPush(R, w);
  roomBroadcast(r, 'notice', { text: R.result === 'success' ? `⚔ ${R.attackerName} raided ${R.defenderName}` : `🛡 ${R.defenderName} held off ${R.attackerName}` });
  // raiders leave the world (they keep what they took; ownership, levels and progress never change)
  for (const a of R.attackers) if (r.players.some((p) => p.id === a)) { push(a, 'raid_out', { result: R.result }); leaveRoom(a, 'raid'); }
  r.raid = null;
  persist();
}
function raidTick(r, t) {
  const R = r.raid;
  if (!R || R.status === 'ended') return;
  if (R.status === 'warning' && t >= R.startAt) {
    if (!R.joined.length) return finishRaid(r, 'no_show');
    R.status = 'active'; R.ledger = raidLedger(worldFor(r.worldId));
    raidPush(R, worldFor(r.worldId));
  } else if (R.status === 'active') {
    const live = R.attackers.filter((a) => !R.out.includes(a) && r.players.some((p) => p.id === a));
    if (t >= R.endAt) finishRaid(r, 'time');
    else if (!live.length) finishRaid(r, 'attackers_gone');
  }
}
Object.assign(H, {
  /* guards (roster on the server; the room host simulates them) */
  guard_recruit(conn, d) {
    const { w, r } = H._world(conn, true);
    const st = w.structures.find((o) => o.id === d.post);
    if (!st || st.type !== 'guard_post') fail('Choose a guard post');
    if (stHpf(st) <= 0) fail('The guard post is broken — repair it first');
    w.guards = w.guards || [];
    if (w.guards.filter((g) => g.post === st.id).length >= GD.Defense.guardCap(st.level)) fail('This guard post is full — upgrade it for more guards');
    if (w.guards.length >= 30) fail('This world has the maximum number of guards');
    const look = GD.DEFENSE.guardLooks.find((l) => Array.isArray(d.look) && l[0] === d.look[0] && l[1] === d.look[1]) || GD.DEFENSE.guardLooks[0];
    const g = { id: 'G' + w.seq++, name: clampStr(d.name, 16) || 'Guard', look, col: GD.DEFENSE.guardColors.includes(d.col) ? d.col : GD.DEFENSE.guardColors[0], post: st.id, mode: 'post', hp: GD.DEFENSE.guard.hp, status: 'ok', owner: conn.pid, since: now() };
    w.guards.push(g);
    persist();
    roomBroadcast(r, 'wop', { op: 'guards', guards: w.guards, by: conn.pid });
    return g;
  },
  guard_update(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room);
    if (!r || r.status !== 'in_game') fail('You are not in a shared world');
    const w = worldFor(r.worldId), g = (w.guards || []).find((x) => x.id === d.id);
    if (!g) fail('Guard not found');
    const host = r.host === conn.pid;
    if (!canBuild(w, conn.pid) && !host) fail('You cannot manage guards here');
    if (d.op === 'dismiss') { if (!canBuild(w, conn.pid)) fail('You cannot dismiss guards here'); w.guards = w.guards.filter((x) => x !== g); }
    else {
      if (['post', 'follow'].includes(d.mode)) g.mode = d.mode;
      if (typeof d.post === 'string' && w.structures.some((o) => o.id === d.post && o.type === 'guard_post')) g.post = d.post;
      if (typeof d.name === 'string' && clampStr(d.name, 16)) g.name = clampStr(d.name, 16);
      if (isNum(d.hp)) g.hp = Math.max(0, Math.min(GD.DEFENSE.guard.hp, d.hp));
      if (['ok', 'down'].includes(d.status)) g.status = d.status;
    }
    persist();
    roomBroadcast(r, 'wop', { op: 'guards', guards: w.guards, by: conn.pid }, conn.pid);
    return { ok: true };
  },
  /* the host shares guard / raider positions (relay only, like wildlife) */
  df(conn, d) {
    const s = sessions.get(conn.pid), r = s && s.room && rooms.get(s.room);
    if (!r || r.host !== conn.pid || !Array.isArray(d.l) || d.l.length > 60) return null;
    roomBroadcast(r, 'df', { l: d.l }, conn.pid);
    return null;
  },
  /* storage protection lock (the client spends the kit after this confirms) */
  storage_lock(conn, d) {
    const { w, r } = H._world(conn, true);
    const st = w.structures.find((o) => o.id === d.id), p = st && PIECES.get(st.type);
    if (!st || !p || !p.storage) fail('Storage not found');
    if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
    if ((st.lock || 0) >= GD.DEFENSE.lockMax) fail('This container already has the strongest lock');
    st.lock = (st.lock || 0) + 1;
    persist();
    roomBroadcast(r, 'wop', { op: 'update', id: st.id, s: st, kind: 'lock', by: conn.pid }, conn.pid);
    return { id: st.id, lock: st.lock };
  },
  /* ---- AI raids in shared worlds: the host simulates the raiders, the server keeps damage and loot ---- */
  _aiRaid(conn) {
    const s = sessions.get(conn.pid), r = s && s.room && rooms.get(s.room);
    if (!r || r.host !== conn.pid) fail('Only the host runs AI raids');
    if (!r.event || r.event.type !== 'raid' || !r.event.ledger) fail('No raid in progress');
    return { r, w: worldFor(r.worldId), L: r.event.ledger };
  },
  df_raid_info(conn) { const { w, L } = H._aiRaid(conn); const left = {}; for (const sid in L.budgets) left[sid] = Object.values(ledgerLeft(w, L, sid)).reduce((a, b) => a + b, 0); return { left }; },
  df_hit(conn, d) {
    const { r, w, L } = H._aiRaid(conn);
    const st = w.structures.find((o) => o.id === d.id), p = st && PIECES.get(st.type);
    if (!st || !p || !p.defense) fail('Not a defensive piece');
    if (stHpf(st) <= 0) return { hpf: 0 };
    if (!L.damaged.includes(st.id)) L.damaged.push(st.id);
    if (damageStruct(r, st, Math.max(1, Math.min(60, Number(d.dmg) || 0)))) L.breaches++;
    persist();
    return { hpf: st.hpf };
  },
  df_loot(conn, d) {
    const { r, w, L } = H._aiRaid(conn);
    if (!L.budgets[d.sid]) fail('Storage not found');
    const taken = ledgerTake(r, w, L, d.sid, null, Math.min(20, Number(d.room) || 0), 'ai:' + clampStr(d.rid, 8));
    return { taken, left: Object.values(ledgerLeft(w, L, d.sid)).reduce((a, b) => a + b, 0) };
  },
  /* a beaten raider's loot goes back into the storage it came from (only what the ledger says it carries) */
  df_return(conn, d) {
    const { r, w, L } = H._aiRaid(conn);
    const key = 'ai:' + clampStr(d.rid, 8), list = L.carry[key] || [], back = {};
    for (const c of list) {
      const slots = w.storages[c.sid];
      if (slots && H._storageAdd(slots, { [c.id]: c.qty })) { back[c.id] = (back[c.id] || 0) + c.qty; L.lost[c.id] -= c.qty; if (L.lost[c.id] <= 0) delete L.lost[c.id]; L.recovered[c.id] = (L.recovered[c.id] || 0) + c.qty; roomBroadcast(r, 'wop', { op: 'storage', id: c.sid, slots }); }
    }
    delete L.carry[key];
    persist();
    return { back };
  },
  df_raider_hit(conn, d) {
    const s = sessions.get(conn.pid), r = s && s.room && rooms.get(s.room);
    if (!r || !r.event || r.event.type !== 'raid') fail('No raid in progress');
    if (!allow(s, 'df_hit', 4, 1000)) fail('Too fast');
    let dmg = Math.max(1, Math.min(40, Number(d.dmg) || 0)), heavy = false;
    if (d.move) { const A = cbAttack(s, clampStr(d.move, 8), now()); dmg = Math.min(60, A.dmg); heavy = A.heavy; } // Part 21
    push(r.host, 'df_raider_hit', { id: clampStr(d.id, 8), dmg, from: conn.pid, heavy });
    return { ok: true };
  },
  df_raid_end(conn, d) {
    const { r, w, L } = H._aiRaid(conn), rep = d.report || {}, cnt = (v) => Math.max(0, Math.min(99, Math.floor(Number(v) || 0)));
    const lostN = Object.values(L.lost).reduce((a, b) => a + b, 0);
    const entry = { id: 'ai' + r.event.id, at: now(), kind: 'ai', attacker: clampStr(rep.attacker, 40) || 'Raider band', defender: w.name, island: w.island, worldId: w.id,
      result: lostN > 0 ? 'raided' : ['defended', 'repelled'].includes(rep.result) ? rep.result : 'repelled', lost: L.lost, protected: protectedOf(L), recovered: L.recovered,
      breaches: L.breaches, damaged: L.damaged.length, attackersDown: cnt(rep.attackersDown), attackersEscaped: cnt(rep.attackersEscaped), guardsDown: cnt(rep.guardsDown), warning: Number(rep.warning) || 0, claims: [] };
    pushRaidLog(w, entry);
    roomBroadcast(r, 'raid_log', { entry });
    endRoomEvent(r, 'raid_over');
    return { entry };
  },
  /* ---- player raids ---- */
  raid_settings(conn, d) {
    const { w, r } = H._world(conn, false);
    if (worldRole(w, conn.pid) !== 'owner') fail(w.ownerType === 'clan' ? 'Only the clan leader can change raid settings' : 'Only the world owner can change raid settings');
    if (r.raid) fail('Not during a raid');
    w.raids = !!d.enabled;
    persist();
    roomBroadcast(r, 'wop', { op: 'raid_cfg', raids: w.raids });
    return { raids: w.raids };
  },
  raid_status(conn, d) {
    const s = sessions.get(conn.pid), r = s && s.room && rooms.get(s.room), w = r && worldFor(r.worldId), me = P(conn.pid);
    const log = [...(w && worldRole(w, conn.pid) ? w.raidLog || [] : []), ...(me.raidLog || [])].filter((e, i, a) => a.findIndex((x) => x.id === e.id) === i).slice(0, 40);
    const out = { log, shieldUntil: w ? w.shieldUntil || 0 : 0, raids: w ? !!w.raids : false, active: r && r.raid ? raidView(r.raid, conn.pid) : s.raidRoom && rooms.get(s.raidRoom) && rooms.get(s.raidRoom).raid ? raidView(rooms.get(s.raidRoom).raid, conn.pid) : null };
    if (d && d.targets) { const T = raidTargetsFor(conn.pid); out.targets = T.targets; out.targetsNote = T.note; }
    return out;
  },
  raid_declare(conn, d) {
    const s = sessions.get(conn.pid), t = now();
    if (!allow(s, 'raid_declare', 3, 60000)) fail('Too many raid declarations — wait a minute');
    const T = raidTargetsFor(conn.pid), tg = T.targets.find((x) => x.id === d.worldId);
    if (!tg) fail(T.note || 'That world cannot be raided right now');
    const r = [...rooms.values()].find((x) => x.status === 'in_game' && x.worldId === d.worldId && !x.raid);
    if (!r) fail('That world is no longer open');
    const w = worldFor(r.worldId);
    const R = r.raid = { id: rid('RD', 6), worldId: w.id, roomId: r.id, island: w.island, attackers: [conn.pid], out: [], joined: [], attackerName: P(conn.pid).name,
      defenders: r.players.filter((p) => online(p.id) && isDefenderRole(w, p.id)).map((p) => p.id), defenderName: w.ownerType === 'player' ? P(w.owner).name : `Clan ${(db.clans[w.owner] || {}).name || '?'}`,
      status: 'warning', declaredAt: t, startAt: t + GD.DEFENSE.pvp.warnSecs * 1000, endAt: t + (GD.DEFENSE.pvp.warnSecs + GD.DEFENSE.pvp.activeSecs) * 1000, breached: false, ledger: null, attackersDown: 0, defendersDown: 0 };
    s.raidRoom = r.id;
    raidPush(R, w);
    for (const id of raidNotifyList(R, w)) if (!R.attackers.includes(id)) push(id, 'notice', { text: `⚔ RAID WARNING: ${R.attackerName} declared a raid on ${w.name}! It starts in ${GD.DEFENSE.pvp.warnSecs} s — defend your base.` });
    persist();
    return raidView(R, conn.pid);
  },
  raid_join(conn) {
    const s = sessions.get(conn.pid), r = s.raidRoom && rooms.get(s.raidRoom), R = r && r.raid;
    if (!R || R.status === 'ended' || !R.attackers.includes(conn.pid)) fail('You have no raid to join');
    if (R.out.includes(conn.pid)) fail('You are out of this raid');
    if (s.room && s.room !== r.id) leaveRoom(conn.pid);
    if (!r.players.some((p) => p.id === conn.pid)) r.players.push({ id: conn.pid, ready: true, raider: true });
    s.room = r.id;
    if (!R.joined.includes(conn.pid)) R.joined.push(conn.pid);
    roomBroadcast(r, 'notice', { text: `⚔ ${P(conn.pid).name} has landed as a raider!` }, conn.pid);
    roomUpdate(r);
    raidPush(R, worldFor(r.worldId));
    const w = worldFor(r.worldId);
    setTimeout(() => { if (r.weather) push(conn.pid, 'weather', roomWeatherMsg(r)); }, 3000);
    return { room: roomView(r), world: { ...worldSnapshot(w, conn.pid), myRole: 'raider', canBuild: false, canStorage: false }, raid: raidView(R, conn.pid) };
  },
  raid_hit(conn, d) {
    const { s, r, R, w } = raidCtx(conn, true);
    if (!R.attackers.includes(conn.pid) || R.out.includes(conn.pid)) fail('Only raiders can break defenses');
    if (!allow(s, 'raid_hit', 3, 1000)) fail('Too fast');
    const st = w.structures.find((o) => o.id === d.id), p = st && PIECES.get(st.type);
    if (!st || !p || !p.defense) fail('Only walls, gates, doors and defenses can be broken');
    if (!s.pos || Math.hypot(s.pos[0] - st.pos[0], s.pos[2] - st.pos[2]) > GD.DEFENSE.pvp.reach + 1.5) fail('Too far away');
    if (stHpf(st) <= 0) return { hpf: 0 };
    if (!R.ledger.damaged.includes(st.id)) R.ledger.damaged.push(st.id);
    if (damageStruct(r, st, Math.max(1, Math.min(GD.DEFENSE.pvp.maxHitDmg, Number(d.dmg) || 0)))) { R.ledger.breaches++; if (!R.breached) { R.breached = true; raidPush(R, w); roomBroadcast(r, 'notice', { text: `💥 The defenses of ${w.name} have been breached!` }); } }
    persist();
    return { hpf: st.hpf };
  },
  raid_hit_player(conn, d) {
    const { s, r, R } = raidCtx(conn, true);
    if (!allow(s, 'raid_pvp', 2, 1000)) fail('Too fast');
    const att = R.attackers.includes(conn.pid), foes = att ? R.defenders.concat(r.players.filter((p) => !R.attackers.includes(p.id)).map((p) => p.id)) : R.attackers;
    if (!foes.includes(d.pid) || R.out.includes(d.pid) || (att && R.out.includes(conn.pid))) fail('You can only fight the other side of the raid');
    const ts = sessions.get(d.pid);
    if (!ts || ts.room !== r.id || !s.pos || !ts.pos || Math.hypot(s.pos[0] - ts.pos[0], s.pos[2] - ts.pos[2]) > GD.DEFENSE.pvp.hitReach + 1.5) fail('Too far away');
    if (d.move) { // Part 21: the server decides the hit (move, weapon, stamina, cooldown, block, dodge)
      const A = cbAttack(s, clampStr(d.move, 8), now()); cbReach(s, ts, A.reach);
      const D = cbDefend(ts, s.pos, Math.min(GD.DEFENSE.pvp.maxHitDmg, A.dmg), now());
      if (D.dmg > 0) push(d.pid, 'raid_hurt', { dmg: D.dmg, src: P(conn.pid).name, arm: gearArmor(ts.gear), srv: 1, from: s.pos, blocked: !!D.blocked, broke: !!D.broke, heavy: A.heavy });
      else push(d.pid, 'cb_evade', { src: P(conn.pid).name });
      return { ok: true, dmg: D.dmg, blocked: !!D.blocked, dodged: !!D.dodged, broke: !!D.broke };
    }
    push(d.pid, 'raid_hurt', { dmg: Math.max(1, Math.min(GD.DEFENSE.pvp.maxHitDmg, Number(d.dmg) || 0)), src: P(conn.pid).name, arm: gearArmor(ts.gear) });
    return { ok: true };
  },
  raid_guard_hit(conn, d) {
    const { r, R, w } = raidCtx(conn, true);
    if (r.host !== conn.pid) fail('Only the host runs guards');
    const g = (w.guards || []).find((x) => x.id === d.guard);
    if (!g || g.status !== 'ok' || !R.attackers.includes(d.pid) || R.out.includes(d.pid)) fail('Invalid target');
    push(d.pid, 'raid_hurt', { dmg: Math.max(1, Math.min(GD.DEFENSE.guard.dmg * 1.2, Number(d.dmg) || 0)), src: `Guard ${g.name}` });
    return { ok: true };
  },
  raid_down(conn) {
    const { r, R, w } = raidCtx(conn, false);
    if (R.attackers.includes(conn.pid)) { if (!R.out.includes(conn.pid)) { R.out.push(conn.pid); R.attackersDown++; } push(conn.pid, 'raid_out', { result: 'down' }); leaveRoom(conn.pid, 'raid'); raidPush(R, w); if (R.attackers.every((a) => R.out.includes(a))) finishRaid(r, 'attackers_down'); }
    else R.defendersDown++;
    return { ok: true };
  },
  raid_loot_get(conn, d) {
    const { s, R, w } = raidCtx(conn, true);
    if (!R.attackers.includes(conn.pid) || R.out.includes(conn.pid)) fail('Only raiders can loot');
    if (!R.breached) fail('Break through a wall, gate or door first');
    const st = w.structures.find((o) => o.id === d.sid);
    if (!st || !R.ledger.budgets[st.id]) fail('Storage not found');
    if (!s.pos || Math.hypot(s.pos[0] - st.pos[0], s.pos[2] - st.pos[2]) > GD.DEFENSE.pvp.reach) fail('Too far away');
    const cap = GD.DEFENSE.pvp.lootCapItems - R.ledger.total;
    return { sid: st.id, left: ledgerLeft(w, R.ledger, st.id), kept: R.ledger.budgets[st.id].kept, cap };
  },
  raid_loot(conn, d) {
    const { s, r, R, w } = raidCtx(conn, true);
    if (!R.attackers.includes(conn.pid) || R.out.includes(conn.pid)) fail('Only raiders can loot');
    if (!R.breached) fail('Break through a wall, gate or door first');
    if (!allow(s, 'raid_loot', 8, 1000)) fail('Too fast');
    const st = w.structures.find((o) => o.id === d.sid);
    if (!st || !R.ledger.budgets[st.id]) fail('Storage not found');
    if (!s.pos || Math.hypot(s.pos[0] - st.pos[0], s.pos[2] - st.pos[2]) > GD.DEFENSE.pvp.reach) fail('Too far away');
    if (!GD.ITEMS[d.item]) fail('Invalid item');
    const cap = GD.DEFENSE.pvp.lootCapItems - R.ledger.total;
    if (cap <= 0) fail('You cannot carry any more loot from this raid');
    const got = ledgerTake(r, w, R.ledger, st.id, d.item, Math.min(cap, Math.max(1, Math.floor(Number(d.qty) || 1))), 'p:' + conn.pid);
    raidPush(R, w);
    return { taken: got, left: ledgerLeft(w, R.ledger, st.id), cap: GD.DEFENSE.pvp.lootCapItems - R.ledger.total };
  },
  raid_leave(conn) {
    const { r, R, w } = raidCtx(conn, false);
    if (!R.attackers.includes(conn.pid)) fail('You are not raiding');
    if (!R.out.includes(conn.pid)) R.out.push(conn.pid);
    push(conn.pid, 'raid_out', { result: 'left' });
    leaveRoom(conn.pid, 'raid');
    raidPush(R, w);
    if (R.attackers.every((a) => R.out.includes(a))) finishRaid(r, 'retreat');
    return { ok: true };
  },
  /* one-time rewards: a successful attacker, or the defenders of a failed raid */
  raid_claim(conn, d) {
    const me = P(conn.pid);
    let entry = (me.raidLog || []).find((e) => e.id === d.id);
    if (!entry) for (const w of Object.values(db.worlds)) { entry = (w.raidLog || []).find((e) => e.id === d.id); if (entry) break; }
    if (!entry || entry.kind !== 'pvp') fail('Raid not found');
    // the same entry object lives in both logs only after a fresh start; keep the claim list on the world entry
    const W = worldFor(entry.worldId), canon = W && (W.raidLog || []).find((e) => e.id === entry.id) || entry;
    canon.claims = canon.claims || [];
    if (canon.claims.includes(conn.pid)) fail('Reward already claimed');
    let reward = null;
    if (canon.attackerId === conn.pid && canon.result === 'success') reward = { xp: GD.DEFENSE.pvp.rewardXp, coins: 0 };
    else if ((canon.defenders || []).includes(conn.pid) && canon.result === 'failed') reward = { xp: GD.DEFENSE.pvp.defendXp, coins: GD.DEFENSE.pvp.defendCoins };
    if (!reward) fail('No reward for this raid');
    canon.claims.push(conn.pid);
    if (entry !== canon) { entry.claims = entry.claims || []; entry.claims.push(conn.pid); }
    persist();
    return reward;
  },
});
/* =========================================================
   Part 21: combat — server-side checks shared by every kind of
   player fight (raid PvP, clan wars, sparring matches):
   - the attack move must exist, respect its cooldown and be paid
     with combat stamina the server tracks itself;
   - damage is computed here from the move, the weapon the player
     is seen holding (a real tool id) and validated gear — the
     damage number a client sends is ignored when a move is given;
   - reach and facing come from the positions / yaw the server has;
   - the target's block (facing the attacker, paid with stamina)
     and dodge (i-frames opened by a validated cb_act) are applied
     here, so the hurt the target receives is already final.
   ========================================================= */
const CB = GD.COMBAT;
function gearStat(g, k) { let a = 0; for (const id of Object.values(g || {})) { const it = GD.ITEMS[id]; if (it && it.stats && isNum(it.stats[k])) a += it.stats[k]; } return a; }
function cbOf(s) { if (!s.cb) s.cb = { next: 0, sta: CB.spar.staMax, staT: now(), blocking: false, dodgeUntil: 0, dodgeNext: 0 }; return s.cb; }
function cbStamina(s, t) { const c = cbOf(s); c.sta = Math.min(CB.spar.staMax, c.sta + ((t - c.staT) / 1000) * CB.spar.regen); c.staT = t; return c; }
/* validate and pay for an attack; returns the server's damage and reach */
function cbAttack(s, move, t) {
  const M = CB.moves[move];
  if (!M) fail('Unknown move');
  const c = cbStamina(s, t);
  if (t < c.next) fail('Too fast');
  if (c.sta < M.sta - 2) fail('Too tired');
  c.sta -= M.sta;
  c.next = t + GD.combatMoveTime(move, s.held) * 1000 * 0.75; // 25 % allowance for network timing
  c.blocking = false;
  return { dmg: GD.combatDamage(move, s.held, gearStat(s.gear, 'attack')), reach: GD.combatWeapon(s.held).reach, heavy: !!M.stagger };
}
/* the target's defence against a hit from position `from` */
function cbDefend(ts, from, dmg, t) {
  const c = cbOf(ts);
  if (c.dodgeUntil >= t) return { dmg: 0, dodged: true };
  if (c.blocking && ts.pos && GD.combatInArc(ts.pos, ts.yaw || 0, from, 99, CB.block.arc - 0.1)) {
    const reduce = Math.min(0.9, CB.block.reduce + Math.min(0.2, gearStat(ts.gear, 'block'))), cost = dmg * CB.block.staPerDmg;
    cbStamina(ts, t);
    if (c.sta >= cost) { c.sta -= cost; return { dmg: Math.round(dmg * (1 - reduce) * 10) / 10, blocked: true }; }
    c.sta = 0; c.blocking = false;
    return { dmg: Math.round(dmg * 0.5 * 10) / 10, broke: true };
  }
  return { dmg };
}
/* reach and facing from what the server knows (with a small allowance for movement between updates) */
function cbReach(s, ts, reach) {
  const t = now();
  if (!fresh(s, t) || !fresh(ts, t)) fail('Too far away');
  if (!GD.combatInArc(s.pos, s.yaw || 0, ts.pos, reach + 1.2, CB.arc - 0.25)) fail('Out of reach');
}
/* ---- sparring matches: duels, team bouts and clan bouts (server-tracked match health) ---- */
const matches = new Map();      // id → match
const matchOf = new Map();      // pid → match id
const SP = CB.spar;
function matchView(m) { return { id: m.id, mode: m.mode, status: m.status, sides: m.sides, names: m.names, clans: m.clans, hp: m.hp, out: m.out, startAt: m.startAt, endsAt: m.endsAt, winner: m.winner, hits: m.hits }; }
function matchSend(m, t, extra) { const v = { ...matchView(m), ...(extra || {}) }; for (const pid of [...m.sides.A, ...m.sides.B]) push(pid, t, v); }
function matchSideOf(m, pid) { return m.sides.A.includes(pid) ? 'A' : m.sides.B.includes(pid) ? 'B' : null; }
function inBusyFight(s) { const r = s.room && rooms.get(s.room); return !!(r && r.event && (r.event.type === 'raid' || r.event.type === 'pvp_raid')); }
function matchEnd(m, winner, reason) {
  if (m.status === 'over') return;
  m.status = 'over'; m.winner = winner; m.endedAt = now(); m.reason = reason;
  const secs = (m.endedAt - m.startAt) / 1000;
  // rewards are recorded here; each player claims theirs once (cb_claim)
  m.rewards = {};
  for (const side of ['A', 'B']) for (const pid of m.sides[side]) {
    const p = P(pid); if (!p) continue;
    const res = winner === 'draw' ? 'draw' : winner === side ? 'win' : 'lose';
    const day = new Date().toISOString().slice(0, 10), R = (p.cbRew = p.cbRew && p.cbRew.day === day ? p.cbRew : { day, n: 0, pairs: {} });
    const foes = m.sides[side === 'A' ? 'B' : 'A'].slice().sort().join(',');
    let xp = SP.xp[res], why = '';
    const fair = secs >= SP.minSecs && (m.hits[pid] || 0) + (m.taken[pid] || 0) >= SP.minHits && reason !== 'cancelled';
    if (!fair) { xp = 0; why = 'Too short to count'; }
    else if (R.n >= SP.dailyRewarded) { xp = 0; why = 'Daily sparring rewards reached'; }
    else if ((R.pairs[foes] || 0) >= SP.pairDaily) { xp = 0; why = 'Already rewarded twice today against the same opponents'; }
    if (xp) { R.n++; R.pairs[foes] = (R.pairs[foes] || 0) + 1; }
    const st = (p.cbStats = p.cbStats || { wins: 0, losses: 0, draws: 0 }); st[res === 'win' ? 'wins' : res === 'lose' ? 'losses' : 'draws']++;
    m.rewards[pid] = { res, xp, why, claimed: false };
  }
  // clan bouts: the winning clan earns a little clan XP and the win is counted (only for a fair, finished bout)
  if (m.mode === 'clan' && (winner === 'A' || winner === 'B') && secs >= SP.minSecs && reason !== 'cancelled') {
    const cid = P(m.sides[winner][0]) && P(m.sides[winner][0]).clan, c = cid && db.clans[cid];
    if (c) { c.boutWins = (c.boutWins || 0) + 1; clanXp(c, 10); clanBroadcast(c, 'notice', { text: `🥊 Clan ${c.name} won a clan bout!` }); }
  }
  persist();
  matchSend(m, 'cb_end', { reason });
  for (const pid of [...m.sides.A, ...m.sides.B]) if (matchOf.get(pid) === m.id) matchOf.delete(pid);
  setTimeout(() => matches.delete(m.id), 10 * 60 * 1000);
}
function matchCheck(m) {
  if (m.status !== 'live') return;
  const aliveA = m.sides.A.filter((p) => !m.out.includes(p)).length, aliveB = m.sides.B.filter((p) => !m.out.includes(p)).length;
  if (!aliveA || !aliveB) matchEnd(m, !aliveA && !aliveB ? 'draw' : aliveA ? 'A' : 'B', 'ko');
}
setInterval(() => {
  const t = now();
  for (const m of matches.values()) {
    if (m.status === 'invite' && t > m.inviteUntil) { m.status = 'over'; matchSend(m, 'cb_end', { reason: 'not accepted' }); for (const pid of [...m.sides.A, ...m.sides.B]) if (matchOf.get(pid) === m.id) matchOf.delete(pid); continue; }
    if (m.status === 'countdown' && t >= m.startAt) { m.status = 'live'; matchSend(m, 'cb_state'); }
    if (m.status !== 'live') continue;
    // a fighter who left the room or stayed disconnected past the grace time is out (reconnecting in time resumes the match)
    for (const pid of [...m.sides.A, ...m.sides.B]) {
      if (m.out.includes(pid)) continue;
      const s = sessions.get(pid), gone = !s || !s.conn || !s.conn.open, away = s && s.room !== m.room;
      if (away || (gone && t - (m.goneAt[pid] = m.goneAt[pid] || t) > SP.graceSecs * 1000)) { m.out.push(pid); m.hp[pid] = 0; matchSend(m, 'cb_state', { ko: pid, why: 'left' }); }
      else if (!gone) delete m.goneAt[pid];
    }
    matchCheck(m);
    if (m.status === 'live' && t >= m.endsAt) { // time: the side with more health left wins
      const sum = (side) => m.sides[side].reduce((a, pid) => a + (m.hp[pid] || 0), 0), a = sum('A'), b = sum('B');
      matchEnd(m, Math.abs(a - b) < 1 ? 'draw' : a > b ? 'A' : 'B', 'time');
    }
  }
}, 500);
/* validate one account setting (synced settings: everything except device-specific graphics / performance) */
function validSetting(k, v) {
  if (k === 'keys') { if (!v || typeof v !== 'object') return undefined; const o = {}; for (const a in v) if (GD.ACTION_BY_ID[a] && typeof v[a] === 'string' && /^[A-Za-z0-9]{1,24}$/.test(v[a])) o[a] = v[a]; return o; } // key bindings
  const S = GD.SETTING_BY_ID[k];
  if (!S || S.world || GD.settingIsDeviceLocal(k) || ['graphics', 'performance'].includes(S.sec) || ['info', 'action', 'ref'].includes(S.type)) return undefined;
  if (S.type === 'range') return isNum(v) && v >= S.min && v <= S.max ? v : undefined;
  if (S.type === 'toggle') return typeof v === 'boolean' ? v : undefined;
  if (S.type === 'select') return S.opts.includes(v) ? v : undefined;
  if (S.type === 'keys') { if (!v || typeof v !== 'object') return undefined; const o = {}; for (const a in v) if (GD.ACTION_BY_ID[a] && typeof v[a] === 'string' && /^[A-Za-z0-9]{0,20}$/.test(v[a])) o[a] = v[a]; return o; }
  if (S.type === 'layout') { if (!v || typeof v !== 'object') return undefined; const o = {}; for (const id in v) if (/^[a-zA-Z]{1,16}$/.test(id) && Array.isArray(v[id]) && v[id].length === 2 && v[id].every((x) => isNum(x) && x >= 0 && x <= 100)) o[id] = v[id]; return o; }
  return undefined;
}
Object.assign(H, {
  /* block on / off and dodges (i-frames) — the server opens the dodge window only when it is allowed */
  cb_act(conn, d) {
    const s = sessions.get(conn.pid), t = now(), c = cbStamina(s, t);
    if (!allow(s, 'cb_act', 12, 1000)) fail('Too fast');
    if (d.a === 'block') { c.blocking = !!d.on; return { ok: true, sta: Math.round(c.sta) }; }
    if (d.a === 'dodge') {
      if (t < c.dodgeNext) fail('Too fast');
      if (c.sta < CB.dodge.sta - 2) fail('Too tired');
      c.sta -= CB.dodge.sta; c.blocking = false;
      c.dodgeUntil = t + CB.dodge.iframes * 1000 + 150; c.dodgeNext = t + CB.dodge.cd * 1000 * 0.8;
      return { ok: true, sta: Math.round(c.sta) };
    }
    fail('Unknown action');
  },
  /* challenge someone in your world: duel (1 v 1), team bout (your team vs theirs) or clan bout (your clan vs theirs) */
  cb_challenge(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room), t = now();
    if (!r || r.status !== 'in_game') fail('Sparring needs a shared world');
    if (!allow(s, 'cb_chal', 3, 10000)) fail('Too many challenges — wait a moment');
    const ts = sessions.get(d.pid);
    if (!ts || ts.room !== r.id || d.pid === conn.pid) fail('That player is not in your world');
    if (matchOf.has(conn.pid) || matchOf.has(d.pid)) fail('One of you is already in a match');
    if (inBusyFight(s)) fail('Not during a raid');
    if (!fresh(s, t) || !fresh(ts, t) || Math.hypot(s.pos[0] - ts.pos[0], s.pos[2] - ts.pos[2]) > SP.startDist) fail(`Stand within ${SP.startDist} m of them`);
    const mode = ['duel', 'team', 'clan'].includes(d.mode) ? d.mode : 'duel';
    const inRoom = (pid) => r.players.some((x) => x.id === pid) && !matchOf.has(pid);
    let A = [conn.pid], B = [d.pid];
    const clans = {};
    if (mode === 'team') {
      const ta = s.team && teams.get(s.team), tb = ts.team && teams.get(ts.team);
      if (!ta || !tb || ta === tb) fail('Team bouts need two different teams');
      A = ta.members.filter(inRoom); B = tb.members.filter(inRoom);
    }
    if (mode === 'clan') {
      const ca = P(conn.pid).clan, cb = P(d.pid).clan;
      if (!ca || !cb || ca === cb) fail('Clan bouts need two different clans');
      A = r.players.map((x) => x.id).filter((pid) => P(pid) && P(pid).clan === ca && inRoom(pid));
      B = r.players.map((x) => x.id).filter((pid) => P(pid) && P(pid).clan === cb && inRoom(pid));
      clans.A = db.clans[ca] ? { tag: db.clans[ca].tag, name: db.clans[ca].name } : null; clans.B = db.clans[cb] ? { tag: db.clans[cb].tag, name: db.clans[cb].name } : null;
    }
    if (!A.length || !B.length || A.length > 6 || B.length > 6) fail('Each side needs 1–6 fighters in this world');
    const id = 'm' + Math.random().toString(36).slice(2, 9);
    const names = {}; for (const pid of [...A, ...B]) names[pid] = P(pid).name;
    const m = { id, room: r.id, mode, status: 'invite', by: conn.pid, leaderB: d.pid, sides: { A, B }, names, clans, hp: {}, out: [], hits: {}, taken: {}, goneAt: {}, inviteUntil: t + 30000 };
    matches.set(id, m);
    for (const pid of [...A, ...B]) matchOf.set(pid, id);
    matchSend(m, 'cb_invite');
    return matchView(m);
  },
  cb_answer(conn, d) {
    const m = matches.get(d.id);
    if (!m || m.status !== 'invite') fail('That challenge is over');
    if (conn.pid !== m.leaderB) fail('Only the challenged player can answer');
    if (!d.accept) { m.status = 'over'; matchSend(m, 'cb_end', { reason: 'declined' }); for (const pid of [...m.sides.A, ...m.sides.B]) matchOf.delete(pid); return { ok: true }; }
    const t = now();
    m.status = 'countdown'; m.startAt = t + SP.countdown * 1000; m.endsAt = m.startAt + SP.secs * 1000;
    for (const pid of [...m.sides.A, ...m.sides.B]) { m.hp[pid] = SP.hp; m.hits[pid] = 0; m.taken[pid] = 0; const s = sessions.get(pid); if (s) { const c = cbOf(s); c.sta = SP.staMax; c.staT = t; } }
    matchSend(m, 'cb_state');
    return matchView(m);
  },
  cb_forfeit(conn, d) {
    const id = matchOf.get(conn.pid), m = id && matches.get(id);
    if (!m) fail('You are not in a match');
    if (m.status === 'invite' || m.status === 'countdown') { m.status = 'over'; matchSend(m, 'cb_end', { reason: 'cancelled' }); for (const pid of [...m.sides.A, ...m.sides.B]) matchOf.delete(pid); return { ok: true }; }
    if (!m.out.includes(conn.pid)) { m.out.push(conn.pid); m.hp[conn.pid] = 0; }
    matchSend(m, 'cb_state', { ko: conn.pid, why: 'forfeit' });
    matchCheck(m);
    return { ok: true };
  },
  /* a hit in a sparring match: everything is decided here */
  cb_hit(conn, d) {
    const s = sessions.get(conn.pid), t = now(), id = matchOf.get(conn.pid), m = id && matches.get(id);
    if (!m || m.status !== 'live') fail('No match in progress');
    const side = matchSideOf(m, conn.pid), tside = matchSideOf(m, d.pid);
    if (!tside || tside === side) fail('You can only hit the other side');
    if (m.out.includes(conn.pid) || m.out.includes(d.pid)) fail('Invalid target');
    const ts = sessions.get(d.pid);
    if (!ts) fail('Invalid target');
    const A = cbAttack(s, clampStr(d.move, 8), t);
    cbReach(s, ts, A.reach);
    const D = cbDefend(ts, s.pos, A.dmg, t);
    m.hp[d.pid] = Math.max(0, Math.round((m.hp[d.pid] - D.dmg) * 10) / 10);
    if (D.dmg > 0) { m.hits[conn.pid] = (m.hits[conn.pid] || 0) + 1; m.taken[d.pid] = (m.taken[d.pid] || 0) + 1; }
    const ko = m.hp[d.pid] <= 0;
    if (ko) m.out.push(d.pid);
    const ev = { by: conn.pid, to: d.pid, dmg: D.dmg, blocked: !!D.blocked, dodged: !!D.dodged, broke: !!D.broke, heavy: A.heavy, ko: ko ? d.pid : undefined };
    matchSend(m, 'cb_state', { hit: ev });
    matchCheck(m);
    return { ...ev, hp: m.hp[d.pid], sta: Math.round(cbOf(s).sta) };
  },
  /* the reward of a finished match — once per player */
  cb_claim(conn, d) {
    const m = matches.get(d.id);
    if (!m || m.status !== 'over' || !m.rewards) fail('Nothing to claim');
    const R = m.rewards[conn.pid];
    if (!R) fail('You were not in that match');
    if (R.claimed) fail('Reward already claimed');
    R.claimed = true;
    return { res: R.res, xp: R.xp, why: R.why };
  },
  /* back after a reconnect: the match you are in (if any) */
  cb_resume(conn) {
    const id = matchOf.get(conn.pid), m = id && matches.get(id);
    return { match: m ? matchView(m) : null, stats: P(conn.pid).cbStats || { wins: 0, losses: 0, draws: 0 } };
  },
});
/* ---------------- Part 22: passengers, deployed vehicles, fuel drums ---------------- */
Object.assign(H, {
  vehicle_ride(conn, d) {
    const { w, r } = H._world(conn, false);
    const type = H._vehId(d.id), T = GD.VEHICLE_TYPES[type], v = (w.vehicles || {})[d.id];
    const s = sessions.get(conn.pid);
    if (!allow(s, 'ride', 10, 10000)) fail('Too many requests');
    if (v && v.garage) fail('It is stored in the garage');
    if (!T.seats.length) fail('This vehicle has no passenger seat');
    const drv = (r.drivers || {})[d.id];
    if (drv === conn.pid) fail('You are the driver');
    if (v && v.ownerOnly && v.owner && v.owner !== conn.pid && drv !== v.owner) fail('Locked by its owner');
    // you must be next to it (the driver's last position is the vehicle's position)
    const at = drv && sessions.get(drv) && sessions.get(drv).pos ? sessions.get(drv).pos : v && v.pos;
    if (!at || !s.pos || Math.hypot(at[0] - s.pos[0], at[2] - s.pos[2]) > T.len + T.radius + GD.VEH_RULES.passengerRange + 2) fail('Get closer to the vehicle');
    r.riders = r.riders || {};
    const seats = (r.riders[d.id] = r.riders[d.id] || {});
    for (const k in r.riders) for (const q in r.riders[k]) if (r.riders[k][q] === conn.pid) delete r.riders[k][q];
    let seat = -1;
    for (let i = 0; i < T.seats.length; i++) if (!seats[i] || !r.players.some((p) => p.id === seats[i])) { seat = i; break; }
    if (seat < 0) fail(T.seats.length ? 'All passenger seats are taken' : 'This vehicle has no passenger seat');
    seats[seat] = conn.pid;
    roomBroadcast(r, 'wop', { op: 'riders', id: d.id, seats });
    return { ok: true, seat };
  },
  vehicle_unride(conn, d) {
    const { r } = H._world(conn, false);
    const seats = r.riders && r.riders[d.id];
    if (seats) for (const k in seats) if (seats[k] === conn.pid) delete seats[k];
    if (seats) roomBroadcast(r, 'wop', { op: 'riders', id: d.id, seats });
    return { ok: true };
  },
  vehicle_deploy(conn, d) {
    const { w, r } = H._world(conn, true);
    const s = sessions.get(conn.pid);
    if (!allow(s, 'vdeploy', 6, 60000)) fail('Too many vehicles set up');
    const id = String(d.id || ''), type = H._vehId(id), T = GD.VEHICLE_TYPES[type], parts = id.split('_');
    if (!T.craft || parts.length !== 3 || parts[0] !== w.island) fail('Cannot set that up here');
    w.vehicles = w.vehicles || {};
    if (w.vehicles[id]) fail('Already set up');
    const mine = Object.values(w.vehicles).filter((x) => x.crafted && x.owner === conn.pid).length;
    if (mine >= GD.VEH_RULES.maxCrafted) fail(`You can have ${GD.VEH_RULES.maxCrafted} bicycles / canoes set up at once — pack one up first`);
    const raw = d.st || {}, pos = Array.isArray(raw.pos) && raw.pos.length === 3 && raw.pos.every(isNum) ? raw.pos : null;
    if (!pos || !s.pos || Math.hypot(pos[0] - s.pos[0], pos[2] - s.pos[2]) > 12) fail('Set it up next to you');
    const st = { ...H._vehStart(type, id, w), body: 100, engine: 100, battery: 100, wheels: T.wheels.length, wheelHp: T.wheels.map(() => 100), fuel: 0, owner: conn.pid, crafted: true, pos: pos.map((x) => Math.round(x * 100) / 100), yaw: isNum(raw.yaw) ? raw.yaw : 0, found: true };
    w.vehicles[id] = st;
    persist();
    roomBroadcast(r, 'wop', { op: 'vadd', id, st, by: conn.pid });
    return { ok: true, st };
  },
  vehicle_pack(conn, d) {
    const { w, r } = H._world(conn, false);
    const id = String(d.id || ''); H._vehId(id);
    const v = (w.vehicles || {})[id];
    if (!v || !v.crafted) fail('Only bicycles and canoes can be packed up');
    if (v.owner !== conn.pid) fail('Only the owner can pack it up');
    if ((r.drivers || {})[id]) fail('Someone is using it');
    if (r.riders && r.riders[id] && Object.keys(r.riders[id]).length) fail('Someone is sitting in it');
    const sl = w.storages['veh:' + id];
    if (sl && sl.some((x) => x)) fail('Empty its storage first');
    delete w.vehicles[id]; delete w.storages['veh:' + id];
    persist();
    roomBroadcast(r, 'wop', { op: 'vdel', id, by: conn.pid });
    return { ok: true };
  },
  /* fuel drum: pour a can in (+20 L), fill an empty can (−20 L), or move fuel into a vehicle's tank — litres are only ever moved, never created by the drum */
  fuel_drum(conn, d) {
    const { w, r } = H._world(conn, false);
    const s = sessions.get(conn.pid);
    if (!allow(s, 'drum', 20, 10000)) fail('Too many requests');
    const st = (w.structures || []).find((o) => o.id === d.id && o.type === 'fuel_drum');
    if (!st) fail('Fuel drum not found');
    if (!canUseStorage(w, conn.pid)) fail('You do not have permission to use this fuel drum');
    const R = GD.VEH_RULES, L = R.canLiters, lv = isNum(st.liters) ? st.liters : 0;
    if (s.pos && Math.hypot(st.pos[0] - s.pos[0], st.pos[2] - s.pos[2]) > R.drumRange + 6) fail('Go to the fuel drum');
    const out = { op: 'drum', id: st.id };
    if (d.op === 'pour') { if (lv + L > R.drumCap + 0.01) fail('The drum is full'); st.liters = lv + L; }
    else if (d.op === 'fill') { if (lv < L) fail(`The drum needs at least ${L} L`); st.liters = lv - L; }
    else if (d.op === 'tank') {
      if (!canBuild(w, conn.pid)) fail('Only players with building permission can refuel vehicles here');
      const vid = String(d.veh || ''), type = H._vehId(vid), T = GD.VEHICLE_TYPES[type];
      w.vehicles = w.vehicles || {};
      const v = w.vehicles[vid] || (w.vehicles[vid] = H._vehStart(type, vid, w));
      if (v.ownerOnly && v.owner && v.owner !== conn.pid) fail('Locked by its owner');
      const vp = v.pos || s.pos;
      if (!vp || Math.hypot(vp[0] - st.pos[0], vp[2] - st.pos[2]) > R.drumRange + T.len + 2) fail(`Park within ${R.drumRange} m of the drum`);
      const want = isNum(d.liters) ? d.liters : 1e9, move = Math.max(0, Math.min(want, lv, T.fuelCap - (v.fuel || 0)));
      if (move <= 0.05) fail('Nothing to move');
      st.liters = lv - move; v.fuel = (v.fuel || 0) + move;
      out.veh = vid; out.fuel = Math.round(v.fuel * 10) / 10;
    } else fail('Unknown fuel drum action');
    st.liters = Math.round(st.liters * 10) / 10;
    out.liters = st.liters;
    persist();
    roomBroadcast(r, 'wop', out);
    return { ok: true, liters: st.liters, fuel: out.fuel };
  },
});

// automated tests only (ISLAND_TEST=1): ripen every crop of a plot so harvest rules can be tested quickly
if (process.env.ISLAND_TEST === '1') H.test_cb = (conn, d) => { // Part 21 tests: set match health / age and combat stamina
  const m = d.id && matches.get(d.id);
  if (m && d.hp) for (const k in d.hp) m.hp[k] = d.hp[k];
  if (m && d.age) { m.startAt -= d.age * 1000; m.endsAt -= d.age * 1000; }
  if (d.sta) for (const k in d.sta) { const s = sessions.get(k); if (s) { const c = cbOf(s); c.sta = d.sta[k]; c.staT = now(); } }
  if (d.next) for (const k in d.next) { const s = sessions.get(k); if (s) { cbOf(s).next = 0; cbOf(s).dodgeNext = 0; } }
  return m ? matchView(m) : { ok: true };
};
if (process.env.ISLAND_TEST === '1') { // Part 16 tests: start a room event, read the room's calendar / weather plan / farm conditions
  H.test_room_event = (conn, d) => { const { r } = H._world(conn, false); if (r.event) endRoomEvent(r, 'test'); const ev = startRoomEvent(r, d.type, conn.pid, d.minutes); return { ok: !!ev, kind: ev && ev.kind }; };
  GD.DEFENSE.pvp.warnSecs = 4; // Part 17 tests: short raid warning
  H.test_room_climate = (conn) => { const { w, r } = H._world(conn, false); const c = worldCal(r); return { day: c.day, season: c.S.id, weather: r.weather, plan: (r.wplan || []).map((s) => s.type), env: farmEnv(w, r) }; };
}
if (process.env.ISLAND_TEST === '1') H.test_p23 = (conn, d) => { // Parts 23/24 tests: animals ready, age a storage, expire listings, NPC work counter
  const p = P(conn.pid);
  if (d.op === 'ready') { const { w, r } = H._world(conn, false); const st = w.structures.find((o) => o.id === d.id); for (const a of st.farm.animals) { a.ready = 1; a.age = 100; a.blocked = null; } roomBroadcast(r, 'wop', { op: 'farm', id: st.id, farm: st.farm }); return { ok: true }; }
  if (d.op === 'age') { const { w } = H._world(conn, false); w.storageT = w.storageT || {}; w.storageT[d.id] = (w.storageT[d.id] ?? now() / 30000) - d.hours; return { ok: true }; }
  if (d.op === 'expire') { for (const L of marketDb().listings) if (L.seller === conn.pid) L.exp = now() - 1; return { ok: true }; }
  if (d.op === 'npcwork') { const { w } = H._world(conn, false); npcWorkDay(w).n[conn.pid + ':' + d.npc] = d.n; return { ok: true }; }
  if (d.op === 'coins') return { coins: (p.profile.summary || {}).coins };
  if (d.op === 'xev_end') { const c = db.clans[p.clan]; if (c && c.xev) c.xev.start = 0; return { ok: true }; } // Parts 25/26: skip the clan expedition cooldown in tests
  fail('unknown');
};
if (process.env.ISLAND_TEST === '1') H.farm_test_ripen = (conn, d) => { const { w, r } = H._world(conn, false); const st = w.structures.find((o) => o.id === d.id); if (!st || !st.farm || !st.farm.cells) fail('no plot'); for (const c of st.farm.cells) if (c.crop) { c.g = 1; c.dead = false; } roomBroadcast(r, 'wop', { op: 'farm', id: st.id, farm: st.farm }); return { ok: true }; };

/* ======================= Part 18: clan territory, zones, territory events & clan wars =======================
   The server is the only authority for zone ownership, events, war invitations, AI participants,
   participation and rewards. Everything a client sends is a request that is checked here:
   - zone control changes ONLY when a territory event ends with a valid result (claim / war / defend)
   - events are joined only by members of a participating clan; capture presence comes from the
     speed-validated positions of the 'state' relay; AI participants are simulated here and always
     labelled as AI; every hit is distance- and rate-checked
   - nothing personal is ever transferred: houses, shops, bases, storage and progress stay with their owners.
     Zone facilities belong to the zone (territory infrastructure) and supplies come out of clan storage.
   - rewards are recorded once per player per event and claimed once (no duplicates) */
const TG = GD.TERRITORY, TZ = GD.Territory;
if (process.env.ISLAND_TEST === '1') { // Part 18 tests: short timers
  Object.assign(TG.claim, { warmupSecs: 3, holdSecs: 5, timeLimitSecs: 90, cooldownMins: 0.05 });
  Object.assign(TG.war, { warmupSecs: 3, durationSecs: 60, scoreToWin: 15, cooldownMins: 0, shieldHours: 0.001, respawnSecs: 3 });
  Object.assign(TG.defend, { warnSecs: 3, holdSecs: 8, durationSecs: 60 });
  TG.rewards.minSecs = 2; TG.ai.hp = 20;
}
const tevents = new Map(); // live territory events (rooms + AI + scores)
function terr() { if (!db.territory) db.territory = { zones: {}, wars: {}, log: [], events: {} }; return db.territory; }
function zst(zid) {
  const T = terr();
  return T.zones[zid] || (T.zones[zid] = { owner: null, since: 0, shield: 0, weak: 0, fac: [], prod: { day: '', n: 0, last: now(), cycles: 0 }, nextRaid: 0, failCd: {}, hist: [] });
}
const clanBrief = (cid) => { const c = db.clans[cid]; return c ? { id: c.id, name: c.name, tag: c.tag, color: c.logo.color, level: c.level } : null; };
const clanZones = (cid) => Object.entries(terr().zones).filter(([, z]) => z.owner === cid).map(([id]) => id);
function zoneHist(zid, text) { const z = zst(zid); z.hist.push({ at: now(), text }); if (z.hist.length > 30) z.hist.shift(); }
/* ---------- Part 23/24: marketplace, mailbox, clan economy helpers ---------- */
function clanLedger(c, pid, type, items, coins) {
  c.ledger = c.ledger || [];
  c.ledger.push({ at: now(), pid, name: (db.players[pid] && db.players[pid].name) || pid, type, items: items || null, coins: coins || 0 });
  if (c.ledger.length > GD.ECON.clan.log) c.ledger.splice(0, c.ledger.length - GD.ECON.clan.log);
}
function mailOf(pid) { const p = P(pid); return (p.mail = p.mail || { items: {}, frs: {}, coins: 0, log: [] }); }
function mailAdd(pid, items, coins, note, frs) {
  const m = mailOf(pid);
  for (const k in items || {}) {
    const q = items[k], have = m.items[k] || 0;
    if (GD.PERISH[k]) m.frs[k] = ((m.frs[k] ?? 100) * have + (frs && isNum(frs[k]) ? frs[k] : 100) * q) / (have + q);
    m.items[k] = have + q;
  }
  m.coins += coins || 0;
  m.log.unshift({ at: now(), note }); if (m.log.length > GD.ECON.market.mailbox) m.log.length = GD.ECON.market.mailbox;
  push(pid, 'mail', { items: m.items, coins: m.coins, note });
}
function marketLog(pid, e) { const p = P(pid); p.marketLog = p.marketLog || []; p.marketLog.unshift({ at: now(), ...e }); if (p.marketLog.length > GD.ECON.market.history) p.marketLog.length = GD.ECON.market.history; }
/* duplicate-request guard: the same transaction id returns the first answer and changes nothing again */
function txOnce(p, tx, fn) {
  tx = clampStr(tx, 40);
  if (!tx) fail('Missing transaction id');
  p.txr = p.txr || {};
  if (p.txr[tx]) return { ...p.txr[tx].res, duplicate: true };
  const res = fn();
  p.txr[tx] = { at: now(), res };
  const keys = Object.keys(p.txr); if (keys.length > 200) for (const k of keys.sort((a, b) => p.txr[a].at - p.txr[b].at).slice(0, keys.length - 200)) delete p.txr[k];
  return res;
}
function knownCoins(p) { const sum = p.profile.summary || (p.profile.summary = {}); if (!isNum(sum.coins)) fail('Your coin balance has not reached the server yet — wait a moment and try again'); return sum; }
function marketDb() { return (db.market = db.market || { seq: 0, listings: [] }); }
function marketSweep() {
  const M = marketDb(), t = now();
  for (const L of M.listings.filter((x) => x.exp <= t || x.qty <= 0)) {
    if (L.qty > 0) { mailAdd(L.seller, { [L.item]: L.qty }, 0, `Listing expired: ${L.qty}× ${GD.ITEMS[L.item].name} returned`, { [L.item]: L.fr }); marketLog(L.seller, { type: 'expired', item: L.item, qty: L.qty }); }
  }
  M.listings = M.listings.filter((x) => x.exp > t && x.qty > 0);
}
/* ---------- Parts 25/26: exploration missions, treasure, clan expeditions ---------- */
function xmOf(pid) { const p = P(pid); return (p.xm = p.xm || { active: [], claimed: [], disc: 0, dug: 0, seen: {} }); }
function xmWorld(r) { return r && r.worldId ? worldFor(r.worldId) : null; }
/* a mission's progress as the server sees it */
function xmProgress(pid, m) {
  const X = xmOf(pid), T = GD.XM_TEMPLATES[m.tpl];
  if (m.shared) { const sm = xmSharedFind(m.shared); return sm ? Math.min(m.goal, sm.progress) : m.progress || 0; }
  if (T.kind === 'discover') return m.progress || 0;
  if (T.kind === 'count') return Math.min(m.goal, X.disc - m.base);
  if (T.kind === 'dig') return Math.min(m.goal, X.dug - m.base);
  return Math.min(m.goal, m.progress || 0);
}
function xmSharedFind(id) { for (const wid in db.worlds) { const w = db.worlds[wid]; const sm = (w.xm || []).find((x) => x.id === id); if (sm) return sm; } return null; }
function xmPushShared(sm) { for (const pid of sm.participants) push(pid, 'xm_upd', { id: sm.id, progress: sm.progress, done: sm.progress >= sm.goal }); }
function xmDiscover(pid, r, loc) {
  if (!/^[a-z0-9_:-]{2,40}$/.test(loc)) return;
  const X = xmOf(pid), w = xmWorld(r), key = (r.worldId || r.id) + ':' + loc;
  X.seen = X.seen || {};
  if (X.seen[key]) return; // each place counts once per player and world
  X.seen[key] = now();
  X.disc++;
  for (const m of X.active) if (!m.claimed && !m.shared && GD.XM_TEMPLATES[m.tpl].kind === 'discover' && m.target === loc) m.progress = 1;
  if (w) for (const sm of w.xm || []) if (sm.participants.includes(pid) && sm.progress < sm.goal) {
    const k = GD.XM_TEMPLATES[sm.tpl].kind;
    if ((k === 'discover' && sm.target === loc) || k === 'count') { sm.progress = Math.min(sm.goal, sm.progress + 1); xmPushShared(sm); }
  }
  const c = P(pid).clan && db.clans[P(pid).clan];
  if (c && c.xev && !c.xev.done && c.xev.end > now()) {
    c.xev.progress++; c.xev.contrib[pid] = (c.xev.contrib[pid] || 0) + 1; c.xev.names[pid] = P(pid).name;
    if (c.xev.progress >= c.xev.goal) { c.xev.done = true; clanXp(c, GD.CLAN_XEVENT.clanXp); clanAct(c, `🧭 Clan expedition complete! +${GD.CLAN_XEVENT.clanXp} clan XP`); }
    clanUpdate(c);
  }
  persist();
}
function clanAct(c, text) { if (!c) return; c.activity = c.activity || []; c.activity.push({ at: now(), text }); if (c.activity.length > 100) c.activity.shift(); }
function terrDirty() { for (const [id, s] of sessions) if (s.conn && s.conn.open) push(id, 'tw_dirty', { at: now() }); }
function evOfZone(zid) { for (const e of tevents.values()) if (e.zone === zid && e.status !== 'ended') return e; return null; }
function warOpen(zid) { return Object.values(terr().wars).find((w) => w.zone === zid && ['invited', 'scheduled', 'active'].includes(w.status)); }
function zoneStatus(zid, viewerClan) {
  const z = zst(zid), t = now();
  if (evOfZone(zid) || warOpen(zid) || (z.owner && z.weak > t)) return 'contested';
  if (!z.owner) return 'neutral';
  return z.owner === viewerClan ? 'owned' : 'enemy';
}
/* ---------- clan storage helpers (supplies, facility costs, production) ---------- */
function storeCount(slots, id) { let n = 0; for (const s of slots) if (s && s[0] === id) n += s[1]; return n; }
function storeHas(slots, cost) { return Object.entries(cost).every(([id, n]) => storeCount(slots, id) >= n); }
function storeRemove(slots, cost) {
  if (!storeHas(slots, cost)) return false;
  for (const [id, n0] of Object.entries(cost)) { let n = n0; for (let i = slots.length - 1; i >= 0 && n > 0; i--) { const s = slots[i]; if (s && s[0] === id) { const k = Math.min(n, s[1]); s[1] -= k; n -= k; if (s[1] <= 0) slots[i] = 0; } } }
  return true;
}
const missing = (slots, cost) => Object.entries(cost).filter(([id, n]) => storeCount(slots, id) < n).map(([id, n]) => `${n - storeCount(slots, id)}× ${(GD.ITEMS[id] || { name: id }).name}`).join(', ');
// clan storage size follows its storage facilities; extra slots are only removed while empty (items are never deleted)
function clanStorageSize(c) {
  let n = 0;
  for (const zid of clanZones(c.id)) n += zst(zid).fac.filter((f) => f === 'storage').length;
  const want = 30 + 6 * Math.min(2, n);
  while (c.storage.length < want) c.storage.push(0);
  while (c.storage.length > want && !c.storage[c.storage.length - 1]) c.storage.pop();
}
/* ---------- events ---------- */
function terrEventRole(w, pid) { const ev = tevents.get(w.owner); return ev && ev.status !== 'ended' && evSide(ev, pid) ? 'visitor' : null; }
function evSide(ev, pid) { const c = P(pid) && P(pid).clan; return ev.sides.find((S) => S.clan && S.clan === c) || null; }
function evRoom(ev) {
  let r = ev.roomId && rooms.get(ev.roomId);
  if (r) return r;
  const w = ensureWorld('t:' + ev.id, 'event', ev.id, ev.island, `⚑ ${TZ.byId[ev.zone].name}`);
  r = { id: rid('R', 6), name: `⚑ ${TZ.byId[ev.zone].name}`, visibility: 'private', host: null, maxPlayers: TG.war.maxPlayers, island: ev.island, mode: 'territory', status: 'in_game', worldId: w.id,
    code: rid('', 5), players: [], invited: [], created: now(), nextEvent: Infinity, tev: ev.id };
  rooms.set(r.id, r); ev.roomId = r.id;
  return r;
}
function aiName(ev, S, i) { return S.clan ? `🤖 AI ${S.tag} ${i + 1}` : `🤖 AI ${ev.type === 'defend' ? 'Raider' : 'Defender'} ${i + 1}`; }
function spawnAI(ev, S, n, ringR) {
  const spots = TZ.ring(ev.island, ev.point, ringR, Math.max(1, n), S.key === 'A' ? 0 : Math.PI);
  for (let i = 0; i < n; i++) {
    ev.aiSeq = (ev.aiSeq || 0) + 1;
    const id = S.key + ev.aiSeq;
    const a = { id, side: S.key, name: aiName(ev, S, S.ai.length), pos: spots[i].slice(), home: spots[i].slice(), hp: TG.ai.hp, maxHp: TG.ai.hp, down: 0, hitT: 0 };
    S.ai.push(a);
  }
}
function newEvent(type, zid, sides, extra = {}) {
  const Z = TZ.byId[zid], t = now();
  const warm = type === 'war' ? TG.war.warmupSecs : type === 'defend' ? TG.defend.warnSecs : TG.claim.warmupSecs;
  const ev = { id: rid('E', 7), type, zone: zid, island: Z.island, point: TZ.point(zid), status: 'warmup', created: t, startAt: t + warm * 1000, endAt: 0,
    sides, part: {}, hold: { A: 0, B: 0 }, score: { A: 0, B: 0 }, result: null, ...extra };
  for (const S of ev.sides) S.ai = S.ai || [];
  ev.entries = { A: TZ.ring(ev.island, ev.point, 34, 1, 0)[0], B: TZ.ring(ev.island, ev.point, 34, 1, Math.PI)[0] };
  tevents.set(ev.id, ev);
  terr().events[ev.id] = evStore(ev);
  evRoom(ev);
  persist(); terrDirty();
  for (const S of ev.sides) if (S.clan && db.clans[S.clan]) clanBroadcast(db.clans[S.clan], 'tw_ev', evView(ev, null));
  return ev;
}
const evStore = (ev) => ({ id: ev.id, type: ev.type, zone: ev.zone, status: ev.status, created: ev.created, sides: ev.sides.map((S) => ({ key: S.key, clan: S.clan })), supplies: ev.supplies || null, warId: ev.warId || null });
function evView(ev, pid) {
  const t = now();
  return { id: ev.id, type: ev.type, zone: ev.zone, zoneName: TZ.byId[ev.zone].name, island: ev.island, point: ev.point, status: ev.status, warId: ev.warId || null,
    startsIn: Math.max(0, Math.round((ev.startAt - t) / 1000)), endsIn: ev.endAt ? Math.max(0, Math.round((ev.endAt - t) / 1000)) : null,
    hold: { A: Math.round(ev.hold.A), B: Math.round(ev.hold.B) }, score: { A: Math.round(ev.score.A), B: Math.round(ev.score.B) }, result: ev.result,
    goal: ev.type === 'war' ? { score: TG.war.scoreToWin } : ev.type === 'claim' ? { hold: TG.claim.holdSecs } : { hold: TG.defend.holdSecs },
    entries: ev.entries, mySide: pid ? (evSide(ev, pid) || {}).key || null : null,
    sides: ev.sides.map((S) => ({ key: S.key, clan: S.clan, name: S.name, tag: S.tag, color: S.color,
      players: Object.entries(ev.part).filter(([, p]) => p.side === S.key).map(([id, p]) => ({ id, name: P(id) ? P(id).name : '?', online: !!(ev.roomId && rooms.get(ev.roomId) && rooms.get(ev.roomId).players.some((x) => x.id === id)), secs: Math.round(p.secs), kos: p.kos, ai: false })),
      ai: S.ai.map((a) => ({ id: a.id, name: a.name, ai: true, down: !!a.down })) })),
    maxPlayers: TG.war.maxPlayers };
}
const realCount = (ev, key) => { const r = ev.roomId && rooms.get(ev.roomId); return r ? r.players.filter((p) => (ev.part[p.id] || {}).side === key).length : 0; };
// fair matchmaking for wars: the smaller side is topped up with clearly-labelled AI participants
function warBalance(ev) {
  if (ev.type !== 'war') return;
  const a = realCount(ev, 'A'), b = realCount(ev, 'B');
  for (const [S, mine, other] of [[ev.sides[0], a, b], [ev.sides[1], b, a]]) {
    const want = Math.min(TG.war.aiFillMax, Math.max(0, other - mine), TG.war.maxPlayers - a - b - ev.sides[0].ai.length - ev.sides[1].ai.length + S.ai.length);
    while (S.ai.filter((x) => !x.retired).length < want) { const before = S.ai.length; spawnAI(ev, S, 1, 20); if (S.ai.length === before) break; }
    const live = S.ai.filter((x) => !x.retired);
    while (live.length > want) { const x = live.pop(); x.retired = true; x.down = Infinity; }
  }
  for (const S of ev.sides) S.ai = S.ai.filter((x) => !x.retired);
}
function startEvent(ev) {
  const t = now();
  ev.status = 'active';
  const secs = ev.type === 'war' ? TG.war.durationSecs : ev.type === 'defend' ? TG.defend.durationSecs : TG.claim.timeLimitSecs;
  ev.endAt = t + secs * 1000;
  const diff = TZ.difficulty(ev.island) - 1;
  if (ev.type === 'claim') spawnAI(ev, ev.sides[1], TG.claim.aiDefenders[diff] || 3, 5);
  if (ev.type === 'defend') spawnAI(ev, ev.sides[1], TG.defend.raiders[diff] || 3, 42);
  warBalance(ev);
  terr().events[ev.id] = evStore(ev); persist();
  const r = evRoom(ev);
  roomBroadcast(r, 'tw_ev', evView(ev, null));
  roomBroadcast(r, 'notice', { text: ev.type === 'war' ? '⚔ The clan war has begun — hold the capture point!' : ev.type === 'claim' ? '⚑ Territory mission started — defeat the AI defenders and hold the point' : '🏴 AI raiders are attacking the zone — defend the capture point!' });
}
const fresh = (s, t) => s && s.pos && s.posT && t - s.posT < 6000;
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function evTick(ev, t, dt) {
  const r = evRoom(ev);
  if (ev.status === 'warmup') { if (t >= ev.startAt) startEvent(ev); return; }
  if (ev.status !== 'active') return;
  const pt = [ev.point[0], ev.point[2]], A = TG.ai;
  // live participants (players who sent a position recently and are not knocked out)
  const live = [];
  for (const rp of r.players) {
    const pp = ev.part[rp.id], s = sessions.get(rp.id);
    if (!pp) continue;
    if (fresh(s, t)) pp.secs += dt;
    if (!fresh(s, t) || pp.downUntil > t) continue;
    live.push({ id: rp.id, side: pp.side, pos: [s.pos[0], s.pos[2]] });
  }
  // AI simulation (server-owned)
  for (const S of ev.sides) for (const a of S.ai) {
    if (a.down) { if (ev.type === 'war' && a.down !== Infinity && t >= a.down) { a.down = 0; a.hp = a.maxHp; a.pos = a.home.slice(); } continue; }
    a.hitT -= dt;
    const foes = live.filter((p) => p.side !== a.side).map((p) => ({ k: 'p', id: p.id, pos: p.pos }));
    for (const S2 of ev.sides) if (S2.key !== a.side) for (const b of S2.ai) if (!b.down) foes.push({ k: 'a', ref: b, pos: b.pos });
    let tgt = null, td = A.aggro;
    for (const f of foes) { const d = d2(f.pos, a.pos); if (d < td && d2(f.pos, pt) < A.leash + 10) { td = d; tgt = f; } }
    let goal = tgt ? tgt.pos : pt;
    const gd = d2(goal, a.pos);
    if (tgt && gd <= A.reach) {
      if (a.hitT <= 0 && !a.wind) a.wind = t + CB.ai.windup.territory * 1000; // Part 21: the swing is telegraphed first
      if (a.wind && t >= a.wind) {
        a.wind = 0; a.hitT = A.hitEvery;
        if (tgt.k === 'p') {
          const ts = sessions.get(tgt.id), D = ts ? cbDefend(ts, [a.pos[0], 0, a.pos[1]], A.dmg, t) : { dmg: A.dmg };
          if (D.dmg > 0) push(tgt.id, 'tw_hurt', { dmg: D.dmg, src: a.name, srv: 1, from: [a.pos[0], 0, a.pos[1]], blocked: !!D.blocked, broke: !!D.broke });
          else push(tgt.id, 'cb_evade', { src: a.name });
        } else { tgt.ref.hp -= A.dmg; if (tgt.ref.hp <= 0) aiDown(ev, tgt.ref, null, t); }
      }
    } else if (!(tgt === null && gd < 3)) {
      a.wind = 0; // Part 21: out of reach — the swing is called off
      const step = Math.min(gd - (tgt ? A.reach * 0.8 : 2), A.speed * dt);
      if (step > 0) { a.pos[0] += ((goal[0] - a.pos[0]) / gd) * step; a.pos[1] += ((goal[1] - a.pos[1]) / gd) * step; }
    }
  }
  // capture point presence
  const on = { A: 0, B: 0 };
  for (const p of live) if (d2(p.pos, pt) <= TG.captureR) on[p.side]++;
  for (const S of ev.sides) for (const a of S.ai) if (!a.down && d2(a.pos, pt) <= TG.captureR) on[S.key]++;
  ev.on = on;
  if (ev.type === 'war') { if (on.A && !on.B) ev.score.A += dt; else if (on.B && !on.A) ev.score.B += dt; }
  else if (ev.type === 'claim') { if (on.A && !on.B) ev.hold.A += dt; }
  else if (on.B && !on.A) ev.hold.B += dt;
  // end conditions
  const aliveB = ev.sides[1].ai.filter((a) => !a.down).length;
  if (ev.type === 'claim') {
    if (!aliveB && ev.hold.A >= TG.claim.holdSecs) return finishEvent(ev, 'A', 'objectives complete');
    if (t >= ev.endAt) return finishEvent(ev, 'B', 'time ran out');
  } else if (ev.type === 'defend') {
    if (ev.hold.B >= TG.defend.holdSecs) return finishEvent(ev, 'B', 'the raiders held the capture point');
    if (!aliveB) return finishEvent(ev, 'A', 'all raiders defeated');
    if (t >= ev.endAt) return finishEvent(ev, 'A', 'the raiders withdrew');
  } else {
    if (ev.score.A >= TG.war.scoreToWin || ev.score.B >= TG.war.scoreToWin || t >= ev.endAt) {
      const w = ev.score.A > ev.score.B ? 'A' : ev.score.B > ev.score.A ? 'B' : null;
      return finishEvent(ev, w, t >= ev.endAt ? 'time is up' : 'score reached');
    }
  }
  // state for players in the event (2×/s)
  const r1 = (v) => Math.round(v * 10) / 10;
  roomBroadcast(r, 'tw', { id: ev.id, st: ev.status, left: Math.max(0, Math.round((ev.endAt - t) / 1000)), hold: { A: r1(ev.hold.A), B: r1(ev.hold.B) }, score: { A: r1(ev.score.A), B: r1(ev.score.B) }, on,
    ai: ev.sides.flatMap((S) => S.ai.map((a) => [a.id, S.key, r1(a.pos[0]), r1(a.pos[1]), Math.round((Math.max(0, a.hp) / a.maxHp) * 100), a.down ? 1 : 0, a.name, a.wind ? 1 : 0])), // Part 21: 1 = winding up a swing
    alive: { A: ev.sides[0].ai.filter((a) => !a.down).length, B: aliveB } });
}
function aiDown(ev, a, byPid, t) {
  a.hp = 0; a.down = ev.type === 'war' ? t + TG.war.respawnSecs * 1000 : Infinity;
  if (ev.type === 'war') { const other = a.side === 'A' ? 'B' : 'A'; ev.score[other] += TG.war.ko; }
  if (byPid && ev.part[byPid]) ev.part[byPid].kos++;
}
function grantBadge(pid, b) {
  const p = P(pid); if (!p) return false;
  p.terrBadges = p.terrBadges || [];
  if (p.terrBadges.includes(b)) return false;
  p.terrBadges.push(b);
  return true;
}
function finishEvent(ev, winKey, why) {
  if (ev.status === 'ended') return;
  const t = now(), Z = TZ.byId[ev.zone], z = zst(ev.zone), RW = TG.rewards;
  ev.status = 'ended';
  const A = ev.sides[0], B = ev.sides[1], cA = db.clans[A.clan], cB = B.clan && db.clans[B.clan];
  let res = winKey === 'A' ? 'win' : winKey === 'B' ? 'lose' : 'draw'; // from side A's point of view
  let text = '';
  const badgesFor = {};
  if (ev.type === 'claim') {
    if (res === 'win' && cA && !z.owner && clanZones(cA.id).length < TG.maxZones(cA.level)) {
      z.owner = cA.id; z.since = t; z.shield = t + TG.war.shieldHours * 3600000; z.weak = 0; z.nextRaid = t + TG.defend.firstAfterHours * 3600000;
      text = `${cA.name} claimed ${Z.name}`; zoneHist(ev.zone, `🚩 Claimed by ${cA.name} [${cA.tag}]`);
      badgesFor.A = ['tb_pioneer'];
    } else { if (res === 'win') res = 'lose', why = 'the zone could not be claimed (owned or no free expansion slot)'; z.failCd[A.clan] = t + TG.claim.cooldownMins * 60000; text = `${A.name} failed to claim ${Z.name} — ${why}`; zoneHist(ev.zone, `⚑ Claim attempt by ${A.name} failed`); }
  } else if (ev.type === 'defend') {
    if (res === 'win') { text = `${A.name} defended ${Z.name} from AI raiders`; zoneHist(ev.zone, `🛡 Defended by ${A.name}`); badgesFor.A = ['tb_warden']; }
    else { z.weak = t + TG.defend.weakHours * 3600000; z.shield = 0; text = `AI raiders overran ${Z.name} — production stops for ${TG.defend.weakHours} h and the zone is contested`; zoneHist(ev.zone, '🏴 Overrun by AI raiders (weakened)'); }
    z.nextRaid = t + TG.defend.everyHours * 3600000 * (0.8 + Math.random() * 0.4);
  } else {
    const war = terr().wars[ev.warId];
    if (res === 'win' && cA && z.owner === B.clan) { // attacker wins: control of the ZONE changes (never personal property)
      z.owner = cA.id; z.since = t; z.weak = 0; z.nextRaid = t + TG.defend.firstAfterHours * 3600000;
      text = `${A.name} won the war and took ${Z.name} from ${B.name}`; zoneHist(ev.zone, `⚔ Taken by ${A.name} from ${B.name}`);
      badgesFor.A = ['tb_warbanner'];
    } else if (res === 'lose') { text = `${B.name} held ${Z.name} against ${A.name}`; zoneHist(ev.zone, `⚔ ${B.name} repelled ${A.name}`); badgesFor.B = ['tb_warbanner']; z.weak = 0; }
    else { text = `The war for ${Z.name} between ${A.name} and ${B.name} ended in a draw`; zoneHist(ev.zone, `⚔ Draw: ${A.name} vs ${B.name}`); }
    z.shield = t + TG.war.shieldHours * 3600000;
    if (war) { war.status = 'ended'; war.result = res; war.ended = t; war.score = { A: Math.round(ev.score.A), B: Math.round(ev.score.B) }; }
    if (cA) cA.warCd = t + TG.war.cooldownMins * 60000;
  }
  // resource bonus for the winning clan (once, into clan storage)
  const winClan = res === 'win' ? cA : res === 'lose' && cB ? cB : null;
  if (winClan) {
    const bonus = {}; for (const [id, n] of Object.entries(TZ.res(ev.zone))) { const k = Math.max(1, Math.floor(n * RW.resources)); if (GD.ITEMS[id]) bonus[id] = k; }
    clanStorageSize(winClan);
    if (!H._storageAdd(winClan.storage, bonus)) clanAct(winClan, '⚠ Territory resource bonus skipped: clan storage is full');
  }
  for (const c of [cA, cB]) if (c) clanStorageSize(c);
  // rewards: only for verified participation, recorded once per player
  const pick = (key) => {
    const out = ev.type === 'claim' ? (key === 'A' ? (res === 'win' ? RW.claimWin : RW.claimTry) : null)
      : ev.type === 'defend' ? (key === 'A' ? (res === 'win' ? RW.defendWin : RW.defendLose) : null)
      : res === 'draw' ? RW.warDraw : (key === 'A') === (res === 'win') ? RW.warWin : RW.warLose;
    return out;
  };
  const rewards = {}, sides = {};
  for (const S of ev.sides) {
    const R = pick(S.key), c = S.clan && db.clans[S.clan];
    sides[S.key] = { clan: S.clan, name: S.name, tag: S.tag, color: S.color, players: Object.values(ev.part).filter((p) => p.side === S.key).length, ai: S.ai.length, score: Math.round(ev.score[S.key]), hold: Math.round(ev.hold[S.key]) };
    if (!R || !c) continue;
    const eligible = Object.entries(ev.part).filter(([, p]) => p.side === S.key && p.secs >= RW.minSecs);
    if (eligible.length && R.rep) { c.rep = (c.rep || 0) + R.rep; clanXp(c, R.rep * 2); }
    for (const [pid] of eligible) {
      const got = [];
      for (const b of badgesFor[S.key] || []) if (grantBadge(pid, b)) got.push(b);
      if (c && new Set(clanZones(c.id).map((zid) => TZ.byId[zid].island)).size >= 3 && grantBadge(pid, 'tb_archipelago')) got.push('tb_archipelago');
      rewards[pid] = { xp: R.xp, coins: R.coins, rep: R.rep, badges: got, cos: got.map((b) => TG.badgeCos[b]).filter(Boolean) };
    }
  }
  const entry = { id: ev.id, type: ev.type, zone: ev.zone, zoneName: Z.name, island: ev.island, at: t, result: res, why, text, sides, rewards, claims: [], winner: winKey ? sides[winKey].name : null };
  const T = terr();
  T.log.push(entry); if (T.log.length > 300) T.log.shift();
  delete T.events[ev.id];
  for (const c of [cA, cB]) if (c) { clanAct(c, `⚑ ${text}`); clanUpdate(c); }
  persist(); terrDirty();
  const r = evRoom(ev);
  const notify = new Set([...Object.keys(ev.part), ...(cA ? cA.members : []), ...(cB ? cB.members : [])]);
  for (const pid of notify) push(pid, 'tw_end', { id: ev.id, text, result: res, side: (evSide(ev, pid) || {}).key || null, winner: entry.winner, reward: rewards[pid] || null, why, type: ev.type });
  // close the event world shortly after so everyone sees the result
  setTimeout(() => {
    const rr = rooms.get(r.id);
    if (rr) for (const p of rr.players.slice()) { push(p.id, 'room', null); leaveRoom(p.id, 'event over'); }
    rooms.delete(r.id); delete db.worlds['t:' + ev.id]; tevents.delete(ev.id); persist();
  }, process.env.ISLAND_TEST === '1' ? 4000 : 15000);
}
function terrClanGone(cid) {
  const T = terr(), t = now();
  for (const [zid, z] of Object.entries(T.zones)) if (z.owner === cid) { z.owner = null; z.fac = []; z.weak = 0; z.shield = 0; zoneHist(zid, '🏳 Abandoned (clan disbanded)'); }
  for (const w of Object.values(T.wars)) if ((w.attacker === cid || w.defender === cid) && ['invited', 'scheduled'].includes(w.status)) { w.status = 'cancelled'; w.ended = t; }
  for (const ev of tevents.values()) if (ev.status !== 'ended' && ev.sides.some((S) => S.clan === cid)) finishEvent(ev, ev.sides[0].clan === cid ? 'B' : 'A', 'a clan disbanded');
  terrDirty();
}
// server restart: live events cannot be resumed — they are recorded as interrupted and claim supplies are refunded
(function terrRecover() {
  const T = terr();
  for (const e of Object.values(T.events || {})) {
    const c = db.clans[(e.sides[0] || {}).clan];
    if (e.type === 'claim' && e.supplies && c) H._storageAdd(c.storage, e.supplies);
    if (e.warId && T.wars[e.warId]) T.wars[e.warId].status = 'cancelled';
    T.log.push({ id: e.id, type: e.type, zone: e.zone, zoneName: (TZ.byId[e.zone] || {}).name, at: now(), result: 'interrupted', why: 'the server restarted', text: 'Event interrupted by a server restart — no ownership change' + (e.type === 'claim' ? ', supplies refunded' : ''), sides: Object.fromEntries((e.sides || []).map((S) => [S.key, { clan: S.clan, name: (db.clans[S.clan] || {}).name || 'AI' }])), rewards: {}, claims: [] });
  }
  T.events = {};
})();
/* ---------- production cycles (server-controlled, capped) ---------- */
function prodCycle(zid, force) {
  const z = zst(zid), t = now(), c = z.owner && db.clans[z.owner];
  if (!c) return null;
  const day = new Date(t).toISOString().slice(0, 10);
  if (z.prod.day !== day) { z.prod.day = day; z.prod.n = 0; }
  if (!force && t - z.prod.last < TG.prod.everyMins * 60000) return null;
  z.prod.last = t;
  if (z.weak > t) return { skipped: 'weakened' };
  if (z.prod.n >= TG.prod.perDay) return { skipped: 'daily limit' };
  const out = {};
  const add = (o, mul = 1) => { for (const [id, n] of Object.entries(o)) if (GD.ITEMS[id]) out[id] = (out[id] || 0) + Math.max(1, Math.round(n * mul)); };
  if (z.fac.includes('collect')) add(TZ.res(zid));
  if (z.fac.includes('farming')) add(TG.farmYield);
  z.prod.cycles = (z.prod.cycles || 0) + 1;
  if (z.fac.includes('repair') && z.prod.cycles % 2 === 0) add({ repair_kit: 1 });
  if (!Object.keys(out).length) return { skipped: 'no producing facility' };
  clanStorageSize(c);
  if (!H._storageAdd(c.storage, out)) { clanAct(c, `⚠ ${TZ.byId[zid].name}: production lost — clan storage is full`); return { skipped: 'storage full' }; }
  z.prod.n++;
  clanAct(c, `⛏ ${TZ.byId[zid].name} produced ${Object.entries(out).map(([id, n]) => `${n}× ${GD.ITEMS[id].name}`).join(', ')}`);
  return { items: out };
}
function territoryTick() {
  const t = now();
  for (const ev of tevents.values()) { try { evTick(ev, t, 0.5); } catch (e) { console.error('territory event error', e); } }
}
setInterval(territoryTick, 500);
function territorySlowTick() {
  const t = now(), T = terr();
  let changed = false;
  for (const w of Object.values(T.wars)) if (w.status === 'invited' && t > w.expires) { w.status = 'expired'; w.ended = t; changed = true; for (const cid of [w.attacker, w.defender]) if (db.clans[cid]) clanBroadcast(db.clans[cid], 'tw_war', warView(w)); }
  for (const [zid, z] of Object.entries(T.zones)) {
    if (!z.owner || !db.clans[z.owner]) continue;
    const r = prodCycle(zid, false);
    if (r && r.items) { changed = true; clanUpdate(db.clans[z.owner]); }
    // Part 17 integration: AI raids on owned zones (only while a clan member is online to defend)
    const c = db.clans[z.owner];
    if (z.nextRaid && t >= z.nextRaid && !evOfZone(zid) && !warOpen(zid) && !(z.weak > t) && c.members.some(online) && ![...tevents.values()].some((e) => e.type === 'defend' && e.sides[0].clan === c.id && e.status !== 'ended')) {
      startDefend(zid); changed = true;
    }
  }
  if (changed) persist();
}
setInterval(territorySlowTick, 60000);
function sideOf(c, key) { return { key, clan: c.id, name: c.name, tag: c.tag, color: c.logo.color, ai: [] }; }
function startDefend(zid) {
  const z = zst(zid), c = db.clans[z.owner];
  const ev = newEvent('defend', zid, [sideOf(c, 'A'), { key: 'B', clan: null, name: 'AI Raiders', tag: 'AI', color: '#8a2a2a', ai: [] }]);
  z.nextRaid = now() + TG.defend.everyHours * 3600000;
  clanBroadcast(c, 'notice', { text: `🏴 AI raiders are heading for ${TZ.byId[zid].name}! Join the defense from the Territory window (Y).` });
  return ev;
}
function warView(w) { return { ...w, zoneName: TZ.byId[w.zone].name, attackerInfo: clanBrief(w.attacker), defenderInfo: clanBrief(w.defender) }; }
function myClan(pid, roles) { const c = H._clanOf(pid, roles); c.rep = c.rep || 0; return c; }
Object.assign(H, {
  tw_state(conn) {
    const p = P(conn.pid), cid = p.clan && db.clans[p.clan] ? p.clan : null, c = cid && db.clans[cid], T = terr(), t = now();
    const zones = TZ.zones.map((Z) => { const z = zst(Z.id), ev = evOfZone(Z.id), w = warOpen(Z.id); return { id: Z.id, owner: clanBrief(z.owner), status: zoneStatus(Z.id, cid), since: z.since, shield: z.shield > t ? z.shield : 0, weak: z.weak > t ? z.weak : 0, fac: z.fac, event: ev ? ev.id : null, war: w ? w.id : null, cd: z.failCd && cid && z.failCd[cid] > t ? z.failCd[cid] : 0, hist: z.hist.slice(-8).reverse(), prod: { n: z.prod.n, max: TG.prod.perDay } }; });
    const mine = (e) => cid && e.sides && Object.values(e.sides).some((S) => S && S.clan === cid);
    const fac = {}; if (cid) for (const zid of clanZones(cid)) for (const f of zst(zid).fac) (fac[f] = fac[f] || []).push(zid);
    return {
      t, zones, cfg: { claim: TG.claim, war: TG.war, defend: TG.defend, rewards: TG.rewards, prod: TG.prod },
      clan: c ? { id: c.id, name: c.name, tag: c.tag, color: c.logo.color, level: c.level, rep: c.rep || 0, role: clanRole(c, conn.pid), zones: clanZones(cid), maxZones: TG.maxZones(c.level), home: { world: c.baseWorld, island: (db.worlds[c.baseWorld] || {}).island || 'desert' }, fac, storage: c.storage.length, warCd: c.warCd > t ? c.warCd : 0 } : null,
      events: [...tevents.values()].filter((e) => e.status !== 'ended').map((e) => evView(e, conn.pid)),
      wars: Object.values(T.wars).filter((w) => cid && (w.attacker === cid || w.defender === cid)).sort((a, b) => b.at - a.at).slice(0, 20).map(warView),
      log: T.log.filter((e) => mine(e) || !cid).slice(-30).reverse().map((e) => ({ ...e, rewards: undefined, myReward: e.rewards && e.rewards[conn.pid] ? { ...e.rewards[conn.pid], claimed: e.claims.includes(conn.pid) } : null })),
      recent: T.log.slice(-12).reverse().map((e) => ({ id: e.id, type: e.type, zoneName: e.zoneName, at: e.at, text: e.text, result: e.result })),
      badges: p.terrBadges || [],
      clans: Object.values(db.clans).map((k) => ({ ...clanBrief(k.id), zones: clanZones(k.id).length, rep: k.rep || 0 })).filter((k) => k.zones || k.id === cid).sort((a, b) => b.zones - a.zones || b.rep - a.rep).slice(0, 20),
    };
  },
  /* territory control mission on a NEUTRAL zone (leader only; supplies from clan storage) */
  tw_claim_start(conn, d) {
    const c = myClan(conn.pid, ['leader']), s = sessions.get(conn.pid), Z = TZ.byId[d.zone], t = now();
    if (!allow(s, 'tw_start', 4, 60000)) fail('Too many requests — wait a moment');
    if (!Z) fail('Unknown zone');
    const z = zst(Z.id);
    if (z.owner) fail(z.owner === c.id ? 'Your clan already controls this zone' : 'This zone belongs to another clan — it can only change hands through a clan war');
    if (evOfZone(Z.id) || warOpen(Z.id)) fail('Another territory event is already running here');
    if (z.failCd[c.id] > t) fail(`Your clan can retry this zone in ${Math.ceil((z.failCd[c.id] - t) / 60000)} min`);
    if (clanZones(c.id).length >= TG.maxZones(c.level)) fail(`No free expansion slot — clan level ${c.level} allows ${TG.maxZones(c.level)} zones`);
    if ([...tevents.values()].some((e) => e.status !== 'ended' && e.type === 'claim' && e.sides[0].clan === c.id)) fail('Your clan is already running a territory mission');
    const sup = TG.claim.supplies[Z.kind];
    if (!storeRemove(c.storage, sup)) fail(`Clan storage is missing supplies: ${missing(c.storage, sup)}`);
    const ev = newEvent('claim', Z.id, [sideOf(c, 'A'), { key: 'B', clan: null, name: 'AI Defenders', tag: 'AI', color: '#6a6a6a', ai: [] }], { supplies: sup });
    terr().events[ev.id] = evStore(ev);
    clanAct(c, `⚑ ${P(conn.pid).name} started a territory mission for ${Z.name}`);
    clanUpdate(c);
    clanBroadcast(c, 'notice', { text: `⚑ Territory mission: ${Z.name}. Join from the Territory window (Y)!` });
    return evView(ev, conn.pid);
  },
  tw_join(conn, d) {
    const ev = tevents.get(d.id), s = sessions.get(conn.pid);
    if (!ev || ev.status === 'ended') fail('This event has ended');
    const S = evSide(ev, conn.pid);
    if (!S) fail('Only members of the clans in this event can join');
    const r = evRoom(ev);
    const inRoom = r.players.some((p) => p.id === conn.pid);
    if (!inRoom && r.players.length + ev.sides.reduce((n, x) => n + x.ai.length, 0) >= TG.war.maxPlayers) fail('This event is full');
    if (s.room && s.room !== r.id) leaveRoom(conn.pid);
    if (!inRoom) r.players.push({ id: conn.pid, ready: true });
    if (!r.host || !r.players.some((p) => p.id === r.host)) r.host = conn.pid;
    s.room = r.id; s.pos = null; s.posT = null;
    ev.part[conn.pid] = ev.part[conn.pid] || { side: S.key, secs: 0, kos: 0, downUntil: 0, joined: now() };
    warBalance(ev);
    roomUpdate(r);
    roomBroadcast(r, 'notice', { text: `${P(conn.pid).name} joined the ${ev.type === 'war' ? 'war' : 'event'}` }, conn.pid);
    roomBroadcast(r, 'tw_ev', evView(ev, null));
    persist();
    return { room: roomView(r), world: worldSnapshot(worldFor(r.worldId), conn.pid), ev: evView(ev, conn.pid) };
  },
  tw_leave(conn) { const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room); if (r && r.mode === 'territory') leaveRoom(conn.pid, 'left the event'); return { ok: true }; },
  tw_get(conn, d) { const ev = tevents.get(d.id); if (!ev) fail('Event not found'); return evView(ev, conn.pid); },
  _evCtx(conn) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room), ev = r && r.tev && tevents.get(r.tev);
    if (!ev || ev.status !== 'active') fail('No active territory event');
    const pp = ev.part[conn.pid];
    if (!pp) fail('You are not part of this event');
    return { s, r, ev, pp };
  },
  tw_hit_ai(conn, d) {
    const { s, ev, pp } = H._evCtx(conn), t = now();
    if (!allow(s, 'tw_hit', 3, 1000)) fail('Too fast');
    if (pp.downUntil > t) fail('You are knocked out');
    let a = null;
    for (const S of ev.sides) if (S.key !== pp.side) a = a || S.ai.find((x) => x.id === d.id);
    if (!a || a.down) fail('Invalid target');
    if (!fresh(s, t) || d2([s.pos[0], s.pos[2]], a.pos) > TG.ai.playerHitReach + 1.5) fail('Too far away');
    if (d.move) { const A = cbAttack(s, clampStr(d.move, 8), t); a.hp -= Math.min(TG.ai.maxPlayerDmg, A.dmg); if (A.heavy) a.hitT = Math.max(a.hitT, CB.ai.stagger); a.wind = 0; } // Part 21: heavy hits stagger the fighter
    else a.hp -= Math.max(1, Math.min(TG.ai.maxPlayerDmg, Number(d.dmg) || 0));
    if (a.hp <= 0) aiDown(ev, a, conn.pid, t);
    return { hp: Math.max(0, Math.round((a.hp / a.maxHp) * 100)), down: !!a.down };
  },
  tw_hit(conn, d) {
    const { s, ev, pp, r } = H._evCtx(conn), t = now();
    if (ev.type !== 'war') fail('There are no enemy players in this event');
    if (!allow(s, 'tw_hit', 3, 1000)) fail('Too fast');
    const tp = ev.part[d.pid], ts = sessions.get(d.pid);
    if (!tp || tp.side === pp.side || !r.players.some((p) => p.id === d.pid)) fail('You can only fight the other clan in this war');
    if (pp.downUntil > t || tp.downUntil > t) fail('Invalid target');
    if (!fresh(s, t) || !fresh(ts, t) || Math.hypot(s.pos[0] - ts.pos[0], s.pos[2] - ts.pos[2]) > GD.DEFENSE.pvp.hitReach + 1.5) fail('Too far away');
    if (d.move) { // Part 21: server-decided hit
      const A = cbAttack(s, clampStr(d.move, 8), t); cbReach(s, ts, A.reach);
      const D = cbDefend(ts, s.pos, Math.min(TG.ai.maxPlayerDmg, A.dmg), t);
      if (D.dmg > 0) push(d.pid, 'tw_hurt', { dmg: D.dmg, src: P(conn.pid).name, by: conn.pid, arm: gearArmor(ts.gear), srv: 1, from: s.pos, blocked: !!D.blocked, broke: !!D.broke, heavy: A.heavy });
      else push(d.pid, 'cb_evade', { src: P(conn.pid).name });
      return { ok: true, dmg: D.dmg, blocked: !!D.blocked, dodged: !!D.dodged, broke: !!D.broke };
    }
    push(d.pid, 'tw_hurt', { dmg: Math.max(1, Math.min(TG.ai.maxPlayerDmg, Number(d.dmg) || 0)), src: P(conn.pid).name, by: conn.pid, arm: gearArmor(ts.gear) });
    return { ok: true };
  },
  tw_down(conn, d) {
    const { ev, pp } = H._evCtx(conn), t = now();
    if (pp.downUntil > t) return { ok: true };
    pp.downUntil = t + TG.war.respawnSecs * 1000;
    if (ev.type === 'war') { const other = pp.side === 'A' ? 'B' : 'A'; ev.score[other] += TG.war.ko; const by = d && ev.part[d.by]; if (by && by.side === other) by.kos++; }
    return { ok: true, back: TG.war.respawnSecs };
  },
  tw_claim(conn, d) {
    const e = terr().log.find((x) => x.id === d.id);
    if (!e) fail('Event not found');
    const R = e.rewards && e.rewards[conn.pid];
    if (!R) fail('No reward for you in this event (not enough verified participation)');
    if (e.claims.includes(conn.pid)) fail('Reward already claimed');
    e.claims.push(conn.pid);
    const p = P(conn.pid);
    if (R.cos && R.cos.length && p.cos) for (const id of R.cos) if (!p.cos.owned.includes(id)) p.cos.owned.push(id);
    persist();
    return R;
  },
  /* clan wars: leader declares on another clan's zone → their leader accepts or rejects */
  tw_war_declare(conn, d) {
    const c = myClan(conn.pid, ['leader']), s = sessions.get(conn.pid), Z = TZ.byId[d.zone], t = now();
    if (!allow(s, 'tw_war', 6, 60000)) fail('Too many requests — wait a moment');
    if (!Z) fail('Unknown zone');
    const z = zst(Z.id), D = z.owner && db.clans[z.owner];
    if (!D) fail('Neutral zones are claimed with a territory mission, not a war');
    if (D.id === c.id) fail('You cannot declare war on your own clan');
    if (z.shield > t && !(z.weak > t)) fail(`${Z.name} is protected for ${Math.ceil((z.shield - t) / 60000)} more min`);
    if (evOfZone(Z.id) || warOpen(Z.id)) fail('This zone is already contested');
    if (c.warCd > t) fail(`Your clan can declare another war in ${Math.ceil((c.warCd - t) / 60000)} min`);
    if (Object.values(terr().wars).some((w) => ['invited', 'scheduled', 'active'].includes(w.status) && [w.attacker, w.defender].some((x) => x === c.id || x === D.id))) fail('One of the clans is already in a war');
    if (c.level < TG.war.minClanLevel || D.level < TG.war.minClanLevel) fail(`Both clans need level ${TG.war.minClanLevel}+`);
    if (Math.abs(c.level - D.level) > TG.war.levelGap) fail(`Unfair match: clan levels differ by more than ${TG.war.levelGap}`);
    if (clanZones(c.id).length >= TG.maxZones(c.level)) fail('No free expansion slot for a new zone');
    const w = { id: rid('W', 6), attacker: c.id, defender: D.id, zone: Z.id, status: 'invited', at: t, expires: t + TG.war.inviteMins * 60000, by: conn.pid };
    terr().wars[w.id] = w;
    clanAct(c, `⚔ War declared on ${D.name} [${D.tag}] for ${Z.name}`); clanAct(D, `⚔ ${c.name} [${c.tag}] invited you to a war for ${Z.name}`);
    persist(); terrDirty();
    for (const k of [c, D]) clanBroadcast(k, 'tw_war', warView(w));
    push(D.leader, 'notice', { text: `⚔ ${c.name} [${c.tag}] challenges you for ${Z.name}. Accept or reject in the Territory window (Y).` });
    return warView(w);
  },
  tw_war_respond(conn, d) {
    const w = terr().wars[d.id], t = now();
    if (!w) fail('War not found');
    const D = myClan(conn.pid, ['leader']);
    if (w.defender !== D.id) fail('Only the challenged clan\'s leader can answer');
    if (w.status !== 'invited') fail('This invitation is no longer open');
    if (t > w.expires) { w.status = 'expired'; persist(); fail('This invitation has expired'); }
    const A = db.clans[w.attacker];
    if (!A) { w.status = 'cancelled'; persist(); fail('The other clan no longer exists'); }
    if (!d.accept) { w.status = 'rejected'; w.ended = t; clanAct(A, `⚔ ${D.name} rejected the war for ${TZ.byId[w.zone].name}`); clanAct(D, `⚔ You rejected ${A.name}'s war`); persist(); terrDirty(); for (const k of [A, D]) clanBroadcast(k, 'tw_war', warView(w)); return warView(w); }
    if (zst(w.zone).owner !== D.id || evOfZone(w.zone)) { w.status = 'cancelled'; persist(); fail('The zone changed hands — war cancelled'); }
    w.status = 'scheduled';
    const ev = newEvent('war', w.zone, [sideOf(A, 'A'), sideOf(D, 'B')], { warId: w.id });
    w.event = ev.id;
    terr().events[ev.id] = evStore(ev);
    clanAct(A, `⚔ ${D.name} accepted — the war for ${TZ.byId[w.zone].name} starts soon`); clanAct(D, `⚔ War accepted against ${A.name}`);
    persist();
    for (const k of [A, D]) { clanBroadcast(k, 'tw_war', warView(w)); clanBroadcast(k, 'notice', { text: `⚔ War for ${TZ.byId[w.zone].name}: ${A.name} vs ${D.name} — join from the Territory window (Y)` }); }
    return warView(w);
  },
  tw_war_cancel(conn, d) {
    const w = terr().wars[d.id], c = myClan(conn.pid, ['leader']);
    if (!w || w.attacker !== c.id || w.status !== 'invited') fail('You can only withdraw your own open invitation');
    w.status = 'cancelled'; w.ended = now();
    persist(); terrDirty();
    for (const cid of [w.attacker, w.defender]) if (db.clans[cid]) clanBroadcast(db.clans[cid], 'tw_war', warView(w));
    return warView(w);
  },
  /* facilities in an owned zone (leader only; cost from clan storage) */
  tw_facility(conn, d) {
    const c = myClan(conn.pid, ['leader']), Z = TZ.byId[d.zone], F = TG.facilities[d.type];
    if (!Z || !F) fail('Unknown zone or facility');
    const z = zst(Z.id);
    if (z.owner !== c.id) fail('Your clan does not control this zone');
    if (d.remove) {
      if (!z.fac.includes(d.type)) fail('No such facility here');
      z.fac = z.fac.filter((x) => x !== d.type);
      clanStorageSize(c);
      clanAct(c, `🏗 ${F.name} removed from ${Z.name}`);
    } else {
      if (evOfZone(Z.id)) fail('Not while the zone is contested');
      if (z.fac.includes(d.type)) fail('This zone already has one');
      if (z.fac.length >= TG.maxFacilities) fail(`A zone holds at most ${TG.maxFacilities} facilities`);
      if (!storeRemove(c.storage, F.cost)) fail(`Clan storage is missing: ${missing(c.storage, F.cost)}`);
      z.fac.push(d.type);
      clanStorageSize(c);
      clanAct(c, `🏗 ${P(conn.pid).name} built a ${F.name} in ${Z.name}`);
      zoneHist(Z.id, `🏗 ${F.name} built by ${c.name}`);
    }
    clanUpdate(c); terrDirty();
    return { fac: z.fac, storage: c.storage.length };
  },
});
if (process.env.ISLAND_TEST === '1') {
  H.test_tw_prod = (conn, d) => { const r = prodCycle(d.zone, true); const z = zst(d.zone); if (z.owner && db.clans[z.owner]) clanUpdate(db.clans[z.owner]); return r; };
  H.test_tw_raid = (conn, d) => { const z = zst(d.zone); if (!z.owner) fail('not owned'); return evView(startDefend(d.zone), conn.pid); };
  H.test_tw_state = (conn, d) => { const ev = tevents.get(d.id); return ev ? { status: ev.status, hold: ev.hold, score: ev.score, on: ev.on, part: ev.part, ai: ev.sides.map((S) => S.ai.map((a) => ({ id: a.id, pos: a.pos, hp: a.hp, down: a.down }))) } : null; };
  H.test_tw_give = (conn, d) => { const c = H._clanOf(conn.pid); if (!H._storageAdd(c.storage, d.items)) fail('full'); clanUpdate(c); return { ok: true }; };
  H.test_tw_point = (conn, d) => ({ point: TZ.point(d.zone), h: TZ.height(GD.ISLANDS.find((i) => i.id === TZ.byId[d.zone].island), TZ.point(d.zone)[0], TZ.point(d.zone)[2]) });
}

/* ======================= Part 19: NPC trading & NPC work in shared worlds =======================
   Camp NPCs are simulated by each client, so in a shared world the server is the referee for
   everything that changes shared state or value:
   - npc_trade: the trader, the item, the shared world stock (restocked daily) and the price are
     the server's; buying needs the last synced coin balance (Part 14 wallets live in the client
     profile, so the server tracks the balance it knows and adjusts it on every trade); every trade
     is recorded server-side (npc_trades)
   - npc_work: collectors finish a REAL resource node (the server marks it depleted, so it cannot be
     harvested twice) and fishers catch fish; output goes into a world storage the player may use,
     with a per-player, per-NPC daily cap from npcdata.js — nothing is created beyond those rules
   - npc_haul: a clan worker moves items from a world storage into the clan storage (no creation) */
const npcDay = () => new Date().toISOString().slice(0, 10);
const npcKnown = (id) => GD.NPC_DEFS.some((x) => x.id === id) || GD.NPC_SETTLERS.some((x) => x.id === id); // Part 19 settlers live in npcdata.js
const npcMul = () => (GD.GAME_CFG && GD.GAME_CFG.npcPrices) || 1;
/* Part 23/24: shops restock part of what was bought each day (not a full reset), buy prices rise as
   stock runs low, and sell prices fall the more of one item the traders took today (per world) */
function npcStock(w, npc) {
  w.npcStock = w.npcStock || {};
  let st = w.npcStock[npc];
  const list = GD.NPC_SHOP[npc] || [];
  if (!st) st = w.npcStock[npc] = { day: npcDay(), items: Object.fromEntries(list.map(([i, q]) => [i, q])), sold: {} };
  if (st.day !== npcDay()) {
    const days = Math.max(1, Math.round((Date.parse(npcDay()) - Date.parse(st.day)) / 86400000) || 1);
    GD.Econ.restock(st.items, list, days); st.day = npcDay(); st.sold = {};
  }
  st.sold = st.sold || {};
  return st;
}
function npcBuyUnit(npc, item, st) { const e = (GD.NPC_SHOP[npc] || []).find((x) => x[0] === item); return e ? Math.max(1, Math.round(GD.Econ.buyUnit(e[2], st ? st.items[item] ?? e[1] : e[1], e[1]) * npcMul())) : null; }
function npcSellUnit(npc, item, st) {
  if (!(GD.NPC_BUYS[npc] || []).includes(item) || GD.ItemDB.isQuest(item)) return null;
  const base = { shell: 5, gold: 50, map_piece: 40, ancient_relic: 120, iron_ore: 6, sulfur: 8, ...GD.FARM_SELL }[item] || Math.max(1, Math.round(GD.ItemDB.value(item) * 0.6));
  return Math.max(1, Math.round(GD.Econ.sellUnit(base, st ? st.sold[item] : 0) * (2 - npcMul())));
}
function farmLog(w, pid, res) {
  const L = (w.farmLog = w.farmLog || {}), e = (L[pid] = L[pid] || { harvested: 0, products: 0, meals: 0, items: {}, at: 0 });
  const g = res.give || {}, n = Object.values(g).reduce((a, b) => a + b, 0);
  if (!n) return;
  const st = res.stats || {};
  if (st.harvested) e.harvested += n; else if (st.meals_cooked) e.meals += n; else if (st.products || st.honey) e.products += n; else return;
  for (const k in g) e.items[k] = (e.items[k] || 0) + g[k];
  e.at = now();
}
function npcWorkDay(w) { if (!w.npcWork || w.npcWork.day !== npcDay()) w.npcWork = { day: npcDay(), n: {} }; return w.npcWork; }
Object.assign(H, {
  npc_stock(conn, d) {
    const { w } = H._world(conn, false), npc = clampStr(d.npc, 20);
    if (!GD.NPC_SHOP[npc]) fail('This NPC does not sell anything');
    const st = npcStock(w, npc), prices = {}, sells = {};
    for (const [i] of GD.NPC_SHOP[npc]) prices[i] = npcBuyUnit(npc, i, st);
    for (const i of GD.NPC_BUYS[npc] || []) { const u = npcSellUnit(npc, i, st); if (u) sells[i] = u; }
    return { npc, items: st.items, prices, sells };
  },
  npc_trade(conn, d) {
    const { w, r } = H._world(conn, false), s = sessions.get(conn.pid), p = P(conn.pid);
    if (!allow(s, 'npc_trade', 10, 10000)) fail('Too many trades — slow down');
    const npc = clampStr(d.npc, 20), item = String(d.item || ''), qty = Math.floor(Number(d.qty));
    if (!npcKnown(npc)) fail('Unknown trader');
    if (!GD.ITEMS[item]) fail('Unknown item');
    if (!(qty >= 1 && qty <= 99)) fail('Invalid amount');
    const st = npcStock(w, npc), sum = p.profile.summary || (p.profile.summary = {});
    let total;
    if (d.side === 'buy') {
      const unit = npcBuyUnit(npc, item, st);
      if (!unit) fail('Not for sale here');
      if ((st.items[item] || 0) < qty) fail(`Only ${st.items[item] || 0} in stock`);
      total = unit * qty;
      const known = isNum(sum.coins) ? sum.coins : Math.max(0, Math.floor(Number(d.coins) || 0));
      if (known < total) fail(`You need ${total} coins`);
      st.items[item] -= qty;
      sum.coins = known - total;
    } else if (d.side === 'sell') {
      const unit = npcSellUnit(npc, item, st);
      if (!unit) fail('This trader does not buy that');
      total = unit * qty;
      const max = ((GD.NPC_SHOP[npc] || []).find((x) => x[0] === item) || [])[1];
      if (item in st.items) st.items[item] = Math.min(max * 2, st.items[item] + qty);
      st.sold[item] = (st.sold[item] || 0) + qty;
      if (isNum(sum.coins)) sum.coins += total;
    } else fail('Invalid trade');
    p.npcTrades = p.npcTrades || [];
    p.npcTrades.unshift({ at: now(), world: w.id, npc, side: d.side, item, qty, total });
    if (p.npcTrades.length > 50) p.npcTrades.length = 50;
    persist();
    roomBroadcast(r, 'npc_stock', { npc, items: st.items }, conn.pid);
    return { total, stock: item in st.items ? st.items[item] : null };
  },
  npc_trades(conn) { return (P(conn.pid).npcTrades || []).slice(0, 50); },
  npc_work(conn, d) {
    const { w, r } = H._world(conn, false), s = sessions.get(conn.pid);
    if (!allow(s, 'npc_work', 6, 10000)) fail('Too fast');
    const npc = clampStr(d.npc, 20), prof = GD.NPC_PROFESSION_OF[npc], PR = prof && GD.NPC_PROFESSIONS[prof];
    if (!PR || !npcKnown(npc)) fail('Unknown worker');
    const W = npcWorkDay(w), key = conn.pid + ':' + npc, used = W.n[key] || 0, left = PR.cap - used;
    if (left <= 0) fail('Done for today (daily limit reached)');
    let slots = null;
    if (d.storage) {
      slots = w.storages[d.storage];
      if (!slots) fail('Storage not found');
      if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
    }
    let items;
    if (d.kind === 'collect') {
      if (PR.work !== 'collect') fail('This NPC is not a collector');
      if (!slots) fail('Assign a storage first');
      const id = clampStr(d.node, 24);
      if (!new RegExp('^' + PR.node + '_[0-9]+$').test(id)) fail(`That is not a ${PR.node}`);
      if (w.depleted[id]) fail('Already gathered by someone else');
      items = {};
      for (const [k, q] of Object.entries(GD.NPC_WORK_RULES.collect[PR.node])) items[k] = Math.min(q, left);
      if (!H._storageAdd(slots.map((x) => (x ? x.slice() : 0)), items)) fail('The storage is full');
      w.depleted[id] = now(); // the real node is used up for everyone; it regrows on the normal timer
      roomBroadcast(r, 'wop', { op: 'deplete', id, by: conn.pid }, conn.pid);
    } else if (d.kind === 'fish') {
      if (PR.work !== 'fish') fail('This NPC is not a fisher');
      items = { ...GD.NPC_WORK_RULES.fish };
    } else fail('Unknown work');
    let to = 'pantry';
    if (slots) {
      if (!H._storageAdd(slots, items)) fail('The storage is full');
      roomBroadcast(r, 'wop', { op: 'storage', id: d.storage, slots });
      to = 'storage';
    }
    W.n[key] = used + Object.values(items).reduce((a, b) => a + b, 0);
    persist();
    return { items, to, left: PR.cap - W.n[key] };
  },
  npc_haul(conn, d) {
    const { w, r } = H._world(conn, false), s = sessions.get(conn.pid), p = P(conn.pid);
    if (!allow(s, 'npc_haul', 3, 10000)) fail('Too fast');
    if (GD.NPC_PROFESSION_OF[clampStr(d.npc, 20)] !== 'clanworker') fail('Only a clan worker carries goods to the clan');
    const c = p.clan && db.clans[p.clan];
    if (!c) fail('You are not in a clan');
    const slots = w.storages[d.storage];
    if (!slots) fail('Storage not found');
    if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
    const W = npcWorkDay(w), key = 'haul:' + conn.pid;
    let left = Math.min(10, GD.NPC_WORK_RULES.haulPerDay - (W.n[key] || 0)), moved = 0;
    if (left <= 0) fail('Done for today (daily limit reached)');
    const got = {};
    for (let i = 0; i < slots.length && left > 0; i++) {
      const sl = slots[i];
      if (!sl || GD.ItemDB.isQuest(sl[0])) continue;
      const q = Math.min(sl[1], left);
      if (!H._storageAdd(c.storage, { [sl[0]]: q }, sl.length > 2 ? { [sl[0]]: sl[2] } : {})) break;
      H._storageTake(slots, i, q);
      got[sl[0]] = (got[sl[0]] || 0) + q; moved += q; left -= q;
    }
    W.n[key] = (W.n[key] || 0) + moved;
    if (moved) {
      c.donations = c.donations || {}; c.donations[conn.pid] = (c.donations[conn.pid] || 0) + moved;
      clanAct(c, `🏴 ${p.name}'s clan worker delivered ${Object.entries(got).map(([k, q]) => `${q}× ${GD.ITEMS[k].name}`).join(', ')}`);
      clanUpdate(c);
      roomBroadcast(r, 'wop', { op: 'storage', id: d.storage, slots });
    }
    persist();
    return { moved, items: got, left: GD.NPC_WORK_RULES.haulPerDay - W.n[key] };
  },
  /* ---------- Part 23/24: player marketplace (server escrow + mailbox) ----------
     Listing: the items leave the seller first (taken from a world storage here on the server, or — for the
     bag, which lives on the client like everywhere else in the game — removed by the client right after this
     confirms, the same rule as clan donations). Buying: coins come out of the balance the server knows, the
     items go to the buyer's mailbox, the coins (minus the fee) to the seller's mailbox. Every write needs a
     transaction id, and a repeated id changes nothing (no double buys, no double claims). */
  market_list(conn, d) {
    marketSweep();
    const M = marketDb(), q = clampStr(d.q || '', 30).toLowerCase(), p = P(conn.pid);
    let L = M.listings.filter((x) => x.seller !== conn.pid);
    if (q) L = L.filter((x) => x.item.includes(q) || GD.ITEMS[x.item].name.toLowerCase().includes(q));
    if (d.cat) L = L.filter((x) => GD.ITEMS[x.item].category === d.cat);
    L.sort(d.sort === 'new' ? (a, b) => b.at - a.at : (a, b) => a.price - b.price);
    const mail = mailOf(conn.pid);
    return { listings: L.slice(0, 100), mine: M.listings.filter((x) => x.seller === conn.pid), mail: { items: mail.items, coins: mail.coins }, fee: GD.ECON.market.fee, max: GD.ECON.market.maxListings, coins: (p.profile.summary || {}).coins };
  },
  market_create(conn, d) {
    const s = sessions.get(conn.pid), p = P(conn.pid);
    if (!allow(s, 'market', 10, 10000)) fail('Too fast — slow down');
    return txOnce(p, d.tx, () => {
      marketSweep();
      const M = marketDb(), item = String(d.item || ''), qty = Math.floor(Number(d.qty)), price = Math.floor(Number(d.price));
      if (!GD.ITEMS[item] || !GD.Econ.canList(item)) fail('That item cannot be sold on the market');
      if (!(qty >= 1 && qty <= GD.ECON.market.maxQty)) fail(`List 1–${GD.ECON.market.maxQty} at a time`);
      const [lo, hi] = GD.Econ.priceBounds(item);
      if (!(price >= lo && price <= hi)) fail(`Price per item must be ${lo}–${hi} coins`);
      if (M.listings.filter((x) => x.seller === conn.pid).length >= GD.ECON.market.maxListings) fail(`You can have ${GD.ECON.market.maxListings} listings at once`);
      let fr = 100, src = 'bag';
      if (d.from === 'storage') {
        const { w, r } = H._world(conn, false);
        const slots = w.storages[d.storage];
        if (!slots) fail('Storage not found');
        if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
        H._decay(w, d.storage);
        const sl = slots[Math.floor(d.index)];
        if (!sl || sl[0] !== item || sl[1] < qty) fail('That storage slot does not hold that many');
        const out = H._storageTake(slots, d.index, qty);
        fr = out.taken[3] ?? 100; src = 'storage';
        roomBroadcast(r, 'wop', { op: 'storage', id: d.storage, slots });
      } else {
        H._validItems({ [item]: qty });
        if (GD.PERISH[item]) fr = Math.max(1, Math.min(100, Number(d.fr) || 100));
      }
      const L = { id: 'M' + (++M.seq).toString(36) + rid('', 3), seller: conn.pid, sellerName: p.name, item, qty, qty0: qty, price, fr, at: now(), exp: now() + GD.ECON.market.hours * 3600000, src };
      M.listings.push(L);
      marketLog(conn.pid, { type: 'listed', item, qty, price });
      persist();
      return { ok: true, listing: L };
    });
  },
  market_buy(conn, d) {
    const s = sessions.get(conn.pid), p = P(conn.pid);
    if (!allow(s, 'market', 10, 10000)) fail('Too fast — slow down');
    return txOnce(p, d.tx, () => {
      marketSweep();
      const M = marketDb(), L = M.listings.find((x) => x.id === String(d.id || ''));
      if (!L) fail('That listing is gone (sold or expired)');
      if (L.seller === conn.pid) fail('That is your own listing');
      const qty = Math.floor(Number(d.qty));
      if (!(qty >= 1 && qty <= L.qty)) fail(`Only ${L.qty} left`);
      const total = L.price * qty, sum = knownCoins(p);
      if (sum.coins < total) fail(`You need ${total} coins (the server has ${sum.coins} for you)`);
      const fee = GD.Econ.fee(total);
      sum.coins -= total;
      L.qty -= qty;
      mailAdd(conn.pid, { [L.item]: qty }, 0, `Bought ${qty}× ${GD.ITEMS[L.item].name} from ${L.sellerName}`, { [L.item]: L.fr });
      mailAdd(L.seller, {}, total - fee, `Sold ${qty}× ${GD.ITEMS[L.item].name} to ${p.name} for ${total} (fee ${fee})`);
      marketLog(conn.pid, { type: 'bought', item: L.item, qty, price: L.price, total, other: L.sellerName });
      marketLog(L.seller, { type: 'sold', item: L.item, qty, price: L.price, total, fee, other: p.name });
      if (L.qty <= 0) M.listings = M.listings.filter((x) => x !== L);
      persist();
      return { ok: true, total, coins: sum.coins, item: L.item, qty };
    });
  },
  market_cancel(conn, d) {
    const p = P(conn.pid);
    return txOnce(p, d.tx, () => {
      const M = marketDb(), L = M.listings.find((x) => x.id === String(d.id || '') && x.seller === conn.pid);
      if (!L) fail('Listing not found');
      M.listings = M.listings.filter((x) => x !== L);
      mailAdd(conn.pid, { [L.item]: L.qty }, 0, `Listing cancelled: ${L.qty}× ${GD.ITEMS[L.item].name} returned`, { [L.item]: L.fr });
      marketLog(conn.pid, { type: 'cancelled', item: L.item, qty: L.qty });
      persist();
      return { ok: true };
    });
  },
  market_mailbox(conn) { marketSweep(); const m = mailOf(conn.pid); return { items: m.items, frs: m.frs, coins: m.coins, log: m.log.slice(0, 30) }; },
  /* the client says which items it has room for; those (and all coins) leave the mailbox exactly once */
  market_claim(conn, d) {
    const p = P(conn.pid);
    return txOnce(p, d.tx, () => {
      const m = mailOf(conn.pid), items = {}, frs = {};
      const want = d.items && typeof d.items === 'object' ? d.items : m.items;
      for (const k in want) {
        const q = Math.min(m.items[k] || 0, Math.floor(Number(want[k])) || 0);
        if (q <= 0) continue;
        items[k] = q; if (GD.PERISH[k]) frs[k] = m.frs[k] ?? 100;
        m.items[k] -= q; if (!m.items[k]) { delete m.items[k]; delete m.frs[k]; }
      }
      const coins = d.coins === false ? 0 : m.coins;
      m.coins -= coins;
      if (coins) { const sum = p.profile.summary || (p.profile.summary = {}); if (isNum(sum.coins)) sum.coins += coins; }
      persist();
      return { items, frs, coins };
    });
  },
  market_history(conn) { return (P(conn.pid).marketLog || []).slice(0, 100); },
  market_prices(conn, d) {
    const item = String(d.item || '');
    if (!GD.ITEMS[item]) fail('Unknown item');
    const L = marketDb().listings.filter((x) => x.item === item), [lo, hi] = GD.Econ.priceBounds(item);
    return { item, value: GD.Econ.value(item), min: lo, max: hi, cheapest: L.length ? Math.min(...L.map((x) => x.price)) : null, listed: L.reduce((n, x) => n + x.qty, 0) };
  },
  /* ---------- Parts 25/26: dynamic exploration missions (validated, tracked and paid here) ---------- */
  xm_accept(conn, d) {
    const s = sessions.get(conn.pid), X = xmOf(conn.pid), p = P(conn.pid);
    if (!allow(s, 'xm', 12, 60000)) fail('Too fast');
    const m = d.m || {};
    const err = GD.XMission.valid(m);
    if (err) fail(err);
    const T = GD.XM_TEMPLATES[m.tpl];
    if (T.sp) fail('This expedition is single-player only (island travel)');
    if ((p.profile.level || 1) < T.minLevel) fail(`Needs level ${T.minLevel}`);
    X.active = X.active.filter((a) => !a.claimed);
    if (X.active.length >= GD.XM.active) fail(`You can run ${GD.XM.active} exploration missions at a time`);
    const key = m.tpl + ':' + (m.target || m.item || '');
    if (X.active.some((a) => a.key === key)) fail('You already have this mission');
    const goal = Math.floor(m.goal), shared = !!d.shared;
    const rec = { id: rid('X', 8), key, tpl: m.tpl, target: m.target ? clampStr(m.target, 40) : undefined, targetName: m.targetName ? clampStr(m.targetName, 40) : undefined, item: m.item, goal, island: m.island ? clampStr(m.island, 20) : undefined, type: m.type ? clampStr(m.type, 20) : undefined, at: now(), progress: 0,
      base: T.kind === 'count' ? X.disc : T.kind === 'dig' ? X.dug : 0, reward: GD.XMission.reward(m.tpl, p.profile.level, goal, shared) };
    if (shared) {
      const sess = sessions.get(conn.pid), r = sess.room && rooms.get(sess.room), w = xmWorld(r);
      if (!w) fail('Share expeditions from inside a shared world');
      w.xm = (w.xm || []).filter((x) => x.progress < x.goal || x.participants.length);
      if (w.xm.length >= 12) fail('This world already has 12 shared expeditions');
      const sm = { id: rec.id, tpl: rec.tpl, target: rec.target, targetName: rec.targetName, item: rec.item, goal, island: rec.island, type: rec.type, by: conn.pid, byName: p.name, participants: [conn.pid], progress: 0, at: now() };
      w.xm.push(sm); rec.shared = sm.id;
      roomBroadcast(r, 'notice', { text: `🧭 ${p.name} shared an expedition: ${T.name} (Expedition journal → join)` });
    }
    X.active.push(rec);
    persist();
    return { id: rec.id, reward: rec.reward, shared };
  },
  xm_progress(conn, d) { // collection / sightings: client-held items, so the server caps and rate-limits the reports
    const s = sessions.get(conn.pid), X = xmOf(conn.pid);
    if (!allow(s, 'xmp', 20, 60000)) fail('Too fast');
    const m = X.active.find((a) => a.id === String(d.id || '') && !a.claimed);
    if (!m) fail('Mission not found');
    const k = GD.XM_TEMPLATES[m.tpl].kind;
    if (!['collect', 'observe'].includes(k)) return { progress: xmProgress(conn.pid, m) };
    const n = Math.max(0, Math.min(m.goal, Math.floor(Number(d.n) || 0)));
    if (m.shared) { const sm = xmSharedFind(m.shared); if (sm) { const mine = (sm.contrib = sm.contrib || {}); const add = Math.max(0, n - (mine[conn.pid] || 0)); mine[conn.pid] = Math.max(mine[conn.pid] || 0, n); sm.progress = Math.min(sm.goal, sm.progress + add); xmPushShared(sm); } }
    else m.progress = Math.max(m.progress || 0, n);
    persist();
    return { progress: xmProgress(conn.pid, m) };
  },
  xm_claim(conn, d) {
    const p = P(conn.pid), X = xmOf(conn.pid);
    return txOnce(p, d.tx, () => {
      const m = X.active.find((a) => a.id === String(d.id || ''));
      if (!m) fail('Mission not found');
      if (m.claimed) fail('Reward already claimed');
      if (xmProgress(conn.pid, m) < m.goal) fail('Not complete yet (checked by the server)');
      m.claimed = now();
      X.claimed.push(m.id); if (X.claimed.length > 300) X.claimed = X.claimed.slice(-300);
      X.active = X.active.filter((a) => !a.claimed || now() - a.claimed < 3600000);
      persist();
      return { ok: true, reward: m.reward };
    });
  },
  xm_abandon(conn, d) { const X = xmOf(conn.pid); X.active = X.active.filter((a) => a.id !== String(d.id || '') || a.claimed); persist(); return { ok: true }; },
  xm_list(conn) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room), w = xmWorld(r), p = P(conn.pid);
    if (!w) return [];
    return (w.xm || []).filter((sm) => sm.progress < sm.goal || sm.participants.includes(conn.pid)).map((sm) => ({ id: sm.id, tpl: sm.tpl, target: sm.target, targetName: sm.targetName, item: sm.item, goal: sm.goal, island: sm.island, type: sm.type, byName: sm.byName, participants: sm.participants.length, progress: sm.progress, joined: sm.participants.includes(conn.pid), reward: GD.XMission.reward(sm.tpl, p.profile.level, sm.goal, true) }));
  },
  xm_join(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room), w = xmWorld(r), X = xmOf(conn.pid), p = P(conn.pid);
    const sm = w && (w.xm || []).find((x) => x.id === String(d.id || ''));
    if (!sm) fail('Shared expedition not found in this world');
    if (sm.participants.includes(conn.pid)) fail('You already joined');
    if (sm.progress >= sm.goal) fail('Already completed');
    X.active = X.active.filter((a) => !a.claimed);
    if (X.active.length >= GD.XM.active) fail(`You can run ${GD.XM.active} exploration missions at a time`);
    if (sm.participants.length >= 20) fail('Full');
    sm.participants.push(conn.pid);
    const rec = { id: sm.id, key: sm.tpl + ':' + (sm.target || sm.item || ''), tpl: sm.tpl, target: sm.target, item: sm.item, goal: sm.goal, island: sm.island, at: now(), progress: 0, base: 0, shared: sm.id, reward: GD.XMission.reward(sm.tpl, p.profile.level, sm.goal, true) };
    X.active.push(rec);
    xmPushShared(sm);
    persist();
    return { ok: true, reward: rec.reward };
  },
  /* buried treasure: each site pays once per player and world; the loot is rolled here, not on the client */
  treasure_claim(conn, d) {
    const s = sessions.get(conn.pid), r = s.room && rooms.get(s.room), p = P(conn.pid);
    if (!r || r.status !== 'in_game') fail('Not in a shared world');
    if (!allow(s, 'treasure', 6, 60000)) fail('Too fast');
    return txOnce(p, d.tx, () => {
      const site = clampStr(d.site, 30);
      if (!/^[a-z]+_ts?\d$/.test(site)) fail('Unknown treasure site');
      const X = xmOf(conn.pid), key = (r.worldId || r.id) + ':' + site;
      X.treasure = X.treasure || {};
      if (X.treasure[key]) fail('You already dug up this treasure');
      X.treasure[key] = now();
      X.dug++;
      const sea = /_ts\d$/.test(site), isl = site.split('_')[0];
      const items = GD.Loot.roll(sea ? 'treasure_sea' : 'treasure_land', { island: isl });
      const coins = 60 + Math.floor(Math.random() * 60) + (GD.ISLAND_TIER[isl] || 0) * 30;
      const owned = (p.profile.cosOwned || []);
      const avail = GD.XCOSMETICS.filter((id) => !owned.includes(id));
      const cosmetic = avail.length && Math.random() < 0.25 ? avail[Math.floor(Math.random() * avail.length)] : null;
      const w = xmWorld(r);
      if (w) for (const sm of w.xm || []) if (sm.participants.includes(conn.pid) && GD.XM_TEMPLATES[sm.tpl].kind === 'dig' && sm.progress < sm.goal) { sm.progress++; xmPushShared(sm); }
      persist();
      return { items, coins, cosmetic };
    });
  },
  /* clan expedition: officers start it; members' discoveries (any shared world) count until the deadline */
  clan_xevent(conn, d) {
    const c = H._clanOf(conn.pid), role = clanRole(c, conn.pid), CX = GD.CLAN_XEVENT, ev = c.xev;
    if (d.op === 'start') {
      if (role === 'member') fail('Only officers and the leader can start a clan expedition');
      if (ev && !ev.done && ev.end > now()) fail('A clan expedition is already running');
      if (ev && now() - ev.start < CX.cooldownMin * 60000) fail('Wait a little before the next clan expedition');
      c.xev = { id: rid('CX', 6), start: now(), end: now() + CX.minutes * 60000, goal: CX.goal, progress: 0, contrib: {}, names: {}, claimed: {}, done: false };
      clanAct(c, `🧭 ${P(conn.pid).name} started a clan expedition: discover ${CX.goal} places in ${CX.minutes} minutes!`);
      clanBroadcast(c, 'notice', { text: `🧭 Clan expedition started — discover ${CX.goal} places together!` });
      clanUpdate(c); persist();
      return { ok: true };
    }
    if (d.op === 'claim') {
      const p = P(conn.pid);
      return txOnce(p, d.tx, () => {
        if (!ev || !ev.done) fail('The clan expedition is not complete');
        if (!ev.contrib[conn.pid]) fail('Only members who discovered something can claim');
        if (ev.claimed[conn.pid]) fail('Already claimed');
        ev.claimed[conn.pid] = now(); persist();
        return { ok: true, reward: CX.reward, key: ev.id + ':' + conn.pid };
      });
    }
    const cd = ev ? Math.max(0, ev.start + CX.cooldownMin * 60000 - now()) : 0;
    return { role, cooldown: ev && (ev.done || ev.end <= now()) ? cd : 0, event: ev && (ev.end > now() || ev.done) ? { goal: ev.goal, progress: ev.progress, end: ev.end, done: ev.done, names: ev.names, mine: !!ev.contrib[conn.pid], claimed: !!ev.claimed[conn.pid] } : null };
  },
  /* ---------- Part 23/24: clan economy ---------- */
  clan_request_take(conn, d) {
    const c = H._clanOf(conn.pid), p = P(conn.pid);
    const item = String(d.item || ''), qty = Math.floor(Number(d.qty));
    if (!GD.ITEMS[item] || !(qty >= 1 && qty <= 200)) fail('Invalid request');
    const have = c.storage.reduce((n, x) => n + (x && x[0] === item ? x[1] : 0), 0);
    if (have < qty) fail(`The clan storage has ${have}× ${GD.ITEMS[item].name}`);
    c.takeReqs = c.takeReqs || [];
    if (c.takeReqs.filter((q) => q.pid === conn.pid).length >= 5) fail('You already have 5 open requests');
    if (c.takeReqs.length >= GD.ECON.clan.requests) fail('Too many open requests in the clan');
    const q = { id: rid('Q', 6), pid: conn.pid, name: p.name, item, qty, note: clampStr(d.note || '', 80), at: now() };
    c.takeReqs.push(q);
    clanAct(c, `📝 ${p.name} asks for ${qty}× ${GD.ITEMS[item].name}`);
    clanUpdate(c);
    return { ok: true, request: q };
  },
  clan_approve(conn, d) {
    const c = H._clanOf(conn.pid, ['leader', 'officer']), me = P(conn.pid);
    c.takeReqs = c.takeReqs || [];
    const q = c.takeReqs.find((x) => x.id === String(d.id || ''));
    if (!q) fail('Request not found');
    c.takeReqs = c.takeReqs.filter((x) => x !== q);
    if (d.ok) {
      if (!c.members.includes(q.pid)) { clanUpdate(c); fail('That player left the clan'); }
      let left = q.qty, fr = 0;
      const have = c.storage.reduce((n, x) => n + (x && x[0] === q.item ? x[1] : 0), 0);
      if (have < q.qty) { clanUpdate(c); fail(`Only ${have} left in the clan storage — request closed`); }
      for (let i = 0; i < c.storage.length && left > 0; i++) { const x = c.storage[i]; if (!x || x[0] !== q.item) continue; const t = Math.min(left, x[1]); fr += (x[3] ?? 100) * t; H._storageTake(c.storage, i, t); left -= t; }
      mailAdd(q.pid, { [q.item]: q.qty }, 0, `Clan ${c.name}: ${me.name} approved ${q.qty}× ${GD.ITEMS[q.item].name}`, { [q.item]: fr / q.qty });
      clanLedger(c, q.pid, 'withdraw', { [q.item]: q.qty }); c.ledger[c.ledger.length - 1].by = me.name;
      clanAct(c, `✅ ${me.name} approved ${q.qty}× ${GD.ITEMS[q.item].name} for ${q.name}`);
    } else clanAct(c, `✖ ${me.name} declined ${q.name}'s request`);
    clanUpdate(c);
    return { ok: true };
  },
  clan_treasury(conn, d) {
    const c = H._clanOf(conn.pid), p = P(conn.pid), role = clanRole(c, conn.pid);
    return txOnce(p, d.tx, () => {
      const amt = Math.floor(Number(d.coins));
      if (!(amt >= 1 && amt <= GD.ECON.clan.treasuryMax)) fail('Invalid amount');
      c.treasury = c.treasury || 0;
      if (d.op === 'deposit') {
        const sum = knownCoins(p);
        if (sum.coins < amt) fail(`You have ${sum.coins} coins`);
        if (c.treasury + amt > GD.ECON.clan.treasuryMax) fail('The treasury is full');
        sum.coins -= amt; c.treasury += amt;
        c.donations[conn.pid] = (c.donations[conn.pid] || 0) + Math.ceil(amt / 10);
        clanLedger(c, conn.pid, 'coins_in', null, amt);
        clanAct(c, `🪙 ${p.name} added ${amt} coins to the treasury`);
        clanUpdate(c);
        return { ok: true, coins: sum.coins, treasury: c.treasury };
      }
      if (d.op === 'pay') {
        if (role !== 'leader') fail('Only the clan leader can pay out of the treasury');
        const to = String(d.to || conn.pid);
        if (!c.members.includes(to)) fail('Not a clan member');
        if (c.treasury < amt) fail(`The treasury has ${c.treasury} coins`);
        c.treasury -= amt;
        mailAdd(to, {}, amt, `Clan ${c.name}: ${amt} coins from the treasury (by ${p.name})`);
        clanLedger(c, to, 'coins_out', null, amt); c.ledger[c.ledger.length - 1].by = p.name;
        clanAct(c, `🪙 ${p.name} paid ${amt} coins to ${P(to).name}`);
        clanUpdate(c);
        return { ok: true, treasury: c.treasury };
      }
      fail('Invalid operation');
    });
  },
  /* Part 23/24: NPC farmer / rancher in shared worlds. The server picks nothing for the NPC, but checks
     everything it does: a known farmer or rancher, a daily cap per player and NPC, a storage the player may
     use, a farm structure within 30 m of it, and every input comes OUT of that storage (seeds, feed, water
     bottles) and every output goes INTO it. The farm rules are the same pure Farm.apply the players use. */
  npc_farm(conn, d) {
    const { w, r } = H._world(conn, false), s = sessions.get(conn.pid);
    if (!allow(s, 'npc_farm', 8, 10000)) fail('Too fast');
    const npc = clampStr(d.npc, 20), prof = GD.NPC_PROFESSION_OF[npc], PR = prof && GD.NPC_PROFESSIONS[prof];
    if (!PR || !npcKnown(npc) || !['farm', 'ranch'].includes(PR.work)) fail('This NPC does not do farm work');
    if (!canBuild(w, conn.pid)) fail('You need building permission to have farm work done in this world');
    const W = npcWorkDay(w), key = conn.pid + ':' + npc, used = W.n[key] || 0;
    if (used >= PR.cap) fail('Done for today (daily limit reached)');
    const slots = w.storages[d.storage];
    if (!slots) fail('Assign a storage first');
    if (!canUseStorage(w, conn.pid, d.id)) fail('You do not have permission to use this storage');
    const host = w.structures.find((o) => o.id === d.storage), st = w.structures.find((o) => o.id === d.id);
    if (!host || !st || !st.farm) fail('Farm structure not found');
    if (Math.hypot(host.pos[0] - st.pos[0], host.pos[2] - st.pos[2]) > 30) fail('Too far from the assigned storage (30 m)');
    if ((w.farmMode || 'shared') === 'private' && st.owner !== conn.pid && worldRole(w, conn.pid) !== 'owner') fail('Private farm — only its owner can have it worked');
    const op = String(d.op || ''), farmOps = { farm: ['harvest', 'water', 'plant'], ranch: ['collect', 'feed', 'trough', 'clean'] }[PR.work];
    if (!farmOps.includes(op)) fail(`A ${prof} does not do that`);
    H._decay(w, d.storage);
    const have = (id) => slots.reduce((n, x) => n + (x && x[0] === id ? x[1] : 0), 0);
    const args = { cell: Math.floor(d.cell) || 0 };
    if (op === 'plant') {
      const cell = st.farm.cells && st.farm.cells[args.cell];
      args.seed = Object.values(GD.CROPS).map((C) => C.seed).find((sd) => have(sd) > 0);
      if (!args.seed) fail('No seeds in the assigned storage');
      if (!cell) fail('No such spot');
    } else if (op === 'water') { if (!have('bottle_clean')) fail('No clean water bottles in the assigned storage'); args.units = 1; }
    else if (op === 'feed') { args.item = Object.keys(GD.FEEDS).find((k) => have(k) > 0); if (!args.item) fail('No animal feed in the assigned storage'); args.qty = Math.min(4, have(args.item)); }
    else if (op === 'trough') { args.units = Math.min(4, have('bottle_clean')); args.src = 'bottle'; if (!args.units) fail('No clean water bottles in the assigned storage'); }
    else if (op === 'collect') {
      const an = st.farm.animals && st.farm.animals.find((x) => x.id === String(d.aid || '')) || (st.farm.animals || []).find((x) => x.ready >= 1);
      if (!an) fail('Nothing to collect');
      const A = GD.FARM_ANIMALS[an.kind];
      args.aid = an.id; args.hasTool = !A.tool || have(A.tool) > 0; args.hasNeed = !A.needs || have(A.needs) > 0;
    }
    farmCatchUp(w, r);
    // dry run on copies: nothing changes unless the storage can pay for the inputs and hold the outputs
    const sim = JSON.parse(JSON.stringify(st)), simSlots = slots.map((x) => (x ? x.slice() : 0));
    const ctx = { all: w.structures.map((o) => (o === st ? sim : o)), rand: Math.random, hours: now() / 30000, island: w.island };
    const res = GD.Farm.apply(sim, op, args, ctx);
    if (res.err) fail(res.err);
    if (op === 'water') { res.take = { bottle_clean: 1 }; res.give = { ...(res.give || {}), bottle_empty: 1 }; }
    for (const k in res.take || {}) {
      let q = res.take[k];
      for (let i = 0; i < simSlots.length && q > 0; i++) if (simSlots[i] && simSlots[i][0] === k) { const t = Math.min(q, simSlots[i][1]); simSlots[i][1] -= t; q -= t; if (!simSlots[i][1]) simSlots[i] = 0; }
      if (q > 0) fail(`Not enough ${GD.ITEMS[k].name} in the storage`);
    }
    if (Object.keys(res.give || {}).length && !H._storageAdd(simSlots, res.give, {}, res.fr || {})) fail('Blocked: the assigned storage is full');
    st.farm = sim.farm;
    for (let i = 0; i < slots.length; i++) slots[i] = simSlots[i];
    W.n[key] = used + 1;
    farmLog(w, conn.pid, res);
    persist();
    roomBroadcast(r, 'wop', { op: 'farm', id: st.id, farm: st.farm, by: conn.pid });
    roomBroadcast(r, 'wop', { op: 'storage', id: d.storage, slots });
    const gv = Object.entries(res.give || {}).filter(([k]) => k !== 'bottle_empty');
    const msg = gv.length ? `Stored ${gv.map(([k, v]) => `${v}× ${GD.ITEMS[k].name}`).join(', ')} (server)` : { water: 'Watered a crop (1 bottle from storage)', plant: `Planted ${GD.ITEMS[args.seed].name}`, feed: 'Filled a feeder from the storage', trough: 'Filled a trough from the storage', clean: 'Cleaned a pen' }[op] || 'Done';
    return { ok: true, farm: st.farm, give: res.give, take: res.take, left: PR.cap - W.n[key], msg };
  },
  /* Part 23/24: farm production overview for a world (everyone who can see the world; clan farms show each member) */
  farm_stats(conn) {
    const { w } = H._world(conn, false);
    const L = w.farmLog || {}, rows = Object.entries(L).map(([pid, e]) => ({ pid, name: (db.players[pid] && db.players[pid].name) || pid, ...e })).sort((a, b) => b.harvested + b.products + b.meals - (a.harvested + a.products + a.meals));
    const tot = { plots: 0, crops: 0, ready: 0, animals: 0, products: 0, cook: 0 };
    for (const o of w.structures) {
      const f = o.farm; if (!f) continue;
      if (f.kind === 'plot') { tot.plots++; for (const c of f.cells) if (c.crop && !c.dead) { tot.crops++; if (c.g >= 1) tot.ready++; } }
      if (f.kind === 'pen') { tot.animals += f.animals.length; tot.products += f.animals.reduce((n, a) => n + Math.floor(a.ready || 0), 0); }
      if (f.kind === 'cook' && f.job) tot.cook++;
    }
    return { rows: rows.slice(0, 30), totals: tot, mode: w.farmMode || 'shared' };
  },
});

httpServer.listen(PORT, () => {
  console.log(`Island Survival server running`);
  console.log(`  Game:      http://localhost:${PORT}/`);
  console.log(`  WebSocket: ws://localhost:${PORT}/ws`);
  console.log(`  Data:      ${DB_FILE}`);
});
process.on('SIGINT', () => { clearTimeout(saveTimer); try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch (e) {} process.exit(0); });
module.exports = { H, db };

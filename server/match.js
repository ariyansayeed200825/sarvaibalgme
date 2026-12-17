/* =====================================================================
   Parts 29–31 — MATCHMAKING, MATCHES, AI PARTICIPANTS, MATCH LOOT
   • Queue per mode. A match forms when it is full of real players,
     or when the oldest player has waited MM_WAIT seconds — then the
     free slots are filled with AI participants (if the server allows
     AI fill). Real players always take precedence over AI.
   • Match size: up to MATCH_SIZE (20) participants, limited by the
     server's capacity (MAX_MATCHES live matches). A player can be in
     one queue or one match only (no duplicate sessions); signing in
     again resumes the same match (reconnect).
   • Teams ("clans"): players of the same real clan play together;
     players without a clan play solo; AI participants form AI clans.
     At most 7 clans per match, each with its own base spot.
   • AI participants are not accounts: they exist only inside the
     match, their ids start with "AI", every message about them
     carries ai:true and their names carry an "AI" label. They follow
     server rules: walk between land points, gather for their clan
     base at a fixed rate (production cap), explore, rest at night.
     They cannot be attacked and do not attack (fairness).
   • Match loot: another team's storage (AI bases included) can be
     looted after a grace period. The server checks distance, the
     transaction id (no duplicates), the quantity (whole numbers,
     never more than is there, never negative) and a per-player cap,
     subtracts exactly what was taken and records it. Only storage
     contents move — never buildings, levels, XP, missions or
     achievements.
   ===================================================================== */
const MATCH_SIZE = 20, MAX_MATCHES = Number(process.env.MAX_MATCHES || 10), MAX_CLANS = 7;
const MM_WAIT = process.env.ISLAND_TEST === '1' ? 2500 : 20000;   // ms before AI fill
const MM_TIMEOUT = process.env.ISLAND_TEST === '1' ? 6000 : 120000; // ms before "no match found" when AI fill is off
const LOOT_GRACE = process.env.ISLAND_TEST === '1' ? 0 : 5 * 60000;
const LOOT_CAP = 60; // items per player per match from other teams' storages
const AI_NAMES = ['Ash', 'Bryn', 'Coral', 'Dune', 'Ember', 'Fen', 'Gale', 'Harbor', 'Isle', 'Juniper', 'Kestrel', 'Lagoon', 'Moss', 'Nettle', 'Onyx', 'Pike', 'Quill', 'Reef', 'Sable', 'Tide'];
const AI_CLANS = ['Tide Runners', 'Dune Walkers', 'Reef Guard', 'Storm Crows', 'Salt Wolves', 'Palm Keepers'];
const AI_CHARS = ['kai', 'maya', 'rafi', 'zara'];

module.exports = function installMatch(S) {
  const { db, H, P, push, sessions, rooms, persist, fail, allow, rid, now, clampStr, GD, ensureWorld, worldSnapshot, roomView, roomBroadcast, roomUpdate, leaveRoom, online, txOnce, ADMIN, ISLAND_IDS, slotTake } = S;
  for (const k of Object.keys(db.worlds)) if (db.worlds[k].ownerType === 'match') delete db.worlds[k]; // matches never outlive a server restart
  const queues = new Map();  // 'mode|pool' → Map(pid → { at, island, clan, platform }); pool = 'all' (cross-platform) or 'mobile' / 'pc' (same-platform only)
  const qKey = (mode, pool) => mode + '|' + pool;
  const qMode = (key) => key.split('|')[0];
  const keyOf = (pid, mode) => { for (const [k, Q] of queues) if (Q.has(pid)) return k; return qKey(mode, 'all'); };
  const matches = new Map(); // id → match
  const MODES = { survival: { label: 'Island survival match', size: MATCH_SIZE } };
  const aiFill = () => GD.SERVER_CFG.aiFill !== false;
  const matchOfPid = (pid) => { for (const m of matches.values()) if (m.humans.some((h) => h.id === pid && !h.left)) return m; return null; };
  const clanName = (id) => (db.clans[id] ? db.clans[id].name : null);
  const teamOf = (m, id) => { const c = m.clans.find((c) => c.members.includes(id)); return c ? c.id : null; };
  const platOf = (h) => { const s = sessions.get(h.id); return (s && s.platform) || h.platform || 'desktop-web'; };
  function view(m, pid) {
    const ppl = [...m.humans.filter((h) => !h.left).map((h) => ({ id: h.id, name: P(h.id) ? P(h.id).name : '?', ai: false, online: online(h.id), clan: teamOf(m, h.id), platform: platOf(h) })),
      ...m.ai.map((a) => ({ id: a.id, name: a.name, ai: true, online: true, clan: a.clan }))];
    return { id: m.id, mode: m.mode, island: m.island, status: m.status, started: m.started, size: m.size, humans: ppl.filter((x) => !x.ai).length, ais: m.ai.length, people: ppl,
      clans: m.clans.map((c) => ({ id: c.id, name: c.name, ai: c.ai, members: c.members.length, base: c.base, online: c.members.filter((id) => (id.startsWith('AI') ? true : online(id))).length })),
      myClan: pid ? teamOf(m, pid) : null, lootFrom: m.started + LOOT_GRACE, worldId: m.worldId, roomId: m.roomId };
  }
  function qStatus(mode, pid) {
    const key = keyOf(pid, mode); mode = qMode(key);
    const Q = queues.get(key) || new Map(), e = Q.get(pid);
    if (!e) return { queued: false };
    const humans = Q.size, pool = key.split('|')[1], size = MODES[mode].size;
    const waited = now() - e.at, oldest = Math.max(...[...Q.values()].map((x) => now() - x.at));
    return { queued: true, mode, pool, humans, size, slots: Math.max(0, size - humans), waited, aiFill: aiFill(), fillIn: aiFill() ? Math.max(0, MM_WAIT - oldest) : null, timeoutIn: aiFill() ? null : Math.max(0, MM_TIMEOUT - waited), capacity: { live: matches.size, max: MAX_MATCHES } };
  }
  const handlers = {
    mm_modes() { return Object.entries(MODES).map(([id, m]) => ({ id, label: m.label, size: m.size, aiFill: aiFill() })); },
    mm_join(conn, d) {
      const mode = MODES[d.mode] ? d.mode : 'survival', s = sessions.get(conn.pid);
      if (!allow(s, 'mm', 10, 60000)) fail('Too many matchmaking requests — wait a moment');
      const cur = matchOfPid(conn.pid);
      if (cur) return { match: view(cur, conn.pid), resumed: true }; // already in a match: rejoin it (no second session)
      for (const [, Q] of queues) if (Q.has(conn.pid)) return qStatus(mode, conn.pid); // already queued: no duplicate entry
      // cross-platform by default; 'same' keeps phones with phones and PCs with PCs (the platform is the one the server recorded at sign-in)
      const plat = (s && s.platform) || 'desktop-web', kind = GD.PLATFORM_KIND[plat] || 'pc';
      const pool = d.crossplay === 'same' ? kind : 'all';
      if (s.room) leaveRoom(conn.pid);
      const Q = queues.get(qKey(mode, pool)) || new Map(); queues.set(qKey(mode, pool), Q);
      const p = P(conn.pid);
      Q.set(conn.pid, { at: now(), island: ISLAND_IDS.has(d.island) ? d.island : 'desert', clan: p.clan && db.clans[p.clan] ? p.clan : null, platform: plat });
      ADMIN && ADMIN.count && ADMIN.count('mmJoins', 1, conn.pid);
      setTimeout(tick, 10);
      return qStatus(mode, conn.pid);
    },
    mm_leave(conn) { let had = false; for (const [, Q] of queues) had = Q.delete(conn.pid) || had; return { left: had }; },
    mm_status(conn, d) { const m = matchOfPid(conn.pid); if (m) return { match: view(m, conn.pid) }; return qStatus(MODES[d.mode] ? d.mode : 'survival', conn.pid); },
    match_get(conn) { const m = matchOfPid(conn.pid); if (!m) fail('You are not in a match'); return view(m, conn.pid); },
    match_leave(conn) {
      const m = matchOfPid(conn.pid);
      if (!m) fail('You are not in a match');
      const h = m.humans.find((x) => x.id === conn.pid); h.left = now();
      const c = m.clans.find((c) => c.members.includes(conn.pid)); if (c) c.members = c.members.filter((x) => x !== conn.pid);
      leaveRoom(conn.pid, 'left the match');
      broadcast(m);
      if (!m.humans.some((x) => !x.left)) endMatch(m, 'everyone left');
      return { ok: true };
    },
    /* the first player's client sends sample land points of the island (validated): AI walk and bases sit on land */
    match_land(conn, d) {
      const m = matchOfPid(conn.pid);
      if (!m || m.land) return { ok: false };
      if (!Array.isArray(d.pts) || d.pts.length < 12 || d.pts.length > 200) fail('Invalid land points');
      const pts = d.pts.filter((q) => Array.isArray(q) && q.length === 2 && q.every((v) => typeof v === 'number' && isFinite(v) && Math.abs(v) < 175)).map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]);
      if (pts.length < 12) fail('Invalid land points');
      m.land = pts; placeBases(m);
      return { ok: true, bases: m.clans.map((c) => c.base) };
    },
    match_loot_get(conn, d) {
      const { m, w, st } = lootCtx(conn, d);
      return { id: st.id, owner: ownerLabel(m, st.owner), slots: w.storages[st.id], taken: m.loot[conn.pid] || 0, cap: LOOT_CAP };
    },
    match_loot(conn, d) {
      const { m, w, st, r } = lootCtx(conn, d);
      const s = sessions.get(conn.pid);
      if (!allow(s, 'mloot', 10, 1000)) fail('Too fast');
      return txOnce(P(conn.pid), d.tx, () => {
        if (!GD.ITEMS[d.item]) fail('Invalid item');
        const want = Math.floor(Number(d.qty));
        if (!(want >= 1 && want <= 999)) fail('Invalid quantity');
        const room = LOOT_CAP - (m.loot[conn.pid] || 0);
        if (room <= 0) fail(`You cannot carry more loot from this match (${LOOT_CAP} items)`);
        const slots = w.storages[st.id];
        const have = slots.reduce((n, x) => n + (x && x[0] === d.item ? x[1] : 0), 0);
        if (have <= 0) fail('That item is not in this storage any more');
        const got = slotTake(slots, d.item, Math.min(want, have, room)); // exact subtraction, never below zero
        m.loot[conn.pid] = (m.loot[conn.pid] || 0) + got;
        m.log.push({ at: now(), by: conn.pid, from: st.owner, sid: st.id, item: d.item, qty: got });
        if (m.log.length > 500) m.log.shift();
        roomBroadcast(r, 'wop', { op: 'storage', id: st.id, slots });
        const victim = String(st.owner || '');
        if (!victim.startsWith('ai:') && P(victim)) push(victim, 'notice', { text: `⚔ ${P(conn.pid).name} looted ${got}× ${GD.ITEMS[d.item].name} from your storage` });
        persist();
        return { item: d.item, qty: got, slots, taken: m.loot[conn.pid], cap: LOOT_CAP };
      });
    },
  };
  function lootCtx(conn, d) {
    const m = matchOfPid(conn.pid);
    if (!m) fail('You are not in a match');
    const w = db.worlds[m.worldId], r = rooms.get(m.roomId);
    if (!w || !r) fail('Match world not found');
    const st = w.structures.find((o) => o.id === d.id);
    if (!st || !w.storages[st.id]) fail('Storage not found');
    const mine = teamOf(m, conn.pid), theirs = String(st.owner || '').startsWith('ai:') ? st.owner.slice(3) : teamOf(m, st.owner);
    if (st.owner === conn.pid || (mine && mine === theirs)) fail('This is your own team\'s storage — open it normally');
    if (now() < m.started + LOOT_GRACE) fail(`Raiding opens ${Math.ceil((m.started + LOOT_GRACE - now()) / 60000)} min after the match starts`);
    const s = sessions.get(conn.pid);
    if (!s.pos || Math.hypot(s.pos[0] - st.pos[0], s.pos[2] - st.pos[2]) > 6) fail('Too far away');
    return { m, w, st, r };
  }
  function ownerLabel(m, owner) {
    owner = String(owner || '');
    if (owner.startsWith('ai:')) { const c = m.clans.find((c) => c.id === owner.slice(3)); return { name: c ? c.name : 'AI clan', ai: true }; }
    return { name: P(owner) ? P(owner).name : '?', ai: false };
  }
  /* ---------- forming matches ---------- */
  function tick() {
    for (const [key, Q] of queues) {
      const mode = qMode(key);
      if (!Q.size) continue;
      const size = MODES[mode].size, list = [...Q.entries()].sort((a, b) => a[1].at - b[1].at);
      const oldest = now() - list[0][1].at;
      // a player who dropped offline while waiting leaves the queue
      for (const [pid] of list) if (!online(pid)) Q.delete(pid);
      if (!Q.size) continue;
      if (Q.size < size && oldest < MM_WAIT) { for (const [pid] of Q) push(pid, 'mm', qStatus(mode, pid)); continue; }
      if (Q.size < size && !aiFill()) {
        for (const [pid, e] of [...Q]) if (now() - e.at > MM_TIMEOUT) { Q.delete(pid); push(pid, 'mm', { queued: false, timeout: true, error: 'No match found in time — try again' }); }
        for (const [pid] of Q) push(pid, 'mm', qStatus(mode, pid));
        if (Q.size < 2) continue;
      }
      if (matches.size >= MAX_MATCHES) { for (const [pid] of Q) push(pid, 'mm', { ...qStatus(mode, pid), full: true, error: 'All match servers are busy — you stay in the queue' }); continue; }
      const take = [...Q.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, size);
      for (const [pid] of take) Q.delete(pid);
      createMatch(mode, take.map(([pid, e]) => ({ id: pid, ...e })));
    }
  }
  function createMatch(mode, people) {
    const id = rid('M', 6), size = MODES[mode].size;
    const island = people[0].island || 'desert';
    const worldId = 'm:' + id;
    const w = ensureWorld(worldId, 'match', id, island, `Match ${id}`);
    w.access = 'match';
    const r = { id: rid('R', 6), name: `Match ${id}`, visibility: 'private', host: people[0].id, maxPlayers: size, island, mode: 'match', status: 'in_game', worldId, code: rid('', 5), players: people.map((p) => ({ id: p.id, ready: true })), invited: [], created: now(), matchId: id };
    rooms.set(r.id, r);
    const m = { id, mode, island, size, status: 'live', started: now(), worldId, roomId: r.id, humans: people.map((p) => ({ id: p.id, joined: now(), platform: p.platform || 'desktop-web' })), ai: [], clans: [], loot: {}, log: [], land: null };
    // teams: real clans together, solo players alone; AI clans fill the rest (≤ 7 clans in total)
    const byClan = new Map();
    for (const p of people) { const k = p.clan || 'solo:' + p.id; if (!byClan.has(k)) byClan.set(k, []); byClan.get(k).push(p.id); }
    for (const [k, ids] of byClan) m.clans.push({ id: k.startsWith('solo:') ? 'T' + ids[0] : 'C' + k, name: k.startsWith('solo:') ? `${P(ids[0]).name} (solo)` : clanName(k), ai: false, members: ids.slice(), base: null });
    const nAi = aiFill() ? Math.max(0, size - people.length) : 0;
    const freeClans = Math.max(1, MAX_CLANS - m.clans.length), aiClans = Math.min(freeClans, Math.max(1, Math.ceil(nAi / 4)));
    const aic = []; for (let i = 0; i < (nAi ? aiClans : 0); i++) { const c = { id: 'A' + (i + 1), name: AI_CLANS[i % AI_CLANS.length] + ' (AI)', ai: true, members: [], base: null }; m.clans.push(c); aic.push(c); }
    for (let i = 0; i < nAi; i++) {
      const c = aic[i % aic.length], aid = 'AI' + id + '_' + (i + 1);
      const a = { id: aid, name: `🤖 ${AI_NAMES[i % AI_NAMES.length]} [AI]`, ai: true, clan: c.id, char: AI_CHARS[i % AI_CHARS.length], pos: [0, 0, 0], st: 'rest', t: 0, target: null, carry: 0, anim: 'idle', yaw: 0 };
      c.members.push(aid); m.ai.push(a);
    }
    if (m.clans.length > MAX_CLANS) m.clans.length = MAX_CLANS;
    w.match = id;
    matches.set(id, m);
    placeBases(m); // provisional ring; replaced by real land points from the first client
    for (const p of people) { const s = sessions.get(p.id); if (s) s.room = r.id; }
    persist();
    for (const p of people) push(p.id, 'room_start', { room: roomView(r), world: worldSnapshot(w, p.id), match: view(m, p.id), needLand: p.id === people[0].id });
    broadcast(m);
    ADMIN && ADMIN.note && ADMIN.note(`Match ${id} started: ${people.length} players + ${nAi} AI`, 'match');
    return m;
  }
  /* base spots far apart on land (or a ring until the land points arrive); AI clans get a storage at their base */
  function placeBases(m) {
    const pts = m.land || Array.from({ length: 24 }, (_, i) => [Math.cos(i / 24 * 6.283) * 55, Math.sin(i / 24 * 6.283) * 55]);
    const chosen = [];
    for (const c of m.clans) {
      let best = pts[0], bd = -1;
      for (const q of pts) { const d = chosen.length ? Math.min(...chosen.map((x) => Math.hypot(x[0] - q[0], x[1] - q[1]))) : Math.hypot(q[0], q[1]); if (d > bd) { bd = d; best = q; } }
      chosen.push(best); c.base = [best[0], 0, best[1]];
    }
    const w = db.worlds[m.worldId];
    for (const c of m.clans.filter((c) => c.ai)) {
      let st = w.structures.find((o) => o.owner === 'ai:' + c.id && o.type === 'storage');
      if (!st) {
        st = { id: 'n' + w.seq++, type: 'storage', pos: [c.base[0] + 2, 0, c.base[2]], rot: 0, level: 1, hp: null, done: true, owner: 'ai:' + c.id, ai: true };
        w.structures.push(st);
        w.storages[st.id] = new Array(20).fill(0);
        S.H._storageAdd(w.storages[st.id], { wood: 12, stone: 8, fiber: 6, coconut: 3 }); // starting stock
      } else { st.pos = [c.base[0] + 2, 0, c.base[2]]; }
      st.groundSnap = true;
      for (const a of m.ai.filter((a) => a.clan === c.id)) { a.pos = [c.base[0] + Math.random() * 4 - 2, 0, c.base[2] + Math.random() * 4 - 2]; a.home = c.base; }
    }
    const r = rooms.get(m.roomId);
    if (r) for (const c of m.clans.filter((c) => c.ai)) { const st = w.structures.find((o) => o.owner === 'ai:' + c.id); roomBroadcast(r, 'wop', { op: 'place', s: st, by: 'ai:' + c.id }); }
  }
  function broadcast(m) { const r = rooms.get(m.roomId); if (r) for (const h of m.humans) if (!h.left) push(h.id, 'match', view(m, h.id)); }
  function endMatch(m, why) {
    m.status = 'ended';
    matches.delete(m.id);
    const r = rooms.get(m.roomId); if (r && !r.players.length) rooms.delete(r.id);
    delete db.worlds[m.worldId];
    persist();
    ADMIN && ADMIN.note && ADMIN.note(`Match ${m.id} ended (${why})`, 'match');
  }
  /* ---------- AI participants: server-run behaviour ---------- */
  const PROD = { wood: 0.5, stone: 0.3, fiber: 0.15, coconut: 0.05 }; // what a gathering trip brings home (weighted)
  function aiTick(dt) {
    for (const m of matches.values()) {
      const r = rooms.get(m.roomId), w = db.worlds[m.worldId];
      if (!r || !w || !m.ai.length) continue;
      const pts = m.land;
      const night = ((now() - m.started) / 60000) % 24 > 19; // a simple shared clock: the last 5 of every 24 minutes is "night"
      for (const a of m.ai) {
        a.t -= dt;
        const home = a.home || [0, 0, 0];
        if (a.target) {
          const dx = a.target[0] - a.pos[0], dz = a.target[2] - a.pos[2], d = Math.hypot(dx, dz), sp = a.st === 'explore' ? 3.4 : 2.6;
          if (d > 0.6) { const k = Math.min(1, (sp * dt) / d); a.pos[0] += dx * k; a.pos[2] += dz * k; a.yaw = Math.atan2(dx, dz); a.anim = 'walk'; continue; }
          a.target = null; a.anim = 'idle';
          if (a.st === 'gather') { a.st = 'work'; a.t = 4; a.anim = 'chop'; continue; }
          if (a.st === 'return') { // deliver to the clan base storage (production cap: 200 items)
            const st = w.structures.find((o) => o.owner === 'ai:' + a.clan && o.type === 'storage'), slots = st && w.storages[st.id];
            const total = slots ? slots.reduce((n, x) => n + (x ? x[1] : 0), 0) : 999;
            if (slots && a.carry && total < 200) { const roll = Math.random(); let acc = 0, item = 'wood'; for (const k in PROD) { acc += PROD[k]; if (roll < acc) { item = k; break; } } if (S.H._storageAdd(slots, { [item]: a.carry })) roomBroadcast(r, 'wop', { op: 'storage', id: st.id, slots }); }
            a.carry = 0; a.st = 'rest'; a.t = 3 + Math.random() * 4; continue;
          }
          a.st = 'rest'; a.t = 2 + Math.random() * 3;
        }
        if (a.st === 'work' && a.t <= 0) { a.carry = 1 + Math.floor(Math.random() * 2); a.st = 'return'; a.target = [home[0] + Math.random() * 3 - 1.5, 0, home[2] + Math.random() * 3 - 1.5]; a.anim = 'walk'; continue; }
        if (a.st === 'rest' && a.t <= 0) {
          if (night) { a.t = 6; a.anim = 'sit'; continue; } // rest at the base at night
          const near = pts ? pts.filter((q) => Math.hypot(q[0] - home[0], q[1] - home[2]) < 40) : null;
          if (Math.random() < 0.75) { const q = near && near.length ? near[Math.floor(Math.random() * near.length)] : [home[0] + Math.random() * 30 - 15, home[2] + Math.random() * 30 - 15]; a.st = 'gather'; a.target = [q[0], 0, q[1]]; }
          else { const q = pts ? pts[Math.floor(Math.random() * pts.length)] : [Math.random() * 100 - 50, Math.random() * 100 - 50]; a.st = 'explore'; a.target = [q[0], 0, q[1]]; }
        }
      }
      // positions to the players in the match (as player states, flagged AI)
      for (const a of m.ai) roomBroadcast(r, 'ps', { id: a.id, ai: true, n: a.name, ct: (m.clans.find((c) => c.id === a.clan) || {}).name || '', p: [Math.round(a.pos[0] * 10) / 10, 0, Math.round(a.pos[2] * 10) / 10], r: Math.round(a.yaw * 100) / 100, a: a.anim, c: { id: a.char, o: 0, a: 'none' } });
    }
  }
  let last = now();
  setInterval(() => { const t = now(), dt = Math.min(2, (t - last) / 1000); last = t; try { aiTick(dt); } catch (e) { console.error('AI tick', e); } }, 500);
  setInterval(() => { try { tick(); } catch (e) { console.error('MM tick', e); } }, 1000);
  // reconnect: a match player whose session expired leaves the match slot (it stays theirs during the grace period)
  setInterval(() => { for (const m of [...matches.values()]) { for (const h of m.humans) if (!h.left && !sessions.has(h.id)) { h.left = now(); const c = m.clans.find((c) => c.members.includes(h.id)); if (c) c.members = c.members.filter((x) => x !== h.id); broadcast(m); } if (!m.humans.some((h) => !h.left)) endMatch(m, 'no players left'); } }, 5000);
  return {
    handlers,
    matchOf: (pid) => { const m = matchOfPid(pid); return m ? view(m, pid) : null; },
    isParticipant: (mid, pid) => { const m = matches.get(mid); return !!(m && m.humans.some((h) => h.id === pid && !h.left)); },
    sameTeam: (mid, owner, pid) => { const m = matches.get(mid); if (!m) return false; if (owner === pid) return true; const t = teamOf(m, pid); return !!t && (t === teamOf(m, owner) || owner === 'ai:' + t); },
    list: () => [...matches.values()].map((m) => ({ ...view(m, null), loot: m.log.length, people: undefined })),
    queues: () => Object.fromEntries([...queues].map(([k, Q]) => [k, Q.size])),
    _test: { tick, matches, queues },
  };
};

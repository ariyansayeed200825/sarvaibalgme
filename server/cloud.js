/* =====================================================================
   Parts 29–31 — ACCOUNTS & CLOUD SAVES (authoritative server)
   • Accounts: a player (anonymous device identity from Part 1) can
     register a username + password. Passwords are hashed with scrypt
     and a per-account salt; nothing secret is ever sent back. Sign-in
     from any device issues a separate device token (stored only as a
     SHA-256 hash). Failed sign-ins are counted per username: 5 misses
     lock it for 5 minutes. Error messages never reveal whether a
     username exists. Signing in elsewhere ends the older session
     (handled by hello). Logout revokes this device's token.
   • Cloud saves (registered accounts only): versioned slots for
     single-player worlds and the progression profile. Uploads arrive
     gzip+base64 in chunks (the socket frame limit is 256 KB), are
     checked against their SHA-256, decompressed and parsed before
     they are accepted, written atomically to their own file, and the
     previous version is kept as a recovery copy. A save made from an
     older revision is refused as a conflict (the client asks the
     player which copy to keep); an identical upload is not stored
     twice.
   ===================================================================== */
const zlib = require('zlib');
const NAME_RE = /^[a-z0-9_.-]{3,20}$/;
const MAX_RAW = 6 * 1024 * 1024, MAX_GZ = 3 * 1024 * 1024, MAX_SLOTS = 6;
const SLOT_RE = /^(profile|w[0-9])$/;

module.exports = function installCloud(S) {
  const { db, P, persist, fail, allow, sessions, now, clampStr, crypto, fs, path, DATA_DIR, ADMIN } = S;
  db.accounts = db.accounts || {};
  db.cloud = db.cloud || {};
  const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
  const pwHash = (pw, salt) => crypto.scryptSync(String(pw), salt, 64).toString('hex');
  const eq = (a, b) => { const A = Buffer.from(String(a)), B = Buffer.from(String(b)); return A.length === B.length && crypto.timingSafeEqual(A, B); };
  const CLOUD_DIR = path.join(DATA_DIR, 'cloud');
  const fails = new Map(); // username → { n, until }
  const uploads = new Map(); // upload id → { pid, slot, parts, n, at, meta }

  /* ---------- tokens ---------- */
  function tokenOk(p, token) {
    if (!p || !token) return false;
    const h = sha(token);
    if (p.tokenHash && eq(p.tokenHash, h)) return true;
    return (p.tokens || []).some((t) => eq(t.h, h));
  }
  function issueToken(p, device) {
    const token = crypto.randomBytes(24).toString('hex');
    p.tokens = (p.tokens || []).filter((t) => now() - t.at < 1000 * 3600 * 24 * 180).slice(-9); // at most 10 signed-in devices, 180 days
    p.tokens.push({ h: sha(token), dev: clampStr(device || 'device', 40), at: now() });
    return token;
  }
  function checkPassword(pw, username) {
    pw = String(pw || '');
    if (pw.length < 8 || pw.length > 72) fail('Password: 8 to 72 characters');
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) fail('Password: use letters and at least one digit');
    if (username && pw.toLowerCase().includes(username)) fail('Password must not contain the username');
    return pw;
  }

  /* ---------- sign-in (called from hello) ---------- */
  function login(conn, d) {
    const u = String(d.username || '').trim().toLowerCase();
    const F = fails.get(u);
    if (F && F.until > now()) fail(`Too many failed sign-ins — try again in ${Math.ceil((F.until - now()) / 60000)} min`);
    const a = NAME_RE.test(u) && db.accounts[u];
    const ok = a && eq(a.pw, pwHash(String(d.password || ''), a.salt));
    if (!ok) {
      const n = ((F && F.until && F.until <= now() ? 0 : F && F.n) || 0) + 1; // an expired lock starts counting again
      fails.set(u, { n, until: n >= 5 ? now() + 5 * 60000 : 0 });
      if (ADMIN && ADMIN.note) ADMIN.note(`Failed sign-in for "${u.slice(0, 20)}"`, 'security');
      fail('Wrong username or password'); // same message whether or not the username exists
    }
    fails.delete(u);
    const p = P(a.pid);
    if (!p) fail('Wrong username or password');
    a.lastLogin = now();
    return { id: p.id, token: issueToken(p, d.device) };
  }

  /* ---------- request handlers ---------- */
  const handlers = {
    account_info(conn) {
      const p = P(conn.pid);
      return { username: p.account || null, platform: (sessions.get(conn.pid) || {}).platform || null, devices: (p.tokens || []).length + (p.tokenHash ? 1 : 0), cloud: cloudList(p) }; // the first device's token + sign-ins on other devices
    },
    account_register(conn, d) {
      const p = P(conn.pid), s = sessions.get(conn.pid);
      if (p.account) fail('This player already has an account — sign out to create another');
      if (!allow(s, 'acct', 5, 600000)) fail('Too many attempts — wait a few minutes');
      const u = String(d.username || '').trim().toLowerCase();
      if (!NAME_RE.test(u)) fail('Username: 3–20 characters (letters, digits, _ . -)');
      if (/^(ai|admin|bot|server|system)/.test(u)) fail('That username is reserved');
      checkPassword(d.password, u);
      if (db.accounts[u]) fail('That username is taken');
      const salt = crypto.randomBytes(16).toString('hex');
      db.accounts[u] = { pid: p.id, salt, pw: pwHash(d.password, salt), created: now(), lastLogin: now() };
      p.account = u;
      persist();
      if (ADMIN && ADMIN.note) ADMIN.note(`Account registered: ${u}`, 'player');
      return { username: u };
    },
    account_password(conn, d) {
      const p = P(conn.pid), a = p.account && db.accounts[p.account];
      if (!a) fail('Create an account first');
      if (!eq(a.pw, pwHash(String(d.old || ''), a.salt))) fail('Current password is wrong');
      checkPassword(d.password, p.account);
      a.salt = crypto.randomBytes(16).toString('hex'); a.pw = pwHash(d.password, a.salt);
      // every other device must sign in again
      const keep = conn.tokenHash; p.tokens = (p.tokens || []).filter((t) => t.h === keep);
      persist();
      return { ok: true };
    },
    account_logout(conn, d) {
      const p = P(conn.pid);
      if (d.all) p.tokens = []; else p.tokens = (p.tokens || []).filter((t) => t.h !== conn.tokenHash);
      if (!p.account) fail('Guest players cannot sign out (there is no password to sign back in) — create an account first');
      if (p.tokenHash && conn.tokenHash === p.tokenHash) p.tokenHash = sha(crypto.randomBytes(24).toString('hex')); // the original device token stops working too
      persist();
      setTimeout(() => { try { conn.close(4002); } catch (e) {} }, 50);
      return { ok: true };
    },
    /* ---------- cloud saves ---------- */
    cloud_list(conn) { return cloudList(P(conn.pid)); },
    cloud_put(conn, d) {
      const p = P(conn.pid), s = sessions.get(conn.pid);
      if (!p.account) fail('Create an account to use cloud saves');
      const slot = String(d.slot || '');
      if (!SLOT_RE.test(slot)) fail('Invalid save slot');
      const up = clampStr(d.up, 24);
      if (!/^[A-Za-z0-9]{6,24}$/.test(up)) fail('Invalid upload id');
      let U = uploads.get(up);
      if (!U) {
        if (!allow(s, 'cloud', 6, 60000)) fail('Saving too often — wait a moment');
        const n = Math.floor(d.n);
        if (!(n >= 1 && n <= 16)) fail('Invalid upload');
        U = { pid: p.id, slot, n, parts: new Array(n), at: now(), sum: String(d.sum || ''), base: d.base ?? null, force: !!d.force, meta: sanitizeMeta(d.meta), device: clampStr(d.device || '', 40) };
        uploads.set(up, U);
      }
      if (U.pid !== p.id || U.slot !== slot) fail('Upload mismatch');
      const i = Math.floor(d.i);
      if (!(i >= 0 && i < U.n) || typeof d.chunk !== 'string' || d.chunk.length > 200000) fail('Invalid chunk');
      U.parts[i] = d.chunk;
      if (U.parts.some((x) => x === undefined)) return { got: i };
      uploads.delete(up);
      return commit(p, U);
    },
    cloud_get(conn, d) {
      const p = P(conn.pid);
      if (!p.account) fail('Create an account to use cloud saves');
      const C = (db.cloud[p.id] || {})[String(d.slot)];
      if (!C) fail('No cloud save in that slot');
      const ver = d.prev ? C.prev : C;
      if (!ver) fail('No earlier version is kept for that slot');
      let gz;
      try { gz = fs.readFileSync(path.join(CLOUD_DIR, p.id, ver.file), 'utf8'); } catch (e) { fail('The cloud copy could not be read — try the earlier version'); }
      if (sha(gz) !== ver.sum) fail('The cloud copy is damaged — try the earlier version');
      const size = 180000, n = Math.max(1, Math.ceil(gz.length / size)), i = Math.max(0, Math.min(n - 1, Math.floor(d.i) || 0));
      return { rev: ver.rev, at: ver.at, sum: ver.sum, meta: ver.meta, n, i, chunk: gz.slice(i * size, (i + 1) * size) };
    },
    cloud_delete(conn, d) {
      const p = P(conn.pid), C = db.cloud[p.id] || {};
      if (!C[String(d.slot)]) fail('No cloud save in that slot');
      delete C[String(d.slot)];
      persist();
      return cloudList(p);
    },
  };
  function sanitizeMeta(m) {
    m = m && typeof m === 'object' ? m : {};
    const num = (v) => (typeof v === 'number' && isFinite(v) ? Math.round(v) : null);
    return { island: clampStr(m.island || '', 16), day: num(m.day), level: num(m.level), name: clampStr(m.name || '', 24), playMin: num(m.playMin), kind: m.kind === 'profile' ? 'profile' : 'world' };
  }
  function commit(p, U) {
    const gz = U.parts.join('');
    if (gz.length > MAX_GZ * 1.4) fail('Save is too large for the cloud');
    if (sha(gz) !== U.sum) fail('Upload damaged in transit — please retry');
    let raw;
    try { raw = zlib.gunzipSync(Buffer.from(gz, 'base64'), { maxOutputLength: MAX_RAW }).toString('utf8'); } catch (e) { fail('Save data is not valid (could not be unpacked)'); }
    let obj;
    try { obj = JSON.parse(raw); } catch (e) { fail('Save data is not valid JSON'); }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) fail('Save data has the wrong shape');
    if (U.slot !== 'profile' && (typeof obj.island !== 'string' || !obj.player || typeof obj.day !== 'number')) fail('Save data is not a world save');
    if (U.slot === 'profile' && (typeof obj.profile !== 'object' || !obj.profile)) fail('Save data is not a profile');
    const all = (db.cloud[p.id] = db.cloud[p.id] || {});
    const cur = all[U.slot];
    if (!cur && Object.keys(all).length >= MAX_SLOTS) fail(`At most ${MAX_SLOTS} cloud slots`);
    if (cur && cur.sum === U.sum) return { rev: cur.rev, at: cur.at, unchanged: true }; // identical: not stored twice
    if (cur && !U.force && U.base !== cur.rev) {
      const e = new Error(`Conflict: the cloud copy (revision ${cur.rev}, ${new Date(cur.at).toISOString()}) changed since this device last synced`);
      e.conflict = true; fail(e.message);
    }
    const rev = (cur ? cur.rev : 0) + 1, file = `${U.slot}.r${rev}.gz64`, dir = path.join(CLOUD_DIR, p.id);
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = path.join(dir, file + '.tmp');
      fs.writeFileSync(tmp, gz); fs.renameSync(tmp, path.join(dir, file)); // atomic: a crash never leaves half a file under the real name
    } catch (e) { fail('The server could not store the save — nothing was changed, try again'); }
    // keep one earlier version for recovery; older files are removed
    if (cur && cur.prev) try { fs.unlinkSync(path.join(dir, cur.prev.file)); } catch (e) {}
    all[U.slot] = { rev, at: now(), sum: U.sum, size: raw.length, file, meta: U.meta, device: U.device, prev: cur ? { rev: cur.rev, at: cur.at, sum: cur.sum, size: cur.size, file: cur.file, meta: cur.meta } : null };
    persist();
    return { rev, at: all[U.slot].at };
  }
  function cloudList(p) {
    const all = db.cloud[p.id] || {};
    return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { rev: v.rev, at: v.at, size: v.size, meta: v.meta, device: v.device, prev: v.prev ? { rev: v.prev.rev, at: v.prev.at } : null }]));
  }
  setInterval(() => { for (const [k, U] of uploads) if (now() - U.at > 120000) uploads.delete(k); }, 30000);
  return { handlers, login, tokenOk, issueToken, sha };
};

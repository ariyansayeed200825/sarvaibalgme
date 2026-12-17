/* =========================================================
   CloudManager (Parts 29–31): cloud saves on the game server.
   Works only with a registered account and a connected server
   (server/cloud.js) — otherwise it says so and does nothing.
   • Upload: JSON → gzip (CompressionStream) → base64 → SHA-256,
     sent in chunks; the server re-checks the hash, unpacks and
     validates it before storing it as a new revision.
   • Each device remembers the revision it last synced; saving
     over a newer cloud copy is refused as a conflict and the
     player chooses which copy to keep (or loads the cloud one).
   • Download verifies the hash and unpacks before anything local
     is replaced; the previous cloud revision can be restored.
   ========================================================= */
class CloudManager {
  constructor(game) { this.game = game; this.busy = false; this.last = null; this.log = []; }
  get net() { return this.game.net; }
  available() {
    if (!this.net.online) return { ok: false, why: 'Not connected to the game server — cloud saves need the server (Account → Connect).' };
    if (!this.net.account) return { ok: false, why: 'Cloud saves need an account: create one in Account (your guest progress is kept).' };
    if (typeof CompressionStream === 'undefined') return { ok: false, why: 'This browser cannot compress saves (needs Chrome / Edge / Firefox 113+).' };
    return { ok: true };
  }
  revKey(slot) { return 'cloudRev:' + slot; }
  async _gzip(str) {
    const cs = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = new Uint8Array(await new Response(cs).arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async _gunzip(b64) {
    const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const ds = new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(ds).text();
  }
  /* slot: 'w0'..'w2' (world slots) or 'profile' */
  payload(slot) {
    const g = this.game, S = g.save;
    if (slot === 'profile') return { data: { profile: S.profile, settings: S.settings, v: 31 }, meta: { kind: 'profile', name: S.profile.name, level: g.prog && g.prog.p ? g.prog.p.level : S.profile.level, playMin: Math.round((S.profile.stats.playtime || 0) / 60) } };
    const i = +slot.slice(1), d = S.loadWorld(i);
    if (!d) return null;
    return { data: d, meta: { kind: 'world', island: d.island, day: d.day, name: (d.character && d.character.name) || '', playMin: null } };
  }
  async upload(slot, opts = {}) {
    const A = this.available(); if (!A.ok) throw new Error(A.why);
    if (this.busy) throw new Error('A cloud sync is already running');
    const P = this.payload(slot); if (!P) throw new Error('That local slot is empty');
    this.busy = true;
    try {
      const gz = await this._gzip(JSON.stringify(P.data)), sum = sha256hex(gz), size = 180000, n = Math.max(1, Math.ceil(gz.length / size));
      const up = 'U' + Math.random().toString(36).slice(2, 12).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
      const base = this.game.save._get(this.revKey(slot));
      let r;
      for (let i = 0; i < n; i++) r = await this.net.request('cloud_put', { slot, up, n, i, sum, base, force: !!opts.force, meta: P.meta, device: this.net.deviceName(), chunk: gz.slice(i * size, (i + 1) * size) }, 20000);
      this.game.save._set(this.revKey(slot), r.rev);
      this.last = { slot, rev: r.rev, at: Date.now(), unchanged: !!r.unchanged };
      this.log.push('up:' + slot + ':' + r.rev + (r.unchanged ? '=' : ''));
      return r;
    } finally { this.busy = false; }
  }
  async download(slot, prev) {
    const A = this.available(); if (!A.ok) throw new Error(A.why);
    let first = await this.net.request('cloud_get', { slot, prev: !!prev, i: 0 }, 20000), parts = [first.chunk];
    for (let i = 1; i < first.n; i++) parts.push((await this.net.request('cloud_get', { slot, prev: !!prev, i }, 20000)).chunk);
    const gz = parts.join('');
    if (sha256hex(gz) !== first.sum) throw new Error('The downloaded save is damaged — nothing was changed. Try again.');
    const data = JSON.parse(await this._gunzip(gz));
    return { data, rev: first.rev, at: first.at, meta: first.meta };
  }
  /* put a cloud world into a local slot (the local slot is backed up first) */
  async restoreWorld(slot, localIndex, prev) {
    const r = await this.download(slot, prev);
    if (!r.data || typeof r.data.island !== 'string' || !r.data.player) throw new Error('The cloud copy is not a world save');
    const S = this.game.save, old = S.loadWorld(localIndex);
    if (old) S._set('slot' + localIndex + '.bak', old);
    if (!S.saveWorld(localIndex, r.data)) throw new Error('Could not write the local slot (device storage full?) — your local save was not changed');
    S._set(this.revKey(slot), r.rev);
    this.log.push('down:' + slot + ':' + r.rev);
    return r;
  }
  async restoreProfile(prev) {
    const r = await this.download('profile', prev);
    if (!r.data || !r.data.profile) throw new Error('The cloud copy is not a profile');
    const S = this.game.save;
    S._set('profile.bak', S.profile);
    S.profile = S._merge(DEFAULT_PROFILE(), r.data.profile);
    if (r.data.settings && typeof SettingsManager !== 'undefined') {
      // two-platform builds: account settings follow you; this device's graphics, performance, display and touch layout stay
      const mine = S.settings, incoming = SettingsManager.sanitize(r.data.settings);
      for (const k of Object.keys(mine)) if (settingIsDeviceLocal(k)) incoming[k] = mine[k];
      S.settings = incoming; this.keptLocal = Object.keys(mine).filter(settingIsDeviceLocal).length;
    }
    S.saveProfile(); S.saveSettings(); S._set(this.revKey('profile'), r.rev);
    this.log.push('down:profile:' + r.rev);
    return r;
  }
  list() { return this.net.request('cloud_list'); }
  /* after a local save: keep the cloud copy current (quietly; conflicts are reported, never overwritten) */
  autoSync(slotIndex) {
    if (!this.game.save.settings.cloudSync || !this.available().ok || this.busy) return;
    const now = Date.now();
    if (now - (this._autoT || 0) < 60000) return; // at most once a minute
    this._autoT = now;
    this.upload('w' + slotIndex).then(() => this.upload('profile')).catch((e) => { this.lastError = e.message; this.game.ui.toast(/^Conflict/.test(e.message) ? '☁ Cloud save not updated: the cloud copy is newer (Account → Cloud saves)' : '☁ Cloud sync failed: ' + e.message, 'warn'); });
  }
}

/* compact SHA-256 (hex) — the same hash the server checks; works without crypto.subtle (plain http on a LAN) */
function sha256hex(str) {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const bytes = new TextEncoder().encode(str), l = bytes.length, nb = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(nb);
  m.set(bytes); m[l] = 0x80;
  const bits = l * 8, dv = new DataView(m.buffer); dv.setUint32(nb - 4, bits >>> 0); dv.setUint32(nb - 8, Math.floor(bits / 4294967296));
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a, h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64), rr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < nb; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rr(b, 17) ^ rr(b, 19) ^ (b >>> 10))) >>> 0; }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
}

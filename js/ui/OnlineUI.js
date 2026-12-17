/* =========================================================
   OnlineUI (Parts 29–31)
   • AccountUI: server connection, guest vs. registered account,
     register / sign in / sign out / change password, cloud saves
     (upload, download, earlier revision, conflict choice) and the
     auto cloud-sync switch.
   • MatchUI: matchmaking (status, players waiting, free slots, AI
     fill countdown, timeout + retry, cancel), the match roster with
     every participant marked HUMAN or AI, the in-game match chip
     with the connection quality, leaving a match, and looting
     another team's storage (every take is checked by the server).
   Nothing here pretends to work offline: without the server the
   windows say so and offer to connect.
   ========================================================= */
const ACCOUNT_RULES = { user: /^[a-z0-9_.-]{3,20}$/i, pw: (p) => p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /[0-9]/.test(p) };
class AccountUI {
  constructor(ui) { this.ui = ui; this.game = ui.game; }
  get net() { return this.game.net; }
  async open() {
    const n = this.net, g = this.game;
    let info = null;
    if (n.online) { try { info = await n.request('account_info'); n.account = info.username; } catch (e) { info = null; } }
    const st = { online: '● Online', connecting: '◌ Connecting…', reconnecting: '◌ Reconnecting…', offline: '○ Offline', error: '⚠ ' + (n.error || 'Error') }[n.status] || n.status;
    const who = !n.online ? 'Not connected' : n.account ? `Signed in as <b>${esc(n.account)}</b> · ${info ? info.devices : '?'} signed-in device(s)` : `Guest player <code translate="no">${esc((n.me && n.me.id) || '')}</code> — progress is tied to this device until you create an account`;
    const slots = g.save.listSlots(), cloud = (info && info.cloud) || {};
    const cloudRow = (k, label) => { const c = cloud[k]; return c ? `${label}: ☁ rev ${c.rev} · ${new Date(c.at).toLocaleString()}${c.meta && c.meta.island ? ` · ${esc(c.meta.island)} day ${c.meta.day}` : ''}${c.device ? ` · from ${esc(c.device)}` : ''}` : `${label}: no cloud copy`; };
    const html = `<div class="acct">
      <div class="li"><div class="grow"><b>Game server</b><small id="ac-status">${esc(st)} · ${esc(n.url)}</small></div>${n.online ? '<button class="btn-sm" id="ac-disc">DISCONNECT</button>' : '<button class="btn-sm" id="ac-conn">CONNECT</button>'}</div>
      ${n.online ? '' : `<div class="row"><input class="input" id="ac-url" value="${esc(n.url)}" style="flex:1"></div><p class="muted small">Accounts, matchmaking and cloud saves need the game server (run <code>node server/server.js</code> and open the game from it, or enter its address).</p>`}
      <div class="sub-title">ACCOUNT</div><p class="small">${who}</p>
      ${n.online && !n.account ? `<div class="acct-form"><b>Create an account</b> <small class="muted">— keeps this guest's progress, works on every device</small>
        <input class="input" id="ac-ru" placeholder="Username (3–20: letters, digits, _ . -)" autocomplete="username"><input class="input" id="ac-rp" type="password" placeholder="Password (8+ characters, letters and a digit)" autocomplete="new-password"><input class="input" id="ac-rp2" type="password" placeholder="Repeat password" autocomplete="new-password">
        <button class="btn-primary" id="ac-reg">CREATE ACCOUNT</button><div class="err small" id="ac-rerr"></div></div>` : ''}
      ${n.online || n.status === 'error' ? `<div class="acct-form"><b>${n.account ? 'Sign in to another account' : 'Sign in'}</b>${!n.account ? ' <small class="muted">— this replaces the guest on this device</small>' : ''}
        <input class="input" id="ac-lu" placeholder="Username" autocomplete="username"><input class="input" id="ac-lp" type="password" placeholder="Password" autocomplete="current-password">
        <button class="btn-primary" id="ac-login">SIGN IN</button><div class="err small" id="ac-lerr"></div></div>` : ''}
      ${n.account ? `<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn-sm" id="ac-out">SIGN OUT</button><button class="btn-sm" id="ac-outall">SIGN OUT EVERYWHERE</button><button class="btn-sm" id="ac-pw">CHANGE PASSWORD</button></div>
        <div class="sub-title">CLOUD SAVES</div>
        <label class="row small"><input type="checkbox" id="ac-auto" ${g.save.settings.cloudSync ? 'checked' : ''}> Upload automatically after saving (at most once a minute)</label>
        <div class="list">
          <div class="li"><div class="grow"><b>Profile</b><small>${cloudRow('profile', 'Level, XP, achievements, cosmetics, settings, language')}</small></div><button class="btn-sm" data-up="profile">⬆</button>${cloud.profile ? '<button class="btn-sm" data-pdown="1">⬇</button>' : ''}</div>
          ${slots.map((m, i) => `<div class="li"><div class="grow"><b>Slot ${i + 1}</b><small>${m ? `Local: ${esc(g.islands.get(m.island).name)} · day ${m.day}` : 'Local: empty'} · ${cloudRow('w' + i, 'Cloud')}</small></div>${m ? `<button class="btn-sm" data-up="w${i}" title="Upload">⬆</button>` : ''}${cloud['w' + i] ? `<button class="btn-sm" data-down="w${i}" data-li="${i}" title="Download">⬇</button>${cloud['w' + i].prev ? `<button class="btn-sm" data-prev="w${i}" data-li="${i}" title="Restore the earlier cloud version">↶</button>` : ''}` : ''}</div>`).join('')}
        </div><div class="err small" id="ac-cerr"></div><p class="muted small">Single-player saves are your device's data: the server checks and stores them, but in single-player the game cannot stop a modified browser from changing them. Multiplayer matches and shared worlds keep their storage on the server.</p>` : ''}
    </div>`;
    this.ui.modal('ACCOUNT', html, (b) => this._wire(b));
  }
  _wire(b) {
    const n = this.net, g = this.game, $b = (s) => b.querySelector(s);
    const err = (id, e) => { const el = $b(id); if (el) el.textContent = e.message || String(e); };
    if ($b('#ac-conn')) $b('#ac-conn').onclick = () => { n.connect($b('#ac-url') ? $b('#ac-url').value : undefined); setTimeout(() => this.open(), 1500); };
    if ($b('#ac-disc')) $b('#ac-disc').onclick = () => { n.disconnect(); this.open(); };
    if ($b('#ac-reg')) $b('#ac-reg').onclick = async () => {
      const u = $b('#ac-ru').value.trim(), p = $b('#ac-rp').value, p2 = $b('#ac-rp2').value;
      if (!ACCOUNT_RULES.user.test(u)) return err('#ac-rerr', 'Username: 3–20 characters (letters, digits, _ . -)');
      if (!ACCOUNT_RULES.pw(p)) return err('#ac-rerr', 'Password: 8+ characters with letters and at least one digit');
      if (p !== p2) return err('#ac-rerr', 'The passwords do not match');
      try { await n.register(u, p); this.ui.toast(`Account created: ${u}`, 'good'); this.open(); } catch (e) { err('#ac-rerr', e); }
    };
    if ($b('#ac-login')) $b('#ac-login').onclick = async () => {
      const u = $b('#ac-lu').value.trim(), p = $b('#ac-lp').value;
      if (!u || !p) return err('#ac-lerr', 'Enter your username and password');
      if (!n.account && n.online && !confirm('Signing in replaces the guest on this device. If the guest has progress you want to keep, create an account for it first. Continue?')) return;
      $b('#ac-login').disabled = true;
      try { const r = await n.login(u, p); this.ui.toast(`Signed in as ${r.account}`, 'good'); this.afterLogin(r); this.open(); }
      catch (e) { err('#ac-lerr', e); if (g.errors) g.errors.report('login', e.message, { quiet: true }); }
      finally { if ($b('#ac-login')) $b('#ac-login').disabled = false; }
    };
    if ($b('#ac-out')) $b('#ac-out').onclick = async () => { try { await n.logout(false); this.ui.toast('Signed out on this device', 'info'); } catch (e) { this.ui.toast(e.message, 'warn'); } this.open(); };
    if ($b('#ac-outall')) $b('#ac-outall').onclick = async () => { if (!confirm('Sign out on every device?')) return; try { await n.logout(true); this.ui.toast('Signed out everywhere', 'info'); } catch (e) { this.ui.toast(e.message, 'warn'); } this.open(); };
    if ($b('#ac-pw')) $b('#ac-pw').onclick = async () => {
      const old = prompt('Current password'); if (old === null) return;
      const nw = prompt('New password (8+ characters, letters and a digit)'); if (nw === null) return;
      if (!ACCOUNT_RULES.pw(nw)) return this.ui.toast('Password: 8+ characters with letters and a digit', 'warn');
      try { await n.request('account_password', { old, password: nw }); this.ui.toast('Password changed — other devices must sign in again', 'good'); } catch (e) { this.ui.toast(e.message, 'warn'); }
    };
    if ($b('#ac-auto')) $b('#ac-auto').onchange = (e) => { g.save.settings.cloudSync = e.target.checked; g.save.saveSettings(); };
    const C = g.cloud;
    b.querySelectorAll('[data-up]').forEach((el) => (el.onclick = async () => {
      const slot = el.dataset.up;
      try { const r = await C.upload(slot); this.ui.toast(r.unchanged ? '☁ Cloud copy already up to date' : `☁ Uploaded (revision ${r.rev})`, 'good'); this.open(); }
      catch (e) {
        if (/^Conflict/.test(e.message) && confirm(`${e.message}\n\nOverwrite the cloud copy with this device's save? (Cancel keeps the cloud copy; you can download it instead.)`)) { try { const r = await C.upload(slot, { force: true }); this.ui.toast(`☁ Uploaded (revision ${r.rev})`, 'good'); this.open(); } catch (e2) { err('#ac-cerr', e2); } }
        else err('#ac-cerr', e);
      }
    }));
    const down = async (el, prev) => {
      const slot = el.dataset.down || el.dataset.prev, li = +el.dataset.li;
      if (g.save.listSlots()[li] && !confirm(`Replace local slot ${li + 1} with the ${prev ? 'earlier ' : ''}cloud copy? (The local save is kept as a backup.)`)) return;
      try { const r = await C.restoreWorld(slot, li, prev); this.ui.toast(`☁ Slot ${li + 1} restored from the cloud (revision ${r.rev})`, 'good'); this.open(); } catch (e) { err('#ac-cerr', e); }
    };
    b.querySelectorAll('[data-down]').forEach((el) => (el.onclick = () => down(el, false)));
    b.querySelectorAll('[data-prev]').forEach((el) => (el.onclick = () => down(el, true)));
    if ($b('[data-pdown]')) $b('[data-pdown]').onclick = async () => {
      if (!confirm('Replace this device\'s profile (level, XP, achievements, cosmetics, settings) with the cloud copy? The game reloads afterwards.')) return;
      try { await C.restoreProfile(false); location.reload(); } catch (e) { err('#ac-cerr', e); }
    };
  }
  /* a sign-in on a device with no local progress offers the cloud profile */
  async afterLogin(r) {
    try {
      const list = await this.net.request('cloud_list');
      const fresh = !this.game.save.listSlots().some(Boolean);
      if (list.profile && fresh && confirm('This account has a cloud profile. Restore it on this device now? (The game reloads.)')) { await this.game.cloud.restoreProfile(false); location.reload(); }
    } catch (e) { /* nothing in the cloud yet */ }
  }
}

class MatchUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game; this.status = null; this.match = null; this.rtt = null;
    const n = this.net;
    n.on('mm', (d) => { this.status = d; if (d.timeout || (d.error && !d.queued)) { this.game.errors && this.game.errors.report('match', d.error || 'No match found'); } this.render(); });
    n.on('match', (d) => { this.match = d; n.match = d; this.renderChip(); if (this.ui.openWindow === 'modal' && this._roster) this.roster(); });
    n.on('room_start', (d) => { if (d.match) { this.match = d.match; n.match = d.match; this.status = null; this._needLand = !!d.needLand; if (this.ui.openWindow === 'modal' && this._mmOpen) this.ui.closeWindow(true); } });
    n.onChange((w) => { if (w === 'status') this.renderChip(); });
    this._chip();
    setInterval(() => this._ping(), 5000);
  }
  get net() { return this.game.net; }
  get inMatch() { return !!(this.match && this.game.mp && this.game.mp.inWorld && this.game.mp.world && this.game.mp.world.ownerType === 'match'); }
  open() {
    this._mmOpen = true; this._roster = false;
    const n = this.net;
    if (!n.online) {
      this.ui.modal('MATCH', `<p>Matches are played on the game server with up to <b>20 participants</b>: real players first, then clearly labelled <b>AI</b> participants fill free slots.</p><p class="muted">Not connected to the game server.</p><button class="btn-primary" id="mm-acct">CONNECT / ACCOUNT</button>`, (b) => { b.querySelector('#mm-acct').onclick = () => this.ui.account.open(); });
      return;
    }
    this.ui.modal('MATCH', `<div id="mm-body"></div>`, () => this.render());
    this.ui.onModalClose = () => { this._mmOpen = false; };
    n.request('mm_status', { mode: 'survival' }).then((d) => { if (d.match) this.match = d.match; else this.status = d; this.render(); }).catch(() => {});
  }
  render() {
    const b = document.getElementById('mm-body');
    if (!b || !this._mmOpen) return;
    const S = this.status || {}, M = this.match && this.match.status === 'live' ? this.match : null;
    if (M) {
      b.innerHTML = `<p>You are in match <b>${esc(M.id)}</b> (${M.humans} players · ${M.ais} AI).</p><button class="btn-primary" id="mm-rejoin">REJOIN MATCH</button> <button class="btn-sm" id="mm-roster">ROSTER</button>`;
      b.querySelector('#mm-rejoin').onclick = () => this.find();
      b.querySelector('#mm-roster').onclick = () => this.roster();
      return;
    }
    const q = S.queued;
    const secs = (ms) => (ms == null ? '—' : Math.ceil(ms / 1000) + ' s');
    b.innerHTML = `<div class="mm-card"><b>🏝 Island survival match</b><small>${this.game.save.settings.crossplay === 'same' ? `Same-platform queue (${Platform.mobile ? '📱 phones' : '🖥 PCs'} only — change in Settings › Gameplay)` : 'Cross-platform: 📱 Android and 🖥 PC players together'} · Up to 20 participants · teams by clan (solo players alone) · up to 7 clans · bases, gathering, raids on other teams' storage after a grace period</small></div>
      ${q ? `<div class="mm-status"><div class="mm-spin"></div><div><b>Searching…</b><small>${S.humans} real player(s) waiting · ${S.slots} free slot(s) of ${S.size}${S.aiFill ? ` · AI fill in ${secs(S.fillIn)}` : ` · timeout in ${secs(S.timeoutIn)}`}${S.full ? ' · all match servers busy' : ''}</small></div></div>
        <button class="btn-ghost" id="mm-cancel">CANCEL</button>`
      : `${S.timeout ? '<p class="err">No match found in time.</p>' : ''}<button class="btn-primary" id="mm-find">${S.timeout ? 'RETRY' : 'FIND MATCH'}</button>`}
      <p class="muted small">AI participants are marked 🤖 and [AI] everywhere; they are never shown as real players and are not accounts.</p>`;
    if (b.querySelector('#mm-find')) b.querySelector('#mm-find').onclick = () => this.find();
    if (b.querySelector('#mm-cancel')) b.querySelector('#mm-cancel').onclick = async () => { try { await this.net.request('mm_leave'); } catch (e) {} this.status = null; this.render(); };
    clearTimeout(this._rt); if (q) this._rt = setTimeout(() => this.render(), 1000);
  }
  async find() {
    try {
      if (this.game.mp && this.game.mp.inWorld) this.game.mp.leaveWorld();
      const d = await this.net.request('mm_join', { mode: 'survival', island: this.game.save.profile.island || 'desert', crossplay: this.game.save.settings.crossplay === 'same' ? 'same' : 'all' });
      if (d.match) { this.match = d.match; const r = await this.net.request('room_join', { id: d.match.roomId }); if (r.world) this.game.mp.enterWorld(r.room, r.world); return; }
      this.status = d; if (!this._mmOpen) this.open(); else this.render();
    } catch (e) { this.game.errors ? this.game.errors.report('match', e.message) : this.ui.toast(e.message, 'warn'); }
  }
  /* participant list: every entry says HUMAN or AI */
  async roster() {
    if (this.net.online) try { this.match = await this.net.request('match_get'); } catch (e) {}
    const M = this.match;
    if (!M) return this.ui.toast('You are not in a match', 'info');
    this._roster = true; this._mmOpen = false;
    const clan = (c) => `<div class="mm-clan ${c.ai ? 'ai' : ''}"><b>${c.ai ? '🤖 ' : '🛡 '}${esc(c.name)}</b> <small>${c.members} member(s) · ${c.online} online${c.id === M.myClan ? ' · YOUR TEAM' : ''}</small>
      ${M.people.filter((p) => p.clan === c.id).map((p) => `<div class="mm-p"><span class="badge ${p.ai ? 'ai' : 'human'}">${p.ai ? 'AI' : 'HUMAN'}</span> ${p.ai ? '' : `<span class="plat-badge" title="${PLATFORM_KIND[p.platform] === 'mobile' ? 'Android / mobile' : 'PC'}">${PLATFORM_KIND[p.platform] === 'mobile' ? '📱' : '🖥'}</span>`}<span translate="no">${esc(p.name)}</span> ${p.ai ? '' : p.online ? '<small class="ok">● online</small>' : '<small class="muted">○ reconnecting</small>'}</div>`).join('')}</div>`;
    this.ui.modal(`MATCH ${M.id}`, `<p class="small">${M.humans} real player(s) · ${M.ais} AI participant(s) · ${M.clans.length} clans · island: ${esc(this.game.islands.get(M.island).name)}${this.rtt != null ? ` · ping ${this.rtt} ms` : ''}</p>
      <p class="small muted">Raiding other teams' storage ${Date.now() >= M.lootFrom ? 'is open' : `opens at ${new Date(M.lootFrom).toLocaleTimeString()}`} (server-checked: exact amounts, no duplicates, max 60 items per player; buildings, levels, XP, missions and achievements are never taken).</p>
      <div class="mm-roster">${M.clans.map(clan).join('')}</div><button class="btn-ghost danger" id="mm-leave">LEAVE MATCH</button>`, (b) => {
      b.querySelector('#mm-leave').onclick = async () => { if (!confirm('Leave this match? You can find a new one afterwards.')) return; try { await this.net.request('match_leave'); } catch (e) {} this.match = null; this.net.match = null; this.ui.closeWindow(true); if (this.game.mp.inWorld) this.game.mp.leaveWorld(true); this.game.goLobby(); };
    });
    this.ui.onModalClose = () => { this._roster = false; };
  }
  /* ---------- match loot ---------- */
  isEnemyStorage(s) {
    if (!this.inMatch || !s.owner) return false;
    const me = this.net.me && this.net.me.id, M = this.match;
    if (s.owner === me) return false;
    const mine = M.myClan, theirs = String(s.owner).startsWith('ai:') ? String(s.owner).slice(3) : (M.people.find((p) => p.id === s.owner) || {}).clan;
    return !(mine && theirs === mine);
  }
  ownerLabel(s) {
    const o = String(s.owner || ''), M = this.match;
    if (o.startsWith('ai:')) { const c = M.clans.find((c) => c.id === o.slice(3)); return `🤖 ${c ? c.name : 'AI clan'} base`; }
    const p = M.people.find((x) => x.id === o); return p ? `${p.name}'s storage` : 'Another team\'s storage';
  }
  async openLoot(s) {
    let d;
    try { d = await this.net.request('match_loot_get', { id: s.id }); } catch (e) { return this.ui.toast(e.message, 'warn'); }
    const rows = () => (d.slots || []).map((x, i) => (x ? `<div class="li"><img src="${this.ui.icon(x[0])}" alt="" style="width:32px"><div class="grow"><b>${esc(ITEMS[x[0]] ? ITEMS[x[0]].name : x[0])}</b><small>× ${x[1]}</small></div><button class="btn-sm" data-take="${x[0]}" data-q="1">TAKE 1</button><button class="btn-sm" data-take="${x[0]}" data-q="${x[1]}">TAKE ALL</button></div>` : '')).join('') || '<p class="muted">Empty.</p>';
    const draw = () => this.ui.modal(`⚔ ${d.owner.ai ? '🤖 ' : ''}${d.owner.name}`, `<p class="small muted">Loot taken this match: ${d.taken}/${d.cap}. Every take is checked by the server and removed from this storage.</p><div class="list">${rows()}</div>`, (b) => {
      b.querySelectorAll('[data-take]').forEach((el) => (el.onclick = async () => {
        el.disabled = true;
        try {
          const r = await this.net.request('match_loot', { id: s.id, item: el.dataset.take, qty: +el.dataset.q, tx: 'ml' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) });
          const inv = this.game.inventory, add = { [r.item]: r.qty }, res = inv.addItems(add);
          if (!res.ok) this.game.resources.addDrop(makeStack(r.item, r.qty), this.game.player.pos.slice());
          this.ui.feedback(add); this.game.stats('match_loot', r.qty);
          d.slots = r.slots; d.taken = r.taken; draw();
        } catch (e) { this.ui.toast(e.message, 'warn'); el.disabled = false; }
      }));
    });
    draw();
  }
  /* ---------- HUD chip: match + connection ---------- */
  _chip() {
    const el = document.createElement('button'); el.id = 'match-chip'; el.className = 'match-chip hidden';
    el.onclick = () => this.roster();
    const hud = document.querySelector('#scr-game .hud-tr'); (hud || document.body).appendChild(el); this.chip = el;
  }
  renderChip() {
    const el = this.chip; if (!el) return;
    const n = this.net, inW = this.game.mp && this.game.mp.inWorld;
    if (!inW) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const st = n.status === 'online' ? `<i class="dot ok"></i>${this.rtt != null ? this.rtt + ' ms' : 'online'}` : n.status === 'reconnecting' ? '<i class="dot warn"></i>reconnecting…' : '<i class="dot bad"></i>offline';
    el.innerHTML = this.inMatch ? `🎮 ${this.match.humans} 👤 · ${this.match.ais} 🤖 · ${st}` : `🌐 ${st}`;
  }
  async _ping() {
    if (!this.net.online || !(this.game.mp && this.game.mp.inWorld)) { this.renderChip(); return; }
    const t = performance.now();
    try { await this.net.request('ping', {}, 4000); this.rtt = Math.round(performance.now() - t); this.rtts = (this.rtts || []).concat(this.rtt).slice(-20); } catch (e) { this.rtt = null; }
    this.renderChip();
    // the first player's client sends land points of the island so AI walk and bases sit on land
    if (this._needLand && this.inMatch && this.game.state === 'game') { this._needLand = false; this.sendLand(); }
  }
  sendLand() {
    const W = this.game.world, pts = [];
    for (let i = 0; i < 2000 && pts.length < 120; i++) { const x = (Math.random() - 0.5) * 300, z = (Math.random() - 0.5) * 300; const h = W.terrain.heightAt(x, z); if (h > 1.2 && h < 25 && W.terrain.normalAt(x, z)[1] > 0.85 && (!W.waterLevelAt || W.waterLevelAt(x, z) === null)) pts.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]); }
    return this.net.request('match_land', { pts }).catch(() => {});
  }
}

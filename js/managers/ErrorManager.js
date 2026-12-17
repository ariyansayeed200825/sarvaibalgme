/* =========================================================
   ErrorManager (Parts 29–31): unified error handling.
   Every failure the player should know about — sign-in,
   matchmaking, network, saving, loading, missing assets,
   invalid data, multiplayer sync, and unexpected script
   errors — goes through report(kind, message). The player sees
   one clear banner with recovery actions that fit the kind
   (retry, reconnect, back to lobby, dismiss); repeats within a
   few seconds are merged. A short log is kept for QA and admins.
   ========================================================= */
const ERROR_KINDS = {
  login: { icon: '🔑', title: 'Sign-in problem', actions: ['account', 'dismiss'] },
  match: { icon: '🎮', title: 'Matchmaking problem', actions: ['retryMatch', 'dismiss'] },
  network: { icon: '📡', title: 'Connection problem', actions: ['reconnect', 'dismiss'] },
  save: { icon: '💾', title: 'Saving failed', actions: ['retrySave', 'dismiss'] },
  load: { icon: '⏳', title: 'Loading failed', actions: ['lobby', 'dismiss'] },
  asset: { icon: '🧩', title: 'Missing game file', actions: ['reload', 'dismiss'] },
  data: { icon: '🗂', title: 'Save data problem', actions: ['dismiss'] },
  sync: { icon: '🔄', title: 'Multiplayer sync problem', actions: ['reconnect', 'lobby', 'dismiss'] },
  script: { icon: '⚠', title: 'Something went wrong', actions: ['lobby', 'dismiss'] },
};
class ErrorManager {
  constructor(game) {
    this.game = game; this.log = []; this.last = {};
    const el = document.createElement('div'); el.id = 'err-banner'; el.className = 'err-banner hidden'; el.setAttribute('role', 'alert');
    document.body.appendChild(el); this.el = el;
    window.addEventListener('error', (e) => { if (e && e.target && e.target !== window && (e.target.src || e.target.href)) return this.report('asset', `Could not load ${String(e.target.src || e.target.href).split('/').pop()}. Check your connection and reload.`); this._script(e.error || e.message); }, true);
    window.addEventListener('unhandledrejection', (e) => this._script(e.reason));
  }
  _script(err) {
    const msg = String((err && err.message) || err || 'Unknown error');
    this.log.push({ at: Date.now(), kind: 'script', msg: msg.slice(0, 300) });
    if (this.log.length > 100) this.log.shift();
    if (/ResizeObserver|Script error\.?$/.test(msg)) return; // browser noise
    // unexpected errors are only shown once per minute and never stop the game loop
    const now = Date.now(); if (now - (this._scriptT || 0) < 60000) return; this._scriptT = now;
    this.report('script', 'An unexpected error happened. The game keeps running; if something looks wrong, return to the lobby — your last save is safe.', { quiet: true });
  }
  report(kind, message, opts = {}) {
    const K = ERROR_KINDS[kind] || ERROR_KINDS.script, now = Date.now(), key = kind + ':' + message;
    this.log.push({ at: now, kind, msg: String(message).slice(0, 300) }); if (this.log.length > 100) this.log.shift();
    if (this.last[key] && now - this.last[key] < 5000) return; // merge repeats
    this.last[key] = now;
    const acts = (opts.actions || K.actions).filter((a) => this._can(a));
    this.el.innerHTML = `<b>${K.icon} ${esc(L.tr(K.title))}</b><span></span><div class="eb-acts">${acts.map((a) => `<button class="btn-sm" data-ea="${a}">${esc(L.tr(ErrorManager.LABEL[a]))}</button>`).join('')}</div>`;
    this.el.querySelector('span').textContent = L.tr(String(message));
    this.el.className = 'err-banner k-' + kind;
    this.el.querySelectorAll('[data-ea]').forEach((b) => (b.onclick = () => this._act(b.dataset.ea)));
    clearTimeout(this._t); this._t = setTimeout(() => this.hide(), opts.quiet ? 7000 : 14000);
    if (!opts.quiet && this.game.audio) this.game.audio.sfx('error');
    this.shown = { kind, message, acts };
  }
  hide() { this.el.classList.add('hidden'); }
  _can(a) {
    const g = this.game;
    if (a === 'retrySave') return g.state === 'game';
    if (a === 'lobby') return g.state === 'game' || g.state === 'spawn';
    if (a === 'retryMatch') return !!g.ui.match;
    if (a === 'account') return !!g.ui.account;
    return true;
  }
  _act(a) {
    const g = this.game; this.hide();
    if (a === 'retrySave') { if (g.saveGame()) g.ui.toast('Game saved', 'good'); }
    else if (a === 'reconnect') g.net.connect();
    else if (a === 'lobby') { if (g.mp && g.mp.inWorld) g.mp.leaveWorld(); g.goLobby(); }
    else if (a === 'reload') location.reload();
    else if (a === 'retryMatch') g.ui.match.find();
    else if (a === 'account') g.ui.account.open();
  }
}
ErrorManager.LABEL = { retrySave: 'Try again', reconnect: 'Reconnect', lobby: 'Back to lobby', reload: 'Reload', retryMatch: 'Retry', account: 'Account', dismiss: 'Dismiss' };

/* =========================================================
   Notifier (Parts 27 + 28): one notification system.
   • Spotlight (top centre, below the compass): big one-at-a-
     time popups — level-up, rare finds, discovery cards and
     story cards — wait in a queue instead of stacking on top
     of each other.
   • Feed (right column, directly under the mini-map / weather
     panel): toasts, achievement and cosmetic pops, and the
     "+items" resource feedback, in one stack whose height is
     limited so it never reaches the touch buttons or the
     hotbar. Categories (mission, resource, clan, raid, base,
     trade, achievement, story) get their own icon and colour,
     and the important ones are also kept in the notification
     center (bell).
   ========================================================= */
const NOTE_CATS = {
  mission: { icon: '🎯', cls: 'n-mission', center: 'mission' }, resource: { icon: '📦', cls: 'n-resource' }, clan: { icon: '🛡', cls: 'n-clan', center: 'clan' },
  raid: { icon: '⚔', cls: 'n-raid', center: 'raid', kind: 'danger' }, base: { icon: '🏠', cls: 'n-base', center: 'base', kind: 'warn' }, trade: { icon: '💰', cls: 'n-trade', center: 'trade' },
  achievement: { icon: '🏆', cls: 'n-ach', center: 'mission' }, story: { icon: '📖', cls: 'n-story', center: 'quest' },
};
class Notifier {
  constructor(ui) {
    this.ui = ui; this.game = ui.game;
    this.q = []; this.cur = null; this.shown = []; // spotlight queue + history (tests)
    this._mount();
    this._patch();
    ui.spot = (kind, fn, ms) => this.spot(kind, fn, ms);
    ui.note = (cat, text, kind, noCenter) => this.note(cat, text, kind, noCenter);
    setInterval(() => this.layout(), 700);
  }
  _mount() {
    let st = document.getElementById('rstack');
    if (!st) { st = document.createElement('div'); st.id = 'rstack'; document.body.appendChild(st); }
    const ach = document.getElementById('ach-pop') || (() => { const d = document.createElement('div'); d.id = 'ach-pop'; return d; })();
    for (const el of [ach, document.getElementById('toasts'), document.getElementById('feedback')]) if (el) st.appendChild(el);
    this.stack = st;
    this.layout();
  }
  /* keep the feed directly below the mini-map / weather panel and above the touch controls and hotbar */
  layout() {
    const st = this.stack; if (!st) return;
    const vis = (el) => el && el.offsetParent !== null && el.getBoundingClientRect().height > 0;
    const mm = document.getElementById('minimap'), wp = document.querySelector('#scr-game .hud-tr');
    let top = 96;
    for (const el of [mm, wp]) if (vis(el)) top = Math.max(top, el.getBoundingClientRect().bottom + 10);
    if (this.game.state !== 'game') top = 86;
    let bottom = innerHeight - 120, right = 14; // above the hotbar, at the right edge
    if (this.game.touch && this.game.touch.active) {
      // touch: keep clear of the buttons on the right — sit left of the button column if it reaches up under the mini-map
      const btns = [...document.querySelectorAll('#touch-ui .tc-btn')].filter(vis).map((b) => b.getBoundingClientRect()).filter((r) => r.left > innerWidth * 0.5);
      const reach = btns.filter((r) => r.top < top + 150);
      if (reach.length) { right = Math.round(innerWidth - Math.min(...reach.map((r) => r.left)) + 8); bottom = Math.min(bottom, innerHeight - 70); }
      const under = btns.filter((r) => r.right > innerWidth - right - 260 && r.left < innerWidth - right && r.bottom > top);
      for (const r of under) if (r.top - 8 < bottom) bottom = Math.max(top + 60, r.top - 8);
    }
    st.style.top = Math.round(top) + 'px';
    st.style.right = right + 'px';
    st.style.maxHeight = Math.max(60, Math.round(bottom - top)) + 'px';
    st.style.width = Math.min(400, Math.max(200, innerWidth * 0.46 - right)) + 'px';
    this.box = { top, bottom };
    // spotlight slot: right under an open story card, else at the top centre
    const sc = document.getElementById('story-card'), cardOn = sc && !sc.classList.contains('hidden') && sc.getBoundingClientRect().height > 0 && !this.ui.openWindow; // (fixed elements have no offsetParent)
    const spot = cardOn ? Math.round(sc.getBoundingClientRect().bottom + 10) : 112;
    // the feed never covers an open story card: it moves below it, or waits (hidden, entries kept) when there is no room
    let yieldFeed = false;
    if (cardOn) { const c = sc.getBoundingClientRect(), f = st.getBoundingClientRect(); if (f.left < c.right && f.right > c.left && f.top < c.bottom) { if (bottom - (c.bottom + 8) >= 90) { st.style.top = Math.round(c.bottom + 8) + 'px'; st.style.maxHeight = Math.round(bottom - c.bottom - 8) + 'px'; } else yieldFeed = true; } }
    st.classList.toggle('yield', yieldFeed);
    document.documentElement.style.setProperty('--spot-top', spot + 'px');
  }
  /* ---------- spotlight queue ---------- */
  /* fn shows the popup; it may return a promise (story cards wait for CONTINUE) — otherwise the slot lasts ms */
  spot(kind, fn, ms = 3200) {
    // the same rare find twice in a row collapses into one
    if (kind === 'rare' && this.q.some((x) => x.kind === 'rare' && x.sig === fn.sig)) return;
    this.q.push({ kind, fn, ms, sig: fn.sig });
    if (this.q.length > 8) this.q.splice(1, this.q.length - 8); // never a long backlog of old popups
    this._next();
  }
  _next() {
    if (this.cur || !this.q.length) return;
    const C = this.game.cine; if (C && C.active && C.active.camera) { clearTimeout(this._wait); this._wait = setTimeout(() => this._next(), 500); return; } // wait for the camera moment to end
    const it = this.cur = this.q.shift();
    this.shown.push(it.kind); if (this.shown.length > 50) this.shown.shift();
    let r;
    try { r = it.fn(); } catch (e) { console.error(e); }
    const done = () => { if (this.cur === it) { this.cur = null; setTimeout(() => this._next(), 200); } };
    if (r && r.then) r.then(done, done); else setTimeout(done, it.ms);
  }
  busy() { return !!this.cur; }
  /* ---------- feed ---------- */
  note(cat, text, kind, noCenter) {
    const C = NOTE_CATS[cat] || NOTE_CATS.mission;
    const t = document.createElement('div');
    t.className = `toast note ${kind || C.kind || 'info'} ${C.cls}`;
    t.innerHTML = `<i>${C.icon}</i><span></span>`;
    t.querySelector('span').textContent = L.tr(String(text));
    const box = document.getElementById('toasts');
    box.appendChild(t);
    while (box.children.length > 5) box.firstChild.remove();
    setTimeout(() => t.classList.add('out'), cat === 'raid' ? 6500 : 4200); setTimeout(() => t.remove(), cat === 'raid' ? 7000 : 4700);
    if (C.center && !noCenter && this.game.notify) this.game.notify(C.center, `${C.icon} ${text}`);
    if (cat === 'raid') this.game.audio.sfx('alert');
    return t;
  }
  /* ---------- route the existing popups through the queue ---------- */
  _patch() {
    const ui = this.ui, P = ui.prog, I = ui.inv, M = ui.map;
    if (P && P.levelUp) { const o = P.levelUp.bind(P); P.levelUp = (Lv) => this.spot('levelup', () => o(Lv), 3400); }
    if (I && I.rareFind) { const o = I.rareFind.bind(I); I.rareFind = (id, first) => { const f = () => o(id, first); f.sig = id; this.spot('rare', f, 2600); }; }
    if (M && M.discoveryCard) { const o = M.discoveryCard.bind(M); M.discoveryCard = (l, lt, lines) => this.spot('discovery', () => { o(l, lt, lines); const el = document.getElementById('discovery-card'); clearTimeout(M._dcT); M._dcT = setTimeout(() => el.classList.add('hidden'), 4800); }, 4900); }
  }
}

/* =========================================================
   I18nManager (Part 13): English and Bangla · Parts 27/28: German.
   • New UI uses keys:  L.t('set.fov')  → LANG[lang][key], falling
     back to English, then to the text given by the caller.
   • Existing game text is English source text (gettext-style
     msgids): L.tr('Inventory') looks it up in LANG_SRC[lang]
     (case-insensitive, emoji/numbers around the words kept) and
     in a list of patterns for messages with values in them.
   • A DOM localiser translates text nodes as the UI renders them
     (menus, windows, HUD, toasts, prompts), and restores English
     when you switch back. Player-written text (chat, names,
     bios) is marked translate="no" and never touched.
   • Item, category and rarity names are swapped in the data.
   Missing translations fall back to English (controlled fallback).
   ========================================================= */
class I18nManager {
  constructor() {
    this.lang = 'en';
    this.orig = new WeakMap();       // text node → English original
    this.origAttr = new WeakMap();   // element → { title, placeholder }
    this.missing = new Set();        // English strings seen without a translation (for the translation report)
    this.obs = null;
    this._busy = false;
  }
  get langs() { return [['en', 'English'], ['bn', 'বাংলা (Bangla)'], ['de', 'Deutsch (German)']]; }
  /* per-language data tables (Parts 27/28: German) */
  tables(code = this.lang) { return code === 'bn' ? { item: ITEM_BN, cat: CAT_BN, rar: RAR_BN } : code === 'de' && typeof ITEM_DE !== 'undefined' ? { item: ITEM_DE, cat: CAT_DE, rar: RAR_DE } : null; }
  t(key, vars, fallback) {
    let s = (LANG[this.lang] && LANG[this.lang][key]) ?? LANG.en[key] ?? fallback ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return s;
  }
  /* translate English source text; returns the English text when there is no translation */
  tr(text) {
    if (this.lang === 'en' || !text || typeof text !== 'string' || !/[A-Za-z]/.test(text)) return text;
    const src = LANG_SRC[this.lang];
    if (!src) return text;
    const look = (k) => src[k] || (this.names && this.names[k]);
    const exact = look(text.trim().toLowerCase());
    if (exact) return text.replace(text.trim(), exact);
    // keep icons, numbers and punctuation around the words: "🎒 INVENTORY", "4× Rope", "Level 5"
    const m = text.match(/^([^A-Za-z]*)([A-Za-z][\s\S]*[A-Za-z.!?)]|[A-Za-z])([^A-Za-z]*)$/);
    if (m) {
      const core = m[2].replace(/[.!]$/, ''), punct = m[2].slice(core.length);
      const hit = look(core.toLowerCase());
      if (hit) return m[1] + hit + punct + m[3];
      for (const [re, fn] of LANG_PAT[this.lang] || []) { const r = core.match(re); if (r) return m[1] + fn(r, (x) => this.tr(x)) + punct + m[3]; }
    }
    if (this.collect) this.missing.add(text.trim());
    return text;
  }
  setLang(code) {
    if (!LANG[code]) code = 'en';
    const prev = this.lang;
    this.lang = code;
    document.documentElement.lang = code;
    document.body && document.body.classList.toggle('lang-bn', code === 'bn'); document.body && document.body.classList.toggle('lang-de', code === 'de');
    this._patchData();
    if (code === 'en') { this._stop(); if (prev !== 'en') this._restore(document.body); }
    else { if (prev !== 'en' && prev !== code) this._restore(document.body); /* Parts 27/28: Bangla ↔ German goes back to English first */ this._translateTree(document.body); this._start(); }
    for (const f of this.listeners || []) try { f(code); } catch (e) { console.error(e); }
  }
  onChange(f) { (this.listeners = this.listeners || []).push(f); }
  /* ---------- game data: item / category / rarity names ---------- */
  _patchData() {
    const T = this.tables(), bn = !!T;
    const swap = (obj, field, val) => { const k = '_en_' + field; if (obj[k] === undefined) obj[k] = obj[field]; obj[field] = val || obj[k]; };
    // item records are frozen (and replaced by admin content updates): swap in a copy with the translated name
    if (typeof ITEMS !== 'undefined') for (const id in ITEMS) {
      const it = ITEMS[id], en = it._en_name ?? it.name, want = (bn && T.item[id]) || en;
      if (it.name !== want || it._en_name === undefined) ITEMS[id] = Object.isFrozen(it) ? Object.freeze({ ...it, name: want, _en_name: en }) : Object.assign(it, { name: want, _en_name: en });
    }
    if (typeof CATEGORIES !== 'undefined') for (const c of CATEGORIES) swap(c, 'name', bn && T.cat[c.id]);
    // English item names inside messages ("Crafted 2× Rope") translate too
    this.names = {};
    if (bn && typeof ITEMS !== 'undefined') for (const id in ITEMS) if (T.item[id]) this.names[String(ITEMS[id]._en_name || '').toLowerCase()] = T.item[id];
    if (typeof RARITIES !== 'undefined') for (const r of RARITIES) swap(r, 'name', bn && T.rar[r.id]);
  }
  /* English name of an item even when Bangla is shown (for search and logs) */
  en(obj, field = 'name') { return obj['_en_' + field] ?? obj[field]; }
  /* ---------- DOM localiser ---------- */
  _skip(node) {
    for (let el = node.nodeType === 1 ? node : node.parentElement; el; el = el.parentElement) {
      if (el.getAttribute && el.getAttribute('translate') === 'no') return true;
      const tg = el.tagName;
      if (tg === 'SCRIPT' || tg === 'STYLE' || tg === 'TEXTAREA' || tg === 'CANVAS') return true;
    }
    return false;
  }
  _text(n) {
    const cur = n.nodeValue;
    if (!/[A-Za-z]/.test(cur)) return;
    const known = this.orig.get(n);
    // a node we translated and nobody changed since: nothing to do
    if (known && n._tr === cur) return;
    if (this._skip(n)) return;
    const t = this.tr(cur);
    if (t !== cur) { this.orig.set(n, cur); n._tr = t; n.nodeValue = t; }
  }
  _attrs(el) {
    if (this._skip(el)) return;
    for (const a of ['title', 'placeholder', 'aria-label']) {
      const v = el.getAttribute(a);
      if (!v || !/[A-Za-z]/.test(v)) continue;
      const t = this.tr(v);
      if (t !== v) { const o = this.origAttr.get(el) || {}; if (!(a in o)) o[a] = v; this.origAttr.set(el, o); el.setAttribute(a, t); }
    }
  }
  _keyed(el) {
    const k = el.getAttribute('data-i18n');
    if (k) el.textContent = this.t(k, null, el._i18nEn || (el._i18nEn = el.textContent));
  }
  _translateTree(root) {
    if (!root) return;
    this._busy = true;
    try {
      if (root.nodeType === 3) { this._text(root); return; }
      if (root.nodeType !== 1) return;
      if (root.hasAttribute('data-i18n')) this._keyed(root);
      for (const el of root.querySelectorAll('[data-i18n]')) this._keyed(el);
      this._attrs(root);
      for (const el of root.querySelectorAll('[title],[placeholder],[aria-label]')) this._attrs(el);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) this._text(n);
    } finally { this._busy = false; }
  }
  _restore(root) {
    this._busy = true;
    try {
      for (const el of root.querySelectorAll('[data-i18n]')) this._keyed(el);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) { const o = this.orig.get(n); if (o !== undefined && n._tr === n.nodeValue) n.nodeValue = o; this.orig.delete(n); }
      for (const el of root.querySelectorAll('[title],[placeholder],[aria-label]')) { const o = this.origAttr.get(el); if (o) { for (const a in o) el.setAttribute(a, o[a]); this.origAttr.delete(el); } }
    } finally { this._busy = false; }
  }
  _start() {
    if (this.obs || !window.MutationObserver) return;
    this.obs = new MutationObserver((list) => {
      if (this._busy) return;
      this._busy = true;
      try {
        for (const m of list) {
          if (m.type === 'characterData') this._text(m.target);
          else if (m.type === 'attributes') this._attrs(m.target);
          else for (const n of m.addedNodes) { this._busy = false; this._translateTree(n); this._busy = true; }
        }
      } finally { this._busy = false; }
    });
    this.obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  }
  _deVals() { if (!this._dv) { this._dv = new Set(); for (const o of [LANG.de || {}, LANG_SRC.de || {}, typeof ITEM_DE !== 'undefined' ? ITEM_DE : {}]) for (const k in o) this._dv.add(String(o[k]).toLowerCase()); } return this._dv; }
  _stop() { if (this.obs) { this.obs.disconnect(); this.obs = null; } }
  /* share of the visible UI text that has a translation (for tests and the language page) */
  coverage(root = document.body) {
    let total = 0, done = 0;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const v = n.nodeValue.trim();
      if (!/[A-Za-z]{2}/.test(v) && !/[ঀ-৿]/.test(v)) continue;
      if (this._skip(n) || !n.parentElement || !n.parentElement.offsetParent) continue;
      total++;
      if (this.lang === 'de') { if (this.orig.has(n) || (n.parentElement.closest && n.parentElement.closest('[data-i18n]')) || this._deVals().has(v.toLowerCase())) done++; }
      else if (!/[A-Za-z]{2}/.test(v)) done++;
    }
    return { total, done, pct: total ? done / total : 1 };
  }
}
const L = new I18nManager();

/* =========================================================
   SaveManager: persistent profile, settings and 3 world save
   slots in localStorage (with in-memory fallback).
   ========================================================= */
const DEFAULT_SETTINGS = {
  quality: 'high', renderScale: 1, fullscreen: false, musicVol: 0.6, sfxVol: 0.8,
  sensitivity: 1.0, invertY: false, fov: 70, showFps: false, dayMinutes: null, // null = the server's default day length (Part 10 admin setting)
 
  keys: { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', crouch: 'KeyC', interact: 'KeyE', alt: 'KeyQ', holster: 'KeyH', inventory: 'Tab', build: 'KeyB', rotate: 'KeyR', journal: 'KeyJ' },
};

const DEFAULT_PROFILE = () => ({
  name: 'Survivor' + Math.floor(1000 + Math.random() * 9000), level: 1, xp: 0, coins: 500, gems: 20, energy: 100,
  character: 'kai', outfit: 0, accessory: 'none', island: 'desert',
  owned: { outfits: [], accessories: [] }, stash: {},
  friends: [], clan: null, daily: { streak: 0, lastClaim: null }, missionsClaimed: [],
  stats: { wood: 0, stone: 0, scrap: 0, crafted: 0, structures: 0, campfires: 0, days: 0, cooked: 0, discoveries: 0, maps: 0, playtime: 0 },
  unlockedIslands: ['desert'], created: Date.now(), roomCode: null, serverAddress: '', avatarColor: '#2a9fd6',
});

const SAVE_VERSION = 31; // Parts 29–31
class SaveManager {
  constructor() {
    this.prefix = 'islandSurvival100.';
    this.mem = {};
    try { localStorage.setItem(this.prefix + 'test', '1'); localStorage.removeItem(this.prefix + 'test'); this.ok = true; } catch (e) { this.ok = false; }
    // Part 13: settings are validated against the schema (old versions migrated, bad values replaced)
    const rawSettings = this._get('settings');
    this.firstRun = !rawSettings;
    this.settings = typeof SettingsManager !== 'undefined' ? SettingsManager.sanitize(rawSettings) : this._merge(DEFAULT_SETTINGS, rawSettings || {});
    this.profile = this._merge(DEFAULT_PROFILE(), this._get('profile') || {});
  }
  _merge(def, val) {
    const out = Array.isArray(def) ? [] : {};
    for (const k in def) out[k] = def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) ? this._merge(def[k], (val && val[k]) || {}) : val && val[k] !== undefined ? val[k] : def[k];
    for (const k in val || {}) if (!(k in out)) out[k] = val[k];
    return out;
  }
  _get(k) {
    try { const s = this.ok ? localStorage.getItem(this.prefix + k) : this.mem[k]; return s ? JSON.parse(s) : null; } catch (e) { console.warn('Save read failed', k, e); return null; }
  }
  _set(k, v) {
    const s = JSON.stringify(v);
    if (this.ok) { try { localStorage.setItem(this.prefix + k, s); return true; } catch (e) { console.warn('Save write failed', e); return false; } }
    this.mem[k] = s; return true;
  }
  _del(k) { if (this.ok) localStorage.removeItem(this.prefix + k); else delete this.mem[k]; }
  saveSettings() { return this._set('settings', this.settings); }
  saveProfile() { return this._set('profile', this.profile); }
  resetSettings() { this.settings = typeof SettingsManager !== 'undefined' ? SettingsManager.defaults() : JSON.parse(JSON.stringify(DEFAULT_SETTINGS)); this.saveSettings(); }
  // ---- world slots ----
  slotKey(i) { return 'slot' + i; }
  listSlots() {
    const out = [];
    for (let i = 0; i < 3; i++) { const d = this._get(this.slotKey(i)); out.push(d ? d.meta : null); }
    return out;
  }
  saveWorld(slot, data) {
    data.meta = { slot, date: Date.now(), island: data.island, day: data.day, character: data.character.id, hour: data.time };
    data.saveVersion = SAVE_VERSION; // Parts 29–31: versioned saves
    // keep the previous good save as a backup before writing the new one (recovery if the new one is damaged)
    try { const prev = this.ok ? localStorage.getItem(this.prefix + this.slotKey(slot)) : this.mem[this.slotKey(slot)]; if (prev && this.validWorld(JSON.parse(prev))) { if (this.ok) localStorage.setItem(this.prefix + this.slotKey(slot) + '.bak', prev); else this.mem[this.slotKey(slot) + '.bak'] = prev; } } catch (e) { /* backup is best effort (quota) */ }
    const ok = this._set(this.slotKey(slot), data);
    if (ok) this._set('lastSlot', slot);
    return ok;
  }
  validWorld(d) { return !!(d && typeof d === 'object' && typeof d.island === 'string' && d.player && Array.isArray(d.player.pos || [0, 0, 0]) && typeof d.day === 'number'); }
  /* a damaged or invalid slot falls back to its backup (the caller is told via this.recovered) */
  loadWorld(slot) {
    this.recovered = null;
    const d = this._get(this.slotKey(slot));
    if (d === null && !this._raw(this.slotKey(slot))) return null;
    if (this.validWorld(d)) return d;
    const b = this._get(this.slotKey(slot) + '.bak');
    if (this.validWorld(b)) { this.recovered = slot; return b; }
    return null;
  }
  _raw(k) { try { return this.ok ? localStorage.getItem(this.prefix + k) : this.mem[k]; } catch (e) { return null; } }
  deleteWorld(slot) { this._del(this.slotKey(slot)); }
  lastSlot() { const s = this._get('lastSlot'); return s === null ? null : s; }
  hasContinue() { const s = this.lastSlot(); return s !== null && !!this._get(this.slotKey(s)); }
}

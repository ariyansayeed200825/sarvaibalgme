/* =========================================================
   AppearanceManager (Part 20): the survivor's own look
   (natural hair, hair colour, eyes, brows, stubble, "hide
   worn clothing"), restoring the original approved look,
   and the player's facial expressions.
   - Appearance choices are purely visual: they never touch
     stats (worn clothing keeps working when it is hidden).
   - Saved in the profile, sent to the server with the
     profile (validated there) and to other players in the
     movement state as a compact code.
   ========================================================= */
class AppearanceManager {
  constructor(game) {
    this.game = game;
    this.sayT = 0;
    this._syncT = null;
  }
  get a() {
    const p = this.game.save.profile;
    if (!p.appearance || typeof p.appearance !== 'object') p.appearance = {};
    return p.appearance;
  }
  /* keep only valid values (old / edited saves) */
  sanitize() {
    const a = this.a, d = appearanceDecode(appearanceEncode(a)) || {};
    for (const k of ['hair', 'hairCol', 'eyes', 'brows', 'facial']) { if (a[k] !== undefined && a[k] !== d[k]) delete a[k]; }
    if (a.hideGear !== undefined) a.hideGear = !!a.hideGear;
    return a;
  }
  code() { return appearanceEncode(this.a); }
  look() { return appearanceLook(this.a); }
  hideGear() { return !!this.a.hideGear; }
  get(key) { const a = this.a; return a[key] || { hair: 'orig', hairCol: 'orig', eyes: 'dark', brows: 'natural', facial: 'none' }[key]; }
  options(key) {
    const A = APPEARANCE;
    if (key === 'hair') return A.hair.map((id) => ({ id, name: id === 'orig' ? `Original (${this._def().hairStyle})` : id[0].toUpperCase() + id.slice(1) }));
    return (A[key] || []).map((o) => ({ id: o.id, name: o.name, col: o.col }));
  }
  _def() { const id = (this.game.character && this.game.character.id) || this.game.save.profile.character; return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0]; }
  /* change one free appearance option; cosmetics covering the same thing are taken off so the choice is visible */
  set(key, id) {
    if (!['hair', 'hairCol', 'eyes', 'brows', 'facial'].includes(key)) return { error: 'Unknown option' };
    if (!this.options(key).some((o) => o.id === id)) return { error: 'That option is not available' };
    const a = this.a;
    a[key] = id; a.at = Date.now();
    const E = this.game.cos && this.game.cos.equip;
    if (E) { if (key === 'hair' && E.p.eq.hair) E.unequip('hair'); if (key === 'hairCol' && E.p.eq.haircolor) E.unequip('haircolor'); if (key === 'facial' && id !== 'none' && E.p.eq.face && /beard|mustache/.test(E.p.eq.face)) E.unequip('face'); }
    this.changed();
    return { ok: true };
  }
  setHideGear(v) { const a = this.a; a.hideGear = !!v; a.at = Date.now(); this.changed(); return { ok: true }; }
  /* back to the survivor's original, approved design: own hair, colours and face; no cosmetic overlays; worn clothing visible */
  restoreOriginal() {
    const p = this.game.save.profile;
    p.appearance = { at: Date.now() };
    const E = this.game.cos && this.game.cos.equip, removed = [];
    if (E) for (const S of COS_SLOTS) if (S.group === 'char' && S.id !== 'idle' && E.p.eq[S.id]) { removed.push(S.id); delete E.p.eq[S.id]; }
    if (E && removed.length) { E.apply(); }
    this.changed();
    return { ok: true, removed };
  }
  isOriginal() {
    const a = this.a, E = this.game.cos && this.game.cos.equip;
    const free = !a.hideGear && ['hair', 'hairCol', 'eyes', 'brows', 'facial'].every((k) => !a[k] || a[k] === { hair: 'orig', hairCol: 'orig', eyes: 'dark', brows: 'natural', facial: 'none' }[k]);
    return free && !(E && COS_SLOTS.some((S) => S.group === 'char' && S.id !== 'idle' && E.p.eq[S.id]));
  }
  changed() {
    const g = this.game;
    g.save.saveProfile();
    if (g.state === 'game') g.refreshLook(true);
    if (g.characters && g.characters.model) g.characters.rebuild();
    if (g.ui && g.ui.inv) g.ui.inv.portraitDirty = true;
    // the profile copy on the server (restores this look when you sign in on another device)
    clearTimeout(this._syncT);
    this._syncT = setTimeout(() => { if (g.net && g.net.online) g.net.syncProfile(); }, 600);
  }
  payload() { const a = this.a; return { code: this.code(), at: a.at || 0 }; }
  /* signed in: take the server copy when it is newer than this device's */
  fromServer(ap) {
    if (!ap || typeof ap.code !== 'string') return false;
    const d = appearanceDecode(ap.code);
    if (!d || !(ap.at > (this.a.at || 0))) return false;
    const a = { at: ap.at };
    for (const k of ['hair', 'hairCol', 'eyes', 'brows', 'facial']) a[k] = d[k];
    if (d.hideGear) a.hideGear = true;
    this.game.save.profile.appearance = a;
    this.changed();
    return true;
  }
  /* ---------------- expressions ---------------- */
  react(expr, secs = 2, delay = 0) {
    const m = this.game.playerModel;
    if (!m) return;
    if (delay) { setTimeout(() => m.react(expr, secs), delay * 1000); return; }
    m.react(expr, secs);
  }
  say(secs = 1.4) { this.sayT = secs; }
  /* the player's face follows what is happening: talking, tired, hungry / cold, sleeping, reactions */
  update(dt) {
    const g = this.game, m = g.playerModel, p = g.player;
    if (!m || !p) return;
    if (this.sayT > 0) this.sayT -= dt;
    const W = g.weather, F = p.flags || {};
    let ex = null;
    if (p.lying) ex = 'sleeping';
    else if (this.sayT > 0) ex = 'talking';
    else if (p.exhausted || (F.t && p.stamina < 18)) ex = 'tired';
    else if (p.hunger < 12 || p.thirst < 12 || p.health < 25 || F.c) ex = 'sad';
    else if (F.t) ex = 'tired';
    else if (g.ui && g.ui.npcDialogOpen) ex = 'neutral';
    m.expr = ex;
    m.talking = this.sayT > 0;
  }
}

/* =========================================================
   CharacterManager: survivor roster, outfits & accessories
   (with shop ownership), 3D preview controls (rotate, zoom,
   animation demo, preview lighting) and persistence.
   ========================================================= */
const PREVIEW_LIGHTS = {
  Day: { hour: 10.5, extra: null },
  Sunset: { hour: 18.15, extra: null },
  Campfire: { hour: 22, extra: { offset: [1.0, 0.7, 1.3], color: [1.0, 0.5, 0.15], intensity: 6 } },
  Studio: { hour: 13, extra: { offset: [-1.3, 1.9, 1.6], color: [0.55, 0.75, 1.0], intensity: 5 } },
};

class CharacterManager {
  constructor(game) {
    this.game = game;
    const p = game.save.profile;
    this.sel = { id: p.character, outfit: p.outfit, accessory: p.accessory, name: p.survivorName || p.name };
    this.previewYaw = 0;
    this.zoom = 0.4;
    this.demoAnim = 'idle';
    this.lighting = 'Day';
    this.model = null;
  }
  get def() { return CHARACTERS.find((c) => c.id === this.sel.id) || CHARACTERS[0]; }
  /* Part 14: shop outfits and accessories are cosmetics now (one ownership record in profile.cos) */
  outfitOwned(charId, idx) {
    const c = CHARACTERS.find((x) => x.id === charId);
    return !c.outfits[idx].shop || this.game.cos.cos.has(`outfit_${charId}_${idx}`);
  }
  accessoryOwned(id) {
    const a = ACCESSORIES.find((x) => x.id === id);
    return !!a && (!a.shop || this.game.cos.cos.has('acc_' + id));
  }
  /* the cosmetics shown on the preview: the store's try-on loadout while it is open, otherwise the equipped one */
  cosLook() { const E = this.game.cos && this.game.cos.equip, app = this.game.appearance ? this.game.appearance.look() : {}; return E ? { c: E.resolve(this.game.state === 'store' && E.previewEq ? E.previewEq : undefined), app } : { app }; } // Part 20: own look too
  createModel() {
    this.model = new CharacterModel(this.game.renderer.gl, this.sel.id, this.sel.outfit, this.sel.accessory, this.cosLook());
    return this.model;
  }
  rebuild() { if (this.model) this.model.build(this.sel.id, this.sel.outfit, this.sel.accessory, this.cosLook()); }
  select(id) {
    this.sel.id = id;
    if (!this.outfitOwned(id, this.sel.outfit)) this.sel.outfit = 0;
    this.rebuild();
    this.game.audio.sfx('click');
  }
  cycleOutfit(d) {
    const n = this.def.outfits.length;
    this.sel.outfit = (this.sel.outfit + d + n) % n;
    this.rebuild();
    this.game.audio.sfx('click');
  }
  setAccessory(id) {
    if (!this.accessoryOwned(id)) { this.game.ui.toast('Unlock this accessory in the Shop.', 'warn'); this.game.audio.sfx('error'); return false; }
    this.sel.accessory = id; this.rebuild(); this.game.audio.sfx('click');
    return true;
  }
  setAnim(a) { this.demoAnim = a; if (this.model) this.model.play(a === 'jump' ? 'jump' : a); this.jumpT = 0; }
  validSelection() { return this.outfitOwned(this.sel.id, this.sel.outfit) && this.accessoryOwned(this.sel.accessory); }
  confirm() {
    if (!this.validSelection()) return false;
    const p = this.game.save.profile;
    p.character = this.sel.id; p.outfit = this.sel.outfit; p.accessory = this.sel.accessory;
    p.survivorName = (this.sel.name || '').trim() || this.def.name;
    this.sel.name = p.survivorName;
    this.game.save.saveProfile();
    return true;
  }
  /* animate the preview: walk/run in place, periodic jump */
  updatePreview(dt) {
    const m = this.model;
    if (!m) return;
    const a = this.demoAnim;
    if (a === 'jump') {
      this.jumpT = (this.jumpT || 0) + dt;
      const t = this.jumpT % 1.3;
      const h = t < 0.7 ? Math.sin((t / 0.7) * Math.PI) * 0.9 : 0;
      m.play(t < 0.7 ? 'jump' : 'idle');
      m.root.pos[1] = this.basePos[1] + h;
    } else if (a === 'wave' && m.anim !== 'wave') m.play('wave');
    else if (a !== 'wave') { m.play(a); if (this.basePos) m.root.pos[1] = this.basePos[1]; }
    m.update(dt, a === 'run' ? 6 : a === 'walk' ? 2.5 : 0);
  }
  applyLighting(stagePos) {
    const L = PREVIEW_LIGHTS[this.lighting] || PREVIEW_LIGHTS.Day;
    const dn = this.game.dayNight;
    dn.time = L.hour;
    dn.apply(ISLANDS[0].sky);
    if (L.extra && stagePos) {
      const d = this.game.world.lobby.dir, r = this.game.world.lobby.right, o = L.extra.offset;
      this.game.world.extraLights = [{ pos: [stagePos[0] - d[0] * o[2] + r[0] * o[0], stagePos[1] + o[1], stagePos[2] - d[2] * o[2] + r[2] * o[0]], intensity: L.extra.intensity, color: L.extra.color }];
    } else this.game.world.extraLights = [];
  }
}

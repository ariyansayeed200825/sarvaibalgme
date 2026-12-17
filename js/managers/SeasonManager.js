/* =========================================================
   SeasonManager (Part 16): the season calendar and its effects.
   - single player: the season follows the game day (day 1 is the
     first day of spring; each season lasts GAME_CFG.seasonDays days)
   - shared worlds: the server's world calendar decides, so every
     player in a world has the same season
   - effects (scaled per island by ISLAND_CLIMATE): temperature,
     weather chances (Climate.weights), daylight hours (sunrise /
     sunset), vegetation colour, crop growth, soil drying and thirst,
     wildlife numbers, snow line on the mountain
   Owned by GameManager as game.seasons. Saved with the world.
   ========================================================= */
class SeasonManager {
  constructor(game) {
    this.game = game;
    this.server = null; // { idx, day, len, at } from the server in shared worlds
    this.seen = [];
    this.last = null;
    this._tint = null;
  }
  get len() { return (this.server && this.server.len) || GAME_CFG.seasonDays || 25; }
  /* current season: { idx, id, def, day, len, left, year } */
  get cur() {
    if (this.server && this.game.mp && this.game.mp.inWorld) {
      const S = this.server, days = Math.floor((Date.now() - S.at) / S.dayMs); // days passed since the server told us
      return Climate.season((S.idx * S.len) + S.day + days, S.len);
    }
    return Climate.season(this.game.dayNight.day, this.len);
  }
  get id() { return this.cur.id; }
  get def() { return this.cur.def; }
  get island() { return this.game.world && this.game.world.def ? this.game.world.def.id : 'desert'; }
  get climate() { return ISLAND_CLIMATE[this.island] || ISLAND_CLIMATE.desert; }
  /* season's effect, softened on tropical islands */
  soft(v) { return this.climate.tropical ? 1 + (v - 1) * 0.5 : v; }
  tempOffset() { return Climate.seasonTemp(this.island, this.cur.idx); }
  daylight() { return Climate.daylight(this.island, this.cur.idx); }
  sunrise() { return 12 - this.daylight() / 2; }
  sunset() { return 12 + this.daylight() / 2; }
  growth() { return this.soft(this.def.growth); }
  waterUse() { return this.soft(this.def.water); }
  animals() { return this.soft(this.def.animals); }
  /* vegetation colour [r, g, b, strength] for green leaves and grass; tropical islands barely change */
  tint() {
    const t = this.def.tint, k = this.climate.tropical ? 0.3 : 1;
    return [t[0], t[1], t[2], t[3] * k];
  }
  /* mountain snow line (metres): low in winter, high in summer */
  snowLine() {
    const L = this.climate.snowLine;
    if (!L) return 999;
    return L + [0, 8, -2, -10][this.cur.idx];
  }
  restore(d) {
    this.seen = Array.isArray(d && d.seen) ? d.seen.filter((s) => CLIMATE_SEASONS.some((c) => c.id === s)) : [];
    this.last = d && CLIMATE_SEASONS.some((c) => c.id === d.last) ? d.last : null;
    this._checkT = 0;
  }
  serialize() { return { seen: this.seen.slice(), last: this.last, id: this.id, day: this.cur.day }; }
  /* shared worlds: the server sends its world calendar with the weather */
  setServer(s) {
    if (!s || !Number.isFinite(s.season) || !Number.isFinite(s.sday)) return;
    this.server = { idx: Math.max(0, Math.min(3, s.season | 0)), day: Math.max(1, s.sday | 0), len: Math.max(1, s.slen | 0 || 25), dayMs: Math.max(60000, +s.dayMs || 720000), at: Date.now() };
  }
  /* once a second: season changes (notification, journal, stats) */
  update(dt) {
    this._checkT = (this._checkT || 0) - dt;
    if (this._checkT > 0) return;
    this._checkT = 1;
    const g = this.game, c = this.cur;
    if (!this.seen.includes(c.id)) { this.seen.push(c.id); g.stats('seasons_seen', 1); }
    if (this.last && this.last !== c.id) {
      g.notify && g.notify('discovery', `${c.def.icon} ${c.def.name} has begun — ${c.def.desc}`);
      g.ui.toast(`${c.def.icon} ${c.def.name} has begun`, 'info');
      if (g.story && g.story.addLog) g.story.addLog(`${c.def.icon} ${c.def.name} began on day ${g.dayNight.day}`);
      g.audio && g.audio.sfx && g.audio.sfx('alert');
    }
    this.last = c.id;
    if (g.audio) g.audio.season = c.id;
  }
}

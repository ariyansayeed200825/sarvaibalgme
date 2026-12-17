/* =========================================================
   ContentManager (Part 10): applies the content and settings
   that server admins manage (items, recipes, quests, NPCs,
   islands, loot, events, game settings…) on top of the game
   data. The server sends them on sign-in and whenever an admin
   changes something; the last version is cached on this device
   so single-player games use the same rules. All validation
   happens on the server; ContentRules (shared with the server)
   applies the changes and restores the shipped data when an
   override is removed.
   ========================================================= */
class ContentManager {
  constructor(game) {
    this.game = game;
    this.rev = 0;
    this.motd = '';
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem('islandsurvival_content') || 'null'); } catch (e) { cached = null; }
    if (cached) this.apply(cached, true);
  }
  apply(payload, fromCache) {
    if (!payload || typeof payload !== 'object') return;
    if (!fromCache && payload.rev === this.rev && this.rev) return;
    try { ContentRules.apply(payload); } catch (e) { console.warn('Content could not be applied', e); return; }
    this.rev = payload.rev || 0;
    if (typeof L !== 'undefined' && L.lang !== 'en') L._patchData(); // Part 13: keep translated names on replaced records
    if (!fromCache) try { localStorage.setItem('islandsurvival_content', JSON.stringify(payload)); } catch (e) { /* storage full: keep in memory */ }
    const g = this.game;
    if (g.state === 'game' && !fromCache) {
      // refresh what is on screen: hotbar names, crafting list, quests, journal
      g.inventory.changed();
      g.quests.check();
      if (g.ui.openWindow === 'panel-inventory') g.ui.renderInventory();
      g.ui.renderObjectives();
    }
  }
}

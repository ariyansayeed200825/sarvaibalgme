/* =========================================================
   DiscoveryManager (Part 9): the Story Collection. Records
   every story discovery (notes, journals, ruins, abandoned
   structures, NPC conversations, historical objects, hidden
   locations, environmental clues, special quest items) when
   its real trigger happens, places readable story notes in
   the world, and shares discoveries in shared worlds.
   ========================================================= */
class DiscoveryManager {
  constructor(game, story) { this.game = game; this.story = story; this.found = {}; }
  get g() { return this.game; }
  has(id) { return !!this.found[id]; }
  count() { return Object.keys(this.found).length; }
  def(id) { return DISCOVERIES.find((d) => d.id === id); }
  /* record a discovery once; shared = learned from another player in a shared world */
  discover(id, opts = {}) {
    const d = this.def(id), g = this.g;
    if (!d || this.found[id]) return false;
    this.found[id] = { day: g.dayNight.day, island: g.world.def ? g.world.def.id : null, by: opts.by || null };
    g.stats('story_discoveries', 1);
    if (!opts.silent) g.notify('discovery', `📖 ${opts.by ? `${opts.by} discovered` : 'Story discovery'}: ${d.title}`);
    if (!opts.silent) {
      g.ui.toast(`📖 ${opts.by ? `${opts.by} discovered` : 'Story discovery'}: ${d.title}`, 'good', true);
      if (!opts.by) this.story.card(d.title, d.text, `${d.type} · ${d.island === 'any' ? 'The Islands' : ISLANDS.find((i) => i.id === d.island).name}`);
      g.audio.sfx('reward');
    }
    // shared worlds: tell the server, everyone in the world gets the entry
    if (!opts.by && g.mp && g.mp.inWorld && g.net.online) g.net.request('story_discover', { id }).catch(() => {});
    this.story.onDiscovery(id);
    return true;
  }
  /* ---- real gameplay triggers ---- */
  onLocation(locId, island) { for (const d of DISCOVERIES) if (d.trigger.loc === locId && (d.trigger.island === island || !d.trigger.island)) this.discover(d.id); }
  onTalk(npcId, level) { for (const d of DISCOVERIES) if (d.trigger.npc === npcId && level >= d.trigger.level) this.discover(d.id); }
  onQuest(qid) { for (const d of DISCOVERIES) if (d.trigger.quest === qid) this.discover(d.id); }
  onItems() { const inv = this.g.inventory; for (const d of DISCOVERIES) if (d.trigger.item && inv.count(d.trigger.item) >= (d.trigger.qty || 1)) this.discover(d.id); }
  onWeather(type) { for (const d of DISCOVERIES) if (d.trigger.weather && (type === d.trigger.weather || (d.trigger.weather === 'storm' && type === 'snowstorm'))) this.discover(d.id); }
  onDay(day) { for (const d of DISCOVERIES) if (d.trigger.day && day >= d.trigger.day) this.discover(d.id, { silent: day > d.trigger.day }); }
  onFlag(flag) { for (const d of DISCOVERIES) if (d.trigger.flag === flag) this.discover(d.id); }
  /* readable story notes (journals, glyphs, logs) placed at their island anchors */
  placeNotes() {
    const g = this.g, W = g.world, isl = W.def && W.def.id;
    if (!isl) return;
    for (const n of STORY_NOTES) {
      if (n.island !== isl) continue;
      const a = (g.explore.anchors && g.explore.anchors[n.at.replace(/^x_/, '')]) || (W.locations.find((l) => l.id === n.at) || {}).pos;
      if (!a) continue;
      const rng = MathU.rng(n.id.length * 977 + W.def.seed);
      let pos = null;
      for (let k = 0; k < 60 && !pos; k++) {
        const ang = rng() * 6.28, r = 2.5 + rng() * 4, x = a[0] + Math.cos(ang) * r, z = a[2] + Math.sin(ang) * r, h = W.terrain.heightAt(x, z);
        if (h > 0.3 && !W.nearbyColliders(x, z, 0.8).size) pos = [x, h + 0.02, z];
      }
      if (!pos) pos = [a[0] + 2, W.terrain.heightAt(a[0] + 2, a[2]) + 0.02, a[2]];
      const node = new Node(g.models.get('storyNote', () => Models.storyNote()), { pos, rot: [0, rng() * 6, 0] });
      W.root.add(node);
      const d = this.def(n.id);
      const res = g.resources.add('note', node, pos, { id: 'note_' + n.id, name: d.title, collide: false });
      res.story = n.id;
      if (this.has(n.id)) node.tint = [0.6, 0.6, 0.6];
    }
  }
  read(n) {
    const d = this.def(n.story), again = this.has(n.story);
    this.discover(n.story);
    n.node.tint = [0.6, 0.6, 0.6];
    if (again) this.story.card(d.title, d.text, 'Read again · Discovery Journal');
    this.game.stats('notes_read', 1);
    return { msg: `📖 ${d.title}` };
  }
  serialize() { return this.found; }
  restore(d) { this.found = d ? { ...d } : {}; }
}

/* =========================================================
   EndingManager (Part 9): multiple endings from real progress.
   Requirements are measured live (shown as "final objectives");
   endings are decided when Day 100 arrives (or when the final
   mission is claimed after Day 100). Earned endings are saved
   with the world and in the profile; the ending screen shows
   the final statistics and can be reviewed any time.
   ========================================================= */
class EndingManager {
  constructor(game, story) { this.game = game; this.story = story; this.earned = {}; this.decided = false; }
  /* live requirement checks: [{ label, have, need }] */
  requirements(id) {
    const g = this.game, Q = g.quests, P = g.progress, D = this.story.discoveries;
    const claimed = (q) => Q.st(q).status === 'claimed';
    const friends = g.npcs.list.filter((n) => g.npcs.level(n) >= 2).length + Object.entries(g.npcs.savedAll || {}).filter(([id, s]) => !g.npcs.get(id) && (s.friend || 0) >= FRIEND_LEVELS[2].min).length;
    const locs = Object.values(g.explore.s.discovered || {}).reduce((a, l) => a + l.length, 0) + (g.player ? g.player.discovered.filter((x) => !x.startsWith('x_')).length : 0);
    const day = g.dayNight.day;
    switch (id) {
      case 'journey': return [{ label: 'Main story complete (Heart of the Storm)', have: claimed('ms_25') ? 1 : 0, need: 1 }, { label: 'Days survived', have: Math.min(day, 100), need: 100 }];
      case 'truth': return [{ label: 'Tidestone mended', have: this.story.flags.tidestone_mended ? 1 : 0, need: 1 }, { label: 'Story discoveries', have: D.count(), need: 24 }];
      case 'settlement': return [{ label: 'Structures built', have: P.get('structures'), need: 80 }, { label: 'NPCs Friendly or better', have: friends, need: 6 }, { label: 'Farming level', have: g.farm.level, need: 3 }];
      case 'explorer': return [{ label: 'Islands visited', have: g.explore.s.visited.length, need: 6 }, { label: 'Locations discovered', have: locs, need: 35 }];
      case 'legend': return [{ label: 'Other endings earned', have: ['journey', 'truth', 'settlement', 'explorer'].filter((e) => this.met(e)).length, need: 4 }, { label: `Deaths: ${P.get('deaths') || 0} (3 or fewer allowed)`, have: (P.get('deaths') || 0) <= 3 ? 1 : 0, need: 1 }];
    }
    return [];
  }
  met(id) { return this.requirements(id).every((r) => r.have >= r.need); }
  /* decide the endings (once Day 100 is reached); can be called again to add endings earned later */
  evaluate(force) {
    const g = this.game;
    if (g.dayNight.day < 100 && !force) return [];
    const fresh = [];
    for (const E of ENDINGS) if (!this.earned[E.id] && this.met(E.id)) { this.earned[E.id] = { day: g.dayNight.day }; fresh.push(E); this.story.rewards.grant('ending:' + E.id, { coins: 500, xp: 500 }); }
    let first = false;
    if (!this.decided) { this.decided = first = true; if (!fresh.length && !Object.keys(this.earned).length) this.earned.survivor100 = { day: g.dayNight.day }; }
    const prof = g.save.profile;
    prof.endings = Array.from(new Set([...(prof.endings || []), ...Object.keys(this.earned)]));
    g.save.saveProfile();
    if (fresh.length || force || first) this.show();
    return fresh;
  }
  finalStats() {
    const g = this.game, P = g.progress, st = g.save.profile.stats;
    return [
      ['Days survived', g.dayNight.day], ['Deaths', P.get('deaths') || 0], ['Quests completed', P.get('quests') || 0], ['Main story', `${STORY_QUESTS.filter((q) => g.quests.st(q.id).status === 'claimed').length}/${STORY_QUESTS.length}`],
      ['Story discoveries', `${this.story.discoveries.count()}/${DISCOVERIES.length}`], ['Islands visited', `${g.explore.s.visited.length}/6`], ['Structures built', P.get('structures') || 0],
      ['Crops harvested', P.get('harvested') || 0], ['Meals cooked', P.get('meals_cooked') || 0], ['Items discovered', g.inventory.seen.size], ['Daily missions', P.get('dailies_done') || 0], ['Play time', `${Math.round((st.playtime || 0) / 60)} min`],
    ];
  }
  show() {
    const g = this.game;
    const got = ENDINGS.filter((E) => this.earned[E.id]);
    const html = `<div class="endings">${(got.length ? got : [{ icon: '🏝', name: 'Castaway', text: 'You survived a hundred days. The islands still keep their secrets — for now.' }]).map((E) => `<div class="ending-card"><div class="e-icon">${E.icon}</div><div><b>${esc(E.name)}</b><p>${esc(E.text)}</p></div></div>`).join('')}</div>
      <div class="sub-title">FINAL STATISTICS</div><div class="final-stats">${this.finalStats().map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(String(v))}</b></div>`).join('')}</div>
      <p class="muted small">${ENDINGS.length - got.length ? `Still possible: ${ENDINGS.filter((E) => !this.earned[E.id]).map((E) => E.name).join(', ')} — keep playing, endings are added when you earn them.` : 'Every ending earned!'}</p>`;
    g.ui.modal(this.decided ? 'THE HUNDREDTH SUNRISE' : 'YOUR JOURNEY SO FAR', html);
  }
  serialize() { return { earned: this.earned, decided: this.decided }; }
  restore(d) { this.earned = (d && d.earned) || {}; this.decided = !!(d && d.decided); }
}

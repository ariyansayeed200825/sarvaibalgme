/* =========================================================
   StoryManager (Part 9): the 100-day story. Owns the chapter
   logic (ChapterManager role), story events, story flags and
   the story cards, and wires together the RewardManager,
   DiscoveryManager, MissionManager, NPCStoryManager and
   EndingManager. Main story / mission quests run on the one
   QuestManager. Everything reacts to real gameplay hooks:
   new day, location discovered, quest claimed, NPC talk,
   items gained, weather, island arrival, story flags.
   ========================================================= */
class StoryManager {
  constructor(game) {
    this.game = game;
    this.rewards = new RewardManager(game);
    this.discoveries = new DiscoveryManager(game, this);
    this.missions = new MissionManager(game, this);
    this.npcs = new NPCStoryManager(game, this);
    this.endings = new EndingManager(game, this);
    this.reset();
  }
  reset() { this.chaptersSeen = []; this.events = {}; this.flags = {}; this.log = []; this.cards = []; this.completed = []; }
  /* Parts 27/28: chapter / story-event text in the chosen language (English otherwise) */
  tr(kind, id) { const T = typeof STORY_TR !== 'undefined' && STORY_TR[L.lang]; return T && T[kind] && T[kind][id] || null; }
  /* ---------------- chapters ---------------- */
  get day() { return this.game.dayNight.day; }
  chapter() { return chapterOfDay(this.day); }
  /* main-story progress inside the current chapter */
  chapterQuests(n) { return STORY_QUESTS.filter((q) => q.chapter === n); }
  mainQuest() { const Q = this.game.quests; return STORY_QUESTS.find((q) => ['active', 'completed'].includes(Q.status(q.id)) && q.id !== 'ms_26') || STORY_QUESTS.find((q) => q.id !== 'ms_26' && Q.status(q.id) === 'locked' && Q.st(q.id).status !== 'claimed'); }
  mainProgress() { const Q = this.game.quests; return STORY_QUESTS.filter((q) => Q.st(q.id).status === 'claimed').length; }
  checkChapter() {
    const ch = this.chapter();
    if (this.chaptersSeen.includes(ch.n)) return;
    // also mark earlier chapters (loading an older save / skipping days while asleep)
    for (const c of STORY_CHAPTERS) if (c.n <= ch.n && !this.chaptersSeen.includes(c.n)) this.chaptersSeen.push(c.n);
    this.game.stats('chapters_reached', 1);
    if (this.game.cos) for (const c of STORY_CHAPTERS) if (c.n <= ch.n) this.game.cos.onChapter(c.n); // Part 14: gems per chapter (once per profile)
    // skipping several days at once (sleeping, loading): only the newest chapter card waits in the queue
    this.cards = this.cards.filter((c, i) => i === 0 || !c.chapter);
    const T = this.tr('ch', ch.n), name = T ? T[0] : ch.name, intro = T ? T[1] : ch.intro, goals = T ? T[2] : ch.goals;
    this.card(`${L.t('c27.chapter', { n: ch.n })} — ${name.toUpperCase()}`, intro, `${L.lang === 'en' ? `Days ${ch.days[0]}–${ch.days[1]}` : `${ch.days[0]}–${ch.days[1]}`} · ${goals.join(' · ')}`, true);
    if (ch.n > 1 && this.game.cine) this.game.cine.play('chapter', { n: ch.n, title: name, sub: goals.join(' · '), key: 'chapter:' + (this.game.worldUid || '') + ':' + ch.n }); // Parts 27/28
    this.addLog(`Chapter ${ch.n}: ${ch.name}`);
  }
  /* ---------------- story events (each once, tied to real progress) ---------------- */
  checkEvents() {
    const g = this.game;
    for (const E of STORY_EVENTS) {
      if (this.events[E.id]) continue;
      const w = E.when;
      const ok = (w.day && this.day >= w.day) || (w.discovery && this.discoveries.has(w.discovery)) || (w.quest && g.quests.st(w.quest).status === 'claimed') || (w.flag && this.flags[w.flag]) || (w.islandsVisited && g.explore.s.visited.length >= w.islandsVisited);
      if (!ok) continue;
      this.events[E.id] = { day: this.day, island: g.world.def ? g.world.def.id : null };
      g.stats('story_events', 1);
      // catching up on an older save: dated events that already passed are recorded quietly
      const T = this.tr('ev', E.id);
      if (!(w.day && this.day > w.day)) this.card(T ? T[0] : E.title, T ? T[1] : E.text, `${L.tr('Day ' + this.day)} · ${L.lang === 'en' ? 'Story event' : '📖'}`);
      this.addLog(E.title);
    }
  }
  setFlag(f) {
    if (this.flags[f]) return;
    this.flags[f] = this.day;
    this.discoveries.onFlag(f);
    this.game.quests.check();
    this.checkEvents();
  }
  /* using a story item at its place (the Beacon Core in the Caldera Vault) */
  useStoryItem(id) {
    const g = this.game, it = ITEMS[id], [loc, island] = (it.useAt || '').split('@');
    if (!g.world.def || g.world.def.id !== island) return `The ${it.name} does nothing here. ${island === 'danger' ? 'It belongs in the Caldera Vault on the Dangerous Island.' : ''}`;
    const l = g.world.locations.find((x) => x.id === loc);
    if (!l || V3.dist2D(l.pos, g.player.pos) > (l.radius || 10) + 6) return `Get closer to ${l ? l.name : 'the right place'}.`;
    if (it.setsFlag && !this.flags[it.setsFlag]) {
      g.inventory.consume({ [id]: 1 });
      g.audio.sfx('reward');
      if (g.weather) g.weather.set('clear', 48, { silent: true });
      this.setFlag(it.setsFlag);
      return `✨ The ${it.name} locks into place. The Tidestone falls quiet.`;
    }
    return 'Nothing more to do here.';
  }
  /* ---------------- hooks from gameplay ---------------- */
  onNewDay(day) {
    this.discoveries.onDay(day);
    this.missions.onNewDay();
    this.checkChapter();
    this.checkEvents();
    this.game.quests.check();
    if (day >= 100) this.endings.evaluate();
  }
  onDiscovery() { this.checkEvents(); this.game.quests.check(); }
  onQuestClaimed(qid) {
    this.discoveries.onQuest(qid);
    this.checkChapterDone();
    if (qid === 'ms_26' || qid === 'ms_25') this.endings.evaluate();
    this.checkEvents();
  }
  onIsland() { this.checkEvents(); }
  /* Parts 27/28: every main-story quest of a chapter claimed → chapter complete (reward once per world) */
  checkChapterDone() {
    const Q = this.game.quests;
    for (const ch of STORY_CHAPTERS) {
      if (this.completed.includes(ch.n)) continue;
      const qs = STORY_QUESTS.filter((q) => q.chapter === ch.n && q.id !== 'ms_26');
      if (!qs.length || !qs.every((q) => Q.st(q.id).status === 'claimed')) continue;
      this.completed.push(ch.n);
      const res = this.rewards.grant('chapter_done:' + ch.n, CHAPTER_REWARDS[ch.n] || { xp: 100 }, { reason: 'story' });
      const T = this.tr('ch', ch.n), name = T ? T[0] : ch.name, lines = (res && res.lines) || [];
      this.game.stats('chapters_completed', 1);
      this.addLog(`${L.t('c27.chapterDone')}: ${name}`);
      this.game.notify('quest', `📖 ${L.t('c27.chapterDone')} — ${name}: ${lines.join(' · ')}`);
      if (this.game.ui.note) this.game.ui.note('story', `📖 ${L.t('c27.chapterDone')}: ${name}`);
      if (this.game.cine) this.game.cine.play('chapterDone', { n: ch.n, title: name, lines: lines.slice(0, 3), key: 'chapterDone:' + (this.game.worldUid || '') + ':' + ch.n });
    }
  }
  /* world entered (new game, load, island travel) */
  onWorldReady() {
    this.checkChapter(); // chapter card first, then any discoveries
    this.discoveries.placeNotes();
    this.discoveries.onDay(this.day);
    this.discoveries.onItems();
    this.missions.ensureDaily();
    this.checkEvents();
    this.game.quests.check();
    if (this.game.mp.inWorld) this.missions.refreshGroup();
  }
  /* shared worlds: a discovery made by another player */
  onShared(d) { if (this.discoveries.def(d.id)) this.discoveries.discover(d.id, { by: d.name }); }
  /* ---------------- story cards (queued, one at a time) ---------------- */
  card(title, text, sub, chapter) {
    if (this.game.territory && this.game.territory.inEvent) return; // Part 18: no story cards over a territory event (temporary event character)
    this.cards.push({ title, text, sub, chapter: !!chapter });
    if (this.cards.length === 1) this._showCard();
  }
  _showCard() {
    const c = this.cards[0], ui = this.game.ui;
    if (!c) return;
    const el = document.getElementById('story-card');
    // Parts 27/28: story cards wait their turn in the notification spotlight (never on top of another popup)
    const show = () => new Promise((done) => {
      if (this.cards[0] !== c) { done(); return; }
      el.innerHTML = `<small>${esc(c.sub || '')}</small><b>${esc(c.title)}</b><p>${esc(c.text)}</p><button class="btn-sm" id="story-card-ok">${esc(L.t('c27.continue'))}</button>`;
      el.classList.remove('hidden');
      const next = () => { el.classList.add('hidden'); this.cards.shift(); clearTimeout(this._ct); done(); if (this.cards.length) setTimeout(() => this._showCard(), 250); };
      document.getElementById('story-card-ok').onclick = next;
      const later = () => { if (document.body.classList.contains('win-open')) { this._ct = setTimeout(later, 2000); return; } next(); }; // the card waits while a window covers it
      clearTimeout(this._ct); this._ct = setTimeout(later, 14000);
    });
    show(); if (ui.notifier) ui.notifier.layout(); // the short spotlight popups move below an open story card (they never cover each other)
  }
  addLog(t) { this.log.unshift({ day: this.day, t }); this.log = this.log.slice(0, 60); }
  /* ---------------- persistence ---------------- */
  serialize() {
    return { completed: this.completed, dialogue: this.game.dialogue ? this.game.dialogue.serialize() : undefined, chapters: this.chaptersSeen, events: this.events, flags: this.flags, log: this.log, rewards: this.rewards.serialize(), discoveries: this.discoveries.serialize(), missions: this.missions.serialize(), npcs: this.npcs.serialize(), endings: this.endings.serialize() };
  }
  restore(d) {
    this.reset();
    d = d || {};
    this.completed = d.completed || []; if (this.game.dialogue) this.game.dialogue.restore(d.dialogue);
    this.chaptersSeen = d.chapters || []; this.events = d.events || {}; this.flags = d.flags || {}; this.log = d.log || [];
    this.rewards.restore(d.rewards); this.discoveries.restore(d.discoveries); this.missions.restore(d.missions); this.npcs.restore(d.npcs); this.endings.restore(d.endings);
    document.getElementById('story-card') && document.getElementById('story-card').classList.add('hidden');
  }
}

/* =========================================================
   DialogueManager (Parts 27 + 28): chapter conversations.
   Branching dialogue trees (DIALOGUES in cinedata.js) with the
   camp NPCs, one per story chapter. Lines are in English,
   Bangla and German; each NPC line carries an expression that
   drives the NPC's real face and the portrait. Choices can
   accept the chapter challenge, raise friendship or set a
   story flag — each effect applies once per world. Progress
   (finished conversations and the choices made) is saved with
   the story.
   ========================================================= */
class DialogueManager {
  constructor(game) { this.game = game; this.reset(); }
  reset() { this.s = { done: {}, picks: {}, applied: {} }; this.cur = null; }
  get chapter() { return this.game.story ? this.game.story.chapter().n : 1; }
  li() { return { en: 0, bn: 1, de: 2 }[L.lang] || 0; }
  /* text of a line in the current language (English when a translation is missing) */
  t(arr) { if (!Array.isArray(arr)) return String(arr || ''); return arr[this.li()] || arr[0]; }
  /* the conversation this NPC can have now (lowest unlocked chapter first) */
  available(npcId) {
    const ch = this.chapter;
    return DIALOGUES.filter((d) => d.npc === npcId && d.chapter <= ch && !this.s.done[d.id]).sort((a, b) => a.chapter - b.chapter)[0] || null;
  }
  start(tree) {
    this.cur = { tree, node: 'start', path: [] };
    this.game.stats('conversations', 1);
    return this.node();
  }
  node() { return this.cur ? this.cur.tree.nodes[this.cur.node] : null; }
  /* pick a choice (or continue when the node has none); returns the next node or null at the end */
  choose(i) {
    const C = this.cur; if (!C) return null;
    const n = this.node();
    let next = null;
    if (n.choices && n.choices.length) {
      const ch = n.choices[i]; if (!ch) return n;
      C.path.push(i);
      (this.s.picks[C.tree.id] = this.s.picks[C.tree.id] || []).push(C.node + ':' + i);
      if (ch.effect) this._effect(C.tree, ch.effect, C.node + ':' + i);
      next = ch.next;
    } else next = n.next;
    if (!next || !C.tree.nodes[next]) return this.finish();
    C.node = next;
    const nn = this.node();
    if (!nn.next && !(nn.choices && nn.choices.length)) this._markDone(C.tree); // last line reached
    return nn;
  }
  finish() { const C = this.cur; if (C) this._markDone(C.tree); this.cur = null; return null; }
  _markDone(tree) { if (!this.s.done[tree.id]) { this.s.done[tree.id] = this.game.dayNight.day; this.game.stats('conversations_done', 1); } }
  _effect(tree, e, where) {
    const g = this.game, key = tree.id + '>' + where;
    if (this.s.applied[key]) return;
    this.s.applied[key] = 1;
    if (e.accept && g.quests.status(e.accept) === 'available') { const r = g.quests.accept(e.accept); if (r && !r.error) g.ui.note && g.ui.note('mission', `${L.t('c27.challenge')}: ${this.questName(e.accept)}`); }
    if (e.friend) { const npc = g.npcs.get(tree.npc); if (npc) g.npcs.addFriendship(npc, e.friend, 'conversation'); }
    if (e.flag && g.story) g.story.setFlag(e.flag);
  }
  questName(id) { const q = g_quest(id); const tr = CHALLENGE_TR[L.lang]; return (tr && tr[id]) || (q ? q.name : id); }
  serialize() { return JSON.parse(JSON.stringify(this.s)); }
  restore(d) { this.reset(); if (d) Object.assign(this.s, { done: d.done || {}, picks: d.picks || {}, applied: d.applied || {} }); }
}
const g_quest = (id) => (typeof QUESTS !== 'undefined' ? QUESTS.find((q) => q.id === id) : null);
/* expression for an ordinary NPC line (the conversation trees set theirs explicitly) */
const lineExpr = (text) => {
  const t = String(text || '');
  if (/sorry|lost|dead|died|miss |alone|afraid/i.test(t)) return 'sad';
  if (/tired|worn out|sleep|yawn/i.test(t)) return 'tired';
  if (/\?$/.test(t.trim())) return 'confused';
  if (/!|thank|wonderful|great|glad|perfect|ha!/i.test(t)) return 'happy';
  return 'talking';
};
const EXPR_ICON = { happy: '😊', sad: '😔', surprised: '😮', confused: '🤨', tired: '😩', neutral: '🙂', talking: '🙂' };

/* =========================================================
   NPCStoryManager (Part 9): each important NPC's storyline.
   Relationship (Stranger → Acquaintance → Friendly → Trusted)
   unlocks one story stage each; NPCs remember quests you
   completed for them (and main-story moments) and say
   chapter-aware lines once per chapter. Stage reveals are
   recorded and NPC-conversation discoveries are triggered
   through the DiscoveryManager.
   ========================================================= */
class NPCStoryManager {
  constructor(game, story) { this.game = game; this.story = story; this.s = {}; } // id -> { stages: [lv], said: [keys] }
  st(id) { return this.s[id] || (this.s[id] = { stages: [], said: [] }); }
  level(id) { const g = this.game, n = g.npcs.get(id); return n ? g.npcs.level(n) : g.npcs.level({ friend: ((g.npcs.savedAll || {})[id] || {}).friend || 0 }); }
  /* "Tell me about yourself": reveal every stage up to the current relationship level */
  aboutLine(n) {
    const S = NPC_STORY[n.id];
    if (!S) return null;
    const lv = this.game.npcs.level(n), st = this.st(n.id);
    let fresh = null;
    for (let i = 0; i <= lv; i++) if (!st.stages.includes(i)) { st.stages.push(i); fresh = i; this.game.stats('npc_story_stages', 1); }
    this.story.discoveries.onTalk(n.id, lv);
    const i = fresh ?? lv;
    return `${S.stages[i]}${lv < 3 ? ` (${FRIEND_LEVELS[lv + 1].name}s hear more.)` : ''}`;
  }
  /* line spoken when the dialogue opens: chapter news (once per chapter) or a memory of a finished quest (once) */
  greetingLine(n) {
    const S = NPC_STORY[n.id], st = this.st(n.id), g = this.game;
    if (!S) return null;
    const ch = chapterOfDay(g.dayNight.day).n;
    if (S.chapter && S.chapter[ch] && !st.said.includes('ch' + ch)) { st.said.push('ch' + ch); return S.chapter[ch]; }
    for (const qid in S.memory || {}) {
      const done = g.quests.st(qid).status === 'claimed' || (g.quests.st(qid).times || 0) > 0;
      if (done && !st.said.includes('m_' + qid)) { st.said.push('m_' + qid); return S.memory[qid]; }
    }
    return null;
  }
  stagesKnown(id) { return this.st(id).stages.length; }
  serialize() { return this.s; }
  restore(d) { this.s = d ? JSON.parse(JSON.stringify(d)) : {}; }
}

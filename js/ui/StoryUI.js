/* =========================================================
   StoryUI (Part 9): Journal → STORY tab.
   Overview (day / chapter / main quest / side quests /
   missions / islands / NPC storylines / discoveries / final
   objectives), Discovery Journal, NPC storylines, Missions
   (daily + board + group), Endings and the story log.
   ========================================================= */
class StoryUI {
  constructor(ui) { this.ui = ui; this.game = ui.game; this.view = 'overview'; }
  get S() { return this.game.story; }
  render(el) {
    this.el = el;
    const tabs = [['overview', 'OVERVIEW'], ['discoveries', 'DISCOVERIES'], ['npcs', 'NPC STORIES'], ['missions', 'MISSIONS'], ['endings', 'ENDINGS'], ['log', 'STORY LOG']];
    const body = this['_' + this.view]();
    el.innerHTML = `<div class="chips story-tabs">${tabs.map(([k, l]) => `<button class="chip ${k === this.view ? 'on' : ''}" data-sv="${k}">${l}</button>`).join('')}</div><div class="story-body">${body}</div>`;
    $$('[data-sv]', el).forEach((b) => (b.onclick = () => { this.view = b.dataset.sv; this.game.audio.sfx('click'); this.render(el); }));
    this['_bind_' + this.view] && this['_bind_' + this.view](el);
  }
  bar(have, need) { const p = Math.max(0, Math.min(1, have / need)); return `<div class="pbar"><i style="width:${Math.round(p * 100)}%"></i></div>`; }
  _overview() {
    const g = this.game, S = this.S, Q = g.quests, day = g.dayNight.day, C = S.chapter(), mq = S.mainQuest();
    const count = (pred) => QUESTS.filter((q) => pred(q)).reduce((a, q) => { a[Q.status(q.id)] = (a[Q.status(q.id)] || 0) + 1; return a; }, {});
    const side = count((q) => q.cat !== 'Main Story' && q.cat !== 'Mission'), board = count((q) => q.cat === 'Mission');
    const M = S.missions; M.ensureDaily();
    const dailyDone = M.daily.list.filter((m) => M.done(m)).length;
    const chapters = STORY_CHAPTERS.map((c) => { const qs = S.chapterQuests(c.n), done = qs.filter((q) => Q.st(q.id).status === 'claimed').length; return `<div class="ch-pip ${c.n === C.n ? 'cur' : c.n < C.n ? 'past' : ''}" title="${esc(c.name)} · Days ${c.days[0]}–${c.days[1]}"><b>${c.n}</b><small>${done}/${qs.length}</small></div>`; }).join('');
    const islands = ISLANDS.map((I) => { const vis = g.explore.s.visited.includes(I.id), known = g.explore.knowsIsland(I.id) || I.id === 'desert'; return `<div class="li sm"><span>${vis ? '🏝' : known ? '🗺' : '🔒'}</span><span class="grow">${esc(I.name)}</span><small class="${vis ? 'good' : 'muted'}">${vis ? 'Visited' : known ? 'Chart owned — sail there' : 'Need its sea chart'}</small><small class="muted">${DISCOVERIES.filter((d) => d.island === I.id && S.discoveries.has(d.id)).length}/${DISCOVERIES.filter((d) => d.island === I.id).length} 📖</small></div>`; }).join('');
    const npcs = Object.keys(NPC_STORY).map((id) => { const def = NPC_DEFS.find((d) => d.id === id); return def ? `<span class="tag">${esc(def.name)} ${S.npcs.stagesKnown(id)}/4</span>` : ''; }).join(' ');
    const finals = ENDINGS.map((E) => `<div class="li sm ${S.endings.earned[E.id] ? 'good' : ''}"><span>${E.icon}</span><span class="grow"><b>${esc(E.name)}</b><small>${S.endings.requirements(E.id).map((r) => `${esc(r.label)} ${Math.min(r.have, r.need)}/${r.need}`).join(' · ')}</small></span>${S.endings.earned[E.id] ? '✔' : S.endings.met(E.id) ? '<small class="good">ready</small>' : ''}</div>`).join('');
    return `<div class="story-grid"><div>
      <div class="story-day"><b>DAY ${day}</b><small>/100</small>${this.bar(Math.min(day, 100), 100)}<small class="muted">${day >= 100 ? 'The hundredth sunrise has come.' : `${100 - day} days until the hundredth sunrise`}</small></div>
      <div class="sub-title">CHAPTER ${C.n} — ${esc(C.name.toUpperCase())}</div><p class="small">${esc(C.intro)}</p><p class="small muted">Goals: ${C.goals.map(esc).join(' · ')}</p>
      <div class="ch-pips">${chapters}</div>
      <div class="sub-title">MAIN QUEST</div>${mq ? `<div class="li"><span>📖</span><span class="grow"><b>${esc(mq.name)}</b><small>${esc(Q.status(mq.id) === 'locked' ? `Begins ${mq.req && mq.req.day > day ? 'on Day ' + mq.req.day : 'after the previous chapter'}` : mq.obj.map((o, i) => `${o.label} ${Q.objProgress(mq, o, i)}/${Q.objGoal(o)}`).join(' · '))}</small></span>${Q.status(mq.id) === 'active' ? `<button class="btn-sm" data-goq="${mq.id}">OPEN</button>` : ''}</div>` : '<p class="good small">Main story complete.</p>'}
      <p class="small muted">Main story ${S.mainProgress()}/${STORY_QUESTS.length} · Side quests: ${side.active || 0} active, ${side.claimed || 0} done, ${side.available || 0} available · Mission board: ${board.active || 0} active, ${board.available || 0} available</p>
      <div class="sub-title">TODAY'S DAILY MISSIONS (${dailyDone}/${M.daily.list.length})</div>${this._dailyList(true)}
    </div><div>
      <div class="sub-title">STORY DISCOVERIES ${S.discoveries.count()}/${DISCOVERIES.length}</div>${this.bar(S.discoveries.count(), DISCOVERIES.length)}
      <div class="sub-title">ISLANDS</div><div class="list">${islands}</div>
      <div class="sub-title">NPC STORYLINES</div><div>${npcs}</div>
      <div class="sub-title">FINAL OBJECTIVES (ENDINGS)</div><div class="list">${finals}</div>
    </div></div>`;
  }
  _bind_overview(el) { this._bindDaily(el); $$('[data-goq]', el).forEach((b) => (b.onclick = () => { this.ui.npc.selQuest = b.dataset.goq; this.ui.npc.questKind = 'All'; this.ui.openJournal('quests'); })); }
  _dailyList(short) {
    const M = this.S.missions, D = M.daily;
    return `<div class="list">${D.list.map((m, i) => { const have = M.progress(m), done = have >= m.goal; return `<div class="li sm ${m.claimed ? 'good' : ''}"><span>${m.claimed ? '✔' : done ? '🎁' : '📅'}</span><span class="grow">${esc(m.label)} <small>${have}/${m.goal}</small>${this.bar(have, m.goal)}<small class="muted">${[m.reward.coins ? `◉ ${m.reward.coins}` : '', ...Object.entries(m.reward.items || {}).map(([k, v]) => `${v}× ${ITEMS[k].name}`)].filter(Boolean).join(' · ')}</small></span>${m.claimed ? '<small class="good">Claimed</small>' : done ? `<button class="btn-sm" data-dclaim="${i}">CLAIM</button>` : ''}</div>`; }).join('')}</div>${short ? '' : '<p class="small muted">New missions every in-game morning. Finished missions you forget to claim are paid at the reset; unfinished ones fail.</p>'}`;
  }
  _bindDaily(el) { $$('[data-dclaim]', el).forEach((b) => (b.onclick = () => { const r = this.S.missions.claim(+b.dataset.dclaim); this.ui.toast(r.error || r.msg, r.error ? 'warn' : 'good'); this.render(this.el); })); }
  _discoveries() {
    const S = this.S, D = S.discoveries;
    const groups = {};
    for (const d of DISCOVERIES) (groups[d.island] = groups[d.island] || []).push(d);
    const name = (id) => id === 'any' ? 'The Islands' : ISLANDS.find((i) => i.id === id).name;
    const sel = this.selD && D.has(this.selD) ? DISCOVERIES.find((d) => d.id === this.selD) : null;
    return `<div class="quest-grid"><div class="rc-list">${Object.keys(groups).map((isl) => `<div class="rc-cat">${esc(name(isl))} (${groups[isl].filter((d) => D.has(d.id)).length}/${groups[isl].length})</div>${groups[isl].map((d) => D.has(d.id) ? `<button class="rc ${sel && sel.id === d.id ? 'sel' : ''}" data-did="${d.id}"><span>📖 ${esc(d.title)}</span><em class="muted">${esc(d.type)}</em></button>` : `<div class="rc locked"><span>??? <small class="muted">${esc(d.type)}</small></span></div>`).join('')}`).join('')}</div>
      <div class="rc-detail">${sel ? `<h3 style="margin-top:0">${esc(sel.title)}</h3><div class="row"><span class="tag">${esc(sel.type)}</span><span class="tag">${esc(name(sel.island))}</span><span class="muted small">Found on Day ${D.found[sel.id].day}${D.found[sel.id].by ? ` by ${esc(D.found[sel.id].by)}` : ''}</span></div><p>${esc(sel.text)}</p>` : `<p class="muted">${D.count()} of ${DISCOVERIES.length} story discoveries recorded. Read notes and journals, explore ruins and hidden places, talk to the survivors and follow the main story to fill this journal. Select an entry to read it again.</p>`}</div></div>`;
  }
  _bind_discoveries(el) { $$('[data-did]', el).forEach((b) => (b.onclick = () => { this.selD = b.dataset.did; this.render(el); })); }
  _npcs() {
    const g = this.game, S = this.S, N = g.npcs;
    return `<div class="list">${Object.entries(NPC_STORY).map(([id, T]) => {
      const def = NPC_DEFS.find((d) => d.id === id); if (!def) return '';
      const n = N.get(id), lv = S.npcs.level(id), st = S.npcs.st(id);
      const quests = QUESTS.filter((q) => q.npc === id), done = quests.filter((q) => g.quests.st(q.id).status === 'claimed').length;
      return `<div class="li npc-story"><span class="grow"><b>${esc(def.name)}</b> <small class="muted">${esc(def.role)}${n ? '' : ' · ' + esc((ISLANDS.find((i) => i.id === def.island) || {}).name || 'another island')}</small> <span class="tag">${FRIEND_LEVELS[lv].name}</span>
        <small>${esc(T.background)}</small>
        ${T.stages.map((t, i) => `<small class="${st.stages.includes(i) ? '' : 'muted'}">${['Stranger', 'Acquaintance', 'Friendly', 'Trusted'][i]}: ${st.stages.includes(i) ? esc(t) : i <= lv ? '<i>Ask them about themselves</i>' : '???'}</small>`).join('')}
        <small class="muted">Questline ${done}/${quests.length} done</small></span></div>`;
    }).join('')}</div>`;
  }
  _missions() {
    const g = this.game, Q = g.quests, M = this.S.missions;
    M.ensureDaily();
    const board = MISSION_QUESTS.map((q) => { const st = Q.status(q.id), s = Q.st(q.id); return `<div class="li sm"><span>🎯</span><span class="grow"><b>${esc(q.name)}</b> <small class="muted">${esc(q.mtype)}</small><small>${esc(q.obj.map((o, i) => `${o.label} ${st === 'active' || st === 'completed' ? Q.objProgress(q, o, i) : 0}/${Q.objGoal(o)}`).join(' · '))}${q.timed ? ` · ⏳ ${q.timed} days` : ''}${s.times ? ` · done ${s.times}×` : ''}</small></span><small class="${st === 'failed' ? 'warn' : 'muted'}">${st.toUpperCase()}</small>${st === 'available' || (st === 'failed' && (q.repeat || q.timed)) ? `<button class="btn-sm" data-macc="${q.id}">ACCEPT</button>` : st === 'completed' ? `<button class="btn-sm" data-mclaim="${q.id}">CLAIM</button>` : ''}</div>`; }).join('');
    const G = M.group, inWorld = g.mp.inWorld;
    const group = !inWorld ? '<p class="small muted">Group missions are played in a shared world (Multiplayer → shared world): everyone donates to one camp stockpile kept on the server, and each contributor claims the reward once.</p>'
      : !G ? '<p class="small muted">Loading group missions…</p>'
        : G.missions.map((m) => { const D = GROUP_MISSIONS.find((x) => x.id === m.id); return `<div class="li"><span>🤝</span><span class="grow"><b>${esc(D.name)}</b><small>${esc(D.desc)}</small>${Object.entries(m.need).map(([k, n]) => `<small>${esc(ITEMS[k].name)} ${m.have[k] || 0}/${n} ${(m.have[k] || 0) < n && g.inventory.count(k) ? `<button class="btn-sm" data-gg="${m.id}:${k}">DONATE (${Math.min(g.inventory.count(k), n - (m.have[k] || 0))})</button>` : ''}</small>`).join('')}<small class="muted">${m.contributors} contributor${m.contributors === 1 ? '' : 's'} · you gave ${m.mine}</small></span>${m.claimed ? '<small class="good">Claimed</small>' : m.done && m.mine ? `<button class="btn-sm" data-gc="${m.id}">CLAIM</button>` : m.done ? '<small class="muted">Done (you did not contribute)</small>' : ''}</div>`; }).join('');
    const hist = M.history.map((h) => `<small>Day ${h.day}: ${h.list.map((m) => `${m.status === 'claimed' ? '✔' : '✖'} ${esc(m.label)}`).join(' · ')}</small>`).join('<br>');
    return `<div class="story-grid"><div><div class="sub-title">DAILY MISSIONS — DAY ${M.daily.day}</div>${this._dailyList(false)}${hist ? `<div class="sub-title">PAST DAYS</div><p>${hist}</p>` : ''}<div class="sub-title">GROUP MISSIONS</div>${group}</div>
      <div><div class="sub-title">MISSION BOARD</div><div class="list">${board}</div></div></div>`;
  }
  _bind_missions(el) {
    this._bindDaily(el);
    const Q = this.game.quests, M = this.S.missions, t = (r) => this.ui.toast(r.error || r.msg || 'Done', r.error ? 'warn' : 'good');
    $$('[data-macc]', el).forEach((b) => (b.onclick = () => { const r = Q.accept(b.dataset.macc); if (r.error) t(r); this.render(el); }));
    $$('[data-mclaim]', el).forEach((b) => (b.onclick = () => { const r = Q.claim(b.dataset.mclaim); if (r.error) t(r); this.render(el); }));
    $$('[data-gg]', el).forEach((b) => (b.onclick = async () => { const [mid, item] = b.dataset.gg.split(':'); const m = M.group.missions.find((x) => x.id === mid); t(await M.contribute(mid, item, Math.min(this.game.inventory.count(item), m.need[item] - (m.have[item] || 0)))); this.render(el); }));
    $$('[data-gc]', el).forEach((b) => (b.onclick = async () => { t(await M.claimGroup(b.dataset.gc)); this.render(el); }));
    if (this.game.mp.inWorld && !this._gref) { this._gref = true; M.refreshGroup().then(() => { this._gref = false; if (this.view === 'missions' && this.ui.openWindow === 'panel-journal') this.render(el); }); }
  }
  _endings() {
    const S = this.S, prof = this.game.save.profile;
    return `<p class="small muted">Endings are decided when Day 100 arrives — and any ending you earn after that is added. Endings earned on any world: ${(prof.endings || []).length ? (prof.endings || []).map((e) => esc((ENDINGS.find((x) => x.id === e) || { name: 'Castaway' }).name)).join(', ') : 'none yet'}.</p>
      <div class="list">${ENDINGS.map((E) => `<div class="li ${S.endings.earned[E.id] ? 'good' : ''}"><span class="e-icon">${E.icon}</span><span class="grow"><b>${esc(E.name)}</b>${S.endings.earned[E.id] ? ` <small class="good">Earned on Day ${S.endings.earned[E.id].day}</small>` : ''}<small>${esc(E.desc)}</small>${S.endings.requirements(E.id).map((r) => `<small class="${r.have >= r.need ? 'good' : 'muted'}">${r.have >= r.need ? '✔' : '○'} ${esc(r.label)} ${Math.min(r.have, r.need)}/${r.need}</small>`).join('')}</span></div>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn-sm" id="end-review">${S.endings.decided ? 'REVIEW ENDING & FINAL STATS' : 'VIEW STATS SO FAR'}</button></div>`;
  }
  _bind_endings(el) { const b = $('#end-review', el); if (b) b.onclick = () => this.S.endings.show(); }
  _log() {
    const S = this.S;
    const ev = STORY_EVENTS.map((E) => `<div class="li sm ${S.events[E.id] ? '' : 'locked'}"><span>${S.events[E.id] ? '⭐' : '🔒'}</span><span class="grow"><b>${S.events[E.id] ? esc(E.title) : '???'}</b>${S.events[E.id] ? `<small>Day ${S.events[E.id].day} · ${esc(E.text)}</small>` : ''}</span></div>`).join('');
    return `<div class="story-grid"><div><div class="sub-title">STORY EVENTS</div><div class="list">${ev}</div></div><div><div class="sub-title">LOG</div>${S.log.map((l) => `<div class="small">Day ${l.day} · ${esc(l.t)}</div>`).join('') || '<p class="muted small">Nothing yet.</p>'}</div></div>`;
  }
}

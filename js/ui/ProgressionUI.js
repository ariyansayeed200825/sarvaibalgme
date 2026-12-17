/* =========================================================
   ProgressionUI (Part 12 — ProgressionUIManager)
   Window "PROGRESSION" (key K, HUD level chip, lobby button):
   overview · skill tree · achievements · milestones · titles &
   badges · statistics · rewards (claim list + history).
   Also the HUD level/XP chip, the level-up animation and the
   achievement popups. Everything shown is read from the real
   progression record; every button calls the managers.
   ========================================================= */
class ProgressionUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game; this.tab = 'overview'; this.achCat = 'all';
    this.sys.ui = this;
    $$('#panel-progress [data-pt]').forEach((t) => (t.onclick = () => { this.tab = t.dataset.pt; this.game.audio.sfx('click'); this.render(); }));
    this._mountHud();
  }
  get sys() { return this.game.prog; }
  get open() { return this.ui.openWindow === 'panel-progress'; }
  show(tab) { if (tab) this.tab = tab; this.ui.openWin('panel-progress'); this.render(); }
  changed() { this.hud(); if (this.open) { clearTimeout(this._rt); this._rt = setTimeout(() => this.render(), 60); } }
  /* ---------------- HUD level chip ---------------- */
  _mountHud() {
    const anchor = $('#hud-day') && $('#hud-day').closest('.day');
    if (anchor && !$('#hud-level')) {
      const d = document.createElement('div');
      d.id = 'hud-level'; d.className = 'hud-level'; d.title = 'Level & XP — open Progression (K)';
      d.innerHTML = '<b id="hud-lv">1</b><div class="hud-xp"><i id="hud-xpbar"></i></div><span id="hud-sp" class="hidden">🎓</span>';
      d.onclick = () => this.show('overview');
      anchor.parentNode.insertBefore(d, anchor);
    }
    const lb = $('.lobby-right');
    if (lb && !$('#lobby-prog')) { const b = document.createElement('button'); b.id = 'lobby-prog'; b.className = 'link-btn'; b.textContent = '🏅 PROGRESSION'; b.onclick = () => this.show('overview'); lb.insertBefore(b, lb.firstChild); }
    this.hud();
  }
  hud() {
    const pr = this.sys.levels.progress(), lv = $('#hud-lv'), bar = $('#hud-xpbar'), sp = $('#hud-sp');
    if (lv) lv.textContent = pr.level;
    if (bar) bar.style.width = Math.round(pr.pct * 100) + '%';
    const claims = this.sys.rewards.list().length;
    if (sp) { sp.classList.toggle('hidden', !(this.sys.p.sp || claims)); sp.textContent = `${this.sys.p.sp ? '🎓' + this.sys.p.sp : ''}${claims ? ' 🎁' + claims : ''}`; }
    const ll = $('#lobby-level'); if (ll) ll.textContent = pr.level;
  }
  /* ---------------- popups ---------------- */
  levelUp(L) {
    const R = LEVEL_REWARDS[L] || {};
    const el = document.createElement('div');
    el.className = 'levelup';
    el.innerHTML = `<small>LEVEL UP</small><b>${L}</b><p>+${1 + (R.sp || 0)} skill point${R.sp ? 's' : ''}${R.coins ? ` · ◉ ${R.coins}` : ''}${R.items || R.recipe || R.chart ? ' · 🎁 reward to claim' : ''}</p>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3600);
    this.game.audio.sfx('reward');
    this.game.notify('mission', `⭐ Level ${L} reached${R.note ? ' — ' + R.note : ''}`);
    this.hud();
  }
  achievement(A) {
    const wrap = $('#ach-pop') || (() => { const d = document.createElement('div'); d.id = 'ach-pop'; document.body.appendChild(d); return d; })();
    const el = document.createElement('div');
    el.className = 'ach-pop';
    el.innerHTML = `<span class="ach-badge">${A.badge}</span><div><small>ACHIEVEMENT UNLOCKED</small><b>${esc(A.name)}</b><p>${esc(A.desc)}${A.title ? ` · Title: “${esc(A.title)}”` : ''}</p></div>`;
    el.onclick = () => this.show('rewards');
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 4800); setTimeout(() => el.remove(), 5400);
    this.game.audio.sfx('notify');
    this.game.notify('mission', `${A.badge} Achievement unlocked: ${A.name} — claim the reward`);
  }
  /* ---------------- window ---------------- */
  render() {
    const body = $('#prog-body');
    if (!body) return;
    $$('#panel-progress [data-pt]').forEach((b) => b.classList.toggle('active', b.dataset.pt === this.tab));
    body.innerHTML = this['t_' + this.tab]();
    const bind = this['b_' + this.tab]; if (bind) bind.call(this, body);
    this.hud();
  }
  bar(pct) { return `<div class="pbar"><i style="width:${Math.round(Math.min(1, pct) * 100)}%"></i></div>`; }
  t_overview() {
    const s = this.sys, p = s.p, pr = s.levels.progress(), pf = this.game.save.profile;
    const title = p.title && ACHIEVEMENTS.find((A) => A.id === p.title);
    const claims = s.rewards.list().length, next = Object.keys(LEVEL_REWARDS).map(Number).filter((L) => L > p.level).slice(0, 3);
    const by = Object.entries(p.xpBy).sort((a, b) => b[1] - a[1]);
    return `<div class="prog-hero"><div class="lv-ring"><b>${pr.level}</b><small>LEVEL</small></div><div class="grow"><h3>${esc(pf.name)} ${title ? `<span class="chat-title">${esc(title.title)}</span>` : ''}</h3>
      <div class="small">${pr.max ? 'Maximum level reached' : `${pr.into} / ${pr.need} XP to level ${pr.level + 1}`} · ${p.total} XP earned in total</div>${this.bar(pr.pct)}
      <div class="row" style="margin-top:8px"><span class="tag">🎓 ${p.sp} skill point${p.sp === 1 ? '' : 's'}</span><span class="tag">🏅 ${Object.keys(p.ach).length}/${ACHIEVEMENTS.length} achievements</span><span class="tag">⭐ ${s.skills.totalLevels()} skill levels</span>${claims ? `<button class="btn-sm" data-go="rewards">🎁 ${claims} REWARD${claims > 1 ? 'S' : ''} TO CLAIM</button>` : ''}</div></div></div>
      <div class="grid2"><div><div class="sub-title">NEXT LEVEL REWARDS</div><div class="list">${next.map((L) => `<div class="li sm"><b>Lv ${L}</b><span class="grow">${esc(s.rewards.describe({ coins: LEVEL_REWARDS[L].coins, items: LEVEL_REWARDS[L].items, recipe: LEVEL_REWARDS[L].recipe, chart: LEVEL_REWARDS[L].chart }).join(' · '))} · 🎓 ${1 + (LEVEL_REWARDS[L].sp || 0)}</span></div>`).join('') || '<p class="muted small">All level rewards earned.</p>'}</div>
      <p class="muted small">Every level gives a skill point. XP comes from gathering, crafting, building, farming, exploring, quests, missions, NPCs, survival days, achievements and world events — each activity has a daily XP limit per world, and one-time events pay once.</p></div>
      <div><div class="sub-title">WHERE YOUR XP CAME FROM</div>${by.length ? by.map(([k, v]) => `<div class="hb"><span>${esc(k)}</span>${this.bar(v / by[0][1])}<b>${v}</b></div>`).join('') : '<p class="muted small">No XP earned yet.</p>'}</div></div>`;
  }
  t_skills() {
    const s = this.sys, p = s.p;
    return `<div class="row between"><div class="sub-title">SKILL TREE</div><span class="tag">🎓 ${p.sp} point${p.sp === 1 ? '' : 's'} available</span></div>
      <div class="skill-tree">${SKILL_CATEGORIES.map(([cat, label]) => `<div class="skill-col"><h4>${label}</h4>${SKILLS.filter((S) => S.cat === cat).map((S) => {
        const l = s.skills.lvl(S.id), c = s.skills.canUpgrade(S.id), tier2 = !!(S.req && S.req.level);
        return `<div class="skill ${l ? 'on' : ''} ${l >= S.max ? 'max' : ''} ${tier2 ? 't2' : ''}" title="${esc(S.desc)}"><div class="row between"><b>${esc(S.name)}</b><small>${l}/${S.max}</small></div><p>${esc(S.desc)}</p>
          <div class="pips">${Array.from({ length: S.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div>${l ? `<small class="good">Now: ${esc(S.eff(l))}</small>` : ''}
          ${l < S.max ? (c.ok ? `<button class="btn-sm" data-up="${S.id}">${l ? 'UPGRADE' : 'UNLOCK'} · ${S.cost} 🎓</button>` : `<small class="muted">🔒 ${esc(c.why)}</small>`) : '<small class="good">MAXED</small>'}</div>`;
      }).join('')}</div>`).join('')}</div>
      <p class="muted small">Tier-2 skills need a player level and one tier-1 skill of the same tree. Skill points come from levels, major story quests, exploration milestones and special achievements. Every skill changes the game the moment you learn it.</p>`;
  }
  b_skills(b) { $$('[data-up]', b).forEach((x) => (x.onclick = () => { const r = this.sys.skills.upgrade(x.dataset.up); if (r.error) this.ui.toast(r.error, 'warn'); else this.ui.toast(`🎓 ${SKILLS.find((S) => S.id === x.dataset.up).name} level ${r.level}`, 'good'); this.render(); })); }
  t_achievements() {
    const s = this.sys, C = s.ach.ctx(), cat = this.achCat;
    const list = ACHIEVEMENTS.filter((A) => cat === 'all' || A.cat === cat);
    return `<div class="chips">${['all', ...ACH_CATS].map((c) => `<button class="chip ${c === cat ? 'on' : ''}" data-ac="${c}">${c === 'all' ? 'All' : c} ${c === 'all' ? `${Object.keys(s.p.ach).length}/${ACHIEVEMENTS.length}` : `${ACHIEVEMENTS.filter((A) => A.cat === c && s.p.ach[A.id]).length}/${ACHIEVEMENTS.filter((A) => A.cat === c).length}`}</button>`).join('')}</div>
      <div class="ach-grid">${list.map((A) => { const u = s.p.ach[A.id], pr = s.ach.progress(A, C), claim = u && !s.rewards.claimed('ach:' + A.id); return `<div class="ach ${u ? 'done' : ''}"><span class="ach-badge">${u ? A.badge : '🔒'}</span><div class="grow"><b>${esc(A.name)}</b> <small class="muted">${A.cat}</small><p>${esc(A.desc)}</p>${u ? `<small class="good">Unlocked ${new Date(u.at).toLocaleDateString()}</small>` : `${this.bar(pr.pct)}<small>${pr.have} / ${pr.goal}</small>`}<small class="muted">Reward: ${esc(s.rewards.describe(A.reward).join(' · '))}${A.title ? ` · Title “${esc(A.title)}”` : ''} · Badge ${A.badge}</small></div>${claim ? `<button class="btn-sm" data-claim="ach:${A.id}">CLAIM</button>` : u ? '<small class="good">✔</small>' : ''}</div>`; }).join('')}</div>`;
  }
  b_achievements(b) { $$('[data-ac]', b).forEach((x) => (x.onclick = () => { this.achCat = x.dataset.ac; this.render(); })); this.bindClaims(b); }
  bindClaims(b) { $$('[data-claim]', b).forEach((x) => (x.onclick = () => { const r = this.sys.rewards.claim(x.dataset.claim); if (r.error) this.ui.toast(r.error, 'warn'); else this.ui.toast(`🎁 ${r.lines.join(' · ') || 'Claimed'}`, 'good', true); this.render(); })); }
  t_milestones() {
    const g = this.game, inGame = g.state === 'game';
    const ms = Object.entries(MILESTONES).map(([id, M]) => `<div class="li sm ${inGame && g.progress.unlocked.has(id) ? '' : 'locked'}"><span>${inGame && g.progress.unlocked.has(id) ? '✔' : '○'}</span><span class="grow"><b>${esc(M.name)}</b><small>${esc(M.desc)}</small></span><small class="muted">${esc(g.progress.unlocksOf(id).slice(0, 2).join(', '))}</small></div>`).join('');
    const p = this.sys.p;
    const sp = [['Main story quests', SP_QUESTS.filter((q) => p.spKeys['quest:' + q]).length + ' / ' + SP_QUESTS.length], ['Islands visited', p.islands.length + ' / 6'], ['Islands fully explored', p.islandsComplete.length], ['Best day reached', p.bestDay + ' / 100']];
    return `<div class="grid2"><div><div class="sub-title">WORLD MILESTONES ${inGame ? '(THIS WORLD)' : ''}</div>${inGame ? `<div class="list">${ms}</div>` : '<p class="muted">Milestones belong to a world (they unlock its recipes and building pieces). Enter a world to see them.</p>'}</div>
      <div><div class="sub-title">PROGRESSION MILESTONES</div><div class="kv">${sp.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')}</div><div class="sub-title">LEVEL HISTORY</div><div class="list">${p.levels.slice().reverse().slice(0, 30).map((l) => `<div class="li sm"><b>Level ${l.level}</b><small>${new Date(l.at).toLocaleString()}</small></div>`).join('') || '<p class="muted small">No level-ups yet.</p>'}</div></div></div>`;
  }
  t_titles() {
    const s = this.sys, un = s.titles.unlocked(), all = ACHIEVEMENTS.filter((A) => A.title);
    return `<div class="sub-title">TITLES</div><p class="muted small">The selected title is shown on your profile and next to your name in chat.</p>
      <div class="chips"><button class="chip ${!s.p.title ? 'on' : ''}" data-title="">(none)</button>${all.map((A) => un.includes(A) ? `<button class="chip ${s.p.title === A.id ? 'on' : ''}" data-title="${A.id}">${esc(A.title)}</button>` : `<span class="chip locked" title="${esc(A.desc)}">🔒 ${esc(A.title)}</span>`).join('')}</div>
      <div class="sub-title" style="margin-top:14px">BADGE COLLECTION ${s.titles.badges().length}/${ACHIEVEMENTS.length}</div><div class="badges">${ACHIEVEMENTS.map((A) => `<div class="badge-c ${s.p.ach[A.id] ? 'on' : ''}" title="${esc(A.name)} — ${esc(A.desc)}">${s.p.ach[A.id] ? A.badge : '?'}<small>${esc(A.name)}</small></div>`).join('')}</div>`;
  }
  b_titles(b) { $$('[data-title]', b).forEach((x) => (x.onclick = () => { const r = this.sys.titles.select(x.dataset.title); if (r.error) this.ui.toast(r.error, 'warn'); this.render(); })); }
  t_stats() {
    return `<div class="sub-title">PLAYER STATISTICS</div><div class="final-stats">${this.sys.stats.rows().map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(String(v))}</b></div>`).join('')}</div><p class="muted small">Lifetime totals across all your worlds, counted from real gameplay events.</p>`;
  }
  t_rewards() {
    const s = this.sys, list = s.rewards.list(), inGame = this.game.state === 'game';
    return `<div class="sub-title">REWARDS TO CLAIM</div><div class="list">${list.map((r) => `<div class="li"><span class="grow"><b>${esc(r.label)}</b><small>${esc(r.note || '')}</small><small>${esc(s.rewards.describe(r.reward).join(' · '))}</small></span>${s.rewards.needsWorld(r.reward) && !inGame ? '<small class="muted">enter a world</small>' : `<button class="btn-sm" data-claim="${esc(r.key)}">CLAIM</button>`}</div>`).join('') || '<p class="muted small">Nothing waiting. Level-ups and achievements add rewards here.</p>'}</div>
      <div class="grid2"><div><div class="sub-title">REWARD & PROGRESS HISTORY</div><div class="list scroll-list">${s.p.history.slice(0, 80).map((h) => `<div class="li sm"><small class="muted">${new Date(h.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small><span class="grow">${esc(h.text)}</span></div>`).join('') || '<p class="muted small">Nothing yet.</p>'}</div></div>
      <div><div class="sub-title">SKILL POINT HISTORY</div><div class="list scroll-list">${s.p.spHistory.map((h) => `<div class="li sm"><b class="${h.n > 0 ? 'good' : ''}">${h.n > 0 ? '+' : ''}${h.n}</b><span class="grow">${esc(h.why)}</span><small class="muted">${new Date(h.at).toLocaleDateString()}</small></div>`).join('') || '<p class="muted small">No skill points yet.</p>'}</div></div></div>`;
  }
  b_rewards(b) { this.bindClaims(b); }
  b_overview(b) { $$('[data-go]', b).forEach((x) => (x.onclick = () => { this.tab = x.dataset.go; this.render(); })); }
}

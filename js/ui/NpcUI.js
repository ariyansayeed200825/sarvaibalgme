/* =========================================================
   NpcUI: NPC dialogue (portrait, text, choices, history,
   quests, trade & friendship dialogue), NPC trading window,
   and the Quest Journal tab. Owned by UIManager (ui.npc).
   ========================================================= */
class NpcUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this.npc = null;
    this.view = 'talk';
  }
  get N() { return this.game.npcs; }
  get Q() { return this.game.quests; }
  /* --------------- context-aware lines --------------- */
  contextLine(n) {
    const g = this.game, P = g.progress, day = g.dayNight.day, lv = this.N.level(n);
    const rules = [
      [() => n.talks === 0, { tom: 'Name\'s Tom. Been here longer than anyone. If you need advice, ask.', mira: 'I\'m Mira! I trade, I haggle, I sell you things you didn\'t know you needed.', jonas: 'Jonas, explorer. I\'ve walked every beach of this rock. Twice.', ada: 'Ada. I build things. Properly.', lena: 'I\'m Lena. I keep the camp fed with what the island gives.', rusty: 'Rusty. I fix stuff. You break stuff. We\'ll get along.', koa: 'I am Koa. I help newcomers find their way. Welcome to the Survivors\' Camp.' }[n.id] || n.def.intro],
      [() => this.Q.forNpc(n.id).some((q) => this.Q.status(q.id) === 'completed'), 'You did it! Come, let me reward you.'],
      [() => n.id === 'ada' && P.get('built_workbench') >= 1 && !n.flags.saidBench, () => { n.flags.saidBench = 1; return 'I heard you built a workbench. Now we\'re talking!'; }],
      [() => n.id === 'lena' && P.get('found_spring') >= 1 && !n.flags.saidSpring, () => { n.flags.saidSpring = 1; return 'You found the spring! Isn\'t the water sweet?'; }],
      [() => n.id === 'jonas' && g.player.discovered.length >= 3 && !n.flags.saidExplore, () => { n.flags.saidExplore = 1; return 'You\'ve been busy exploring! Tell me everything.'; }],
      [() => n.id === 'rusty' && g.inventory.equippedTool && g.inventory.equippedTool.dur < ITEMS[g.inventory.equippedTool.id].durability * 0.3, 'That tool of yours is about to snap. Let me look at it.'],
      [() => n.id === 'tom' && day >= 3 && !n.flags.saidDays, () => { n.flags.saidDays = 1; return `${day} days and still standing. Not bad, kid.`; }],
      [() => g.player.hunger < 30, 'You look starving. Eat something before you faint.'],
      [() => g.dayNight.isNight, 'It\'s late. Shouldn\'t you be sleeping?'],
      [() => lv >= 3, 'I\'m glad you washed up on this island. Truly.'],
    ];
    for (const [test, line] of rules) if (test()) return typeof line === 'function' ? line() : typeof line === 'object' ? line : line;
    return this.N.greeting(n);
  }
  smallTalk(n) {
    const lv = this.N.level(n), h = this.game.dayNight.time;
    const by = {
      tom: ['Could be worse. Could be raining.', 'My back aches, but the fish are biting.', 'Better now that you\'re here, if I\'m honest.', 'You know, you remind me of my son.'],
      mira: ['Business is slow! Buy something!', 'Wonderful! A ship of shells washed up. Metaphorically.', 'Great, now that my best customer is here.', 'Partner, you\'ve made this the best season ever.'],
      jonas: ['Restless. Always restless.', 'I found a cave yesterday. Then lost it.', 'Itching for an adventure. Coming?', 'With you around, I might finally map the whole island.'],
      ada: ['Busy. Very busy. The fence is crooked.', 'I\'m redesigning the tents. Again.', 'Good! Your last build was decent. Decent.', 'Honestly? Your work inspires me.'],
      lena: ['The soil is sandy, but we manage.', 'The berries love the morning sun.', 'Happy! The garden is growing.', 'Peaceful. Thank you for asking, dear.'],
      rusty: ['Covered in grease. As usual.', 'Radio\'s still dead. Thanks for asking.', 'Not bad. Got a new spring for the radio.', 'Great, buddy. Things work when you\'re around.'],
      koa: ['The tide is calm, and so am I.', 'Each day I learn something new from the island.', 'Content. The camp is stronger with you.', 'Grateful. You carry the spirit of this place.'],
    };
    const base = (by[n.id] || n.def.small)[lv];
    return h > 20 ? base + ' Though I\'m tired.' : base;
  }
  /* --------------- dialogue window --------------- */
  openDialogue(n) {
    const N = this.N, day = this.game.dayNight.day;
    this.npc = n;
    this.view = 'talk';
    this.ui.npcDialogOpen = true;
    if (n.act === 'sleep') { n.act = 'idle'; n.wait = 6; }
    n.act = 'greet'; n.actT = 1.5; n.model.play('wave');
    if (n.lastTalkDay !== day) { n.lastTalkDay = day; N.addFriendship(n, 2, 'daily chat'); }
    this.Q.onTalk(n.id);
    const ST = this.game.story;
    this.game.stats('npc_talks', 1);
    if (ST) ST.discoveries.onTalk(n.id, N.level(n));
    // Part 9: NPCs remember finished quests and react to the story chapter
    const line = (ST && ST.npcs.greetingLine(n)) || this.contextLine(n);
    n.talks++;
    N.log(n, n.def.name, line);
    this.text = line;
    if (this.game.dialogue) this.game.dialogue.cur = null;
    this._expr(n, lineExpr(line), line); // Parts 27/28
    this.ui.openWin('panel-npc');
    this.ui.onModalClose = () => { this.ui.npcDialogOpen = false; };
    this.game.audio.sfx('open');
    this.render();
  }
  say(text, who, expr) {
    const n = this.npc; this.text = text; this.lineT = performance.now() + (this._chose ? 1100 : 0); /* Part 20: the NPC talks after you */ this.N.log(n, who || n.def.name, text);
    this._expr(n, expr || lineExpr(text), text);
    this.render();
  }
  /* Parts 27/28: the NPC's face shows the line's expression and a synthesised voice speaks it (voice volume) */
  _expr(n, expr, text) {
    this.expr = expr;
    if (n && n.model && n.model.react) setTimeout(() => { if (this.npc === n) n.model.react(expr === 'talking' ? 'happy' : expr, 3); }, this._chose ? 1100 : 0);
    if (n) setTimeout(() => { if (this.npc === n && this.ui.npcDialogOpen) this.game.audio.voice(n.def.id, text); }, this._chose ? 1100 : 60);
  }
  /* --------------- Parts 27/28: chapter conversations --------------- */
  startConv(tree) {
    const n = this.npc, D = this.game.dialogue;
    this.N.log(n, 'you', L.t('c27.talkAbout'));
    D.start(tree);
    this.view = 'conv';
    this._convLine();
  }
  _convLine() {
    const n = this.npc, D = this.game.dialogue, nd = D.node();
    if (!nd) { this.view = 'talk'; this.render(); return; }
    const who = nd.who === 'you' ? 'you' : n.def.name, text = D.t(nd.t);
    this.text = text; this.lineT = performance.now() + (this._chose ? 1100 : 0); // the NPC answers after your survivor speaks
    this.N.log(n, who, text);
    if (nd.who !== 'you') this._expr(n, nd.expr || lineExpr(text), text);
    this.render();
  }
  _convPick(i) {
    const D = this.game.dialogue, nd = D.node();
    if (nd && nd.choices && nd.choices[i]) { this.N.log(this.npc, 'you', D.t(nd.choices[i].t)); if (this.game.appearance) this.game.appearance.say(1.1); }
    const next = D.choose(i);
    if (!next) { this.view = 'talk'; this.game.ui.toast(L.t('c27.convDone'), 'info'); this.say(this.N.greeting(this.npc)); return; }
    this._convLine();
  }
  convChoices() {
    const D = this.game.dialogue, nd = D.node();
    if (!nd) return [];
    if (nd.choices && nd.choices.length) return nd.choices.map((c, i) => ({ label: D.t(c.t), cls: c.effect && c.effect.accept ? 'quest' : '', run: () => this._convPick(i) }));
    return [{ label: L.t('c27.continue'), cls: 'quest', run: () => this._convPick(0) }];
  }
  /* reveal a line word by word (the whole text is in the DOM from the start; Settings → Accessibility → dialogue text speed) */
  _typewrite(el) {
    if (!el) return;
    clearInterval(this._tw);
    const sp = this.game.save.settings.typeSpeed || 'normal';
    if (sp === 'instant' || this.game.save.settings.reduceMotion) return;
    const words = [...el.querySelectorAll('.w')];
    if (!words.length) return;
    el.classList.add('typing');
    const per = { fast: 28, normal: 55, slow: 95 }[sp] || 55;
    let i = 0;
    const step = () => { if (i < words.length) words[i++].classList.add('on'); if (i >= words.length) { clearInterval(this._tw); el.classList.remove('typing'); } };
    this._tw = setInterval(step, per); step();
    el.onclick = () => { clearInterval(this._tw); el.classList.remove('typing'); words.forEach((w) => w.classList.add('on')); };
  }
  choices(n) {
    const out = [], N = this.N, Q = this.Q, lv = N.level(n);
    const D = this.game.dialogue, conv = D && D.available(n.id); // Parts 27/28: chapter conversation
    if (conv) out.push({ label: `💬 ${D.t(conv.title)}`, cls: 'quest conv', run: () => this.startConv(conv) });
    out.push({ label: 'How are you doing?', run: () => {
      this.N.log(n, 'you', 'How are you doing?');
      const day = this.game.dayNight.day;
      if (n.smallTalkDay !== day) { n.smallTalkDay = day; n.smallTalkN = 0; }
      if (n.smallTalkN++ < 3) N.addFriendship(n, 1);
      this.say(this.smallTalk(n));
    } });
    if (NPC_STORY[n.id]) out.push({ label: `📖 Tell me about yourself. (${this.game.story.npcs.stagesKnown(n.id)}/4)`, run: () => { this.N.log(n, 'you', 'Tell me about yourself.'); this.say(this.game.story.npcs.aboutLine(n)); } });
    out.push({ label: 'Tell me about the island.', run: () => { this.N.log(n, 'you', 'Tell me about the island.'); const lore = n.def.lore; this.say(lore[Math.min(lore.length - 1, (lv + n.talks) % (lv + 2))]); } });
    for (const q of Q.forNpc(n.id)) {
      const st = Q.status(q.id);
      if (st === 'available') out.push({ label: `❗ Any work for me? — "${q.name}"`, cls: 'quest', run: () => { this.view = 'offer'; this.offer = q; this.say(`${q.desc} ${q.obj.map((o) => `${o.label}${o.type === 'deliver' ? ` (${o.qty})` : o.type === 'stat' ? ` (${o.goal})` : ''}`).join(', ')}. Will you help?`); } });
      else if (st === 'active') {
        const deliver = q.obj.some((o) => o.type === 'deliver');
        const ready = Q.allDone(q);
        out.push({ label: deliver ? `📦 ${ready ? 'Hand in' : 'About'} "${q.name}"` : `About "${q.name}"`, cls: 'quest', run: () => {
          if (deliver && ready) { const r = Q.handIn(q.id); this.say(r.error ? r.error : 'Perfect, exactly what I needed! Here\'s your reward.'); }
          else this.say(`How's it going? ${q.obj.map((o, i) => `${o.label}: ${Q.objProgress(q, o, i)}/${Q.objGoal(o)}`).join(' · ')}`);
        } });
      } else if (st === 'completed') out.push({ label: `🏆 I finished "${q.name}"!`, cls: 'quest', run: () => { const r = Q.claim(q.id); this.say(r.error || 'You\'ve earned this. Thank you!'); } });
    }
    if (n.flags.gift) out.push({ label: '🎁 Welcome back! How was the expedition?', cls: 'quest', run: () => {
      const items = n.flags.gift; n.flags.gift = null;
      const r = this.game.inventory.addItems(items); if (!r.ok) for (const k in items) this.game.resources.addDrop(makeStack(k, items[k]), this.game.player.pos.slice());
      this.ui.feedback(items); N.addFriendship(n, 5, 'expedition'); this.game.stats('expedition_gifts', 1);
      this.say(`Rough trip, but I found these. Here — for you: ${Object.entries(items).map(([k, v]) => v + '× ' + ITEMS[k].name).join(', ')}.`);
    } });
    this.lifeChoices(n, out); // Part 19: work, news, requests, assignments, pantry
    if (n.def.trader) out.push({ label: '💰 Let\'s trade.', run: () => this.openTrade(n) });
    const svc = { bandages: 'Could you patch me up? (Friendly)', basket: 'Any food to spare? (Friendly)', repair_tool: 'Can you repair my tool? (coins)', repair_base: 'Could you repair my base? (Trusted)', reveal: 'Where should I explore next? (Friendly)', hint: 'What should I do next?', herbs: 'Could you spare some herbs? (Friendly)', ore: 'Any ore for me? (Friendly)', fish: 'Got any fish? (Friendly)', lore: 'Any sites in your notes? (Acquaintance)', recipe: 'Could you teach me a recipe? (coins)', vet: 'Could you check on my animals? (Acquaintance)' }[n.def.service];
    if (svc) out.push({ label: '🤝 ' + svc, run: () => { this.N.log(n, 'you', svc); const r = N.service(n); if (r.items) this.ui.feedback(r.items); if (!r.error) N.addFriendship(n, 1); this.say(r.error || r.msg); } });
    if (n.wants) out.push({ label: `🎁 You wanted ${n.wants.qty}× ${ITEMS[n.wants.item].name}? (have ${this.game.inventory.count(n.wants.item)})`, run: () => { const r = N.gift(n); this.say(r.error || r.msg); } });
    out.push({ label: 'Goodbye.', run: () => { this.N.log(n, 'you', 'Goodbye.'); this.ui.closeWindow(); } });
    return out;
  }
  render() {
    const n = this.npc, N = this.N;
    if (!n) return;
    const lv = N.level(n), next = FRIEND_LEVELS[lv + 1];
    const pct = next ? ((n.friend - FRIEND_LEVELS[lv].min) / (next.min - FRIEND_LEVELS[lv].min)) * 100 : 100;
    const head = `<div class="npc-head"><div class="npc-portrait">${n.def.icon}<i class="npc-expr" title="${esc(this.expr || 'neutral')}">${EXPR_ICON[this.expr] || ''}</i></div><div class="grow"><h3>${esc(n.def.name)} <small>${esc(n.def.role)}</small></h3>
      <div class="muted small">${esc(n.def.personality)} · ${n.talks} conversation${n.talks === 1 ? '' : 's'}</div>
      <div class="friend-row"><b>${'♥'.repeat(lv + 1)}${'♡'.repeat(3 - lv)} ${FRIEND_LEVELS[lv].name}</b><span class="muted small">${n.friend}/100${next ? ` · ${next.name} at ${next.min}` : ''}</span></div><div class="pbar"><div style="width:${pct}%"></div></div></div>
      ${this.lifeHead(n)}
      <div class="tabs"><button class="tab ${this.view !== 'history' ? 'active' : ''}" data-nv="talk">TALK</button><button class="tab ${this.view === 'history' ? 'active' : ''}" data-nv="history">HISTORY</button></div></div>`;
    let body;
    if (this.view === 'history') body = `<div class="npc-history">${n.history.slice().reverse().map((h) => `<div class="${h.who === 'you' ? 'me' : ''}"><small>Day ${h.day} ${esc(h.t)}</small> <b>${esc(h.who === 'you' ? 'You' : h.who)}:</b> ${esc(h.text)}</div>`).join('') || '<p class="muted">No conversations yet.</p>'}</div>`;
    else {
      const list = this.view === 'conv' ? this.convChoices() : this.view === 'offer'
        ? [{ label: '✔ I\'ll do it.', cls: 'quest', run: () => { const r = this.Q.accept(this.offer.id); this.view = 'talk'; this.N.log(n, 'you', 'I\'ll do it.'); this.say(r.error || 'Wonderful. Come back when it\'s done.'); } }, { label: 'Not right now.', run: () => { this.view = 'talk'; this.N.log(n, 'you', 'Not right now.'); this.say('Maybe another time, then.'); } }]
        : this.choices(n);
      this._choices = list;
      const D = this.game.dialogue, nd = this.view === 'conv' && D && D.node(), meLine = nd && nd.who === 'you';
      const words = esc(this.text).split(/(\s+)/).map((w) => (/\s/.test(w) ? w : `<span class="w">${w}</span>`)).join('');
      body = `${this.view === 'conv' && D.cur ? `<div class="conv-title">💬 ${esc(D.t(D.cur.tree.title))} <small>${esc(L.t('c27.chapter', { n: D.cur.tree.chapter }))}</small></div>` : ''}<div class="npc-text${meLine ? ' me' : ''}">${meLine ? `<b class="spk">${esc(this.game.character ? this.game.character.name : 'You')}:</b> ` : ''}“${words}”</div><div class="npc-choices">${list.map((c, i) => `<button class="npc-choice ${c.cls || ''}" data-ci="${i}"><kbd>${i + 1}</kbd>${esc(c.label)}</button>`).join('')}</div>`;
    }
    $('#npc-body').innerHTML = head + body;
    $$('#npc-body [data-nv]').forEach((b) => (b.onclick = () => { this.view = b.dataset.nv; this.render(); }));
    $$('#npc-body [data-ci]').forEach((b) => (b.onclick = () => { this.game.audio.sfx('click'); this._pick(+b.dataset.ci); }));
    if (this.view !== 'history') this._typewrite($('#npc-body .npc-text'));
  }
  keyChoice(i) { if (this.ui.openWindow === 'panel-npc' && this._choices && this._choices[i] && this.view !== 'history') { this.game.audio.sfx('click'); this._pick(i); } }
  /* Part 20: your survivor speaks the chosen line (talking face), then the NPC answers */
  _pick(i) { if (this.game.appearance) this.game.appearance.say(1.1); this._chose = true; try { this._choices[i].run(); } finally { this._chose = false; } }
  /* is this NPC speaking in the open dialogue right now? */
  speaking(n) { if (!this.ui.npcDialogOpen || this.npc !== n) return false; const d = performance.now() - (this.lineT || 0); return d >= 0 && d < 2600; }
  /* --------------- trading window --------------- */
  openTrade(n) {
    this.npc = n;
    if (this.game.mp && this.game.mp.inWorld && NPC_SHOP[n.id]) this.game.net.request('npc_stock', { npc: n.id }).then((r) => { n.srvPrices = r.prices; n.srvSells = r.sells; for (const st of n.stock) if (r.items[st.item] !== undefined) st.qty = r.items[st.item]; if (this.ui.openWindow === 'panel-trade') this.renderTrade(); }).catch(() => {}); // Part 19: shared stock
    this.cart = { buy: {}, sell: {} };
    this.ui.npcDialogOpen = true;
    this.ui.openWin('panel-trade');
    this.ui.onModalClose = () => { this.ui.npcDialogOpen = false; };
    this.game.audio.sfx('open');
    this.renderTrade();
  }
  renderTrade() {
    const n = this.npc, N = this.N, inv = this.game.inventory, coins = this.game.save.profile.coins;
    const lv = N.level(n);
    const buyRows = n.stock.map((s) => {
      const price = N.buyPrice(n, s.item), lock = N.lockedFor(s.item);
      return `<div class="tr-row ${s.qty && !lock ? '' : 'off'}"><img src="${this.ui.icon(s.item)}" alt=""><div class="grow"><b>${esc(ITEMS[s.item].name)}</b><small>${lock ? `🔒 Unlocks at ${lock}` : `Stock ${s.qty} · ${price} ◉ each${price > Math.round(N.basePrice(n, s.item) * N.priceMul(n) * 1.05) ? ' <em class="trend up">▲ low stock</em>' : ''}`}</small></div>
        <input type="number" min="1" max="${s.qty}" value="1" class="input qty" data-bq="${s.item}" ${s.qty && !lock ? '' : 'disabled'}><button class="btn-sm" data-buy="${s.item}" ${s.qty && !lock && coins >= price ? '' : 'disabled'}>BUY</button></div>`;
    }).join('');
    const mine = {};
    for (const s of inv.bag.slots) if (s && N.sellPrice(n, s.id)) mine[s.id] = (mine[s.id] || 0) + s.qty;
    const sellRows = Object.entries(mine).map(([id, q]) => `<div class="tr-row"><img src="${this.ui.icon(id)}" alt=""><div class="grow"><b>${esc(ITEMS[id].name)}</b><small>You have ${q} · ${N.sellPrice(n, id)} ◉ each</small></div>
        <input type="number" min="1" max="${q}" value="${q}" class="input qty" data-sq="${id}"><button class="btn-sm" data-sell="${id}">SELL</button></div>`).join('') || '<p class="muted">You have nothing this trader wants.</p>';
    $('#trade-body').innerHTML = `<div class="row between"><div><b>${n.def.icon} ${esc(n.def.name)}</b> <span class="muted small">· ${FRIEND_LEVELS[lv].name}${lv ? ` (${Math.round((1 - N.priceMul(n)) * 100)}% discount)` : ''}</span></div><div class="tag">◉ ${coins} coins</div></div>
      <div class="trade-grid"><div><div class="sub-title">${esc(n.def.name.toUpperCase())} SELLS</div><div class="list">${buyRows}</div></div><div><div class="sub-title">YOU SELL</div><div class="list">${sellRows}</div></div></div>
      <p class="muted small">${this.game.mp && this.game.mp.inWorld ? 'Shared world: stock, prices and trades are checked by the server (no friendship discount here).' : 'Prices improve with friendship. Stock refills by half each day; prices rise when stock is low and fall when you sell a lot of one thing.'}</p>${n.id === 'mira' ? '<button class="btn-ghost" id="tr-market" style="width:100%;margin-top:6px">🛒 PLAYER MARKETPLACE (buy and sell with other players)</button>' : ''}
      <div class="sub-title">TRADE HISTORY</div><div class="list tr-hist">${(n.trades || []).slice(0, 12).map((t) => `<div class="li sm"><small class="muted">Day ${t.day} ${esc(t.t)}</small><span class="grow">${t.side === 'buy' ? 'Bought' : 'Sold'} ${t.qty}× ${esc(ITEMS[t.item] ? ITEMS[t.item].name : t.item)}</span><b>${t.side === 'buy' ? '−' : '+'}${t.total} ◉</b></div>`).join('') || '<p class="small muted">No trades with this NPC yet.</p>'}</div>`;
    { const m = $('#tr-market'); if (m) m.onclick = () => this.game.ui.market.open(); } // Part 23/24: Mira's stall hosts the player marketplace
    $$('#trade-body [data-buy]').forEach((b) => (b.onclick = () => {
      const item = b.dataset.buy, q = Math.floor(+$(`#trade-body [data-bq="${item}"]`).value) || 1;
      const price = N.buyPrice(n, item) * q;
      if (!confirm(`Buy ${q}× ${ITEMS[item].name} for ${price} coins?`)) return;
      const done = (r) => { if (r.error) { this.ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); } else { this.ui.toast(`Bought ${q}× ${ITEMS[item].name} (−${r.total} ◉)${r.server ? ' · server-checked' : ''}`, 'good'); this.ui.feedback({ [item]: q }); this.game.audio.sfx('pickup'); } this.renderTrade(); };
      if (this.game.mp && this.game.mp.inWorld) N.tradeShared(n, 'buy', item, q).then(done); else done(N.buy(n, item, q)); // Part 19
    }));
    $$('#trade-body [data-sell]').forEach((b) => (b.onclick = () => {
      const item = b.dataset.sell, q = Math.floor(+$(`#trade-body [data-sq="${item}"]`).value) || 1;
      if (!confirm(`Sell ${q}× ${ITEMS[item].name} for ${N.sellPrice(n, item) * q} coins?`)) return;
      const done = (r) => { if (r.error) { this.ui.toast(r.error, 'warn'); this.game.audio.sfx('error'); } else { this.ui.toast(`Sold ${q}× ${ITEMS[item].name} (+${r.total} ◉)${r.server ? ' · server-checked' : ''}`, 'good'); this.game.audio.sfx('reward'); } this.renderTrade(); };
      if (this.game.mp && this.game.mp.inWorld) N.tradeShared(n, 'sell', item, q).then(done); else done(N.sell(n, item, q)); // Part 19
    }));
  }
  /* --------------- Part 19: profession, needs, work, requests --------------- */
  lifeHead(n) {
    const L = n.life, NL = this.game.npcLife;
    if (!L) return '';
    const P = NL.P(n), att = NL.attitude(n), st = NL.storageOf(n);
    const bar = (k, v) => `<span class="need" title="${k} ${Math.round(v)}%"><i>${k}</i><b><u style="width:${Math.round(v)}%;background:${v < 30 ? '#e0564a' : v < 60 ? '#e0b44a' : '#3ad17a'}"></u></b></span>`;
    return `<div class="npc-life"><div class="small"><b>${P.icon} ${esc(P.label)}</b> · ${esc(NPC_ACT_LABEL[L.act] || 'Idle')}${L.status ? ` — ${esc(L.status)}` : ''}</div>
      <div class="needs">${bar('Hunger', L.needs.hunger)}${bar('Energy', L.needs.energy)}${bar('Rest', L.needs.rest)}${bar('Safety', L.needs.safety)}</div>
      <div class="small muted">Attitude: <b class="att-${att}">${att}</b>${P.cap ? ` · work today ${L.work.done}/${P.cap}` : ''}${st ? ` · works for you → ${esc(st.piece.name)}` : ''}</div></div>`;
  }
  lifeChoices(n, out) {
    const NL = this.game.npcLife, L = n.life, g = this.game;
    if (!L) return;
    const P = NL.P(n);
    out.push({ label: `🛠 How's work, ${n.def.name}?`, run: () => {
      this.N.log(n, 'you', 'How\'s work?');
      const st = NL.storageOf(n);
      const line = P.cap ? `${L.status || 'Getting ready.'} So far today: ${L.work.done}/${P.cap}.${st ? ` Everything goes into your ${st.piece.name}.` : P.work === 'collect' || P.work === 'farm' || P.work === 'repair' || P.work === 'construct' || P.work === 'haul' ? ' Give me a storage to work for and I\'ll fill it.' : ''}` : `${L.status || P.desc}`;
      this.say(line + (L.needs.hunger < NPC_CFG.eatBelow ? ' I\'m starving, though.' : L.needs.energy < NPC_CFG.tiredBelow ? ' I\'m worn out.' : ''));
    } });
    out.push({ label: '📰 Any news around camp?', run: () => {
      this.N.log(n, 'you', 'Any news?');
      const E = NL.env || {}, bits = [];
      if (NL.news) bits.push(`Clan news: ${NL.news.text}.`);
      if (E.raid) bits.push('There\'s a raid on — stay inside!');
      if ((E.threats || []).length) bits.push('Animals are prowling near the camp.');
      if (E.shortage) bits.push('The pantry is empty — nobody has eaten properly.');
      else bits.push(`The pantry has ${NL.pantryFood()} meals in it.`);
      if ((NL.damaged || []).length) bits.push(`${NL.damaged.length} building${NL.damaged.length > 1 ? 's are' : ' is'} badly damaged.`);
      if (E.weather) bits.push({ rain: 'This rain keeps everyone indoors.', storm: 'Nobody works in a storm.', cold: 'It\'s freezing out.', heat: 'The heat is brutal.', ash: 'The ash is choking.' }[E.weather]);
      const mem = NL.memoryLine(n); if (mem) bits.push(mem);
      const rep = NL.campRep(); bits.push(`People here see you as: ${rep.label}.`);
      this.say(bits.join(' '));
    } });
    const req = NL.requestFor(n);
    if (!req) out.push({ label: '🤝 Do you need help with anything?', run: () => {
      this.N.log(n, 'you', 'Do you need help?');
      const r = NL.makeRequest(n);
      if (r.error) return this.say(r.error);
      this.view = 'offer'; this.offer = r.quest;
      this.say(`${r.quest.desc} (Reward: ${r.quest.reward.coins} coins, ${r.quest.reward.xp} XP)`);
    } });
    if (['collect', 'fish', 'farm', 'repair', 'construct', 'haul', 'cook'].includes(P.work)) {
      if (L.assign) out.push({ label: '✋ You can stop working for me.', run: () => { L.assign = null; L.job = null; n.wait = 0; this.say('Alright. Back to camp chores for me.'); } });
      else out.push({ label: '👷 Work for me — use the storage nearest to me.', run: () => {
        const B = g.building, p = g.player.pos;
        const st = B.structures.filter((s) => s.done && s.storage && V3.dist2D(s.pos, p) < 12).sort((a, b) => V3.dist2D(a.pos, p) - V3.dist2D(b.pos, p))[0];
        if (!st) return this.say('Stand next to one of your storage boxes when you ask me — I need to know where to bring things.');
        if (g.mp && g.mp.inWorld && g.mp.world && !g.mp.world.canStorage) return this.say('You aren\'t allowed to use the storage in this world.');
        if (NL.attitude(n) === 'wary') return this.say('Work for you? After how you\'ve treated people here? No.');
        L.assign = { storage: st.id }; L.job = null; n.wait = 0;
        g.stats('npc_assigned', 1);
        this.say(`Deal. I'll work for your ${st.piece.name} — ${P.desc}`);
      } });
    }
    const food = g.inventory.bag.slots.find((s) => s && ITEMS[s.id].props && ITEMS[s.id].props.eat && (ITEMS[s.id].props.eat.health || 0) >= 0);
    if (food) out.push({ label: `🍲 Give ${Math.min(5, food.qty)}× ${ITEMS[food.id].name} to the camp pantry`, run: () => {
      const q = Math.min(5, food.qty, NPC_PANTRY_CAP - NL.pantryTotal());
      if (q <= 0) return this.say('The pantry is full — thank you though!');
      g.inventory.consume({ [food.id]: q }); NL.pantryAdd({ [food.id]: q });
      NL.onHelped(n, `gave ${q}× ${ITEMS[food.id].name} to the pantry`); this.N.addFriendship(n, 2, 'feeding the camp');
      g.stats('npc_pantry_gifts', q);
      this.say(`That will feed people tonight. Thank you! (Pantry: ${NL.pantryFood()} meals)`);
    } });
    out.push({ label: '👥 Show me the whole camp.', run: () => this.openCamp() });
  }
  /* --------------- Part 19: camp overview window --------------- */
  openCamp() { this.ui.openWin('panel-camp'); this.renderCamp(); this.game.audio.sfx('open'); if (!this._campT) this._campT = setInterval(() => { if (this.ui.openWindow === 'panel-camp') this.renderCamp(); }, 2000); }
  renderCamp() {
    const NL = this.game.npcLife, el = $('#camp-body');
    if (!el) return;
    const rep = NL.campRep(), S = NL.stats || {};
    const rows = this.N.npcs.map((n) => {
      const L = n.life; if (!L) return '';
      const P = NL.P(n), st = NL.storageOf(n), b = (v) => `<b class="mini"><u style="width:${Math.round(v)}%;background:${v < 30 ? '#e0564a' : v < 60 ? '#e0b44a' : '#3ad17a'}"></u></b>`;
      return `<div class="li camp-row"><span class="camp-ic">${n.def.icon}</span><span class="grow"><b>${esc(n.def.name)}</b> <small class="muted">${P.icon} ${esc(P.label)} · ${esc(NL.attitude(n))}</small><br>
        <small>${n.away ? 'Away on an expedition' : esc(NPC_ACT_LABEL[L.act] || 'Idle')}${L.status ? ' — ' + esc(L.status) : ''}</small><br>
        <small class="camp-needs">🍖${b(L.needs.hunger)} ⚡${b(L.needs.energy)} 💤${b(L.needs.rest)} 🛡${b(L.needs.safety)}</small>
        <small class="muted">${P.cap ? `Work today ${L.work.done}/${P.cap}` : ''}${st ? ` · for your ${esc(st.piece.name)}` : ''}${L.home && L.home.cabin >= 0 ? ` · lives in cabin ${L.home.cabin + 1}` : ' · sleeps in a camp shelter'}</small></span></div>`;
    }).join('');
    const pantry = Object.entries(NL.pantry).filter(([, q]) => q > 0).map(([id, q]) => `<span class="tag">${q}× ${esc(ITEMS[id] ? ITEMS[id].name : id)}</span>`).join(' ') || '<span class="warn">empty — food shortage</span>';
    const reqs = NL.activeRequests().map((q) => `<div class="li sm"><span class="grow">${esc(q.name)}</span><small>${esc(this.Q.status(q.id))}</small></div>`).join('') || '<p class="small muted">No open requests. Ask people "Do you need help?".</p>';
    el.innerHTML = `<div class="row between"><b>Camp reputation: ${esc(rep.label)}</b><small class="muted">AI detail: ${S.full || 0} full · ${S.mid || 0} reduced · ${(S.far || 0) + (S.hidden || 0)} distant</small></div>
      <div class="sub-title" style="margin-top:8px">PANTRY (${NL.pantryTotal()}/${NPC_PANTRY_CAP})</div><div>${pantry}</div>
      <div class="sub-title" style="margin-top:8px">OPEN REQUESTS</div><div class="list">${reqs}</div>
      <div class="sub-title" style="margin-top:8px">PEOPLE</div><div class="list">${rows}</div>
      <p class="small muted">Workers only produce while assigned to one of your storages, within daily limits, from real resources (trees and rocks regrow on their normal timers).</p>`;
  }
  /* --------------- Quest Journal tab --------------- */
  renderQuests(el) {
    const Q = this.Q;
    // Part 9: category filter (Main Story, Side, Survival, Exploration, Building, Farming, NPC, Island, Missions)
    const kind = this.questKind || 'All';
    const pool = QUESTS.filter((q) => kind === 'All' || questKind(q) === kind);
    const groups = { active: [], completed: [], available: [], failed: [], claimed: [], locked: [] };
    for (const q of pool) groups[Q.status(q.id)].push(q);
    const first = groups.active[0] || groups.completed[0] || groups.available[0] || pool[0] || QUESTS[0];
    const sel = this.selQuest && pool.some((q) => q.id === this.selQuest) ? this.selQuest : first.id;
    this.selQuest = sel;
    const label = { active: 'ACTIVE', completed: 'READY TO CLAIM', available: 'AVAILABLE', failed: 'FAILED', claimed: 'COMPLETED', locked: 'LOCKED' };
    const kinds = ['All', ...QUEST_KINDS].map((k) => { const n = QUESTS.filter((q) => (k === 'All' || questKind(q) === k) && ['active', 'completed'].includes(Q.status(q.id))).length; return `<button class="chip ${k === kind ? 'on' : ''}" data-qk="${k}">${esc(k)}${n ? ` <b>${n}</b>` : ''}</button>`; }).join('');
    const list = Object.keys(groups).filter((k) => groups[k].length).map((k) => `<div class="rc-cat">${label[k]} (${groups[k].length})</div>` + groups[k].map((q) => `<button class="rc ${q.id === sel ? 'sel' : ''}" data-q="${q.id}"><span>${Q.tracked === q.id ? '📌 ' : ''}${q.cat === 'Main Story' ? '📖 ' : q.cat === 'Mission' ? '🎯 ' : ''}${esc(q.name)}</span><em class="muted">${esc(Q.giverName(q))}</em></button>`).join('')).join('');
    const q = QUESTS.find((x) => x.id === sel), st = Q.status(q.id), npc = this.N.get(q.npc), qs = Q.st(q.id);
    const r = q.reward;
    const objs = q.obj.map((o, i) => { const have = st === 'claimed' ? Q.objGoal(o) : st === 'active' || st === 'completed' ? Q.objProgress(q, o, i) : 0, goal = Q.objGoal(o); return `<div class="req-line ${have >= goal ? 'have' : 'miss'}">${o.type === 'deliver' || o.type === 'qitem' ? `<img src="${this.ui.icon(o.item)}" alt="">` : ''}${esc(o.label)}<span>${have}/${goal}</span></div>`; }).join('');
    const reqs = q.req ? [q.req.friend ? `${FRIEND_LEVELS[q.req.friend].name} with ${Q.npcName(q.npc)}` : '', q.req.day ? `Day ${q.req.day}` : '', ...(q.req.quests || []).map((id) => `Finish "${Q.def(id).name}"`)].filter(Boolean).join(' · ') : 'None';
    const locs = Q.locations(q).map((l) => l.pos ? `${l.label}${l.known === false ? ' (not yet found)' : ''}` : `${l.label} — ${ISLANDS.find((i) => i.id === l.island).name}`);
    const giver = q.npc === 'story' ? 'The Story (starts by itself)' : q.npc === 'board' ? 'Mission Board (accept here)' : npc ? `${npc.def.name} (${npc.def.role})` : Q.npcName(q.npc) + ' (another island)';
    const extra = [q.timed ? `⏳ ${qs.deadline && st === 'active' ? `Finish by the end of Day ${qs.deadline}` : `Time limit: ${q.timed} day${q.timed > 1 ? 's' : ''}`}` : '', q.failOnDeath ? '☠ Fails if you die' : '', q.repeat ? `🔁 Repeatable (done ${qs.times || 0}×)` : '', st === 'failed' && qs.why ? `✖ Failed: ${qs.why}` : ''].filter(Boolean).join(' · ');
    el.innerHTML = `<div class="chips quest-kinds">${kinds}</div><div class="quest-grid"><div class="rc-list">${list || '<p class="muted">No quests in this category yet.</p>'}</div><div class="rc-detail">
      <h3 style="margin-top:0">${esc(q.name)}</h3><div class="row"><span class="tag">${esc(q.cat)}</span><span class="tag">${esc(st.toUpperCase())}</span>${q.chapter ? `<span class="tag">Chapter ${q.chapter}</span>` : ''}<span class="muted small">Given by ${esc(giver)}</span></div>
      <p>${esc(q.desc)}</p>${extra ? `<p class="small">${esc(extra)}</p>` : ''}<div class="sub-title">OBJECTIVES</div>${objs}
      ${locs.length ? `<div class="sub-title" style="margin-top:10px">LOCATION</div><p class="small">📍 ${locs.map(esc).join('<br>📍 ')}</p>` : ''}
      <div class="sub-title" style="margin-top:10px">REQUIREMENTS</div><p class="small muted">${esc(reqs)}</p>
      <div class="sub-title">REWARD</div><div class="bd-cost" style="justify-content:flex-start">${r.coins ? `<span>◉ ${r.coins}</span>` : ''}${r.xp ? `<span>⭐ ${r.xp} XP</span>` : ''}${r.friend ? `<span>💛 +${r.friend}</span>` : ''}${r.chart ? `<span>🗺 Chart: ${esc(ISLANDS.find((i) => i.id === r.chart).name)}</span>` : ''}${r.blueprint ? `<span>📘 ${esc(BLUEPRINTS[r.blueprint].name)}</span>` : ''}${r.recipe ? `<span>🍳 Recipe</span>` : ''}${r.cosmetic && COSMETIC_BY_ID[r.cosmetic] ? `<span title="Cosmetic — appearance only">${COSMETIC_BY_ID[r.cosmetic].icon} ${esc(COSMETIC_BY_ID[r.cosmetic].name)}</span>` : ''}${Object.entries(r.items || {}).map(([k, v]) => `<span><img src="${this.ui.icon(k)}" alt="">${v} ${esc(ITEMS[k].name)}</span>`).join('')}</div>
      <div class="row" style="margin-top:12px">${st === 'active' ? `<button class="btn-sm" id="q-track">${Q.tracked === q.id ? 'UNTRACK' : '📌 TRACK'}</button>${this.game.explore.questTarget(q) ? '<button class="btn-sm" id="q-nav">🧭 NAVIGATE</button>' : ''}${q.abandon === false ? '<span class="muted small">Cannot be abandoned</span>' : '<button class="btn-sm danger" id="q-abandon">ABANDON</button>'}` : ''}
      ${st === 'completed' && q.npc !== 'story' ? '<button class="btn-primary" id="q-claim">CLAIM REWARD</button>' : ''}${st === 'active' && q.obj.some((o) => o.type === 'deliver') ? `<span class="muted small">Hand in the items to ${esc(Q.giverName(q))}</span>` : ''}
      ${(st === 'available' || (st === 'failed' && (q.repeat || q.timed))) && q.npc === 'board' ? `<button class="btn-primary" id="q-accept">${st === 'failed' ? 'TRY AGAIN' : 'ACCEPT MISSION'}</button>` : st === 'available' && q.npc !== 'story' ? `<span class="muted small">Talk to ${esc(Q.npcName(q.npc))} to accept</span>` : ''}</div></div></div>`;
    $$('[data-q]', el).forEach((b) => (b.onclick = () => { this.selQuest = b.dataset.q; this.renderQuests(el); }));
    $$('[data-qk]', el).forEach((b) => (b.onclick = () => { this.questKind = b.dataset.qk; this.selQuest = null; this.renderQuests(el); }));
    const on = (id, f) => { const e = $('#' + id, el); if (e) e.onclick = f; };
    on('q-nav', () => { const r = this.game.explore.navigateQuest(q); this.ui.toast(r.error || '🧭 GPS set to the quest destination', r.error ? 'warn' : 'info'); }); // Part 15
    on('q-track', () => { if (Q.tracked === q.id) { Q.state[q.id].tracked = false; Q.tracked = null; this.ui.renderObjectives(); } else Q.track(q.id); this.renderQuests(el); });
    on('q-abandon', () => { if (!confirm(`Abandon "${q.name}"? Progress will be lost.`)) return; const res = Q.abandon(q.id); if (res.error) this.ui.toast(res.error, 'warn'); this.renderQuests(el); });
    on('q-claim', () => { const res = Q.claim(q.id); if (res.error) this.ui.toast(res.error, 'warn'); this.renderQuests(el); });
    on('q-accept', () => { const res = Q.accept(q.id); if (res.error) this.ui.toast(res.error, 'warn'); this.renderQuests(el); });
  }
}

/* =========================================================
   MarketUI (Parts 23 + 24): the player marketplace window
   (key K, pause menu, lobby → MARKET, Mira's market stall).
   Every action is a server request: listings are held in
   escrow by the server, purchases are paid from the coin
   balance the server knows, and items and coins arrive in a
   server mailbox that is claimed exactly once (each request
   carries a transaction id, so a double click or a resend
   never buys or claims twice). The PRICES tab is the NPC
   price guide (moving prices) and works offline too.
   Mouse, keyboard and touch (PC + Android).
   ========================================================= */
const MK_TABS = [['browse', '🛒 BROWSE'], ['sell', '🏷 SELL'], ['mine', '📋 MY LISTINGS'], ['mail', '📬 MAILBOX'], ['history', '📜 HISTORY'], ['prices', '📈 PRICES']];
class MarketUI {
  constructor(ui) {
    this.ui = ui; this.game = ui.game; this.tab = 'browse'; this.q = ''; this.sort = 'price'; this.data = null; this.mail = null; this.hist = null; this.busy = false; this.mailNew = 0;
    const n = this.game.net;
    if (n && n.on) n.on('mail', (d) => { this.mailNew++; this.ui.toast(`📬 ${d.note}`, 'good'); if (this.isOpen) this.fetch(); });
  }
  get isOpen() { return this.ui.openWindow === 'panel-market'; }
  get net() { return this.game.net; }
  get inGame() { return this.ui.screen === 'game' && this.game.inventory && this.game.inventory.bag; }
  toggle() { if (this.isOpen) this.ui.closeWindow(); else this.open(); }
  open(tab) {
    if (tab) this.tab = tab;
    this.ui.openWin('panel-market');
    this.game.audio.sfx('open');
    this.render();
    this.fetch();
  }
  tx() { return 'tx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  async call(t, d, ok) {
    if (this.busy) return null;
    this.busy = true;
    try { const r = await this.net.request(t, d); if (ok) this.ui.toast(ok, 'good'); return r; } catch (e) { this.ui.toast(e.message, 'warn'); return null; } finally { this.busy = false; }
  }
  async fetch() {
    if (!this.net || !this.net.online) return;
    try {
      if (this.tab === 'browse' || this.tab === 'mine' || this.tab === 'sell') this.data = await this.net.request('market_list', { q: this.q, sort: this.sort });
      if (this.tab === 'mail') { this.mail = await this.net.request('market_mailbox', {}); this.mailNew = 0; }
      if (this.tab === 'history') this.hist = await this.net.request('market_history', {});
    } catch (e) { this.ui.toast(e.message, 'warn'); }
    if (this.isOpen && !this._typing()) this.render();
  }
  _typing() { const a = document.activeElement; return a && a.closest && a.closest('#panel-market') && /INPUT|SELECT/.test(a.tagName) && a.id !== 'mk-q'; }
  coins() { return (this.game.save && this.game.save.profile && this.game.save.profile.coins) || 0; }
  name(id) { return esc((ITEMS[id] || { name: id }).name); }
  when(t) { return new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  fresh(id, fr) { return PERISH[id] ? ` · <span class="${fr < FOOD_RULES.stale ? 'bad' : ''}">${Math.round(fr)}% fresh</span>` : ''; }
  render() {
    const body = $('#market-body');
    if (!body) return;
    const tabs = `<div class="tabs mk-tabs">${MK_TABS.map(([k, l]) => `<button class="tab ${this.tab === k ? 'active' : ''}" data-mtab="${k}">${l}${k === 'mail' && this.mailNew ? ` <i class="badge">${this.mailNew}</i>` : ''}</button>`).join('')}</div>`;
    let page;
    if (this.tab === 'prices') page = this.pricesHtml();
    else if (!this.net || !this.net.online) page = `<div class="tw-card"><b>The player marketplace lives on the multiplayer server.</b><p class="small muted">Connect from the lobby (MULTIPLAYER). Listings, purchases, the mailbox and the transaction history are stored and checked by the server, so nobody can create coins or copy items. The <b>PRICES</b> tab (trader price guide) works offline.</p></div>`;
    else page = this[this.tab + 'Html']();
    body.innerHTML = tabs + `<div class="mk-coins">◉ <b>${this.coins()}</b> coins</div><div class="mk-page">${page}</div>`;
    $$('#market-body [data-mtab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.mtab; this.render(); this.fetch(); }));
    this.bind(body);
  }
  /* ------------------------------------------------ BROWSE */
  browseHtml() {
    const D = this.data;
    const list = !D ? '<div class="li muted"><span class="spinner"></span> Loading…</div>' : D.listings.length ? D.listings.map((L) => `<div class="mk-row">
        <img src="${this.ui.icon(L.item)}" alt=""><div class="grow"><b>${this.name(L.item)}</b><small>${L.qty} available · from <span translate="no">${esc(L.sellerName)}</span>${this.fresh(L.item, L.fr)}</small></div>
        <div class="mk-price">${L.price} ◉<small>each</small></div>
        <input type="number" class="input qty" min="1" max="${L.qty}" value="1" data-mq="${esc(L.id)}"><button class="btn-sm" data-mbuy="${esc(L.id)}" ${this.coins() >= L.price ? '' : 'disabled'}>BUY</button></div>`).join('') : '<p class="muted">No listings match. Try another search — or be the first to sell!</p>';
    return `<div class="row"><input class="input" id="mk-q" placeholder="Search items (e.g. wheat, honey)" value="${esc(this.q)}"><select class="input" id="mk-sort" style="width:150px"><option value="price" ${this.sort === 'price' ? 'selected' : ''}>Cheapest first</option><option value="new" ${this.sort === 'new' ? 'selected' : ''}>Newest first</option></select><button class="btn-sm" id="mk-search">SEARCH</button></div>
      <div class="list scroll-list mk-list">${list}</div>
      <p class="muted small">Bought items arrive in your <b>MAILBOX</b> (claimed automatically while you play). The seller gets the coins minus a ${Math.round(ECON.market.fee * 100)}% market fee.</p>`;
  }
  /* ------------------------------------------------ SELL */
  sellHtml() {
    if (!this.inGame) return '<p class="muted">Sell from your in-game backpack — open the market while playing (K or the pause menu).</p>';
    const inv = this.game.inventory, own = {};
    for (const s of inv.bag.slots) if (s && Econ.canList(s.id)) own[s.id] = (own[s.id] || 0) + s.qty;
    const ids = Object.keys(own);
    if (!ids.length) return '<p class="muted">You have nothing that can be sold here (quest items stay with you).</p>';
    const sel = this.sellItem && own[this.sellItem] ? this.sellItem : ids[0];
    const [lo, hi] = Econ.priceBounds(sel), val = Econ.value(sel), n = this.data ? this.data.mine.length : 0, max = ECON.market.maxListings;
    return `<div class="mk-sell"><label class="field-label" style="margin-top:0">ITEM</label><select class="input" id="mk-item">${ids.map((id) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${this.name(id)} (you have ${own[id]})</option>`).join('')}</select>
      <div class="row"><div class="grow"><label class="field-label">QUANTITY</label><input class="input" type="number" id="mk-qty" min="1" max="${Math.min(own[sel], ECON.market.maxQty)}" value="${Math.min(own[sel], 10)}"></div>
      <div class="grow"><label class="field-label">PRICE EACH (${lo}–${hi} ◉)</label><input class="input" type="number" id="mk-price" min="${lo}" max="${hi}" value="${Math.max(lo, Math.round(val * 1.1))}"></div></div>
      <p class="small muted">Typical value ≈ <b>${val} ◉</b>. Listings last ${ECON.market.hours} h; unsold items come back to your mailbox. You have ${n}/${max} listings.${PERISH[sel] ? ' Food keeps ageing only in your bag — listed food keeps the freshness it had.' : ''}</p>
      <button class="btn-primary" id="mk-list" ${n >= max ? 'disabled' : ''} style="width:100%">LIST FOR SALE</button></div>`;
  }
  /* ------------------------------------------------ MY LISTINGS */
  mineHtml() {
    const D = this.data;
    if (!D) return '<p class="muted"><span class="spinner"></span> Loading…</p>';
    return D.mine.length ? `<div class="list">${D.mine.map((L) => `<div class="mk-row"><img src="${this.ui.icon(L.item)}" alt=""><div class="grow"><b>${this.name(L.item)}</b><small>${L.qty}/${L.qty0} left · ${L.price} ◉ each · ends ${this.when(L.exp)}</small></div><button class="btn-sm" data-mcancel="${esc(L.id)}">CANCEL</button></div>`).join('')}</div>` : '<p class="muted">You have no active listings.</p>';
  }
  /* ------------------------------------------------ MAILBOX */
  mailHtml() {
    const M = this.mail;
    if (!M) return '<p class="muted"><span class="spinner"></span> Loading…</p>';
    const items = Object.entries(M.items);
    return `<div class="tw-card"><div class="row"><b class="grow">${M.coins} ◉ coins · ${items.length ? items.map(([k, q]) => `${q}× ${this.name(k)}`).join(', ') : 'no items'}</b><button class="btn-primary" id="mk-claim" ${M.coins || items.length ? '' : 'disabled'}>CLAIM</button></div>
      ${items.length && !this.inGame ? '<p class="small muted">Items go into your backpack — claim them while playing. Coins can be claimed now.</p>' : ''}</div>
      <div class="sub-title">RECENT</div><div class="list scroll-list">${M.log.map((x) => `<div class="li sm"><small class="muted">${this.when(x.at)}</small><span class="grow">${esc(x.note)}</span></div>`).join('') || '<div class="li muted">Nothing yet.</div>'}</div>`;
  }
  /* ------------------------------------------------ HISTORY */
  historyHtml() {
    const H = this.hist;
    if (!H) return '<p class="muted"><span class="spinner"></span> Loading…</p>';
    const ico = { bought: '🛒', sold: '💰', listed: '🏷', cancelled: '✖', expired: '⌛' };
    return H.length ? `<div class="list scroll-list">${H.map((e) => `<div class="li sm"><small class="muted">${this.when(e.at)}</small><span class="grow">${ico[e.type] || ''} ${e.type.toUpperCase()} ${e.qty}× ${this.name(e.item)}${e.price ? ` @ ${e.price} ◉` : ''}${e.total ? ` = ${e.total} ◉` : ''}${e.fee ? ` (fee ${e.fee})` : ''}${e.other ? ` · ${esc(e.other)}` : ''}</span></div>`).join('')}</div>` : '<p class="muted">No market transactions yet.</p>';
  }
  /* ------------------------------------------------ PRICES (trader guide) */
  pricesHtml() {
    const N = this.game.npcs;
    if (!N || !N.npcs || !N.npcs.length) return '<p class="muted">Trader prices are shown while you play on an island.</p>';
    const rows = N.npcs.filter((n) => NPC_SHOP[n.id] || NPC_BUYS[n.id]).map((n) => {
      const buys = n.stock.map((s) => { const p = N.buyPrice(n, s.item), b = Math.round(N.basePrice(n, s.item) * N.priceMul(n)); return `<span class="mk-chip ${p > b * 1.05 ? 'up' : ''}"><img src="${this.ui.icon(s.item)}" alt="">${this.name(s.item)} <b>${p}</b>${p > b * 1.05 ? '▲' : ''} <small>(${s.qty})</small></span>`; }).join('');
      const sells = (NPC_BUYS[n.id] || []).filter((i) => ITEMS[i]).slice(0, 24).map((i) => { const p = N.sellPrice(n, i); return p ? `<span class="mk-chip ${(n.sold || {})[i] ? 'down' : ''}"><img src="${this.ui.icon(i)}" alt="">${this.name(i)} <b>${p}</b>${(n.sold || {})[i] ? '▼' : ''}</span>` : ''; }).join('');
      return `<div class="tw-card"><b>${esc(n.def.name)}</b> <small class="muted">${esc(n.def.role)}</small>${buys ? `<div class="small muted">SELLS (stock)</div><div class="mk-chips">${buys}</div>` : ''}${sells ? `<div class="small muted">BUYS</div><div class="mk-chips">${sells}</div>` : ''}</div>`;
    }).join('');
    return `<p class="small muted">Trader prices move: stock refills by half of what is missing each day, prices rise ▲ when stock runs low, and a trader pays less ▼ for an item the more of it was sold to them today.${this.game.mp && this.game.mp.inWorld ? ' In this shared world the server sets the prices.' : ''}</p>${rows}`;
  }
  bind(b) {
    const on = (sel, f) => { const e = $(sel, b); if (e) e.onclick = f; };
    const q = $('#mk-q', b); if (q) q.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { this.q = q.value; this.fetch(); } };
    on('#mk-search', () => { this.q = $('#mk-q', b).value; this.sort = $('#mk-sort', b).value; this.data = null; this.render(); this.fetch(); });
    $$('input', b).forEach((i) => { if (i.id !== 'mk-q') i.onkeydown = (e) => e.stopPropagation(); });
    $$('[data-mbuy]', b).forEach((x) => (x.onclick = () => this.buy(x.dataset.mbuy, Math.floor(+$(`[data-mq="${x.dataset.mbuy}"]`, b).value) || 1)));
    $$('[data-mcancel]', b).forEach((x) => (x.onclick = async () => { const r = await this.call('market_cancel', { id: x.dataset.mcancel, tx: this.tx() }, 'Listing cancelled — the items are in your mailbox'); if (r) { this.fetch(); this.claim(true); } }));
    const it = $('#mk-item', b); if (it) it.onchange = () => { this.sellItem = it.value; this.render(); };
    on('#mk-list', () => this.list(it.value, Math.floor(+$('#mk-qty', b).value), Math.floor(+$('#mk-price', b).value)));
    on('#mk-claim', () => this.claim());
  }
  async list(item, qty, price) {
    const inv = this.game.inventory;
    if (!(qty >= 1) || inv.count(item) < qty) return this.ui.toast('You do not have that many', 'warn');
    const fr = inv.bag.freshOf ? inv.bag.freshOf(item, qty) : undefined;
    const r = await this.call('market_create', { item, qty, price, fr, tx: this.tx() });
    if (!r || !r.ok) return;
    inv.consume({ [item]: qty }); // the items leave the backpack only after the server holds the listing
    this.game.stats('market_listed', 1);
    this.ui.toast(`Listed ${qty}× ${ITEMS[item].name} at ${price} ◉ each`, 'good');
    this.game.save.saveProfile();
    this.fetch();
  }
  async buy(id, qty) {
    const L = this.data && this.data.listings.find((x) => x.id === id);
    if (!L) return;
    if (!confirm(`Buy ${qty}× ${ITEMS[L.item].name} for ${L.price * qty} coins?`)) return;
    await this.net.syncNow();
    const r = await this.call('market_buy', { id, qty, tx: this.tx() });
    if (!r || !r.ok) return;
    // the server already took the coins from the balance it knows; mirror it locally (no double charge on a resend)
    if (!r.duplicate) this.game.currency.spend('coins', r.total, 'market', `${qty}× ${ITEMS[L.item].name} from ${L.sellerName} (server-checked)`);
    this.game.stats('market_bought', 1);
    this.game.audio.sfx('reward');
    this.ui.toast(`Bought ${qty}× ${ITEMS[L.item].name} for ${r.total} ◉`, 'good');
    await this.claim(true);
    this.fetch();
  }
  /* claim the mailbox: only what fits in the backpack leaves the server, coins always */
  async claim(quiet) {
    if (!this.net || !this.net.online) return;
    let M;
    try { M = await this.net.request('market_mailbox', {}); } catch (e) { return; }
    const want = {}, inv = this.game.inventory;
    if (this.inGame) {
      const plan = {};
      for (const [k, q] of Object.entries(M.items)) { let n = q; while (n > 0 && !inv.bag.canAdd({ ...plan, [k]: n })) n = Math.floor(n / 2); if (n > 0) { plan[k] = n; want[k] = n; } }
    }
    if (!Object.keys(want).length && !M.coins) { if (!quiet) this.ui.toast(Object.keys(M.items).length ? 'No room in your backpack' : 'The mailbox is empty', 'warn'); return; }
    const r = await this.call('market_claim', { items: want, tx: this.tx() });
    if (!r) return;
    if (Object.keys(r.items).length) { inv.addItems(r.items, r.frs); inv.gained(r.items); this.ui.feedback(r.items); }
    if (r.coins) this.game.currency.add('coins', r.coins, 'market', { note: 'Marketplace mailbox (server)' });
    this.game.save.saveProfile();
    if (!quiet || r.coins) this.ui.toast(`Claimed ${r.coins ? r.coins + ' ◉' : ''}${r.coins && Object.keys(r.items).length ? ' and ' : ''}${Object.entries(r.items).map(([k, q]) => `${q}× ${ITEMS[k].name}`).join(', ')}`, 'good');
    this.mail = null; if (this.isOpen) this.fetch();
  }
}

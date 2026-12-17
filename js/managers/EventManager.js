/* =========================================================
   EventManager (Part 6): random world events.
   Heavy storm · wildlife migration · supply drop · abandoned
   camp · rare animal sighting · mysterious lights (night) ·
   NPC expedition · island environmental event.
   Each has a trigger (weighted pick, per-type cooldown, never
   the same type twice in a row), a duration in game hours, a
   location, a notification, a gameplay effect and a reward or
   consequence. State is saved with the world.
   In shared worlds the server picks events (same seed for
   everyone) and rewards are claimed through the server, so
   nobody gets the same reward twice.
   ========================================================= */
class EventManager {
  constructor(game) {
    this.game = game;
    this.props = [];
    this.reset();
  }
  reset() { this.s = { active: null, history: [], cool: {}, next: 0, done: 0 }; }
  restore(d) { this.reset(); if (d) this.s = { ...this.s, ...JSON.parse(JSON.stringify(d)) }; }
  serialize() { return JSON.parse(JSON.stringify(this.s)); }
  hours() { return this.game.weather.hours(); }
  get island() { return this.game.world.def.id; }
  get active() { return this.s.active && this.s.active.island === this.island ? this.s.active : null; }
  /* after the world is built: restore the props of a running event */
  build() {
    this.props = [];
    const ev = this.active;
    if (ev) this._setup(ev, true);
  }
  despawn() { this.props = []; }
  /* ------------------------------------------------ trigger */
  update(dt) {
    const g = this.game;
    if (!g.player || !g.world.root) return;
    const H = this.hours();
    const ev = this.active;
    if (ev) { this._tick(ev, dt, H); if (H >= ev.end) this.finish(ev, ev.success ? 'done' : 'expired'); return; }
    if (this.s.active && this.s.active.island !== this.island) this.s.active = null; // you left the island
    if (g.mp.inWorld) return; // the server drives events in shared worlds
    const ef = GAME_CFG.eventFrequency; // Part 10: admin event frequency (0 = off)
    if (!ef) return;
    if (!this.s.next) this.s.next = H + (3 + Math.random() * 4) / ef;
    if (H < this.s.next) return;
    this.s.next = H + (5 + Math.random() * 6) / ef;
    const type = this.pick(H);
    if (type) this.start(type, Math.floor(Math.random() * 1e9), H);
  }
  eligible(type, H) {
    const g = this.game, T = EVENT_TYPES[type], night = (g.renderer.env.night || 0) > 0.5;
    if (T.disabled || !(T.weight > 0)) return false; // Part 10: disabled by an admin
    if ((this.s.cool[type] || 0) > H) return false;
    if (this.s.history[this.s.history.length - 1] === type) return false;
    if (T.night && !night) return false;
    if (type === 'expedition' && (g.mp.inWorld || g.npcs.list.length < 3)) return false;
    if (type === 'mystery' && !g.world.locations.some((l) => ['temple', 'landmark', 'ruins'].includes(l.type))) return false;
    if (type === 'migration' && !this._migrant()) return false;
    if (type === 'disaster' && !Climate.disaster(this.island, g.seasons.cur.idx, 1)) return false; // Part 16: nothing fits this island and season
    if (type === 'raid' && (g.defense.aiTarget().error || (g.defense.s.lastRaidDay && g.dayNight.day - g.defense.s.lastRaidDay < 3))) return false; // Part 17
    return true;
  }
  pick(H) {
    const opts = Object.keys(EVENT_TYPES).filter((t) => this.eligible(t, H));
    const tot = opts.reduce((a, t) => a + EVENT_TYPES[t].weight, 0);
    let r = Math.random() * tot;
    for (const t of opts) { r -= EVENT_TYPES[t].weight; if (r <= 0) return t; }
    return null;
  }
  _migrant() { const isl = this.island; return ['deer', 'goat', 'penguin', 'lizard', 'rabbit'].find((sp) => (SPECIES[sp].islands[isl] || 0) >= 0.5); }
  /* ------------------------------------------------ start */
  start(type, seed, H, opts = {}) {
    const g = this.game, T = EVENT_TYPES[type];
    if (this.active) this.finish(this.active, 'replaced');
    const ev = { id: opts.id || 'ev' + seed.toString(36), type, seed, island: this.island, start: H, end: H + (opts.hours || T.hours), success: false, claimed: false, data: {}, mp: !!g.mp.inWorld };
    this.s.active = ev;
    if (!this._setup(ev, false)) { this.s.active = null; return null; }
    g.ui.alerts.event(ev);
    g.audio.sfx('alert');
    g.stats('events', 1);
    g.notify('event', `⛈ World event: ${T.name}${ev.mp ? ' (shared world)' : ''}`);
    return ev;
  }
  /* create the event's effect / props (also used to restore after loading) */
  _setup(ev, restoring) {
    const g = this.game, W = g.world, rng = MathU.rng(ev.seed % 100000 + 7), d = ev.data;
    const p = g.player;
    const spot = (minD, maxD, test) => {
      for (let k = 0; k < 300; k++) {
        const a = rng() * 6.28, r = minD + rng() * (maxD - minD);
        const base = g.mp.inWorld ? W.spawn : p.pos;
        const x = base[0] + Math.cos(a) * r, z = base[2] + Math.sin(a) * r, h = W.heightAt(x, z);
        if (h < 1 || W.terrain.normalAt(x, z)[1] < 0.85 || Math.abs(x) > 160 || Math.abs(z) > 160) continue;
        if (g.wildlife._blocked(x, z, 2)) continue;
        if (test && !test(x, z, h)) continue;
        return [x, W.groundAt(x, z, 50), z];
      }
      return null;
    };
    if (g.expedition && g.expedition.isEvent(ev.type)) return g.expedition.eventSetup(ev, restoring, spot); // Parts 25/26: exploration events
    switch (ev.type) {
      case 'storm': {
        const kind = { snow: 'snowstorm', danger: 'ashfall' }[ev.island] || 'storm';
        d.kind = kind;
        if (!restoring) { d.warnUntil = ev.start + 0.6; g.ui.alerts.push('ev', `${EVENT_TYPES.storm.icon} A ${WEATHER_TYPES[kind].name.toLowerCase()} is coming! Secure your base and find shelter.`, 'danger', 30); }
        d.text = `Survive the ${WEATHER_TYPES[kind].name.toLowerCase()} (shelter, fire, food)`;
        return true;
      }
      case 'raid': { // Part 17: AI raiders (only against a base worth raiding)
        if (restoring) { d.text = d.text || 'Raiders are attacking your base'; return true; }
        if (g.mp.inWorld && !g.wildlife.authority) { d.text = 'Raiders are coming — the host runs the raid'; return true; }
        return g.defense.startAIRaid(ev);
      }
      case 'disaster': { // Part 16: natural & seasonal events
        const k = d.kind || Climate.disaster(ev.island, g.seasons.cur.idx, ev.seed);
        if (!k || !DISASTERS[k]) return false;
        const D = DISASTERS[k];
        d.kind = k; d.text = D.text;
        if (!restoring) {
          d.warnUntil = D.warn ? ev.start + 1 : ev.start;
          if (D.warn) g.ui.alerts.push('ev', `${D.icon} ${D.warn}. ${this.shelterHint()}`, 'danger', 40);
          if (k === 'bloom') for (const n of g.resources.nodes) if (['berry', 'herb', 'fiber', 'coconut'].includes(n.type) && !g.resources.available(n) && n.node) g.resources._restore(n, true);
        }
        return true;
      }
      case 'migration': {
        const sp = d.sp || this._migrant();
        if (!sp) return false;
        const from = d.from || spot(70, 110), to = d.to || spot(60, 120);
        if (!from || !to) return false;
        Object.assign(d, { sp, from, to, text: `A herd of ${SPECIES[sp].name.toLowerCase()} is crossing the island — observe them (hold V)` });
        ev.pos = from;
        if (g.wildlife.authority) for (let i = 0; i < 7; i++) {
          const q = [from[0] + (rng() - 0.5) * 8, 0, from[2] + (rng() - 0.5) * 8]; q[1] = W.groundAt(q[0], q[2], 50);
          const e = g.wildlife.spawn(sp, q, { event: ev.id, home: to, herd: 'mig' + ev.id, id: ev.id + '_' + i });
          e.state = 'return'; e.target = to.slice();
        }
        return true;
      }
      case 'supply': case 'camp': {
        const pos = d.pos || spot(ev.type === 'supply' ? 60 : 70, 150);
        if (!pos) return false;
        d.pos = pos; ev.pos = pos;
        // Part 8: loot tables 'event_supply' / 'event_camp' (seeded, so every player in a shared world sees the same crate)
        d.loot = d.loot || Loot.roll(ev.type === 'supply' ? 'event_supply' : 'event_camp', { rand: rng, island: this.game.world.def.id });
        d.text = ev.type === 'supply' ? 'A supply crate washed ashore — find it before it is lost (marked on the map)' : 'Smoke on the horizon: someone camped here recently. Search the camp (marked on the map)';
        if (!ev.claimed) {
          this._prop(ev.type === 'supply' ? 'supplyDrop' : 'tentCollapsed', ev.type === 'supply' ? () => Models.supplyDrop() : () => Models.tentCollapsed(), pos, rng() * 6);
          if (ev.type === 'camp') { this._prop('campRemains', () => Models.campRemains(), [pos[0] + 2, pos[1], pos[2] + 1.5], 0); this._prop('crate', () => Models.crate(), [pos[0] - 1.6, pos[1], pos[2] + 1.2], 0.4); }
        }
        return true;
      }
      case 'rare': {
        const sp = RARE_BY_ISLAND[ev.island];
        const S = SPECIES[sp];
        const hab = g.wildlife.habitats.find((h) => !h.danger);
        const pos = d.pos || (hab ? [hab.pos[0] + (rng() - 0.5) * 10, 0, hab.pos[2] + (rng() - 0.5) * 10] : spot(70, 130, (x, z) => S.biomes.includes(g.wildlife.biomeAt(x, z))));
        if (!pos) return false;
        pos[1] = W.groundAt(pos[0], pos[2], 50);
        Object.assign(d, { sp, pos, text: `${S.name} spotted! Find it and observe it (hold V) before it disappears` });
        ev.pos = pos;
        if (g.wildlife.authority && !ev.success) g.wildlife.spawn(sp, pos, { event: ev.id, home: pos, id: ev.id + '_rare' });
        return true;
      }
      case 'mystery': {
        const l = W.locations.find((x) => ['temple', 'ruins', 'landmark'].includes(x.type));
        if (!l) return false;
        const pos = [l.pos[0] + 3, W.heightAt(l.pos[0] + 3, l.pos[2]) + 1.6, l.pos[2]];
        Object.assign(d, { pos, loc: l.name, text: `Strange lights above ${l.name}. Investigate them tonight` });
        ev.pos = pos;
        if (!ev.claimed) { const n = this._prop('mysteryOrb', () => Models.mysteryOrb(), pos, 0, { emissive: [0.4, 0.8, 1.0], castShadow: false }); n.userData.orb = true; }
        // consequence: guardians of the ruins wake up
        for (const k in g.wildlife.s.enemies) if (k.startsWith(ev.island + ':')) delete g.wildlife.s.enemies[k];
        return true;
      }
      case 'expedition': {
        const n = d.npc ? g.npcs.get(d.npc) || { id: d.npc } : g.npcs.list.filter((x) => !x.def.trader)[Math.floor(rng() * 3)];
        if (!n) return false;
        d.npc = n.id;
        d.gift = d.gift || this._roll(rng, [['engine_part', 0, 1], ['map_piece', 0, 1], ['gold', 1, 3], ['raw_meat', 1, 3], ['wild_herbs', 1, 3], ['fuel_can', 0, 1]]);
        d.text = `${NPC_DEFS.find((x) => x.id === d.npc).name} left the camp on an expedition. They will be back in a few hours`;
        g.npcs.away = g.npcs.away || {};
        g.npcs.away[d.npc] = true;
        const sp = g.npcs.get(d.npc);
        if (sp) g.npcs.setAway(sp, true);
        return true;
      }
      case 'environment': {
        const isl = ev.island;
        const kind = { desert: 'heatwave', jungle: 'rain', mountain: 'rockslide', forgotten: 'fog', snow: 'snowstorm', danger: 'tremor' }[isl];
        d.kind = kind;
        const label = { heatwave: 'Heatwave: scorching sun all day', rain: 'Monsoon rains flood the jungle', rockslide: 'Rockslide! Loose rocks exposed fresh ore', fog: 'An unnatural fog rolls over the ruins', snowstorm: 'Cold snap: temperatures plunge', tremor: 'Earth tremor! New sulfur vents opened' }[kind];
        d.text = label;
        if (['heatwave', 'rain', 'fog', 'snowstorm'].includes(kind) && !restoring && !g.mp.inWorld) g.weather.set(kind, ev.end - ev.start, { forced: ev.id });
        if ((kind === 'rockslide' || kind === 'tremor') && !ev.claimed) {
          const res = kind === 'rockslide' ? 'ore' : 'sulfur';
          const pos = d.pos || spot(30, 80);
          if (pos) {
            d.pos = pos; ev.pos = pos;
            for (let i = 0; i < 4; i++) { const q = [pos[0] + Math.cos(i * 1.6) * 3, 0, pos[2] + Math.sin(i * 1.6) * 3]; q[1] = W.heightAt(q[0], q[2]); const node = this._prop(ISLAND_RES[res].model, () => Models[ISLAND_RES[res].model](), q, i); g.resources.add(res, node, q, { id: ev.id + '_r' + i, name: ISLAND_RES[res].name, collide: false }); }
            if (!restoring) g.ui.alerts.shake(1.2);
          }
        }
        return true;
      }
    }
    return false;
  }
  _roll(rng, table) { const o = {}; for (const [k, a, b] of table) { const n = a + Math.floor(rng() * (b - a + 1)); if (n > 0) o[k] = n; } return o; }
  _prop(model, fn, pos, rot, opts = {}) {
    const n = new Node(this.game.models.get(model, fn), { pos, rot: [0, rot, 0], ...opts });
    this.game.world.root.add(n);
    this.props.push(n);
    return n;
  }
  _clearProps() { for (const n of this.props) if (n.parent) n.parent.remove(n); this.props = []; }
  /* ------------------------------------------------ running */
  _tick(ev, dt, H) {
    const g = this.game, p = g.player, d = ev.data;
    if (g.expedition && g.expedition.isEvent(ev.type)) g.expedition.eventTick(ev, dt);
    if (ev.type === 'storm') {
      if (!d.started && H >= d.warnUntil && !g.mp.inWorld) { d.started = true; g.weather.set(d.kind, ev.end - H, { forced: ev.id }); }
      if (d.started && !p.dead) ev.success = true;
    }
    if (ev.type === 'disaster') { // Part 16: after the warning the event changes the weather / temperature / water level
      const D = DISASTERS[d.kind];
      if (D && !d.started && H >= d.warnUntil) {
        d.started = true;
        if (D.weather && !g.mp.inWorld) g.weather.set(D.weather, ev.end - H, { forced: ev.id });
        g.ui.alerts.push('ev', `${D.icon} ${D.name} has begun: ${D.text}`, D.seasonal ? 'event' : 'danger', 30);
      }
      if (D && d.started) { g.weather.eventTemp = D.temp || 0; g.weather.floodBoost = Math.max(g.weather.floodBoost, D.flood || 0); g.farm.eventGrowth = D.growth || 1; if (!p.dead) ev.success = true; }
    }
    if (ev.type === 'mystery' && !ev.claimed && d.pos && V3.dist2D(p.pos, d.pos) < 7) this.claim(ev);
    if (ev.type === 'rare' && !ev.success && g.wildlife.s.journal[d.sp] && g.wildlife.s.journal[d.sp].observed) { ev.success = true; this.claim(ev); }
    if (ev.type === 'migration' && !ev.success && g.wildlife.observe && g.wildlife.observe.done && g.wildlife.observe.e && g.wildlife.observe.e.event === ev.id) { ev.success = true; this.claim(ev); }
    if (ev.type === 'environment' && (d.kind === 'rockslide' || d.kind === 'tremor') && d.pos && V3.dist2D(p.pos, d.pos) < 10 && !ev.success) { ev.success = true; this.claim(ev); }
    // orb glow pulse
    for (const n of this.props) if (n.userData.orb) { n.pos[1] = d.pos[1] + Math.sin(g.time * 2) * 0.3; n.rot[1] += dt; g.renderer.points.push({ pos: n.pos, intensity: 5, color: [0.4, 0.8, 1] }); }
  }
  /* interaction provider: event crates and camps */
  interactables(pos, facing, out) {
    const ev = this.active;
    if (ev && this.game.expedition && this.game.expedition.isEvent(ev.type)) return this.game.expedition.eventInteract(ev, pos, out);
    if (!ev || ev.claimed || !['supply', 'camp'].includes(ev.type) || !ev.data.pos) return;
    const d = V3.dist2D(pos, ev.data.pos);
    if (d > 2.8) return;
    out.push({ key: 'event', name: ev.type === 'supply' ? 'Supply Drop' : 'Abandoned Camp', detail: 'World event', hint: '', pos: ev.data.pos, score: d - 1,
      actions: [{ key: 'interact', label: ev.type === 'supply' ? 'Open crate' : 'Search camp', anim: 'gather', run: () => { this.claim(ev); return {}; } }] });
  }
  /* rewards: in shared worlds the server makes sure each reward is given once */
  async claim(ev) {
    const g = this.game;
    if (ev.claimed || ev._claiming) return;
    ev._claiming = true;
    if (ev.mp && g.net.online) {
      try { await g.net.request('event_claim', { id: ev.id }); }
      catch (e) { ev._claiming = false; g.ui.alerts.push('ev', e.message, 'warn', 5); if (/taken/.test(e.message)) { ev.claimed = true; this._clearProps(); } return; }
    }
    ev._claiming = false;
    ev.claimed = true; ev.success = true;
    const d = ev.data, lines = [];
    const give = (items) => { const r = g.inventory.addItems(items); if (!r.ok) for (const k in items) g.resources.addDrop(makeStack(k, items[k]), g.player.pos.slice()); g.ui.feedback(items); for (const k in items) lines.push(`${items[k]}× ${ITEMS[k].name}`); };
    if (g.expedition && g.expedition.isEvent(ev.type)) g.expedition.eventClaim(ev, give, lines);
    switch (ev.type) {
      case 'supply': give(d.loot); g.stats('supplies_found', 1); this._clearProps(); break;
      case 'camp': give(d.loot); g.stats('found_eventcamp', 1); this._clearProps();
        { const loc = g.world.locations.find((l) => l.def && !g.player.discovered.includes(l.id) && !g.explore.isRevealed(l.id)); if (loc) { g.explore.reveal(loc.id); lines.push(`❔ A map in the camp marks "${loc.name}"`); } } break;
      case 'mystery': give({ ancient_relic: 1 }); g.addXP(80, 'events', { cat: 'events' }); lines.push('⭐ 80 XP'); g.stats('mysteries', 1); this._clearProps(); break;
      case 'migration': g.addXP(60, 'events', { cat: 'events' }); g.currency.add('coins', 40, 'event', { note: 'Migration' }); lines.push('⭐ 60 XP', '◉ 40 coins'); g.stats('migrations_seen', 1); break;
      case 'rare': g.stats('rare_found', 1); lines.push('Rare animal recorded in your journal'); break;
      case 'environment': g.addXP(30, 'events', { cat: 'events' }); lines.push('⭐ 30 XP — fresh resources here'); break;
      case 'storm': g.currency.add('coins', 60, 'event', { note: 'Storm survived' }); g.addXP(50, 'events', { cat: 'events' }); lines.push('◉ 60 coins', '⭐ 50 XP'); g.stats('storms_survived', 1); break;
      case 'disaster': { const D = DISASTERS[d.kind] || {}; const xp = D.seasonal ? 30 : 60; g.addXP(xp, 'events', { cat: 'events' }); lines.push(`⭐ ${xp} XP`); if (!D.seasonal) { g.currency.add('coins', 50, 'event', { note: `${D.name} survived` }); lines.push('◉ 50 coins'); g.stats('disasters_survived', 1); } g.stats('natural_' + d.kind, 1); break; }
    }
    if (g.cos) { const gm = g.cos.gems(GEM_SOURCES.event, 'event', null, `World event: ${EVENT_TYPES[ev.type].name}`, GEM_SOURCES.caps.event); if (gm) lines.push(`◆ ${gm}`); }
    g.stats('events_completed', 1);
    g.ui.alerts.push('evok', `${EVENT_TYPES[ev.type].icon} ${EVENT_TYPES[ev.type].name}: ${lines.join(' · ') || 'complete'}`, 'good', 2);
    g.audio.sfx('reward');
    g.quests.check();
  }
  finish(ev, reason) {
    const g = this.game, d = ev.data;
    if ((ev.type === 'storm' || ev.type === 'disaster') && reason === 'done' && !ev.claimed && !g.player.dead) this.claim(ev);
    if (ev.type === 'raid' && g.defense.raid && !g.defense.raid.ended) g.defense.endAIRaid('event'); // Part 17: time is up — the raiders leave
    if (ev.type === 'disaster') { g.weather.eventTemp = 0; g.weather.floodBoost = 0; g.farm.eventGrowth = 1; } // Part 16: conditions return to normal (floods drain)
    if (ev.type === 'expedition') {
      const n = g.npcs.get(d.npc);
      if (g.npcs.away) delete g.npcs.away[d.npc];
      if (n) { g.npcs.setAway(n, false); n.flags.gift = d.gift; }
      else { const sv = g.npcs.savedAll[d.npc] = g.npcs.savedAll[d.npc] || {}; sv.flags = { ...(sv.flags || {}), gift: d.gift }; }
      g.ui.alerts.push('ev', `🧭 ${NPC_DEFS.find((x) => x.id === d.npc).name} is back from the expedition — talk to them, they brought something`, 'info', 5);
    }
    if (ev.type === 'migration' || ev.type === 'rare') for (const e of g.wildlife.list.slice()) if (e.event === ev.id && g.wildlife.authority) g.wildlife._remove(e);
    if (g.weather.forced === ev.id) { g.weather.forced = null; g.weather.until = this.hours(); }
    this._clearProps();
    if (reason !== 'replaced') {
      this.s.history.push(ev.type); if (this.s.history.length > 12) this.s.history.shift();
      this.s.cool[ev.type] = this.hours() + EVENT_TYPES[ev.type].cooldown;
      if (reason === 'done') this.s.done++;
      if (reason === 'expired' && ['supply', 'camp', 'rare', 'mystery', 'migration', 'pod', 'debris'].includes(ev.type) && !ev.claimed) g.ui.alerts.push('ev', `${EVENT_TYPES[ev.type].icon} ${EVENT_TYPES[ev.type].name} is over`, 'info', 5);
    }
    this.s.active = null;
    g.ui.alerts.event(null);
  }
  /* ------------------------------------------------ server events (shared worlds) */
  onServer(d) {
    const g = this.game;
    if (!g.mp.inWorld || g.state !== 'game') return;
    if (d.end) { if (this.active && this.active.id === d.id) this.finish(this.active, d.ok ? 'done' : 'expired'); return; }
    if (this.active && this.active.id === d.id) return;
    const mins = g.dayMinutes(), hours = (d.secs / 60) * (24 / mins);
    this.start(d.type, d.seed, this.hours(), { id: d.id, hours });
  }
  onClaimed(d) { const ev = this.active; if (ev && ev.id === d.id && d.shared && !ev.claimed) { ev.claimed = true; this._clearProps(); this.game.ui.alerts.push('ev', `${d.name} got there first`, 'info', 5); } }
  /* Part 16: where to shelter — your nearest base or a discovered cave, with distance and direction */
  shelterHint() {
    const g = this.game, P = g.player, opts = [];
    for (const b of g.explore.bases()) if (b.shelters.length) opts.push({ pos: b.pos, name: 'your shelter' });
    for (const l of g.world.locations) if (l.type === 'cave' && P.discovered.includes(l.id)) opts.push({ pos: l.pos, name: l.name });
    if (!opts.length) return 'Build a shelter or find a cave';
    opts.sort((a, b) => V3.dist2D(a.pos, P.pos) - V3.dist2D(b.pos, P.pos));
    const o = opts[0], dist = Math.round(V3.dist2D(o.pos, P.pos));
    if (dist < 6) return 'You are at a shelter — stay there';
    return `Nearest shelter: ${o.name}, ${dist} m ${g.ui.map ? g.ui.map.cardinal(o.pos) : ''}`;
  }
  timeLeft(ev) { const h = ev.end - this.hours(), mins = this.game.dayMinutes(); return Math.max(0, h * (mins * 60 / 24)); }
}

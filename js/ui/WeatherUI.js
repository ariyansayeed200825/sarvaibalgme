/* =========================================================
   WeatherUI (Part 16): the weather & season window (L key or a
   click on the weather panel under the clock) and the HUD weather
   panel. Everything shown comes from the running simulation:
   current weather, temperatures, wind, the planned weather of the
   next 24 game hours (the same plan the weather follows; world
   events can still change it), the season calendar and its effects,
   the environment (wet ground, snow, floods), exposure and any
   natural event. Owned by UIManager as ui.weather.
   ========================================================= */
class WeatherUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this._t = 0;
  }
  /* temperature in the unit chosen in Settings */
  t(c, digits = 0) {
    if (!Number.isFinite(c)) return '–';
    const f = this.game.save.settings.tempUnit === 'f';
    const v = f ? c * 1.8 + 32 : c;
    return `${digits ? v.toFixed(digits) : Math.round(v)}°${f ? 'F' : 'C'}`;
  }
  clock(h) { const x = ((h % 24) + 24) % 24, hh = Math.floor(x), mm = Math.floor((x - hh) * 60); return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
  toggle() { if (this.ui.openWindow === 'panel-weather') this.ui.closeWindow(); else this.open(); }
  open() {
    if (this.game.state !== 'game') return;
    this.ui.openWin('panel-weather');
    this.game.audio.sfx('open');
    this.render();
  }
  tick(dt) {
    if (this.ui.openWindow !== 'panel-weather') return;
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 1;
    this.render();
  }
  groundText() {
    const W = this.game.weather;
    if (W.snowCover > 0.5) return 'Snow-covered';
    if (W.snowCover > 0.15) return 'Light snow cover';
    if (W.ground > 0.75) return 'Soaked — puddles';
    if (W.ground > 0.4) return 'Wet';
    if (W.ground > 0.1) return 'Damp';
    return 'Dry';
  }
  render() {
    const body = $('#weather-body');
    if (!body) return;
    const g = this.game, W = g.weather, S = g.seasons, c = S.cur, isl = g.world.def, I = ISLAND_CLIMATE[isl.id] || {}, d = W.def;
    const bar = (v, cls = '') => `<div class="pbar ${cls}"><div style="width:${Math.max(0, Math.min(100, v))}%"></div></div>`;
    const vis = Math.round(Math.min(g.renderer.env.fogFar, g.renderer.viewDistance || 400));
    const fc = W.forecast(24), H = W.hours();
    const timeline = fc.map((s) => {
      const T = WEATHER_TYPES[s.type];
      return `<div class="wx-seg ${s.now ? 'now' : ''} ${WX_SEVERE[s.type] ? 'severe' : ''}"><b>${s.now ? 'NOW' : this.clock(s.start)}</b><span class="wx-ico">${T.icon}</span><span>${esc(T.name)}</span><small>${this.t(s.air)} · ${esc(s.wind)}</small><small class="muted">${s.now ? `until ${this.clock(s.end)}` : `${Math.round((s.end - s.start) * 10) / 10} h`}</small></div>`;
    }).join('');
    const ev = g.events.active, D = ev && ev.type === 'disaster' && DISASTERS[ev.data.kind];
    const evHtml = ev ? `<div class="wx-event ${D && !D.seasonal ? 'danger' : ''}"><b>${D ? D.icon + ' ' + esc(D.name) : EVENT_TYPES[ev.type].icon + ' ' + esc(EVENT_TYPES[ev.type].name)}</b> — ${esc(ev.data.text || '')}<br><small>${ev.data.warnUntil && H < ev.data.warnUntil ? `Starts in ~${Math.max(1, Math.round(((ev.data.warnUntil - H) * g.dayMinutes()) / 24))} min` : `Ends in ~${Math.max(1, Math.round(g.events.timeLeft(ev) / 60))} min`}${D && !D.seasonal ? ' · ' + esc(g.events.shelterHint()) : ''}</small></div>` : '';
    const dl = S.daylight(), sr = S.sunrise(), ss = S.sunset();
    const shared = g.mp.inWorld;
    const prob6 = W.precipChance(6), prob12 = W.precipChance(12);
    body.innerHTML = `${evHtml}<div class="wx-cols">
      <div class="wx-card"><div class="sub-title">NOW · ${esc(isl.name.toUpperCase())}</div>
        <div class="wx-now"><span class="wx-big">${W.displayIcon()}</span><div><b>${esc(W.displayName())}</b>${W.blend < 1 ? ` <small class="muted">(changing from ${esc(WEATHER_TYPES[W.prev].name)})</small>` : ''}<div class="small">Air ${this.t(W.air)} · feels ${this.t(W.felt)} · body ${this.t(W.body, 1)}</div></div></div>
        <div class="vbar"><span>Wind</span>${bar(Math.min(1, W.wind / 1.4) * 100)}<b>${esc(W.windLabel())}</b></div>
        <div class="vbar"><span>Rain</span>${bar(prob12)}<b>${prob6}% / ${prob12}%</b></div>
        <div class="small muted">Rain or snow planned in the next 6 h / 12 h</div>
        <div class="small">👁 Visibility ~${vis} m · 🟫 Ground: ${this.groundText()}${W.flood > 0.05 ? ` · 🌊 low ground flooded (+${Math.round(W.flood * 100)} cm)` : ''}</div>
        <div class="sub-title" style="margin-top:8px">YOU</div>
        <div class="vbar"><span>Cold</span>${bar(W.coldExp, 'cold')}<b>${W.coldExp}%</b></div>
        <div class="vbar"><span>Heat</span>${bar(W.heatExp, 'hot')}<b>${W.heatExp}%</b></div>
        <div class="vbar"><span>Wet</span>${bar(W.wet)}<b>${Math.round(W.wet)}%</b></div>
        <div class="small">${W.sheltered ? '⌂ Sheltered — protected from rain, wind and ash' : '☁ Outside — exposed to the weather'}${g.inventory.stat('cold') ? ` · 🧥 warm clothing +${g.inventory.stat('cold')}°` : ''}${g.inventory.stat('wet') ? ' · 🧥 rain protection' : ''}</div>
      </div>
      <div class="wx-card"><div class="sub-title">SEASON</div>
        <div class="wx-now"><span class="wx-big">${c.def.icon}</span><div><b>${esc(c.def.name)}</b> <small class="muted">day ${c.day} of ${c.len} · ${c.left === 1 ? 'last day' : `${c.left} days left`}</small><div class="small">${esc(c.def.desc)}</div></div></div>
        <ul class="wx-fx">
          <li>🌡 Temperature ${S.tempOffset() >= 0 ? '+' : ''}${S.tempOffset()}°${g.save.settings.tempUnit === 'f' ? ' (C)' : ''} on ${esc(isl.name)}</li>
          <li>🌅 Daylight ${dl.toFixed(1)} h · sunrise ${this.clock(sr)} · sunset ${this.clock(ss)}</li>
          <li>🌾 Crop growth ×${S.growth().toFixed(2)} outside (greenhouses are not slowed)</li>
          <li>💧 Water use ×${S.waterUse().toFixed(2)} (soil drying${S.id === 'summer' ? ' and thirst' : ''})</li>
          <li>🦌 Wildlife activity ×${S.animals().toFixed(2)}</li>
          ${I.snowLine ? `<li>🏔 Snow line ~${S.snowLine()} m</li>` : ''}
        </ul>
        <div class="small muted">${esc(I.label || '')}${I.tropical ? ' · tropical: seasons change little here' : ''}</div>
        <div class="wx-seasons">${CLIMATE_SEASONS.map((x, i) => `<span class="${i === c.idx ? 'cur' : ''} ${S.seen.includes(x.id) ? 'seen' : ''}" title="${esc(x.desc)}">${x.icon} ${esc(x.name)}</span>`).join('')}</div>
        <div class="small muted">${shared ? 'Shared world: the server sets the season and weather for everyone here.' : `Each season lasts ${S.len} days (day 1 is the first day of spring).`}</div>
      </div></div>
      <div class="sub-title" style="margin-top:10px">FORECAST · NEXT 24 HOURS</div>
      <div class="wx-timeline">${timeline || '<p class="muted small">No forecast yet.</p>'}</div>
      <div class="small muted">${shared ? 'From the server’s weather plan for this world.' : 'From the island’s weather model — this is the weather that will happen unless a world event changes it.'}${W.forced ? ' A world event is controlling the weather right now.' : ''}</div>`;
  }
  /* the HUD panel under the clock (ThreatUI.refreshConditions calls this) */
  hud() {
    const g = this.game, W = g.weather, S = g.seasons, d = W.def;
    const bodyCls = W.body < 35.5 ? 'cold' : W.body > 37.8 ? 'hot' : '';
    const nx = W.queue[0], soon = nx && WX_SEVERE[nx.type] && nx.type !== W.type && nx.start - W.hours() < 2 && g.save.settings.weatherWarnings !== false;
    const ev = g.events.active, warnEv = ev && ev.type === 'disaster' && ev.data.warnUntil && W.hours() < ev.data.warnUntil;
    return `<span title="Season: ${esc(S.def.name)} (day ${S.cur.day}/${S.cur.len})">${S.def.icon}</span><span title="Weather — press L for the forecast">${W.displayIcon()} ${esc(W.displayName())}</span><span title="Air temperature">🌡 ${this.t(W.air)}</span><span class="${bodyCls}" title="Body temperature">🧍 ${this.t(W.body, 1)}</span>${W.wind > 0.7 ? `<span title="${esc(W.windLabel())}">💨</span>` : ''}${W.wet > 30 ? '<span title="Wet">💧 wet</span>' : ''}${W.sheltered ? '<span class="good" title="Sheltered">⌂</span>' : ''}${soon || warnEv ? `<span class="wx-alert" title="${soon ? esc(WEATHER_TYPES[nx.type].name) + ' expected soon' : 'Natural event coming'}">⚠</span>` : ''}`;
  }
}

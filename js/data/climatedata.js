/* =========================================================
   Part 16: climate rules shared by the game and the server.
   - 15 weather types (Part 6 types + sunny, light rain, mist,
     windy, strong wind, sandstorm)
   - island climates: which weather each island can have
   - seasons (spring, summer, autumn, winter) on the game calendar,
     with temperature, weather, daylight, farming and wildlife effects
     scaled to each island (tropical islands change little; snow only
     where it is cold enough)
   - weather follows a transition graph (clear → cloudy → light rain →
     heavy rain → thunderstorm → rain → cloudy …) weighted by island,
     season, time of day and temperature — never a random jump
   - a seeded planner produces the upcoming weather; the forecast
     shows exactly that plan (world events can still interrupt it)
   Pure functions only: the server runs this file in a sandbox.
   ========================================================= */
Object.assign(WEATHER_TYPES, {
  sunny: { name: 'Sunny', icon: '🌞', fog: 1, dim: -0.05, rain: 0, snow: 0, ash: 0, wind: 0.25, temp: 2, wet: 0 },
  drizzle: { name: 'Light Rain', icon: '🌦', fog: 0.72, dim: 0.3, rain: 0.28, snow: 0, ash: 0, wind: 0.4, temp: -2, wet: 0.5, alert: 'Light rain — you will slowly get wet outside' },
  mist: { name: 'Mist', icon: '🌁', fog: 0.42, dim: 0.12, rain: 0, snow: 0, ash: 0, wind: 0.1, temp: -1, wet: 0.1 },
  windy: { name: 'Windy', icon: '🍃', fog: 0.95, dim: 0.05, rain: 0, snow: 0, ash: 0, wind: 0.75, temp: -2, wet: 0 },
  gale: { name: 'Strong Wind', icon: '💨', fog: 0.85, dim: 0.15, rain: 0, snow: 0, ash: 0, wind: 1.25, temp: -4, wet: 0, alert: 'Strong wind — you move slower outside and open fires burn out faster' },
  sandstorm: { name: 'Sandstorm', icon: '🏜', fog: 0.22, dim: 0.35, rain: 0, snow: 0, ash: 0, sand: 1, wind: 1.3, temp: 2, wet: 0, alert: 'Sandstorm — visibility near zero; take cover until it passes' },
});
WEATHER_TYPES.rain.name = 'Heavy Rain';
WEATHER_TYPES.storm.name = 'Thunderstorm';
/* cloud cover (0–1) per weather type: drives cloud count and darkness */
const WEATHER_CLOUD = { clear: 0.25, sunny: 0.05, cloudy: 0.85, drizzle: 0.9, rain: 1, storm: 1, fog: 0.6, mist: 0.4, windy: 0.45, gale: 0.7, snow: 0.95, snowstorm: 1, heatwave: 0, ashfall: 1, sandstorm: 0.4 };
for (const k in WEATHER_TYPES) { const T = WEATHER_TYPES[k]; if (T.sand === undefined) T.sand = 0; T.cloud = WEATHER_CLOUD[k] === undefined ? 0.5 : WEATHER_CLOUD[k]; }
/* which weather each island can have, and how often (merged into the Part 6 climate) */
Object.assign(CLIMATE.desert.weights, { clear: 4, sunny: 4, cloudy: 2.5, heatwave: 2.5, windy: 3.5, gale: 1, sandstorm: 2.5, drizzle: 0.6, rain: 0.4, storm: 0.3 });
Object.assign(CLIMATE.jungle.weights, { clear: 1.2, sunny: 0.5, cloudy: 3.5, drizzle: 4, rain: 4.5, storm: 1.5, fog: 1.2, mist: 2.5, windy: 0.6 });
Object.assign(CLIMATE.mountain.weights, { clear: 3, sunny: 1.2, cloudy: 3.5, fog: 2.5, mist: 1.5, drizzle: 1.2, rain: 1, snow: 3, snowstorm: 1, windy: 4, gale: 2 });
Object.assign(CLIMATE.forgotten.weights, { clear: 3, cloudy: 2, fog: 3.5, mist: 2, drizzle: 1.5, rain: 2, storm: 1, windy: 1, gale: 0.4 });
Object.assign(CLIMATE.snow.weights, { clear: 1.6, sunny: 0.5, cloudy: 3.5, snow: 4.5, snowstorm: 2, fog: 1.5, mist: 0.6, windy: 1.2, gale: 1 });
Object.assign(CLIMATE.danger.weights, { clear: 2, ashfall: 3.5, heatwave: 2, storm: 1.5, cloudy: 1, windy: 1.2, gale: 0.8, sandstorm: 0.5, drizzle: 0.3 });
/* island character: tropical islands barely change with the seasons; temperate ones change a lot */
const ISLAND_CLIMATE = {
  desert: { tropical: true, humid: 0.2, temp: [0, 4, -1, -6], daylight: [12.3, 13.2, 11.8, 10.8], floods: true, floodMax: 0.35, label: 'Hot and dry: strong sun, rare rain, sandstorms' },
  jungle: { tropical: true, humid: 1, temp: [0, 2, 0, -2], daylight: [12.2, 12.8, 11.9, 11.4], floods: true, floodMax: 0.5, label: 'Humid: frequent rain, morning mist' },
  mountain: { tropical: false, humid: 0.5, temp: [0, 5, -2, -8], daylight: [12.5, 15, 11.5, 9.2], snowLine: 22, label: 'Cold and windy: fog, snow on the peaks' },
  forgotten: { tropical: false, humid: 0.7, temp: [0, 4, -1, -5], daylight: [12.4, 14.5, 11.6, 9.5], floods: true, floodMax: 0.4, label: 'Changeable: dense fog and sudden rain' },
  snow: { tropical: false, humid: 0.4, temp: [2, 6, -1, -6], daylight: [13, 17, 11, 7], snowCover: true, label: 'Freezing: snowfall and snowstorms' },
  danger: { tropical: true, humid: 0.3, temp: [0, 3, 0, -3], daylight: [12.2, 13, 11.8, 11.2], label: 'Volcanic: ashfall, heat and violent storms' },
};
/* the four seasons (named CLIMATE_SEASONS: SEASONS is the Part 14 store seasons) */
const CLIMATE_SEASONS = [
  { id: 'spring', name: 'Spring', icon: '🌱', tint: [0.55, 1.0, 0.3, 0.2], growth: 1.2, water: 1, animals: 1.2, desc: 'New growth: crops grow faster, flowers bloom, more young animals' },
  { id: 'summer', name: 'Summer', icon: '☀', tint: [0.85, 0.95, 0.35, 0.18], growth: 1.05, water: 1.3, animals: 1, desc: 'Strong sun and heat: soil and water dry faster, long days' },
  { id: 'autumn', name: 'Autumn', icon: '🍂', tint: [1.0, 0.5, 0.12, 0.62], growth: 0.9, water: 1, animals: 1.1, desc: 'Leaves turn and fall, wind and fog are common, harvest season' },
  { id: 'winter', name: 'Winter', icon: '❄', tint: [0.62, 0.66, 0.55, 0.45], growth: 0.65, water: 0.9, animals: 0.7, desc: 'Cold and short days: slow crops, fewer animals, snow where it is cold' },
];
/* how each season shifts the chance of each weather type */
const SEASON_WEATHER = {
  spring: { drizzle: 1.3, rain: 1.2, mist: 1.2, windy: 1.2, heatwave: 0.3, snow: 0.6, snowstorm: 0.6 },
  summer: { sunny: 1.5, heatwave: 1.8, storm: 1.3, drizzle: 0.8, snow: 0.2, snowstorm: 0.3, fog: 0.6 },
  autumn: { cloudy: 1.3, windy: 1.4, gale: 1.3, fog: 1.4, rain: 1.2, heatwave: 0.3 },
  winter: { snow: 1.6, snowstorm: 1.6, fog: 1.2, heatwave: 0, sunny: 0.7, storm: 0.7 },
};
/* which weather can follow which (a slow, logical chain — e.g. rain only after clouds) */
const WEATHER_NEXT = {
  clear: { clear: 1, sunny: 1.2, cloudy: 1.2, mist: 0.6, windy: 0.8, fog: 0.4, heatwave: 0.7, ashfall: 0.6 },
  sunny: { sunny: 1, clear: 1.2, heatwave: 1, cloudy: 0.6, windy: 0.6 },
  cloudy: { cloudy: 0.8, clear: 1, drizzle: 1.3, windy: 0.8, fog: 0.6, mist: 0.5, snow: 1.2, rain: 0.4, ashfall: 0.8 },
  drizzle: { drizzle: 0.6, cloudy: 1, rain: 1.2, mist: 0.5, snow: 0.5 },
  rain: { rain: 0.5, drizzle: 1, storm: 0.9, cloudy: 0.6, fog: 0.3 },
  storm: { rain: 1.2, gale: 0.5, drizzle: 0.3 },
  fog: { fog: 0.5, mist: 1, cloudy: 1, clear: 0.6, drizzle: 0.4 },
  mist: { mist: 0.4, clear: 1, cloudy: 0.8, fog: 0.6, sunny: 0.5 },
  windy: { windy: 0.5, clear: 1, cloudy: 1, gale: 0.8, sandstorm: 1.3 },
  gale: { windy: 1.2, storm: 0.5, sandstorm: 0.6, snowstorm: 0.6, cloudy: 0.6 },
  snow: { snow: 0.6, cloudy: 1, snowstorm: 0.9, clear: 0.4, fog: 0.3 },
  snowstorm: { snow: 1.4, gale: 0.4 },
  heatwave: { heatwave: 0.5, sunny: 1.2, clear: 0.8, windy: 0.4 },
  ashfall: { ashfall: 0.4, cloudy: 1, clear: 0.6, storm: 0.3, heatwave: 0.5 },
  sandstorm: { windy: 1.4, clear: 0.6, gale: 0.4 },
};
/* how long each weather lasts (game hours) */
const WEATHER_HOURS = { clear: [3, 6], sunny: [3, 6], cloudy: [1.5, 3], drizzle: [1, 2.5], rain: [1, 2], storm: [0.8, 1.6], fog: [1, 2.5], mist: [0.8, 2], windy: [1, 3], gale: [0.8, 1.5], snow: [1.5, 3], snowstorm: [1, 2], heatwave: [3, 6], ashfall: [1.5, 3], sandstorm: [0.6, 1.2] };
const WIND_LEVELS = [[0.15, 'Calm'], [0.4, 'Light breeze'], [0.7, 'Moderate wind'], [1.05, 'Strong wind'], [99, 'Storm wind']];
const PRECIP = { drizzle: 1, rain: 1, storm: 1, snow: 1, snowstorm: 1 };

const Climate = {
  /* deterministic random numbers (state is a 32-bit integer kept in the save) */
  rand(st) { let t = (st.rs = (st.rs + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; },
  /* calendar: day 1 is the first day of spring; each season lasts `len` days */
  season(day, len) {
    len = Math.max(1, len || 25);
    const d = Math.max(0, Math.floor(day) - 1), idx = Math.floor(d / len) % 4, into = d % len;
    return { idx, id: CLIMATE_SEASONS[idx].id, def: CLIMATE_SEASONS[idx], day: into + 1, len, left: len - into, year: Math.floor(d / (len * 4)) + 1 };
  },
  seasonIdxAt(hours, len) { return Climate.season(Math.floor(hours / 24), len).idx; },
  /* seasonal temperature shift for an island */
  seasonTemp(island, idx) { const I = ISLAND_CLIMATE[island]; return I ? I.temp[idx] : 0; },
  daylight(island, idx) { const I = ISLAND_CLIMATE[island]; return I ? I.daylight[idx] : 12; },
  /* rough daylight factor for an hour (used only for planning; the game uses the real sun) */
  dayFactor(hour, daylight) { const sr = 12 - daylight / 2, ss = 12 + daylight / 2; if (hour < sr - 1 || hour > ss + 1) return 0; if (hour < sr + 1) return (hour - (sr - 1)) / 2; if (hour > ss - 1) return (ss + 1 - hour) / 2; return 1; },
  /* air temperature of an island at an hour: day/night base + season + weather */
  air(island, idx, day, weatherTemp) { const C = CLIMATE[island] || CLIMATE.desert; return C.night + (C.day - C.night) * day + Climate.seasonTemp(island, idx) + (weatherTemp || 0); },
  /* weights for the next weather type: transition × island × season × time of day × temperature */
  weights(island, cur, idx, hour, freq) {
    const C = CLIMATE[island] || CLIMATE.desert, I = ISLAND_CLIMATE[island] || {}, S = SEASON_WEATHER[CLIMATE_SEASONS[idx].id] || {};
    const next = WEATHER_NEXT[cur] || WEATHER_NEXT.clear, dl = Climate.daylight(island, idx);
    const air = Climate.air(island, idx, Climate.dayFactor(hour, dl), 0);
    const out = {};
    for (const k in next) {
      let w = next[k] * (C.weights[k] || 0);
      if (!w) continue;
      let sm = S[k] === undefined ? 1 : S[k];
      if (I.tropical) sm = Math.sqrt(sm); // tropical islands: seasons matter less
      w *= sm;
      if (k !== 'clear' && k !== 'sunny' && k !== cur) w *= freq === undefined ? 1 : freq; // Part 10 admin weather frequency
      if ((k === 'fog' || k === 'mist') && hour >= 4 && hour < 9) w *= 2.2; // morning fog
      else if ((k === 'fog' || k === 'mist') && (hour >= 21 || hour < 4)) w *= 1.4; // night fog
      else if ((k === 'fog' || k === 'mist') && hour >= 11 && hour < 16) w *= 0.45; // the sun burns fog off
      if (k === 'storm' && hour >= 13 && hour < 20) w *= 1.4; // afternoon thunderstorms
      if ((k === 'snow' || k === 'snowstorm') && air > 3) w = 0; // too warm to snow
      if ((k === 'drizzle' || k === 'rain' || k === 'storm') && air <= 0 && island !== 'danger') w = 0; // it would fall as snow
      if (k === 'heatwave' && air < 26) w = 0; // heatwaves need hot weather
      if (w > 0) out[k] = w;
    }
    if (!Object.keys(out).length) out[(C.weights.cloudy ? 'cloudy' : 'clear')] = 1;
    return out;
  },
  next(st, island, cur, idx, hour, freq) {
    const w = Climate.weights(island, cur, idx, hour, freq);
    const tot = Object.values(w).reduce((a, b) => a + b, 0);
    let r = Climate.rand(st) * tot;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return Object.keys(w)[0];
  },
  hours(st, type) { const h = WEATHER_HOURS[type] || [1.5, 3]; return Math.round((h[0] + Climate.rand(st) * (h[1] - h[0])) * 100) / 100; },
  /* plan the weather after `from` (game hours) until `until`: [{type, start, end}] */
  plan(st, island, cur, from, until, seasonLen, freq) {
    const out = [];
    let t = from, c = cur;
    while (t < until && out.length < 40) {
      const idx = Climate.seasonIdxAt(t, seasonLen);
      const n = Climate.next(st, island, c, idx, ((t % 24) + 24) % 24, freq);
      const h = Climate.hours(st, n);
      out.push({ type: n, start: Math.round(t * 100) / 100, end: Math.round((t + h) * 100) / 100 });
      t += h; c = n;
    }
    return out;
  },
  windLevel(w) { for (const [v, l] of WIND_LEVELS) if (w < v) return l; return 'Storm wind'; },
  isPrecip(type) { return !!PRECIP[type]; },
};

/* ---------------------------------------------------------
   Natural & seasonal events (a world event type 'disaster').
   Chosen by island and season; each has a warning period, a
   weather and/or temperature change, and ends on its own.
   None of them damages buildings, inventories or saves.
   --------------------------------------------------------- */
const DISASTERS = {
  flood: { name: 'Flash Flood', icon: '🌊', weather: 'rain', hours: 3, flood: 0.3, islands: { jungle: 1.5, forgotten: 1, desert: 0.4 }, seasons: [1.3, 0.8, 1.3, 0.7], warn: 'Heavy rain will flood low ground — move to higher ground or into a shelter', text: 'Flash flood: low ground is under water until it drains' },
  heatwave: { name: 'Heatwave', icon: '🔥', weather: 'heatwave', hours: 4, temp: 4, islands: { desert: 1.5, danger: 1.2, jungle: 0.6, forgotten: 0.4 }, seasons: [0.6, 2, 0.4, 0], warn: 'A heatwave is coming — stock up on water and stay in the shade at midday', text: 'Heatwave: extreme heat in the sun — drink and rest in the shade' },
  coldwave: { name: 'Cold Wave', icon: '🥶', weather: 'gale', hours: 4, temp: -8, islands: { mountain: 1.5, snow: 1.5, forgotten: 0.8 }, seasons: [0.3, 0, 1, 2], warn: 'A cold wave is coming — gather firewood and put on warm clothes', text: 'Cold wave: temperatures plunge — stay near a fire' },
  densefog: { name: 'Dense Fog', icon: '🌫', weather: 'fog', hours: 3, islands: { forgotten: 1.5, mountain: 1, jungle: 0.8, snow: 0.5 }, seasons: [1, 0.6, 1.5, 1.1], warn: 'Dense fog is rolling in — predators can get close unseen', text: 'Dense fog: visibility is very low' },
  blizzard: { name: 'Heavy Snowfall', icon: '🌨', weather: 'snowstorm', hours: 3, temp: -4, maxAir: 4, islands: { snow: 2, mountain: 1 }, seasons: [0.4, 0, 0.8, 2], warn: 'Heavy snowfall is coming — get to a fire before it hits', text: 'Heavy snowfall: freezing wind and deep snow' },
  bloom: { name: 'Spring Bloom', icon: '🌸', seasonal: true, hours: 4, islands: { desert: 1, jungle: 1, mountain: 1, forgotten: 1, snow: 0.4, danger: 0.3 }, seasons: [2.5, 0, 0, 0], text: 'Spring bloom: wild plants and berry bushes have regrown' },
  harvest: { name: 'Harvest Season', icon: '🌾', seasonal: true, weather: 'windy', hours: 6, growth: 1.5, islands: { desert: 1, jungle: 1, mountain: 1, forgotten: 1, snow: 0.4, danger: 0.6 }, seasons: [0, 0, 2.5, 0], text: 'Harvest season: crops grow 50 % faster while it lasts' },
};
EVENT_TYPES.disaster = { name: 'Natural Event', icon: '🌍', weight: 2, cooldown: 30, hours: 3 };
/* which natural event happens (deterministic from the event seed, so every player in a shared world gets the same) */
Climate.disaster = (island, idx, seed) => {
  const st = { rs: seed | 0 }, w = {};
  for (const k in DISASTERS) {
    const D = DISASTERS[k];
    let v = (D.islands[island] || 0) * D.seasons[idx];
    if (D.maxAir !== undefined && Climate.air(island, idx, 0.5, 0) > D.maxAir) v = 0;
    if (v > 0) w[k] = v;
  }
  const tot = Object.values(w).reduce((a, b) => a + b, 0);
  if (!tot) return null;
  let r = Climate.rand(st) * tot;
  for (const k in w) { r -= w[k]; if (r <= 0) return k; }
  return Object.keys(w)[0];
};

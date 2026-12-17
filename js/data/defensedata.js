/* =========================================================
   Part 17: base defense data, shared by the game and the server.
   - defensive building pieces (stone wall, spiked palisade,
     fortified gate, watchtower, alarm bell, guard post); the
     existing walls, doors, gates and fences count as defenses too
   - per-level effects of security pieces (levels use the existing
     building upgrade system)
   - storage protection (lock kits): a share of every stack can
     never be taken in a raid
   - guards, AI raiders, AI-raid and player-raid rules
   - loot rules: which items can be taken and how much (exact
     quantities, never duplicated)
   Pure data and functions only: the server runs this file in a sandbox.
   ========================================================= */
BUILD_CATEGORIES.push({ id: 'defense', name: 'Defense', icon: '🛡' });
BUILD_PIECES.push(
  { id: 'wall_stone', name: 'Stone Wall', cat: 'defense', snap: 'edge', cost: { stone: 10, stone_bricks: 2 }, time: 5, model: 'wallStone', hp: 320, size: 1, upgradable: true, unlock: 'workbench', defense: 'wall', desc: 'Heavy stone wall: twice the durability of wood. Upgrades to Reinforced and Advanced.' },
  { id: 'palisade', name: 'Spiked Palisade', cat: 'defense', snap: 'edge', freeEdge: true, cost: { wood: 6, rope: 2 }, time: 3, model: 'palisade', hp: 200, size: 0.75, upgradable: true, unlock: 'gatherer', defense: 'fence', wallH: 2.4, thin: true, desc: 'Defensive fence of sharpened stakes. Snaps to edges or to the end of another fence.' },
  { id: 'gate_f', name: 'Fortified Gate', cat: 'defense', snap: 'edge', freeEdge: true, parts: 'gate', cost: { planks: 8, nails: 6, metal_plate: 1 }, time: 4, model: 'gateFort', hp: 260, size: 1, upgradable: true, unlock: 'workbench', defense: 'gate', opening: 1.0, wallH: 2.4, thin: true, leafH: 2.2, desc: 'Tall gate for palisades and walls. Opens with E; raiders have to break it.' },
  { id: 'watchtower', name: 'Watchtower', cat: 'defense', snap: 'free', cost: { wood: 16, planks: 10, rope: 4 }, time: 8, model: 'watchtower', hp: 260, size: 2, upgradable: true, unlock: 'workbench', defense: 'tower', desc: 'Spots raiders early (longer raid warning, wider detection). A guard posted here sees further.' },
  { id: 'alarm_bell', name: 'Alarm Bell', cat: 'defense', snap: 'free', cost: { scrap: 4, rope: 2, wood: 3 }, time: 3, model: 'alarmBell', hp: 90, size: 0.5, upgradable: true, unlock: 'workbench', defense: 'alarm', desc: 'Detects anyone hostile entering your base and rings the alarm. Range grows with each upgrade.' },
  { id: 'guard_post', name: 'Guard Post', cat: 'defense', snap: 'free', cost: { planks: 12, nails: 6, fiber: 6 }, time: 6, model: 'guardPost', hp: 220, size: 1.5, upgradable: true, unlock: 'workbench', defense: 'post', desc: 'Recruit guards here (2 / 4 / 6 by level). Injured guards recover at the post.' },
);
for (const p of BUILD_PIECES) if (p.snap === 'edge') EDGE_PIECES.add(p.id);
/* the existing pieces that also defend a base */
const DEFENSE_ROLE = { wall: 'wall', wall_r: 'wall', half_wall: 'wall', door_frame: 'wall', door: 'door', double_door: 'door', window_frame: 'wall', window_s: 'wall', window_l: 'wall', fence: 'fence', gate: 'gate' };
for (const p of BUILD_PIECES) if (!p.defense && DEFENSE_ROLE[p.id]) p.defense = DEFENSE_ROLE[p.id];
/* items */
Object.assign(ITEMS, {
  lock_kit: { name: 'Storage Lock', category: 'storage', type: 'upgrade', stack: 5, rarity: 'uncommon', model: 'upgradeKit', desc: 'Fit to a storage container: each lock level protects more of every stack from raiders (30% / 55% / 80%).', props: { lock: 1 } },
});
RECIPES.push({ id: 'lock_kit', out: 'lock_kit', qty: 1, cost: { nails: 4, metal_plate: 1, rope: 1 }, time: 4, cat: 'Upgrades', station: 'workbench', unlock: 'smith' });

EVENT_TYPES.raid = { name: 'Raider Attack', icon: '⚔', weight: 1.4, cooldown: 48, hours: 4.5 };
const DEFENSE = {
  towerRange: [30, 45, 60],           // detection range (m) by watchtower level
  towerWarn: [0.5, 1, 1.5],           // extra game hours of raid warning by watchtower level
  alarmRange: [20, 30, 40],           // entry detection range of the alarm bell (m)
  postGuards: [2, 4, 6],              // guards a guard post can house
  lockProtect: [0, 0.3, 0.55, 0.8],   // share of every stack raiders can never take, by lock level
  lockMax: 3,
  baseRadius: 26,                     // a base's area around its structures (m)
  guard: { hp: 120, dmg: 14, reach: 2.2, sight: 18, speed: 3.4, recover: 1, cost: { coins: 150 }, healFood: 25 },
  raiders: {
    scavenger: { name: 'Scavenger', icon: '🏴', hp: 70, dmg: 9, structDmg: 20, speed: 3.2, carry: 14, look: ['kai', 1, 'bandana', { shirt: 0x3a2f2a, trim: 0x8a1c1c, pants: 0x2a2a30 }] },
    brute: { name: 'Raider Brute', icon: '🪓', hp: 130, dmg: 15, structDmg: 40, speed: 2.8, carry: 8, look: ['rafi', 1, 'bandana', { shirt: 0x2b2b2b, trim: 0x6b1010, pants: 0x1f1f24 }] },
    lookout: { name: 'Raider Lookout', icon: '🔭', hp: 55, dmg: 7, structDmg: 12, speed: 3.6, carry: 18, look: ['zara', 1, 'bandana', { shirt: 0x40362c, trim: 0x8a1c1c, pants: 0x2e2a26 }] },
  },
  /* AI raids: who they target and how strong they are (scaled by the admin raid strength) */
  ai: {
    minDay: { easy: 15, normal: 8, hard: 5, custom: 8 },
    size: { easy: [2, 3], normal: [3, 4], hard: [4, 6], custom: [3, 4] },
    minStructures: 8,                 // only bases worth raiding: at least this many finished structures…
    minStored: 10,                    // …and at least this many lootable items in storage
    warnHours: 1,                     // base warning before raiders arrive (watchtowers add more)
    maxHours: 3,                      // raiders give up after this long
    retreatHp: 0.3,                   // the band retreats once it has lost this share of its strength
  },
  /* real-player raids (shared worlds) */
  pvp: { minLevel: 5, warnSecs: 60, activeSecs: 480, shieldMins: 120, attackerCooldownMins: 30, lootCapItems: 120, reach: 4, hitReach: 3.5, maxHitDmg: 40, rewardXp: 250, defendXp: 200, defendCoins: 120 },
  guardNames: ['Ade', 'Bina', 'Carlo', 'Dita', 'Emeka', 'Farah', 'Goran', 'Hana', 'Ilyas', 'Juno', 'Kofi', 'Lior', 'Mina', 'Nils', 'Oya', 'Pita', 'Quinn', 'Rumi', 'Sora', 'Tavi', 'Udo', 'Vera', 'Wren', 'Yara', 'Zeki'],
  guardLooks: [['kai', 0], ['zara', 0], ['rafi', 0], ['maya', 0], ['kai', 1], ['zara', 1], ['rafi', 1], ['maya', 1]],
  guardColors: [0x2f5d8a, 0x3c6e47, 0x6b4f2a, 0x5a3d7a, 0x2f6f6f, 0x7a3b3b],
};
/* items raiders can take: resources, food, materials and supplies — never tools, gear, clothing, keys, blueprints, quest or story items */
const LOOTABLE_TYPES = new Set(['resource', 'material', 'food', 'drink', 'medical', 'seed', 'crop', 'fertilizer', 'feed', 'ingredient', 'part', 'building', 'repair', 'container']);
const Defense = {
  lootable(id) { const I = ITEMS[id]; return !!I && LOOTABLE_TYPES.has(I.type); },
  protect(lock) { return DEFENSE.lockProtect[Math.max(0, Math.min(DEFENSE.lockMax, lock | 0))]; },
  /* how much of a storage can be taken in one raid: { item: qty }, plus what stays protected.
     slots: [{id, qty}] or the server's [id, qty(, dur)] arrays */
  budget(slots, lock) {
    const tot = {};
    for (const s of slots || []) { if (!s) continue; const id = Array.isArray(s) ? s[0] : s.id, q = Array.isArray(s) ? s[1] : s.qty; if (id && q > 0) tot[id] = (tot[id] || 0) + q; }
    const f = Defense.protect(lock), can = {}, kept = {};
    for (const id in tot) {
      if (!Defense.lootable(id)) { kept[id] = tot[id]; continue; }
      const c = Math.floor(tot[id] * (1 - f));
      if (c > 0) can[id] = c;
      if (tot[id] - c > 0) kept[id] = tot[id] - c;
    }
    return { can, kept };
  },
  guardCap(level) { return DEFENSE.postGuards[Math.max(0, Math.min(2, (level || 1) - 1))]; },
  towerRange(level) { return DEFENSE.towerRange[Math.max(0, Math.min(2, (level || 1) - 1))]; },
  alarmRange(level) { return DEFENSE.alarmRange[Math.max(0, Math.min(2, (level || 1) - 1))]; },
};

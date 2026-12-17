/* =========================================================
   Part 21: combat rules, shared by the client and the server.
   One table decides every move: how long the wind-up takes,
   the reach, the damage multiplier, the stamina cost and the
   cooldown. The server uses exactly the same numbers to check
   player-versus-player hits, so an honest client is never
   rejected and a modified one gains nothing.
   All combat is fictional and non-graphic (no blood or wounds).
   ========================================================= */
const COMBAT = {
  // weapon classes: base damage, reach (m), swing speed multiplier; tools keep their Part 6 damage
  weapons: {
    fists: { name: 'Fists', base: 6, reach: 1.9, speed: 1.0, cls: 'fists' },
    axe: { base: 24, reach: 2.3, speed: 0.9, cls: 'blade' },
    pickaxe: { base: 20, reach: 2.3, speed: 0.85, cls: 'blunt' },
    hammer: { base: 15, reach: 2.1, speed: 0.95, cls: 'blunt' },
    knife: { base: 18, reach: 2.0, speed: 1.15, cls: 'blade' },
    torch: { base: 10, reach: 2.1, speed: 1.0, cls: 'blunt' },
    light: { base: 6, reach: 2.0, speed: 1.0, cls: 'blunt' },
    club: { base: 16, reach: 2.3, speed: 1.0, cls: 'blunt' },
    staff: { base: 12, reach: 2.9, speed: 1.05, cls: 'staff' },
    other: { base: 10, reach: 2.1, speed: 1.0, cls: 'blunt' },
  },
  /* moves: wind = seconds before the hit lands (can be dodged / blocked), rec = recovery after it,
     cd = minimum time between two attacks that start with this move, mul = damage multiplier,
     sta = stamina, stagger = heavy hits stagger the target */
  moves: {
    light1: { wind: 0.16, rec: 0.3, cd: 0.5, mul: 1.0, sta: 6 },
    light2: { wind: 0.15, rec: 0.3, cd: 0.5, mul: 1.1, sta: 6 },
    light3: { wind: 0.2, rec: 0.38, cd: 0.62, mul: 1.35, sta: 8 },
    heavy: { wind: 0.42, rec: 0.45, cd: 1.1, mul: 2.0, sta: 18, stagger: true },
  },
  comboWindow: 0.75,        // seconds after a light hit in which the next light continues the combo
  heavyHold: 0.42,          // hold attack this long for a heavy attack (PC); touch has its own button
  arc: 0.42,                // cos of the half-angle of the hit cone in front of you (~65°)
  block: { reduce: 0.7, shieldReduce: 0.85, staPerDmg: 0.8, arc: 0.2, moveMul: 0.55 },
  dodge: { sta: 18, iframes: 0.34, time: 0.36, dist: 3.2, cd: 0.7 },
  stagger: { time: 0.65, poiseHits: 3, poiseWindow: 2.5 },
  regenDelay: 0.6,          // stamina waits this long after a combat action before it refills
  inCombatSecs: 6,          // stance stays up this long after the last combat action
  // AI: telegraphed attacks (wind-up you can see), chance to block by difficulty
  ai: { windup: { predator: 0.42, enemy: 0.55, raider: 0.45, territory: 0.45 }, block: { easy: 0.1, normal: 0.2, hard: 0.3 }, stagger: 0.75, budget: 6 },
  // sparring matches (duels, team and clan bouts): server-tracked match health, no real harm
  spar: { hp: 100, secs: 180, countdown: 3, startDist: 40, reach: 1.6, lag: 0.25, regen: 24, staMax: 100, graceSecs: 25,
    xp: { win: 60, lose: 20, draw: 30 }, dailyRewarded: 6, pairDaily: 2, minSecs: 15, minHits: 3 },
};
/* weapon of an item id (null = fists) */
function combatWeapon(itemId) {
  const it = itemId && ITEMS[itemId];
  if (!it || it.type !== 'tool') return { id: null, ...COMBAT.weapons.fists };
  const W = COMBAT.weapons[it.toolType] || COMBAT.weapons.other;
  return { id: itemId, name: it.name, ...W, base: W.base * (it.tier === 2 ? 1.35 : 1), toolType: it.toolType };
}
/* damage of a move (before the target's block / armour) */
function combatDamage(move, itemId, attackStat = 0) {
  const M = COMBAT.moves[move] || COMBAT.moves.light1, W = combatWeapon(itemId);
  return Math.round((W.base * M.mul + Math.max(0, Math.min(10, attackStat))) * 10) / 10;
}
function combatMoveTime(move, itemId) { const M = COMBAT.moves[move] || COMBAT.moves.light1; return M.cd / combatWeapon(itemId).speed; }
/* is a target in front of an attacker (positions [x,y,z], yaw radians) */
function combatInArc(aPos, aYaw, tPos, reach, arc = COMBAT.arc) {
  const dx = tPos[0] - aPos[0], dz = tPos[2] - aPos[2], d = Math.hypot(dx, dz);
  if (d > reach) return false;
  if (d < 0.5) return true;
  return (dx * Math.sin(aYaw) + dz * Math.cos(aYaw)) / d >= arc;
}
const COMBAT_ANIMS = ['guard', 'stanceWalk', 'jab', 'cross', 'hook', 'heavyPunch', 'slash', 'slash2', 'overhead', 'thrust', 'block', 'dodgeL', 'dodgeR', 'dodgeB', 'hit', 'stagger', 'recoverC', 'victory', 'defeat'];
if (typeof SYNC_ANIMS !== 'undefined') for (const a of COMBAT_ANIMS) if (!SYNC_ANIMS.includes(a)) SYNC_ANIMS.push(a);

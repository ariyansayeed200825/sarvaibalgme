/* =========================================================
   Part 20: appearance options, facial expressions, synced
   animation names and character status looks.
   Loaded by the client and by the server (validation).
   Appearance choices are visual only — they never change
   stats. Store / reward cosmetics (Part 14) stay separate:
   the free options below are the survivor's own natural
   looks (their original hair, a few natural hair colours,
   eye colour, brows and stubble).
   ========================================================= */
const APPEARANCE = {
  // free hairstyles: the four survivors' original styles + 'orig' (= the character's own)
  hair: ['orig', 'short', 'ponytail', 'bob', 'locs'],
  // natural hair colours (store dyes such as ginger / silver stay cosmetics)
  hairCol: [
    { id: 'orig', name: 'Original', col: null },
    { id: 'black', name: 'Black', col: 0x15100c },
    { id: 'darkbrown', name: 'Dark brown', col: 0x3b2112 },
    { id: 'chestnut', name: 'Chestnut', col: 0x5a3420 },
    { id: 'ash', name: 'Ash brown', col: 0x6a5a48 },
    { id: 'grey', name: 'Grey', col: 0x7a7670 },
  ],
  eyes: [
    { id: 'dark', name: 'Dark brown', col: 0x1a120c },
    { id: 'brown', name: 'Brown', col: 0x5a3418 },
    { id: 'hazel', name: 'Hazel', col: 0x6a6a2a },
    { id: 'green', name: 'Green', col: 0x2f6a3a },
    { id: 'blue', name: 'Blue', col: 0x2a5a9a },
    { id: 'grey', name: 'Grey', col: 0x6a7480 },
  ],
  brows: [
    { id: 'natural', name: 'Natural' },
    { id: 'thick', name: 'Thick' },
    { id: 'thin', name: 'Thin' },
    { id: 'arched', name: 'Arched' },
  ],
  facial: [
    { id: 'none', name: 'Clean' },
    { id: 'stubble', name: 'Stubble' },
  ],
};
/* compact code sent with the player state: "hair.hairCol.eyes.brows.facial.hideGear" as indices, e.g. "0.0.0.0.0.0" */
function appearanceEncode(a) {
  a = a || {};
  const ix = (list, v) => Math.max(0, list.findIndex((x) => (x.id || x) === v));
  return [ix(APPEARANCE.hair, a.hair || 'orig'), ix(APPEARANCE.hairCol, a.hairCol || 'orig'), ix(APPEARANCE.eyes, a.eyes || 'dark'), ix(APPEARANCE.brows, a.brows || 'natural'), ix(APPEARANCE.facial, a.facial || 'none'), a.hideGear ? 1 : 0].join('.');
}
/* returns a clean appearance object, or null for anything malformed (server and client use the same check) */
function appearanceDecode(code) {
  if (typeof code !== 'string' || code.length > 20 || !/^\d{1,2}(\.\d{1,2}){4}(\.[01])?$/.test(code)) return null;
  const n = code.split('.').map(Number), A = APPEARANCE;
  if (n[0] >= A.hair.length || n[1] >= A.hairCol.length || n[2] >= A.eyes.length || n[3] >= A.brows.length || n[4] >= A.facial.length) return null;
  return { hair: A.hair[n[0]], hairCol: A.hairCol[n[1]].id, eyes: A.eyes[n[2]].id, brows: A.brows[n[3]].id, facial: A.facial[n[4]].id, hideGear: n[5] === 1 };
}
/* the model-ready form: resolved colours, 'orig' removed */
function appearanceLook(a) {
  if (!a) return {};
  const A = APPEARANCE, out = {};
  if (a.hair && a.hair !== 'orig' && A.hair.includes(a.hair)) out.hair = a.hair;
  const hc = A.hairCol.find((x) => x.id === a.hairCol); if (hc && hc.col != null) out.hairCol = hc.col;
  const e = A.eyes.find((x) => x.id === a.eyes); if (e && e.id !== 'dark') out.eyes = e.col;
  if (a.brows && a.brows !== 'natural' && A.brows.some((x) => x.id === a.brows)) out.brows = a.brows;
  if (a.facial === 'stubble') out.facial = 'stubble';
  return out;
}
const EXPRESSIONS = ['neutral', 'happy', 'sad', 'surprised', 'tired', 'confused', 'talking'];
const EXPR_CODE = { neutral: 'n', happy: 'h', sad: 's', surprised: 'u', tired: 't', confused: 'c', talking: 'k' };
/* animations other players may see (anything else is shown as idle) */
const SYNC_ANIMS = ['idle', 'walk', 'run', 'sprint', 'jump', 'gather', 'build', 'crouch', 'crouchWalk', 'wave',
  'chop', 'mine', 'pick', 'hoe', 'plant', 'water', 'craft', 'drink', 'scoop', 'eatStand', 'door', 'use', 'sit', 'sleep',
  'climb', 'wade', 'tiredWalk', 'recover', 'tiredIdle', 'hot', 'swim', 'dive', 'tread']; // Parts 25/26: swimming
/* status flags shown on the body (non-graphic): t = tired, c = cold, l = heavy load */
const STATUS_FLAGS = 'tcl';
/* Part 20: terrain effects of footwear (speed multipliers without / with the right shoes) */
const TERRAIN_FX = {
  water: { slow: 0.85, stat: 'wade', label: 'Wading', tip: 'Wading through water slows you down. Rain boots keep your pace.' },
  mud: { slow: 0.9, stat: 'wade', label: 'Muddy ground', tip: 'Wet, muddy ground after rain slows you down. Rain boots keep your pace.' },
  snow: { slow: 0.9, stat: 'grip', label: 'Deep snow', tip: 'Snow on the ground slows you down. Snow boots keep your pace.' },
  climb: { slow: 0.9, stat: 'climb', label: 'Steep climb', tip: 'Climbing slopes and stairs is slower. Hiking boots keep your pace.' },
};
/* distance bands for character detail (metres from the camera) */
const CHAR_LOD = { face: 16, mid: 45 };

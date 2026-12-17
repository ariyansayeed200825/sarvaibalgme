/* =========================================================
   Part 6 data: wildlife, predators, enemies, habitats and
   rare animals. Island weights control where each species
   lives (0 / missing = not on that island).
   type: prey | predator | enemy
   active: day | night | any  (when it is awake)
   ========================================================= */
const SPECIES = {
  /* ---------------- wildlife ---------------- */
  deer: { name: 'Deer', type: 'prey', icon: '🦌', hp: 40, speed: [1.3, 7.5], detect: 24, herd: [2, 4], biomes: ['grass', 'forest'], active: 'day', diet: 'Grazes on grass', drinks: true, sound: 'deer',
    loot: { raw_meat: 2, animal_hide: 1 }, islands: { desert: 0.8, jungle: 1, mountain: 1, forgotten: 1 },
    model: { kind: 'quad', len: 1.25, h: 0.85, w: 0.42, col: 0x9a6a3c, belly: 0xdcc6a2, head: 0.3, neck: 0.5, antlers: true, tail: 0.12 }, info: 'Shy grazers that live in herds. They bolt at the first sign of danger.' },
  rabbit: { name: 'Rabbit', type: 'prey', icon: '🐇', hp: 8, speed: [1.2, 6.5], detect: 12, herd: [1, 3], biomes: ['grass', 'beach'], active: 'any', diet: 'Nibbles plants', sound: 'squeak',
    loot: { raw_meat: 1 }, islands: { desert: 1, jungle: 0.6, mountain: 1, snow: 1, forgotten: 0.6 },
    model: { kind: 'quad', len: 0.42, h: 0.18, w: 0.24, col: 0xa8906c, belly: 0xe8dcc8, head: 0.16, neck: 0.1, ears: true, tail: 0.06 }, snowCol: 0xf2f4f6, info: 'Quick and skittish. Common everywhere except the volcano.' },
  boar: { name: 'Wild Boar', type: 'prey', defensive: true, dmg: 9, icon: '🐗', hp: 60, speed: [1.1, 6.8], detect: 16, herd: [1, 3], biomes: ['forest', 'grass'], active: 'any', diet: 'Roots in the undergrowth', drinks: true, sound: 'grunt',
    loot: { raw_meat: 3, animal_hide: 1 }, islands: { jungle: 1.2, mountain: 0.8, forgotten: 0.8 },
    model: { kind: 'quad', len: 1.0, h: 0.42, w: 0.5, col: 0x4a3a30, belly: 0x5a4a3e, head: 0.34, neck: 0.05, tusks: true, tail: 0.1 }, info: 'Usually peaceful, but charges if you get too close or attack it.' },
  fox: { name: 'Fox', type: 'prey', curious: true, icon: '🦊', hp: 20, speed: [1.4, 7], detect: 18, herd: [1, 1], biomes: ['grass', 'forest', 'hills'], active: 'night', diet: 'Hunts small prey', sound: 'yip',
    loot: { animal_hide: 1 }, islands: { desert: 0.7, mountain: 1, snow: 0.8, forgotten: 0.7 },
    model: { kind: 'quad', len: 0.7, h: 0.32, w: 0.26, col: 0xc8642a, belly: 0xf0e6d8, head: 0.2, neck: 0.12, ears: true, tail: 0.35, bushy: true }, snowCol: 0xe8ecf0, info: 'Curious night hunters. They sometimes follow you at a distance.' },
  bird: { name: 'Seabird', type: 'prey', flies: true, icon: '🐦', hp: 5, speed: [0.8, 9], detect: 10, herd: [3, 6], biomes: ['beach', 'grass'], active: 'day', diet: 'Picks at the shoreline', sound: 'chirp',
    loot: {}, islands: { desert: 1.2, jungle: 1.2, mountain: 0.8, forgotten: 1, snow: 0.6, danger: 0.4 },
    model: { kind: 'bird', len: 0.32, col: 0xf0f0ea, wing: 0x8a929a }, info: 'Flocks of birds rest on beaches and take off when startled.' },
  turtle: { name: 'Sea Turtle', type: 'prey', hides: true, icon: '🐢', hp: 50, speed: [0.35, 0.6], detect: 6, herd: [1, 2], biomes: ['beach'], active: 'any', diet: 'Eats seagrass', sound: 'hiss',
    loot: {}, islands: { desert: 1, jungle: 1 }, protected: true,
    model: { kind: 'turtle', len: 0.9, col: 0x6a7a3a, belly: 0xb0a070 }, info: 'Slow nesting turtles. They hide in their shells instead of fleeing. (Protected — cannot be hunted.)' },
  fish: { name: 'Fish', type: 'prey', swims: true, icon: '🐟', hp: 6, speed: [1.2, 5], detect: 8, herd: [3, 5], biomes: ['water'], active: 'any', diet: 'Feeds in the shallows', sound: null,
    loot: { raw_fish: 1 }, islands: { desert: 1, jungle: 1, mountain: 0.6, forgotten: 1, snow: 0.8 },
    model: { kind: 'fish', len: 0.45, col: 0x4a90b0, belly: 0xd8e8f0 }, info: 'Schools of fish in the shallows. They scatter when you wade in.' },
  monkey: { name: 'Monkey', type: 'prey', curious: true, icon: '🐒', hp: 18, speed: [1.2, 6], detect: 16, herd: [2, 4], biomes: ['forest'], active: 'day', diet: 'Eats fruit', sound: 'chatter',
    loot: {}, islands: { jungle: 1.4 },
    model: { kind: 'quad', len: 0.5, h: 0.32, w: 0.28, col: 0x6a4a2e, belly: 0xc8a07a, head: 0.2, neck: 0.18, ears: true, tail: 0.55 }, info: 'Playful and curious. They come closer to see what you are doing.' },
  goat: { name: 'Mountain Goat', type: 'prey', icon: '🐐', hp: 35, speed: [1.2, 6.5], detect: 20, herd: [2, 3], biomes: ['hills'], active: 'day', diet: 'Grazes on cliffs', drinks: true, sound: 'bleat',
    loot: { raw_meat: 2, animal_hide: 1 }, islands: { mountain: 1.5, snow: 0.4 },
    model: { kind: 'quad', len: 0.95, h: 0.6, w: 0.4, col: 0xe8e2d4, belly: 0xc8c0b0, head: 0.26, neck: 0.3, horns: true, tail: 0.08 }, info: 'Sure-footed climbers that prefer steep slopes.' },
  penguin: { name: 'Penguin', type: 'prey', icon: '🐧', hp: 12, speed: [0.5, 2.2], detect: 10, herd: [3, 5], biomes: ['beach'], active: 'any', diet: 'Fishes in icy water', sound: 'squawk',
    loot: {}, islands: { snow: 1.6 }, protected: true,
    model: { kind: 'penguin', len: 0.6, col: 0x22262c, belly: 0xf2f2f0 }, info: 'Waddling colonies on the icy shore. (Protected — cannot be hunted.)' },
  owl: { name: 'Ghost Owl', type: 'prey', flies: true, icon: '🦉', hp: 8, speed: [0.6, 8], detect: 14, herd: [1, 1], biomes: ['ruins', 'forest'], active: 'night', diet: 'Hunts mice in the ruins', sound: 'hoot',
    loot: {}, islands: { forgotten: 1.4, jungle: 0.3 },
    model: { kind: 'bird', len: 0.4, col: 0xd8d0c0, wing: 0xa89a80, owl: true }, info: 'Pale owls that haunt the ruins at night.' },
  lizard: { name: 'Lava Lizard', type: 'prey', icon: '🦎', hp: 15, speed: [0.9, 6], detect: 12, herd: [1, 3], biomes: ['hills', 'grass', 'beach'], active: 'day', diet: 'Eats insects on hot rocks', sound: 'hiss',
    loot: { animal_hide: 1 }, islands: { danger: 1.6, desert: 0.5 },
    model: { kind: 'quad', len: 0.6, h: 0.1, w: 0.22, col: 0x3a3a34, belly: 0xc85a20, head: 0.14, neck: 0.04, tail: 0.5, low: true }, info: 'Basks on hot volcanic rock. Harmless.' },
  /* ---------------- rare animals (only during Rare Animal Sighting events) ---------------- */
  white_stag: { base: 'deer', rare: true, name: 'White Stag', icon: '✨', tint: 0xf4f2ea, islands: {}, info: 'A legendary pale stag, seen only a few times in a lifetime.' },
  golden_monkey: { base: 'monkey', rare: true, name: 'Golden Monkey', icon: '✨', tint: 0xe8b830, islands: {}, info: 'A golden-furred monkey that lives deep in the jungle canopy.' },
  great_ram: { base: 'goat', rare: true, name: 'Great Ram', icon: '✨', tint: 0x6a5a48, islands: {}, info: 'An enormous ram with spiralled horns.' },
  spirit_owl: { base: 'owl', rare: true, name: 'Spirit Owl', icon: '✨', tint: 0x9ad8e8, islands: {}, info: 'A glowing owl said to guard the forgotten ruins.' },
  crystal_fox: { base: 'fox', rare: true, name: 'Crystal Fox', icon: '✨', tint: 0xbfe6f5, islands: {}, info: 'A fox with frost-blue fur that shimmers in the snow.' },
  ember_lizard: { base: 'lizard', rare: true, name: 'Ember Lizard', icon: '✨', tint: 0xff7a30, islands: {}, info: 'A lizard that glows like a coal.' },
  /* ---------------- predators ---------------- */
  coyote: { name: 'Coyote', type: 'predator', icon: '🐺', hp: 35, dmg: 6, speed: [1.5, 7.2], detect: 26, warn: 18, attack: 1.7, cooldown: 1.7, territory: 38, pack: [1, 2], biomes: ['grass', 'hills'], active: 'night', sound: 'howl',
    loot: { raw_meat: 1, animal_hide: 1 }, islands: { desert: 1 }, fearsFire: true,
    model: { kind: 'quad', len: 0.9, h: 0.45, w: 0.32, col: 0xa88a62, belly: 0xd8c8a8, head: 0.24, neck: 0.18, ears: true, tail: 0.3, bushy: true }, info: 'Night scavengers of the desert. Warns with a howl before attacking.' },
  wolf: { name: 'Grey Wolf', type: 'predator', icon: '🐺', hp: 60, dmg: 10, speed: [1.6, 8], detect: 30, warn: 20, attack: 1.8, cooldown: 1.6, territory: 42, pack: [2, 3], biomes: ['hills', 'forest', 'grass'], active: 'night', sound: 'howl',
    loot: { raw_meat: 2, animal_hide: 2 }, islands: { mountain: 1.2, snow: 1.2, forgotten: 0.5 }, fearsFire: true,
    model: { kind: 'quad', len: 1.05, h: 0.55, w: 0.38, col: 0x6a6a6e, belly: 0xb8b8bc, head: 0.28, neck: 0.2, ears: true, tail: 0.38, bushy: true }, snowCol: 0xd8dce0, info: 'Pack hunters of the cold islands. Most dangerous at night.' },
  jaguar: { name: 'Jaguar', type: 'predator', stealth: true, icon: '🐆', hp: 80, dmg: 14, speed: [1.4, 8.5], detect: 26, warn: 11, attack: 1.9, cooldown: 1.9, territory: 36, pack: [1, 1], biomes: ['forest'], active: 'night', sound: 'roar',
    loot: { raw_meat: 2, animal_hide: 2 }, islands: { jungle: 1 }, fearsFire: true,
    model: { kind: 'quad', len: 1.3, h: 0.5, w: 0.4, col: 0xd8a040, belly: 0xf0e0c0, head: 0.3, neck: 0.15, tail: 0.6, spots: true }, info: 'A stealthy jungle cat. Gives little warning — listen for the growl.' },
  shade_stalker: { name: 'Shade Stalker', type: 'predator', rarePredator: true, icon: '👁', hp: 120, dmg: 18, speed: [1.3, 7.8], detect: 30, warn: 16, attack: 2.0, cooldown: 2.2, territory: 34, pack: [1, 1], biomes: ['ruins', 'forest'], active: 'night', sound: 'roar',
    loot: { animal_hide: 3, ancient_relic: 1 }, islands: { forgotten: 0.6 }, fearsFire: true, glow: [0.25, 0.1, 0.35],
    model: { kind: 'quad', len: 1.5, h: 0.75, w: 0.45, col: 0x1e1a26, belly: 0x2e2838, head: 0.34, neck: 0.3, ears: true, tail: 0.7 }, info: 'A rare, shadowy beast of the Forgotten Island ruins. Only hunts at night.' },
  ash_hound: { name: 'Ash Hound', type: 'predator', icon: '🐕', hp: 70, dmg: 12, speed: [1.6, 8.2], detect: 28, warn: 18, attack: 1.8, cooldown: 1.5, territory: 40, pack: [2, 2], biomes: ['hills', 'grass', 'beach'], active: 'any', sound: 'growl',
    loot: { animal_hide: 2, sulfur: 1 }, islands: { danger: 1.3 }, fearsFire: false, glow: [0.35, 0.1, 0.02],
    model: { kind: 'quad', len: 1.1, h: 0.5, w: 0.4, col: 0x2a2624, belly: 0x8a3a1a, head: 0.3, neck: 0.18, ears: true, tail: 0.32 }, info: 'Volcanic hounds that roam in pairs, day and night. Fire does not scare them.' },
  /* ---------------- enemies (patrol a post, search and return) ---------------- */
  ruin_sentinel: { name: 'Ruin Sentinel', type: 'enemy', icon: '🗿', hp: 160, dmg: 16, speed: [1.1, 4.2], detect: 22, warn: 14, attack: 2.2, cooldown: 2.4, territory: 40, biomes: ['ruins'], active: 'any', sound: 'rumble',
    loot: { ancient_relic: 1, stone: 6 }, islands: { forgotten: 1, desert: 0.5 }, post: 'ruins', respawnHours: 30,
    model: { kind: 'biped', h: 2.3, col: 0x8d8576, eye: 0x3fd0b0 }, info: 'Stone guardians that patrol the old ruins. Slow, strong and relentless inside their territory.' },
  shore_crusher: { name: 'Shore Crusher', type: 'enemy', icon: '🦀', hp: 110, dmg: 12, speed: [0.9, 5], detect: 18, warn: 12, attack: 2.0, cooldown: 2.0, territory: 32, biomes: ['beach'], active: 'night', sound: 'click',
    loot: { crab_raw: 3, scrap: 2 }, islands: { desert: 1, jungle: 1, mountain: 0.6, forgotten: 1, danger: 0.6 }, post: 'beach', respawnHours: 24,
    model: { kind: 'crab', len: 1.6, col: 0xb04a2a }, info: 'Giant crabs that patrol beaches at night. They give up if you leave the sand.' },
  ash_golem: { name: 'Ash Golem', type: 'enemy', icon: '🌋', hp: 200, dmg: 20, speed: [1.0, 3.8], detect: 24, warn: 16, attack: 2.4, cooldown: 2.6, territory: 45, biomes: ['hills'], active: 'any', sound: 'rumble',
    loot: { sulfur: 4, iron_ore: 3 }, islands: { danger: 1 }, post: 'landmark', respawnHours: 36, glow: [0.5, 0.15, 0.02],
    model: { kind: 'biped', h: 2.6, col: 0x3a3430, eye: 0xff6a20 }, info: 'Living magma rock guarding the volcano. Very strong, but very slow.' },
  frost_wraith: { name: 'Frost Wraith', type: 'enemy', floats: true, icon: '👻', hp: 90, dmg: 14, speed: [1.2, 5.5], detect: 20, warn: 14, attack: 2.0, cooldown: 2.0, territory: 38, biomes: ['grass', 'hills'], active: 'night', sound: 'wail',
    loot: { ice_chunk: 3 }, islands: { snow: 1 }, post: 'landmark', respawnHours: 30, glow: [0.15, 0.3, 0.45], weatherBoost: 'snowstorm',
    model: { kind: 'biped', h: 2.0, col: 0xbfd8e8, eye: 0x8ad8ff, ghost: true }, info: 'A cold spirit that drifts near the polar beacon at night and in snowstorms.' },
};
/* resolve rare animals onto their base species */
for (const id in SPECIES) { const s = SPECIES[id]; if (s.base) { const b = SPECIES[s.base]; SPECIES[id] = { ...b, ...s, islands: {}, detect: Math.round(b.detect * 0.6), herd: [1, 1], model: { ...b.model, col: s.tint } }; } }

const RARE_BY_ISLAND = { desert: 'white_stag', jungle: 'golden_monkey', mountain: 'great_ram', forgotten: 'spirit_owl', snow: 'crystal_fox', danger: 'ember_lizard' };

/* discoverable habitats per island (become map locations of type 'habitat') */
const HABITATS = {
  desert: [{ sp: 'deer', name: 'Dune Grazing Grounds', biome: 'grass' }, { sp: 'turtle', name: 'Turtle Nesting Beach', biome: 'beach' }, { sp: 'coyote', name: 'Coyote Den', biome: 'hills', danger: true }],
  jungle: [{ sp: 'monkey', name: 'Monkey Canopy', biome: 'forest' }, { sp: 'boar', name: 'Boar Wallow', biome: 'forest' }, { sp: 'jaguar', name: 'Jaguar Territory', biome: 'forest', danger: true }],
  mountain: [{ sp: 'goat', name: 'Goat Cliffs', biome: 'hills' }, { sp: 'deer', name: 'Alpine Meadow', biome: 'grass' }, { sp: 'wolf', name: 'Wolf Den', biome: 'hills', danger: true }],
  forgotten: [{ sp: 'owl', name: 'Owl Roost', biome: 'ruins' }, { sp: 'deer', name: 'Overgrown Clearing', biome: 'grass' }, { sp: 'shade_stalker', name: 'Stalker\'s Lair', biome: 'forest', danger: true }],
  snow: [{ sp: 'penguin', name: 'Penguin Colony', biome: 'beach' }, { sp: 'rabbit', name: 'Snow Hare Burrows', biome: 'grass' }, { sp: 'wolf', name: 'Frozen Wolf Den', biome: 'hills', danger: true }],
  danger: [{ sp: 'lizard', name: 'Basking Rocks', biome: 'hills' }, { sp: 'ash_hound', name: 'Hound Pack Grounds', biome: 'grass', danger: true }],
};

/* island difficulty for threats: predator damage/hp multiplier and population caps */
const THREAT_LEVEL = {
  desert: { mul: 0.8, prey: 16, predators: 1, enemies: 2, label: 'Heat, water scarcity, open terrain' },
  jungle: { mul: 0.95, prey: 22, predators: 2, enemies: 2, label: 'Rain, dense vegetation, abundant wildlife' },
  mountain: { mul: 1.05, prey: 16, predators: 2, enemies: 1, label: 'Steep terrain, cold, scarce resources' },
  forgotten: { mul: 1.1, prey: 16, predators: 2, enemies: 3, label: 'Ruins, rare discoveries, unusual wildlife' },
  snow: { mul: 1.15, prey: 14, predators: 3, enemies: 2, label: 'Freezing cold, snowstorms, low visibility' },
  danger: { mul: 1.35, prey: 12, predators: 3, enemies: 3, label: 'Ash, heat, aggressive creatures' },
};

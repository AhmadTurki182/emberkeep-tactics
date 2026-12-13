// Emberkeep Tactics — game-wide constants: board size, colours, class stats, map layouts.
// Nothing here is copied from any other game; every name, number and layout is original.
export const TILE = 64;
export const COLS = 12;
export const ROWS = 9;
export const BOARD_W = COLS * TILE; // 768
export const BOARD_H = ROWS * TILE; // 576
export const PANEL_W = 512;
export const VIEW_W = BOARD_W + PANEL_W; // 1280
export const VIEW_H = 720;

// Terrain kinds. Forest shelters (+15 defence), hill steadies aim (+10 hit, +1 range),
// water blocks movement and sight; an ember pit leaves its defender exposed (+5 hit
// against whoever stands in it). Plain is open ground.
export const TERRAIN = {
  plain: { name: 'Meadow', defence: 0, hitBonus: 0, rangeBonus: 0, blocksMove: false, blocksSight: false, base: '#5d7a43', alt: '#55703d' },
  forest: { name: 'Emberwood', defence: 15, hitBonus: 0, rangeBonus: 0, blocksMove: false, blocksSight: false, base: '#2f5d33', alt: '#2a522e' },
  hill: { name: 'Cinder Hill', defence: 0, hitBonus: 10, rangeBonus: 1, blocksMove: false, blocksSight: false, base: '#8a6b46', alt: '#7d6240' },
  water: { name: 'Ashen Water', defence: 0, hitBonus: 0, rangeBonus: 0, blocksMove: true, blocksSight: true, base: '#2e5f7a', alt: '#2a5670' },
  ember: { name: 'Ember Pit', defence: 0, hitBonus: 0, rangeBonus: 0, blocksMove: false, blocksSight: false, base: '#6e3a1e', alt: '#63351c' },
};

// Player classes. Each has a distinct silhouette letter, colour, role and one skill.
export const PLAYER_CLASSES = {
  vanguard: {
    name: 'Vanguard', hero: 'Bram', glyph: 'V', color: '#e8b23a', dark: '#8a6a1d',
    hp: 36, move: 4, range: 1, minDmg: 9, maxDmg: 13, hit: 90, speed: 6, defence: 5,
    skill: { id: 'bulwark', name: 'Bulwark Bash', desc: 'Heavy blow: +6 damage and the target loses its next move.', cost: 1 },
  },
  ranger: {
    name: 'Ranger', hero: 'Sella', glyph: 'R', color: '#7fd08a', dark: '#3d7a46',
    hp: 24, move: 5, range: 4, minDmg: 6, maxDmg: 9, hit: 88, speed: 9, defence: 0,
    skill: { id: 'pierce', name: 'Piercing Shot', desc: 'Ignores terrain defence and the target\u2019s armour.', cost: 1 },
  },
  arcanist: {
    name: 'Arcanist', hero: 'Ivo', glyph: 'A', color: '#b48ce8', dark: '#6a4a9e',
    hp: 20, move: 3, range: 3, minDmg: 8, maxDmg: 12, hit: 85, speed: 7, defence: 0,
    skill: { id: 'burst', name: 'Ember Burst', desc: 'Hits the target and every enemy beside it for 6 damage.', cost: 1 },
  },
  mendicant: {
    name: 'Mendicant', hero: 'Mira', glyph: 'M', color: '#8ad4e8', dark: '#3f7d92',
    hp: 22, move: 4, range: 3, minDmg: 4, maxDmg: 6, hit: 88, speed: 8, defence: 0,
    skill: { id: 'mend', name: 'Mend', desc: 'Heals an ally within 3 tiles for 12 HP.', cost: 1, heal: true },
  },
};

// Enemy kinds. The Ashen Horde: cinders given spite.
export const ENEMY_CLASSES = {
  imp: {
    name: 'Cinder Imp', glyph: 'i', color: '#e86a3a', dark: '#8a3a1d',
    hp: 14, move: 4, range: 1, minDmg: 5, maxDmg: 7, hit: 82, speed: 8, defence: 0,
  },
  hound: {
    name: 'Ash Hound', glyph: 'h', color: '#d84a5a', dark: '#7a2a33',
    hp: 18, move: 5, range: 1, minDmg: 6, maxDmg: 8, hit: 84, speed: 10, defence: 0,
  },
  cultist: {
    name: 'Ember Cultist', glyph: 'c', color: '#c98ae8', dark: '#6a3a8a',
    hp: 16, move: 3, range: 3, minDmg: 6, maxDmg: 9, hit: 82, speed: 5, defence: 0,
  },
  brute: {
    name: 'Crag Brute', glyph: 'B', color: '#9a8a7a', dark: '#5a4a3a',
    hp: 32, move: 3, range: 1, minDmg: 8, maxDmg: 11, hit: 80, speed: 4, defence: 5,
  },
  wisp: {
    name: 'Ashen Wisp', glyph: 'w', color: '#9ab8d8', dark: '#4a6a8a',
    hp: 12, move: 4, range: 2, minDmg: 5, maxDmg: 7, hit: 84, speed: 9, defence: 0,
  },
};

// Map layouts: '.' plain, 'F' forest, 'H' hill, '~' water, 'E' ember pit.
// Player start markers (P) and enemy markers (e) are replaced by plain ground at load.
export const MAPS = [
  {
    name: 'Map 1 — Ember Gate', par: 'Drive the horde from the gate.',
    layout: [
      '............',
      '.F....HH....',
      '............',
      '....~~......',
      'P...~~..e...',
      'P...~~..e...',
      'P...~~......',
      'P....HH..e..',
      '..F.........',
    ],
    enemies: [
      { kind: 'imp', x: 9, y: 4 },
      { kind: 'imp', x: 9, y: 5 },
      { kind: 'hound', x: 10, y: 7 },
      { kind: 'cultist', x: 8, y: 4 },
      { kind: 'wisp', x: 10, y: 5 },
    ],
  },
  {
    name: 'Map 2 — Cinderwood', par: 'The wood shelters them. Root them out.',
    layout: [
      '.F...F......',
      'FF..HH..F...',
      '....~~......',
      'P...~~..e...',
      'P.F.~~..e...',
      'P...~~.F.e..',
      'P.F..HH.....',
      '...F....e...',
      '.F....F..e..',
    ],
    enemies: [
      { kind: 'imp', x: 9, y: 3 },
      { kind: 'hound', x: 9, y: 4 },
      { kind: 'hound', x: 10, y: 5 },
      { kind: 'cultist', x: 9, y: 7 },
      { kind: 'cultist', x: 10, y: 8 },
      { kind: 'wisp', x: 8, y: 5 },
    ],
  },
  {
    name: 'Map 3 — Ashen Keep', par: 'The Brute holds the keep. End it.',
    layout: [
      '....HH......',
      '.F......F...',
      '....~~..E...',
      'P...~~..e...',
      'P...~~..e...',
      'P.F.~~..e...',
      'P...~~.E....',
      '...HH...e...',
      '.F......e...',
    ],
    enemies: [
      { kind: 'brute', x: 9, y: 3 },
      { kind: 'brute', x: 9, y: 4 },
      { kind: 'cultist', x: 9, y: 5 },
      { kind: 'cultist', x: 10, y: 7 },
      { kind: 'hound', x: 10, y: 8 },
      { kind: 'wisp', x: 8, y: 4 },
    ],
  },
];

export const PLAYER_STARTS = [
  { x: 0, y: 4 }, { x: 0, y: 5 }, { x: 0, y: 6 }, { x: 0, y: 7 },
];
export const PLAYER_ORDER = ['vanguard', 'ranger', 'arcanist', 'mendicant'];
export const HEAL_BETWEEN_MAPS = 10;
export const SKILL_USES_PER_MAP = 2;

// ── EMBER CORE · tuning ────────────────────────────────────────────────────
// Every number the game plays by. Balance lives here and nowhere else: the
// simulation only reads these values, it never hard-codes its own.
//
// The arena is a fixed 1280×480 stage. The Core sits dead centre; the
// Warden starts left of it and the hostiles walk in from the edges.

export const VIEW = { w: 1280, h: 480 };

export const CORE = { x: 640, y: 240, r: 26 };

// The Warden (player ship). `accel` is the thrust, `speed` the cap; the
// ship eases toward a stop when no key is held. `surgeCooldown` is the
// fire interval while the Surge power-up is live.
export const PLAYER = {
  r: 12,
  speed: 350,
  accel: 2600,
  fireCooldown: 0.16,
  surgeCooldown: 0.055,
  bulletSpeed: 640,
  bulletLife: 1.15,
  bulletR: 4,
  invulnTime: 1.2,
  stunTime: 0.5,
};

// Shields are the Core's lives. A hostile that reaches the Core burns one.
// Mend can top them back up, never past the cap.
export const SHIELDS_START = 3;
export const SHIELDS_MAX = 5;

// Combo: each kill (and each ember caught) adds one. Every COMBO_STEP
// steps the score multiplier up by one, capped at COMBO_MAX. Any Core
// hit resets the combo to zero.
export const COMBO_STEP = 8;
export const COMBO_MAX = 5;

// Kill chain: kills landed within CHAIN_WINDOW seconds of each other
// link into a chain. Each chained kill pays a growing bonus —
// CHAIN_BONUS points per link, capped at CHAIN_BONUS_MAX — and every
// CHAIN_MILESTONE links pay a flat milestone bonus on top. A Core hit
// or a gap longer than the window breaks the chain.
export const CHAIN_WINDOW = 1.5;
export const CHAIN_BONUS = 5;
export const CHAIN_BONUS_MAX = 75;
export const CHAIN_MILESTONE = 5;
export const CHAIN_MILESTONE_BONUS = 25;

// Ember shards: dropped by fallen hostiles, worth a few points each and
// worth one combo step. They drift down, get magnetised toward the
// Warden when close, and fade after `life` seconds.
export const SHARD = { r: 7, value: 5, life: 3.5, magnetR: 110, collectR: 24 };

// Power-ups float down slowly and stay on the field for `life` seconds.
export const POWERUP = { r: 13, life: 9, collectR: 26 };

// How long the Surge power-up's rapid fire lasts once caught.
export const SURGE_SECONDS = 8;

// ── Hostiles ───────────────────────────────────────────────────────────────
// One row per kind: radius, hit points, base speed, extra speed per wave,
// points, palette, and the shape the renderer draws.
//
//   cinder  — the bulk of every wave. Slow, shambling rock.
//   dart    — fast, weaves side to side, worth more.
//   bulwark — big hexagonal tank, three hits, drops power-ups.
//   flare   — a rare golden star, very fast and worth a hundred.
//   splitter — a cracked ember that breaks into two splinters when killed.
//   splinter — the fast, darting shard a splitter leaves behind; it never
//              spawns from a wave, only from a splitter breaking apart.
const ENEMY_ROWS = [
  // kind,      r,  hp, speed, perWave, score, colour,   dark,      shape
  ['cinder',   14,  1,   52,    3.5,     10,   '#ff7a3c', '#c33d12', 'rock'],
  ['dart',     10,  1,  128,    5,       25,   '#ff4d6d', '#a3132f', 'dart'],
  ['bulwark',  24,  3,   30,    1.5,     50,   '#b388ff', '#5e35b1', 'hex'],
  ['flare',    11,  1,  168,    6,      100,   '#ffd54a', '#b8860b', 'star'],
  ['splitter', 20,  2,   44,    2.5,     40,   '#ff8a65', '#bf360c', 'split'], // breaks into 2 splinters
  ['splinter',  9,  1,   165,    6,       15,   '#ffb74d', '#e65100', 'splinter'], // hatches only from a splitter
];

export const ENEMIES = {};
for (const [kind, r, hp, speed, perWave, score, color, dark, shape] of ENEMY_ROWS) {
  ENEMIES[kind] = { r, hp, speed, perWave, score, color, dark, shape };
}

// ── Waves ──────────────────────────────────────────────────────────────────
// Wave N fields 6 + 4N hostiles, spawned faster as the waves climb. Clearing
// a wave pays 50 × N points and the next wave starts after a short breather.
export function waveBudget(wave) {
  return 6 + wave * 4;
}

export function waveSpawnInterval(wave) {
  // 0.98s on wave 1, tightening by 0.07s a wave, never below 0.32s.
  return Math.max(0.32, 1.05 - wave * 0.07);
}

export function waveClearBonus(wave) {
  return 50 * wave;
}

// Which kinds may appear, and how often. Each tier unlocks a nastier kind
// and steals share from the plain cinders. Weights always sum to 1.
const MIX_TIERS = [
  { at: 2, dart: 0.22, cinder: 0.78 },
  { at: 3, bulwark: 0.12, splitter: 0.10, cinder: 0.56 },
  { at: 4, flare: 0.08, cinder: 0.48 },
  { at: 6, dart: 0.30, bulwark: 0.16, flare: 0.10, splitter: 0.12, cinder: 0.32 },
];
// Every tier above keeps the weights summing to 1: a tier that adds a kind
// steals the same share back from the plain cinders.

export function waveKindWeights(wave) {
  // Splinters never roll from a wave - they only hatch from splitters,
  // so their weight stays 0 here and the wave roll can never pick them.
  const weights = { cinder: 1, dart: 0, bulwark: 0, flare: 0, splitter: 0, splinter: 0 };
  for (const tier of MIX_TIERS) {
    if (wave < tier.at) continue;
    for (const [kind, share] of Object.entries(tier)) {
      if (kind !== 'at') weights[kind] = share;
    }
  }
  return weights;
}

// ── Power-ups ──────────────────────────────────────────────────────────────
export const POWERUP_TYPES = ['surge', 'nova', 'mend'];

export const POWERUP_STYLE = {
  surge: { label: 'SURGE', color: '#4dd0e1', text: 'RAPID FIRE!' },
  nova: { label: 'NOVA', color: '#ffd54a', text: 'NOVA BLAST!' },
  mend: { label: 'MEND', color: '#69f0ae', text: '+1 SHIELD' },
};

// ── Palette ────────────────────────────────────────────────────────────────
export const COLORS = {
  bgTop: '#0b1026',
  bgBottom: '#1a0b2e',
  core: '#ffb347',
  coreHot: '#fff3c4',
  player: '#4dd0e1',
  playerDark: '#00838f',
  bullet: '#ffe082',
  text: '#f5f1e6',
  dim: '#9aa3c0',
  danger: '#ff5252',
  panel: 'rgba(8, 10, 26, 0.82)',
};

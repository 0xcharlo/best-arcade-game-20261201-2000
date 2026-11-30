// EMBER CORE — tuning, palette and enemy definitions. One job: every number
// the game plays by lives here, so balance changes never touch the logic.
export const VIEW = { w: 1280, h: 480 };

export const CORE = { x: 640, y: 240, r: 26 };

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

export const SHIELDS_START = 3;
export const SHIELDS_MAX = 5;

// Combo: every 8 kills without a Core hit raises the multiplier, up to x5.
export const COMBO_STEP = 8;
export const COMBO_MAX = 5;

export const SHARD = { r: 7, value: 5, life: 3.5, magnetR: 110, collectR: 24 };
export const POWERUP = { r: 13, life: 9, collectR: 26 };

// kind: radius, hp, base speed, speed gained per wave, score, colour, shape.
export const ENEMIES = {
  cinder: { r: 14, hp: 1, speed: 52, perWave: 3.5, score: 10, color: '#ff7a3c', dark: '#c33d12', shape: 'rock' },
  dart: { r: 10, hp: 1, speed: 128, perWave: 5, score: 25, color: '#ff4d6d', dark: '#a3132f', shape: 'dart' },
  bulwark: { r: 24, hp: 3, speed: 30, perWave: 1.5, score: 50, color: '#b388ff', dark: '#5e35b1', shape: 'hex' },
  flare: { r: 11, hp: 1, speed: 168, perWave: 6, score: 100, color: '#ffd54a', dark: '#b8860b', shape: 'star' },
};

// Wave N fields 6 + 4N hostiles; the mix gets meaner as waves climb.
export function waveBudget(wave) {
  return 6 + wave * 4;
}

export function waveSpawnInterval(wave) {
  return Math.max(0.32, 1.05 - wave * 0.07);
}

export function waveClearBonus(wave) {
  return 50 * wave;
}

// Weighted pick of the next hostile kind for a wave (weights sum to 1).
export function waveKindWeights(wave) {
  const w = { cinder: 1, dart: 0, bulwark: 0, flare: 0 };
  if (wave >= 2) { w.dart = 0.22; w.cinder = 0.78; }
  if (wave >= 3) { w.bulwark = 0.12; w.cinder = 0.66; }
  if (wave >= 4) { w.flare = 0.08; w.cinder = 0.58; }
  if (wave >= 6) { w.dart = 0.3; w.bulwark = 0.16; w.flare = 0.1; w.cinder = 0.44; }
  return w;
}

export const POWERUP_TYPES = ['surge', 'nova', 'mend'];
export const POWERUP_STYLE = {
  surge: { label: 'SURGE', color: '#4dd0e1', text: 'RAPID FIRE!' },
  nova: { label: 'NOVA', color: '#ffd54a', text: 'NOVA BLAST!' },
  mend: { label: 'MEND', color: '#69f0ae', text: '+1 SHIELD' },
};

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

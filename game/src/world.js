// ── EMBER CORE · the simulation ────────────────────────────────────────────
// Owns the whole game state and steps it forward: the Warden, bullets,
// hostiles, embers, power-ups, waves, scoring and the Core's shields. It
// knows nothing about the canvas or the DOM — the renderer reads this
// state, and the screenshot scenes drive it with the same step function
// a player does.
//
// Screens: 'title' → 'play' ⇄ 'paused' → 'over'. Only 'play' simulates;
// the other three just let the background drift (the title screen keeps
// its orbiting hostiles moving, the game-over screen keeps its particles).

import {
  CHAIN_BONUS, CHAIN_BONUS_MAX, CHAIN_MILESTONE, CHAIN_MILESTONE_BONUS,
  CHAIN_WINDOW, COLORS, COMBO_MAX, COMBO_STEP, CORE, ENEMIES, PLAYER, POWERUP,
  POWERUP_TYPES, SHARD, SHIELDS_MAX, SHIELDS_START, SURGE_SECONDS, VIEW,
  waveBudget, waveClearBonus, waveKindWeights, waveSpawnInterval,
} from './config.js';
import { makeRng } from './random.js';

// ── Construction ───────────────────────────────────────────────────────────

function newWarden() {
  return {
    x: 320, y: 240, vx: 0, vy: 0, aim: 0,
    fireTimer: 0, invuln: 0, stun: 0, surge: 0, trail: 0,
  };
}

/** A fresh world, on the title screen, with the ambient field already lit. */
export function createWorld(seed, sfx) {
  const rng = makeRng(seed);

  // The starfield: fixed positions, each with its own twinkle phase.
  const stars = [];
  for (let i = 0; i < 130; i += 1) {
    stars.push({
      x: rng.range(0, VIEW.w),
      y: rng.range(0, VIEW.h),
      r: rng.range(0.5, 1.8),
      phase: rng.range(0, Math.PI * 2),
      speed: rng.range(0.4, 1.4),
    });
  }

  // Ember motes drifting slowly upward through the arena.
  const motes = [];
  for (let i = 0; i < 26; i += 1) {
    motes.push({
      x: rng.range(0, VIEW.w),
      y: rng.range(0, VIEW.h),
      vx: rng.range(-8, 8),
      vy: rng.range(-14, -4),
      r: rng.range(1, 2.6),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  // A few hostiles orbiting the Core behind the title panel.
  const drifters = [];
  for (let i = 0; i < 7; i += 1) {
    drifters.push({
      orbit: rng.range(90, 210),
      angle: rng.range(0, Math.PI * 2),
      speed: rng.range(0.1, 0.35) * (rng.next() < 0.5 ? 1 : -1),
      kind: rng.pick(['cinder', 'dart', 'flare']),
    });
  }

  return {
    seed, rng, sfx,
    screen: 'title',
    time: 0,
    score: 0,
    best: 0,
    combo: 0,
    chain: 0,
    chainTimer: 0,
    bestChain: 0,
    kills: 0,
    shields: SHIELDS_START,
    wave: 1,
    toSpawn: 0,
    spawnTimer: 0,
    spawnInterval: waveSpawnInterval(1),
    betweenWaves: 0,
    banner: null,
    player: newWarden(),
    bullets: [],
    enemies: [],
    shards: [],
    powerups: [],
    particles: [],
    floaters: [],
    shake: 0,
    flash: 0,
    stars, motes, drifters,
  };
}

// ── Scoring ────────────────────────────────────────────────────────────────

/** The current score multiplier: +1 per COMBO_STEP combo, capped. */
export function comboMultiplier(state) {
  return Math.min(COMBO_MAX, 1 + Math.floor(state.combo / COMBO_STEP));
}

/** Bonus points for a chained kill: CHAIN_BONUS per link, capped. */
export function chainBonusFor(chain) {
  // The first kill of a chain pays no bonus - the bonus rewards keeping
  // the streak alive, so it starts on the second link.
  if (chain < 2) return 0;
  return Math.min(CHAIN_BONUS_MAX, CHAIN_BONUS * (chain - 1));
}

/** Add `base` points times the combo multiplier, with a floating label. */
function awardPoints(state, base, x, y, showLabel = true) {
  const gained = base * comboMultiplier(state);
  state.score += gained;
  if (showLabel && x !== undefined) {
    addFloater(state, x, y, `+${gained}`, '#ffe082', base >= 50 ? 18 : 15);
  }
  return gained;
}

/** A short-lived floating score label that rises and fades. */
export function addFloater(state, x, y, text, color, size = 15) {
  state.floaters.push({ x, y, text, color, size, life: 1.1, maxLife: 1.1 });
}

/** A burst of fading sparks, in the given colour. */
export function explode(state, x, y, color, count = 16, speed = 180) {
  for (let i = 0; i < count; i += 1) {
    const heading = state.rng.angle();
    const velocity = state.rng.range(speed * 0.3, speed);
    state.particles.push({
      x, y,
      vx: Math.cos(heading) * velocity,
      vy: Math.sin(heading) * velocity,
      life: state.rng.range(0.3, 0.8),
      maxLife: 0.8,
      size: state.rng.range(1.5, 4),
      color,
      drag: 0.9,
    });
  }
}

// ── Starting and waves ─────────────────────────────────────────────────────

/** (Re)start a run from the title or game-over screen. */
export function startGame(state) {
  state.screen = 'play';
  state.score = 0;
  state.combo = 0;
  state.chain = 0;
  state.chainTimer = 0;
  state.bestChain = 0;
  state.kills = 0;
  state.shields = SHIELDS_START;
  state.wave = 1;
  state.toSpawn = waveBudget(1);
  state.spawnTimer = 0.8;
  state.spawnInterval = waveSpawnInterval(1);
  state.betweenWaves = 0;
  state.bullets = [];
  state.enemies = [];
  state.shards = [];
  state.powerups = [];
  state.particles = [];
  state.floaters = [];
  state.shake = 0;
  state.flash = 0;
  state.player = newWarden();
  state.banner = { text: 'WAVE 1', sub: 'DEFEND THE CORE', t: 2.2, dur: 2.2 };
  state.sfx.start();
}

/** Open wave `n`: refill the spawn queue and announce it. */
export function beginWave(state, n) {
  state.wave = n;
  state.toSpawn = waveBudget(n);
  state.spawnTimer = 0.6;
  state.spawnInterval = waveSpawnInterval(n);
  state.betweenWaves = 0;
  state.banner = { text: `WAVE ${n}`, sub: 'THEY COME FASTER NOW', t: 2.2, dur: 2.2 };
  state.sfx.waveStart();
}

// ── Spawning ───────────────────────────────────────────────────────────────

/** A point just outside a random edge, where hostiles walk in from. */
function edgeEntryPoint(rng) {
  const side = rng.int(0, 3);
  const margin = 46;
  if (side === 0) return { x: rng.range(0, VIEW.w), y: -margin };
  if (side === 1) return { x: VIEW.w + margin, y: rng.range(0, VIEW.h) };
  if (side === 2) return { x: rng.range(0, VIEW.w), y: VIEW.h + margin };
  return { x: -margin, y: rng.range(0, VIEW.h) };
}

/** Add one hostile of `kind` — at the given spot, or walking in from an edge. */
export function spawnEnemyAt(state, kind, x, y) {
  const def = ENEMIES[kind];
  const spot = x === undefined ? edgeEntryPoint(state.rng) : { x, y };
  const enemy = {
    kind,
    x: spot.x, y: spot.y, vx: 0, vy: 0,
    r: def.r, hp: def.hp, maxHp: def.hp,
    speed: def.speed + def.perWave * (state.wave - 1),
    seed: state.rng.range(0, Math.PI * 2),
    hitFlash: 0,
    wobble: state.rng.range(0.6, 1.4),
  };
  state.enemies.push(enemy);
  return enemy;
}

/** Spawn the next hostile of the current wave, by the wave's mix. */
function spawnNextHostile(state) {
  spawnEnemyAt(state, state.rng.weighted(waveKindWeights(state.wave)));
}

/** A splitter breaks apart: two splinters hatch at its sides and dart
 *  for the Core at once. They are real hostiles — they count for the wave
 *  clear and can be shot down for points, same as any other kind. The
 *  offsets are fixed, so the split is the same for a given world state. */
export function spawnSplinters(state, x, y) {
  // Fixed hatch offsets, one splinter per side, so the split is the same
  // for a given world state and never depends on the random stream.
  const hatchOffsets = [-18, 18];
  for (const dx of hatchOffsets) {
    spawnEnemyAt(state, 'splinter', x + dx, y);
  }
  state.sfx.split();
  explode(state, x, y, ENEMIES.splitter.color, 14, 220);
  addFloater(state, x, y - 26, 'SPLIT!', '#ff8a65', 16);
}

/** Drop one ember shard that drifts down and can be caught. */
export function spawnShard(state, x, y) {
  state.shards.push({
    x, y,
    vx: state.rng.range(-24, 24),
    vy: state.rng.range(18, 40),
    life: SHARD.life, maxLife: SHARD.life, r: SHARD.r,
  });
}

/** Drop one power-up that floats down slowly. */
export function spawnPowerup(state, type, x, y) {
  state.powerups.push({
    type, x, y,
    vx: state.rng.range(-12, 12),
    vy: 30,
    life: POWERUP.life, maxLife: POWERUP.life, r: POWERUP.r,
  });
}

// ── Deaths and hits ────────────────────────────────────────────────────────

/** Remove enemy `index`, score it, and roll its drops. */
function destroyEnemy(state, index, award = true) {
  const foe = state.enemies[index];
  const def = ENEMIES[foe.kind];
  state.enemies.splice(index, 1);
  const burst = foe.kind === 'bulwark' ? 26 : 16;
  const power = foe.kind === 'bulwark' ? 240 : 180;
  explode(state, foe.x, foe.y, def.color, burst, power);
  if (!award) return;

  state.kills += 1;
  state.combo += 1;

  // Link the kill into the chain: a kill inside the window extends it,
  // a kill after a gap starts a fresh one. Chained kills pay a bonus
  // that grows with the chain, and every CHAIN_MILESTONE links pay a
  // flat milestone bonus on top of it.
  if (state.chainTimer > 0) state.chain += 1;
  else state.chain = 1;
  state.chainTimer = CHAIN_WINDOW;
  state.bestChain = Math.max(state.bestChain, state.chain);
  const bonus = chainBonusFor(state.chain);
  if (bonus > 0) {
    state.score += bonus;
    addFloater(state, foe.x, foe.y - 20, `CHAIN x${state.chain} +${bonus}`, '#ffab91', 14);
  }
  // Milestone links pay a flat bonus on top of the per-link one.
  const milestone = state.chain >= CHAIN_MILESTONE && state.chain % CHAIN_MILESTONE === 0;
  if (milestone) {
    state.score += CHAIN_MILESTONE_BONUS;
    state.sfx.chainMilestone();
    addFloater(state, foe.x, foe.y - 40, `CHAIN x${state.chain}! +${CHAIN_MILESTONE_BONUS}`, '#ffd54a', 18);
  }

  // A splitter does not die quietly: it breaks into two splinters.
  if (foe.kind === 'splitter') spawnSplinters(state, foe.x, foe.y);

  awardPoints(state, def.score, foe.x, foe.y);
  state.sfx.enemyDie();

  // Drops: an ember more often than not (sometimes two), and the tough
  // kinds sometimes leave a power-up behind.
  const shardRoll = state.rng.next();
  if (shardRoll < 0.55) {
    spawnShard(state, foe.x, foe.y);
  } else if (shardRoll < 0.7) {
    spawnShard(state, foe.x - 10, foe.y);
    spawnShard(state, foe.x + 10, foe.y);
  }
  const dropsPowerup =
    (foe.kind === 'bulwark' && state.rng.next() < 0.35) ||
    (foe.kind === 'flare' && state.rng.next() < 0.5);
  if (dropsPowerup) {
    spawnPowerup(state, state.rng.pick(POWERUP_TYPES), foe.x, foe.y);
  }
}

/** The Nova power-up: wipe every hostile on the field, scored. */
function novaBlast(state) {
  state.sfx.nova();
  state.shake = Math.max(state.shake, 12);
  explode(state, state.player.x, state.player.y, '#ffd54a', 40, 420);
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const foe = state.enemies[i];
    explode(state, foe.x, foe.y, ENEMIES[foe.kind].color, 10, 160);
    state.enemies.splice(i, 1);
    state.kills += 1;
    state.combo += 1;
    awardPoints(state, ENEMIES[foe.kind].score, foe.x, foe.y);
  }
  addFloater(state, state.player.x, state.player.y - 30, 'NOVA!', '#ffd54a', 24);
}

/** A hostile reached the Core: it burns out, the Core loses a shield. */
function coreImpact(state, index) {
  const foe = state.enemies[index];
  state.enemies.splice(index, 1);
  explode(state, foe.x, foe.y, '#ff5252', 22, 260);
  state.shields -= 1;
  state.combo = 0;
  state.chain = 0;
  state.chainTimer = 0;
  state.shake = 16;
  state.flash = 0.55;
  state.sfx.coreHit();
  addFloater(state, CORE.x, CORE.y - 44, 'CORE HIT!', '#ff5252', 20);
  if (state.shields > 0) return;

  state.shields = 0;
  state.screen = 'over';
  state.banner = null;
  state.best = Math.max(state.best, state.score);
  explode(state, CORE.x, CORE.y, COLORS.core, 60, 380);
  state.sfx.gameOver();
}

// ── Per-frame updates ──────────────────────────────────────────────────────

/** The Warden: thrust, drag, clamp to the arena, aim, fire, trail. */
function updateWarden(state, dt, input) {
  const ship = state.player;
  if (ship.invuln > 0) ship.invuln -= dt;
  if (ship.stun > 0) ship.stun -= dt;
  if (ship.surge > 0) ship.surge -= dt;
  if (ship.fireTimer > 0) ship.fireTimer -= dt;

  // Thrust along the held keys, normalised so diagonals aren't faster.
  let pushX = 0;
  let pushY = 0;
  if (input.left) pushX -= 1;
  if (input.right) pushX += 1;
  if (input.up) pushY -= 1;
  if (input.down) pushY += 1;
  const pushLen = Math.hypot(pushX, pushY);
  if (pushLen > 0) {
    ship.vx += (pushX / pushLen) * PLAYER.accel * dt;
    ship.vy += (pushY / pushLen) * PLAYER.accel * dt;
  }

  // Exponential drag: the ship eases to a stop when the keys lift.
  const drag = Math.pow(0.12, dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > PLAYER.speed) {
    ship.vx = (ship.vx / speed) * PLAYER.speed;
    ship.vy = (ship.vy / speed) * PLAYER.speed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(PLAYER.r + 6, Math.min(VIEW.w - PLAYER.r - 6, ship.x));
  ship.y = Math.max(PLAYER.r + 6, Math.min(VIEW.h - PLAYER.r - 6, ship.y));

  ship.aim = Math.atan2(input.mouseY - ship.y, input.mouseX - ship.x);

  // Engine trail while moving fast.
  ship.trail -= dt;
  if (speed > 60 && ship.trail <= 0) {
    ship.trail = 0.03;
    state.particles.push({
      x: ship.x - Math.cos(ship.aim) * 14,
      y: ship.y - Math.sin(ship.aim) * 14,
      vx: -ship.vx * 0.15,
      vy: -ship.vy * 0.15,
      life: 0.35, maxLife: 0.35, size: 2.5, color: COLORS.player, drag: 0.95,
    });
  }

  // Fire toward the aim point, faster while Surge is live, never while stunned.
  if (input.fire && ship.stun <= 0 && ship.fireTimer <= 0) {
    ship.fireTimer = ship.surge > 0 ? PLAYER.surgeCooldown : PLAYER.fireCooldown;
    state.bullets.push({
      x: ship.x + Math.cos(ship.aim) * 16,
      y: ship.y + Math.sin(ship.aim) * 16,
      vx: Math.cos(ship.aim) * PLAYER.bulletSpeed,
      vy: Math.sin(ship.aim) * PLAYER.bulletSpeed,
      life: PLAYER.bulletLife,
      r: PLAYER.bulletR,
    });
    state.sfx.shoot();
  }
}

/** Bullets fly straight and die on the first hostile (or the arena edge). */
function updateBullets(state, dt) {
  for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
    const shot = state.bullets[i];
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
    const out = shot.life <= 0
      || shot.x < -20 || shot.x > VIEW.w + 20
      || shot.y < -20 || shot.y > VIEW.h + 20;
    if (out) {
      state.bullets.splice(i, 1);
      continue;
    }
    for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
      const foe = state.enemies[j];
      const reach = shot.r + foe.r;
      const dx = shot.x - foe.x;
      const dy = shot.y - foe.y;
      // Cheap box test first, exact circle test only when it overlaps.
      if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue;
      if (Math.hypot(dx, dy) >= reach) continue;
      state.bullets.splice(i, 1);
      foe.hp -= 1;
      foe.hitFlash = 0.12;
      explode(state, shot.x, shot.y, '#ffe082', 4, 90);
      if (foe.hp <= 0) destroyEnemy(state, j, true);
      break;
    }
  }
}

/** Hostiles steer at the Core with their own weave; then contact checks. */
function updateHostiles(state, dt) {
  const t = state.time;
  for (const foe of state.enemies) {
    if (foe.hitFlash > 0) foe.hitFlash -= dt;
    const dx = CORE.x - foe.x;
    const dy = CORE.y - foe.y;
    const dist = Math.hypot(dx, dy) || 1;
    const towardX = dx / dist;
    const towardY = dy / dist;

    // Each kind weaves differently; flares also pulse their speed.
    let weave = 0;
    let pace = foe.speed;
    if (foe.kind === 'dart') weave = Math.sin(t * 5 + foe.seed) * 0.9 * foe.wobble;
    else if (foe.kind === 'cinder') weave = Math.sin(t * 1.6 + foe.seed) * 0.35;
    else if (foe.kind === 'flare') {
      weave = Math.sin(t * 3.2 + foe.seed) * 1.5;
      pace *= 0.8 + 0.35 * Math.sin(t * 2.1 + foe.seed);
    } else if (foe.kind === 'splitter') {
      // A cracked ember rocks side to side and throbs as it closes in,
      // telegraphing that it is about to break apart.
      weave = Math.sin(t * 1.2 + foe.seed) * 0.55;
      pace *= 0.9 + 0.2 * Math.sin(t * 2.6 + foe.seed);
    } else if (foe.kind === 'splinter') {
      // Fresh splinters zigzag hard - fast, small, and hard to track.
      weave = Math.sin(t * 7 + foe.seed) * 1.6 * foe.wobble;
    }
    foe.vx = (towardX - towardY * weave) * pace;
    foe.vy = (towardY + towardX * weave) * pace;
    foe.x += foe.vx * dt;
    foe.y += foe.vy * dt;
  }

  // Gentle separation so the swarm reads as individuals, not one blob.
  for (let i = 0; i < state.enemies.length; i += 1) {
    for (let j = i + 1; j < state.enemies.length; j += 1) {
      const a = state.enemies[i];
      const b = state.enemies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const reach = a.r + b.r;
      const distSq = dx * dx + dy * dy;
      if (distSq <= 0.01 || distSq >= reach * reach) continue;
      const dist = Math.sqrt(distSq);
      const shove = ((reach - dist) / dist) * 0.5;
      a.x -= dx * shove * 0.5;
      a.y -= dy * shove * 0.5;
      b.x += dx * shove * 0.5;
      b.y += dy * shove * 0.5;
    }
  }

  // Core contact: the hostile burns out and the Core loses a shield.
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const foe = state.enemies[i];
    const reach = CORE.r + foe.r - 4;
    if (Math.hypot(foe.x - CORE.x, foe.y - CORE.y) < reach) {
      coreImpact(state, i);
      if (state.screen !== 'play') return;
    }
  }

  // Warden contact: the hostile bursts, the Warden is knocked back and
  // stunned. It never costs a shield — every lost shield has one cause.
  const ship = state.player;
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const foe = state.enemies[i];
    const reach = PLAYER.r + foe.r - 2;
    const dx = foe.x - ship.x;
    const dy = foe.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= reach) continue;
    if (ship.invuln > 0) {
      // Phasing through: shove the hostile away instead of eating the hit.
      const unitX = dx / (dist || 1);
      const unitY = dy / (dist || 1);
      foe.x += unitX * 260 * dt;
      foe.y += unitY * 260 * dt;
      continue;
    }
    explode(state, foe.x, foe.y, ENEMIES[foe.kind].color, 12, 200);
    state.enemies.splice(i, 1);
    const unitX = (ship.x - foe.x) / (dist || 1);
    const unitY = (ship.y - foe.y) / (dist || 1);
    ship.vx = unitX * 420;
    ship.vy = unitY * 420;
    ship.invuln = PLAYER.invulnTime;
    ship.stun = PLAYER.stunTime;
    state.shake = Math.max(state.shake, 8);
    state.sfx.playerBump();
  }
}

/** Embers drift down, get magnetised toward the Warden, and pay on catch. */
function updateShards(state, dt) {
  const ship = state.player;
  for (let i = state.shards.length - 1; i >= 0; i -= 1) {
    const shard = state.shards[i];
    shard.life -= dt;
    const dx = ship.x - shard.x;
    const dy = ship.y - shard.y;
    const dist = Math.hypot(dx, dy);
    if (dist < SHARD.magnetR) {
      shard.vx += (dx / (dist || 1)) * 900 * dt;
      shard.vy += (dy / (dist || 1)) * 900 * dt;
    } else {
      shard.vy += 26 * dt;
    }
    shard.x += shard.vx * dt;
    shard.y += shard.vy * dt;
    if (shard.y > VIEW.h - 8) {
      shard.y = VIEW.h - 8;
      shard.vy = -Math.abs(shard.vy) * 0.4;
    }
    if (shard.life <= 0) {
      state.shards.splice(i, 1);
      continue;
    }
    if (dist < SHARD.collectR) {
      state.shards.splice(i, 1);
      state.combo += 1;
      awardPoints(state, SHARD.value, shard.x, shard.y, false);
      addFloater(state, shard.x, shard.y - 8, `+${SHARD.value * comboMultiplier(state)}`, '#ffd54a', 13);
      explode(state, shard.x, shard.y, '#ffd54a', 5, 90);
      state.sfx.shard();
    }
  }
}

/** Power-ups: Surge (rapid fire 8s), Nova (wipe the field), Mend (+1 shield). */
function updatePowerups(state, dt) {
  const ship = state.player;
  for (let i = state.powerups.length - 1; i >= 0; i -= 1) {
    const item = state.powerups[i];
    item.life -= dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    if (item.y > VIEW.h - 10) {
      item.y = VIEW.h - 10;
      item.vy = -Math.abs(item.vy) * 0.4;
    }
    if (item.life <= 0) {
      state.powerups.splice(i, 1);
      continue;
    }
    if (Math.hypot(item.x - ship.x, item.y - ship.y) >= POWERUP.collectR) continue;
    state.powerups.splice(i, 1);
    if (item.type === 'surge') {
      ship.surge = SURGE_SECONDS;
      addFloater(state, ship.x, ship.y - 26, 'RAPID FIRE!', '#4dd0e1', 17);
      state.sfx.powerup();
    } else if (item.type === 'nova') {
      novaBlast(state);
    } else if (item.type === 'mend') {
      state.shields = Math.min(SHIELDS_MAX, state.shields + 1);
      addFloater(state, ship.x, ship.y - 26, '+1 SHIELD', '#69f0ae', 17);
      state.sfx.powerup();
    }
  }
}

/** Particles fall off with drag; floating labels rise and fade. */
function updateEffects(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const spark = state.particles[i];
    spark.life -= dt;
    if (spark.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    const drag = Math.pow(spark.drag, dt * 60);
    spark.vx *= drag;
    spark.vy *= drag;
  }
  for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
    const label = state.floaters[i];
    label.life -= dt;
    label.y -= 34 * dt;
    if (label.life <= 0) state.floaters.splice(i, 1);
  }
}

/** The chain ticks down once a frame; when the window lapses with no
 *  kill, the chain breaks and the next kill starts a fresh one. */
function updateChain(state, dt) {
  if (state.chainTimer <= 0) return;
  state.chainTimer -= dt;
  if (state.chainTimer <= 0) {
    state.chainTimer = 0;
    // A streak worth remembering says so before it resets.
    if (state.chain >= 3) {
      addFloater(state, state.player.x, state.player.y - 30, `CHAIN x${state.chain} LOST`, '#9aa3c0', 13);
    }
    state.chain = 0;
  }
}

/** Spawning, wave clears and the breather between waves. */
function updateWaves(state, dt) {
  if (state.betweenWaves > 0) {
    state.betweenWaves -= dt;
    if (state.betweenWaves <= 0) beginWave(state, state.wave + 1);
    return;
  }
  if (state.toSpawn > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnNextHostile(state);
      state.toSpawn -= 1;
      state.spawnTimer = state.spawnInterval * state.rng.range(0.7, 1.3);
    }
    return;
  }
  if (state.enemies.length === 0) {
    const bonus = waveClearBonus(state.wave);
    state.score += bonus;
    state.banner = { text: `WAVE ${state.wave} CLEARED`, sub: `BONUS +${bonus}`, t: 2.4, dur: 2.4 };
    state.betweenWaves = 4;
    state.sfx.waveClear();
  }
}

/** Ambient motion that runs on every screen: motes, shake decay, banners. */
function updateAmbient(state, dt) {
  for (const mote of state.motes) {
    mote.x += mote.vx * dt;
    mote.y += mote.vy * dt;
    if (mote.y < -6) { mote.y = VIEW.h + 6; mote.x = state.rng.range(0, VIEW.w); }
    if (mote.x < -6) mote.x = VIEW.w + 6;
    if (mote.x > VIEW.w + 6) mote.x = -6;
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 34);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.4);
  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
}

/** Step the world one frame. `input` is the live or scripted snapshot. */
export function stepWorld(state, dt, input) {
  state.time += dt;
  updateAmbient(state, dt);
  updateEffects(state, dt);
  if (state.screen !== 'play') return;
  updateWarden(state, dt, input);
  updateBullets(state, dt);
  updateHostiles(state, dt);
  if (state.screen !== 'play') return;
  updateShards(state, dt);
  updatePowerups(state, dt);
  updateChain(state, dt);
  updateWaves(state, dt);
}

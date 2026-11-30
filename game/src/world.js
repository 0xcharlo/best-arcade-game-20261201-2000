// EMBER CORE — the simulation. One job: own the whole game state and step
// it forward — player, bullets, hostiles, embers, power-ups, waves, scoring
// and the Core's shields. It knows nothing about the canvas or the DOM; the
// renderer reads this state, and the screenshot scenes drive it with the
// same step function a player does.
import {
  COLORS, COMBO_MAX, COMBO_STEP, CORE, ENEMIES, PLAYER, POWERUP,
  POWERUP_TYPES, SHARD, SHIELDS_MAX, SHIELDS_START, VIEW,
  waveBudget, waveClearBonus, waveKindWeights, waveSpawnInterval,
} from './config.js';
import { makeRng } from './random.js';

export function createWorld(seed, sfx) {
  const rng = makeRng(seed);
  const stars = [];
  for (let i = 0; i < 130; i += 1) {
    stars.push({ x: rng.range(0, VIEW.w), y: rng.range(0, VIEW.h), r: rng.range(0.5, 1.8), phase: rng.range(0, Math.PI * 2), speed: rng.range(0.4, 1.4) });
  }
  const motes = [];
  for (let i = 0; i < 26; i += 1) {
    motes.push({ x: rng.range(0, VIEW.w), y: rng.range(0, VIEW.h), vx: rng.range(-8, 8), vy: rng.range(-14, -4), r: rng.range(1, 2.6), phase: rng.range(0, Math.PI * 2) });
  }
  const drifters = [];
  for (let i = 0; i < 7; i += 1) {
    drifters.push({ orbit: rng.range(90, 210), angle: rng.range(0, Math.PI * 2), speed: rng.range(0.1, 0.35) * (rng.next() < 0.5 ? 1 : -1), kind: rng.pick(['cinder', 'dart', 'flare']) });
  }
  return {
    seed, rng, sfx,
    screen: 'title',
    time: 0,
    score: 0,
    best: 0,
    combo: 0,
    kills: 0,
    shields: SHIELDS_START,
    wave: 1,
    toSpawn: 0,
    spawnTimer: 0,
    spawnInterval: waveSpawnInterval(1),
    betweenWaves: 0,
    banner: null,
    player: freshPlayer(),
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

function freshPlayer() {
  return {
    x: 320, y: 240, vx: 0, vy: 0, aim: 0,
    fireTimer: 0, invuln: 0, stun: 0, surge: 0, trail: 0,
  };
}

export function comboMultiplier(state) {
  return Math.min(COMBO_MAX, 1 + Math.floor(state.combo / COMBO_STEP));
}

export function startGame(state) {
  state.screen = 'play';
  state.score = 0;
  state.combo = 0;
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
  state.player = freshPlayer();
  state.banner = { text: 'WAVE 1', sub: 'DEFEND THE CORE', t: 2.2, dur: 2.2 };
  state.sfx.start();
}

export function beginWave(state, n) {
  state.wave = n;
  state.toSpawn = waveBudget(n);
  state.spawnTimer = 0.6;
  state.spawnInterval = waveSpawnInterval(n);
  state.betweenWaves = 0;
  state.banner = { text: `WAVE ${n}`, sub: 'THEY COME FASTER NOW', t: 2.2, dur: 2.2 };
  state.sfx.waveStart();
}

/** A point just outside a random edge, where hostiles walk in from. */
function edgePoint(rng) {
  const side = rng.int(0, 3);
  const m = 46;
  if (side === 0) return { x: rng.range(0, VIEW.w), y: -m };
  if (side === 1) return { x: VIEW.w + m, y: rng.range(0, VIEW.h) };
  if (side === 2) return { x: rng.range(0, VIEW.w), y: VIEW.h + m };
  return { x: -m, y: rng.range(0, VIEW.h) };
}

export function spawnEnemyAt(state, kind, x, y) {
  const def = ENEMIES[kind];
  const p = x === undefined ? edgePoint(state.rng) : { x, y };
  state.enemies.push({
    kind, x: p.x, y: p.y, vx: 0, vy: 0,
    r: def.r, hp: def.hp, maxHp: def.hp,
    speed: def.speed + def.perWave * (state.wave - 1),
    seed: state.rng.range(0, Math.PI * 2),
    hitFlash: 0, wobble: state.rng.range(0.6, 1.4),
  });
  return state.enemies[state.enemies.length - 1];
}

function spawnNextHostile(state) {
  const kind = state.rng.weighted(waveKindWeights(state.wave));
  spawnEnemyAt(state, kind);
}

export function spawnShard(state, x, y) {
  state.shards.push({
    x, y, vx: state.rng.range(-24, 24), vy: state.rng.range(18, 40),
    life: SHARD.life, maxLife: SHARD.life, r: SHARD.r,
  });
}

export function spawnPowerup(state, type, x, y) {
  state.powerups.push({
    type, x, y, vx: state.rng.range(-12, 12), vy: 30,
    life: POWERUP.life, maxLife: POWERUP.life, r: POWERUP.r,
  });
}

export function addFloater(state, x, y, text, color, size = 15) {
  state.floaters.push({ x, y, text, color, size, life: 1.1, maxLife: 1.1 });
}

export function explode(state, x, y, color, count = 16, speed = 180) {
  for (let i = 0; i < count; i += 1) {
    const a = state.rng.angle();
    const v = state.rng.range(speed * 0.3, speed);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: state.rng.range(0.3, 0.8), maxLife: 0.8,
      size: state.rng.range(1.5, 4), color, drag: 0.9,
    });
  }
}

function addScore(state, base, x, y, showFloater = true) {
  const gained = base * comboMultiplier(state);
  state.score += gained;
  if (showFloater && x !== undefined) {
    addFloater(state, x, y, `+${gained}`, '#ffe082', base >= 50 ? 18 : 15);
  }
  return gained;
}

function killEnemy(state, index, awardPoints) {
  const e = state.enemies[index];
  const def = ENEMIES[e.kind];
  state.enemies.splice(index, 1);
  explode(state, e.x, e.y, def.color, e.kind === 'bulwark' ? 26 : 16, e.kind === 'bulwark' ? 240 : 180);
  if (!awardPoints) return;
  state.kills += 1;
  state.combo += 1;
  addScore(state, def.score, e.x, e.y);
  state.sfx.enemyDie();
  // Drops: embers often, a power-up sometimes from the tough ones.
  const shardRoll = state.rng.next();
  if (shardRoll < 0.55) spawnShard(state, e.x, e.y);
  else if (shardRoll < 0.7) { spawnShard(state, e.x - 10, e.y); spawnShard(state, e.x + 10, e.y); }
  if (e.kind === 'bulwark' && state.rng.next() < 0.35) {
    spawnPowerup(state, state.rng.pick(POWERUP_TYPES), e.x, e.y);
  }
  if (e.kind === 'flare' && state.rng.next() < 0.5) {
    spawnPowerup(state, state.rng.pick(POWERUP_TYPES), e.x, e.y);
  }
}

function novaBlast(state) {
  state.sfx.nova();
  state.shake = Math.max(state.shake, 12);
  explode(state, state.player.x, state.player.y, '#ffd54a', 40, 420);
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const e = state.enemies[i];
    explode(state, e.x, e.y, ENEMIES[e.kind].color, 10, 160);
    state.enemies.splice(i, 1);
    state.kills += 1;
    state.combo += 1;
    addScore(state, ENEMIES[e.kind].score, e.x, e.y);
  }
  addFloater(state, state.player.x, state.player.y - 30, 'NOVA!', '#ffd54a', 24);
}

function coreHit(state, index) {
  const e = state.enemies[index];
  state.enemies.splice(index, 1);
  explode(state, e.x, e.y, '#ff5252', 22, 260);
  state.shields -= 1;
  state.combo = 0;
  state.shake = 16;
  state.flash = 0.55;
  state.sfx.coreHit();
  addFloater(state, CORE.x, CORE.y - 44, 'CORE HIT!', '#ff5252', 20);
  if (state.shields <= 0) {
    state.shields = 0;
    state.screen = 'over';
    state.banner = null;
    state.best = Math.max(state.best, state.score);
    explode(state, CORE.x, CORE.y, COLORS.core, 60, 380);
    state.sfx.gameOver();
  }
}

function stepPlayer(state, dt, input) {
  const p = state.player;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.stun > 0) p.stun -= dt;
  if (p.surge > 0) p.surge -= dt;
  if (p.fireTimer > 0) p.fireTimer -= dt;

  let ax = 0;
  let ay = 0;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  const len = Math.hypot(ax, ay);
  if (len > 0) {
    p.vx += (ax / len) * PLAYER.accel * dt;
    p.vy += (ay / len) * PLAYER.accel * dt;
  }
  const damp = Math.pow(0.12, dt);
  p.vx *= damp;
  p.vy *= damp;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > PLAYER.speed) {
    p.vx = (p.vx / speed) * PLAYER.speed;
    p.vy = (p.vy / speed) * PLAYER.speed;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = Math.max(PLAYER.r + 6, Math.min(VIEW.w - PLAYER.r - 6, p.x));
  p.y = Math.max(PLAYER.r + 6, Math.min(VIEW.h - PLAYER.r - 6, p.y));

  p.aim = Math.atan2(input.mouseY - p.y, input.mouseX - p.x);

  // Engine trail.
  p.trail -= dt;
  if (speed > 60 && p.trail <= 0) {
    p.trail = 0.03;
    state.particles.push({
      x: p.x - Math.cos(p.aim) * 14, y: p.y - Math.sin(p.aim) * 14,
      vx: -p.vx * 0.15, vy: -p.vy * 0.15,
      life: 0.35, maxLife: 0.35, size: 2.5, color: COLORS.player, drag: 0.95,
    });
  }

  if (input.fire && p.stun <= 0 && p.fireTimer <= 0) {
    p.fireTimer = p.surge > 0 ? PLAYER.surgeCooldown : PLAYER.fireCooldown;
    state.bullets.push({
      x: p.x + Math.cos(p.aim) * 16, y: p.y + Math.sin(p.aim) * 16,
      vx: Math.cos(p.aim) * PLAYER.bulletSpeed, vy: Math.sin(p.aim) * PLAYER.bulletSpeed,
      life: PLAYER.bulletLife, r: PLAYER.bulletR,
    });
    state.sfx.shoot();
  }
}

function stepBullets(state, dt) {
  for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
    const b = state.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > VIEW.w + 20 || b.y < -20 || b.y > VIEW.h + 20) {
      state.bullets.splice(i, 1);
      continue;
    }
    for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
      const e = state.enemies[j];
      const rr = b.r + e.r;
      if (Math.abs(b.x - e.x) < rr && Math.abs(b.y - e.y) < rr && Math.hypot(b.x - e.x, b.y - e.y) < rr) {
        state.bullets.splice(i, 1);
        e.hp -= 1;
        e.hitFlash = 0.12;
        explode(state, b.x, b.y, '#ffe082', 4, 90);
        if (e.hp <= 0) killEnemy(state, j, true);
        break;
      }
    }
  }
}

function stepEnemies(state, dt) {
  const t = state.time;
  for (const e of state.enemies) {
    if (e.hitFlash > 0) e.hitFlash -= dt;
    const dx = CORE.x - e.x;
    const dy = CORE.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    let wobble = 0;
    let speed = e.speed;
    if (e.kind === 'dart') wobble = Math.sin(t * 5 + e.seed) * 0.9 * e.wobble;
    if (e.kind === 'cinder') wobble = Math.sin(t * 1.6 + e.seed) * 0.35;
    if (e.kind === 'flare') {
      wobble = Math.sin(t * 3.2 + e.seed) * 1.5;
      speed *= 0.8 + 0.35 * Math.sin(t * 2.1 + e.seed);
    }
    const px = -ny * wobble;
    const py = nx * wobble;
    e.vx = (nx + px) * speed;
    e.vy = (ny + py) * speed;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
  }
  // Gentle separation so the swarm reads as individuals, not one blob.
  for (let i = 0; i < state.enemies.length; i += 1) {
    for (let j = i + 1; j < state.enemies.length; j += 1) {
      const a = state.enemies[i];
      const b = state.enemies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const rr = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < rr * rr) {
        const d = Math.sqrt(d2);
        const push = ((rr - d) / d) * 0.5;
        a.x -= dx * push * 0.5;
        a.y -= dy * push * 0.5;
        b.x += dx * push * 0.5;
        b.y += dy * push * 0.5;
      }
    }
  }
  // Core contact: the hostile burns out and the Core loses a shield.
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const e = state.enemies[i];
    const rr = CORE.r + e.r - 4;
    if (Math.hypot(e.x - CORE.x, e.y - CORE.y) < rr) {
      coreHit(state, i);
      if (state.screen !== 'play') return;
    }
  }
  // Player contact: the hostile bursts, the Warden is knocked back and
  // stunned — it never costs a shield, so every lost shield has one cause.
  const p = state.player;
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const e = state.enemies[i];
    const rr = PLAYER.r + e.r - 2;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d >= rr) continue;
    if (p.invuln > 0) {
      // Phasing through: shove the hostile away instead of eating the hit.
      const push = 260 * dt;
      const nx = (e.x - p.x) / (d || 1);
      const ny = (e.y - p.y) / (d || 1);
      e.x += nx * push;
      e.y += ny * push;
      continue;
    }
    explode(state, e.x, e.y, ENEMIES[e.kind].color, 12, 200);
    state.enemies.splice(i, 1);
    const nx = (p.x - e.x) / (d || 1);
    const ny = (p.y - e.y) / (d || 1);
    p.vx = nx * 420;
    p.vy = ny * 420;
    p.invuln = PLAYER.invulnTime;
    p.stun = PLAYER.stunTime;
    state.shake = Math.max(state.shake, 8);
    state.sfx.playerBump();
  }
}

function stepShards(state, dt) {
  const p = state.player;
  for (let i = state.shards.length - 1; i >= 0; i -= 1) {
    const s = state.shards[i];
    s.life -= dt;
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    const d = Math.hypot(dx, dy);
    if (d < SHARD.magnetR) {
      s.vx += (dx / (d || 1)) * 900 * dt;
      s.vy += (dy / (d || 1)) * 900 * dt;
    } else {
      s.vy += 26 * dt;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.y > VIEW.h - 8) { s.y = VIEW.h - 8; s.vy = -Math.abs(s.vy) * 0.4; }
    if (s.life <= 0) {
      state.shards.splice(i, 1);
      continue;
    }
    if (d < SHARD.collectR) {
      state.shards.splice(i, 1);
      state.combo += 1;
      addScore(state, SHARD.value, s.x, s.y, false);
      addFloater(state, s.x, s.y - 8, `+${SHARD.value * comboMultiplier(state)}`, '#ffd54a', 13);
      explode(state, s.x, s.y, '#ffd54a', 5, 90);
      state.sfx.shard();
    }
  }
}

function stepPowerups(state, dt) {
  const p = state.player;
  for (let i = state.powerups.length - 1; i >= 0; i -= 1) {
    const u = state.powerups[i];
    u.life -= dt;
    u.x += u.vx * dt;
    u.y += u.vy * dt;
    if (u.y > VIEW.h - 10) { u.y = VIEW.h - 10; u.vy = -Math.abs(u.vy) * 0.4; }
    if (u.life <= 0) {
      state.powerups.splice(i, 1);
      continue;
    }
    if (Math.hypot(u.x - p.x, u.y - p.y) < POWERUP.collectR) {
      state.powerups.splice(i, 1);
      if (u.type === 'surge') {
        p.surge = 8;
        addFloater(state, p.x, p.y - 26, 'RAPID FIRE!', '#4dd0e1', 17);
        state.sfx.powerup();
      } else if (u.type === 'nova') {
        novaBlast(state);
      } else if (u.type === 'mend') {
        state.shields = Math.min(SHIELDS_MAX, state.shields + 1);
        addFloater(state, p.x, p.y - 26, '+1 SHIELD', '#69f0ae', 17);
        state.sfx.powerup();
      }
    }
  }
}

function stepParticles(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.pow(pt.drag, dt * 60);
    pt.vy *= Math.pow(pt.drag, dt * 60);
  }
  for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
    const f = state.floaters[i];
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) state.floaters.splice(i, 1);
  }
}

function stepWaves(state, dt) {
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

function stepAmbient(state, dt) {
  for (const m of state.motes) {
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (m.y < -6) { m.y = VIEW.h + 6; m.x = state.rng.range(0, VIEW.w); }
    if (m.x < -6) m.x = VIEW.w + 6;
    if (m.x > VIEW.w + 6) m.x = -6;
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 34);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.4);
  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
}

/** Step the world one frame. `input` is the live or scripted input snapshot. */
export function stepWorld(state, dt, input) {
  state.time += dt;
  stepAmbient(state, dt);
  stepParticles(state, dt);
  if (state.screen === 'title') return;
  if (state.screen === 'paused') return;
  if (state.screen === 'over') return;
  stepPlayer(state, dt, input);
  stepBullets(state, dt);
  stepEnemies(state, dt);
  if (state.screen !== 'play') return;
  stepShards(state, dt);
  stepPowerups(state, dt);
  stepWaves(state, dt);
}

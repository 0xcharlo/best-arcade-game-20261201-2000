// EMBER CORE — headless verification for Node 22, no DOM, no browser:
//   node sim.mjs [seed]
// Runs the real rules forward with a scripted autopilot and checks the
// Splitter split, the kill chain (build, bonus, expiry) and the full run
// to game over. Prints one JSON line per check and exits non-zero on
// the first failure, so `makefun check` and this script together cover
// the entry locally before a submit.
import { CORE } from './game/src/config.js';
import { createScriptedInput } from './game/src/input.js';
import { createSilentSoundBank } from './game/src/audio.js';
import {
  createWorld, spawnEnemyAt, startGame, stepWorld,
} from './game/src/world.js';

const DT = 1 / 60;
const seed = Number(process.argv[2] ?? 7);
const sfx = createSilentSoundBank();

function fail(check, detail) {
  console.log(JSON.stringify({ check, status: 'fail', ...detail }));
  process.exit(1);
}

function ok(check, detail) {
  console.log(JSON.stringify({ check, status: 'pass', ...detail }));
}

/** Aim at the nearest hostile, hold fire, hold a mid-left orbit. */
function autopilot(state, input) {
  let target = null;
  let best = Infinity;
  for (const foe of state.enemies) {
    const d = Math.hypot(foe.x - state.player.x, foe.y - state.player.y);
    if (d < best) { best = d; target = foe; }
  }
  if (target) {
    input.mouseX = target.x;
    input.mouseY = target.y;
    input.fire = true;
  } else {
    input.mouseX = CORE.x;
    input.mouseY = CORE.y;
    input.fire = false;
  }
  input.left = state.player.x > 392;
  input.right = state.player.x < 368;
  input.up = state.player.y > 292;
  input.down = state.player.y < 268;
}

function stepFor(state, seconds, input) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i += 1) {
    autopilot(state, input);
    stepWorld(state, DT, input);
    input.endFrame();
  }
}

// ── 1. A splitter breaks into exactly two splinters ───────────────────────
{
  const state = createWorld(seed, sfx);
  startGame(state);
  state.toSpawn = 0;
  state.enemies = [];
  spawnEnemyAt(state, 'splitter', 420, 240);
  const input = createScriptedInput();
  let sawSplinters = 0;
  for (let i = 0; i < 60 * 20 && state.screen === 'play'; i += 1) {
    autopilot(state, input);
    stepWorld(state, DT, input);
    input.endFrame();
    sawSplinters = Math.max(
      sawSplinters,
      state.enemies.filter((foe) => foe.kind === 'splinter').length,
    );
    if (state.kills >= 1 && state.enemies.length === 0) break;
  }
  if (sawSplinters !== 2) {
    fail('splitter-splits', { sawSplinters, kills: state.kills });
  }
  ok('splitter-splits', { sawSplinters, kills: state.kills });
}

// ── 2. The chain builds, pays a bonus, then breaks on a gap ───────────────
{
  const state = createWorld(seed + 1, sfx);
  startGame(state);
  state.toSpawn = 0;
  state.enemies = [];
  spawnEnemyAt(state, 'cinder', 430, 200);
  spawnEnemyAt(state, 'cinder', 450, 240);
  spawnEnemyAt(state, 'cinder', 430, 280);
  const input = createScriptedInput();
  stepFor(state, 8, input);
  if (state.kills < 3) fail('chain-builds', { kills: state.kills, chain: state.chain });
  if (state.bestChain < 3) fail('chain-builds', { kills: state.kills, bestChain: state.bestChain });
  ok('chain-builds', { kills: state.kills, chain: state.chain, bestChain: state.bestChain, score: state.score });
  const chainAtBuild = state.chain;
  // Quiet window: no hostiles, no fire — nothing can refresh the chain.
  state.enemies = [];
  state.toSpawn = 0;
  state.betweenWaves = 0;
  const idle = createScriptedInput();
  for (let i = 0; i < Math.round(2.5 / DT); i += 1) stepWorld(state, DT, idle);
  if (state.chain !== 0 || state.chainTimer !== 0) {
    fail('chain-expires', { chain: state.chain, chainTimer: state.chainTimer });
  }
  ok('chain-expires', { wasChain: chainAtBuild, chain: state.chain });
}

// ── 3. A Core hit breaks the chain as well as the combo ────────────────────
{
  const state = createWorld(seed + 2, sfx);
  startGame(state);
  state.toSpawn = 0;
  state.enemies = [];
  state.chain = 4;
  state.chainTimer = 1.2;
  state.combo = 12;
  spawnEnemyAt(state, 'cinder', CORE.x - 40, CORE.y);
  const input = createScriptedInput();
  for (let i = 0; i < 120 && state.screen === 'play'; i += 1) stepWorld(state, DT, input);
  if (state.chain !== 0 || state.combo !== 0 || state.shields !== 2) {
    fail('core-hit-breaks-chain', { chain: state.chain, combo: state.combo, shields: state.shields });
  }
  ok('core-hit-breaks-chain', { shields: state.shields, screen: state.screen });
}

// ── 4. The full autopilot run still reaches game over ──────────────────────
{
  const state = createWorld(seed, sfx);
  startGame(state);
  const input = createScriptedInput();
  let seconds = 0;
  let maxWave = 1;
  while (state.screen === 'play' && seconds < 240) {
    autopilot(state, input);
    stepWorld(state, DT, input);
    input.endFrame();
    seconds += DT;
    maxWave = Math.max(maxWave, state.wave);
  }
  if (state.screen !== 'over') fail('autopilot-game-over', { screen: state.screen, seconds: +seconds.toFixed(1) });
  ok('autopilot-game-over', {
    seconds: +seconds.toFixed(1), score: state.score, kills: state.kills,
    maxWave, shields: state.shields, bestChain: state.bestChain,
  });
}

console.log(JSON.stringify({ check: 'sim', status: 'done', seed }));

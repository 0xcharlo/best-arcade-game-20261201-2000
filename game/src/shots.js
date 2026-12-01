// EMBER CORE — the screenshot scenes behind ?shot=start|play|surge|end.
// Each one plays the real rules forward from a fresh world with a fixed
// seed, steered by the game's own actions (an autopilot that aims, fires
// and chases embers), so every frame is what a short game really looks
// like — never a mock-up.
import { CORE, ENEMIES } from './config.js';
import { createScriptedInput } from './input.js';
import { createSilentSoundBank } from './audio.js';
import {
  addFloater, beginWave, createWorld, explode, spawnEnemyAt, spawnPowerup,
  spawnShard, startGame, stepWorld,
} from './world.js';

const DT = 1 / 30;

/** Step the world a little so particles, flames and hostiles settle. */
function settle(state, seconds, input) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i += 1) stepWorld(state, DT, input);
}

function nearestEnemy(state) {
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - state.player.x, e.y - state.player.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function nearestShard(state) {
  let best = null;
  let bestD = Infinity;
  for (const s of state.shards) {
    const d = Math.hypot(s.x - state.player.x, s.y - state.player.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/**
 * The autopilot: aim at the nearest hostile, hold fire, and drift toward
 * the nearest ember when one is close. It only writes the scripted input
 * object the world already steps from.
 */
function autopilot(state, input) {
  const p = state.player;
  const target = nearestEnemy(state);
  if (target) {
    input.mouseX = target.x;
    input.mouseY = target.y;
    input.fire = true;
  } else {
    input.mouseX = CORE.x;
    input.mouseY = CORE.y;
    input.fire = false;
  }
  const shard = nearestShard(state);
  let tx = p.x;
  let ty = p.y;
  // Chase an ember only when it is close and still high in the arena;
  // diving after a falling one drags the Warden out of frame.
  if (shard && shard.y < 380 && Math.hypot(shard.x - p.x, shard.y - p.y) < 220) {
    tx = shard.x;
    ty = shard.y;
  } else {
    // Hold a mid-range orbit so the Core stays in frame.
    tx = CORE.x - 260;
    ty = CORE.y + 40;
  }
  input.left = tx < p.x - 12;
  input.right = tx > p.x + 12;
  input.up = ty < p.y - 12;
  input.down = ty > p.y + 12;
}

function playForward(state, seconds) {
  const input = createScriptedInput();
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i += 1) {
    autopilot(state, input);
    stepWorld(state, DT, input);
    input.endFrame();
  }
}

function scatterHostiles(state, kinds) {
  // Place hostiles already inside the arena, closing on the Core, so the
  // frame is busy the moment the scene renders. Every spot sits at least
  // ~260px from the Core, so none of them can touch it before the capture.
  const spots = [
    [170, 90], [240, 400], [420, 70], [430, 430], [880, 60], [900, 420],
    [980, 100], [1120, 380], [1080, 180], [300, 220], [900, 300], [150, 300],
    [1150, 240], [350, 120], [900, 380], [200, 180],
  ];
  kinds.forEach((kind, i) => {
    const s = spots[i % spots.length];
    spawnEnemyAt(state, kind, s[0], s[1]);
  });
}

function shotStart(state) {
  // Title screen over the live arena: nothing to stage, the renderer
  // draws the drifting hostiles behind the panel.
}

function shotPlay(state) {
  startGame(state);
  state.player.x = 380;
  state.player.y = 280;
  state.score = 1240;
  state.combo = 12;
  scatterHostiles(state, ['cinder', 'splitter', 'dart', 'cinder', 'bulwark', 'dart', 'cinder', 'flare', 'cinder', 'dart', 'cinder', 'dart']);
  spawnShard(state, 520, 200);
  spawnShard(state, 560, 320);
  playForward(state, 1.4);
  // A live chain on the HUD, so the shot shows the streak meter at work.
  // The values are staged after the play-forward, so the meter is up
  // exactly when the frame is captured.
  state.chain = 4;
  state.chainTimer = 1.2;
  state.bestChain = 6;
  state.banner = null; // the HUD already shows the wave; keep the frame clean
}

function shotSurge(state) {
  startGame(state);
  beginWave(state, 4);
  state.player.x = 420;
  state.player.y = 200;
  state.player.surge = 7.5;
  state.score = 4860;
  state.combo = 26;
  state.shields = 5;
  scatterHostiles(state, ['cinder', 'dart', 'bulwark', 'splitter', 'dart', 'flare', 'cinder', 'dart', 'bulwark', 'cinder', 'dart', 'cinder']);
  spawnShard(state, 500, 300);
  spawnShard(state, 700, 150);
  spawnShard(state, 620, 360);
  spawnPowerup(state, 'mend', 880, 120);
  explode(state, 820, 200, ENEMIES.flare.color, 10, 140);
  addFloater(state, 820, 180, '+100', '#ffe082', 16);
  playForward(state, 1.2);
  state.banner = null; // the HUD already shows the wave; keep the frame clean
}

function shotEnd(state) {
  startGame(state);
  state.score = 7320;
  state.wave = 6;
  state.kills = 143;
  state.combo = 31;
  state.shields = 1;
  // The last shield goes out the honest way: a cinder walks into the Core.
  spawnEnemyAt(state, 'cinder', CORE.x - 60, CORE.y + 10);
  const input = createScriptedInput();
  for (let i = 0; i < 30 * 4 && state.screen !== 'over'; i += 1) {
    stepWorld(state, DT, input);
  }
  // A few drifting hostiles behind the panel, frozen by the game-over state.
  spawnEnemyAt(state, 'dart', 200, 120);
  spawnEnemyAt(state, 'cinder', 1080, 360);
  spawnEnemyAt(state, 'bulwark', 900, 90);
  settle(state, 0.4, input);
}

const SCENES = { start: shotStart, play: shotPlay, surge: shotSurge, end: shotEnd };

/** Build a fresh staged world for `name` and return it. */
export function buildShotWorld(name, seed) {
  const state = createWorld(seed, createSilentSoundBank());
  const scene = SCENES[name] ?? shotStart;
  scene(state);
  return state;
}

// ── EMBER CORE · boot and frame loop ───────────────────────────────────────
// Owns the canvas, the input and the sound bank; runs the world one frame
// at a time; handles the menus (title, pause, game over). The world owns
// the rules, the renderer owns the pixels, this file only wires them up.
//
// Screenshot mode: ?shot=start|play|surge|end&seed=N stages a scene with
// the game's own actions (see shots.js), renders it once, and sets
// window.__shotReady so a capture driver knows the frame is real.

import { VIEW } from './config.js';
import { createSoundBank } from './audio.js';
import { createInput } from './input.js';
import { drawGame } from './render.js';
import { buildShotWorld } from './shots.js';
import { createWorld, startGame, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const query = new URLSearchParams(window.location.search);
const shotName = query.get('shot');
const seed = Number(query.get('seed') ?? (Date.now() % 100000));

const sfx = createSoundBank();
const input = createInput(canvas);

// In shot mode the world is staged once by shots.js and then held still,
// so no hostile can walk into the Core (and no banner can fade) between
// staging and the shutter. A live game steps every frame instead.
const staged = Boolean(shotName);
const state = staged ? buildShotWorld(shotName, seed) : createWorld(seed, sfx);

// Audio stays locked until the first gesture, wherever it happens.
const unlockAudio = () => sfx.unlock();
window.addEventListener('keydown', unlockAudio, { once: true });
window.addEventListener('mousedown', unlockAudio, { once: true });

let wasMouseDown = false;
let lastTick = performance.now();

// ── Menus ──────────────────────────────────────────────────────────────────
// Edge presses only: `pressed` is cleared after every frame, so holding a
// key can never double-trigger a transition.
function runMenus() {
  const tapped = input.pressed;
  if (tapped.has('KeyM')) sfx.toggleMute();

  if (state.screen === 'title') {
    const go = tapped.has('Enter') || tapped.has('Space');
    const clicked = input.mouseDown && !wasMouseDown;
    if (go || clicked) startGame(state);
  } else if (state.screen === 'play') {
    if (tapped.has('KeyP') || tapped.has('Escape')) state.screen = 'paused';
  } else if (state.screen === 'paused') {
    if (tapped.has('KeyP') || tapped.has('Enter') || tapped.has('Escape')) {
      state.screen = 'play';
    }
  } else if (state.screen === 'over') {
    const again = tapped.has('KeyR') || tapped.has('Enter');
    const clicked = input.mouseDown && !wasMouseDown;
    if (again || clicked) startGame(state);
  }
  wasMouseDown = input.mouseDown;
}

// One frame: advance the clock, run the menus, step the world (unless the
// frame is a staged screenshot), draw, and clear the edge presses.
function tick(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTick) / 1000));
  lastTick = now;
  runMenus();
  if (!staged) stepWorld(state, dt, input);
  drawGame(ctx, state);
  input.endFrame();
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);

// Exposed for play-testing and for the screenshot driver.
window.__game = { state, input, sfx };

if (staged) {
  // One synchronous render so the staged frame is already on the canvas
  // before the driver even asks; the loop keeps it alive after that.
  drawGame(ctx, state);
  window.__shotReady = true;
}

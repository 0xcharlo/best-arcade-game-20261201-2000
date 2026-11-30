// EMBER CORE — boot and frame loop. One job: own the canvas, the input and
// the sound bank, run the world one frame at a time, and handle the menus
// (title, pause, game over). The world owns the rules; the renderer owns
// the pixels.
//
// Screenshot mode: ?shot=start|play|surge|end&seed=N stages a scene with
// the game's own actions (see shots.js), renders it, and sets
// window.__shotReady so a capture driver knows the frame is real.
import { VIEW } from './config.js';
import { createSoundBank } from './audio.js';
import { createInput } from './input.js';
import { drawGame } from './render.js';
import { buildShotWorld } from './shots.js';
import { createWorld, startGame, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? (Date.now() % 100000));

const sfx = createSoundBank();
const input = createInput(canvas);
const state = shotName ? buildShotWorld(shotName, seed) : createWorld(seed, sfx);

// Unlock audio on the first gesture, wherever it happens.
const unlock = () => sfx.unlock();
window.addEventListener('keydown', unlock, { once: true });
window.addEventListener('mousedown', unlock, { once: true });

let last = performance.now();
let prevMouseDown = false;
// In shot mode the staged frame is the capture: the world is built once by
// shots.js and then held still, so no hostile can walk into the Core (or a
// banner fade) between staging and the shutter.
const frozen = Boolean(shotName);

function handleMenus() {
  const pressed = input.pressed;
  if (pressed.has('KeyM')) sfx.toggleMute();
  if (state.screen === 'title') {
    if (pressed.has('Enter') || pressed.has('Space') || (input.mouseDown && !prevMouseDown)) {
      startGame(state);
    }
  } else if (state.screen === 'play') {
    if (pressed.has('KeyP') || pressed.has('Escape')) state.screen = 'paused';
  } else if (state.screen === 'paused') {
    if (pressed.has('KeyP') || pressed.has('Enter') || pressed.has('Escape')) state.screen = 'play';
  } else if (state.screen === 'over') {
    if (pressed.has('KeyR') || pressed.has('Enter') || (input.mouseDown && !prevMouseDown)) {
      startGame(state);
    }
  }
  prevMouseDown = input.mouseDown;
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  handleMenus();
  if (!frozen) stepWorld(state, dt, input);
  drawGame(ctx, state);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Exposed for play-testing and for the screenshot driver.
window.__game = { state, input, sfx };
if (shotName) {
  // One synchronous render so the staged frame is on the canvas before
  // the driver even asks; the loop keeps it alive after that.
  drawGame(ctx, state);
  window.__shotReady = true;
}

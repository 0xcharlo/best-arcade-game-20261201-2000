// ── EMBER CORE · input ─────────────────────────────────────────────────────
// One job: turn DOM events into a plain per-frame snapshot the world steps
// from — which direction keys are held, where the mouse aims, whether the
// Warden is firing, and which keys were pressed since the last frame
// (the menus eat those; the world never sees them twice).
//
// The canvas is always 1280×480 in game coordinates, however big it is
// drawn on screen, so mouse positions are scaled through its bounding box.

// Direction keys, in both WASD and arrow flavours.
const DIRECTIONS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

// Keys the page must not scroll or activate while the game has focus.
const SWALLOWED = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

export function createInput(canvas) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
    mouseX: 640,
    mouseY: 180,
    mouseDown: false,
    pressed: new Set(),
  };

  let spaceDown = false;

  // Fire while the mouse button is down or Space is held.
  const refreshFire = () => {
    input.fire = input.mouseDown || spaceDown;
  };

  // Client (screen) coordinates -> game coordinates.
  const toGamePoint = (clientX, clientY) => {
    const box = canvas.getBoundingClientRect();
    return {
      x: ((clientX - box.left) / box.width) * 1280,
      y: ((clientY - box.top) / box.height) * 480,
    };
  };

  window.addEventListener('keydown', (event) => {
    const dir = DIRECTIONS[event.code];
    if (dir) input[dir] = true;
    if (event.code === 'Space') {
      spaceDown = true;
      refreshFire();
    }
    // Edge presses, once per physical press — the main loop clears the
    // set after every frame, so a held key never re-triggers a menu.
    if (!event.repeat) input.pressed.add(event.code);
    if (SWALLOWED.includes(event.code)) event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    const dir = DIRECTIONS[event.code];
    if (dir) input[dir] = false;
    if (event.code === 'Space') {
      spaceDown = false;
      refreshFire();
    }
  });

  // Losing focus must never leave the Warden flying or firing on its own,
  // and a key pressed at that moment must not fire a menu when focus returns.
  window.addEventListener('blur', () => {
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
    input.mouseDown = false;
    spaceDown = false;
    input.pressed.clear();
    refreshFire();
  });

  canvas.addEventListener('mousemove', (event) => {
    const point = toGamePoint(event.clientX, event.clientY);
    input.mouseX = point.x;
    input.mouseY = point.y;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return; // left button only
    const point = toGamePoint(event.clientX, event.clientY);
    input.mouseX = point.x;
    input.mouseY = point.y;
    input.mouseDown = true;
    refreshFire();
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button !== 0) return;
    input.mouseDown = false;
    refreshFire();
  });

  // Called by the main loop after each step so edge presses fire once.
  input.endFrame = () => {
    input.pressed.clear();
  };

  return input;
}

// A scripted input with the same shape as the live one, driven by a scene
// instead of the keyboard — the autopilot in shots.js writes into this.
export function createScriptedInput() {
  const scripted = {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
    mouseX: 640,
    mouseY: 180,
    mouseDown: false,
    pressed: new Set(),
    endFrame() {
      this.pressed.clear();
    },
  };
  return scripted;
}

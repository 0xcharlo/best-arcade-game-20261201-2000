// Keyboard and mouse state for EMBER CORE. One job: turn DOM events into a
// plain per-frame snapshot the world steps from — held keys, aim point,
// firing, and the keys pressed since the last frame (menus consume those).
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

  let spaceHeld = false;
  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };

  const syncFire = () => {
    input.fire = input.mouseDown || spaceHeld;
  };

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 480,
    };
  }

  window.addEventListener('keydown', (event) => {
    const mapped = KEYMAP[event.code];
    if (mapped) input[mapped] = true;
    if (event.code === 'Space') {
      spaceHeld = true;
      syncFire();
    }
    if (!event.repeat) input.pressed.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    const mapped = KEYMAP[event.code];
    if (mapped) input[mapped] = false;
    if (event.code === 'Space') {
      spaceHeld = false;
      syncFire();
    }
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
    input.mouseDown = false;
    spaceHeld = false;
    syncFire();
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event.clientX, event.clientY);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const p = canvasPoint(event.clientX, event.clientY);
    input.mouseX = p.x;
    input.mouseY = p.y;
    input.mouseDown = true;
    syncFire();
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button !== 0) return;
    input.mouseDown = false;
    syncFire();
  });

  // Called by the main loop after each step so edge presses fire once.
  input.endFrame = () => {
    input.pressed.clear();
  };

  return input;
}

// A scripted input for the screenshot scenes: same shape as the live one,
// driven by the scene instead of the keyboard.
export function createScriptedInput() {
  return {
    up: false, down: false, left: false, right: false,
    fire: false, mouseX: 640, mouseY: 180, mouseDown: false,
    pressed: new Set(),
    endFrame() { this.pressed.clear(); },
  };
}

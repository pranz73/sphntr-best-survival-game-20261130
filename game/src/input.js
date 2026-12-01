// Keyboard + mouse input. Keys are tracked as a live set; the game polls
// it each frame. Mouse clicks are queued as world-space actions.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
  let anyKey = null; // last key pressed, consumed by menus

  const keymap = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyE: 'gather',
    KeyQ: 'eat',
    Space: 'attack',
    Enter: 'confirm',
    Digit1: 'build1', Digit2: 'build2', Digit3: 'build3',
    KeyB: 'buildMenu',
    KeyM: 'mute',
  };

  function onKeyDown(e) {
    const action = keymap[e.code];
    if (action) {
      if (['up', 'down', 'left', 'right', 'Space'].includes(action)) e.preventDefault();
      if (!e.repeat) anyKey = action;
      keys.add(action);
    }
  }
  function onKeyUp(e) {
    const action = keymap[e.code];
    if (action) keys.delete(action);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    keys,
    mouse,
    takeAnyKey() {
      const k = anyKey;
      anyKey = null;
      return k;
    },
    peekAnyKey() { return anyKey; },
    takeClick() {
      const c = mouse.clicked;
      mouse.clicked = false;
      return c ? { x: mouse.clickX, y: mouse.clickY } : null;
    },
    isDown(action) { return keys.has(action); },
  };
}

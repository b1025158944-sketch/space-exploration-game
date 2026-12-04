// Keyboard and mouse: WASD or arrows to thrust and turn, E to scan, P or
// Escape to pause, Space or Enter to confirm, and the mouse — hold the
// button to thrust toward the cursor, click a nearby site to scan it.
// The game reads this once per frame and clears the one-shot actions.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;
  let clicked = null;

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'escape') actions |= ACTION_PAUSE;
    if (key === 'e') actions |= ACTION_SCAN;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
  });

  canvas.addEventListener('mousedown', (event) => {
    mouseDown = true;
    mouseX = event.clientX;
    mouseY = event.clientY;
    clicked = { x: event.clientX, y: event.clientY };
  });
  window.addEventListener('mouseup', () => {
    mouseDown = false;
  });
  window.addEventListener('mousemove', (event) => {
    mouseX = event.clientX;
    mouseY = event.clientY;
  });

  const held = (...names) => names.some((name) => keys.has(name));

  return {
    /** One-shot actions since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Steering for this frame: thrust 0..1, turn -1..1, target heading or null. */
    steering() {
      const turn = (held('a', 'arrowleft') ? -1 : 0) + (held('d', 'arrowright') ? 1 : 0);
      const thrust = held('w', 'arrowup') ? 1 : 0;
      return { thrust, turn, targetAngle: null };
    },
    /** The mouse position in page pixels, and whether the button is held. */
    mouse() {
      return { down: mouseDown, x: mouseX, y: mouseY };
    },
    /** The last click since the previous call, or null. */
    takeClick() {
      const click = clicked;
      clicked = null;
      return click;
    },
  };
}

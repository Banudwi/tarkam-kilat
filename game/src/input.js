// Keyboard, mouse and touch input. Held keys give a movement direction;
// one-shot presses (kick, pause, help, restart, mute) are queued as bit
// flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice. Pointer hits are recorded at pointerdown
// time as a one-shot position: a fast click is down and up before the next
// frame runs, so reading the pointer's live state in the frame would miss
// it (lesson from the space game: hit-test the recorded position, never
// the pointer state at frame time).

export const ACTION_KICK = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HELP = 4;
export const ACTION_RESTART = 8;
export const ACTION_MUTE = 16;
export const ACTION_CONFIRM = 32;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const KICK_KEYS = new Set(['Space']);
const CONFIRM_KEYS = new Set(['Enter']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const HELP_KEYS = new Set(['KeyH']);
const RESTART_KEYS = new Set(['KeyR']);
const MUTE_KEYS = new Set(['KeyM']);

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, sprint: false };
  let actions = 0;
  // The mouse position in logical canvas coordinates, updated on move.
  let mouseX = 480;
  let mouseY = 292;
  // One-shot pointerdown positions (canvas coordinates), consumed by the loop.
  const pointerHits = [];
  // Touch drag: the vector from drag start to current finger, in canvas px.
  let drag = null;
  // Kick held state: Space key, mouse button on the canvas, or the on-screen
  // touch kick button. The loop reads it every frame to charge the kick.
  let kickHeld = false;
  let kickButtonHeld = false;

  function toCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 960,
      y: ((clientY - rect.top) / rect.height) * 540,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.sprint = true;
    else if (KICK_KEYS.has(event.code)) { if (!event.repeat) { actions |= ACTION_KICK; kickHeld = true; } }
    else if (CONFIRM_KEYS.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE_KEYS.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (HELP_KEYS.has(event.code)) { if (!event.repeat) actions |= ACTION_HELP; }
    else if (RESTART_KEYS.has(event.code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (MUTE_KEYS.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.sprint = false;
    else if (KICK_KEYS.has(event.code)) kickHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.sprint = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toCanvas(event.clientX, event.clientY);
    mouseX = p.x;
    mouseY = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toCanvas(event.clientX, event.clientY);
    mouseX = p.x;
    mouseY = p.y;
    pointerHits.push(p);
    if (event.pointerType === 'touch') {
      drag = { startX: p.x, startY: p.y, x: p.x, y: p.y };
    } else {
      // Mouse down on the pitch = hold to charge a kick toward the mouse.
      kickHeld = true;
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch') drag = null;
    else kickHeld = false;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  return {
    /** Normalised movement vector (-1..1 on each axis) from keys or touch drag. */
    moveVector() {
      if (drag) {
        const dx = drag.x - drag.startX;
        const dy = drag.y - drag.startY;
        const len = Math.hypot(dx, dy);
        if (len > 14) return { x: dx / len, y: dy / len };
        return { x: 0, y: 0 };
      }
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprinting() { return held.sprint; },
    /** True while the player is holding the kick (Space / mouse / touch button). */
    kickHeld() { return kickHeld || kickButtonHeld; },
    /** The on-screen touch kick button calls this on down/up. */
    setKickButtonHeld(value) { kickButtonHeld = value; },
    mouse() { return { x: mouseX, y: mouseY }; },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** One-shot pointerdown positions since the last call (canvas coords). */
    takePointerHits() {
      const hits = pointerHits.slice();
      pointerHits.length = 0;
      return hits;
    },
    /** Queue a kick (used by the on-screen touch kick button). */
    queueKick() { actions |= ACTION_KICK; },
    /** The touch drag is moving the player right now. */
    touchActive() { return drag !== null; },
  };
}

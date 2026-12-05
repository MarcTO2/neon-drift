const BLOCKED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const STICK_RADIUS = 55;

/** Unified keyboard, mouse and touch (virtual joystick) input. */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false };
    this.usingTouch = false;
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.dashTap = false;

    addEventListener('keydown', (e) => {
      if (BLOCKED.has(e.code) && e.target === document.body) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });

    canvas.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.usingTouch = false;
    });
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) this.mouse.down = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const opts = { passive: false };
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.usingTouch = true;
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth / 2 && this.stick.id === null) {
          this.stick = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY };
        } else {
          this.dashTap = true;
        }
      }
    }, opts);
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) {
          this.stick.x = t.clientX;
          this.stick.y = t.clientY;
        }
      }
    }, opts);
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) this.stick.id = null;
      }
    };
    canvas.addEventListener('touchend', end);
    canvas.addEventListener('touchcancel', end);
  }

  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  wasPressed(...codes) { return codes.some((c) => this.pressed.has(c)); }

  /** Movement intent as a vector of length <= 1. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1;
    if (this.down('KeyD', 'ArrowRight')) x += 1;
    if (this.down('KeyW', 'ArrowUp', 'KeyZ')) y -= 1;
    if (this.down('KeyS', 'ArrowDown')) y += 1;
    if (this.stick.id !== null) {
      x = (this.stick.x - this.stick.ox) / STICK_RADIUS;
      y = (this.stick.y - this.stick.oy) / STICK_RADIUS;
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  endFrame() {
    this.pressed.clear();
    this.dashTap = false;
  }
}

export { STICK_RADIUS };

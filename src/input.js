const BLOCKED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const STICK_RADIUS = 55;
const DEADZONE = 0.22;
// Standard gamepad mapping: 0 A, 1 B, 4 LB, 5 RB, 6 LT, 7 RT, 9 Start, 12-15 D-pad
const PAD_EDGE_BUTTONS = [0, 1, 4, 9, 12, 13, 14, 15];
const dz = (v) => (Math.abs(v) < DEADZONE ? 0 : v);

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
    this.usingPad = false;
    this.pad = null;
    this.padPrev = [];

    addEventListener('gamepadconnected', () => { this.usingPad = true; });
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
      this.usingPad = false;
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

  /** Poll the first connected gamepad. Call once per frame before reading input. */
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(pads).find((p) => p && p.connected);
    if (!gp) { this.pad = null; return; }
    const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const axes = gp.axes;
    this.pad = {
      lx: dz(axes[0] || 0), ly: dz(axes[1] || 0),
      rx: dz(axes[2] || 0), ry: dz(axes[3] || 0),
      fire: btn(7) || btn(5),
    };
    for (const i of PAD_EDGE_BUTTONS) {
      const now = btn(i);
      if (now && !this.padPrev[i]) this.pressed.add(`Pad${i}`);
      this.padPrev[i] = now;
    }
    const active = this.pad.lx || this.pad.ly || this.pad.rx || this.pad.ry || gp.buttons.some((b) => b.pressed);
    if (active) { this.usingPad = true; this.usingTouch = false; }
  }

  /** Right-stick aim angle, or null when the stick is centred. */
  padAim() {
    if (!this.pad) return null;
    const { rx, ry } = this.pad;
    return Math.hypot(rx, ry) > 0.35 ? Math.atan2(ry, rx) : null;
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
    if (this.pad && (this.pad.lx || this.pad.ly)) {
      x = this.pad.lx;
      y = this.pad.ly;
    }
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

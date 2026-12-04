// Unified input: keyboard + mouse, gamepad, touch (fed by ui/touch.js) and simulated input (tests).
// Buttons are latched so a press is seen by exactly one simulation tick even at 30/120 fps.
import { clamp } from './math.js';

export const BUTTONS = ['attack', 'jump', 'dodge', 'lantern', 'lens', 'swap', 'lock', 'context', 'pause', 'recenter', 'tonic', 'hint', 'map'];

const KEYMAP = {
  KeyJ: 'attack', Space: 'jump', KeyK: 'dodge', ControlLeft: 'dodge', KeyL: 'lantern', KeyI: 'lens', KeyF: 'lens',
  KeyX: 'swap', Tab: 'lock', KeyE: 'context', Escape: 'pause', KeyP: 'pause', KeyV: 'recenter', KeyH: 'tonic', KeyG: 'hint', KeyM: 'map',
};
const MENU_KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', Space: 'confirm', Escape: 'back', Backspace: 'back', KeyQ: 'tabL', KeyE: 'tabR',
};
// Standard gamepad mapping.
const PADMAP = { 0: 'jump', 1: 'dodge', 2: 'attack', 3: 'context', 4: 'lock', 5: 'lantern', 9: 'pause', 8: 'map', 11: 'recenter', 12: 'hint', 13: 'tonic', 14: 'swap', 15: 'swap' };

export class Input {
  constructor() {
    this.btn = {};
    for (const b of BUTTONS) this.btn[b] = { src: new Set(), down: false, pressed: false, released: false, heldTicks: 0 };
    this.move = { x: 0, y: 0, mag: 0 };
    this.sneak = false;
    this.camDX = 0; this.camDY = 0;      // accumulated radians to consume (already scaled)
    this.camRateX = 0; this.camRateY = 0; // stick rates (unit/s)
    this.device = 'touch';
    this.padType = 'xbox';
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0, active: false };
    this.sim = { x: 0, y: 0, active: false, sneak: false };
    this.mode = 'game';           // 'game' | 'menu'
    this.menuHandler = null;      // fn(evt)
    this.deviceListeners = [];
    this.settings = { camSens: 1, invertX: false, invertY: false };
    this.pointerLocked = false;
    this.canvas = null;
    this.padPrev = [];
    this.padAxesPrevNav = { x: 0, y: 0, t: 0 };
    this.lensTrigger = false; this.sneakTrigger = false;
    this.padSeen = false;
    this.suppressUntilRelease = new Set();
  }

  attach(canvas) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => this._key(e, true));
    window.addEventListener('keyup', (e) => this._key(e, false));
    window.addEventListener('blur', () => this.releaseAll());
    canvas.addEventListener('mousedown', (e) => this._mouse(e, true));
    window.addEventListener('mouseup', (e) => this._mouse(e, false));
    window.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      const s = 0.0024 * this.settings.camSens;
      this.camDX += e.movementX * s;
      this.camDY += e.movementY * s;
      this.setDevice('keyboard');
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.pointerLocked = document.pointerLockElement === canvas; });
    window.addEventListener('gamepadconnected', (e) => { this.padSeen = true; this._detectPad(e.gamepad); });
  }

  _detectPad(gp) {
    const id = (gp && gp.id || '').toLowerCase();
    this.padType = /054c|playstation|dualsense|dualshock|wireless controller/.test(id) ? 'ps' : 'xbox';
  }

  onDevice(fn) { this.deviceListeners.push(fn); }
  setDevice(d) {
    if (this.device === d) return;
    this.device = d;
    for (const fn of this.deviceListeners) fn(d);
  }

  press(name, src = 'x') {
    const b = this.btn[name]; if (!b) return;
    if (b.src.has(src)) return;
    b.src.add(src);
    if (!b.down) { b.down = true; b.pressed = true; b.heldTicks = 0; }
  }
  release(name, src = 'x') {
    const b = this.btn[name]; if (!b) return;
    if (!b.src.delete(src)) return;
    if (b.src.size === 0 && b.down) { b.down = false; b.released = true; }
  }
  releaseAll() {
    for (const k in this.btn) { const b = this.btn[k]; if (b.down) { b.released = true; } b.down = false; b.src.clear(); }
    this.keys.clear();
    this.touchMove.active = false; this.touchMove.x = this.touchMove.y = 0;
  }
  pressed(name) { return this.btn[name].pressed; }
  released(name) { return this.btn[name].released; }
  held(name) { return this.btn[name].down; }
  heldTime(name) { return this.btn[name].heldTicks / 60; }
  consume(name) { this.btn[name].pressed = false; }

  // Called once at the end of every simulation tick.
  endTick() {
    for (const k in this.btn) {
      const b = this.btn[k];
      b.pressed = false; b.released = false;
      if (b.down) b.heldTicks++;
    }
  }

  menuEvent(evt) { if (this.menuHandler) this.menuHandler(evt); }

  _key(e, down) {
    const code = e.code;
    // Never let the page scroll or Tab away.
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(code)) {
      if (!(e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))) e.preventDefault();
    }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (down && e.repeat) {
      if (this.mode === 'menu' && MENU_KEYS[code] && ['up', 'down', 'left', 'right'].includes(MENU_KEYS[code])) this.menuEvent(MENU_KEYS[code]);
      return;
    }
    this.setDevice('keyboard');
    if (down) this.keys.add(code); else this.keys.delete(code);
    if (this.mode === 'menu') {
      if (down && MENU_KEYS[code]) this.menuEvent(MENU_KEYS[code]);
      if (down && (code === 'KeyP')) this.menuEvent('back');
      return;
    }
    const a = KEYMAP[code];
    if (a) { if (down) this.press(a, 'k:' + code); else this.release(a, 'k:' + code); }
  }

  _mouse(e, down) {
    if (this.mode === 'menu') return;
    if (e.target !== this.canvas && down) return;
    this.setDevice('keyboard');
    if (down && !this.pointerLocked && e.button === 0 && this.canvas.requestPointerLock && !this.noPointerLock) {
      try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* ignore */ }
      return;
    }
    const map = { 0: 'attack', 1: 'lock', 2: 'lantern' };
    const a = map[e.button];
    if (!a) return;
    if (down) this.press(a, 'm' + e.button); else this.release(a, 'm' + e.button);
  }

  // Per-frame poll: gamepads + combine move vectors.
  poll(dt) {
    let mx = 0, my = 0, best = 0, sneak = false;
    // Keyboard
    if (this.mode === 'game') {
      const k = this.keys;
      let kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      let ky = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      if (kx || ky) { const l = Math.hypot(kx, ky); mx = kx / l; my = ky / l; best = 1; }
      if (k.has('ShiftLeft') || k.has('ShiftRight')) sneak = true;
      const rot = (k.has('KeyC') ? 1 : 0) - (k.has('KeyZ') ? 1 : 0);
      if (rot) this.camDX += rot * 2.2 * dt * this.settings.camSens;
    }
    // Gamepad
    this.camRateX = 0; this.camRateY = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (!gp || !gp.connected) continue;
      const prev = this.padPrev[i] || (this.padPrev[i] = []);
      let active = false;
      const ax = (n) => gp.axes[n] || 0;
      const dz = (x, y, d) => { const l = Math.hypot(x, y); if (l < d) return [0, 0, 0]; const s = Math.min(1, (l - d) / (1 - d)); return [x / l * s, y / l * s, s]; };
      const [lx, ly, lm] = dz(ax(0), ax(1), 0.18);
      const [rx, ry, rm] = dz(ax(2), ax(3), 0.15);
      if (lm > 0 || rm > 0) active = true;
      for (let b = 0; b < gp.buttons.length; b++) {
        const v = gp.buttons[b] ? gp.buttons[b].value : 0;
        const isDown = gp.buttons[b] && (gp.buttons[b].pressed || v > 0.35);
        if (isDown && !prev[b]) { active = true; this._padButton(b, true); }
        if (!isDown && prev[b]) this._padButton(b, false);
        prev[b] = isDown;
      }
      if (active) { this._detectPad(gp); this.setDevice('gamepad'); }
      if (this.mode === 'game') {
        if (lm > best) { mx = lx; my = -ly; best = lm; if (lm < 0.5) sneak = true; }
        const lt = gp.buttons[6] ? gp.buttons[6].value || (gp.buttons[6].pressed ? 1 : 0) : 0;
        if (lt > 0.3) sneak = true;
        this.camRateX += rx; this.camRateY += ry;
      } else {
        // Menu navigation from stick with repeat.
        const nav = this.padAxesPrevNav;
        nav.t -= dt;
        const dir = Math.abs(ax(0)) > Math.abs(ax(1)) ? (ax(0) > 0.5 ? 'right' : ax(0) < -0.5 ? 'left' : null) : (ax(1) > 0.5 ? 'down' : ax(1) < -0.5 ? 'up' : null);
        if (dir && (dir !== nav.dir || nav.t <= 0)) { this.menuEvent(dir); nav.t = dir === nav.dir ? 0.12 : 0.35; }
        nav.dir = dir;
      }
    }
    // Touch joystick
    if (this.touchMove.active) {
      const tm = Math.hypot(this.touchMove.x, this.touchMove.y);
      if (tm > 0.08 && tm >= best * 0.99) {
        mx = this.touchMove.x; my = this.touchMove.y; best = Math.min(1, tm);
        sneak = tm < 0.5;
      }
    }
    // Simulated (tests)
    if (this.sim.active) {
      mx = this.sim.x; my = this.sim.y; best = Math.min(1, Math.hypot(mx, my)); sneak = this.sim.sneak || (best > 0 && best < 0.5);
    }
    const mag = Math.min(1, Math.hypot(mx, my));
    this.move.x = mag > 1 ? mx / mag : mx; this.move.y = mag > 1 ? my / mag : my; this.move.mag = mag;
    this.sneak = sneak || (this.sim.active && this.sim.sneak);
    // stick camera
    const s = this.settings.camSens;
    this.camDX += this.camRateX * 2.8 * s * dt;
    this.camDY += this.camRateY * 2.0 * s * dt;
  }

  _padButton(b, down) {
    if (this.mode === 'menu') {
      if (!down) return;
      const m = { 0: 'confirm', 1: 'back', 9: 'back', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 4: 'tabL', 5: 'tabR' }[b];
      if (m) this.menuEvent(m);
      return;
    }
    if (b === 7) { if (down) this.press('lens', 'p7'); else this.release('lens', 'p7'); return; }
    const a = PADMAP[b];
    if (!a) return;
    if (down) this.press(a, 'p' + b); else this.release(a, 'p' + b);
  }

  takeCamDelta() {
    let dx = this.camDX, dy = this.camDY;
    this.camDX = 0; this.camDY = 0;
    if (this.settings.invertX) dx = -dx;
    if (this.settings.invertY) dy = -dy;
    return [dx, dy];
  }

  setMode(m) {
    if (this.mode === m) return;
    this.mode = m;
    this.releaseAll();
    if (m === 'menu' && this.pointerLocked && document.exitPointerLock) document.exitPointerLock();
  }

  // ---- test helpers ----
  simMove(x, y, sneak = false) { this.sim.active = !!(x || y); this.sim.x = clamp(x, -1, 1); this.sim.y = clamp(y, -1, 1); this.sim.sneak = sneak; }
  simTap(name) { this.press(name, 'sim'); setTimeout(() => this.release(name, 'sim'), 50); }
  simHold(name, on) { if (on) this.press(name, 'sim'); else this.release(name, 'sim'); }
}

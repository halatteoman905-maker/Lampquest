// On-screen touch controls: floating joystick (left half), camera drag (right half, double-tap to
// recentre, tap an enemy to lock on), button cluster, context button and pause. Per-pointer tracking
// gives true multi-touch. Mirrored layout for left-handed play.
import { ICONS } from './icons.js';

const BTNS = [
  // id, action, size class, x (units from edge), y (units from bottom), label
  ['attack', 'attack', 'big', 1.95, 1.45, 'Attack'],
  ['jump', 'jump', '', 0.72, 0.85, 'Jump'],
  ['dodge', 'dodge', '', 3.3, 0.75, 'Dodge'],
  ['lantern', 'lantern', '', 0.72, 2.25, 'Lantern'],
  ['lens', 'lens', '', 1.95, 3.15, 'Lens'],
  ['swap', 'swap', 'small', 2.95, 3.55, ''],
  ['lock', 'lock', 'small', 0.72, 3.55, ''],
];

export class TouchControls {
  constructor(game, root) {
    this.game = game;
    this.input = game.input;
    this.el = document.createElement('div');
    this.el.id = 'touch';
    root.appendChild(this.el);
    this.buttons = {};
    this.pointers = new Map(); // pointerId -> {kind, ...}
    this.stick = null;
    this.mirror = false;
    this.lastTap = { t: 0, x: 0, y: 0 };
    for (const [id, action, cls, x, y, label] of BTNS) {
      const b = document.createElement('div');
      b.className = 'tbtn ' + cls;
      b.dataset.id = id;
      b.innerHTML = (ICONS[id] || '') + (label ? `<span class="lbl">${label}</span>` : '');
      b.dataset.x = x; b.dataset.y = y; b.dataset.action = action;
      this.el.appendChild(b);
      this.buttons[id] = b;
    }
    // context button
    const c = document.createElement('div');
    c.className = 'tbtn ctx hidden'; c.dataset.id = 'context'; c.dataset.action = 'context'; c.dataset.x = 3.55; c.dataset.y = 2.35;
    c.textContent = 'Talk';
    this.el.appendChild(c); this.buttons.context = c;
    // pause
    const p = document.createElement('div');
    p.className = 'tbtn pause'; p.dataset.id = 'pause'; p.dataset.action = 'pause';
    p.innerHTML = ICONS.pause;
    this.el.appendChild(p); this.buttons.pause = p;
    // stick visuals
    this.base = document.createElement('div'); this.base.className = 'stick-base hidden';
    this.knob = document.createElement('div'); this.knob.className = 'stick-knob hidden';
    this.el.appendChild(this.base); this.el.appendChild(this.knob);
    this.layout();
    const opts = { passive: false };
    this.el.addEventListener('pointerdown', (e) => this.down(e), opts);
    this.el.addEventListener('pointermove', (e) => this.move(e), opts);
    this.el.addEventListener('pointerup', (e) => this.up(e), opts);
    this.el.addEventListener('pointercancel', (e) => this.up(e), opts);
    this.el.addEventListener('lostpointercapture', (e) => this.up(e), opts);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    game.input.onDevice((d) => this.updateVisibility());
    this.updateVisibility();
  }

  setMirror(m) { this.mirror = !!m; this.layout(); }

  layout() {
    for (const id in this.buttons) {
      const b = this.buttons[id];
      if (id === 'pause') continue;
      const x = parseFloat(b.dataset.x), y = parseFloat(b.dataset.y);
      const side = this.mirror ? 'left' : 'right';
      const other = this.mirror ? 'right' : 'left';
      b.style[other] = '';
      b.style[side] = `calc(var(--sa${side[0]}) + 18px + var(--u) * ${x})`;
      b.style.bottom = `calc(var(--sab) + 22px + var(--u) * ${y})`;
    }
    this.el.classList.toggle('mir', this.mirror);
  }

  updateVisibility() {
    const show = this.input.device === 'touch' && !this.hiddenByGame;
    this.el.classList.toggle('off', !show);
  }
  setHidden(h) { this.hiddenByGame = h; this.updateVisibility(); }

  setContext(label) {
    const c = this.buttons.context;
    if (!label) { c.classList.add('hidden'); return; }
    c.classList.remove('hidden');
    if (c.textContent !== label) c.textContent = label;
  }
  setLens(kind, hasBoth) {
    const b = this.buttons.lens;
    b.classList.toggle('hidden', !kind);
    if (kind && b.dataset.kind !== kind) { b.dataset.kind = kind; b.innerHTML = (kind === 'bloom' ? ICONS.bloom : ICONS.lens) + '<span class="lbl">' + (kind === 'bloom' ? 'Bloom' : 'Focus') + '</span>'; }
    this.buttons.swap.classList.toggle('hidden', !hasBoth);
  }
  setVisible(id, v) { const b = this.buttons[id]; if (b) b.classList.toggle('hidden', !v); }

  isLeftZone(x) { const half = window.innerWidth / 2; return this.mirror ? x > half : x < half; }

  down(e) {
    e.preventDefault();
    this.input.setDevice('touch');
    this.game.audio && this.game.audio.unlock();
    const t = e.target.closest ? e.target.closest('.tbtn') : null;
    try { this.el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (t && !t.classList.contains('hidden')) {
      const action = t.dataset.action;
      t.classList.add('down');
      this.pointers.set(e.pointerId, { kind: 'btn', el: t, action, x: e.clientX, y: e.clientY });
      if (action === 'pause') { this.game.togglePause && this.game.togglePause(); return; }
      this.input.press(action, 't' + e.pointerId);
      if (navigator.vibrate && this.game.settings && this.game.settings.haptics) navigator.vibrate(8);
      return;
    }
    if (this.isLeftZone(e.clientX) && !this.stick) {
      this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
      this.pointers.set(e.pointerId, { kind: 'stick' });
      this.base.style.left = e.clientX + 'px'; this.base.style.top = e.clientY + 'px';
      this.knob.style.left = e.clientX + 'px'; this.knob.style.top = e.clientY + 'px';
      this.base.classList.remove('hidden'); this.knob.classList.remove('hidden');
      this.input.touchMove.active = true; this.input.touchMove.x = 0; this.input.touchMove.y = 0;
      return;
    }
    this.pointers.set(e.pointerId, { kind: 'cam', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0 });
  }

  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    const sens = (this.game.settings ? this.game.settings.camSens : 1) * 0.0062;
    if (p.kind === 'stick' && this.stick) {
      let dx = e.clientX - this.stick.x0, dy = e.clientY - this.stick.y0;
      const R = 58; const d = Math.hypot(dx, dy);
      if (d > R * 1.6) { // drag the base along (floating stick)
        const k = (d - R * 1.6) / d; this.stick.x0 += dx * k; this.stick.y0 += dy * k;
        this.base.style.left = this.stick.x0 + 'px'; this.base.style.top = this.stick.y0 + 'px';
        dx = e.clientX - this.stick.x0; dy = e.clientY - this.stick.y0;
      }
      const dd = Math.min(R, Math.hypot(dx, dy)); const a = Math.atan2(dy, dx);
      const kx = Math.cos(a) * dd, ky = Math.sin(a) * dd;
      this.knob.style.left = (this.stick.x0 + kx) + 'px'; this.knob.style.top = (this.stick.y0 + ky) + 'px';
      const mag = dd / R;
      this.input.touchMove.x = Math.cos(a) * mag; this.input.touchMove.y = -Math.sin(a) * mag;
      this.knob.classList.toggle('sneak', mag > 0.12 && mag < 0.5);
      return;
    }
    if (p.kind === 'cam' || (p.kind === 'btn' && (p.action === 'lens' || p.action === 'lantern'))) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      p.moved = (p.moved || 0) + Math.abs(dx) + Math.abs(dy);
      if (p.kind === 'btn' && p.moved < 6) return;
      this.input.camDX += dx * sens; this.input.camDY += dy * sens * 0.8;
    }
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (p.kind === 'btn') {
      p.el.classList.remove('down');
      if (p.action !== 'pause') this.input.release(p.action, 't' + e.pointerId);
      return;
    }
    if (p.kind === 'stick') {
      this.stick = null;
      this.base.classList.add('hidden'); this.knob.classList.add('hidden');
      this.input.touchMove.active = false; this.input.touchMove.x = 0; this.input.touchMove.y = 0;
      return;
    }
    if (p.kind === 'cam') {
      const dt = performance.now() - p.t;
      if (dt < 260 && p.moved < 14) {
        const now = performance.now();
        if (now - this.lastTap.t < 320 && Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 60) {
          this.input.press('recenter', 'tap'); setTimeout(() => this.input.release('recenter', 'tap'), 40);
          this.lastTap.t = 0;
        } else {
          this.lastTap = { t: now, x: e.clientX, y: e.clientY };
          if (this.game.tapLock) this.game.tapLock(e.clientX, e.clientY);
        }
      }
    }
  }

  releaseAll() {
    for (const [id, p] of this.pointers) { if (p.kind === 'btn') p.el.classList.remove('down'); }
    this.pointers.clear(); this.stick = null;
    this.base.classList.add('hidden'); this.knob.classList.add('hidden');
  }
}

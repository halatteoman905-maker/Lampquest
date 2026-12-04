// In-engine cutscenes. A cutscene is an async script that uses the helpers below; every helper
// resolves immediately while skipping, so skipping simply runs the script to its end state.
import * as THREE from 'three';

export class CutsceneRunner {
  constructor(game) {
    this.game = game;
    this.waits = [];
    this.skipping = false;
    this.running = false;
    this.bars = document.createElement('div'); this.bars.className = 'letterbox hidden';
    this.bars.innerHTML = '<div class="lb top"></div><div class="lb bot"></div><button class="btn ghost skip-cut">Skip ▸▸</button>';
    document.body.appendChild(this.bars);
    this.bars.querySelector('.skip-cut').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.skip(); });
    this.camTween = null;
    this.endHooks = [];
  }

  async play(script, { skippable = true } = {}) {
    if (this.running) await new Promise((r) => { const iv = setInterval(() => { if (!this.running) { clearInterval(iv); r(); } }, 50); });
    const g = this.game;
    this.running = true; this.skipping = false;
    g.cutscene = true;
    g.input.releaseAll(); if (g.touch) g.touch.releaseAll();
    g.menus.sync();
    this.bars.classList.remove('hidden');
    this.bars.querySelector('.skip-cut').classList.toggle('hidden', !skippable);
    g.player.setLock && g.player.setLock(null);
    this.prevKey = g.input.menuHandler;
    try { await script(this); } catch (e) { console.error(e); }
    this.end();
  }

  end() {
    const g = this.game;
    for (const w of this.waits) w.resolve(); this.waits = [];
    for (const fn of this.endHooks.splice(0)) { try { fn(); } catch (e) { console.error(e); } }
    this.camTween = null; this.camera = null;
    this.running = false; this.skipping = false;
    g.cutscene = false;
    g.camRig.endCut();
    g.camRig.snapBehind(g.player.yaw);
    this.bars.classList.add('hidden');
    g.menus.sync();
    g.input.releaseAll();
  }

  abort() { if (this.running) { this.skipping = true; for (const w of this.waits) w.resolve(); this.waits = []; } }

  skip() {
    if (!this.running || this.skipping) return;
    this.skipping = true;
    this.game.audio.sfx('uiBack');
    for (const w of this.waits) w.resolve(); this.waits = [];
    if (this.game.dialogue.active && !(this.game.dialogue.line && this.game.dialogue.line.choices)) this.game.dialogue.close();
  }

  tick(dt) {
    if (!this.running) return;
    for (let i = this.waits.length - 1; i >= 0; i--) { const w = this.waits[i]; w.t -= dt; if (w.t <= 0 || (w.until && w.until())) { this.waits.splice(i, 1); w.resolve(); } }
    // keyboard/gamepad skip: hold pause
    if (this.game.input.pressed('pause')) this.skip();
  }

  // ---- helpers ----
  onEnd(fn) { this.endHooks.push(fn); }
  wait(t, until) { if (this.skipping) return Promise.resolve(); return new Promise((resolve) => this.waits.push({ t, until, resolve })); }
  waitUntil(fn, max = 30) { return this.wait(max, fn); }

  // Camera: cut to (or glide to over `dur`) a position looking at a point.
  cam(pos, look, dur = 0) {
    const r = this.game.camRig;
    r.startCut(pos, look, dur <= 0 || this.skipping);
    r.cut.speed = dur > 0 ? 4 / dur : 8;
    return dur > 0 ? this.wait(dur) : Promise.resolve();
  }
  // Orbit the camera around a point (used for reveals).
  orbit(center, r, h, a0, a1, dur) {
    if (this.skipping) return Promise.resolve();
    const t0 = this.game.time;
    this.camera = () => { const k = Math.min(1, (this.game.time - t0) / dur); const a = a0 + (a1 - a0) * k; this.game.camRig.startCut([center[0] + Math.sin(a) * r, center[1] + h, center[2] + Math.cos(a) * r], center, true); };
    return this.wait(dur).then(() => { this.camera = null; });
  }

  say(lines) { if (!Array.isArray(lines)) lines = [lines]; return this.game.dialogue.run(lines); }
  sub(who, text, t = 3) { this.game.hud.subtitle(who, text, t); return this.wait(t); }

  // Walk the player (or an NPC with .walkTo) to x,z.
  walk(who, x, z, speed = 3) {
    const g = this.game;
    if (this.skipping) { who.pos.x = x; who.pos.z = z; if (who === g.player) g.player.place(x, who.pos.y, z, who.yaw); return Promise.resolve(); }
    return new Promise((resolve) => {
      if (who === g.player) g.player.scripted = { x, z, speed, onArrive: resolve };
      else if (who.walkTo) who.walkTo(x, z, speed, resolve);
      else resolve();
      this.waits.push({ t: 30, resolve: () => { if (who === g.player) g.player.scripted = null; resolve(); } });
    });
  }
  face(who, yaw) { who.yaw = yaw; if (who.prevYaw !== undefined) who.prevYaw = yaw; }
  fade(on, ms = 500) { if (this.skipping) { this.game.fadeEl.classList.toggle('on', on); return Promise.resolve(); } return this.game.fade(on, ms); }
  shake(a) { if (!this.skipping) this.game.camRig.shake(a); }
  sfx(n, p) { if (!this.skipping) this.game.audio.sfx(n, p); }
  music(id) { this.game.musicOverride = id; }
  vec(x, y, z) { return new THREE.Vector3(x, y, z); }
}

// The Warden's Lantern: hold to brighten (4 → 10 m, drains oil), press to Flare (lights things,
// parries hits landing in the next ~200 ms, reflects projectiles), sneak to shutter it.
import * as THREE from 'three';
import { damp, clamp } from '../core/math.js';
import { shared } from '../world/materials.js';

const _v = new THREE.Vector3();

export class Lantern {
  constructor(game) {
    this.game = game;
    this.radius = 4; this.target = 4;
    this.brightening = false; this.holdT = 0;
    this.flareT = 9; this.idleT = 0;
    this.lit = true;
    this.pos = new THREE.Vector3();
    this.inHush = 0;
  }
  get st() { return this.game.state; }
  get has() { return !!this.st.items.lantern; }
  parryWindow() { const d = this.game.settings.difficulty; return d === 'story' ? 0.28 : d === 'hard' ? 0.14 : 0.2; }
  parryActive() { return this.has && this.flareT < this.parryWindow(); }

  addOil(n) { const st = this.st; st.oil = Math.min(st.oilMax, st.oil + n); }
  drain(n) { const st = this.st; st.oil = Math.max(0, st.oil - n); }
  oilRatio() { return this.st.oil / this.st.oilMax; }

  tick(dt) {
    const game = this.game, input = game.input, p = game.player, st = this.st;
    this.flareT += dt;
    if (!this.has) { this.brightening = false; this.lit = false; this.target = 0; this.radius = damp(this.radius, 0, 6, dt); this.updateShared(); return; }
    const ctrl = game.canControl() && p.state !== 'dead';
    const busy = p.state === 'climb' || p.state === 'dodge' || p.state === 'mantle' || p.carry;
    if (ctrl && input.pressed('lantern') && !busy) this.flare();
    if (ctrl && input.held('lantern') && !busy) this.holdT += dt; else this.holdT = 0;
    const want = this.holdT > 0.22 && st.oil > 0.5 && !p.sneaking;
    if (want && !this.brightening) game.audio && game.audio.sfx('brighten', p.pos);
    this.brightening = want;
    if (this.brightening) { this.drain(9 * dt); this.idleT = 0; }
    else if (this.flareT > 0.5 && !(game.lens && game.lens.active)) this.idleT += dt;
    if (this.idleT > 1.5) {
      const cap = game.settings.difficulty === 'hard' ? st.oilMax * 0.6 : st.oilMax;
      if (st.oil < cap) st.oil = Math.min(cap, st.oil + 3 * dt);
    }
    this.lit = !p.sneaking;
    this.target = p.sneaking ? 1.5 : this.brightening ? 10 : 4;
    if (this.game.forceLanternRadius) this.target = this.game.forceLanternRadius;
    this.radius = this.target > this.radius ? damp(this.radius, this.target, 7, dt) : damp(this.radius, this.target, 4, dt);
    if (this.flareT < 0.25) this.radius = Math.max(this.radius, 6 * (1 - this.flareT / 0.25) + 4 * this.flareT / 0.25);
    // Wick's mood: scared in the dark/Hush, happier in bright light
    const dark = (game.daynight ? game.daynight.darkness() : 0.5);
    let mood = 0.65 - dark * 0.25 + (this.brightening ? 0.25 : 0) - this.inHush * 0.4 - (st.oil < 15 ? 0.2 : 0);
    p.wickMood = damp(p.wickMood, clamp(mood, 0.05, 1), 3, dt);
    this.updateShared();
  }

  flare() {
    const game = this.game, p = game.player, st = this.st;
    if (st.oil < 4) { game.audio && game.audio.sfx('fizzle', p.pos); game.emit('noOil'); return; }
    this.drain(4); this.flareT = 0; this.idleT = 0;
    const lp = this.worldPos();
    game.fx.flare(lp.x, lp.y, lp.z, 3.5);
    game.audio && game.audio.sfx('flare', p.pos);
    this.affect(p.pos.x, p.pos.y, p.pos.z, 3.6, 'flare');
    game.emit('flare', { x: p.pos.x, y: p.pos.y, z: p.pos.z, r: 3.6 });
  }

  // Light lightables + notify enemies within radius.
  affect(x, y, z, r, kind) {
    const area = this.game.area;
    if (!area) return;
    for (const e of area.entities) {
      if (e.dead) continue;
      if (e.onFlare && kind === 'flare') e.onFlare(x, z, r);
      if (e.lightable && e.ignite) {
        const ep = e.lightPoint ? e.lightPoint() : e.pos;
        const d = Math.hypot(ep.x - x, ep.z - z);
        if (d <= r + (e.lightRadius || 0.6) && Math.abs(ep.y - y) < 3.2) e.ignite('flare');
      }
    }
  }

  worldPos() {
    const r = this.game.player.rig;
    return r.lantern.getWorldPosition(_v);
  }

  updateShared() {
    const p = this.game.player;
    shared.lightPos.value.copy(p.pos);
    shared.lightRadius.value = this.radius;
  }

  // Visual: light, glass glow, lantern raised in hand while brightening/aiming.
  render(dt) {
    const game = this.game, p = game.player, r = p.rig;
    const raise = this.has && (this.brightening || (game.lens && game.lens.active));
    const lan = r.lantern;
    if (raise && lan.parent !== r.handL) { r.handL.add(lan); lan.position.set(0, -0.12, 0.05); }
    if (!raise && lan.parent !== r.hipHook) { r.hipHook.add(lan); lan.position.set(0, -0.12, 0); }
    if (raise && p.state !== 'attack' && p.state !== 'dead') { r.armL.rotation.order = 'YXZ'; r.armL.rotation.set(-2.2, 0.35, -0.25); }
    lan.visible = this.has;
    const L = game.renderer.lantern;
    const lp = this.worldPos();
    L.position.set(lp.x, lp.y + 0.3, lp.z);
    const k = this.radius;
    const flick = 0.92 + Math.sin(game.time * 17) * 0.04 + Math.sin(game.time * 29) * 0.03;
    L.intensity = this.has ? (1.2 + k * 0.6) * flick * (this.flareT < 0.2 ? 2.2 : 1) * (game.lanternIntensityMul ?? 1) : 0;
    L.distance = k * 2.4 + 1;
    r.lanternHalo.scale.setScalar(0.5 + k * 0.12);
    r.lanternHalo.material.opacity = this.has ? (p.sneaking ? 0.15 : 0.35 + k * 0.03) : 0;
    r.lanternGlass.visible = !p.sneaking;
  }
}

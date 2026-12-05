// Conservatory garden props.
//  Sprout — a sunseed in a ring of soil. A Bloom pulse makes it burst into a bridge, a climbing
//    vine, a bounce-pod or a shield-flower for 12 s (it flickers for the last 3 s, then withers).
//    Sun-soil seeds are greedy: Bloom alone only gets them halfway; light one with the Focus beam
//    while it blooms and it grows all the way, for good.
//  Pane — coloured glass in an iron frame; the beam passes through and takes its colour.
//  Lift — an iron cage on chains: a one-room shortcut that must first be unchained from above.
import * as THREE from 'three';
import { MeshBuilder, PAL } from '../world/kit.js';
import { M, charMaterial } from '../world/materials.js';
import { halo } from './props.js';

const LIFE = 12, FLICKER = 3;
const GREEN = 0x5aa03a, GREEN_D = 0x3a7a2a, GREEN_L = 0x8ad050, PETAL = 0xffb0c8, GOLD = 0xffd060;

export class Sprout {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    this.isSprout = true;
    this.type = def.type || 'bridge';
    this.yaw = def.yaw || 0;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    this.dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.permanent = !!(def.persist && game.state.flags[def.persist]);
    this.grown = this.permanent; this.k = this.permanent ? 1 : 0; this.target = this.k;
    this.timer = 0; this.half = false; this.smothered = false;
    const rnd = area.rand ? () => area.rand() : Math.random;
    // static soil ring (merged into the room)
    const b = area.ctx.b, soil = def.soil;
    b.cylT(def.x, def.y, def.z, 0.62, 0.72, 0.16, soil ? 0x9a7030 : 0x4a3424, 10);
    b.cyl(def.x, def.y + 0.16, def.z, 0.56, 0.02, soil ? 0xc89a40 : 0x3a2818, 10);
    if (soil) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; area.ctx.g.box(def.x + Math.cos(a) * 0.66, def.y + 0.12, def.z + Math.sin(a) * 0.66, 0.12, 0.08, 0.12, GOLD, { yaw: a }); }
    // the seed bulb
    const sb = new MeshBuilder(301);
    sb.ico(0, 0.32, 0, 0.2, 0x9aff70, { detail: 0, sy: 1.3 }); sb.cone(0, 0.5, 0, 0.06, 0.2, 0xc8ff90, 4);
    this.seed = sb.mesh(M.glow); this.seed.matrixAutoUpdate = true; this.seed.position.copy(this.pos); area.group.add(this.seed);
    this.seedHalo = halo(soil ? 0xffe080 : 0xa0ff80, 1.3, 0.45); this.seedHalo.position.set(def.x, def.y + 0.4, def.z); area.group.add(this.seedHalo);
    // the grown plant (pivot at the seed, built along local axes)
    this.mat = charMaterial();
    const pb = new MeshBuilder(302 + Math.floor(rnd() * 50));
    const world = game.world;
    if (this.type === 'bridge') {
      const L = this.len = def.len || 6;
      pb.box(0, -0.18, L / 2, 0.5, 0.3, L, GREEN_D, { jitter: 0.04 });
      for (let z = 0.6; z < L; z += 0.7) {
        const s = (z * 7) % 2 > 1 ? 1 : -1;
        pb.box(s * 0.45, -0.06, z, 0.9, 0.08, 0.75, (z * 3) % 2 > 1 ? GREEN : GREEN_L, { yaw: s * 0.25, jitter: 0.05 });
        pb.box(-s * 0.5, -0.07, z + 0.3, 0.8, 0.08, 0.6, GREEN, { yaw: -s * 0.3, jitter: 0.05 });
      }
      for (let z = 1.5; z < L; z += 2.2) pb.ico(0, 0.05, z, 0.18, PETAL, { detail: 0, sy: 0.6 });
      pb.ico(0, 0.25, 0, 0.35, GREEN_L, { detail: 0 });
      this.collider = world.addBox({ x: def.x + this.dir.x * L / 2, z: def.z + this.dir.z * L / 2, y0: def.y - 0.5, y1: def.y, hx: 0.95, hz: L / 2, yaw: this.yaw, dynamic: true, tag: 'floor', safe: false, camera: false, beam: false });
      this.flowerY = 0.6;
    } else if (this.type === 'vine') {
      const H = this.h = def.h || 3.2, F = def.face ?? 1.0; // F: distance from the seed to the wall face
      for (const x of [-0.55, -0.15, 0.25, 0.6]) {
        pb.box(x, H / 2, F - 0.12, 0.12, H, 0.1, GREEN_D, { roll: x * 0.1, jitter: 0.05 });
        for (let y = 0.4; y < H; y += 0.55) pb.box(x + ((y * 5) % 1 - 0.5) * 0.4, y, F - 0.2, 0.32, 0.22, 0.06, (y * 3) % 2 > 1 ? GREEN : GREEN_L, { roll: 0.5, jitter: 0.05 });
      }
      pb.cylT(0, 0, F * 0.5, 0.12, 0.2, 0.5, GREEN_D, 5, { pitch: 0.9 });
      for (let y = 1.2; y < H; y += 1.4) pb.ico(0.1, y, F - 0.25, 0.14, PETAL, { detail: 0 });
      // climb surface faces back toward the seed
      const fx = def.x + this.dir.x * F, fz = def.z + this.dir.z * F;
      this.climb = world.addClimb({ x: fx - this.dir.x * 0.25, z: fz - this.dir.z * 0.25, y0: def.y, y1: def.y + H, hx: 0.85, hz: 0.35, yaw: this.yaw + Math.PI, kind: 'vine' });
      this.flowerY = 1.0;
    } else if (this.type === 'pod') {
      pb.ico(0, 0.3, 0, 0.85, GREEN, { detail: 1, sy: 0.45 });
      pb.ico(0, 0.52, 0, 0.6, 0xe8a0ff, { detail: 0, sy: 0.3 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; pb.box(Math.cos(a) * 0.85, 0.22, Math.sin(a) * 0.85, 0.5, 0.08, 0.32, GREEN_L, { yaw: -a, jitter: 0.05 }); }
      this.collider = world.addCyl({ x: def.x, z: def.z, r: 0.85, y0: def.y - 0.2, y1: def.y + 0.3, tag: 'solid', safe: false, dynamic: true, camera: false, beam: false });
      this.flowerY = 0.7;
    } else if (this.type === 'shield') {
      pb.cylT(0, 0, 0, 0.12, 0.18, 1.0, GREEN_D, 5);
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; pb.box(Math.sin(a) * 0.55, 1.4 + Math.cos(i) * 0.1, Math.cos(a) * 0.15, 0.6, 1.9, 0.08, i % 2 ? PETAL : 0xffc8d8, { yaw: a, jitter: 0.04 }); }
      pb.ico(0, 1.45, 0.2, 0.3, 0xffe070, { detail: 0 });
      this.collider = world.addBox({ x: def.x, z: def.z, y0: def.y, y1: def.y + 2.6, hx: 1.15, hz: 0.3, yaw: this.yaw, dynamic: true, tag: 'solid', camera: false });
      this.flowerY = 1.45;
    }
    this.plant = pb.mesh(this.mat, { cast: true }); this.plant.matrixAutoUpdate = true;
    this.plant.position.copy(this.pos); this.plant.rotation.y = this.yaw; area.group.add(this.plant);
    this.applyGrowth();
  }

  // the visible flower: where a beam must land to make sun-soil growth permanent
  flowerPos(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.flowerY, this.pos.z); }
  beamSphere() {
    if (!this.def.soil || this.permanent || !this.grown) return null;
    const p = this.flowerPos(_f); return { x: p.x, y: p.y, z: p.z, r: 0.85, block: false };
  }
  beamMagnet() { if (!this.def.soil || this.permanent || !this.grown) return null; const p = this.flowerPos(_f); return { x: p.x, y: p.y, z: p.z, cone: 0.22 }; }

  onBloom(x, z, r) {
    if (Math.hypot(x - this.pos.x, z - this.pos.z) > r + 0.6 || Math.abs(this.game.player.pos.y - this.pos.y) > 9) return;
    this.grow();
  }
  grow() {
    const g = this.game;
    if (this.permanent) return;
    if (this.smothered) { if (!this.toldThorns) { this.toldThorns = true; g.hud.subtitle('Wick', 'The thorns are choking that seed! Burn them off first.', 3.5); } return; }
    const fresh = !this.grown;
    this.grown = true; this.timer = LIFE;
    if (this.def.soil) this.half = true;
    this.target = this.half ? 0.5 : 1;
    if (fresh) {
      g.audio.sfx('grow', this.pos);
      g.fx.burst(this.pos.x, this.pos.y + 0.5, this.pos.z, 0xa0ff80, 14, 3);
      g.emit('sprout', this);
      if (this.def.soil && !g.state.flags.toldSunsoil) { g.state.flags.toldSunsoil = true; setTimeout(() => g.hud.subtitle('Wick', 'Golden soil… it only grew halfway! Sun-soil wants real sunlight. Quick — swap lenses and put the beam on the flower while it’s blooming!', 6), 600); }
    }
  }
  // Beam on a blooming sun-soil flower: full growth, forever.
  onBeam(dt) {
    if (!this.def.soil || this.permanent || !this.grown) return;
    this.sunT = (this.sunT || 0) + dt;
    if (Math.random() < 0.4) this.game.fx.embers(this.pos.x, this.pos.y + this.flowerY, this.pos.z, 1, GOLD);
    if (this.sunT < 0.5) return;
    const g = this.game;
    this.permanent = true; this.half = false; this.target = 1; this.timer = 0;
    if (this.def.persist) g.state.flags[this.def.persist] = true;
    g.audio.sfx('socket', this.pos); g.audio.music.stinger('solved');
    g.fx.burst(this.pos.x, this.pos.y + 1, this.pos.z, GOLD, 30, 4);
    g.emit('sproutPermanent', this);
    if (!g.state.flags.toldSunsoil2) { g.state.flags.toldSunsoil2 = true; g.hud.subtitle('Wick', 'Look at it go! Sun and bloom together — that one’s here to stay.', 4); }
    g.saveGame('auto');
  }
  wither() {
    this.grown = false; this.target = 0; this.half = false; this.sunT = 0;
    this.game.audio.sfx('wither', this.pos);
    this.game.fx.burst(this.pos.x, this.pos.y + 0.6, this.pos.z, 0x8a7a40, 10, 2);
  }
  // pods and shields are "up" once mostly grown
  isUp() { return this.k > 0.7; }

  tick(dt) {
    if (this.grown && !this.permanent) { this.timer -= dt; if (this.timer <= 0) this.wither(); }
    const before = this.k;
    const rate = this.target > this.k ? 2.6 : 2.0;
    this.k = this.target > this.k ? Math.min(this.target, this.k + rate * dt) : Math.max(this.target, this.k - rate * dt);
    if (this.k !== before) this.applyGrowth();
    if (this.type === 'pod' && this.isUp()) this.tickPod(dt);
    if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 3);
  }
  tickPod() {
    const p = this.game.player, g = this.game;
    if (p.state === 'dead' || g.cutscene) return;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const top = this.pos.y + 0.3;
    if (d < 0.9 && p.pos.y >= top - 0.12 && p.pos.y < top + 0.7 && p.vel.y <= 0.5 && p.state !== 'climb') {
      const push = this.def.push ?? 3.2, up = this.def.power || 15.5;
      p.launch(this.dir.x * push, up, this.dir.z * push);
      this.squash = 1;
      g.audio.sfx('bounce', this.pos);
      g.fx.burst(this.pos.x, top, this.pos.z, 0xe8a0ff, 10, 3);
      g.emit('bounce', this);
    }
  }
  applyGrowth() {
    const k = this.k, t = this.type;
    if (t === 'bridge') { this.plant.scale.set(Math.min(1, k * 3), 1, Math.max(0.001, k)); }
    else if (t === 'vine') { this.plant.scale.set(1, Math.max(0.001, k), 1); }
    else { const s = Math.max(0.001, Math.min(1, k * 1.2)); this.plant.scale.set(s, s, s); }
    this.plant.visible = k > 0.01;
    const up = k > 0.7 || (this.half && k > 0.45);
    if (this.collider) {
      if (t === 'bridge') { // a half-grown bridge reaches only halfway
        const L = this.len * (this.half && !this.permanent ? 0.5 : 1);
        this.collider.hz = L / 2; this.collider.x = this.pos.x + this.dir.x * L / 2; this.collider.z = this.pos.z + this.dir.z * L / 2;
        this.collider.br = Math.hypot(this.collider.hx, this.collider.hz);
      }
      this.collider.enabled = up;
    }
    if (this.climb) { this.climb.enabled = up; this.climb.y1 = this.pos.y + this.h * (this.half && !this.permanent ? 0.5 : 1); }
    this.seed.visible = k < 0.05; this.seedHalo.visible = k < 0.05 && !this.smothered;
  }
  render() {
    const g = this.game, t = g.time;
    const f = this.mat.userData.flash.value;
    const dying = this.grown && !this.permanent && this.timer < FLICKER;
    if (dying && Math.sin(t * (12 + (FLICKER - this.timer) * 6)) > 0) f.set(1, 1, 0.8, 0.45); else f.w = 0;
    if (this.type === 'pod' && this.k > 0.05) { const s = Math.max(0.001, Math.min(1, this.k * 1.2)); const q = this.squash || 0; this.plant.scale.set(s * (1 + q * 0.25), s * (1 - q * 0.45), s * (1 + q * 0.25)); }
    if (this.seed.visible) { this.seed.position.y = this.pos.y + Math.sin(t * 2 + this.pos.x) * 0.04; this.seedHalo.material.opacity = 0.35 + Math.sin(t * 2.4 + this.pos.z) * 0.12; }
  }
  dispose() {
    if (this.collider) this.game.world.removeDynamic(this.collider);
    if (this.climb) this.climb.enabled = false;
  }
}
const _f = new THREE.Vector3();

// ------------------------------------------------------------------ Coloured pane
export const PANE = { red: 0xff5a4a, blue: 0x5a8aff };
export class Pane {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pane = PANE[def.color] || def.color;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const yaw = def.yaw || 0, w = def.w || 1.9, h = def.h || 2.8;
    const b = area.ctx.b, c = Math.cos(yaw), s = Math.sin(yaw);
    for (const o of [-1, 1]) b.boxB(def.x + c * o * w / 2, def.y, def.z - s * o * w / 2, 0.16, h, 0.24, PAL.iron, { yaw });
    b.box(def.x, def.y + h, def.z, w + 0.2, 0.16, 0.26, PAL.iron, { yaw }); b.box(def.x, def.y + 0.08, def.z, w + 0.2, 0.16, 0.26, PAL.iron, { yaw });
    b.box(def.x, def.y + h * 0.55, def.z, w, 0.06, 0.08, PAL.iron, { yaw });
    const gb = new MeshBuilder(320); gb.box(0, h / 2, 0, w - 0.1, h - 0.15, 0.05, 0xffffff, { jitter: 0 });
    this.mat = new THREE.MeshBasicMaterial({ color: this.pane, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(gb.geometry(), this.mat); this.mesh.position.copy(this.pos); this.mesh.rotation.y = yaw; this.mesh.renderOrder = 4;
    area.group.add(this.mesh);
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: def.y, y1: def.y + h, hx: w / 2, hz: 0.12, yaw, dynamic: true, tag: 'pane', owner: this, camera: false });
    this.lit = 0;
  }
  onBeam() { this.lit = 0.15; }
  tick(dt) { this.lit -= dt; }
  render() { this.mat.opacity = this.lit > 0 ? 0.7 : 0.42; }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

// ------------------------------------------------------------------ Lift cage (shortcut)
export class Lift {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const b = area.ctx.b, x = def.x, y = def.y, z = def.z, top = def.top || 5.2;
    b.boxB(x, y, z, 2.2, 0.2, 2.2, PAL.iron);
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.boxB(x + ox * 1.0, y, z + oz * 1.0, 0.12, 2.6, 0.12, PAL.iron);
    b.box(x, y + 2.6, z, 2.2, 0.14, 2.2, PAL.iron);
    for (let i = 0; i < 5; i++) { const o = -0.8 + i * 0.4; b.box(x + o, y + 1.3, z - 1.0, 0.05, 2.5, 0.05, PAL.iron); b.box(x - 1.0, y + 1.3, z + o, 0.05, 2.5, 0.05, PAL.iron); }
    for (const ox of [-0.6, 0.6]) b.cyl(x + ox, y + 2.7, z, 0.05, Math.max(0.5, top - y - 2.7), PAL.iron, 4);
    game.world.addBox({ x, z, y0: y - 0.5, y1: y + 0.2, hx: 1.1, hz: 1.1, tag: 'floor' });
    this.chain = null;
    if (!def.usable(game)) { // a chained padlock shows it's stuck
      const cb = new MeshBuilder(321); cb.box(0, 1.2, 0, 0.5, 0.5, 0.2, PAL.brassDark); cb.add(new THREE.TorusGeometry(0.18, 0.05, 4, 8).toNonIndexed(), 0, 1.55, 0, 1, 1, 1, PAL.iron);
      this.chain = cb.mesh(M.toon); this.chain.matrixAutoUpdate = true; this.chain.position.set(x + (def.lockX || 0), y, z + (def.lockZ || 1.15)); area.group.add(this.chain);
    }
    area.addInteract({ pos: this.pos, radius: 1.8, height: 3, anyAngle: true, label: def.label || 'Ride the lift',
      action: () => {
        if (!def.usable(game)) { game.audio.sfx('deny', this.pos); game.hud.subtitle('Wick', def.lockedText || 'It’s chained up from somewhere above. Maybe we’ll find the other end.', 4); return; }
        game.audio.sfx('door', this.pos); game.camRig.shake(0.15);
        if (def.onRide) def.onRide(game);
        game.go(def.to, def.spawn);
      } });
  }
}

// The Hush: animated fog zones. Patches hurt unless the lantern is brightened (and are pushed back
// by its light); Deep Hush walls are impassable until a Great Lamp is relit, then recede.
import * as THREE from 'three';
import { hushMaterial } from './materials.js';
import { damp, clamp } from '../core/math.js';

// Build a ring/box of layered vertical planes (uv.x along, uv.y up) as one geometry.
function wallGeometry(shape, height) {
  const pos = [], uv = [];
  const quad = (ax, az, bx, bz, y0, y1, u0, u1) => {
    pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
    uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
  };
  const strip = (pts, y0, y1) => { for (let i = 0; i < pts.length - 1; i++) quad(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], y0, y1, i / (pts.length - 1), (i + 1) / (pts.length - 1)); };
  if (shape.r) {
    for (const [k, h] of [[1, 1], [0.72, 0.85], [0.42, 0.7]]) {
      const n = 16, pts = [];
      for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push([Math.cos(a) * shape.r * k, Math.sin(a) * shape.r * k]); }
      strip(pts, -0.3, height * h);
    }
    // crossed inner sheets
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI; const c = Math.cos(a) * shape.r * 0.9, s = Math.sin(a) * shape.r * 0.9; quad(-c, -s, c, s, -0.3, height * 0.8, 0, 1); }
  } else {
    const { hx, hz } = shape;
    for (const k of [1, 0.6, 0.25]) {
      const x = hx * k, z = hz * k;
      strip([[-x, -z], [x, -z], [x, z], [-x, z], [-x, -z]], -0.3, height * (0.7 + k * 0.3));
    }
    // sheets across the long axis
    const n = 4;
    for (let i = 0; i < n; i++) { const t = -1 + (i + 0.5) / n * 2; if (hx > hz) quad(t * hx, -hz, t * hx, hz, -0.3, height, 0, 1); else quad(-hx, t * hz, hx, t * hz, -0.3, height, 0, 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

export class HushZone {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.deep = !!def.deep;
    this.x = def.x; this.z = def.z; this.y = def.y ?? 0;
    this.r = def.r || 0; this.hx = def.hx || 0; this.hz = def.hz || 0; this.yaw = def.yaw || 0;
    this.c = Math.cos(this.yaw); this.s = Math.sin(this.yaw);
    this.height = def.height || (this.deep ? 9 : 4.5);
    this.mat = hushMaterial({ deep: this.deep });
    this.mesh = new THREE.Mesh(wallGeometry(this.r ? { r: this.r } : { hx: this.hx, hz: this.hz }, this.height), this.mat);
    this.mesh.position.set(this.x, this.y, this.z); this.mesh.rotation.y = this.yaw;
    this.mesh.renderOrder = 5;
    area.group.add(this.mesh);
    this.active = true; this.fade = 1; this.receding = false;
    this.hurtT = 0;
    if (this.deep) {
      this.collider = game.world.addBox({ x: this.x, z: this.z, y0: this.y - 2, y1: this.y + 30, hx: (this.hx || this.r) * 0.9, hz: (this.hz || this.r) * 0.9, yaw: this.yaw, dynamic: true, tag: 'deephush', camera: false, beam: false, walk: false });
      if (def.clearedBy && game.state.flags[def.clearedBy]) this.clear(true);
    }
    if (def.night && !game.daynight.isNight()) this.setVisible(false);
    this.t = Math.random() * 10;
  }
  inside(x, z, pad = 0) {
    const dx = x - this.x, dz = z - this.z;
    if (this.r) return dx * dx + dz * dz < (this.r * this.scale() + pad) ** 2;
    const lx = this.c * dx - this.s * dz, lz = this.s * dx + this.c * dz;
    return Math.abs(lx) < this.hx * this.scale() + pad && Math.abs(lz) < this.hz * this.scale() + pad;
  }
  dist(x, z) {
    const dx = x - this.x, dz = z - this.z;
    if (this.r) return Math.max(0, Math.hypot(dx, dz) - this.r);
    const lx = Math.abs(this.c * dx - this.s * dz) - this.hx, lz = Math.abs(this.s * dx + this.c * dz) - this.hz;
    return Math.hypot(Math.max(0, lx), Math.max(0, lz));
  }
  scale() { return ((!this.deep && !this.def.fixed && this.game.daynight.isNight() && this.area.outdoor) ? 1.2 : 1) * (this.grow ?? 1); }
  setVisible(v) { this.mesh.visible = v; this.active = v; }
  clear(instant = false) {
    if (this.collider) this.collider.enabled = false;
    if (instant) { this.fade = 0; this.mesh.visible = false; this.active = false; return; }
    this.receding = true;
    if (!this.deep) this.active = false;
  }
  tick(dt) {
    this.t += dt;
    const g = this.game, p = g.player;
    if (this.def.night) this.setVisible(g.daynight.isNight() && !(this.def.clearedBy && g.state.flags[this.def.clearedBy]));
    this.age = (this.age || 0) + dt;
    if (this.def.clearedBy && !this.deep && g.state.flags[this.def.clearedBy] && this.active) this.clear(this.age < 0.5);
    if (this.receding) {
      this.fade = Math.max(0, this.fade - dt / 4);
      this.mesh.scale.y = 0.4 + this.fade * 0.6;
      if (this.fade <= 0) { this.mesh.visible = false; this.active = false; this.receding = false; }
    }
    this.mat.uniforms.fade.value = this.fade;
    const s = this.scale(); this.mesh.scale.x = s; this.mesh.scale.z = s;
    if (!this.active) return;
    // ambient motes near the player
    if (this.dist(p.pos.x, p.pos.z) < 6 && Math.random() < 0.3) {
      const a = Math.random() * Math.PI * 2, rr = this.r ? this.r * Math.random() : 0;
      const x = this.r ? this.x + Math.cos(a) * rr : this.x + (Math.random() - 0.5) * this.hx * 2, z = this.r ? this.z + Math.sin(a) * rr : this.z + (Math.random() - 0.5) * this.hz * 2;
      g.fx.smoke(x, this.y + Math.random() * 1.5, z, 1, 0x2a2048);
    }
    if (this.deep) return;
    if (this.inside(p.pos.x, p.pos.z) && Math.abs(p.pos.y - this.y) < this.height) {
      const L = g.lantern;
      const safe = L && L.brightening;
      if (!safe && p.state !== 'dead' && !g.cutscene) {
        this.hurtT += dt;
        if (this.hurtT > 1.5) { this.hurtT = 0; g.combat.damagePlayer(1, null, { hazard: true }); g.emit('hushHurt'); }
      } else this.hurtT = Math.max(0, this.hurtT - dt);
    } else this.hurtT = 0;
  }
  dispose() { this.mat.dispose(); }
}

// Per-frame aggregation: how deep in the Hush is the player (drives fog + music muffling + Wick).
export function hushAmount(game) {
  const area = game.area; if (!area) return 0;
  const p = game.player;
  let amt = 0;
  for (const e of area.entities) {
    if (!(e instanceof HushZone) || !e.active) continue;
    const d = e.dist(p.pos.x, p.pos.z);
    const k = e.deep ? clamp(1 - d / 14, 0, 1) * 0.8 : (d <= 0 ? 1 : clamp(1 - d / 5, 0, 1) * 0.5);
    amt = Math.max(amt, k * (e.fade ?? 1));
  }
  if (game.lantern && game.lantern.brightening) amt *= 0.55;
  return amt;
}

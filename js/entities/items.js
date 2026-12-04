// Projectiles, loot pickups (brass bits, hearthsparks, oil), breakable jars/crates, glowmoss, fireflies.
import * as THREE from 'three';
import { MeshBuilder, PAL, G } from '../world/kit.js';
import { M, textures } from '../world/materials.js';
import { TAU } from '../core/math.js';

const _g = { y: 0, c: null };

function sprite(color, size, opacity = 0.9) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.soft, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, toneMapped: false }));
  s.scale.set(size, size, size);
  return s;
}

// ------------------------------------------------------------------ Projectile
export class Projectile {
  constructor(game, area, o) {
    this.game = game; this.area = area;
    this.pos = new THREE.Vector3(o.x, o.y, o.z); this.prev = this.pos.clone();
    this.vel = new THREE.Vector3(o.vx, o.vy, o.vz);
    this.owner = o.owner; this.dmg = o.dmg || 2; this.kind = o.kind || 'bolt';
    this.life = o.life || 4; this.gravity = o.gravity || 0; this.homing = o.homing || 0;
    this.reflected = false; this.radius = o.radius || 0.35;
    this.color = o.color || 0xc8b0ff;
    this.obj = new THREE.Group();
    const core = new MeshBuilder(5);
    if (this.kind === 'glob') core.ico(0, 0, 0, 0.32, 0xff8a30, { detail: 0 });
    else if (this.kind === 'thorn') core.cone(0, -0.2, 0, 0.08, 0.45, 0x6a8a3a, 4, { pitch: Math.PI / 2 });
    else core.ico(0, 0, 0, 0.14, 0xf0e8ff, { detail: 0 });
    this.mesh = core.mesh(this.kind === 'thorn' ? M.toon : M.glow); this.mesh.matrixAutoUpdate = true;
    this.obj.add(this.mesh);
    this.halo = sprite(this.color, this.kind === 'glob' ? 1.4 : 0.8);
    this.obj.add(this.halo);
    area.group.add(this.obj);
    this.onImpact = o.onImpact || null;
  }
  tick(dt) {
    this.prev.copy(this.pos);
    this.life -= dt;
    if (this.life <= 0) { this.remove = true; return; }
    const g = this.game, p = g.player;
    if (this.homing && !this.reflected) {
      const tx = p.pos.x - this.pos.x, ty = p.pos.y + 0.8 - this.pos.y, tz = p.pos.z - this.pos.z, l = Math.hypot(tx, ty, tz) || 1;
      const sp = this.vel.length();
      this.vel.x += (tx / l * sp - this.vel.x) * this.homing * dt; this.vel.y += (ty / l * sp - this.vel.y) * this.homing * dt; this.vel.z += (tz / l * sp - this.vel.z) * this.homing * dt;
    }
    this.vel.y -= this.gravity * dt;
    const step = this.vel.length() * dt;
    const d = this.vel.clone().normalize();
    const hit = g.world.raycast(this.pos.x, this.pos.y, this.pos.z, d.x, d.y, d.z, step + 0.05, 'beam', null);
    if (hit) { this.pos.set(hit.x, hit.y, hit.z); this.explode(); return; }
    this.pos.addScaledVector(this.vel, dt);
    if (!this.reflected) {
      if (p.state !== 'dead' && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 0.55 + this.radius * 0.4 && this.pos.y > p.pos.y - 0.2 && this.pos.y < p.pos.y + 1.6) {
        const res = g.combat.damagePlayer(this.dmg, this, { projectile: true });
        if (res === 'parried') { this.reflect(); return; }
        if (res !== false) { this.explode(); return; }
      }
    } else {
      for (const e of this.area.entities) {
        if (!e.isEnemy || e.dead) continue;
        const hp = e.hitPos ? e.hitPos() : e.pos;
        if (this.pos.distanceTo(hp) < (e.radius || 0.5) + 0.5) { e.hurt(this.dmg + 1, { kind: 'reflect', nx: d.x, nz: d.z, knock: 5 }); this.explode(); return; }
      }
      if (this.reflectTarget && this.reflectTarget.onReflectHit && this.pos.distanceTo(this.reflectTarget.reflectPoint()) < 1.4) { this.reflectTarget.onReflectHit(this); this.explode(); return; }
    }
    if (this.pos.y < g.world.killY) this.remove = true;
  }
  reflect() {
    const g = this.game;
    this.reflected = true; this.life = 3;
    const o = this.owner;
    const target = o && !o.dead ? (o.reflectPoint ? o.reflectPoint() : o.hitPos ? o.hitPos() : o.pos) : null;
    const sp = Math.max(12, this.vel.length() * 1.4);
    if (target) { const dx = target.x - this.pos.x, dy = target.y - this.pos.y, dz = target.z - this.pos.z, l = Math.hypot(dx, dy, dz) || 1; this.vel.set(dx / l * sp, dy / l * sp, dz / l * sp); this.reflectTarget = o; }
    else this.vel.multiplyScalar(-1.3);
    this.gravity = 0;
    this.halo.material.color.setHex(0xffd070);
    g.fx.flare(this.pos.x, this.pos.y, this.pos.z, 0.8);
    g.audio && g.audio.sfx('reflect', this.pos);
    g.combat.hitStop(0.06);
    g.emit('reflect', this);
  }
  explode() {
    this.remove = true;
    const c = this.reflected ? 0xffd070 : this.color;
    this.game.fx.burst(this.pos.x, this.pos.y, this.pos.z, c, 10, 3);
    if (this.onImpact) this.onImpact(this);
    this.game.audio && this.game.audio.sfx('pop', this.pos);
  }
  render(alpha) { this.obj.position.lerpVectors(this.prev, this.pos, alpha); this.mesh.rotation.y += 0.2; if (this.kind === 'thorn') this.mesh.lookAt(this.obj.position.clone().add(this.vel)); }
  dispose() { this.obj.parent && this.obj.parent.remove(this.obj); this.halo.material.dispose(); }
}

// ------------------------------------------------------------------ Pickup
const PICK = {
  bits: { color: 0xe8b840, glow: 0xffd060 },
  heart: { color: 0xff7040, glow: 0xff9060 },
  oil: { color: 0xffd060, glow: 0xffe080 },
};
export class Pickup {
  constructor(game, area, kind, x, y, z, value = 1, o = {}) {
    this.game = game; this.area = area; this.kind = kind; this.value = value;
    this.pos = new THREE.Vector3(x, y, z); this.prev = this.pos.clone();
    this.vel = new THREE.Vector3(o.scatter === false ? 0 : (Math.random() - 0.5) * 3, o.scatter === false ? 0 : 3 + Math.random() * 2, o.scatter === false ? 0 : (Math.random() - 0.5) * 3);
    this.life = o.permanent ? Infinity : 22; this.t = Math.random() * 5; this.grounded = false;
    this.obj = new THREE.Group();
    const b = new MeshBuilder(9);
    if (kind === 'bits') { const n = value >= 5 ? 3 : 1; for (let i = 0; i < n; i++) b.cyl(i * 0.06, i * 0.06, 0, 0.13, 0.04, 0xe8b840, 8, { pitch: Math.PI / 2 }); }
    else if (kind === 'heart') { b.add(G.teardrop(), 0, -0.12, 0, 0.12, 0.11, 0.12, 0xff7040); b.add(G.teardrop(), 0, -0.07, 0.02, 0.07, 0.07, 0.07, 0xffd080); }
    else { b.ico(0, 0, 0, 0.09, 0xfff0a0, { detail: 0 }); }
    this.mesh = b.mesh(M.glow); this.mesh.matrixAutoUpdate = true; this.obj.add(this.mesh);
    this.halo = sprite(PICK[kind] ? PICK[kind].glow : 0xffffff, kind === 'oil' ? 0.6 : 0.7, 0.6); this.obj.add(this.halo);
    area.group.add(this.obj);
    this.delay = 0.35;
  }
  tick(dt) {
    this.prev.copy(this.pos); this.t += dt; this.life -= dt; this.delay -= dt;
    if (this.life <= 0) { this.remove = true; return; }
    const p = this.game.player;
    const dx = p.pos.x - this.pos.x, dy = p.pos.y + 0.6 - this.pos.y, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dy, dz);
    if (this.delay <= 0 && d < 2.6 && p.state !== 'dead') {
      const k = 14 / Math.max(0.3, d);
      this.pos.x += dx / d * Math.min(d, k * dt); this.pos.y += dy / d * Math.min(d, k * dt); this.pos.z += dz / d * Math.min(d, k * dt);
      if (d < 0.7) { this.collect(); return; }
      return;
    }
    if (!this.grounded) {
      this.vel.y -= 18 * dt; this.pos.addScaledVector(this.vel, dt);
      const g = this.game.world.ground(this.pos.x, this.pos.z, 0.1, this.pos.y + 0.3, _g);
      if (this.pos.y <= g.y + 0.3) { this.pos.y = g.y + 0.3; if (Math.abs(this.vel.y) < 2) { this.grounded = true; this.vel.set(0, 0, 0); } else { this.vel.y *= -0.35; this.vel.x *= 0.5; this.vel.z *= 0.5; } }
      if (this.pos.y < this.game.world.killY) this.remove = true;
    }
  }
  collect() {
    const g = this.game, st = g.state;
    this.remove = true;
    if (this.kind === 'bits') { st.bits = Math.min(9999, st.bits + this.value); g.audio && g.audio.sfx('coin'); }
    else if (this.kind === 'heart') { g.combat.heal(4); g.audio && g.audio.sfx('heart'); }
    else if (this.kind === 'oil') { g.lantern && g.lantern.addOil(this.value); g.audio && g.audio.sfx('oil'); }
    g.fx.sparkle(this.pos.x, this.pos.y, this.pos.z, PICK[this.kind] ? PICK[this.kind].glow : 0xffffff);
    g.emit('pickup', this);
  }
  render(alpha) {
    this.obj.position.lerpVectors(this.prev, this.pos, alpha);
    this.obj.position.y += Math.sin(this.t * 3) * 0.06;
    this.mesh.rotation.y = this.t * 3;
    this.obj.visible = !(this.life < 4 && Math.floor(this.t * 8) % 2 === 0);
  }
  dispose() { this.obj.parent && this.obj.parent.remove(this.obj); this.halo.material.dispose(); }
}

export function dropLoot(game, area, x, y, z, d = {}) {
  if (d.bits) { const n = d.bits[0] + Math.floor(Math.random() * (d.bits[1] - d.bits[0] + 1)); for (let i = 0; i < n; i++) area.addEntity(new Pickup(game, area, 'bits', x, y, z, 1)); }
  const st = game.state;
  const hurt = st.hp < st.maxEmbers * 4;
  if (d.heart && Math.random() < d.heart * (hurt ? 1.6 : 0.6)) area.addEntity(new Pickup(game, area, 'heart', x, y, z));
  if (d.oil && Math.random() < d.oil * (st.oil < st.oilMax * 0.5 ? 2 : 1)) area.addEntity(new Pickup(game, area, 'oil', x, y, z, 15));
}

// ------------------------------------------------------------------ Breakables
export class Breakable {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.kind = def.kind || 'jar';
    this.pos = new THREE.Vector3(def.x, def.y, def.z); this.radius = this.kind === 'crate' ? 0.6 : 0.4; this.height = this.kind === 'crate' ? 1 : 0.8;
    const b = new MeshBuilder(Math.floor(def.x * 13 + def.z * 7));
    if (this.kind === 'crate') { b.boxB(0, 0, 0, 0.95, 0.95, 0.95, PAL.woodLight); b.box(0, 0.48, 0, 1, 0.12, 1, PAL.woodDark); b.box(0, 0.48, 0, 0.12, 0.98, 1, PAL.woodDark, { roll: 0.78 }); }
    else { b.cylT(0, 0, 0, 0.22, 0.3, 0.55, 0xb06a40, 8); b.cylT(0, 0.55, 0, 0.16, 0.22, 0.15, 0xa05a34, 8); b.cyl(0, 0.68, 0, 0.19, 0.05, 0x8a4a2a, 8); b.cyl(0, 0.25, 0, 0.305, 0.08, 0xe0c080, 8); }
    this.mesh = b.mesh(M.toon, { cast: true }); this.mesh.position.copy(this.pos); this.mesh.rotation.y = def.yaw || 0; this.mesh.updateMatrix();
    area.group.add(this.mesh);
    this.col = game.world.addBox({ x: def.x, z: def.z, y0: def.y, y1: def.y + this.height, hx: this.radius * 0.8, hz: this.radius * 0.8, dynamic: true, tag: 'breakable' });
  }
  hitPos() { return this.pos; }
  hurt(dmg, info) {
    if (this.dead) return false;
    this.dead = true; this.remove = true;
    this.game.world.removeDynamic(this.col);
    const p = this.pos;
    this.game.fx.burst(p.x, p.y + 0.4, p.z, this.kind === 'crate' ? 0xa77d4e : 0xb06a40, 14, 4, 0.2);
    this.game.fx.dust(p.x, p.y, p.z, 5);
    this.game.audio && this.game.audio.sfx(this.kind === 'crate' ? 'crate' : 'jar', p);
    dropLoot(this.game, this.area, p.x, p.y + 0.4, p.z, this.def.drops || { bits: this.kind === 'crate' ? [1, 3] : [0, 2], heart: 0.2, oil: 0.25 });
    return true;
  }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); this.game.world.removeDynamic(this.col); }
}

// Glowmoss: refills oil, regrows after a while. Fireflies: drift, refill a little.
export class Glowmoss {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const b = new MeshBuilder(77);
    for (let i = 0; i < 6; i++) b.ico(Math.cos(i * 1.1) * 0.3, 0.1, Math.sin(i * 1.1) * 0.3, 0.22, i % 2 ? 0xc8f080 : 0x9ae060, { sy: 0.5, detail: 0 });
    this.mesh = b.mesh(M.glow); this.mesh.position.copy(this.pos); area.group.add(this.mesh); this.mesh.matrixAutoUpdate = true;
    this.halo = sprite(0xb0f070, 1.6, 0.4); this.halo.position.set(this.pos.x, this.pos.y + 0.3, this.pos.z); area.group.add(this.halo);
    this.cd = 0;
    this.emitter = area.addEmitter({ x: def.x, y: def.y + 0.6, z: def.z, color: 0xb0f070, intensity: 0.6, range: 4, flicker: false });
  }
  tick(dt) {
    if (this.cd > 0) { this.cd -= dt; if (this.cd <= 0) { this.mesh.visible = true; this.halo.visible = true; this.emitter.on = true; } return; }
    const p = this.game.player;
    if (Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.1 && Math.abs(p.pos.y - this.pos.y) < 1.2) {
      const st = this.game.state;
      if (st.oil < st.oilMax - 1) {
        this.game.lantern && this.game.lantern.addOil(35);
        this.game.audio && this.game.audio.sfx('oil');
        this.game.fx.burst(this.pos.x, this.pos.y + 0.3, this.pos.z, 0xb0f070, 12, 2);
        this.cd = 40; this.mesh.visible = false; this.halo.visible = false; this.emitter.on = false;
      }
    }
  }
  dispose() {}
}

export class Fireflies {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.center = new THREE.Vector3(def.x, def.y, def.z);
    this.n = def.n || 5; this.flies = [];
    for (let i = 0; i < this.n; i++) { const s = sprite(0xe0ff80, 0.35, 0.9); area.group.add(s); this.flies.push({ s, a: Math.random() * TAU, r: 0.5 + Math.random() * 1.5, h: 0.5 + Math.random() * 1.5, alive: true, cd: 0 }); }
    this.t = 0;
  }
  tick(dt) {
    this.t += dt;
    const p = this.game.player, night = this.game.daynight ? this.game.daynight.isNight() || !this.area.outdoor : true;
    for (const f of this.flies) {
      if (!f.alive) { f.cd -= dt; if (f.cd <= 0) f.alive = true; f.s.visible = false; continue; }
      f.s.visible = night;
      if (!night) continue;
      f.a += dt * 0.7;
      f.s.position.set(this.center.x + Math.cos(f.a) * f.r + Math.sin(this.t * 1.3 + f.r) * 0.3, this.center.y + f.h + Math.sin(this.t * 2 + f.a) * 0.3, this.center.z + Math.sin(f.a) * f.r);
      f.s.material.opacity = 0.5 + 0.5 * Math.sin(this.t * 4 + f.a * 3);
      if (f.s.position.distanceTo(p.pos) < 1.2 || (f.s.position.distanceTo(p.pos.clone().setY(p.pos.y + 1)) < 1.2)) {
        if (this.game.state.oil < this.game.state.oilMax - 1) { f.alive = false; f.cd = 30; this.game.lantern && this.game.lantern.addOil(15); this.game.audio && this.game.audio.sfx('oil'); this.game.fx.sparkle(f.s.position.x, f.s.position.y, f.s.position.z, 0xe0ff80); }
      }
    }
  }
  dispose() { for (const f of this.flies) f.s.material.dispose(); }
}

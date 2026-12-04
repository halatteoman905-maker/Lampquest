// Enemy base class + the regular enemy roster: Hushling, Mothling, Glass Beetle, Lampless Sentinel,
// Wisp Archer, Thornrat. Every attack has a readable wind-up (tell) before its active frames.
import * as THREE from 'three';
import { clamp, angleDiff, dampAngle, lerpAngle, damp, approach, TAU } from '../core/math.js';
import { MeshBuilder, PAL, G } from '../world/kit.js';
import { M, charMaterial, textures } from '../world/materials.js';
import { buildHumanoid, animateHumanoid, blobShadow } from './rig.js';
import { Projectile, dropLoot } from './items.js';

const _g = { y: 0, c: null }, _res = {};

export class Enemy {
  constructor(game, area, def, opts = {}) {
    this.game = game; this.area = area; this.def = def;
    this.isEnemy = true;
    this.kind = opts.kind || 'enemy';
    this.pos = new THREE.Vector3(def.x, def.y ?? 0, def.z);
    if (def.y === undefined) { const g = game.world.ground(def.x, def.z, 0.3, 50, _g); if (g.y > -1e8) this.pos.y = g.y; }
    this.prev = this.pos.clone(); this.vel = new THREE.Vector3();
    this.home = this.pos.clone();
    this.yaw = this.prevYaw = def.yaw ?? Math.random() * TAU;
    const diff = game.settings.difficulty;
    const hpMul = diff === 'story' ? 0.75 : diff === 'hard' ? 1.25 : 1;
    this.maxHp = this.hp = Math.max(1, Math.round((opts.hp || 2) * hpMul));
    this.radius = opts.radius || 0.45; this.height = opts.height || 1;
    this.flying = !!opts.flying;
    this.state = 'idle'; this.stateT = 0;
    this.stun = 0; this.flashT = 0; this.dead = false; this.deathT = 0;
    this.knock = new THREE.Vector3();
    this.grounded = true; this.t = Math.random() * 10;
    this.noticed = false;
    this.mat = charMaterial();
    this.group = new THREE.Group();
    area.group.add(this.group);
    this.drops = opts.drops || { bits: [1, 3], heart: 0.15, oil: 0.15 };
    this.aggro = opts.aggro || 9;
    this.blob = null;
  }

  get player() { return this.game.player; }
  setState(s) { this.state = s; this.stateT = 0; }
  hitPos() { return _hp.set(this.pos.x, this.pos.y + this.height * 0.5, this.pos.z); }
  dist2D() { const p = this.player.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  yawTo(x, z) { return Math.atan2(x - this.pos.x, z - this.pos.z); }
  faceYaw(y, rate, dt) { this.yaw = dampAngle(this.yaw, y, rate, dt); }
  facingPlayer(arc = 0.8) { const p = this.player.pos; return Math.abs(angleDiff(this.yaw, this.yawTo(p.x, p.z))) < arc; }

  // Notice the player: shuttered lanterns are hard to see, bright ones easy.
  perceive(range = this.aggro) {
    const game = this.game, p = this.player;
    if (p.state === 'dead' || game.cutscene) return false;
    const L = game.lantern;
    let r = range;
    if (p.sneaking) r *= 0.4; else if (L && L.brightening) r *= 1.4;
    if (this.noticed) r *= 1.6;
    const d = this.dist2D();
    if (d > r || Math.abs(p.pos.y - this.pos.y) > 6) return false;
    // line of sight
    const ox = this.pos.x, oy = this.pos.y + this.height * 0.7, oz = this.pos.z;
    const dx = p.pos.x - ox, dy = p.pos.y + 0.9 - oy, dz = p.pos.z - oz, l = Math.hypot(dx, dy, dz);
    const hit = game.world.raycast(ox, oy, oz, dx / l, dy / l, dz / l, l, 'los');
    if (hit && hit.t < l - 0.4) return false;
    if (!this.noticed) { this.noticed = true; this.onNotice(); }
    return true;
  }
  onNotice() { this.game.audio && this.game.audio.sfx('notice', this.pos); }

  moveToward(x, z, speed, dt, accel = 20) {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    const vx = d > 0.05 ? dx / d * speed : 0, vz = d > 0.05 ? dz / d * speed : 0;
    this.vel.x = approach(this.vel.x, vx, accel * dt); this.vel.z = approach(this.vel.z, vz, accel * dt);
    return d;
  }
  brake(dt, k = 14) { this.vel.x = approach(this.vel.x, 0, k * dt); this.vel.z = approach(this.vel.z, 0, k * dt); }

  physics(dt) {
    const world = this.game.world, p = this.pos;
    let vx = this.vel.x + this.knock.x, vz = this.vel.z + this.knock.z;
    this.knock.multiplyScalar(Math.pow(0.004, dt));
    if (this.flying) {
      p.x += vx * dt; p.z += vz * dt; p.y += this.vel.y * dt;
      const r = world.resolve(p.x, p.z, this.radius * 0.8, p.y - 0.2, p.y + 0.4, p.y - 0.3, _res);
      p.x = r.x; p.z = r.z;
      return;
    }
    let nx = p.x + vx * dt, nz = p.z + vz * dt;
    // ledge avoidance (unless being knocked back)
    if (this.grounded && !this.noLedgeCheck) {
      const ahead = world.ground(nx + Math.sign(vx) * this.radius * 0.6, nz + Math.sign(vz) * this.radius * 0.6, 0.1, p.y + 0.5, _g);
      if (ahead.y < p.y - 1.2 && this.knock.lengthSq() < 4) { nx = p.x; nz = p.z; this.vel.x = 0; this.vel.z = 0; this.blockedLedge = true; } else this.blockedLedge = false;
      const w = world.waterAt(nx, nz); if (w && w.deep && !this.canSwim) { nx = p.x; nz = p.z; }
    }
    const r = world.resolve(nx, nz, this.radius, p.y, p.y + this.height, p.y + (this.grounded ? 0.45 : 0.05), _res);
    this.hitWall = r.hit;
    p.x = r.x; p.z = r.z;
    const g = world.ground(p.x, p.z, this.radius, p.y + (this.grounded ? 0.45 : 0.05), _g);
    if (this.grounded && g.y > p.y - 0.5 && this.vel.y <= 0) { p.y = g.y; this.vel.y = 0; }
    else {
      this.grounded = false;
      this.vel.y -= 26 * dt;
      p.y += this.vel.y * dt;
      if (this.vel.y <= 0 && p.y <= g.y) { p.y = g.y; this.vel.y = 0; this.grounded = true; this.onLand && this.onLand(); }
    }
    if (p.y < world.killY) { this.dead = true; this.remove = true; }
  }

  tick(dt) {
    this.prev.copy(this.pos); this.prevYaw = this.yaw;
    this.t += dt; this.stateT += dt;
    if (this.flashT > 0) this.flashT -= dt;
    if (this.dead) { this.deathT += dt; if (this.deathT > 0.55) this.remove = true; return; }
    if (this.stun > 0) { this.stun -= dt; this.brake(dt); this.onStunTick && this.onStunTick(dt); }
    else this.think(dt);
    this.physics(dt);
  }
  think(dt) {}

  // Melee attack against the player within range/arc. Returns result of damagePlayer.
  strike(q, range, arc = 1.2, opts = {}) {
    const p = this.player;
    if (p.state === 'dead') return false;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d > range + p.radius || Math.abs(p.pos.y - this.pos.y) > 1.6) return false;
    if (d > 0.5 && Math.abs(angleDiff(this.yaw, Math.atan2(dx, dz))) > arc) return false;
    const res = this.game.combat.damagePlayer(q, this, { melee: true, ...opts });
    if (res === 'parried') this.onParried();
    return res;
  }
  onParried() {
    this.stun = 2.0; this.setState('stunned');
    this.game.fx.flare(this.pos.x, this.pos.y + 0.6, this.pos.z, 1.2);
    this.game.audio && this.game.audio.sfx('parry', this.pos);
    this.game.combat.hitStop(0.1); this.game.camRig.shake(0.3);
    this.game.emit('parry', this);
  }

  hurt(dmg, info = {}) {
    if (this.dead) return false;
    return this.takeDamage(dmg, info);
  }
  takeDamage(dmg, info = {}) {
    this.hp -= dmg;
    this.flashT = 0.16;
    const k = info.knock ?? 3;
    if (info.nx !== undefined) {
      const kk = this.heavy ? k * 0.3 : k;
      this.knock.x += info.nx * kk; this.knock.z += info.nz * kk;
      if (info.hook && !this.heavy) { this.knock.x -= info.nx * 9; this.knock.z -= info.nz * 9; }
    }
    this.game.audio && this.game.audio.sfx(this.hitSfx || 'hit', this.pos);
    if (this.hp <= 0) this.die(info);
    else this.onHurt && this.onHurt(info);
    return true;
  }
  die(info) {
    this.dead = true; this.deathT = 0; this.vel.set(0, 0, 0);
    const p = this.pos;
    this.game.fx.shadowPuff(p.x, p.y + this.height * 0.4, p.z, 16);
    this.game.fx.burst(p.x, p.y + this.height * 0.5, p.z, this.deathColor || 0xb090ff, 14, 4);
    this.game.audio && this.game.audio.sfx(this.deathSfx || 'poof', p);
    if (!this.noDrops) dropLoot(this.game, this.area, p.x, p.y + 0.3, p.z, this.drops);
    this.game.state.stats.enemies++;
    this.game.emit('enemyKilled', this);
    if (this.game.player.locked === this) this.game.combat.setLock(null);
  }

  onFlare(x, z, r) {}      // lantern flare nearby
  onBeam(dt, hit) {}       // Focus beam touching us
  onBloom() {}

  render(alpha, dt) {
    const g = this.group;
    g.position.lerpVectors(this.prev, this.pos, alpha);
    g.rotation.y = lerpAngle(this.prevYaw, this.yaw, alpha);
    this.animate(dt, alpha);
    const f = this.mat.userData.flash.value;
    if (this.flashT > 0) f.set(1, 1, 1, 0.75); else if (this.stun > 0 && !this.dead) f.set(1, 0.9, 0.5, 0.18 + 0.12 * Math.sin(this.t * 20)); else f.w = 0;
    if (this.dead) { const k = Math.min(1, this.deathT / 0.5); g.scale.setScalar((this.baseScale || 1) * (1 - k * 0.9)); }
    if (this.blob) {
      const show = !this.game.renderer.preset.shadows && !this.dead && this.group.visible;
      this.blob.visible = show;
      if (show) { const gg = this.game.world.ground(g.position.x, g.position.z, 0.2, g.position.y + 0.5, _g); this.blob.position.set(g.position.x, gg.y + 0.03, g.position.z); }
    }
  }
  animate(dt) {}
  addBlob(size) { this.blob = blobShadow(M.shadowBlob, size); this.area.group.add(this.blob); }
  dispose() { if (this.group.parent) this.group.parent.remove(this.group); if (this.blob && this.blob.parent) this.blob.parent.remove(this.blob); }
}
const _hp = new THREE.Vector3();

function eyes(b, x, y, z, sep, size, color = 0xfff6e0) {
  b.box(x - sep, y, z, size, size * 1.3, size * 0.5, color, { jitter: 0 });
  b.box(x + sep, y, z, size, size * 1.3, size * 0.5, color, { jitter: 0 });
}

// ======================================================================== Hushling
export class Hushling extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: 2, radius: 0.42, height: 0.8, drops: { bits: [1, 2], heart: 0.18, oil: 0.2 } });
    const b = new MeshBuilder(101);
    b.ico(0, 0.42, 0, 0.45, 0x2a2048, { detail: 1, sy: 0.85 });
    b.ico(0, 0.62, -0.18, 0.28, 0x34285a, { detail: 0 });
    for (let i = 0; i < 5; i++) b.cone(Math.cos(i * 1.3) * 0.25, 0.65, -0.2 + Math.sin(i * 1.3) * 0.2, 0.09, 0.32, 0x3c2e66, 4, { pitch: -0.6, yaw: i });
    this.body = b.mesh(this.mat, { cast: true }); this.body.matrixAutoUpdate = true; this.group.add(this.body);
    const e = new MeshBuilder(102); eyes(e, 0, 0.55, 0.38, 0.13, 0.1);
    this.eyes = e.mesh(M.glow); this.eyes.matrixAutoUpdate = true; this.body.add(this.eyes);
    this.hopT = 0; this.deathColor = 0x8a70e0;
    this.addBlob(0.9);
  }
  think(dt) {
    const p = this.player, L = this.game.lantern;
    const d = this.dist2D();
    const sees = this.perceive(8);
    const bright = L && L.brightening && d < L.radius + 1.5;
    switch (this.state) {
      case 'idle':
        this.hop(dt, this.home.x + Math.sin(this.t * 0.4) * 2.5, this.home.z + Math.cos(this.t * 0.3) * 2.5, 1.2);
        if (sees) this.setState('chase');
        break;
      case 'chase':
        if (bright) { this.setState('flee'); break; }
        this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 8, dt);
        if (d < 2.1 && this.grounded) { this.setState('windup'); this.vel.set(0, 0, 0); this.game.audio && this.game.audio.sfx('hushTell', this.pos); break; }
        this.hop(dt, p.pos.x, p.pos.z, 2.8);
        if (!sees && d > 14) { this.noticed = false; this.setState('idle'); }
        break;
      case 'windup':
        this.brake(dt); this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 10, dt);
        if (bright) { this.setState('flee'); break; }
        if (this.stateT > 0.55) { this.setState('lunge'); this.vel.x = Math.sin(this.yaw) * 6.5; this.vel.z = Math.cos(this.yaw) * 6.5; this.vel.y = 4.5; this.grounded = false; this.hitDone = false; }
        break;
      case 'lunge':
        if (!this.hitDone && this.stateT > 0.08 && this.strike(2, 0.9, 1.6)) this.hitDone = true;
        if (this.stateT > 0.45 && this.grounded) { this.setState('recover'); }
        break;
      case 'recover': this.brake(dt); if (this.stateT > 0.7) this.setState('chase'); break;
      case 'flee': {
        const ax = this.pos.x - p.pos.x, az = this.pos.z - p.pos.z, l = Math.hypot(ax, az) || 1;
        this.hop(dt, this.pos.x + ax / l * 4, this.pos.z + az / l * 4, 3.4);
        this.faceYaw(Math.atan2(ax, az), 8, dt);
        if (Math.random() < 0.08) this.game.fx.smoke(this.pos.x, this.pos.y + 0.4, this.pos.z, 1);
        if (!bright && this.stateT > 0.8) this.setState('chase');
        break;
      }
      case 'stunned': if (this.stun <= 0) this.setState('chase'); break;
    }
  }
  hop(dt, tx, tz, speed) {
    if (this.grounded) {
      this.hopT -= dt;
      this.brake(dt, 10);
      if (this.hopT <= 0) {
        const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 0.4) { this.vel.x = dx / d * speed; this.vel.z = dz / d * speed; this.vel.y = 3.6; this.grounded = false; this.yaw = Math.atan2(dx, dz); }
        this.hopT = 0.25 + Math.random() * 0.2;
      }
    }
  }
  onFlare(x, z, r) { const d = Math.hypot(this.pos.x - x, this.pos.z - z); if (d < r + 1.5) { this.stun = Math.max(this.stun, 0.8); this.setState('flee'); } }
  onBeam(dt) { this.stun = Math.max(this.stun, 0.4); if (Math.random() < dt * 2) this.takeDamage(1, {}); }
  animate(dt) {
    const b = this.body;
    let sy = 1;
    if (!this.grounded) sy = 1.15 + clamp(this.vel.y * 0.03, -0.15, 0.1);
    else if (this.state === 'windup') sy = 0.62 + Math.sin(this.stateT * 40) * 0.04;
    else sy = 1 + Math.sin(this.t * 6) * 0.04;
    b.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    this.eyes.scale.setScalar(this.state === 'windup' ? 1.4 : 1);
    if (Math.random() < 0.05) this.game.fx.smoke(this.group.position.x, this.group.position.y + 0.5, this.group.position.z, 1, 0x241a40);
  }
}

// ======================================================================== Mothling
export class Mothling extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: 1, radius: 0.3, height: 0.4, flying: true, drops: { bits: [0, 1], heart: 0.05, oil: 0.3 } });
    this.pos.y = this.home.y + 1.4 + Math.random() * 1.2;
    this.prev.copy(this.pos);
    const b = new MeshBuilder(111);
    b.ico(0, 0, 0, 0.12, 0x4a4058, { sz: 1.6, detail: 0 });
    b.ico(0, 0.02, 0.18, 0.08, 0x5a5068, { detail: 0 });
    this.body = b.mesh(this.mat); this.body.matrixAutoUpdate = true; this.group.add(this.body);
    const wing = (side) => { const w = new MeshBuilder(112 + side); w.box(side * 0.2, 0, 0.02, 0.36, 0.02, 0.3, 0x8a7aa0, { jitter: 0.15 }); w.box(side * 0.16, 0, -0.16, 0.24, 0.02, 0.2, 0x6a5a80); const m = w.mesh(this.mat); m.matrixAutoUpdate = true; this.body.add(m); return m; };
    this.wL = wing(-1); this.wR = wing(1);
    const e = new MeshBuilder(115); eyes(e, 0, 0.04, 0.25, 0.05, 0.04, 0xffe0f0);
    this.eyeM = e.mesh(M.glow); this.eyeM.matrixAutoUpdate = true; this.body.add(this.eyeM);
    this.group.scale.setScalar(0.62); this.baseScale = 0.62;
    this.orbitA = Math.random() * TAU; this.orbitR = 0.9 + Math.random() * 0.6; this.nibbleCD = 1.5 + Math.random() * 2.5;
    this.canLock = false; this.deathColor = 0xe0d0ff; this.interest = 0;
    this.aggro = def.aggro || 9;
  }
  think(dt) {
    const p = this.player, L = this.game.lantern, d = this.dist2D();
    const lit = L && !p.sneaking && L.lit;
    const range = L && L.brightening ? 15 : this.aggro;
    if (lit && d < range && p.state !== 'dead') this.interest = Math.min(2, this.interest + dt * 2); else this.interest -= dt * (p.sneaking ? 1.6 : 0.5);
    this.orbitA += dt * (this.state === 'swarm' ? 2.6 : 1.3);
    let tx, ty, tz;
    if (this.interest > 0) {
      if (this.state === 'idle') { this.setState('swarm'); if (Math.random() < 0.3) this.game.audio && this.game.audio.sfx('moths', this.pos); }
      tx = p.pos.x + Math.cos(this.orbitA) * this.orbitR; tz = p.pos.z + Math.sin(this.orbitA) * this.orbitR; ty = p.pos.y + 1.1 + Math.sin(this.t * 3) * 0.3;
      if (this.state === 'swarm') {
        this.nibbleCD -= dt;
        if (this.nibbleCD <= 0) { this.setState('windup'); }
      } else if (this.state === 'windup') {
        if (this.stateT > 0.45) { this.setState('dart'); this.hitDone = false; }
      } else if (this.state === 'dart') {
        tx = p.pos.x; tz = p.pos.z; ty = p.pos.y + 0.9;
        if (!this.hitDone && Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z) < 0.6) {
          this.hitDone = true;
          const res = this.game.combat.damagePlayer(1, this, { melee: true });
          if (res === 'parried') { this.takeDamage(1, {}); return; }
          if (res && this.game.lantern) this.game.lantern.drain(8);
        }
        if (this.stateT > 0.5) { this.setState('swarm'); this.nibbleCD = 2 + Math.random() * 3; }
      } else if (this.state === 'stunned' && this.stun <= 0) this.setState('swarm');
    } else {
      if (this.state !== 'idle') this.setState('idle');
      tx = this.home.x + Math.cos(this.orbitA) * 1.6; tz = this.home.z + Math.sin(this.orbitA) * 1.6; ty = this.home.y + 1.8 + Math.sin(this.t * 2) * 0.4;
    }
    const sp = this.state === 'dart' ? 9 : this.state === 'swarm' || this.state === 'windup' ? 6 : 3;
    this.moveToward(tx, tz, sp, dt, 30);
    this.vel.y = (ty - this.pos.y) * 4;
    this.yaw = Math.atan2(this.vel.x, this.vel.z);
  }
  onFlare(x, z, r) { const d = Math.hypot(this.pos.x - x, this.pos.z - z); if (d < r + 0.8) this.takeDamage(1, { nx: (this.pos.x - x) / (d || 1), nz: (this.pos.z - z) / (d || 1), knock: 4 }); }
  onBeam() { this.takeDamage(1, {}); }
  hurt(dmg, info) { return super.hurt(1, info); }
  animate() {
    const f = Math.sin(this.t * (this.state === 'idle' ? 22 : 34)) * 0.9;
    this.wL.rotation.z = f; this.wR.rotation.z = -f;
    const c = this.state === 'windup' ? 1.8 : 1;
    this.eyeM.scale.setScalar(c);
    this.mat.userData.flash.value.set(1, 1, 1, this.state === 'windup' ? 0.6 : 0);
  }
}

// ======================================================================== Glass Beetle
export class GlassBeetle extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: 3, radius: 0.7, height: 0.9, drops: { bits: [2, 4], heart: 0.25, oil: 0.1 } });
    const b = new MeshBuilder(121);
    b.box(0, 0.35, 0, 0.8, 0.3, 1.2, 0x2a2a34);
    b.box(0, 0.35, 0.72, 0.5, 0.3, 0.35, 0x34343e);
    b.cone(0, 0.45, 0.85, 0.08, 0.45, 0xc0e0e0, 5, { pitch: Math.PI / 2 - 0.3 });
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box(s * 0.5, 0.18, -0.35 + i * 0.35, 0.4, 0.07, 0.08, 0x1a1a22, { roll: s * 0.4 });
    this.body = b.mesh(this.mat, { cast: true }); this.body.matrixAutoUpdate = true; this.group.add(this.body);
    const sh = new MeshBuilder(122);
    sh.ico(0, 0.55, -0.05, 0.62, 0x4ab0b8, { detail: 0, sx: 1.05, sy: 0.55, sz: 1.25, jitter: 0.2 });
    sh.ico(0, 0.72, -0.05, 0.38, 0x8ae0e0, { detail: 0, sx: 0.9, sy: 0.45, sz: 1.1, jitter: 0.15 });
    this.shell = sh.mesh(this.mat, { cast: true }); this.shell.matrixAutoUpdate = true; this.body.add(this.shell);
    const e = new MeshBuilder(123); eyes(e, 0, 0.42, 0.9, 0.14, 0.07, 0x9af0ff);
    this.eyeM = e.mesh(M.glow); this.eyeM.matrixAutoUpdate = true; this.body.add(this.eyeM);
    this.flipped = false; this.hitSfx = 'hit'; this.deathColor = 0x8ae0e0;
    this.addBlob(1.6);
  }
  hurt(dmg, info = {}) {
    if (this.dead) return false;
    if (!this.flipped) {
      if (info.hook || info.plunge || info.kind === 'reflect') { this.flip(); return true; }
      this.knock.x += (info.nx || 0) * 2; this.knock.z += (info.nz || 0) * 2;
      return 'blocked';
    }
    return this.takeDamage(dmg, info);
  }
  flip() { this.flipped = true; this.setState('flipped'); this.vel.set(0, 4, 0); this.grounded = false; this.game.audio && this.game.audio.sfx('flip', this.pos); this.game.fx.sparks(this.pos.x, this.pos.y + 0.5, this.pos.z, 10, 0x9af0ff); }
  onParried() { this.flip(); this.game.combat.hitStop(0.1); this.game.audio && this.game.audio.sfx('parry', this.pos); }
  think(dt) {
    const p = this.player, d = this.dist2D();
    switch (this.state) {
      case 'idle':
        this.moveToward(this.home.x + Math.sin(this.t * 0.2) * 3, this.home.z + Math.cos(this.t * 0.17) * 3, 1.2, dt);
        this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 3, dt);
        if (this.perceive(9)) this.setState('approach');
        break;
      case 'approach':
        this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 4, dt);
        if (d > 5) this.moveToward(p.pos.x, p.pos.z, 2.4, dt); else this.brake(dt);
        if (d < 7 && this.stateT > 0.8 && this.facingPlayer(0.3)) { this.setState('windup'); this.game.audio && this.game.audio.sfx('scrape', this.pos); }
        if (d > 16) { this.noticed = false; this.setState('idle'); }
        break;
      case 'windup':
        this.brake(dt); this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 5, dt);
        if (Math.random() < 0.3) this.game.fx.dust(this.pos.x - Math.sin(this.yaw) * 0.6, this.pos.y, this.pos.z - Math.cos(this.yaw) * 0.6, 1);
        if (this.stateT > 0.75) { this.setState('charge'); this.hitDone = false; }
        break;
      case 'charge':
        this.vel.x = Math.sin(this.yaw) * 9; this.vel.z = Math.cos(this.yaw) * 9;
        if (!this.hitDone && this.strike(2, 1.0, 0.9)) this.hitDone = true;
        if (this.hitWall && this.stateT > 0.1) { this.setState('dazed'); this.game.camRig.shake(0.2); this.game.audio && this.game.audio.sfx('thud', this.pos); this.vel.set(0, 0, 0); }
        else if (this.stateT > 1.1 || this.blockedLedge) this.setState('recover');
        break;
      case 'dazed': this.brake(dt); if (this.stateT > 1.4) this.setState('approach'); break;
      case 'recover': this.brake(dt, 10); if (this.stateT > 0.8) this.setState('approach'); break;
      case 'flipped': this.brake(dt); if (this.stateT > 3.2) { this.flipped = false; this.setState('approach'); this.vel.y = 3; this.grounded = false; } break;
      case 'stunned': if (this.stun <= 0) this.setState('approach'); break;
    }
  }
  onBeam(dt) { if (!this.flipped) { this.stun = Math.max(this.stun, 0.3); } }
  animate(dt) {
    const target = this.flipped ? Math.PI : 0;
    this.body.rotation.z = damp(this.body.rotation.z, target, 10, dt);
    this.body.position.y = this.flipped ? 0.95 : 0;
    this.body.rotation.x = this.state === 'windup' ? -0.25 + Math.sin(this.t * 30) * 0.05 : 0;
    if (this.flipped) this.body.rotation.y = Math.sin(this.t * 14) * 0.08; else this.body.rotation.y = 0;
  }
}

// ======================================================================== Lampless Sentinel
export class Sentinel extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: def.hp || 6, radius: 0.55, height: 1.9, drops: { bits: [4, 7], heart: 0.4, oil: 0.2 } });
    this.heavy = true;
    const r = buildHumanoid({ scale: 1.45, material: this.mat, coat: 0x3a3c48, sleeve: 0x30323c, cuff: 0x22232a, coatLen: 0.18, pants: 0x2a2a32, boots: 0x1a1a20, skin: 0x2a2a32, glove: 0x2a2a32, hat: 'none', torsoW: 0.5, collar: 0x4a4c5a, belt: 0x6a5a3a });
    this.rig = r; this.group.add(r.root);
    // lampless head: an empty iron lantern cage
    r.headMesh.visible = false;
    const hb = new MeshBuilder(131);
    hb.cyl(0, 0.02, 0, 0.26, 0.06, 0x22232a, 6);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; hb.box(Math.cos(a) * 0.22, 0.25, Math.sin(a) * 0.22, 0.04, 0.42, 0.04, 0x2a2b33); }
    hb.cylT(0, 0.46, 0, 0.08, 0.28, 0.14, 0x22232a, 6); hb.cyl(0, 0.6, 0, 0.05, 0.12, 0x22232a, 6);
    hb.ico(0, 0.22, 0, 0.16, 0x3a3050, { detail: 0 });
    const head = hb.mesh(this.mat, { cast: true }); head.matrixAutoUpdate = true; r.head.add(head);
    const eb = new MeshBuilder(132); eyes(eb, 0, 0.25, 0.12, 0.06, 0.05, 0xb090ff);
    this.eyeM = eb.mesh(M.glow); this.eyeM.matrixAutoUpdate = true; r.head.add(this.eyeM);
    // shield on left arm
    const sb = new MeshBuilder(133);
    sb.box(0, 0, 0, 0.75, 1.0, 0.1, 0x4a4c58); sb.box(0, 0, 0.06, 0.12, 0.8, 0.04, 0x8a6aa0); sb.box(0, 0.1, 0.06, 0.5, 0.12, 0.04, 0x8a6aa0);
    sb.box(0, 0.48, 0, 0.8, 0.1, 0.14, 0x6a6c78); sb.box(0, -0.48, 0, 0.6, 0.1, 0.14, 0x6a6c78);
    this.shield = sb.mesh(this.mat, { cast: true }); this.shield.matrixAutoUpdate = true;
    this.shield.position.set(0.05, 0.1, 0.25); r.handL.add(this.shield);
    // pole-axe in right hand
    const ab = new MeshBuilder(134);
    ab.cyl(0, -0.4, 0, 0.04, 2.1, 0x3a2a20, 6); ab.box(0.18, 1.45, 0, 0.36, 0.5, 0.06, 0x8a8c98); ab.cone(0, 1.65, 0, 0.06, 0.3, 0x8a8c98, 4);
    this.axe = ab.mesh(this.mat, { cast: true }); this.axe.matrixAutoUpdate = true;
    const ah = new THREE.Group(); ah.add(this.axe); ah.rotation.x = 0.3; r.handR.add(ah); this.axeHolder = ah;
    this.hasShield = def.noShield ? false : true; this.shield.visible = this.hasShield;
    this.hitSfx = 'hit'; this.deathColor = 0xb090ff; this.attackCD = 1;
    this.turnRate = 2.2;
    this.addBlob(1.4);
    this.aggro = def.aggro || 10;
  }
  hurt(dmg, info = {}) {
    if (this.dead) return false;
    const p = this.player;
    const fromFront = Math.abs(angleDiff(this.yaw, this.yawTo(p.pos.x, p.pos.z))) < 1.25;
    if (this.hasShield && info.hook && fromFront) { this.loseShield(); return true; }
    if (this.hasShield && fromFront && this.stun <= 0 && info.kind !== 'beam') {
      this.knock.x += (info.nx || 0) * 1.5; this.knock.z += (info.nz || 0) * 1.5;
      this.shieldFlash = 0.2;
      if (this.state === 'approach' && Math.random() < 0.35) this.setState('bashWind');
      return 'blocked';
    }
    if (!this.noticed) { this.noticed = true; this.setState('approach'); }
    return this.takeDamage(dmg, info);
  }
  loseShield() {
    this.hasShield = false; this.shield.visible = false; this.stun = 1.2; this.setState('stunned');
    const p = this.pos;
    this.game.fx.sparks(p.x, p.y + 1.2, p.z, 20, 0xd0d8ff, 6);
    this.game.audio && this.game.audio.sfx('shieldBreak', p);
    this.game.combat.hitStop(0.1); this.game.camRig.shake(0.35);
    this.game.emit('shieldTorn', this);
  }
  think(dt) {
    const p = this.player, d = this.dist2D();
    this.attackCD -= dt;
    switch (this.state) {
      case 'idle':
        this.brake(dt);
        if (this.def.patrol) { this.moveToward(this.home.x + Math.sin(this.t * 0.25) * 4, this.home.z, 1, dt); this.faceYaw(Math.atan2(this.vel.x, this.vel.z), 2, dt); }
        if (this.perceive(this.aggro) || this.def.alwaysAggro) this.setState('approach');
        break;
      case 'approach':
        this.faceYaw(this.yawTo(p.pos.x, p.pos.z), this.turnRate, dt);
        if (d > 2.2) this.moveToward(p.pos.x, p.pos.z, this.hasShield ? 1.8 : 2.6, dt); else this.brake(dt);
        if (d < 2.7 && this.attackCD <= 0 && this.facingPlayer(0.5)) { this.setState(Math.random() < 0.65 || !this.hasShield ? 'slamWind' : 'bashWind'); this.game.audio && this.game.audio.sfx('sentinelTell', this.pos); }
        break;
      case 'slamWind': this.brake(dt); this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 1.2, dt); if (this.stateT > 0.85) { this.setState('slam'); this.hitDone = false; } break;
      case 'slam':
        if (!this.hitDone && this.stateT > 0.08) {
          this.hitDone = true;
          const fx = this.pos.x + Math.sin(this.yaw) * 1.8, fz = this.pos.z + Math.cos(this.yaw) * 1.8;
          this.game.fx.ring(fx, this.pos.y + 0.1, fz, 1.0, 0xb090ff); this.game.fx.dust(fx, this.pos.y, fz, 8);
          this.game.camRig.shake(0.3); this.game.audio && this.game.audio.sfx('slam', this.pos);
          this.strike(3, 2.9, 0.6);
        }
        if (this.stateT > 1.1) { this.setState('approach'); this.attackCD = 1.2 + Math.random(); }
        break;
      case 'bashWind': this.brake(dt); this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 4, dt); if (this.stateT > 0.5) { this.setState('bash'); this.hitDone = false; } break;
      case 'bash':
        if (this.stateT < 0.25) { this.vel.x = Math.sin(this.yaw) * 7; this.vel.z = Math.cos(this.yaw) * 7; } else this.brake(dt);
        if (!this.hitDone && this.strike(2, 1.4, 0.7)) this.hitDone = true;
        if (this.stateT > 0.7) { this.setState('approach'); this.attackCD = 1 + Math.random(); }
        break;
      case 'stunned': if (this.stun <= 0) this.setState('approach'); break;
    }
  }
  onBeam(dt) { this.stun = Math.max(this.stun, 0.5); if (this.state !== 'stunned') this.setState('stunned'); }
  animate(dt) {
    const r = this.rig;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    animateHumanoid(r, { mode: 'move', speed: sp, t: this.t, dt });
    r.armL.rotation.set(-1.1, 0.2, -0.2); // shield up
    if (this.state === 'slamWind') { const k = Math.min(1, this.stateT / 0.6); r.armR.rotation.set(-2.9 * k, 0, 0.2); this.axeHolder.rotation.x = 0.3 + k * 0.6; r.body.rotation.x = -0.2 * k; }
    else if (this.state === 'slam') { const k = Math.min(1, this.stateT / 0.12); r.armR.rotation.set(-2.9 + k * 2.2, 0, 0.2); this.axeHolder.rotation.x = 0.9 + k * 0.9; r.body.rotation.x = 0.35 * k; }
    else if (this.state === 'bashWind') { r.body.position.y -= 0.15; r.armL.rotation.set(-1.4, 0.4, -0.1); }
    else if (this.state === 'bash') { r.armL.rotation.set(-1.6, 0, 0); r.body.rotation.x = 0.3; }
    else if (this.state === 'stunned') { r.body.rotation.x = -0.25; r.armL.rotation.set(-0.3, 0, -0.5); r.head.rotation.z = Math.sin(this.t * 6) * 0.2; }
    else { r.armR.rotation.set(-0.5, 0, 0.2); this.axeHolder.rotation.x = 0.5; }
    if (this.shieldFlash > 0) { this.shieldFlash -= dt; this.shield.scale.setScalar(1.08); } else this.shield.scale.setScalar(1);
  }
}

// ======================================================================== Wisp Archer
export class WispArcher extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: 2, radius: 0.45, height: 1.2, flying: true, drops: { bits: [2, 3], heart: 0.2, oil: 0.25 } });
    this.baseY = this.pos.y + 1.4; this.pos.y = this.baseY; this.prev.copy(this.pos);
    const b = new MeshBuilder(141);
    b.cone(0, -0.7, 0, 0.45, 1.1, 0x2a1e40, 7, { jitter: 0.15 });
    for (let i = 0; i < 6; i++) b.cone(Math.cos(i) * 0.3, -0.85, Math.sin(i) * 0.3, 0.12, 0.35, 0x221834, 4, { pitch: Math.PI });
    b.ico(0, 0.35, -0.05, 0.28, 0x2a1e40, { detail: 0, sy: 1.1 });
    this.body = b.mesh(this.mat, { cast: true }); this.body.matrixAutoUpdate = true; this.group.add(this.body);
    const gb = new MeshBuilder(142);
    gb.ico(0, 0.32, 0.08, 0.17, 0xd8c8ff, { detail: 0 });
    gb.add(new THREE.TorusGeometry(0.45, 0.03, 3, 10, Math.PI).toNonIndexed(), 0.35, 0.05, 0.25, 1, 1, 1, 0xb8a0ff, { roll: Math.PI / 2, yaw: 0.2 });
    this.glow = gb.mesh(M.glow); this.glow.matrixAutoUpdate = true; this.body.add(this.glow);
    this.shootCD = 1.5 + Math.random(); this.deathColor = 0xd8c8ff;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
  }
  think(dt) {
    const p = this.player, d = this.dist2D();
    this.vel.y = (this.baseY + Math.sin(this.t * 1.7) * 0.25 - this.pos.y) * 3;
    switch (this.state) {
      case 'idle': this.brake(dt); if (this.perceive(13)) this.setState('engage'); break;
      case 'engage': {
        this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 6, dt);
        const ax = this.pos.x - p.pos.x, az = this.pos.z - p.pos.z, l = Math.hypot(ax, az) || 1;
        let tx = this.pos.x + (-az / l) * this.strafeDir * 2, tz = this.pos.z + (ax / l) * this.strafeDir * 2;
        if (d < 5.5) { tx += ax / l * 3; tz += az / l * 3; } else if (d > 10) { tx -= ax / l * 3; tz -= az / l * 3; }
        this.moveToward(tx, tz, 2.4, dt, 8);
        if (this.hitWall && Math.random() < 0.05) this.strafeDir *= -1;
        this.shootCD -= dt;
        if (this.shootCD <= 0 && d < 15 && this.perceive(16)) { this.setState('windup'); this.game.audio && this.game.audio.sfx('wispTell', this.pos); }
        if (d > 22) { this.noticed = false; this.setState('idle'); }
        break;
      }
      case 'windup':
        this.brake(dt); this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 8, dt);
        if (this.stateT > 0.85) {
          const ox = this.pos.x + Math.sin(this.yaw) * 0.5, oy = this.pos.y + 0.3, oz = this.pos.z + Math.cos(this.yaw) * 0.5;
          const tx = p.pos.x + p.vel.x * 0.25, ty = p.pos.y + 0.8, tz = p.pos.z + p.vel.z * 0.25;
          const dx = tx - ox, dy = ty - oy, dz = tz - oz, l = Math.hypot(dx, dy, dz) || 1;
          const sp = 10.5;
          this.area.addEntity(new Projectile(this.game, this.area, { x: ox, y: oy, z: oz, vx: dx / l * sp, vy: dy / l * sp, vz: dz / l * sp, owner: this, dmg: 2, color: 0xc8b0ff, kind: 'bolt', homing: 1.2 }));
          this.game.audio && this.game.audio.sfx('wispShoot', this.pos);
          this.setState('engage'); this.shootCD = 2.2 + Math.random() * 1.5;
        }
        break;
      case 'stunned': this.vel.y = (this.home.y + 0.5 - this.pos.y) * 3; if (this.stun <= 0) this.setState('engage'); break;
    }
  }
  onBeam(dt) { this.stun = Math.max(this.stun, 1.5); this.setState('stunned'); }
  animate(dt) {
    const k = this.state === 'windup' ? 1 + this.stateT * 1.6 : 1;
    this.glow.scale.setScalar(k);
    this.body.rotation.z = Math.sin(this.t * 2) * 0.08;
    if (Math.random() < 0.25) this.game.fx.add.spawn(this.group.position.x + (Math.random() - 0.5) * 0.4, this.group.position.y - 0.6, this.group.position.z + (Math.random() - 0.5) * 0.4, 0, -0.4, 0, 0.6, 0.18, 0.02, 0x9a80ff, 0.7);
  }
}

// ======================================================================== Thornrat
export class Thornrat extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: 2, radius: 0.45, height: 0.6, drops: { bits: [1, 3], heart: 0.2, oil: 0.15 } });
    const b = new MeshBuilder(151);
    b.ico(0, 0.3, 0, 0.32, 0x6a5038, { detail: 0, sz: 1.5 });
    b.ico(0, 0.32, 0.45, 0.18, 0x7a5a40, { detail: 0, sz: 1.3 });
    b.cone(0, 0.32, 0.65, 0.06, 0.15, 0xd08080, 4, { pitch: Math.PI / 2 });
    for (let i = 0; i < 7; i++) b.cone((i % 2 ? 0.12 : -0.12), 0.45, -0.3 + i * 0.1, 0.07, 0.32, 0x4a5a2a, 4, { pitch: -0.4, roll: i % 2 ? -0.3 : 0.3 });
    b.box(0, 0.25, -0.75, 0.05, 0.05, 0.6, 0x5a4030, { pitch: 0.2 });
    for (const s of [-1, 1]) b.box(s * 0.1, 0.48, 0.42, 0.06, 0.12, 0.04, 0x7a5a40);
    this.body = b.mesh(this.mat, { cast: true }); this.body.matrixAutoUpdate = true; this.group.add(this.body);
    const e = new MeshBuilder(152); eyes(e, 0, 0.38, 0.62, 0.08, 0.05, 0xff6040);
    this.eyeM = e.mesh(M.glow); this.eyeM.matrixAutoUpdate = true; this.body.add(this.eyeM);
    const mb = new MeshBuilder(153);
    mb.dodec(0, 0.05, 0, 0.5, 0x6a5038, { sy: 0.45, jitter: 0.15 }); mb.dodec(0.2, 0.05, -0.3, 0.3, 0x5a4430, { sy: 0.4 });
    this.mound = mb.mesh(this.mat); this.mound.matrixAutoUpdate = true; this.group.add(this.mound);
    this.burrowed = true; this.state = 'burrowed'; this.canLock = false; this.deathColor = 0xc0a060;
    this.hitSfx = 'hit';
  }
  hurt(dmg, info) { if (this.burrowed) return false; return super.hurt(dmg, info); }
  think(dt) {
    const p = this.player, d = this.dist2D();
    switch (this.state) {
      case 'burrowed': {
        const hunt = this.perceive(10);
        if (hunt) { this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 6, dt); this.moveToward(p.pos.x, p.pos.z, 3.4, dt); }
        else { this.moveToward(this.home.x + Math.sin(this.t * 0.5) * 3, this.home.z + Math.cos(this.t * 0.4) * 3, 1.5, dt); this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 4, dt); }
        if (Math.random() < 0.3 && Math.hypot(this.vel.x, this.vel.z) > 0.5) this.game.fx.dust(this.pos.x, this.pos.y, this.pos.z, 1, 0x8a6a48);
        if (hunt && d < 1.3) { this.setState('tell'); this.vel.set(0, 0, 0); this.game.audio && this.game.audio.sfx('rumble', this.pos); }
        break;
      }
      case 'tell': this.brake(dt, 30); if (Math.random() < 0.5) this.game.fx.dust(this.pos.x, this.pos.y, this.pos.z, 1, 0x8a6a48);
        if (this.stateT > 0.6) { this.burrowed = false; this.canLock = true; this.setState('bite'); this.hitDone = false; this.vel.y = 3.5; this.grounded = false; this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 100, 1); this.game.fx.dust(this.pos.x, this.pos.y, this.pos.z, 8, 0x8a6a48); this.game.audio && this.game.audio.sfx('popup', this.pos); }
        break;
      case 'bite': if (!this.hitDone && this.stateT > 0.1) { this.hitDone = true; this.strike(2, 1.5, 1.4); } if (this.stateT > 0.3) this.setState('surfaced'); break;
      case 'surfaced': this.brake(dt); if (this.stateT > 1.4) this.burrow(); break;
      case 'stunned': if (this.stun <= 0) this.burrow(); break;
    }
  }
  burrow() {
    this.burrowed = true; this.canLock = false; this.setState('burrowed');
    if (this.game.player.locked === this) this.game.combat.setLock(null);
    this.game.fx.dust(this.pos.x, this.pos.y, this.pos.z, 8, 0x8a6a48);
    const a = Math.random() * TAU; this.vel.x = Math.cos(a) * 4; this.vel.z = Math.sin(a) * 4;
  }
  onHurt() { if (this.state === 'surfaced') this.stateT = Math.max(0, this.stateT - 0.3); }
  onBeam(dt) { if (!this.burrowed) { this.stun = Math.max(this.stun, 0.6); this.setState('stunned'); } }
  animate(dt) {
    const up = !this.burrowed || this.state === 'bite';
    this.body.visible = up; this.eyeM.visible = up;
    this.mound.visible = this.burrowed || this.state === 'tell';
    this.mound.position.x = this.state === 'tell' ? Math.sin(this.t * 50) * 0.06 : 0;
    this.mound.scale.setScalar(this.state === 'tell' ? 1.2 : 1);
    this.body.rotation.x = this.state === 'bite' ? -0.3 : 0;
  }
}

export const ENEMY_TYPES = { hushling: Hushling, mothling: Mothling, beetle: GlassBeetle, sentinel: Sentinel, wisp: WispArcher, thornrat: Thornrat };

export function spawnEnemy(game, area, def) {
  const C = ENEMY_TYPES[def.type];
  if (!C) { console.warn('unknown enemy', def.type); return null; }
  const e = new C(game, area, def);
  area.addEntity(e);
  return e;
}

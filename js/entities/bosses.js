// The Glassworks' guardians and the Great Lamps.
//  Hush Wraith (mini-boss): slips between shadow pools; every brazier you light dries up the pool
//    beside it, until it has nowhere left to hide. Claw swipe (0.7 s tell) and shadow bolts.
//  Old Bellows (boss): smoked-glass armour turns a direct beam; light bounced off an arena mirror
//    into its back vent overheats it (1.2 s), it collapses and its core is open to the pole for 5 s.
//    Fist slam shockwave (jump it), molten globs (Flare them back), stomp charge. At half health its
//    slam shatters two mirrors.
//  GreatLamp: the lamp at the heart of each dungeon; relighting it is the dungeon's goal.
import * as THREE from 'three';
import { clamp, angleDiff, dampAngle, TAU } from '../core/math.js';
import { MeshBuilder, PAL } from '../world/kit.js';
import { M, hushMaterial } from '../world/materials.js';
import { Enemy } from './enemy.js';
import { Projectile } from './items.js';
import { halo } from './props.js';

const _v = new THREE.Vector3();

// ------------------------------------------------------------------ shadow pool
export class ShadowPool {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    this.mat = hushMaterial({ deep: true });
    this.mesh = new THREE.Mesh(new THREE.CircleGeometry(1.3, 20).rotateX(-Math.PI / 2), this.mat);
    this.mesh.position.set(def.x, def.y + 0.04, def.z); this.mesh.renderOrder = 3;
    area.group.add(this.mesh);
    this.k = 1; this.bubble = 0;
  }
  get active() { return !(this.def.brazier && this.def.brazier.lit); }
  tick(dt) {
    this.k = clamp(this.k + (this.active ? dt : -dt) * 1.5, 0, 1);
    if (this.bubble > 0) { this.bubble -= dt; if (Math.random() < 0.6) this.game.fx.smoke(this.pos.x + (Math.random() - 0.5) * 1.6, this.pos.y + 0.1, this.pos.z + (Math.random() - 0.5) * 1.6, 1, 0x1a1030); }
    else if (this.active && Math.random() < 0.05) this.game.fx.smoke(this.pos.x, this.pos.y + 0.1, this.pos.z, 1, 0x241a40);
  }
  render() { this.mesh.visible = this.k > 0.01; const s = this.k * (1 + Math.sin(this.game.time * 3 + this.pos.x) * 0.05) * (this.bubble > 0 ? 1.15 : 1); this.mesh.scale.set(s, 1, s); }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); this.mat.dispose(); }
}

// ------------------------------------------------------------------ Hush Wraith
export class HushWraith extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: 8, radius: 0.6, height: 2.1, drops: { bits: [0, 0] } });
    this.name = 'Hush Wraith'; this.heavy = true; this.noDrops = true; this.isBoss = true;
    this.pools = def.pools; this.onDefeat = def.onDefeat;
    const b = new MeshBuilder(301);
    b.cone(0, 0, 0, 0.75, 2.0, 0x1e1636, 9, { jitter: 0.18 });
    for (let i = 0; i < 9; i++) b.cone(Math.cos(i * 0.7) * 0.6, -0.15, Math.sin(i * 0.7) * 0.6, 0.18, 0.5, 0x181030, 4, { pitch: Math.PI });
    b.ico(0, 2.0, 0.05, 0.38, 0x2a2048, { detail: 0, sy: 1.2 });
    b.cone(0, 2.2, -0.1, 0.42, 0.7, 0x1e1636, 6, { pitch: -0.4 });
    this.body = b.mesh(this.mat, { cast: true }); this.body.matrixAutoUpdate = true; this.group.add(this.body);
    const e = new MeshBuilder(302);
    e.box(-0.13, 2.02, 0.36, 0.1, 0.06, 0.04, 0xe8d8ff); e.box(0.13, 2.02, 0.36, 0.1, 0.06, 0.04, 0xe8d8ff);
    this.eyes = e.mesh(M.glow); this.eyes.matrixAutoUpdate = true; this.body.add(this.eyes);
    this.arms = [];
    for (const s of [-1, 1]) {
      const ab = new MeshBuilder(303 + s);
      ab.cylT(0, -1.2, 0, 0.08, 0.16, 1.2, 0x1e1636, 5);
      for (let i = 0; i < 3; i++) ab.cone((i - 1) * 0.09, -1.5, 0.05, 0.035, 0.45, 0xc8b8ff, 3, { pitch: Math.PI });
      const arm = ab.mesh(this.mat, { cast: true }); arm.matrixAutoUpdate = true;
      const piv = new THREE.Group(); piv.position.set(s * 0.55, 1.75, 0.05); piv.add(arm); this.body.add(piv); this.arms.push(piv);
    }
    this.deathColor = 0xb8a0ff;
    this.setState('dormant'); this.group.visible = false;
    this.pool = null; this.dousedOnce = false; this.atkCount = 0;
    this.addBlob(1.3);
  }
  hpRatio() { return Math.max(0, this.hp / this.maxHp); }
  activePools() { return this.pools.filter((p) => p.active); }
  start() { this.pool = this.pools[0]; this.emergeAt(this.pool); }
  emergeAt(pool) {
    this.pool = pool; this.pos.set(pool.pos.x, pool.pos.y, pool.pos.z); this.prev.copy(this.pos);
    pool.bubble = 0.9; this.setState('rising'); this.group.visible = false;
    this.game.audio.sfx('rumble', this.pos);
  }
  exposed() { return ['stalk', 'windup', 'swipe', 'recover', 'cast', 'stranded', 'stunned'].includes(this.state); }
  hurt(dmg, info = {}) {
    if (this.dead || !this.exposed()) return false;
    const r = this.takeDamage(1, { ...info, knock: 2 });
    if (!this.dead && this.state !== 'stunned') { this.flinch = 0.25; }
    if (!this.dousedOnce && this.hp <= this.maxHp / 2 && !this.dead) { this.dousedOnce = true; this.setState('douse'); }
    return r;
  }
  die(info) { super.die(info); this.game.audio.sfx('screech', this.pos); if (this.onDefeat) this.onDefeat(this); }
  onFlare(x, z, r) {
    if (!this.exposed() || this.state === 'stunned') return;
    if (Math.hypot(this.pos.x - x, this.pos.z - z) < r + 1.2) { this.stun = 1.4; this.setState('stunned'); this.game.audio.sfx('screech', this.pos); }
  }
  sink() { this.setState('sink'); this.game.audio.sfx('teleport', this.pos); }
  think(dt) {
    const p = this.player, d = this.dist2D(), g = this.game;
    const pools = this.activePools();
    if (this.flinch > 0) this.flinch -= dt;
    switch (this.state) {
      case 'dormant': this.brake(dt); break;
      case 'rising':
        this.brake(dt);
        if (this.stateT > 0.85) { this.group.visible = true; this.setState('stalk'); g.fx.shadowPuff(this.pos.x, this.pos.y + 0.5, this.pos.z, 18); g.audio.sfx('hushTell', this.pos); this.atkCount = 0; }
        break;
      case 'stalk':
        this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 5, dt);
        if (d > 2.2) this.moveToward(p.pos.x, p.pos.z, pools.length ? 2.6 : 3.2, dt, 10); else this.brake(dt);
        if (d < 2.6 && this.stateT > 0.4) { this.setState('windup'); g.audio.sfx('sentinelTell', this.pos); }
        else if (this.stateT > 2.4 && d > 5) { this.setState('cast'); g.audio.sfx('wispTell', this.pos); }
        break;
      case 'windup': this.brake(dt); this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 6, dt); if (this.stateT > 0.7) { this.setState('swipe'); this.hitDone = false; g.audio.sfx('whoosh', this.pos); this.vel.x = Math.sin(this.yaw) * 5; this.vel.z = Math.cos(this.yaw) * 5; } break;
      case 'swipe':
        if (!this.hitDone && this.stateT > 0.08 && this.strike(3, 2.2, 1.3)) this.hitDone = true;
        this.brake(dt, 10);
        if (this.stateT > 0.35) { this.setState('recover'); this.atkCount++; }
        break;
      case 'cast':
        this.brake(dt); this.faceYaw(this.yawTo(p.pos.x, p.pos.z), 6, dt);
        if (this.stateT > 0.8) {
          for (let i = -1; i <= 1; i++) {
            const a = this.yaw + i * 0.28, sp = 8.5;
            this.area.addEntity(new Projectile(g, this.area, { x: this.pos.x + Math.sin(a) * 0.8, y: this.pos.y + 1.6, z: this.pos.z + Math.cos(a) * 0.8, vx: Math.sin(a) * sp, vy: -0.6, vz: Math.cos(a) * sp, owner: this, dmg: 2, color: 0x9a80ff, kind: 'bolt', homing: 0.4 }));
          }
          g.audio.sfx('wispShoot', this.pos); this.setState('recover'); this.atkCount++;
        }
        break;
      case 'recover':
        this.brake(dt);
        if (this.stateT > (pools.length ? 1.2 : 1.8)) {
          if (pools.length && this.atkCount >= 2) this.sink(); else this.setState('stalk');
        }
        break;
      case 'sink':
        this.brake(dt);
        if (this.stateT > 0.5) {
          this.group.visible = false;
          const choices = this.activePools();
          if (!choices.length) { this.group.visible = true; this.setState('stranded'); g.hud.subtitle('Wick', 'Ha! No shadows left to hide in! Get it, Rowan!', 3); break; }
          // prefer a pool away from the one it left, near-ish to the player
          choices.sort((a, b) => (Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) + (a === this.pool ? 20 : 0)) - (Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) + (b === this.pool ? 20 : 0)));
          this.emergeAt(choices[Math.min(choices.length - 1, Math.random() < 0.6 ? 0 : 1)]);
        }
        break;
      case 'stranded': this.brake(dt); if (this.stateT > 1.0) this.setState('stalk'); break;
      case 'douse': {
        // shadow wave: snuffs the lit brazier nearest the player, its pool returns
        this.brake(dt);
        if (this.stateT > 0.9 && !this.doused) {
          this.doused = true;
          const lit = this.pools.filter((pl) => pl.def.brazier && pl.def.brazier.lit);
          lit.sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z));
          if (lit[0]) lit[0].def.brazier.douse();
          g.fx.ring(this.pos.x, this.pos.y + 0.3, this.pos.z, 3, 0x6040a0); g.camRig.shake(0.3); g.audio.sfx('screech', this.pos);
          g.hud.subtitle('Wick', 'It blew a brazier out! Light it again!', 3);
        }
        if (this.stateT > 1.4) { this.doused = false; this.sink(); }
        break;
      }
      case 'stunned': this.brake(dt); if (this.stun <= 0) this.setState('stalk'); break;
    }
  }
  animate(dt) {
    const t = this.t;
    this.body.position.y = 0.1 + Math.sin(t * 2.2) * 0.08;
    let raise = 0;
    if (this.state === 'windup') raise = -2.4 * Math.min(1, this.stateT / 0.5);
    else if (this.state === 'swipe') raise = -2.4 + this.stateT * 9;
    else if (this.state === 'cast' || this.state === 'douse') raise = -1.4;
    for (const [i, a] of this.arms.entries()) { a.rotation.x = raise + Math.sin(t * 3 + i) * 0.1; a.rotation.z = (i ? -1 : 1) * 0.25; }
    this.eyes.scale.setScalar(this.state === 'windup' || this.state === 'cast' ? 1.6 : 1);
    if (this.state === 'sink') this.group.scale.set(1, Math.max(0.05, 1 - this.stateT * 2), 1);
    else if (!this.dead) this.group.scale.set(1, 1, 1);
    if (this.group.visible && Math.random() < 0.3) this.game.fx.smoke(this.group.position.x + (Math.random() - 0.5) * 0.8, this.group.position.y + 0.2, this.group.position.z + (Math.random() - 0.5) * 0.8, 1, 0x1a1030);
  }
}

// ------------------------------------------------------------------ shockwave ring
export class Shockwave {
  constructor(game, area, o) {
    this.game = game; this.area = area; this.o = o;
    this.pos = new THREE.Vector3(o.x, o.y, o.z); this.r = 0.8; this.max = o.max || 12; this.speed = o.speed || 8;
    this.mesh = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    this.mesh.position.set(o.x, o.y + 0.08, o.z); area.group.add(this.mesh);
    this.hit = false;
  }
  tick(dt) {
    this.r += this.speed * dt;
    if (this.r > this.max) { this.remove = true; return; }
    const p = this.game.player; if (this.hit || p.state === 'dead') return;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (Math.abs(d - this.r) < 0.55 && p.pos.y < this.pos.y + 0.45) {
      const res = this.game.combat.damagePlayer(3, this, { wave: true, unparryable: true });
      if (res !== false) this.hit = true;
    }
    if (Math.random() < 0.5) { const a = Math.random() * TAU; this.game.fx.dust(this.pos.x + Math.cos(a) * this.r, this.pos.y, this.pos.z + Math.sin(a) * this.r, 1, 0x8a5a3a); }
  }
  render() { this.mesh.scale.set(this.r, 1, this.r); this.mesh.material.opacity = 0.85 * (1 - this.r / this.max); }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ------------------------------------------------------------------ Old Bellows
export class OldBellows extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: 9, radius: 1.35, height: 3.4, drops: { bits: [0, 0] } });
    this.maxHp = this.hp = 9;
    this.name = 'Old Bellows'; this.heavy = true; this.noDrops = true; this.isBoss = true; this.noLedgeCheck = true;
    this.mirrors = def.mirrors || []; this.onDefeat = def.onDefeat;
    this.heat = 0; this.cycleHits = 0; this.phase = 1; this.cd = 2.0; this.lastAtk = '';
    // body
    const b = new MeshBuilder(311);
    b.cylT(0, 0.9, 0, 1.15, 1.3, 2.0, 0x7a3e2e, 8, { jitter: 0.1 });          // brick torso
    b.cylT(0, 2.9, 0, 0.95, 1.15, 0.4, 0x5a2e24, 8);
    b.cylT(0, 0, 0, 0.9, 0.8, 0.95, 0x4a2a22, 8);                            // hips
    for (const s of [-1, 1]) { b.cylT(s * 0.55, -0.0, 0, 0.32, 0.42, 0.9, 0x3a2420, 6); b.box(s * 0.55, 0.05, 0.15, 0.7, 0.18, 0.9, PAL.iron); } // legs
    b.box(0, 1.9, 1.02, 1.5, 1.6, 0.25, 0x2a2838, { jitter: 0.02 });          // smoked glass front
    b.box(0, 1.9, 1.12, 1.62, 0.12, 0.1, PAL.brassDark); b.box(0, 2.72, 1.05, 1.62, 0.12, 0.1, PAL.brassDark); b.box(0, 1.08, 1.05, 1.62, 0.12, 0.1, PAL.brassDark);
    b.ico(0, 3.45, 0.1, 0.55, 0x5a2e24, { detail: 0, sy: 0.8 });              // head
    b.box(0, 3.45, 0.55, 0.6, 0.25, 0.12, 0x1a1410);                         // grille
    b.ico(0, 2.0, -1.05, 0.75, 0x8a6a4a, { detail: 0, sz: 0.55, sy: 1.1 });    // bellows sack on back
    b.cylT(0.5, 3.0, -0.5, 0.18, 0.24, 1.4, 0x5a2e24, 6); b.cylT(-0.5, 3.0, -0.5, 0.18, 0.24, 1.2, 0x5a2e24, 6); // chimneys
    this.body = b.mesh(this.mat, { cast: true }); this.body.matrixAutoUpdate = true; this.group.add(this.body);
    const gl = new MeshBuilder(312);
    gl.box(0, 3.45, 0.62, 0.5, 0.15, 0.04, 0xffa040);                         // eyes/grille glow
    for (let i = 0; i < 4; i++) gl.box(0, 1.5 + i * 0.28, -1.38, 0.8, 0.1, 0.06, 0xff7a20); // back vent slats
    this.glow = gl.mesh(M.glow); this.glow.matrixAutoUpdate = true; this.body.add(this.glow);
    const cb = new MeshBuilder(313); cb.ico(0, 0, 0, 0.45, 0xffe090, { detail: 1 });
    this.core = cb.mesh(M.glow); this.core.matrixAutoUpdate = true; this.core.position.set(0, 1.9, 0.75); this.core.visible = false; this.body.add(this.core);
    this.ventHalo = halo(0xff8030, 2.2, 0.4); this.ventHalo.position.set(0, 1.9, -1.5); this.body.add(this.ventHalo);
    this.arms = [];
    for (const s of [-1, 1]) {
      const ab = new MeshBuilder(314 + s);
      ab.cylT(0, -1.3, 0, 0.25, 0.32, 1.3, 0x6a3428, 6);
      ab.box(0, -1.6, 0.05, 0.75, 0.65, 0.75, 0x3a2420); ab.box(0, -1.6, 0.05, 0.8, 0.15, 0.8, PAL.iron);
      const arm = ab.mesh(this.mat, { cast: true }); arm.matrixAutoUpdate = true;
      const piv = new THREE.Group(); piv.position.set(s * 1.35, 2.75, 0); piv.add(arm); this.body.add(piv); this.arms.push(piv);
    }
    this.emitter = area.addEmitter({ x: this.pos.x, y: this.pos.y + 2, z: this.pos.z, color: 0xff7a30, intensity: 1.6, range: 9, flicker: true });
    this.deathColor = 0xffa040; this.hitSfx = 'clank';
    this.setState('dormant');
    this.addBlob(2.6);
  }
  hpRatio() { return Math.max(0, this.hp / this.maxHp); }
  fwd() { return [Math.sin(this.yaw), Math.cos(this.yaw)]; }
  ventPoint() { const [fx, fz] = this.fwd(); return _v.set(this.pos.x - fx * 1.5, this.pos.y + 1.9, this.pos.z - fz * 1.5); }
  reflectPoint() { return _v.set(this.pos.x, this.pos.y + 2.0, this.pos.z); }
  start() { this.setState('idle'); this.cd = 1.5; }
  beamSphere() { if (this.dead || this.state === 'dormant') return null; return { x: this.pos.x, y: this.pos.y + 1.9, z: this.pos.z, r: 1.25, block: true }; }
  beamMagnet(first) { if (first || this.dead || this.state === 'overheat' || this.state === 'dormant') return null; const v = this.ventPoint(); return { x: v.x, y: v.y, z: v.z, cone: 0.5 }; }
  onBeam(dt, info) {
    if (!info || this.state === 'overheat' || this.state === 'recover' || this.dead) return;
    const [fx, fz] = this.fwd();
    const fromBehind = info.dx * fx + info.dz * fz > 0.25;
    if ((info.bounces || 0) >= 1 && fromBehind) {
      this.heat += dt; this.ventHitT = 0.12;
      if (Math.random() < 0.5) this.game.fx.sparks(info.x, info.y, info.z, 2, 0xffc060, 3);
      if (this.heat >= 1.2) this.overheat();
    } else {
      if (Math.random() < 0.4) this.game.fx.sparks(info.x, info.y, info.z, 3, 0xd0e0ff, 4);
      this.deflectT = (this.deflectT || 0) + dt;
      if (this.deflectT > 1.2 && !this.toldBeam) { this.toldBeam = true; this.game.hud.subtitle('Wick', fromBehind ? 'Its back vent! But a straight beam won’t go in — bounce it off one of the mirrors!' : 'The beam just slides off that smoky glass! Its back vent is glowing… bounce the light off a mirror into it!', 5); }
    }
  }
  onReflectHit() { // a Flare-reflected glob splashes back into its furnace
    if (this.state === 'overheat' || this.dead) return;
    this.heat = Math.min(1.15, this.heat + 0.45); this.stun = 0.6;
    this.game.fx.burst(this.pos.x, this.pos.y + 2.4, this.pos.z, 0xffa040, 18, 4); this.game.audio.sfx('steam', this.pos);
    if (!this.toldGlob) { this.toldGlob = true; this.game.hud.subtitle('Wick', 'Ooh, it didn’t like that! It’s running hot — now the mirrors!', 3.5); }
  }
  overheat() {
    const g = this.game;
    this.heat = 0; this.cycleHits = 0; this.setState('overheat'); this.vel.set(0, 0, 0);
    g.audio.sfx('steam', this.pos); g.audio.sfx('bossRoar', this.pos); g.camRig.shake(0.5);
    g.fx.smoke(this.pos.x, this.pos.y + 3, this.pos.z, 14, 0x6a6060);
    if (!this.toldCore) { this.toldCore = true; g.hud.subtitle('Wick', 'It’s overheated! The glass opened — hit the glowing core!', 3.5); }
  }
  hurt(dmg, info = {}) {
    if (this.dead) return false;
    if (this.state === 'overheat' && this.stateT > 0.6) {
      this.takeDamage(1, { ...info, knock: 0 });
      this.cycleHits++;
      this.game.fx.burst(this.pos.x, this.pos.y + 1.9, this.pos.z, 0xffd080, 16, 4);
      if (!this.dead && this.hp <= 4 && this.phase === 1) this.phase = 2;
      if (!this.dead && this.cycleHits >= 3) { this.setState('recover'); this.game.audio.sfx('bossRoar', this.pos); }
      return true;
    }
    if (this.state === 'dormant') return false;
    return 'blocked';
  }
  die(info) {
    this.dead = true; this.deathT = 0; this.vel.set(0, 0, 0);
    this.game.state.stats.enemies++;
    this.game.emit('enemyKilled', this);
    if (this.game.player.locked === this) this.game.combat.setLock(null);
    this.emitter.on = false;
    if (this.onDefeat) this.onDefeat(this);
  }
  tick(dt) {
    if (this.dead) { this.prev.copy(this.pos); this.deathT += dt; if (Math.random() < 0.4) this.game.fx.smoke(this.pos.x + (Math.random() - 0.5) * 2, this.pos.y + 1 + Math.random() * 2, this.pos.z + (Math.random() - 0.5) * 2, 1, 0x4a4040); return; }
    super.tick(dt);
    this.emitter.x = this.pos.x; this.emitter.z = this.pos.z; this.emitter.y = this.pos.y + 2.2;
  }
  think(dt) {
    const g = this.game, p = this.player, d = this.dist2D();
    if (this.ventHitT > 0) this.ventHitT -= dt; else this.heat = Math.max(0, this.heat - dt * 0.45);
    const turn = this.phase === 2 ? 1.25 : 0.95;
    const faceP = () => { const want = this.yawTo(p.pos.x, p.pos.z); const df = angleDiff(this.yaw, want); this.yaw += clamp(df, -turn * dt, turn * dt); };
    switch (this.state) {
      case 'dormant': this.brake(dt); break;
      case 'idle':
        faceP();
        if (d > 6) this.moveToward(p.pos.x, p.pos.z, 1.5, dt, 4); else this.brake(dt, 6);
        if (Math.random() < 0.03 && this.stateT > 0.3) g.audio.sfx('thud', this.pos, 0.5);
        this.cd -= dt;
        if (this.cd <= 0) {
          let atk = d < 5.5 ? 'slam' : d > 8 && this.lastAtk !== 'charge' ? 'charge' : 'glob';
          if (atk === this.lastAtk && Math.random() < 0.5) atk = atk === 'glob' ? (d < 7 ? 'slam' : 'charge') : 'glob';
          this.lastAtk = atk;
          this.setState(atk + 'Tell');
          g.audio.sfx(atk === 'glob' ? 'steam' : 'sentinelTell', this.pos);
        }
        break;
      case 'slamTell': faceP(); this.brake(dt); if (this.stateT > 0.95) { this.setState('slam'); } break;
      case 'slam':
        this.brake(dt);
        if (this.stateT > 0.12 && !this.slammed) {
          this.slammed = true;
          const [fx, fz] = this.fwd();
          const sx = this.pos.x + fx * 1.6, sz = this.pos.z + fz * 1.6;
          this.area.addEntity(new Shockwave(g, this.area, { x: sx, y: this.pos.y, z: sz, max: 13, speed: this.phase === 2 ? 9.5 : 8 }));
          g.audio.sfx('slam', this.pos); g.camRig.shake(0.6); g.fx.dust(sx, this.pos.y, sz, 16, 0x8a5a3a);
          if (this.phase === 2 && !this.shattered) { this.shattered = true; this.shatterMirrors(); }
        }
        if (this.stateT > 1.0) { this.slammed = false; this.setState('idle'); this.cd = this.phase === 2 ? 1.6 : 2.2; }
        break;
      case 'globTell': faceP(); this.brake(dt); if (this.stateT > 0.7) { this.setState('glob'); this.shots = this.phase === 2 ? 3 : 1; this.shotT = 0; } break;
      case 'glob':
        faceP(); this.brake(dt); this.shotT -= dt;
        if (this.shots > 0 && this.shotT <= 0) { this.shots--; this.shotT = 0.45; this.lob(); }
        if (this.shots <= 0 && this.shotT <= 0) { this.setState('idle'); this.cd = this.phase === 2 ? 1.5 : 2.2; }
        break;
      case 'chargeTell': faceP(); this.brake(dt); if (Math.random() < 0.3) g.fx.dust(this.pos.x, this.pos.y, this.pos.z, 1); if (this.stateT > 0.85) { this.setState('charge'); this.hitDone = false; g.audio.sfx('bossRoar', this.pos); } break;
      case 'charge': {
        const [fx, fz] = this.fwd(), sp = this.phase === 2 ? 10 : 8.5;
        this.vel.x = fx * sp; this.vel.z = fz * sp;
        if (!this.hitDone && this.strike(3, 1.9, 1.0, { knock: 9 })) this.hitDone = true;
        if (Math.random() < 0.4) g.fx.dust(this.pos.x, this.pos.y, this.pos.z, 2);
        if (this.hitWall && this.stateT > 0.2) { this.setState('bonk'); this.vel.set(0, 0, 0); g.camRig.shake(0.5); g.audio.sfx('slam', this.pos); g.fx.dust(this.pos.x + fx * 1.4, this.pos.y + 1, this.pos.z + fz * 1.4, 14); }
        else if (this.stateT > 2.2) { this.setState('idle'); this.cd = 1.8; }
        break;
      }
      case 'bonk': this.brake(dt, 20); if (this.stateT > 1.3) { this.setState('idle'); this.cd = 1.2; } break;
      case 'overheat': this.brake(dt, 20); if (Math.random() < 0.3) g.fx.smoke(this.pos.x, this.pos.y + 3.2, this.pos.z, 1, 0x7a7070); if (this.stateT > 5.6) { this.setState('recover'); g.audio.sfx('bossRoar', this.pos); } break;
      case 'recover': this.brake(dt); if (this.stateT > 1.2) { this.setState('idle'); this.cd = 1.4; this.heat = 0; } break;
      case 'stunned': this.brake(dt); if (this.stun <= 0) this.setState('idle'); break;
    }
  }
  lob() {
    const g = this.game, p = this.player;
    const ox = this.pos.x, oy = this.pos.y + 3.2, oz = this.pos.z;
    const tx = p.pos.x + p.vel.x * 0.5 + (Math.random() - 0.5) * 1.5, tz = p.pos.z + p.vel.z * 0.5 + (Math.random() - 0.5) * 1.5;
    const T = 1.1, grav = 14;
    const vx = (tx - ox) / T, vz = (tz - oz) / T, vy = (p.pos.y + 0.6 - oy + 0.5 * grav * T * T) / T;
    this.area.addEntity(new Projectile(g, this.area, { x: ox, y: oy, z: oz, vx, vy, vz, gravity: grav, owner: this, dmg: 3, color: 0xff8a30, kind: 'glob', radius: 0.5, life: 3,
      onImpact: (pr) => { if (!pr.reflected) { g.fx.embers(pr.pos.x, pr.pos.y, pr.pos.z, 6); g.fx.ring(pr.pos.x, pr.pos.y + 0.1, pr.pos.z, 1.2, 0xff8a30, 12); } } }));
    g.audio.sfx('pop', this.pos);
  }
  shatterMirrors() {
    const g = this.game;
    const live = this.mirrors.filter((m) => m.mirrorActive);
    live.sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos));
    for (const m of live.slice(0, 2)) m.shatter();
    g.hud.subtitle('Wick', 'It smashed two mirrors! Use the other two — quick!', 3.5);
  }
  animate(dt) {
    const s = this.state, t = this.stateT;
    let armX = Math.sin(this.t * 1.5) * 0.1, lean = 0, drop = 0;
    if (s === 'slamTell') armX = -2.8 * Math.min(1, t / 0.6);
    else if (s === 'slam') armX = -2.8 + Math.min(1, t / 0.12) * 3.3;
    else if (s === 'chargeTell') lean = 0.25;
    else if (s === 'charge') { lean = 0.35; armX = 0.6 + Math.sin(this.t * 14) * 0.3; }
    else if (s === 'bonk') { lean = -0.2; armX = Math.sin(this.t * 20) * 0.2; }
    else if (s === 'globTell' || s === 'glob') armX = -0.6;
    else if (s === 'overheat') { lean = Math.min(1, t / 0.5) * 0.55; drop = Math.min(1, t / 0.5) * 0.7; armX = 0.9; }
    else if (s === 'recover') { lean = 0.55 * (1 - t / 1.2); drop = 0.7 * (1 - t / 1.2); }
    for (const a of this.arms) a.rotation.x = armX;
    this.body.rotation.x = lean; this.body.position.y = -drop;
    if (this.dead) { const k = Math.min(1, this.deathT / 2); this.body.rotation.x = 0.55 + k * 0.6; this.body.position.y = -0.7 - k * 1.2; }
    const hot = this.state === 'overheat' || this.dead;
    this.core.visible = hot && !this.dead;
    if (this.core.visible) this.core.scale.setScalar(1 + Math.sin(this.t * 12) * 0.12);
    const heatK = Math.min(1, this.heat / 1.2);
    this.ventHalo.material.opacity = 0.35 + heatK * 0.6 + (this.ventHitT > 0 ? 0.2 : 0);
    this.ventHalo.scale.setScalar(2.0 + heatK * 1.6);
    if (heatK > 0.3 && Math.random() < heatK * 0.5) { const v = this.ventPoint(); this.game.fx.smoke(v.x, v.y + 0.6, v.z, 1, 0x8a8080); }
    if (s === 'globTell') this.glow.scale.setScalar(1 + t * 0.5); else this.glow.scale.setScalar(1);
  }
}

// ------------------------------------------------------------------ Great Lamp
export class GreatLamp {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const gb = new MeshBuilder(320); gb.ico(0, 0, 0, 0.95, 0xffffff, { detail: 1 });
    this.glass = new THREE.Mesh(gb.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x302838, toneMapped: false }));
    this.glass.position.set(def.x, def.y + 4.3, def.z); area.group.add(this.glass);
    this.halo = halo(def.color || 0xffc060, 9, 0.0); this.halo.position.copy(this.glass.position); area.group.add(this.halo);
    this.emitter = area.addEmitter({ x: def.x, y: def.y + 4.3, z: def.z, color: def.color || 0xffb050, intensity: 0, range: 26, flicker: false });
    this.lit = !!game.state.flags[def.flag];
    this.lightable = true; this.lightRadius = 2.6;
    this.k = this.lit ? 1 : 0;
    area.addInteract({ pos: this.pos, radius: 3.2, height: 3, anyAngle: true, label: 'Relight', enabled: () => !this.lit && (!def.ready || def.ready(game)), action: () => game.lantern.flare() });
  }
  lightPoint() { return _lp.set(this.pos.x, this.pos.y + 1.4, this.pos.z); } // the wick-pan at its foot
  ignite() {
    if (this.lit || (this.def.ready && !this.def.ready(this.game))) return;
    this.lit = true;
    if (this.def.onLit) this.def.onLit(this);
  }
  tick(dt) { if (this.lit && this.k < 1) this.k = Math.min(1, this.k + dt * 0.5); }
  render() {
    const k = this.k, t = this.game.time;
    this.glass.material.color.setHex(0x302838).lerp(_c.setHex(this.def.color || 0xffd890), k);
    this.halo.material.opacity = k * (0.8 + Math.sin(t * 2) * 0.08);
    this.emitter.intensity = k * 5; this.emitter.on = k > 0.01;
  }
}
const _c = new THREE.Color(), _lp = new THREE.Vector3();

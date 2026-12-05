// Bramblehusk — the Conservatory's keeper: a great thorned seed-husk that swims through the soil.
//  Burrows as a moving mound and erupts under Rowan (tell: a rumbling ring of dirt). It cannot be
//  hurt while its husk is up — but if it surfaces beside a sunseed sprout, a Bloom pulse grows a
//  bounce-pod beneath it and flips it on its back: strike the pale belly. Six belly blows win.
//  Phase 2 (half health): it smothers the sprouts in thorn walls (burn them with the beam) and
//  spits wider thorn volleys. A Flare-reflected thorn makes it reel for a moment.
import * as THREE from 'three';
import { Enemy } from './enemy.js';
import { MeshBuilder, PAL } from '../world/kit.js';
import { M } from '../world/materials.js';
import { Projectile } from './items.js';
import { Thorns, halo } from './props.js';
import { angleDiff, TAU } from '../core/math.js';

const _v = new THREE.Vector3();

export class Bramblehusk extends Enemy {
  constructor(game, area, def) {
    super(game, area, def, { hp: 6, radius: 1.3, height: 2.4, drops: { bits: [0, 0] } });
    this.maxHp = this.hp = 6;
    this.name = 'Bramblehusk'; this.heavy = true; this.noDrops = true; this.isBoss = true; this.noLedgeCheck = true;
    this.sprouts = def.sprouts || []; this.onDefeat = def.onDefeat;
    this.center = new THREE.Vector3(def.cx ?? def.x, def.y ?? 0, def.cz ?? def.z);
    this.phase = 1; this.flipHits = 0; this.smother = [];
    // the husk: a fat barked seed with a split mouth full of thorns
    const b = new MeshBuilder(331);
    b.ico(0, 1.25, 0, 1.3, 0x5a3a24, { detail: 1, sy: 0.95, jitter: 0.08 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; for (const [y, pt] of [[0.85, 0.45], [1.75, -0.5]]) b.box(Math.sin(a) * 1.08, y, Math.cos(a) * 1.08, 0.75, 0.8, 0.22, (i + (y > 1 ? 1 : 0)) % 2 ? 0x4a5a2a : 0x6a4a2a, { yaw: a, pitch: pt, jitter: 0.06 }); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, y = 1.6 + (i % 3) * 0.3; b.cone(Math.sin(a) * 1.2, y, Math.cos(a) * 1.2, 0.12, 0.6, 0x8a7a4a, 4, { pitch: Math.cos(a) * 1.2, roll: -Math.sin(a) * 1.2 }); }
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.35; b.cone(Math.sin(a) * 0.35, 2.45, Math.cos(a) * 0.35 - 0.1, 0.1, 0.9, PAL.thorn, 4, { pitch: -0.3 + Math.cos(a) * 0.2 }); }
    b.box(0, 1.08, 1.12, 1.0, 0.22, 0.3, 0x1a0a04); b.box(0, 1.22, 1.2, 1.1, 0.08, 0.2, 0x8aa040); b.box(0, 0.94, 1.2, 1.0, 0.08, 0.2, 0x8aa040); // mouth + green lips
    for (let i = 0; i < 5; i++) b.cone(-0.4 + i * 0.2, 1.2, 1.24, 0.05, 0.2, 0xe8e0c0, 3, { pitch: Math.PI });
    b.ico(0, 0.35, 0, 1.0, 0xd8c890, { detail: 0, sy: 0.4 });                           // pale belly (seen when flipped)
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.cylT(s * (0.5 + i * 0.3), 0.15, 0.6 - i * 0.6, 0.08, 0.14, 0.6, 0x4a3420, 4, { roll: s * 1.2 }); // root legs
    this.body = b.mesh(this.mat, { cast: true }); this.body.matrixAutoUpdate = true;
    this.body.position.y = -1.25;
    this.pivot = new THREE.Group(); this.pivot.add(this.body); this.group.add(this.pivot);
    const eb = new MeshBuilder(332); for (const s of [-1, 1]) eb.box(s * 0.42, 1.65, 1.22, 0.28, 0.2, 0.08, 0xffd040);
    this.eyes = eb.mesh(M.glow); this.eyes.matrixAutoUpdate = true; this.body.add(this.eyes);
    // the burrowing mound
    const mb = new MeshBuilder(333);
    mb.dodec(0, 0.1, 0, 1.6, 0x5a4030, { sy: 0.4, jitter: 0.15 }); mb.dodec(0.7, 0.05, -0.8, 0.9, 0x4a3426, { sy: 0.35 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; mb.cone(Math.cos(a) * 0.9, 0.3, Math.sin(a) * 0.9, 0.1, 0.7, PAL.thorn, 4, { roll: Math.cos(a) * 0.5, pitch: Math.sin(a) * 0.5 }); }
    this.mound = mb.mesh(this.mat); this.mound.matrixAutoUpdate = true; this.group.add(this.mound);
    // the rumble ring tell
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.3, 28), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 3; area.group.add(this.ring);
    this.bellyHalo = halo(0xffe0a0, 3, 0.0); this.bellyHalo.position.set(0, 0.6, 0); this.group.add(this.bellyHalo);
    this.deathColor = 0xa0d060; this.hitSfx = 'clank';
    this.burrowed = true; this.canLock = false;
    this.setState('dormant');
    this.addBlob(2.4);
  }
  hpRatio() { return Math.max(0, this.hp / this.maxHp); }
  reflectPoint() { return _v.set(this.pos.x, this.pos.y + 1.4, this.pos.z); }
  hitPos() { return _v.set(this.pos.x, this.pos.y + (this.state === 'flipped' ? 0.6 : 1.3), this.pos.z); }
  start() { this.setState('burrowed'); this.huntT = 0; }
  up() { return ['erupt', 'surfaced', 'reel', 'flipped', 'righting'].includes(this.state); }
  beamSphere() { if (this.dead || !this.up()) return null; return { x: this.pos.x, y: this.pos.y + 1.3, z: this.pos.z, r: 1.3, block: true }; }
  onBeam() { if (!this.toldBeam && this.up() && this.state !== 'flipped') { this.toldBeam = true; this.game.hud.subtitle('Wick', 'The beam just scorches the bark. We need to get it on its back!', 3.5); } }

  hurt(dmg, info = {}) {
    if (this.dead || this.state === 'dormant') return false;
    if (this.state === 'flipped' && this.flipHits < 2) {
      this.flipHits++;
      this.takeDamage(1, { ...info, knock: 0 });
      this.game.fx.burst(this.pos.x, this.pos.y + 0.7, this.pos.z, 0xd8ffa0, 16, 4);
      if (!this.dead && this.flipHits >= 2) this.stateT = Math.max(this.stateT, this.flipTime() - 0.35);
      return true;
    }
    if (info.kind === 'reflect' && (this.state === 'surfaced' || this.state === 'erupt')) { this.reel(); return true; }
    if (this.burrowed) return false;
    if (!this.toldHusk) { this.toldHusk = true; this.game.hud.subtitle('Wick', 'Its husk is like iron! Bloom a sprout next to it — flip it over!', 3.5); }
    this.game.fx.sparks(this.pos.x, this.pos.y + 1.2, this.pos.z, 4, 0xd0c080, 3);
    return 'blocked';
  }
  onReflectHit() { if (this.state === 'surfaced' || this.state === 'erupt') this.reel(); }
  reel() {
    this.setState('reel'); this.vel.set(0, 0, 0);
    this.game.audio.sfx('bossRoar', this.pos); this.game.fx.burst(this.pos.x, this.pos.y + 1.6, this.pos.z, 0xa0d060, 14, 3);
    if (!this.toldReel) { this.toldReel = true; this.game.hud.subtitle('Wick', 'Ha! Right back at it! Now — is it near a sprout?', 3); }
  }
  flipTime() { return this.game.settings.difficulty === 'story' ? 6.5 : 5; }
  die() {
    this.dead = true; this.deathT = 0; this.vel.set(0, 0, 0);
    this.ring.material.opacity = 0;
    this.game.state.stats.enemies++;
    this.game.emit('enemyKilled', this);
    if (this.game.player.locked === this) this.game.combat.setLock(null);
    for (const s of this.smother) { s.thorns.burn(); s.sprout.smothered = false; }
    if (this.onDefeat) this.onDefeat(this);
  }
  tick(dt) {
    if (this.dead) { this.prev.copy(this.pos); this.prevYaw = this.yaw; this.deathT += dt; if (Math.random() < 0.3) this.game.fx.burst(this.pos.x + (Math.random() - 0.5) * 2, this.pos.y + 0.6, this.pos.z + (Math.random() - 0.5) * 2, 0x8a7a40, 2, 1.5); return; }
    // freed sprouts
    for (const s of this.smother) if (s.thorns.burnt && s.sprout.smothered) s.sprout.smothered = false;
    super.tick(dt);
  }

  nearPod(r = 2.75) {
    for (const s of this.sprouts) if (s.type === 'pod' && s.isUp() && Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z) < r) return s;
    return null;
  }

  think(dt) {
    const g = this.game, p = this.player, d = this.dist2D();
    const fast = this.phase === 2;
    switch (this.state) {
      case 'dormant': this.brake(dt); break;
      case 'burrowed': {
        this.huntT += dt;
        // swim toward the player, steering around bounce-pods that are up
        let tx = p.pos.x, tz = p.pos.z;
        for (const s of this.sprouts) if (s.type === 'pod' && s.isUp()) { const ax = this.pos.x - s.pos.x, az = this.pos.z - s.pos.z, l = Math.hypot(ax, az); if (l < 3) { tx += ax / (l || 1) * 3; tz += az / (l || 1) * 3; } }
        this.moveToward(tx, tz, fast ? 5.0 : 4.2, dt, 10);
        if (Math.hypot(this.vel.x, this.vel.z) > 0.5) this.yaw = Math.atan2(this.vel.x, this.vel.z);
        if (Math.random() < 0.5) g.fx.dust(this.pos.x, this.pos.y, this.pos.z, 1, 0x7a5a40);
        if (p.state !== 'dead' && ((d < 1.2 && this.huntT > 1.2) || (this.huntT > 3.2 && d < 4.5) || this.huntT > 5.5)) {
          this.setState('tell'); this.vel.set(0, 0, 0);
          g.audio.sfx('rumble', this.pos); g.camRig.shake(0.2);
        }
        break;
      }
      case 'tell': {
        this.brake(dt, 40);
        if (Math.random() < 0.7) g.fx.dust(this.pos.x + (Math.random() - 0.5) * 3, this.pos.y, this.pos.z + (Math.random() - 0.5) * 3, 1, 0x7a5a40);
        if (this.stateT > (fast ? 0.85 : 1.05)) this.erupt();
        break;
      }
      case 'erupt': if (this.stateT > 0.45) this.setState('surfaced'); this.checkFlip(); break;
      case 'surfaced': {
        this.brake(dt);
        if (p.state !== 'dead') this.yaw += Math.max(-dt * 2.5, Math.min(dt * 2.5, angleDiff(this.yaw, this.yawTo(p.pos.x, p.pos.z))));
        if (!this.spat1 && this.stateT > 0.8) { this.spat1 = true; this.volley(fast ? 5 : 3); }
        if (fast && !this.spat2 && this.stateT > 2.0) { this.spat2 = true; this.volley(4); }
        this.checkFlip();
        if (this.stateT > (fast ? 2.9 : 3.2)) this.dive();
        break;
      }
      case 'reel': this.brake(dt); this.checkFlip(); if (this.stateT > 1.8) this.dive(); break;
      case 'flipped': this.brake(dt); if (this.stateT > this.flipTime()) { this.setState('righting'); g.audio.sfx('bossRoar', this.pos); } break;
      case 'righting': this.brake(dt); if (this.stateT > 0.8) { this.afterFlip(); this.dive(); } break;
    }
  }
  erupt() {
    const g = this.game, p = this.player;
    this.burrowed = false; this.canLock = true; this.setState('erupt'); this.spat1 = this.spat2 = false;
    g.audio.sfx('popup', this.pos); g.audio.sfx('slam', this.pos); g.camRig.shake(0.45);
    g.fx.dust(this.pos.x, this.pos.y, this.pos.z, 24, 0x7a5a40);
    const d = this.dist2D();
    if (d < 2.4 && p.state !== 'dead' && Math.abs(p.pos.y - this.pos.y) < 1.5) {
      const nx = (p.pos.x - this.pos.x) / (d || 1), nz = (p.pos.z - this.pos.z) / (d || 1);
      g.combat.damagePlayer(4, this, { unparryable: true });
    }
  }
  checkFlip() {
    const pod = this.nearPod(); if (!pod) return;
    const g = this.game;
    this.setState('flipped'); this.flipHits = 0; this.vel.set(0, 0, 0);
    this.vel.y = 6; this.grounded = false;
    pod.squash = 1; g.audio.sfx('bounce', pod.pos); g.audio.sfx('flip', this.pos); g.camRig.shake(0.3);
    g.fx.burst(this.pos.x, this.pos.y + 1, this.pos.z, 0xe8a0ff, 20, 4);
    if (!this.toldFlip) { this.toldFlip = true; g.hud.subtitle('Wick', 'It’s on its back! Hit the soft belly!', 3); }
  }
  afterFlip() {
    if (this.phase === 1 && this.hp <= 3) {
      this.phase = 2;
      this.game.audio.sfx('bossRoar', this.pos); this.game.camRig.shake(0.5);
      this.game.hud.subtitle('Wick', 'Thorns everywhere — it’s choking the sprouts! Burn them free with the beam!', 4.5);
    }
    if (this.phase === 2) this.smotherSprouts();
  }
  // Wrap every free sprout in a thorn wall (burnt ones grow back after each flip).
  smotherSprouts() {
    const g = this.game, area = this.area;
    this.smother = this.smother.filter((s) => { if (s.thorns.burnt) { s.thorns.remove = true; return false; } return true; });
    for (const s of this.sprouts) {
      if (s.smothered) continue;
      if (s.grown && !s.permanent) s.wither();
      const yaw = Math.atan2(this.center.x - s.pos.x, this.center.z - s.pos.z);
      const th = area.addEntity(new Thorns(g, area, { x: s.pos.x, y: s.pos.y, z: s.pos.z, w: 2.4, h: 2.0, yaw }));
      s.smothered = true;
      this.smother.push({ sprout: s, thorns: th });
      g.fx.burst(s.pos.x, s.pos.y + 0.6, s.pos.z, 0x6a8a3a, 12, 3);
    }
    g.audio.sfx('grow', this.pos);
  }
  dive() {
    const g = this.game;
    this.burrowed = true; this.canLock = false; this.setState('burrowed'); this.huntT = 0;
    if (g.player.locked === this) g.combat.setLock(null);
    g.fx.dust(this.pos.x, this.pos.y, this.pos.z, 14, 0x7a5a40); g.audio.sfx('rumble', this.pos);
  }
  volley(n) {
    const g = this.game, p = this.player;
    g.audio.sfx('wispShoot', this.pos);
    const base = this.yawTo(p.pos.x, p.pos.z), spread = n > 3 ? 0.22 : 0.28;
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * spread, sp = 11;
      const ox = this.pos.x + Math.sin(a) * 1.4, oz = this.pos.z + Math.cos(a) * 1.4, oy = this.pos.y + 1.3;
      const dy = (p.pos.y + 0.9 - oy) / Math.max(2, Math.hypot(p.pos.x - ox, p.pos.z - oz));
      this.area.addEntity(new Projectile(g, this.area, { x: ox, y: oy, z: oz, vx: Math.sin(a) * sp, vy: dy * sp, vz: Math.cos(a) * sp, owner: this, dmg: 2, kind: 'thorn', color: 0xb0d060, life: 3 }));
    }
  }

  animate(dt) {
    const s = this.state, t = this.t;
    const up = this.up();
    this.pivot.visible = up || s === 'tell';
    this.mound.visible = !up;
    this.mound.position.x = s === 'tell' ? Math.sin(t * 50) * 0.1 : 0;
    this.mound.scale.setScalar(s === 'tell' ? 1.15 + Math.sin(t * 30) * 0.05 : 1);
    // rise from the ground on erupt; peek out during the tell
    let rise = 1;
    if (s === 'tell') rise = 0.12 + Math.sin(t * 40) * 0.03;
    else if (s === 'erupt') rise = Math.min(1, this.stateT / 0.25);
    this.pivot.position.y = 1.25 + (rise - 1) * 2.2;
    let roll = 0;
    if (s === 'flipped') roll = Math.PI * Math.min(1, this.stateT / 0.35) + Math.sin(t * 6) * 0.05;
    else if (s === 'righting') roll = Math.PI * (1 - Math.min(1, this.stateT / 0.6));
    this.pivot.rotation.z = roll; if (s === 'flipped' || s === 'righting') this.pivot.position.y += Math.sin(Math.min(1, roll / Math.PI) * Math.PI) * 0.6;
    if (s === 'reel') this.pivot.rotation.x = Math.sin(t * 20) * 0.12; else this.pivot.rotation.x = 0;
    if (s === 'surfaced' && !this.spat1 && this.stateT > 0.4) this.pivot.scale.set(1.06, 0.95, 1.06); else this.pivot.scale.set(1, 1, 1);
    // tell ring
    const ring = this.ring;
    if (s === 'tell') { ring.position.set(this.pos.x, this.pos.y + 0.06, this.pos.z); ring.material.opacity = 0.35 + Math.sin(t * 25) * 0.25; ring.scale.setScalar(0.8 + Math.min(1, this.stateT) * 0.3); }
    else ring.material.opacity = Math.max(0, ring.material.opacity - dt * 3);
    this.bellyHalo.material.opacity = s === 'flipped' ? 0.5 + Math.sin(t * 8) * 0.2 : 0;
    this.bellyHalo.position.y = 2.3;
  }
  dispose() { super.dispose(); if (this.ring.parent) this.ring.parent.remove(this.ring); }
}

// Rowan: character controller (slopes, steps, ledges/mantle, gravity, jump, ladders & vines,
// dodge roll) plus the hooks the combat, lantern and lens systems plug into.
import * as THREE from 'three';
import { clamp, damp, dampAngle, angleDiff, lerpAngle, approach, len2 } from '../core/math.js';
import { buildRowan, buildWick } from './rowan.js';
import { animateHumanoid, blobShadow } from './rig.js';
import { M } from '../world/materials.js';

const RADIUS = 0.34, HEIGHT = 1.25, STEP = 0.42, SNAP = 0.45;
const GRAVITY = 28, JUMP_V = 8.7, RUN = 5.8, WALK = 3.0, SNEAK = 1.9;
const _g = { y: 0, c: null }, _res = {};

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3();
    this.prev = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.prevYaw = 0;
    this.radius = RADIUS; this.height = HEIGHT;
    this.grounded = true; this.groundC = null; this.groundY = 0;
    this.state = 'move'; this.stateT = 0;
    this.coyote = 0; this.jumpBuf = 0;
    this.speed = 0; this.moving = false;
    this.sneaking = false;
    this.climb = null; this.mantle = null; this.dodge = null;
    this.iframes = 0; this.hurtT = 0; this.invuln = false;
    this.safe = new THREE.Vector3(); this.safeT = 0; this.safeYaw = 0;
    this.airT = 0; this.fallStartY = 0;
    this.inWater = null;
    this.locked = null;        // lock-on target entity
    this.aiming = false;
    this.scripted = null;      // {x,z,speed,onArrive}
    this.frozen = false;
    this.t = 0;
    this.push = { c: null, t: 0, dx: 0, dz: 0 };
    this.footT = 0; this.landSquash = 0;
    this.carry = null;
    this.buildModel();
  }

  buildModel() {
    const game = this.game;
    if (this.rig) { game.scene.remove(this.rig.root); }
    this.rig = buildRowan(game.state ? game.state.coat : 'teal');
    game.scene.add(this.rig.root);
    if (!this.wick) { this.wick = buildWick(); game.scene.add(this.wick); this.wickPos = new THREE.Vector3(); this.wickMood = 0.5; }
    if (!this.blob) { this.blob = blobShadow(M.shadowBlob, 1.0); game.scene.add(this.blob); }
  }

  setCoat() { const vis = this.rig.root.visible; this.buildModel(); this.rig.root.visible = vis; }

  place(x, y, z, yaw = this.yaw) {
    this.pos.set(x, y, z); this.prev.copy(this.pos); this.vel.set(0, 0, 0);
    this.yaw = this.prevYaw = yaw;
    this.grounded = true; this.state = 'move'; this.climb = null; this.mantle = null; this.dodge = null;
    this.safe.copy(this.pos); this.safeYaw = yaw;
    this.wickPos.set(x, y + 1.3, z);
    const g = this.game.world.ground(x, z, RADIUS, y + 2, _g);
    if (g.y > -1e8) { this.pos.y = this.prev.y = g.y; }
  }

  setState(s) { this.state = s; this.stateT = 0; }

  get feet() { return this.pos.y; }

  // ----------------------------------------------------------------------------------
  tick(dt) {
    const game = this.game, input = game.input, world = game.world;
    this.prev.copy(this.pos); this.prevYaw = this.yaw;
    this.t += dt; this.stateT += dt;
    if (this.iframes > 0) this.iframes -= dt;
    if (this.landSquash > 0) this.landSquash = Math.max(0, this.landSquash - dt * 4);

    const ctrl = game.canControl();
    // movement intent relative to camera
    let mx = 0, mz = 0, mag = 0;
    if (ctrl) {
      const b = game.camRig.basis();
      mx = b.rx * input.move.x + b.fx * input.move.y;
      mz = b.rz * input.move.x + b.fz * input.move.y;
      mag = input.move.mag;
      const l = Math.hypot(mx, mz); if (l > 0) { mx /= l; mz /= l; }
    }
    this.sneaking = ctrl && input.sneak && this.grounded && this.state === 'move';
    if (this.scripted) { // cutscene walking
      const s = this.scripted; const dx = s.x - this.pos.x, dz = s.z - this.pos.z; const d = Math.hypot(dx, dz);
      if (d < 0.25) { const cb = s.onArrive; this.scripted = null; if (cb) cb(); }
      else { mx = dx / d; mz = dz / d; mag = s.speed >= RUN ? 1 : s.speed / RUN; }
    }
    this.intent = { mx, mz, mag };

    if (ctrl && input.pressed('jump')) this.jumpBuf = 0.13; else this.jumpBuf -= dt;
    if (this.grounded) this.coyote = 0.12; else this.coyote -= dt;

    switch (this.state) {
      case 'climb': this.tickClimb(dt, ctrl, input); break;
      case 'mantle': this.tickMantle(dt); break;
      case 'dodge': this.tickDodge(dt); break;
      case 'dead': this.vel.x *= 0.8; this.vel.z *= 0.8; this.physics(dt, 0, 0); break;
      case 'move': case 'aim': this.tickMove(dt, ctrl, input, mx, mz, mag); break;
      default: if (!game.combat) this.setState('move'); break; // attack/charge/plunge/hurt: combat drives physics
    }
    if (game.combat) game.combat.tickPlayer(this, dt, ctrl);
    this.checkHazards(dt);
  }

  tickMove(dt, ctrl, input, mx, mz, mag) {
    const game = this.game;
    const busy = this.state !== 'move'; // attack/hurt/etc. limit control
    let target = 0;
    if (mag > 0.05) {
      if (this.sneaking || (this.scripted && this.scripted.speed <= SNEAK)) target = SNEAK * clamp(mag / 0.45, 0.4, 1);
      else target = mag < 0.5 ? WALK * 0.6 : WALK + (RUN - WALK) * clamp((mag - 0.5) / 0.4, 0, 1);
      if (this.scripted) target = this.scripted.speed;
    }
    if (this.inWater && !this.inWater.deep) target *= 0.6;
    if (this.carry) target *= 0.75;
    let speedMul = this.moveScale ?? 1;
    if (busy) speedMul *= (this.state === 'attack' ? 0.15 : this.state === 'aim' ? 0.45 : this.state === 'charge' ? 0.35 : 0);
    if (this.state === 'aim') { target = Math.min(target, WALK * 0.8); }
    if (this.launchT > 0) { this.launchT -= dt; if (this.grounded) this.launchT = 0; }
    const accel = this.grounded ? 42 : this.launchT > 0 ? 2 : 14; // bounce-pod launches keep their carry
    const wantX = mx * target * speedMul, wantZ = mz * target * speedMul;
    this.vel.x = approach(this.vel.x, wantX, accel * dt);
    this.vel.z = approach(this.vel.z, wantZ, accel * dt);
    // facing
    if (this.locked && !this.locked.dead) {
      const want = Math.atan2(this.locked.pos.x - this.pos.x, this.locked.pos.z - this.pos.z);
      this.yaw = dampAngle(this.yaw, want, 16, dt);
    } else if (this.state === 'aim') {
      this.yaw = game.camRig.aimYaw + Math.PI;
    } else if (mag > 0.05 && (this.state === 'move' || this.state === 'charge')) {
      this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), this.grounded ? 16 : 7, dt);
    }
    // jump
    if (this.state === 'move' && this.jumpBuf > 0 && this.coyote > 0 && !this.carry) {
      this.vel.y = JUMP_V; this.grounded = false; this.coyote = 0; this.jumpBuf = 0;
      this.jumpHeld = true; this.airT = 0; this.fallStartY = this.pos.y;
      game.audio && game.audio.sfx('jump', this.pos);
      game.fx && game.fx.dust(this.pos.x, this.pos.y, this.pos.z, 5);
    }
    if (this.jumpHeld && !this.game.input.held('jump') && this.vel.y > 3) { this.vel.y *= 0.55; this.jumpHeld = false; }
    // dodge
    if (ctrl && this.state === 'move' && input.pressed('dodge') && this.grounded && !this.carry) {
      let dx = mx, dz = mz;
      if (mag < 0.1) { dx = Math.sin(this.yaw); dz = Math.cos(this.yaw); if (this.locked) { dx = -dx; dz = -dz; } }
      this.dodge = { dx, dz };
      this.yaw = this.locked ? this.yaw : Math.atan2(dx, dz);
      this.setState('dodge');
      this.iframes = 0.42;
      game.audio && game.audio.sfx('dodge', this.pos);
      return;
    }
    this.physics(dt, mx, mz);
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.moving = this.speed > 0.3;
    // climbing: push into a ladder/vine
    if (ctrl && mag > 0.3 && this.state === 'move' && !this.carry) {
      const c = this.game.world.climbAt(this.pos.x + mx * 0.3, this.pos.z + mz * 0.3, this.pos.y + 0.5, RADIUS);
      if (c) {
        const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); // climb surface faces +z local
        const into = -(mx * fx + mz * fz);
        if (into > 0.45 && (this.pos.y < c.y1 - 0.6)) this.startClimb(c);
      }
    }
  }

  // Shared physics: horizontal collision, ground, gravity, mantle detection.
  physics(dt, mx, mz) {
    const world = this.game.world;
    const p = this.pos;
    const steps = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.2));
    const sdt = dt / steps;
    let hitWall = null;
    for (let i = 0; i < steps; i++) {
      let nx = p.x + this.vel.x * sdt, nz = p.z + this.vel.z * sdt;
      const stepTop = p.y + (this.grounded ? STEP : 0.08);
      // steep terrain acts as a wall
      if (world.heightfield) {
        const th = world.terrainHeight(nx, nz);
        if (th > p.y + (this.grounded ? 0.25 : 0.05)) {
          const n = world.heightfield.normal(nx, nz);
          if (n[1] < 0.64 || th > p.y + STEP) {
            // slide along the contour
            const tx = -n[2], tz = n[0]; const tl = Math.hypot(tx, tz) || 1;
            const dot = (this.vel.x * tx + this.vel.z * tz) / tl;
            nx = p.x + tx / tl * dot * sdt; nz = p.z + tz / tl * dot * sdt;
            if (world.terrainHeight(nx, nz) > p.y + STEP) { nx = p.x; nz = p.z; }
          }
        }
      }
      const r = world.resolve(nx, nz, RADIUS, p.y, p.y + HEIGHT, stepTop, _res);
      if (r.hit) hitWall = { nx: r.nx, nz: r.nz, top: r.wallTop, c: r.wallC };
      p.x = r.x; p.z = r.z;
    }
    this.wallHit = hitWall;
    // vertical
    const g = world.ground(p.x, p.z, RADIUS, p.y + (this.grounded ? STEP : 0.08), _g);
    if (this.grounded) {
      if (g.y > p.y - SNAP && this.vel.y <= 0.01) {
        p.y = g.y; this.vel.y = 0; this.groundC = g.c; this.groundY = g.y;
      } else {
        this.grounded = false; this.airT = 0; this.fallStartY = p.y; this.vel.y = Math.min(this.vel.y, 0);
      }
    }
    if (!this.grounded) {
      this.airT += dt;
      this.vel.y -= GRAVITY * dt;
      if (this.vel.y < -30) this.vel.y = -30;
      let ny = p.y + this.vel.y * dt;
      if (this.vel.y > 0) {
        const ceil = world.ceiling(p.x, p.z, RADIUS, p.y + HEIGHT * 0.5);
        if (ny + HEIGHT > ceil) { ny = ceil - HEIGHT; this.vel.y = 0; }
      }
      if (this.vel.y <= 0 && ny <= g.y) {
        ny = g.y; this.land(this.fallStartY - g.y); this.groundC = g.c; this.groundY = g.y;
      }
      p.y = ny;
      // mantle onto ledges while airborne
      if (hitWall && this.state === 'move' && !this.carry && hitWall.top > p.y + 0.3 && hitWall.top <= p.y + 1.05 && this.vel.y < 6) this.tryMantle(hitWall);
    } else if (hitWall && this.state === 'move' && this.game.input.pressed('jump') && hitWall.top > p.y + STEP && hitWall.top <= p.y + 1.05) {
      this.tryMantle(hitWall);
    }
    // footsteps
    if (this.grounded) {
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > 0.6) {
        this.footT += hs * dt;
        const stride = this.sneaking ? 1.0 : hs > 4 ? 1.55 : 1.15;
        if (this.footT > stride) { this.footT = 0; if (this.game.footstep) this.game.footstep(this); }
      } else this.footT = 0.7;
    }
    // steep slope sliding on terrain
    if (this.grounded && !g.c && world.heightfield) {
      const n = world.heightfield.normal(p.x, p.z);
      if (n[1] < 0.6) { this.vel.x += n[0] * 18 * dt; this.vel.z += n[2] * 18 * dt; }
    }
  }

  // Thrown into the air by something springy (bounce-pods); air control stays weak until landing.
  launch(vx, vy, vz, carry = 0.9) {
    if (this.state === 'climb') this.climb = null;
    if (this.state !== 'move') this.setState('move');
    this.vel.set(vx, vy, vz); this.grounded = false; this.coyote = 0; this.jumpHeld = false;
    this.airT = 0; this.fallStartY = this.pos.y; this.launchT = carry;
  }

  land(fallH) {
    this.grounded = true; this.vel.y = 0; this.jumpHeld = false;
    if (fallH > 1.2) { this.landSquash = Math.min(1, fallH / 5); this.game.fx && this.game.fx.dust(this.pos.x, this.pos.y, this.pos.z, 8); this.game.audio && this.game.audio.sfx('land', this.pos); }
    if (this.game.combat) this.game.combat.onLand(this, fallH);
  }

  tryMantle(w) {
    const world = this.game.world;
    // target point: a bit past the wall edge
    const tx = this.pos.x - w.nx * (RADIUS + 0.35), tz = this.pos.z - w.nz * (RADIUS + 0.35);
    const g = world.ground(tx, tz, RADIUS * 0.6, w.top + 0.05, _g);
    if (Math.abs(g.y - w.top) > 0.12) return false;
    const ceil = world.ceiling(tx, tz, RADIUS, g.y + 0.1);
    if (ceil < g.y + HEIGHT) return false;
    const r = world.resolve(tx, tz, RADIUS, g.y + 0.02, g.y + HEIGHT, g.y + 0.05, {});
    if (Math.hypot(r.x - tx, r.z - tz) > 0.2) return false;
    this.mantle = { x0: this.pos.x, y0: this.pos.y, z0: this.pos.z, x1: tx, y1: g.y, z1: tz };
    this.yaw = Math.atan2(-w.nx, -w.nz);
    this.vel.set(0, 0, 0);
    this.setState('mantle');
    this.game.audio && this.game.audio.sfx('mantle', this.pos);
    return true;
  }

  tickMantle(dt) {
    const m = this.mantle, d = 0.32;
    const t = Math.min(1, this.stateT / d);
    const up = Math.min(1, t * 1.6), fwd = Math.max(0, (t - 0.45) / 0.55);
    this.pos.set(m.x0 + (m.x1 - m.x0) * fwd, m.y0 + (m.y1 + 0.05 - m.y0) * up, m.z0 + (m.z1 - m.z0) * fwd);
    if (t >= 1) { this.pos.y = m.y1; this.grounded = true; this.vel.set(0, 0, 0); this.mantle = null; this.setState('move'); }
  }

  startClimb(c) {
    this.climb = c; this.setState('climb'); this.vel.set(0, 0, 0); this.grounded = false;
    this.yaw = c.yaw + Math.PI;
    // snap onto the surface
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
    const lx = c.c * dx - c.s * dz;
    const off = c.hz * 0.2;
    this.pos.x = c.x + c.c * clamp(lx, -c.hx + 0.2, c.hx - 0.2) + fx * off;
    this.pos.z = c.z - c.s * clamp(lx, -c.hx + 0.2, c.hx - 0.2) + fz * off;
    this.pos.y = Math.max(this.pos.y, c.y0);
  }

  tickClimb(dt, ctrl, input) {
    const c = this.climb;
    if (!c || !c.enabled) { this.climb = null; this.setState('move'); return; }
    const up = ctrl ? input.move.y : 0, side = ctrl ? input.move.x : 0;
    const sp = 2.4;
    this.pos.y += up * sp * dt;
    const rx = c.c, rz = -c.s; // local +x in world
    // facing the surface (-z local), the climber's right is local +x
    let nx = this.pos.x + rx * side * sp * 0.6 * dt, nz = this.pos.z + rz * side * sp * 0.6 * dt;
    const dx = nx - c.x, dz = nz - c.z; const lx = c.c * dx - c.s * dz;
    if (Math.abs(lx) < c.hx - 0.15) { this.pos.x = nx; this.pos.z = nz; }
    this.speed = Math.abs(up) * sp + Math.abs(side) * sp * 0.6;
    this.climbPhase = (this.climbPhase || 0) + this.speed * dt;
    // bottom: step off
    if (this.pos.y <= c.y0 + 0.02 && up < 0) {
      const g = this.game.world.ground(this.pos.x, this.pos.z, RADIUS, this.pos.y + 0.3, _g);
      this.pos.y = Math.max(g.y, c.y0); this.grounded = true; this.climb = null; this.setState('move'); return;
    }
    // top: mantle over
    if (this.pos.y + 0.9 >= c.y1 && up > 0) {
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      const tx = this.pos.x - fx * (RADIUS + 0.6), tz = this.pos.z - fz * (RADIUS + 0.6);
      const g = this.game.world.ground(tx, tz, RADIUS * 0.6, c.y1 + 0.6, _g);
      if (g.y > c.y1 - 0.6) { this.mantle = { x0: this.pos.x, y0: this.pos.y, z0: this.pos.z, x1: tx, y1: g.y, z1: tz }; this.climb = null; this.setState('mantle'); return; }
      this.pos.y = c.y1 - 0.9;
    }
    // jump off
    if (ctrl && input.pressed('jump')) {
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      this.vel.set(fx * 4, 5, fz * 4); this.climb = null; this.grounded = false; this.yaw = c.yaw; this.setState('move'); this.fallStartY = this.pos.y;
    }
  }

  tickDodge(dt) {
    const d = this.dodge, T = 0.4;
    const k = this.stateT < 0.28 ? 1 : Math.max(0, 1 - (this.stateT - 0.28) / 0.12);
    const sp = 9.6 * k + 1.5;
    this.vel.x = d.dx * sp; this.vel.z = d.dz * sp;
    this.physics(dt, 0, 0);
    if (!this.grounded && this.stateT > 0.1) { this.dodge = null; this.setState('move'); return; }
    if (this.stateT >= T) { this.dodge = null; this.setState('move'); this.vel.x *= 0.4; this.vel.z *= 0.4; }
    if (this.stateT > 0.05 && this.stateT < 0.36 && this.game.fx && Math.random() < 0.4) this.game.fx.dust(this.pos.x, this.pos.y, this.pos.z, 1);
  }

  checkHazards(dt) {
    const game = this.game, world = game.world;
    if (this.state === 'dead') return;
    // safe ground bookkeeping: flat, static, not near hazards
    if (this.grounded && this.state === 'move' && (!this.groundC || (this.groundC.safe !== false && !this.groundC.dynamic))) {
      this.safeT += dt;
      if (this.safeT > 0.35) {
        const ok = this.edgeSafe();
        if (ok) { this.safe.copy(this.pos); this.safeYaw = this.yaw; }
        this.safeT = 0;
      }
    }
    // water
    const w = world.waterAt(this.pos.x, this.pos.z);
    this.inWater = w && this.pos.y < w.y ? w : null;
    if (this.inWater && this.inWater.deep && this.pos.y < w.y - 0.5) { game.fallRespawn('water'); return; }
    if (this.inWater && this.grounded && this.speed > 1 && Math.random() < 0.2) game.fx && game.fx.splash(this.pos.x, w.y, this.pos.z, 2);
    if (this.pos.y < world.killY) game.fallRespawn('pit');
  }

  edgeSafe() {
    const world = this.game.world;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const g = world.ground(this.pos.x + Math.cos(a) * 0.9, this.pos.z + Math.sin(a) * 0.9, 0.1, this.pos.y + 0.5, _g);
      if (g.y < this.pos.y - 1.0) return false;
      if (g.c && (g.c.dynamic || g.c.safe === false)) return false;
    }
    const w = world.waterAt(this.pos.x, this.pos.z);
    if (w && w.deep) return false;
    return true;
  }

  // ----------------------------------------------------------------------------------
  render(alpha, dt) {
    const r = this.rig, root = r.root;
    const x = this.prev.x + (this.pos.x - this.prev.x) * alpha;
    const y = this.prev.y + (this.pos.y - this.prev.y) * alpha;
    const z = this.prev.z + (this.pos.z - this.prev.z) * alpha;
    root.position.set(x, y, z);
    root.rotation.set(0, lerpAngle(this.prevYaw, this.yaw, alpha), 0);
    this.renderPos = root.position;
    let mode = 'move', crouch = 0;
    if (this.state === 'climb') mode = 'climb';
    else if (!this.grounded && this.state !== 'mantle') mode = 'air';
    else if (this.sneaking) mode = 'sneak';
    if (this.sneaking) crouch = 0.6;
    const st = { mode, speed: this.state === 'climb' ? this.speed : this.speed, t: this.t, dt, vy: this.vel.y, crouch, grounded: this.grounded };
    animateHumanoid(r, st);
    // land squash
    if (this.landSquash > 0) { const k = this.landSquash; r.body.scale.set(1 + k * 0.25, 1 - k * 0.3, 1 + k * 0.25); }
    // mantle pose
    if (this.state === 'mantle') { r.armL.rotation.set(-2.4, 0, 0); r.armR.rotation.set(-2.4, 0, 0); r.legL.rotation.x = -1.0; r.body.rotation.x = 0.5; }
    // dodge roll: tuck and spin
    if (this.state === 'dodge') {
      const t = Math.min(1, this.stateT / 0.38);
      r.body.position.y = r.hipY * 0.55;
      r.body.rotation.x = t * Math.PI * 2;
      r.legL.rotation.x = -1.4; r.legR.rotation.x = -1.2;
      r.armL.rotation.set(-1.2, 0, 0); r.armR.rotation.set(-1.2, 0, 0);
      r.legL.position.y = r.hipY * 0.7; r.legR.position.y = r.hipY * 0.7;
    } else { r.legL.position.y = r.hipY; r.legR.position.y = r.hipY; }
    if (this.game.combat) this.game.combat.posePlayer(this, r, dt);
    // hurt flash / invulnerability blink
    const flash = r.mat.userData.flash.value;
    if (this.hurtFlash > 0) { flash.set(1, 0.35, 0.25, Math.min(0.8, this.hurtFlash)); this.hurtFlash -= dt * 4; }
    else if (!this.game.combat) flash.w = 0;
    root.visible = !(this.iframes > 0 && this.state !== 'dodge' && this.hurtT > 0 && Math.floor(this.t * 20) % 2 === 0);
    this.renderWick(dt);
    // blob shadow
    if (this.blob) {
      const g = this.game.world.ground(x, z, 0.2, y + 0.3, _g);
      this.blob.visible = !this.game.renderer.preset.shadows && g.y > -1e8;
      this.blob.position.set(x, g.y + 0.03, z);
      const h = Math.max(0, y - g.y); const s = Math.max(0.4, 1 - h * 0.15);
      this.blob.scale.set(s, 1, s);
    }
  }

  renderWick(dt) {
    const r = this.rig;
    const lp = r.lantern.getWorldPosition(this._lp || (this._lp = new THREE.Vector3()));
    const t = this.t;
    const tx = lp.x + Math.sin(t * 1.3) * 0.25 + Math.sin(this.yaw + 1.2) * 0.25, ty = lp.y + 0.55 + Math.sin(t * 2.2) * 0.08, tz = lp.z + Math.cos(t * 1.1) * 0.25 + Math.cos(this.yaw + 1.2) * 0.25;
    this.wickPos.x = damp(this.wickPos.x, tx, 6, dt); this.wickPos.y = damp(this.wickPos.y, ty, 6, dt); this.wickPos.z = damp(this.wickPos.z, tz, 6, dt);
    if (this.wickPos.distanceTo(lp) > 4) this.wickPos.copy(lp);
    const w = this.wick;
    w.position.copy(this.wickPos);
    w.rotation.y = this.yaw + Math.sin(t * 0.7) * 0.5;
    const mood = this.wickMood; // 0 scared .. 1 happy
    const flick = 0.85 + Math.sin(t * 23) * 0.05 * (1.5 - mood) + Math.sin(t * 37) * 0.04;
    const s = (0.8 + mood * 0.35) * flick;
    w.userData.flame.scale.set(s, s * (1 + (1 - mood) * 0.1 * Math.sin(t * 30)), s);
    w.userData.halo.material.opacity = 0.25 + mood * 0.4;
    w.position.x += (1 - mood) * Math.sin(t * 40) * 0.01;
    w.visible = this.game.state ? this.game.state.items.lantern : true;
  }

  dispose() {
    this.game.scene.remove(this.rig.root);
    this.game.scene.remove(this.wick);
  }
}

// Third-person follow camera: orbit, wall collision, auto-recentre, lock-on framing, aim mode,
// authored fixed angles and cutscene control. Updated once per rendered frame.
import * as THREE from 'three';
import { clamp, damp, dampAngle, angleDiff, lerp } from './math.js';

const _v = new THREE.Vector3();

export class CameraRig {
  constructor(camera, world) {
    this.cam = camera;
    this.world = world;
    this.yaw = 0; this.pitch = 0.38;
    this.dist = 7; this.curDist = 7;
    this.pivot = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    this.pos = new THREE.Vector3(0, 5, 8);
    this.mode = 'follow';    // follow | aim | fixed | cutscene
    this.fixed = null;       // {pos:[x,y,z], look:'player'|[x,y,z], blend}
    this.lockTarget = null;
    this.lastInput = 0;
    this.shakeAmt = 0; this.shakeT = 0;
    this.reducedMotion = false;
    this.recenterReq = false;
    this.cut = { pos: new THREE.Vector3(), look: new THREE.Vector3(), tPos: new THREE.Vector3(), tLook: new THREE.Vector3(), speed: 2.5 };
    this.aimYaw = 0; this.aimPitch = 0;
    this.fovBase = 55; this.fov = 55;
    this.minPitch = -0.5; this.maxPitch = 1.15;
    this.autoRecenter = true;
    this.distScale = 1;
    this.basePitch = 0.38;
  }

  // Per-area framing: dungeon rooms look down from above the wall tops.
  // box {x0,z0,x1,z1}: the follow camera stays over this footprint (dungeon rooms have nothing outside).
  setProfile(p) { this.basePitch = (p && p.pitch) ?? 0.38; this.minPitch = (p && p.minPitch) ?? -0.5; this.dist = (p && p.dist) ?? 7; this.box = (p && p.box) || null; }

  snapBehind(yaw) { this.yaw = yaw + Math.PI; this.pitch = this.basePitch; }

  shake(amount) { if (this.reducedMotion) amount *= 0.25; this.shakeAmt = Math.max(this.shakeAmt, amount); }

  setFixed(f) { this.fixed = f; this.mode = f ? 'fixed' : 'follow'; }

  startCut(pos, look, snap = false) {
    this.mode = 'cutscene';
    this.cut.tPos.set(...pos); this.cut.tLook.set(...look);
    if (snap) { this.cut.pos.copy(this.cut.tPos); this.cut.look.copy(this.cut.tLook); }
  }
  endCut() { this.mode = this.fixed ? 'fixed' : 'follow'; }

  // player: {x,y,z, yaw, speed, moving}, input deltas in radians
  update(dt, player, dx, dy) {
    const cam = this.cam;
    if (dx || dy) this.lastInput = 0; else this.lastInput += dt;
    if (this.shakeAmt > 0) { this.shakeT += dt; this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5); }

    if (this.mode === 'cutscene') {
      const k = 1 - Math.exp(-this.cut.speed * dt);
      this.cut.pos.lerp(this.cut.tPos, k); this.cut.look.lerp(this.cut.tLook, k);
      this.pos.copy(this.cut.pos); this.lookAt.copy(this.cut.look);
      this._apply(dt);
      return;
    }

    const pv = this.pivot;
    const headY = player.y + 1.25;
    pv.x = damp(pv.x, player.x, 14, dt); pv.z = damp(pv.z, player.z, 14, dt);
    pv.y = damp(pv.y, headY, player.grounded ? 8 : 3, dt);
    if (Math.abs(pv.x - player.x) > 6 || Math.abs(pv.z - player.z) > 6 || Math.abs(pv.y - headY) > 8) pv.set(player.x, headY, player.z);

    if (this.mode === 'aim') {
      this.aimYaw -= dx; this.aimPitch = clamp(this.aimPitch - dy, -0.9, 0.9);
      const fwdX = -Math.sin(this.aimYaw), fwdZ = -Math.cos(this.aimYaw);
      const rightX = Math.cos(this.aimYaw), rightZ = -Math.sin(this.aimYaw);
      const back = 2.4;
      const target = _v.set(player.x + rightX * 0.75 - fwdX * back * Math.cos(this.aimPitch), player.y + 1.6 - Math.sin(this.aimPitch) * back * 0.6, player.z + rightZ * 0.75 - fwdZ * back * Math.cos(this.aimPitch));
      this.pos.lerp(target, 1 - Math.exp(-20 * dt));
      this.lookAt.set(this.pos.x + fwdX * Math.cos(this.aimPitch) * 10, this.pos.y + Math.sin(this.aimPitch) * 10, this.pos.z + fwdZ * Math.cos(this.aimPitch) * 10);
      this.yaw = this.aimYaw + Math.PI; this.pitch = clamp(-this.aimPitch + 0.25, this.minPitch, this.maxPitch);
      this._collide(new THREE.Vector3(player.x, player.y + 1.5, player.z));
      this.fov = damp(this.fov, this.fovBase - 8, 10, dt);
      this._apply(dt);
      return;
    }
    this.fov = damp(this.fov, this.fovBase, 6, dt);

    if (this.mode === 'fixed' && this.fixed) {
      const f = this.fixed;
      if (f.follow) { // offset from player, look at blend of player and a point
        const tp = new THREE.Vector3(player.x + f.follow[0], player.y + f.follow[1], player.z + f.follow[2]);
        if (f.center) { tp.x = lerp(tp.x, f.center[0] + f.follow[0], f.centerW || 0.4); tp.z = lerp(tp.z, f.center[2] + f.follow[2], f.centerW || 0.4); }
        this.pos.lerp(tp, 1 - Math.exp(-5 * dt));
        const lk = new THREE.Vector3(player.x, player.y + 1, player.z);
        if (f.center) lk.lerp(new THREE.Vector3(...f.center), f.centerW || 0.4);
        if (this.lockTarget) lk.lerp(this.lockTarget, 0.35);
        this.lookAt.lerp(lk, 1 - Math.exp(-6 * dt));
      } else {
        this.pos.lerp(_v.set(...f.pos), 1 - Math.exp(-4 * dt));
        const lk = f.look === 'player' ? new THREE.Vector3(player.x, player.y + 1, player.z) : new THREE.Vector3(...f.look);
        this.lookAt.lerp(lk, 1 - Math.exp(-6 * dt));
      }
      // keep yaw meaningful for movement
      this.yaw = Math.atan2(this.pos.x - this.lookAt.x, this.pos.z - this.lookAt.z);
      this._apply(dt);
      return;
    }

    // ---- follow ----
    this.yaw -= dx;
    this.pitch = clamp(this.pitch + dy, this.minPitch, this.maxPitch);
    if (this.recenterReq) {
      const target = player.yaw + Math.PI;
      this.yaw = dampAngle(this.yaw, target, 10, dt);
      this.pitch = damp(this.pitch, this.basePitch, 8, dt);
      if (Math.abs(angleDiff(this.yaw, target)) < 0.02) this.recenterReq = false;
    }
    if (this.lockTarget) {
      const t = this.lockTarget;
      const want = Math.atan2(player.x - t.x, player.z - t.z);
      this.yaw = dampAngle(this.yaw, want, 5, dt);
      this.pitch = damp(this.pitch, Math.max(0.42, this.basePitch), 3, dt);
    } else if (this.autoRecenter && player.moving && this.lastInput > 1.5 && !this.recenterReq) {
      // gentle recentre: only when moving away from the camera, not toward it
      const behind = player.yaw + Math.PI;
      const d = angleDiff(this.yaw, behind);
      if (Math.abs(d) < 2.2) this.yaw += d * (1 - Math.exp(-0.9 * dt)) * Math.min(1, player.speed / 4);
    }
    let dist = this.dist * this.distScale;
    let lookX = pv.x, lookY = pv.y, lookZ = pv.z;
    if (this.lockTarget) {
      const t = this.lockTarget;
      const sep = Math.hypot(t.x - player.x, t.z - player.z);
      dist = clamp(Math.max(6, this.dist - 1) + sep * 0.45, 6, 12);
      lookX = lerp(pv.x, t.x, 0.4); lookZ = lerp(pv.z, t.z, 0.4); lookY = lerp(pv.y, t.y + 0.8, 0.3);
    }
    this.lookAt.set(lookX, lookY, lookZ);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.pos.set(lookX + Math.sin(this.yaw) * cp * dist, lookY + sp * dist, lookZ + Math.cos(this.yaw) * cp * dist);
    if (this.box) { // pull in over the room rather than drifting out into the void; rise a little to keep the view
      const b = this.box, ox = this.pos.x - lookX, oz = this.pos.z - lookZ; let k = 1;
      if (this.pos.x > b.x1 && ox > 0) k = Math.min(k, (b.x1 - lookX) / ox);
      if (this.pos.x < b.x0 && ox < 0) k = Math.min(k, (b.x0 - lookX) / ox);
      if (this.pos.z > b.z1 && oz > 0) k = Math.min(k, (b.z1 - lookZ) / oz);
      if (this.pos.z < b.z0 && oz < 0) k = Math.min(k, (b.z0 - lookZ) / oz);
      if (k < 1) {
        // swing round to look from the middle of the room (unless the player is steering the camera)
        if (!this.lockTarget && this.lastInput > 0.6) this.yaw = dampAngle(this.yaw, Math.atan2((b.x0 + b.x1) / 2 - lookX, (b.z0 + b.z1) / 2 - lookZ), 3 * (1 - Math.max(0, k)), dt);
        k = Math.max(0.3, k); this.pos.x = lookX + ox * k; this.pos.z = lookZ + oz * k; this.pos.y += (1 - k) * cp * dist * 0.5;
      }
    }
    this._collide(this.lookAt, dist, dt);
    this._apply(dt);
  }

  _collide(from, dist, dt) {
    const dir = _v.subVectors(this.pos, from);
    const len = dir.length();
    if (len < 0.01) return;
    dir.divideScalar(len);
    const hit = this.world.raycast(from.x, from.y, from.z, dir.x, dir.y, dir.z, len + 0.3, 'camera');
    let want = len;
    if (hit) want = Math.max(0.5, hit.t - 0.35);
    // fast in, slow out
    if (dist !== undefined) {
      if (want < this.curDist) this.curDist = want; else this.curDist = damp(this.curDist, want, 3, dt || 0.016);
      want = Math.min(want, this.curDist);
    }
    this.pos.set(from.x + dir.x * want, from.y + dir.y * want, from.z + dir.z * want);
    // keep above terrain
    const th = this.world.terrainHeight(this.pos.x, this.pos.z);
    if (this.pos.y < th + 0.4) this.pos.y = th + 0.4;
  }

  _apply(dt) {
    const cam = this.cam;
    cam.position.copy(this.pos);
    if (this.shakeAmt > 0) {
      const a = this.shakeAmt * 0.35, t = this.shakeT * 40;
      cam.position.x += Math.sin(t * 1.3) * a; cam.position.y += Math.sin(t * 1.7 + 1) * a; cam.position.z += Math.cos(t * 1.1) * a;
    }
    cam.lookAt(this.lookAt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  // Forward / right vectors on the ground plane for camera-relative movement.
  basis() {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    return { fx, fz, rx: -fz, rz: fx };
  }
}

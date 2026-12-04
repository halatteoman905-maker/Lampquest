// Villagers: humanoid rigs that idle, look at Rowan, talk, and can be walked around in cutscenes.
import * as THREE from 'three';
import { buildHumanoid, animateHumanoid, blobShadow } from './rig.js';
import { M } from '../world/materials.js';
import { NPCS } from '../data/npcs.js';
import { damp, dampAngle, angleDiff } from '../core/math.js';

export class NPC {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    const data = NPCS[def.id];
    this.name = data.name;
    this.rig = buildHumanoid(data.spec);
    this.root = this.rig.root;
    this.pos = new THREE.Vector3(def.x, def.y ?? 0, def.z);
    if (def.y === undefined) { const g = game.world.ground(def.x, def.z, 0.3, 50, { y: 0, c: null }); if (g.y > -1e8) this.pos.y = g.y; }
    this.yaw = def.yaw || 0; this.homeYaw = this.yaw;
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    area.group.add(this.root);
    this.blob = blobShadow(M.shadowBlob, 1.0); area.group.add(this.blob);
    this.blob.position.set(this.pos.x, this.pos.y + 0.03, this.pos.z);
    this.t = Math.random() * 10; this.speed = 0; this.talkT = 0; this.headYaw = 0;
    this.collider = game.world.addCyl({ x: this.pos.x, z: this.pos.z, r: 0.45 * (data.spec.scale || 1), y0: this.pos.y, y1: this.pos.y + 1.8, dynamic: true, tag: 'npc' });
    if (def.pose) def.pose(this.rig, 0);
    if (def.hushed) this.setHushed(true);
    if (def.sit) this.sit = true;
    if (!def.noTalk) {
      area.addInteract({ pos: this.pos, radius: 1.9, label: 'Talk', enabled: () => !this.hidden && !this.walking, action: () => game.talkTo(this.id, this) });
    }
  }
  setHushed(on) { this.hushed = on; this.rig.mat.userData.tint.value.w = on ? 0.92 : 0; }
  setVisible(v) { this.hidden = !v; this.root.visible = v; this.blob.visible = v; this.collider.enabled = v; }
  walkTo(x, z, speed, cb) { this.walk = { x, z, speed, cb }; this.walking = true; }
  faceToward(x, z) { this.targetYaw = Math.atan2(x - this.pos.x, z - this.pos.z); }

  tick(dt) {
    this.t += dt;
    const p = this.game.player;
    if (this.walk) {
      const w = this.walk, dx = w.x - this.pos.x, dz = w.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.2) { this.walk = null; this.walking = false; this.speed = 0; if (w.cb) w.cb(); }
      else {
        this.speed = w.speed; const k = Math.min(d, w.speed * dt);
        this.pos.x += dx / d * k; this.pos.z += dz / d * k;
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 10, dt);
        const g = this.game.world.ground(this.pos.x, this.pos.z, 0.3, this.pos.y + 0.6, { y: 0, c: null }); if (g.y > -1e8) this.pos.y = g.y;
      }
      this.collider.x = this.pos.x; this.collider.z = this.pos.z; this.collider.y0 = this.pos.y; this.collider.y1 = this.pos.y + 1.8;
      return;
    }
    this.speed = 0;
    // look at Rowan when near
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    let want = 0;
    if (d < 5 && !this.hushed) {
      const a = Math.atan2(dx, dz);
      const rel = angleDiff(this.yaw, a);
      if (Math.abs(rel) < 1.2) want = rel;
      else if (d < 2.6 || this.talking) this.targetYaw = a;
    } else if (this.targetYaw !== undefined && d > 6) this.targetYaw = this.homeYaw;
    if (this.targetYaw !== undefined) this.yaw = dampAngle(this.yaw, this.targetYaw, 4, dt);
    this.headYaw = damp(this.headYaw, want, 6, dt);
  }

  render(alpha, dt) {
    if (this.hidden) return;
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    this.blob.position.set(this.pos.x, this.pos.y + 0.03, this.pos.z);
    this.blob.visible = !this.game.renderer.preset.shadows;
    if (this.hushed) return; // frozen pose
    const talking = this.talking;
    animateHumanoid(this.rig, { mode: this.sit ? 'sit' : 'move', speed: this.speed, t: this.t, dt, talk: talking, headYaw: this.headYaw });
    if (talking) { this.rig.armR.rotation.x = -0.6 + Math.sin(this.t * 3) * 0.25; }
    if (this.def.pose) this.def.pose(this.rig, this.t);
  }

  dispose() {}
}

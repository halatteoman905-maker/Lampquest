// Dungeon furniture and puzzle pieces: wall sconces (checkpoints), doors of every lock type,
// turnable mirrors, sun-sockets, push blocks, pressure plates, lightprint platforms, burnable
// ropes, drawbridges, cages and reset levers. Every piece is driven by saved flags + room rules.
import * as THREE from 'three';
import { MeshBuilder, PAL } from '../world/kit.js';
import { M } from '../world/materials.js';
import { halo } from './props.js';

function toon(b, cast = true) { const m = b.mesh(M.toon, { cast }); m.matrixAutoUpdate = true; return m; }

// ------------------------------------------------------------------ Wall sconce: dungeon checkpoint
export class Sconce {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    const [wx, wz] = def.wall; // unit vector toward the wall it hangs on
    const y = def.y + 2.3;
    this.pos = new THREE.Vector3(def.x + wx * 0.75, y, def.z + wz * 0.75);
    const b = area.ctx.b, yaw = Math.atan2(wx, wz);
    b.box(this.pos.x + wx * 0.18, y - 0.1, this.pos.z + wz * 0.18, 0.5, 0.7, 0.12, PAL.brassDark, { yaw });
    b.box(this.pos.x, y - 0.42, this.pos.z, 0.36, 0.08, 0.36, PAL.iron, { yaw });
    b.cylT(this.pos.x, y - 0.4, this.pos.z, 0.16, 0.1, 0.4, PAL.iron, 6);
    const fb = new MeshBuilder(31); fb.cone(0, 0, 0, 0.17, 0.42, 0xffb040, 5); fb.cone(0.04, 0, 0.03, 0.1, 0.3, 0xfff0a0, 5);
    this.flame = fb.mesh(M.glow); this.flame.matrixAutoUpdate = true; this.flame.position.set(this.pos.x, y, this.pos.z);
    this.halo = halo(0xffb060, 1.8, 0.7); this.halo.position.set(this.pos.x, y + 0.15, this.pos.z);
    area.group.add(this.flame, this.halo);
    this.emitter = area.addEmitter({ x: this.pos.x - wx * 0.4, y: y + 0.2, z: this.pos.z - wz * 0.4, color: 0xffa850, intensity: 1.8, range: 9, on: false });
    this.lightable = true; this.lightRadius = 1.6;
    this.flag = `sc_${def.id}`;
    area.spawns.sconce = { x: def.x - wx * 0.4, y: def.y, z: def.z - wz * 0.4, yaw: Math.atan2(-wx, -wz) };
    area.addInteract({ pos: new THREE.Vector3(def.x, def.y, def.z), radius: 1.8, height: 3, anyAngle: true, label: 'Light', enabled: () => !this.lit, action: () => game.lantern.flare() });
    this.setLit(!!game.state.flags[this.flag], true);
  }
  lightPoint() { return this.pos; }
  setLit(on, silent) {
    this.lit = on; this.flame.visible = on; this.halo.visible = on; this.emitter.on = on;
    if (on) this.area.checkpoint = 'sconce';
    if (on && !silent) {
      const g = this.game, st = g.state;
      st.flags[this.flag] = true;
      g.fx.burst(this.pos.x, this.pos.y, this.pos.z, 0xffd080, 18, 2.5);
      g.audio.sfx('lampLight', this.pos); g.audio.music.stinger('lamp');
      st.oil = st.oilMax;
      g.setCheckpoint(this.area.id, 'sconce');
      g.hud.toast('Sconce lit — you will wake here if you fall');
      g.saveGame('auto');
    }
  }
  ignite() { if (!this.lit) this.setLit(true); }
  tick() {}
  render() { if (this.lit) { const t = this.game.time; const k = 1 + Math.sin(t * 15 + this.pos.x) * 0.1; this.flame.scale.set(k, 1.1 - k * 0.1, k); } }
}

// ------------------------------------------------------------------ Doors
// type: open | key | boss | shutter | logic. `opener` marks the side a shutter can be raised from.
// Every door can also be shut temporarily by a room lockdown (clear rooms, mini-boss, boss).
export class DungeonDoor {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id; this.type = def.type;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    this.flag = def.flag;
    const yaw = def.yaw; // facing into the room
    this.yaw = yaw;
    const b = new MeshBuilder(40 + def.x * 3);
    const H = 3.1, W = 2.0;
    if (def.type === 'key') {
      for (let i = 0; i < 5; i++) b.boxB(-0.8 + i * 0.4, 0, 0, 0.38, H, 0.18, i % 2 ? PAL.wood : PAL.woodDark);
      for (const yy of [0.5, 1.6, 2.6]) b.box(0, yy, 0.05, W, 0.14, 0.24, PAL.iron);
      b.boxB(0, 1.2, 0.18, 0.42, 0.5, 0.16, 0x8a4a2a); b.cyl(0, 1.7, 0.18, 0.13, 0.12, 0x7a3a20, 6, { pitch: Math.PI / 2 });
    } else if (def.type === 'boss') {
      b.boxB(0, 0, 0, W, H, 0.3, 0x3a2a4a); b.box(0, H / 2, 0.16, 1.4, 1.4, 0.06, PAL.brassDark, { roll: Math.PI / 4 });
      b.box(0, H / 2, 0.2, 0.7, 0.7, 0.06, 0x8a6ad0, { roll: Math.PI / 4 });
      for (const yy of [0.3, H - 0.3]) b.box(0, yy, 0.05, W, 0.16, 0.36, PAL.brass);
    } else if (def.type === 'shutter') {
      for (let i = 0; i < 8; i++) b.box(0, 0.2 + i * 0.38, 0, W, 0.32, 0.16, i % 2 ? PAL.iron : 0x4a4a52);
      if (def.opener) { b.box(0.7, 1.1, 0.2, 0.18, 0.5, 0.18, PAL.brass); b.box(0.7, 1.4, 0.32, 0.12, 0.12, 0.3, PAL.brassDark); }
    } else { // bars (logic / open doors that can be locked down)
      for (let i = 0; i < 5; i++) { b.boxB(-0.8 + i * 0.4, 0, 0, 0.1, H, 0.1, PAL.iron); b.cone(-0.8 + i * 0.4, H, 0, 0.08, 0.2, PAL.brassDark, 4); }
      b.box(0, 0.9, 0, W, 0.1, 0.12, PAL.iron); b.box(0, 2.3, 0, W, 0.1, 0.12, PAL.iron);
    }
    this.mesh = toon(b); this.mesh.position.copy(this.pos); this.mesh.rotation.y = yaw;
    area.group.add(this.mesh);
    if (def.type === 'boss') { this.glow = halo(0x9a7aff, 2.2, 0.5); this.glow.position.set(def.x + Math.sin(yaw) * 0.4, def.y + 1.6, def.z + Math.cos(yaw) * 0.4); area.group.add(this.glow); }
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: def.y, y1: def.y + 3.3, hx: 1.0, hz: 0.25, yaw, dynamic: true, tag: 'door', camera: false });
    const f = game.state.flags;
    this.opened = def.type === 'open' || (this.flag && !!f[this.flag]);
    this.locked = false;
    this.k = this.opened ? 1 : 0;
    this.sync();
    // interaction for locks
    const label = () => {
      const st = game.state, d = area.dungeon;
      if (this.type === 'key') return (st.keys[d] || 0) > 0 ? 'Unlock' : 'Locked';
      if (this.type === 'boss') return st.seals[d] ? 'Open' : 'Sealed';
      if (this.type === 'shutter') return def.opener ? 'Raise' : 'Barred';
      return null;
    };
    if (['key', 'boss', 'shutter'].includes(def.type)) {
      area.addInteract({ pos: new THREE.Vector3(def.x + Math.sin(yaw) * 1.0, def.y, def.z + Math.cos(yaw) * 1.0), radius: 1.6, height: 2.5, label, enabled: () => !this.opened && !this.locked, action: () => this.tryOpen() });
    }
  }
  passable() { return this.opened && !this.locked; }
  sync() { this.collider.enabled = !this.passable(); }
  tryOpen() {
    const g = this.game, st = g.state, d = this.area.dungeon;
    if (this.type === 'key') {
      if ((st.keys[d] || 0) <= 0) { g.hud.subtitle('Wick', 'Rusted shut. We need a Rust Key from somewhere in here.', 3.5); g.audio.sfx('deny'); return; }
      st.keys[d]--; g.audio.sfx('unlock', this.pos);
    } else if (this.type === 'boss') {
      if (!st.seals[d]) { g.hud.subtitle('Wick', 'That’s a Warden door. It wants the Warden Seal — it must be hidden in this place.', 4); g.audio.sfx('deny'); return; }
      st.flags[d + '_sealUsed'] = true; g.audio.sfx('unlock', this.pos); g.audio.music.stinger('item');
    } else if (this.type === 'shutter') {
      if (!this.def.opener) { g.hud.subtitle('Wick', 'Barred from the other side. Maybe we’ll come out here later.', 3.5); g.audio.sfx('deny'); return; }
    }
    this.setOpen(true);
    g.saveGame('auto');
  }
  setOpen(on, instant) {
    if (on === this.opened) return;
    this.opened = on;
    if (on && this.flag) this.game.state.flags[this.flag] = true;
    if (instant) this.k = on ? 1 : 0;
    else { this.game.audio.sfx(on ? 'door' : 'slam', this.pos); if (on && this.type === 'logic') this.game.audio.music.stinger('solved'); }
    this.sync();
  }
  lockdown(on) {
    if (on === this.locked) return;
    this.locked = on; this.sync();
    this.game.audio.sfx(on ? 'slam' : 'door', this.pos);
  }
  tick(dt) {
    const want = this.passable() ? 1 : 0;
    this.k = want > this.k ? Math.min(1, this.k + dt * 1.1) : Math.max(0, this.k - dt * 4);
  }
  render() {
    this.mesh.position.y = this.pos.y + this.k * 3.4; this.mesh.visible = this.k < 0.999;
    if (this.glow) this.glow.visible = !this.opened;
  }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

// ------------------------------------------------------------------ Turnable mirror
export class Mirror {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    this.step = def.step || 0; this.yaw = this.step * Math.PI / 4; this.fromYaw = this.yaw; this.turnT = 1;
    this.mirror = true; this.mirrorActive = true;
    const base = area.ctx.b;
    base.cylT(def.x, def.y, def.z, 0.55, 0.65, 0.35, PAL.stoneDark, 8);
    base.cyl(def.x, def.y + 0.35, def.z, 0.5, 0.12, PAL.brassDark, 10);
    game.world.addCyl({ x: def.x, z: def.z, r: 0.6, y0: def.y, y1: def.y + 0.47, tag: 'solid', beam: false, camera: false });
    const b = new MeshBuilder(51);
    b.box(0, 0.75, 0, 0.12, 0.5, 0.12, PAL.brassDark);
    b.box(0, 1.5, 0, 1.6, 1.9, 0.12, PAL.brass, { jitter: 0.02 });
    b.box(0, 0.5, 0, 0.9, 0.12, 0.3, PAL.brassDark);
    this.frame = toon(b);
    const gb = new MeshBuilder(52);
    for (const sz of [1, -1]) {
      gb.box(0, 1.5, 0.07 * sz, 1.38, 1.68, 0.02, 0x7d9fb0, { jitter: 0 });
      gb.box(-0.36 * sz, 1.55, 0.085 * sz, 0.13, 1.4, 0.01, 0xcfe6ee, { jitter: 0 });
      gb.box(-0.16 * sz, 1.6, 0.085 * sz, 0.05, 1.2, 0.01, 0xb4d0dc, { jitter: 0 });
    }
    this.glass = new THREE.Mesh(gb.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.obj = new THREE.Group(); this.obj.add(this.frame, this.glass); this.obj.position.copy(this.pos); this.obj.rotation.y = this.yaw;
    area.group.add(this.obj);
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: def.y + 0.6, y1: def.y + 2.4, hx: 0.8, hz: 0.08, yaw: this.yaw, dynamic: true, tag: 'mirror', owner: this, camera: false });
    this.radius = 0.8; this.height = 2.2;
    this.litT = 0; this.cool = 0;
    if (!def.fixed) area.addInteract({ pos: this.pos, radius: def.reach || 1.9, height: 2.5, anyAngle: true, label: 'Turn', enabled: () => this.mirrorActive, action: () => this.turn(1) });
  }
  hitPos() { return _hp.set(this.pos.x, this.pos.y + 1.2, this.pos.z); }
  hurt() { if (this.def.fixed || !this.mirrorActive || this.cool > 0) return false; this.turn(1); return true; }
  turn(dir) {
    if (this.turnT < 1 || this.def.fixed) return;
    this.fromYaw = this.yaw; this.step = (this.step + dir + 8) % 8; this.turnT = 0; this.cool = 0.45;
    this.game.audio.sfx('mirror', this.pos);
    this.collider.enabled = false;
    this.game.emit('mirrorTurn', this);
  }
  beamMagnet() { return this.mirrorActive ? { x: this.pos.x, y: this.pos.y + 1.45, z: this.pos.z, cone: 0.3 } : null; }
  onBeam() { this.litT = 0.1; }
  shatter() {
    if (!this.mirrorActive) return;
    this.mirrorActive = false; this.glass.visible = false; this.collider.enabled = false;
    this.game.fx.burst(this.pos.x, this.pos.y + 1.5, this.pos.z, 0xcfe8f0, 26, 5, 0.18);
    this.game.audio.sfx('glass', this.pos);
  }
  tick(dt) {
    this.cool -= dt; this.litT -= dt;
    if (this.turnT < 1) {
      this.turnT = Math.min(1, this.turnT + dt / 0.35);
      const target = this.step * Math.PI / 4; let d = target - this.fromYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const e = 1 - Math.pow(1 - this.turnT, 3);
      this.yaw = this.fromYaw + d * e;
      if (this.turnT >= 1) { this.yaw = target; this.game.world.moveBox(this.collider, this.pos.x, this.pos.z, this.yaw); this.collider.enabled = this.mirrorActive; }
    }
  }
  render() {
    this.obj.rotation.y = this.yaw;
    const k = this.litT > 0 ? 1.35 : 1;
    this.glass.scale.set(1, 1, 1); this.glass.material.color.setScalar(k);
  }
  dispose() { this.game.world.removeDynamic(this.collider); }
}
const _hp = new THREE.Vector3();

// ------------------------------------------------------------------ Sun-socket (powered by the beam)
// def: x,y,z, yaw (direction the face looks), color (hex or null = any), shape ('sun'|'tri'|'square'),
// persist (flag), onPowered(socket)
const SHAPE_COL = { red: 0xff5a4a, blue: 0x5a8aff, amber: 0xffc040 };
export class SunSocket {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    const yaw = def.yaw || 0; this.yaw = yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    this.face = new THREE.Vector3(def.x + fx * 0.36, def.y + 1.4, def.z + fz * 0.36);
    const b = area.ctx.b;
    b.boxB(def.x, def.y, def.z, 1.3, 2.2, 0.7, PAL.stoneDark, { yaw });
    b.box(def.x, def.y + 2.25, def.z, 1.5, 0.2, 0.9, PAL.stone, { yaw });
    const ring = new MeshBuilder(61);
    const rim = def.bounced ? 0xd8e4ee : PAL.brass;
    ring.add(new THREE.TorusGeometry(0.46, 0.07, 4, 12).toNonIndexed(), 0, 0, 0, 1, 1, 1, rim, { jitter: 0 });
    if (def.bounced) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; ring.box(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0, 0.2, 0.2, 0.05, 0xeef6ff, { roll: Math.PI / 4, jitter: 0 }); }
    const shape = def.shape || 'sun';
    if (shape === 'sun') for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ring.box(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0, 0.1, 0.22, 0.06, rim, { roll: a - Math.PI / 2, jitter: 0 }); }
    if (shape === 'tri') ring.add(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 3).rotateX(Math.PI / 2).toNonIndexed(), 0, 0, -0.03, 1, 1, 1, PAL.brassDark, { jitter: 0 });
    if (shape === 'square') ring.box(0, 0, -0.03, 1.05, 1.05, 0.06, PAL.brassDark, { jitter: 0 });
    this.ring = toon(ring, false); this.ring.position.copy(this.face); this.ring.rotation.y = yaw; area.group.add(this.ring);
    const cg = new MeshBuilder(62); cg.add(new THREE.CircleGeometry(0.4, 12).toNonIndexed(), 0, 0, 0.02, 1, 1, 1, 0xffffff, { jitter: 0 });
    this.core = new THREE.Mesh(cg.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: 0x403830 }));
    this.core.position.copy(this.face); this.core.rotation.y = yaw; area.group.add(this.core);
    this.glow = halo(def.color ? def.color : 0xffe080, 2.6, 0.0); this.glow.position.copy(this.face); area.group.add(this.glow);
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: def.y, y1: def.y + 2.35, hx: 0.65, hz: 0.36, yaw, dynamic: true, tag: 'socket', owner: this, camera: false });
    this.charge = 0; this.hitT = 0;
    this.powered = !!(def.persist && game.state.flags[def.persist]);
    this.wantColor = def.color || null;
    this.emitter = area.addEmitter({ x: this.face.x + fx * 0.6, y: this.face.y, z: this.face.z + fz * 0.6, color: def.color || 0xffd070, intensity: 1.6, range: 7, on: this.powered, flicker: false });
    this.sync();
  }
  beamMagnet() { return this.powered && !this.def.hold ? null : { x: this.face.x, y: this.face.y, z: this.face.z, cone: this.def.bounced ? 0.2 : 0.28 }; }
  onBeam(dt, hit, color) {
    if (!hit) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    if (hit.nx * fx + hit.nz * fz < 0.6) return; // must strike the face
    if (this.def.bounced && !(hit.bounces >= 1)) { // silver sockets only answer to light turned by a mirror
      if (!this.toldBounce && this.game.time - (this.firstDirect || (this.firstDirect = this.game.time)) > 0.8) { this.toldBounce = true; this.game.hud.subtitle('Wick', 'Nothing! It’s a silver-ringed one — it only takes light that’s bounced off a mirror first.', 4.5); }
      this.wrongT = 0.2; return;
    }
    if (this.wantColor && color !== this.wantColor) { this.wrongT = 0.2; return; }
    this.hitT = 0.12;
    if (!this.powered) this.charge = Math.min(1, this.charge + dt / 0.6);
  }
  sync() {
    const on = this.powered || this.charge > 0;
    this.core.material.color.setHex(this.powered ? (this.def.color || 0xffe9a0) : on ? 0xb09060 : 0x403830);
    this.glow.material.opacity = this.powered ? 0.75 : this.charge * 0.5;
    this.emitter.on = this.powered;
  }
  tick(dt) {
    this.hitT -= dt; if (this.wrongT > 0) this.wrongT -= dt;
    if (this.def.hold && this.powered && this.hitT <= 0) { this.powered = false; this.def.onUnpowered && this.def.onUnpowered(this); }
    if (!this.powered) {
      if (this.hitT <= 0) this.charge = Math.max(0, this.charge - dt * 1.2);
      if (this.charge >= 1) {
        this.powered = true; this.charge = 0;
        const g = this.game; g.audio.sfx('socket', this.face); g.fx.burst(this.face.x, this.face.y, this.face.z, this.def.color || 0xffe080, 22, 3.5);
        if (this.def.persist) g.state.flags[this.def.persist] = true;
        if (this.def.onPowered) this.def.onPowered(this);
      }
    }
    this.sync();
  }
  render() { if (this.powered) this.ring.rotation.z += 0.01; }
  dispose() { this.game.world.removeDynamic(this.collider); }
}
export { SHAPE_COL };

// ------------------------------------------------------------------ Push block + pressure plate
export class PushBlock {
  constructor(game, area, def, room) {
    this.game = game; this.area = area; this.def = def; this.room = room;
    this.c = def.c; this.r = def.r; this.home = [def.c, def.r];
    const p = room.cell(this.c, this.r);
    this.pos = new THREE.Vector3(p.x, p.y, p.z);
    const b = new MeshBuilder(70);
    b.boxB(0, 0, 0, 1.9, 1.5, 1.9, 0x8a7a68, { jitter: 0.08 });
    b.box(0, 1.5, 0, 1.94, 0.12, 1.94, 0x6a5a4a);
    for (const s of [-1, 1]) { b.box(s * 0.96, 0.75, 0, 0.04, 0.9, 0.9, PAL.brassDark); b.box(0, 0.75, s * 0.96, 0.9, 0.9, 0.04, PAL.brassDark); }
    b.box(0, 1.56, 0, 0.6, 0.04, 0.6, 0xffc060);
    this.mesh = toon(b); this.mesh.position.copy(this.pos); area.group.add(this.mesh);
    this.collider = game.world.addBox({ x: p.x, z: p.z, y0: p.y, y1: p.y + 1.5, hx: 0.95, hz: 0.95, dynamic: true, tag: 'block', camera: false });
    this.pushT = 0; this.move = null; this.isBlock = true;
  }
  reset() { const p = this.room.cell(...this.home); this.c = this.home[0]; this.r = this.home[1]; this.pos.set(p.x, p.y, p.z); this.move = null; this.game.world.moveBox(this.collider, p.x, p.z); this.game.fx.smoke(p.x, p.y + 0.5, p.z, 6, 0x7a6a58); }
  tick(dt) {
    const g = this.game, p = g.player, world = g.world;
    if (this.move) {
      const m = this.move; m.t = Math.min(1, m.t + dt / 0.5);
      const e = m.t * m.t * (3 - 2 * m.t);
      this.pos.x = m.x0 + (m.x1 - m.x0) * e; this.pos.z = m.z0 + (m.z1 - m.z0) * e;
      world.moveBox(this.collider, this.pos.x, this.pos.z);
      if (Math.random() < 0.3) g.fx.dust(this.pos.x, this.pos.y, this.pos.z, 1);
      if (m.t >= 1) { this.move = null; this.room.onBlockMoved && this.room.onBlockMoved(this); }
      return;
    }
    const it = p.intent;
    const touching = p.wallHit && p.wallHit.c === this.collider && p.grounded && p.state === 'move' && it && it.mag > 0.4;
    if (!touching) { this.pushT = 0; return; }
    const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z;
    let dc = 0, dr = 0;
    if (Math.abs(dx) > Math.abs(dz)) { dc = Math.sign(dx); if (it.mx * dc < 0.7) { this.pushT = 0; return; } }
    else { dr = Math.sign(dz); if (it.mz * dr < 0.7) { this.pushT = 0; return; } }
    this.pushT += dt;
    if (this.pushT < 0.3) return;
    this.pushT = 0;
    const c2 = this.c + dc, r2 = this.r + dr;
    if (!this.room.blockFree(c2, r2, this)) { if (!this.deniedT || g.time - this.deniedT > 1) { g.audio.sfx('thud', this.pos); this.deniedT = g.time; } return; }
    const t = this.room.cell(c2, r2);
    this.move = { x0: this.pos.x, z0: this.pos.z, x1: t.x, z1: t.z, t: 0 };
    this.c = c2; this.r = r2;
    g.audio.sfx('push', this.pos);
    g.emit('blockPush', this);
  }
  render() { this.mesh.position.set(this.pos.x, this.pos.y, this.pos.z); }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

export class Plate {
  constructor(game, area, def, room) {
    this.game = game; this.area = area; this.def = def; this.room = room;
    this.c = def.c; this.r = def.r;
    const p = room.cell(this.c, this.r);
    this.pos = new THREE.Vector3(p.x, p.y, p.z);
    const b = area.ctx.b;
    b.box(p.x, p.y + 0.02, p.z, 1.8, 0.06, 1.8, PAL.brassDark);
    const gb = new MeshBuilder(71);
    gb.box(0, 0, 0, 1.4, 0.06, 1.4, 0xffffff, { jitter: 0 });
    gb.box(0, 0.03, 0, 0.5, 0.04, 0.5, 0xffffff, { jitter: 0, yaw: Math.PI / 4 });
    this.top = new THREE.Mesh(gb.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x6a5a40, toneMapped: false }));
    this.top.position.set(p.x, p.y + 0.07, p.z); area.group.add(this.top);
    this.pressed = false;
  }
  tick() {
    let on = false;
    for (const e of this.area.entities) if (e.isBlock && !e.move && e.c === this.c && e.r === this.r) on = true;
    if (this.def.player) { const pp = this.game.player.pos; if (Math.abs(pp.x - this.pos.x) < 0.9 && Math.abs(pp.z - this.pos.z) < 0.9 && Math.abs(pp.y - this.pos.y) < 0.3) on = true; }
    if (on !== this.pressed) {
      this.pressed = on;
      this.game.audio.sfx('plate', this.pos);
      this.top.position.y = this.pos.y + (on ? 0.03 : 0.07);
      this.top.material.color.setHex(on ? 0xffd070 : 0x6a5a40);
      this.room.onPlates && this.room.onPlates();
    }
  }
}

// ------------------------------------------------------------------ Lightprint platform
// Solid only while bright light falls on it (brightened lantern nearby, or the Focus beam), then
// for a few seconds more. Fades with a flicker warning.
export class Lightprint {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const w = def.w || 1.9, d = def.d || 1.9;
    const b = new MeshBuilder(72);
    b.box(0, -0.12, 0, w, 0.24, d, 0xffffff, { jitter: 0 });
    for (const s of [-1, 1]) { b.box(s * w / 2, -0.12, 0, 0.06, 0.28, d, 0xffffff, { jitter: 0 }); b.box(0, -0.12, s * d / 2, w, 0.28, 0.06, 0xffffff, { jitter: 0 }); }
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffc860, transparent: true, opacity: 0.15, depthWrite: false, toneMapped: false });
    this.mesh = new THREE.Mesh(b.geometry(), this.mat); this.mesh.position.copy(this.pos); area.group.add(this.mesh);
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: def.y - 0.3, y1: def.y, hx: w / 2, hz: d / 2, dynamic: true, tag: 'lightprint', safe: false, camera: false, beam: false });
    this.solidT = 0; this.collider.enabled = false;
  }
  beamSphere() { return this.def.solidWhen ? null : { x: this.pos.x, y: this.pos.y, z: this.pos.z, r: 1.0, block: false }; }
  onBeam() { this.wake(4.5); }
  wake(t) { if (this.solidT <= 0) this.game.audio.sfx('popup', this.pos, 0.5); this.solidT = Math.max(this.solidT, t); }
  tick(dt) {
    const g = this.game, L = g.lantern, p = g.player;
    if (this.def.solidWhen) { // powered walkway: solid for good once its socket wakes
      const on = !!this.def.solidWhen(g);
      if (on && !this.powered && this.seen) { g.audio.sfx('popup', this.pos, 0.6); g.fx.burst(this.pos.x, this.pos.y, this.pos.z, 0xffe6a0, 6, 2); }
      this.powered = on; this.seen = true; this.collider.enabled = on; return;
    }
    if (L && L.brightening) {
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (d < L.radius * 0.85 + 0.8 && Math.abs(p.pos.y - this.pos.y) < 4) this.wake(3.5);
    }
    this.solidT -= dt;
    this.collider.enabled = this.solidT > 0;
  }
  render() {
    if (this.def.solidWhen) { this.mat.opacity = this.powered ? 0.8 : 0.07; this.mat.color.setHex(this.powered ? 0xffe6a0 : 0x8a7050); return; }
    const t = this.solidT;
    let o = t > 0 ? 0.85 : 0.14 + Math.sin(this.game.time * 2 + this.pos.x) * 0.04;
    if (t > 0 && t < 1.2) o = Math.sin(this.game.time * 30) > 0 ? 0.85 : 0.3;
    this.mat.opacity = o;
    this.mat.color.setHex(t > 0 ? 0xffe6a0 : 0xffb050);
  }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

// ------------------------------------------------------------------ Rope (burned by the beam)
export class Rope {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    const [ax, ay, az] = def.a, [bx, by, bz] = def.b;
    this.a = new THREE.Vector3(ax, ay, az); this.b = new THREE.Vector3(bx, by, bz);
    this.mid = this.a.clone().lerp(this.b, 0.5);
    const len = this.a.distanceTo(this.b);
    const geo = new THREE.CylinderGeometry(0.06, 0.06, len, 5).translate(0, len / 2, 0);
    this.mat = new THREE.MeshToonMaterial({ color: 0xb09060 });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.copy(this.a);
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.b.clone().sub(this.a).normalize());
    area.group.add(this.mesh);
    this.burnt = !!(def.persist && game.state.flags[def.persist]);
    this.mesh.visible = !this.burnt;
    this.heat = 0; this.hitT = 0;
    this.collider = game.world.addBox({ x: this.mid.x, z: this.mid.z, y0: Math.min(ay, by), y1: Math.max(ay, by), hx: 0.22 + Math.abs(bx - ax) / 2, hz: 0.22 + Math.abs(bz - az) / 2, dynamic: true, ghost: true, walk: false, camera: false, tag: 'rope', owner: this });
    this.collider.enabled = !this.burnt;
  }
  beamMagnet() { return this.burnt ? null : { x: this.mid.x, y: this.mid.y, z: this.mid.z, cone: 0.22 }; }
  onBeam(dt) {
    if (this.burnt) return;
    this.hitT = 0.12; this.heat += dt;
    if (Math.random() < 0.4) this.game.fx.embers(this.mid.x, this.mid.y, this.mid.z, 1, 0xff8030);
    if (this.heat > 0.8) this.burn();
  }
  burn() {
    const g = this.game; this.burnt = true; this.collider.enabled = false;
    g.fx.burst(this.mid.x, this.mid.y, this.mid.z, 0xff8030, 20, 3); g.fx.smoke(this.mid.x, this.mid.y, this.mid.z, 6);
    g.audio.sfx('rope', this.mid); g.audio.sfx('burn', this.mid);
    if (this.def.persist) g.state.flags[this.def.persist] = true;
    this.fall = 0;
    if (this.def.onBurn) this.def.onBurn(this);
  }
  tick(dt) { this.hitT -= dt; if (this.hitT <= 0) this.heat = Math.max(0, this.heat - dt * 0.5); if (this.fall !== undefined && this.fall < 1) this.fall += dt * 2; }
  render() {
    if (this.burnt) { if (this.fall !== undefined && this.fall < 1) { this.mesh.scale.y = 1 - this.fall; } else this.mesh.visible = false; return; }
    this.mat.color.setHex(this.heat > 0 ? (Math.sin(this.game.time * 30) > 0 ? 0xff7020 : 0xffb040) : 0xb09060);
  }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

// ------------------------------------------------------------------ Drawbridge (falls when its ropes burn)
export class Drawbridge {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    const yaw = def.yaw || 0, len = def.len, w = def.w || 2.2;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const b = new MeshBuilder(73);
    const n = Math.round(len / 0.5);
    for (let i = 0; i < n; i++) b.box(0, -0.1, (i + 0.5) * len / n, w, 0.16, len / n - 0.05, i % 2 ? PAL.wood : PAL.woodLight);
    for (const s of [-1, 1]) b.box(s * (w / 2 - 0.08), -0.25, len / 2, 0.14, 0.24, len, PAL.woodDark);
    this.mesh = toon(b);
    this.pivot = new THREE.Group(); this.pivot.position.copy(this.pos); this.pivot.rotation.y = yaw; this.pivot.add(this.mesh);
    area.group.add(this.pivot);
    const cx = def.x + Math.sin(yaw) * len / 2, cz = def.z + Math.cos(yaw) * len / 2;
    this.collider = game.world.addBox({ x: cx, z: cz, y0: def.y - 0.4, y1: def.y, hx: w / 2, hz: len / 2, yaw, dynamic: true, tag: 'bridge', surface: 'stepWood' });
    this.down = !!(def.persist && game.state.flags[def.persist]);
    this.k = this.down ? 1 : 0;
    this.collider.enabled = this.down;
  }
  drop() {
    if (this.down) return;
    this.down = true; this.dropping = true;
    if (this.def.persist) this.game.state.flags[this.def.persist] = true;
  }
  tick(dt) {
    if (this.dropping) {
      this.k = Math.min(1, this.k + dt * 1.6);
      if (this.k >= 1) {
        this.dropping = false; this.collider.enabled = true;
        const g = this.game, p = this.pos; g.audio.sfx('thud', p); g.audio.sfx('slam', p); g.camRig.shake(0.4); g.fx.dust(p.x, p.y, p.z, 12);
        g.audio.music.stinger('solved');
      }
    }
  }
  render() { const e = this.k * this.k; this.pivot.rotation.x = 0; this.mesh.rotation.x = -(1 - e) * Math.PI / 2; }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

// ------------------------------------------------------------------ Cage (rises when opened)
export class Cage {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const s = def.size || 1.9, h = 2.6;
    const b = new MeshBuilder(74);
    for (let i = 0; i < 6; i++) { const o = -s / 2 + (i + 0.5) * s / 6; for (const [x, z] of [[o, -s / 2], [o, s / 2], [-s / 2, o], [s / 2, o]]) b.boxB(x, 0, z, 0.08, h, 0.08, PAL.iron); }
    b.box(0, h, 0, s + 0.1, 0.12, s + 0.1, PAL.brassDark); b.box(0, 0.06, 0, s + 0.1, 0.12, s + 0.1, PAL.iron);
    this.mesh = toon(b); this.mesh.position.copy(this.pos); area.group.add(this.mesh);
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: def.y, y1: def.y + h, hx: s / 2, hz: s / 2, dynamic: true, tag: 'cage', camera: false });
    this.open = !!(def.persist && game.state.flags[def.persist]);
    this.k = this.open ? 1 : 0; this.collider.enabled = !this.open;
  }
  setOpen() {
    if (this.open) return;
    this.open = true; this.collider.enabled = false;
    if (this.def.persist) this.game.state.flags[this.def.persist] = true;
    this.game.audio.sfx('door', this.pos); this.game.audio.music.stinger('solved');
  }
  tick(dt) { if (this.open && this.k < 1) this.k = Math.min(1, this.k + dt * 0.8); }
  render() { this.mesh.position.y = this.pos.y + this.k * 3.2; this.mesh.visible = this.k < 0.999; }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

// ------------------------------------------------------------------ Lever (resets a room's puzzle)
export class Lever {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const yaw = def.yaw || 0;
    const b = area.ctx.b;
    b.boxB(def.x, def.y, def.z, 0.7, 0.5, 0.5, PAL.stoneDark, { yaw });
    const hb = new MeshBuilder(75); hb.boxB(0, 0, 0, 0.1, 0.9, 0.1, PAL.iron); hb.ico(0, 0.95, 0, 0.12, 0xb03a2a);
    this.handle = toon(hb); this.handle.position.set(def.x, def.y + 0.45, def.z); this.handle.rotation.set(0, yaw, 0.5); area.group.add(this.handle);
    game.world.addCyl({ x: def.x, z: def.z, r: 0.35, y0: def.y, y1: def.y + 0.6, tag: 'solid', camera: false });
    this.t = 1;
    area.addInteract({ pos: this.pos, radius: 1.6, anyAngle: true, label: def.label || 'Pull', action: () => { this.t = 0; game.audio.sfx('clank', this.pos); def.action && def.action(); } });
  }
  tick(dt) { if (this.t < 1) this.t = Math.min(1, this.t + dt * 1.5); }
  render() { this.handle.rotation.z = 0.5 - Math.sin(this.t * Math.PI) * 1.0; }
}

// ------------------------------------------------------------------ Item pedestal (dungeon treasure)
export class Pedestal {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pos = new THREE.Vector3(def.x, def.y, def.z);
    const b = area.ctx.b;
    b.cylT(def.x, def.y, def.z, 0.55, 0.75, 1.0, PAL.stone, 8); b.cyl(def.x, def.y + 1.0, def.z, 0.62, 0.12, PAL.brassDark, 8);
    game.world.addCyl({ x: def.x, z: def.z, r: 0.7, y0: def.y, y1: def.y + 1.12, tag: 'solid' });
    const ib = new MeshBuilder(76);
    if (def.item === 'focus') { ib.add(new THREE.TorusGeometry(0.28, 0.06, 4, 12).toNonIndexed(), 0, 0, 0, 1, 1, 1, PAL.brass); ib.add(new THREE.CircleGeometry(0.26, 12).toNonIndexed(), 0, 0, 0, 1, 1, 1, 0xbff0ff); ib.add(new THREE.CircleGeometry(0.26, 12).toNonIndexed(), 0, 0, 0, 1, 1, 1, 0xbff0ff, { yaw: Math.PI }); }
    else { ib.add(new THREE.TorusGeometry(0.28, 0.06, 4, 12).toNonIndexed(), 0, 0, 0, 1, 1, 1, PAL.brassDark); ib.add(new THREE.CircleGeometry(0.26, 12).toNonIndexed(), 0, 0, 0, 1, 1, 1, 0xa0ff80); ib.add(new THREE.CircleGeometry(0.26, 12).toNonIndexed(), 0, 0, 0, 1, 1, 1, 0xa0ff80, { yaw: Math.PI }); }
    this.item = new THREE.Mesh(ib.geometry(), M.glow); this.item.position.set(def.x, def.y + 1.7, def.z); area.group.add(this.item);
    this.halo = halo(def.item === 'focus' ? 0xfff0c0 : 0xb0ff90, 2.2, 0.7); this.halo.position.copy(this.item.position); area.group.add(this.halo);
    this.taken = !!game.state.items[def.item];
    this.shown = !def.hiddenUntil || def.hiddenUntil(game);
    this.sync();
    area.addInteract({ pos: this.pos, radius: 1.9, height: 2.5, anyAngle: true, label: 'Take', enabled: () => this.shown && !this.taken, action: () => this.take() });
  }
  sync() { const v = this.shown && !this.taken; this.item.visible = v; this.halo.visible = v; }
  async take() {
    const g = this.game; this.taken = true; this.sync();
    g.fx.burst(this.item.position.x, this.item.position.y, this.item.position.z, 0xfff0c0, 30, 4);
    await g.giveContents({ item: this.def.item }, this);
    if (this.def.after) await this.def.after(g);
    g.saveGame('auto');
  }
  tick() { if (!this.shown && this.def.hiddenUntil && this.def.hiddenUntil(this.game)) { this.shown = true; this.sync(); this.game.fx.burst(this.item.position.x, this.item.position.y, this.item.position.z, 0xfff0c0, 24, 3); } }
  render() { const t = this.game.time; this.item.rotation.y = t * 1.6; this.item.position.y = this.pos.y + 1.7 + Math.sin(t * 2) * 0.08; }
}

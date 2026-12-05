// The two lenses that fit Maud's lantern.
//  Focus Lens: hold to aim over the shoulder and throw a narrow beam (10 oil/s). The beam reflects
//    off mirrors (up to 4 bounces), passes through coloured panes (taking their colour), ignites
//    lightables, burns ropes and thorns, powers sun-sockets, stuns enemies, solidifies lightprints
//    and is gently drawn toward beam targets so touch aiming stays forgiving.
//  Bloom Lens: tap to send a green pulse (12 oil, 9 m) that wakes sunseed sprouts.
// Entities plug in through optional methods:
//   collider.owner.onBeam(dt, hit, color) / owner.mirror / owner.pane (colour hex)
//   e.beamSphere() -> {x,y,z,r,block}   (enemies, lightprints, boss vents)
//   e.beamMagnet() -> {x,y,z,cone}       (targets the beam bends toward)
//   e.ignite('beam') for lightables;  e.onBloom(x,z,r) for the Bloom pulse.
import * as THREE from 'three';
import { beamMaterial } from '../world/materials.js';
import { halo } from '../entities/props.js';

const MAX_SEG = 5, RANGE = 34, OIL_PER_S = 10;
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();
const WHITE = 0xfff2b0;

export class Lens {
  constructor(game) {
    this.game = game;
    this.active = false; this.kind = null;
    this.segs = []; this.hitPoint = null;
    this.bloomCd = 0; this.noOilT = 0;
    // visuals: an outer additive glow and an inner hot core per segment
    const geo = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true).translate(0, 0.5, 0);
    this.meshes = [];
    for (let i = 0; i < MAX_SEG; i++) {
      const outer = new THREE.Mesh(geo, beamMaterial()); outer.frustumCulled = false; outer.visible = false; outer.renderOrder = 6;
      const inner = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfffbe8, toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false }));
      inner.frustumCulled = false; inner.visible = false; inner.renderOrder = 7;
      game.scene.add(outer, inner);
      this.meshes.push({ outer, inner });
    }
    this.spark = halo(0xfff0b0, 1.3, 0.9); this.spark.visible = false; this.spark.renderOrder = 8; game.scene.add(this.spark);
  }

  get st() { return this.game.state; }
  owned() { const it = this.st.items; return ['focus', 'bloom'].filter((k) => it[k]); }
  equipped() { const o = this.owned(); return o.includes(this.st.equipped) ? this.st.equipped : (o[0] || null); }

  swap() {
    const o = this.owned(); if (o.length < 2) return;
    this.st.equipped = this.equipped() === 'focus' ? 'bloom' : 'focus';
    this.game.audio.sfx('ui');
    this.game.hud.toast(this.st.equipped === 'focus' ? 'Focus Lens fitted' : 'Bloom Lens fitted');
    if (this.active) this.stop();
  }

  canUse() {
    const g = this.game, p = g.player;
    return g.canControl() && !g.titleMode && (p.state === 'move' || p.state === 'aim') && p.grounded && !p.carry && !p.inWater;
  }

  tick(dt) {
    const g = this.game, input = g.input;
    this.bloomCd -= dt; this.noOilT -= dt;
    if (g.titleMode || !g.area) { if (this.active) this.stop(); return; }
    if (input.pressed('swap') && g.canControl()) this.swap();
    const kind = this.equipped();
    if (kind === 'bloom') {
      if (this.active) this.stop();
      if (input.pressed('lens') && this.canUse()) this.bloom();
      return;
    }
    if (kind !== 'focus') { if (this.active) this.stop(); return; }
    const want = input.held('lens') && this.canUse();
    if (want && !this.active) {
      if (this.st.oil < 1) { if (this.noOilT <= 0) { g.audio.sfx('fizzle', g.player.pos); g.emit('noOil'); this.noOilT = 1; } }
      else this.start();
    } else if (!want && this.active) this.stop();
    if (this.active && this.game.player.state !== 'aim') this.stop();
    if (!this.active) return;
    this.st.oil = Math.max(0, this.st.oil - OIL_PER_S * dt);
    if (this.st.oil <= 0) { g.audio.sfx('fizzle', g.player.pos); g.emit('noOil'); this.stop(); return; }
    this.trace(dt);
  }

  start() {
    const g = this.game, p = g.player, r = g.camRig;
    this.active = true; this.kind = 'focus';
    p.setState('aim');
    r.aimYaw = r.yaw; r.aimPitch = 0.04;
    if (p.locked && !p.locked.dead) { // aim straight at a locked target
      const L = p.locked; r.aimYaw = Math.atan2(p.pos.x - L.pos.x, p.pos.z - L.pos.z);
    }
    r.mode = 'aim';
    g.audio.sfx('brighten', p.pos);
    g.emit('lensStart');
  }

  stop() {
    const g = this.game, p = g.player, r = g.camRig;
    this.active = false; this.kind = null;
    if (p.state === 'aim') p.setState('move');
    if (r.mode === 'aim') { r.mode = r.fixed ? 'fixed' : 'follow'; r.yaw = r.aimYaw; r.pitch = Math.max(0.3, r.basePitch - 0.1); }
    for (const m of this.meshes) { m.outer.visible = m.inner.visible = false; }
    this.spark.visible = false; this.segs.length = 0; this.hitPoint = null;
    g.audio.setBeam(0);
  }

  // Where the beam leaves the lantern.
  origin(out) {
    const p = this.game.player;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    return out.set(p.pos.x + fx * 0.45 + fz * 0.18, p.pos.y + 1.35, p.pos.z + fz * 0.45 - fx * 0.18);
  }

  // The point under the crosshair: cast from the camera, starting level with the player.
  aimPoint(out) {
    const g = this.game, r = g.camRig, p = g.player;
    const cp = r.pos, look = r.lookAt;
    _d.set(look.x - cp.x, look.y - cp.y, look.z - cp.z).normalize();
    const t0 = Math.max(0, (p.pos.x - cp.x) * _d.x + (p.pos.y + 1.3 - cp.y) * _d.y + (p.pos.z - cp.z) * _d.z);
    const hit = g.world.raycast(cp.x + _d.x * t0, cp.y + _d.y * t0, cp.z + _d.z * t0, _d.x, _d.y, _d.z, RANGE, 'beam');
    const t = hit ? hit.t : RANGE;
    return out.set(cp.x + _d.x * (t0 + t), cp.y + _d.y * (t0 + t), cp.z + _d.z * (t0 + t));
  }

  // Bend a direction toward the best magnet inside its cone (with clear line of sight).
  magnet(o, d, first, skip) {
    const g = this.game; let best = null, bestDot = -1;
    for (const e of g.area.entities) {
      if (!e.beamMagnet || e === skip || e.dead) continue;
      const m = e.beamMagnet(first); if (!m) continue;
      const vx = m.x - o.x, vy = m.y - o.y, vz = m.z - o.z, l = Math.hypot(vx, vy, vz);
      if (l < 0.6 || l > RANGE) continue;
      const dot = (vx * d.x + vy * d.y + vz * d.z) / l;
      const cone = Math.cos((m.cone || 0.32) * (first ? 0.35 : 1));
      if (dot < cone || dot <= bestDot) continue;
      // line of sight: nothing but the target's own collider in the way
      const hit = g.world.raycast(o.x, o.y, o.z, vx / l, vy / l, vz / l, l - 0.25, 'beam');
      if (hit && !(hit.c && hit.c.owner === e)) continue;
      best = m; bestDot = dot;
    }
    if (best) d.set(best.x - o.x, best.y - o.y, best.z - o.z).normalize();
    return best;
  }

  trace(dt) {
    const g = this.game, world = g.world, area = g.area;
    const o = this.origin(_o.clone()), aim = this.aimPoint(_t);
    const d = new THREE.Vector3().subVectors(aim, o);
    if (d.lengthSq() < 0.01) d.set(Math.sin(g.player.yaw), 0, Math.cos(g.player.yaw)); d.normalize();
    let color = WHITE, ignore = null, lastOwner = null, bounces = 0;
    this.segs.length = 0; this.hitPoint = null;
    const touched = new Set();
    for (let i = 0; i < MAX_SEG; i++) {
      this.magnet(o, d, i === 0, lastOwner);
      const hit = world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, RANGE, 'beam', ignore);
      let tEnd = hit ? hit.t : RANGE;
      // entity spheres along the segment (enemies block; lightables/lightprints do not)
      let blocker = null;
      for (const e of area.entities) {
        if (e.dead || e === g.player) continue;
        const s = e.beamSphere ? e.beamSphere() : (e.isEnemy && e.active !== false ? { x: e.pos.x, y: e.pos.y + e.height * 0.5, z: e.pos.z, r: e.radius + 0.25, block: true } : null);
        const lp = !s && e.lightable && e.ignite ? (e.lightPoint ? e.lightPoint() : e.pos) : null;
        const sph = s || (lp ? { x: lp.x, y: lp.y, z: lp.z, r: (e.lightRadius || 0.6) + 0.2, block: false } : null);
        if (!sph) continue;
        const ox = sph.x - o.x, oy = sph.y - o.y, oz = sph.z - o.z;
        const tc = ox * d.x + oy * d.y + oz * d.z; if (tc < 0 || tc > tEnd) continue;
        const dd = ox * ox + oy * oy + oz * oz - tc * tc; if (dd > sph.r * sph.r) continue;
        const tHit = tc - Math.sqrt(sph.r * sph.r - dd);
        if (sph.block) { if (tHit < tEnd) { tEnd = Math.max(0, tHit); blocker = e; } }
        else touched.add(e);
      }
      const ex = o.x + d.x * tEnd, ey = o.y + d.y * tEnd, ez = o.z + d.z * tEnd;
      this.segs.push([o.x, o.y, o.z, ex, ey, ez, color]);
      if (blocker) { if (blocker.onBeam) blocker.onBeam(dt, { x: ex, y: ey, z: ez, dx: d.x, dy: d.y, dz: d.z, seg: i, bounces }, color); this.hitPoint = [ex, ey, ez]; break; }
      if (!hit) break;
      const own = hit.c && hit.c.owner;
      if (own && own.mirror && own.mirrorActive !== false) {
        hit.seg = i; hit.bounces = bounces; if (own.onBeam) own.onBeam(dt, hit, color);
        bounces++;
        const dn = d.x * hit.nx + d.y * hit.ny + d.z * hit.nz;
        d.set(d.x - 2 * dn * hit.nx, d.y - 2 * dn * hit.ny, d.z - 2 * dn * hit.nz).normalize();
        o.set(ex + hit.nx * 0.02, ey + hit.ny * 0.02, ez + hit.nz * 0.02);
        ignore = hit.c; lastOwner = own;
        g.fx.sparks && Math.random() < 0.2 && g.fx.sparks(ex, ey, ez, 2, 0xfff0c0, 2);
        continue;
      }
      if (own && own.pane) {
        color = own.pane; if (own.onBeam) own.onBeam(dt, hit, color);
        o.set(ex + d.x * 0.05, ey + d.y * 0.05, ez + d.z * 0.05); ignore = hit.c; lastOwner = own;
        continue;
      }
      hit.seg = i; hit.bounces = bounces; hit.dx = d.x; hit.dy = d.y; hit.dz = d.z;
      if (own && own.onBeam) own.onBeam(dt, hit, color);
      this.hitPoint = [ex, ey, ez];
      break;
    }
    for (const e of touched) {
      if (e.onBeam) e.onBeam(dt, null, color);
      if (e.lightable && e.ignite) e.ignite('beam');
    }
    g.emit('beam', this.segs);
  }

  bloom() {
    const g = this.game, p = g.player, st = this.st;
    if (this.bloomCd > 0) return;
    if (st.oil < 12) { g.audio.sfx('fizzle', p.pos); g.emit('noOil'); return; }
    st.oil -= 12; this.bloomCd = 0.6;
    const R = 9;
    g.audio.sfx('bloom', p.pos);
    g.fx.ring(p.pos.x, p.pos.y + 0.2, p.pos.z, R, 0x9aff80);
    g.fx.burst(p.pos.x, p.pos.y + 1.3, p.pos.z, 0xb0ff90, 18, 4);
    p.bloomT = 0.35;
    for (const e of g.area.entities) if (e.onBloom && !e.dead) e.onBloom(p.pos.x, p.pos.z, R);
    g.emit('bloom', { x: p.pos.x, z: p.pos.z, r: R });
  }

  render(dt) {
    const g = this.game;
    if (!this.active) return;
    const n = this.segs.length;
    const t = g.time;
    for (let i = 0; i < MAX_SEG; i++) {
      const m = this.meshes[i];
      if (i >= n) { m.outer.visible = m.inner.visible = false; continue; }
      const [ax, ay, az, bx, by, bz, color] = this.segs[i];
      _d.set(bx - ax, by - ay, bz - az); const len = _d.length(); if (len < 0.01) { m.outer.visible = m.inner.visible = false; continue; }
      _d.divideScalar(len); _q.setFromUnitVectors(_up, _d);
      const w = 0.11 + Math.sin(t * 40 + i) * 0.012;
      for (const [mesh, r] of [[m.outer, w], [m.inner, 0.03]]) { mesh.position.set(ax, ay, az); mesh.quaternion.copy(_q); mesh.scale.set(r, len, r); mesh.visible = true; }
      m.outer.material.uniforms.color.value.setHex(color);
      m.inner.material.color.setHex(color === WHITE ? 0xfffbe8 : color).lerp(new THREE.Color(0xffffff), 0.45);
    }
    if (this.hitPoint) { this.spark.visible = true; this.spark.position.set(...this.hitPoint); const s = 1.0 + Math.sin(t * 30) * 0.25; this.spark.scale.set(s, s, s); if (Math.random() < 0.3) g.fx.embers(this.hitPoint[0], this.hitPoint[1], this.hitPoint[2], 1); }
    else this.spark.visible = false;
    g.audio.setBeam(1);
  }
}

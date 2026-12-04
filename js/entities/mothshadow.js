// The Dusk Moth's silhouette for story scenes: a huge moth gliding across the sky.
import * as THREE from 'three';
import { MeshBuilder } from '../world/kit.js';
import { M } from '../world/materials.js';
import { halo } from './props.js';

export function buildMothBody(scale = 1, wingColor = 0x2a1a3a, eyeColor = 0xd0b0ff) {
  const g = new THREE.Group();
  const bb = new MeshBuilder(90);
  bb.add(new THREE.SphereGeometry(0.5, 6, 4).toNonIndexed(), 0, 0, 0, 0.7, 0.7, 1.9, 0x3a2a40);
  bb.add(new THREE.SphereGeometry(0.4, 6, 4).toNonIndexed(), 0, 0.05, 0.95, 1, 0.9, 0.9, 0x4a3a50);
  bb.add(new THREE.SphereGeometry(0.45, 6, 4).toNonIndexed(), 0, 0.05, 0.6, 1.25, 1, 0.7, 0xb8a8c8); // fluffy collar
  for (const sd of [-1, 1]) bb.box(sd * 0.18, 0.45, 1.25, 0.04, 0.04, 0.9, 0x6a5a70, { pitch: -0.9, yaw: sd * 0.3 });
  const body = bb.mesh(M.toon, { cast: true }); body.matrixAutoUpdate = true;
  g.add(body);
  const eyes = new MeshBuilder(91);
  for (const sd of [-1, 1]) eyes.ico(sd * 0.2, 0.12, 1.25, 0.12, eyeColor, { detail: 0 });
  const em = eyes.mesh(M.glow); em.matrixAutoUpdate = true; g.add(em);
  const wings = [];
  for (const sd of [-1, 1]) {
    const wb = new MeshBuilder(92 + sd);
    const shape = [[0, 0.4], [1.6, 1.3], [3.2, 0.9], [3.6, -0.2], [2.4, -1.0], [1.2, -1.6], [0.2, -0.6]];
    // flat wing as a fan of triangles (both faces)
    const pos = [];
    for (let i = 0; i < shape.length - 1; i++) { const a = [shape[i][0] * sd, 0, shape[i][1]], b = [shape[i + 1][0] * sd, 0, shape[i + 1][1]]; pos.push(0, 0, 0, ...a, ...b, 0, 0, 0, ...b, ...a); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wb.add(geo, 0, 0, 0, 1, 1, 1, wingColor);
    // eye-spots on the wings
    wb.add(new THREE.CircleGeometry(0.35, 8).rotateX(-Math.PI / 2).toNonIndexed(), sd * 2.0, 0.02, 0.3, 1, 1, 1, 0x8a6ab0);
    const wm = wb.mesh(M.toon, { cast: true }); wm.matrixAutoUpdate = true;
    const pivot = new THREE.Group(); pivot.position.set(sd * 0.2, 0.1, 0.3); pivot.add(wm); g.add(pivot);
    wings.push(pivot);
  }
  g.userData.wings = wings;
  g.scale.setScalar(scale);
  return g;
}

export class MothShadow {
  constructor(game, area, { from, to, dur = 6, scale = 5, y = 0 }) {
    this.game = game; this.area = area;
    this.from = new THREE.Vector3(...from); this.to = new THREE.Vector3(...to); this.dur = dur; this.t = 0;
    this.obj = buildMothBody(scale, 0x140c1c, 0xe0c0ff);
    const glow = halo(0x9070d0, 6, 0.35); this.obj.add(glow);
    area.group.add(this.obj);
    this.obj.position.copy(this.from);
    this.obj.lookAt(this.to); // models face +z, lookAt points -z... flip below
  }
  tick(dt) { this.t += dt; if (this.t > this.dur) this.remove = true; }
  render(alpha, dt) {
    const k = Math.min(1, this.t / this.dur);
    this.obj.position.lerpVectors(this.from, this.to, k);
    this.obj.position.y += Math.sin(this.t * 2) * 1.5;
    const d = this.to.clone().sub(this.from);
    this.obj.rotation.set(0, Math.atan2(d.x, d.z), Math.sin(this.t * 1.3) * 0.2);
    const flap = Math.sin(this.t * 5) * 0.5;
    this.obj.userData.wings[0].rotation.z = -flap; this.obj.userData.wings[1].rotation.z = flap;
  }
  dispose() { this.area.group.remove(this.obj); }
}

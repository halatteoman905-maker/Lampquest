// Pooled particle systems (one additive, one alpha-blended) — two draw calls total.
import * as THREE from 'three';
import { textures } from './materials.js';

class ParticlePool {
  constructor(max, additive) {
    this.max = max;
    this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.age = new Float32Array(max);
    this.size0 = new Float32Array(max); this.size1 = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    this.col = new Float32Array(max * 3); this.a0 = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr); g.setAttribute('acolor', this.colAttr); g.setAttribute('asize', this.sizeAttr);
    g.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: textures.soft }, scale: { value: 400 } },
      vertexShader: `attribute vec4 acolor; attribute float asize; uniform float scale; varying vec4 vC;
        void main(){ vC = acolor; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = asize * scale / max(0.1, -mv.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); float a = t.a * vC.a; if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb, a); }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 10 : 9;
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, color, a0 = 1, grav = 0, drag = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life[i] = life; this.age[i] = 0; this.size0[i] = s0; this.size1[i] = s1; this.grav[i] = grav; this.drag[i] = drag; this.a0[i] = a0;
    const c = typeof color === 'number' ? _c.setHex(color) : color;
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { this._kill(i); continue; }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.v[i * 3] *= d; this.v[i * 3 + 1] = this.v[i * 3 + 1] * d - this.grav[i] * dt; this.v[i * 3 + 2] *= d;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      i++;
    }
    const pa = this.posAttr.array, ca = this.colAttr.array, sa = this.sizeAttr.array;
    for (let k = 0; k < this.n; k++) {
      const t = this.age[k] / this.life[k];
      pa[k * 3] = this.p[k * 3]; pa[k * 3 + 1] = this.p[k * 3 + 1]; pa[k * 3 + 2] = this.p[k * 3 + 2];
      ca[k * 4] = this.col[k * 3]; ca[k * 4 + 1] = this.col[k * 3 + 1]; ca[k * 4 + 2] = this.col[k * 3 + 2];
      ca[k * 4 + 3] = this.a0[k] * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
      sa[k] = this.size0[k] + (this.size1[k] - this.size0[k]) * t;
    }
    this.posAttr.needsUpdate = true; this.colAttr.needsUpdate = true; this.sizeAttr.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.n);
  }
  _kill(i) {
    const j = --this.n;
    if (i === j) return;
    for (let k = 0; k < 3; k++) { this.p[i * 3 + k] = this.p[j * 3 + k]; this.v[i * 3 + k] = this.v[j * 3 + k]; this.col[i * 3 + k] = this.col[j * 3 + k]; }
    this.life[i] = this.life[j]; this.age[i] = this.age[j]; this.size0[i] = this.size0[j]; this.size1[i] = this.size1[j];
    this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.a0[i] = this.a0[j];
  }
  clear() { this.n = 0; this.points.geometry.setDrawRange(0, 0); }
}
const _c = new THREE.Color();
const R = () => Math.random() - 0.5;

export class FX {
  constructor(scene) {
    this.add = new ParticlePool(900, true);
    this.alpha = new ParticlePool(500, false);
    scene.add(this.add.points); scene.add(this.alpha.points);
    this.scale = 1;
  }
  setViewportHeight(h) { const s = h * 0.9; this.add.points.material.uniforms.scale.value = s; this.alpha.points.material.uniforms.scale.value = s; }
  update(dt) { this.add.update(dt); this.alpha.update(dt); }
  clear() { this.add.clear(); this.alpha.clear(); }

  dust(x, y, z, n = 4, color = 0xc8b89a) { for (let i = 0; i < n; i++) this.alpha.spawn(x + R() * 0.5, y + 0.1, z + R() * 0.5, R() * 1.5, Math.random() * 0.8, R() * 1.5, 0.5 + Math.random() * 0.3, 0.25, 0.6, color, 0.5, -0.5, 2); }
  sparks(x, y, z, n = 10, color = 0xffd070, speed = 5) { for (let i = 0; i < n; i++) this.add.spawn(x, y, z, R() * speed, Math.random() * speed * 0.8, R() * speed, 0.25 + Math.random() * 0.3, 0.18, 0.02, color, 1, 9, 1.5); }
  hit(x, y, z, color = 0xffe0a0) { this.sparks(x, y, z, 12, color, 6); this.add.spawn(x, y, z, 0, 0, 0, 0.14, 0.4, 1.6, color, 0.9); }
  embers(x, y, z, n = 1, color = 0xffa040) { for (let i = 0; i < n; i++) this.add.spawn(x + R() * 0.3, y, z + R() * 0.3, R() * 0.4, 0.8 + Math.random() * 0.8, R() * 0.4, 0.8 + Math.random() * 0.6, 0.15, 0.02, color, 0.9, -0.2, 0.5); }
  flare(x, y, z, r = 3.5) {
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; this.add.spawn(x, y, z, Math.cos(a) * r * 2.6, R() * 1.5, Math.sin(a) * r * 2.6, 0.35, 0.35, 0.05, 0xffd080, 1, 0, 3); }
    this.add.spawn(x, y, z, 0, 0, 0, 0.25, 1.0, r * 2.2, 0xffc060, 0.8);
  }
  smoke(x, y, z, n = 3, color = 0x2a2238) { for (let i = 0; i < n; i++) this.alpha.spawn(x + R() * 0.6, y + Math.random() * 0.5, z + R() * 0.6, R() * 0.6, 0.6 + Math.random() * 0.6, R() * 0.6, 0.9 + Math.random() * 0.5, 0.4, 1.1, color, 0.7, -0.3, 1); }
  splash(x, y, z, n = 6) { for (let i = 0; i < n; i++) this.alpha.spawn(x + R() * 0.4, y, z + R() * 0.4, R() * 2, 2 + Math.random() * 2, R() * 2, 0.5, 0.2, 0.08, 0xd0f0ff, 0.8, 12, 0.5); }
  burst(x, y, z, color, n = 16, speed = 4, size = 0.25) { for (let i = 0; i < n; i++) this.add.spawn(x, y, z, R() * speed, R() * speed, R() * speed, 0.4 + Math.random() * 0.3, size, 0.02, color, 1, 0, 2); }
  shadowPuff(x, y, z, n = 14) { for (let i = 0; i < n; i++) this.alpha.spawn(x + R() * 0.4, y + Math.random() * 0.6, z + R() * 0.4, R() * 3, Math.random() * 2, R() * 3, 0.6 + Math.random() * 0.4, 0.4, 0.9, 0x1a1428, 0.85, -0.5, 2.5); }
  sparkle(x, y, z, color = 0xfff0b0) { this.add.spawn(x + R() * 0.6, y + R() * 0.6, z + R() * 0.6, 0, 0.3, 0, 0.6, 0.18, 0.0, color, 1); }
  ring(x, y, z, r, color = 0xffd080, n = 24) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; this.add.spawn(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * 1.5, 0.5, Math.sin(a) * 1.5, 0.5, 0.25, 0.05, color, 1); } }
}

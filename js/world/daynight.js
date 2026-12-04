// 16-minute day/night cycle for outdoor areas; fixed moods for interiors.
import * as THREE from 'three';
import { shared } from './materials.js';
import { clamp, smoothstep } from '../core/math.js';

export const DAY_LENGTH = 960; // seconds

// keyframes: t, sun colour, sun intensity, hemi sky, hemi ground, hemi intensity, fog, sky top, sky mid, sky bottom, rim
const K = [
  [0.00, 0x6080c0, 0.35, 0x2a3060, 0x141020, 0.55, 0x161a34, 0x060818, 0x1a1e40, 0x241e3a, 0x8a90ff],
  [0.21, 0x6080c0, 0.35, 0x2a3060, 0x141020, 0.55, 0x1a1e3c, 0x0a0c22, 0x262a50, 0x302640, 0x8a90ff],
  [0.26, 0xff9a60, 0.9, 0x8a80a8, 0x3a2a2a, 0.75, 0x9a7a8a, 0x3a4a80, 0xe0a090, 0xf0c090, 0xffb080],
  [0.33, 0xfff0d0, 1.5, 0xbfd8ff, 0x5a4a3a, 1.0, 0xa8c0d8, 0x3a6ea8, 0xa8c8e0, 0xe8d8b0, 0xffe0b0],
  [0.50, 0xfff4e0, 1.7, 0xc8e0ff, 0x5a4a3a, 1.1, 0xb0c8e0, 0x3a72b0, 0xb0d0ea, 0xece0c0, 0xfff0d0],
  [0.68, 0xffe0b0, 1.45, 0xc0d0f0, 0x5a4a3a, 1.0, 0xc0c0d0, 0x4a70a8, 0xc8c8d8, 0xf0d8a8, 0xffd0a0],
  [0.745, 0xff8040, 0.95, 0x9a80a0, 0x4a3030, 0.8, 0xb08070, 0x3a3a78, 0xf09070, 0xffb070, 0xffa070],
  [0.79, 0xa060a0, 0.45, 0x504070, 0x201828, 0.6, 0x3a2a4a, 0x141838, 0x5a3a6a, 0x6a3a50, 0xc090ff],
  [0.85, 0x6080c0, 0.35, 0x2a3060, 0x141020, 0.55, 0x161a34, 0x060818, 0x1a1e40, 0x241e3a, 0x8a90ff],
  [1.00, 0x6080c0, 0.35, 0x2a3060, 0x141020, 0.55, 0x161a34, 0x060818, 0x1a1e40, 0x241e3a, 0x8a90ff],
];
const ca = new THREE.Color(), cb = new THREE.Color();
function lerpC(out, a, b, t) { ca.setHex(a); cb.setHex(b); return out.copy(ca).lerp(cb, t); }

// Interior moods
export const MOODS = {
  glassworks: { sun: 0xffc080, sunI: 0.5, sky: 0x6a5040, ground: 0x2a1a14, hemiI: 0.75, fog: 0x1e1410, near: 12, far: 52, rim: 0xffb070, bg: 0x140e0c },
  conservatory: { sun: 0xd0f0c0, sunI: 0.9, sky: 0x9ac0a0, ground: 0x2a3a20, hemiI: 0.85, fog: 0x1e2a1c, near: 14, far: 60, rim: 0xd0ffb0, bg: 0x101a10 },
  spire: { sun: 0x9080c0, sunI: 0.35, sky: 0x403060, ground: 0x140c20, hemiI: 0.6, fog: 0x0e0a18, near: 10, far: 48, rim: 0xb090ff, bg: 0x08060e },
  grotto: { sun: 0x80c0d0, sunI: 0.4, sky: 0x305060, ground: 0x101820, hemiI: 0.6, fog: 0x0a1418, near: 10, far: 46, rim: 0x90e0ff, bg: 0x060c10 },
  eclipse: { sun: 0x302040, sunI: 0.05, sky: 0x100818, ground: 0x050308, hemiI: 0.15, fog: 0x040208, near: 6, far: 34, rim: 0x6040a0, bg: 0x020104 },
};

export class DayNight {
  constructor(game) {
    this.game = game;
    this.fogColor = new THREE.Color();
    this.extraFog = 0; // hush thickening
    this.mood = null;
    this.moodBlend = 0;
    this.sunDir = new THREE.Vector3(0.4, 1, 0.3);
  }
  get t() { return this.game.state.time; }
  isNight(t = this.t) { return t < 0.24 || t > 0.785; }
  isOutdoor() { return this.game.area && this.game.area.outdoor; }
  darkness(t = this.t) {
    if (!this.isOutdoor()) return this.mood ? 1 - Math.min(1, this.mood.sunI) * 0.6 : 0.6;
    if (t > 0.5) return smoothstep(0.73, 0.8, t);
    return 1 - smoothstep(0.22, 0.29, t);
  }
  phaseName(t = this.t) { return t < 0.22 ? 'Night' : t < 0.3 ? 'Dawn' : t < 0.72 ? 'Day' : t < 0.8 ? 'Dusk' : 'Night'; }

  tick(dt) {
    if (this.isOutdoor() && !this.game.cutscene && !this.frozen) {
      this.game.state.time = (this.game.state.time + dt / DAY_LENGTH) % 1;
    }
  }

  // Advance to the next dusk or dawn.
  waitFor(which) {
    const st = this.game.state;
    st.time = which === 'dusk' ? 0.755 : 0.27;
  }

  apply(dt) {
    const g = this.game, r = g.renderer, sky = g.sky.material.uniforms;
    const fog = g.scene.fog;
    const area = g.area;
    if (area && area.mood && !area.outdoor) {
      const m = MOODS[area.mood] || MOODS.glassworks;
      this.mood = m;
      r.sun.color.setHex(m.sun); r.sun.intensity = m.sunI * (g.eclipse ? 0.1 : 1);
      r.hemi.color.setHex(m.sky); r.hemi.groundColor.setHex(m.ground); r.hemi.intensity = m.hemiI * (g.eclipse ? 0.25 : 1);
      this.fogColor.setHex(g.eclipse ? MOODS.eclipse.fog : m.fog);
      fog.near = (area.fogNear || m.near) * (1 - this.extraFog * 0.5); fog.far = (area.fogFar || m.far) * (1 - this.extraFog * 0.4);
      shared.rimColor.value.setHex(m.rim);
      sky.top.value.setHex(m.bg); sky.mid.value.setHex(m.bg); sky.bottom.value.setHex(m.bg); sky.starAmt.value = 0; sky.sunColor.value.setHex(0);
      this.sunDir.set(0.35, 1, 0.25).normalize();
    } else {
      this.mood = null;
      const t = area && area.fixedTime !== undefined ? area.fixedTime : this.t;
      let i = 0; while (i < K.length - 2 && K[i + 1][0] <= t) i++;
      const a = K[i], b = K[i + 1];
      const k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
      lerpC(r.sun.color, a[1], b[1], k); r.sun.intensity = a[2] + (b[2] - a[2]) * k;
      lerpC(r.hemi.color, a[3], b[3], k); lerpC(r.hemi.groundColor, a[4], b[4], k); r.hemi.intensity = a[5] + (b[5] - a[5]) * k;
      lerpC(this.fogColor, a[6], b[6], k);
      lerpC(sky.top.value, a[7], b[7], k); lerpC(sky.mid.value, a[8], b[8], k); lerpC(sky.bottom.value, a[9], b[9], k);
      lerpC(shared.rimColor.value, a[10], b[10], k);
      const night = this.darkness(t);
      sky.starAmt.value = night;
      // sun path: rises at 0.25, sets at 0.75
      const ang = (t - 0.25) * Math.PI * 2;
      const sx = Math.cos(ang), sy = Math.sin(ang);
      sky.sunDir.value.set(sx * 0.8, sy, 0.45).normalize();
      sky.moonDir.value.set(-sx * 0.8, -sy, -0.3).normalize();
      sky.sunColor.value.copy(r.sun.color).multiplyScalar(1 - night);
      // light comes from sun by day, moon by night
      if (sy > 0.05) this.sunDir.copy(sky.sunDir.value); else this.sunDir.copy(sky.moonDir.value);
      if (this.sunDir.y < 0.25) { this.sunDir.y = 0.25; this.sunDir.normalize(); }
      const near = (area && area.fogNear) || 40, far = (area && area.fogFar) || 170;
      fog.near = near * (1 - night * 0.6) * (1 - this.extraFog * 0.7);
      fog.far = far * (1 - night * 0.45) * (1 - this.extraFog * 0.55);
      if (g.eclipse) { r.sun.intensity *= 0.1; r.hemi.intensity *= 0.25; }
    }
    // Hush tints fog toward violet
    if (this.extraFog > 0) this.fogColor.lerp(cb.setHex(0x1e1636), this.extraFog * 0.7);
    fog.color.copy(this.fogColor);
    shared.fogColor.value.copy(this.fogColor);
    r.sunDir = this.sunDir;
    g.renderer.renderer.setClearColor(this.fogColor);
  }
}

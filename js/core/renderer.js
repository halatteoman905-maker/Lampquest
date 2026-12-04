// Renderer, lights, quality presets, dynamic resolution and optional bloom.
import * as THREE from 'three';
import { shared } from '../world/materials.js';

export const PRESETS = {
  low: { scale: 0.75, shadows: false, shadowSize: 0, pool: 2, bloom: false, grass: 900, antialias: false, maxDpr: 1.5 },
  medium: { scale: 1.0, shadows: true, shadowSize: 1024, pool: 4, bloom: false, grass: 2200, antialias: true, maxDpr: 2 },
  high: { scale: 1.0, shadows: true, shadowSize: 2048, pool: 6, bloom: true, grass: 3600, antialias: true, maxDpr: 2 },
};

export class Renderer {
  constructor(canvas, presetName = 'medium') {
    this.canvas = canvas;
    this.presetName = presetName;
    this.preset = PRESETS[presetName] || PRESETS.medium;
    this.dynScale = 1;
    this._slow = 0; this._fast = 0; this._cooldown = 0;
    this.dynamicRes = true;
    this.createRenderer();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 260);
    this.scene.add(this.camera);
    this.scene.fog = new THREE.Fog(0x9ab0c8, 30, 140);
    // Lights: constant count so shader programs never recompile between areas.
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a4a3a, 1.1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 1.6);
    this.sun.position.set(20, 40, 10);
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.lantern = new THREE.PointLight(0xffb060, 0, 10, 1.6);
    this.scene.add(this.lantern);
    this.pool = [];
    this.buildPool();
    this.applyShadows();
    this.composer = null;
    this.resize();
  }

  createRenderer() {
    const p = this.preset;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: p.antialias, powerPreference: 'high-performance', alpha: false, stencil: false, preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.info.autoReset = false;
  }

  buildPool() {
    for (const l of this.pool) this.scene.remove(l);
    this.pool = [];
    for (let i = 0; i < this.preset.pool; i++) {
      const l = new THREE.PointLight(0xffa040, 0, 9, 1.7);
      l.userData.claim = null;
      this.scene.add(l);
      this.pool.push(l);
    }
  }

  applyShadows() {
    const p = this.preset;
    const r = this.renderer;
    r.shadowMap.enabled = p.shadows;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = p.shadows;
    if (p.shadows) {
      const s = this.sun.shadow;
      s.mapSize.set(p.shadowSize, p.shadowSize);
      const cam = s.camera;
      cam.left = -16; cam.right = 16; cam.top = 16; cam.bottom = -16; cam.near = 1; cam.far = 90;
      s.bias = -0.0008; s.normalBias = 0.02;
      if (s.map) { s.map.dispose(); s.map = null; }
    }
  }

  setPreset(name) {
    if (!PRESETS[name] || name === this.presetName) return false;
    const old = this.preset;
    this.presetName = name;
    this.preset = PRESETS[name];
    if (old.antialias !== this.preset.antialias) return true; // caller must reload (context attrs are fixed)
    this.buildPool();
    this.applyShadows();
    this.dynScale = 1;
    this.setupBloom();
    this.resize();
    // force material refresh
    this.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.needsUpdate = true; } });
    return false;
  }

  async setupBloom() {
    if (!this.preset.bloom) { this.composer = null; return; }
    if (this.composer) return;
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
    if (!this.preset.bloom) return;
    const c = new EffectComposer(this.renderer);
    c.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.82);
    c.addPass(this.bloomPass);
    c.addPass(new OutputPass());
    this.composer = c;
    this.resize();
  }

  viewport() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    return { w, h };
  }

  resize() {
    const { w, h } = this.viewport();
    this.width = w; this.height = h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.preset.maxDpr, 2);
    this.pixelRatio = dpr * this.preset.scale * this.dynScale;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.setPixelRatio(this.pixelRatio); this.composer.setSize(w, h); }
  }

  // Lower the render scale when frames are slow, raise it again when stable.
  updateDynamic(frameMs, dt) {
    if (!this.dynamicRes) return;
    this._cooldown -= dt;
    if (frameMs > 18) { this._slow += dt; this._fast = 0; } else if (frameMs < 14.5) { this._fast += dt; this._slow = 0; } else { this._slow = Math.max(0, this._slow - dt); this._fast = Math.max(0, this._fast - dt); }
    if (this._cooldown > 0) return;
    if (this._slow > 0.6 && this.dynScale > 0.6) { this.dynScale = Math.max(0.6, this.dynScale - 0.1); this._slow = 0; this._cooldown = 1.0; this.resize(); }
    else if (this._fast > 3 && this.dynScale < 1) { this.dynScale = Math.min(1, this.dynScale + 0.05); this._fast = 0; this._cooldown = 1.5; this.resize(); }
  }

  // Assign pooled point lights to the nearest active emitters.
  assignLights(emitters, px, pz) {
    const pool = this.pool;
    const n = pool.length;
    // sort a small array by distance (emitters rarely exceed ~20)
    const list = [];
    for (const e of emitters) { if (!e.on || e.intensity <= 0) continue; const dx = e.x - px, dz = e.z - pz; list.push([dx * dx + dz * dz, e]); }
    list.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < n; i++) {
      const l = pool[i];
      const it = list[i];
      if (it) {
        const e = it[1];
        l.position.set(e.x, e.y, e.z);
        l.color.setHex(e.color);
        l.intensity = e.intensity * (e.flicker ? (0.9 + 0.1 * Math.sin(shared.time.value * 13 + e.x)) : 1);
        l.distance = e.range || 8;
      } else l.intensity = 0;
    }
  }

  followShadow(x, y, z) {
    if (!this.preset.shadows) return;
    const d = this.sunDir || new THREE.Vector3(0.4, 1, 0.3);
    // Snap to texel grid to avoid shimmering.
    const texel = 32 / this.preset.shadowSize;
    const sx = Math.round(x / texel) * texel, sz = Math.round(z / texel) * texel;
    this.sun.target.position.set(sx, y, sz);
    this.sun.position.set(sx + d.x * 40, y + d.y * 40, sz + d.z * 40);
  }

  render() {
    this.renderer.info.reset();
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  stats() {
    const i = this.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, programs: i.programs ? i.programs.length : 0, geometries: i.memory.geometries, textures: i.memory.textures, scale: this.pixelRatio };
  }
}

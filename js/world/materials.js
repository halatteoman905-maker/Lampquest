// Shared materials: one toon program for all lit geometry (vertex colours, gradient ramp, rim light),
// one unlit glow program, plus special shader materials (sky, hush, water, beam, particles).
import * as THREE from 'three';

export const shared = {
  rimColor: { value: new THREE.Color(0xffd9a0) },
  rimStrength: { value: 0.35 },
  time: { value: 0 },
  lightPos: { value: new THREE.Vector3() },     // player lantern (for hush cut-out)
  lightRadius: { value: 4 },
  hushColor: { value: new THREE.Color(0x2a1f4a) },
  fogColor: { value: new THREE.Color(0x101020) },
  // dungeon cutaway: geometry above head height and nearer the camera than the player is not drawn
  cutOn: { value: 0 },
  cutP: { value: new THREE.Vector3() },
};

function gradientTexture() {
  const data = new Uint8Array([90, 90, 90, 255, 150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false; tex.needsUpdate = true;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}
export const gradientMap = gradientTexture();

function addRim(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = shared.rimColor;
    shader.uniforms.rimStrength = shared.rimStrength;
    shader.uniforms.flash = mat.userData.flash;
    shader.uniforms.tint = mat.userData.tint;
    shader.uniforms.cutOn = shared.cutOn;
    shader.uniforms.cutP = shared.cutP;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCutW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          vCutW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vCutW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor; uniform float rimStrength; uniform vec4 flash; uniform vec4 tint; uniform float cutOn; uniform vec3 cutP; varying vec3 vCutW;')
      .replace('void main() {', `void main() {
        if (cutOn > 0.5 && vCutW.y > cutP.y + 2.3) {
          vec2 dc = vCutW.xz - cameraPosition.xz, pc = cutP.xz - cameraPosition.xz;
          if (dot(dc, dc) < dot(pc, pc) - 2.0) discard;
        }`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 vd = normalize(vViewPosition);
          float rim = 1.0 - clamp(dot(normal, vd), 0.0, 1.0);
          rim = smoothstep(0.55, 0.95, rim);
          outgoingLight += rimColor * rim * rimStrength;
          float g = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
          outgoingLight = mix(outgoingLight, vec3(g) * tint.rgb, tint.a);
          outgoingLight = mix(outgoingLight, flash.rgb, flash.a);
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'toonrim';
}

export function makeToon(opts = {}) {
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap, ...opts });
  mat.userData.flash = { value: new THREE.Vector4(1, 1, 1, 0) };
  mat.userData.tint = { value: new THREE.Vector4(0.62, 0.64, 0.72, 0) };
  addRim(mat);
  return mat;
}

export const M = {
  toon: makeToon(),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  glowAdd: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  shadowBlob: null,
};

// Per-character material (same program, own flash/tint uniforms).
export function charMaterial() { return makeToon(); }

// ---------- canvas textures ----------
function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const textures = {};
export function initTextures() {
  textures.soft = canvasTex(64, 64, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
  textures.blob = canvasTex(64, 64, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
  // Tileable cloudy noise for the Hush.
  textures.noise = canvasTex(128, 128, (g, w, h) => {
    const img = g.createImageData(w, h);
    const rnd = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const val = (x, y, p) => { // periodic value noise
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const a = rnd(xi % p, yi % p), b = rnd((xi + 1) % p, yi % p), c = rnd(xi % p, (yi + 1) % p), d = rnd((xi + 1) % p, (yi + 1) % p);
      return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, amp = 0.5, f = 4;
      for (let o = 0; o < 4; o++) { s += amp * val(x / w * f, y / h * f, f); f *= 2; amp *= 0.5; }
      const v = Math.max(0, Math.min(255, s * 270));
      const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, true);
  textures.noise.colorSpace = THREE.NoColorSpace;
  M.shadowBlob = new THREE.MeshBasicMaterial({ map: textures.blob, transparent: true, depthWrite: false, toneMapped: false });
  return textures;
}

// Text label texture (signs, name cards rendered in-world).
export function textTexture(text, { w = 256, h = 64, font = 'bold 30px Georgia, serif', color = '#3b2412', bg = null } = {}) {
  return canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  });
}

// ---------- special shader materials ----------
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x3a6ea8) }, mid: { value: new THREE.Color(0xa8c8e0) }, bottom: { value: new THREE.Color(0xe8d8b0) },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color(0xfff0c0) }, moonDir: { value: new THREE.Vector3(0, -1, 0) },
      starAmt: { value: 0 }, time: shared.time,
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 top, mid, bottom, sunColor; uniform vec3 sunDir, moonDir; uniform float starAmt; uniform float time; varying vec3 vDir;
      float h(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y,0.0,1.0), 0.6)) : mix(mid, bottom, clamp(-y*3.0,0.0,1.0));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunColor * (pow(s, 600.0) * 2.5 + pow(s, 8.0) * 0.25);
        float m = max(dot(d, normalize(moonDir)), 0.0);
        c += vec3(0.85,0.88,1.0) * (smoothstep(0.9993, 0.9996, m) * 1.4 + pow(m, 40.0) * 0.08) * starAmt;
        if (starAmt > 0.01 && y > 0.0) {
          vec3 q = floor(d * 180.0);
          float st = h(q);
          float tw = 0.6 + 0.4 * sin(time * 2.0 + st * 40.0);
          c += vec3(0.9,0.9,1.0) * step(0.9965, st) * tw * starAmt * smoothstep(0.0, 0.25, y);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

// Hush fog walls / patches: scrolling noise with a hole around the lantern.
export function hushMaterial({ deep = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      noiseTex: { value: textures.noise }, time: shared.time, lightPos: shared.lightPos, lightRadius: shared.lightRadius,
      color: { value: new THREE.Color(deep ? 0x24183e : 0x34265a) }, edge: { value: new THREE.Color(deep ? 0x7a5ab8 : 0x8a70d0) },
      opacity: { value: deep ? 0.92 : 0.72 }, deep: { value: deep ? 1 : 0 }, fade: { value: 1 },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vWorld; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D noiseTex; uniform float time, lightRadius, opacity, deep, fade; uniform vec3 lightPos, color, edge; varying vec2 vUv; varying vec3 vWorld;
      void main(){
        vec2 p = vWorld.xz * 0.06 + vec2(vWorld.y * 0.05, 0.0);
        float n1 = texture2D(noiseTex, p + vec2(time*0.02, time*0.013)).r;
        float n2 = texture2D(noiseTex, p*1.9 - vec2(time*0.031, -time*0.017) + vec2(0.0, vWorld.y*0.04)).r;
        float n = n1*0.6 + n2*0.4;
        float v = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        float side = smoothstep(0.0, 0.12, vUv.x) * smoothstep(0.0, 0.12, 1.0 - vUv.x);
        float a = opacity * (0.45 + 0.75*n) * v * side;
        if (deep < 0.5) {
          float d = distance(vWorld.xz, lightPos.xz);
          a *= smoothstep(lightRadius*0.55, lightRadius*1.05, d);
        }
        a *= fade;
        vec3 c = mix(color, edge, smoothstep(0.55, 0.85, n));
        c += edge * 0.35 * smoothstep(0.75, 0.95, n) * (0.6 + 0.4 * sin(time * 2.0 + vWorld.x));
        if (a < 0.01) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
}

export function waterMaterial(colorA = 0x2a6a7a, colorB = 0x8fd0d0) {
  return new THREE.ShaderMaterial({
    uniforms: { time: shared.time, a: { value: new THREE.Color(colorA) }, b: { value: new THREE.Color(colorB) }, noiseTex: { value: textures.noise }, fogColor: shared.fogColor, fogDensity: { value: 0.01 } },
    vertexShader: `uniform float time; varying vec3 vW; void main(){ vec3 p = position; vec4 w = modelMatrix*vec4(p,1.0); w.y += sin(w.x*0.6+time*1.3)*0.04 + cos(w.z*0.5+time)*0.04; vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float time; uniform vec3 a, b; uniform sampler2D noiseTex; varying vec3 vW;
      void main(){ float n = texture2D(noiseTex, vW.xz*0.05 + vec2(time*0.01, time*0.007)).r; float n2 = texture2D(noiseTex, vW.xz*0.11 - vec2(time*0.013, 0.0)).r;
        float s = smoothstep(0.62, 0.7, n*0.5+n2*0.5);
        vec3 c = mix(a, b, s*0.7);
        gl_FragColor = vec4(c, 0.82);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
}

export function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: shared.time, color: { value: new THREE.Color(0xfff2b0) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float time; uniform vec3 color; varying vec2 vUv; void main(){ float x = abs(vUv.x-0.5)*2.0; float core = 1.0 - smoothstep(0.0, 1.0, x); float pulse = 0.8 + 0.2*sin(vUv.y*40.0 - time*30.0); gl_FragColor = vec4(color * (0.6 + core*0.8) , core*core*pulse); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
}

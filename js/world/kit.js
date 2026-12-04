// Procedural low-poly kit. MeshBuilder merges transformed primitives with per-face vertex colours
// into a single BufferGeometry, so a whole area renders in a handful of draw calls.
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';
import { M } from './materials.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _c = new THREE.Color();
const geoCache = new Map();

function nonIndexed(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); if (g.index) g = g.toNonIndexed(); geoCache.set(key, g); }
  return g;
}
export const G = {
  box: () => nonIndexed('box', () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: (seg = 8, top = 1, bot = 1) => nonIndexed(`cyl${seg}_${top}_${bot}`, () => new THREE.CylinderGeometry(top, bot, 1, seg, 1).translate(0, 0.5, 0)),
  cone: (seg = 8) => nonIndexed(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg, 1).translate(0, 0.5, 0)),
  ico: (detail = 0) => nonIndexed(`ico${detail}`, () => new THREE.IcosahedronGeometry(1, detail)),
  dodec: () => nonIndexed('dodec', () => new THREE.DodecahedronGeometry(1, 0)),
  sphere: (w = 8, h = 6) => nonIndexed(`sph${w}_${h}`, () => new THREE.SphereGeometry(1, w, h)),
  torus: (seg = 8, tube = 0.25) => nonIndexed(`tor${seg}_${tube}`, () => new THREE.TorusGeometry(1, tube, 4, seg)),
  prism: () => nonIndexed('prism', () => { // roof prism: base 1x1 at y=0, ridge along x at y=1
    const g = new THREE.BufferGeometry();
    const v = [
      -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, // front slope
      0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, // back slope
      -0.5, 0, 0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0, // gables
      -0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, // bottom
    ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return g;
  }),
  wedge: () => nonIndexed('wedge', () => { // ramp: 1x1x1, rises from z=+0.5 (h=0) to z=-0.5 (h=1)
    const g = new THREE.BufferGeometry();
    const v = [
      -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, -0.5, -0.5, 0, 0.5, 0.5, 1, -0.5, -0.5, 1, -0.5, // slope
      -0.5, 0, -0.5, -0.5, 1, -0.5, 0.5, 1, -0.5, -0.5, 0, -0.5, 0.5, 1, -0.5, 0.5, 0, -0.5, // back
      -0.5, 0, 0.5, -0.5, 1, -0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, -0.5, // sides
      -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, // bottom
    ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return g;
  }),
  teardrop: () => nonIndexed('tear', () => {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; const y = t * 2 - 1; const r = Math.sin(Math.acos(Math.max(-1, Math.min(1, y)))) * (1 - t * 0.55); pts.push(new THREE.Vector2(Math.max(0.001, r), y + 1)); }
    pts.push(new THREE.Vector2(0.001, 2.6));
    return new THREE.LatheGeometry(pts, 8);
  }),
};

export function col(hex) { return new THREE.Color(hex); }

export class MeshBuilder {
  constructor(seed = 1) { this.pos = []; this.col = []; this.nor = []; this.rand = mulberry32(seed); }
  get count() { return this.pos.length / 3; }
  // Add geometry transformed by (pos, euler, scale) with face colours.
  add(geom, x, y, z, sx, sy, sz, color, { yaw = 0, pitch = 0, roll = 0, jitter = 0.06, shade = null, matrix = null } = {}) {
    if (matrix) _m.copy(matrix);
    else {
      _e.set(pitch, yaw, roll, 'YXZ'); _q.setFromEuler(_e);
      _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    }
    const a = geom.attributes.position.array;
    const base = typeof color === 'number' ? _c.setHex(color) : _c.copy(color);
    const br = base.r, bg = base.g, bb = base.b;
    const rnd = this.rand;
    for (let i = 0; i < a.length; i += 9) {
      const j = 1 + (rnd() - 0.5) * 2 * jitter;
      let r = br * j, g = bg * j, b = bb * j;
      if (shade) { const sv = shade(a[i + 1]); r *= sv; g *= sv; b *= sv; }
      const P = this.pos, n0 = P.length;
      for (let k = 0; k < 9; k += 3) {
        _v.set(a[i + k], a[i + k + 1], a[i + k + 2]).applyMatrix4(_m);
        P.push(_v.x, _v.y, _v.z);
        this.col.push(r, g, b);
      }
      // flat face normal (handles mirrored scales by trusting winding)
      const ux = P[n0 + 3] - P[n0], uy = P[n0 + 4] - P[n0 + 1], uz = P[n0 + 5] - P[n0 + 2];
      const vx = P[n0 + 6] - P[n0], vy = P[n0 + 7] - P[n0 + 1], vz = P[n0 + 8] - P[n0 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      this.nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
    return this;
  }
  // Convenience primitives. Boxes are centred; cylinders/cones start at y (bottom).
  box(x, y, z, sx, sy, sz, color, o) { return this.add(G.box(), x, y, z, sx, sy, sz, color, o); }
  boxB(x, y, z, sx, sy, sz, color, o) { return this.add(G.box(), x, y + sy / 2, z, sx, sy, sz, color, o); }
  cyl(x, y, z, r, h, color, seg = 8, o) { return this.add(G.cyl(seg), x, y, z, r, h, r, color, o); }
  cylT(x, y, z, rTop, rBot, h, color, seg = 8, o) { const k = Math.max(rTop, rBot); return this.add(G.cyl(seg, +(rTop / k).toFixed(3), +(rBot / k).toFixed(3)), x, y, z, k, h, k, color, o); }
  cone(x, y, z, r, h, color, seg = 8, o) { return this.add(G.cone(seg), x, y, z, r, h, r, color, o); }
  ico(x, y, z, r, color, o = {}) { return this.add(G.ico(o.detail || 0), x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), color, o); }
  dodec(x, y, z, r, color, o = {}) { return this.add(G.dodec(), x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), color, o); }
  prism(x, y, z, sx, sy, sz, color, o) { return this.add(G.prism(), x, y, z, sx, sy, sz, color, o); }
  wedge(x, y, z, sx, sy, sz, color, o) { return this.add(G.wedge(), x, y, z, sx, sy, sz, color, o); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  mesh(material = M.toon, { cast = false, receive = true } = {}) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = cast; m.receiveShadow = receive;
    m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}

// ---------------- palette ----------------
export const PAL = {
  stone: 0x8a8378, stoneDark: 0x5f5a54, stoneLight: 0xb0a898, brick: 0x9a5a40, wood: 0x7a5232, woodDark: 0x4e3320, woodLight: 0xa77d4e,
  brass: 0xd3a23c, brassDark: 0x8e6a22, iron: 0x3c3c44, glass: 0x5ab0b8, glassDark: 0x2e5a66, smoke: 0x4a4048,
  grass: 0x6c9a48, grassDark: 0x4a7232, grassLight: 0x93b85a, dirt: 0x8a6a48, sand: 0xc8b080, moss: 0x5a8a3a, leaf: 0x4f8a3c, leafDark: 0x356628,
  roofRed: 0xa0463a, roofBlue: 0x4a6a8a, roofGreen: 0x5a7a4a, plaster: 0xe8dcc0, plasterWarm: 0xe8c9a0, teal: 0x1f8a8a,
  hush: 0x2c2050, violet: 0x5a3a8a, ember: 0xffa040, flame: 0xffc860, cream: 0xf4ead0, bark: 0x5a4030, thorn: 0x4a5a2a, vine: 0x3f8a40,
  conservatory: 0xd0e8d0, spire: 0x3a3450, spireLight: 0x5a5070, ash: 0x6a6060, cinder: 0x3a3030,
};

// ---------------- static pieces that also register collision ----------------
// ctx: { b: MeshBuilder (lit), g: MeshBuilder (glow), world: CollisionWorld, rand }
export function solidBox(ctx, x, y0, z, sx, sy, sz, color, opts = {}) {
  ctx.b.box(x, y0 + sy / 2, z, sx, sy, sz, color, { yaw: opts.yaw || 0, jitter: opts.jitter ?? 0.05 });
  if (opts.collide !== false) ctx.world.addBox({ x, z, y0, y1: y0 + sy, hx: sx / 2, hz: sz / 2, yaw: opts.yaw || 0, tag: opts.tag || 'solid', camera: opts.camera !== false });
}

export function ramp(ctx, x, y0, z, sx, rise, sz, color, yaw = 0, opts = {}) {
  // Rises toward local -z. Visual wedge + ramp collider.
  ctx.b.wedge(x, y0, z, sx, rise, sz, color, { yaw, jitter: 0.04 });
  ctx.world.addBox({ x, z, y0: y0 - 0.2, y1: y0 + rise, hx: sx / 2, hz: sz / 2, yaw, ramp: [y0 + rise, y0], tag: 'ramp', camera: opts.camera ?? false });
}

export function stairs(ctx, x, y0, z, sx, rise, sz, color, yaw = 0) {
  // Visual steps, ramp collision. Rises toward local -z.
  const n = Math.max(2, Math.round(rise / 0.3));
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < n; i++) {
    const h = rise * (i + 1) / n;
    const lz = sz / 2 - (i + 0.5) * sz / n;
    ctx.b.box(x + s * lz, y0 + h / 2, z + c * lz, sx, h, sz / n, color, { yaw, jitter: 0.08 });
  }
  ctx.world.addBox({ x, z, y0: y0 - 0.2, y1: y0 + rise, hx: sx / 2, hz: sz / 2, yaw, ramp: [y0 + rise, y0], tag: 'ramp', camera: false });
}

export function pillar(ctx, x, y0, z, r, h, color, capColor) {
  ctx.b.cyl(x, y0, z, r, h, color, 8);
  ctx.b.box(x, y0 + 0.15, z, r * 2.6, 0.3, r * 2.6, capColor || color);
  ctx.b.box(x, y0 + h - 0.15, z, r * 2.6, 0.3, r * 2.6, capColor || color);
  ctx.world.addCyl({ x, z, r: r * 1.15, y0, y1: y0 + h, tag: 'solid' });
}

export function tree(ctx, x, y, z, s = 1, kind = 'round', rnd = Math.random) {
  const trunkH = 1.6 * s;
  ctx.b.cylT(x, y - 0.2, z, 0.18 * s, 0.3 * s, trunkH + 0.4, PAL.bark, 6);
  const leaf = [PAL.leaf, PAL.leafDark, 0x5f9a42, 0x6a8a3a][Math.floor(rnd() * 4)];
  if (kind === 'pine') {
    for (let i = 0; i < 3; i++) ctx.b.cone(x, y + trunkH * 0.6 + i * 1.0 * s, z, (1.6 - i * 0.4) * s, 1.6 * s, i % 2 ? PAL.leafDark : 0x3d6a3a, 7, { yaw: rnd() * 3 });
  } else if (kind === 'dead') {
    ctx.b.box(x + 0.3 * s, y + trunkH * 0.8, z, 0.12 * s, 0.9 * s, 0.12 * s, PAL.bark, { roll: -0.7 });
    ctx.b.box(x - 0.25 * s, y + trunkH * 0.9, z + 0.1, 0.1 * s, 0.7 * s, 0.1 * s, PAL.bark, { roll: 0.8 });
  } else {
    ctx.b.ico(x, y + trunkH + 0.6 * s, z, 1.25 * s, leaf, { detail: 0, sy: 0.9, yaw: rnd() * 3 });
    ctx.b.ico(x + 0.6 * s, y + trunkH + 0.2 * s, z + 0.3 * s, 0.8 * s, leaf, { detail: 0, yaw: rnd() * 3 });
  }
  ctx.world.addCyl({ x, z, r: 0.35 * s, y0: y - 1, y1: y + trunkH + 1.5 * s, tag: 'solid' });
}

export function rock(ctx, x, y, z, s = 1, color = PAL.stone, rnd = Math.random, collide = true) {
  ctx.b.dodec(x, y + s * 0.35, z, s, color, { sx: 1 + rnd() * 0.4, sy: 0.6 + rnd() * 0.4, sz: 1 + rnd() * 0.3, yaw: rnd() * 6, jitter: 0.1 });
  if (collide) ctx.world.addCyl({ x, z, r: s * 0.95, y0: y - 1, y1: y + s * 0.8, tag: 'solid' });
}

export function fence(ctx, ax, az, bx, bz, yAt, color = PAL.wood) {
  const len = Math.hypot(bx - ax, bz - az); const n = Math.max(1, Math.round(len / 2));
  const yaw = Math.atan2(bx - ax, bz - az);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = yAt(x, z);
    ctx.b.boxB(x, y - 0.1, z, 0.16, 1.0, 0.16, color);
  }
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = yAt(x, z);
    ctx.b.box(x, y + 0.75, z, 0.08, 0.12, len / n + 0.1, color, { yaw });
    ctx.b.box(x, y + 0.4, z, 0.08, 0.12, len / n + 0.1, color, { yaw });
  }
  const mx = (ax + bx) / 2, mz = (az + bz) / 2, y = Math.min(yAt(ax, az), yAt(bx, bz));
  ctx.world.addBox({ x: mx, z: mz, y0: y - 1, y1: y + 1.0, hx: 0.12, hz: len / 2, yaw, tag: 'fence', camera: false });
}

// A cottage: walls, roof prism, door, windows that glow at night, chimney.
export function house(ctx, x, y, z, w, d, h, yaw, wallColor, roofColor, opts = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const L = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
  ctx.b.boxB(x, y - 0.6, z, w + 0.3, 0.6, d + 0.3, PAL.stoneDark, { yaw });
  ctx.b.boxB(x, y, z, w, h, d, wallColor, { yaw, jitter: 0.03 });
  // timber beams
  for (const lx of [-w / 2, w / 2]) for (const lz of [-d / 2, d / 2]) { const [px, pz] = L(lx, lz); ctx.b.boxB(px, y, pz, 0.22, h, 0.22, PAL.woodDark, { yaw }); }
  const [bx, bz] = L(0, d / 2 + 0.01); ctx.b.box(bx, y + h * 0.55, bz, w, 0.18, 0.1, PAL.woodDark, { yaw });
  ctx.b.prism(x, y + h, z, w + 0.8, h * 0.75, d + 0.9, roofColor, { yaw: yaw + Math.PI / 2, jitter: 0.06 });
  // door (front = +z local)
  const [dx, dz] = L(opts.doorX || 0, d / 2 + 0.06); ctx.b.boxB(dx, y, dz, 0.9, 1.6, 0.12, PAL.woodDark, { yaw });
  ctx.b.box(dx + c * 0.3, y + 0.85, dz - s * 0.3, 0.08, 0.08, 0.14, PAL.brass, { yaw });
  // windows
  const winCol = opts.lit ? 0xffd080 : 0x40506a;
  const target = opts.lit ? ctx.g : ctx.b;
  for (const lx of [-w / 3.2, w / 3.2]) { if (Math.abs(lx - (opts.doorX || 0)) < 0.8) continue; const [wx, wz] = L(lx, d / 2 + 0.05); target.box(wx, y + h * 0.62, wz, 0.7, 0.7, 0.08, winCol, { yaw, jitter: 0 }); ctx.b.box(wx, y + h * 0.62 - 0.42, wz, 0.9, 0.1, 0.18, PAL.woodDark, { yaw }); }
  for (const lz of [-d / 4, d / 4]) for (const sd of [-1, 1]) { const [wx, wz] = L(sd * (w / 2 + 0.05), lz); target.box(wx, y + h * 0.62, wz, 0.08, 0.6, 0.6, winCol, { yaw, jitter: 0 }); }
  if (opts.chimney !== false) { const [cx, cz] = L(w * 0.3, -d * 0.15); ctx.b.boxB(cx, y + h * 0.9, cz, 0.6, h * 0.8, 0.6, PAL.brick, { yaw }); }
  ctx.world.addBox({ x, z, y0: y - 0.6, y1: y + h + h * 0.6, hx: w / 2 + 0.1, hz: d / 2 + 0.1, yaw, tag: 'solid' });
}

export function crateStatic(ctx, x, y, z, s = 1, yaw = 0) {
  ctx.b.boxB(x, y, z, s, s, s, PAL.woodLight, { yaw });
  ctx.b.box(x, y + s / 2, z, s * 1.02, s * 0.15, s * 1.02, PAL.woodDark, { yaw });
  ctx.world.addBox({ x, z, y0: y, y1: y + s, hx: s / 2, hz: s / 2, yaw, tag: 'solid' });
}

export function barrel(ctx, x, y, z, s = 1) {
  ctx.b.cylT(x, y, z, 0.38 * s, 0.38 * s, 1.0 * s, PAL.wood, 8);
  ctx.b.cyl(x, y + 0.2 * s, z, 0.4 * s, 0.08 * s, PAL.iron, 8);
  ctx.b.cyl(x, y + 0.75 * s, z, 0.4 * s, 0.08 * s, PAL.iron, 8);
  ctx.world.addCyl({ x, z, r: 0.42 * s, y0: y, y1: y + 1.0 * s, tag: 'solid' });
}

export function ladder(ctx, x, y0, z, h, yaw, color = PAL.wood) {
  // Ladder face points toward local +z (the climber stands at +z).
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const lx of [-0.35, 0.35]) ctx.b.boxB(x + c * lx, y0, z - s * lx, 0.1, h, 0.1, color, { yaw });
  for (let yy = 0.35; yy < h; yy += 0.4) ctx.b.box(x, y0 + yy, z, 0.7, 0.07, 0.07, color, { yaw });
  ctx.world.addClimb({ x: x + s * 0.25, z: z + c * 0.25, y0, y1: y0 + h, hx: 0.45, hz: 0.35, yaw, kind: 'ladder' });
}

export function vineWall(ctx, x, y0, z, w, h, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const rnd = ctx.rand || Math.random;
  for (let i = 0; i < w * 2; i++) {
    const lx = -w / 2 + (i + 0.5) / 2;
    ctx.b.boxB(x + c * lx, y0, z - s * lx, 0.1, h, 0.08, PAL.vine, { yaw, roll: (rnd() - 0.5) * 0.15 });
    for (let yy = 0.4; yy < h; yy += 0.7) ctx.b.ico(x + c * (lx + (rnd() - 0.5) * 0.3), y0 + yy, z - s * lx + 0.05, 0.18, rnd() > 0.5 ? PAL.leaf : PAL.moss, { sz: 0.4, yaw });
  }
  ctx.world.addClimb({ x: x + s * 0.25, z: z + c * 0.25, y0, y1: y0 + h, hx: w / 2, hz: 0.35, yaw, kind: 'vine' });
}

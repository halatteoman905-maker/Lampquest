// "2.5-D" collision world: yaw-rotated boxes (optionally ramps), vertical cylinders, a heightfield,
// climb volumes and water volumes. Characters are vertical cylinders. Ray casts serve the camera,
// the Focus beam and line-of-sight checks.
import { clamp } from '../core/math.js';

const CELL = 8;
let stampCounter = 1;

export class CollisionWorld {
  constructor() { this.clear(); }

  clear() {
    this.statics = [];
    this.dynamics = [];
    this.grid = new Map();
    this.climbs = [];
    this.waters = [];
    this.heightfield = null;
    this.killY = -30;
    this.bounds = null; // {x0,z0,x1,z1} soft invisible walls
  }

  _key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }
  _insert(c) {
    const r = c.type === 'cyl' ? c.r : Math.hypot(c.hx, c.hz);
    const x0 = Math.floor((c.x - r) / CELL), x1 = Math.floor((c.x + r) / CELL);
    const z0 = Math.floor((c.z - r) / CELL), z1 = Math.floor((c.z + r) / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = this._key(ix, iz);
      let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); }
      a.push(c);
    }
  }
  _prep(c) {
    c.enabled = c.enabled ?? true;
    c.camera = c.camera ?? true;
    c.beam = c.beam ?? true;
    c.walk = c.walk ?? true;
    c.stamp = 0;
    if (c.type === 'box') { c.c = Math.cos(c.yaw || 0); c.s = Math.sin(c.yaw || 0); c.br = Math.hypot(c.hx, c.hz); }
    else c.br = c.r;
    return c;
  }
  addBox(o) { const c = this._prep({ type: 'box', ...o }); if (o.dynamic) this.dynamics.push(c); else { this.statics.push(c); this._insert(c); } return c; }
  addCyl(o) { const c = this._prep({ type: 'cyl', ...o }); if (o.dynamic) this.dynamics.push(c); else { this.statics.push(c); this._insert(c); } return c; }
  removeDynamic(c) { const i = this.dynamics.indexOf(c); if (i >= 0) this.dynamics.splice(i, 1); }
  moveBox(c, x, z, yaw = c.yaw || 0) { c.x = x; c.z = z; c.yaw = yaw; c.c = Math.cos(yaw); c.s = Math.sin(yaw); }
  addClimb(o) { const c = { ...o, c: Math.cos(o.yaw || 0), s: Math.sin(o.yaw || 0), enabled: o.enabled ?? true }; this.climbs.push(c); return c; }
  addWater(o) { const w = { ...o, c: Math.cos(o.yaw || 0), s: Math.sin(o.yaw || 0) }; this.waters.push(w); return w; }

  // Collect colliders near an XZ circle.
  query(x, z, r, out = []) {
    out.length = 0;
    const st = ++stampCounter;
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const a = this.grid.get(this._key(ix, iz)); if (!a) continue;
      for (const c of a) { if (c.stamp === st || !c.enabled) continue; c.stamp = st; if (Math.abs(c.x - x) > r + c.br || Math.abs(c.z - z) > r + c.br) continue; out.push(c); }
    }
    for (const c of this.dynamics) { if (!c.enabled) continue; if (Math.abs(c.x - x) > r + c.br || Math.abs(c.z - z) > r + c.br) continue; out.push(c); }
    return out;
  }

  // Local coords helper for boxes.
  static local(c, x, z) { const dx = x - c.x, dz = z - c.z; return [c.c * dx - c.s * dz, c.s * dx + c.c * dz]; }

  topAt(c, x, z) {
    if (c.type === 'box' && c.ramp) {
      const [, lz] = CollisionWorld.local(c, x, z);
      const t = clamp((lz + c.hz) / (2 * c.hz), 0, 1);
      return c.ramp[0] + (c.ramp[1] - c.ramp[0]) * t;
    }
    return c.y1;
  }
  containsXZ(c, x, z, pad = 0) {
    if (c.type === 'cyl') { const dx = x - c.x, dz = z - c.z; return dx * dx + dz * dz <= (c.r + pad) * (c.r + pad); }
    const [lx, lz] = CollisionWorld.local(c, x, z);
    return Math.abs(lx) <= c.hx + pad && Math.abs(lz) <= c.hz + pad;
  }

  terrainHeight(x, z) { return this.heightfield ? this.heightfield.height(x, z) : -1e9; }

  // Highest walkable surface under (x,z) not higher than maxY. Returns {y, c}.
  ground(x, z, r, maxY, out = { y: -1e9, c: null }) {
    out.y = this.terrainHeight(x, z); out.c = null;
    if (out.y > maxY) out.y = -1e9; // terrain above us (steep) handled by slope logic
    const list = this.query(x, z, r, this._q || (this._q = []));
    const pad = r * 0.55;
    for (const c of list) {
      if (!c.walk) continue;
      if (!this.containsXZ(c, x, z, c.ramp ? 0.02 : pad)) continue;
      const top = this.topAt(c, x, z);
      if (top <= maxY && top > out.y) { out.y = top; out.c = c; }
    }
    return out;
  }

  // Push a cylinder (x,z,r) out of colliders that rise above stepTop and overlap [feet, head].
  // Returns {x, z, hit, wallNx, wallNz, wallTop, wallC}.
  resolve(x, z, r, feet, head, stepTop, res = {}) {
    res.hit = false; res.wallTop = -1e9; res.wallC = null; res.nx = 0; res.nz = 0;
    for (let pass = 0; pass < 3; pass++) {
      const list = this.query(x, z, r + 0.1, this._q2 || (this._q2 = []));
      let moved = false;
      for (const c of list) {
        if (c.y0 >= head || c.ghost) continue;
        if (c.type === 'cyl') {
          if (c.y1 <= stepTop) continue;
          const dx = x - c.x, dz = z - c.z; const d2 = dx * dx + dz * dz; const rr = r + c.r;
          if (d2 >= rr * rr) continue;
          const d = Math.sqrt(d2) || 0.0001; const push = rr - d;
          const nx = d2 > 0 ? dx / d : 1, nz = d2 > 0 ? dz / d : 0;
          x += nx * push; z += nz * push; moved = true; res.hit = true; res.nx = nx; res.nz = nz;
          if (c.y1 > res.wallTop) { res.wallTop = c.y1; res.wallC = c; }
        } else {
          const [lx, lz] = CollisionWorld.local(c, x, z);
          // For ramps, the relevant height is the top at the nearest point.
          const cx = clamp(lx, -c.hx, c.hx), cz = clamp(lz, -c.hz, c.hz);
          let top = c.y1;
          if (c.ramp) { const t = (cz + c.hz) / (2 * c.hz); top = c.ramp[0] + (c.ramp[1] - c.ramp[0]) * t; }
          if (top <= stepTop) continue;
          let ddx = lx - cx, ddz = lz - cz; let d2 = ddx * ddx + ddz * ddz;
          let nlx, nlz, push;
          if (d2 > 1e-8) {
            if (d2 >= r * r) continue;
            const d = Math.sqrt(d2); nlx = ddx / d; nlz = ddz / d; push = r - d;
          } else {
            // centre inside the box: push out along the axis of least penetration
            const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
            if (px < pz) { nlx = lx < 0 ? -1 : 1; nlz = 0; push = px + r; } else { nlx = 0; nlz = lz < 0 ? -1 : 1; push = pz + r; }
          }
          // local -> world normal
          const nx = c.c * nlx + c.s * nlz, nz = -c.s * nlx + c.c * nlz;
          x += nx * push; z += nz * push; moved = true; res.hit = true; res.nx = nx; res.nz = nz;
          if (top > res.wallTop) { res.wallTop = top; res.wallC = c; }
        }
      }
      if (!moved) break;
    }
    if (this.bounds) {
      const b = this.bounds;
      if (x < b.x0 + r) { x = b.x0 + r; res.hit = true; } if (x > b.x1 - r) { x = b.x1 - r; res.hit = true; }
      if (z < b.z0 + r) { z = b.z0 + r; res.hit = true; } if (z > b.z1 - r) { z = b.z1 - r; res.hit = true; }
    }
    res.x = x; res.z = z;
    return res;
  }

  // Lowest ceiling above y within the circle.
  ceiling(x, z, r, y) {
    let best = 1e9;
    const list = this.query(x, z, r, this._q3 || (this._q3 = []));
    for (const c of list) { if (c.y0 > y && c.y0 < best && this.containsXZ(c, x, z, r * 0.5)) best = c.y0; }
    return best;
  }

  climbAt(x, z, y, r) {
    for (const c of this.climbs) {
      if (!c.enabled) continue;
      if (y < c.y0 - 0.5 || y > c.y1 + 0.2) continue;
      const dx = x - c.x, dz = z - c.z;
      const lx = c.c * dx - c.s * dz, lz = c.s * dx + c.c * dz;
      if (Math.abs(lx) <= c.hx + r * 0.3 && Math.abs(lz) <= c.hz + r) return c;
    }
    return null;
  }

  waterAt(x, z) {
    for (const w of this.waters) {
      const dx = x - w.x, dz = z - w.z;
      if (w.r) { if (dx * dx + dz * dz <= w.r * w.r) return w; continue; }
      const lx = w.c * dx - w.s * dz, lz = w.s * dx + w.c * dz;
      if (Math.abs(lx) <= w.hx && Math.abs(lz) <= w.hz) return w;
    }
    return null;
  }

  // ---- ray casting ----
  // mask: 'camera' | 'beam' | 'los' ; returns {t, x,y,z, nx,ny,nz, c} or null
  raycast(ox, oy, oz, dx, dy, dz, maxT, mask = 'los', ignore = null) {
    let best = maxT, hit = null;
    const st = ++stampCounter;
    const test = (c) => {
      if (c.stamp === st || !c.enabled || c === ignore) return;
      c.stamp = st;
      if (mask === 'camera' && !c.camera) return;
      if (mask === 'beam' && !c.beam) return;
      const r = c.type === 'cyl' ? this._rayCyl(c, ox, oy, oz, dx, dy, dz, best) : this._rayBox(c, ox, oy, oz, dx, dy, dz, best);
      if (r && r.t < best) { best = r.t; hit = r; hit.c = c; }
    };
    // DDA over grid cells
    const len = maxT;
    const ex = ox + dx * len, ez = oz + dz * len;
    let ix = Math.floor(ox / CELL), iz = Math.floor(oz / CELL);
    const ix1 = Math.floor(ex / CELL), iz1 = Math.floor(ez / CELL);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : 1e9, tdz = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : 1e9;
    let tmx = Math.abs(dx) > 1e-9 ? ((dx > 0 ? (ix + 1) * CELL - ox : ox - ix * CELL) / Math.abs(dx)) : 1e9;
    let tmz = Math.abs(dz) > 1e-9 ? ((dz > 0 ? (iz + 1) * CELL - oz : oz - iz * CELL) / Math.abs(dz)) : 1e9;
    for (let n = 0; n < 400; n++) {
      // check this cell and neighbours (colliders straddle cells)
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const arr = this.grid.get(this._key(ix + a, iz + b)); if (arr) for (const c of arr) test(c); }
      if (ix === ix1 && iz === iz1) break;
      const tNext = Math.min(tmx, tmz);
      if (tNext > best) break;
      if (tmx < tmz) { tmx += tdx; ix += stepX; } else { tmz += tdz; iz += stepZ; }
    }
    for (const c of this.dynamics) test(c);
    // terrain
    if (this.heightfield) {
      const th = this._rayTerrain(ox, oy, oz, dx, dy, dz, best);
      if (th && th.t < best) { best = th.t; hit = th; hit.c = null; hit.terrain = true; }
    }
    return hit;
  }

  _rayBox(c, ox, oy, oz, dx, dy, dz, maxT) {
    // to local space (yaw only)
    const rx = ox - c.x, rz = oz - c.z;
    const lox = c.c * rx - c.s * rz, loz = c.s * rx + c.c * rz;
    const ldx = c.c * dx - c.s * dz, ldz = c.s * dx + c.c * dz;
    let tmin = 0, tmax = maxT, nAxis = -1, nSign = 0;
    const slab = (o, d, lo, hi, axis) => {
      if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
      let t1 = (lo - o) / d, t2 = (hi - o) / d, s = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
      if (t1 > tmin) { tmin = t1; nAxis = axis; nSign = s; }
      if (t2 < tmax) tmax = t2;
      return tmin <= tmax;
    };
    let y1 = c.y1;
    if (!slab(lox, ldx, -c.hx, c.hx, 0)) return null;
    if (!slab(oy, dy, c.y0, y1, 1)) return null;
    if (!slab(loz, ldz, -c.hz, c.hz, 2)) return null;
    if (tmin <= 0 || tmin > maxT) return null;
    if (c.ramp) { // check actual sloped top
      const py = oy + dy * tmin;
      const top = this.topAt(c, ox + dx * tmin, oz + dz * tmin);
      if (py > top + 0.01) {
        // march to find the slope surface
        let t = tmin; const steps = 12; const st = (tmax - tmin) / steps;
        let found = -1;
        for (let i = 1; i <= steps; i++) { t = tmin + st * i; if (oy + dy * t <= this.topAt(c, ox + dx * t, oz + dz * t)) { found = t; break; } }
        if (found < 0) return null;
        return { t: found, x: ox + dx * found, y: oy + dy * found, z: oz + dz * found, nx: 0, ny: 1, nz: 0 };
      }
    }
    let nx = 0, ny = 0, nz = 0;
    if (nAxis === 0) { const ln = nSign; nx = c.c * ln; nz = -c.s * ln; }
    else if (nAxis === 1) ny = nSign;
    else if (nAxis === 2) { const ln = nSign; nx = c.s * ln; nz = c.c * ln; }
    return { t: tmin, x: ox + dx * tmin, y: oy + dy * tmin, z: oz + dz * tmin, nx, ny, nz };
  }

  _rayCyl(c, ox, oy, oz, dx, dy, dz, maxT) {
    const fx = ox - c.x, fz = oz - c.z;
    const a = dx * dx + dz * dz;
    let t = -1, nx = 0, ny = 0, nz = 0;
    if (a > 1e-9) {
      const b = fx * dx + fz * dz, cc = fx * fx + fz * fz - c.r * c.r;
      const disc = b * b - a * cc;
      if (disc >= 0) {
        const t0 = (-b - Math.sqrt(disc)) / a;
        if (t0 > 0 && t0 < maxT) { const y = oy + dy * t0; if (y >= c.y0 && y <= c.y1) { t = t0; nx = (fx + dx * t0) / c.r; nz = (fz + dz * t0) / c.r; } }
      }
    }
    // caps
    if (Math.abs(dy) > 1e-9) for (const cy of [c.y1, c.y0]) {
      const tc = (cy - oy) / dy;
      if (tc > 0 && tc < maxT && (t < 0 || tc < t)) { const px = fx + dx * tc, pz = fz + dz * tc; if (px * px + pz * pz <= c.r * c.r) { t = tc; nx = 0; nz = 0; ny = cy === c.y1 ? 1 : -1; } }
    }
    if (t < 0) return null;
    return { t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, nx, ny, nz };
  }

  _rayTerrain(ox, oy, oz, dx, dy, dz, maxT) {
    const hf = this.heightfield;
    const step = 0.6;
    let prevT = 0, prevD = oy - hf.height(ox, oz);
    if (prevD < 0) return null;
    for (let t = step; t <= maxT + step; t += step) {
      const tt = Math.min(t, maxT);
      const x = ox + dx * tt, y = oy + dy * tt, z = oz + dz * tt;
      const d = y - hf.height(x, z);
      if (d < 0) {
        // bisection
        let a = prevT, b = tt;
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; const dm = oy + dy * m - hf.height(ox + dx * m, oz + dz * m); if (dm < 0) b = m; else a = m; }
        const n = hf.normal(ox + dx * a, oz + dz * a);
        return { t: a, x: ox + dx * a, y: oy + dy * a, z: oz + dz * a, nx: n[0], ny: n[1], nz: n[2] };
      }
      prevT = tt; prevD = d;
      if (tt >= maxT) break;
    }
    return null;
  }
}

// Heightfield over a rectangular region, bilinear interpolation.
export class Heightfield {
  constructor(x0, z0, size, res, fn) {
    this.x0 = x0; this.z0 = z0; this.size = size; this.res = res; this.cell = size / res;
    this.h = new Float32Array((res + 1) * (res + 1));
    for (let j = 0; j <= res; j++) for (let i = 0; i <= res; i++) this.h[j * (res + 1) + i] = fn(x0 + i * this.cell, z0 + j * this.cell);
  }
  height(x, z) {
    const fx = (x - this.x0) / this.cell, fz = (z - this.z0) / this.cell;
    const r = this.res;
    let i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0) i = 0; if (j < 0) j = 0; if (i > r - 1) i = r - 1; if (j > r - 1) j = r - 1;
    const u = clamp(fx - i, 0, 1), v = clamp(fz - j, 0, 1);
    const w = r + 1, h = this.h;
    // match the triangulation used by the mesh (split along i+j diagonal)
    const a = h[j * w + i], b = h[j * w + i + 1], c = h[(j + 1) * w + i], d = h[(j + 1) * w + i + 1];
    if (u + v <= 1) return a + (b - a) * u + (c - a) * v;
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  normal(x, z) {
    const e = this.cell * 0.5;
    const hx = this.height(x + e, z) - this.height(x - e, z);
    const hz = this.height(x, z + e) - this.height(x, z - e);
    const nx = -hx, ny = 2 * e, nz = -hz; const l = Math.hypot(nx, ny, nz);
    return [nx / l, ny / l, nz / l];
  }
}

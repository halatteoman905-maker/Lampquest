// Distant scenery seen from the clifftop areas (Ember Steps, Kettlebrook): the Brackenmoor far
// below with its landmarks and lamps. Visual only, a handful of draw calls.
import * as THREE from 'three';
import { MeshBuilder, PAL } from './kit.js';
import { M, textures } from './materials.js';
import { fbm, mulberry32 } from '../core/math.js';

export function buildVista(area, { x0 = -300, z0 = -300, size = 600, y = -45, dir = [0, 1], seed = 7, landmarks = true, trees = 160 } = {}) {
  const game = area.game, rnd = mulberry32(seed);
  const res = 48, cell = size / res;
  const pos = [], col = [], nor = [];
  const c = new THREE.Color();
  const H = (x, z) => y + fbm(x * 0.012, z * 0.012, 4) * 26 - 6;
  const pushTri = (ax, az, bx, bz, cx, cz) => {
    const ay = H(ax, az), by = H(bx, bz), cy = H(cx, cz);
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const my = (ay + by + cy) / 3 - y;
    const hex = my < -2 ? 0x3a5a3a : my < 6 ? (rnd() < 0.5 ? PAL.grassDark : 0x5a7a3a) : my < 12 ? 0x7a6a4a : 0x6a6260;
    c.setHex(hex); const j = 0.9 + rnd() * 0.15;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz); for (let k = 0; k < 3; k++) { col.push(c.r * j, c.g * j, c.b * j); nor.push(nx, ny, nz); }
  };
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const ax = x0 + i * cell, az = z0 + j * cell;
    pushTri(ax, az, ax, az + cell, ax + cell, az); pushTri(ax + cell, az, ax, az + cell, ax + cell, az + cell);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.computeBoundingSphere();
  const terrain = new THREE.Mesh(g, M.toon); terrain.matrixAutoUpdate = false; terrain.name = 'vista';
  area.add(terrain);
  // landmarks + forests (one merged mesh) and distant lamps (one glow mesh)
  const b = new MeshBuilder(seed + 1), gl = new MeshBuilder(seed + 2);
  const [dx, dz] = dir;
  const place = (along, side) => [dx * along + dz * side, dz * along - dx * side];
  // Old Glassworks: brick hall + tall chimney
  if (landmarks) { const [x, z] = place(170, -90), hy = H(x, z); b.boxB(x, hy, z, 22, 10, 14, PAL.brick); b.prism(x, hy + 10, z, 23, 5, 15, PAL.roofRed); b.cylT(x + 8, hy, z - 3, 2.4, 3, 30, PAL.brick, 6); gl.box(x + 8, hy + 31, z - 3, 2, 2, 2, area.game.state.flags.gl1 ? 0xffc060 : 0x403050); }
  // Hollow Spire
  if (landmarks) { const [x, z] = place(220, 110), hy = H(x, z); b.cylT(x, hy, z, 4, 7, 46, PAL.spire, 6); b.cone(x, hy + 46, z, 5, 10, PAL.spireLight, 6); gl.ico(x, hy + 52, z, 1.4, area.game.state.flags.ending ? 0xfff0b0 : 0x6050a0, { detail: 0 }); }
  // Conservatory dome
  if (landmarks) { const [x, z] = place(120, 130), hy = H(x, z); b.boxB(x, hy, z, 24, 6, 16, PAL.stoneLight); b.add(new THREE.SphereGeometry(9, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(), x, hy + 6, z, 1, 0.8, 1, 0x9ad0b0); gl.ico(x, hy + 14, z, 1.2, area.game.state.flags.gl2 ? 0xc0ff90 : 0x405040, { detail: 0 }); }
  // trees
  for (let i = 0; i < trees; i++) {
    const x = x0 + rnd() * size, z = z0 + rnd() * size; const hy = H(x, z);
    if (Math.hypot(x - (x0 + size / 2), z - (z0 + size / 2)) < 30) continue;
    const s = 2 + rnd() * 2.5;
    if (rnd() < 0.5) b.cone(x, hy, z, s, s * 2.4, rnd() < 0.5 ? 0x2f5a32 : 0x3d6a3a, 5); else b.ico(x, hy + s, z, s, rnd() < 0.5 ? PAL.leafDark : PAL.leaf, { detail: 0 });
  }
  // the West Road's lamps: a dotted line of warm points
  if (landmarks) for (let i = 0; i < 14; i++) { const [x, z] = place(40 + i * 12, Math.sin(i * 0.7) * 14 - 20); gl.box(x, H(x, z) + 3, z, 1.2, 1.2, 1.2, 0xffb050); }
  const lm = b.mesh(M.toon, { receive: false }); lm.name = 'vista-props'; area.add(lm);
  const gm = gl.mesh(M.glow); gm.name = 'vista-lamps'; area.add(gm);
  // the Hush sea (made visible during the intro)
  const tex = textures.noise.clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(6, 6); tex.needsUpdate = true; tex.userData = { owned: true };
  const hush = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: 0x5a3a9a, transparent: true, opacity: 0, depthWrite: false, fog: true }));
  hush.position.set(x0 + size / 2, y + 4, z0 + size / 2); hush.renderOrder = 4; hush.visible = false;
  area.add(hush);
  area.updaters.push((dt) => { if (hush.visible) { tex.offset.x += dt * 0.004; tex.offset.y += dt * 0.0025; } });
  return { terrain, hush, H };
}

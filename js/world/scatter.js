// Instanced scenery: one draw call per prop kind (grass tufts, flowers, trees, rocks) no matter how
// many are placed. Geometry is built once with the MeshBuilder so it keeps flat-shaded face colours.
import * as THREE from 'three';
import { MeshBuilder, PAL } from './kit.js';
import { M } from './materials.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const protos = new Map();

// Prototype geometries (cached for the session; never disposed with an area).
export function proto(kind) {
  if (protos.has(kind)) return protos.get(kind);
  const b = new MeshBuilder(900 + protos.size);
  switch (kind) {
    case 'grass':
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; b.cone(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12, 0.07, 0.45 + (i % 2) * 0.2, i % 2 ? PAL.grass : PAL.grassLight, 3, { roll: Math.cos(a) * 0.35, pitch: -Math.sin(a) * 0.35, jitter: 0.1 }); }
      break;
    case 'flower':
      b.cyl(0, 0, 0, 0.02, 0.4, PAL.grassDark, 3);
      b.ico(0, 0.42, 0, 0.09, 0xffffff, { detail: 0, sy: 0.6, jitter: 0 });
      b.cone(0.12, 0, 0.05, 0.05, 0.25, PAL.grass, 3);
      break;
    case 'reed':
      for (let i = 0; i < 4; i++) b.cyl(Math.cos(i * 1.7) * 0.15, 0, Math.sin(i * 1.7) * 0.15, 0.025, 1.1 + i * 0.15, i % 2 ? 0x7a8a40 : 0x5a7a3a, 3);
      b.cylT(0.15, 1.0, 0, 0.05, 0.05, 0.25, PAL.woodDark, 4);
      break;
    case 'heather':
      b.ico(0, 0.18, 0, 0.32, 0x8a5a8a, { detail: 0, sy: 0.55, jitter: 0.15 });
      b.ico(0.22, 0.12, 0.1, 0.22, 0x6a4a6a, { detail: 0, sy: 0.6, jitter: 0.15 });
      break;
    case 'treeRound':
      b.cylT(0, -0.2, 0, 0.18, 0.3, 2.0, PAL.bark, 6);
      b.ico(0, 2.2, 0, 1.25, 0xffffff, { detail: 0, sy: 0.9 });
      b.ico(0.6, 1.8, 0.3, 0.8, 0xe8e8e8, { detail: 0 });
      break;
    case 'treePine':
      b.cylT(0, -0.2, 0, 0.16, 0.28, 1.4, PAL.bark, 6);
      for (let i = 0; i < 3; i++) b.cone(0, 0.95 + i * 1.0, 0, 1.6 - i * 0.4, 1.6, i % 2 ? 0xd8d8d8 : 0xffffff, 7, { yaw: i });
      break;
    case 'treeDead':
      b.cylT(0, -0.2, 0, 0.12, 0.26, 2.6, 0x4a3a32, 5);
      b.box(0.3, 2.0, 0, 0.1, 0.9, 0.1, 0x4a3a32, { roll: -0.7 });
      b.box(-0.25, 2.2, 0.1, 0.09, 0.7, 0.09, 0x4a3a32, { roll: 0.8 });
      b.box(0, 1.5, 0.25, 0.08, 0.6, 0.08, 0x4a3a32, { pitch: 0.8 });
      break;
    case 'rock':
      b.dodec(0, 0.3, 0, 1, 0xffffff, { sx: 1.2, sy: 0.7, sz: 1.0, jitter: 0.12 });
      break;
    case 'bush':
      b.ico(0, 0.4, 0, 0.7, 0xffffff, { detail: 0, sy: 0.75 });
      b.ico(0.45, 0.3, 0.2, 0.45, 0xe0e0e0, { detail: 0 });
      break;
    default: throw new Error('unknown proto ' + kind);
  }
  const g = b.geometry();
  protos.set(kind, g);
  return g;
}

// items: [{x,y,z,s,yaw,color?, sy?}]. Returns the InstancedMesh (added to the area).
export function scatter(area, kind, items, { cast = false, receive = true, collide = null } = {}) {
  if (!items.length) return null;
  const geo = proto(kind);
  const mesh = new THREE.InstancedMesh(geo, M.toon, items.length);
  mesh.name = 'inst:' + kind;
  mesh.userData.keepGeometry = true;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    _e.set(it.tilt || 0, it.yaw || 0, 0, 'YXZ'); _q.setFromEuler(_e);
    const s = it.s || 1;
    _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(s * (it.sx || 1), s * (it.sy || 1), s * (it.sz || 1)));
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, _c.setHex(it.color ?? 0xffffff));
    if (collide) collide(it);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  mesh.computeBoundingSphere();
  area.add(mesh);
  return mesh;
}

// Colour helpers for instanced foliage.
export const LEAF = [PAL.leaf, PAL.leafDark, 0x5f9a42, 0x6a8a3a];
export const PINE = [0x3d6a3a, 0x2f5a32, 0x456f3c];

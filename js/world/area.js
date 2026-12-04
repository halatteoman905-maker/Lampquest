// An Area is one loaded region (outdoor map or dungeon room): its merged static meshes, collision,
// entities, light emitters and spawn points. Everything is disposed when the area unloads.
import * as THREE from 'three';
import { MeshBuilder } from './kit.js';
import { M } from './materials.js';
import { mulberry32, hashStr } from '../core/math.js';

export class Area {
  constructor(game, id, def) {
    this.game = game;
    this.id = id;
    this.def = def || {};
    this.world = game.world;
    this.group = new THREE.Group();
    this.group.name = 'area:' + id;
    this.entities = [];
    this.emitters = [];     // point-light emitters {x,y,z,color,intensity,range,on,flicker}
    this.interactables = []; // {pos, radius, label, action(), enabled()}
    this.triggers = [];     // {x,z,r|hx,hz, onEnter, onExit, inside}
    this.spawns = {};
    this.outdoor = false;
    this.rand = mulberry32(hashStr(id));
    this.ctx = { b: new MeshBuilder(hashStr(id) + 1), g: new MeshBuilder(hashStr(id) + 2), world: this.world, rand: this.rand, area: this };
    this.disposables = [];
    this.updaters = [];
    this.time = 0;
  }

  // Merge the kit builders into meshes and add them to the scene.
  finalize() {
    const { b, g } = this.ctx;
    if (b.count) { const m = b.mesh(M.toon, { receive: true, cast: this.castStatic || false }); m.name = 'static'; this.add(m); }
    if (g.count) { const m = g.mesh(M.glow, { receive: false }); m.name = 'glow'; this.add(m); }
    this.ctx.b = new MeshBuilder(1); this.ctx.g = new MeshBuilder(2);
  }

  add(obj) { this.group.add(obj); return obj; }
  addEntity(e) { this.entities.push(e); return e; }
  removeEntity(e) { const i = this.entities.indexOf(e); if (i >= 0) this.entities.splice(i, 1); if (e.dispose) e.dispose(); }
  addEmitter(e) { const em = { on: true, intensity: 1.5, range: 8, color: 0xffa040, flicker: true, ...e }; this.emitters.push(em); return em; }
  addInteract(o) { this.interactables.push(o); return o; }
  addTrigger(t) { t.inside = false; this.triggers.push(t); return t; }

  // Terrain mesh from a heightfield with per-face colour function (x,y,z,normalY) -> hex.
  terrainMesh(hf, colorFn, { x0 = hf.x0, z0 = hf.z0, size = hf.size, res = hf.res } = {}) {
    const pos = [], col = [], nor = [];
    const c = new THREE.Color();
    const cell = size / res;
    const H = (i, j) => hf.height(x0 + i * cell, z0 + j * cell);
    const rnd = this.rand;
    const tri = (ax, az, bx, bz, cx, cz, ay, by, cy) => {
      // face normal
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3, mz = (az + bz + cz) / 3;
      const hex = colorFn(mx, my, mz, ny);
      if (hex === null) return;
      c.setHex(hex); const j = 1 + (rnd() - 0.5) * 0.08;
      pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      for (let k = 0; k < 3; k++) { col.push(c.r * j, c.g * j, c.b * j); nor.push(nx, ny, nz); }
    };
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const ax = x0 + i * cell, az = z0 + j * cell, bx = ax + cell, cz = az + cell;
      const ha = H(i, j), hb = H(i + 1, j), hc = H(i, j + 1), hd = H(i + 1, j + 1);
      // split along b-c diagonal (matches Heightfield.height)
      tri(ax, az, ax, cz, bx, az, ha, hc, hb);
      tri(bx, az, ax, cz, bx, cz, hb, hc, hd);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, M.toon); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'terrain';
    this.add(m);
    return m;
  }

  update(dt) {
    this.time += dt;
    for (const u of this.updaters) u(dt);
  }

  dispose() {
    for (const e of this.entities) if (e.dispose) e.dispose();
    this.entities.length = 0;
    this.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.userData.keepGeometry) o.geometry.dispose();
      if (o.material && !o.material.userData.shared) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { if (m === M.toon || m === M.glow || m === M.glowAdd || m === M.shadowBlob) continue; if (m.map && m.map.userData && m.map.userData.owned) m.map.dispose(); m.dispose(); }
      }
    });
    for (const d of this.disposables) d.dispose && d.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}

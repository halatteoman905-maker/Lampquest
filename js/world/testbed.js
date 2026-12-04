// Debug test level: exercises slopes, stairs, steps, ledges, ladders, vines, pits, water and terrain.
import * as THREE from 'three';
import { MeshBuilder, PAL, solidBox, ramp, stairs, ladder, vineWall, pillar, rock, tree, crateStatic } from './kit.js';
import { Heightfield } from './collision.js';
import { fbm } from '../core/math.js';
import { M, waterMaterial } from './materials.js';

export function buildTestbed(area) {
  const { world } = area.game;
  const ctx = area.ctx;
  // terrain patch to the east
  world.heightfield = new Heightfield(-40, -40, 80, 40, (x, z) => {
    if (x < 8) return -9;
    return -0.5 + Math.max(0, (x - 8)) * 0.15 + fbm(x * 0.08, z * 0.08) * 2 * Math.min(1, (x - 8) / 10);
  });
  area.terrainMesh(world.heightfield, (x, y, z, ny) => (ny < 0.75 ? PAL.stone : y > 3 ? PAL.grassLight : PAL.grass));
  // main floor
  solidBox(ctx, 0, -1, 0, 16, 1, 30, PAL.stoneLight);
  for (let i = -7; i <= 7; i += 2) for (let j = -14; j <= 14; j += 2) ctx.b.box(i, 0.005, j, 1.9, 0.01, 1.9, (i + j) % 4 === 0 ? 0xa8a090 : 0xb4ac9c, { jitter: 0.03 });
  // steps of increasing height
  [0.2, 0.4, 0.6, 1.0, 1.6, 2.4].forEach((h, i) => solidBox(ctx, -6, 0, -12 + i * 3, 2.5, h, 2.5, i % 2 ? PAL.brick : PAL.stone));
  // ramp and stairs
  ramp(ctx, 3, 0, -10, 3, 2, 6, PAL.wood, 0);
  solidBox(ctx, 3, 0, -15, 3, 2, 4, PAL.stone);
  stairs(ctx, 3, 0, 2, 3, 2, 5, PAL.stoneLight, Math.PI);
  solidBox(ctx, 3, 0, 6.5, 3, 2, 4, PAL.stone);
  // tall block with ladder and vine
  solidBox(ctx, -3, 0, 10, 4, 4, 3, PAL.stoneDark);
  ladder(ctx, -3.5, 0, 11.55, 4, 0);
  solidBox(ctx, 4, 0, 12, 3, 5, 3, PAL.brick);
  vineWall(ctx, 4, 0, 13.55, 2.5, 5, 0);
  // pit with a gap to jump
  solidBox(ctx, 0, -1, 21, 16, 1, 6, PAL.stoneLight);
  pillar(ctx, -6, 0, 0, 0.35, 4, PAL.stone);
  pillar(ctx, 6, 0, 0, 0.35, 4, PAL.stone);
  crateStatic(ctx, -2, 0, -4, 1);
  crateStatic(ctx, -2, 1, -4, 1, 0.3);
  rock(ctx, 14, world.terrainHeight(14, 4), 4, 1.2);
  tree(ctx, 18, world.terrainHeight(18, -6), -6, 1.2);
  tree(ctx, 22, world.terrainHeight(22, 8), 8, 1, 'pine');
  // water pool
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), waterMaterial());
  wm.position.set(-20, -0.2, 0); area.group.add(wm);
  solidBox(ctx, -20, -3, 0, 10, 1, 10, PAL.sand);
  solidBox(ctx, -12.5, -3, 0, 5, 2.5, 10, PAL.sand);
  world.addWater({ x: -20, z: 0, hx: 5, hz: 5, y: -0.2, deep: true });
  world.killY = -6;
  if (!area.game.testbedNoEnemies) {
    import('../entities/enemy.js').then(({ spawnEnemy }) => {
      for (const d of [{ type: 'hushling', x: -3, z: -2 }, { type: 'beetle', x: 4, z: -3 }, { type: 'sentinel', x: 0, z: -9 }, { type: 'wisp', x: 6, z: 8 }, { type: 'thornrat', x: -4, z: 4 }, { type: 'mothling', x: 2, z: 10 }, { type: 'mothling', x: 2.5, z: 10 }, { type: 'mothling', x: 1.5, z: 10.5 }]) spawnEnemy(area.game, area, d);
    });
    import('../entities/items.js').then(({ Breakable, Glowmoss }) => {
      area.addEntity(new Breakable(area.game, area, { kind: 'jar', x: 5, y: 0, z: 4 }));
      area.addEntity(new Breakable(area.game, area, { kind: 'crate', x: 6, y: 0, z: 4 }));
      area.addEntity(new Glowmoss(area.game, area, { x: -6, y: 0, z: 6 }));
    });
  }
  import('./hush.js').then(({ HushZone }) => {
    if (area.game.area !== area) return;
    area.addEntity(new HushZone(area.game, area, { x: 12, z: -12, r: 4 }));
    area.addEntity(new HushZone(area.game, area, { x: -8, z: -18, hx: 4, hz: 1.2, deep: true }));
  });
  area.spawns = { start: { x: 0, y: 0, z: 6, yaw: Math.PI }, hush: { x: 12, y: 0, z: -5, yaw: Math.PI } };
  area.titleCam = { x: 0, y: 0, z: 0, r: 16, h: 6, sweep: 0.8 };
  area.outdoor = true;
}

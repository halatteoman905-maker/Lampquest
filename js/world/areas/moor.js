// The Brackenmoor: a 300 x 300 m heightfield overworld. A ridge at x=30 splits Bellwether Fields
// (west) from the east; a second ridge at z=2 splits Mirewillow Fen (south-east) from the
// Cinderscar (north-east). Deep Hush walls fill the two ridge gaps until the Great Lamps are relit.
import * as THREE from 'three';
import { PAL, MeshBuilder, solidBox, stairs, ladder, rock, fence, barrel, crateStatic } from '../kit.js';
import { Heightfield } from '../collision.js';
import { fbm, smoothstep, lerp, distToSegment } from '../../core/math.js';
import { M, waterMaterial } from '../materials.js';
import { scatter, LEAF, PINE } from '../scatter.js';
import { HushZone } from '../hush.js';
import { LampPost, Starmote, Exit, Sign, Cat, Chest, Brazier, Thorns, halo } from '../../entities/props.js';
import { spawnEnemy } from '../../entities/enemy.js';
import { Glowmoss, Fireflies, Breakable } from '../../entities/items.js';

const ROADS = [
  [[-160, 0], [-128, 3], [-104, -4]],
  [[-104, -4], [-96, -40], [-88, -80], [-85, -110]],
  [[-104, -4], [-70, 6], [-40, 14], [-10, 32], [14, 52], [30, 62], [52, 68], [72, 80], [92, 96], [100, 106]],
  [[-40, 14], [-30, -10], [-6, -36], [30, -45], [55, -58], [80, -80], [100, -100]],
  [[-40, 14], [-42, 60], [-40, 120]],
];
const SITES = [[-85, -120, 22], [100, 118, 17], [100, -112, 15], [-126, 6, 8], [-76, -102, 7], [-28, 26, 8], [68, 82, 7], [68, -68, 7],
  [-55, -55, 10], [-75, 80, 9], [75, 35, 9], [55, -100, 10], [-20, 40, 9], [-40, 124, 10], [-115, 60, 7], [-104, -4, 7], [-40, 14, 7]];
const POOLS = [[60, 98, 7], [86, 55, 9], [118, 70, 9], [126, 118, 6], [48, 124, 5], [104, 36, 6]];
const pathDist = (x, z) => { let d = 1e9; for (const p of ROADS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, distToSegment(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1])); return d; };
const inFen = (x, z) => x > 34 && z > 8;
const inCinder = (x, z) => x > 34 && z < -4;

function rawH(x, z) {
  let h = (fbm(x * 0.011 + 5, z * 0.011 - 3, 4) - 0.5) * 16;
  const fen = smoothstep(26, 44, x) * smoothstep(-4, 14, z);
  const cin = smoothstep(26, 44, x) * smoothstep(8, -10, z);
  h = lerp(h, h * 0.25 - 2, fen);
  h += cin * ((fbm(x * 0.05, z * 0.05, 3) - 0.5) * 7);
  const r1 = Math.max(0, 1 - Math.abs(x - 30) / 11);
  const gap = Math.min(smoothstep(6, 14, Math.abs(z - 62)), smoothstep(6, 14, Math.abs(z + 45)));
  h += r1 * r1 * 22 * gap + r1 * 1.5;
  if (x > 24) { const r2 = Math.max(0, 1 - Math.abs(z - 2) / 10); h += r2 * r2 * 20 * smoothstep(24, 36, x); }
  let bx = Math.max(0, Math.abs(x) - 132); if (x < 0) bx *= smoothstep(6, 13, Math.abs(z));
  const bz = Math.max(0, Math.abs(z) - 132);
  const b = Math.max(bx, bz);
  h += Math.min(70, b * b * 0.35);
  return h;
}
const siteH = SITES.map(([x, z]) => rawH(x, z));
const poolH = POOLS.map(([x, z]) => rawH(x, z) - 0.4);
function height(x, z) {
  let h = rawH(x, z);
  for (let i = 0; i < SITES.length; i++) { const [sx, sz, r] = SITES[i]; const d = Math.hypot(x - sx, z - sz); if (d < r + 9) h = lerp(h, siteH[i], smoothstep(r + 9, r, d)); }
  const pd = pathDist(x, z); if (pd < 6 && Math.abs(x - 30) > 12) { /* roads follow the land */ }
  for (let i = 0; i < POOLS.length; i++) {
    const [px, pz, r] = POOLS[i], d = Math.hypot(x - px, z - pz);
    if (d < r + 3) { const bed = poolH[i] - 1.6; h = lerp(bed, Math.min(h, poolH[i] + 0.6), smoothstep(r - 1.5, r + 3, d)); }
  }
  // the island in the middle of the eastern fen pool
  { const d = Math.hypot(x - 118, z - 70); if (d < 3) h = lerp(poolH[2] + 0.5, h, smoothstep(2, 3, d)); }
  return h;
}

export async function build(area) {
  const game = area.game, ctx = area.ctx, w = game.world, st = game.state, f = st.flags, rnd = area.rand;
  area.outdoor = true; area.fogNear = 45; area.fogFar = 230; area.terrainSurface = 'stepGrass';
  w.killY = -40;
  w.heightfield = new Heightfield(-171, -171, 342, 114, height);
  const gy = (x, z) => w.terrainHeight(x, z);
  area.terrainMesh(w.heightfield, (x, y, z, ny) => {
    const fen = inFen(x, z), cin = inCinder(x, z);
    if (ny < 0.7) return cin ? 0x4a4040 : y > 20 ? 0x7a7a70 : PAL.stone;
    const pd = pathDist(x, z);
    if (pd < 1.9) return cin ? 0x5a4a44 : PAL.dirt;
    for (let i = 0; i < POOLS.length; i++) if (Math.hypot(x - POOLS[i][0], z - POOLS[i][1]) < POOLS[i][2] && y < poolH[i]) return 0x4a4a30;
    if (cin) { const n = fbm(x * 0.08, z * 0.08, 2); return n > 0.62 ? PAL.cinder : n > 0.45 ? PAL.ash : 0x5a5450; }
    const v = fbm(x * 0.06 - 2, z * 0.06 + 5, 2);
    if (fen) return v > 0.58 ? 0x5a6a3a : v < 0.42 ? 0x4a6a40 : PAL.moss;
    if (y > 24) return v > 0.5 ? 0x6a7a5a : 0x7a8a6a;
    const wheat = Math.hypot(x + 20, z - 52) < 14 || Math.hypot(x + 38, z - 82) < 12;
    if (wheat) return v > 0.5 ? 0xc8a850 : 0xb89840;
    const n = fbm(x * 0.03 + 9, z * 0.03, 2);
    return n > 0.62 ? 0x7a5a7a : v > 0.6 ? PAL.grassLight : v < 0.4 ? PAL.grassDark : PAL.grass;
  });

  // ---- collision boundaries: ridges (with the two Deep Hush gaps) and the world edge ----
  const wall = (x, z, hx, hz) => w.addBox({ x, z, y0: -60, y1: 120, hx, hz, tag: 'solid', camera: false, beam: false });
  wall(30, -102.5, 2.2, 47.5); wall(30, 8.5, 2.2, 44.5); wall(30, 111.5, 2.2, 38.5); wall(91, 2, 60, 2.4);
  wall(-140, -76, 2, 70); wall(-140, 76, 2, 70); wall(140, 0, 2, 145); wall(0, -140, 145, 2); wall(0, 140, 145, 2);
  wall(-152, -9, 12, 2); wall(-152, 9, 12, 2);
  // fen pools
  const waterGeo = [];
  for (let i = 0; i < POOLS.length; i++) {
    const [px, pz, r] = POOLS[i];
    const g = new THREE.CircleGeometry(r + 1.2, 18).rotateX(-Math.PI / 2).translate(px, poolH[i], pz); waterGeo.push(g);
    w.addWater({ x: px, z: pz, hx: r * 0.78, hz: r * 0.78, y: poolH[i], deep: true });
  }
  { const merged = mergeGeos(waterGeo); const wm = new THREE.Mesh(merged, waterMaterial(0x2a4a3a, 0x7ab09a)); wm.name = 'pools'; area.add(wm); }

  // ---- landmarks ----
  const gwY = siteH[0], cvY = siteH[1], spY = siteH[2];
  // Old Glassworks
  solidBox(ctx, -85, gwY - 1, -122, 30, 11, 16, PAL.brick, { jitter: 0.07 });
  ctx.b.prism(-85, gwY + 10, -122, 31, 5, 17, PAL.roofRed, { jitter: 0.08 });
  ctx.b.cylT(-74, gwY + 10, -126, 1.6, 2.1, 18, PAL.brick, 8); w.addCyl({ x: -74, z: -126, r: 2.1, y0: gwY, y1: gwY + 28, tag: 'solid' });
  for (let i = 0; i < 6; i++) { const x = -97 + i * 4.8; if (Math.abs(x + 85) < 3) continue; ctx.b.box(x, gwY + 5.5, -113.95, 2.2, 3.2, 0.12, i % 2 ? 0x2a3a48 : 0x34505a); ctx.g.box(x + 0.4, gwY + 5.0, -113.9, 0.5, 0.7, 0.05, 0x6ad0e0); }
  ctx.b.boxB(-85, gwY, -113.9, 4.2, 4.6, 0.3, PAL.woodDark); ctx.b.box(-85, gwY + 2.4, -113.7, 0.1, 4.4, 0.1, PAL.iron);
  ctx.b.boxB(-87.6, gwY, -113.6, 1.0, 5.4, 1.0, PAL.stoneLight); ctx.b.boxB(-82.4, gwY, -113.6, 1.0, 5.4, 1.0, PAL.stoneLight); ctx.b.box(-85, gwY + 5.6, -113.6, 6.2, 0.6, 1.0, PAL.stoneLight);
  for (const [x, z] of [[-96, -108], [-94, -106.5], [-73, -107], [-70, -110]]) crateStatic(ctx, x, gy(x, z), z, 1 + rnd() * 0.3, rnd());
  for (let i = 0; i < 8; i++) { const x = -100 + rnd() * 30, z = -110 + rnd() * 6; if (Math.abs(x + 85) < 4) continue; ctx.g.box(x, gy(x, z) + 0.1, z, 0.3, 0.15, 0.25, 0x7ae0f0, { yaw: rnd() * 3 }); }
  { const kiln = !!f.gl1; ctx.g.ico(-74, gwY + 29, -126, 1.1, kiln ? 0xffc060 : 0x3a3050, { detail: 0 }); if (kiln) { const hl = halo(0xffb050, 9, 0.8); hl.position.set(-74, gwY + 29, -126); area.add(hl); area.addEmitter({ x: -74, y: gwY + 27, z: -126, color: 0xffa040, intensity: 3, range: 30, flicker: true }); } }
  // Overgrown Conservatory
  solidBox(ctx, 100, cvY - 1, 118, 26, 4.5, 20, PAL.stoneLight);
  { const dome = new THREE.SphereGeometry(10, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); ctx.b.add(dome, 100, cvY + 3.4, 118, 1.25, 0.95, 0.95, 0x8ac8b8, { jitter: 0.12 }); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI; ctx.b.box(100, cvY + 3.5 + 4.5, 118, 0.25, 0.25, 19.5, PAL.iron, { yaw: a, pitch: 0 }); }
  for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, rr = 9 + rnd() * 3; ctx.b.ico(100 + Math.cos(a) * rr * 1.2, cvY + 1 + rnd() * 5, 118 + Math.sin(a) * rr * 0.9, 0.6 + rnd() * 0.8, rnd() < 0.5 ? PAL.vine : PAL.leafDark, { sy: 0.7 }); }
  ctx.b.boxB(100, cvY, 108.05, 3.4, 3.8, 0.3, PAL.woodDark); ctx.b.box(100, cvY + 4.0, 108.1, 4.6, 0.6, 0.6, PAL.stone);
  { const lit = !!f.gl2; ctx.g.ico(100, cvY + 13.2, 118, 1.0, lit ? 0xc0ff80 : 0x304030, { detail: 0 }); if (lit) { const hl = halo(0xb0ff80, 8, 0.8); hl.position.set(100, cvY + 13.2, 118); area.add(hl); area.addEmitter({ x: 100, y: cvY + 12, z: 118, color: 0xa0ff70, intensity: 2.5, range: 26 }); } }
  // Hollow Spire
  ctx.b.cylT(100, spY - 1, -112, 6, 9, 46, PAL.spire, 6, { jitter: 0.05 });
  ctx.b.cylT(100, spY + 45, -112, 7.5, 6.5, 3, PAL.spireLight, 6); ctx.b.cylT(100, spY + 48, -112, 4, 5, 12, PAL.spire, 6); ctx.b.cone(100, spY + 60, -112, 5.5, 9, PAL.spireLight, 6);
  w.addCyl({ x: 100, z: -112, r: 9.2, y0: spY - 2, y1: spY + 70, tag: 'solid' });
  { const lit = !!f.ending; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3, r = 7.0; ctx.g.box(100 + Math.cos(a) * r, spY + 30 + (i % 2) * 6, -112 + Math.sin(a) * r, 0.9, 1.4, 0.9, lit ? 0xffd080 : 0x9a70e0); } ctx.g.ico(100, spY + 70, -112, 1.4, lit ? 0xfff0b0 : 0x4a3a70, { detail: 0 }); if (lit) { const hl = halo(0xfff0a0, 12, 0.85); hl.position.set(100, spY + 70, -112); area.add(hl); } }
  stairs(ctx, 100, spY - 0.3, -100.6, 4, 1.2, 3, PAL.spireLight, Math.PI);
  ctx.b.boxB(100, spY + 0.9, -103.1, 3.2, 4.2, 0.4, 0x2a2238); ctx.b.box(100, spY + 5.3, -103.0, 4.2, 0.7, 0.7, PAL.spireLight);
  // the old windmill in Bellwether Fields
  const wmY = siteH[12];
  ctx.b.cylT(-20, wmY - 0.5, 40, 2.3, 3.2, 10, PAL.stoneLight, 8); ctx.b.cone(-20, wmY + 9.5, 40, 2.8, 2.6, PAL.roofRed, 8);
  ctx.b.boxB(-20, wmY, 43.15, 1.1, 2.0, 0.2, PAL.woodDark);
  w.addCyl({ x: -20, z: 40, r: 3.1, y0: wmY - 1, y1: wmY + 12, tag: 'solid' });
  { const sb = new MeshBuilder(55); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; sb.box(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0, 6.4, 0.9, 0.08, PAL.woodLight, { roll: a }); sb.box(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0.05, 6.6, 0.12, 0.12, PAL.woodDark, { roll: a }); } sb.cyl(0, -0.3, 0, 0.35, 0.6, PAL.iron, 6, { pitch: Math.PI / 2 });
    const sails = sb.mesh(M.toon, { cast: true }); sails.matrixAutoUpdate = true; sails.position.set(-20, wmY + 8.4, 43.4); area.add(sails);
    area.updaters.push((dt) => { sails.rotation.z += dt * 0.35; }); }
  // ruined watchtower with a reward on top
  const wtY = siteH[14];
  for (const [dx, dz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) ctx.b.boxB(-115 + dx, wtY - 0.5, 60 + dz, 0.6, 7.5, 0.6, PAL.stone);
  solidBox(ctx, -115, wtY + 6.5, 60, 4.6, 0.5, 4.6, PAL.woodDark);
  ctx.b.boxB(-115, wtY - 0.5, 57.8, 4.2, 2.2, 0.3, PAL.stoneDark); w.addBox({ x: -115, z: 57.8, y0: wtY - 1, y1: wtY + 1.7, hx: 2.1, hz: 0.2, tag: 'solid' });
  ladder(ctx, -115, wtY, 62.45, 7.0, 0);
  // standing stones
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, x = -6 + Math.cos(a) * 7, z = -6 + Math.sin(a) * 7; solidBox(ctx, x, gy(x, z) - 0.5, z, 1.0, 3 + (i % 3) * 0.6, 0.6, PAL.stoneDark, { yaw: -a }); }
  // Cinderscar: glowing cracks and a basalt mesa
  for (let i = 0; i < 26; i++) { const x = 40 + rnd() * 95, z = -130 + rnd() * 120; if (!inCinder(x, z) || pathDist(x, z) < 3) continue; const len = 3 + rnd() * 6, yaw = rnd() * 3; ctx.g.box(x, gy(x, z) + 0.05, z, 0.25, 0.1, len, rnd() < 0.5 ? 0xff7020 : 0xffa040, { yaw }); }
  const mY = gy(120, -70);
  solidBox(ctx, 120, mY - 1, -70, 6, 5.2 + 1, 6, 0x3a3434);
  for (let i = 0; i < 3; i++) solidBox(ctx, 116.2, mY - 1, -72.4 + i * 2.4, 1.6, 1.3 * (i + 1) + 1, 2.4, 0x4a4040);
  // Glimmer Grotto mouth in the southern cliffs
  const grY = siteH[13];
  for (const sd of [-1, 1]) solidBox(ctx, -40 + sd * 3.6, grY - 1, 132, 2.6, 7, 3, 0x6a645c, { jitter: 0.12 });
  ctx.b.box(-40, grY + 5.4, 132, 9.6, 1.6, 3.2, 0x6a645c); ctx.b.box(-40, grY + 2.2, 133.6, 4.8, 4.6, 0.3, 0x0a0a12);
  w.addBox({ x: -40, z: 134, y0: grY - 2, y1: grY + 8, hx: 5, hz: 0.6, tag: 'solid' });
  // fen boardwalk + stepping stones to the island
  for (let i = 0; i < 4; i++) { const x = 109.5 + i * 2.2, z = 70 + (i % 2 ? 0.6 : -0.4), y = poolH[2] + 0.35; solidBox(ctx, x, y - 2, z, 1.2, 2, 1.2, PAL.stoneDark); }
  // camps: tents, fires, crates
  const camp = (x, z, yaw) => {
    const y = gy(x, z);
    ctx.b.prism(x + Math.cos(yaw) * 3, y, z - Math.sin(yaw) * 3, 3.2, 2.4, 3.4, 0x8a6a4a, { yaw }); w.addBox({ x: x + Math.cos(yaw) * 3, z: z - Math.sin(yaw) * 3, y0: y, y1: y + 2.2, hx: 1.6, hz: 1.7, yaw, tag: 'solid' });
    for (let i = 0; i < 3; i++) { const a = yaw + 1.6 + i * 0.6; ctx.b.box(x + Math.cos(a) * 2, y + 0.2, z + Math.sin(a) * 2, 1.6, 0.35, 0.35, PAL.bark, { yaw: -a }); }
    area.addEntity(new Brazier(game, area, { id: 'fire' + x, x, z, y, lit: true, scale: 0.8 }));
    crateStatic(ctx, x - Math.sin(yaw) * 3, y, z - Math.cos(yaw) * 3, 1, yaw);
    area.addEntity(new Breakable(game, area, { kind: 'jar', x: x - Math.sin(yaw) * 3 + 1.2, y, z: z - Math.cos(yaw) * 3 }));
    return y;
  };
  // road lamps (decorative, always lit) and signposts
  for (const [x, z] of [[-140, 1.5], [-112, -2], [-98, -30], [-90, -66], [-70, 9], [-52, 14], [-24, 22], [-34, -2], [-16, -28]]) {
    const y = gy(x, z) + 0.0; ctx.b.cyl(x, y, z, 0.07, 2.4, PAL.woodDark, 5); ctx.b.box(x, y + 2.45, z, 0.36, 0.06, 0.36, PAL.brassDark); ctx.g.box(x, y + 2.68, z, 0.26, 0.34, 0.26, 0xffd27a);
    w.addCyl({ x, z, r: 0.15, y0: y, y1: y + 2.8, tag: 'solid', camera: false });
    area.addEmitter({ x, y: y + 2.6, z, color: 0xffb060, intensity: 1.1, range: 7 });
  }
  area.addEntity(new Sign(game, area, { x: -101, z: -8, lines: ['North: the Old Glassworks.', 'East: Bellwether Fields, and beyond the ridge, Mirewillow Fen and the Cinderscar.', 'West: Kettlebrook.'] }));
  area.addEntity(new Sign(game, area, { x: -37, z: 10, lines: ['North-east: the old ridge pass (Hush-bound).', 'South-east: the low pass to Mirewillow Fen (Hush-bound).', 'South: Candle Hollow cliffs. Mind the thorns.'] }));
  area.addEntity(new Sign(game, area, { x: -80, z: -106, lines: ['THE OLD GLASSWORKS', 'Lenses, lamps and looking-glass for the Wardens of the Brackenmoor.', 'Scratched underneath: “Kiln Lamp on the roof. Mind the beetles.”'] }));

  // ---- foliage (instanced) ----
  const keepOut = SITES.map(([x, z, r]) => [x, z, r + 2]);
  const free = (x, z) => keepOut.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r) && pathDist(x, z) > 2.5 && POOLS.every(([px, pz, r]) => Math.hypot(x - px, z - pz) > r + 1) && Math.abs(x - 30) > 6;
  const T = { treeRound: [], treePine: [], treeDead: [] }, grass = [], wheat = [], heather = [], reeds = [], rocks = [], bushes = [];
  for (let i = 0; i < 2600; i++) {
    const x = -136 + rnd() * 272, z = -136 + rnd() * 272;
    if (!free(x, z)) continue;
    const y = gy(x, z), fen = inFen(x, z), cin = inCinder(x, z);
    const n = fbm(x * 0.025 - 4, z * 0.025 + 7, 2);
    if (cin) { if (n > 0.55 && T.treeDead.length < 50) T.treeDead.push({ x, y, z, s: 1 + rnd() * 0.6, yaw: rnd() * 6 }); else if (rnd() < 0.12 && rocks.length < 160) rocks.push({ x, y, z, s: 0.6 + rnd() * 1.3, yaw: rnd() * 6, color: 0x4a4444 }); continue; }
    if (fen) { if (n > 0.6 && T.treeRound.length < 160) T.treeRound.push({ x, y, z, s: 0.9 + rnd() * 0.5, yaw: rnd() * 6, color: 0x5a7a3a }); else if (reeds.length < 260 && rnd() < 0.45) reeds.push({ x, y, z, s: 0.8 + rnd() * 0.6, yaw: rnd() * 6 }); else if (grass.length < 1300) grass.push({ x, y, z, s: 0.8 + rnd() * 0.6, yaw: rnd() * 6, color: 0xc8d8a0 }); continue; }
    if (n > 0.64 && T.treePine.length + T.treeRound.length < 230) (y > 8 ? T.treePine : T.treeRound).push({ x, y, z, s: 1.0 + rnd() * 0.8, yaw: rnd() * 6, color: y > 8 ? PINE[i % 3] : LEAF[i % 4] });
    else if (n < 0.36 && heather.length < 320) heather.push({ x, y, z, s: 0.8 + rnd() * 0.8, yaw: rnd() * 6 });
    else if (rnd() < 0.05 && bushes.length < 120) bushes.push({ x, y, z, s: 0.8 + rnd() * 0.7, yaw: rnd() * 6, color: LEAF[i % 4] });
    else if (rnd() < 0.04 && rocks.length < 160) rocks.push({ x, y, z, s: 0.5 + rnd() * 1.1, yaw: rnd() * 6, color: rnd() < 0.5 ? PAL.stone : PAL.stoneDark });
    else if (grass.length < 1300) grass.push({ x, y, z, s: 0.8 + rnd() * 0.7, yaw: rnd() * 6 });
  }
  for (const [cx, cz, r] of [[-20, 52, 13], [-38, 82, 11]]) for (let i = 0; i < 150; i++) { const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * r, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; if (pathDist(x, z) < 2) continue; wheat.push({ x, y: gy(x, z), z, s: 1.3 + rnd() * 0.4, yaw: rnd() * 6, color: 0xf0d070 }); }
  // pines on the ridges and the outer hills
  for (let i = 0; i < 160; i++) { const edge = rnd() < 0.5; const x = edge ? (rnd() < 0.5 ? -1 : 1) * (128 + rnd() * 30) : 30 + (rnd() - 0.5) * 16, z = edge ? -150 + rnd() * 300 : -150 + rnd() * 300; if (!edge && (Math.abs(z - 62) < 14 || Math.abs(z + 45) < 14)) continue; if (Math.abs(z) < 12 && x < -120) continue; T.treePine.push({ x, y: gy(x, z), z, s: 1.3 + rnd(), yaw: rnd() * 6, color: PINE[i % 3] }); }
  for (let i = 0; i < 90; i++) { const x = -150 + rnd() * 300, z = (rnd() < 0.5 ? -1 : 1) * (130 + rnd() * 25); T.treePine.push({ x, y: gy(x, z), z, s: 1.3 + rnd(), yaw: rnd() * 6, color: PINE[i % 3] }); }
  for (let i = 0; i < POOLS.length; i++) { const [px, pz, r] = POOLS[i]; const rd = []; for (let k = 0; k < 18; k++) { const a = rnd() * 6.283, rr = r + 0.5 + rnd() * 1.5; rd.push({ x: px + Math.cos(a) * rr, y: poolH[i] - 0.4, z: pz + Math.sin(a) * rr, s: 0.9 + rnd() * 0.5, yaw: rnd() * 6 }); } reeds.push(...rd); }
  const solidTree = (t) => { if (Math.abs(t.x) < 140 && Math.abs(t.z) < 140) w.addCyl({ x: t.x, z: t.z, r: 0.35 * t.s, y0: t.y - 1, y1: t.y + 4 * t.s, tag: 'solid' }); };
  for (const k of ['treeRound', 'treePine', 'treeDead']) scatter(area, k, T[k], { cast: true, collide: solidTree });
  scatter(area, 'grass', grass); scatter(area, 'grass', wheat); scatter(area, 'heather', heather); scatter(area, 'reed', reeds); scatter(area, 'bush', bushes, { cast: true });
  scatter(area, 'rock', rocks, { cast: true, collide: (r) => w.addCyl({ x: r.x, z: r.z, r: r.s * 1.0, y0: r.y - 1, y1: r.y + r.s * 0.75, tag: 'solid' }) });

  // ---- entities: lamp posts, hazards, collectibles ----
  for (const [id, x, z, yaw] of [['road', -126, 6, 0], ['glass', -76, -102, Math.PI], ['fields', -28, 26, 0.6], ['fen', 68, 82, -0.8], ['cinder', 68, -68, 2.4]]) area.addEntity(new LampPost(game, area, { id, x, z, y: gy(x, z), yaw }));
  const deep1 = area.addEntity(new HushZone(game, area, { x: 30, z: 62, y: gy(30, 62), hx: 3.2, hz: 10.6, deep: true, clearedBy: 'dh1Gone', height: 12 }));
  const deep2 = area.addEntity(new HushZone(game, area, { x: 30, z: -45, y: gy(30, -45), hx: 3.2, hz: 10.6, deep: true, clearedBy: 'dh2Gone', height: 12 }));
  for (const [x, z, r, night] of [[-20, -78, 6], [-110, 64, 5], [6, 100, 6], [90, 64, 5], [74, -84, 6], [120, -40, 5], [-62, 0, 5, true], [60, 112, 5, true], [-100, 100, 5, true]]) {
    area.addEntity(new HushZone(game, area, { x, z, y: gy(x, z), r, night: !!night, height: 4 }));
    const a = rnd() * 6.283; const mx = x + Math.cos(a) * (r + 3), mz = z + Math.sin(a) * (r + 3);
    area.addEntity(new Glowmoss(game, area, { x: mx, y: gy(mx, mz), z: mz }));
  }
  for (const [x, z] of [[-60, 40], [-120, -40], [10, -100], [50, 40], [120, 100], [60, -120], [-30, -120], [-130, 110]]) area.addEntity(new Glowmoss(game, area, { x, y: gy(x, z), z }));
  for (const [x, z] of [[60, 98], [-30, 70], [-110, 20], [110, 110]]) area.addEntity(new Fireflies(game, area, { x, y: gy(x, z), z, n: 6 }));
  area.addEntity(new Starmote(game, area, { id: 'sm_windmill', x: -17.6, y: wmY + 1.0, z: 43.6, sneakOnly: true }));
  area.addEntity(new Starmote(game, area, { id: 'sm_fen', x: 118, y: poolH[2] + 1.5, z: 70 }));
  area.addEntity(new Starmote(game, area, { id: 'sm_cinder', x: 120, y: mY + 5.2 + 1.0, z: -70 }));
  area.addEntity(new Chest(game, area, { id: 'mc_tower', x: -115, y: wtY + 7, z: 59.5, yaw: Math.PI, contents: { bits: 30 } }));
  if (!f.catCarry && !f.catHome) area.addEntity(new Cat(game, area, { mode: 'wild', nightOnly: true, x: -34, z: 78 }));
  // dungeon doors and the grotto
  area.addEntity(new Exit(game, area, { x: -85, y: gwY, z: -112.8, r: 2.4, prompt: 'Enter', to: 'G1', spawn: 'entry' }));
  const conThorns = area.addEntity(new Thorns(game, area, { id: 'conThorns', x: 100, y: cvY, z: 106.9, w: 5, h: 3.6, persist: 'conThorns' }));
  area.addEntity(new Exit(game, area, { x: 100, y: cvY, z: 107.4, r: 2.2, prompt: 'Enter', to: 'C1', spawn: 'entry', enabled: () => conThorns.burnt }));
  area.addEntity(new Exit(game, area, { x: 100, y: spY, z: -102.2, r: 2.4, prompt: 'Enter', to: 'S1', spawn: 'entry' }));
  const grThorns = area.addEntity(new Thorns(game, area, { id: 'grottoThorns', x: -40, y: grY, z: 131.2, w: 4.6, h: 4.2, persist: 'grottoThorns' }));
  area.addEntity(new Exit(game, area, { x: -40, z: 132.6, hx: 2.2, hz: 0.8, to: 'grotto', spawn: 'entry', enabled: () => grThorns.burnt }));
  area.addEntity(new Exit(game, area, { x: -146, z: 0, hx: 2, hz: 7, to: 'village', spawn: 'road' }));
  for (const [x, z, line] of [[100, 101, 'Thorns, all over the door! A flare won’t cut it. We need a hot, sharp light.'], [-40, 126, 'There’s a cave behind those thorns. I can feel little lights in there…']]) {
    area.addTrigger({ x, z, r: 5, enabled: () => !(x > 0 ? conThorns.burnt : grThorns.burnt) && !st.items.focus, onEnter: () => game.hud.subtitle('Wick', line, 4) });
  }

  // ---- enemies ----
  const E = (type, x, z, extra) => spawnEnemy(game, area, { type, x, z, ...extra });
  camp(-55, -55, 0.4); E('hushling', -52, -50); E('hushling', -58, -52); E('hushling', -54, -60);
  area.addEntity(new Chest(game, area, { id: 'mc_campA', x: -60, z: -58, yaw: 0.8, contents: { bits: 25 } }));
  camp(-75, 80, 2.2); E('hushling', -72, 76); E('hushling', -79, 84); E('wisp', -70, 86);
  area.addEntity(new Chest(game, area, { id: 'mc_campB', x: -80, z: 76, yaw: 2.2, contents: { bits: 25 } }));
  camp(75, 35, -1.2); E('thornrat', 72, 32); E('thornrat', 78, 38); E('thornrat', 74, 40);
  area.addEntity(new Chest(game, area, { id: 'mc_campC', x: 80, z: 31, yaw: -1.2, contents: { bits: 30 } }));
  camp(55, -100, 1.0); E('sentinel', 58, -96); E('wisp', 50, -104); E('wisp', 60, -106);
  area.addEntity(new Chest(game, area, { id: 'mc_campD', x: 52, z: -95, yaw: 1.0, contents: { bits: 40 } }));
  for (const [t, x, z] of [['hushling', -100, -60], ['hushling', -20, -64], ['hushling', -60, 104], ['hushling', 4, 84], ['beetle', -70, -104], ['beetle', -98, -102], ['thornrat', 100, 84], ['thornrat', 112, 52], ['wisp', 110, -56], ['wisp', 84, -34], ['hushling', 96, -80], ['mothling', -24, -82], ['mothling', -18, -84], ['mothling', 88, 60]]) E(t, x, z);
  // extra roamers after dark
  let nightGroup = [];
  const nightSpots = [['hushling', -90, 20], ['hushling', -50, 60], ['mothling', -64, 4], ['mothling', -60, 6], ['hushling', 0, -20], ['mothling', 60, 108], ['hushling', 90, -20], ['mothling', -100, 98]];
  const syncNight = () => {
    const night = game.daynight.isNight();
    if (night && !nightGroup.length) nightGroup = nightSpots.map(([t, x, z]) => E(t, x, z, { night: true }));
    else if (!night && nightGroup.length) { for (const e of nightGroup) if (!e.dead) { game.fx.shadowPuff(e.pos.x, e.pos.y + 0.4, e.pos.z, 8); e.remove = true; } nightGroup = []; }
  };
  syncNight();
  let nightT = 0; area.updaters.push((dt) => { nightT -= dt; if (nightT <= 0) { nightT = 3; syncNight(); } });

  // ---- spawns, map, hints ----
  area.spawns = {
    start: { x: -136, y: gy(-136, 0), z: 0, yaw: Math.PI / 2 },
    road: { x: -136, y: gy(-136, 0), z: 0, yaw: Math.PI / 2 },
    glassworksDoor: { x: -85, y: gy(-85, -108), z: -108, yaw: 0 },
    conservatoryDoor: { x: 100, y: gy(100, 102.5), z: 102.5, yaw: Math.PI },
    spireDoor: { x: 100, y: gy(100, -97), z: -97, yaw: 0 },
    grottoDoor: { x: -40, y: gy(-40, 126), z: 126, yaw: Math.PI },
    ...area.spawns,
  };
  // Death returns you to the last lamp post you lit or rested at (posts set the checkpoint themselves).
  area.checkpoint = null;
  const circle = (x, z, r, n = 14) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.283) * r, z + Math.sin(i / n * 6.283) * r]);
  area.map = {
    kind: 'world', bounds: [-150, -142, 142, 142],
    shapes: [
      { poly: true, pts: [[32, 4], [140, 4], [140, 140], [32, 140]], fill: 'rgba(70,120,100,.25)' },
      { poly: true, pts: [[32, 0], [140, 0], [140, -140], [32, -140]], fill: 'rgba(70,50,50,.25)' },
      { poly: true, pts: [[-140, -140], [28, -140], [28, 140], [-140, 140]], fill: 'rgba(120,150,70,.18)' },
      ...POOLS.map(([x, z, r]) => ({ poly: true, pts: circle(x, z, r), fill: 'rgba(60,110,130,.5)' })),
      { line: true, pts: [[30, -140], [30, 52]], stroke: '#6a4a2a', w: 6 }, { line: true, pts: [[30, 72], [30, 140]], stroke: '#6a4a2a', w: 6 }, { line: true, pts: [[30, -35], [30, 52]], stroke: '#6a4a2a', w: 6 },
      { line: true, pts: [[30, 2], [140, 2]], stroke: '#6a4a2a', w: 6 },
      ...ROADS.map((p) => ({ line: true, pts: p, stroke: 'rgba(120,80,40,.75)', w: 3, dash: [6, 4] })),
      { poly: true, pts: [[-100, -130], [-70, -130], [-70, -114], [-100, -114]], fill: 'rgba(150,70,50,.6)', stroke: '#4a3218' },
      { poly: true, pts: circle(100, 118, 11), fill: 'rgba(140,200,180,.6)', stroke: '#4a3218' },
      { poly: true, pts: circle(100, -112, 9, 6), fill: 'rgba(60,50,80,.7)', stroke: '#4a3218' },
    ],
    labels: [{ x: -60, z: -24, text: 'Bellwether Fields' }, { x: 88, z: 74, text: 'Mirewillow Fen' }, { x: 88, z: -52, text: 'The Cinderscar' }, { x: -122, z: -10, text: 'West Road' }, { x: -20, z: 54, text: 'Old windmill' }],
    marks: [
      { x: -148, z: 0, kind: 'village', label: 'Kettlebrook' },
      ...[['road', -126, 6], ['glass', -76, -102], ['fields', -28, 26], ['fen', 68, 82], ['cinder', 68, -68]].map(([id, x, z]) => ({ x, z, kind: 'post', lit: (g) => g.state.litPosts.includes(id) })),
      { x: -85, z: -122, kind: 'dungeon', label: 'Old Glassworks', lit: (g) => !!g.state.flags.gl1 },
      { x: 100, z: 118, kind: 'dungeon', label: 'Conservatory', lit: (g) => !!g.state.flags.gl2 },
      { x: 100, z: -112, kind: 'dungeon', label: 'Hollow Spire', lit: (g) => !!g.state.flags.ending },
      { x: 30, z: 62, kind: 'hush', label: 'Deep Hush', show: (g) => !g.state.flags.dh1Gone },
      { x: 30, z: -45, kind: 'hush', label: 'Deep Hush', show: (g) => !g.state.flags.dh2Gone },
      { x: -40, z: 128, kind: 'grotto', label: 'Candle Hollow', show: (g) => !!g.state.flags.grottoThorns || !!g.state.visited.grotto },
      ...[[-55, -55], [-75, 80], [75, 35], [55, -100]].map(([x, z]) => ({ x, z, kind: 'camp' })),
    ],
    legend: (g) => `<p>Deep Hush walls block the two ridge passes until a Great Lamp is relit.${g.state.flags.dh1Gone ? ' The southern pass is open.' : ''}${g.state.flags.dh2Gone ? ' The northern pass is open.' : ''}</p>`,
  };

  // ---- story beats on arrival ----
  const recede = (zone, flag, lines) => game.cutsceneRunner.play(async (cs) => {
    // look east along the pass, at the wall face-on, from above the fields' surface
    const x = zone.x, z = zone.z, y = zone.y;
    const camAt = (dx, up, dz) => { const cx = x + dx, cz = z + dz; return [cx, Math.max(y + up, height(cx, cz) + 4), cz]; };
    // the far Great Lamp's warmth reaching the pass (one pooled light while the scene plays)
    const glow = { x: x - 8, y: y + 7, z, color: 0xffc888, intensity: 0, range: 40, on: true };
    area.emitters.push(glow);
    const ramp = (dt) => { glow.intensity = Math.min(36, glow.intensity + dt * 14); };
    area.updaters.push(ramp);
    cs.onEnd(() => { const i = area.emitters.indexOf(glow); if (i >= 0) area.emitters.splice(i, 1); const j = area.updaters.indexOf(ramp); if (j >= 0) area.updaters.splice(j, 1); });
    await cs.cam(camAt(-26, 10, 3), [x, y + 3, z], 0);
    await cs.wait(1.0);
    cs.sfx('rumble'); cs.shake(0.25);
    zone.clear();
    await cs.cam(camAt(-15, 6, 2), [x + 6, y + 2, z], 4.5);
    f[flag] = true;
    await cs.say(lines);
    game.audio.music.stinger('quest');
  });
  area.onEnter = () => {
    if (f.gl1 && !f.dh1Gone) recede(deep1, 'dh1Gone', [{ who: 'Wick', text: 'Rowan, look! The Deep Hush in the southern pass — it’s going thin, like breath on a window!' }, { who: 'Wick', text: 'The Kiln Lamp did that. The way to Mirewillow Fen is open. The Conservatory’s out there somewhere, all glass and green.' }]);
    else if (f.gl2 && !f.dh2Gone) recede(deep2, 'dh2Gone', [{ who: 'Wick', text: 'The northern pass! It’s clearing! Two Great Lamps burning, and the Hush can’t hold the ridge any more.' }, { who: 'Wick', text: 'That’s the Cinderscar beyond. And the Spire… she’ll be at the top. I just know it.' }]);
    else if (!f.moorSeen) { f.moorSeen = true; setTimeout(() => { if (game.area === area && !game.cutscene) game.hud.subtitle('Wick', 'The Brackenmoor! See that chimney to the north? That’s the Old Glassworks. Follow the road north from the crossroads.', 6); }, 1500); }
  };
}

function mergeGeos(geos) {
  let n = 0; for (const g of geos) n += g.index ? g.index.count : g.attributes.position.count;
  const pos = new Float32Array(n * 3); let o = 0;
  for (const g0 of geos) { const g = g0.index ? g0.toNonIndexed() : g0; pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; g0.dispose(); if (g !== g0) g.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.computeBoundingSphere();
  return out;
}

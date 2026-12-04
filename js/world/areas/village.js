// Kettlebrook: the cliff-top hub. Six villagers, Bram's shop, Hollis's bakery, Ines's observatory,
// Fenwick's pond, Dace's watch post on the West Road, Maud's statue in the square, and the six
// small lamps of Tobin's Lamp Run.
import * as THREE from 'three';
import { PAL, solidBox, stairs, ladder, rock, fence, house, barrel, crateStatic, pillar } from '../kit.js';
import { Heightfield } from '../collision.js';
import { fbm, smoothstep, lerp, distToSegment } from '../../core/math.js';
import { waterMaterial, textTexture } from '../materials.js';
import { buildVista } from '../vista.js';
import { scatter, LEAF, PINE } from '../scatter.js';
import { LampPost, SmallLamp, Starmote, Exit, Sign, Cat } from '../../entities/props.js';
import { NPC } from '../../entities/npc.js';
import { Fireflies, Breakable } from '../../entities/items.js';

const PATHS = [
  [[0, 47], [0, 30], [2, 14], [0, 0]],
  [[0, 0], [-9, -8], [-11, -12]],
  [[0, 0], [9, -8], [11, -12]],
  [[-9, -8], [-24, -10], [-56, -10]],
  [[0, 0], [0, -26], [6, -32]],
  [[0, 0], [-12, 8], [-16, 12]],
  [[0, 0], [12, 8], [17, 14]],
  [[2, 14], [-11, 22]],
  [[2, 14], [14, 26]],
];
const pathDist = (x, z) => { let d = 1e9; for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, distToSegment(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1])); return d; };
const POND = { x: -25, z: 12, r: 7 };
export const RACE_LAMPS = [[8, 9], [-15, 3], [-28, -14], [-1, -25], [27, -3], [9, 31]];

function height(x, z) {
  let h = 0;
  const town = x > -42 && x < 42 && z > -33 && z < 47;
  if (!town) h = (fbm(x * 0.05 + 3, z * 0.05 - 2, 3) - 0.5) * 2.5;
  const dp = Math.hypot(x - POND.x, z - POND.z);
  if (dp < POND.r + 2) h = lerp(-1.0, h, smoothstep(POND.r - 1.5, POND.r + 2, dp));
  if (z < -33) h += Math.min(5, (-33 - z) * 0.35) + Math.max(0, -40 - z) * 0.35;
  if (x < -42) { if (Math.abs(z + 10) < 5.5) h = (x + 42) * 0.25; else h += Math.min(5, (-42 - x) * 0.35) + Math.max(0, -50 - x) * 0.35; }
  if (x > 50 || z > 54) h = -60;
  return h;
}

export async function build(area) {
  const game = area.game, ctx = area.ctx, w = game.world, st = game.state, f = st.flags, rnd = area.rand;
  area.outdoor = true; area.fogNear = 50; area.fogFar = 260;
  area.terrainSurface = 'stepGrass';
  w.killY = -25;
  w.heightfield = new Heightfield(-100, -100, 200, 80, height);
  const gy = (x, z) => w.terrainHeight(x, z);
  area.terrainMesh(w.heightfield, (x, y, z, ny) => {
    if (ny < 0.72) return y < -20 ? 0x6a625a : y > 2 ? PAL.grassDark : PAL.stone;
    if (Math.hypot(x, z) < 11.5) return 0x9a9282;
    if (y < -0.55 && Math.hypot(x - POND.x, z - POND.z) < POND.r) return 0x5a4a3a;
    const pd = pathDist(x, z);
    if (pd < 1.7) return PAL.dirt;
    const v = fbm(x * 0.07 + 1, z * 0.07 - 3, 2);
    if (y > 3) return v > 0.5 ? PAL.grassDark : 0x5a7a40;
    return v > 0.62 ? PAL.grassLight : v < 0.38 ? 0x5f8c40 : PAL.grass;
  });
  // the square: curb ring, cobble pattern
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; ctx.b.box(Math.cos(a) * 11.6, 0.05, Math.sin(a) * 11.6, 2.7, 0.18, 0.5, PAL.stoneLight, { yaw: -a + Math.PI / 2 }); }
  for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, r = 3 + rnd() * 7.5; ctx.b.box(Math.cos(a) * r, 0.01, Math.sin(a) * r, 0.7, 0.02, 0.5, rnd() < 0.5 ? 0x8a8272 : 0xaaa292, { yaw: rnd() * 3 }); }

  // ---- boundaries: low stone walls along the cliff edges, hills to the north and west ----
  const wall = (x, z, hx, hz) => w.addBox({ x, z, y0: -8, y1: 30, hx, hz, tag: 'solid', camera: false });
  wall(48, 0, 1, 60); wall(0, 51, 50, 1); wall(0, -41, 50, 1); wall(-47, 22, 1, 30); wall(-47, -28, 1, 13);
  wall(-52, -16, 6, 1); wall(-52, -4, 6, 1); wall(-57, -10, 1, 7);
  for (let z = -36; z < 50; z += 3) ctx.b.boxB(46.3, gy(46, z) - 0.3, z + 1.5, 0.7, 1.0, 3.0, rnd() < 0.5 ? PAL.stone : PAL.stoneDark, { jitter: 0.1 });
  for (let x = -40; x < 46; x += 3) { if (Math.abs(x + 1.5) < 4) continue; ctx.b.boxB(x + 1.5, gy(x, 49) - 0.3, 49.3, 3.0, 1.0, 0.7, rnd() < 0.5 ? PAL.stone : PAL.stoneDark, { jitter: 0.1 }); }
  // gate down to the Ember Steps
  for (const sd of [-1, 1]) solidBox(ctx, sd * 3.4, -0.5, 47, 1.1, 5, 1.1, PAL.stoneLight);
  ctx.b.box(0, 4.9, 47, 8, 0.8, 1.3, PAL.stoneLight); ctx.b.prism(0, 5.3, 47, 8.6, 1.1, 1.7, PAL.roofRed, { yaw: Math.PI / 2 });
  // west road gate
  for (const z of [-15.2, -4.8]) pillar(ctx, -44, gy(-44, z) - 0.2, z, 0.45, 3.6, PAL.stone, PAL.stoneLight);
  ctx.b.box(-44, gy(-44, -10) + 3.6, -10, 0.5, 0.4, 10.8, PAL.woodDark);
  { const tex = textTexture('WEST ROAD · Brackenmoor', { w: 512, h: 64, font: 'bold 34px Georgia, serif', color: '#f4e2b8', bg: '#4e3320' }); tex.userData.owned = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.62), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(-43.7, gy(-44, -10) + 3.05, -10); m.rotation.y = Math.PI / 2; area.add(m); }

  // ---- buildings ----
  // Bram's shop (front faces east, toward the square)
  house(ctx, -15, 0, -12, 7, 6, 3.4, Math.PI / 2, PAL.plasterWarm, PAL.roofBlue, { lit: true });
  ctx.b.box(-11.3, 2.55, -12, 1.6, 0.1, 5, 0x3a6a9a, { roll: 0.35 });
  for (let i = 0; i < 5; i++) ctx.b.box(-11.25, 2.57, -14 + i, 1.62, 0.11, 0.5, 0xe8dcc0, { roll: 0.35 });
  crateStatic(ctx, -10.6, 0, -14.4, 0.9); crateStatic(ctx, -10.6, 0.9, -14.4, 0.7, 0.4); barrel(ctx, -10.8, 0, -9.4); barrel(ctx, -11.6, 0, -8.8, 0.85);
  { const tex = textTexture('Bram’s Sundries', { w: 512, h: 96, font: 'bold 54px Georgia, serif', color: '#3b2412', bg: '#e8c98a' }); tex.userData.owned = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(-11.45, 3.15, -12); m.rotation.y = Math.PI / 2; area.add(m); }
  // Hollis's bakery (front faces west) + oven tower with a ladder
  house(ctx, 15, 0, -12, 7, 6, 3.4, -Math.PI / 2, PAL.plaster, PAL.roofRed, { lit: true });
  solidBox(ctx, 15, -0.5, -17.3, 2.8, 5, 2.4, PAL.brick, { jitter: 0.08 });
  ctx.b.boxB(15.8, 4.5, -17.9, 0.6, 0.9, 0.6, PAL.brick); ctx.b.boxB(15.8, 5.4, -17.9, 0.75, 0.15, 0.75, PAL.stoneDark);
  ladder(ctx, 15, 0, -18.55, 4.5, Math.PI);
  ctx.b.box(11.2, 2.4, -12, 1.4, 0.1, 4.6, 0xb84a3a, { roll: -0.35 });
  for (let i = 0; i < 4; i++) ctx.b.box(11.15, 2.42, -13.7 + i * 1.15, 1.42, 0.11, 0.55, 0xf4ead0, { roll: -0.35 });
  crateStatic(ctx, 11.0, 0, -14.6, 0.8); for (let i = 0; i < 3; i++) ctx.b.ico(10.85 + i * 0.22, 0.88, -14.6, 0.14, 0xc8863a, { sx: 1.6, sy: 0.7 });
  { const tex = textTexture('Hollis · Bread & Buns', { w: 512, h: 96, font: 'bold 48px Georgia, serif', color: '#3b2412', bg: '#f4ead0' }); tex.userData.owned = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(11.45, 3.15, -12); m.rotation.y = -Math.PI / 2; area.add(m); }
  // chimney smoke from the bakery oven
  let smokeT = 0;
  area.updaters.push((dt) => { smokeT -= dt; if (smokeT <= 0) { smokeT = 0.35; game.fx.smoke(15.8, 5.7, -17.9, 1, 0x9a9090); } });
  // Ines's observatory platform
  solidBox(ctx, 26, -1, 14, 8, 4, 8, PAL.stoneLight, { jitter: 0.06 });
  stairs(ctx, 19.5, 0, 14, 2.8, 3, 5, PAL.stone, -Math.PI / 2);
  fence(ctx, 22.2, 10.2, 29.8, 10.2, () => 3, PAL.iron); fence(ctx, 29.8, 10.2, 29.8, 17.8, () => 3, PAL.iron); fence(ctx, 22.2, 17.8, 29.8, 17.8, () => 3, PAL.iron);
  fence(ctx, 22.2, 10.2, 22.2, 12.4, () => 3, PAL.iron); fence(ctx, 22.2, 15.6, 22.2, 17.8, () => 3, PAL.iron);
  solidBox(ctx, 28.2, 3, 16.2, 2.6, 2.2, 2.4, PAL.plaster); ctx.b.prism(28.2, 5.2, 16.2, 3.0, 1.0, 2.8, PAL.roofBlue);
  ctx.b.cyl(26.2, 3, 13.4, 0.1, 1.1, PAL.iron, 5); ctx.b.cyl(25.8, 3, 12.8, 0.06, 1.0, PAL.iron, 4, { roll: 0.3 }); ctx.b.cyl(26.6, 3, 12.8, 0.06, 1.0, PAL.iron, 4, { roll: -0.3 });
  ctx.b.cylT(26.2, 4.0, 13.4, 0.18, 0.3, 2.8, PAL.brass, 8, { roll: -0.9, yaw: 0.3 });
  w.addCyl({ x: 26.2, z: 13.4, r: 0.5, y0: 3, y1: 4.6, tag: 'solid' });
  // Fenwick's pond, jetty and bench
  { const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 0.6, 20).rotateX(-Math.PI / 2), waterMaterial(0x2a6a6a, 0x9ad8c8)); water.position.set(POND.x, -0.28, POND.z); area.add(water); }
  w.addWater({ x: POND.x, z: POND.z, hx: POND.r - 1, hz: POND.r - 1, y: -0.28, deep: false });
  solidBox(ctx, -19.5, -1.2, 9, 4.0, 1.1, 1.4, PAL.woodLight, { jitter: 0.12 });
  for (const [x, z] of [[-21.3, 8.4], [-21.3, 9.6], [-18, 8.4], [-18, 9.6]]) ctx.b.cyl(x, -1.2, z, 0.1, 1.1, PAL.woodDark, 5);
  ctx.b.boxB(-27, -0.45, 6.4, 1.1, 0.35, 2.6, PAL.wood, { yaw: 0.5 }); ctx.b.box(-27, -0.1, 6.4, 1.1, 0.1, 0.3, PAL.woodDark, { yaw: 0.5 });
  ctx.b.boxB(-16.6, 0, 12, 0.5, 0.45, 1.8, PAL.wood); ctx.b.boxB(-16.25, 0.45, 12, 0.1, 0.5, 1.8, PAL.wood);
  w.addBox({ x: -16.5, z: 12, y0: 0, y1: 0.5, hx: 0.3, hz: 0.9, tag: 'solid' });
  // well in the square's south-west corner
  ctx.b.cylT(-7, 0, 9, 1.0, 1.05, 0.8, PAL.stone, 10); ctx.b.cyl(-7, 0.75, 9, 0.85, 0.06, 0x1a2a3a, 10);
  for (const sd of [-1, 1]) ctx.b.boxB(-7 + sd * 0.95, 0.8, 9, 0.14, 1.5, 0.14, PAL.woodDark);
  ctx.b.prism(-7, 2.3, 9, 2.4, 0.7, 1.4, PAL.roofRed); ctx.b.box(-7, 1.9, 9, 1.9, 0.08, 0.08, PAL.woodDark);
  ctx.b.cylT(-6.4, 1.2, 9, 0.18, 0.15, 0.3, PAL.wood, 6);
  w.addCyl({ x: -7, z: 9, r: 1.1, y0: 0, y1: 3.1, tag: 'solid' });
  // statue plinth (Maud stands on it while she is hushed)
  solidBox(ctx, 0, -0.5, -1, 1.8, 1.2, 1.8, PAL.stoneLight);
  ctx.b.box(0, 0.25, -0.08, 1.0, 0.3, 0.05, PAL.brass);
  // Dace's watch booth by the West Road
  solidBox(ctx, -40, -0.5, -1.5, 2.2, 3.0, 2.2, PAL.woodLight); ctx.b.prism(-40, 2.5, -1.5, 2.8, 1.1, 2.8, PAL.roofGreen);
  ctx.b.box(-38.88, 1.4, -1.5, 0.05, 0.8, 1.0, 0x40506a);
  // cottages
  house(ctx, -17, 0, 24, 6, 5, 3, Math.PI / 2, PAL.plaster, PAL.roofRed, { lit: true });
  house(ctx, 16, 0, 30, 6, 5, 3.2, Math.PI, PAL.plasterWarm, PAL.roofGreen, { lit: true });
  house(ctx, -28, 0, -24, 6, 5, 3, 0, PAL.plaster, PAL.roofRed, { lit: true });
  house(ctx, 12, 0, -30, 6, 5, 3.2, 0, PAL.plasterWarm, PAL.roofBlue, { lit: true });
  house(ctx, 32, 0, -14, 5, 6, 3, -Math.PI / 2, PAL.plaster, PAL.roofRed, { lit: true });
  house(ctx, 34, 0, 30, 6, 5, 3, -Math.PI / 2, PAL.plasterWarm, PAL.roofBlue, { lit: true });
  // fences and clutter
  fence(ctx, -21, 19.5, -12.5, 19.5, gy); fence(ctx, -21, 19.5, -21, 28.5, gy);
  fence(ctx, 12, 26.5, 20, 26.5, gy);
  barrel(ctx, -25.2, 0, -20.8); crateStatic(ctx, 8.4, 0, -27.1, 1, 0.3); crateStatic(ctx, 29, 0, -9.6, 0.9);
  // the lamplighter's cottage note
  area.addEntity(new Sign(game, area, { x: -13.4, z: 22.6, yaw: Math.PI / 2, lines: ['A note is pinned to the door of the lamplighter’s cottage.', '“Rowan — oil in the blue tin, cocoa in the red tin. Do NOT mix them up again. — M.”', (g) => g.state.flags.ending ? 'Someone has added underneath, in fresh ink: “Well done, love.”' : 'Wick: “We’ll bring her home, Rowan. Then cocoa. From the RED tin.”'] }));
  area.addEntity(new Sign(game, area, { x: -4.6, z: 5.2, yaw: Math.PI / 4, lines: [
    'KETTLEBROOK NOTICE BOARD',
    '• Lost: one orange cat, answers to Saffron (does not answer). Glowing collar. — Hollis',
    '• Lamp oil, tonics, odds & ends at Bram’s. No credit. Some credit. Ask.',
    (g) => g.state.flags.ending ? '• DAWN FESTIVAL tonight in the square! Bring a lantern. — the village' : '• By order of the Watch: nobody goes past the West Road gate after dark. Except the lamplighter. — Dace',
  ] }));
  area.addEntity(new Sign(game, area, { x: -40.5, z: -15.8, yaw: Math.PI / 2, lines: ['West: the West Road, down to the Brackenmoor.', 'South: the Ember Steps and the Lookout.', 'Mind the Hush. Keep your lamp lit. — Dace, the Watch'] }));
  for (const [kind, x, z] of [['crate', -12.3, -15.6], ['jar', -12.0, -8.6], ['jar', 12.2, -8.5], ['jar', 12.5, -8.0], ['crate', 9.8, -27.8], ['jar', -38.6, 0.4]]) area.addEntity(new Breakable(game, area, { kind, x, y: 0, z }));

  // ---- foliage (instanced) ----
  const keep = [[0, 0, 13], [-15, -12, 6.5], [15, -13, 7.5], [26, 14, 7], [POND.x, POND.z, POND.r + 1.5], [-40, -6, 6], [-17, 24, 5], [16, 30, 5], [-28, -24, 5], [12, -30, 5], [32, -14, 5], [34, 30, 5], [0, 44, 6], [-7, 9, 2]];
  const free = (x, z, pad = 0) => keep.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r + pad) && pathDist(x, z) > 2.2 + pad;
  const trees = { treeRound: [], treePine: [] }, grass = [], flowers = [], bushes = [], reeds = [];
  const inBounds = (x, z) => x > -45 && x < 45 && z > -40 && z < 48;
  for (let i = 0; i < 260 && (trees.treeRound.length + trees.treePine.length) < 70; i++) {
    const x = -44 + rnd() * 88, z = -39 + rnd() * 86;
    if (!free(x, z, 1.5)) continue;
    const edge = Math.abs(x) > 30 || z < -24 || z > 36;
    if (!edge && rnd() < 0.75) continue;
    const pine = z < -20 || rnd() < 0.3;
    (pine ? trees.treePine : trees.treeRound).push({ x, y: gy(x, z), z, s: 1.0 + rnd() * 0.6, yaw: rnd() * 6, color: (pine ? PINE : LEAF)[Math.floor(rnd() * 4) % (pine ? 3 : 4)] });
  }
  // a wooded ridge behind the village (north and west)
  for (let i = 0; i < 60; i++) { const x = -90 + rnd() * 180, z = -45 - rnd() * 40; trees.treePine.push({ x, y: gy(x, z), z, s: 1.3 + rnd() * 0.8, yaw: rnd() * 6, color: PINE[i % 3] }); }
  for (let i = 0; i < 40; i++) { const x = -50 - rnd() * 40, z = -40 + rnd() * 90; if (Math.abs(z + 10) < 9) continue; trees.treePine.push({ x, y: gy(x, z), z, s: 1.3 + rnd() * 0.8, yaw: rnd() * 6, color: PINE[i % 3] }); }
  for (const k of ['treeRound', 'treePine']) scatter(area, k, trees[k], { cast: true, collide: (t) => { if (inBounds(t.x, t.z)) w.addCyl({ x: t.x, z: t.z, r: 0.35 * t.s, y0: t.y - 1, y1: t.y + 4 * t.s, tag: 'solid' }); } });
  for (let i = 0; i < 900 && grass.length < 420; i++) { const x = -45 + rnd() * 90, z = -40 + rnd() * 88; if (Math.hypot(x, z) < 12 || pathDist(x, z) < 1.6 || Math.hypot(x - POND.x, z - POND.z) < POND.r) continue; grass.push({ x, y: gy(x, z), z, s: 0.8 + rnd() * 0.7, yaw: rnd() * 6 }); }
  const FL = [0xf0e070, 0xe07090, 0xa080e0, 0xffffff, 0xf09040];
  for (let i = 0; i < 400 && flowers.length < 140; i++) { const x = -45 + rnd() * 90, z = -40 + rnd() * 88; if (!free(x, z, -1)) continue; flowers.push({ x, y: gy(x, z), z, s: 0.9 + rnd() * 0.5, yaw: rnd() * 6, color: FL[Math.floor(rnd() * FL.length)] }); }
  for (let i = 0; i < 200 && bushes.length < 40; i++) { const x = -44 + rnd() * 88, z = -38 + rnd() * 84; if (!free(x, z, 0.5)) continue; bushes.push({ x, y: gy(x, z), z, s: 0.8 + rnd() * 0.6, yaw: rnd() * 6, color: LEAF[i % 4] }); }
  for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI * 2, r = POND.r - 0.3 + rnd() * 1.4; reeds.push({ x: POND.x + Math.cos(a) * r, y: -0.7, z: POND.z + Math.sin(a) * r, s: 0.8 + rnd() * 0.5, yaw: rnd() * 6 }); }
  scatter(area, 'grass', grass); scatter(area, 'flower', flowers); scatter(area, 'bush', bushes, { cast: true }); scatter(area, 'reed', reeds);
  for (let i = 0; i < 18; i++) { const x = -44 + rnd() * 88, z = -38 + rnd() * 84; if (!free(x, z, 0.5)) continue; rock(ctx, x, gy(x, z), z, 0.5 + rnd() * 0.6, rnd() < 0.5 ? PAL.stone : PAL.stoneDark, rnd); }

  // distant moor below the cliffs
  buildVista(area, { x0: 52, z0: -300, size: 600, y: -72, dir: [1, 0], seed: 11 });
  buildVista(area, { x0: -300, z0: 56, size: 352, y: -72, dir: [0, 1], seed: 12, landmarks: false, trees: 60 });

  // ---- entities ----
  area.addEntity(new LampPost(game, area, { id: 'square', x: 5, y: 0, z: 4.5, yaw: Math.PI / 4 }));
  const lamps = RACE_LAMPS.map(([x, z], i) => area.addEntity(new SmallLamp(game, area, { id: 'rl' + i, x, z, y: gy(x, z) })));
  area.addEntity(new Starmote(game, area, { id: 'sm_bakery', x: 14.6, y: 5.4, z: -16.9 }));
  area.addEntity(new Starmote(game, area, { id: 'sm_well', x: -5.4, y: 1.0, z: 10.6, sneakOnly: true }));
  area.addEntity(new Starmote(game, area, { id: 'sm_observe', x: 28.8, y: 4.0, z: 11.2, nightOnly: true }));
  area.addEntity(new Fireflies(game, area, { x: POND.x, y: 0, z: POND.z, n: 7 }));
  area.addEntity(new Fireflies(game, area, { x: 22, y: 0, z: -24, n: 5 }));

  const npcs = {};
  npcs.bram = area.addEntity(new NPC(game, area, { id: 'bram', x: -10.4, y: 0, z: -12, yaw: Math.PI / 2 }));
  npcs.hollis = area.addEntity(new NPC(game, area, { id: 'hollis', x: 10.4, y: 0, z: -12, yaw: -Math.PI / 2 }));
  npcs.ines = area.addEntity(new NPC(game, area, { id: 'ines', x: 23.4, y: 3, z: 14, yaw: -Math.PI / 2 }));
  npcs.tobin = area.addEntity(new NPC(game, area, { id: 'tobin', x: -6.5, y: 0, z: -4.5, yaw: 2.3 }));
  npcs.fenwick = area.addEntity(new NPC(game, area, { id: 'fenwick', x: -16.7, y: 0.27, z: 12, yaw: -Math.PI / 2, sit: true }));
  npcs.dace = area.addEntity(new NPC(game, area, { id: 'dace', x: -38, y: 0, z: -7.4, yaw: Math.PI / 2 }));
  if (!f.ending) {
    npcs.maud = area.addEntity(new NPC(game, area, { id: 'maud', x: 0, y: 0.7, z: -1, yaw: Math.PI / 2, noTalk: true, hushed: true, pose: (r) => { r.armR.rotation.set(-2.2, 0, -0.3); } }));
    area.addInteract({ pos: npcs.maud.pos, radius: 2.2, height: 3, label: 'Look', action: () => game.talkTo('maud', null) });
  } else {
    npcs.maud = area.addEntity(new NPC(game, area, { id: 'maud', x: 2.2, y: 0, z: -2.6, yaw: 2.6 }));
    // dawn festival bunting
    for (let k = 0; k < 4; k++) {
      const a0 = k * Math.PI / 2 + 0.4, a1 = a0 + Math.PI / 2;
      for (let i = 0; i <= 10; i++) { const t = i / 10, a = a0 + (a1 - a0) * t, sag = Math.sin(t * Math.PI) * 0.8; ctx.b.prism(Math.cos(a) * 11.4, 4.2 - sag, Math.sin(a) * 11.4, 0.4, 0.45, 0.06, [0xe05a3a, 0xf0c040, 0x4a8ad0, 0x6ab04a][i % 4], { yaw: -a, pitch: Math.PI }); }
      ctx.b.cyl(Math.cos(a0) * 11.4, 0, Math.sin(a0) * 11.4, 0.08, 4.4, PAL.woodDark, 5);
    }
  }
  area.npcs = npcs;
  // Saffron: carried in from the fields, or back home on the bakery step
  let homeCat = null;
  const placeHomeCat = () => { homeCat = area.addEntity(new Cat(game, area, { mode: 'home', x: 11.6, y: 0, z: -9.6 })); };
  if (f.catHome) placeHomeCat();
  area.updaters.push(() => { if (f.catHome && !homeCat) placeHomeCat(); });

  // ---- exits ----
  area.addEntity(new Exit(game, area, { x: 0, z: 48.6, hx: 3, hz: 1.2, to: 'lookout', spawn: 'gate' }));
  area.addEntity(new Exit(game, area, { x: -53, z: -10, hx: 1.2, hz: 5, to: 'moor', spawn: 'road' }));

  // ---- Tobin's Lamp Run ----
  area.startRace = () => {
    if (game.race && game.race.active) return;
    for (const l of lamps) l.setLit(false);
    const limit = st.flags.ending ? 75 : 75;
    const race = game.race = {
      active: true, lit: 0,
      onLit: () => {
        race.lit++;
        game.audio.music.stinger('lamp');
        if (race.lit >= lamps.length) finish(true);
        else game.hud.toast(`${race.lit} / ${lamps.length}`);
      },
    };
    game.timer = { left: limit, label: '⏱', onEnd: () => finish(false) };
    game.hud.toast('Go! Flare all six lamps!');
    game.audio.sfx('bell');
    game.tip('race');
  };
  const finish = async (won) => {
    if (!game.race) return;
    game.race.active = false; game.timer = null;
    for (const l of lamps) if (!l.lit) l.setLit(true);
    if (won) {
      game.audio.music.stinger('solved');
      const first = !st.shards.includes('sh_tobin');
      await game.dialogue.run([{ who: 'Tobin', text: first ? 'No WAY. That was… fine. That was very fine. Here — Maud gave me this for being brave once. I think it’s yours now.' : 'Again?! Fine. FINE. Have some bits. I’m going to practise.' }]);
      if (first) await game.giveShard('sh_tobin'); else { st.bits += 10; game.audio.sfx('coin'); game.hud.toast('10 brass bits'); }
    } else {
      game.audio.sfx('fizzle');
      game.hud.subtitle('Tobin', 'TIME! Ha! Seventy-five! Talk to me if you want another go.', 4);
    }
    game.race = null;
    game.saveGame('auto');
  };

  // ---- spawns, map, hints ----
  area.spawns = {
    start: { x: 0, y: 0, z: 42, yaw: Math.PI },
    gate: { x: 0, y: 0, z: 42, yaw: Math.PI },
    road: { x: -46.5, y: gy(-46.5, -10), z: -10, yaw: Math.PI / 2 },
    ...area.spawns,
  };
  area.checkpoint = st.litPosts.includes('square') ? 'post_square' : 'gate';
  area.titleCam = { x: 2, y: 0, z: 0, r: 20, h: 7, a0: 0.5, sweep: 0.5, ly: 2 };
  area.map = {
    kind: 'world', bounds: [-56, -44, 50, 54],
    shapes: [
      { poly: true, pts: [[-46, -40], [47, -40], [47, 50], [-46, 50]], fill: 'rgba(110,150,80,.25)' },
      { poly: true, pts: Array.from({ length: 16 }, (_, i) => [POND.x + Math.cos(i / 16 * 6.283) * POND.r, POND.z + Math.sin(i / 16 * 6.283) * POND.r]), fill: 'rgba(60,120,140,.45)' },
      { poly: true, pts: Array.from({ length: 20 }, (_, i) => [Math.cos(i / 20 * 6.283) * 11.5, Math.sin(i / 20 * 6.283) * 11.5]), fill: 'rgba(150,140,120,.35)' },
      ...PATHS.map((p) => ({ line: true, pts: p, stroke: 'rgba(120,80,40,.6)', w: 4 })),
      ...[[-15, -12, 3, 3.5], [15, -12, 3, 3.5], [-17, 24, 2.5, 3], [16, 30, 3, 2.5], [-28, -24, 3, 2.5], [12, -30, 3, 2.5], [32, -14, 3, 2.5], [34, 30, 2.5, 3], [26, 14, 4, 4]].map(([x, z, hx, hz]) => ({ poly: true, pts: [[x - hx, z - hz], [x + hx, z - hz], [x + hx, z + hz], [x - hx, z + hz]], fill: 'rgba(160,80,50,.55)', stroke: '#4a3218', w: 1 })),
    ],
    labels: [{ x: 0, z: -14, text: 'The Square' }, { x: POND.x, z: POND.z + 10, text: 'Duck pond' }, { x: -40, z: -18, text: 'West Road → moor' }, { x: 0, z: 53, text: 'Ember Steps' }],
    marks: [
      { x: 5, z: 4.5, kind: 'post', label: 'Lamp post', lit: (g) => g.state.litPosts.includes('square') },
      { x: -10.4, z: -12, kind: 'npc', label: 'Bram (shop)' }, { x: 10.4, z: -12, kind: 'npc', label: 'Hollis' }, { x: 23.4, z: 14, kind: 'npc', label: 'Ines' },
      { x: -6.5, z: -4.5, kind: 'npc', label: 'Tobin' }, { x: -16.7, z: 12, kind: 'npc', label: 'Fenwick' }, { x: -38, z: -7.4, kind: 'npc', label: 'Dace' },
      { x: 0, z: -1, kind: 'npc', label: 'Maud' },
    ],
  };
  area.hint = () => {
    if (!f.metFenwick) return 'Old Fenwick is sitting by the duck pond, on the west side of the village. He knows the old stories.';
    if (!st.litPosts.includes('square')) return 'There’s a lamp post in the square. Light it and we can come back here any time.';
    if (!f.gl1) return 'The West Road leaves from the west side of the village, past Dace’s watch booth. Then north across the fields to the Glassworks!';
    return null;
  };
  area.onEnter = (spawnId) => {
    if (spawnId === 'gate' && !f.villageSeen) {
      f.villageSeen = true;
      setTimeout(() => { if (game.area === area && !game.cutscene) game.hud.subtitle('Wick', 'Kettlebrook! Someone here will know what to do. Old Fenwick knows everything. He says so himself.', 5); }, 1800);
    }
  };
}

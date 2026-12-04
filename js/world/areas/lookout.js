// Ember Steps: the Lookout where the story begins, and the tutorial climb up to Kettlebrook's gate.
import { PAL, solidBox, stairs, ladder, rock, tree, fence, barrel } from '../kit.js';
import { buildVista } from '../vista.js';
import { HushZone } from '../hush.js';
import { LampPost, Brazier, Starmote, Exit, Sign, Bars } from '../../entities/props.js';
import { NPC } from '../../entities/npc.js';
import { MothShadow } from '../../entities/mothshadow.js';
import { spawnEnemy } from '../../entities/enemy.js';
import { Glowmoss } from '../../entities/items.js';

export async function build(area) {
  const game = area.game, ctx = area.ctx, w = game.world, st = game.state, f = st.flags, rnd = area.rand;
  area.outdoor = true; area.music = 'intro'; area.fogNear = 40; area.fogFar = 240; area.floorSurface = 'step';
  area.subtitle = 'the climb to Kettlebrook';
  w.killY = -6;
  const S = PAL.stone, SD = PAL.stoneDark;
  const plat = (x, z, sx, sz, top, color = S) => solidBox(ctx, x, -6, z, sx, top + 6, sz, color);
  // walkable sections (north = -z, climbing)
  plat(0, 4, 14, 12, 0);           // A: the Lookout
  plat(0, -4, 5, 4, 0);
  plat(0, -11, 5, 10, 0.35);       // B: step up
  ctx.b.box(0, -8.5, -17.25, 5, 1, 2.5, SD); // pit floor (visual)
  plat(0, -22.25, 5, 7.5, 0.35);   // after the gap
  plat(0, -30, 5, 8, 1.45);        // C: ledge to mantle
  plat(0, -43, 10, 18, 4.45);      // D: the Hush patch
  plat(0, -60, 14, 16, 4.45);      // E: arena
  plat(0, -71, 7, 6, 4.45);        // F: braziers
  stairs(ctx, 0, 4.45, -78, 5, 4, 8, SD, 0); plat(0, -78, 5, 8, 4.45, SD);
  plat(0, -90, 14, 16, 8.45);      // G: moth meadow
  solidBox(ctx, 6.25, 8.45, -92, 3.5, 4, 8, SD); // bell ledge
  plat(0, -103, 8, 10, 8.45);      // H: gate
  ladder(ctx, 0, 1.45, -33.9, 3.0, 0);
  ladder(ctx, 4.4, 8.45, -92, 4.0, -Math.PI / 2);
  // cliff walls either side
  const walls = [[-2, 10, 7], [-6, -2, 2.5], [-26, -6, 2.5], [-34, -26, 2.5], [-52, -34, 5], [-68, -52, 7], [-74, -68, 3.5], [-82, -74, 2.5], [-98, -82, 7], [-110, -98, 4]];
  for (const [za, zb, hw] of walls) {
    const len = zb - za, zc = (za + zb) / 2;
    for (const sd of [-1, 1]) {
      solidBox(ctx, sd * (hw + 5), -8, zc, 10, 30, len + 0.4, rnd() < 0.5 ? SD : 0x6a645c, { jitter: 0.12 });
      for (let i = 0; i < len / 3; i++) rock(ctx, sd * (hw + 0.3 + rnd() * 0.3), wallTop(za + i * 3), za + i * 3 + 1.5, 0.5 + rnd() * 0.5, SD, rnd, false);
    }
  }
  function wallTop(z) { return z > -6 ? 0 : z > -26 ? 0.35 : z > -34 ? 1.45 : z > -74 ? 4.45 : 8.45; }
  // trees and rocks on the clifftops
  for (let i = 0; i < 40; i++) { const z = 8 - rnd() * 118, sd = rnd() < 0.5 ? -1 : 1, x = sd * (9 + rnd() * 10); tree(ctx, x, 22, z, 1.2 + rnd() * 0.8, rnd() < 0.6 ? 'pine' : 'round', rnd); }
  // railing at the Lookout's edge
  fence(ctx, -7, 9.8, 7, 9.8, () => 0, PAL.woodDark);
  ctx.b.boxB(3.5, 0, 7.5, 1.8, 0.45, 0.5, PAL.wood); ctx.b.boxB(3.5, 0.45, 7.75, 1.8, 0.5, 0.1, PAL.wood); // bench
  barrel(ctx, -5.5, 0, 7.5); barrel(ctx, -6.2, 0, 6.6, 0.9);
  // the old bell on its ledge
  ctx.b.boxB(6.25, 12.45, -93.5, 0.2, 3, 0.2, PAL.woodDark); ctx.b.boxB(7.6, 12.45, -93.5, 0.2, 3, 0.2, PAL.woodDark); ctx.b.box(6.9, 15.5, -93.5, 1.8, 0.2, 0.3, PAL.woodDark);
  ctx.b.cylT(6.9, 14.1, -93.5, 0.25, 0.55, 0.8, PAL.brassDark, 8);
  // gate arch to Kettlebrook
  for (const sd of [-1, 1]) solidBox(ctx, sd * 3.2, 8.45, -104, 1.2, 5, 1.2, PAL.stoneLight);
  ctx.b.box(0, 14, -104, 8, 1, 1.4, PAL.stoneLight); ctx.b.prism(0, 14.5, -104, 8.6, 1.2, 1.8, PAL.roofRed, { yaw: Math.PI / 2 });

  // vista of the moor to the south
  const vista = buildVista(area, { x0: -300, z0: 40, size: 600, y: -48, dir: [0, 1] });

  // ---- entities ----
  area.addEntity(new LampPost(game, area, { id: 'lookout', x: -2.2, z: 2.5, y: 0, yaw: Math.PI / 4 }));
  area.addEntity(new Glowmoss(game, area, { x: 3.6, y: 4.45, z: -36.5 }));
  area.addEntity(new Glowmoss(game, area, { x: -3.6, y: 4.45, z: -49 }));
  area.addEntity(new Glowmoss(game, area, { x: -3, y: 8.45, z: -88 }));
  area.addEntity(new HushZone(game, area, { x: 0, z: -42, y: 4.45, hx: 5.3, hz: 2.6, height: 4, fixed: true }));
  const gate1 = area.addEntity(new Bars(game, area, { id: 'g1', x: 0, z: -68.2, y: 4.45, w: 7, h: 3.2, persist: 'lk_arena' }));
  const gate2 = area.addEntity(new Bars(game, area, { id: 'g2', x: 0, z: -74.2, y: 4.45, w: 5, h: 3.2, persist: 'lk_braziers' }));
  const b1 = area.addEntity(new Brazier(game, area, { id: 'b1', x: -2.6, z: -71, y: 4.45, persist: 'lk_b1' }));
  const b2 = area.addEntity(new Brazier(game, area, { id: 'b2', x: 2.6, z: -71, y: 4.45, persist: 'lk_b2' }));
  area.onLit = () => { if (b1.lit && b2.lit && !gate2.open) { gate2.setOpen(true); game.hud.toast('The gate grinds open'); } };
  area.addEntity(new Starmote(game, area, { id: 'sm_steps', x: 6.9, y: 13.4, z: -91.5 }));
  area.addEntity(new Sign(game, area, { x: -2.6, z: -100, y: 8.45, yaw: 0, lines: ['KETTLEBROOK — up and through.', 'Underneath, in smaller letters: “Mind the steps. — M.”'] }));
  area.addEntity(new Exit(game, area, { x: 0, z: -107, hx: 3.5, hz: 1.2, to: 'village', spawn: 'gate', before: () => { f.introDone = true; } }));
  if (!f.lk_arena) {
    for (const [x, z] of [[-3, -61], [3, -62], [0, -64]]) { const e = spawnEnemy(game, area, { type: 'hushling', x, z, y: 4.45, tag: 'arena' }); e.aggro = 7; }
    area.updaters.push(() => { if (!gate1.open && !area.entities.some((e) => e.isEnemy && e.def.tag === 'arena' && !e.dead)) { gate1.setOpen(true); game.hud.toast('The bars slide away'); } });
  }
  for (const [x, z] of [[-3.5, -87], [-2.5, -88.5], [-3.8, -89]]) spawnEnemy(game, area, { type: 'mothling', x, z, y: 9.6 });

  // ---- tutorial tips ----
  const tipAt = (key, x, z, hx, hz, y0, cond) => area.addTrigger({ x, z, hx, hz, y0, y1: y0 + 3, enabled: () => !game.cutscene && (!cond || cond()), onEnter: () => game.tip(key) });
  tipAt('lamp', 0, 4, 7, 6, -1, () => !st.litPosts.includes('lookout'));
  tipAt('jump', 0, -12.5, 2.5, 2, -0.5);
  tipAt('mantle', 0, -25, 2.5, 1.5, -0.5);
  tipAt('ladder', 0, -32, 2.5, 1.5, 1);
  tipAt('hush', 0, -37.5, 5, 1.5, 4);
  tipAt('oil', 0, -47, 5, 1.5, 4);
  tipAt('combat', 0, -53.5, 7, 1.5, 4);
  tipAt('brazier', 0, -69.5, 3.5, 1.2, 4);
  tipAt('sneak', 0, -83, 7, 1.5, 8);
  tipAt('hint', 0, -97, 7, 1.5, 8);

  area.spawns = {
    start: { x: 1.6, y: 0, z: 6.2, yaw: 0 },
    tutorial: { x: 0.5, y: 0, z: 3.5, yaw: Math.PI },
    gate: { x: 0, y: 8.45, z: -101.5, yaw: 0 },
    ...area.spawns,
  };
  area.checkpoint = st.litPosts.includes('lookout') ? 'post_lookout' : 'tutorial';
  area.titleCam = { x: 0, y: 0, z: 4, r: 12, h: 4, a0: 0.4, sweep: 0.5, lz: 30, ly: -6 };
  area.hint = () => {
    const z = game.player.pos.z;
    if (!st.litPosts.includes('lookout') && z > -2) return 'Light the lamp post first! Then it’ll be a safe place to come back to if… things happen.';
    if (z > -34) return 'Up! Jump the gap, pull yourself up the ledge, climb the ladder.';
    if (z > -52) return 'The Hush hurts — hold the lantern bright and walk through. The moss tops up my oil. Our oil. Mine.';
    if (!f.lk_arena) return 'Shadows! Hit them with the pole. Roll if they lunge.';
    if (!f.lk_braziers) return 'Both braziers — Flare right next to them!';
    if (!st.starmotes.includes('sm_steps') && z < -84) return 'There’s something humming up by the old bell. A ladder on the right goes up there.';
    return 'The village gate is just up ahead!';
  };

  // ---- Maud and the intro ----
  let maud = null;
  if (!f.introDone) {
    maud = area.addEntity(new NPC(game, area, { id: 'maud', x: -0.6, z: 5.4, y: 0, yaw: 0, noTalk: true, hushed: !!f.introSeen }));
    area.addInteract({ pos: maud.pos, radius: 1.8, label: 'Look', enabled: () => !!f.introSeen, action: () => game.talkTo('maud', null) });
  }
  area.onEnter = () => {
    if (!f.introSeen && maud) game.cutsceneRunner.play((cs) => intro(cs, game, area, maud, vista), { skippable: true });
    else if (!f.introDone) setTimeout(() => game.tip('move'), 600);
  };
}

async function intro(cs, game, area, maud, vista) {
  const st = game.state, f = st.flags, p = game.player;
  st.items.lantern = false;
  p.place(1.6, 0, 6.2, -0.4);
  maud.yaw = 0.2;
  cs.music('intro');
  await cs.cam([7, 3.2, 15], [0, 1.2, 5], 0);
  game.fade(false, 1500);
  await cs.cam([4.5, 2.0, 10.5], [-0.2, 1.4, 5.2], 3.5);
  await cs.say([
    { who: 'Maud', text: 'Last lamp of the evening, Rowan. Then cocoa. You’ve earned it — you only fell in the duck pond once today.' },
    { who: 'Maud', text: 'Forty winters I’ve lit these steps. Never get tired of this bit. The whole moor, going gold.' },
  ]);
  await cs.cam([0.5, 3.0, 2.0], [0, -14, 70], 3);
  vista.hush.visible = true;
  const fadeIn = (k) => { vista.hush.material.opacity = k; };
  for (let i = 1; i <= 20; i++) { fadeIn(i / 20 * 0.85); await cs.wait(0.08); }
  fadeIn(0.85);
  await cs.say({ who: 'Maud', text: 'Hm. That’s not fog. Fog doesn’t move against the wind.' });
  area.addEntity(new MothShadow(game, area, { from: [-90, 22, 110], to: [70, 30, -30], dur: 7, scale: 6 }));
  cs.sfx('wings'); cs.shake(0.3);
  await cs.cam([0.5, 2.0, 1.0], [-10, 18, 40], 1.2);
  await cs.wait(2.5);
  cs.sfx('screech');
  await cs.cam([4.0, 1.8, 9.5], [-0.6, 1.3, 5.2], 1.0);
  await cs.say([
    { who: 'Maud', text: 'Rowan. Listen to me. Behind me — now.' },
  ]);
  // the Hush spills over the railing
  const hz = area.addEntity(new HushZone(game, area, { x: -0.8, z: 8, y: 0, r: 4.2, height: 3.5, fixed: true }));
  hz.grow = 0.3;
  for (let i = 0; i < 18; i++) { hz.grow = 0.3 + i * 0.04; await cs.wait(0.07); }
  hz.grow = 1;
  cs.sfx('hushTell');
  await cs.say([
    { who: 'Maud', text: 'Take the lantern. Keep it lit, whatever happens. Whatever happens, Rowan.' },
    { who: 'Maud', text: 'Up the steps to the village. Don’t look back. Go—' },
  ]);
  st.items.lantern = true;
  cs.sfx('flare'); if (!cs.skipping) game.fx.flare(p.pos.x, p.pos.y + 1, p.pos.z, 2);
  maud.setHushed(true);
  cs.sfx('hushhurt'); cs.shake(0.4);
  await cs.cam([2.5, 1.6, 8.2], [-0.6, 1.3, 5.2], 1.2);
  await cs.wait(1.4);
  hz.clear(); hz.remove = true;
  await cs.wait(0.6);
  await cs.cam([3.4, 1.7, 4.6], [1.6, 1.5, 6.2], 1.0);
  p.wickMood = 0.15;
  await cs.say([
    { who: 'Wick', text: '…Hello? Is it over? Is it— oh. Oh no. Maud?' },
    { who: 'Wick', text: 'She’s gone all grey and quiet. That’s the Hush. It doesn’t eat you. It just… turns you down. Like a lamp.' },
    { who: 'Wick', text: 'I’m Wick, by the way. I live in the lantern. I keep the dark off whoever carries it. I’m very small and very brave. Mostly small.' },
    { who: 'Wick', text: 'She said up. Up is the village. Up is away from THAT. Light the lamp post first — lamp posts are safe places.' },
  ]);
  vista.hush.material.opacity = 0.35;
  p.wickMood = 0.5;
  f.introSeen = true;
  cs.music(null);
  game.saveGame('auto');
  setTimeout(() => { game.tip('move'); }, 400);
}

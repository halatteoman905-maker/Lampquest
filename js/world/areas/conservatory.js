// The Overgrown Conservatory — second dungeon. Twelve glasshouse rooms gone wild:
//   C1 Potting Vestibule (entry, lift) → C2 Thorn Hall (burn thorns, Survey Chart) → C3 Fern Cloister
//   (clear room, Rust Key) → C4 Sentinel Rotunda (duel, Bloom Lens) → C5 Sprout Steps → C7 Three-Floor
//   Atrium (Starmote) → C8 Prism House (coloured panes) → C9 Sun-Soil Span (Warden Seal, lift to C1)
//   → C10 Glasshouse Gauntlet (clear room) → C11 Bramblehusk's Hollow (boss, Verdant Lamp).
//   C6 Pod Garden (bounce-pods) holds the second Rust Key and a hidden way to C12 Seedvault (Ember Shard).
import { buildRoom, decorate, doorFlag, wick, near } from '../dungeon.js';
import { Chest } from '../../entities/props.js';
import { Lift } from '../../entities/garden.js';
import { GreatLamp } from '../../entities/bosses.js';
import { Bramblehusk } from '../../entities/bramblehusk.js';
import { spawnEnemy } from '../../entities/enemy.js';

const ID = 'conservatory';
const door = (a, b) => doorFlag(ID, a, b);
const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2; // sprout / socket facings (S is 0)

// Overall progress, for Wick's hints when the room itself has nothing to say.
function progress(g) {
  const st = g.state, f = st.flags, keys = st.keys[ID] || 0;
  if (!st.items.bloom) {
    if (!f[door('C2', 'C4')]) return keys ? 'A Rust Key! The rusted door at the north end of the Thorn Hall.' : 'The Thorn Hall’s north door is rusted shut. Burn through the thorns to the west — the cloister beyond might hold a key.';
    return 'The Sentinel Rotunda, north of the Thorn Hall. Whatever guards it…';
  }
  if (!f.cv_key2 && !f[door('C8', 'C9')] && (st.rooms[ID] || []).includes('C8')) return 'The rusted door needs a key. The Pod Garden, east of the rotunda: Bloom the seeds into bounce-pods and ride them up to that chest.';
  if (!f[door('C8', 'C9')]) return keys ? 'North through the Sprout Steps and the atrium — the rusted door in the Prism House.' : 'North through the Sprout Steps: Bloom the seeds to grow a bridge and a vine.';
  if (!st.seals[ID]) return 'The Sun-Soil Span: Bloom the golden seed, then swap lenses and give its flower the beam.';
  if (!f[`${ID}_sealUsed`]) return 'We have the Warden Seal! North through the Glasshouse Gauntlet to the great door.';
  if (!f.gl2) return 'The Verdant Lamp is through the great door. Let’s finish this.';
  return 'The Verdant Lamp’s burning. We can walk back out — or ask the lamp to take us out.';
}

const PALETTE = {
  floor: 0x6e7a5c, floorAlt: 0x627050, grout: 0x3e4a34, step: 0x5a6a4a, stepDark: 0x3a4a30, pitWall: 0x2a3424,
  wall: 0x7e9680, wallAlt: 0x728a74, wallBase: 0x46563f, wallTop: 0xc8d8c0, trim: 0xd8e2d0, cap: 0x182218,
  column: 0xd0d8c8, rail: 0xd8e0d0,
};

// ---------------------------------------------------------------- the dungeon
export const CONSERVATORY = {
  id: ID, name: 'Overgrown Conservatory', mood: 'conservatory', music: 'conservatory', surface: 'step', palette: PALETTE,
  rooms: {
    // ------------------------------------------------------------ C1 Potting Vestibule (entry)
    C1: {
      name: 'Potting Vestibule', gx: 1, gy: 7,
      grid: [
        '######N######',
        '#p.f.....f.p#',
        '#...........#',
        '#.t...o...t.#',
        '#...........#',
        '#..r........#',
        '#.........L.#',
        '#.t...o...t.#',
        '#.......r...#',
        '#x..i....j.p#',
        '######S######',
      ],
      legend: {
        p: { kind: 'deco', what: 'pots' }, f: { kind: 'deco', what: 'fern' }, t: { kind: 'deco', what: 'planter' },
        r: { kind: 'enemy', type: 'thornrat' }, j: { kind: 'jar' },
        x: { kind: 'sconce', id: 'c1' },
        i: { kind: 'sign', yaw: Math.PI, who: 'Notice', lines: ['THE CONSERVATORY OF THE LAMP WARDENS.', 'Here the Verdant Lamp keeps the sunseed beds through the long dark. Please do not feed the bounce-pods.', '(Underneath, in a careful hand: “The seeds only wake for a green light now.”)'] },
        L: { kind: 'floor' },
      },
      doors: {
        N: { to: 'C2', toDoor: 'S', type: 'open' },
        S: { type: 'exit', to: 'moor', spawn: 'conservatoryDoor', alias: 'entry' },
      },
      build(R) {
        const g = R.game, p = R.cell(...R.find('L'));
        R.area.addEntity(new Lift(g, R.area, { x: p.x, y: p.y, z: p.z, label: 'Ride the lift up', to: 'C9', spawn: 'lift', usable: (gg) => !!gg.state.flags[`${ID}_lift`], lockedText: 'A lift cage — chained fast from somewhere above. If we find the top, we could free it.' }));
        R.area.spawns.lift = { x: p.x - 2.2, y: p.y, z: p.z, yaw: -Math.PI / 2 };
        wick(R, 'hello', 'Ooh, it’s warm in here. Wet leaves and old glass… Everything’s grown wild since the Wardens left.', { delay: 1.4, t: 5 });
        near(R, 'x', 2.5, () => { if (!g.state.flags.sc_c1) g.tip('sconce'); });
      },
    },

    // ------------------------------------------------------------ C2 Thorn Hall (Survey Chart behind thorns)
    C2: {
      name: 'Thorn Hall', gx: 1, gy: 6,
      grid: [
        '######N######',
        '#...........#',
        '#.a.......a.#',
        '#...........#',
        '#..o.....o..#',
        'WT..........#',
        '#...........#',
        '#..o.....o.##',
        '#f........#.#',
        '#.j.......Tc#',
        '######S######',
      ],
      legend: {
        a: { kind: 'enemy', type: 'wisp', fly: 1.6 }, f: { kind: 'deco', what: 'fern' }, j: { kind: 'jar' },
        T: { kind: 'thorns', yaw: Math.PI / 2, w: 2.2, h: 3 },
        c: { kind: 'chest', id: 'cv_chart', yaw: -Math.PI / 2, contents: { chart: true } },
      },
      doors: {
        S: { to: 'C1', toDoor: 'N', type: 'open' },
        W: { to: 'C3', toDoor: 'E', type: 'open' },
        N: { to: 'C4', toDoor: 'S', type: 'key' },
      },
      build(R) {
        wick(R, 'hello', 'Thorns over the west door, and more in that corner nook. A flare won’t shift them — but the Focus beam will!', { delay: 1.2, t: 5 });
      },
      hint(R) {
        const T = R.all('T');
        if (T.some((t) => !t.burnt)) return 'Hold the lens on the thorns until they catch — one patch by the west door, one in the south-east nook.';
        return null;
      },
    },

    // ------------------------------------------------------------ C3 Fern Cloister (clear room → Rust Key)
    C3: {
      name: 'Fern Cloister', gx: 0, gy: 6,
      grid: [
        '#############',
        '#f....m....f#',
        '#..r.....r..#',
        '#...t...t...#',
        '#.b.......b.#',
        '#.....c.....E',
        '#...t...t...#',
        '#...........#',
        '#f....r....f#',
        '#....j.j....#',
        '#############',
      ],
      legend: {
        f: { kind: 'deco', what: 'fern' }, t: { kind: 'deco', what: 'tree' }, m: { kind: 'moss' }, j: { kind: 'jar' },
        r: { kind: 'enemy', type: 'thornrat' }, b: { kind: 'enemy', type: 'beetle' },
        c: { kind: 'chest', id: 'cv_key1', yaw: Math.PI / 2, contents: { key: true }, hiddenUntil: (g) => !!g.state.flags[`${ID}_C3_clear`] },
      },
      doors: { E: { to: 'C2', toDoor: 'W', type: 'open' } },
      build(R) {
        R.clearRoom({ onClear: () => R.game.hud.subtitle('Wick', 'That’s the lot! And look — a chest, right in the middle!', 3.5) });
      },
      hint(R) { if (!R.flag('clear')) return 'Beetles shrug off hits from the front — hook-sweep or parry to flip them. Thornrats only bite when they surface!'; return null; },
    },

    // ------------------------------------------------------------ C4 Sentinel Rotunda (duel → Bloom Lens)
    C4: {
      name: 'Sentinel Rotunda', gx: 1, gy: 5,
      grid: [
        '######N######',
        '#oo.......oo#',
        '#o.........o#',
        '#...........#',
        '#...........#',
        '#...........#',
        '#.....F.....E',
        '#...........#',
        '#...........#',
        '#...........#',
        '#o.........o#',
        '#oo..x....oo#',
        '######S######',
      ],
      legend: {
        x: { kind: 'sconce', id: 'c4' },
        F: { kind: 'pedestal', item: 'bloom', hiddenUntil: (g) => !!g.state.flags[`${ID}_C4_duel`], after: async (g) => {
          g.state.oil = g.state.oilMax;
          g.tip('bloom', true);
          g.hud.subtitle('Wick', 'A green lens! Swap to it and tap — every sleeping seed nearby will wake up. The Sprout Steps are just north!', 5.5);
        } },
      },
      doors: {
        S: { to: 'C2', toDoor: 'N', type: 'key' },
        N: { to: 'C5', toDoor: 'S', type: 'logic' },
        E: { to: 'C6', toDoor: 'W', type: 'logic' },
      },
      build(R) {
        const g = R.game, area = R.area;
        const open = () => { R.door('N').setOpen(true); R.door('E').setOpen(true); };
        if (R.flag('duel')) { open(); return; }
        const c = R.cell(6, 3);
        const knight = spawnEnemy(g, area, { type: 'sentinel', x: c.x, y: c.y, z: c.z, yaw: 0, hp: 9, aggro: 30 });
        knight.name = 'Lampless Sentinel'; knight.isBoss = true; knight.noDrops = true;
        knight.hpRatio = () => Math.max(0, knight.hp / knight.maxHp);
        knight.active = false; const think = knight.think.bind(knight); knight.think = (dt) => { if (knight.active) think(dt); else knight.brake(dt); };
        let started = false;
        area.addTrigger({ x: 0, z: 0, r: 6.5, enabled: () => !started && !g.cutscene, onEnter: () => start() });
        wick(R, 'hello', 'A knight with a lantern for a head… and no light in it. It’s standing over something green.', { delay: 0.8 });
        const die = knight.die.bind(knight); knight.die = (info) => { die(info); win(); };
        function start() {
          started = true; knight.active = true;
          R.lockdown(true);
          g.musicOverride = 'miniboss';
          g.hud.nameCard('Lampless Sentinel', 'the last guard of the glass garden', 'boss');
          g.boss = knight;
          setTimeout(() => { if (!knight.dead) g.hud.subtitle('Wick', 'Its shield stops everything from the front! Hook-sweep it away — hold Attack — or get round its back!', 5); }, 1500);
        }
        function win() {
          if (R.flag('duel')) return;
          g.boss = null; g.musicOverride = null;
          R.setFlag('duel'); R.lockdown(false); open();
          g.audio.music.stinger('victory');
          g.hud.subtitle('Wick', 'It’s fallen! Its lantern’s just… empty. The pedestal — something’s shining!', 4);
          g.saveGame('auto');
        }
      },
      hint(R) {
        const g = R.game;
        if (!R.flag('duel')) return 'Hold Attack for a hook sweep to tear its shield away, or Flare just as its axe comes down. Then hit its back!';
        if (!g.state.items.bloom) return 'The pedestal in the middle!';
        return null;
      },
    },

    // ------------------------------------------------------------ C5 Sprout Steps (bridge + vine)
    C5: {
      name: 'Sprout Steps', gx: 1, gy: 4,
      grid: [
        '######N######',
        '#...........#',
        '#f.........f#',
        '#...v.......#',
        '#...........#',
        '#           #',
        '#           #',
        '#           #',
        '#.....b.....#',
        '#.m.......m.#',
        '#...........#',
        '#.f..i....f.#',
        '######S######',
      ],
      hgrid: [
        '8888888888888',
        '8888888888888',
        '8888888888888',
        '0000000000000', '0000000000000', '0000000000000', '0000000000000', '0000000000000',
        '0000000000000', '0000000000000', '0000000000000', '0000000000000', '0000000000000',
      ],
      wallH: 7.6,
      legend: {
        f: { kind: 'deco', what: 'fern' }, m: { kind: 'moss' },
        b: { kind: 'sprout', type: 'bridge', yaw: N, len: 8 },
        v: { kind: 'sprout', type: 'vine', yaw: N, h: 3.2 },
        i: { kind: 'sign', yaw: Math.PI, who: 'Seed-bed label', lines: ['SUNSEED (common). Wakes to green light.', 'Grows a footbridge, a vine, a pod or a flower — whatever its bed was trained to.', 'Blooms for a short while only. Do not dawdle on it.'] },
      },
      doors: {
        S: { to: 'C4', toDoor: 'N', type: 'logic' },
        N: { to: 'C7', toDoor: 'S', type: 'open' },
      },
      build(R) {
        R.door('S').setOpen(true);
        wick(R, 'hello', 'A gap, and a seed-bed right at the edge… Swap to the Bloom Lens and tap!', { delay: 1.0, t: 4.5, when: () => !!R.game.state.items.bloom });
      },
      hint(R) {
        const g = R.game;
        if (g.state.equipped !== 'bloom') return 'Swap to the Bloom Lens (the little swap button), then tap the lens button near a seed.';
        return 'The seed by the gap grows a bridge; the one under the ledge grows a vine. They wither after a while — move!';
      },
    },

    // ------------------------------------------------------------ C6 Pod Garden (bounce-pods → Rust Key 2; hidden way to C12)
    C6: {
      name: 'Pod Garden', gx: 2, gy: 5,
      grid: [
        '######N######',
        '#.......h...#',
        '#...q.....c.#',
        '#...........#',
        '#...........#',
        '#.f.........#',
        '#.p.........#',
        'W...........#',
        '#...........#',
        '#.f.......t.#',
        '#.....m.....#',
        '#t.....i...t#',
        '#############',
      ],
      hgrid: [
        '0000000000000',
        '088880g0gggg0',
        '08888000gggg0',
        '08888000gggg0',
        '0888800000000',
        '0888800000000',
        '0000000000000', '0000000000000', '0000000000000', '0000000000000', '0000000000000', '0000000000000', '0000000000000',
      ],
      wallH: 10,
      legend: {
        f: { kind: 'deco', what: 'fern' }, t: { kind: 'deco', what: 'tree' }, m: { kind: 'moss' },
        p: { kind: 'sprout', type: 'pod', yaw: N, push: 3.0 },
        q: { kind: 'sprout', type: 'pod', yaw: E, push: 10.5 },
        h: { kind: 'sprout', type: 'bridge', yaw: W, len: 4 },
        c: { kind: 'chest', id: 'cv_key2', yaw: -Math.PI / 2, contents: { key: true } },
        i: { kind: 'sign', yaw: Math.PI, who: 'Seed-bed label', lines: ['BOUNCE-POD. Springs whatever lands on it skyward.', 'Stand on it once it has bloomed. Lean the way you wish to go.'] },
      },
      doors: {
        W: { to: 'C4', toDoor: 'E', type: 'logic' },
        N: { to: 'C12', toDoor: 'S', type: 'open' },
      },
      build(R) {
        const g = R.game;
        R.door('W').setOpen(true);
        wick(R, 'hello', 'A chest way up on that top ledge! Those pod seeds… Bloom one and stand on it!', { delay: 1.2, t: 4.5 });
        near(R, 'p', 3, () => { if (g.state.items.bloom) g.tip('pod'); });
      },
      hint(R) {
        const g = R.game;
        if (!g.state.items.bloom) return 'These are sunseed beds. We need something to wake them…';
        return 'Bloom the pod by the ledge and stand on it. Up top, another pod faces the high ledge — bloom it and jump on.';
      },
    },

    // ------------------------------------------------------------ C12 Seedvault (hidden, Ember Shard)
    C12: {
      name: 'Seedvault', gx: 2, gy: 4,
      grid: [
        '###########',
        '#f.......f#',
        '#.........#',
        '#...ttt...#',
        '#...t%....#',
        '#...ttt...#',
        '#....p....#',
        '#.m.....m.#',
        '#..q...q..#',
        '#j.......j#',
        '#####S#####',
      ],
      hgrid: [
        '00000000000', '00000000000', '00000000000',
        '00008880000',
        '00008880000',
        '00008880000',
        '00000000000', '00000000000', '00000000000', '00000000000', '00000000000',
      ],
      wallH: 7.6,
      legend: {
        f: { kind: 'deco', what: 'fern' }, m: { kind: 'moss' }, j: { kind: 'jar' },
        t: { kind: 'floor' },
        '%': { kind: 'shard', id: 'sh_c12', h: 1.0 },
        p: { kind: 'sprout', type: 'pod', yaw: N, push: 2.6 },
        q: { kind: 'enemy', type: 'mothling', fly: 1.2 },
      },
      doors: { S: { to: 'C6', toDoor: 'N', type: 'open' } },
      build(R) { wick(R, 'hello', 'A secret seed-store! And something glowing on top of that bed — an Ember Shard!', { delay: 1.0 }); },
    },

    // ------------------------------------------------------------ C7 Three-Floor Atrium (vines, sun-soil, Starmote)
    C7: {
      name: 'Three-Floor Atrium', gx: 1, gy: 3,
      grid: [
        '#########N###',
        '#...........#',
        '#.*.....h...#',
        '#...........#',
        '#.f.........#',
        '#........u..#',
        '#...........#',
        '#.a.......a.#',
        '#...........#',
        '#..v.....d..#',
        '#...........#',
        '#.t.......t.#',
        '#...........#',
        '#x....i.....#',
        '######S######',
      ],
      hgrid: [
        '0000000000000',
        '0gggg88ggggg0',
        '0gggg88ggggg0',
        '0gggg88ggggg0',
        '0gggg88ggggg0',
        '0888888888880', '0888888888880', '0888888888880', '0888888888880',
        '0000000000000', '0000000000000', '0000000000000', '0000000000000', '0000000000000', '0000000000000',
      ],
      wallH: 10.4,
      legend: {
        x: { kind: 'sconce', id: 'c7' }, f: { kind: 'deco', what: 'fern' }, t: { kind: 'deco', what: 'tree' },
        d: { kind: 'deco', what: 'shaft' },
        a: { kind: 'enemy', type: 'wisp', fly: 1.6 },
        v: { kind: 'sprout', type: 'vine', yaw: N, h: 3.2 },
        u: { kind: 'sprout', type: 'vine', yaw: N, h: 3.2, soil: true, persist: 'vine' },
        h: { kind: 'sprout', type: 'bridge', yaw: W, len: 6 },
        '*': { kind: 'star', id: 'sm_c7' },
        i: { kind: 'sign', yaw: Math.PI, who: 'Seed-bed label', lines: ['SUN-SOIL BED. These seeds were bred greedy.', 'Green light wakes them, but only true sunlight lets them finish growing.', 'Once a sun-soil plant has had both, it will stand for a hundred years.'] },
      },
      doors: {
        S: { to: 'C5', toDoor: 'N', type: 'open' },
        N: { to: 'C8', toDoor: 'S', type: 'open' },
      },
      build(R) {
        const g = R.game;
        wick(R, 'hello', 'Three floors of balconies, all the way up to the glass! The way on must be at the very top.', { delay: 1.2, t: 4.5 });
        near(R, 'x', 2.5, () => { if (!g.state.flags.sc_c7) g.tip('sconce'); });
        near(R, 'u', 3.2, () => { if (!R.get('u').permanent) g.tip('sunsoil'); });
      },
      hint(R) {
        const u = R.get('u');
        if (u && !u.permanent) return 'The golden-soil seed on the middle balcony: Bloom it, then quickly swap to the Focus Lens and hold the beam on its flower!';
        if (!R.game.state.starmotes.includes('sm_c7')) return 'Up top, a seed by the drop could grow a bridge over to the west balcony — something’s twinkling there.';
        return null;
      },
    },

    // ------------------------------------------------------------ C8 Prism House (coloured panes)
    C8: {
      name: 'Prism House', gx: 1, gy: 2,
      grid: [
        '#############',
        '##R#.....  ##',
        '#.r......  ##',
        '#........  ##',
        '#..g.....  .#',
        '#.....m..LL.E',
        '##.......  .#',
        '#Bb......  ##',
        '##.....g.  ##',
        '#.f.i....  ##',
        '######S######',
      ],
      legend: {
        R: { kind: 'socket', yaw: 0, color: 0xff5a4a, shape: 'tri', persist: 'red', onPowered: (R) => R.solved() },
        B: { kind: 'socket', yaw: E, color: 0x5a8aff, shape: 'square', persist: 'blue', onPowered: (R) => R.solved() },
        r: { kind: 'pane', color: 'red', yaw: 0 },
        b: { kind: 'pane', color: 'blue', yaw: E },
        L: { kind: 'lightprint', pit: true, solidWhen: (R) => R.flag('red') && R.flag('blue') },
        g: { kind: 'enemy', type: 'beetle' }, m: { kind: 'moss' }, f: { kind: 'deco', what: 'fern' },
        i: { kind: 'sign', yaw: Math.PI, who: 'Warden’s note', lines: ['Prism House: the red bed wants red light, the blue bed blue. Mind the glass.', 'The walkway to the east wakes when both beds are fed.'] },
      },
      doors: {
        S: { to: 'C7', toDoor: 'N', type: 'open' },
        E: { to: 'C9', toDoor: 'W', type: 'key' },
      },
      build(R) {
        const g = R.game;
        R.solved = () => {
          if (R.flag('red') && R.flag('blue') && !R.flag('walk')) { R.setFlag('walk'); g.audio.music.stinger('solved'); g.hud.subtitle('Wick', 'Both beds are fed — the glowing walkway’s solid! To the rusted door!', 4); g.saveGame('auto'); }
          else if (!R.flag('walk')) g.hud.subtitle('Wick', 'One lit! Now the other one.', 2.5);
        };
        wick(R, 'hello', 'Coloured glass! A red window over a triangle socket, a blue one over a square… Shine the beam through the glass and it takes the colour!', { delay: 1.2, t: 5.5 });
        near(R, 'm', 4, () => g.tip('pane'));
      },
      hint(R) {
        if (!R.flag('red')) return 'Stand back from the red glass on the north wall and shine the beam through it into the triangle socket.';
        if (!R.flag('blue')) return 'The blue glass on the west wall — beam through it into the square socket.';
        return null;
      },
    },

    // ------------------------------------------------------------ C9 Sun-Soil Span (permanent bridge, Warden Seal, lift)
    C9: {
      name: 'Sun-Soil Span', gx: 2, gy: 2,
      grid: [
        '##########N##',
        '#...     ...#',
        '#...     ...#',
        '#...     .a.#',
        '#...     ...#',
        '#...     ...#',
        'W..z     .C.#',
        '#...     ...#',
        '#...     ...#',
        '#...     .a.#',
        '#.L.     ...#',
        '#...     ...#',
        '#############',
      ],
      legend: {
        z: { kind: 'sprout', type: 'bridge', yaw: E, len: 12, soil: true, persist: 'span' },
        C: { kind: 'chest', id: 'cv_seal', big: true, yaw: -Math.PI / 2, contents: { seal: true } },
        a: { kind: 'enemy', type: 'wisp', fly: 1.6 },
        L: { kind: 'floor' },
      },
      doors: {
        W: { to: 'C8', toDoor: 'E', type: 'key' },
        N: { to: 'C10', toDoor: 'S', type: 'open' },
      },
      build(R) {
        const g = R.game, p = R.cell(...R.find('L'));
        R.area.addEntity(new Lift(g, R.area, { x: p.x, y: p.y, z: p.z, label: 'Ride the lift down', to: 'C1', spawn: 'lift', usable: () => true, onRide: (gg) => { if (!gg.state.flags[`${ID}_lift`]) { gg.state.flags[`${ID}_lift`] = true; gg.hud.toast('Lift unchained: a shortcut to the vestibule'); } } }));
        R.area.spawns.lift = { x: p.x + 2.2, y: p.y, z: p.z, yaw: Math.PI / 2 };
        wick(R, 'hello', 'The Warden Seal, across all that nothing. And another golden seed-bed by the edge… A bridge that lasts forever, if we do it right.', { delay: 1.2, t: 5.5 });
      },
      hint(R) {
        const g = R.game, s = R.get('s');
        if (s && !s.permanent) return 'Bloom the golden seed, then swap to the Focus Lens and hold the beam on its flower until it grows all the way.';
        if (!g.state.seals[ID]) return 'Across the bridge — the big chest!';
        return null;
      },
    },

    // ------------------------------------------------------------ C10 Glasshouse Gauntlet (clear room, shield-flowers)
    C10: {
      name: 'Glasshouse Gauntlet', gx: 2, gy: 1,
      grid: [
        '######N######',
        '#...........#',
        '#.a.......a.#',
        '#...........#',
        '#..h.....h..#',
        '#...........#',
        '#.....k.....#',
        '#...........#',
        '#..r.....r..#',
        '#...........#',
        '#.f.......f.#',
        '#x..........#',
        '######S######',
      ],
      legend: {
        a: { kind: 'enemy', type: 'wisp', fly: 1.6 }, k: { kind: 'enemy', type: 'sentinel' }, r: { kind: 'enemy', type: 'thornrat' },
        h: { kind: 'sprout', type: 'shield', yaw: 0 }, f: { kind: 'deco', what: 'fern' },
        x: { kind: 'sconce', id: 'c10' },
      },
      doors: {
        S: { to: 'C9', toDoor: 'N', type: 'open' },
        N: { to: 'C11', toDoor: 'S', type: 'boss' },
      },
      build(R) {
        R.clearRoom({ delay: 1.2 });
        wick(R, 'hello', 'Shield-flower beds! Bloom them and duck behind the petals when the wisps start shooting.', { delay: 2.4, t: 4.5 });
      },
      hint(R) {
        if (!R.flag('clear')) return 'Bloom the shield-flowers to hide from the wisps. Flare their bolts back at them!';
        if (!R.game.state.seals[ID]) return 'The great door needs the Warden Seal — it’s back in the Sun-Soil Span.';
        return null;
      },
    },

    // ------------------------------------------------------------ C11 Bramblehusk's Hollow (boss, Verdant Lamp)
    C11: {
      name: 'Bramblehusk’s Hollow', gx: 2, gy: 0, boss: true, surface: 'stepGrass',
      fixedCam: { follow: [0, 11.5, 12], center: [0, 0, 0.5], centerW: 0.3 },
      grid: [
        '###############',
        '#.............#',
        '#......L......#',
        '#.............#',
        '#...p.....p...#',
        '#.............#',
        '#.............#',
        '#......B......#',
        '#.............#',
        '#.............#',
        '#...p.....p...#',
        '#.............#',
        '#f...........f#',
        '#.............#',
        '#######S#######',
      ],
      palette: { floor: 0x5a6a3c, floorAlt: 0x52603a, grout: 0x3a4628 },
      legend: {
        L: { kind: 'floor' }, B: { kind: 'floor' }, f: { kind: 'deco', what: 'fern' },
        p: { kind: 'sprout', type: 'pod', yaw: 0, push: 0, power: 12 },
      },
      doors: { S: { to: 'C10', toDoor: 'N', type: 'boss' } },
      build(R) {
        const g = R.game, area = R.area, st = g.state;
        const lp = R.cell(...R.find('L')), bp = R.cell(...R.find('B'));
        decorate(R, 'lamp', lp);
        area.addEntity(new GreatLamp(g, area, { x: lp.x, y: lp.y, z: lp.z, flag: 'gl2', color: 0xa8ff70, ready: () => R.flag('beaten'), onLit: () => relit() }));
        area.addInteract({ pos: { x: lp.x, y: lp.y, z: lp.z + 3.2 }, radius: 2.2, height: 3, anyAngle: true, label: 'Return to the fen', enabled: () => !!st.flags.gl2, action: () => g.go('moor', 'conservatoryDoor') });
        if (R.flag('beaten')) return;
        const sprouts = R.all('p');
        const boss = area.addEntity(new Bramblehusk(g, area, { x: bp.x, y: bp.y, z: bp.z, cx: 0, cz: 0, yaw: 0, sprouts, onDefeat: () => win() }));
        area.onEnter = () => intro();
        const begin = () => { g.boss = boss; g.musicOverride = 'boss'; boss.start(); };
        function intro() {
          R.lockdown(true);
          if (R.flag('met')) { g.hud.nameCard('Bramblehusk', 'the seed that ate the garden', 'boss'); g.audio.sfx('bossRoar', boss.pos); begin(); return; }
          R.setFlag('met');
          g.cutsceneRunner.play(async (cs) => {
            await cs.cam([bp.x + 4, 5, bp.z + 11], [bp.x, 1, bp.z], 0);
            cs.sfx('rumble', boss.pos); cs.shake(0.35);
            await cs.wait(1.0);
            boss.setState('erupt'); boss.burrowed = false;
            cs.sfx('bossRoar', boss.pos); cs.shake(0.5);
            g.hud.nameCard('Bramblehusk', 'the seed that ate the garden', 'boss');
            await cs.cam([bp.x - 3, 3.2, bp.z + 7], [bp.x, 1.6, bp.z], 1.6);
            await cs.say([{ who: 'Wick', text: 'The floor’s moving — it’s a SEED. A seed the size of a cart, with teeth!' }, { who: 'Wick', text: 'That husk looks harder than iron… but there are sunseed beds all round. Bounce-pods, Rowan!' }]);
            boss.setState('surfaced'); boss.dive();
          }).then(begin);
        }
        function win() {
          g.boss = null; g.musicOverride = null;
          R.setFlag('beaten'); g.audio.music.stinger('victory');
          g.cutsceneRunner.play(async (cs) => {
            await cs.cam([boss.pos.x + 5, 4, boss.pos.z + 7], [boss.pos.x, 1.2, boss.pos.z], 0);
            await cs.wait(2.0);
            g.fx.burst(boss.pos.x, boss.pos.y + 1.2, boss.pos.z, 0xb0ff80, 40, 6); cs.sfx('poof', boss.pos);
            boss.remove = true;
            await cs.wait(0.8);
            await cs.cam([lp.x + 5, 3.5, lp.z + 9], [lp.x, 4, lp.z], 1.8);
            await cs.say([{ who: 'Wick', text: 'It’s just a husk now… and look, the Verdant Lamp. Cold, but whole.' }]);
          }, { skippable: true }).then(async () => {
            st.maxEmbers++; st.hp = st.maxEmbers * 4;
            await g.itemCard({ icon: 'shard', title: 'Bramble Heart', text: `A warm green coal from the old seed's core. It joins your embers — you now have ${st.maxEmbers}.`, stinger: 'shard' });
            R.lockdown(false);
            g.saveGame('auto');
            g.hud.subtitle('Wick', 'Now the lamp, Rowan! Go right up to it and Flare!', 4);
          });
        }
        function relit() {
          st.flags.gl2 = true;
          g.state.checkpoint = { area: 'moor', spawn: 'conservatoryDoor' };
          g.cutsceneRunner.play(async (cs) => {
            g.audio.music.stinger('greatlamp');
            await cs.cam([lp.x + 7, 3, lp.z + 10], [lp.x, 4.2, lp.z], 0);
            await cs.wait(1.6);
            cs.shake(0.25);
            await cs.cam([lp.x + 3, 8, lp.z + 13], [lp.x, 5, lp.z], 3.2);
            await cs.say([{ who: 'Wick', text: 'Green light, all the way up through the glass! The whole garden’s waking up!' }, { who: 'Wick', text: 'Two lamps burning. The Hush on the northern ridge can’t last against that.' }, { who: 'Wick', text: 'Let’s go and see.' }]);
          }).then(() => g.go('moor', 'conservatoryDoor'));
        }
      },
      hint(R) {
        if (!R.flag('beaten')) return 'Watch for the rumbling ring and get out of it! When it surfaces beside a seed-bed, Bloom — the pod flips it. Then hit the belly! Burn away thorns with the beam.';
        if (!R.game.state.flags.gl2) return 'Walk up to the Verdant Lamp and Flare!';
        return null;
      },
    },
  },
  hint: progress,
};

export async function build(area, roomId, spawn) {
  const R = buildRoom(area, CONSERVATORY, roomId, spawn);
  const roomHint = area.hint;
  area.hint = () => roomHint() || progress(area.game);
  return R;
}

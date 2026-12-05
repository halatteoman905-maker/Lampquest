// The Old Glassworks — first dungeon. Ten rooms around a cold kiln:
//   G1 Furnace Hall (entry) → G2 Glowglass Gallery (Survey Chart) → G4 Lightprint Hall (key door)
//   → G5 Hollow Kiln (Hush Wraith, Focus Lens) → G6 Mirror Atrium → G7 Rope Chasm (key)
//   → G8 Slag Floor (clear room) → G9 Warden's Vault (Warden Seal) → G10 Bellows Furnace (boss, Kiln Lamp).
//   G3 Cooling Room (block puzzle) holds the first Rust Key. Shortcuts: G5→G1 shutter, G8→G2 shutter.
import { buildRoom, decorate, doorFlag } from '../dungeon.js';
import { Chest, Starmote, Brazier } from '../../entities/props.js';
import { Cage, Rope, Drawbridge } from '../../entities/dungeonprops.js';
import { HushWraith, ShadowPool, OldBellows, GreatLamp } from '../../entities/bosses.js';

const ID = 'glassworks';

// ---------------------------------------------------------------- small helpers
// Wick speaks once (per save) after a short delay, when nothing else is going on.
function wick(R, key, text, { delay = 0.9, t = 4.5, when } = {}) {
  if (key && R.flag(key)) return;
  let wait = delay;
  R.area.updaters.push((dt) => {
    if (wait === null) return;
    const g = R.game;
    if (g.cutscene || g.loading || (when && !when())) return;
    wait -= dt; if (wait > 0) return;
    wait = null; if (key) R.setFlag(key); g.hud.subtitle('Wick', text, t);
  });
}
function near(R, ch, r, fn) {
  const at = R.find(ch); if (!at) return;
  const p = R.cell(...at);
  R.area.addTrigger({ x: p.x, z: p.z, r, onEnter: fn });
}
const door = (a, b) => doorFlag(ID, a, b);

// Overall progress, for Wick's hints when the room itself has nothing to say.
function progress(g) {
  const st = g.state, f = st.flags, keys = st.keys[ID] || 0;
  if (!st.items.focus) {
    if (!f[door('G2', 'G4')]) return keys ? 'We’ve got a Rust Key! The rusted door on the west side of the Glowglass Gallery.' : 'A rusted door in the gallery needs a key. The Cooling Room, east of the entrance hall, had those heavy blocks…';
    return 'Through the Lightprint Hall — hold the lantern bright to walk the glowing tiles — and on through the south door.';
  }
  if (!f[door('G4', 'G6')]) return 'The brass sun-socket by the north door of the Lightprint Hall — give it the beam!';
  if (!f[door('G6', 'G8')]) return keys ? 'A Rust Key! The rusted door on the east side of the Mirror Atrium.' : 'North of the Mirror Atrium, over the rope chasm. Burn those ropes with the beam!';
  if (!f[`${ID}_G8_clear`]) return 'The Slag Floor, east of the atrium. Whatever’s in there, we’ll need to beat all of it.';
  if (!st.seals[ID]) return 'The Warden’s Vault — the seal must be in that cage. A silver socket opens it.';
  if (!f[`${ID}_sealUsed`]) return 'We have the Warden Seal! The great door at the top of the vault.';
  if (!f.gl1) return 'The Kiln Lamp is behind the great door. Let’s finish this.';
  return 'The Kiln Lamp’s burning. We can walk back out the way we came — or ask the lamp to take us out.';
}

// ---------------------------------------------------------------- the dungeon
export const GLASSWORKS = {
  id: ID, name: 'Old Glassworks', mood: 'glassworks', music: 'glassworks', surface: 'step',
  rooms: {
    // ------------------------------------------------------------ G1 Furnace Hall (entry)
    G1: {
      name: 'Furnace Hall', gx: 1, gy: 4,
      grid: [
        '######N######',
        '#K...hhh...K#',
        '#..b.hhh.B..#',
        '#...........#',
        '#.g.......g.#',
        'W...........E',
        '#...........#',
        '#.c.......p.#',
        '#..j.....j..#',
        '#x..i.....m.#',
        '######S######',
      ],
      legend: {
        K: { kind: 'deco', what: 'kiln', yaw: 0 },
        b: { kind: 'brazier', persist: 'bL' },
        B: { kind: 'brazier', persist: 'bR' },
        h: { kind: 'hush', multi: true, clearedBy: 'lit', height: 3.4 },
        g: { kind: 'deco', what: 'barrels' },
        c: { kind: 'crate' },
        p: { kind: 'deco', what: 'glass', yaw: -Math.PI / 2 },
        j: { kind: 'jar' },
        x: { kind: 'sconce', id: 'g1' },
        i: { kind: 'sign', yaw: Math.PI, who: 'Notice', lines: ['OLD GLASSWORKS. Closed by order of the Lamp Wardens.', 'The Kiln Lamp within is to be tended every night. Light the hall braziers to pass the inner gate.', '(Someone has scratched underneath: “nobody tends it any more.”)'] },
        m: { kind: 'moss' },
      },
      doors: {
        N: { to: 'G2', toDoor: 'S', type: 'logic' },
        W: { to: 'G5', toDoor: 'E', type: 'shutter' },
        E: { to: 'G3', toDoor: 'W', type: 'open' },
        S: { type: 'exit', to: 'moor', spawn: 'glassworksDoor', alias: 'entry' },
      },
      build(R) {
        const g = R.game;
        R.area.onLit = () => {
          if (R.flag('lit') || !(R.get('b').lit && R.get('B').lit)) return;
          R.setFlag('lit'); R.door('N').setOpen(true);
          g.hud.subtitle('Wick', 'Both fires going — the bars are lifting! And the Hush by the door is thinning out.', 4);
          g.saveGame('auto');
        };
        wick(R, 'hello', 'Old smoke and wet brick… The Kiln Lamp must be somewhere deep inside. Those two cold braziers by the barred door look important.', { delay: 1.4, t: 5 });
        near(R, 'x', 2.5, () => { if (!g.state.flags.sc_g1) g.tip('sconce'); });
      },
      hint(R) {
        if (!R.flag('lit')) return 'Two cold braziers either side of the barred door. Stand close and Flare each one!';
        return null;
      },
    },

    // ------------------------------------------------------------ G2 Glowglass Gallery (Survey Chart)
    G2: {
      name: 'Glowglass Gallery', gx: 1, gy: 3,
      grid: [
        '######N######',
        '#.j..q.q..jt#',
        '#...........#',
        '#.G..o.o..G.#',
        '#.....q.....#',
        'W.....G.....#',
        '#...........#',
        '#.G..o.o..G.#',
        '#...........#',
        '#.j..m....i.#',
        '######S######',
      ],
      legend: {
        G: { kind: 'deco', what: 'glowglass' },
        q: { kind: 'enemy', type: 'mothling' },
        t: { kind: 'chest', id: 'gw_chart', yaw: -Math.PI / 2, contents: { chart: true } },
        j: { kind: 'jar' },
        m: { kind: 'moss' },
        i: { kind: 'sign', yaw: Math.PI, who: 'Warden’s note', lines: ['Sockets of brass wake to any strong light. Sockets ringed in silver answer only to light that has been turned by a mirror.', 'Sconces on the walls will hold your place. Keep them lit.'] },
      },
      doors: {
        S: { to: 'G1', toDoor: 'N', type: 'logic' },
        W: { to: 'G4', toDoor: 'E', type: 'key' },
        N: { to: 'G8', toDoor: 'S', type: 'shutter' },
      },
      build(R) {
        wick(R, 'hello', 'Ooh, the glass still glows… and the mothlings love it. Careful — bright light draws them in.', { delay: 1.2 });
      },
      hint(R) {
        const g = R.game;
        if (!g.state.flags.gw_chart) return 'There’s a chest in the far corner, past the mothlings. Sneak if they get too friendly!';
        return null;
      },
    },

    // ------------------------------------------------------------ G3 Cooling Room (block puzzle → Rust Key)
    G3: {
      name: 'Cooling Room', gx: 2, gy: 4,
      grid: [
        '###########',
        '#...K.....#',
        '#.X.......#',
        '#........P#',
        'W..h....X.#',
        '#.........#',
        '#.....P.h.#',
        '#zC..l...*#',
        '###########',
      ],
      legend: {
        K: { kind: 'deco', what: 'kiln', yaw: 0 },
        X: { kind: 'block' },
        P: { kind: 'plate' },
        h: { kind: 'enemy', type: 'hushling' },
        z: { kind: 'deco', what: 'glass', yaw: Math.PI / 2 },
        C: { kind: 'custom', chestId: 'gw_key1', make: (R, p) => {
          const cage = R.area.addEntity(new Cage(R.game, R.area, { x: p.x, y: p.y, z: p.z, persist: R.flagName('cage') }));
          R.cage = cage;
          R.area.addEntity(new Chest(R.game, R.area, { id: 'gw_key1', x: p.x, y: p.y, z: p.z, yaw: Math.PI / 2, contents: { key: true }, lockedUntil: () => cage.open }));
          return cage;
        } },
        l: { kind: 'lever', label: 'Reset blocks', yaw: 0, action: (R) => { for (const b of R.blocks) b.reset(); R.game.hud.toast('The blocks grind back into place'); } },
        '*': { kind: 'star', id: 'sm_g3', sneakOnly: true },
      },
      doors: { W: { to: 'G1', toDoor: 'E', type: 'open' } },
      build(R) {
        const g = R.game;
        R.onPlates = () => {
          const plates = [].concat(R.ents.P || []);
          if (R.cage.open || !plates.every((p) => p.pressed)) return;
          R.cage.setOpen(); g.saveGame('auto');
          g.hud.subtitle('Wick', 'Both plates down — the cage is lifting!', 3);
        };
        wick(R, 'hello', 'A chest in a cage… and two plates in the floor. Those blocks look like they’d slide if you leaned on them.', { delay: 1.2, t: 5 });
        R.area.updaters.push(() => { if (!R.tipped && !R.cage.open) { R.tipped = true; g.tip('push'); } });
      },
      hint(R) {
        if (!R.cage.open) return 'Push a block onto each plate. Walk into one and keep leaning. If they get stuck, the red lever puts them back.';
        if (!R.game.state.flags.gw_key1) return 'The cage is up — open that chest!';
        if (!R.game.state.starmotes.includes('sm_g3')) return 'Something twinkles in the corner… it’s shy. Creep up on it — sneak!';
        return null;
      },
    },

    // ------------------------------------------------------------ G4 Lightprint Hall
    G4: {
      name: 'Lightprint Hall', gx: 0, gy: 3,
      grid: [
        '#N###########',
        '#.u     ....#',
        '#..     .q..#',
        '#..LLL  ....#',
        '#..  L  ..j.#',
        '#..  LLL....E',
        '#..     ....#',
        '#x.     .q..#',
        '#..     ....#',
        '#m.     ..c.#',
        '##S##########',
      ],
      legend: {
        u: { kind: 'socket', yaw: 0, persist: 'sock', onPowered: (R) => { R.door('N').setOpen(true); R.game.hud.subtitle('Wick', 'It drank the light! The north door’s open!', 3); R.game.saveGame('auto'); } },
        L: { kind: 'lightprint', pit: true },
        q: { kind: 'enemy', type: 'mothling' },
        j: { kind: 'jar' },
        c: { kind: 'crate' },
        x: { kind: 'sconce', id: 'g4' },
        m: { kind: 'moss' },
      },
      doors: {
        N: { to: 'G6', toDoor: 'S', type: 'logic' },
        E: { to: 'G2', toDoor: 'W', type: 'key' },
        S: { to: 'G5', toDoor: 'N', type: 'open' },
      },
      build(R) {
        const g = R.game;
        wick(R, 'hello', 'No floor… but look, faint tiles over the pit. They brighten when the lantern does!', { delay: 1.0, t: 4.5 });
        R.area.updaters.push(() => { if (!R.tipped && g.player.pos.x > 0) { R.tipped = true; g.tip('lightprint'); } });
        near(R, 'u', 3.5, () => { if (!g.state.items.focus && !R.flag('sock')) g.hud.subtitle('Wick', 'A brass sun-socket. It wants a beam of light — a real beam. We can’t make one… yet.', 4.5); });
      },
      hint(R) {
        const g = R.game;
        if (!g.state.items.focus) return 'Hold the lantern bright and the lightprint tiles go solid. Keep it bright and walk across — quickly!';
        if (!R.flag('sock')) return 'Aim the Focus Lens at the brass socket by the north door!';
        return null;
      },
    },

    // ------------------------------------------------------------ G5 Hollow Kiln (Hush Wraith, Focus Lens)
    G5: {
      name: 'Hollow Kiln', gx: 0, gy: 4,
      grid: [
        '######N######',
        '#...........#',
        '#..1.....2..#',
        '#...........#',
        '#...........#',
        '#.....F.....E',
        '#...........#',
        '#...........#',
        '#..3.....4..#',
        '#...........#',
        '#############',
      ],
      legend: {
        1: { kind: 'floor' }, 2: { kind: 'floor' }, 3: { kind: 'floor' }, 4: { kind: 'floor' },
        F: { kind: 'pedestal', item: 'focus', hiddenUntil: (g) => !!g.state.flags[`${ID}_G5_wraith`], after: async (g) => {
          g.state.oil = g.state.oilMax;
          g.tip('focus', true);
          g.hud.subtitle('Wick', 'A real beam! Remember the brass socket by the north door in the lightprint hall? Let’s wake it up!', 5.5);
        } },
      },
      doors: {
        N: { to: 'G4', toDoor: 'S', type: 'open' },
        E: { to: 'G1', toDoor: 'W', type: 'shutter', opener: true },
      },
      build(R) {
        const g = R.game, area = R.area, done = R.flag('wraith');
        const braz = ['1', '2', '3', '4'].map((ch) => { const p = R.cell(...R.find(ch)); return area.addEntity(new Brazier(g, area, { id: 'g5' + ch, x: p.x, y: p.y, z: p.z, lit: done })); });
        const pools = braz.map((b) => { const l = Math.hypot(b.pos.x, b.pos.z); return area.addEntity(new ShadowPool(g, area, { x: b.pos.x - b.pos.x / l * 2.4, y: b.pos.y, z: b.pos.z - b.pos.z / l * 2.4, brazier: b })); });
        if (done) return;
        const wraith = area.addEntity(new HushWraith(g, area, { x: pools[0].pos.x, y: 0, z: pools[0].pos.z, yaw: 0, pools, onDefeat: () => win() }));
        let started = false;
        area.addTrigger({ x: 0, z: 0, r: 5.5, enabled: () => !started && !g.cutscene, onEnter: () => start() });
        wick(R, 'hello', 'Four cold braziers… and those puddles of dark. I don’t like this room, Rowan.', { delay: 0.8 });
        function start() {
          started = true;
          R.lockdown(true);
          g.musicOverride = 'miniboss';
          g.hud.nameCard('Hush Wraith', 'it drinks the dark between the fires', 'boss');
          g.boss = wraith; wraith.start();
          setTimeout(() => { if (!wraith.dead) g.hud.subtitle('Wick', 'It hides in the shadow pools! Light the braziers — every fire dries a pool. Leave it nowhere to hide!', 5); }, 1800);
        }
        function win() {
          g.boss = null; g.musicOverride = null;
          R.setFlag('wraith');
          for (const b of braz) b.ignite('flare');
          R.lockdown(false);
          g.audio.music.stinger('victory');
          g.hud.subtitle('Wick', 'It’s gone! And look — something’s shining on the pedestal!', 4);
          g.saveGame('auto');
        }
      },
      hint(R) {
        const g = R.game;
        if (!R.flag('wraith')) return 'Light every brazier with a Flare! When there are no shadows left, it can’t sink away — then hit it!';
        if (!g.state.items.focus) return 'The pedestal in the middle!';
        return null;
      },
    },

    // ------------------------------------------------------------ G6 Mirror Atrium
    G6: {
      name: 'Mirror Atrium', gx: 0, gy: 2,
      grid: [
        '#####N#########',
        '####...       #',
        '#u   L   M    #',
        '#### L        #',
        '#    L        #',
        '#    L        #',
        '#    L        #',
        '#    L        #',
        '#.........k...#',
        '#x............E',
        '#..v......m.v.#',
        '#.....c.......#',
        '#######S#######',
      ],
      legend: {
        u: { kind: 'socket', yaw: Math.PI / 2, bounced: true, persist: 'sock', onPowered: (R) => { R.game.hud.subtitle('Wick', 'Yes! The old walkway’s lighting up — tile by tile!', 3.5); R.game.audio.music.stinger('solved'); R.game.saveGame('auto'); } },
        L: { kind: 'lightprint', pit: true, solidWhen: (R) => R.flag('sock') },
        M: { kind: 'mirror', step: 1, reach: 0.2 },
        k: { kind: 'lever', label: 'Turn far mirror', yaw: Math.PI, action: (R) => R.get('M').turn(1) },
        x: { kind: 'sconce', id: 'g6' },
        v: { kind: 'enemy', type: 'beetle' },
        m: { kind: 'moss' },
        c: { kind: 'crate' },
      },
      doors: {
        S: { to: 'G4', toDoor: 'N', type: 'logic' },
        N: { to: 'G7', toDoor: 'S', type: 'open' },
        E: { to: 'G8', toDoor: 'W', type: 'key' },
      },
      build(R) {
        const g = R.game;
        wick(R, 'hello', 'A mirror out on that pillar, and a crank down here… and a silver socket tucked in the far wall. Bounce the beam off the mirror, into the socket?', { delay: 1.2, t: 6 });
        R.area.updaters.push(() => { if (!R.tipped && g.state.items.focus && !g.cutscene) { R.tipped = true; g.tip('mirror'); } });
      },
      hint(R) {
        if (!R.flag('sock')) {
          const step = R.get('M').step % 4;
          if (step !== 3) return 'Stand right below the far mirror and shine the beam up at it. If the light goes the wrong way, turn it with the crank.';
          return 'The mirror’s angled at the socket now! Stand in line below it and shine the beam straight up at it.';
        }
        return null;
      },
    },

    // ------------------------------------------------------------ G7 Rope Chasm (Rust Key, Starmote)
    G7: {
      name: 'Rope Chasm', gx: 0, gy: 1,
      grid: [
        '#############',
        '#..t.....a..#',
        '#...........#',
        '#.....r.....#',
        '#           #',
        '#        f  #',
        '#           #',
        '#...........#',
        '#.C.......h.#',
        '#..j......m.#',
        '######S######',
      ],
      legend: {
        t: { kind: 'chest', id: 'gw_key2', yaw: 0, contents: { key: true } },
        a: { kind: 'enemy', type: 'wisp' },
        r: { kind: 'floor' },
        f: { kind: 'brazier', beamOnly: true, persist: 'far' },
        C: { kind: 'custom', make: (R, p) => {
          const cage = R.area.addEntity(new Cage(R.game, R.area, { x: p.x, y: p.y, z: p.z, persist: R.flagName('cage') }));
          R.cage = cage;
          R.area.addEntity(new Starmote(R.game, R.area, { id: 'sm_g7', x: p.x, y: p.y + 1.1, z: p.z }));
          return cage;
        } },
        h: { kind: 'enemy', type: 'hushling' },
        j: { kind: 'jar' },
        m: { kind: 'moss' },
      },
      doors: { S: { to: 'G6', toDoor: 'N', type: 'open' } },
      build(R) {
        const g = R.game, area = R.area;
        const at = R.cell(...R.find('r'));
        const pz = at.z + 1; // hinge on the chasm's north lip
        const bridge = area.addEntity(new Drawbridge(g, area, { x: at.x, y: at.y, z: pz, yaw: 0, len: 6, w: 2.2, persist: R.flagName('bridge') }));
        const north = R.Z(0) + 1;
        const ropes = [-0.85, 0.85].map((o, i) => area.addEntity(new Rope(g, area, {
          a: [at.x + o, at.y + 5.9, pz], b: [at.x + o * 1.6, 4.4, north], persist: R.flagName('rope' + i),
          onBurn: () => { if (ropes.every((r) => r.burnt)) { bridge.drop(); g.hud.subtitle('Wick', 'Timber! The bridge is down!', 3); g.saveGame('auto'); } else g.hud.subtitle('Wick', 'One rope gone — now the other!', 2.5); },
        })));
        area.onLit = (b) => { if (b === R.get('f') && b.lit && !R.cage.open) { R.cage.setOpen(); g.hud.subtitle('Wick', 'The far brazier caught — and the cage by the door is rising!', 3.5); g.saveGame('auto'); } };
        if (R.flag('far') && !R.cage.open) R.cage.setOpen();
        wick(R, 'hello', 'The bridge is pulled up on the far side, held by two ropes… Ropes burn, don’t they?', { delay: 1.0 });
      },
      hint(R) {
        const g = R.game;
        if (!R.flag('bridge')) return 'Aim the beam at the ropes holding the bridge up. Keep it on them until they catch!';
        if (!g.state.flags.gw_key2) return 'The chest over the bridge!';
        if (!R.flag('far')) return 'That brazier out in the middle of the chasm… the beam can reach it even if we can’t.';
        if (!g.state.starmotes.includes('sm_g7')) return 'The cage by the door opened — there’s a Starmote in it!';
        return null;
      },
    },

    // ------------------------------------------------------------ G8 Slag Floor (clear room)
    G8: {
      name: 'Slag Floor', gx: 1, gy: 2,
      grid: [
        '#####N#####',
        '#.........#',
        '#.v.....v.#',
        '#...o.o...#',
        '#....h....#',
        'W.........#',
        '#...o.o...#',
        '#.h..t..h.#',
        '#.........#',
        '#.j.....j.#',
        '#####S#####',
      ],
      legend: {
        v: { kind: 'enemy', type: 'beetle' },
        h: { kind: 'enemy', type: 'hushling' },
        t: { kind: 'chest', id: 'gw_bits8', yaw: 0, contents: { bits: 25 }, hiddenUntil: (g) => !!g.state.flags[`${ID}_G8_clear`] },
        j: { kind: 'jar' },
      },
      doors: {
        W: { to: 'G6', toDoor: 'E', type: 'key' },
        N: { to: 'G9', toDoor: 'S', type: 'logic' },
        S: { to: 'G2', toDoor: 'N', type: 'shutter', opener: true },
      },
      build(R) {
        R.clearRoom({ onClear: (R) => { R.door('N').setOpen(true); R.game.hud.subtitle('Wick', 'That’s all of them! The doors are open — and a chest appeared!', 3.5); } });
      },
      hint(R) {
        if (!R.flag('clear')) return 'Beat every last one of them! Flip the beetles with a charged sweep, and Flare the Hushlings.';
        return 'The shutter on the south side lifts from here — a shortcut back to the gallery.';
      },
    },

    // ------------------------------------------------------------ G9 Warden's Vault (Warden Seal)
    G9: {
      name: 'Warden’s Vault', gx: 1, gy: 1,
      grid: [
        '########N########',
        '#       ........#',
        '#       ....C...#',
        '#       ..a.....#',
        '#       ........#',
        '# ...   .....####',
        '# .M.LLL.....  u#',
        '# ...   .....####',
        '#       ........#',
        '#       ..a.....#',
        '#       ........#',
        '#.m............x#',
        '########S########',
      ],
      legend: {
        M: { kind: 'mirror', step: 3 },
        L: { kind: 'lightprint', pit: true },
        u: { kind: 'socket', yaw: -Math.PI / 2, bounced: true, persist: 'sock', onPowered: (R) => { R.cage.setOpen(); R.game.hud.subtitle('Wick', 'The silver socket took it! The vault cage is opening!', 3.5); R.game.saveGame('auto'); } },
        C: { kind: 'custom', chestId: 'gw_seal', make: (R, p) => {
          const cage = R.area.addEntity(new Cage(R.game, R.area, { x: p.x, y: p.y, z: p.z, size: 2.1, persist: R.flagName('cage') }));
          R.cage = cage;
          R.area.addEntity(new Chest(R.game, R.area, { id: 'gw_seal', x: p.x, y: p.y, z: p.z, big: true, yaw: 0, contents: { seal: true }, lockedUntil: () => cage.open }));
          return cage;
        } },
        a: { kind: 'enemy', type: 'wisp' },
        m: { kind: 'moss' },
        x: { kind: 'sconce', id: 'g9' },
      },
      doors: {
        S: { to: 'G8', toDoor: 'N', type: 'logic' },
        N: { to: 'G10', toDoor: 'S', type: 'boss' },
      },
      build(R) {
        const g = R.game;
        wick(R, 'hello', 'The Warden Seal, in a cage! And another silver socket at the end of that slot in the wall. A mirror on the island… lightprints to get there.', { delay: 1.2, t: 6 });
      },
      hint(R) {
        const g = R.game;
        if (!R.flag('sock')) {
          const s = R.get('M').step % 4;
          if (s !== 1 && s !== 2) return 'Cross the lightprints to the island and turn the mirror so it faces down the slot to the silver socket. Then bounce the beam off it!';
          return 'The mirror looks lined up. Shine the beam onto it — from straight below it, or from right beside it on the island.';
        }
        if (!g.state.seals[ID]) return 'The cage is open — the big chest!';
        if (!g.state.flags[`${ID}_sealUsed`]) return 'The great door at the top. The Warden Seal will open it. Light the sconce first!';
        return null;
      },
    },

    // ------------------------------------------------------------ G10 Bellows Furnace (boss + Kiln Lamp)
    G10: {
      name: 'Bellows Furnace', gx: 1, gy: 0, boss: true, music: 'glassworks',
      fixedCam: { follow: [0, 10.5, 11], center: [0, 0, 0.5], centerW: 0.3 },
      grid: [
        '###############',
        '#.............#',
        '#......L......#',
        '#..q.......r..#',
        '#.............#',
        '#.............#',
        '#.............#',
        '#......B......#',
        '#.............#',
        '#.............#',
        '#.............#',
        '#..t.......y..#',
        '#.............#',
        '#.............#',
        '#######S#######',
      ],
      legend: {
        L: { kind: 'floor' }, B: { kind: 'floor' },
        q: { kind: 'mirror', step: 1 }, r: { kind: 'mirror', step: 7 },
        t: { kind: 'mirror', step: 3 }, y: { kind: 'mirror', step: 5 },
      },
      doors: { S: { to: 'G9', toDoor: 'N', type: 'boss' } },
      build(R) {
        const g = R.game, area = R.area, st = g.state;
        const lp = R.cell(...R.find('L')), bp = R.cell(...R.find('B'));
        decorate(R, 'lamp', lp);
        area.addEntity(new GreatLamp(g, area, { x: lp.x, y: lp.y, z: lp.z, flag: 'gl1', color: 0xffb860, ready: () => R.flag('beaten'), onLit: () => relit() }));
        // after the lamp burns: a quick way back to the yard
        area.addInteract({ pos: { x: lp.x, y: lp.y, z: lp.z + 3.2 }, radius: 2.2, height: 3, anyAngle: true, label: 'Return to the yard', enabled: () => !!st.flags.gl1, action: () => g.go('moor', 'glassworksDoor') });
        const mirrors = [...['q', 'r', 't', 'y'].map((ch) => R.get(ch))];
        if (R.flag('beaten')) return;
        const boss = area.addEntity(new OldBellows(g, area, { x: bp.x, y: bp.y, z: bp.z, yaw: 0, mirrors, onDefeat: () => win() }));
        area.onEnter = () => intro();
        const begin = () => { g.boss = boss; g.musicOverride = 'boss'; boss.start(); };
        function intro() {
          R.lockdown(true);
          if (R.flag('met')) { g.hud.nameCard('Old Bellows', 'the kiln that walks', 'boss'); g.audio.sfx('bossRoar', boss.pos); begin(); return; }
          R.setFlag('met');
          g.cutsceneRunner.play(async (cs) => {
            await cs.cam([bp.x + 3, 4.5, bp.z + 11], [bp.x, 2.2, bp.z], 0);
            cs.sfx('rumble', boss.pos); cs.shake(0.35);
            await cs.wait(1.1);
            cs.sfx('bossRoar', boss.pos);
            g.hud.nameCard('Old Bellows', 'the kiln that walks', 'boss');
            await cs.cam([bp.x - 2, 3.2, bp.z + 7], [bp.x, 2.8, bp.z], 1.6);
            await cs.say([{ who: 'Wick', text: 'That’s not a furnace. That’s a furnace with LEGS.' }, { who: 'Wick', text: 'Its front is all smoked glass… but there’s a vent glowing on its back. And mirrors all round the room!' }]);
          }).then(begin);
        }
        function win() {
          g.boss = null; g.musicOverride = null;
          R.setFlag('beaten'); g.audio.music.stinger('victory');
          g.cutsceneRunner.play(async (cs) => {
            await cs.cam([boss.pos.x + 5, 4, boss.pos.z + 7], [boss.pos.x, 1.6, boss.pos.z], 0);
            await cs.wait(2.2);
            g.fx.burst(boss.pos.x, boss.pos.y + 1.5, boss.pos.z, 0xffb060, 40, 6); cs.sfx('poof', boss.pos);
            boss.remove = true;
            await cs.wait(0.8);
            await cs.cam([lp.x + 5, 3.5, lp.z + 9], [lp.x, 4, lp.z], 1.8);
            await cs.say([{ who: 'Wick', text: 'It’s done for! And there — the Kiln Lamp. Cold, but whole.' }]);
          }, { skippable: true }).then(async () => {
            st.maxEmbers++; st.hp = st.maxEmbers * 4;
            await g.itemCard({ icon: 'shard', title: 'Kiln Heart', text: `The Old Bellows leaves behind a coal that never cools. It joins your embers — you now have ${st.maxEmbers}.`, stinger: 'shard' });
            R.lockdown(false);
            g.saveGame('auto');
            g.hud.subtitle('Wick', 'Now the lamp, Rowan! Go right up to it and Flare!', 4);
          });
        }
        function relit() {
          st.flags.gl1 = true;
          g.state.checkpoint = { area: 'moor', spawn: 'glassworksDoor' };
          g.cutsceneRunner.play(async (cs) => {
            g.audio.music.stinger('greatlamp');
            await cs.cam([lp.x + 7, 3, lp.z + 10], [lp.x, 4.2, lp.z], 0);
            await cs.wait(1.6);
            cs.shake(0.25);
            await cs.cam([lp.x + 3, 8, lp.z + 13], [lp.x, 5, lp.z], 3.2);
            await cs.say([{ who: 'Wick', text: 'It’s burning! The whole Kiln Lamp is burning!' }, { who: 'Wick', text: 'Can you feel it? It’s pushing the Hush back — out through the walls, all the way over the moor!' }, { who: 'Wick', text: 'One lamp lit. Let’s go and see what it did out there.' }]);
          }).then(() => g.go('moor', 'glassworksDoor'));
        }
      },
      hint(R) {
        if (!R.flag('beaten')) return 'Its glass front turns the beam. Shine the beam at a mirror behind it so the light bounces into the vent on its back. Jump the shockwaves, Flare the molten blobs back!';
        if (!R.game.state.flags.gl1) return 'Walk up to the Kiln Lamp and Flare!';
        return null;
      },
    },
  },
  hint: progress,
};

export async function build(area, roomId, spawn) {
  const R = buildRoom(area, GLASSWORKS, roomId, spawn);
  const roomHint = area.hint;
  area.hint = () => roomHint() || progress(area.game);
  return R;
}

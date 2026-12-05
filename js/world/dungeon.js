// Dungeon rooms authored as ASCII grids (2 m cells) with an optional height layer and a legend.
//
//   '#' wall      '.' floor     ' ' pit (no floor)     'o' column     '=' railing (blocks walking, not light)
//   N S E W       doors on the outer wall (n s e w for a second door on the same side: ids N2 S2 E2 W2)
//   other letters  objects from the room's legend, standing on that cell's floor
//
// hgrid (same size) gives floor levels as digits: level × 0.4 m ('.' or any non-digit = 0).
// Doors: { to, toDoor, type: open|key|boss|shutter|logic|exit, opener (shutters) }.
// Each room becomes its own Area; walking through a door loads the neighbour behind a fade.
import * as THREE from 'three';
import { MeshBuilder, PAL } from './kit.js';
import { M } from './materials.js';
import { Exit, Chest, Brazier, Starmote, Sign, Thorns, EmberShard } from '../entities/props.js';
import { Sprout, Pane } from '../entities/garden.js';
import { Breakable, Glowmoss } from '../entities/items.js';
import { HushZone } from './hush.js';
import { spawnEnemy } from '../entities/enemy.js';
import { Sconce, DungeonDoor, Mirror, SunSocket, PushBlock, Plate, Lightprint, Lever, Pedestal, Cage } from '../entities/dungeonprops.js';

export const CELL = 2, LV = 0.4, WALL_H = 5.2, PIT_Y = -9;
// hgrid characters: digits 0-9, then a-z for 10-35 (so 'g' = 16 = 6.4 m)
function levelOf(ch) { if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - 48; if (ch >= 'a' && ch <= 'z') return ch.charCodeAt(0) - 87; return 0; }
const SIDES = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };

export function doorFlag(dungeon, a, b) { const [x, y] = [a, b].sort(); return `${dungeon}_door_${x}_${y}`; }

// Map description shared by the pause map and the validator.
export function dungeonMap(D) {
  const rooms = [], links = [], seen = new Set();
  for (const [id, r] of Object.entries(D.rooms)) {
    const chests = [];
    for (const v of Object.values(r.legend || {})) { if (v && v.kind === 'chest') chests.push(v.id); else if (v && v.chestId) chests.push(v.chestId); }
    rooms.push({ id, gx: r.gx, gy: r.gy, name: r.name, chest: chests, boss: !!r.boss });
    for (const [, d] of Object.entries(r.doors || {})) {
      if (d.type === 'exit' || !D.rooms[d.to]) continue;
      const key = [id, d.to].sort().join('|'); if (seen.has(key)) continue; seen.add(key);
      links.push([id, d.to, d.type === 'key' ? 'locked' : d.type === 'boss' ? 'boss' : d.type === 'shutter' ? 'shortcut' : 'open']);
    }
  }
  return { kind: 'dungeon', rooms, links };
}

// Emit a quad facing direction (nx,ny,nz) into a MeshBuilder's raw arrays.
function quad(b, p0, p1, p2, p3, n, color, jitter = 0.05) {
  const c = new THREE.Color(color); const j = 1 + (b.rand() - 0.5) * 2 * jitter;
  const r = c.r * j, g = c.g * j, bl = c.b * j;
  // choose winding so the face normal matches n
  const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
  const tri = flip ? [p0, p2, p1, p0, p3, p2] : [p0, p1, p2, p0, p2, p3];
  for (const p of tri) { b.pos.push(p[0], p[1], p[2]); b.col.push(r, g, bl); b.nor.push(n[0], n[1], n[2]); }
}

export class RoomBuilder {
  constructor(area, D, roomId) {
    this.area = area; this.game = area.game; this.D = D; this.id = roomId; this.room = D.rooms[roomId];
    const grid = this.room.grid;
    this.rows = grid.length; this.cols = grid[0].length;
    for (const row of grid) if (row.length !== this.cols) console.error(`room ${roomId}: ragged row "${row}"`);
    if (this.room.hgrid) { if (this.room.hgrid.length !== this.rows) console.error(`room ${roomId}: hgrid rows`); for (const row of this.room.hgrid) if (row.length !== this.cols) console.error(`room ${roomId}: ragged hgrid row "${row}"`); }
    this.doors = {}; this.doorCells = {}; this.ents = {}; this.enemies = []; this.blocks = [];
    this.palette = { ...DEFAULT_PAL, ...(D.palette || {}), ...(this.room.palette || {}) };
    this.wallH = this.room.wallH || D.wallH || WALL_H;
  }
  get f() { return this.game.state.flags; }
  ch(c, r) { return r >= 0 && r < this.rows && c >= 0 && c < this.cols ? this.room.grid[r][c] : '#'; }
  inGrid(c, r) { return r >= 0 && r < this.rows && c >= 0 && c < this.cols; }
  isWall(c, r) { return this.ch(c, r) === '#'; }
  legendOf(c, r) { return (this.room.legend || {})[this.ch(c, r)]; }
  isDoorCh(ch) { return 'NSEWnsew'.includes(ch) && ch !== ''; }
  isPit(c, r) { const ch = this.ch(c, r); if (ch === ' ') return true; const l = this.legendOf(c, r); return !!(l && l.pit); }
  rawLevel(c, r) { const h = this.room.hgrid; if (!h || !this.inGrid(c, r)) return 0; return levelOf(h[r][c]); }
  level(c, r) {
    if (this.isDoorCh(this.ch(c, r)) && this.doorCells[`${c},${r}`]) { const dc = this.doorCells[`${c},${r}`]; return this.rawLevel(dc.ic, dc.ir); }
    return this.rawLevel(c, r);
  }
  X(c) { return (c - (this.cols - 1) / 2) * CELL; }
  Z(r) { return (r - (this.rows - 1) / 2) * CELL; }
  floorY(c, r) { return this.isPit(c, r) ? PIT_Y : this.level(c, r) * LV; }
  cell(c, r) { return { x: this.X(c), y: this.isPit(c, r) ? this.rawLevel(c, r) * LV : this.level(c, r) * LV, z: this.Z(r), c, r }; }
  find(ch) { for (let r = 0; r < this.rows; r++) { const c = this.room.grid[r].indexOf(ch); if (c >= 0) return [c, r]; } return null; }
  findAll(ch) { const out = []; for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (this.room.grid[r][c] === ch) out.push([c, r]); return out; }
  get(ch) { const e = this.ents[ch]; return Array.isArray(e) ? e[0] : e; }
  all(ch) { return this.ents[ch] || []; }
  door(id) { return this.doors[id]; }
  flagName(n) { return `${this.D.id}_${this.id}_${n}`; }
  flag(n) { return !!this.f[this.flagName(n)]; }
  setFlag(n) { this.f[this.flagName(n)] = true; }
  rand() { return this.area.rand(); }

  // ---------------------------------------------------------------- geometry
  buildGeometry() {
    const { area, cols, rows } = this; const P = this.palette;
    const b = area.ctx.b, world = this.game.world;
    // doors first (their floor level comes from the inward neighbour)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const ch = this.ch(c, r); if (!this.isDoorCh(ch)) continue;
      const side = r === 0 ? 'N' : r === rows - 1 ? 'S' : c === 0 ? 'W' : c === cols - 1 ? 'E' : null;
      if (!side) { console.error(`room ${this.id}: door char ${ch} not on the outer wall`); continue; }
      const id = ch === ch.toUpperCase() ? ch : ch.toUpperCase() + '2';
      const [dx, dz] = SIDES[side];
      this.doorCells[`${c},${r}`] = { id, side, c, r, ic: c - dx, ir: r - dz, dx, dz };
    }
    // floor tops and drops
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (this.isWall(c, r) || this.isPit(c, r)) continue;
      const x = this.X(c), z = this.Z(r), y = this.level(c, r) * LV, h = CELL / 2;
      const alt = ((c + r) % 2) ? P.floor : P.floorAlt;
      quad(b, [x - h, y, z - h], [x + h, y, z - h], [x + h, y, z + h], [x - h, y, z + h], [0, 1, 0], alt, 0.07);
      // grout lines (thin darker inset) for a tiled look
      quad(b, [x - h, y + 0.005, z - h], [x + h, y + 0.005, z - h], [x + h, y + 0.005, z - h + 0.06], [x - h, y + 0.005, z - h + 0.06], [0, 1, 0], P.grout, 0.02);
      quad(b, [x - h, y + 0.005, z - h], [x - h + 0.06, y + 0.005, z - h], [x - h + 0.06, y + 0.005, z + h], [x - h, y + 0.005, z + h], [0, 1, 0], P.grout, 0.02);
      for (const [sd, [dx, dz]] of Object.entries(SIDES)) {
        const nc = c + dx, nr = r + dz;
        if (this.isWall(nc, nr) && this.inGrid(nc, nr)) continue;
        const ny = this.inGrid(nc, nr) ? this.floorY(nc, nr) : PIT_Y;
        if (!this.inGrid(nc, nr) && this.doorCells[`${c},${r}`]) continue; // corridor stub continues outward
        if (ny >= y - 0.001) continue;
        const ex = x + dx * h, ez = z + dz * h;
        const a0 = dx ? [ex, ny, z - h] : [x - h, ny, ez], a1 = dx ? [ex, ny, z + h] : [x + h, ny, ez];
        const top = Math.min(y, ny + 0.6);
        quad(b, a0, a1, [a1[0], y, a1[2]], [a0[0], y, a0[2]], [dx, 0, dz], y - ny > 1 ? P.pitWall : P.step, 0.06);
        if (y - ny > 0.8 && ny > PIT_Y + 1) quad(b, [a0[0] + dx * 0.01, ny, a0[2] + dz * 0.01], [a1[0] + dx * 0.01, ny, a1[2] + dz * 0.01], [a1[0] + dx * 0.01, top, a1[2] + dz * 0.01], [a0[0] + dx * 0.01, top, a0[2] + dz * 0.01], [dx, 0, dz], P.stepDark, 0.04);
        if (y - ny > 2 && sd) quad(b, [a0[0] + dx * 0.012, y - 0.35, a0[2] + dz * 0.012], [a1[0] + dx * 0.012, y - 0.35, a1[2] + dz * 0.012], [a1[0] + dx * 0.012, y, a1[2] + dz * 0.012], [a0[0] + dx * 0.012, y, a0[2] + dz * 0.012], [dx, 0, dz], P.trim, 0.03);
      }
    }
    // floor colliders: horizontal runs of equal-height cells
    for (let r = 0; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        if (this.isWall(c, r) || this.isPit(c, r)) { c++; continue; }
        const lv = this.level(c, r); let c2 = c;
        while (c2 + 1 < cols && !this.isWall(c2 + 1, r) && !this.isPit(c2 + 1, r) && this.level(c2 + 1, r) === lv) c2++;
        const x0 = this.X(c) - CELL / 2, x1 = this.X(c2) + CELL / 2, y = lv * LV;
        world.addBox({ x: (x0 + x1) / 2, z: this.Z(r), y0: y - 3, y1: y, hx: (x1 - x0) / 2, hz: CELL / 2, tag: 'floor', camera: true, surface: this.room.surface || this.D.surface });
        c = c2 + 1;
      }
    }
    // walls: faces only where they border open space (see-through from outside the room)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (!this.isWall(c, r)) continue;
      const x = this.X(c), z = this.Z(r), h = CELL / 2;
      for (const [dx, dz] of Object.values(SIDES)) {
        const nc = c + dx, nr = r + dz;
        if (!this.inGrid(nc, nr) || this.isWall(nc, nr)) continue;
        const ny = this.floorY(nc, nr);
        const ex = x + dx * h, ez = z + dz * h;
        const a0 = dx ? [ex, 0, z - h] : [x - h, 0, ez], a1 = dx ? [ex, 0, z + h] : [x + h, 0, ez];
        const band = (y0, y1, col, j = 0.06, inset = 0) => quad(b, [a0[0] + dx * inset, y0, a0[2] + dz * inset], [a1[0] + dx * inset, y0, a1[2] + dz * inset], [a1[0] + dx * inset, y1, a1[2] + dz * inset], [a0[0] + dx * inset, y1, a0[2] + dz * inset], [dx, 0, dz], col, j);
        const base = Math.max(ny, PIT_Y);
        const fy = ny <= PIT_Y + 0.01 ? this.rawLevel(nc, nr) * LV : ny;
        if (ny <= PIT_Y + 0.01) band(PIT_Y, fy - 0.2, P.pitWall, 0.08);
        band(Math.max(base, fy - 0.2), fy + 0.9, P.wallBase, 0.08);
        // brick courses
        const top = this.wallH, courses = 6;
        for (let i = 0; i < courses; i++) { const y0 = fy + 0.9 + (top - fy - 0.9) * i / courses, y1 = fy + 0.9 + (top - fy - 0.9) * (i + 1) / courses; band(y0, y1, i % 2 ? P.wall : P.wallAlt, 0.1); }
        band(fy + 0.9, fy + 1.02, P.trim, 0.03, 0.04);
        band(top - 0.35, top, P.wallTop, 0.04, 0.05);
      }
      quad(b, [x - h, this.wallH, z - h], [x + h, this.wallH, z - h], [x + h, this.wallH, z + h], [x - h, this.wallH, z + h], [0, 1, 0], P.cap, 0.05);
    }
    for (let r = 0; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        if (!this.isWall(c, r)) { c++; continue; }
        let c2 = c; while (c2 + 1 < cols && this.isWall(c2 + 1, r)) c2++;
        const x0 = this.X(c) - CELL / 2, x1 = this.X(c2) + CELL / 2;
        world.addBox({ x: (x0 + x1) / 2, z: this.Z(r), y0: PIT_Y - 2, y1: this.wallH + 4, hx: (x1 - x0) / 2, hz: CELL / 2, tag: 'wall', camera: false });
        c = c2 + 1;
      }
    }
    // columns and railings
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const ch = this.ch(c, r), x = this.X(c), z = this.Z(r), y = this.level(c, r) * LV;
      if (ch === 'o') {
        b.cylT(x, y, z, 0.55, 0.62, this.wallH - y, P.column, 8);
        b.cyl(x, y, z, 0.78, 0.35, P.wallBase, 8); b.cyl(x, this.wallH - 0.45, z, 0.75, 0.3, P.trim, 8);
        world.addCyl({ x, z, r: 0.7, y0: y - 1, y1: this.wallH + 2, tag: 'solid', camera: false });
      } else if (ch === '=') {
        // posts + rail; along whichever axis has railing neighbours
        const horiz = this.ch(c - 1, r) === '=' || this.ch(c + 1, r) === '=' || !(this.ch(c, r - 1) === '=' || this.ch(c, r + 1) === '=');
        const yaw = horiz ? 0 : Math.PI / 2;
        b.box(x, y + 1.42, z, CELL, 0.14, 0.2, P.trim, { yaw }); b.box(x, y + 0.55, z, CELL, 0.1, 0.12, P.trim, { yaw });
        for (let i = 0; i < 4; i++) { const o = -0.75 + i * 0.5; b.boxB(x + (horiz ? o : 0), y, z + (horiz ? 0 : o), 0.1, 1.45, 0.1, P.rail); }
        world.addBox({ x, z, y0: y, y1: y + 1.55, hx: horiz ? CELL / 2 : 0.15, hz: horiz ? 0.15 : CELL / 2, tag: 'rail', camera: false, beam: false });
      }
    }
    // the dark below the pits
    const W = cols * CELL, H = rows * CELL;
    quad(b, [-W / 2, PIT_Y, -H / 2], [W / 2, PIT_Y, -H / 2], [W / 2, PIT_Y, H / 2], [-W / 2, PIT_Y, H / 2], [0, 1, 0], 0x07050a, 0);
    this.game.world.killY = PIT_Y + 3;
  }

  // ---------------------------------------------------------------- doors, stubs, spawns
  buildDoors() {
    const { area, game, D } = this; const P = this.palette; const b = area.ctx.b, g = area.ctx.g;
    for (const dc of Object.values(this.doorCells)) {
      const spec = (this.room.doors || {})[dc.id];
      if (!spec) { console.error(`room ${this.id}: door ${dc.id} has no spec`); continue; }
      const x = this.X(dc.c), z = this.Z(dc.r), y = this.level(dc.c, dc.r) * LV;
      const yaw = Math.atan2(-dc.dx, -dc.dz); // facing into the room
      // lintel + jamb trims (the neighbouring wall cells already frame the opening)
      const hz = CELL / 2, h = CELL / 2;
      const along = dc.dx ? [0, 1] : [1, 0];

      // the wall above the opening: room-facing quads only, so it vanishes when the camera looks in from outside
      { const fx = x - dc.dx * h, fz = z - dc.dz * h, a = along;
        quad(b, [fx - a[0] * h, y + 3.35, fz - a[1] * h], [fx + a[0] * h, y + 3.35, fz + a[1] * h], [fx + a[0] * h, this.wallH, fz + a[1] * h], [fx - a[0] * h, this.wallH, fz - a[1] * h], [-dc.dx, 0, -dc.dz], P.wall, 0.06);
        quad(b, [x - h, this.wallH, z - h], [x + h, this.wallH, z - h], [x + h, this.wallH, z + h], [x - h, this.wallH, z + h], [0, 1, 0], P.cap, 0.05); }
      b.box(x - dc.dx * 0.5, y + 3.25, z - dc.dz * 0.5, along[0] ? CELL + 0.5 : 0.3, 0.3, along[1] ? CELL + 0.5 : 0.3, P.trim);
      for (const s of [-1, 1]) b.boxB(x + along[0] * s * (hz + 0.02) - dc.dx * 0.5, y, z + along[1] * s * (hz + 0.02) - dc.dz * 0.5, along[0] ? 0.3 : 0.4, 3.25, along[1] ? 0.3 : 0.4, P.trim);
      // corridor stub beyond the doorway, fading into darkness (or daylight for the way out)
      const sx = x + dc.dx * CELL, sz = z + dc.dz * CELL;
      quad(b, [sx - h, y, sz - h], [sx + h, y, sz - h], [sx + h, y, sz + h], [sx - h, y, sz + h], [0, 1, 0], P.floorAlt, 0.05);
      const endX = sx + dc.dx * h, endZ = sz + dc.dz * h;
      const e0 = [endX - along[0] * h, y, endZ - along[1] * h], e1 = [endX + along[0] * h, y, endZ + along[1] * h];
      const endCol = spec.type === 'exit' ? (game.daynight && game.daynight.isNight && game.daynight.isNight() ? 0x2a3a6a : 0xfff0c8) : 0x050308;
      quad(g, e0, e1, [e1[0], y + 3.35, e1[2]], [e0[0], y + 3.35, e0[2]], [-dc.dx, 0, -dc.dz], endCol, 0);
      game.world.addBox({ x: sx, z: sz, y0: y - 3, y1: y, hx: CELL / 2, hz: CELL / 2, tag: 'floor' });
      for (const s of [-1, 1]) game.world.addBox({ x: sx + along[0] * s * (h + 0.3), z: sz + along[1] * s * (h + 0.3), y0: y - 3, y1: y + 6, hx: along[0] ? 0.3 : h, hz: along[1] ? 0.3 : h, tag: 'wall', camera: false });
      // the door itself
      const flag = spec.type === 'exit' ? null : doorFlag(D.id, this.id, spec.to);
      let door = null;
      if (spec.type !== 'exit') {
        door = new DungeonDoor(game, area, { id: dc.id, x: x - dc.dx * 0.25, y, z: z - dc.dz * 0.25, yaw, type: spec.type === 'open' ? 'open' : spec.type, flag: spec.type === 'open' ? null : flag, opener: !!spec.opener });
        area.addEntity(door);
        this.doors[dc.id] = door;
      }
      // spawn just inside, facing in
      const ic = this.cell(dc.ic, dc.ir);
      area.spawns[dc.id] = { x: ic.x, y: ic.y, z: ic.z, yaw };
      if (spec.alias) for (const a of [].concat(spec.alias)) area.spawns[a] = area.spawns[dc.id];
      // walking out
      const to = spec.type === 'exit' ? spec.to : spec.to, toSpawn = spec.toDoor || spec.spawn;
      area.addEntity(new Exit(game, area, { x: sx + dc.dx * 0.4, z: sz + dc.dz * 0.4, hx: dc.dx ? 0.6 : 1.2, hz: dc.dz ? 0.6 : 1.2, to, spawn: toSpawn, enabled: door ? () => door.passable() : undefined }));
    }
  }

  // ---------------------------------------------------------------- legend objects
  buildObjects() {
    const legend = this.room.legend || {};
    const multi = {};
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const ch = this.ch(c, r), L = legend[ch];
      if (!L) continue;
      if (L.multi) { (multi[ch] || (multi[ch] = [])).push([c, r]); continue; }
      const p = this.cell(c, r);
      const e = this.make(L, p, c, r, ch);
      if (e) { if (this.ents[ch]) { if (!Array.isArray(this.ents[ch])) this.ents[ch] = [this.ents[ch]]; this.ents[ch].push(e); } else this.ents[ch] = e; }
    }
    for (const [ch, cells] of Object.entries(multi)) {
      const L = legend[ch];
      let c0 = 1e9, c1 = -1e9, r0 = 1e9, r1 = -1e9;
      for (const [c, r] of cells) { c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
      const box = { x: (this.X(c0) + this.X(c1)) / 2, z: (this.Z(r0) + this.Z(r1)) / 2, hx: (c1 - c0 + 1) * CELL / 2, hz: (r1 - r0 + 1) * CELL / 2, y: this.level(c0, r0) * LV, cells };
      const e = this.makeMulti(L, box, ch);
      if (e) this.ents[ch] = e;
    }
  }

  // which wall is next to a cell (for wall-mounted things)
  wallDir(c, r, pref) {
    const order = pref ? [pref, ...Object.keys(SIDES)] : Object.keys(SIDES);
    for (const s of order) { const [dx, dz] = SIDES[s]; if (this.isWall(c + dx, r + dz)) return [dx, dz]; }
    return [0, -1];
  }

  make(L, p, c, r, ch) {
    const { game, area } = this; const id = L.id || `${this.id}_${ch}_${c}_${r}`;
    const add = (e) => area.addEntity(e);
    const pf = (n) => n ? this.flagName(n) : undefined;
    switch (L.kind) {
      case 'floor': return null;
      case 'brazier': return add(new Brazier(game, area, { id, x: p.x, y: p.y, z: p.z, persist: pf(L.persist), beamOnly: L.beamOnly, duration: L.duration, lit: L.lit, scale: L.scale }));
      case 'chest': return add(new Chest(game, area, { id: L.id, x: p.x + (L.dx || 0), y: p.y, z: p.z + (L.dz || 0), yaw: L.yaw || 0, big: L.big, contents: L.contents, hiddenUntil: L.hiddenUntil, lockedUntil: L.lockedUntil, reach: L.reach }));
      case 'star': return add(new Starmote(game, area, { id: L.id, x: p.x, y: p.y + (L.h ?? 1.1), z: p.z, sneakOnly: L.sneakOnly, nightOnly: L.nightOnly }));
      case 'enemy': { const e = spawnEnemy(game, area, { type: L.type, x: p.x, y: p.y + (L.fly || 0), z: p.z, yaw: L.yaw, ...(L.def || {}) }); if (e && !L.extra) this.enemies.push(e); return e; }
      case 'mirror': return add(new Mirror(game, area, { id, x: p.x, y: p.y, z: p.z, step: L.step || 0, fixed: L.fixed, reach: L.reach }));
      case 'socket': return add(new SunSocket(game, area, { id, x: p.x, y: p.y, z: p.z, yaw: L.yaw || 0, color: L.color, shape: L.shape, bounced: L.bounced, persist: pf(L.persist), hold: L.hold, onPowered: L.onPowered ? (s) => L.onPowered(this, s) : null }));
      case 'block': { const e = add(new PushBlock(game, area, { c, r }, this)); this.blocks.push(e); return e; }
      case 'plate': return add(new Plate(game, area, { c, r, player: L.player }, this));
      case 'lightprint': return add(new Lightprint(game, area, { x: p.x, y: (L.lv ?? 0) * LV, z: p.z, solidWhen: L.solidWhen ? (g) => L.solidWhen(this, g) : null }));
      case 'sconce': return add(new Sconce(game, area, { id: L.id, x: p.x, y: p.y, z: p.z, wall: this.wallDir(c, r, L.wall) }));
      case 'moss': return add(new Glowmoss(game, area, { x: p.x, y: p.y, z: p.z }));
      case 'jar': case 'crate': return add(new Breakable(game, area, { kind: L.kind, x: p.x + (L.dx || 0), y: p.y, z: p.z + (L.dz || 0), yaw: this.rand() * 3, drops: L.drops }));
      case 'sign': return add(new Sign(game, area, { x: p.x, y: p.y, z: p.z, yaw: L.yaw || 0, lines: L.lines, who: L.who }));
      case 'lever': return add(new Lever(game, area, { x: p.x, y: p.y, z: p.z, yaw: L.yaw || 0, label: L.label, action: () => L.action(this) }));
      case 'pedestal': return add(new Pedestal(game, area, { x: p.x, y: p.y, z: p.z, item: L.item, hiddenUntil: L.hiddenUntil, after: L.after }));
      case 'cage': return add(new Cage(game, area, { x: p.x, y: p.y, z: p.z, persist: pf(L.persist) }));
      case 'sprout': return add(new Sprout(game, area, { id, x: p.x + (L.dx || 0), y: p.y, z: p.z + (L.dz || 0), type: L.type, yaw: L.yaw || 0, len: L.len, h: L.h, face: L.face, soil: L.soil, persist: pf(L.persist), push: L.push, power: L.power }));
      case 'pane': return add(new Pane(game, area, { x: p.x + (L.dx || 0), y: p.y, z: p.z + (L.dz || 0), yaw: L.yaw || 0, color: L.color, w: L.w, h: L.h }));
      case 'thorns': return add(new Thorns(game, area, { id, x: p.x + (L.dx || 0), y: p.y, z: p.z + (L.dz || 0), yaw: L.yaw || 0, w: L.w || 2, h: L.h || 2.6, persist: pf(L.persist) }));
      case 'shard': return add(new EmberShard(game, area, { id: L.id, x: p.x, y: p.y + (L.h ?? 1.1), z: p.z }));
      case 'deco': decorate(this, L.what, p, L); return null;
      case 'custom': return L.make(this, p, c, r);
      default: console.error(`room ${this.id}: unknown legend kind ${L.kind}`); return null;
    }
  }

  makeMulti(L, box, ch) {
    const { game, area } = this;
    if (L.kind === 'hush') {
      const z = new HushZone(game, area, { x: box.x, z: box.z, y: box.y, hx: box.hx - 0.2, hz: box.hz - 0.2, height: L.height || 3.6, fixed: true, clearedBy: L.clearedBy ? this.flagName(L.clearedBy) : undefined });
      area.addEntity(z); return z;
    }
    if (L.kind === 'custom') return L.make(this, box, ch);
    return null;
  }

  // Can a push block move into this cell?
  blockFree(c, r, self) {
    if (!this.inGrid(c, r) || this.isWall(c, r) || this.isPit(c, r)) return false;
    const ch = this.ch(c, r);
    if (this.isDoorCh(ch) || ch === 'o' || ch === '=') return false;
    if (this.level(c, r) !== this.level(self.c, self.r)) return false;
    const L = this.legendOf(c, r); if (L && !['plate', 'floor', 'block', 'enemy'].includes(L.kind)) return false;
    for (const bl of this.blocks) if (bl !== self && bl.c === c && bl.r === r) return false;
    const p = this.game.player.pos, cp = this.cell(c, r);
    if (Math.abs(p.x - cp.x) < 1.3 && Math.abs(p.z - cp.z) < 1.3) return false;
    for (const e of this.enemies) if (!e.dead && Math.abs(e.pos.x - cp.x) < 1.2 && Math.abs(e.pos.z - cp.z) < 1.2) return false;
    return true;
  }

  // ---------------------------------------------------------------- rules helpers
  lockdown(on, ids) { for (const [id, d] of Object.entries(this.doors)) if (!ids || ids.includes(id)) d.lockdown(on); }
  aliveEnemies(list = this.enemies) { return list.filter((e) => !e.dead); }

  // A clear room: doors shut once you step in; they open when every listed enemy is beaten.
  clearRoom({ enemies = this.enemies, flag = 'clear', onClear, delay = 0.8 } = {}) {
    const { game, area } = this;
    if (this.flag(flag)) { for (const e of enemies) { e.remove = true; e.dead = true; } return; }
    let state = 'wait', t = 0;
    area.updaters.push((dt) => {
      if (state === 'done') return;
      t += dt;
      if (state === 'wait' && t > delay && !game.cutscene) { state = 'fight'; this.lockdown(true); game.hud.subtitle('Wick', 'The doors! They’ve shut us in — we have to beat them all!', 3); }
      if (state === 'fight' && this.aliveEnemies(enemies).length === 0) {
        state = 'done'; this.lockdown(false); this.setFlag(flag);
        game.audio.music.stinger('solved'); game.saveGame('auto');
        if (onClear) onClear(this);
      }
    });
  }
}

const DEFAULT_PAL = {
  floor: 0x7a6a5a, floorAlt: 0x6e5e50, grout: 0x4a3e34, step: 0x6a5a4a, stepDark: 0x4a3e34, pitWall: 0x3a2e28,
  wall: 0x8a4a36, wallAlt: 0x7e4432, wallBase: 0x4e3a30, wallTop: 0x5a3428, trim: PAL.brassDark, cap: 0x1e1612,
  column: 0x8a5a44, rail: PAL.iron,
};

// Static dressing (merged into the room mesh); some with collision.
export function decorate(R, what, p, L = {}) {
  const b = R.area.ctx.b, g = R.area.ctx.g, world = R.game.world;
  const x = p.x, y = p.y, z = p.z, yaw = L.yaw || 0;
  switch (what) {
    case 'kiln': // squat brick furnace with a glowing mouth
      b.boxB(x, y, z, 1.9, 2.2, 1.9, 0x7a3e2e, { yaw }); b.cylT(x, y + 2.2, z, 0.7, 0.95, 0.9, 0x6a3428, 6); b.cylT(x, y + 3.1, z, 0.35, 0.45, 2.1, 0x5a2e24, 6);
      g.box(x + Math.sin(yaw) * 0.96, y + 0.7, z + Math.cos(yaw) * 0.96, 0.9, 0.7, 0.06, 0xff8a30, { yaw });
      world.addBox({ x, z, y0: y, y1: y + 2.4, hx: 0.95, hz: 0.95, yaw, tag: 'solid', camera: false });
      R.area.addEmitter({ x: x + Math.sin(yaw) * 1.4, y: y + 0.9, z: z + Math.cos(yaw) * 1.4, color: 0xff7a30, intensity: 1.4, range: 7 });
      break;
    case 'glass': // racks of cooling glassware
      b.boxB(x, y, z, 1.8, 0.1, 0.6, PAL.woodDark, { yaw }); b.boxB(x, y + 1.0, z, 1.8, 0.08, 0.6, PAL.woodDark, { yaw });
      for (const s of [-1, 1]) b.boxB(x + Math.cos(yaw) * s * 0.85, y, z - Math.sin(yaw) * s * 0.85, 0.08, 1.8, 0.6, PAL.woodDark, { yaw });
      for (let i = 0; i < 5; i++) { const o = -0.7 + i * 0.35; const gx = x + Math.cos(yaw) * o, gz = z - Math.sin(yaw) * o; g.cylT(gx, y + 1.08, gz, 0.06, 0.12, 0.35 + (i % 2) * 0.2, [0x5ab0b8, 0xffb860, 0x90d0a0][i % 3], 6); g.ico(gx, y + 0.3, gz, 0.13, [0xffb860, 0x5ab0b8][i % 2], { sy: 1.3 }); }
      world.addBox({ x, z, y0: y, y1: y + 1.9, hx: 0.9, hz: 0.3, yaw, tag: 'solid', camera: false });
      break;
    case 'glowglass': // a glowing glass sculpture moths love
      b.cylT(x, y, z, 0.45, 0.6, 0.8, PAL.stoneDark, 6);
      g.ico(x, y + 1.5, z, 0.55, 0xffd27a, { sy: 1.4 }); g.ico(x + 0.35, y + 1.1, z + 0.1, 0.3, 0xffa860, { sy: 1.6 }); g.ico(x - 0.3, y + 1.2, z - 0.15, 0.28, 0xffe0a0, { sy: 1.5 });
      world.addCyl({ x, z, r: 0.6, y0: y, y1: y + 2.2, tag: 'solid', camera: false });
      R.area.addEmitter({ x, y: y + 1.6, z, color: 0xffc070, intensity: 1.2, range: 7 });
      break;
    case 'pipes': // brass pipes running up a wall
      for (let i = 0; i < 3; i++) b.cyl(x - 0.5 + i * 0.5, y, z, 0.12, R.wallH - y, i % 2 ? PAL.brass : PAL.brassDark, 6);
      break;
    case 'barrels':
      for (const [ox, oz] of [[-0.45, -0.3], [0.45, -0.2], [0, 0.45]]) { b.cylT(x + ox, y, z + oz, 0.38, 0.42, 1.0, PAL.wood, 8); b.cyl(x + ox, y + 0.15, z + oz, 0.43, 0.08, PAL.iron, 8); b.cyl(x + ox, y + 0.8, z + oz, 0.41, 0.08, PAL.iron, 8); }
      world.addCyl({ x, z, r: 0.95, y0: y, y1: y + 1.0, tag: 'solid', camera: false });
      break;
    case 'rubble':
      for (let i = 0; i < 6; i++) b.dodec(x + (R.rand() - 0.5) * 1.4, y + 0.15, z + (R.rand() - 0.5) * 1.4, 0.2 + R.rand() * 0.25, i % 2 ? 0x7a6a5a : 0x8a4a36, { sy: 0.6 });
      break;
    case 'shards': // glowing glass shards on the floor
      for (let i = 0; i < 7; i++) g.box(x + (R.rand() - 0.5) * 1.6, y + 0.05, z + (R.rand() - 0.5) * 1.6, 0.08, 0.1, 0.3, [0x5ab0b8, 0xffb860][i % 2], { yaw: R.rand() * 3, pitch: 0.4 });
      break;
    case 'lamp': // great lamp housing (for the Great Lamp rooms)
      b.cylT(x, y, z, 1.3, 1.7, 0.9, PAL.stoneDark, 8); b.cylT(x, y + 0.9, z, 0.5, 0.7, 2.2, PAL.brassDark, 8);
      b.cylT(x, y + 3.1, z, 1.4, 0.8, 0.5, PAL.brass, 8);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.box(x + Math.cos(a) * 1.25, y + 4.3, z + Math.sin(a) * 1.25, 0.14, 2.2, 0.14, PAL.brass); }
      b.cone(x, y + 5.4, z, 1.6, 1.2, PAL.brassDark, 6);
      world.addCyl({ x, z, r: 1.6, y0: y, y1: y + 3.6, tag: 'solid' });
      break;
    case 'planter': // stone trough of ferns
      b.boxB(x, y, z, 1.7, 0.7, 1.7, 0x8a9480, { yaw }); b.box(x, y + 0.7, z, 1.8, 0.1, 1.8, 0xc8d0c0, { yaw });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + R.rand(); b.box(x + Math.cos(a) * 0.35, y + 1.05, z + Math.sin(a) * 0.35, 0.18, 0.7, 0.5, i % 2 ? PAL.leaf : PAL.leafDark, { yaw: -a, pitch: 0.6, jitter: 0.08 }); }
      world.addBox({ x, z, y0: y, y1: y + 0.8, hx: 0.85, hz: 0.85, yaw, tag: 'solid', camera: false });
      break;
    case 'fern': // a loose clump of fronds (no collision)
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + R.rand(); b.box(x + Math.cos(a) * 0.3, y + 0.35, z + Math.sin(a) * 0.3, 0.16, 0.75, 0.45, i % 2 ? PAL.leaf : 0x5a8a3a, { yaw: -a, pitch: 0.8, jitter: 0.1 }); }
      break;
    case 'pots': // terracotta pots, some cracked
      for (const [ox, oz, s] of [[-0.4, -0.3, 1], [0.35, -0.1, 0.8], [0, 0.4, 0.65]]) { b.cylT(x + ox, y, z + oz, 0.22 * s, 0.32 * s, 0.6 * s, 0xb0603a, 7); b.cyl(x + ox, y + 0.55 * s, z + oz, 0.34 * s, 0.08, 0xc0704a, 7); b.ico(x + ox, y + 0.68 * s, z + oz, 0.2 * s, PAL.leaf, { sy: 0.7 }); }
      world.addCyl({ x, z, r: 0.75, y0: y, y1: y + 0.6, tag: 'solid', camera: false });
      break;
    case 'tree': // a potted lantern-fruit tree
      b.cylT(x, y, z, 0.6, 0.75, 0.9, 0xb0603a, 8); b.cyl(x, y + 0.85, z, 0.78, 0.1, 0xc0704a, 8);
      b.cylT(x, y + 0.9, z, 0.12, 0.2, 1.8, PAL.woodDark, 5);
      b.ico(x, y + 3.0, z, 1.1, PAL.leafDark, { detail: 0, sy: 0.85 }); b.ico(x + 0.5, y + 2.6, z + 0.3, 0.7, PAL.leaf, { detail: 0 });
      for (let i = 0; i < 4; i++) { const a = i * 1.7; g.ico(x + Math.cos(a) * 0.8, y + 2.5 + (i % 2) * 0.5, z + Math.sin(a) * 0.8, 0.13, 0xffc860, { detail: 0 }); }
      world.addCyl({ x, z, r: 0.8, y0: y, y1: y + 2.4, tag: 'solid', camera: false });
      break;
    case 'bench':
      b.box(x, y + 0.45, z, 1.8, 0.1, 0.5, PAL.wood, { yaw }); for (const s of [-0.7, 0.7]) b.boxB(x + Math.cos(yaw) * s, y, z - Math.sin(yaw) * s, 0.1, 0.45, 0.45, PAL.iron, { yaw });
      world.addBox({ x, z, y0: y, y1: y + 0.5, hx: 0.9, hz: 0.25, yaw, tag: 'solid', camera: false });
      break;
    case 'shaft': // a column of daylight from a cracked skylight
      g.box(x, y + 0.02, z, 1.6, 0.02, 1.6, 0x8a9a60, { jitter: 0 });
      R.area.addEmitter({ x, y: y + 2.5, z, color: 0xe8ffc0, intensity: 1.4, range: 8 });
      break;
    default: console.error('unknown decoration', what);
  }
}

// ---------------------------------------------------------------- room-script helpers
// Wick speaks once (per save) after a short delay, when nothing else is going on.
export function wick(R, key, text, { delay = 0.9, t = 4.5, when } = {}) {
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
export function near(R, ch, r, fn) {
  const at = R.find(ch); if (!at) return;
  const p = R.cell(...at);
  R.area.addTrigger({ x: p.x, z: p.z, r, onEnter: fn });
}

const R0cols = (room) => room.grid[0].length;

// Build a whole room. Returns the RoomBuilder so room scripts can wire rules.
export function buildRoom(area, D, roomId, spawnId) {
  const game = area.game;
  const R = new RoomBuilder(area, D, roomId);
  const room = R.room;
  area.dungeon = D.id; area.roomId = roomId; area.outdoor = false; area.mood = room.mood || D.mood;
  area.name = room.name; area.floorSurface = room.surface || D.surface || 'step';
  area.def.mapTitle = `${D.name} — ${room.name}`;
  area.map = D.map || (D.map = dungeonMap(D));
  area.currentRoom = () => ({ id: roomId });
  area.fixedCam = room.fixedCam || null;
  const rw = R0cols(room) * CELL / 2, rh = room.grid.length * CELL / 2;
  area.camProfile = { ...(room.camProfile || D.camProfile || { pitch: 0.8, minPitch: 0.5, dist: 9.5 }), box: { x0: -rw + 2.3, x1: rw - 2.3, z0: -rh + 2.3, z1: rh - 2.3 } };
  area.music = room.music || D.music;
  R.buildGeometry();
  R.buildDoors();
  R.buildObjects();
  if (room.build) room.build(R, spawnId);
  area.hint = () => (room.hint ? room.hint(R) : null);
  if (room.objective) area.objective = () => room.objective(R);
  if (!area.spawns.start) area.spawns.start = Object.values(area.spawns)[0];
  game.world.bounds = null;
  area.room = R;
  return R;
}

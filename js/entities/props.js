// World props: lamp posts (checkpoints/fast travel), small lamps, braziers, Starmotes, Ember Shards,
// chests, area exits, signs and Saffron the cat.
import * as THREE from 'three';
import { MeshBuilder, PAL } from '../world/kit.js';
import { M, textures } from '../world/materials.js';
import { STARMOTES } from '../data/items.js';
import { POSTS } from '../data/world.js';
import { openRest } from '../ui/itemcard.js';
import { damp } from '../core/math.js';

const _g = { y: 0, c: null };
function groundY(game, x, z, maxY = 80) { const g = game.world.ground(x, z, 0.2, maxY, _g); return g.y > -1e8 ? g.y : 0; }
export function halo(color, size, opacity = 0.8) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.soft, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, toneMapped: false }));
  s.scale.set(size, size, size); return s;
}

// ------------------------------------------------------------------ Lamp post
export class LampPost {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    this.info = POSTS.find((p) => p.id === def.id) || { id: def.id, name: 'Lamp Post', area: area.id };
    const y = def.y ?? groundY(game, def.x, def.z);
    this.pos = new THREE.Vector3(def.x, y, def.z);
    const b = area.ctx.b;
    b.cylT(def.x, y, def.z, 0.32, 0.42, 0.5, PAL.stoneDark, 8);
    b.cyl(def.x, y + 0.5, def.z, 0.09, 2.6, PAL.iron, 6);
    b.cyl(def.x, y + 1.0, def.z, 0.13, 0.12, PAL.brassDark, 6);
    b.box(def.x, y + 3.1, def.z, 0.5, 0.08, 0.5, PAL.iron);
    b.cone(def.x, y + 3.62, def.z, 0.42, 0.32, PAL.iron, 4, { yaw: Math.PI / 4 });
    for (const [ox, oz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) b.box(def.x + ox, y + 3.37, def.z + oz, 0.05, 0.5, 0.05, PAL.iron);
    game.world.addCyl({ x: def.x, z: def.z, r: 0.38, y0: y, y1: y + 3.6, tag: 'solid' });
    // glass (own mesh so it can switch on/off)
    const gb = new MeshBuilder(77); gb.box(0, 0, 0, 0.36, 0.44, 0.36, 0xffd27a);
    this.glass = gb.mesh(M.glow); this.glass.matrixAutoUpdate = true; this.glass.position.set(def.x, y + 3.37, def.z);
    this.unlitGlass = new THREE.Mesh(this.glass.geometry, new THREE.MeshBasicMaterial({ color: 0x3a3048 }));
    this.unlitGlass.position.copy(this.glass.position);
    this.halo = halo(0xffc870, 2.6, 0.75); this.halo.position.copy(this.glass.position);
    area.group.add(this.glass, this.unlitGlass, this.halo);
    this.emitter = area.addEmitter({ x: def.x, y: y + 3.3, z: def.z, color: 0xffb860, intensity: 2.2, range: 12, on: false });
    this.lightable = true; this.lightRadius = 1.2;
    const dyaw = def.yaw || 0;
    area.spawns['post_' + this.id] = { x: def.x + Math.sin(dyaw) * 1.6, y, z: def.z + Math.cos(dyaw) * 1.6, yaw: dyaw };
    area.addInteract({ pos: this.pos, radius: 2.0, height: 3, label: () => (this.lit ? 'Rest' : 'Light'), action: () => (this.lit ? this.rest() : game.lantern.flare()) });
    this.setLit(game.state.litPosts.includes(this.id), true);
  }
  lightPoint() { return this.pos; }
  setLit(on, silent) {
    this.lit = on;
    this.glass.visible = on; this.unlitGlass.visible = !on; this.halo.visible = on; this.emitter.on = on;
    if (on && !silent) {
      const g = this.game, st = g.state;
      if (!st.litPosts.includes(this.id)) st.litPosts.push(this.id);
      g.fx.burst(this.pos.x, this.pos.y + 3.3, this.pos.z, 0xffd080, 24, 3);
      g.audio.sfx('lampLight', this.pos);
      g.audio.music.stinger('lamp');
      g.hud.toast(`${this.info.name} lit — a place to rest and travel`);
      st.oil = st.oilMax;
      g.setCheckpoint(this.area.id, 'post_' + this.id);
      g.emit('postLit', this.id);
      g.saveGame('auto');
      if (st.litPosts.length >= 2) setTimeout(() => g.tip('map'), 2500);
    }
  }
  ignite() { if (!this.lit) this.setLit(true); }
  async rest() {
    const g = this.game, st = g.state;
    st.oil = st.oilMax;
    g.setCheckpoint(this.area.id, 'post_' + this.id);
    g.audio.sfx('save', this.pos);
    await g.saveGame('auto');
    const r = await openRest(g, this.info, POSTS);
    if (!r) return;
    if (r.wait) {
      await g.fade(true, 600);
      g.daynight.waitFor(r.wait);
      g.hud.toast(r.wait === 'dusk' ? 'Dusk falls over the moor…' : 'Dawn creeps over the moor…');
      g.emit('timeSkip');
      await g.fade(false, 600);
    } else if (r.travel) {
      g.go(r.travel.area, 'post_' + r.travel.id, { fadeMs: 500 });
    }
  }
  tick() {}
  render() { if (this.lit) this.halo.material.opacity = 0.6 + Math.sin(this.game.time * 3 + this.pos.x) * 0.08; }
}

// ------------------------------------------------------------------ Small lamp (village / Tobin's race)
export class SmallLamp {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    const y = def.y ?? groundY(game, def.x, def.z);
    this.pos = new THREE.Vector3(def.x, y, def.z);
    const b = area.ctx.b;
    b.cyl(def.x, y, def.z, 0.06, 1.7, PAL.woodDark, 5);
    b.box(def.x, y + 1.75, def.z, 0.34, 0.06, 0.34, PAL.brassDark);
    b.cone(def.x, y + 2.15, def.z, 0.26, 0.2, PAL.brassDark, 4, { yaw: Math.PI / 4 });
    game.world.addCyl({ x: def.x, z: def.z, r: 0.15, y0: y, y1: y + 2.2, tag: 'solid', camera: false });
    const gb = new MeshBuilder(78); gb.box(0, 0, 0, 0.24, 0.3, 0.24, 0xffd27a);
    this.glass = gb.mesh(M.glow); this.glass.matrixAutoUpdate = true; this.glass.position.set(def.x, y + 1.95, def.z);
    this.unlit = new THREE.Mesh(this.glass.geometry, new THREE.MeshBasicMaterial({ color: 0x3a3048 })); this.unlit.position.copy(this.glass.position);
    this.halo = halo(0xffc870, 1.6, 0.6); this.halo.position.copy(this.glass.position);
    area.group.add(this.glass, this.unlit, this.halo);
    this.emitter = area.addEmitter({ x: def.x, y: y + 1.9, z: def.z, color: 0xffb060, intensity: 1.2, range: 7, on: true });
    this.lightable = true; this.lightRadius = 1.0;
    this.setLit(true);
  }
  lightPoint() { return this.glass.position; }
  setLit(on) { this.lit = on; this.glass.visible = on; this.unlit.visible = !on; this.halo.visible = on; this.emitter.on = on; }
  ignite() {
    const g = this.game;
    if (this.lit || !(g.race && g.race.active)) return;
    this.setLit(true);
    g.fx.burst(this.glass.position.x, this.glass.position.y, this.glass.position.z, 0xffd080, 12, 2.5);
    g.audio.sfx('lampLight', this.pos);
    g.race.onLit(this);
  }
  tick() {}
}

// ------------------------------------------------------------------ Brazier
export class Brazier {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    const y = def.y ?? groundY(game, def.x, def.z);
    this.pos = new THREE.Vector3(def.x, y, def.z);
    const b = area.ctx.b, s = def.scale || 1;
    b.cylT(def.x, y, def.z, 0.14 * s, 0.32 * s, 0.9 * s, PAL.iron, 6);
    b.cylT(def.x, y + 0.9 * s, def.z, 0.55 * s, 0.25 * s, 0.35 * s, PAL.iron, 8);
    b.cyl(def.x, y + 1.2 * s, def.z, 0.5 * s, 0.05 * s, PAL.brassDark, 8);
    b.ico(def.x, y + 1.18 * s, def.z, 0.32 * s, 0x2a2420, { sy: 0.4 });
    game.world.addCyl({ x: def.x, z: def.z, r: 0.5 * s, y0: y, y1: y + 1.25 * s, tag: 'solid' });
    this.firePos = new THREE.Vector3(def.x, y + 1.35 * s, def.z);
    const fb = new MeshBuilder(79); fb.cone(0, 0, 0, 0.3 * s, 0.7 * s, 0xffb040, 5); fb.cone(0.08, 0, 0.05, 0.18 * s, 0.5 * s, 0xfff0a0, 5);
    this.flame = fb.mesh(M.glow); this.flame.matrixAutoUpdate = true; this.flame.position.copy(this.firePos);
    this.halo = halo(0xff9a40, 2.4 * s, 0.7); this.halo.position.copy(this.firePos);
    area.group.add(this.flame, this.halo);
    this.emitter = area.addEmitter({ x: def.x, y: y + 1.5 * s, z: def.z, color: 0xff9040, intensity: 2, range: 9, on: false });
    this.lightable = true; this.lightRadius = 0.9 * s;
    this.timer = 0;
    this.setLit(!!def.lit || (def.persist && game.state.flags[def.persist]), true);
  }
  lightPoint() { return this.firePos; }
  setLit(on, silent) {
    const was = this.lit;
    this.lit = on; this.flame.visible = on; this.halo.visible = on; this.emitter.on = on;
    if (on && this.def.duration) this.timer = this.def.duration;
    if (!silent && on && !was) {
      this.game.audio.sfx('brazier', this.pos);
      this.game.fx.burst(this.firePos.x, this.firePos.y, this.firePos.z, 0xffa040, 14, 2.5);
      if (this.def.persist) this.game.state.flags[this.def.persist] = true;
      this.game.emit('lit', this);
      if (this.area.onLit) this.area.onLit(this);
    }
    if (!silent && !on && was) { this.game.audio.sfx('fizzle', this.pos); if (this.area.onLit) this.area.onLit(this); }
  }
  ignite(src) { if (this.def.beamOnly && src !== 'beam') return; if (!this.lit) this.setLit(true); else if (this.def.duration) this.timer = this.def.duration; }
  douse() { if (this.lit) this.setLit(false); }
  tick(dt) {
    if (this.lit && this.def.duration) { this.timer -= dt; if (this.timer <= 0) this.setLit(false); }
  }
  render() {
    if (!this.lit) return;
    const t = this.game.time, k = 1 + Math.sin(t * 17 + this.pos.x) * 0.08 + Math.sin(t * 29) * 0.05;
    const warn = this.def.duration && this.timer < 2.5 ? (Math.sin(t * 20) > 0 ? 0.6 : 1) : 1;
    this.flame.scale.set(k * warn, (1.1 - k * 0.1) * warn, k * warn); this.flame.rotation.y = t * 2;
    if (Math.random() < 0.15) this.game.fx.embers(this.firePos.x, this.firePos.y + 0.2, this.firePos.z, 1);
  }
}

// ------------------------------------------------------------------ Starmote
export class Starmote {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    this.info = STARMOTES.find((s) => s.id === def.id);
    this.pos = new THREE.Vector3(def.x, def.y ?? groundY(game, def.x, def.z) + 1.0, def.z);
    if (game.state.starmotes.includes(def.id)) { this.remove = true; this.gone = true; return; }
    const sb = new MeshBuilder(80);
    sb.add(new THREE.OctahedronGeometry(0.22, 0), 0, 0, 0, 1, 1.3, 1, 0xfff4c0);
    sb.add(new THREE.OctahedronGeometry(0.14, 0), 0, 0, 0, 1.6, 0.5, 1.6, 0xc8d8ff, { yaw: 0.6 });
    this.mesh = sb.mesh(M.glow); this.mesh.matrixAutoUpdate = true;
    this.halo = halo(0xd8e0ff, 1.6, 0.8);
    this.obj = new THREE.Group(); this.obj.add(this.mesh, this.halo); this.obj.position.copy(this.pos);
    area.group.add(this.obj);
    this.vis = 1; this.t = Math.random() * 10; this.humT = 0;
    this.isStarmote = true;
  }
  available() {
    const g = this.game;
    if (this.def.nightOnly && !g.daynight.isNight()) return false;
    return true;
  }
  tick(dt) {
    if (this.gone) return;
    this.t += dt;
    const g = this.game, p = g.player;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.y + 0.8 - this.pos.y, p.pos.z - this.pos.z);
    let want = this.available() ? 1 : 0;
    if (this.def.sneakOnly && want) {
      if (d < 7 && !p.sneaking) this.spooked = 2.5; // it hides from footsteps
      if (this.spooked > 0) { this.spooked -= dt; want = 0; }
    }
    this.vis = damp(this.vis, want, 5, dt);
    if (want && d < 14) { this.humT -= dt; if (this.humT <= 0) { this.humT = 2.2; g.audio.sfx('bell', this.pos, 0.25); } }
    if (want && this.vis > 0.7 && d < 1.15 && p.state !== 'dead') this.collect();
  }
  collect() {
    const g = this.game, st = g.state;
    this.gone = true; this.remove = true;
    st.starmotes.push(this.id);
    g.fx.burst(this.pos.x, this.pos.y, this.pos.z, 0xe0e8ff, 30, 3.5);
    g.audio.sfx('shard', this.pos);
    const n = st.starmotes.length;
    if (!st.flags.firstStar) { st.flags.firstStar = true; g.itemCard({ icon: 'star', title: 'Starmote', text: `A fallen star, humming softly. Ines the astronomer in Kettlebrook is looking for these — there are twelve. (${n}/12)`, stinger: 'starmote' }); }
    else { g.audio.music.stinger('starmote'); g.hud.toast(`Starmote found — ${n}/12`); }
    g.saveGame('auto');
  }
  render() {
    if (this.gone) return;
    const s = Math.max(0.001, this.vis);
    this.obj.position.set(this.pos.x, this.pos.y + Math.sin(this.t * 2) * 0.12, this.pos.z);
    this.obj.scale.setScalar(s);
    this.mesh.rotation.y = this.t * 1.5;
    this.halo.material.opacity = 0.5 + Math.sin(this.t * 5) * 0.2;
    this.obj.visible = this.vis > 0.02;
  }
  dispose() { if (this.obj) this.area.group.remove(this.obj); }
}

// ------------------------------------------------------------------ Ember Shard (free-standing)
export class EmberShard {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    this.pos = new THREE.Vector3(def.x, def.y ?? groundY(game, def.x, def.z) + 0.9, def.z);
    if (game.state.shards.includes(def.id)) { this.remove = true; this.gone = true; return; }
    this.hidden = !!def.hidden;
    const sb = new MeshBuilder(81);
    sb.add(new THREE.OctahedronGeometry(0.3, 0), 0, 0, 0, 0.7, 1.4, 0.7, 0xff7a30);
    this.mesh = sb.mesh(M.glow); this.mesh.matrixAutoUpdate = true;
    this.halo = halo(0xff8a40, 2, 0.8);
    this.obj = new THREE.Group(); this.obj.add(this.mesh, this.halo); this.obj.position.copy(this.pos);
    area.group.add(this.obj); this.obj.visible = !this.hidden;
    this.t = 0;
  }
  reveal() { this.hidden = false; this.obj.visible = true; this.game.fx.burst(this.pos.x, this.pos.y, this.pos.z, 0xff9a40, 20, 3); this.game.audio.music.stinger('secret'); }
  tick(dt) {
    if (this.gone || this.hidden) return;
    this.t += dt;
    const p = this.game.player;
    if (Math.hypot(p.pos.x - this.pos.x, p.pos.y + 0.8 - this.pos.y, p.pos.z - this.pos.z) < 1.2 && p.state !== 'dead') { this.gone = true; this.remove = true; this.game.fx.burst(this.pos.x, this.pos.y, this.pos.z, 0xff9a40, 30, 3.5); this.game.giveShard(this.id); }
  }
  render() { if (this.gone) return; this.obj.position.y = this.pos.y + Math.sin(this.t * 2.4) * 0.12; this.mesh.rotation.y = this.t * 2; }
  dispose() { if (this.obj) this.area.group.remove(this.obj); }
}

// ------------------------------------------------------------------ Chest
export class Chest {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    const y = def.y ?? groundY(game, def.x, def.z);
    this.pos = new THREE.Vector3(def.x, y, def.z);
    this.opened = !!game.state.flags[def.id];
    this.big = !!def.big; const s = this.big ? 1.35 : 1;
    const yaw = def.yaw || 0;
    const bb = new MeshBuilder(82);
    bb.boxB(0, 0, 0, 1.0 * s, 0.55 * s, 0.65 * s, this.big ? PAL.brassDark : PAL.wood);
    bb.box(0, 0.28 * s, 0.33 * s, 1.04 * s, 0.1 * s, 0.04 * s, PAL.brass);
    bb.box(-0.42 * s, 0.28 * s, 0, 0.08 * s, 0.56 * s, 0.68 * s, PAL.iron); bb.box(0.42 * s, 0.28 * s, 0, 0.08 * s, 0.56 * s, 0.68 * s, PAL.iron);
    this.base = bb.mesh(M.toon, { cast: true }); this.base.matrixAutoUpdate = true;
    const lb = new MeshBuilder(83);
    lb.box(0, 0.12 * s, 0.33 * s, 1.0 * s, 0.24 * s, 0.66 * s, this.big ? PAL.brass : PAL.woodLight);
    lb.box(0, 0.1 * s, 0.67 * s, 0.16 * s, 0.2 * s, 0.06 * s, PAL.brass);
    this.lid = lb.mesh(M.toon, { cast: true }); this.lid.matrixAutoUpdate = true;
    this.lidPivot = new THREE.Group(); this.lidPivot.position.set(0, 0.55 * s, -0.33 * s); this.lidPivot.add(this.lid);
    this.obj = new THREE.Group(); this.obj.add(this.base, this.lidPivot); this.obj.position.copy(this.pos); this.obj.rotation.y = yaw;
    area.group.add(this.obj);
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: y, y1: y + 0.7 * s, hx: 0.5 * s, hz: 0.34 * s, yaw, dynamic: true, tag: 'solid' });
    if (this.opened) this.lidPivot.rotation.x = -1.9;
    this.hidden = def.hiddenUntil ? !def.hiddenUntil(game) : false;
    this.obj.visible = !this.hidden; this.collider.enabled = !this.hidden;
    area.addInteract({ pos: this.pos, radius: def.reach || 1.7, label: 'Open', enabled: () => !this.opened && !this.hidden && (!def.lockedUntil || def.lockedUntil(game)), action: () => this.open() });
    this.openT = this.opened ? 1 : 0;
  }
  reveal() { if (!this.hidden) return; this.hidden = false; this.obj.visible = true; this.collider.enabled = true; this.game.fx.burst(this.pos.x, this.pos.y + 0.5, this.pos.z, 0xffe0a0, 24, 3); this.game.audio.music.stinger('secret'); }
  async open() {
    const g = this.game, st = g.state, c = this.def.contents || {};
    this.opened = true; st.flags[this.id] = true;
    g.audio.sfx('chest', this.pos);
    this.anim = true;
    g.fx.burst(this.pos.x, this.pos.y + 0.8, this.pos.z, 0xffe0a0, 20, 2.5);
    await new Promise((r) => setTimeout(r, 350));
    await g.giveContents(c, this);
    g.saveGame('auto');
  }
  tick(dt) {
    if (this.hidden && this.def.hiddenUntil && this.def.hiddenUntil(this.game)) this.reveal();
    if (this.anim) { this.openT = Math.min(1, this.openT + dt * 3); if (this.openT >= 1) this.anim = false; }
  }
  render() { this.lidPivot.rotation.x = -1.9 * (1 - Math.pow(1 - this.openT, 3)); }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

// ------------------------------------------------------------------ Exit to another area
export class Exit {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.pos = new THREE.Vector3(def.x, def.y ?? 0, def.z);
    if (def.prompt) {
      area.addInteract({ pos: this.pos, radius: def.r || 2, height: def.height || 3, anyAngle: true, label: def.prompt, enabled: def.enabled, action: () => this.go() });
    } else {
      area.addTrigger({ x: def.x, z: def.z, r: def.r, hx: def.hx, hz: def.hz, enabled: def.enabled, onEnter: () => this.go() });
    }
  }
  go() {
    const g = this.game;
    if (this.def.locked && this.def.locked(g)) { const msg = this.def.lockedText ? this.def.lockedText(g) : 'It won’t open.'; g.hud.subtitle('', msg, 3); g.audio.sfx('deny'); return; }
    if (this.def.before) this.def.before(g);
    g.go(this.def.to, this.def.spawn);
  }
  tick() {}
}

// ------------------------------------------------------------------ Readable sign
export class Sign {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    const y = def.y ?? groundY(game, def.x, def.z);
    this.pos = new THREE.Vector3(def.x, y, def.z);
    const b = area.ctx.b, yaw = def.yaw || 0;
    b.boxB(def.x, y, def.z, 0.12, 1.1, 0.12, PAL.woodDark);
    b.box(def.x, y + 1.2, def.z, 1.0, 0.55, 0.08, PAL.woodLight, { yaw });
    game.world.addCyl({ x: def.x, z: def.z, r: 0.2, y0: y, y1: y + 1.5, tag: 'solid', camera: false });
    area.addInteract({ pos: this.pos, radius: 1.8, label: 'Read', anyAngle: true, action: () => game.dialogue.run(def.lines.map((t) => ({ who: def.who || '', text: typeof t === 'function' ? t(game) : t }))) });
  }
  tick() {}
}

// ------------------------------------------------------------------ Saffron the cat
export class Cat {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def;
    this.mode = def.mode || 'wild'; // wild | follow
    this.pos = new THREE.Vector3(def.x, def.y ?? groundY(game, def.x, def.z), def.z);
    this.yaw = 0; this.t = 0;
    const cb = new MeshBuilder(84), fur = 0xe09a40, dark = 0xb0702a;
    cb.box(0, 0.28, 0, 0.26, 0.24, 0.55, fur);
    cb.box(0, 0.45, 0.3, 0.24, 0.22, 0.22, fur);
    cb.cone(-0.07, 0.56, 0.32, 0.05, 0.1, dark, 3); cb.cone(0.07, 0.56, 0.32, 0.05, 0.1, dark, 3);
    for (const [x, z] of [[-0.09, 0.18], [0.09, 0.18], [-0.09, -0.18], [0.09, -0.18]]) cb.boxB(x, 0, z, 0.07, 0.18, 0.07, dark);
    cb.box(0, 0.42, -0.36, 0.06, 0.06, 0.3, fur, { pitch: -0.7 });
    cb.box(-0.06, 0.47, 0.41, 0.04, 0.04, 0.02, 0x202020); cb.box(0.06, 0.47, 0.41, 0.04, 0.04, 0.02, 0x202020);
    this.mesh = cb.mesh(M.toon, { cast: true }); this.mesh.matrixAutoUpdate = true;
    const collar = new MeshBuilder(85); collar.box(0, 0.36, 0.26, 0.27, 0.05, 0.08, 0x90ffd0);
    this.collar = collar.mesh(M.glow); this.collar.matrixAutoUpdate = true;
    this.halo = halo(0x80ffc0, 1.4, 0.8); this.halo.position.set(0, 0.4, 0.26);
    this.obj = new THREE.Group(); this.obj.add(this.mesh, this.collar, this.halo); this.obj.position.copy(this.pos);
    area.group.add(this.obj);
    if (this.mode === 'wild') area.addInteract({ pos: this.pos, radius: 1.6, label: 'Pick up', enabled: () => this.mode === 'wild' && this.visible, action: () => this.pickUp() });
    this.visible = true;
  }
  pickUp() {
    const g = this.game;
    g.state.flags.catCarry = true; this.mode = 'follow';
    g.audio.sfx('cat', this.pos);
    g.dialogue.run([{ who: 'Saffron', text: 'Mrrp.' }, { who: 'Wick', text: 'She’s purring! I think she likes me. Or the warm. Probably the warm. Let’s take her home to Hollis.' }]);
    g.saveGame('auto');
  }
  tick(dt) {
    this.t += dt;
    const g = this.game, p = g.player;
    if (this.mode === 'home') { if (Math.random() < dt * 0.05) g.audio.sfx('cat', this.pos, 0.3); return; }
    if (this.mode === 'wild') {
      this.visible = g.daynight.isNight() || !this.def.nightOnly;
      this.obj.visible = this.visible;
      if (this.visible && Math.random() < dt * 0.15) g.audio.sfx('cat', this.pos, 0.4);
      return;
    }
    // follow Rowan
    const tx = p.pos.x - Math.sin(p.yaw) * 1.1, tz = p.pos.z - Math.cos(p.yaw) * 1.1;
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d > 12) { this.pos.set(tx, p.pos.y, tz); }
    else if (d > 0.5) { const sp = Math.min(d * 3, 7); this.pos.x += dx / d * sp * dt; this.pos.z += dz / d * sp * dt; this.yaw = Math.atan2(dx, dz); this.moving = true; } else this.moving = false;
    this.pos.y = damp(this.pos.y, groundY(g, this.pos.x, this.pos.z, p.pos.y + 1.5), 12, dt);
    if (!g.state.flags.catCarry) { this.remove = true; }
  }
  render() {
    this.obj.position.copy(this.pos); this.obj.rotation.y = this.yaw;
    this.mesh.position.y = this.moving ? Math.abs(Math.sin(this.t * 14)) * 0.05 : 0;
    this.halo.material.opacity = 0.6 + Math.sin(this.t * 3) * 0.2;
  }
  dispose() { this.area.group.remove(this.obj); }
}

// ------------------------------------------------------------------ Bars / gate (opened by rules)
export class Bars {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    const y = def.y ?? groundY(game, def.x, def.z);
    this.pos = new THREE.Vector3(def.x, y, def.z);
    const w = def.w || 4, h = def.h || 3, yaw = def.yaw || 0;
    const bb = new MeshBuilder(86);
    const n = Math.max(3, Math.round(w / 0.45));
    for (let i = 0; i < n; i++) { const lx = -w / 2 + (i + 0.5) * w / n; bb.boxB(lx, 0, 0, 0.09, h, 0.09, def.color || PAL.iron); bb.cone(lx, h, 0, 0.08, 0.2, PAL.brassDark, 4); }
    bb.box(0, h * 0.3, 0, w, 0.1, 0.12, def.color || PAL.iron); bb.box(0, h * 0.75, 0, w, 0.1, 0.12, def.color || PAL.iron);
    this.mesh = bb.mesh(M.toon, { cast: true }); this.mesh.matrixAutoUpdate = true;
    this.mesh.position.copy(this.pos); this.mesh.rotation.y = yaw;
    area.group.add(this.mesh);
    // frame
    const b = area.ctx.b;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const sd of [-1, 1]) b.boxB(def.x + c * sd * (w / 2 + 0.25), y, def.z - s * sd * (w / 2 + 0.25), 0.5, h + 0.6, 0.6, def.frame || PAL.stoneDark, { yaw });
    b.box(def.x, y + h + 0.45, def.z, w + 1, 0.5, 0.6, def.frame || PAL.stoneDark, { yaw });
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: y, y1: y + h, hx: w / 2, hz: 0.2, yaw, dynamic: true, tag: 'gate' });
    this.open = false; this.k = 0;
    if (def.persist && game.state.flags[def.persist]) this.setOpen(true, true);
  }
  setOpen(on, instant) {
    if (on === this.open) return;
    this.open = on; this.collider.enabled = !on;
    if (instant) this.k = on ? 1 : 0;
    else { this.game.audio.sfx(on ? 'door' : 'slam', this.pos); if (on) this.game.audio.music.stinger('solved'); }
    if (on && this.def.persist) this.game.state.flags[this.def.persist] = true;
  }
  tick(dt) { this.k = Math.max(0, Math.min(1, this.k + (this.open ? dt * 1.2 : -dt * 3))); }
  render() { this.mesh.position.y = this.pos.y - this.k * ((this.def.h || 3) + 0.2); this.mesh.visible = this.k < 0.99; }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

// ------------------------------------------------------------------ Thorn wall (burned by a focused beam)
export class Thorns {
  constructor(game, area, def) {
    this.game = game; this.area = area; this.def = def; this.id = def.id;
    const y = def.y ?? groundY(game, def.x, def.z);
    this.pos = new THREE.Vector3(def.x, y, def.z);
    const w = def.w || 4, h = def.h || 3, yaw = def.yaw || 0;
    const tb = new MeshBuilder(87), rnd = Math.random;
    for (let i = 0; i < w * 3; i++) {
      const lx = -w / 2 + (i + 0.5) / 3, hh = h * (0.7 + rnd() * 0.4);
      tb.cylT(lx, 0, (rnd() - 0.5) * 0.5, 0.05, 0.16, hh, i % 2 ? PAL.thorn : 0x3a4a22, 4, { roll: (rnd() - 0.5) * 0.6, pitch: (rnd() - 0.5) * 0.5 });
      for (let k = 0; k < 3; k++) tb.cone(lx + (rnd() - 0.5) * 0.3, hh * (0.25 + k * 0.25), (rnd() - 0.5) * 0.4, 0.05, 0.3, 0x8a7a4a, 3, { roll: (rnd() < 0.5 ? 1 : -1) * 1.3, yaw: rnd() * 6 });
      if (rnd() < 0.5) tb.ico(lx, hh * 0.6, 0.1, 0.25, 0x4a6a2a, { sy: 0.6 });
    }
    this.mesh = tb.mesh(M.toon, { cast: true }); this.mesh.matrixAutoUpdate = true;
    this.mesh.position.copy(this.pos); this.mesh.rotation.y = yaw;
    area.group.add(this.mesh);
    this.collider = game.world.addBox({ x: def.x, z: def.z, y0: y - 0.5, y1: y + h, hx: w / 2, hz: 0.45, yaw, dynamic: true, tag: 'thorns' });
    this.collider.owner = this;
    this.burnT = 0; this.k = 1; this.burnt = false;
    if (def.persist && game.state.flags[def.persist]) { this.burnt = true; this.k = 0; this.mesh.visible = false; this.collider.enabled = false; }
    this.isThorns = true;
  }
  // Called by the Focus beam every tick it touches the thorns.
  onBeam(dt, hit) {
    if (this.burnt) return;
    this.burnT += dt;
    if (Math.random() < 0.5) this.game.fx.embers(hit.x, hit.y, hit.z, 2, 0xff8030);
    if (this.burnT > 0.9) this.burn();
  }
  // A Flare is too diffuse: Wick says so once.
  onFlare(x, z, r) { if (Math.hypot(x - this.pos.x, z - this.pos.z) > r + (this.def.w || 4) / 2) return; if (!this.burnt && !this.toldFlare) { this.toldFlare = true; this.game.hud.subtitle('Wick', this.game.state.items.focus ? 'A flare just tickles them. Aim the Focus Lens — a sharp, hot beam!' : 'A flare just tickles them. We need a sharper light. Something that can focus it…', 4); } }
  burn() {
    const g = this.game;
    this.burnt = true; this.collider.enabled = false;
    if (this.def.persist) g.state.flags[this.def.persist] = true;
    g.audio.sfx('burn', this.pos);
    for (let i = 0; i < 6; i++) g.fx.burst(this.pos.x + (Math.random() - 0.5) * (this.def.w || 4), this.pos.y + Math.random() * 2, this.pos.z, 0xff7a20, 10, 3);
    g.fx.smoke(this.pos.x, this.pos.y + 1, this.pos.z, 8, 0x3a3030);
    g.audio.music.stinger('solved');
    g.emit('thornsBurnt', this);
    g.saveGame('auto');
  }
  tick(dt) {
    if (this.burnt && this.k > 0) { this.k = Math.max(0, this.k - dt * 1.2); if (Math.random() < 0.6) this.game.fx.embers(this.pos.x + (Math.random() - 0.5) * 3, this.pos.y + Math.random() * 2, this.pos.z, 2, 0xff6a20); }
  }
  render() { if (this.k < 1) { this.mesh.scale.set(1, Math.max(0.01, this.k), 1); this.mesh.visible = this.k > 0.01; } }
  dispose() { this.game.world.removeDynamic(this.collider); }
}

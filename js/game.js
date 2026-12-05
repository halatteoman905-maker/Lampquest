// Game orchestrator: owns every system, the fixed-step tick, the interpolated render, area
// transitions, saving, pausing and the title flow.
import * as THREE from 'three';
import { Renderer } from './core/renderer.js';
import { Input } from './core/input.js';
import { Loop } from './core/loop.js';
import { CameraRig } from './core/camera.js';
import { AudioEngine } from './core/audio.js';
import { SaveStore } from './core/save.js';
import { applySettings } from './core/settings.js';
import { Gyro } from './core/gyro.js';
import { CollisionWorld } from './world/collision.js';
import { initTextures, shared, skyMaterial } from './world/materials.js';
import { FX } from './world/fx.js';
import { Area } from './world/area.js';
import { DayNight } from './world/daynight.js';
import { hushAmount } from './world/hush.js';
import { AREAS, TITLE_AREAS } from './world/areas/registry.js';
import { Player } from './entities/player.js';
import { Cat } from './entities/props.js';
import { Combat } from './gameplay/combat.js';
import { Lantern } from './gameplay/lantern.js';
import { Lens } from './gameplay/lens.js';
import { HUD } from './ui/hud.js';
import { Menus, rotateCard, lostCard } from './ui/menus.js';
import { themeFor } from './data/music.js';
import { AREA_NAMES, FLASK_LEVELS, COATS, ITEMS, STARMOTES, areaName } from './data/items.js';
import { POSTS } from './data/world.js';
import { TIPS, names as controlNames } from './data/tips.js';
import { talk } from './data/npcs.js';
import { Dialogue } from './ui/dialogue.js';
import { CutsceneRunner } from './gameplay/cutscene.js';
import { Quests } from './gameplay/quests.js';
import { itemCard, openShop } from './ui/itemcard.js';
import { clamp, damp } from './core/math.js';

export const VERSION = '1.0.0';

export function newState() {
  return {
    version: 1,
    area: 'testbed', spawn: 'start',
    hp: 12, maxEmbers: 3, oil: 100, oilMax: 100, bits: 0,
    tonics: [true, true], tonicSlots: 2,
    items: { lantern: true, focus: false, bloom: false, radar: false },
    equipped: 'focus',
    keys: {}, seals: {}, charts: {},
    flags: {}, starmotes: [], shards: [], litPosts: [], checkpoint: null,
    time: 0.35, coat: 'teal', coats: ['teal'], flaskLevel: 0,
    playtime: 0, visited: {}, rooms: {}, quests: {},
    stats: { deaths: 0, enemies: 0 },
  };
}

// Bring older saves up to date and fill anything missing.
export function migrateState(st) {
  const base = newState();
  for (const k of Object.keys(base)) if (st[k] === undefined) st[k] = base[k];
  for (const k of Object.keys(base.items)) if (st.items[k] === undefined) st.items[k] = base.items[k];
  st.oilMax = FLASK_LEVELS[st.flaskLevel] || 100;
  st.hp = clamp(st.hp, 1, st.maxEmbers * 4);
  while (st.tonics.length < st.tonicSlots) st.tonics.push(false);
  return st;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.version = VERSION;
    this.paused = false;
    this.loading = false;
    this.hitStop = 0;
    this.time = 0;
    this.listeners = {};
    this.state = newState();
    this.slot = null;
    this.titleMode = false;
    this.cutscene = null;
    this.boss = null;
    this.timer = null;
    this.musicOverride = null;
    this.hushLevel = 0;
    this.interactTarget = null;
  }

  on(evt, fn) { (this.listeners[evt] || (this.listeners[evt] = [])).push(fn); }
  off(evt, fn) { const l = this.listeners[evt]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } }
  emit(evt, data) { const l = this.listeners[evt]; if (l) for (const fn of [...l]) fn(data); }

  async init(settings) {
    this.settings = settings;
    initTextures();
    this.renderer = new Renderer(this.canvas, settings.preset || 'medium');
    this.scene = this.renderer.scene;
    this.camera = this.renderer.camera;
    this.input = new Input();
    this.input.attach(this.canvas);
    this.audio = new AudioEngine();
    this.saves = new SaveStore();
    this.gyro = new Gyro(this);
    this.world = new CollisionWorld();
    this.camRig = new CameraRig(this.camera, this.world);
    this.fx = new FX(this.scene);
    this.fx.setViewportHeight(this.renderer.height * this.renderer.pixelRatio);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), skyMaterial());
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    this.daynight = new DayNight(this);
    this.player = new Player(this);
    this.combat = new Combat(this);
    this.lantern = new Lantern(this);
    this.lens = new Lens(this);
    this.loop = new Loop({ tick: (dt) => this.tick(dt), render: (a, dt) => this.render(a, dt) });
    window.addEventListener('resize', () => this.onResize());
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 250));
    document.addEventListener('visibilitychange', () => this.onVisibility());
    window.addEventListener('pagehide', () => { if (this.canSave()) this.saveGame('auto'); });
    this.canvas.addEventListener('webglcontextlost', (e) => this.onContextLost(e), false);
    // first gesture anywhere unlocks audio (iOS)
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  onResize() {
    this.renderer.resize();
    this.fx.setViewportHeight(this.renderer.height * this.renderer.pixelRatio);
    this.checkOrientation();
    this.emit('resize');
  }

  checkOrientation() {
    if (!this.rotateEl) return;
    const portrait = window.innerHeight > window.innerWidth * 1.05 && navigator.maxTouchPoints > 0;
    if (portrait === this.portrait) return;
    this.portrait = portrait;
    this.rotateEl.classList.toggle('hidden', !portrait);
    if (portrait) { this.input.releaseAll(); if (this.touch) this.touch.releaseAll(); if (!this.titleMode && !this.paused && this.area && !this.menus.stack.length) this.togglePause(true); }
  }

  onVisibility() {
    if (document.hidden) {
      this.audio.suspend();
      this.input.releaseAll(); if (this.touch) this.touch.releaseAll();
      if (!this.titleMode && !this.paused && this.area && !this.loading) this.togglePause(true);
      if (this.canSave()) this.saveGame('auto');
    } else {
      this.audio.resume();
      this.loop.resetClock && this.loop.resetClock();
    }
  }

  onContextLost(e) {
    e.preventDefault();
    this.loop.stop();
    const done = () => { this.lostEl.classList.remove('hidden'); };
    if (this.canSave() && this.slot != null) {
      try { sessionStorage.setItem('ll_resume', String(this.slot)); } catch (er) { /* ignore */ }
      this.saveGame('auto').then(done, done);
    } else done();
  }

  initUI(root) {
    this.uiRoot = root;
    this.hud = new HUD(this, root);
    this.menus = new Menus(this, root);
    this.dialogue = new Dialogue(this, root);
    this.cutsceneRunner = new CutsceneRunner(this);
    this.quests = new Quests(this);
    this.ui = { toast: (t) => this.hud.toast(t) };
    this.fadeEl = document.createElement('div'); this.fadeEl.id = 'fade'; document.body.appendChild(this.fadeEl);
    this.rotateEl = rotateCard(document.body);
    this.lostEl = lostCard(document.body, () => location.reload());
    this.checkOrientation();
    applySettings(this, this.settings);
  }

  fade(on, ms = 350) {
    return new Promise((res) => {
      this.fadeEl.style.transitionDuration = ms + 'ms';
      this.fadeEl.classList.toggle('on', on);
      setTimeout(res, ms + 30);
    });
  }

  tapLock(x, y) { this.combat.tapLock(x, y); }

  canControl() {
    return !this.paused && !this.loading && !this.cutscene && !this.uiBlocking && !this.titleMode && this.player.state !== 'dead' && !this.player.frozen;
  }

  canSave() {
    return this.slot != null && !this.titleMode && !!this.area && !this.loading && !this.cutscene && !this.boss && this.player.state !== 'dead' && !this.state.flags.inEnding;
  }

  // ------------------------------------------------------------------ title / new / continue
  async showTitle() {
    if (this.cutsceneRunner && this.cutsceneRunner.running) this.cutsceneRunner.abort();
    this.titleMode = true; this.slot = null; this.paused = false; this.cutscene = null; this.boss = null; this.timer = null; this.musicOverride = null;
    this.state = newState();
    this.state.time = 0.77; // dusk behind the title
    this.hud.setVisible(false);
    if (this.touch) this.touch.setHidden(true);
    const id = TITLE_AREAS.find((a) => AREAS[a]);
    this.testbedNoEnemies = true;
    await this.loadArea(id, 'title', { title: true });
    this.testbedNoEnemies = false;
    this.player.rig.root.visible = false; this.player.wick.visible = false;
    this.titleAngle = 0;
    this.menus.closeAll();
    this.menus.openTitle();
    this.fade(false, 900);
  }

  async newGame(slot) {
    this.slot = slot;
    this.state = newState();
    this.state.area = AREAS.lookout ? 'lookout' : 'testbed';
    this.state.spawn = 'start';
    this.state.time = 0.74;
    this.menus.closeAll();
    this.audio.music.stop(1.2);
    await this.fade(true, 700);
    this.titleMode = false;
    this.hud.setVisible(true);
    await this.loadArea(this.state.area, this.state.spawn);
    await this.saveGame('auto');
    this.emit('newGame');
    if (!this.cutscene) this.fade(false, 900);
  }

  async continueGame(slot) {
    const st = await this.saves.read(slot);
    if (!st) { this.hud.toast('That lantern is empty.'); return; }
    this.slot = slot;
    this.state = migrateState(st);
    this.menus.closeAll();
    await this.fade(true, 600);
    this.titleMode = false;
    this.hud.setVisible(true);
    const a = AREAS[this.state.area] ? this.state.area : (this.state.checkpoint && AREAS[this.state.checkpoint.area] ? this.state.checkpoint.area : Object.keys(AREAS)[0]);
    await this.loadArea(a, this.state.spawn);
    this.player.setCoat(this.state.coat);
    this.emit('continue');
    this.fade(false, 700);
  }

  async quitToTitle() {
    this.menus.closeAll();
    this.paused = false;
    this.audio.music.stop(1);
    await this.fade(true, 600);
    if (this.dialogue) this.dialogue.close(true);
    if (this.cutsceneRunner) this.cutsceneRunner.abort();
    await this.showTitle();
  }

  makeMeta(st = this.state) {
    return {
      areaName: areaName(st.area), playtime: st.playtime, embers: st.maxEmbers,
      starmotes: st.starmotes.length, complete: this.completion(st), cleared: !!st.flags.ending,
    };
  }

  // Weighted completion: Great Lamps, items, collectibles, upgrades, lamp posts.
  completion(st = this.state) {
    const parts = [
      [3, (st.flags.gl1 ? 1 : 0) + (st.flags.gl2 ? 1 : 0) + (st.flags.ending ? 1 : 0)],
      [2, (st.items.focus ? 1 : 0) + (st.items.bloom ? 1 : 0)],
      [12, st.starmotes.length], [4, st.shards.length],
      [2, st.flaskLevel], [1, st.tonicSlots > 2 ? 1 : 0], [1, st.items.radar ? 1 : 0],
      [Object.keys(COATS).length - 1, st.coats.length - 1],
      [POSTS.length, st.litPosts.length],
    ];
    let tot = 0, got = 0;
    for (const [n, v] of parts) { tot += n; got += Math.min(n, v); }
    return Math.round(got / tot * 100);
  }

  async saveGame(reason = 'auto') {
    if (this.slot == null || this.titleMode) return false;
    const ok = await this.saves.write(this.slot, this.state, this.makeMeta());
    if (ok && reason === 'auto' && this.hud) this.hud.saveIcon();
    return ok;
  }

  togglePause(force) {
    const want = force === undefined ? !this.paused : force;
    if (want === this.paused) return;
    if (want) {
      if (this.titleMode || this.loading || this.cutscene || (this.dialogue && this.dialogue.active) || this.menus.stack.length) return;
      this.paused = true;
      this.input.releaseAll(); if (this.touch) this.touch.releaseAll();
      this.pauseScreen = this.menus.openPause();
      this.audio.sfx('uiOpen');
      this.audio.setDuck && this.audio.setDuck(true);
    } else {
      this.paused = false;
      if (this.pauseScreen) { this.menus.close(this.pauseScreen, true); this.pauseScreen = null; }
      this.audio.sfx('uiBack');
      this.audio.setDuck && this.audio.setDuck(false);
    }
  }

  // ------------------------------------------------------------------ areas
  // Fade out, swap areas, autosave, fade in.
  async go(id, spawnId = 'start', opts = {}) {
    if (this.transitioning) return;
    if (!AREAS[id]) { console.error('missing area', id); return; }
    this.transitioning = true;
    this.input.releaseAll(); if (this.touch) this.touch.releaseAll();
    await this.fade(true, opts.fadeMs || 350);
    await this.loadArea(id, spawnId);
    if (opts.save !== false) await this.saveGame('auto');
    this.transitioning = false;
    this.fade(false, opts.fadeMs || 350);
  }

  async loadArea(id, spawnId = 'start', opts = {}) {
    this.loading = true;
    if (this.area) { this.emit('areaUnload', this.area); this.area.dispose(); this.area = null; }
    this.world.clear();
    this.fx.clear();
    this.boss = null; this.timer = null; this.race = null; this.musicOverride = null;
    if (this.lens && this.lens.active) this.lens.stop();
    this.combat.setLock && this.combat.setLock(null);
    const build = await AREAS[id]();
    const area = new Area(this, id, {});
    this.area = area;
    await build(area, spawnId);
    area.finalize();
    this.scene.add(area.group);
    const st = this.state;
    if (!opts.title) {
      st.area = id; st.spawn = spawnId;
      const key = area.dungeon || id;
      const firstVisit = !st.visited[key];
      st.visited[key] = true;
      if (area.dungeon && area.roomId) { const rs = st.rooms[area.dungeon] || (st.rooms[area.dungeon] = []); if (!rs.includes(area.roomId)) rs.push(area.roomId); }
      if (area.checkpoint) st.checkpoint = { area: id, spawn: area.checkpoint };
      if (firstVisit && this.hud && area.title !== false) this.areaCard = { title: AREA_NAMES[key] || area.name || id, sub: area.subtitle || '' };
    }
    const sp = area.spawns[spawnId] || area.spawns.start || Object.values(area.spawns)[0] || { x: 0, y: 0, z: 0, yaw: 0 };
    if (!opts.title && st.flags.catCarry && area.outdoor) area.addEntity(new Cat(this, area, { mode: 'follow', x: sp.x - Math.sin(sp.yaw || 0), y: sp.y, z: sp.z - Math.cos(sp.yaw || 0) }));
    this.player.place(sp.x, sp.y, sp.z, sp.yaw || 0);
    this.player.rig.root.visible = true;
    this.camRig.mode = 'follow';
    this.camRig.setProfile(area.camProfile || null);
    this.camRig.setFixed(area.fixedCam || null);
    this.camRig.snapBehind(this.player.yaw);
    this.camRig.pivot.set(sp.x, sp.y + 1.25, sp.z);
    this.hushLevel = 0; this.daynight.extraFog = 0;
    this.daynight.apply(0);
    await this.compile();
    this.loading = false;
    this.emit('areaLoaded', area);
    if (area.onEnter && !opts.title) area.onEnter(spawnId);
    if (this.areaCard && !this.cutscene) { this.hud.nameCard(this.areaCard.title, this.areaCard.sub, 'area'); this.areaCard = null; this.audio.music.stinger('discover'); }
  }

  // Small per-frame UI state that depends on game state (lens buttons, cutscene chrome).
  syncChrome() {
    const it = this.state.items;
    const kinds = ['focus', 'bloom'].filter((k) => it[k]);
    const sel = kinds.includes(this.state.equipped) ? this.state.equipped : (kinds[0] || null);
    const key = (this.titleMode ? 't' : '') + sel + kinds.length + (this.cutscene ? 'c' : '');
    if (key === this._chromeKey) return;
    this._chromeKey = key;
    if (this.touch) this.touch.setLens(sel, kinds.length > 1);
    document.body.classList.toggle('in-cut', !!this.cutscene);
  }

  async compile() {
    try { if (this.renderer.renderer.compileAsync) await this.renderer.renderer.compileAsync(this.scene, this.camera); } catch (e) { /* compiled on first draw */ }
  }

  setCheckpoint(areaId, spawnId) { this.state.checkpoint = { area: areaId, spawn: spawnId }; }

  respawnAfterDeath() {
    const st = this.state;
    st.stats.deaths++;
    st.hp = st.maxEmbers * 4;
    st.oil = Math.max(st.oil, st.oilMax * 0.5);
    const cp = st.checkpoint && AREAS[st.checkpoint.area] ? st.checkpoint : { area: this.area ? this.area.id : 'testbed', spawn: 'start' };
    this.emit('respawn');
    this.go(cp.area, cp.spawn, { fadeMs: 500 }).then(() => { this.combat.respawning = false; });
  }

  // Pit / deep water: lose half an ember, return to the last safe ground.
  fallRespawn(kind) {
    const p = this.player;
    if (this.respawning) return;
    this.respawning = true;
    this.audio.sfx(kind === 'water' ? 'stepWater' : 'hurt', p.pos);
    if (this.combat) this.combat.damagePlayer(2, null, { fall: true });
    p.vel.set(0, 0, 0);
    if (p.state !== 'dead') { p.place(p.safe.x, p.safe.y, p.safe.z, p.safeYaw); this.camRig.snapBehind(p.yaw); }
    this.respawning = false;
    this.emit('fall', kind);
  }

  footstep(p) {
    const area = this.area; if (!area) return;
    let s;
    if (p.inWater) s = 'stepWater';
    else if (p.groundC && p.groundC.surface) s = p.groundC.surface;
    else if (!p.groundC) s = area.terrainSurface || (area.outdoor ? 'stepGrass' : 'step');
    else s = area.floorSurface || (area.outdoor ? 'step' : 'step');
    if (p.sneaking) { if (Math.random() < 0.5) return; }
    this.audio.sfx(s, p.pos, p.sneaking ? 0.35 : 1);
  }

  // Wick's hint (portrait tap / hint button)
  askWick() {
    if (this.titleMode || !this.area) return;
    const text = (this.quests && this.quests.hint()) || (this.area.hint && this.area.hint()) || 'I’m right here, Rowan. Let’s keep the light going.';
    this.hud.subtitle('Wick', text, 6);
    this.audio.sfx('wickHint');
    this.player.wickMood = Math.min(1, this.player.wickMood + 0.2);
  }

  // ------------------------------------------------------------------ people & rewards
  async talkTo(id, npc) {
    if (this.talking) return;
    const r = talk(id, this);
    if (!r.lines || !r.lines.length) return;
    this.talking = true;
    if (npc) { npc.talking = true; npc.faceToward(this.player.pos.x, this.player.pos.z); this.player.yaw = Math.atan2(npc.pos.x - this.player.pos.x, npc.pos.z - this.player.pos.z); }
    this.camRig.snapBehind && this.camRig.recenterSoft && this.camRig.recenterSoft();
    await this.dialogue.run(r.lines);
    if (npc) npc.talking = false;
    this.talking = false;
    if (r.after) await r.after();
  }
  itemCard(o) { return itemCard(this, o); }
  tip(key, force) {
    const f = this.state.flags;
    if (!TIPS[key] || (f['tip_' + key] && !force)) return;
    f['tip_' + key] = true;
    this.hud.tip(TIPS[key](controlNames(this)));
  }
  startTobinRace() { if (this.area && this.area.startRace) this.area.startRace(); }
  openShop() { return openShop(this); }

  async giveShard(id) {
    const st = this.state;
    if (st.shards.includes(id)) return;
    st.shards.push(id);
    const n = st.shards.length;
    if (n % 4 === 0) {
      st.maxEmbers++; st.hp = st.maxEmbers * 4;
      await this.itemCard({ icon: 'shard', title: 'A new Ember!', text: `Four Ember Shards fuse into a whole new ember. You now have ${st.maxEmbers} embers.`, stinger: 'shard' });
    } else {
      await this.itemCard({ icon: 'shard', title: 'Ember Shard', text: `A sliver of a living ember. ${4 - (n % 4)} more and they will forge a new ember. (${n} found)`, stinger: 'shard' });
    }
    this.saveGame('auto');
  }

  // Chest / reward contents: {bits}|{key:dungeon}|{item}|{chart:dungeon}|{seal:dungeon}|{shard}|{starmote}|{oil}|{tonic}
  async giveContents(c, src) {
    const st = this.state, d = this.area && this.area.dungeon;
    if (c.bits) { st.bits += c.bits; this.audio.sfx('coin'); this.hud.toast(`${c.bits} brass bits`); }
    if (c.key) { const k = c.key === true ? d : c.key; st.keys[k] = (st.keys[k] || 0) + 1; await this.itemCard({ icon: 'key', title: 'Rust Key', text: ITEMS.key.desc, stinger: 'key' }); }
    if (c.chart) { st.charts[c.chart === true ? d : c.chart] = true; await this.itemCard({ icon: 'chart', title: 'Survey Chart', text: ITEMS.chart.desc + ' Open the Map from the pause menu.', stinger: 'item' }); }
    if (c.seal) { st.seals[c.seal === true ? d : c.seal] = true; await this.itemCard({ icon: 'seal', title: 'Warden Seal', text: ITEMS.seal.desc, stinger: 'item' }); }
    if (c.item) {
      st.items[c.item] = true;
      if (c.item === 'focus' || c.item === 'bloom') st.equipped = c.item;
      const it = ITEMS[c.item];
      await this.itemCard({ icon: it.icon, title: it.name, text: it.desc + (c.howto ? ' ' + c.howto : '') });
    }
    if (c.shard) await this.giveShard(c.shard);
    if (c.oil) { st.oil = st.oilMax; this.audio.sfx('oil'); }
    if (c.heal) { st.hp = st.maxEmbers * 4; this.audio.sfx('heart'); }
    this.emit('reward', c);
  }

  // Starmote Chime: tells you if a Starmote remains in this area
  radarText() {
    const st = this.state; if (!st.items.radar || !this.area || this.titleMode) return '';
    const id = this.area.dungeon || this.area.id;
    const left = STARMOTES.filter((s) => s.area === id && !st.starmotes.includes(s.id)).length;
    return left ? `\u266a Starmote nearby (${left})` : '';
  }

  // ------------------------------------------------------------------ interaction
  updateInteract() {
    const area = this.area, p = this.player;
    let best = null, bs = Infinity;
    if (area && this.canControl() && p.state === 'move' && p.grounded) {
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      for (const it of area.interactables) {
        if (it.enabled && !it.enabled()) continue;
        const dx = it.pos.x - p.pos.x, dz = it.pos.z - p.pos.z, dy = (it.pos.y ?? p.pos.y) - p.pos.y;
        const d = Math.hypot(dx, dz);
        if (d > (it.radius || 1.6) || Math.abs(dy) > (it.height || 2.2)) continue;
        const facing = d < 0.6 ? 1 : (dx * fx + dz * fz) / d;
        if (facing < (it.anyAngle ? -2 : -0.2)) continue;
        const s = d - facing * 0.6;
        if (s < bs) { bs = s; best = it; }
      }
    }
    if (best !== this.interactTarget) {
      this.interactTarget = best;
      const label = best ? (typeof best.label === 'function' ? best.label() : best.label) : null;
      if (this.touch) this.touch.setContext(label);
      this.hud.setPrompt(label);
    }
    if (best && this.input.pressed('context')) { this.input.consume && this.input.consume('context'); best.action(); this.interactTarget = null; if (this.touch) this.touch.setContext(null); this.hud.setPrompt(null); }
  }

  updateTriggers() {
    const area = this.area; if (!area) return;
    const p = this.player.pos;
    for (const t of area.triggers) {
      if (t.enabled && !t.enabled()) { t.inside = false; continue; }
      let inside;
      if (t.r) inside = (p.x - t.x) ** 2 + (p.z - t.z) ** 2 < t.r * t.r;
      else inside = Math.abs(p.x - t.x) < t.hx && Math.abs(p.z - t.z) < t.hz;
      if (inside && t.y0 !== undefined) inside = p.y >= t.y0 && p.y <= (t.y1 ?? t.y0 + 4);
      if (inside && !t.inside) { t.inside = true; t.onEnter && t.onEnter(); }
      else if (!inside && t.inside) { t.inside = false; t.onExit && t.onExit(); }
      if (inside && t.onStay) t.onStay();
    }
  }

  // Deterministic stepping for tests (no rendering).
  step(n = 1) { for (let i = 0; i < n; i++) { this.input.poll(1 / 60); this.tick(1 / 60); } }

  // ------------------------------------------------------------------ loop
  start() { this.loop.start(); }

  tick(dt) {
    const input = this.input;
    if (this.paused || this.loading) { input.endTick(); return; }
    if (input.pressed('pause') && !this.titleMode && !this.cutscene && !(this.dialogue && this.dialogue.active)) { input.endTick(); this.togglePause(true); return; }
    if (input.pressed('map') && this.canControl()) { input.endTick(); this.togglePause(true); this.pauseScreen && this.pauseScreen.show('map'); return; }
    this.time += dt;
    if (!this.titleMode) this.state.playtime += dt;
    if (this.hitStop > 0) { this.hitStop -= dt; input.endTick(); return; }
    this.daynight.tick(dt);
    if (this.cutsceneRunner) this.cutsceneRunner.tick(dt);
    if (!this.titleMode) {
      this.player.tick(dt);
      this.lantern.tick(dt);
      this.lens.tick(dt);
      if (input.pressed('hint') && this.canControl()) this.askWick();
      this.updateInteract();
      this.updateTriggers();
      if (this.quests) this.quests.tick(dt);
      if (this.timer) { this.timer.left -= dt; if (this.timer.left <= 0) { const t = this.timer; this.timer = null; t.onEnd && t.onEnd(); } }
    }
    if (this.area) {
      this.area.update(dt);
      for (let i = this.area.entities.length - 1; i >= 0; i--) { const e = this.area.entities[i]; if (e.tick) e.tick(dt); if (e.remove) this.area.removeEntity(e); }
    }
    this.emit('tick', dt);
    input.endTick();
  }

  render(alpha, dt) {
    this.input.poll(dt);
    shared.time.value += dt;
    const a = this.audio;
    if (!this.loading && this.area) {
      if (this.input.pressed('recenter')) this.camRig.recenterReq = true;
      const p = this.player;
      if (!this.titleMode) { p.render(alpha, dt); this.lantern.render(dt); this.lens.render(dt); }
      shared.cutOn.value = (this.area && this.area.dungeon && !this.titleMode && !this.cutscene && this.camRig.mode !== 'aim') ? 1 : 0;
      shared.cutP.value.copy(p.rig.root.position);
      for (const e of this.area.entities) if (e.render) e.render(alpha, dt);
      const [dx, dy] = this.input.takeCamDelta();
      const rp = p.renderPos || p.pos;
      if (this.titleMode) this.titleCamera(dt);
      else if (this.cutsceneRunner && this.cutsceneRunner.camera) this.cutsceneRunner.camera(dt);
      this.camRig.update(dt, { x: rp.x, y: rp.y, z: rp.z, yaw: p.yaw, speed: p.speed, moving: p.moving && p.state === 'move', grounded: p.grounded }, dx, dy);
      this.renderer.followShadow(rp.x, rp.y, rp.z);
      // in cutscenes and on the title, the pooled lights go to what the camera is looking at
      const lc = (this.titleMode || this.cutscene) ? this.camRig.lookAt : rp;
      this.renderer.assignLights(this.area.emitters, lc.x, lc.z);
      this.sky.position.copy(this.camera.position);
      // Hush: fog thickening, music muffling, Wick's nerves
      const hz = this.titleMode ? 0 : hushAmount(this);
      this.hushLevel = damp(this.hushLevel, hz, 3, dt);
      this.daynight.extraFog = this.hushLevel;
      this.lantern.inHush = this.hushLevel;
      a.setHush(this.hushLevel);
      // sound
      a.updateListener(this.camera);
      a.setHum(this.titleMode || !this.state.items.lantern ? 0 : this.lantern.brightening ? 1 : this.player.sneaking ? 0.08 : 0.25);
      a.setAmbience(this.area.outdoor ? (this.daynight.isNight() ? 0.5 : 0.7) : 0.35, this.area.outdoor ? 520 : 260);
      if (a.music) { const th = themeFor(this); if (th !== undefined) a.music.play(th); a.music.tick(); }
    }
    this.daynight.apply(dt);
    this.fx.update(dt);
    if (this.hud) this.hud.update(dt);
    this.syncChrome();
    if (this.dialogue) this.dialogue.update(dt);
    this.renderer.render();
    this.renderer.updateDynamic(this.loop.rawFrameMs, dt);
  }

  titleCamera(dt) {
    const area = this.area, c = area.titleCam || { x: 0, y: 2, z: 0, r: 14, h: 5 };
    this.titleAngle = (this.titleAngle || 0) + dt * 0.04;
    const ang = (c.a0 || 0) + Math.sin(this.titleAngle) * (c.sweep ?? 0.6);
    this.camRig.startCut([c.x + Math.sin(ang) * c.r, c.y + c.h, c.z + Math.cos(ang) * c.r], [c.lx ?? c.x, c.ly ?? c.y + 1, c.lz ?? c.z], true);
  }

  // Credits roll (also reachable from the title). `fromEnding` returns to free roam afterwards.
  showCredits(fromEnding) {
    return import('./ui/credits.js').then((m) => m.showCredits(this, fromEnding));
  }
}

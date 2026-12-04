// Game orchestrator: owns every system, the fixed-step tick and the interpolated render.
import * as THREE from 'three';
import { Renderer } from './core/renderer.js';
import { Input } from './core/input.js';
import { Loop } from './core/loop.js';
import { CameraRig } from './core/camera.js';
import { CollisionWorld } from './world/collision.js';
import { initTextures, shared, skyMaterial } from './world/materials.js';
import { FX } from './world/fx.js';
import { Area } from './world/area.js';
import { Player } from './entities/player.js';
import { buildTestbed } from './world/testbed.js';
import { Combat } from './gameplay/combat.js';
import { Lantern } from './gameplay/lantern.js';
import { HUD } from './ui/hud.js';
import { clamp } from './core/math.js';

export function newState() {
  return {
    version: 1,
    area: 'testbed', spawn: 'start', pos: null,
    hp: 12, maxEmbers: 3, oil: 100, oilMax: 100, bits: 0,
    tonics: [true, true], tonicSlots: 2,
    items: { lantern: true, focus: false, bloom: false, radar: false },
    equipped: 'focus',
    keys: {}, seals: {}, charts: {},
    flags: {}, starmotes: [], shards: [], litPosts: [], lastPost: null,
    time: 0.35, coat: 'teal', coats: ['teal'], flaskLevel: 0,
    playtime: 0, visited: {}, rooms: {},
    stats: { deaths: 0, enemies: 0 },
  };
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.paused = false;
    this.loading = false;
    this.hitStop = 0;
    this.time = 0;
    this.listeners = {};
    this.state = newState();
  }

  on(evt, fn) { (this.listeners[evt] || (this.listeners[evt] = [])).push(fn); }
  emit(evt, data) { const l = this.listeners[evt]; if (l) for (const fn of l) fn(data); }

  async init(settings = {}) {
    this.settings = settings;
    initTextures();
    this.renderer = new Renderer(this.canvas, settings.preset || 'medium');
    this.scene = this.renderer.scene;
    this.camera = this.renderer.camera;
    this.input = new Input();
    this.input.attach(this.canvas);
    this.world = new CollisionWorld();
    this.camRig = new CameraRig(this.camera, this.world);
    this.fx = new FX(this.scene);
    this.fx.setViewportHeight(this.renderer.height * this.renderer.pixelRatio);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), skyMaterial());
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    this.player = new Player(this);
    this.combat = new Combat(this);
    this.lantern = new Lantern(this);
    this.loop = new Loop({ tick: (dt) => this.tick(dt), render: (a, dt) => this.render(a, dt) });
    window.addEventListener('resize', () => this.onResize());
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.onResize());
  }

  onResize() {
    this.renderer.resize();
    this.fx.setViewportHeight(this.renderer.height * this.renderer.pixelRatio);
    this.emit('resize');
  }

  initUI(root) {
    this.hud = new HUD(this, root);
    this.ui = this.ui || { toast: (t) => this.hud.toast(t), blocking: false };
  }

  tapLock(x, y) { this.combat.tapLock(x, y); }

  respawnAfterDeath() {
    const st = this.state;
    st.hp = st.maxEmbers * 4;
    st.oil = Math.max(st.oil, st.oilMax * 0.5);
    const area = this.area ? this.area.id : 'testbed';
    this.loadArea(area, this.area && this.area.checkpoint ? this.area.checkpoint : 'start').then(() => { this.combat.respawning = false; });
  }

  canControl() {
    return !this.paused && !this.loading && !this.cutscene && !this.uiBlocking && this.player.state !== 'dead' && !this.player.frozen;
  }

  // ------------------------------------------------------------------ areas
  async loadArea(id, spawnId = 'start') {
    this.loading = true;
    if (this.area) { this.area.dispose(); this.area = null; }
    this.world.clear();
    this.fx.clear();
    const area = new Area(this, id, {});
    if (id === 'testbed') buildTestbed(area);
    area.finalize();
    this.scene.add(area.group);
    this.area = area;
    const sp = area.spawns[spawnId] || area.spawns.start || { x: 0, y: 0, z: 0, yaw: 0 };
    this.player.place(sp.x, sp.y, sp.z, sp.yaw || 0);
    this.camRig.snapBehind(this.player.yaw);
    this.camRig.pivot.set(sp.x, sp.y + 1.25, sp.z);
    await this.compile();
    this.loading = false;
    this.emit('areaLoaded', area);
  }

  async compile() {
    try { if (this.renderer.renderer.compileAsync) await this.renderer.renderer.compileAsync(this.scene, this.camera); } catch (e) { /* fallback: compiled on first draw */ }
  }

  // Pit / deep water: lose half an ember, return to the last safe ground.
  fallRespawn(kind) {
    const p = this.player;
    if (this.respawning) return;
    this.respawning = true;
    if (this.combat) this.combat.damagePlayer(2, null, { fall: true });
    p.vel.set(0, 0, 0);
    p.place(p.safe.x, p.safe.y, p.safe.z, p.safeYaw);
    this.camRig.snapBehind(p.yaw);
    this.respawning = false;
    this.emit('fall', kind);
  }

  // Deterministic stepping for tests (no rendering).
  step(n = 1) { for (let i = 0; i < n; i++) { this.input.poll(1 / 60); this.tick(1 / 60); } }

  // ------------------------------------------------------------------ loop
  start() { this.loop.start(); }

  tick(dt) {
    const input = this.input;
    if (this.paused || this.loading) { input.endTick(); return; }
    this.time += dt;
    this.state.playtime += dt;
    if (this.hitStop > 0) { this.hitStop -= dt; input.endTick(); return; }
    this.player.tick(dt);
    this.lantern.tick(dt);
    if (this.area) {
      this.area.update(dt);
      for (let i = this.area.entities.length - 1; i >= 0; i--) { const e = this.area.entities[i]; if (e.tick) e.tick(dt); if (e.remove) this.area.removeEntity(e); }
    }
    input.endTick();
  }

  render(alpha, dt) {
    this.input.poll(dt);
    shared.time.value += dt;
    if (!this.loading) {
      if (this.input.pressed('recenter')) this.camRig.recenterReq = true;
      const p = this.player;
      p.render(alpha, dt);
      this.lantern.render(dt);
      if (this.area) for (const e of this.area.entities) if (e.render) e.render(alpha, dt);
      const [dx, dy] = this.input.takeCamDelta();
      const rp = p.renderPos || p.pos;
      this.camRig.update(dt, { x: rp.x, y: rp.y, z: rp.z, yaw: p.yaw, speed: p.speed, moving: p.moving && p.state === 'move', grounded: p.grounded }, dx, dy);
      this.renderer.followShadow(rp.x, rp.y, rp.z);
      if (this.area) this.renderer.assignLights(this.area.emitters, rp.x, rp.z);
      this.sky.position.copy(this.camera.position);
    }
    this.fx.update(dt);
    if (this.hud) this.hud.update(dt);
    this.renderer.render();
    this.renderer.updateDynamic(this.loop.rawFrameMs, dt);
  }
}

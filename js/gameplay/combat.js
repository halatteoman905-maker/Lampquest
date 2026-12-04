// Player combat: 3-hit pole combo, charged hook sweep, plunge, soft auto-aim, lock-on, damage,
// death, tonics. Enemies and other hittables expose hurt(dmg, info).
import * as THREE from 'three';
import { clamp, angleDiff, lerp, easeOutCubic } from '../core/math.js';

const SWINGS = {
  s1: { total: 0.30, a0: 0.06, a1: 0.17, dmg: 1, range: 2.1, arc: 1.25, chain: 0.12, lunge: 2.2, knock: 3 },
  s2: { total: 0.30, a0: 0.06, a1: 0.17, dmg: 1, range: 2.1, arc: 1.25, chain: 0.12, lunge: 2.2, knock: 3 },
  s3: { total: 0.50, a0: 0.15, a1: 0.25, dmg: 2, range: 2.5, arc: 1.0, chain: 9, lunge: 3.5, knock: 8 },
  sweep: { total: 0.46, a0: 0.08, a1: 0.28, dmg: 2, range: 3.2, arc: 2.0, chain: 9, lunge: 0, knock: -6, hook: true },
};
const _v = new THREE.Vector3();

export class Combat {
  constructor(game) {
    this.game = game;
    this.swing = null;     // {kind, t, hit:Set, queued}
    this.charge = 0;
    this.deadT = 0;
  }

  get diff() { return this.game.settings.difficulty || 'normal'; }

  enemies() { return this.game.area ? this.game.area.entities.filter((e) => e.isEnemy && !e.dead && e.active !== false) : []; }
  hittables() { return this.game.area ? this.game.area.entities.filter((e) => e.hurt && !e.dead && e.active !== false && e !== this.game.player) : []; }

  // ------------------------------------------------------------------ per tick
  tickPlayer(p, dt, ctrl) {
    const game = this.game, input = game.input, st = game.state;
    // lock-on
    if (p.locked && (p.locked.dead || p.locked.active === false || p.locked.pos.distanceTo(p.pos) > 22)) this.setLock(null);
    if (ctrl && input.pressed('lock')) { if (p.locked) this.setLock(null); else this.setLock(this.pickTarget()); }
    if (ctrl && input.pressed('tonic')) this.drinkTonic();
    if (p.state === 'hurt') { p.vel.x *= Math.pow(0.02, dt); p.vel.z *= Math.pow(0.02, dt); p.physics(dt, 0, 0); if (p.stateT > 0.32) p.setState('move'); return; }
    if (p.state === 'dead') { this.deadT += dt; if (this.deadT > 1.7 && !this.respawning) { this.respawning = true; game.respawnAfterDeath(); } return; }
    if (p.state === 'climb' || p.state === 'mantle' || p.state === 'dodge' || p.state === 'aim' || p.carry) { this.swing = null; this.charge = 0; return; }

    // plunge attack
    if (p.state === 'plunge') { p.vel.x *= 0.9; p.vel.z *= 0.9; p.vel.y = Math.min(p.vel.y, -17); p.physics(dt, 0, 0); if (p.grounded) this.plungeImpact(p); return; }

    if (ctrl && input.pressed('attack')) {
      if (!p.grounded && p.state === 'move' && p.airT > 0.08) { p.setState('plunge'); p.vel.y = 4; game.audio && game.audio.sfx('whoosh', p.pos); return; }
      if (this.swing) this.swing.queued = true;
      else if (p.state === 'move' && p.grounded) this.startSwing(p, 's1');
    }
    if (p.state === 'attack' && this.swing) this.tickSwing(p, dt, ctrl);
    else if (p.state === 'charge') {
      this.charge += dt;
      p.tickMove(dt, ctrl, input, p.intent.mx, p.intent.mz, p.intent.mag);
      if (this.charge > 0.5 && Math.floor(this.charge * 20) % 3 === 0) game.fx.sparkle(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.y + 1.0, p.pos.z + Math.cos(p.yaw) * 0.6, 0xffe0a0);
      if (!input.held('attack') || !ctrl) {
        if (this.charge >= 0.45) this.startSwing(p, 'sweep'); else { p.setState('move'); this.charge = 0; }
      }
    }
  }

  startSwing(p, kind) {
    const game = this.game;
    this.swing = { kind, t: 0, hit: new Set(), queued: false, def: SWINGS[kind] };
    p.setState('attack');
    this.charge = 0;
    // soft auto-aim toward the nearest enemy roughly ahead
    if (!p.locked) {
      const dirYaw = p.intent.mag > 0.1 ? Math.atan2(p.intent.mx, p.intent.mz) : p.yaw;
      let best = null, bd = 3.6 * (game.settings.aimAssist ?? 1) + 0.01;
      for (const e of this.enemies()) {
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
        if (d > bd) continue;
        if (Math.abs(angleDiff(dirYaw, Math.atan2(dx, dz))) > 1.05) continue;
        best = e; bd = d;
      }
      p.yaw = best ? Math.atan2(best.pos.x - p.pos.x, best.pos.z - p.pos.z) : dirYaw;
    } else p.yaw = Math.atan2(p.locked.pos.x - p.pos.x, p.locked.pos.z - p.pos.z);
    game.audio && game.audio.sfx(kind === 'sweep' ? 'sweep' : kind === 's3' ? 'swing3' : 'swing', p.pos);
  }

  tickSwing(p, dt, ctrl) {
    const s = this.swing, d = s.def, game = this.game;
    s.t += dt;
    // lunge
    const lk = s.t < d.a1 ? d.lunge : 0;
    p.vel.x = Math.sin(p.yaw) * lk; p.vel.z = Math.cos(p.yaw) * lk;
    p.physics(dt, 0, 0);
    if (s.t >= d.a0 && s.t <= d.a1) this.applyHits(p, s, d);
    if (s.t >= d.total) {
      const input = game.input;
      if (s.queued && d.chain < 9 && ctrl) { this.startSwing(p, s.kind === 's1' ? 's2' : 's3'); return; }
      if (s.kind === 's1' && ctrl && input.held('attack') && !s.queued) { this.swing = null; p.setState('charge'); this.charge = s.t; return; }
      this.swing = null; p.setState('move');
    }
  }

  applyHits(p, s, d) {
    const game = this.game;
    for (const e of this.hittables()) {
      if (s.hit.has(e)) continue;
      const hp = e.hitPos ? e.hitPos() : e.pos;
      const dx = hp.x - p.pos.x, dz = hp.z - p.pos.z, dist = Math.hypot(dx, dz);
      const r = (e.radius || 0.5);
      if (dist > d.range + r) continue;
      if (Math.abs(hp.y - (p.pos.y + 0.8)) > 1.8 + (e.height || 1) * 0.5) continue;
      if (dist > 0.6 && Math.abs(angleDiff(p.yaw, Math.atan2(dx, dz))) > d.arc) continue;
      s.hit.add(e);
      const nx = dist > 0.01 ? dx / dist : Math.sin(p.yaw), nz = dist > 0.01 ? dz / dist : Math.cos(p.yaw);
      const res = e.hurt(d.dmg, { kind: s.kind, from: p, nx, nz, knock: d.knock, hook: !!d.hook, melee: true });
      const hx = p.pos.x + nx * Math.min(dist, 1.2), hz = p.pos.z + nz * Math.min(dist, 1.2);
      if (res === 'blocked') { game.fx.sparks(hx, hp.y, hz, 8, 0xc0d0ff, 4); game.audio && game.audio.sfx('clank', hp); this.hitStop(0.05); game.camRig.shake(0.15); }
      else if (res !== false) { game.fx.hit(hx, hp.y, hz); this.hitStop(s.kind === 's3' || s.kind === 'sweep' ? 0.08 : 0.065); game.camRig.shake(s.kind === 's3' ? 0.4 : 0.22); }
    }
  }

  plungeImpact(p) {
    const game = this.game;
    p.setState('move'); p.landSquash = 1;
    game.fx.ring(p.pos.x, p.pos.y + 0.1, p.pos.z, 1.6, 0xffd090); game.fx.dust(p.pos.x, p.pos.y, p.pos.z, 10);
    game.camRig.shake(0.45); game.audio && game.audio.sfx('slam', p.pos);
    for (const e of this.hittables()) {
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 2.4 + (e.radius || 0.5) || Math.abs(e.pos.y - p.pos.y) > 1.6) continue;
      e.hurt(2, { kind: 'plunge', from: p, nx: dx / (d || 1), nz: dz / (d || 1), knock: 6, melee: true, plunge: true });
    }
    this.hitStop(0.07);
  }

  onLand(p, h) { /* hook for fall damage if ever needed */ }

  hitStop(t) { this.game.hitStop = Math.max(this.game.hitStop, t); }

  // ------------------------------------------------------------------ lock-on
  pickTarget() {
    const game = this.game, p = game.player;
    const b = game.camRig.basis();
    let best = null, bs = Infinity;
    for (const e of this.enemies()) {
      if (e.canLock === false) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 16) continue;
      const fwd = (dx * b.fx + dz * b.fz) / (d || 1);
      const score = d * (1.6 - fwd);
      if (score < bs) { bs = score; best = e; }
    }
    return best;
  }
  setLock(e) {
    const p = this.game.player;
    p.locked = e;
    this.game.camRig.lockTarget = e ? e.pos : null;
    this.game.emit('lock', e);
    if (e) this.game.audio && this.game.audio.sfx('lock');
  }
  tapLock(sx, sy) {
    const game = this.game;
    if (!game.canControl()) return;
    let best = null, bd = 80;
    for (const e of this.enemies()) {
      if (e.canLock === false) continue;
      _v.set(e.pos.x, e.pos.y + (e.height || 1) * 0.6, e.pos.z).project(game.camera);
      if (_v.z > 1) continue;
      const x = (_v.x * 0.5 + 0.5) * window.innerWidth, y = (-_v.y * 0.5 + 0.5) * window.innerHeight;
      const d = Math.hypot(x - sx, y - sy);
      if (d < bd) { bd = d; best = e; }
    }
    if (best) this.setLock(best === game.player.locked ? null : best);
  }

  // ------------------------------------------------------------------ player damage
  // q = quarters of an ember. Returns 'parried' | true | false
  damagePlayer(q, src, opts = {}) {
    const game = this.game, p = game.player, st = game.state;
    if (p.state === 'dead' || game.cutscene) return false;
    if (game.debugInvincible && !opts.fall) return false;
    if (!opts.fall && !opts.hazard && p.iframes > 0) return false;
    if (!opts.fall && !opts.unparryable && src && game.lantern && game.lantern.parryActive()) {
      return 'parried';
    }
    const mul = this.diff === 'story' ? 0.5 : this.diff === 'hard' ? 1.5 : 1;
    q = Math.max(1, Math.round(q * mul));
    st.hp = Math.max(0, st.hp - q);
    p.hurtFlash = 0.9; p.hurtT = 1;
    game.audio && game.audio.sfx(opts.hazard ? 'hushhurt' : 'hurt', p.pos);
    game.emit('playerHurt', q);
    if (!opts.hazard && !opts.fall) {
      p.iframes = 0.9;
      let nx = 0, nz = 0;
      if (src && src.pos) { nx = p.pos.x - src.pos.x; nz = p.pos.z - src.pos.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
      p.vel.x = nx * 7; p.vel.z = nz * 7;
      if (p.grounded && p.state !== 'climb') { p.setState('hurt'); this.swing = null; }
      game.camRig.shake(0.35); this.hitStop(0.06);
      game.fx.burst(p.pos.x, p.pos.y + 0.8, p.pos.z, 0xff8060, 10, 3);
    }
    if (st.hp <= 0) {
      if (this.diff === 'story' && this.drinkTonic(true)) return true;
      this.kill();
    }
    return true;
  }

  kill() {
    const game = this.game, p = game.player;
    p.setState('dead'); this.deadT = 0; this.respawning = false; this.swing = null;
    this.setLock(null);
    game.state.stats.deaths++;
    game.audio && game.audio.sfx('death', p.pos);
    game.emit('playerDied');
  }

  heal(q) { const st = this.game.state; st.hp = Math.min(st.maxEmbers * 4, st.hp + q); this.game.emit('healed', q); }

  drinkTonic(auto = false) {
    const st = this.game.state;
    const i = st.tonics.findIndex((t) => t);
    if (i < 0) return false;
    if (!auto && st.hp >= st.maxEmbers * 4) { this.game.ui && this.game.ui.toast('Your embers are already full.'); return false; }
    st.tonics[i] = false;
    this.heal(12);
    const p = this.game.player;
    this.game.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, 0xff9a6a, 20, 3);
    this.game.audio && this.game.audio.sfx('tonic');
    this.game.ui && this.game.ui.toast(auto ? 'A tonic kept you going!' : 'Warm tonic: +3 embers');
    return true;
  }

  // ------------------------------------------------------------------ poses
  posePlayer(p, r, dt) {
    const holder = r.pole;
    r.armR.rotation.order = 'YXZ'; r.armL.rotation.order = 'YXZ';
    holder.rotation.set(-Math.PI / 2 + 0.25, 0, 0); // upright staff
    holder.position.set(0, 0, 0);
    r.poleMesh.scale.set(1, 1, 1);
    const glow = r.mat.userData.flash.value;
    if (p.state === 'attack' && this.swing) {
      const s = this.swing, d = s.def, t = s.t;
      const k = clamp((t - d.a0 * 0.4) / (d.a1 - d.a0 * 0.4), 0, 1), e = easeOutCubic(k);
      holder.rotation.set(Math.PI / 2, 0, 0);
      if (s.kind === 's1') { r.armR.rotation.set(-0.2, lerp(0.6, -2.4, e), 1.45); r.body.rotation.y = lerp(0.35, -0.45, e); }
      else if (s.kind === 's2') { r.armR.rotation.set(0.15, lerp(-2.4, 0.5, e), 1.3); r.body.rotation.y = lerp(-0.45, 0.4, e); }
      else if (s.kind === 's3') {
        const wind = clamp(t / d.a0, 0, 1);
        r.armR.rotation.set(t < d.a0 ? lerp(-1.2, -3.0, wind) : lerp(-3.0, -0.7, e), 0, 0.15);
        r.armL.rotation.set(t < d.a0 ? lerp(-1.2, -3.0, wind) : lerp(-3.0, -0.7, e), 0, -0.15);
        r.body.rotation.x = t < d.a0 ? -0.15 : lerp(-0.15, 0.45, e);
      } else if (s.kind === 'sweep') {
        r.armR.rotation.set(0, lerp(1.1, -4.2, e), 1.5); r.body.rotation.y = lerp(0.8, -1.2, e);
        r.body.position.y -= 0.08;
      }
    } else if (p.state === 'charge') {
      holder.rotation.set(Math.PI / 2, 0, 0);
      r.armR.rotation.set(0.1, 1.1 + Math.sin(this.charge * 30) * 0.03, 1.4);
      r.body.rotation.y = 0.7; r.body.position.y -= 0.06;
      if (this.charge >= 0.45) { glow.set(1, 0.85, 0.5, 0.25 + Math.sin(this.charge * 25) * 0.15); }
    } else if (p.state === 'plunge') {
      holder.rotation.set(Math.PI / 2, 0, 0);
      r.armR.rotation.set(-2.9, 0, 0.1); r.armL.rotation.set(-2.9, 0, -0.1);
      r.legL.rotation.x = -0.9; r.legR.rotation.x = -0.6;
    } else if (p.state === 'hurt') {
      r.body.rotation.x = -0.35; r.armL.rotation.set(-0.6, 0, -0.8); r.armR.rotation.set(-0.6, 0, 0.8);
    } else if (p.state === 'dead') {
      const k = Math.min(1, this.deadT / 0.6);
      r.body.rotation.x = -k * 1.2; r.body.position.y = r.hipY * (1 - k * 0.6);
      r.legL.rotation.x = -k * 1.3; r.legR.rotation.x = -k * 1.1;
      r.root.rotation.z = 0;
    } else {
      r.body.rotation.y = 0;
    }
    if (p.state !== 'charge') glow.w = 0;
  }
}

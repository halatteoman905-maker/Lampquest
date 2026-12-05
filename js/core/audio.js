// Web Audio engine: buses, unlock on first gesture, positional SFX, synthesized sound library,
// lantern hum, Hush muffling (music low-pass), ambience beds. Every sound is generated in code.
import { MusicPlayer } from './music.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, music: 0.6, sfx: 0.8 };
    this.unlocked = false;
    this.listenerPos = { x: 0, y: 0, z: 0 };
    this.hush = 0;
    this.lastPlay = {};
    // silent stand-in until the AudioContext exists (created on the first gesture)
    this.music = { play() {}, stop() {}, stinger() {}, tick() {}, cur: null };
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.master = c.createGain();
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.musicBus = c.createGain(); this.sfxBus = c.createGain(); this.ambBus = c.createGain();
    this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 18000; this.musicFilter.Q.value = 0.7;
    this.musicBus.connect(this.musicFilter); this.musicFilter.connect(this.master);
    this.sfxBus.connect(this.master); this.ambBus.connect(this.master);
    // shared reverb (generated impulse)
    this.reverb = c.createConvolver(); this.reverb.buffer = this.impulse(1.8, 2.6);
    this.revSend = c.createGain(); this.revSend.gain.value = 0.22;
    this.revSend.connect(this.reverb); this.reverb.connect(this.master);
    this.noiseBuf = this.makeNoise(2);
    this.applyVolumes();
    this.music = new MusicPlayer(this);
    // lantern hum
    this.hum = c.createGain(); this.hum.gain.value = 0; this.hum.connect(this.sfxBus);
    for (const f of [110, 165, 220.5]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.value = f === 110 ? 0.5 : 0.25; o.connect(g); g.connect(this.hum); o.start(); }
    // Focus beam: a bright, slightly beating chord that swells while the beam is out
    this.beamGain = c.createGain(); this.beamGain.gain.value = 0; this.beamGain.connect(this.sfxBus);
    for (const [f, v] of [[660, 0.4], [663, 0.4], [990, 0.2], [1320, 0.08]]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.value = v; o.connect(g); g.connect(this.beamGain); o.start(); }
    // wind/ambience bed (filtered noise)
    this.amb = c.createGain(); this.amb.gain.value = 0; const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    this.ambFilter = c.createBiquadFilter(); this.ambFilter.type = 'bandpass'; this.ambFilter.frequency.value = 500; this.ambFilter.Q.value = 0.6;
    n.connect(this.ambFilter); this.ambFilter.connect(this.amb); this.amb.connect(this.ambBus); n.start();
  }

  unlock() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* unsupported */ }
    if (this.ctx.state !== 'running' && !this.suspendedByApp) this.ctx.resume().catch(() => {});
    if (!this.unlocked) {
      // play a silent buffer (iOS unlock idiom)
      const b = this.ctx.createBuffer(1, 1, 22050); const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      this.unlocked = true;
    }
  }
  suspend() { this.suspendedByApp = true; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
  resume() { this.suspendedByApp = false; if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }

  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.55 * (this.duck ?? 1), t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(this.vol.sfx * 0.6, t, 0.05);
  }

  makeNoise(sec) { const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  impulse(sec, decay) {
    const c = this.ctx, len = c.sampleRate * sec, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }

  // Karplus-Strong plucked string into a buffer.
  pluckBuffer(freq, dur = 1.6, bright = 0.5) {
    const c = this.ctx; this._pk = this._pk || new Map();
    const key = Math.round(freq * 10) + ':' + dur + ':' + bright;
    let b = this._pk.get(key); if (b) return b;
    const sr = c.sampleRate, n = Math.floor(sr * dur); b = c.createBuffer(1, n, sr);
    const d = b.getChannelData(0), N = Math.max(2, Math.round(sr / freq)), ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = (Math.random() * 2 - 1) * (0.6 + bright * 0.4);
    let idx = 0, prev = 0;
    const damp = 0.996 - (1 - bright) * 0.004;
    for (let i = 0; i < n; i++) { const cur = ring[idx]; const nxt = ring[(idx + 1) % N]; const v = (cur + nxt) * 0.5 * damp; ring[idx] = v * (1 - bright * 0.5) + prev * bright * 0.5; prev = v; d[i] = cur; idx = (idx + 1) % N; }
    this._pk.set(key, b);
    if (this._pk.size > 200) this._pk.delete(this._pk.keys().next().value);
    return b;
  }

  updateListener(cam) {
    if (!this.ctx) return;
    const L = this.ctx.listener, p = cam.position, t = this.ctx.currentTime;
    this.listenerPos = p;
    const f = cam.getWorldDirection(this._dir || (this._dir = cam.position.clone()));
    if (L.positionX) { L.positionX.setTargetAtTime(p.x, t, 0.03); L.positionY.setTargetAtTime(p.y, t, 0.03); L.positionZ.setTargetAtTime(p.z, t, 0.03); L.forwardX.setTargetAtTime(f.x, t, 0.03); L.forwardY.setTargetAtTime(f.y, t, 0.03); L.forwardZ.setTargetAtTime(f.z, t, 0.03); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }

  setHush(amount) {
    if (!this.ctx) return;
    this.hush = amount;
    const f = 18000 * Math.pow(220 / 18000, Math.min(1, amount * 1.1));
    this.musicFilter.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.25);
  }
  setBeam(level) { if (this.ctx) this.beamGain.gain.setTargetAtTime(level * 0.035, this.ctx.currentTime, 0.06); }
  setHum(level) { if (this.ctx) this.hum.gain.setTargetAtTime(level * 0.05, this.ctx.currentTime, 0.1); }
  setAmbience(level, freq = 500) { if (!this.ctx) return; this.amb.gain.setTargetAtTime(level * 0.12, this.ctx.currentTime, 0.5); this.ambFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.5); }

  // ---- low-level voices ----
  out(pos, vol = 1, rev = 0.15) {
    const c = this.ctx, g = c.createGain(); g.gain.value = vol * (this.vScale ?? 1);
    let node = g;
    if (pos) {
      const pn = c.createPanner(); pn.panningModel = 'equalpower'; pn.distanceModel = 'inverse'; pn.refDistance = 3; pn.maxDistance = 60; pn.rolloffFactor = 1.1;
      if (pn.positionX) { pn.positionX.value = pos.x; pn.positionY.value = pos.y + 0.5; pn.positionZ.value = pos.z; } else pn.setPosition(pos.x, pos.y + 0.5, pos.z);
      g.connect(pn); pn.connect(this.sfxBus); if (rev) pn.connect(this.revSend);
    } else { g.connect(this.sfxBus); if (rev) { const s = c.createGain(); s.gain.value = rev; g.connect(s); s.connect(this.revSend); } }
    return node;
  }
  tone(dest, { f = 440, f2 = null, type = 'sine', a = 0.005, d = 0.2, v = 0.3, t0 = 0, curve = 'exp' }) {
    const c = this.ctx, t = c.currentTime + t0, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) { if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + a + d); else o.frequency.linearRampToValueAtTime(f2, t + a + d); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  noise(dest, { a = 0.005, d = 0.2, v = 0.3, type = 'bandpass', f = 1000, f2 = null, q = 1, t0 = 0 }) {
    const c = this.ctx, t = c.currentTime + t0, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + a + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
  }
  pluck(dest, f, v = 0.4, t0 = 0, dur = 1.2, bright = 0.5) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.pluckBuffer(f, dur, bright); g.gain.value = v; s.connect(g); g.connect(dest); s.start(c.currentTime + t0);
  }
  bell(dest, f, v = 0.2, t0 = 0, d = 1.2) { // music-box / bell partials
    for (const [m, k] of [[1, 1], [2.01, 0.35], [3.98, 0.18], [5.4, 0.08]]) this.tone(dest, { f: f * m, v: v * k, a: 0.003, d: d / Math.sqrt(m), t0 });
  }

  sfx(name, pos = null, vol = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.lastPlay[name] && now - this.lastPlay[name] < 0.03) return;
    this.lastPlay[name] = now;
    const fn = SFX[name];
    this.vScale = vol;
    if (fn) { try { fn(this, pos); } catch (e) { /* ignore audio glitches */ } }
    this.vScale = 1;
  }
  setDuck(on) { this.duck = on ? 0.35 : 1; this.applyVolumes(); }
}

const R = (a, b) => a + Math.random() * (b - a);
// Original synthesized sound effects.
const SFX = {
  jump: (A, p) => { const o = A.out(p, 0.5); A.tone(o, { f: 260, f2: 520, type: 'triangle', d: 0.12, v: 0.25 }); A.noise(o, { f: 1800, d: 0.08, v: 0.08 }); },
  land: (A, p) => { const o = A.out(p, 0.6); A.noise(o, { type: 'lowpass', f: 500, d: 0.12, v: 0.4 }); A.tone(o, { f: 90, f2: 50, d: 0.1, v: 0.3 }); },
  mantle: (A, p) => { const o = A.out(p, 0.4); A.noise(o, { f: 900, d: 0.15, v: 0.2 }); A.tone(o, { f: 200, f2: 300, type: 'triangle', d: 0.1, v: 0.1 }); },
  dodge: (A, p) => { const o = A.out(p, 0.5); A.noise(o, { f: 600, f2: 2400, d: 0.22, v: 0.3, q: 0.8 }); },
  swing: (A, p) => { const o = A.out(p, 0.5); A.noise(o, { f: R(900, 1200), f2: 3000, d: 0.13, v: 0.35, q: 1.5 }); },
  swing3: (A, p) => { const o = A.out(p, 0.6); A.noise(o, { f: 500, f2: 2600, d: 0.22, v: 0.45, q: 1.2 }); A.tone(o, { f: 180, f2: 90, type: 'triangle', d: 0.2, v: 0.15 }); },
  sweep: (A, p) => { const o = A.out(p, 0.7); A.noise(o, { f: 300, f2: 3500, d: 0.35, v: 0.5, q: 1 }); A.tone(o, { f: 330, f2: 660, type: 'sawtooth', d: 0.3, v: 0.06 }); },
  whoosh: (A, p) => { const o = A.out(p, 0.5); A.noise(o, { f: 2000, f2: 400, d: 0.3, v: 0.3 }); },
  slam: (A, p) => { const o = A.out(p, 0.9, 0.3); A.tone(o, { f: 110, f2: 38, d: 0.35, v: 0.7 }); A.noise(o, { type: 'lowpass', f: 900, f2: 200, d: 0.4, v: 0.5 }); },
  hit: (A, p) => { const o = A.out(p, 0.7); A.tone(o, { f: R(180, 230), f2: 70, type: 'square', d: 0.09, v: 0.22 }); A.noise(o, { f: 2400, d: 0.07, v: 0.4, q: 0.7 }); },
  clank: (A, p) => { const o = A.out(p, 0.7, 0.3); A.bell(o, R(820, 900), 0.25, 0, 0.35); A.noise(o, { type: 'highpass', f: 3000, d: 0.05, v: 0.3 }); },
  lock: (A) => { const o = A.out(null, 0.4); A.tone(o, { f: 880, type: 'triangle', d: 0.06, v: 0.2 }); A.tone(o, { f: 1320, type: 'triangle', d: 0.08, v: 0.15, t0: 0.05 }); },
  hurt: (A, p) => { const o = A.out(null, 0.7); A.tone(o, { f: 420, f2: 160, type: 'square', d: 0.18, v: 0.18 }); A.noise(o, { f: 900, d: 0.12, v: 0.25 }); },
  hushhurt: (A) => { const o = A.out(null, 0.6); A.tone(o, { f: 140, f2: 70, type: 'sine', d: 0.5, v: 0.35 }); A.noise(o, { type: 'lowpass', f: 300, d: 0.5, v: 0.25 }); },
  death: (A) => { const o = A.out(null, 0.8, 0.4); [392, 330, 262, 196].forEach((f, i) => A.tone(o, { f, type: 'triangle', d: 0.4, v: 0.2, t0: i * 0.18 })); },
  tonic: (A) => { const o = A.out(null, 0.6, 0.3); [523, 659, 784, 1047].forEach((f, i) => A.bell(o, f, 0.12, i * 0.07, 0.6)); A.noise(o, { f: 600, d: 0.3, v: 0.08 }); },
  parry: (A, p) => { const o = A.out(p, 0.9, 0.4); A.bell(o, 1568, 0.3, 0, 0.8); A.bell(o, 2093, 0.2, 0.02, 0.7); A.noise(o, { type: 'highpass', f: 4000, d: 0.15, v: 0.3 }); },
  reflect: (A, p) => { const o = A.out(p, 0.8, 0.3); A.tone(o, { f: 700, f2: 1800, type: 'triangle', d: 0.15, v: 0.25 }); A.bell(o, 1760, 0.15, 0.03, 0.4); },
  flip: (A, p) => { const o = A.out(p, 0.7, 0.3); A.bell(o, 600, 0.25, 0, 0.5); A.noise(o, { f: 3000, d: 0.1, v: 0.25 }); },
  scrape: (A, p) => { const o = A.out(p, 0.6); A.noise(o, { f: 1200, f2: 600, d: 0.6, v: 0.25, q: 4 }); },
  thud: (A, p) => { const o = A.out(p, 0.8, 0.3); A.tone(o, { f: 80, f2: 40, d: 0.3, v: 0.6 }); A.bell(o, 500, 0.12, 0, 0.3); },
  sentinelTell: (A, p) => { const o = A.out(p, 0.6, 0.3); A.tone(o, { f: 98, f2: 147, type: 'sawtooth', d: 0.5, v: 0.08 }); A.noise(o, { f: 400, d: 0.5, v: 0.1, q: 3 }); },
  shieldBreak: (A, p) => { const o = A.out(p, 0.9, 0.4); A.bell(o, 440, 0.3, 0, 0.6); A.bell(o, 466, 0.25, 0.01, 0.6); A.noise(o, { type: 'highpass', f: 2000, d: 0.4, v: 0.4 }); },
  wispTell: (A, p) => { const o = A.out(p, 0.5, 0.4); A.tone(o, { f: 600, f2: 1400, type: 'sine', d: 0.8, v: 0.12, curve: 'lin' }); },
  wispShoot: (A, p) => { const o = A.out(p, 0.6, 0.3); A.tone(o, { f: 1400, f2: 500, type: 'triangle', d: 0.2, v: 0.2 }); },
  rumble: (A, p) => { const o = A.out(p, 0.7); A.noise(o, { type: 'lowpass', f: 200, d: 0.6, v: 0.5 }); },
  popup: (A, p) => { const o = A.out(p, 0.7); A.noise(o, { type: 'lowpass', f: 800, d: 0.2, v: 0.5 }); A.tone(o, { f: 300, f2: 120, type: 'square', d: 0.12, v: 0.12 }); },
  notice: (A, p) => { const o = A.out(p, 0.4, 0.3); A.tone(o, { f: 660, f2: 990, type: 'triangle', d: 0.12, v: 0.12 }); },
  hushTell: (A, p) => { const o = A.out(p, 0.5); A.tone(o, { f: 200, f2: 120, type: 'sine', d: 0.4, v: 0.25 }); },
  moths: (A, p) => { const o = A.out(p, 0.4); A.noise(o, { f: 3000, d: 0.5, v: 0.12, q: 8 }); },
  poof: (A, p) => { const o = A.out(p, 0.6, 0.3); A.noise(o, { type: 'lowpass', f: 1500, f2: 200, d: 0.35, v: 0.45 }); A.tone(o, { f: 500, f2: 150, d: 0.3, v: 0.12 }); },
  coin: (A) => { const o = A.out(null, 0.35); A.bell(o, 1318, 0.2, 0, 0.25); A.bell(o, 1975, 0.15, 0.05, 0.3); },
  heart: (A) => { const o = A.out(null, 0.4, 0.3); A.bell(o, 784, 0.2, 0, 0.4); A.bell(o, 1175, 0.15, 0.08, 0.5); },
  oil: (A) => { const o = A.out(null, 0.4); A.tone(o, { f: 300, f2: 700, type: 'sine', d: 0.25, v: 0.2 }); A.noise(o, { f: 900, d: 0.2, v: 0.06 }); },
  crate: (A, p) => { const o = A.out(p, 0.7); A.noise(o, { type: 'lowpass', f: 1200, d: 0.25, v: 0.6 }); A.tone(o, { f: 140, f2: 80, type: 'square', d: 0.12, v: 0.15 }); },
  jar: (A, p) => { const o = A.out(p, 0.7); A.noise(o, { type: 'highpass', f: 2500, d: 0.25, v: 0.45 }); A.bell(o, R(1100, 1500), 0.12, 0, 0.2); },
  pop: (A, p) => { const o = A.out(p, 0.5); A.noise(o, { f: 1500, d: 0.08, v: 0.3 }); },
  flare: (A, p) => { const o = A.out(p, 0.8, 0.3); A.noise(o, { f: 800, f2: 3000, d: 0.25, v: 0.35 }); A.tone(o, { f: 523, f2: 1046, type: 'triangle', d: 0.18, v: 0.14 }); },
  brighten: (A, p) => { const o = A.out(p, 0.5, 0.3); A.tone(o, { f: 220, f2: 440, type: 'sine', d: 0.5, v: 0.15 }); },
  fizzle: (A, p) => { const o = A.out(p, 0.5); A.noise(o, { type: 'highpass', f: 3000, f2: 1000, d: 0.3, v: 0.2 }); },
  step: (A, p) => { const o = A.out(p, 0.25); A.noise(o, { type: 'lowpass', f: R(500, 800), d: 0.06, v: 0.3 }); },
  stepGrass: (A, p) => { const o = A.out(p, 0.22); A.noise(o, { type: 'bandpass', f: R(2000, 3500), d: 0.07, v: 0.25, q: 0.6 }); },
  stepWood: (A, p) => { const o = A.out(p, 0.28); A.tone(o, { f: R(160, 200), f2: 90, type: 'triangle', d: 0.06, v: 0.25 }); A.noise(o, { f: 900, d: 0.04, v: 0.12 }); },
  stepWater: (A, p) => { const o = A.out(p, 0.3); A.noise(o, { f: R(1200, 1800), f2: 500, d: 0.12, v: 0.25, q: 2 }); },
  stepMetal: (A, p) => { const o = A.out(p, 0.25, 0.2); A.bell(o, R(380, 460), 0.08, 0, 0.15); },
  door: (A, p) => { const o = A.out(p, 0.8, 0.4); A.noise(o, { type: 'lowpass', f: 400, d: 0.9, v: 0.4 }); A.tone(o, { f: 70, f2: 55, d: 0.9, v: 0.3, type: 'sawtooth' }); },
  unlock: (A, p) => { const o = A.out(p, 0.8, 0.3); A.tone(o, { f: 900, f2: 600, type: 'square', d: 0.06, v: 0.12 }); A.bell(o, 660, 0.2, 0.1, 0.4); },
  chest: (A, p) => { const o = A.out(p, 0.8, 0.3); A.noise(o, { type: 'lowpass', f: 600, d: 0.4, v: 0.3 }); A.tone(o, { f: 120, f2: 180, type: 'triangle', d: 0.3, v: 0.2 }); },
  brazier: (A, p) => { const o = A.out(p, 0.8, 0.3); A.noise(o, { type: 'lowpass', f: 400, f2: 2400, d: 0.5, v: 0.45 }); A.tone(o, { f: 150, f2: 300, d: 0.3, v: 0.15 }); },
  lampLight: (A, p) => { const o = A.out(p, 0.8, 0.5); [523, 784, 1047, 1568].forEach((f, i) => A.bell(o, f, 0.12, i * 0.09, 1)); A.noise(o, { f: 800, f2: 2400, d: 0.4, v: 0.15 }); },
  push: (A, p) => { const o = A.out(p, 0.5); A.noise(o, { type: 'lowpass', f: 300, d: 0.35, v: 0.35 }); },
  plate: (A, p) => { const o = A.out(p, 0.6); A.tone(o, { f: 200, f2: 160, type: 'square', d: 0.08, v: 0.15 }); A.bell(o, 440, 0.1, 0.05, 0.3); },
  mirror: (A, p) => { const o = A.out(p, 0.6, 0.3); A.noise(o, { f: 1000, d: 0.2, v: 0.2, q: 3 }); A.bell(o, 1200, 0.1, 0.05, 0.3); },
  rope: (A, p) => { const o = A.out(p, 0.7); A.noise(o, { type: 'highpass', f: 1500, d: 0.4, v: 0.35 }); },
  burn: (A, p) => { const o = A.out(p, 0.6); A.noise(o, { type: 'bandpass', f: 1200, d: 0.5, v: 0.3, q: 0.5 }); },
  grow: (A, p) => { const o = A.out(p, 0.7, 0.4); A.tone(o, { f: 200, f2: 600, type: 'triangle', d: 0.5, v: 0.15, curve: 'lin' }); A.noise(o, { f: 500, f2: 1500, d: 0.5, v: 0.15 }); },
  wither: (A, p) => { const o = A.out(p, 0.6); A.tone(o, { f: 500, f2: 150, type: 'triangle', d: 0.6, v: 0.12 }); },
  bloom: (A, p) => { const o = A.out(p, 0.8, 0.5); [392, 494, 587, 784].forEach((f, i) => A.bell(o, f, 0.1, i * 0.04, 0.8)); A.noise(o, { f: 2000, d: 0.4, v: 0.1 }); },
  bounce: (A, p) => { const o = A.out(p, 0.7); A.tone(o, { f: 180, f2: 520, type: 'sine', d: 0.25, v: 0.35 }); },
  socket: (A, p) => { const o = A.out(p, 0.8, 0.5); [262, 392, 523].forEach((f, i) => A.tone(o, { f, type: 'triangle', d: 0.8, v: 0.1, t0: i * 0.05 })); },
  item: (A) => { const o = A.out(null, 0.6, 0.3); A.bell(o, 784, 0.15, 0, 0.5); },
  ui: (A) => { const o = A.out(null, 0.25); A.tone(o, { f: 660, type: 'triangle', d: 0.05, v: 0.15 }); },
  uiBack: (A) => { const o = A.out(null, 0.25); A.tone(o, { f: 440, f2: 330, type: 'triangle', d: 0.08, v: 0.15 }); },
  uiOpen: (A) => { const o = A.out(null, 0.3, 0.2); A.tone(o, { f: 523, type: 'triangle', d: 0.08, v: 0.12 }); A.tone(o, { f: 784, type: 'triangle', d: 0.1, v: 0.12, t0: 0.05 }); },
  text: (A) => { const o = A.out(null, 0.12); A.tone(o, { f: R(600, 700), type: 'triangle', d: 0.025, v: 0.1 }); },
  buy: (A) => { const o = A.out(null, 0.5); A.bell(o, 1046, 0.15, 0, 0.3); A.bell(o, 1568, 0.12, 0.06, 0.4); },
  deny: (A) => { const o = A.out(null, 0.4); A.tone(o, { f: 200, type: 'square', d: 0.12, v: 0.08 }); A.tone(o, { f: 160, type: 'square', d: 0.15, v: 0.08, t0: 0.1 }); },
  bossRoar: (A, p) => { const o = A.out(p, 1, 0.5); A.tone(o, { f: 70, f2: 45, type: 'sawtooth', d: 1.2, v: 0.25 }); A.noise(o, { type: 'lowpass', f: 600, f2: 200, d: 1.2, v: 0.5 }); },
  glass: (A, p) => { const o = A.out(p, 0.9, 0.4); for (let i = 0; i < 6; i++) A.bell(o, R(1500, 3200), 0.08, i * 0.03, 0.3); A.noise(o, { type: 'highpass', f: 3000, d: 0.4, v: 0.4 }); },
  screech: (A, p) => { const o = A.out(p, 0.9, 0.5); A.tone(o, { f: 900, f2: 1600, type: 'sawtooth', d: 0.7, v: 0.08, curve: 'lin' }); A.noise(o, { f: 2500, d: 0.7, v: 0.2, q: 5 }); },
  wings: (A, p) => { const o = A.out(p, 0.8); A.noise(o, { type: 'lowpass', f: 400, d: 0.3, v: 0.5 }); },
  bell: (A, p) => { const o = A.out(p, 0.9, 0.6); A.bell(o, 392, 0.3, 0, 2.2); A.bell(o, 587, 0.15, 0.02, 1.8); },
  steam: (A, p) => { const o = A.out(p, 0.7); A.noise(o, { type: 'highpass', f: 2500, d: 0.8, v: 0.35 }); },
  teleport: (A, p) => { const o = A.out(p, 0.7, 0.5); A.tone(o, { f: 300, f2: 80, type: 'sine', d: 0.5, v: 0.3 }); A.noise(o, { f: 600, f2: 150, d: 0.5, v: 0.2 }); },
  wickHint: (A) => { const o = A.out(null, 0.3, 0.3); A.bell(o, 1175, 0.08, 0, 0.3); A.bell(o, 1568, 0.07, 0.06, 0.3); },
  save: (A) => { const o = A.out(null, 0.4, 0.4); [659, 880].forEach((f, i) => A.bell(o, f, 0.1, i * 0.1, 0.5)); },
  shard: (A) => { const o = A.out(null, 0.6, 0.5); [523, 659, 784, 1047, 1319].forEach((f, i) => A.bell(o, f, 0.12, i * 0.06, 0.9)); },
  cat: (A, p) => { const o = A.out(p, 0.5, 0.2); A.tone(o, { f: 700, f2: 1100, type: 'triangle', d: 0.15, v: 0.15, curve: 'lin' }); A.tone(o, { f: 1100, f2: 600, type: 'triangle', d: 0.25, v: 0.15, t0: 0.15, curve: 'lin' }); },
  eyeAlarm: (A, p) => { const o = A.out(p, 0.8, 0.4); for (let i = 0; i < 3; i++) A.tone(o, { f: 880, type: 'square', d: 0.1, v: 0.1, t0: i * 0.15 }); },
  timerTick: (A) => { const o = A.out(null, 0.25); A.tone(o, { f: 1200, type: 'square', d: 0.03, v: 0.06 }); },
};

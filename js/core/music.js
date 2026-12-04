// Music sequencer: compiles compact theme definitions (scale degrees, chords, layers) into looping
// note events and schedules them with look-ahead on the Web Audio clock. Instruments are synthesized:
// Karplus-Strong plucked strings, music box, soft pads, flute, bass, folk percussion.
import { THEMES, STINGERS, SCALES } from '../data/music.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function degToMidi(root, scale, d) {
  const s = SCALES[scale];
  const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7;
  return root + s[i] + o * 12;
}

// Compile a theme into events [{t (beats), inst, midi|midis, dur, vel}]
export function compileTheme(th) {
  const ev = [];
  const bpb = th.beats || 4, bars = th.chords.length, len = bars * bpb;
  const chordMidis = (bar, oct = 0) => { const d = th.chords[bar % bars]; return [d, d + 2, d + 4].map((x) => degToMidi(th.key + oct * 12, th.scale, x)); };
  for (const L of th.layers) {
    const vel = L.vel ?? 0.5;
    if (L.type === 'pad') {
      for (let b = 0; b < bars; b++) ev.push({ t: b * bpb, inst: L.inst || 'pad', midis: chordMidis(b, L.oct ?? -1), dur: bpb, vel });
    } else if (L.type === 'arp') {
      const pat = L.pattern, step = L.step || 0.5;
      for (let b = 0; b < bars; b++) {
        const cm = chordMidis(b, L.oct ?? 0);
        for (let i = 0; i < bpb / step; i++) {
          const p = pat[i % pat.length]; if (p === '.' || p === undefined) continue;
          const k = parseInt(p, 10); const m = cm[k % 3] + 12 * Math.floor(k / 3);
          ev.push({ t: b * bpb + i * step, inst: L.inst || 'pluck', midi: m, dur: step * 2, vel: vel * (i % 2 ? 0.8 : 1) });
        }
      }
    } else if (L.type === 'bass') {
      const r = L.rhythm || 'x...x...', step = L.step || 0.5;
      for (let b = 0; b < bars; b++) {
        const root = degToMidi(th.key - 24 + (L.oct ?? 0) * 12, th.scale, th.chords[b]);
        for (let i = 0; i < bpb / step; i++) { const c = r[i % r.length]; if (c === 'x') ev.push({ t: b * bpb + i * step, inst: L.inst || 'bass', midi: root, dur: step * 1.8, vel }); else if (c === 'o') ev.push({ t: b * bpb + i * step, inst: L.inst || 'bass', midi: root + 7, dur: step * 1.8, vel: vel * 0.8 }); }
      }
    } else if (L.type === 'melody') {
      let t = 0;
      const toks = L.notes.trim().split(/\s+/);
      const reps = L.repeat || 1;
      for (let rp = 0; rp < reps; rp++) for (const tok of toks) {
        if (tok === '|') continue;
        const [n, l] = tok.split(':'); const d = parseFloat(l || '1');
        if (n !== '.' && t < len) ev.push({ t, inst: L.inst || 'musicbox', midi: degToMidi(th.key + (L.oct ?? 0) * 12, th.scale, parseInt(n, 10)), dur: d, vel });
        t += d;
      }
    } else if (L.type === 'drums') {
      const step = L.step || 0.25;
      for (const [voice, pat] of Object.entries(L.pattern)) {
        const n = Math.round(len / step);
        for (let i = 0; i < n; i++) { const c = pat[i % pat.length]; if (c === 'x' || c === 'X') ev.push({ t: i * step, inst: voice, vel: (c === 'X' ? 1 : 0.6) * vel }); }
      }
    }
  }
  ev.sort((a, b) => a.t - b.t);
  return { events: ev, len, bpm: th.bpm };
}

export class MusicPlayer {
  constructor(audio) {
    this.A = audio; this.ctx = audio.ctx;
    this.cache = {};
    this.cur = null;   // {id, comp, gain, start, idx, loop}
    this.duck = 1;
  }
  play(id, fade = 1.5) {
    if (!this.ctx) return;
    if (this.cur && this.cur.id === id) return;
    const t = this.ctx.currentTime;
    if (this.cur) { const g = this.cur.gain; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + fade); const old = g; setTimeout(() => old.disconnect(), (fade + 4) * 1000); }
    if (!id || !THEMES[id]) { this.cur = null; return; }
    if (!this.cache[id]) this.cache[id] = compileTheme(THEMES[id]);
    const gain = this.ctx.createGain(); gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(THEMES[id].vol ?? 1, t + fade);
    gain.connect(this.A.musicBus);
    const rev = this.ctx.createGain(); rev.gain.value = THEMES[id].reverb ?? 0.35; gain.connect(rev); rev.connect(this.A.revSend);
    this.cur = { id, comp: this.cache[id], gain, start: t + 0.1, idx: 0, loop: 0 };
  }
  stop(fade = 1.5) { this.play(null, fade); }

  tick() {
    const c = this.cur; if (!c || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, ahead = now + 0.3;
    const spb = 60 / c.comp.bpm;
    if (c.start < now - 1) { // we fell behind (tab hidden etc.): resync
      const loopDur = c.comp.len * spb;
      const el = now - c.start; c.loop = Math.floor(el / loopDur); c.idx = 0;
      const pos = (el % loopDur) / spb;
      while (c.idx < c.comp.events.length && c.comp.events[c.idx].t < pos) c.idx++;
    }
    for (let guard = 0; guard < 256; guard++) {
      if (c.idx >= c.comp.events.length) { c.idx = 0; c.loop++; }
      const e = c.comp.events[c.idx];
      const at = c.start + (c.loop * c.comp.len + e.t) * spb;
      if (at > ahead) break;
      if (at >= now - 0.05) this.voice(e, Math.max(at, now), spb, c.gain);
      c.idx++;
    }
  }

  stinger(id) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const s = STINGERS[id]; if (!s) return;
    const t0 = this.ctx.currentTime + 0.02;
    // duck the theme
    if (this.cur) { const g = this.cur.gain.gain; const v = THEMES[this.cur.id].vol ?? 1; g.cancelScheduledValues(t0); g.setValueAtTime(g.value, t0); g.linearRampToValueAtTime(v * 0.25, t0 + 0.1); g.linearRampToValueAtTime(v, t0 + s.dur + 0.6); }
    const out = this.ctx.createGain(); out.gain.value = 0.9; out.connect(this.A.musicBus); const rv = this.ctx.createGain(); rv.gain.value = 0.5; out.connect(rv); rv.connect(this.A.revSend);
    for (const [t, m, inst, d] of s.notes) this.voice({ inst: inst || 'musicbox', midi: s.root + m, dur: d || 0.5, vel: 0.7 }, t0 + t, 0.5, out);
    setTimeout(() => out.disconnect(), (s.dur + 3) * 1000);
  }

  voice(e, t, spb, dest) {
    const c = this.ctx, A = this.A;
    const env = (g, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
    switch (e.inst) {
      case 'pluck': case 'harp': {
        const s = c.createBufferSource(); s.buffer = A.pluckBuffer(mtof(e.midi), 1.4, e.inst === 'harp' ? 0.7 : 0.45);
        const g = c.createGain(); g.gain.value = e.vel * 0.55; s.connect(g); g.connect(dest); s.start(t); s.stop(t + 1.5); break;
      }
      case 'musicbox': case 'bell': {
        const f = mtof(e.midi), d = e.inst === 'bell' ? 2.2 : 1.3;
        for (const [m, k] of [[1, 1], [3.0, 0.22], [5.4, 0.08]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f * m; env(g, 0.004, e.vel * 0.3 * k, d / m); o.connect(g); g.connect(dest); o.start(t); o.stop(t + d + 0.1); }
        break;
      }
      case 'pad': {
        const dur = e.dur * spb;
        const g = c.createGain(), fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1100; fl.Q.value = 0.5;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(e.vel * 0.07, t + Math.min(0.8, dur * 0.3)); g.gain.setValueAtTime(e.vel * 0.07, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
        fl.connect(g); g.connect(dest);
        for (const m of e.midis) for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + dur + 0.7); }
        break;
      }
      case 'flute': case 'lead': {
        const dur = Math.max(0.15, e.dur * spb * 0.95), f = mtof(e.midi);
        const o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = e.inst === 'lead' ? 'triangle' : 'sine'; o.frequency.value = f; lfo.frequency.value = 5.2; lg.gain.value = f * 0.006; lfo.connect(lg); lg.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(e.vel * 0.22, t + 0.06); g.gain.setValueAtTime(e.vel * 0.2, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.08);
        o.connect(g); g.connect(dest); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
        // breath
        const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); n.buffer = A.noiseBuf; nf.type = 'bandpass'; nf.frequency.value = f * 2; nf.Q.value = 2; env(ng, 0.02, e.vel * 0.03, 0.15); n.connect(nf); nf.connect(ng); ng.connect(dest); n.start(t, Math.random()); n.stop(t + 0.3);
        break;
      }
      case 'bass': {
        const dur = e.dur * spb, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
        o.type = 'triangle'; o.frequency.value = mtof(e.midi); fl.type = 'lowpass'; fl.frequency.value = 600;
        env(g, 0.01, e.vel * 0.45, dur); o.connect(fl); fl.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.1);
        break;
      }
      case 'k': { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22); env(g, 0.003, e.vel * 0.8, 0.25); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.3); break; }
      case 'd': { // frame drum
        const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.18); env(g, 0.003, e.vel * 0.35, 0.2); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.25);
        const n = c.createBufferSource(), f = c.createBiquadFilter(), ng = c.createGain(); n.buffer = A.noiseBuf; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8; env(ng, 0.002, e.vel * 0.25, 0.08); n.connect(f); f.connect(ng); ng.connect(dest); n.start(t, Math.random()); n.stop(t + 0.12);
        break;
      }
      case 's': { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = A.noiseBuf; f.type = 'highpass'; f.frequency.value = 6000; env(g, 0.002, e.vel * 0.12, 0.05); n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random()); n.stop(t + 0.08); break; }
      case 't': { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 820; env(g, 0.001, e.vel * 0.18, 0.04); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.06); break; }
      case 'c': { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = A.noiseBuf; f.type = 'highpass'; f.frequency.value = 4000; env(g, 0.002, e.vel * 0.15, 0.5); n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random()); n.stop(t + 0.6); break; }
    }
  }
}

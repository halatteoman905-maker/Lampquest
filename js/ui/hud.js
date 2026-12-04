// Heads-up display: Wick portrait (tap for a hint), embers, oil, brass bits, tonics, objective,
// dungeon keys, boss bar, lock-on marker, crosshair, subtitles, toasts, name cards, timers.
import * as THREE from 'three';
import { emberSVG, ICONS } from './icons.js';

const _v = new THREE.Vector3();

export class HUD {
  constructor(game, root) {
    this.game = game;
    const el = this.el = document.createElement('div');
    el.id = 'hud';
    el.innerHTML = `
      <div class="tl">
        <div class="wick-portrait" id="wickP"><canvas width="96" height="96"></canvas><span class="q">?</span></div>
        <div>
          <div class="embers" id="embers"></div>
          <div class="oilrow"><div class="oilbar"><div class="oilfill" id="oilFill"></div></div></div>
          <div class="hud-small"><span><span class="ico">◉</span> <b id="bits">0</b></span><span id="starHud"></span></div>
          <div class="tonics" id="tonics"></div>
        </div>
      </div>
      <div class="objective" id="objective"></div>
      <div class="keys hidden" id="keys"></div>
      <div class="timer hidden" id="timer"></div>
      <div class="radar hidden" id="radar"></div>
      <div class="bossbar hidden" id="bossbar"><div class="name" id="bossName"></div><div class="bar"><div class="fill" id="bossFill"></div></div></div>
      <div class="crosshair hidden" id="cross"></div>
      <div class="lockmark hidden" id="lockmark"></div>
      <div class="subtitle hidden" id="subtitle"></div>
      <div class="prompt hidden" id="prompt"></div>
      <div class="tip hidden" id="tip"></div>
      <div class="saveicon hidden" id="saveicon">${ICONS.lantern}<span>Saved</span></div>
      <div id="toasts"></div>`;
    root.appendChild(el);
    const $ = (id) => el.querySelector('#' + id);
    this.$ = { embers: $('embers'), oil: $('oilFill'), bits: $('bits'), tonics: $('tonics'), obj: $('objective'), keys: $('keys'), timer: $('timer'), radar: $('radar'), boss: $('bossbar'), bossName: $('bossName'), bossFill: $('bossFill'), cross: $('cross'), lock: $('lockmark'), sub: $('subtitle'), toasts: $('toasts'), wick: $('wickP'), star: $('starHud'), prompt: $('prompt'), save: $('saveicon'), tip: $('tip') };
    this.wickCtx = this.$.wick.querySelector('canvas').getContext('2d');
    this.$.wick.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); game.audio && game.audio.unlock(); game.askWick && game.askWick(); });
    this.$.tonics.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); game.combat && game.canControl() && game.combat.drinkTonic(); });
    this.cache = {};
    this.subT = 0; this.wickT = 0;
    this.visible = true;
  }

  setVisible(v) { this.visible = v; this.el.classList.toggle('hidden', !v); }

  set(key, val, fn) { if (this.cache[key] === val) return false; this.cache[key] = val; fn(val); return true; }

  update(dt) {
    if (!this.visible) return;
    const g = this.game, st = g.state;
    // embers in quarters
    const maxE = st.maxEmbers, hp = st.hp;
    this.set('hp', hp + '/' + maxE, () => {
      let h = '';
      for (let i = 0; i < maxE; i++) { const f = Math.max(0, Math.min(1, (hp - i * 4) / 4)); h += `<div class="ember">${emberSVG(f)}</div>`; }
      this.$.embers.innerHTML = h;
    });
    const oilPct = Math.round(st.oil / st.oilMax * 100);
    this.set('oil', oilPct + ':' + st.oilMax, () => { this.$.oil.style.width = oilPct + '%'; this.$.oil.classList.toggle('low', oilPct < 20); this.$.oil.parentElement.style.width = (110 + st.oilMax * 0.4) + 'px'; });
    this.set('oilvis', !!st.items.lantern, (v) => this.$.oil.parentElement.parentElement.classList.toggle('hidden', !v));
    this.set('bits', st.bits, (v) => { this.$.bits.textContent = v; });
    this.set('tonics', st.tonics.map((t) => (t ? 1 : 0)).join(''), () => { this.$.tonics.innerHTML = st.tonics.map((t) => `<div class="tonic ${t ? 'full' : ''}">${ICONS.tonic}</div>`).join(''); });
    this.set('stars', st.starmotes.length, (v) => { this.$.star.innerHTML = v ? `<span class="ico">✦</span> ${v}/12` : ''; });
    // objective
    const obj = g.quests ? g.quests.objective() : '';
    this.set('obj', obj, (v) => { this.$.obj.textContent = v; this.$.obj.classList.toggle('hidden', !v); this.$.obj.classList.remove('flash'); void this.$.obj.offsetWidth; if (v) this.$.obj.classList.add('flash'); });
    // keys in dungeons
    const dz = g.area && g.area.dungeon;
    const keyStr = dz ? `${dz}|${st.keys[dz] || 0}|${st.seals[dz] ? 1 : 0}|${st.charts[dz] ? 1 : 0}` : '';
    this.set('keys', keyStr, () => {
      this.$.keys.classList.toggle('hidden', !dz);
      if (dz) this.$.keys.innerHTML = `<div class="krow">${ICONS.key}<b>${st.keys[dz] || 0}</b></div>${st.seals[dz] && !st.flags[dz + '_sealUsed'] ? `<div class="krow">${ICONS.seal}Seal</div>` : ''}${st.charts[dz] ? `<div class="krow">${ICONS.chart}Chart</div>` : ''}`;
    });
    // boss
    const boss = g.boss;
    this.set('boss', boss ? boss.name : '', (v) => { this.$.boss.classList.toggle('hidden', !v); this.$.bossName.textContent = v; });
    if (boss) this.set('bossHp', Math.round(boss.hpRatio() * 100), (v) => { this.$.bossFill.style.width = v + '%'; });
    // crosshair while aiming
    this.set('cross', !!(g.lens && g.lens.active && g.lens.kind === 'focus'), (v) => this.$.cross.classList.toggle('hidden', !v));
    // lock marker
    const L = g.player.locked;
    if (L && !L.dead) {
      _v.set(L.pos.x, L.pos.y + (L.height || 1) * 0.6, L.pos.z).project(g.camera);
      if (_v.z < 1) { this.$.lock.classList.remove('hidden'); this.$.lock.style.left = ((_v.x * 0.5 + 0.5) * window.innerWidth) + 'px'; this.$.lock.style.top = ((-_v.y * 0.5 + 0.5) * window.innerHeight) + 'px'; }
      else this.$.lock.classList.add('hidden');
    } else this.$.lock.classList.add('hidden');
    // subtitle timeout
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) this.$.sub.classList.add('hidden'); }
    // timer
    const tm = g.timer;
    this.set('timer', tm ? Math.ceil(tm.left) : -1, (v) => { this.$.timer.classList.toggle('hidden', v < 0); if (v >= 0) this.$.timer.textContent = (tm.label ? tm.label + ' ' : '') + v; });
    // radar
    const rad = g.radarText ? g.radarText() : '';
    this.set('radar', rad, (v) => { this.$.radar.classList.toggle('hidden', !v); this.$.radar.textContent = v; });
    // Wick portrait
    this.wickT += dt;
    if (this.wickT > 0.08) { this.wickT = 0; this.drawWick(); }
    this.set('nudge', !!g.wickNudge, (v) => this.$.wick.classList.toggle('nudge', v));
  }

  drawWick() {
    const c = this.wickCtx, w = 96, h = 96, t = this.game.time, p = this.game.player;
    const mood = p.wickMood ?? 0.6;
    c.clearRect(0, 0, w, h);
    const flick = 1 + Math.sin(t * 23) * 0.04 * (1.6 - mood);
    const cx = 48 + (1 - mood) * Math.sin(t * 40) * 1.5, cy = 60;
    const g = c.createRadialGradient(cx, cy, 2, cx, cy, 44 * flick);
    g.addColorStop(0, `rgba(255,${200 + mood * 40},120,${0.5 + mood * 0.4})`); g.addColorStop(1, 'rgba(255,120,30,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // flame teardrop
    c.beginPath();
    const s = (0.85 + mood * 0.25) * flick;
    c.moveTo(cx, cy - 34 * s);
    c.bezierCurveTo(cx + 22 * s, cy - 8 * s, cx + 20 * s, cy + 20 * s, cx, cy + 22 * s);
    c.bezierCurveTo(cx - 20 * s, cy + 20 * s, cx - 22 * s, cy - 8 * s, cx, cy - 34 * s);
    const fg = c.createLinearGradient(0, cy - 34, 0, cy + 22); fg.addColorStop(0, '#fff6c0'); fg.addColorStop(0.5, '#ffc050'); fg.addColorStop(1, '#ff8020');
    c.fillStyle = fg; c.fill();
    // soot hood
    c.beginPath(); c.ellipse(cx, cy - 2 * s, 18 * s, 15 * s, 0, Math.PI * 1.05, Math.PI * 1.95); c.lineTo(cx + 2, cy - 30 * s); c.closePath();
    c.fillStyle = '#2a2228'; c.fill();
    // eyes
    const blink = Math.sin(t * 0.9) > 0.985 ? 0.2 : 1;
    c.fillStyle = '#2a1408';
    const ey = cy + 6 * s, sc = mood < 0.3 ? 1.4 : 1;
    c.beginPath(); c.ellipse(cx - 7 * s, ey, 3 * sc, 4.5 * blink * sc, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(cx + 7 * s, ey, 3 * sc, 4.5 * blink * sc, 0, 0, Math.PI * 2); c.fill();
    if (mood > 0.55) { c.strokeStyle = '#2a1408'; c.lineWidth = 2; c.beginPath(); c.arc(cx, ey + 6, 4, 0.2, Math.PI - 0.2); c.stroke(); }
    else if (mood < 0.3) { c.strokeStyle = '#2a1408'; c.lineWidth = 2; c.beginPath(); c.arc(cx, ey + 10, 3, Math.PI + 0.3, -0.3); c.stroke(); }
  }

  subtitle(who, text, dur = 3.5) {
    if (this.game.settings.subtitles === false && who !== 'Wick') return;
    this.$.sub.innerHTML = (who ? `<span class="who">${who}</span>` : '') + text;
    this.$.sub.classList.remove('hidden');
    this.subT = dur;
  }

  setPrompt(label) {
    const inp = this.game.input, dev = inp.device;
    if (!label || dev === 'touch') { this.$.prompt.classList.add('hidden'); this.promptLabel = null; return; }
    const key = dev === 'gamepad' ? (inp.padType === 'ps' ? '\u25b3' : 'Y') : 'E';
    this.$.prompt.innerHTML = `<span class="key">${key}</span>${label}`;
    this.$.prompt.classList.remove('hidden');
  }

  tip(text, dur = 7) {
    const el = this.$.tip; el.textContent = text; el.classList.remove('hidden');
    clearTimeout(this._tipT); this._tipT = setTimeout(() => el.classList.add('hidden'), dur * 1000);
  }

  saveIcon() {
    const el = this.$.save; el.classList.remove('hidden'); clearTimeout(this._saveT);
    this._saveT = setTimeout(() => el.classList.add('hidden'), 1800);
  }

  toast(text, dur = 2.6) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
    this.$.toasts.innerHTML = ''; this.$.toasts.appendChild(t);
    setTimeout(() => t.remove(), dur * 1000);
  }

  nameCard(title, sub, cls = '') {
    const d = document.createElement('div'); d.className = 'namecard ' + cls;
    d.innerHTML = `<div class="t1">${title}</div>${sub ? `<div class="t2">${sub}</div>` : ''}`;
    this.el.appendChild(d);
    setTimeout(() => d.remove(), 3300);
  }
}

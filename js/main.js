// Boot: iPad/Safari hardening, loading screen, game construction, test hooks.
import { Game } from './game.js';
import { TouchControls } from './ui/touch.js';

const bootFill = document.getElementById('bootFill');
const bootMsg = document.getElementById('bootMsg');
function progress(p, msg) { if (bootFill) bootFill.style.width = Math.round(p * 100) + '%'; if (msg && bootMsg) bootMsg.textContent = msg; }

// ---- Safari hardening: no pinch / double-tap zoom, no rubber-banding, no callouts ----
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!e.target.closest || !e.target.closest('.tab-body, .shop-list, .debug-panel, textarea')) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => { const now = Date.now(); if (now - lastTouchEnd < 320 && !(e.target.closest && e.target.closest('textarea, input'))) e.preventDefault(); lastTouchEnd = now; }, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => { if (!(e.target.closest && e.target.closest('textarea, input'))) e.preventDefault(); });
document.addEventListener('contextmenu', (e) => { if (!(e.target.closest && e.target.closest('textarea'))) e.preventDefault(); });

export const params = new URLSearchParams(location.search);
export const DEBUG = params.get('debug') === '1';

async function boot() {
  const canvas = document.getElementById('gl');
  const test = document.createElement('canvas').getContext('webgl2');
  if (!test) { progress(0, 'Sorry — this device does not support WebGL2.'); return; }
  progress(0.1, 'Polishing the brass…');
  const game = new Game(canvas);
  window.__game = game;
  await game.init({ preset: params.get('preset') || 'medium', camSens: 1 });
  progress(0.4, 'Gathering lamp oil…');
  const ui = document.getElementById('ui');
  game.touch = new TouchControls(game, ui);
  game.initUI(ui);
  await game.loadArea(params.get('area') || 'testbed');
  progress(1, 'Ready');
  document.getElementById('boot').style.opacity = '0';
  setTimeout(() => document.getElementById('boot').classList.add('hidden'), 650);
  game.start();
  if (DEBUG) {
    const o = document.createElement('div'); o.className = 'debug-overlay'; document.body.appendChild(o);
    setInterval(() => { const s = game.renderer.stats(); const p = game.player.pos; o.textContent = `fps ${game.loop.fps.toFixed(0)}  ${game.loop.frameMs.toFixed(1)}ms\ncalls ${s.calls} tris ${s.triangles}\nscale ${s.scale.toFixed(2)} progs ${s.programs}\npos ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)} ${game.player.state}`; }, 250);
  }
}
boot().catch((e) => { console.error(e); progress(0, 'Something went wrong: ' + e.message); });

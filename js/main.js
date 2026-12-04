// Boot: iPad/Safari hardening, loading screen, settings, game construction, title, test hooks.
import { Game } from './game.js';
import { TouchControls } from './ui/touch.js';
import { loadSettings } from './core/settings.js';

const bootFill = document.getElementById('bootFill');
const bootMsg = document.getElementById('bootMsg');
function progress(p, msg) { if (bootFill) bootFill.style.width = Math.round(p * 100) + '%'; if (msg && bootMsg) bootMsg.textContent = msg; }

// ---- Safari hardening: no pinch / double-tap zoom, no rubber-banding, no callouts ----
const scrollOK = (t) => t.closest && t.closest('.tab-body, .shop-list, .debug-panel, textarea, .modal .panel');
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!scrollOK(e.target)) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => { const now = Date.now(); if (now - lastTouchEnd < 320 && !(e.target.closest && e.target.closest('textarea, input, button'))) e.preventDefault(); lastTouchEnd = now; }, { passive: false });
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
  const settings = loadSettings();
  if (params.get('preset')) settings.preset = params.get('preset');
  const game = new Game(canvas);
  window.__game = game;
  game.debug = DEBUG;
  await game.init(settings);
  progress(0.4, 'Gathering lamp oil…');
  const ui = document.getElementById('ui');
  game.touch = new TouchControls(game, ui);
  game.initUI(ui);
  progress(0.6, 'Waking Wick…');
  // A save restored after the GPU context was lost resumes straight into play.
  let resume = null;
  try { resume = sessionStorage.getItem('ll_resume'); sessionStorage.removeItem('ll_resume'); } catch (e) { /* ignore */ }
  if (params.get('area')) {
    // developer shortcut: straight into an area without a save slot
    game.titleMode = false;
    await game.loadArea(params.get('area'), params.get('spawn') || 'start');
  } else if (resume !== null && !isNaN(+resume)) {
    await game.showTitle();
    await game.continueGame(+resume);
  } else {
    await game.showTitle();
  }
  progress(1, 'Ready');
  const bootEl = document.getElementById('boot');
  bootEl.style.opacity = '0';
  setTimeout(() => bootEl.classList.add('hidden'), 650);
  game.start();
  if (DEBUG) import('./debug.js').then((m) => m.initDebug(game)).catch((e) => console.error(e));
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !params.has('nosw')) import('./ui/pwa.js').then((m) => m.registerSW(game)).catch(() => {});
}
boot().catch((e) => { console.error(e); progress(0, 'Something went wrong: ' + e.message); });

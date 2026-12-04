// Player settings: persisted in localStorage, applied live to every system.
export const DEFAULTS = {
  master: 0.8, music: 0.6, sfx: 0.8,
  btnScale: 1, btnOpacity: 0.6, leftHanded: false, haptics: true,
  camSens: 1, invertX: false, invertY: false, aimAssist: 1, gyro: false, autoRecenter: true,
  preset: null, // chosen on first run from device capability
  textScale: 1, textSpeed: 'normal', subtitles: true, reducedMotion: false, colorblind: false, hudScale: 1,
  difficulty: 'normal',
};

export function defaultPreset() {
  // iPads and phones start on Medium; desktop with a big GPU can take High.
  const ua = navigator.userAgent || '';
  const touch = navigator.maxTouchPoints > 1;
  if (/iPhone|Android/.test(ua)) return 'low';
  if (touch || /iPad|Macintosh/.test(ua)) return 'medium';
  return 'high';
}

export function loadSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('ll_settings') || '{}') || {}; } catch (e) { s = {}; }
  const out = { ...DEFAULTS, ...s };
  if (!out.preset) out.preset = defaultPreset();
  return out;
}

export function saveSettings(s) { try { localStorage.setItem('ll_settings', JSON.stringify(s)); } catch (e) { /* storage full or private mode */ } }

// Push settings into the running systems.
export function applySettings(game, s) {
  game.settings = s;
  const root = document.documentElement.style;
  root.setProperty('--u', Math.round(72 * s.btnScale) + 'px');
  root.setProperty('--btn-opacity', s.btnOpacity);
  root.setProperty('--text-scale', s.textScale);
  root.setProperty('--hud-scale', s.hudScale);
  document.body.classList.toggle('colorblind', !!s.colorblind);
  document.body.classList.toggle('reduced-motion', !!s.reducedMotion);
  if (game.input) Object.assign(game.input.settings, { camSens: s.camSens, invertX: s.invertX, invertY: s.invertY });
  if (game.camRig) { game.camRig.reducedMotion = s.reducedMotion; game.camRig.autoRecenter = s.autoRecenter; }
  if (game.audio) game.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
  if (game.touch) { game.touch.setMirror(s.leftHanded); game.touch.layout(); }
  if (game.gyro) game.gyro.setEnabled(s.gyro);
  saveSettings(s);
}

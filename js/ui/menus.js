// Menu framework (screen stack + spatial focus navigation for gamepad/keyboard, direct touch),
// plus the title screen, save slots, settings, pause menu, modals and system overlays.
import { ICONS } from './icons.js';
import { ITEMS, COATS, STARMOTES, SHARDS, AREA_NAMES, FLASK_LEVELS, areaName } from '../data/items.js';
import { DEFAULTS, applySettings } from '../core/settings.js';
import { encodeSave, decodeSave, SLOT_COUNT } from '../core/save.js';
import { formatTime } from '../core/math.js';
import { drawMap } from './map.js';

// parsed in the live document (not a <template>), so canvases inside get fonts at once
const h = (html) => { const t = document.createElement('div'); t.innerHTML = html.trim(); return t.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Menus {
  constructor(game, root) {
    this.game = game; this.root = root;
    this.stack = [];
    this.focused = null;
    game.input.menuHandler = (e) => this.onMenu(e);
    game.input.onDevice((d) => { document.body.classList.toggle('dev-touch', d === 'touch'); if (d !== 'touch' && this.top() && !this.focused) this.focusFirst(); });
    document.body.classList.toggle('dev-touch', game.input.device === 'touch');
  }

  top() { return this.stack[this.stack.length - 1] || null; }
  get open_() { return this.stack.length > 0; }

  open(screen) {
    const prevTop = this.top();
    if (prevTop) prevTop.lastFocus = this.focused;
    this.stack.push(screen);
    this.root.appendChild(screen.el);
    this.sync();
    this.focused = null;
    if (screen.onOpen) screen.onOpen();
    this.focusFirst(screen.focus);
    return screen;
  }
  close(screen = this.top(), silent = false) {
    const i = this.stack.indexOf(screen); if (i < 0) return;
    this.stack.splice(i, 1);
    screen.el.remove();
    if (screen.onClose) screen.onClose();
    this.sync();
    const t = this.top();
    if (t) { this.focused = null; if (t.lastFocus && t.el.contains(t.lastFocus)) this.setFocus(t.lastFocus); else this.focusFirst(); }
    if (!silent && this.game.audio) this.game.audio.sfx('uiBack');
  }
  closeAll() { while (this.stack.length) this.close(this.top(), true); }
  sync() {
    const g = this.game, any = this.stack.length > 0;
    g.uiBlocking = any || !!g.dialogue?.active;
    g.input.setMode(any || g.dialogue?.active ? 'menu' : 'game');
    if (g.touch) g.touch.setHidden(any || !!g.titleMode || !!g.cutscene || !!g.dialogue?.active);
  }

  focusables(scope) {
    const t = scope || (this.top() && this.top().el); if (!t) return [];
    return [...t.querySelectorAll('.f')].filter((el) => !el.disabled && el.offsetParent !== null && !el.closest('.hidden'));
  }
  focusFirst(sel) {
    const t = this.top(); if (!t) return;
    let el = sel ? t.el.querySelector(sel) : null;
    if (!el || el.offsetParent === null) el = this.focusables()[0];
    if (el) this.setFocus(el, false);
  }
  setFocus(el, sound = true) {
    if (this.focused === el) return;
    if (this.focused) this.focused.classList.remove('focus');
    this.focused = el;
    if (el) { el.classList.add('focus'); el.scrollIntoView && el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (sound && this.game.audio) this.game.audio.sfx('ui'); }
  }
  move(dir) {
    const items = this.focusables(); if (!items.length) return;
    const cur = this.focused && items.includes(this.focused) ? this.focused : null;
    if (!cur) { this.setFocus(items[0]); return; }
    const r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    let best = null, bs = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const dx = x - cx, dy = y - cy;
      let main, cross;
      if (dir === 'up') { main = -dy; cross = Math.abs(dx); } else if (dir === 'down') { main = dy; cross = Math.abs(dx); } else if (dir === 'left') { main = -dx; cross = Math.abs(dy); } else { main = dx; cross = Math.abs(dy); }
      if (main <= 4) continue;
      const s = main + cross * 2.2;
      if (s < bs) { bs = s; best = el; }
    }
    if (!best && (dir === 'up' || dir === 'down')) best = dir === 'down' ? items[0] : items[items.length - 1];
    if (best) this.setFocus(best);
  }
  onMenu(evt) {
    const g = this.game;
    if (g.dialogue && g.dialogue.active && !this.stack.length) { g.dialogue.onMenu(evt); return; }
    const t = this.top(); if (!t) return;
    if (t.onMenu && t.onMenu(evt) === true) return;
    const f = this.focused && t.el.contains(this.focused) ? this.focused : null;
    switch (evt) {
      case 'up': case 'down': this.move(evt); break;
      case 'left': case 'right':
        if (f && f._adjust) { f._adjust(evt === 'left' ? -1 : 1); if (g.audio) g.audio.sfx('ui'); } else this.move(evt);
        break;
      case 'confirm':
        if (!f) { this.focusFirst(); break; }
        if (f._adjust) f._adjust(1, true); else f.click();
        break;
      case 'back': if (t.onBack) t.onBack(); else if (t.closable !== false) this.close(t); break;
      case 'tabL': if (t.onTab) t.onTab(-1); break;
      case 'tabR': if (t.onTab) t.onTab(1); break;
    }
  }

  // ---- generic dialogs ----
  modal({ title = '', text = '', html = '', buttons = [{ label: 'OK', value: true, cls: 'primary' }], textarea = null, closable = true }) {
    return new Promise((resolve) => {
      const el = h(`<div class="screen modal"><div class="panel">${title ? `<h2>${esc(title)}</h2>` : ''}${text ? `<p>${esc(text)}</p>` : ''}${html}${textarea ? `<textarea class="textin" ${textarea.readonly ? 'readonly' : ''} spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>` : ''}<div class="row" style="justify-content:flex-end;margin-top:14px"></div></div></div>`);
      const ta = el.querySelector('textarea');
      if (ta) { ta.value = textarea.value || ''; if (textarea.placeholder) ta.placeholder = textarea.placeholder; }
      const row = el.querySelector('.row');
      let done = false;
      const scr = { el, closable, onBack: () => { if (closable) finish(null); } };
      const finish = (v) => { if (done) return; done = true; this.close(scr, true); resolve(ta && v !== null && v !== false ? { value: v, text: ta.value } : v); };
      for (const b of buttons) {
        const bt = h(`<button class="btn f ${b.cls || ''}">${esc(b.label)}</button>`);
        bt.addEventListener('click', () => { if (this.game.audio) this.game.audio.sfx(b.cls === 'primary' ? 'uiOpen' : 'ui'); if (b.action) { b.action(ta); return; } finish(b.value); });
        row.appendChild(bt);
      }
      this.open(scr);
      if (ta && textarea.readonly) { ta.focus({ preventScroll: true }); ta.select(); }
    });
  }
  async confirm(text, yes = 'Yes', no = 'No', danger = false) {
    const r = await this.modal({ text, buttons: [{ label: no, value: false }, { label: yes, value: true, cls: danger ? 'danger' : 'primary' }] });
    return r === true;
  }

  // ---- screens ----
  openTitle() { return this.open(new TitleScreen(this)); }
  openSlots(mode) { return this.open(new SlotScreen(this, mode)); }
  openSettings(inPause) { return this.open(new SettingsScreen(this, inPause)); }
  openPause(tab) { return this.open(new PauseScreen(this, tab)); }
}

// ------------------------------------------------------------------ Title
class TitleScreen {
  constructor(menus) {
    this.menus = menus; const g = this.game = menus.game;
    this.closable = false;
    this.el = h(`<div class="screen menu-screen clear title-screen">
      <div class="title-logo"><div class="t">The Last Lamplighter</div><div class="s">a tale of Kettlebrook and the Hush</div></div>
      <div class="title-tap" id="tapStart">Tap to begin</div>
      <div class="title-buttons hidden" id="tbtns">
        <button class="btn primary f" id="tContinue">Continue</button>
        <button class="btn primary f" id="tPlay">Play</button>
        <button class="btn f" id="tSettings">Settings</button>
        <button class="btn f" id="tCredits">Credits</button>
      </div>
      <div class="title-foot">v${g.version || '1.0'} · all art and music generated in code</div>
    </div>`);
    const $ = (id) => this.el.querySelector('#' + id);
    this.started = false;
    const begin = () => {
      if (this.started) return; this.started = true;
      g.audio.unlock();
      g.audio.music && g.audio.music.play('title', 2.5);
      $('tapStart').classList.add('hidden');
      $('tbtns').classList.remove('hidden');
      this.refresh();
    };
    this.begin = begin;
    this.el.addEventListener('pointerdown', (e) => { if (!this.started) { e.preventDefault(); begin(); } });
    $('tContinue').addEventListener('click', () => { g.audio.sfx('uiOpen'); if (this.latest != null) g.continueGame(this.latest); });
    $('tPlay').addEventListener('click', () => { g.audio.sfx('uiOpen'); menus.openSlots('play'); });
    $('tSettings').addEventListener('click', () => { g.audio.sfx('uiOpen'); menus.openSettings(false); });
    $('tCredits').addEventListener('click', () => { g.audio.sfx('uiOpen'); g.showCredits(false); });
  }
  onMenu(evt) { if (!this.started) { this.begin(); return true; } return false; }
  async refresh() {
    const list = await this.game.saves.list();
    let latest = null, t = 0;
    list.forEach((r, i) => { if (r && r.savedAt > t) { t = r.savedAt; latest = i; } });
    this.latest = latest;
    this.el.querySelector('#tContinue').classList.toggle('hidden', latest == null);
    this.menus.focused = null; this.menus.focusFirst();
  }
  onOpen() { if (this.started) this.refresh(); }
}

// ------------------------------------------------------------------ Save slots
function slotInfo(meta) {
  if (!meta) return '<i>Empty</i>';
  return `${esc(meta.areaName || '')}<br>${formatTime(meta.playtime || 0)} played<br>${meta.embers || 3} embers · ${meta.starmotes || 0}/12 starmotes<br>${meta.complete || 0}% complete${meta.cleared ? '<br><b>✦ Dawn restored</b>' : ''}`;
}

class SlotScreen {
  constructor(menus, mode) {
    this.menus = menus; const g = this.game = menus.game;
    this.el = h(`<div class="screen menu-screen"><div class="panel slots"><h2>Choose a lantern</h2><div class="slot-list"></div>
      <div class="row" style="margin-top:14px"><button class="btn f" id="sImport">Import save code</button><div class="spacer"></div><button class="btn f" id="sBack">Back</button></div></div></div>`);
    this.el.querySelector('#sBack').addEventListener('click', () => menus.close(this));
    this.el.querySelector('#sImport').addEventListener('click', () => this.importCode());
    this.render();
  }
  async render() {
    const g = this.game, list = await g.saves.list();
    const wrap = this.el.querySelector('.slot-list'); wrap.innerHTML = '';
    list.forEach((r, i) => {
      const meta = r && r.meta;
      const card = h(`<div class="slot"><div class="sname">Lantern ${['I', 'II', 'III'][i]}</div><div class="sinfo">${slotInfo(meta)}</div><div class="sbtns"></div></div>`);
      const bt = card.querySelector('.sbtns');
      const add = (label, cls, fn) => { const b = h(`<button class="btn f ${cls}">${label}</button>`); b.addEventListener('click', fn); bt.appendChild(b); };
      if (r) {
        add('Continue', 'primary', () => { g.audio.sfx('uiOpen'); g.continueGame(i); });
        add('Export', '', () => this.exportSlot(i));
        add('Delete', 'danger', async () => { if (await this.menus.confirm(`Erase Lantern ${['I', 'II', 'III'][i]}? This cannot be undone.`, 'Erase', 'Keep', true)) { await g.saves.remove(i); this.render(); } });
      } else add('New game', 'primary', () => this.newGame(i));
      wrap.appendChild(card);
    });
    if (!this.menus.focused || !this.el.contains(this.menus.focused)) { this.menus.focused = null; this.menus.focusFirst(); }
  }
  async newGame(slot) {
    const g = this.game;
    const d = await this.menus.modal({ title: 'How should the night treat you?', text: 'You can change this later in Settings.', buttons: [
      { label: 'Story', value: 'story' }, { label: 'Normal', value: 'normal', cls: 'primary' }, { label: 'Hard', value: 'hard' }] });
    if (!d) return;
    g.settings.difficulty = d; applySettings(g, g.settings);
    g.newGame(slot);
  }
  async exportSlot(i) {
    const st = await this.game.saves.read(i); if (!st) return;
    const code = encodeSave(st);
    await this.menus.modal({ title: 'Save code', text: 'Copy this code somewhere safe. Paste it into “Import save code” on any device to restore this lantern.', textarea: { value: code, readonly: true }, buttons: [
      { label: 'Copy', action: (ta) => { try { navigator.clipboard.writeText(code).then(() => this.game.hud.toast('Copied')); } catch (e) { ta.select(); document.execCommand && document.execCommand('copy'); } } },
      { label: 'Done', value: true, cls: 'primary' }] });
  }
  async importCode() {
    const r = await this.menus.modal({ title: 'Import save code', text: 'Paste a save code, then choose a slot.', textarea: { value: '', placeholder: 'LL1.…' }, buttons: [
      { label: 'Cancel', value: false }, { label: 'Slot I', value: 0 }, { label: 'Slot II', value: 1 }, { label: 'Slot III', value: 2, cls: '' }] });
    if (!r || typeof r !== 'object') return;
    try {
      const st = decodeSave(r.text);
      const g = this.game;
      const existing = await g.saves.readRecord(r.value);
      if (existing && !(await this.menus.confirm(`Overwrite Lantern ${['I', 'II', 'III'][r.value]}?`, 'Overwrite', 'Cancel', true))) return;
      await g.saves.write(r.value, st, g.makeMeta(st));
      g.hud.toast('Save imported');
      this.render();
    } catch (e) {
      await this.menus.modal({ title: 'Could not import', text: e.message });
    }
  }
}

// ------------------------------------------------------------------ Settings
const pct = (v) => Math.round(v * 100) + '%';
export const SETTINGS_UI = [
  { section: 'Sound' },
  { key: 'master', label: 'Master volume', type: 'slider', min: 0, max: 1, step: 0.1, fmt: pct },
  { key: 'music', label: 'Music', type: 'slider', min: 0, max: 1, step: 0.1, fmt: pct },
  { key: 'sfx', label: 'Sound effects', type: 'slider', min: 0, max: 1, step: 0.1, fmt: pct },
  { section: 'Camera & aiming' },
  { key: 'camSens', label: 'Camera sensitivity', type: 'slider', min: 0.3, max: 2.5, step: 0.1, fmt: (v) => v.toFixed(1) + '×' },
  { key: 'invertX', label: 'Invert horizontal', type: 'toggle' },
  { key: 'invertY', label: 'Invert vertical', type: 'toggle' },
  { key: 'autoRecenter', label: 'Camera auto-recentre', type: 'toggle' },
  { key: 'aimAssist', label: 'Aim assist', type: 'choice', options: [[0, 'Off'], [0.6, 'Light'], [1, 'Normal'], [1.5, 'Strong']] },
  { key: 'gyro', label: 'Gyro aiming (tilt to aim the lens)', type: 'toggle', touchOnly: true },
  { section: 'Touch controls' },
  { key: 'btnScale', label: 'Button size', type: 'slider', min: 0.75, max: 1.4, step: 0.05, fmt: pct },
  { key: 'btnOpacity', label: 'Button opacity', type: 'slider', min: 0.25, max: 1, step: 0.05, fmt: pct },
  { key: 'leftHanded', label: 'Left-handed layout', type: 'toggle' },
  { key: 'haptics', label: 'Vibration', type: 'toggle' },
  { section: 'Graphics' },
  { key: 'preset', label: 'Quality', type: 'choice', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
  { section: 'Text & accessibility' },
  { key: 'textScale', label: 'Text size', type: 'choice', options: [[0.9, 'Small'], [1, 'Normal'], [1.2, 'Large'], [1.4, 'Huge']] },
  { key: 'textSpeed', label: 'Text speed', type: 'choice', options: [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']] },
  { key: 'subtitles', label: 'Subtitles for voices & sounds', type: 'toggle' },
  { key: 'hudScale', label: 'HUD size', type: 'choice', options: [[0.85, 'Small'], [1, 'Normal'], [1.2, 'Large']] },
  { key: 'reducedMotion', label: 'Reduced motion (no shake, gentler flashes)', type: 'toggle' },
  { key: 'colorblind', label: 'Colour-blind cues (shapes on coloured puzzles)', type: 'toggle' },
  { section: 'Challenge' },
  { key: 'difficulty', label: 'Difficulty', type: 'choice', options: [['story', 'Story'], ['normal', 'Normal'], ['hard', 'Hard']] },
];

export function buildSettings(menus, container) {
  const g = menus.game, s = g.settings;
  container.innerHTML = '';
  const onChange = (key) => {
    if (key === 'preset') {
      const reload = g.renderer.setPreset(s.preset);
      if (reload) g.hud.toast('Edge smoothing changes after the game restarts');
    }
    applySettings(g, s);
  };
  for (const row of SETTINGS_UI) {
    if (row.section) { container.appendChild(h(`<div class="section-h">${esc(row.section)}</div>`)); continue; }
    if (row.touchOnly && !('DeviceOrientationEvent' in window)) continue;
    const el = h(`<div class="setting f"><label>${esc(row.label)}</label><div class="ctl"></div></div>`);
    const ctl = el.querySelector('.ctl');
    if (row.type === 'slider') {
      const dec = h('<button class="btn">−</button>'), val = h('<span class="val"></span>'), inc = h('<button class="btn">+</button>');
      const show = () => { val.textContent = row.fmt(s[row.key]); };
      el._adjust = (d, fromConfirm) => { if (fromConfirm) return; s[row.key] = Math.round(Math.min(row.max, Math.max(row.min, s[row.key] + d * row.step)) * 1000) / 1000; show(); onChange(row.key); };
      dec.addEventListener('click', () => { el._adjust(-1); g.audio.sfx('ui'); }); inc.addEventListener('click', () => { el._adjust(1); g.audio.sfx('ui'); });
      ctl.append(dec, val, inc); show();
    } else {
      const opts = row.type === 'toggle' ? [[false, 'Off'], [true, 'On']] : row.options;
      const btns = opts.map(([v, label]) => { const b = h(`<button class="btn opt">${esc(label)}</button>`); b.addEventListener('click', () => { set(v); g.audio.sfx('ui'); }); ctl.appendChild(b); return b; });
      const show = () => opts.forEach(([v], i) => btns[i].classList.toggle('on', s[row.key] === v));
      const set = async (v) => {
        if (row.key === 'gyro' && v && g.gyro) { const ok = await g.gyro.request(); if (!ok) { g.hud.toast('Motion access was not allowed'); return; } }
        s[row.key] = v; show(); onChange(row.key);
      };
      el._adjust = (d) => { let i = opts.findIndex(([v]) => v === s[row.key]); if (i < 0) i = 0; i = (i + d + opts.length) % opts.length; set(opts[i][0]); };
      show();
    }
    container.appendChild(el);
  }
  const reset = h('<div class="row" style="margin:16px 0"><button class="btn f">Reset all settings</button></div>');
  reset.querySelector('button').addEventListener('click', async () => {
    if (!(await menus.confirm('Reset every setting to its default?', 'Reset', 'Cancel'))) return;
    const keepPreset = s.preset;
    Object.assign(s, DEFAULTS); s.preset = keepPreset; applySettings(g, s); buildSettings(menus, container); menus.focusFirst();
  });
  container.appendChild(reset);
}

class SettingsScreen {
  constructor(menus) {
    this.menus = menus;
    this.el = h(`<div class="screen menu-screen"><div class="panel pause-panel"><div class="row"><h2 style="margin:0">Settings</h2><div class="spacer"></div><button class="btn f" id="xBack">Back</button></div><div class="tab-body" style="margin-top:10px"></div></div></div>`);
    this.el.querySelector('#xBack').addEventListener('click', () => menus.close(this));
    buildSettings(menus, this.el.querySelector('.tab-body'));
  }
}

// ------------------------------------------------------------------ Pause
const TABS = [['map', 'Map'], ['items', 'Items'], ['collect', 'Collectibles'], ['quests', 'Journal'], ['settings', 'Settings'], ['system', 'Save & Quit']];

class PauseScreen {
  constructor(menus, tab = 'map') {
    this.menus = menus; const g = this.game = menus.game;
    this.el = h(`<div class="screen menu-screen"><div class="panel pause-panel"><div class="row"><div class="tabs"></div><div class="spacer"></div><button class="btn primary f" id="pResume">Resume</button></div><div class="tab-body"></div></div></div>`);
    const tabs = this.el.querySelector('.tabs');
    this.tabEls = {};
    for (const [id, label] of TABS) {
      const t = h(`<button class="tab f">${label}</button>`);
      t.addEventListener('click', () => { g.audio.sfx('ui'); this.show(id); });
      tabs.appendChild(t); this.tabEls[id] = t;
    }
    this.el.querySelector('#pResume').addEventListener('click', () => g.togglePause(false));
    this.body = this.el.querySelector('.tab-body');
    this.show(tab);
  }
  onBack() { this.game.togglePause(false); }
  onTab(d) { const i = TABS.findIndex(([id]) => id === this.tab); this.show(TABS[(i + d + TABS.length) % TABS.length][0]); this.game.audio.sfx('ui'); this.menus.setFocus(this.tabEls[this.tab], false); }
  onMenu(evt) { if (evt === 'pause') { this.game.togglePause(false); return true; } return false; }
  show(id) {
    this.tab = id;
    for (const [k, el] of Object.entries(this.tabEls)) el.classList.toggle('active', k === id);
    const b = this.body; b.innerHTML = ''; b.scrollTop = 0;
    this['tab_' + id](b);
  }

  tab_map(b) {
    const g = this.game;
    const wrap = h('<div class="map-wrap"><div class="map-legend"></div></div>');
    // the canvas must belong to the live document: one parsed inside a <template> has no font source
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 460;
    wrap.insertBefore(cv, wrap.firstChild);
    b.appendChild(wrap);
    const legend = drawMap(g, cv);
    wrap.querySelector('.map-legend').innerHTML = legend;
  }

  tab_items(b) {
    const g = this.game, st = g.state;
    const grid = h('<div class="grid-list"></div>');
    const card = (icon, name, desc, opts = {}) => { const c = h(`<div class="card ${opts.locked ? 'locked' : ''} ${opts.eq ? 'equipped' : ''} ${opts.click ? 'f' : ''}"><div class="row"><span style="width:34px;height:34px;color:#8e6a22;display:inline-block">${ICONS[icon] || ''}</span><div class="ct">${esc(name)}</div></div><div class="cd">${desc}</div></div>`); if (opts.click) c.addEventListener('click', opts.click); grid.appendChild(c); };
    for (const id of ['lantern', 'focus', 'bloom', 'radar']) {
      const it = ITEMS[id]; const has = !!st.items[id];
      const eq = (id === 'focus' || id === 'bloom') && has && st.equipped === id;
      card(it.icon, has ? it.name : '???', has ? esc(it.desc) + (eq ? '<br><b>Fitted to the lantern.</b>' : '') : 'Not yet found.', { locked: !has, eq, click: has && (id === 'focus' || id === 'bloom') ? () => { st.equipped = id; g.audio.sfx('socket'); this.show('items'); } : null });
    }
    const full = st.tonics.filter(Boolean).length;
    card('tonic', `${ITEMS.tonic.name} ×${st.tonicSlots}`, `${full} of ${st.tonicSlots} full. ` + esc(ITEMS.tonic.desc));
    card('flask', ITEMS.flask.name, `Holds ${FLASK_LEVELS[st.flaskLevel]} oil. ` + esc(ITEMS.flask.desc));
    b.appendChild(h('<div class="section-h">Belongings</div>')); b.appendChild(grid);
    // coats
    const cg = h('<div class="grid-list"></div>');
    for (const [id, c] of Object.entries(COATS)) {
      const owned = st.coats.includes(id);
      const el = h(`<div class="card ${owned ? 'f' : 'locked'} ${st.coat === id ? 'equipped' : ''}"><div class="ct">${owned ? esc(c.name) : '???'}</div><div class="cd">${owned ? esc(c.desc) + (st.coat === id ? '<br><b>Wearing.</b>' : '<br>Tap to wear.') : 'Not yet owned.'}</div></div>`);
      if (owned) el.addEventListener('click', () => { st.coat = id; g.player.setCoat(id); g.audio.sfx('item'); this.show('items'); });
      cg.appendChild(el);
    }
    b.appendChild(h('<div class="section-h">Coats</div>')); b.appendChild(cg);
    // dungeon items
    const dg = h('<div class="grid-list"></div>');
    for (const [dId, name] of [['glassworks', 'Old Glassworks'], ['conservatory', 'Overgrown Conservatory'], ['spire', 'Hollow Spire']]) {
      if (!st.visited[dId]) continue;
      const k = st.keys[dId] || 0;
      dg.appendChild(h(`<div class="card"><div class="ct">${name}</div><div class="cd">Rust keys: ${k}<br>Survey Chart: ${st.charts[dId] ? 'yes' : 'no'}<br>Warden Seal: ${st.seals[dId] ? (st.flags[dId + '_sealUsed'] ? 'used' : 'yes') : 'no'}</div></div>`));
    }
    if (dg.children.length) { b.appendChild(h('<div class="section-h">Dungeon keys</div>')); b.appendChild(dg); }
  }

  tab_collect(b) {
    const g = this.game, st = g.state;
    b.appendChild(h(`<div class="section-h">Starmotes — ${st.starmotes.length} / 12</div>`));
    const grid = h('<div class="grid-list"></div>');
    for (const s of STARMOTES) {
      const got = st.starmotes.includes(s.id), seen = st.visited[s.area];
      grid.appendChild(h(`<div class="card ${got ? '' : 'locked'}"><div class="row"><span style="width:26px;height:26px;color:${got ? '#e8a83a' : '#8e6a22'};display:inline-block">${ICONS.star}</span><div class="ct">${esc(seen ? s.region : '???')}</div></div><div class="cd">${got ? 'Found.' : seen ? esc(s.hint) : 'Somewhere not yet visited.'}</div></div>`));
    }
    b.appendChild(grid);
    const next = [4, 8, 12].find((x) => x > st.starmotes.length);
    b.appendChild(h(`<p style="margin:6px 0 0">Ines the astronomer trades gifts for Starmotes at 4, 8 and 12.${next ? ` Next gift at ${next}.` : ' Every gift claimed.'}</p>`));
    b.appendChild(h(`<div class="section-h">Ember Shards — ${st.shards.length} / 4</div>`));
    const sg = h('<div class="grid-list"></div>');
    for (const s of SHARDS) {
      const got = st.shards.includes(s.id);
      sg.appendChild(h(`<div class="card ${got ? '' : 'locked'}"><div class="row"><span style="width:26px;height:26px;color:${got ? '#ff7a2a' : '#8e6a22'};display:inline-block">${ICONS.shard}</span><div class="ct">${esc(s.region)}</div></div><div class="cd">${got ? 'Found.' : esc(s.hint)}</div></div>`));
    }
    b.appendChild(sg);
    b.appendChild(h(`<p>Four shards forge a new ember. Brass bits: <b>${st.bits}</b>. Foes defeated: ${st.stats.enemies}. Times the lantern went out: ${st.stats.deaths}.</p>`));
    if (st.flags.ending) b.appendChild(h(`<p><b>Completion: ${g.completion()}%</b></p>`));
  }

  tab_quests(b) {
    const g = this.game;
    const log = g.quests ? g.quests.log() : [];
    if (!log.length) { b.appendChild(h('<p>Nothing written yet.</p>')); return; }
    for (const q of log) {
      b.appendChild(h(`<div class="quest ${q.done ? 'done' : ''}"><div class="ct" style="font-family:var(--serif);font-weight:700">${esc(q.title)}</div><div>${esc(q.text)}</div></div>`));
    }
  }

  tab_settings(b) { buildSettings(this.menus, b); }

  tab_system(b) {
    const g = this.game, st = g.state;
    const can = g.canSave();
    b.appendChild(h(`<p>Playing <b>Lantern ${['I', 'II', 'III'][g.slot] || '?'}</b> · ${formatTime(st.playtime)} · ${esc(areaName(g.area && g.area.id))}</p>`));
    if (!can) b.appendChild(h('<p><i>You cannot save during a battle or a cutscene.</i></p>'));
    const row = h('<div class="row" style="flex-direction:column;align-items:flex-start;gap:10px"></div>');
    const add = (label, cls, fn, dis) => { const bt = h(`<button class="btn f ${cls}" ${dis ? 'disabled' : ''}>${label}</button>`); bt.addEventListener('click', fn); row.appendChild(bt); };
    add('Save', 'primary', async () => { await g.saveGame('manual'); g.hud.toast('Saved'); }, !can);
    add('Save &amp; quit to title', '', async () => { if (can) await g.saveGame('manual'); g.quitToTitle(); });
    if (!can) add('Quit to title without saving', 'danger', async () => { if (await this.menus.confirm('Quit without saving? Progress since the last lamp post will be lost.', 'Quit', 'Stay', true)) g.quitToTitle(); });
    add('Export save code', '', async () => { if (can) await g.saveGame('manual'); const code = encodeSave(g.state); this.menus.modal({ title: 'Save code', text: 'Keep this code somewhere safe; import it from the save-slot screen on any device.', textarea: { value: code, readonly: true }, buttons: [{ label: 'Copy', action: (ta) => { try { navigator.clipboard.writeText(code).then(() => g.hud.toast('Copied')); } catch (e) { ta.select(); } } }, { label: 'Done', value: true, cls: 'primary' }] }); });
    add('Controls', '', () => this.menus.modal({ title: 'Controls', html: controlsHTML(g) }));
    b.appendChild(row);
  }
}

export function controlsHTML(g) {
  const dev = g.input.device;
  const rows = dev === 'gamepad'
    ? [['Move', 'Left stick (tilt gently to sneak, or hold LT)'], ['Camera', 'Right stick · R3 recentre'], ['Attack', 'X (hold after a swing to charge the hook sweep)'], ['Jump', 'A'], ['Dodge', 'B'], ['Lantern', 'RB tap = Flare · hold = brighten'], ['Lens', 'RT hold to aim, release to put away'], ['Swap lens', 'D-pad ←/→'], ['Lock-on', 'LB'], ['Talk / Open / Read', 'Y'], ['Tonic', 'D-pad ↓'], ['Ask Wick', 'D-pad ↑'], ['Pause / Map', 'Start / Back']]
    : dev === 'keyboard'
      ? [['Move', 'WASD (Shift to sneak)'], ['Camera', 'Mouse (click to capture) · V recentre'], ['Attack', 'J or left click (hold after a swing to charge)'], ['Jump', 'Space'], ['Dodge', 'K or Ctrl'], ['Lantern', 'L or right click: tap Flare, hold brighten'], ['Lens', 'F or I (hold to aim)'], ['Swap lens', 'X'], ['Lock-on', 'Tab or middle click'], ['Talk / Open / Read', 'E'], ['Tonic', 'H'], ['Ask Wick', 'G'], ['Pause / Map', 'Esc / M']]
      : [['Move', 'Drag anywhere on the left half (a small push sneaks)'], ['Camera', 'Drag on the right half · double-tap to recentre'], ['Attack', 'Big button (hold after a swing to charge)'], ['Jump / Dodge', 'Buttons beside it'], ['Lantern', 'Tap = Flare · hold = brighten'], ['Lens', 'Hold to aim, drag to steer'], ['Lock-on', 'Target button, or tap an enemy'], ['Talk / Open', 'The amber context button'], ['Tonic', 'Tap a bottle in the HUD'], ['Ask Wick', 'Tap Wick’s portrait']];
  return '<div>' + rows.map(([a, b]) => `<div class="setting"><label>${a}</label><div>${b}</div></div>`).join('') + '</div>';
}

// ------------------------------------------------------------------ System overlays
export function rotateCard(root) {
  const el = h('<div class="screen rotate-card hidden"><div class="ipad"></div><div class="msg">Please turn your iPad sideways</div><div style="opacity:.7;margin-top:8px">The Last Lamplighter plays in landscape.</div></div>');
  root.appendChild(el);
  return el;
}
export function lostCard(root, onTap) {
  const el = h('<div class="screen lost-card hidden"><div class="msg">The lantern flickered.</div><div style="opacity:.75;margin:10px 0 18px">Your progress was saved. Tap to resume.</div><button class="btn primary">Resume</button></div>');
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(); });
  root.appendChild(el);
  return el;
}
export const _internal = { h, esc, SLOT_COUNT };

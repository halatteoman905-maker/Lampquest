// Debug mode (?debug=1): performance overlay and a panel to warp, grant items, toggle
// invincibility, scrub time, skip bosses and run the progression validator.
import { AREAS } from './world/areas/registry.js';
import { STARMOTES, SHARDS, FLASK_LEVELS } from './data/items.js';

export function initDebug(game) {
  const o = document.createElement('div'); o.className = 'debug-overlay'; document.body.appendChild(o);
  setInterval(() => {
    const s = game.renderer.stats(), p = game.player.pos;
    o.textContent = `fps ${game.loop.fps.toFixed(0)}  ${game.loop.frameMs.toFixed(1)}ms  cpu ${(game.loop.cpuMs || 0).toFixed(1)}ms\ncalls ${s.calls} tris ${s.triangles}\nscale ${s.scale.toFixed(2)} progs ${s.programs} ${game.renderer.presetName}\n${game.area ? game.area.id : '-'}  pos ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)} ${game.player.state}\ntime ${game.state.time.toFixed(3)} ${game.daynight.phaseName()}${game.debugInvincible ? '  INVINCIBLE' : ''}`;
  }, 250);

  const toggle = document.createElement('button'); toggle.className = 'debug-toggle'; toggle.textContent = 'DEBUG';
  document.body.appendChild(toggle);
  const panel = document.createElement('div'); panel.className = 'debug-panel hidden'; document.body.appendChild(panel);
  toggle.addEventListener('click', () => { panel.classList.toggle('hidden'); if (!panel.classList.contains('hidden')) build(); });
  ['pointerdown', 'touchstart'].forEach((ev) => { panel.addEventListener(ev, (e) => e.stopPropagation()); toggle.addEventListener(ev, (e) => e.stopPropagation()); });

  const st = () => game.state;
  const btn = (parent, label, fn) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', () => { fn(); build(); }); parent.appendChild(b); };
  function section(title) { const h = document.createElement('h4'); h.textContent = title; panel.appendChild(h); const d = document.createElement('div'); panel.appendChild(d); return d; }

  function build() {
    panel.innerHTML = '';
    const w = section('Warp');
    for (const id of Object.keys(AREAS)) btn(w, id, () => { game.titleMode = false; game.menus.closeAll(); game.hud.setVisible(true); if (game.slot == null) game.slot = 2; game.go(id, 'start', { save: false }); });
    if (game.area && game.area.spawns) { const sp = section('Spawns here'); for (const k of Object.keys(game.area.spawns)) btn(sp, k, () => game.go(game.area.id, k, { save: false })); }
    const g = section('Give');
    btn(g, 'Focus Lens', () => { st().items.focus = true; st().equipped = 'focus'; });
    btn(g, 'Bloom Lens', () => { st().items.bloom = true; });
    btn(g, 'Chime', () => { st().items.radar = true; });
    btn(g, '+1 key', () => { const d = game.area && game.area.dungeon; if (d) st().keys[d] = (st().keys[d] || 0) + 1; });
    btn(g, 'Seal', () => { const d = game.area && game.area.dungeon; if (d) st().seals[d] = true; });
    btn(g, 'Chart', () => { const d = game.area && game.area.dungeon; if (d) st().charts[d] = true; });
    btn(g, '+100 bits', () => { st().bits += 100; });
    btn(g, '+1 ember', () => { st().maxEmbers++; st().hp = st().maxEmbers * 4; });
    btn(g, 'Heal + oil', () => { st().hp = st().maxEmbers * 4; st().oil = st().oilMax; st().tonics = st().tonics.map(() => true); });
    btn(g, 'All starmotes', () => { st().starmotes = STARMOTES.map((s) => s.id); });
    btn(g, 'All shards', () => { st().shards = SHARDS.map((s) => s.id); });
    btn(g, 'Max flask', () => { st().flaskLevel = 2; st().oilMax = FLASK_LEVELS[2]; });
    const f = section('Flags');
    for (const fl of ['gl1', 'gl2', 'introDone', 'metMaud']) btn(f, `${fl}: ${st().flags[fl] ? 'on' : 'off'}`, () => { st().flags[fl] = !st().flags[fl]; });
    const c = section('Cheats');
    btn(c, `Invincible: ${game.debugInvincible ? 'on' : 'off'}`, () => { game.debugInvincible = !game.debugInvincible; });
    btn(c, 'Kill boss', () => { if (game.boss && game.boss.debugDefeat) game.boss.debugDefeat(); });
    btn(c, 'Kill enemies', () => { if (game.area) for (const e of [...game.area.entities]) if (e.isEnemy && !e.dead) e.takeDamage(99, { x: 0, z: 0 }); });
    btn(c, 'Skip cutscene', () => { if (game.cutsceneRunner) game.cutsceneRunner.skip(); });
    const t = section('Time');
    for (const [label, v] of [['Dawn', 0.27], ['Noon', 0.5], ['Dusk', 0.76], ['Midnight', 0.0]]) btn(t, label, () => { st().time = v; });
    btn(t, `Freeze: ${game.daynight.frozen ? 'on' : 'off'}`, () => { game.daynight.frozen = !game.daynight.frozen; });
    const q = section('Quality');
    for (const p of ['low', 'medium', 'high']) btn(q, p, () => { game.settings.preset = p; game.renderer.setPreset(p); });
    const v = section('Validator');
    btn(v, 'Run progression validator', async () => {
      const m = await import('./validator.js');
      const r = m.validate();
      alert(r.ok ? `Validator passed\n${r.log.slice(-6).join('\n')}` : `Validator FAILED\n${r.errors.join('\n')}`);
    });
  }
}

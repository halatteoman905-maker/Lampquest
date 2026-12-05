// Parchment maps for the pause menu. Areas describe themselves with `area.map`:
//  world:   { kind:'world', bounds:[x0,z0,x1,z1], shapes:[{poly|line, pts, fill|stroke, w}], marks:[{x,z,kind,label,show?}] }
//  dungeon: { kind:'dungeon', rooms:[{id,gx,gy,name,chest?}], links:[[a,b,type]] }  (gx/gy grid, +gy south)
import { AREA_NAMES } from '../data/items.js';
import { doorFlag } from '../world/dungeon.js';

const INK = '#4a3218', FADE = 'rgba(74,50,24,.35)', AMBER = '#e08a1a';

function arrow(ctx, x, y, yaw, s = 9) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw + Math.PI);
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.8); ctx.lineTo(0, s * 0.35); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath();
  ctx.fillStyle = '#c0281a'; ctx.strokeStyle = '#fff6dc'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); ctx.restore();
}
function mark(ctx, kind, x, y, lit) {
  ctx.save(); ctx.translate(x, y);
  ctx.lineWidth = 2; ctx.strokeStyle = INK;
  switch (kind) {
    case 'post': ctx.fillStyle = lit ? AMBER : '#b8a888'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(5, -2); ctx.lineTo(0, 2); ctx.lineTo(-5, -2); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 8); ctx.stroke(); break;
    case 'dungeon': ctx.fillStyle = lit ? '#7a5a9a' : '#c8b898'; ctx.beginPath(); ctx.rect(-8, -6, 16, 12); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(0, -13); ctx.lineTo(8, -6); ctx.stroke(); break;
    case 'village': ctx.fillStyle = '#d88a4a'; for (const [dx, dy] of [[-6, 0], [5, -3], [2, 6]]) { ctx.beginPath(); ctx.rect(dx - 4, dy - 3, 8, 6); ctx.fill(); ctx.stroke(); } break;
    case 'hush': ctx.fillStyle = 'rgba(70,50,120,.55)'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); break;
    case 'star': ctx.fillStyle = '#f0c040'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 3 : 7; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); break;
    case 'camp': ctx.fillStyle = '#a04020'; ctx.beginPath(); ctx.moveTo(-6, 5); ctx.lineTo(0, -6); ctx.lineTo(6, 5); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
    case 'grotto': ctx.fillStyle = '#5a8aa0'; ctx.beginPath(); ctx.arc(0, 0, 6, Math.PI, 0); ctx.lineTo(6, 4); ctx.lineTo(-6, 4); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
    default: ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function parchment(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w * 0.7);
  g.addColorStop(0, '#f2e2bc'); g.addColorStop(1, '#d8bf8a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120,80,30,.4)'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, w - 12, h - 12);
}

export function drawMap(game, canvas) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  parchment(ctx, W, H);
  const area = game.area, st = game.state;
  const m = area && area.map;
  ctx.font = 'bold 20px Georgia, serif'; ctx.fillStyle = INK; ctx.textAlign = 'left';
  const title = (area && (area.def.mapTitle || AREA_NAMES[area.id])) || '';
  ctx.fillText(title, 18, 32);
  if (!m) { ctx.font = 'italic 16px Georgia, serif'; ctx.fillText('No map of this place.', 18, 60); return '<p>Maps appear for the moor, the village and every dungeon.</p>'; }
  if (m.kind === 'dungeon') return drawDungeon(game, ctx, W, H, m);
  return drawWorld(game, ctx, W, H, m);
}

function drawWorld(game, ctx, W, H, m) {
  const [x0, z0, x1, z1] = m.bounds, pad = 40;
  const sc = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2 - 20) / (z1 - z0));
  const ox = (W - (x1 - x0) * sc) / 2, oz = 20 + (H - 20 - (z1 - z0) * sc) / 2;
  const P = (x, z) => [ox + (x - x0) * sc, oz + (z - z0) * sc];
  for (const s of m.shapes || []) {
    ctx.beginPath(); s.pts.forEach(([x, z], i) => { const [px, py] = P(x, z); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    if (s.poly) { ctx.closePath(); ctx.fillStyle = s.fill || FADE; ctx.fill(); if (s.stroke) { ctx.strokeStyle = s.stroke; ctx.lineWidth = s.w || 1.5; ctx.stroke(); } } else { ctx.strokeStyle = s.stroke || INK; ctx.lineWidth = (s.w || 2); ctx.setLineDash(s.dash || []); ctx.stroke(); ctx.setLineDash([]); }
  }
  ctx.font = 'italic 14px Georgia, serif'; ctx.textAlign = 'center';
  for (const l of m.labels || []) { const [px, py] = P(l.x, l.z); ctx.fillStyle = 'rgba(74,50,24,.75)'; ctx.fillText(l.text, px, py); }
  const legend = [];
  for (const k of m.marks || []) {
    if (k.show && !k.show(game)) continue;
    const [px, py] = P(k.x, k.z);
    const lit = k.lit ? k.lit(game) : false;
    mark(ctx, k.kind, px, py, lit);
    if (k.label) { ctx.font = '12px Georgia, serif'; ctx.fillStyle = INK; ctx.fillText(k.label, px, py + 20); }
  }
  const p = game.player.pos; const [ax, ay] = P(p.x, p.z); arrow(ctx, ax, ay, game.player.yaw);
  legend.push(`<div><b>${game.daynight.phaseName()}</b> · ${clock(game.state.time)}</div>`);
  legend.push('<p>◆ amber: lamp post you have lit (rest there to save or travel)<br>◆ grey: unlit lamp post<br>■ dungeon · ● violet: the Hush<br>▲ red: your position</p>');
  if (m.legend) legend.push(m.legend(game));
  return legend.join('');
}

function drawDungeon(game, ctx, W, H, m) {
  const st = game.state, id = game.area.dungeon || game.area.id;
  const visited = new Set(st.rooms[id] || []);
  const chart = !!st.charts[id];
  const rooms = m.rooms;
  let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
  for (const r of rooms) { gx0 = Math.min(gx0, r.gx); gy0 = Math.min(gy0, r.gy); gx1 = Math.max(gx1, r.gx); gy1 = Math.max(gy1, r.gy); }
  const cols = gx1 - gx0 + 1, rows = gy1 - gy0 + 1;
  const cell = Math.min((W - 80) / cols, (H - 90) / rows, 110);
  const ox = (W - cols * cell) / 2, oy = 50 + (H - 60 - rows * cell) / 2;
  const C = (r) => [ox + (r.gx - gx0 + 0.5) * cell, oy + (r.gy - gy0 + 0.5) * cell];
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const known = (r) => visited.has(r.id) || chart;
  // links
  for (const [a, b, type] of m.links || []) {
    const ra = byId[a], rb = byId[b]; if (!ra || !rb || !(known(ra) && known(rb))) continue;
    const [x1, y1] = C(ra), [x2, y2] = C(rb);
    ctx.strokeStyle = type === 'locked' ? '#8a3a1a' : type === 'boss' ? '#6a2a8a' : type === 'shortcut' ? '#4a7a4a' : INK;
    ctx.lineWidth = type === 'shortcut' ? 3 : 6; ctx.setLineDash(type === 'shortcut' ? [6, 5] : []);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
    if (type === 'locked' || type === 'boss') { const unlocked = type === 'boss' ? st.flags[id + '_sealUsed'] : st.flags[doorFlag(id, a, b)]; ctx.fillStyle = unlocked ? '#d8c8a0' : (type === 'boss' ? '#6a2a8a' : '#8a3a1a'); ctx.beginPath(); ctx.arc((x1 + x2) / 2, (y1 + y2) / 2, 7, 0, Math.PI * 2); ctx.fill(); }
  }
  const cur = game.area.currentRoom ? game.area.currentRoom() : null;
  ctx.textAlign = 'center';
  for (const r of rooms) {
    if (!known(r)) continue;
    const [cx, cy] = C(r), s = cell * 0.72;
    ctx.fillStyle = visited.has(r.id) ? (r.boss ? '#c8a8d8' : '#f4e6c4') : 'rgba(244,230,196,.45)';
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.rect(cx - s / 2, cy - s / 2, s, s); ctx.fill(); ctx.stroke();
    if (cur && cur.id === r.id) { ctx.strokeStyle = '#c0281a'; ctx.lineWidth = 4; ctx.strokeRect(cx - s / 2 - 3, cy - s / 2 - 3, s + 6, s + 6); }
    ctx.fillStyle = INK; ctx.font = `${Math.max(10, Math.min(13, cell * 0.13))}px Georgia, serif`;
    wrapText(ctx, r.name, cx, cy - 4, s - 6, 13);
    if (chart && r.chest) for (const c of [].concat(r.chest)) { if (!st.flags[c]) { ctx.fillStyle = AMBER; ctx.fillRect(cx + s / 2 - 16, cy + s / 2 - 13, 11, 8); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.strokeRect(cx + s / 2 - 16, cy + s / 2 - 13, 11, 8); } }
  }
  if (cur) { const r = byId[cur.id]; if (r) { const [cx, cy] = C(r); arrow(ctx, cx, cy + cell * 0.22, game.player.yaw, 7); } }
  const k = st.keys[id] || 0;
  return `<p><b>Rust keys:</b> ${k}<br><b>Warden Seal:</b> ${st.seals[id] ? (st.flags[id + '_sealUsed'] ? 'used' : 'held') : 'not found'}<br><b>Survey Chart:</b> ${chart ? 'held — all rooms and unopened chests shown' : 'not found — only rooms you have entered are drawn'}</p><p>Red door: needs a Rust Key. Violet door: needs the Warden Seal. Dashed green: shortcut.</p>`;
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = String(text).split(' '); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  lines.push(line);
  const y0 = y - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => ctx.fillText(l, x, y0 + i * lh));
}

export function clock(t) {
  const mins = Math.floor(t * 24 * 60); const hh = Math.floor(mins / 60) % 24, mm = mins % 60;
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`;
}

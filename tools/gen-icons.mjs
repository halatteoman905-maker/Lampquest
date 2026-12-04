// Renders the app icons (a brass lantern with Wick's flame on a dusk gradient) to PNG with headless Chromium.
// Usage: node tools/gen-icons.mjs   (writes icons/*.png)
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(root, 'icons'), { recursive: true });

function draw(size, maskable) {
  /* eslint-disable */
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const s = size / 512;
  const g = x.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#1a1840'); g.addColorStop(0.65, '#3a2858'); g.addColorStop(1, '#a8583a');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  // stars
  x.fillStyle = '#fff4d0';
  for (const [sx, sy, r] of [[80, 90, 4], [140, 50, 3], [420, 80, 4], [380, 150, 2.5], [60, 200, 2.5], [460, 220, 3]]) { x.beginPath(); x.arc(sx * s, sy * s, r * s, 0, 7); x.fill(); }
  const k = maskable ? 0.78 : 1; x.translate(size / 2, size / 2); x.scale(k, k); x.translate(-size / 2, -size / 2);
  // glow
  const gl = x.createRadialGradient(256 * s, 290 * s, 10 * s, 256 * s, 290 * s, 230 * s); gl.addColorStop(0, 'rgba(255,200,100,.85)'); gl.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = gl; x.fillRect(0, 0, size, size);
  // handle ring
  x.strokeStyle = '#d3a23c'; x.lineWidth = 18 * s; x.beginPath(); x.arc(256 * s, 120 * s, 42 * s, Math.PI, 0); x.stroke();
  // cap
  x.fillStyle = '#b8862a'; x.beginPath(); x.moveTo(170 * s, 175 * s); x.lineTo(342 * s, 175 * s); x.lineTo(310 * s, 125 * s); x.lineTo(202 * s, 125 * s); x.closePath(); x.fill();
  // glass body
  x.fillStyle = 'rgba(255,236,180,.95)'; x.fillRect(188 * s, 178 * s, 136 * s, 190 * s);
  // frame bars
  x.fillStyle = '#8e6a22'; x.fillRect(178 * s, 172 * s, 156 * s, 18 * s); x.fillRect(178 * s, 362 * s, 156 * s, 22 * s);
  x.fillRect(180 * s, 180 * s, 14 * s, 190 * s); x.fillRect(318 * s, 180 * s, 14 * s, 190 * s); x.fillRect(249 * s, 180 * s, 12 * s, 190 * s);
  // base
  x.fillStyle = '#b8862a'; x.beginPath(); x.moveTo(170 * s, 384 * s); x.lineTo(342 * s, 384 * s); x.lineTo(322 * s, 410 * s); x.lineTo(190 * s, 410 * s); x.closePath(); x.fill();
  // Wick's flame
  const fx = 256 * s, fy = 300 * s;
  const fg = x.createLinearGradient(0, fy - 90 * s, 0, fy + 40 * s); fg.addColorStop(0, '#fff8d0'); fg.addColorStop(0.5, '#ffc040'); fg.addColorStop(1, '#ff7020');
  x.fillStyle = fg; x.beginPath(); x.moveTo(fx, fy - 92 * s);
  x.bezierCurveTo(fx + 58 * s, fy - 30 * s, fx + 52 * s, fy + 40 * s, fx, fy + 44 * s);
  x.bezierCurveTo(fx - 52 * s, fy + 40 * s, fx - 58 * s, fy - 30 * s, fx, fy - 92 * s); x.fill();
  x.fillStyle = '#2a1408'; x.beginPath(); x.ellipse(fx - 17 * s, fy + 4 * s, 7 * s, 11 * s, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(fx + 17 * s, fy + 4 * s, 7 * s, 11 * s, 0, 0, 7); x.fill();
  x.strokeStyle = '#2a1408'; x.lineWidth = 5 * s; x.beginPath(); x.arc(fx, fy + 18 * s, 10 * s, 0.3, Math.PI - 0.3); x.stroke();
  return c.toDataURL('image/png');
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, mask] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true], ['apple-touch-icon.png', 180, true]]) {
  const url = await page.evaluate(draw, size, mask).catch(async () => page.evaluate(`(${draw.toString()})(${size}, ${mask})`));
  writeFileSync(join(root, 'icons', name), Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', name);
}
await browser.close();

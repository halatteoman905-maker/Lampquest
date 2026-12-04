// Inline SVG icons (original line art) for touch buttons and HUD.
const S = (body, vb = '0 0 48 48') => `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const ICONS = {
  attack: S('<path d="M12 40 L34 14"/><path d="M34 14 c4 -5 10 -2 8 3 c-1 3 -4 3 -5 1"/><circle cx="12" cy="40" r="2.5" fill="currentColor"/>'),
  jump: S('<path d="M24 38 V12"/><path d="M14 22 L24 12 L34 22"/><path d="M14 40 h20"/>'),
  dodge: S('<path d="M10 30 a14 14 0 1 1 26 6"/><path d="M36 36 l1 -8 l-8 2"/><circle cx="24" cy="26" r="3" fill="currentColor"/>'),
  lantern: S('<path d="M18 14 h12 l3 6 v14 l-3 4 h-12 l-3 -4 v-14 z"/><path d="M20 10 a4 4 0 0 1 8 0"/><path d="M24 22 c-3 4 -2 8 0 9 c2 -1 3 -5 0 -9z" fill="currentColor"/>'),
  lens: S('<circle cx="24" cy="24" r="9"/><path d="M24 6 v5 M24 37 v5 M6 24 h5 M37 24 h5 M11 11 l3.5 3.5 M33.5 33.5 L37 37 M37 11 l-3.5 3.5 M14.5 33.5 L11 37"/>'),
  bloom: S('<circle cx="24" cy="24" r="4" fill="currentColor"/><path d="M24 20 c-4 -8 4 -12 0 -12 c-4 0 4 4 0 12"/><path d="M24 20 c-6 -10 6 -10 0 0" /><path d="M28 24 c8 -4 12 4 12 0 c0 -4 -4 4 -12 0 M20 24 c-8 4 -12 -4 -12 0 c0 4 4 -4 12 0 M24 28 c4 8 -4 12 0 12 c4 0 -4 -4 0 -12"/>'),
  swap: S('<path d="M12 18 h22 l-6 -6 M36 30 h-22 l6 6"/>'),
  lock: S('<circle cx="24" cy="24" r="12"/><path d="M24 6 v8 M24 34 v8 M6 24 h8 M34 24 h8"/><circle cx="24" cy="24" r="2.5" fill="currentColor"/>'),
  pause: S('<path d="M18 14 v20 M30 14 v20" stroke-width="5"/>'),
  context: S('<path d="M12 30 l12 -16 l12 16 z"/>'),
  key: S('<circle cx="15" cy="24" r="7"/><path d="M22 24 h18 M34 24 v6 M39 24 v5"/>'),
  seal: S('<path d="M24 6 l5 6 h7 v7 l5 5 l-5 5 v7 h-7 l-5 5 l-5 -5 h-7 v-7 l-5 -5 l5 -5 v-7 h7 z"/><path d="M18 24 l4 4 l8 -8"/>'),
  chart: S('<path d="M8 12 l10 -4 l12 4 l10 -4 v28 l-10 4 l-12 -4 l-10 4 z"/><path d="M18 8 v28 M30 12 v28"/><path d="M21 22 l6 -2" stroke-dasharray="2 3"/>'),
  tonic: S('<path d="M20 6 h8 v8 l6 8 v16 a4 4 0 0 1 -4 4 h-12 a4 4 0 0 1 -4 -4 v-16 l6 -8 z"/><path d="M15 28 h18"/>'),
  flask: S('<path d="M16 10 h16 M18 10 v8 l-8 16 a4 4 0 0 0 4 6 h20 a4 4 0 0 0 4 -6 l-8 -16 v-8"/><path d="M13 30 h22"/>'),
  radar: S('<path d="M18 40 h12 M24 40 v-10"/><path d="M18 8 v14 a6 6 0 0 0 12 0 v-14"/><path d="M8 14 a18 18 0 0 0 0 16 M40 14 a18 18 0 0 1 0 16"/>'),
  coat: S('<path d="M16 8 l-8 6 l3 26 h8 l5 -18 l5 18 h8 l3 -26 l-8 -6 l-8 8 z"/>'),
  star: S('<path d="M24 6 l5 12 l13 1 l-10 8 l3 13 l-11 -7 l-11 7 l3 -13 l-10 -8 l13 -1 z"/>'),
  shard: S('<path d="M24 4 l10 18 l-10 22 l-10 -22 z"/><path d="M14 22 h20"/>'),
  bits: S('<circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="6"/>'),
  map: S('<path d="M8 12 l10 -4 l12 4 l10 -4 v28 l-10 4 l-12 -4 l-10 4 z"/><path d="M18 8 v28 M30 12 v28"/>'),
};
export function emberSVG(fill /* 0..1 */) {
  const id = 'eg' + Math.round(fill * 100) + Math.floor(Math.random() * 1e6);
  const y = 30 - fill * 26;
  return `<svg viewBox="0 0 26 30"><defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff6a20"/><stop offset="1" stop-color="#ffe070"/></linearGradient><clipPath id="c${id}"><rect x="0" y="${y}" width="26" height="30"/></clipPath></defs>
  <path d="M13 2 C18 9 23 13 22 20 C21 26 17 28 13 28 C9 28 5 26 4 20 C3 14 9 11 10 6 C11 9 12 10 13 11 Z" fill="rgba(30,20,40,.65)" stroke="#d3a23c" stroke-width="1.6"/>
  <path d="M13 2 C18 9 23 13 22 20 C21 26 17 28 13 28 C9 28 5 26 4 20 C3 14 9 11 10 6 C11 9 12 10 13 11 Z" fill="url(#${id})" clip-path="url(#c${id})"/></svg>`;
}

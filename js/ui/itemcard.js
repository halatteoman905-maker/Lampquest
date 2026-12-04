// "You found…" card shown for key items, plus Bram's shop and the lamp-post rest menu.
import { ICONS } from './icons.js';
import { SHOP, COATS, FLASK_LEVELS } from '../data/items.js';

// parsed in the live document (not a <template>), so canvases inside get fonts at once
const h = (html) => { const t = document.createElement('div'); t.innerHTML = html.trim(); return t.firstElementChild; };

export function itemCard(game, { icon, title, text, stinger = 'item' }) {
  return new Promise((resolve) => {
    const el = h(`<div class="screen modal itemcard-screen"><div class="panel itemcard"><div class="big" style="width:76px;height:76px;margin:0 auto 6px;color:#b8862a">${ICONS[icon] || ICONS.star}</div><div class="it"></div><div class="id"></div><button class="btn primary f">Continue</button></div></div>`);
    el.querySelector('.it').textContent = title;
    el.querySelector('.id').textContent = text;
    const scr = { el, onBack: () => done(), closable: true };
    const done = () => { game.menus.close(scr, true); resolve(); };
    el.querySelector('button').addEventListener('click', done);
    game.audio.music.stinger(stinger);
    game.menus.open(scr);
  });
}

export function openShop(game) {
  return new Promise((resolve) => {
    const st = game.state;
    const el = h(`<div class="screen modal"><div class="panel shop"><div class="row"><h2 style="margin:0">Brass &amp; Sundries</h2><div class="spacer"></div><b class="purse"></b></div><p class="say" style="margin:6px 0 12px;font-style:italic"></p><div class="shop-list"></div><div class="row" style="margin-top:12px"><div class="spacer"></div><button class="btn f leave">Leave</button></div></div></div>`);
    const list = el.querySelector('.shop-list'), say = el.querySelector('.say');
    const quips = ['“Everything here is brass-tacks pricing.”', '“Oil? I’ll give you a fair shake. Of the can.”', '“Don’t mind the dust. It’s vintage.”', '“Tonics: they really bottle you up inside. In a good way.”'];
    say.textContent = quips[Math.floor(Math.random() * quips.length)];
    const scr = { el, onBack: () => done() };
    const done = () => { game.menus.close(scr, true); resolve(); };
    el.querySelector('.leave').addEventListener('click', done);
    const status = (it) => {
      switch (it.id) {
        case 'tonic': return st.tonics.every(Boolean) ? 'Bottles full' : null;
        case 'oil': return st.oil >= st.oilMax - 0.5 ? 'Lantern full' : null;
        case 'flask1': return st.flaskLevel >= 1 ? 'Fitted' : null;
        case 'flask2': return st.flaskLevel >= 2 ? 'Fitted' : st.flaskLevel < 1 ? 'Needs Reservoir I' : null;
        default: return st.coats.includes(it.id) ? 'Owned' : null;
      }
    };
    const buy = (it) => {
      const why = status(it);
      if (why) { game.audio.sfx('deny'); say.textContent = '“You’ve already got that, sprout.”'; return; }
      if (st.bits < it.price) { game.audio.sfx('deny'); say.textContent = '“A few bits short. Smash some jars — out on the moor, not in here.”'; return; }
      st.bits -= it.price; game.audio.sfx('buy');
      switch (it.id) {
        case 'tonic': { const i = st.tonics.indexOf(false); st.tonics[i] = true; break; }
        case 'oil': st.oil = st.oilMax; break;
        case 'flask1': st.flaskLevel = 1; st.oilMax = FLASK_LEVELS[1]; st.oil = st.oilMax; break;
        case 'flask2': st.flaskLevel = 2; st.oilMax = FLASK_LEVELS[2]; st.oil = st.oilMax; break;
        default: st.coats.push(it.id); st.coat = it.id; game.player.setCoat(it.id); break;
      }
      say.textContent = '“Pleasure doing brass-iness.”';
      render();
    };
    const render = () => {
      el.querySelector('.purse').innerHTML = `<span style="display:inline-block;width:20px;height:20px;vertical-align:-4px;color:#8e6a22">${ICONS.bits}</span> ${st.bits} bits`;
      list.innerHTML = '';
      for (const it of SHOP) {
        const s = status(it);
        const row = h(`<div class="shop-item"><div class="info"><div class="nm"></div><div class="ds"></div></div><button class="btn f ${s ? '' : 'primary'}" ${s ? 'disabled' : ''}></button></div>`);
        row.querySelector('.nm').textContent = it.name; row.querySelector('.ds').textContent = it.desc;
        const b = row.querySelector('button'); b.textContent = s || `${it.price} bits`;
        b.addEventListener('click', () => buy(it));
        list.appendChild(row);
      }
      if (game.menus.top() === scr) { game.menus.focused = null; game.menus.focusFirst(); }
    };
    render();
    game.menus.open(scr);
  });
}

// Lamp post rest menu: save, wait for dusk/dawn, travel to another lit post.
export function openRest(game, post, posts) {
  return new Promise((resolve) => {
    const st = game.state;
    const el = h(`<div class="screen modal"><div class="panel" style="width:min(620px,92vw);padding:20px"><h2></h2><p class="sub" style="margin-top:-6px"></p><div class="row opts" style="flex-direction:column;align-items:stretch;gap:8px"></div><div class="section-h travel-h">Travel to another lit lamp</div><div class="grid-list travel"></div><div class="row" style="margin-top:12px"><div class="spacer"></div><button class="btn f leave">Leave</button></div></div></div>`);
    el.querySelector('h2').textContent = post.name;
    el.querySelector('.sub').textContent = 'The lamp hums warmly. Your lantern is topped up and your progress is saved here.';
    const scr = { el, onBack: () => done(null) };
    const done = (v) => { game.menus.close(scr, true); resolve(v); };
    el.querySelector('.leave').addEventListener('click', () => done(null));
    const opts = el.querySelector('.opts');
    const add = (parent, label, fn, cls = '') => { const b = h(`<button class="btn f ${cls}"></button>`); b.textContent = label; b.addEventListener('click', fn); parent.appendChild(b); return b; };
    const outdoor = game.area && game.area.outdoor;
    if (outdoor) {
      add(opts, 'Wait until dusk', () => done({ wait: 'dusk' }));
      add(opts, 'Wait until dawn', () => done({ wait: 'dawn' }));
    }
    const tr = el.querySelector('.travel');
    const others = posts.filter((p) => p.id !== post.id && st.litPosts.includes(p.id));
    for (const p of others) add(tr, p.name, () => done({ travel: p }));
    if (!others.length) { el.querySelector('.travel-h').classList.add('hidden'); tr.classList.add('hidden'); }
    game.menus.open(scr);
  });
}

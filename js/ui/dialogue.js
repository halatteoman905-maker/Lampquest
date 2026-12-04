// Dialogue box: typewriter text, speaker tag, choices, tap/confirm to advance, skip during cutscenes.
// Usage: const choice = await game.dialogue.run([{ who:'Bram', text:'...' }, { who:'Rowan', text:'?', choices:['Yes','No'] }])
const SPEEDS = { slow: 28, normal: 50, fast: 110, instant: 1e9 };
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export class Dialogue {
  constructor(game, root) {
    this.game = game;
    this.el = document.createElement('div');
    this.el.id = 'dialogue';
    this.el.className = 'hidden';
    this.el.innerHTML = '<div class="panel box"><div class="who"></div><div class="txt"></div><div class="choices"></div><div class="more">▼</div></div>';
    root.appendChild(this.el);
    this.$who = this.el.querySelector('.who'); this.$txt = this.el.querySelector('.txt'); this.$ch = this.el.querySelector('.choices'); this.$more = this.el.querySelector('.more');
    this.active = false;
    this.el.addEventListener('pointerdown', (e) => { if (e.target.closest('.choices')) return; e.preventDefault(); this.advance(); });
    // tapping anywhere else on the screen also advances (touch friendliness)
    this.catcher = document.createElement('div'); this.catcher.className = 'screen dlg-catch hidden';
    this.catcher.addEventListener('pointerdown', (e) => { e.preventDefault(); this.advance(); });
    root.appendChild(this.catcher);
  }

  run(lines, opts = {}) {
    if (!lines || !lines.length) return Promise.resolve(-1);
    return new Promise((resolve) => {
      this.queue = lines.slice(); this.resolve = resolve; this.result = -1; this.opts = opts;
      this.active = true;
      this.el.classList.remove('hidden'); this.catcher.classList.remove('hidden');
      this.game.input.releaseAll(); if (this.game.touch) this.game.touch.releaseAll();
      this.game.menus.sync();
      this.next();
    });
  }

  next() {
    const line = this.queue.shift();
    if (!line) { this.close(); return; }
    if (typeof line === 'function') { line(); this.next(); return; }
    this.line = line;
    const who = line.who || '';
    this.$who.textContent = who; this.$who.classList.toggle('hidden', !who);
    this.full = line.text; this.shown = 0; this.typing = true;
    this.$txt.innerHTML = ''; this.$ch.innerHTML = ''; this.$more.classList.add('hidden');
    this.choiceIdx = 0;
    if (this.game.cutsceneRunner && this.game.cutsceneRunner.skipping) { this.finishTyping(); if (!line.choices) { this.advance(); return; } }
    if (line.sfx) this.game.audio.sfx(line.sfx);
    if (line.onShow) line.onShow();
    this.blip = 0;
  }

  // called from game render via update(dt)
  update(dt) {
    if (!this.active || !this.typing) return;
    const sp = SPEEDS[this.game.settings.textSpeed] || SPEEDS.normal;
    const prev = Math.floor(this.shown);
    this.shown += sp * dt;
    const n = Math.min(this.full.length, Math.floor(this.shown));
    if (n !== prev) {
      this.$txt.innerHTML = esc(this.full.slice(0, n));
      this.blip += n - prev;
      if (this.blip >= 3 && this.full[n - 1] !== ' ') { this.blip = 0; this.game.audio.sfx('text', null, this.line.who === 'Wick' ? 0.6 : 0.4); }
    }
    if (n >= this.full.length) this.finishTyping();
  }

  finishTyping() {
    this.typing = false;
    this.$txt.innerHTML = esc(this.full);
    const ch = this.line.choices;
    if (ch) {
      this.$ch.innerHTML = '';
      this.choiceEls = ch.map((label, i) => {
        const b = document.createElement('button'); b.className = 'btn' + (i === 0 ? ' focus' : ''); b.textContent = label;
        b.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
        b.addEventListener('click', (e) => { e.stopPropagation(); this.choose(i); });
        this.$ch.appendChild(b); return b;
      });
      this.choiceIdx = 0;
    } else this.$more.classList.remove('hidden');
  }

  choose(i) {
    this.game.audio.sfx('ui');
    this.result = i;
    const ch = this.line;
    if (ch.onChoose) { const extra = ch.onChoose(i); if (Array.isArray(extra)) this.queue.unshift(...extra); }
    this.next();
  }

  advance() {
    if (!this.active) return;
    if (this.typing) { this.finishTyping(); return; }
    if (this.line && this.line.choices) return;
    this.game.audio.sfx('text', null, 0.5);
    this.next();
  }

  onMenu(evt) {
    if (!this.active) return;
    if (this.line && this.line.choices && !this.typing) {
      const n = this.choiceEls.length;
      if (evt === 'left' || evt === 'up') this.choiceIdx = (this.choiceIdx - 1 + n) % n;
      else if (evt === 'right' || evt === 'down') this.choiceIdx = (this.choiceIdx + 1) % n;
      else if (evt === 'confirm') { this.choose(this.choiceIdx); return; }
      else if (evt === 'back') { this.choose(n - 1); return; }
      this.choiceEls.forEach((b, i) => b.classList.toggle('focus', i === this.choiceIdx));
      this.game.audio.sfx('ui');
      return;
    }
    if (evt === 'confirm' || evt === 'back') this.advance();
  }

  close(silent) {
    if (!this.active) return;
    this.active = false;
    this.el.classList.add('hidden'); this.catcher.classList.add('hidden');
    this.game.input.releaseAll();
    this.game.menus.sync();
    const r = this.resolve; this.resolve = null;
    if (r) r(this.result);
  }
}

// End credits roll. From the title it simply returns; after the ending it hands back to free roam.
const ROLL = `
<h1>The Last Lamplighter</h1>
<h3>Rowan, apprentice lamplighter</h3><p>who kept the light going</p>
<h3>Wick</h3><p>who was brave anyway</p>
<h3>Maud</h3><p>Lamplighter of Kettlebrook, forty winters and one more</p>
<h3>The folk of Kettlebrook</h3>
<p>Bram, of Brass &amp; Sundries</p><p>Ines, who reads the stars</p><p>Tobin, fastest feet on the cliff</p>
<p>Hollis the baker, and Saffron</p><p>Old Fenwick, ferryman retired</p><p>Dace of the night watch, poet</p>
<h3>Those who kept to the shadows</h3>
<p>Hushlings · Mothlings · Glass Beetles</p><p>Lampless Sentinels · Wisp Archers · Thornrats</p><p>the Hush Wraith</p>
<h3>Keepers of the Great Lamps</h3>
<p>Old Bellows, of the Kiln Lamp</p><p>Bramblehusk, of the Verdant Lamp</p><p>the Dusk Moth, who wanted the dark</p>
<h3>Made entirely in code</h3>
<p>Every model, texture, melody and sound in this game is generated at runtime.</p>
<p>Rendering by three.js (MIT licence)</p>
<h3>Music</h3>
<p>“Wick and Wire” · “Kettlebrook Morning” · “Kettlebrook by Candle”</p>
<p>“Wide Bracken” · “Moor Under Stars” · “Bellows and Glass”</p>
<p>“Green Under Glass” · “The Spire Breathes” · “Candle Hollow”</p>
<p>“Something in the Smoke” · “Keeper of a Cold Lamp”</p>
<p>“The Moth Who Ate the Dusk” · “First Light Over Kettlebrook”</p>
<h3>&nbsp;</h3>
<p style="font-size:26px;color:#ffe8b0">Thank you for keeping the light.</p>
<div style="height:30vh"></div>`;

export function showCredits(game, fromEnding) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'screen credits';
    el.innerHTML = `<div class="roll">${ROLL}</div><button class="btn skipc">Skip</button>`;
    document.body.appendChild(el);
    const roll = el.querySelector('.roll');
    const prevTheme = game.musicOverride;
    game.musicOverride = 'ending';
    game.audio.music && game.audio.music.play('ending', 1.5);
    let y = window.innerHeight, done = false, last = performance.now();
    const speed = () => (game.settings.reducedMotion ? 40 : 55);
    const finish = () => {
      if (done) return; done = true;
      el.style.transition = 'opacity .8s'; el.style.opacity = '0';
      setTimeout(() => { el.remove(); game.musicOverride = fromEnding ? null : prevTheme; if (!fromEnding && game.titleMode) game.audio.music.play('title', 1.5); resolve(); }, 820);
      game.input.menuHandler = prevHandler;
      game.input.setMode(prevMode);
    };
    const prevHandler = game.input.menuHandler, prevMode = game.input.mode;
    game.input.setMode('menu');
    game.input.menuHandler = (e) => { if (e === 'back' || e === 'confirm') finish(); };
    el.querySelector('.skipc').addEventListener('click', finish);
    const frame = (now) => {
      if (done) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      y -= speed() * dt;
      roll.style.transform = `translateY(${y}px)`;
      if (y < -roll.offsetHeight) { finish(); return; }
      requestAnimationFrame(frame);
    };
    roll.style.top = '0';
    requestAnimationFrame(frame);
  });
}

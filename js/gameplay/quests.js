// Objectives, journal and Wick's hints, all derived from saved flags (so they can never desync).
const MAIN = [
  { done: (f) => f.introDone, title: 'Up the Ember Steps', obj: 'Climb the Ember Steps to Kettlebrook', text: 'The Hush took Maud at the Lookout. Wick says up is safer. Wick is usually right about safer.' },
  { done: (f) => f.metFenwick, title: 'Old Fenwick’s tale', obj: 'Find Old Fenwick by the pond in Kettlebrook', text: 'Old Fenwick knows the old stories. He’ll know what to do about Maud.' },
  { done: (f) => f.gl1, title: 'The Kiln Lamp', obj: 'Relight the Kiln Lamp in the Old Glassworks (north-west moor)', text: 'Take the West Road down to the Brackenmoor, then head north across Bellwether Fields to the Old Glassworks.' },
  { done: (f) => f.gl2, title: 'The Verdant Lamp', obj: 'Relight the Verdant Lamp in the Overgrown Conservatory (south-east)', text: 'With the Kiln Lamp lit, the Deep Hush at the southern ridge gap has gone. Cross Mirewillow Fen to the Conservatory and burn away the thorns over its door.' },
  { done: (f) => f.ending, title: 'The Crown Lamp', obj: 'Climb the Hollow Spire and relight the Crown Lamp (north-east)', text: 'The northern Deep Hush has receded. Cross the Cinderscar to the Hollow Spire. The Dusk Moth waits at the top.' },
];

export class Quests {
  constructor(game) { this.game = game; this.lastObj = ''; }
  get f() { return this.game.state.flags; }

  main() { return MAIN.find((m) => !m.done(this.f)); }

  objective() {
    const g = this.game, f = this.f;
    if (g.titleMode) return '';
    if (g.race && g.race.active) return `Light the village lamps: ${g.race.lit}/6`;
    if (g.grottoRun && g.grottoRun.active) return `Light the crystal candles: ${g.grottoRun.lit}/5`;
    if (g.area && g.area.objective) { const o = g.area.objective(); if (o) return o; }
    const m = this.main();
    if (!m) return f.freeRoamNote ? '' : '';
    return m.obj;
  }

  flash() { this.game.hud.cache.obj = null; this.game.audio.music.stinger('quest'); }

  log() {
    const g = this.game, st = g.state, f = this.f, out = [];
    for (const m of MAIN) { const done = m.done(f); out.push({ title: m.title, text: m.text, done }); if (!done) break; }
    if (f.ending) out.push({ title: 'Dawn over Kettlebrook', text: `The Hush is gone and Maud is herself again. Explore freely — completion ${g.completion()}%.`, done: false });
    if (f.metTobin) out.push({ title: 'Tobin’s Lamp Run', text: 'Flare all six village lamps within 75 seconds. Talk to Tobin to start.', done: st.shards.includes('sh_tobin') });
    if (f.metHollis) out.push({ title: 'Where is Saffron?', text: f.catCarry ? 'Saffron is riding in your coat. Take her home to Hollis’s bakery.' : 'Hollis’s cat wears a glowing collar. Search Bellwether Fields after dark.', done: !!f.catHome });
    if (f.metInes) out.push({ title: 'Fallen stars', text: `Find the twelve Starmotes for Ines (${st.starmotes.length}/12). Gifts at 4, 8 and 12.`, done: st.starmotes.length >= 12 && f.ines12 });
    if (st.visited.grotto) out.push({ title: 'Candle Hollow', text: 'Light all five crystal candles in the hollow before the time runs out.', done: st.shards.includes('sh_grotto') });
    return out;
  }

  hint() {
    const g = this.game, f = this.f, st = g.state, a = g.area;
    if (g.race && g.race.active) return 'Lamps! Flare them! The little ones on posts all around the village. Go go go!';
    if (a && a.hint) { const h = a.hint(); if (h) return h; }
    if (!f.introDone) return 'Up the steps. Light things with a Flare, brighten through the Hush. I’ll be brave. Ish.';
    if (!f.metFenwick) return 'Old Fenwick sits by the pond on the west side of the village. He knows everything. He says so.';
    if (!f.gl1) {
      if (a && a.id === 'village') return 'The West Road leaves the village on the far side from the gate. Then north across the fields!';
      if (a && a.id === 'moor') return st.litPosts.includes('glass') ? 'The Glassworks door is just north of its lamp post.' : 'North-west! The big brick building with the chimney. Follow the old cart track north from the road.';
      return 'The Old Glassworks is in the north-west of the moor.';
    }
    if (!f.gl2) {
      if (a && a.id === 'moor') return st.items.focus ? 'South-east, through the gap in the ridge where the Deep Hush used to be. The Conservatory’s door is all thorns — aim the Focus Lens at them!' : 'South-east, past the fen.';
      return 'The Conservatory is past Mirewillow Fen, in the south-east of the moor.';
    }
    if (!f.ending) return a && a.id === 'moor' ? 'North-east, through the northern ridge gap, across the Cinderscar. The Spire is the tall dark thing. The very tall, very dark thing.' : 'The Hollow Spire is in the north-east of the moor.';
    const left = 12 - st.starmotes.length;
    if (left) return `Everything’s so bright now! There are still ${left} Starmotes out there. Ines would love them.`;
    if (st.shards.length < 4) return 'I can feel an Ember Shard somewhere we haven’t found yet…';
    return 'We did it, Rowan. All of it. Can we have cocoa now?';
  }

  tick() {
    const o = this.objective();
    if (o !== this.lastObj) { if (this.lastObj && o) this.game.audio.music.stinger('quest'); this.lastObj = o; }
  }
}

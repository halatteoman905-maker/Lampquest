// Kettlebrook's people: appearance specs and progress-aware dialogue. All writing is original.
import { STARMOTES, INES_REWARDS } from './items.js';

export const NPCS = {
  bram: { name: 'Bram', spec: { scale: 1.12, hipY: 0.5, torsoH: 0.5, torsoW: 0.62, headR: 0.25, coat: 0x6a4a30, apron: 0xd8c8a0, sleeve: 0x5a3e28, beard: 0x8a5a30, hair: 0x8a5a30, skin: 0xe0b090, nose: true, pants: 0x3a3030, boots: 0x3a2618, belt: 0x2a1a10, glasses: 0xd3a23c } },
  ines: { name: 'Ines', spec: { scale: 1.0, hipY: 0.48, torsoH: 0.44, torsoW: 0.4, headR: 0.24, coat: 0x2a3060, coatLen: 0.35, sleeve: 0x24284e, hair: 0x1a1420, longHair: true, skin: 0xc89870, glasses: 0xc0c0d0, hat: 'witch', hatColor: 0x2a3060, hatBand: 0xd3a23c, buttons: 0xd8d0f0, pants: 0x20203a, boots: 0x201820 } },
  tobin: { name: 'Tobin', spec: { scale: 0.78, hipY: 0.4, torsoH: 0.36, torsoW: 0.4, headR: 0.25, coat: 0xd06a2a, sleeve: 0xb85a22, hair: 0xe0b040, skin: 0xf0c8a0, scarf: 0x3a7ad0, pants: 0x4a5a7a, boots: 0x5a3a20, hat: 'cap', hatColor: 0x3a7ad0 } },
  hollis: { name: 'Hollis', spec: { scale: 1.05, hipY: 0.46, torsoH: 0.5, torsoW: 0.58, headR: 0.25, coat: 0xe8dcc0, apron: 0xf8f0e0, sleeve: 0xd8ccb0, hair: 0xa04a28, bun: true, skin: 0xf0c098, hat: 'chef', hatColor: 0xffffff, pants: 0x7a5a4a, boots: 0x4a3020 } },
  fenwick: { name: 'Old Fenwick', spec: { scale: 0.98, hipY: 0.44, torsoH: 0.44, torsoW: 0.46, headR: 0.24, coat: 0x3a5a5a, coatLen: 0.3, sleeve: 0x324e4e, beard: 0xe8e8e0, hair: 0xe8e8e0, skin: 0xd8a888, nose: true, hat: 'tophat', hatColor: 0x2a2a30, hatBand: 0x6a3a2a, scarf: 0x8a2a2a, pants: 0x2a2a30, boots: 0x2a1a10 } },
  dace: { name: 'Dace', spec: { scale: 1.08, hipY: 0.5, torsoH: 0.46, torsoW: 0.44, headR: 0.23, coat: 0x4a4a6a, sleeve: 0x3e3e5a, collar: 0xd3a23c, buttons: 0xd3a23c, belt: 0x2a2020, hair: 0x2a1a10, skin: 0xb88a68, hat: 'helmet', hatColor: 0x7a7a88, pants: 0x30303a, boots: 0x2a2020 } },
  maud: { name: 'Maud', spec: { scale: 0.98, hipY: 0.44, torsoH: 0.44, torsoW: 0.48, headR: 0.25, coat: 0x2a6a6a, coatLen: 0.32, sleeve: 0x245a5a, cuff: 0xd3a23c, buttons: 0xd3a23c, hair: 0xd8d8d8, bun: true, skin: 0xe0b498, nose: true, glasses: 0xd3a23c, scarf: 0x8a3a3a, pants: 0x3a3448, boots: 0x4a3020, hat: 'cap', hatColor: 0x2f4a48, glove: 0x6a4a2a } },
};

export const stage = (st) => (st.flags.ending ? 3 : st.flags.gl2 ? 2 : st.flags.gl1 ? 1 : 0);

// Returns { lines, after } for the NPC; `after` runs once the dialogue box closes.
export function talk(id, game) {
  const st = game.state, f = st.flags, s = stage(st);
  const L = (who, text, extra) => ({ who, text, ...extra });
  switch (id) {
    case 'bram': {
      const intro = !f.metBram;
      f.metBram = true;
      const greet = intro
        ? [L('Bram', 'Rowan. Dace told me. About Maud.'), L('Bram', 'We carried her up to the square, so she can keep an eye on the lot of us. She’d hate that. She’d also hate you going out there with half a lantern.'), L('Bram', 'So. Shop’s open. Prices are fair. Fair-ish. Fairly fair.')]
        : [[L('Bram', 'Back again? Must be my brass-tastic selection.')], [L('Bram', 'The Kiln Lamp’s burning! Lit up my whole stock last night. Made the dust look expensive.')], [L('Bram', 'Two Great Lamps lit. Moor’s getting so bright, folk might actually visit. Bad for my nerves, good for business.')], [L('Bram', 'Maud came in this morning, bought nothing, and told me my prices were a crime. She’s back to normal, then.')]][s];
      let shop = false;
      return {
        lines: [...greet, L('Bram', 'What’ll it be?', { choices: ['Browse the shop', 'Just saying hello'], onChoose: (i) => { shop = i === 0; return i === 1 ? [L('Bram', 'Hello yourself. Mind the door, it sticks. Like my prices.')] : null; } })],
        after: async () => { if (shop) await game.openShop(); },
      };
    }
    case 'ines': {
      const n = st.starmotes.length;
      const lines = [];
      if (!f.metInes) {
        f.metInes = true;
        lines.push(L('Ines', 'Oh! A lamplighter. You smell of oil and courage. Mostly oil.'), L('Ines', 'When the Hush rolled in, it swallowed some of the stars. The little ones fell. I’ve been counting the gaps: twelve.'), L('Ines', 'They’re called Starmotes. They hum, very softly, like a kettle thinking about boiling. Some are shy and only come out if you creep.'), L('Ines', 'Bring them to me and I’ll trade you things worth having. Four for a bottle, eight for a chime, twelve for something that will make you look like the sky.'));
      }
      const pending = INES_REWARDS.filter((r) => n >= r.at && !f['ines' + r.at]);
      const gifts = [];
      for (const r of pending) {
        f['ines' + r.at] = true; gifts.push(r);
        lines.push(L('Ines', `${n >= 12 && r.at === 12 ? 'All twelve! The sky is whole again — or the bottom corner of it is.' : `That makes ${n}. The sky feels lighter already.`} Here — take this: ${r.name}.`));
      }
      if (!pending.length && f.metInes && lines.length === 0) {
        const left = 12 - n;
        const next = INES_REWARDS.find((r) => n < r.at);
        lines.push(L('Ines', left === 0 ? 'Every star accounted for. I sleep so well now. Mostly in the daytime, but still.' : `You have found ${n} of the twelve. ${next ? `Bring me ${next.at - n} more and the ${next.name.toLowerCase()} is yours.` : ''}`));
        const unfound = STARMOTES.filter((m) => !st.starmotes.includes(m.id) && st.visited[m.area]);
        if (unfound.length) lines.push(L('Ines', `The stars whisper: “${unfound[0].hint}” In ${unfound[0].region}. Or possibly that’s my tea.`));
        else if (left) lines.push(L('Ines', 'The rest are hiding somewhere you haven’t been yet. Go and be somewhere new.'));
      }
      if (s === 3 && n < 12) lines.push(L('Ines', 'Real dawn. I’d forgotten it was this pink.'));
      return {
        lines,
        after: async () => {
          for (const r of gifts) {
            if (r.id === 'slot3') { st.tonicSlots = 3; st.tonics.push(true); await game.itemCard({ icon: 'tonic', title: 'Third Tonic Bottle', text: 'A third bottle for your belt, already filled.' }); }
            if (r.id === 'radar') { st.items.radar = true; await game.itemCard({ icon: 'radar', title: 'Starmote Chime', text: 'Ines’s tuning fork. It hums in the HUD whenever a Starmote is still hidden in the area you are in.' }); }
            if (r.id === 'nightsky') { if (!st.coats.includes('nightsky')) st.coats.push('nightsky'); st.coat = 'nightsky'; game.player.setCoat('nightsky'); await game.itemCard({ icon: 'coat', title: 'Night-Sky Coat', text: 'Stitched with real starlight. Change coats any time from the Items tab.' }); }
          }
        },
      };
    }
    case 'tobin': {
      if (game.race && game.race.active) return { lines: [L('Tobin', 'Why are you TALKING? Run! RUN!')] };
      const won = st.shards.includes('sh_tobin');
      let go = false;
      const lines = !f.metTobin
        ? [L('Tobin', 'You’re the lamplighter now? You? You’re barely taller than me!'), L('Tobin', 'Bet you can’t light all six lamps round the village before I count to seventy-five. Flare each one. I’m very fast at counting.')]
        : won ? [L('Tobin', 'Okay, you’re fast. Rematch? I’ve been practising counting slower. No — faster.')] : [L('Tobin', 'Back for another go? Six lamps, seventy-five seconds.')];
      f.metTobin = true;
      lines.push(L('Tobin', 'Ready?', { choices: ['Race!', 'Not now'], onChoose: (i) => { go = i === 0; return [L('Tobin', go ? 'Three, two, one — GO!' : 'Scared of a little counting, huh?')]; } }));
      return { lines, after: () => { if (go) game.startTobinRace(); } };
    }
    case 'hollis': {
      const lines = [];
      if (f.catCarry && !st.shards.includes('sh_cat')) {
        f.catCarry = false; f.catHome = true;
        lines.push(L('Hollis', 'SAFFRON! Oh, you horrible beautiful creature. Where have you BEEN?'), L('Hollis', 'Rowan, I could kiss you. I won’t, you’re covered in moor. Take this — I found it in the flour sack after the Hush came. It’s warm. I think it’s meant for you.'));
        return { lines, after: async () => { await game.giveShard('sh_cat'); } };
      }
      if (!f.metHollis) {
        f.metHollis = true;
        lines.push(L('Hollis', 'Rowan! Oh, pet. I’m so sorry about Maud. Have a bun. Have two. Eat them both, you’re growing.'));
      }
      if (!f.catHome) lines.push(L('Hollis', 'And now Saffron’s gone too — she chased a moth out of the window and never came back. She wears a collar that glows in the dark. You’d only see it at night.'), L('Hollis', 'She loves the bracken in the fields past the West Road. If you see a little light that purrs, that’s her.'));
      else lines.push([L('Hollis', 'Saffron hasn\u2019t left the warm oven since. Can\u2019t say I blame her.'), L('Hollis', 'The Kiln Lamp\u2019s back! I swear my loaves rise faster.'), L('Hollis', 'Two lamps! I baked a lamp-shaped loaf. It came out lamp-shaped. Mostly.'), L('Hollis', 'Dawn bread! First dawn bread in a year. Here, it\u2019s still warm.')][s]);
      return { lines, after: () => { if (st.tonics.some((t) => !t)) { const i = st.tonics.indexOf(false); st.tonics[i] = true; game.hud.toast('Hollis refilled a tonic bottle'); game.audio.sfx('tonic'); } } };
    }
    case 'fenwick': {
      if (!f.metFenwick) {
        f.metFenwick = true;
        return {
          lines: [
            L('Old Fenwick', 'Sit, sit. You look like a lantern that’s been blown on. I know what happened to Maud.'),
            L('Old Fenwick', 'Long ago, three Great Lamps kept the Brackenmoor bright, and the Wardens tended them: the Kiln Lamp atop the Old Glassworks, the Verdant Lamp under the Conservatory’s glass, and the Crown Lamp on the Hollow Spire.'),
            L('Old Fenwick', 'Then the Hush came. Not a storm — a quiet. It crept in and put the lamps out one by one, and the Wardens with them. Only our little road lamps were left, and Maud kept those going alone.'),
            L('Old Fenwick', 'The thing that leads the Hush is a great moth. She eats dusk and wants it to last forever. Every Great Lamp she put out let her keep a little more of the night.'),
            L('Wick', 'A m-moth? Like, a big one? How big? Bigger than me? Everything is bigger than me.'),
            L('Old Fenwick', 'Relight the three Great Lamps and dawn comes back. And whatever the Hush took — maybe it gives it back too.'),
            L('Old Fenwick', 'Start with the Kiln Lamp: down the West Road, then north across the fields to the Old Glassworks. The Deep Hush past the ridge won’t budge for anything smaller.'),
          ],
          after: () => game.quests && game.quests.flash(),
        };
      }
      const tales = [
        [L('Old Fenwick', 'The Glassworks made lenses for the Wardens. Glass that could hold light and bend it. There may be one still in there, if the Hush hasn’t eaten it.'), L('Old Fenwick', 'And if you meet a beetle made of glass: don’t hit its back. Flip it. Hooks are good for flipping.')],
        [L('Old Fenwick', 'You did it! I saw the Kiln Lamp from the pond. The Deep Hush past Mirewillow Fen will have gone thin now.'), L('Old Fenwick', 'The Conservatory is south-east, past the fen. Thorns grow over its door. A sharp light ought to burn them.')],
        [L('Old Fenwick', 'Two lamps. The Cinderscar is open to you now, and the Hollow Spire stands at its end.'), L('Old Fenwick', 'The Spire was the Wardens’ watchtower. Its eye-lamps still sweep the halls. Keep to the dark when they look your way.')],
        [L('Old Fenwick', 'I ferried folk across that pond for fifty years and never once saw a sunrise like that one.'), L('Old Fenwick', 'Go on, then. The moor is yours now. Go and see all of it.')],
      ][s];
      return { lines: tales };
    }
    case 'dace': {
      const poems = [
        'The Hush came in like a quiet guest / and sat on every chair. / It didn’t eat, it didn’t speak, / it only took the air.',
        'One lamp is lit upon the hill, / one candle in the dark. / I used to think that wasn’t much. / I hadn’t seen the spark.',
        'Two lamps burn and the night grows thin, / like porridge left too long. / That’s not a good line. I’ll work on it. / The feeling isn’t wrong.',
        'The sun came up on Kettlebrook / and nobody knew what to say. / So Maud said “Well, then. Breakfast.” / And that was the start of the day.',
      ];
      const first = !f.metDace;
      f.metDace = true;
      const lines = first
        ? [L('Dace', 'HALT! Who goes — oh. Rowan. Sorry. Everything’s a monster after dark. Even the hedges. Especially the hedges.'), L('Dace', 'Bram and I carried Maud up to the square. She’s… she’s not cold, you know. Just quiet.'), L('Dace', 'I wrote something about it. Do you want to hear it? You don’t have to.', { choices: ['Go on', 'Maybe later'], onChoose: (i) => [L('Dace', i === 0 ? poems[0] : 'Right. Of course. It’s not very good anyway. It is a little bit good.')] })]
        : [L('Dace', 'Still standing watch. New poem, if you want it?', { choices: ['Go on', 'Maybe later'], onChoose: (i) => [L('Dace', i === 0 ? poems[s] : 'I’ll keep polishing it. Like a helmet. A word-helmet.')] })];
      return { lines };
    }
    case 'maud': {
      if (s === 3) return { lines: [L('Maud', 'There you are. Took your time.'), L('Maud', '…That’s what I’m meant to say. What I mean is: I heard every lamp you lit. Every one. Even in there, in the quiet.'), L('Maud', 'Proud of you, Rowan. Now go on — the moor won’t light itself. Oh. Wait. It will now, won’t it.')] };
      return { lines: [L('', 'Maud stands grey and still, one hand raised toward the moor, her mouth open mid-word.'), L('Wick', s === 0 ? 'She was saying “go”. I think. Or “no”. …I’m choosing “go”.' : s === 1 ? 'Her hand’s a bit warmer than yesterday. I checked. Don’t tell her I checked.' : 'One more lamp, Maud. Just one more.')] };
    }
  }
  return { lines: [] };
}

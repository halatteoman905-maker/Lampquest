// Original soundtrack for The Last Lamplighter, written as compact scale-degree scores.
// Degrees are 0-based within the theme's scale (7 = octave). Chords are triads built on a degree.
// Melody tokens are "degree:beats" ("." = rest). Drum voices: k kick, d frame drum, s shaker, t tick, c cymbal swell.

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
};

export const THEMES = {
  // "Wick and Wire" — a lilting waltz on music box over plucked strings
  title: {
    bpm: 84, key: 62, scale: 'major', beats: 3, vol: 0.9,
    chords: [0, 4, 5, 3, 0, 4, 3, 4],
    layers: [
      { type: 'pad', vel: 0.45 },
      { type: 'arp', inst: 'pluck', pattern: '012121', step: 0.5, vel: 0.35, oct: -1 },
      { type: 'bass', rhythm: 'x.....', step: 0.5, vel: 0.4 },
      { type: 'melody', inst: 'musicbox', vel: 0.6, oct: 1, notes: '4:2 2:1 | 1:1 4:1 6:1 | 7:2 5:1 | 3:3 | 4:1 7:1 9:1 | 8:2 6:1 | 5:1 3:1 2:1 | 1:3' },
    ],
  },
  // "The Dusk Before" — opening and tutorial, hushed minor variant of the title motif
  intro: {
    bpm: 72, key: 59, scale: 'minor', beats: 3, vol: 0.85,
    chords: [0, 5, 2, 6, 0, 5, 3, 4],
    layers: [
      { type: 'pad', vel: 0.5 },
      { type: 'arp', inst: 'harp', pattern: '0.2.1.', step: 0.5, vel: 0.25, oct: -1 },
      { type: 'melody', inst: 'musicbox', vel: 0.5, oct: 1, notes: '4:2 2:1 | 2:1 0:1 2:1 | 4:3 | 1:1 3:1 4:1 | 4:1 7:1 6:1 | 5:2 4:1 | 3:1 2:1 0:1 | 1:3' },
    ],
  },
  // "Kettlebrook Morning" — bright folk reel with flute and frame drum
  village_day: {
    bpm: 112, key: 67, scale: 'major', beats: 4, vol: 0.8,
    chords: [0, 3, 4, 0, 5, 3, 4, 4],
    layers: [
      { type: 'pad', vel: 0.25 },
      { type: 'arp', inst: 'pluck', pattern: '0.2.1.2.', step: 0.5, vel: 0.4, oct: -1 },
      { type: 'bass', rhythm: 'x...o...', step: 0.5, vel: 0.45 },
      { type: 'drums', step: 0.25, vel: 0.6, pattern: { k: 'x.......x.......', d: '....x.......x..x', s: 'x.x.x.x.x.x.x.x.' } },
      { type: 'melody', inst: 'flute', vel: 0.55, oct: 0, notes: '0:1 2:1 4:1.5 2:0.5 | 3:1 5:1 7:1 5:1 | 4:1.5 3:0.5 1:1 4:1 | 2:2 0:2 | 5:1 4:1 2:1 4:1 | 3:1 2:1 0:1 3:1 | 1:1 4:1 6:1 4:1 | 4:3 .:1' },
    ],
  },
  // "Kettlebrook by Candle" — slow music box lullaby
  village_night: {
    bpm: 66, key: 64, scale: 'minor', beats: 4, vol: 0.8,
    chords: [0, 5, 2, 6, 0, 5, 3, 4],
    layers: [
      { type: 'pad', vel: 0.4 },
      { type: 'arp', inst: 'harp', pattern: '0..1..2.', step: 0.5, vel: 0.22, oct: -1 },
      { type: 'melody', inst: 'musicbox', vel: 0.55, oct: 1, notes: '4:2 7:2 | 7:1 6:1 4:2 | 4:2 2:2 | 3:2 1:2 | 2:1 4:1 7:2 | 9:2 7:1 5:1 | 7:1 5:1 3:2 | 4:4' },
    ],
  },
  // "Wide Bracken" — open-air travelling tune
  moor_day: {
    bpm: 96, key: 62, scale: 'mixolydian', beats: 4, vol: 0.8,
    chords: [0, 6, 3, 0, 0, 6, 4, 6],
    layers: [
      { type: 'pad', vel: 0.35 },
      { type: 'arp', inst: 'pluck', pattern: '0.1.2.1.', step: 0.5, vel: 0.33, oct: -1 },
      { type: 'bass', rhythm: 'x.....o.', step: 0.5, vel: 0.4 },
      { type: 'drums', step: 0.25, vel: 0.5, pattern: { d: '....x.......x...', s: '..x...x...x...x.' } },
      { type: 'melody', inst: 'flute', vel: 0.5, oct: 0, notes: '4:1.5 2:0.5 4:1 7:1 | 8:2 6:1 5:1 | 7:1 5:1 3:2 | 4:4 | 2:1 4:1 7:1.5 8:0.5 | 10:2 8:1 6:1 | 8:1.5 7:0.5 6:1 4:1 | 6:2 8:2' },
    ],
  },
  // "Moor Under Stars" — sparse, wary, wide reverb
  moor_night: {
    bpm: 72, key: 57, scale: 'minor', beats: 4, vol: 0.75, reverb: 0.55,
    chords: [0, 5, 3, 4, 0, 5, 6, 4],
    layers: [
      { type: 'pad', vel: 0.5 },
      { type: 'arp', inst: 'harp', pattern: '0...2...', step: 0.5, vel: 0.22, oct: 0 },
      { type: 'bass', rhythm: 'x.......', step: 0.5, vel: 0.35 },
      { type: 'melody', inst: 'musicbox', vel: 0.45, oct: 1, notes: '4:3 .:1 | 7:2 5:2 | 3:1 5:1 7:2 | 6:4 | 2:2 4:2 | 7:1 9:1 8:2 | 8:2 6:2 | 4:4' },
    ],
  },
  // "Bellows and Glass" — clanking pulse, harmonic minor
  glassworks: {
    bpm: 88, key: 62, scale: 'harmonic', beats: 4, vol: 0.8,
    chords: [0, 0, 5, 4, 0, 3, 5, 4],
    layers: [
      { type: 'pad', vel: 0.35 },
      { type: 'arp', inst: 'musicbox', pattern: '0.2.4.2.', step: 0.5, vel: 0.22, oct: 1 },
      { type: 'bass', rhythm: 'x.x.....', step: 0.5, vel: 0.45 },
      { type: 'drums', step: 0.25, vel: 0.55, pattern: { t: 'x..x..x.x..x..x.', k: 'x.......x.......' } },
      { type: 'melody', inst: 'lead', vel: 0.35, oct: 0, notes: '0:1 2:1 4:2 | 5:1 4:1 2:1 1:1 | 2:2 0:2 | 6:3 .:1 | 7:1 6:1 7:1 9:1 | 8:2 7:1 5:1 | 4:1 5:1 7:2 | 6:2 4:2' },
    ],
  },
  // "Green Under Glass" — lydian, harp and flute, airy
  conservatory: {
    bpm: 100, key: 65, scale: 'lydian', beats: 4, vol: 0.8,
    chords: [0, 1, 5, 4, 0, 1, 5, 1],
    layers: [
      { type: 'pad', vel: 0.4 },
      { type: 'arp', inst: 'harp', pattern: '0.1.2.4.', step: 0.5, vel: 0.33, oct: 0 },
      { type: 'bass', rhythm: 'x...x.o.', step: 0.5, vel: 0.35 },
      { type: 'drums', step: 0.25, vel: 0.4, pattern: { s: '..x...x...x...x.', d: 'x.......x..x....' } },
      { type: 'melody', inst: 'flute', vel: 0.48, oct: 0, notes: '4:1 2:1 0:2 | 3:1.5 5:0.5 8:2 | 7:1 5:1 4:1 2:1 | 6:4 | 2:1 4:1 7:2 | 8:1 7:1 5:1 3:1 | 4:1 5:1 7:2 | 8:3 .:1' },
    ],
  },
  // "The Spire Breathes" — phrygian drone with distant bells
  spire: {
    bpm: 76, key: 61, scale: 'phrygian', beats: 4, vol: 0.85, reverb: 0.6,
    chords: [0, 1, 0, 6, 0, 1, 5, 1],
    layers: [
      { type: 'pad', vel: 0.55 },
      { type: 'bass', rhythm: 'x.......', step: 0.5, vel: 0.45 },
      { type: 'drums', step: 0.25, vel: 0.5, pattern: { k: 'x.......x.....x.', c: '...............x' } },
      { type: 'melody', inst: 'bell', vel: 0.42, oct: 1, notes: '4:2 .:2 | 5:2 3:2 | 2:1 1:1 0:2 | 1:4 | 7:2 4:2 | 8:2 5:2 | 7:1 5:1 2:2 | 3:2 1:2' },
    ],
  },
  // "Candle Hollow" — the hidden grotto, glassy and calm
  grotto: {
    bpm: 70, key: 64, scale: 'major', beats: 4, vol: 0.8, reverb: 0.7,
    chords: [0, 3, 0, 4, 5, 3, 1, 4],
    layers: [
      { type: 'pad', vel: 0.35 },
      { type: 'arp', inst: 'harp', pattern: '0.1.2.1.', step: 0.5, vel: 0.25, oct: 0 },
      { type: 'melody', inst: 'bell', vel: 0.4, oct: 1, notes: '4:2 2:2 | 5:2 7:2 | 9:2 7:1 4:1 | 6:4 | 5:1 7:1 9:2 | 8:2 7:2 | 5:2 3:2 | 4:2 1:2' },
    ],
  },
  // "Something in the Smoke" — mini-boss
  miniboss: {
    bpm: 132, key: 64, scale: 'harmonic', beats: 4, vol: 0.85,
    chords: [0, 0, 5, 4, 0, 0, 3, 4],
    layers: [
      { type: 'pad', vel: 0.3 },
      { type: 'arp', inst: 'pluck', pattern: '01210121', step: 0.25, vel: 0.28, oct: -1 },
      { type: 'bass', rhythm: 'xx.xx.x.', step: 0.5, vel: 0.5 },
      { type: 'drums', step: 0.25, vel: 0.65, pattern: { k: 'x...x...x...x.x.', d: '....x.......x...', s: 'xxxxxxxxxxxxxxxx' } },
      { type: 'melody', inst: 'lead', vel: 0.4, oct: 0, notes: '4:1 4:0.5 5:0.5 4:1 2:1 | 0:1 2:1 4:1 7:1 | 7:1.5 6:0.5 5:1 4:1 | 6:2 4:2 | 7:1 7:0.5 8:0.5 7:1 4:1 | 2:1 4:1 7:1 9:1 | 8:1 7:1 5:1 3:1 | 6:3 .:1' },
    ],
  },
  // "Keeper of a Cold Lamp" — dungeon bosses
  boss: {
    bpm: 140, key: 62, scale: 'harmonic', beats: 4, vol: 0.9,
    chords: [0, 5, 3, 4, 0, 5, 3, 4],
    layers: [
      { type: 'pad', vel: 0.35 },
      { type: 'arp', inst: 'pluck', pattern: '02120212', step: 0.25, vel: 0.25, oct: -1 },
      { type: 'bass', rhythm: 'x.xxx.x.', step: 0.5, vel: 0.55 },
      { type: 'drums', step: 0.25, vel: 0.7, pattern: { k: 'x..x..x.x..x..x.', d: '....X.......X...', s: 'x.x.x.x.x.x.x.x.', c: '...............x' } },
      { type: 'melody', inst: 'lead', vel: 0.42, oct: 0, notes: '0:0.5 0:0.5 2:0.5 4:0.5 7:2 | 7:0.5 5:0.5 4:0.5 2:0.5 5:2 | 3:1 5:1 7:1 8:1 | 6:2 4:2 | 9:1 8:1 7:1 4:1 | 5:1 7:1 9:1 12:1 | 10:1.5 9:0.5 8:1 7:1 | 6:2 4:1 6:1' },
    ],
  },
  // "The Moth Who Ate the Dusk" — final battle
  finalboss: {
    bpm: 150, key: 60, scale: 'harmonic', beats: 4, vol: 0.95,
    chords: [0, 0, 5, 5, 3, 3, 4, 4],
    layers: [
      { type: 'pad', vel: 0.45 },
      { type: 'arp', inst: 'pluck', pattern: '0121', step: 0.25, vel: 0.28, oct: -1 },
      { type: 'arp', inst: 'bell', pattern: '4.......', step: 0.5, vel: 0.2, oct: 1 },
      { type: 'bass', rhythm: 'xxx.xx.x', step: 0.5, vel: 0.55 },
      { type: 'drums', step: 0.25, vel: 0.75, pattern: { k: 'x.x...x.x.x...x.', d: '....X.......X.X.', s: 'xxxxxxxxxxxxxxxx', c: 'x...............' } },
      { type: 'melody', inst: 'lead', vel: 0.45, oct: 0, notes: '0:1.5 4:0.5 7:2 | 8:1 7:1 6:1 7:1 | 9:1.5 7:0.5 5:2 | 4:1 5:1 7:2 | 10:1.5 9:0.5 7:1 5:1 | 3:2 5:2 | 6:1 8:1 11:2 | 13:1 11:1 8:1 6:1' },
    ],
  },
  // "First Light Over Kettlebrook" — ending and credits, warm reprise of the title waltz motif
  ending: {
    bpm: 76, key: 60, scale: 'major', beats: 4, vol: 0.9,
    chords: [0, 4, 5, 3, 0, 4, 3, 4],
    layers: [
      { type: 'pad', vel: 0.45 },
      { type: 'arp', inst: 'harp', pattern: '0.1.2.1.', step: 0.5, vel: 0.3, oct: 0 },
      { type: 'bass', rhythm: 'x.......', step: 0.5, vel: 0.4 },
      { type: 'drums', step: 0.25, vel: 0.35, pattern: { d: '........x.......' } },
      { type: 'melody', inst: 'flute', vel: 0.5, oct: 0, notes: '4:2 2:2 | 1:1 4:1 6:2 | 7:3 5:1 | 3:4 | 4:1 7:1 9:2 | 8:3 6:1 | 5:1 3:1 2:2 | 1:4' },
    ],
  },
};

// Stingers: notes are [seconds, semitones above root, instrument, beats-at-120bpm]
export const STINGERS = {
  item: { root: 72, dur: 1.8, notes: [[0, 0, 'pluck'], [0.12, 4, 'pluck'], [0.24, 7, 'pluck'], [0.36, 12, 'bell', 2], [0.36, 0, 'flute', 2]] },
  key: { root: 76, dur: 0.9, notes: [[0, 0, 'musicbox'], [0.1, 7, 'musicbox'], [0.2, 12, 'bell']] },
  secret: { root: 67, dur: 1.4, notes: [[0, 0, 'musicbox'], [0.12, 6, 'musicbox'], [0.24, 11, 'musicbox'], [0.36, 16, 'bell']] },
  solved: { root: 72, dur: 1.2, notes: [[0, 0, 'harp'], [0.14, 7, 'harp'], [0.28, 12, 'harp'], [0.28, 16, 'bell']] },
  lamp: { root: 64, dur: 2.2, notes: [[0, 0, 'bell'], [0.25, 7, 'bell'], [0.5, 12, 'bell'], [0.5, 4, 'harp']] },
  death: { root: 60, dur: 1.8, notes: [[0, 7, 'flute', 1], [0.3, 3, 'flute', 1], [0.6, 0, 'flute', 1.5], [0.6, -12, 'bass', 2]] },
  victory: { root: 67, dur: 2.4, notes: [[0, 0, 'pluck'], [0.15, 4, 'pluck'], [0.3, 7, 'pluck'], [0.45, 12, 'pluck'], [0.75, 11, 'flute', 0.5], [0.9, 12, 'flute', 3], [0.9, 12, 'bell'], [0.9, -12, 'bass', 3]] },
  shard: { root: 69, dur: 1.6, notes: [[0, 0, 'harp'], [0.1, 4, 'harp'], [0.2, 7, 'harp'], [0.3, 11, 'harp'], [0.4, 14, 'bell']] },
  starmote: { root: 72, dur: 1.0, notes: [[0, 12, 'musicbox'], [0.08, 19, 'musicbox'], [0.16, 24, 'bell']] },
  discover: { root: 69, dur: 1.8, notes: [[0, 0, 'flute', 1.2], [0.3, 7, 'flute', 1.2], [0.6, 5, 'flute', 2.4], [0, -12, 'bass', 3]] },
  quest: { root: 72, dur: 0.6, notes: [[0, 7, 'musicbox'], [0.1, 12, 'musicbox']] },
  greatlamp: { root: 60, dur: 3.6, notes: [[0, 0, 'bell'], [0.4, 4, 'bell'], [0.8, 7, 'bell'], [1.2, 12, 'bell'], [1.2, 0, 'flute', 4], [1.2, 7, 'flute', 4], [1.2, -12, 'bass', 4]] },
  danger: { root: 52, dur: 1.2, notes: [[0, 0, 'bass', 1], [0, 1, 'lead', 1], [0.25, 6, 'lead', 1.5]] },
};

// Which theme plays where (area music may depend on time of day)
export function themeFor(game) {
  const a = game.area; if (!a) return null;
  if (game.musicOverride) return game.musicOverride;
  if (game.titleMode) return 'title';
  const m = a.music ?? a.def.music;
  if (typeof m === 'function') return m(game);
  if (m) return m;
  const night = game.daynight.isNight();
  if (a.id === 'village') return night ? 'village_night' : 'village_day';
  if (a.outdoor) return night ? 'moor_night' : 'moor_day';
  return null;
}

// Item, collectible and shop definitions (all original).
export const ITEMS = {
  lantern: { name: "Maud's Lantern", icon: 'lantern', desc: 'Grandmother Maud’s brass lantern, with Wick living inside. Hold to brighten and push back the Hush. Tap to Flare — it stuns, scatters moths, and if timed just as a blow lands, turns it aside.' },
  focus: { name: 'Focus Lens', icon: 'lens', desc: 'A lens ground from old kiln glass. Aim it to throw a narrow beam that lights far wicks, wakes light-switches and bounces off mirrors.' },
  bloom: { name: 'Bloom Lens', icon: 'bloom', desc: 'A green lens grown, not made. Its light makes sprout-seeds burst into bridges, vines, bounce-pods and shield-flowers.' },
  radar: { name: 'Starmote Chime', icon: 'radar', desc: 'Ines’s tuning fork. It hums when a Starmote is still hidden in the area you are in.' },
  tonic: { name: 'Honeybark Tonic', icon: 'tonic', desc: 'Hollis’s tonic of honey, bark and something warm. Restores three embers. Refill at Bram’s shop.' },
  flask: { name: 'Oil Flask', icon: 'flask', desc: 'Holds the lantern’s oil. Bram can fit a larger reservoir.' },
  key: { name: 'Rust Key', icon: 'key', desc: 'Opens one rusted door in the dungeon where it was found.' },
  seal: { name: 'Warden Seal', icon: 'seal', desc: 'The old Lamp Wardens’ seal. Opens the great door before a Great Lamp.' },
  chart: { name: 'Survey Chart', icon: 'chart', desc: 'A Warden’s survey of this place: every room, and where the chests hide.' },
};

export const COATS = {
  teal: { name: 'Lamplighter Teal', desc: 'Rowan’s everyday coat.', price: 0 },
  russet: { name: 'Russet Dye', desc: 'Warm as a kiln brick.', price: 30 },
  moss: { name: 'Moss Dye', desc: 'Bracken-green, good for sneaking.', price: 30 },
  plum: { name: 'Plum Dye', desc: 'Deep plum, like the hour after dusk.', price: 30 },
  nightsky: { name: 'Night-Sky Coat', desc: 'Stitched with real starlight. A gift from Ines.', price: -1 },
};

export const FLASK_LEVELS = [100, 140, 180];

// Shop stock at Bram's Brass & Sundries. `when` gates availability.
export const SHOP = [
  { id: 'tonic', name: 'Tonic refill', desc: 'Refill one empty tonic bottle.', price: 15 },
  { id: 'oil', name: 'Lamp oil', desc: 'Top up the lantern to full.', price: 5 },
  { id: 'flask1', name: 'Flask Reservoir I', desc: 'Lantern holds 140 oil.', price: 50 },
  { id: 'flask2', name: 'Flask Reservoir II', desc: 'Lantern holds 180 oil.', price: 100 },
  { id: 'russet', name: 'Russet coat dye', desc: COATS.russet.desc, price: 30 },
  { id: 'moss', name: 'Moss coat dye', desc: COATS.moss.desc, price: 30 },
  { id: 'plum', name: 'Plum coat dye', desc: COATS.plum.desc, price: 30 },
];

// 12 Starmotes. `area` is where it lives; `hint` is shown in the Collectibles tab once the area is visited.
export const STARMOTES = [
  { id: 'sm_steps', area: 'lookout', region: 'Ember Steps', hint: 'Above the lookout, where the old bell hangs.' },
  { id: 'sm_bakery', area: 'village', region: 'Kettlebrook', hint: 'On a warm roof that smells of bread.' },
  { id: 'sm_well', area: 'village', region: 'Kettlebrook', hint: 'Down the old well. It shies from footsteps — sneak.' },
  { id: 'sm_observe', area: 'village', region: 'Kettlebrook', hint: 'Only shows itself above the observatory after dark.' },
  { id: 'sm_windmill', area: 'moor', region: 'Brackenmoor Fields', hint: 'Under the broken windmill. Creep up on it.' },
  { id: 'sm_fen', area: 'moor', region: 'Lantern Fen', hint: 'At the top of the sunken watchtower.' },
  { id: 'sm_cinder', area: 'moor', region: 'Cinderscar', hint: 'On the highest of the scorched ridges.' },
  { id: 'sm_grotto', area: 'grotto', region: 'Candle Hollow', hint: 'Behind the waterfall of the hidden hollow.' },
  { id: 'sm_g3', area: 'glassworks', region: 'Old Glassworks', hint: 'The cooling room. Do not run.' },
  { id: 'sm_g7', area: 'glassworks', region: 'Old Glassworks', hint: 'Across the rope chasm, by a far brazier.' },
  { id: 'sm_c7', area: 'conservatory', region: 'Overgrown Conservatory', hint: 'High in the three-storey atrium.' },
  { id: 'sm_s3', area: 'spire', region: 'Hollow Spire', hint: 'On the stair where the key waits.' },
];

// 4 Ember Shards: every 4 adds one ember.
export const SHARDS = [
  { id: 'sh_tobin', region: 'Kettlebrook', hint: 'Beat Tobin’s lamp-lighting race.' },
  { id: 'sh_cat', region: 'Kettlebrook', hint: 'Help Hollis find Saffron the cat, after dark.' },
  { id: 'sh_grotto', region: 'Candle Hollow', hint: 'Light every candle in the hollow before time runs out.' },
  { id: 'sh_c12', region: 'Overgrown Conservatory', hint: 'A forgotten greenhouse, reached by a bounce-pod.' },
];

// Ines's rewards for Starmotes
export const INES_REWARDS = [
  { at: 4, id: 'slot3', name: 'Third tonic bottle', desc: 'A third bottle for your belt.' },
  { at: 8, id: 'radar', name: 'Starmote Chime', desc: 'Hums when a Starmote is hidden nearby.' },
  { at: 12, id: 'nightsky', name: 'Night-Sky Coat', desc: 'A coat stitched with starlight.' },
];

export const AREA_NAMES = {
  testbed: 'Proving Grounds', lookout: 'Ember Steps', village: 'Kettlebrook', moor: 'Brackenmoor', grotto: 'Candle Hollow',
  glassworks: 'Old Glassworks', conservatory: 'Overgrown Conservatory', spire: 'Hollow Spire', house: 'Kettlebrook',
};
// Display name for any area id, dungeon rooms included (G1… / C1… / S1…).
export function areaName(id) {
  if (!id) return '';
  if (AREA_NAMES[id]) return AREA_NAMES[id];
  const k = { G: 'glassworks', C: 'conservatory', S: 'spire' }[/^([GCS])\d+$/.test(id) ? id[0] : ''];
  return k ? AREA_NAMES[k] : '';
}

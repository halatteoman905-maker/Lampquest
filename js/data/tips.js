// Tutorial tips, phrased for whichever controller the player is using right now.
const NAMES = {
  touch: { move: 'Drag on the left half of the screen', camera: 'drag on the right half', attack: 'the big Attack button', jump: 'the Jump button', dodge: 'the Dodge button', lantern: 'the Lantern button', lens: 'the Lens button', lock: 'the Target button (or tap an enemy)', context: 'the amber action button', sneak: 'push the stick only a little', hint: 'Tap Wick’s portrait', pause: 'the pause button, top right' },
  keyboard: { move: 'Use W A S D', camera: 'move the mouse (click the game first)', attack: 'J or left-click', jump: 'Space', dodge: 'K', lantern: 'L or right-click', lens: 'F', lock: 'Tab', context: 'E', sneak: 'hold Shift', hint: 'Press G', pause: 'Esc' },
  xbox: { move: 'Use the left stick', camera: 'the right stick', attack: 'X', jump: 'A', dodge: 'B', lantern: 'RB', lens: 'RT', lock: 'LB', context: 'Y', sneak: 'tilt the stick gently (or hold LT)', hint: 'Press D-pad up', pause: 'Menu' },
  ps: { move: 'Use the left stick', camera: 'the right stick', attack: '□', jump: '✕', dodge: '○', lantern: 'R1', lens: 'R2', lock: 'L1', context: '△', sneak: 'tilt the stick gently (or hold L2)', hint: 'Press D-pad up', pause: 'Options' },
};

export function names(game) {
  const d = game.input.device;
  return d === 'gamepad' ? NAMES[game.input.padType === 'ps' ? 'ps' : 'xbox'] : NAMES[d] || NAMES.touch;
}

export const TIPS = {
  move: (n) => `${n.move} to walk, ${n.camera} to look around.`,
  lamp: (n) => `Lamp posts are checkpoints. Tap ${n.lantern} to Flare and light it.`,
  jump: (n) => `Press ${n.jump} to leap across. Falling costs half an ember.`,
  mantle: () => 'Jump toward a ledge to pull yourself up onto it.',
  ladder: (n) => `Walk into a ladder to climb. ${n.jump} lets go.`,
  hush: (n) => `The Hush hurts. Hold ${n.lantern} to brighten — strong light keeps it off you, but burns oil.`,
  oil: () => 'Glowing moss refills lamp oil. Oil also trickles back while the lantern rests.',
  combat: (n) => `${n.attack} swings your lamp-pole — three in a row make a combo. ${n.dodge} rolls out of danger. ${n.lock} locks on.`,
  charge: (n) => `Keep holding ${n.attack} after a swing to charge a hook sweep — it flips armoured foes.`,
  parry: (n) => `Tap ${n.lantern} just as a blow lands to Flare-parry it.`,
  brazier: (n) => `Braziers light with a Flare: stand close and tap ${n.lantern}.`,
  sneak: (n) => `Mothlings chase bright light. To sneak, ${n.sneak} — the lantern shutters and they lose interest.`,
  hint: (n) => `Stuck? ${n.hint} and Wick will help.`,
  focus: (n) => `Hold ${n.lens} to aim the Focus Lens beam. It lights far braziers and bounces off mirrors.`,
  bloom: (n) => `Swap lenses with the small button by the Lens button (or the swap key), then tap ${n.lens} to send a Bloom pulse at sprout-seeds.`,
  race: (n) => `Run to each little lamp and tap ${n.lantern} beside it to Flare it alight. The timer is at the top of the screen.`,
  map: (n) => `Lit lamp posts let you rest and travel. Open the pause menu (${n.pause}) to see the map.`,
  talk: (n) => `Walk up to someone and press ${n.context} to talk.`,
  push: () => 'Walk into a heavy block and keep pushing to slide it one tile. Stuck? Pull the red lever to reset the blocks.',
  lightprint: (n) => `Faint tiles over the pit are lightprints: hold ${n.lantern} to brighten and they turn solid for a few seconds.`,
  mirror: (n) => `Mirrors bounce the beam. Stand by one and press ${n.context} (or swing at it) to turn it an eighth.`,
  sconce: (n) => `Wall sconces are dungeon checkpoints. Flare one (${n.lantern}) to wake beside it if you fall.`,
  sunsoil: (n) => `Golden sun-soil seeds only grow halfway on a Bloom. While one blooms, swap lenses and hold ${n.lens} to put the beam on its flower — then it grows for good.`,
  pane: () => 'Coloured glass tints the beam. A socket with a coloured shape only wakes to light of its own colour.',
  pod: () => 'A bloomed bounce-pod springs you upward. Lean on the stick to steer in the air.',
};

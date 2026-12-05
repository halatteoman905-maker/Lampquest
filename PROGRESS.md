# Progress

## Done
- **M1 Engine**: renderer (presets, dynamic resolution, light pool, optional bloom), fixed 60 Hz loop with
  interpolation, unified input (touch joystick/camera/buttons, gamepad, keyboard+mouse, simulated),
  third-person camera (collision, recentre, lock-on framing, aim, fixed, cutscene), collision world
  (boxes/ramps/cylinders/heightfield/climb/water + ray casts), character controller (steps, slopes,
  ledges/mantle, jump with coyote/buffer, ladders & vines, dodge roll), Rowan rig + Wick, particles,
  testbed level (`?area=testbed`).
- **M2 Combat**: 3-hit combo, charged hook sweep, plunge, lock-on (button or tap), soft auto-aim, hit-stop,
  shake, Flare parry/reflect, six enemy types (Hushling, Mothling, Glass Beetle, Lampless Sentinel,
  Wisp Archer, Thornrat), projectiles, pickups, breakables, glowmoss/fireflies, HUD, embers in quarters,
  tonics, death → checkpoint respawn, pit/water half-ember penalty.
- **M3 Systems**: 16-minute day/night with interior moods, Hush patches (hurt unless brightened) and Deep
  Hush walls (recede when cleared), Web Audio engine (buses, reverb, positional SFX library, lantern hum,
  Hush muffling, ambience), music sequencer with the original soundtrack written as scale-degree scores,
  stingers, footsteps per surface, IndexedDB saves (3 slots, localStorage fallback) with export/import
  save codes, settings (persisted, applied live), title screen, slot select, settings screen, pause menu
  (map, items, collectibles, journal, settings, save & quit) with gamepad/keyboard focus navigation,
  rotate-your-iPad card, context-lost autosave + resume, visibility pause, gyro aiming option,
  PWA manifest, generated icons, service worker (offline precache + update notice), debug panel.

- **M4 World**: Ember Steps intro cutscene (Maud hushed, Wick joins) and tutorial path (lamp, jump,
  mantle, ladder, Hush patch, oil, combat arena, braziers, sneak, Starmote); Kettlebrook hub (six NPCs
  with per-chapter dialogue and choices, Bram's shop with tonic refills / oil / flask upgrade / coat dyes,
  Tobin's lamp race for an Ember Shard, bakery chimney and well Starmotes, observatory night Starmote,
  Saffron the cat side quest hook); Brackenmoor (300 m heightfield with fields / fen / cinderscar,
  roads, five lamp posts with fast travel, four camps with chests, watchtower, windmill, fen island,
  basalt mesa, grotto mouth behind burnable thorns, Deep Hush passes with recede cutscenes, night
  spawns); instanced foliage; parchment maps for every outdoor area; quest log objectives and Wick hints.

- **M5 Old Glassworks**: ASCII room DSL (`js/world/dungeon.js`) building merged lit/glow geometry,
  inward-only walls, door types (open / rust key / Warden Seal / shutter / logic / lockdown), room
  flags, clear rooms, puzzle resets, Survey Chart dungeon map; dungeon props (push blocks, pressure
  plates, cages, levers, sun sockets incl. silver "bounced-only" sockets, turnable mirrors, lightprint
  bridges, burnable ropes and drawbridge, braziers, shadow pools); Focus Lens beam (`js/gameplay/lens.js`,
  five-segment reflect trace, gentle socket magnetism); ten rooms G1-G10 with Hush Wraith mini-boss,
  Old Bellows boss (overheat it with a reflected beam from behind), Kiln Heart ember, Great Lamp relit,
  Brackenmoor's first Deep Hush recedes; dungeon camera profile and a cutaway shader that hides walls
  between camera and player.

- **M6 Overgrown Conservatory**: twelve rooms C1-C12 with multi-storey height layers (hgrid letters,
  per-room wall height); sunseed sprouts (`js/entities/garden.js`) that bloom into bridges, climbing vines,
  bounce-pods and shield-flowers for 12 s, sun-soil seeds that need Bloom + beam to grow for good,
  coloured panes and colour/shape sockets, a lift shortcut (C9 → C1), Lampless Sentinel duel for the
  Bloom Lens, hidden Seedvault Ember Shard, atrium Starmote, Bramblehusk boss (`js/entities/bramblehusk.js`:
  burrowing tell ring, pod flips, thorn smothering phase, reflectable thorn volleys), Verdant Lamp and the
  northern Deep Hush receding. Dungeon camera now stays over the room and swings to face inward at walls.

## Next
- M7 Hollow Spire, the Dusk Moth, ending, credits, free roam; Grotto side area.

## Known issues
- Headless SwiftShader renders at ~2-3 fps: use `game.step(n)` for deterministic simulation tests.

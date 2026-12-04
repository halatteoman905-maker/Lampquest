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

## Next
- M5 Old Glassworks dungeon: room DSL, Focus Lens beam puzzles, rust keys, Warden Seal, Survey Chart,
  Hush Wraith mini-boss, Old Bellows boss, Kiln Lamp ending.

## Known issues
- Headless SwiftShader renders at ~2-3 fps: use `game.step(n)` for deterministic simulation tests.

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

## Next
- M4 Ember Steps intro + tutorial, Kettlebrook, Brackenmoor, NPCs, dialogue, shop, lamp posts, quests.

## Known issues
- Headless SwiftShader renders at ~2-3 fps: use `game.step(n)` for deterministic simulation tests.

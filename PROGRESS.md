# Progress

## Done
- **M1 Engine**: renderer (presets, dynamic resolution, light pool, optional bloom), fixed 60 Hz loop with
  interpolation, unified input (touch joystick/camera/buttons, gamepad, keyboard+mouse, simulated),
  third-person camera (collision, recentre, lock-on framing, aim, fixed, cutscene), collision world
  (boxes/ramps/cylinders/heightfield/climb/water + ray casts), character controller (steps, slopes,
  ledges/mantle, jump with coyote/buffer, ladders & vines, dodge roll), Rowan rig + Wick, particles,
  testbed level (`?area=testbed`).

## Next
- M2 combat, enemies, HUD, health, death/respawn.

## Known issues
- Headless SwiftShader renders at ~2-3 fps: use `game.step(n)` for deterministic simulation tests.

# The Last Lamplighter — Design Document

An original third-person action-adventure for iPad Safari (and desktop), built as an offline
static web app with Three.js. Everything — models, textures, music, sound — is generated in code.

## 1. Pillars

1. **Light is the verb.** The Warden's Lantern is the tool, the weapon, the puzzle key and the
   safety blanket. Brighten, Flare and sneak are the three ways to touch the world.
2. **Diorama readability.** Chunky low-poly shapes, warm amber light vs. cool indigo Hush,
   every enemy attack has a wind-up, every puzzle element looks like what it does.
3. **Touch first.** The whole game is played with two thumbs on an iPad. Controllers and
   keyboard are fully mapped as well.
4. **Never stuck.** Puzzles reset when you leave a room, keys can't be wasted, the progression
   validator proves there is always a way forward.

## 2. Story

Every night the **Hush** — a silent, light-eating darkness — rolls up the valley below the
cliffside village of **Kettlebrook**, and every night it stays a little longer. The three
**Great Lamps** that once held it back went dark years ago.

- **Intro.** At dusk, old **Maud** (the last lamplighter) and her apprentice **Rowan** tend the
  Lookout lamp. The Hush surges; Maud shoves Rowan up the steps and is *hushed* — frozen grey and
  silent. Her **Warden's Lantern** rolls to Rowan's feet and **Wick**, a tiny, anxious, extremely
  polite flame spirit, wakes up inside it. Rowan climbs the **Ember Steps** home (tutorial).
- **Act 1.** Old Fenwick explains the Great Lamps. The **Kiln Lamp** crowns the **Old
  Glassworks** in the northwest of the **Brackenmoor**. Rowan defeats **Old Bellows** and relights
  it; the Deep Hush over **Mirewillow Fen** recedes.
- **Act 2.** In the **Overgrown Conservatory** Rowan wins the **Bloom Lens**, defeats
  **Bramblehusk** and relights the **Verdant Lamp**. The Deep Hush over the **Cinderscar** recedes.
- **Act 3.** The **Hollow Spire** holds the dark Crown Lamp and the thing that feeds the Hush:
  the **Dusk Moth**, a colossal moth that devours light. Rowan defeats her and relights the
  **Crown Lamp** as dawn breaks.
- **Ending.** The Hush burns away, Maud is restored, credits roll, then free roam with a
  completion tracker.

## 3. Characters

| Name | Role | Personality |
|---|---|---|
| Rowan | Player. Apprentice lamplighter | Small, round-faced, oversized teal coat with brass buttons, mustard knit scarf, flat cap with goggles, big boots, brass lantern on hip hook, hooked lamp-pole |
| Wick | Flame spirit in the lantern | Anxious, extremely polite, scared of the dark; brightness flickers with mood; gives hints |
| Maud | Old lamplighter | Gruff, warm. Hushed in the intro, restored at the end |
| Bram | Shopkeeper | Gruff, terrible price puns, secretly soft-hearted |
| Ines | Astronomer | Dreamy, speaks in star charts; trades Starmotes |
| Tobin | Village kid | Boastful challenger; timed lamp-lighting run |
| Hollis | Baker | Cheerful worrier; lost cat **Saffron** (glowing collar) |
| Old Fenwick | Retired ferryman | Storyteller; knows the Great Lamps' lore |
| Dace | Night-watch at the gate | Dutiful, jumpy, secretly writes poems |

## 4. World layout

Areas load one at a time behind a fade. Dungeons load one room at a time.

```
                 N (−z)
   +------------------------------+--------------------------+
   |  Old Glassworks (−85,−112)   |   Hollow Spire (100,−105)|
   |  Kiln Lamp on its roof       |   Crown Lamp on top      |
   |                              |      THE CINDERSCAR      |
   |     BELLWETHER FIELDS        DH2 (30,−45)  Deep Hush     |
W  | Kettlebrook road (−145,0)    +--------------------------+  E
   |   hidden Glimmer Grotto      DH1 (30,62)   Deep Hush     |
   |   (−40,128, behind thorns)   |    MIREWILLOW FEN        |
   |                              |  Conservatory (100,105)  |
   +------------------------------+--------------------------+
                 S (+z)
```

- **Ember Steps** (`lookout`): intro + tutorial trail from the Lookout lamp up to the village gate.
- **Kettlebrook** (`village`): cliff-top hub, 6 NPCs, shop, Maud's statue in the square, 6 small
  lamps for Tobin's run. The west road leads down to the Brackenmoor.
- **The Brackenmoor** (`moor`, 300 × 300 m heightfield). A rocky ridge at x≈30 splits the west
  (Bellwether Fields) from the east; a second ridge at z≈0 splits the Fen (SE) from the
  Cinderscar (NE). Each ridge gap holds a **Deep Hush** wall that only recedes when a Great Lamp
  is relit. Lamp posts: Road, Glassworks, Fields, Fen, Cinderscar.
- **Glimmer Grotto** (`grotto`): hidden cave behind a thorn wall on the south cliffs of the Fields.

## 5. Mechanics

### Lantern
- **Hold Lantern** – brighten. Light radius 4 → 10 m, drains 9 oil/s. Pushes back Hush fog,
  solidifies lightprint platforms within the radius, scares Hushlings, attracts Mothlings.
- **Press Lantern** – Flare (4 oil). 3.5 m burst; lights braziers, lamps and lamp posts. Parries
  any melee hit and reflects any projectile landing in the next 200 ms (140 ms on Hard).
- **Sneak** (stick < 50 %, Shift, LT) – shutters the lantern: 1.5 m light, quieter footsteps,
  enemies notice at ~40 % range, moths lose interest, hidden Starmotes appear.
- **Oil**: 100 (flask upgrades 150 / 200). Regenerates 3/s after 1.5 s idle. Glowmoss +35,
  fireflies +15, Bram sells refills.

### Lenses
- **Focus Lens** (Glassworks): hold to aim over the shoulder and project a beam (10 oil/s).
  Reflects off mirrors (4 bounces), passes through coloured panes (tinting it), ignites braziers
  and fuses, burns ropes and thorns, powers sun-sockets (colour + shape), stuns enemies, hits boss
  weak points, solidifies lightprints it touches.
- **Bloom Lens** (Conservatory): tap to send a pulse (12 oil, 9 m). Sunseed sprouts grow into
  **bridges, vines, bounce-pods or shield-flowers** for 12 s and flicker for the last 3 s.
  A sprout in golden **sun-soil** grows only halfway from a Bloom; lit by the Focus beam while blooming it grows fully and permanently.

### Combat
3-hit pole combo (last hit knocks back), hold Attack for a charged **hook sweep** (yanks small
enemies, flips Glass Beetles, tears Sentinel shields), jump attack (plunge), dodge roll (i-frames
0.05–0.4 s), Flare parry, soft auto-aim (3.5 m, ±60°), lock-on with strafing. 70 ms hit-stop,
knockback, sparks, screen shake (reduced-motion option).

### Health & economy
Health = embers, tracked in quarters. Start 3, +1 per boss (Bellows, Bramblehusk), +1 per 4
Ember Shards. Two tonic slots (third from Ines), each tonic restores 3 embers. Brass bits from
enemies, jars, crates and chests. Death → last lit lamp post / dungeon sconce with full health.
Falling into a pit or deep water costs half an ember and returns you to the last safe ground.

### Day / night
16-minute cycle outdoors, paused indoors. Night: thicker Hush, extra roaming enemies, Saffron's
glowing collar, the night-only Starmote. Lamp posts: checkpoint, fast travel once lit, wait for
dusk/dawn.

### The Hush
Hush patches hurt (¼ ember per 1.5 s) unless the lantern is brightened. Deep Hush walls cannot be
pushed back; they recede in a cutscene when the matching Great Lamp is relit.

## 6. Dungeons

Rooms are authored as ASCII grids (2 m cells) with a height layer and a legend. Doors: `open`,
`key` (rust key), `boss` (Warden Seal), `shutter` (one-way shortcut), `logic` (opened by a rule),
`clear` (room locks until enemies are beaten). Puzzle objects reset when you leave; solved rules
are saved.

### Dungeon 1 — The Old Glassworks (10 rooms)
| Room | Grid | Content | Exits |
|---|---|---|---|
| G1 Furnace Hall | (1,4) | Sconce checkpoint. Hush mist; Flare two braziers to open N | S→moor, N→G2, W⇠G5 shortcut |
| G2 Moth Gallery | (1,3) | Mothling swarm around glow-glass; sneak past. **Survey Chart** chest | S, N→G4, E→G3 |
| G3 Blockworks | (2,3) | Push 2 blocks onto plates → gate → **Rust Key 1**. Hushlings. Starmote (sneak-only) | W |
| G4 Lightprint Kilnyard | (1,2) | Pit crossed on lightprint platforms (brighten). Locked door W | S, W🔑→G5 |
| G5 Annealing Hall | (0,2) | **Mini-boss: Hush Wraith**. Light 4 braziers to remove its shadow pools. **Focus Lens**. Shutter shortcut to G1 | E, N (after boss), S⇢G1 |
| G6 Mirror Atrium | (0,1) | Rotate 2 mirrors to bounce the beam into a sun-socket → N door. Wisp Archers | S, N |
| G7 Rope Chasm | (0,0) | Burn 2 ropes → drawbridge falls. **Rust Key 2**. Distant brazier (beam) opens Starmote alcove | S, E→G8 |
| G8 Beetle Kiln | (1,0) | Clear room: Glass Beetles + Hushlings. Locked door E | W, E🔑→G9 |
| G9 Seal Chamber | (2,0) | 2 mirrors → socket raises cage; cross lightprints → **Warden Seal** | W, N👑→G10 |
| G10 Bellows' Kiln | (2,−1) | **Boss: Old Bellows** | S |

Keys: K1 (G3, free) opens G4→G5. K2 (G7, needs Focus) opens G8→G9. Seal (G9) opens G10.

### Dungeon 2 — The Overgrown Conservatory (12 rooms)
Entrance thorn wall on the moor needs the Focus beam.
| Room | Grid | Content | Exits |
|---|---|---|---|
| C1 Potting Vestibule | (1,4) | Sconce. Thornrats. Shortcut receiver from C9 | S→moor, N→C2, E⇠C9 |
| C2 Thorn Hall | (1,3) | Burn thorns (beam). **Survey Chart** behind thorns. Wisp Archers | S, W→C3, N🔑→C4 |
| C3 Fern Cloister | (0,3) | Clear room (Thornrats + Glass Beetles) → **Rust Key 1** | E |
| C4 Sentinel Rotunda | (1,2) | Duel: **Lampless Sentinel** → **Bloom Lens** | S, N→C5, E→C6 |
| C5 Sprout Steps | (1,1) | Bloom bridge over a gap, vine wall | S, N→C7 |
| C6 Pod Garden | (2,2) | Bounce-pod chain → **Rust Key 2**; hidden sprout to C12 | W, N(hidden)→C12 |
| C12 Seedvault (hidden) | (2,1) | Optional: **Ember Shard** | S |
| C7 Three-Floor Atrium | (1,0) | Climb 3 floors on vines; the sun-soil vine to floor 3 needs Bloom + beam (then stays). Bridge sprout to a Starmote | S (floor 1), N (floor 3)→C8 |
| C8 Prism House | (1,−1) | Red/blue panes tint the beam; sockets ▲red ■blue. Locked door E | S, E🔑→C9 |
| C9 Sun-Soil Span | (2,−1) | Beam + Bloom on sun-soil → permanent bridge. **Warden Seal**. Lift ⇢ C1 | W, N→C10, S⇢C1 |
| C10 Glasshouse Gauntlet | (2,−2) | Clear room (Sentinel + Archers + Thornrats) | S, N👑→C11 |
| C11 Bramblehusk's Hollow | (2,−3) | **Boss: Bramblehusk** | S |

Keys: K1 (C3) opens C2→C4. K2 (C6, needs Bloom) opens C8→C9. Seal (C9) opens C11.

### Final dungeon — The Hollow Spire (6 rooms + arena)
| Room | Grid | Content | Exits |
|---|---|---|---|
| S1 Spire Gate | (0,5) | Sconce. Lift receiver from S6 | S→moor, N→S2 |
| S2 Gallery of Eyes | (0,4) | Sweeping eye-lamps: sneak through their cones. **Survey Chart** | S, N→S3 |
| S3 Reflecting Well | (0,3) | Mirror → sun-soil sprout → permanent vine; lightprint walk → **Rust Key**. Starmote | S, N→S4 |
| S4 Hollow Stair | (0,2) | Combat gauntlet: 3 waves | S, N🔑→S5 |
| S5 Moth Loom | (0,1) | Eye-lamps + moth swarm + bounce-pods → **Warden Seal** | S, N→S6 |
| S6 Last Landing | (0,0) | Sconce, glowmoss, lift ⇢ S1 | S, N👑→S7 |
| S7 Crown of the Spire | (0,−1) | **Final boss: the Dusk Moth** | — |

## 7. Enemies

| Enemy | Behaviour | Tell | Counter |
|---|---|---|---|
| Hushling | Hopping shadow blob, 2 HP. Flees a brightened lantern | Squashes flat 0.5 s before lunging | Any attack; brighten to scatter |
| Mothling | Swarm of 4–8, 1 HP. Drawn to lantern; nibble oil + ¼ ember | Wings flare white before a nibble | Sneak to lose them; Flare kills nearby |
| Glass Beetle | 3 HP, armoured shell deflects hits | Rears up and scrapes 0.7 s, then rams | Hook sweep, parry or plunge flips it (3 s) |
| Lampless Sentinel | 6 HP knight with a shield that blocks frontal hits | Raises pole-axe 0.8 s (overhead) / crouches (bash) | Hook sweep tears the shield; strike its back |
| Wisp Archer | 2 HP floating wisp, keeps distance | Glows bright 0.8 s, then fires a bolt | Flare reflects the bolt; beam stuns |
| Thornrat | 2 HP burrower, travels as a mound | Mound stops and shakes 0.6 s, then bites | Hit it while surfaced (1.2 s) |
| Hush Wraith | Mini-boss, 8 HP, teleports between shadow pools | Shadow pool bubbles before it emerges; claw raise 0.7 s | Light braziers to remove pools; hit when exposed |

## 8. Bosses

- **Old Bellows** (Glassworks, 3 cycles). Smoked-glass armour reflects a direct beam; only light
  bounced off one of the four arena mirrors (strike a mirror to turn it 45°) can enter its glowing
  back vent. 1.2 s of reflected beam → overheat → collapses, core exposed 5 s → strike it (each
  hit ⅓ of a cycle's damage). Attacks: fist slam shockwave (jump/dodge), molten glob lob
  (Flare-reflectable), stomp charge. Phase 2 (≤ 50 %): slam shatters two mirrors.
- **Bramblehusk** (Conservatory, 6 HP flips). Burrows as a moving mound, erupts under you (tell:
  rumble ring). When it surfaces next to a sunseed sprout, Bloom → a bounce-pod flips it; strike
  the belly. Phase 2: raises thorn walls between you and the sprouts; burn them with the beam.
  Also spits thorn volleys (Flare reflects one).
- **The Dusk Moth** (Spire).
  1. Four braziers ring the arena. Brighten to lure her dive; dodge so her dive line passes a lit
     brazier — she crashes and burns her wings; strike her. 3 crashes.
  2. **Eclipse**: the arena goes dark except your lantern. Beam her 4 glowing eye-spots while
     Mothlings swarm and Hush creeps in (brighten to push it back).
  3. She dives at the dimming Crown Lamp (drain bar). Bloom the sprouts to grow a bridge, vine
     and bounce-pod up to the lamp and Flare it before the bar empties.

## 9. Side content

**Ember Shards (4)**: Tobin's Lamp Run (light 6 village lamps in 75 s); Saffron the cat (found at
night by her glowing collar in the Fields, returned to Hollis); Glimmer Grotto challenge (light 5
crystal candles in 90 s); hidden Seedvault (C12).

**Starmotes (12)**: Village ×3 (bakery roof; well — sneak-only; observatory — night-only), Ember
Steps ×1, Fields ×1 (sneak-only, under the old windmill), Fen ×1, Cinderscar ×1, Grotto ×1,
Glassworks ×2 (G3 sneak-only, G7), Conservatory ×1 (C7), Spire ×1 (S3). Ines trades: 4 → third
tonic slot, 8 → Wick's radar (HUD chime near collectibles), 12 → Night-Sky coat.

**Bram's shop**: Tonic refill 15, Lamp oil 5, Flask upgrade I 50 / II 100, coat dyes (Russet,
Moss, Plum) 30 each.

## 10. Progression graph

```
start ─ intro (Ember Steps) ─▶ village ─▶ moor:fields
moor:fields ─▶ Glassworks G1..G10 ── K1(G3)→G5 ── Focus(G5) → G6,G7(K2) → G8 → G9(Seal) → G10
G10 (Bellows) ─▶ flag gl1 ─▶ DH1 recedes ─▶ moor:fen
moor:fen ─[Focus: burn thorns]▶ Conservatory C1..C11 ── K1(C3)→C4 ── Bloom(C4) → C5,C7 → C8 ─K2(C6)→ C9(Seal) → C10 → C11
C11 (Bramblehusk) ─▶ flag gl2 ─▶ DH2 recedes ─▶ moor:cinder
moor:cinder ─▶ Spire S1..S7 ── Key(S3)→S5 ── Seal(S5) → S7 ── Dusk Moth ─▶ ending ─▶ credits
Grotto ─[Focus]▶ shard + starmote
```
The validator (`js/validator.js`, run by `tests/validate.mjs` and the debug menu) loads every room
and area, follows doors with their lock/requirement annotations, explores every order in which
keys can be spent, and fails on: unreachable required items, key starvation, dangling door
links, missing reciprocal doors, rules that reference missing objects, or an unreachable ending.

## 11. Controls

| Action | Touch | Gamepad | Keyboard / mouse |
|---|---|---|---|
| Move / run | Floating stick (left half) | Left stick | WASD |
| Sneak | Stick < 50 % | LT / L2 or stick < 50 % | Hold Shift |
| Camera | Drag right half; double-tap recenter | Right stick; R3 recenter | Mouse (click to capture) / Z C, V recenter |
| Attack (hold = hook) | Attack | X / □ | J / Left click |
| Jump | Jump | A / ✕ | Space |
| Dodge | Dodge | B / ○ | K / Ctrl |
| Lantern (tap Flare, hold brighten) | Lantern | RB / R1 | L / Right click |
| Lens (hold Focus / tap Bloom) | Lens | RT / R2 | I / F |
| Swap lens | small ⇄ button | D-pad ←/→ | X |
| Lock-on | Lock button or tap an enemy | LB / L1 | Tab / Middle click |
| Context (Talk/Open/Read/Push/Pick up) | Context button | Y / △ | E |
| Tonic | Tap tonic icon | D-pad ↓ | H |
| Wick hint | Tap Wick portrait | D-pad ↑ | G |
| Pause | ❚❚ top-right | Menu / Options | Esc / P |

## 12. Tech

- `index.html` + import map → `vendor/three.module.js`. ES modules under `js/`, no build step.
- Fixed 60 Hz simulation with render interpolation; hit-stop freezes simulation ticks.
- Collision: custom "2.5-D" world — yaw-rotated boxes, ramps, cylinders, heightfield, climb
  volumes. Character = vertical cylinder. Ray casts for camera, beam and line of sight.
- Static geometry merged per area into a handful of vertex-coloured toon meshes; instanced
  grass, rocks and trees; pooled particles; a fixed pool of point lights (no shader recompiles).
- Presets: Low (blob shadows, 0.75 scale, 2 point lights), Medium (1024 shadow map), High (2048
  shadow map, bloom). Dynamic resolution between 0.6 and 1.0 of the preset scale.
- Saves: IndexedDB (3 slots) with localStorage fallback; export/import as a base64 save code.
- PWA: manifest, generated icons, versioned service-worker cache, "update available" toast.

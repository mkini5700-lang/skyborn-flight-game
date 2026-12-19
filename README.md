# Skyborn: Island Courier

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/mkini5700-lang/skyborn-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/mkini5700-lang/skyborn-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete flight game in the browser: you fly the Skyborn courier plane
over a faceted island archipelago — home island with its runway and harbour
town, Tern Island, Gull Rock and open sea — threading glowing rings,
hauling the mail and greasing landings. Original code, art and sound; no
library, no network, no build step. Canvas 2D with a hand-built 3D
projection renderer.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). Pick a job with **1 / 2 / 3** or click a card:

1. **Ring Run** — thread eight glowing rings in order against the clock.
2. **Tern Delivery** — take off with the mail, drop it inside the gold
   beacon circle on Tern Island (Space), then land home before the timer
   and the tank run out.
3. **Greased Landing** — one precision approach to runway 36, scored on
   touchdown zone, centreline, sink rate and speed.

Finishing a job banks score and offers the next; each round's clock gets
tighter. Fuel and hull are decisions: full throttle climbs fast and empties
the tank, hard arrivals cost hull, and stopping on the runway refuels and
repairs you.

## Controls

| Input | Action |
|---|---|
| ↑ / ↓ | pitch |
| ← → or A / D | bank and turn |
| Q / E | rudder |
| W / S, Shift / Ctrl, wheel, drag THR bar | throttle |
| Mouse drag | steer pitch and roll |
| Space | drop cargo |
| C | chase / cockpit camera |
| P · H · M · R | pause · help · mute · restart job |

Below 58 kt the wing stalls: nose down, add power. Two white and two red
PAPI lights beside the touchdown zone mean you are on glidepath.

## Source layout

- `game/js/world-terrain.js` — island heightfield, runway, scatter hashes
- `game/js/flight-physics.js` — throttle/drag, stall, fuel, landing quality, damage
- `game/js/missions.js` — the three courier jobs, objectives, landing grades
- `game/js/controls-input.js` — keyboard and mouse controls
- `game/js/procedural-audio.js` — synthesized engine, wind, chimes, alarms
- `game/js/terrain-renderer.js` — camera projection, terrain mesh, runway, town, forest, rings
- `game/js/aircraft-model.js` — chase-view plane, cockpit frame, cargo crate
- `game/js/hud-instruments.js` — HUD tapes, compass, gauges, minimap, panels
- `game/js/main-loop.js` — game loop, states, particles, screenshot poses
- `main.ts` — hands `game/` and `screenshots/` in with a dossier

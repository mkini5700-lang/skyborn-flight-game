# Build notes

- Entry for make.fun `best-flight-game-20261219-1200` ("Make the best
  flight game", $100, closes 2026-12-20T12:00Z, results 2027-01-04T12:00Z).
- No external library: the renderer is a hand-built camera projection over
  a faceted heightfield mesh drawn on canvas 2D, so the game is fully
  static and offline. Classic scripts (not ES modules) so it also runs
  from `file://`.
- Screenshots are real renders of the game in headless Chromium at
  912x513 (keeps each PNG under the 256 KiB cap) using the deterministic
  `?shot=cover|cockpit|ring|landing`
  poses in `game/js/main-loop.js`; nothing was edited or composited.
- `vendor/makefun-game.ts` and `LICENSE` are the kit starter's copies,
  unchanged. Everything under `game/` was written for this entry.
- Local check: `MAKEFUN_OUTPUT_DIR=/tmp/skyborn-out node main.ts` writes
  `game/`, `screenshots/` and `dossier.json` to the output directory.

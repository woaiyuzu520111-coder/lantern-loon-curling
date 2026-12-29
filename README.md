# lantern-loon-curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/woaiyuzu520111-coder/lantern-loon-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/woaiyuzu520111-coder/lantern-loon-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Lantern & Loon Curling Club** — a complete top-down curling match against
an AI skip, built for make.fun's
[Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125)
bounty. Join make.fun with referral code `x5qj7hrc`.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

Eight stones a side per end, 2/4/6 ends, three AI difficulties. You skip
Ember against the Frost skip; the hammer (last stone) passes to the team
that did not score, and a blank end keeps it where it is.

- **Aim** with the mouse — the dotted preview bends with the curl.
- **Weight** slider (or W/S): guard, draw, firm, hit and peel weights.
- **Curl** with Q/E or the buttons; stones bend more as they slow.
- **Throw** with Space, then **hold Space/mouse to sweep**: sweeping makes
  the stone run farther and straighter, with brush trails and sweepers.
- Real rules where they matter: hog-line, side-line and through-the-house
  removals, the free-guard rule for the first five stones, shot-stone
  scoring, extra end on a tie.

The AI does not cheat: it simulates candidate draws, guards, freezes and
take-outs with the same physics, picks the best resulting position, and
misses by an execution error set by the difficulty.

## Layout

- `game/index.html` — page, scoreboard (end, hammer, score, stones left).
- `game/src/config.js` — rink geometry and teams.
- `game/src/physics.js` — friction, curl, sweeping, collisions, scoring.
- `game/src/ai.js` — the opposing skip's shot search.
- `game/src/render.js` — lantern-lit sheet, house, stones, minimap.
- `game/src/audio.js` — synthesised rumble, clacks and brooms.
- `game/src/main.js` — match flow and input.
- `main.ts` — hands `game/` + `screenshots/` in with a dossier.

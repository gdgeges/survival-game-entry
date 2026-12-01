# Twilight Grove

An original 3D survival game that plays offline in a desktop browser.
Gather by day. Build before dusk. Survive the wolves at night.

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/gdgeges/survival-game-entry/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/gdgeges/survival-game-entry/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

![Twilight Grove — day camp](screenshots/1-day-camp.jpg)

## Play it

Open `game/index.html` in any desktop browser (Chrome recommended). That is all —
the page loads only local files: a vendored copy of Three.js plus the game's
own modules under `game/js/`. It makes **no network requests** and works fully
offline.

Or serve it with any static server, for example:

```sh
npx serve game          # then open http://localhost:3000
```

## How to play

| Input | Action |
| --- | --- |
| WASD | Move |
| Mouse (click the view to lock the pointer) | Look |
| Shift | Run |
| Mouse wheel | Zoom |
| E | Gather, chop, mine, pick and attack |
| F | Eat |
| 1 | Build a campfire (5 wood + 3 stone) |
| 2 | Build a wooden wall (4 wood) |
| 3 | Craft a stone axe (3 wood + 2 stone) |
| 4 | Place a torch (3 wood) |
| 5 | Place a spike trap (4 wood + 2 stone) |

The same actions are also on the on-screen buttons.

- **Gather** wood from trees, stone from rocks, berries from bushes, and raw
  meat from the rabbits and wolves you kill. Watch for golden berries and the
  supply caches that drop from the sky.
- **Food** drains constantly. At zero food your health drains instead. Raw
  meat left by a campfire cooks itself — cooked meat fills you up best.
- **Day and night**: wolves hunt at night and are drawn to you. Torches and
  campfires push them back, walls slow them down, and spike traps hurt them.
  From the second night an Alpha Wolf leads the pack.
- **Goal**: survive three nights to win, then keep going for a high score.
  Score comes from gathering, building, cooking and wolf kills, plus a daily
  goal each day. Death ends the run — your final score is shown on the
  game-over screen.

Everything on screen — the character, trees, wolves, firelight and the night
itself — is built in code at runtime with Three.js (vendored locally under
`game/vendor/`), and every sound is synthesized with WebAudio. No image or
audio assets, and no copies of any commercial game.

## Layout of this entry

- `main.ts` — Node 22 hand-in program (standard library only): copies `game/`
  and `screenshots/` to the output directory and writes `dossier.json` with the
  vendored make.fun library; run `MAKEFUN_OUTPUT_DIR=out node main.ts` to check it
- `vendor/makefun-game.ts` — copied unchanged from the bounty kit
- `game/index.html` — the game page: HUD, styles and the script tags that load
  everything else
- `game/js/` — the game itself, one job per file: `utils.js` (helpers),
  `world.js` (terrain and scenery), `player.js` (the character), `creatures.js`
  (rabbits, wolves, the Alpha Wolf, torches and traps), `ui.js` (input,
  gathering, building, eating) and `main.js` (the loop, day/night, scoring)
- `game/vendor/three.min.js` — Three.js, vendored so the game runs offline
- `screenshots/` — real renders of the game, taken with headless Chrome
- `LICENSE` — MIT

## License

MIT — see `LICENSE`.

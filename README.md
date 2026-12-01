# Twilight Grove

An original 3D survival game that plays offline in a desktop browser.
Gather by day. Build before dusk. Mind the weather. Survive the wolves at night.

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/gdgeges/survival-game-entry/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/gdgeges/survival-game-entry/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

![Twilight Grove — day camp](screenshots/1-cover-day.jpg)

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
| WASD / Arrow keys | Move |
| Mouse (click the view to lock the pointer) | Look |
| Wheel | Zoom |
| E | Gather / attack / open — context-sensitive |
| Shift | Sprint (burns food faster) |
| 1 | Build a campfire (5 wood · 3 stone) |
| 2 | Build a wooden wall (4 wood) |
| 3 | Craft a stone axe (3 wood · 2 stone) |
| 4 | Place a torch (3 wood) — wolves shy from its light |
| 5 | Set a spike trap (4 wood · 2 stone) |
| 6 | Build a stone wall (6 stone) — two and a half times a wooden wall's health |
| 7 | Craft a berry bandage (3 berries) |
| C | Use a bandage (+35 health, anywhere, no fire needed) |
| F | Eat the best food you carry |

The same actions are also on the on-screen buttons.

- **Gather** wood from trees, stone from boulders, berries from bushes, and raw
  meat from the animals you hunt — rabbits, deer, and the wolves themselves.
  A rare **golden bush** is a feast in one pick, and glowing **supply caches**
  turn up now and then with free bundles inside.
- **Food** drains constantly. At zero food your health drains instead. Eat
  berries on the go; stand next to a campfire and raw meat cooks itself, and
  the fire slowly heals you. A bandage turns berries into health you can spend
  later, mid-fight.
- **Day and night**: one full cycle lasts about three minutes. Wolves hunt at
  night and chew through walls to reach you; torches push them back and spike
  traps bleed them. From the second night an **Alpha Wolf** leads the pack.
- **Weather** rolls in on its own — clear spells, soaking rain, and storms with
  lightning. Rain drags the light down, shrinks your fire's glow and healing,
  and chills you: caught out in it, you burn food faster staying warm.
- **Goal**: survive three nights to win, then keep going for a high score.
  Score comes from gathering, building, cooking, hunting and a daily objective.
  Death ends the run — and the grove remembers: your best score, best nights
  and lifetime wolf count are kept between visits and shown on the start and
  end screens.

Everything on screen — the character, the valley, the deer, the wolves, the
firelight, the rain and the night itself — is built and drawn in code at
runtime, and every sound is synthesized with WebAudio. No assets, no copies of
any commercial game.

## Layout of this entry

- `main.ts` — Node 22 hand-in program (standard library only): copies `game/`
  and `screenshots/` to the output directory and writes `dossier.json` with the
  vendored make.fun library; run `MAKEFUN_OUTPUT_DIR=out node main.ts` to check it
- `vendor/makefun-game.ts` — copied unchanged from the bounty kit
- `game/index.html` — the page and the HUD; it loads only the files below
- `game/vendor/three.min.js` — the stock Three.js build, vendored
- `game/js/utils.js` — seeded random, math helpers, the WebAudio synth
- `game/js/world.js` — renderer, terrain, and the harvestable trees, rocks and bushes
- `game/js/weather.js` — clear spells, rain and storms, and what they cost you
- `game/js/player.js` — the survivor figure and the stone axe
- `game/js/buildings.js` — campfires, wooden walls and stone walls
- `game/js/wildlife.js` — rabbits and deer, the daytime hunt
- `game/js/creatures.js` — wolves and the Alpha, torches, spike traps, caches, objectives
- `game/js/savegame.js` — the between-visits record kept in local storage
- `game/js/ui.js` — state, HUD, input, and the gather / build / craft / eat verbs
- `game/js/main.js` — the day/night sky, the simulation, and the frame loop
- `screenshots/` — real renders of the game, taken with headless Chrome
- `LICENSE` — MIT

## License

MIT — see `LICENSE`.

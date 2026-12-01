# best-arcade-game-20261201-2000

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/0xcharlo/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/0xcharlo/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

EMBER CORE — an original arcade game that plays offline in a desktop browser from its own files. The last spark of a dying star sits at the heart of the arena, and the Cinders want it. Fly the Warden, burn the swarm before it reaches the Core, catch the falling embers for combo points, and hold the line wave after wave. How long can you keep the light alive?

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network requests: `game/index.html` and its modules are the whole game. Every frame is a pure function of the world state and game time, so the `?shot=` scenes render identically on every run.

## How to play

- **WASD / arrows** — fly the Warden
- **Mouse** — aim, **click / Space** — fire ember bolts (hold to keep firing)
- **P** — pause, **M** — mute, **R** — instant restart after game over
- **Enter** — start from the title screen

## Rules

- Cinders, Darts, Bulwarks and golden Flares drift in from the edges, hunting the Core at the centre. Shoot them down before they touch it.
- Splitters (from wave 3) are cracked embers with two hit points: kill one and it breaks into two fast Splinters that dart for the Core. A split is a risk and a chance — two extra kills, but two extra threats.
- Kills chained within 1.5 seconds of each other build a kill chain: every chained kill pays a growing bonus (+5 per link, up to +75), and every 5th link pays a +25 milestone bonus. The chain meter under the score shows the streak and its remaining window; a Core hit or a gap in the killing breaks it.
- Every Cinder that reaches the Core burns away one of its shields. Lose the last shield and the light goes out.
- Kills build a combo: the longer you go without a Core hit, the bigger your multiplier (up to x5). Fallen embers are worth points too — but they fade fast, so grab them or keep shooting.
- Each wave is bigger and faster than the last. Clearing a wave pays a bonus. Bulwarks and Flares sometimes drop Surge (rapid fire), Nova (clears the screen) or Mend (+1 shield).

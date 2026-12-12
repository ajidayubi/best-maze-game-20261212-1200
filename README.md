# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/ajidayubi/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/ajidayubi/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Emberwick — the cartographer's maze. You are the lantern-bearer charting a sunken stone maze, three floors deep. Each floor is a bigger seeded maze: find the brass key in a far dead end, then reach the golden exit portal it unlocks, gathering embers on the way. The panel beside the maze keeps the run honest — a clock counting up against par, every step counted, and the map filling in as you explore.

## How to play

Move with WASD or the arrow keys, or click any corridor and the bearer pathfinds there. Shift dashes on a stamina bar. Space fires a lantern pulse that charts a wide ring of map and throws a guiding arrow to the key or the exit. C chalks the cell you stand in (it shows on the map), P pauses, R restarts the run, M mutes.

Shades patrol the corridors and hunt when you come close; a touch costs +10 seconds and throws you back to the floor's entrance, map and key kept. A wrong turn costs time — the dash is how you slip past. Clear all three floors for a grade from S to C, judged on time, catches and embers.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No network, no build step — the whole game is static files under `game/`, with WebAudio synth sounds and no assets. Add `?seed=42` for a different maze.

---

<sub>Entered on [make.fun](https://make.fun/?ref=cbk8hpf3&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>

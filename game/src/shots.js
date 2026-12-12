// Deterministic screenshot poses (?shot=cover|title|shade|finish).
// Each pose plays the real rules into a staged moment: it charts the
// corridors a run would have walked, sets the clock and counters, and
// leaves the game rendering that frame. No fake art — the same code
// the player sees.

import { bfsPath, cellXY } from './maze.js';
import { chartAround, startFloor, startRun } from './world.js';

// Chart every cell along a route, with the lantern's width around it.
function chartRoute(game, from, to) {
  const floor = game.floor;
  const path = bfsPath(floor.maze, from, to);
  const keepX = floor.player.x;
  const keepY = floor.player.y;
  for (const cell of path) {
    const { x, y } = cellXY(floor.maze, cell);
    floor.player.x = x + 0.5;
    floor.player.y = y + 0.5;
    chartAround(game, 2.6);
  }
  floor.player.x = keepX;
  floor.player.y = keepY;
  return path;
}

function placePlayer(game, cell) {
  const { x, y } = cellXY(game.floor.maze, cell);
  game.floor.player.x = x + 0.5;
  game.floor.player.y = y + 0.5;
  game.floor.player.cell = cell;
  chartAround(game, 3.4);
}

export function applyShot(game, name) {
  const floor = () => game.floor;
  if (name === 'title') {
    game.mode = 'title';
    chartRoute(game, floor().start, floor().key.cell);
    placePlayer(game, floor().start);
    return;
  }
  if (name === 'cover') {
    // Floor 2, key in hand, golden exit in lantern range, map well filled.
    startRun(game);
    game.floorIndex = 1;
    startFloor(game, 1);
    game.mode = 'play';
    chartRoute(game, floor().start, floor().key.cell);
    chartRoute(game, floor().key.cell, floor().exit);
    floor().key.taken = true;
    floor().hasKey = true;
    floor().embers[0].taken = true;
    floor().embers[1].taken = true;
    floor().embers[2].taken = true;
    game.totalEmbers = 5;
    const approach = bfsPath(floor().maze, floor().key.cell, floor().exit);
    const stand = approach[Math.max(0, approach.length - 5)];
    placePlayer(game, stand);
    floor().player.facing = 1;
    floor().time = 83;
    floor().steps = 214;
    game.totalTime = 158;
    game.totalSteps = 402;
    game.catches = 1;
    floor().message = 'Brass key taken! The golden exit is open.';
    floor().messageTime = 99;
    return;
  }
  if (name === 'shade') {
    // Floor 3: a shade closing in, pulse ring up, chalk on the chart.
    startRun(game);
    game.floorIndex = 2;
    startFloor(game, 2);
    game.mode = 'play';
    chartRoute(game, floor().start, floor().key.cell);
    const route = bfsPath(floor().maze, floor().start, floor().key.cell);
    const stand = route[Math.floor(route.length * 0.62)];
    placePlayer(game, stand);
    floor().chalk.add(route[Math.floor(route.length * 0.3)]);
    floor().chalk.add(route[Math.floor(route.length * 0.45)]);
    floor().chalk.add(stand);
    floor().embers[0].taken = true;
    floor().embers[1].taken = true;
    game.totalEmbers = 7;
    const shade = floor().shades[0];
    const near = route[Math.min(route.length - 1, Math.floor(route.length * 0.62) + 3)];
    const at = cellXY(floor().maze, near);
    shade.x = at.x + 0.5;
    shade.y = at.y + 0.5;
    shade.hunting = true;
    floor().pulseRing = 3.1;
    floor().pulseArrow = 2.4;
    floor().pulseCooldown = 4.2;
    floor().player.stamina = 0.42;
    floor().player.dashing = true;
    floor().time = 97;
    floor().steps = 286;
    game.totalTime = 292;
    game.totalSteps = 811;
    game.catches = 2;
    floor().message = 'A shade is hunting — dash!';
    floor().messageTime = 99;
    return;
  }
  if (name === 'finish') {
    startRun(game);
    game.floorIndex = 2;
    startFloor(game, 2);
    chartRoute(game, floor().start, floor().key.cell);
    chartRoute(game, floor().key.cell, floor().exit);
    placePlayer(game, floor().exit);
    floor().key.taken = true;
    floor().hasKey = true;
    game.floorResults = [
      { name: 'Floor 1 · The Shallows', time: 68, steps: 188, embers: 3, embersTotal: 4, mapped: 71 },
      { name: 'Floor 2 · The Drowned Halls', time: 112, steps: 324, embers: 5, embersTotal: 6, mapped: 78 },
      { name: 'Floor 3 · The Ember Deep', time: 164, steps: 499, embers: 6, embersTotal: 8, mapped: 74 },
    ];
    floor().time = 164;
    floor().steps = 499;
    floor().embers.forEach((ember, i) => { ember.taken = i < 6; });
    game.totalTime = 344;
    game.totalSteps = 1011;
    game.totalEmbers = 14;
    game.catches = 1;
    game.mode = 'finish';
  }
}

// Emberwick's rules: floors, the bearer, shades, key and exit, the clock
// and the step counter. Pure state + update; rendering lives in render.js
// and sound hooks are callbacks the caller wires up (game.onEvent).

import {
  CATCH_PENALTY_SECONDS, DASH_SPEED, FLOORS, LANTERN_RADIUS, PLAYER_RADIUS,
  PLAYER_SPEED, PULSE_ARROW_SECONDS, PULSE_COOLDOWN, PULSE_RADIUS,
  SHADE_HUNT_RANGE, SHADE_SPEED, STAMINA_DRAIN, STAMINA_MAX, STAMINA_REGEN,
} from './config.js';
import {
  bfsDistances, bfsPath, cellIndex, cellXY, deadEnds, farFromAll,
  farthestCell, generateMaze, hasWall, WALL_E, WALL_N, WALL_S, WALL_W,
} from './maze.js';
import { mulberry32, pick, shuffled } from './random.js';

export function createGame(seed) {
  const game = {
    seed,
    mode: 'title', // title | play | pause | floorclear | finish
    floorIndex: 0,
    totalTime: 0,
    totalSteps: 0,
    totalEmbers: 0,
    embersTotal: FLOORS.reduce((sum, f) => sum + f.embers, 0),
    catches: 0,
    mappedCells: 0,
    mappedTotal: FLOORS.reduce((sum, f) => sum + f.cols * f.rows, 0),
    floorResults: [],
    onEvent: () => {},
    time: 0, // wall-clock-ish animation time, always advancing
  };
  startFloor(game, 0);
  return game;
}

export function startRun(game) {
  game.floorIndex = 0;
  game.totalTime = 0;
  game.totalSteps = 0;
  game.totalEmbers = 0;
  game.catches = 0;
  game.mappedCells = 0;
  game.floorResults = [];
  startFloor(game, 0);
  game.mode = 'play';
}

export function startFloor(game, floorIndex) {
  const spec = FLOORS[floorIndex];
  const rng = mulberry32(game.seed + floorIndex * 7919);
  const maze = generateMaze(spec.cols, spec.rows, rng);
  const start = cellIndex(maze, 0, spec.rows - 1);
  const fromStart = bfsDistances(maze, start);
  const exit = farthestCell(fromStart, new Set([start]));
  const key = farFromAll(maze, [start, exit], new Set([start, exit]));
  const ends = shuffled(rng, deadEnds(maze).filter((c) => c !== start && c !== exit && c !== key));
  const embers = ends.slice(0, spec.embers).map((cell) => ({ cell, taken: false }));
  while (embers.length < spec.embers) {
    const cell = farFromAll(maze, [start, ...embers.map((e) => e.cell)], new Set([start, exit, key, ...embers.map((e) => e.cell)]));
    embers.push({ cell, taken: false });
  }
  const shades = [];
  for (let i = 0; i < spec.shades; i++) {
    const anchors = [start, ...shades.map((s) => s.cell)];
    const cell = farFromAll(maze, anchors, new Set([start, exit, key]));
    const { x, y } = cellXY(maze, cell);
    shades.push({ cell, x: x + 0.5, y: y + 0.5, path: [], repath: 0, hunting: false, wobble: rng() * 6.28 });
  }
  const startXY = cellXY(maze, start);
  game.floor = {
    spec,
    maze,
    rng,
    start,
    exit,
    key: { cell: key, taken: false },
    hasKey: false,
    embers,
    shades,
    explored: new Set(),
    chalk: new Set(),
    trail: [],
    time: 0,
    steps: 0,
    player: {
      x: startXY.x + 0.5, y: startXY.y + 0.5,
      cell: start, facing: 1, moving: false, walkPhase: 0,
      stamina: STAMINA_MAX, dashing: false,
    },
    clickPath: [],
    pulseCooldown: 0,
    pulseArrow: 0,
    pulseRing: 0,
    message: '',
    messageTime: 0,
    particles: [],
    shake: 0,
    invulnerable: 0,
  };
  chartAround(game, LANTERN_RADIUS);
}

export function playerCell(game) {
  const p = game.floor.player;
  return cellIndex(game.floor.maze, Math.floor(p.x), Math.floor(p.y));
}

export function chartAround(game, radius) {
  const floor = game.floor;
  const p = floor.player;
  const r = Math.ceil(radius);
  for (let y = Math.floor(p.y) - r; y <= Math.floor(p.y) + r; y++) {
    for (let x = Math.floor(p.x) - r; x <= Math.floor(p.x) + r; x++) {
      if (x < 0 || y < 0 || x >= floor.maze.cols || y >= floor.maze.rows) continue;
      const dx = x + 0.5 - p.x;
      const dy = y + 0.5 - p.y;
      if (dx * dx + dy * dy <= radius * radius) floor.explored.add(cellIndex(floor.maze, x, y));
    }
  }
}

export function mappedPercent(game) {
  const floor = game.floor;
  return Math.round((floor.explored.size / (floor.maze.cols * floor.maze.rows)) * 100);
}

export function objectiveText(game) {
  const floor = game.floor;
  if (!floor.hasKey) return 'Find the brass key, then the golden exit.';
  return 'Key in hand — reach the golden exit portal.';
}

function say(game, text, seconds = 2.6) {
  game.floor.message = text;
  game.floor.messageTime = seconds;
}

export function spawnParticles(game, x, y, count, color, speed = 1.6, life = 0.7) {
  const floor = game.floor;
  for (let i = 0; i < count; i++) {
    const angle = floor.rng() * Math.PI * 2;
    const v = speed * (0.35 + floor.rng() * 0.85);
    floor.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.4,
      life: life * (0.6 + floor.rng() * 0.7), maxLife: life, color,
      size: 0.035 + floor.rng() * 0.05,
    });
  }
}

// Wall rectangles around a point, for circle collision. Each wall of each
// nearby cell becomes a thin rect centred on the cell edge.
function nearbyWallRects(maze, x, y) {
  const rects = [];
  const t = 0.09; // half-thickness, in cells
  for (let cy = Math.floor(y) - 1; cy <= Math.floor(y) + 1; cy++) {
    for (let cx = Math.floor(x) - 1; cx <= Math.floor(x) + 1; cx++) {
      if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) continue;
      if (hasWall(maze, cx, cy, WALL_N)) rects.push({ x0: cx - t, y0: cy - t, x1: cx + 1 + t, y1: cy + t });
      if (hasWall(maze, cx, cy, WALL_S)) rects.push({ x0: cx - t, y0: cy + 1 - t, x1: cx + 1 + t, y1: cy + 1 + t });
      if (hasWall(maze, cx, cy, WALL_W)) rects.push({ x0: cx - t, y0: cy - t, x1: cx + t, y1: cy + 1 + t });
      if (hasWall(maze, cx, cy, WALL_E)) rects.push({ x0: cx + 1 - t, y0: cy - t, x1: cx + 1 + t, y1: cy + 1 + t });
    }
  }
  return rects;
}

export function collidesAt(maze, x, y, radius = PLAYER_RADIUS) {
  for (const r of nearbyWallRects(maze, x, y)) {
    const nearX = Math.max(r.x0, Math.min(x, r.x1));
    const nearY = Math.max(r.y0, Math.min(y, r.y1));
    const dx = x - nearX;
    const dy = y - nearY;
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}

function movePlayer(game, dx, dy) {
  const floor = game.floor;
  const p = floor.player;
  if (dx !== 0 && !collidesAt(floor.maze, p.x + dx, p.y)) p.x += dx;
  if (dy !== 0 && !collidesAt(floor.maze, p.x, p.y + dy)) p.y += dy;
  p.x = Math.max(PLAYER_RADIUS, Math.min(floor.maze.cols - PLAYER_RADIUS, p.x));
  p.y = Math.max(PLAYER_RADIUS, Math.min(floor.maze.rows - PLAYER_RADIUS, p.y));
}

export function setClickTarget(game, cell) {
  const floor = game.floor;
  const path = bfsPath(floor.maze, playerCell(game), cell);
  floor.clickPath = path.slice(1);
  return floor.clickPath.length > 0;
}

export function firePulse(game) {
  const floor = game.floor;
  if (floor.pulseCooldown > 0) return false;
  floor.pulseCooldown = PULSE_COOLDOWN;
  floor.pulseArrow = PULSE_ARROW_SECONDS;
  floor.pulseRing = 0.0001;
  chartAround(game, PULSE_RADIUS);
  game.onEvent('pulse');
  return true;
}

export function toggleChalk(game) {
  const floor = game.floor;
  const cell = playerCell(game);
  if (floor.chalk.has(cell)) floor.chalk.delete(cell);
  else floor.chalk.add(cell);
  game.onEvent('chalk');
}

function catchPlayer(game, shade) {
  const floor = game.floor;
  const p = floor.player;
  game.catches += 1;
  floor.time += CATCH_PENALTY_SECONDS;
  game.totalTime += CATCH_PENALTY_SECONDS;
  floor.shake = 0.45;
  spawnParticles(game, p.x, p.y, 26, '#ff5d6c', 2.4, 0.9);
  const startXY = cellXY(floor.maze, floor.start);
  p.x = startXY.x + 0.5;
  p.y = startXY.y + 0.5;
  p.cell = floor.start;
  floor.clickPath = [];
  floor.invulnerable = 2;
  say(game, `A shade caught you! +${CATCH_PENALTY_SECONDS}s — back to the entrance.`, 3.2);
  game.onEvent('caught');
  shade.path = [];
  shade.repath = 0;
}

function clearFloor(game) {
  const floor = game.floor;
  game.mappedCells += floor.explored.size;
  game.floorResults.push({
    name: floor.spec.name,
    time: floor.time,
    steps: floor.steps,
    embers: floor.embers.filter((e) => e.taken).length,
    embersTotal: floor.embers.length,
    mapped: mappedPercent(game),
  });
  spawnParticles(game, floor.player.x, floor.player.y, 60, '#ffd97a', 2.8, 1.3);
  if (game.floorIndex >= FLOORS.length - 1) {
    game.mode = 'finish';
    game.onEvent('finish');
  } else {
    game.mode = 'floorclear';
    game.onEvent('floorclear');
  }
}

export function advanceFloor(game) {
  game.floorIndex += 1;
  startFloor(game, game.floorIndex);
  game.mode = 'play';
}

function updateShades(game, dt) {
  const floor = game.floor;
  const p = floor.player;
  const pCell = playerCell(game);
  for (const shade of floor.shades) {
    shade.repath -= dt;
    if (shade.repath <= 0) {
      shade.repath = 0.45;
      shade.cell = cellIndex(floor.maze, Math.floor(shade.x), Math.floor(shade.y));
      const dist = bfsDistances(floor.maze, shade.cell);
      shade.hunting = dist[pCell] !== -1 && dist[pCell] <= SHADE_HUNT_RANGE;
      let goal;
      if (shade.hunting) goal = pCell;
      else if (!shade.patrolGoal || shade.cell === shade.patrolGoal) {
        shade.patrolGoal = pick(floor.rng, [...floor.explored].length > 8 ? [...floor.explored] : [floor.exit]);
        goal = shade.patrolGoal;
      } else goal = shade.patrolGoal;
      shade.path = bfsPath(floor.maze, shade.cell, goal).slice(1);
    }
    if (shade.path.length > 0) {
      const target = cellXY(floor.maze, shade.path[0]);
      const tx = target.x + 0.5;
      const ty = target.y + 0.5;
      const dx = tx - shade.x;
      const dy = ty - shade.y;
      const len = Math.hypot(dx, dy);
      const step = SHADE_SPEED * dt;
      if (len <= step) {
        shade.x = tx;
        shade.y = ty;
        shade.path.shift();
      } else {
        shade.x += (dx / len) * step;
        shade.y += (dy / len) * step;
      }
    }
    if (floor.rng() < dt * 6) {
      floor.particles.push({
        x: shade.x + (floor.rng() - 0.5) * 0.4, y: shade.y + 0.2,
        vx: 0, vy: -0.35, life: 0.8, maxLife: 0.8, color: '#4a3577', size: 0.07,
      });
    }
    const dx = p.x - shade.x;
    const dy = p.y - shade.y;
    if (floor.invulnerable <= 0 && dx * dx + dy * dy < 0.42 * 0.42) catchPlayer(game, shade);
  }
}

export function updateGame(game, dt, input) {
  game.time += dt;
  const floor = game.floor;
  // Particles and timers tick in every mode so panels stay alive.
  for (const particle of floor.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy -= 0.6 * dt;
  }
  floor.particles = floor.particles.filter((particle) => particle.life > 0);
  if (floor.messageTime > 0) floor.messageTime -= dt;
  if (floor.shake > 0) floor.shake = Math.max(0, floor.shake - dt);
  if (game.mode !== 'play') return;

  floor.time += dt;
  game.totalTime += dt;
  if (floor.pulseCooldown > 0) floor.pulseCooldown = Math.max(0, floor.pulseCooldown - dt);
  if (floor.pulseArrow > 0) floor.pulseArrow = Math.max(0, floor.pulseArrow - dt);
  if (floor.pulseRing > 0) {
    floor.pulseRing += dt * 9;
    if (floor.pulseRing > PULSE_RADIUS) floor.pulseRing = 0;
  }
  if (floor.invulnerable > 0) floor.invulnerable -= dt;

  const p = floor.player;
  let mx = input.moveX;
  let my = input.moveY;
  if (mx !== 0 || my !== 0) floor.clickPath = [];
  if (mx === 0 && my === 0 && floor.clickPath.length > 0) {
    const target = cellXY(floor.maze, floor.clickPath[0]);
    const dx = target.x + 0.5 - p.x;
    const dy = target.y + 0.5 - p.y;
    if (Math.hypot(dx, dy) < 0.09) floor.clickPath.shift();
    else {
      // Walk the corridor axis-first so corners never clip a wall.
      if (Math.abs(dx) > 0.06) mx = Math.sign(dx);
      else my = Math.sign(dy);
    }
  }
  const wantDash = input.dash && (mx !== 0 || my !== 0) && p.stamina > 0.02;
  p.dashing = wantDash;
  if (wantDash) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
  else p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);
  const speed = wantDash ? DASH_SPEED : PLAYER_SPEED;
  const len = Math.hypot(mx, my) || 1;
  p.moving = mx !== 0 || my !== 0;
  if (p.moving) {
    if (mx !== 0) p.facing = Math.sign(mx);
    p.walkPhase += dt * (wantDash ? 15 : 10);
    movePlayer(game, (mx / len) * speed * dt, (my / len) * speed * dt);
    if (floor.rng() < dt * (wantDash ? 22 : 7)) {
      floor.trail.push({ x: p.x, y: p.y + 0.28, life: 1.6 });
    }
  }
  for (const mark of floor.trail) mark.life -= dt;
  floor.trail = floor.trail.filter((mark) => mark.life > 0);

  const cell = playerCell(game);
  if (cell !== p.cell) {
    p.cell = cell;
    floor.steps += 1;
    game.totalSteps += 1;
    game.onEvent('step');
  }
  chartAround(game, LANTERN_RADIUS);

  if (!floor.key.taken && cell === floor.key.cell) {
    floor.key.taken = true;
    floor.hasKey = true;
    const keyXY = cellXY(floor.maze, cell);
    spawnParticles(game, keyXY.x + 0.5, keyXY.y + 0.5, 30, '#ffd97a', 2.2, 1);
    say(game, 'Brass key taken! The golden exit is open.');
    game.onEvent('key');
  }
  for (const ember of floor.embers) {
    if (!ember.taken && cell === ember.cell) {
      ember.taken = true;
      game.totalEmbers += 1;
      const at = cellXY(floor.maze, cell);
      spawnParticles(game, at.x + 0.5, at.y + 0.5, 18, '#ff7a3c', 1.8, 0.8);
      say(game, `Ember gathered (${game.totalEmbers}/${game.embersTotal}).`, 1.8);
      game.onEvent('ember');
    }
  }
  if (cell === floor.exit) {
    if (floor.hasKey) {
      clearFloor(game);
      return;
    }
    if (floor.messageTime <= 0) say(game, 'The exit is sealed — it wants the brass key.', 2.2);
  }
  updateShades(game, dt);
}

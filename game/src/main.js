// Emberwick entry point: canvas, game loop, input wiring, screenshot
// poses (?shot=) and the headless logic self-test (?selftest=1).

import { ensureAudio, playSound, toggleMute } from './audio.js';
import { VIEW_H, VIEW_W } from './config.js';
import { createInput } from './input.js';
import { bfsDistances, bfsPath, cellIndex, cellXY } from './maze.js';
import { renderGame, screenToCell } from './render.js';
import { applyShot } from './shots.js';
import {
  advanceFloor, collidesAt, createGame, firePulse, playerCell,
  setClickTarget, startRun, toggleChalk, updateGame,
} from './world.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const game = createGame(seed);
game.onEvent = (name) => playSound(name);
if (shot) applyShot(game, shot);

function confirm() {
  ensureAudio();
  if (game.mode === 'title') {
    startRun(game);
    playSound('start');
  } else if (game.mode === 'floorclear') {
    advanceFloor(game);
    playSound('start');
  } else if (game.mode === 'finish') {
    startRun(game);
    playSound('start');
  }
}

const input = createInput(canvas, {
  onAnyKey: () => ensureAudio(),
  onConfirm: confirm,
  onPulse: () => {
    if (game.mode === 'play') firePulse(game);
  },
  onChalk: () => {
    if (game.mode === 'play') toggleChalk(game);
  },
  onPause: () => {
    if (game.mode === 'play') game.mode = 'pause';
    else if (game.mode === 'pause') game.mode = 'play';
  },
  onRestart: () => {
    if (game.mode !== 'title') {
      startRun(game);
      playSound('start');
    }
  },
  onMute: () => toggleMute(),
  onClick: (x, y) => {
    ensureAudio();
    if (game.mode === 'title' || game.mode === 'floorclear' || game.mode === 'finish') {
      confirm();
      return;
    }
    if (game.mode !== 'play') return;
    const cell = screenToCell(game, x, y);
    if (cell >= 0) setClickTarget(game, cell);
  },
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (shot) {
    game.time += dt;
    renderGame(ctx, game);
  } else {
    updateGame(game, dt, input);
    renderGame(ctx, game);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- headless self-test: ?selftest=1 plays the rules and reports ----
function runSelfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  const idle = { moveX: 0, moveY: 0, dash: false };
  const step = (g, seconds, inp = idle) => {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) updateGame(g, 1 / 60, inp);
  };
  const teleport = (g, cell) => {
    const { x, y } = cellXY(g.floor.maze, cell);
    g.floor.player.x = x + 0.5;
    g.floor.player.y = y + 0.5;
  };

  const g = createGame(7);
  const maze = g.floor.maze;
  const dist = bfsDistances(maze, g.floor.start);
  check('maze fully connected', [...dist].every((d) => d >= 0));
  check('exit is not the start', g.floor.exit !== g.floor.start);
  check('key is not start or exit', g.floor.key.cell !== g.floor.start && g.floor.key.cell !== g.floor.exit);
  check('route start->key->exit exists',
    bfsPath(maze, g.floor.start, g.floor.key.cell).length > 2 &&
    bfsPath(maze, g.floor.key.cell, g.floor.exit).length > 2);
  check('embers placed', g.floor.embers.length === 4);
  check('shade placed', g.floor.shades.length === 1);

  startRun(g);
  const exploredAtStart = g.floor.explored.size;
  check('map starts partly charted', exploredAtStart > 4);
  const beforeX = g.floor.player.x;
  step(g, 0.5, { moveX: 1, moveY: 0, dash: false });
  check('player moves or is walled', g.floor.player.x !== beforeX || collidesAt(maze, beforeX + 0.5, g.floor.player.y));
  check('clock counts up', g.floor.time > 0.4 && g.totalTime > 0.4);

  // Walk the click-path to the key: steps counted, map grows, key taken.
  setClickTarget(g, g.floor.key.cell);
  step(g, 40);
  check('click path reaches the key', g.floor.hasKey === true);
  check('steps were counted', g.floor.steps > 10 && g.totalSteps === g.floor.steps);
  check('map filled while walking', g.floor.explored.size > exploredAtStart + 20);

  // Pulse: fires once, then cools down.
  check('pulse fires', firePulse(g) === true);
  check('pulse cools down', firePulse(g) === false);

  // Ember pickup by standing on it.
  const ember = g.floor.embers.find((e) => !e.taken);
  teleport(g, ember.cell);
  step(g, 0.1);
  check('ember gathered', ember.taken && g.totalEmbers >= 1);

  // Shade catch: +10s, back at the entrance.
  const shade = g.floor.shades[0];
  g.floor.invulnerable = 0;
  shade.x = g.floor.player.x;
  shade.y = g.floor.player.y;
  const timeBefore = g.floor.time;
  step(g, 0.1);
  check('shade catch penalises and respawns',
    g.catches === 1 && g.floor.time >= timeBefore + 10 && playerCell(g) === g.floor.start);

  // Locked exit refuses without the key (fresh floor), opens with it.
  const g2 = createGame(11);
  startRun(g2);
  teleport(g2, g2.floor.exit);
  step(g2, 0.1);
  check('sealed exit refuses without key', g2.mode === 'play');
  teleport(g2, g2.floor.key.cell);
  step(g2, 0.1);
  teleport(g2, g2.floor.exit);
  step(g2, 0.1);
  check('key opens the exit to floor clear', g2.mode === 'floorclear' && g2.floorResults.length === 1);
  advanceFloor(g2);
  check('second floor is bigger', g2.floor.maze.cols === 27 && g2.mode === 'play');
  teleport(g2, g2.floor.key.cell);
  step(g2, 0.1);
  teleport(g2, g2.floor.exit);
  step(g2, 0.1);
  advanceFloor(g2);
  teleport(g2, g2.floor.key.cell);
  step(g2, 0.1);
  teleport(g2, g2.floor.exit);
  step(g2, 0.1);
  check('third floor finish', g2.mode === 'finish' && g2.floorResults.length === 3);
  check('wall collision exists somewhere',
    collidesAt(maze, 0.02, 0.02) === true);
  check('start cell centre is free',
    collidesAt(maze, cellXY(maze, g.floor.start).x + 0.5, cellXY(maze, g.floor.start).y + 0.5) === false);
  void cellIndex;

  const passed = results.filter((r) => r.startsWith('PASS')).length;
  const summary = `SELFTEST ${passed}/${results.length} PASS`;
  document.title = summary;
  window.__selftest = { summary, results };
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = [summary, ...results].join('\n');
  document.body.appendChild(pre);
  return summary;
}

if (params.get('selftest') === '1') runSelfTest();

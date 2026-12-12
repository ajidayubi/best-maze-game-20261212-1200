// Maze cutting and pathfinding. A maze is a grid of cells; each cell's
// walls are a bitmask (N=1, E=2, S=4, W=8). The cutter is an iterative
// recursive backtracker, then a braid pass knocks through some dead-end
// walls so the maze has loops: a wrong turn costs time, not the run.

import { randInt, shuffled } from './random.js';

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S, name: 'north' },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W, name: 'east' },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N, name: 'south' },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E, name: 'west' },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function cellXY(maze, index) {
  return { x: index % maze.cols, y: Math.floor(index / maze.cols) };
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function hasWall(maze, x, y, wallBit) {
  return (maze.walls[cellIndex(maze, x, y)] & wallBit) !== 0;
}

export function openNeighbours(maze, index) {
  const { x, y } = cellXY(maze, index);
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inBounds(maze, nx, ny) && !hasWall(maze, x, y, dir.wall)) {
      out.push(cellIndex(maze, nx, ny));
    }
  }
  return out;
}

export function generateMaze(cols, rows, rng) {
  const maze = { cols, rows, walls: new Uint8Array(cols * rows).fill(15) };
  const visited = new Uint8Array(cols * rows);
  const stack = [cellIndex(maze, 0, rows - 1)];
  visited[stack[0]] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const { x, y } = cellXY(maze, current);
    const options = DIRS.filter((dir) => {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      return inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[randInt(rng, options.length)];
    const next = cellIndex(maze, x + dir.dx, y + dir.dy);
    maze.walls[current] &= ~dir.wall;
    maze.walls[next] &= ~dir.opposite;
    visited[next] = 1;
    stack.push(next);
  }
  braidMaze(maze, rng, 0.55);
  return maze;
}

// Knock through a wall at a share of the dead ends, making loops.
export function braidMaze(maze, rng, share) {
  const ends = shuffled(rng, deadEnds(maze));
  for (const index of ends) {
    if (rng() > share) continue;
    const { x, y } = cellXY(maze, index);
    const closed = DIRS.filter((dir) => {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      return inBounds(maze, nx, ny) && hasWall(maze, x, y, dir.wall);
    });
    if (closed.length === 0) continue;
    const dir = closed[randInt(rng, closed.length)];
    const next = cellIndex(maze, x + dir.dx, y + dir.dy);
    maze.walls[index] &= ~dir.wall;
    maze.walls[next] &= ~dir.opposite;
  }
}

export function deadEnds(maze) {
  const out = [];
  for (let i = 0; i < maze.walls.length; i++) {
    if (openNeighbours(maze, i).length === 1) out.push(i);
  }
  return out;
}

// Breadth-first distances from a cell; -1 where unreachable.
export function bfsDistances(maze, start) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[start] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of openNeighbours(maze, current)) {
      if (dist[next] === -1) {
        dist[next] = dist[current] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest open path between two cells, both ends included; [] if none.
export function bfsPath(maze, start, goal) {
  if (start === goal) return [start];
  const cameFrom = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [start];
  cameFrom[start] = -1;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of openNeighbours(maze, current)) {
      if (cameFrom[next] !== -2) continue;
      cameFrom[next] = current;
      if (next === goal) {
        const path = [goal];
        let at = goal;
        while (cameFrom[at] !== -1) {
          at = cameFrom[at];
          path.push(at);
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return [];
}

export function farthestCell(distances, exclude = new Set()) {
  let best = -1;
  let bestDist = -1;
  for (let i = 0; i < distances.length; i++) {
    if (exclude.has(i)) continue;
    if (distances[i] > bestDist) {
      bestDist = distances[i];
      best = i;
    }
  }
  return best;
}

// A cell that is far from every anchor at once (for the key): maximise
// the smallest distance to any anchor, so it is never on the direct route.
export function farFromAll(maze, anchors, exclude = new Set()) {
  const fields = anchors.map((a) => bfsDistances(maze, a));
  let best = -1;
  let bestScore = -1;
  for (let i = 0; i < maze.cols * maze.rows; i++) {
    if (exclude.has(i)) continue;
    let score = Infinity;
    for (const field of fields) score = Math.min(score, field[i]);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

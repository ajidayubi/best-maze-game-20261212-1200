// Drawing Emberwick: the lantern-lit maze viewport, the always-on panel
// with clock, counters and the filling map, and the title / clear /
// finish panels. Everything is canvas shapes — no image assets.

import {
  CELL, formatTime, GAME_SUBTITLE, GAME_TITLE, gradeForRun, MAZE_W,
  PALETTE, PANEL_X, PULSE_COOLDOWN, VIEW_H, VIEW_W,
} from './config.js';
import { cellIndex, cellXY, hasWall, WALL_E, WALL_N, WALL_S, WALL_W } from './maze.js';
import { mappedPercent, objectiveText } from './world.js';

function hashCell(index, salt) {
  let h = (index * 2654435761 + salt * 40503) >>> 0;
  h ^= h >> 13;
  h = Math.imul(h, 0x5bd1e995);
  return ((h ^ (h >> 15)) >>> 0) / 4294967296;
}

export function cameraFor(game) {
  const floor = game.floor;
  const p = floor.player;
  const mazePxW = floor.maze.cols * CELL;
  const mazePxH = floor.maze.rows * CELL;
  let camX = p.x * CELL - MAZE_W / 2;
  let camY = p.y * CELL - VIEW_H / 2;
  camX = mazePxW <= MAZE_W ? (mazePxW - MAZE_W) / 2 : Math.max(0, Math.min(mazePxW - MAZE_W, camX));
  camY = mazePxH <= VIEW_H ? (mazePxH - VIEW_H) / 2 : Math.max(0, Math.min(mazePxH - VIEW_H, camY));
  if (floor.shake > 0) {
    camX += Math.sin(game.time * 71) * floor.shake * 14;
    camY += Math.cos(game.time * 83) * floor.shake * 11;
  }
  return { camX, camY };
}

export function screenToCell(game, sx, sy) {
  const { camX, camY } = cameraFor(game);
  const cx = Math.floor((sx + camX) / CELL);
  const cy = Math.floor((sy + camY) / CELL);
  const maze = game.floor.maze;
  if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) return -1;
  return cellIndex(maze, cx, cy);
}

function drawFloorCell(ctx, game, cx, cy, px, py) {
  const index = cellIndex(game.floor.maze, cx, cy);
  ctx.fillStyle = (cx + cy) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillRect(px, py, CELL, CELL);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
  // Moss and cracks, placed by a per-cell hash so they never swim.
  if (hashCell(index, 1) < 0.34) {
    ctx.fillStyle = 'rgba(63,125,90,0.5)';
    const mx = px + 6 + hashCell(index, 2) * (CELL - 16);
    const my = py + 6 + hashCell(index, 3) * (CELL - 16);
    ctx.beginPath();
    ctx.ellipse(mx, my, 5 + hashCell(index, 4) * 6, 3 + hashCell(index, 5) * 4, hashCell(index, 6) * 3, 0, 6.29);
    ctx.fill();
  }
  if (hashCell(index, 7) < 0.22) {
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    let x = px + 8 + hashCell(index, 8) * 20;
    let y = py + 6;
    ctx.moveTo(x, y);
    for (let i = 0; i < 3; i++) {
      x += (hashCell(index, 9 + i) - 0.5) * 16;
      y += 11;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawWallSegment(ctx, x0, y0, x1, y1) {
  ctx.lineCap = 'square';
  ctx.strokeStyle = PALETTE.stoneDark;
  ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = PALETTE.stone;
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = PALETTE.stoneCap;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x0, y0 - 2.5); ctx.lineTo(x1, y1 - 2.5); ctx.stroke();
}

function drawExitPortal(ctx, game, px, py) {
  const t = game.time;
  const cx = px + CELL / 2;
  const cy = py + CELL / 2;
  // Light column rising over the walls: the way out is always findable.
  const beam = ctx.createLinearGradient(0, py - 150, 0, py + CELL);
  beam.addColorStop(0, 'rgba(255,217,122,0)');
  beam.addColorStop(1, 'rgba(255,217,122,0.35)');
  ctx.fillStyle = beam;
  ctx.fillRect(cx - 9, py - 150, 18, 150 + CELL);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 52);
  glow.addColorStop(0, 'rgba(255,217,122,0.75)');
  glow.addColorStop(1, 'rgba(255,217,122,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 52, 0, 6.29); ctx.fill();
  // Golden arch.
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 15, py + CELL - 4);
  ctx.lineTo(cx - 15, cy - 4);
  ctx.arc(cx, cy - 4, 15, Math.PI, 0);
  ctx.lineTo(cx + 15, py + CELL - 4);
  ctx.stroke();
  // Swirling portal surface.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 12, py + CELL - 4);
  ctx.lineTo(cx - 12, cy - 4);
  ctx.arc(cx, cy - 4, 12, Math.PI, 0);
  ctx.lineTo(cx + 12, py + CELL - 4);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = game.floor.hasKey ? '#7a4d12' : '#3a2c14';
  ctx.fillRect(cx - 13, py, 26, CELL);
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = `rgba(255,217,122,${0.75 - i * 0.16})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 3 + i * 3.4, t * (1.6 - i * 0.3), t * (1.6 - i * 0.3) + 4.2);
    ctx.stroke();
  }
  ctx.restore();
  if (!game.floor.hasKey) {
    // Sealed: crossed bars and a padlock.
    ctx.strokeStyle = '#8b93b8';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 8); ctx.lineTo(cx + 13, cy + 14);
    ctx.moveTo(cx + 13, cy - 8); ctx.lineTo(cx - 13, cy + 14);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(cx - 6, cy + 1, 12, 10);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx, cy + 1, 4.6, Math.PI, 0); ctx.stroke();
  }
  ctx.fillStyle = PALETTE.goldBright;
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', cx, py - 6);
}

function drawKey(ctx, game, px, py) {
  const t = game.time;
  const cx = px + CELL / 2;
  const cy = py + CELL / 2 + Math.sin(t * 2.6) * 3;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 34);
  glow.addColorStop(0, 'rgba(255,217,122,0.65)');
  glow.addColorStop(1, 'rgba(255,217,122,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, 6.29); ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.arc(cx - 8, cy, 6.5, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 2, cy); ctx.lineTo(cx + 14, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 9, cy); ctx.lineTo(cx + 9, cy + 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 14, cy); ctx.lineTo(cx + 14, cy + 9); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + i * 2.1;
    ctx.fillRect(cx + Math.cos(a) * 16 - 1.4, cy + Math.sin(a) * 11 - 1.4, 2.8, 2.8);
  }
}

function drawEmber(ctx, game, px, py, index) {
  const t = game.time;
  const cx = px + CELL / 2;
  const cy = py + CELL / 2;
  const pulse = 0.75 + Math.sin(t * 3.4 + index) * 0.25;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 30 * pulse);
  glow.addColorStop(0, 'rgba(255,122,60,0.8)');
  glow.addColorStop(1, 'rgba(255,122,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 30 * pulse, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3a2c14';
  ctx.fillRect(cx - 7, cy + 5, 14, 5);
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 11 * pulse);
  ctx.quadraticCurveTo(cx + 7, cy - 1, cx + 4.5, cy + 5);
  ctx.quadraticCurveTo(cx, cy + 8, cx - 4.5, cy + 5);
  ctx.quadraticCurveTo(cx - 7, cy - 1, cx, cy - 11 * pulse);
  ctx.fill();
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath(); ctx.arc(cx, cy + 1, 2.6, 0, 6.29); ctx.fill();
}

function drawShade(ctx, game, shade, sx, sy) {
  const t = game.time;
  const bob = Math.sin(t * 3.1 + shade.wobble) * 3;
  ctx.save();
  ctx.translate(sx, sy + bob);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 40);
  glow.addColorStop(0, 'rgba(74,53,119,0.55)');
  glow.addColorStop(1, 'rgba(74,53,119,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 40, 0, 6.29); ctx.fill();
  ctx.fillStyle = PALETTE.shade;
  ctx.beginPath();
  ctx.moveTo(-13, 16);
  ctx.quadraticCurveTo(-16, -12, 0, -19);
  ctx.quadraticCurveTo(16, -12, 13, 16);
  for (let i = 0; i < 4; i++) {
    const x = 13 - (i + 0.5) * 6.5;
    ctx.quadraticCurveTo(x + 3, 10 + Math.sin(t * 6 + i * 1.7 + shade.wobble) * 4, x, 16);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,92,199,0.8)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const look = shade.hunting ? 2.4 : 0;
  ctx.fillStyle = PALETTE.shadeEye;
  ctx.shadowColor = PALETTE.shadeEye;
  ctx.shadowBlur = shade.hunting ? 9 : 4;
  ctx.beginPath(); ctx.arc(-5 + look, -5, 2.6, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(5 + look, -5, 2.6, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawBearer(ctx, game, sx, sy) {
  const p = game.floor.player;
  const t = game.time;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3.4 : Math.sin(t * 2.2) * 1.1;
  const flicker = 0.92 + Math.sin(t * 11) * 0.05 + Math.sin(t * 23.7) * 0.03;
  // Lantern light pool.
  const pool = ctx.createRadialGradient(sx, sy, 4, sx, sy, CELL * 2.5 * flicker);
  pool.addColorStop(0, 'rgba(255,196,86,0.34)');
  pool.addColorStop(0.6, 'rgba(255,166,66,0.14)');
  pool.addColorStop(1, 'rgba(255,166,66,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.arc(sx, sy, CELL * 2.5 * flicker, 0, 6.29); ctx.fill();
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 17, 13, 5, 0, 0, 6.29); ctx.fill();
  ctx.save();
  ctx.translate(sx, sy - bob);
  if (game.floor.invulnerable > 0 && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Cloak.
  ctx.fillStyle = PALETTE.tealDark;
  ctx.beginPath();
  ctx.moveTo(-12, 17);
  ctx.quadraticCurveTo(-14, -6, -6, -14);
  ctx.quadraticCurveTo(0, -19, 6, -14);
  ctx.quadraticCurveTo(14, -6, 12, 17);
  ctx.quadraticCurveTo(0, 12, -12, 17);
  ctx.fill();
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.moveTo(-9, 16);
  ctx.quadraticCurveTo(-10, -4, -4, -12);
  ctx.quadraticCurveTo(0, -15, 4, -12);
  ctx.quadraticCurveTo(10, -4, 9, 16);
  ctx.quadraticCurveTo(0, 12, -9, 16);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#0e5f56';
  ctx.beginPath(); ctx.arc(0, -11, 9.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(p.facing * 1.6, -10, 6.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#26304d';
  ctx.beginPath(); ctx.arc(p.facing * 3.4 - 2.2, -11, 1.15, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(p.facing * 3.4 + 2.2, -11, 1.15, 0, 6.29); ctx.fill();
  // Scarf.
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-6, -4.5, 12, 3.6);
  // Arm + swinging lantern.
  const swing = Math.sin(p.moving ? p.walkPhase : t * 2.2) * 4;
  const lx = p.facing * 17;
  const ly = 4 + swing * 0.4;
  ctx.strokeStyle = PALETTE.tealDark;
  ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.moveTo(p.facing * 7, 0); ctx.lineTo(lx, ly - 7); ctx.stroke();
  ctx.strokeStyle = '#6b5320';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(lx, ly - 7); ctx.lineTo(lx, ly - 3); ctx.stroke();
  ctx.fillStyle = '#2c2410';
  ctx.fillRect(lx - 5.5, ly - 3, 11, 13);
  ctx.fillStyle = `rgba(255,214,110,${flicker})`;
  ctx.fillRect(lx - 3.6, ly - 1, 7.2, 9);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath(); ctx.arc(lx, ly + 3.5, 2.4, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawMazeViewport(ctx, game) {
  const floor = game.floor;
  const maze = floor.maze;
  const { camX, camY } = cameraFor(game);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, MAZE_W, VIEW_H);
  ctx.clip();
  ctx.fillStyle = '#070a16';
  ctx.fillRect(0, 0, MAZE_W, VIEW_H);
  const x0 = Math.max(0, Math.floor(camX / CELL) - 1);
  const x1 = Math.min(maze.cols - 1, Math.ceil((camX + MAZE_W) / CELL) + 1);
  const y0 = Math.max(0, Math.floor(camY / CELL) - 1);
  const y1 = Math.min(maze.rows - 1, Math.ceil((camY + VIEW_H) / CELL) + 1);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const px = cx * CELL - camX;
      const py = cy * CELL - camY;
      if (floor.explored.has(cellIndex(maze, cx, cy))) drawFloorCell(ctx, game, cx, cy, px, py);
      else {
        ctx.fillStyle = '#11162c';
        ctx.fillRect(px, py, CELL, CELL);
      }
    }
  }
  // Footprint trail.
  for (const mark of floor.trail) {
    ctx.fillStyle = `rgba(232,220,192,${Math.min(0.4, mark.life * 0.3)})`;
    ctx.beginPath();
    ctx.ellipse(mark.x * CELL - camX, mark.y * CELL - camY, 3.4, 2, 0.6, 0, 6.29);
    ctx.fill();
  }
  // Click-to-walk route dots.
  ctx.fillStyle = 'rgba(46,196,182,0.75)';
  for (const cell of floor.clickPath) {
    const { x, y } = cellXY(maze, cell);
    ctx.beginPath();
    ctx.arc((x + 0.5) * CELL - camX, (y + 0.5) * CELL - camY, 3.2, 0, 6.29);
    ctx.fill();
  }
  // Chalk marks.
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 2.6;
  for (const cell of floor.chalk) {
    const { x, y } = cellXY(maze, cell);
    const px = x * CELL - camX;
    const py = y * CELL - camY;
    ctx.beginPath();
    ctx.moveTo(px + 13, py + 13); ctx.lineTo(px + CELL - 13, py + CELL - 13);
    ctx.moveTo(px + CELL - 13, py + 13); ctx.lineTo(px + 13, py + CELL - 13);
    ctx.stroke();
  }
  // Embers, key, exit (only where charted; the exit beam always shows).
  floor.embers.forEach((ember, i) => {
    if (ember.taken || !floor.explored.has(ember.cell)) return;
    const { x, y } = cellXY(maze, ember.cell);
    drawEmber(ctx, game, x * CELL - camX, y * CELL - camY, i);
  });
  if (!floor.key.taken && floor.explored.has(floor.key.cell)) {
    const { x, y } = cellXY(maze, floor.key.cell);
    drawKey(ctx, game, x * CELL - camX, y * CELL - camY);
  }
  {
    const { x, y } = cellXY(maze, floor.exit);
    drawExitPortal(ctx, game, x * CELL - camX, y * CELL - camY);
  }
  // Walls of charted cells.
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      if (!floor.explored.has(cellIndex(maze, cx, cy))) continue;
      const px = cx * CELL - camX;
      const py = cy * CELL - camY;
      if (hasWall(maze, cx, cy, WALL_N)) drawWallSegment(ctx, px - 4, py, px + CELL + 4, py);
      if (hasWall(maze, cx, cy, WALL_S)) drawWallSegment(ctx, px - 4, py + CELL, px + CELL + 4, py + CELL);
      if (hasWall(maze, cx, cy, WALL_W)) drawWallSegment(ctx, px, py - 4, px, py + CELL + 4);
      if (hasWall(maze, cx, cy, WALL_E)) drawWallSegment(ctx, px + CELL, py - 4, px + CELL, py + CELL + 4);
    }
  }
  // Start marker.
  {
    const { x, y } = cellXY(maze, floor.start);
    ctx.fillStyle = 'rgba(46,196,182,0.9)';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('START', (x + 0.5) * CELL - camX, y * CELL - camY + 13);
  }
  for (const shade of floor.shades) {
    const cell = cellIndex(maze, Math.floor(shade.x), Math.floor(shade.y));
    if (!floor.explored.has(cell) && !shade.hunting) continue;
    drawShade(ctx, game, shade, shade.x * CELL - camX, shade.y * CELL - camY);
  }
  drawBearer(ctx, game, floor.player.x * CELL - camX, floor.player.y * CELL - camY);
  // Particles.
  for (const particle of floor.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x * CELL - camX, particle.y * CELL - camY, particle.size * CELL, 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Pulse ring + guiding arrow.
  const px = floor.player.x * CELL - camX;
  const py = floor.player.y * CELL - camY;
  if (floor.pulseRing > 0) {
    ctx.strokeStyle = 'rgba(255,217,122,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py, floor.pulseRing * CELL, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,217,122,0.35)';
    ctx.beginPath(); ctx.arc(px, py, floor.pulseRing * CELL * 0.72, 0, 6.29); ctx.stroke();
  }
  if (floor.pulseArrow > 0) {
    const goal = floor.hasKey ? floor.exit : floor.key.cell;
    const g = cellXY(maze, goal);
    const angle = Math.atan2(g.y + 0.5 - floor.player.y, g.x + 0.5 - floor.player.x);
    ctx.save();
    ctx.translate(px + Math.cos(angle) * 58, py + Math.sin(angle) * 58);
    ctx.rotate(angle);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-8, -9); ctx.lineTo(-3, 0); ctx.lineTo(-8, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Lantern darkness: bright at the bearer, deep at the edges.
  const dark = ctx.createRadialGradient(px, py, CELL * 1.7, px, py, CELL * 8.6);
  dark.addColorStop(0, 'rgba(4,6,16,0)');
  dark.addColorStop(0.55, 'rgba(4,6,16,0.2)');
  dark.addColorStop(1, 'rgba(4,6,16,0.58)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, MAZE_W, VIEW_H);
  ctx.restore();
}

function panelText(ctx, text, x, y, { font = '15px Georgia, serif', color = PALETTE.parchment, align = 'left' } = {}) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function drawBar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(x, y, w, 9);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 9);
  panelText(ctx, label, x, y - 5, { font: '11px Georgia, serif', color: PALETTE.parchmentDim });
}

function drawMap(ctx, game, x, y, w, h) {
  const floor = game.floor;
  const maze = floor.maze;
  ctx.fillStyle = '#0a0e20';
  ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 6, y - 6, w + 12, h + 12);
  const cw = w / maze.cols;
  const ch = h / maze.rows;
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      if (!floor.explored.has(cellIndex(maze, cx, cy))) continue;
      ctx.fillStyle = (cx + cy) % 2 === 0 ? '#39436e' : '#323c63';
      ctx.fillRect(x + cx * cw, y + cy * ch, cw + 0.6, ch + 0.6);
    }
  }
  ctx.strokeStyle = '#12172e';
  ctx.lineWidth = Math.max(1.4, cw * 0.24);
  ctx.beginPath();
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      if (!floor.explored.has(cellIndex(maze, cx, cy))) continue;
      const px = x + cx * cw;
      const py = y + cy * ch;
      if (hasWall(maze, cx, cy, WALL_N)) { ctx.moveTo(px, py); ctx.lineTo(px + cw, py); }
      if (hasWall(maze, cx, cy, WALL_S)) { ctx.moveTo(px, py + ch); ctx.lineTo(px + cw, py + ch); }
      if (hasWall(maze, cx, cy, WALL_W)) { ctx.moveTo(px, py); ctx.lineTo(px, py + ch); }
      if (hasWall(maze, cx, cy, WALL_E)) { ctx.moveTo(px + cw, py); ctx.lineTo(px + cw, py + ch); }
    }
  }
  ctx.stroke();
  const dot = (cell, color, r) => {
    const { x: cx, y: cy } = cellXY(maze, cell);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + (cx + 0.5) * cw, y + (cy + 0.5) * ch, r, 0, 6.29);
    ctx.fill();
  };
  for (const cell of floor.chalk) dot(cell, PALETTE.chalk, 2.2);
  for (const ember of floor.embers) {
    if (!ember.taken && floor.explored.has(ember.cell)) dot(ember.cell, PALETTE.ember, 3);
  }
  if (!floor.key.taken && floor.explored.has(floor.key.cell)) dot(floor.key.cell, PALETTE.goldBright, 4);
  // The exit beacon shows on the chart from the start.
  dot(floor.exit, PALETTE.gold, 5);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.6;
  const ex = cellXY(maze, floor.exit);
  ctx.beginPath();
  ctx.arc(x + (ex.x + 0.5) * cw, y + (ex.y + 0.5) * ch, 7 + Math.sin(game.time * 3) * 1.6, 0, 6.29);
  ctx.stroke();
  dot(floor.start, PALETTE.teal, 3);
  const p = floor.player;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x + p.x * cw, y + p.y * ch, 4.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath(); ctx.arc(x + p.x * cw, y + p.y * ch, 3.2, 0, 6.29); ctx.fill();
}

function drawPanel(ctx, game) {
  const floor = game.floor;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(PANEL_X, 0, VIEW_W - PANEL_X, VIEW_H);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(PANEL_X, 0, 3, VIEW_H);
  const x = PANEL_X + 24;
  const right = VIEW_W - 24;
  panelText(ctx, GAME_TITLE, x, 44, { font: 'bold 34px Georgia, serif', color: PALETTE.goldBright });
  panelText(ctx, GAME_SUBTITLE, x, 68, { font: 'italic 15px Georgia, serif', color: PALETTE.parchmentDim });
  panelText(ctx, floor.spec.name, x, 96, { font: 'bold 17px Georgia, serif', color: PALETTE.teal });

  // The timed, counted run.
  panelText(ctx, 'TIME', x, 128, { font: '12px Georgia, serif', color: PALETTE.parchmentDim });
  panelText(ctx, formatTime(floor.time), x, 166, { font: 'bold 42px Georgia, serif', color: PALETTE.parchment });
  panelText(ctx, `par ${formatTime(floor.spec.par)}`, x + 128, 166, { font: '15px Georgia, serif', color: floor.time <= floor.spec.par ? PALETTE.good : PALETTE.danger });
  panelText(ctx, `run ${formatTime(game.totalTime)}`, right, 166, { font: '15px Georgia, serif', color: PALETTE.parchmentDim, align: 'right' });

  const stats = [
    ['STEPS', String(floor.steps)],
    ['EMBERS', `${floor.embers.filter((e) => e.taken).length}/${floor.embers.length}`],
    ['KEY', floor.hasKey ? 'held' : floor.key.taken ? 'held' : 'not yet'],
    ['CAUGHT', `${game.catches} (+10s)`],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + (i % 2) * 176;
    const sy = 196 + Math.floor(i / 2) * 44;
    panelText(ctx, label, sx, sy, { font: '11px Georgia, serif', color: PALETTE.parchmentDim });
    panelText(ctx, value, sx, sy + 24, {
      font: 'bold 21px Georgia, serif',
      color: label === 'KEY' && floor.hasKey ? PALETTE.goldBright : PALETTE.parchment,
    });
  });

  panelText(ctx, `MAP — ${mappedPercent(game)}% charted`, x, 302, { font: 'bold 14px Georgia, serif', color: PALETTE.parchment });
  drawMap(ctx, game, x, 316, 352, 238);

  panelText(ctx, objectiveText(game), x, 584, { font: 'italic 14.5px Georgia, serif', color: PALETTE.goldBright });
  drawBar(ctx, x, 612, 168, floor.player.stamina, PALETTE.teal, 'DASH (Shift)');
  drawBar(ctx, x + 184, 612, 168, 1 - floor.pulseCooldown / PULSE_COOLDOWN,
    floor.pulseCooldown <= 0 ? PALETTE.gold : PALETTE.parchmentDim,
    floor.pulseCooldown <= 0 ? 'PULSE ready (Space)' : `PULSE ${floor.pulseCooldown.toFixed(1)}s`);
  panelText(ctx, 'WASD/arrows move · click a corridor to walk there', x, 646, { font: '12.5px Georgia, serif', color: PALETTE.parchmentDim });
  panelText(ctx, 'Space pulse · C chalk · P pause · R restart · M mute', x, 666, { font: '12.5px Georgia, serif', color: PALETTE.parchmentDim });
  panelText(ctx, 'Shades hunt close and cost +10s. Dash past them.', x, 686, { font: '12.5px Georgia, serif', color: PALETTE.parchmentDim });
}

function drawMessage(ctx, game) {
  const floor = game.floor;
  if (floor.messageTime <= 0 || !floor.message) return;
  ctx.font = 'bold 19px Georgia, serif';
  const w = ctx.measureText(floor.message).width + 44;
  const x = (MAZE_W - w) / 2;
  const y = VIEW_H - 64;
  ctx.fillStyle = 'rgba(10,13,29,0.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 40, 10); ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, 40, 10); ctx.stroke();
  panelText(ctx, floor.message, MAZE_W / 2, y + 26, { font: 'bold 19px Georgia, serif', color: PALETTE.parchment, align: 'center' });
}

function overlayPanel(ctx, w, h) {
  const x = (MAZE_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(6,8,20,0.62)';
  ctx.fillRect(0, 0, MAZE_W, VIEW_H);
  ctx.fillStyle = 'rgba(16,21,42,0.96)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.stroke();
  return { x, y, cx: MAZE_W / 2 };
}

function drawTitle(ctx, game) {
  const { cx, y } = overlayPanel(ctx, 640, 470);
  panelText(ctx, GAME_TITLE, cx, y + 92, { font: 'bold 72px Georgia, serif', color: PALETTE.goldBright, align: 'center' });
  panelText(ctx, GAME_SUBTITLE, cx, y + 128, { font: 'italic 22px Georgia, serif', color: PALETTE.teal, align: 'center' });
  const lines = [
    'Three sunken floors. One lantern. A map that fills as you go.',
    'Find the brass key, reach the golden exit, gather the embers —',
    'and do not let the shades touch you: +10 seconds, every time.',
    '',
    'WASD / arrows move · click a corridor to walk there',
    'Shift dash · Space lantern pulse · C chalk mark',
    'Every run is timed and every step is counted.',
  ];
  lines.forEach((line, i) => {
    panelText(ctx, line, cx, y + 182 + i * 30, { font: '18px Georgia, serif', color: PALETTE.parchment, align: 'center' });
  });
  const blink = Math.sin(game.time * 3.4) > -0.25;
  if (blink) {
    panelText(ctx, 'Press ENTER or click to descend', cx, y + 432, { font: 'bold 22px Georgia, serif', color: PALETTE.goldBright, align: 'center' });
  }
}

function drawFloorClear(ctx, game) {
  const result = game.floorResults[game.floorResults.length - 1];
  const { cx, y } = overlayPanel(ctx, 560, 380);
  panelText(ctx, 'FLOOR CHARTED', cx, y + 76, { font: 'bold 44px Georgia, serif', color: PALETTE.goldBright, align: 'center' });
  panelText(ctx, result.name, cx, y + 112, { font: 'italic 19px Georgia, serif', color: PALETTE.teal, align: 'center' });
  const rows = [
    ['Time', formatTime(result.time)],
    ['Steps', String(result.steps)],
    ['Embers', `${result.embers}/${result.embersTotal}`],
    ['Map charted', `${result.mapped}%`],
    ['Run so far', formatTime(game.totalTime)],
  ];
  rows.forEach(([label, value], i) => {
    panelText(ctx, label, cx - 150, y + 162 + i * 34, { font: '19px Georgia, serif', color: PALETTE.parchmentDim });
    panelText(ctx, value, cx + 150, y + 162 + i * 34, { font: 'bold 21px Georgia, serif', color: PALETTE.parchment, align: 'right' });
  });
  panelText(ctx, 'Press ENTER to descend', cx, y + 350, { font: 'bold 21px Georgia, serif', color: PALETTE.goldBright, align: 'center' });
}

function drawFinish(ctx, game) {
  const { cx, y } = overlayPanel(ctx, 600, 500);
  panelText(ctx, 'THE MAP IS WHOLE', cx, y + 74, { font: 'bold 44px Georgia, serif', color: PALETTE.goldBright, align: 'center' });
  panelText(ctx, 'You charted the Ember Deep and came back with the light.', cx, y + 108, { font: 'italic 17px Georgia, serif', color: PALETTE.teal, align: 'center' });
  const grade = gradeForRun(game.totalTime, game.catches, game.totalEmbers, game.embersTotal);
  panelText(ctx, grade, cx, y + 208, { font: 'bold 104px Georgia, serif', color: PALETTE.gold, align: 'center' });
  const rows = [
    ['Total time', formatTime(game.totalTime)],
    ['Total steps', String(game.totalSteps)],
    ['Embers', `${game.totalEmbers}/${game.embersTotal}`],
    ['Caught by shades', `${game.catches} (+${game.catches * 10}s)`],
    ['Floors charted', game.floorResults.map((r) => `${r.mapped}%`).join(' · ')],
  ];
  rows.forEach(([label, value], i) => {
    panelText(ctx, label, cx - 190, y + 262 + i * 34, { font: '19px Georgia, serif', color: PALETTE.parchmentDim });
    panelText(ctx, value, cx + 190, y + 262 + i * 34, { font: 'bold 21px Georgia, serif', color: PALETTE.parchment, align: 'right' });
  });
  panelText(ctx, 'Press R or ENTER to run it again', cx, y + 462, { font: 'bold 21px Georgia, serif', color: PALETTE.goldBright, align: 'center' });
}

export function renderGame(ctx, game) {
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawMazeViewport(ctx, game);
  drawPanel(ctx, game);
  if (game.mode === 'play') drawMessage(ctx, game);
  if (game.mode === 'title') drawTitle(ctx, game);
  else if (game.mode === 'floorclear') drawFloorClear(ctx, game);
  else if (game.mode === 'finish') drawFinish(ctx, game);
  else if (game.mode === 'pause') {
    const { cx, y } = overlayPanel(ctx, 420, 200);
    panelText(ctx, 'PAUSED', cx, y + 88, { font: 'bold 44px Georgia, serif', color: PALETTE.goldBright, align: 'center' });
    panelText(ctx, 'P to resume · R to restart the run', cx, y + 136, { font: '17px Georgia, serif', color: PALETTE.parchment, align: 'center' });
  }
}

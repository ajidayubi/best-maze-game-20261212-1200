// Emberwick — shared constants: screen, floors, speeds, palette.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const MAZE_W = 880; // left viewport; the panel takes the rest
export const PANEL_X = 880;
export const CELL = 46; // pixels per maze cell in the viewport

export const GAME_TITLE = 'EMBERWICK';
export const GAME_SUBTITLE = "the cartographer's maze";

// Three floors, each bigger, darker and better guarded than the last.
// par is the time a clean run of the floor should beat, in seconds.
export const FLOORS = [
  { name: 'Floor 1 · The Shallows', cols: 21, rows: 15, shades: 1, embers: 4, par: 75 },
  { name: 'Floor 2 · The Drowned Halls', cols: 27, rows: 19, shades: 2, embers: 6, par: 120 },
  { name: 'Floor 3 · The Ember Deep', cols: 33, rows: 23, shades: 3, embers: 8, par: 180 },
];

export const PLAYER_SPEED = 4.6; // cells per second
export const DASH_SPEED = 7.4;
export const PLAYER_RADIUS = 0.3; // in cells
export const SHADE_SPEED = 3.1;
export const SHADE_HUNT_RANGE = 7; // cells (path distance) before it hunts
export const CATCH_PENALTY_SECONDS = 10;
export const LANTERN_RADIUS = 3.4; // cells charted around the bearer
export const PULSE_RADIUS = 6.5;
export const PULSE_COOLDOWN = 6; // seconds
export const PULSE_ARROW_SECONDS = 2.6;
export const STAMINA_MAX = 1;
export const STAMINA_DRAIN = 0.55; // per second of dashing
export const STAMINA_REGEN = 0.34; // per second of not dashing

export const PALETTE = {
  ink: '#0b0e1a',
  panel: '#141a2e',
  panelEdge: '#2a3358',
  parchment: '#e8dcc0',
  parchmentDim: '#a99f83',
  gold: '#f2b33d',
  goldBright: '#ffd97a',
  teal: '#2ec4b6',
  tealDark: '#147d72',
  ember: '#ff7a3c',
  shade: '#1a1030',
  shadeEye: '#ff4d5e',
  stone: '#4d5a85',
  stoneDark: '#2e3757',
  stoneCap: '#7d8cba',
  floorA: '#2e3860',
  floorB: '#283154',
  moss: '#3f7d5a',
  chalk: '#f4f1e6',
  danger: '#ff5d6c',
  good: '#7be0a3',
};

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function gradeForRun(totalSeconds, catches, embers, embersTotal) {
  const par = FLOORS.reduce((sum, f) => sum + f.par, 0);
  let score = 100;
  score -= Math.max(0, (totalSeconds - par) / par) * 55;
  score -= catches * 7;
  score += embersTotal > 0 ? (embers / embersTotal) * 12 : 0;
  if (score >= 92) return 'S';
  if (score >= 78) return 'A';
  if (score >= 58) return 'B';
  return 'C';
}

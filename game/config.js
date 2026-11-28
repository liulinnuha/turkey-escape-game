// Gobble Run v2 — shared tuning, stages and helpers.
// The turkey escapes across three stages that get harder and look different:
// FARMYARD (0-400 m, amber dusk) -> BARN (400-800 m, ember evening) ->
// KITCHEN (800-1200 m, warm interior, ovens and knives everywhere).
// All numbers below are the v2 tuning; the fairness-critical spacings were
// proven by autopilot in v1 and are kept exactly (see obstacles.js).

export const W = 1280;
export const H = 720;
export const GROUND_Y = 600; // ground sits higher than v1: less empty sky
export const STEP = 1 / 60;
export const GRAVITY = 2600;
export const JUMP_V = -980; // first leap
export const DOUBLE_V = -950; // second leap, fired near the apex only
export const PLAYER_X = 250;
export const ESCAPE_M = 1200; // metres to freedom
export const PX_PER_M = 48;
export const BEST_KEY = 'gobble-run.best';

// Stages: name, metre range, sky palette, ground palette, spawn flavour.
export const STAGES = [
  {
    name: 'FARMYARD', from: 0, to: 400,
    sky: { top: '#7fb2d9', mid: '#f7b267', low: '#e07a5f' },
    ground: '#6f5433', grass: '#5d8a3c',
    decor: ['tree', 'fence', 'pumpkin', 'cornstalk'],
    speedBonus: 0,
  },
  {
    name: 'BARN', from: 400, to: 800,
    sky: { top: '#6d5a9e', mid: '#f4845f', low: '#c94f5e' },
    ground: '#5d4630', grass: '#4f7a38',
    decor: ['tree', 'haybale', 'wagon', 'fence'],
    speedBonus: 40,
  },
  {
    name: 'KITCHEN', from: 800, to: 1200,
    sky: { top: '#5a3a28', mid: '#a85a30', low: '#7a3a24' }, // warm interior wall
    ground: '#7a5a3a', grass: '#c9962e', // wooden floorboards
    decor: ['pot', 'pan', 'plate', 'beam'],
    speedBonus: 80,
  },
];

export function stageOf(metres) {
  if (metres < 400) return STAGES[0];
  if (metres < 800) return STAGES[1];
  return STAGES[2];
}

export function levelOf(metres) {
  return Math.min(9, 1 + Math.floor(metres / 200));
}

export function speedOf(level, stage) {
  return Math.min(780, 360 + level * 44 + (stage ? stage.speedBonus : 0));
}

// Seeded random (mulberry32) so a screenshot seed always stages the same frame.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

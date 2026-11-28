// Gobble Run v2 — the world: fresh state, scenery seeds, particles and
// floating score text. Nothing here knows how the turkey moves; it only
// holds the run and the things floating around in it.

import {
  W, GROUND_Y, BEST_KEY, createRandom, pick, stageOf, levelOf,
} from './config.js';
import { createTurkey } from './turkey.js';
import { createFarmer } from './farmer.js';

export function distanceM(state) {
  return state.distancePx / 48;
}

export function freshState(seed) {
  return {
    seed,
    rng: createRandom(seed),
    screen: 'title', // title | play | pause | over
    overKind: null, // 'caught' | 'escaped'
    time: 0,
    runTime: 0,
    distancePx: 0,
    score: 0,
    corn: 0,
    feathers: 0,
    pies: 0,
    lives: 3,
    gap: 100, // farmer gap meter 0-100
    lastHitAt: -99,
    speed: 380,
    level: 1,
    stage: stageOf(0),
    dash: 100,
    dashTime: 0,
    player: createTurkey(),
    farmer: createFarmer(),
    obstacles: [],
    pickups: [],
    particles: [],
    floats: [],
    nextSpawnM: 14,
    shake: 0,
    clouds: [],
    decor: [],
    birds: [],
    best: 0,
    hits: 0, // hits taken this run (the autopilot probe reads this)
    hitLog: [], // one entry per hit: time, distance, obstacle type and x
    trace: [], // ring buffer of the last 300 frames (probe diagnostics)
  };
}

export function loadBest(state) {
  try {
    state.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    state.best = 0;
  }
}

export function saveBest(state) {
  try {
    localStorage.setItem(BEST_KEY, String(state.best));
  } catch {
    /* private mode: best score simply does not persist */
  }
}

// Scenery for the title backdrop and the run: clouds, ground decor and birds
// are re-seeded per run so the same seed stages the same frame.
export function seedDecor(state) {
  const rng = state.rng;
  state.clouds = [];
  for (let i = 0; i < 7; i++) {
    state.clouds.push({ x: rng() * W, y: 30 + rng() * 60, s: 0.6 + rng() * 0.9, v: 6 + rng() * 10 });
  }
  state.decor = [];
  for (let i = 0; i < 60; i++) {
    state.decor.push({
      x: rng() * W,
      kind: pick(rng, ['tuft', 'flower', 'stone', 'tuft', 'pumpkin', 'tuft']),
    });
  }
  state.birds = [];
  for (let i = 0; i < 4; i++) {
    state.birds.push({ x: rng() * W, y: 70 + rng() * 120, v: 18 + rng() * 14, ph: rng() * 6 });
  }
}

export function burst(state, x, y, n, colors, speed, up) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (speed || 160) * (0.4 + Math.random() * 0.8);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - (up || 60),
      life: 0.6 + Math.random() * 0.5,
      max: 1,
      color: pick(Math.random, colors),
      size: 3 + Math.random() * 5,
    });
  }
}

export function floatText(state, x, y, text, color) {
  state.floats.push({ x, y, text, color: color || '#fff', life: 1 });
}

export function dust(state, x, y) {
  state.particles.push({
    x, y,
    vx: -40 - Math.random() * 60,
    vy: -20 - Math.random() * 30,
    life: 0.5, max: 0.5,
    color: 'rgba(214,178,132,0.7)',
    size: 4 + Math.random() * 4,
  });
}

// Recompute level + stage from distance; called once per step.
export function trackProgress(state) {
  const m = distanceM(state);
  state.level = levelOf(m);
  state.stage = stageOf(m);
}

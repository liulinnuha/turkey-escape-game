// Gobble Run — The Great Turkey Escape (make.fun turkey-run-game-01).
// A complete, original side-scrolling farmyard runner: a turkey sprints across the
// farm at dusk, jumping fences, hay bales, scarecrows and the farmer's brick oven,
// ducking under the swinging carving knife, grabbing corn and golden feathers, while
// the farmer chases from behind. Three hearts; a stumble lets the farmer close in.
// Reach 1200 m and the turkey escapes. Static files only, no network, no library:
// canvas 2D, procedural art, synthesized WebAudio sounds.
//
// Controls: Space / ArrowUp / W / click = jump (press again mid-air for a double
// jump); ArrowDown / S = duck (also ducks under the carving knife); Shift = dash;
// P / Esc = pause; M = mute; Enter = start / restart.
// Screenshots: ?shot=start|play|chase|end&seed=N stages a deterministic scene from
// the real rules with an autopilot, so the same seed always gives the same frame.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

// ---- Field & tuning -------------------------------------------------------
const W = 1280, H = 720, GROUND_Y = 620;
const STEP = 1 / 60;
const GRAVITY = 2600;
const JUMP_V = -980, DOUBLE_V = -950;
const PLAYER_X = 230;
const ESCAPE_M = 1200;          // metres to freedom
const PX_PER_M = 48;
const BEST_KEY = 'gobble-run.best';

// ---- Seeded random (mulberry32) -------------------------------------------
function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

// ---- Sound (synthesized, no files) -----------------------------------------
let audioCtx = null, muted = false;
function audio() {
  if (muted) return null;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    return audioCtx;
  } catch { return null; }
}
function tone(freq, dur, type, vol, slideTo) {
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(vol || 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  jump() { tone(280, 0.16, 'square', 0.06, 620); },
  doubleJump() { tone(420, 0.14, 'square', 0.06, 840); },
  corn() { tone(880, 0.07, 'sine', 0.10); setTimeout(() => tone(1320, 0.09, 'sine', 0.10), 60); },
  feather() { tone(660, 0.12, 'triangle', 0.10, 1320); },
  pie() { tone(523, 0.12, 'sine', 0.10); setTimeout(() => tone(659, 0.12, 'sine', 0.10), 110); setTimeout(() => tone(784, 0.16, 'sine', 0.10), 220); },
  hit() { tone(160, 0.25, 'sawtooth', 0.14, 60); },
  dash() { tone(300, 0.18, 'sawtooth', 0.07, 900); },
  gobble() { [520, 430, 500, 380].forEach((f, i) => setTimeout(() => tone(f, 0.09, 'square', 0.08, f * 0.7), i * 95)); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.12), i * 130)); },
  caught() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sawtooth', 0.09), i * 150)); },
};

// ---- Input -----------------------------------------------------------------
const keys = new Set();
let jumpQueued = false, dashQueued = false, confirmQueued = false;
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') jumpQueued = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') dashQueued = true;
  if (e.code === 'Enter' || e.code === 'Space') confirmQueued = true;
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyM') { muted = !muted; }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state.screen === 'title' || state.screen === 'over') { confirmQueued = true; return; }
  if (state.screen === 'play') jumpQueued = true;
});
function duckHeld() { return keys.has('ArrowDown') || keys.has('KeyS'); }

// ---- World state ------------------------------------------------------------
function freshState(seed) {
  return {
    seed, rng: createRandom(seed),
    screen: 'title', overKind: null,
    time: 0, runTime: 0,
    distancePx: 0, score: 0, corn: 0, feathers: 0, pies: 0,
    lives: 3, gap: 100, lastHitAt: -99,
    speed: 380, level: 1,
    dash: 100, dashTime: 0,
    player: { y: GROUND_Y, vy: 0, grounded: true, jumps: 0, duck: false, inv: 0, runPhase: 0 },
    obstacles: [], pickups: [], particles: [], floats: [],
    nextSpawnM: 14, shake: 0, flash: 0,
    clouds: [], decor: [], best: 0,
  };
}
let state = freshState(1);
try { state.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0; } catch { state.best = 0; }

function levelOf(m) { return Math.min(9, 1 + Math.floor(m / 200)); }
function speedOf(level) { return Math.min(760, 360 + level * 44); }

// ---- Spawning ---------------------------------------------------------------
function spawnPattern() {
  const rng = state.rng, lvl = state.level;
  const table = [
    ['fence', 3], ['fenceCorn', 3], ['hay', 3], ['hayFence', 2], ['mudFence', 2],
    ['oven', 2], ['knife', 2], ['scarecrow', 2], ['doubleFence', lvl >= 2 ? 2 : 0],
    ['cornRow', 2], ['knifeCorn', lvl >= 3 ? 1 : 0], ['pie', lvl >= 2 ? 1 : 0],
  ].filter(([, w]) => w > 0);
  let total = 0; for (const [, w] of table) total += w;
  let roll = rng() * total, name = 'fence';
  for (const [n, w] of table) { roll -= w; if (roll <= 0) { name = n; break; } }
  const x = W + 80, ground = GROUND_Y;
  const spawnX = x;
  const ob = (type, dx, w, h, extra) => Object.assign({ type, x: x + dx, w, h, y: ground - h, passed: false }, extra || {});
  const cornArc = (cx, topY) => {
    for (let i = -1; i <= 1; i++) state.pickups.push({ kind: 'corn', x: cx + i * 44, y: topY - Math.abs(i) * -26 - 10, taken: false });
  };
  switch (name) {
    case 'fence': state.obstacles.push(ob('fence', 0, 26, 64)); break;
    case 'fenceCorn': state.obstacles.push(ob('fence', 0, 26, 64)); cornArc(x + 13, ground - 150); break;
    case 'hay': state.obstacles.push(ob('hay', 0, 74, 58)); break;
    case 'hayFence': state.obstacles.push(ob('hay', 0, 74, 58)); state.obstacles.push(ob('fence', 250, 26, 64)); break;
    case 'mudFence':
      state.obstacles.push(ob('mud', 0, 140, 14));
      state.obstacles.push(ob('fence', 320, 26, 64)); break;
    case 'oven': state.obstacles.push(ob('oven', 0, 96, 150)); cornArc(x + 48, ground - 235); break;
    case 'knife': state.obstacles.push(ob('knife', 0, 100, 190, { phase: rng() * Math.PI * 2 })); break;
    case 'knifeCorn': state.obstacles.push(ob('knife', 0, 100, 190, { phase: rng() * Math.PI * 2 })); cornArc(x + 170, ground - 90); break;
    case 'scarecrow': state.obstacles.push(ob('scarecrow', 0, 44, 104)); break;
    case 'doubleFence':
      state.obstacles.push(ob('fence', 0, 26, 64)); state.obstacles.push(ob('fence', 92, 26, 64)); break;
    case 'cornRow':
      for (let i = 0; i < 5; i++) state.pickups.push({ kind: 'corn', x: x + i * 52, y: ground - 52 - (i % 2) * 26, taken: false });
      break;
    case 'pie': state.pickups.push({ kind: 'pie', x, y: ground - 90, taken: false }); break;
  }
  if (rng() < 0.16) state.pickups.push({ kind: 'feather', x: x + 240 + rng() * 120, y: ground - 110 - rng() * 90, taken: false });
  // Space the next pattern from the END of this one, never from its start: patterns
  // are up to ~350 px long, so a gap measured from the start could overlap the next
  // pattern into this one and build an impossible wall.
  let span = 0;
  for (const o of state.obstacles) if (o.x >= spawnX) span = Math.max(span, o.x + o.w - spawnX);
  for (const u of state.pickups) if (u.x >= spawnX) span = Math.max(span, u.x + 30 - spawnX);
  const gapPx = Math.max(300, 600 - lvl * 28 - rng() * 180);
  state.nextSpawnM = distanceM() + (span + gapPx) / PX_PER_M;
}
function distanceM() { return state.distancePx / PX_PER_M; }

// ---- Particles & floating text ----------------------------------------------
function burst(x, y, n, colors, speed, up) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (speed || 160) * (0.4 + Math.random() * 0.8);
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (up || 60), life: 0.6 + Math.random() * 0.5, max: 1, color: pick(Math.random, colors), size: 3 + Math.random() * 5, kind: 'dot' });
  }
}
function floatText(x, y, text, color) { state.floats.push({ x, y, text, color: color || '#fff', life: 1 }); }
function dust(x, y) {
  state.particles.push({ x, y, vx: -40 - Math.random() * 60, vy: -20 - Math.random() * 30, life: 0.5, max: 0.5, color: 'rgba(214,178,132,0.7)', size: 4 + Math.random() * 4, kind: 'dust' });
}

// ---- Update -----------------------------------------------------------------
function playerBox() {
  const p = state.player;
  const h = p.duck ? 40 : 62;
  return { x: PLAYER_X + 8, y: p.y - h, w: 48, h: h - 4 };
}
function hitPlayer() {
  const p = state.player;
  if (p.inv > 0 || state.dashTime > 0) return;
  state.lives -= 1; state.gap = Math.max(0, state.gap - 25);
  state.lastHitAt = state.runTime; p.inv = 1.6; state.shake = 14;
  burst(PLAYER_X + 30, p.y - 34, 14, ['#c96f2e', '#d98a3d', '#a84e2a', '#fff'], 220, 120);
  sfx.hit();
  if (state.lives <= 0 || state.gap <= 0) endRun('caught');
}
function endRun(kind) {
  state.screen = 'over'; state.overKind = kind;
  const finalScore = state.score;
  if (finalScore > state.best) {
    state.best = finalScore;
    try { localStorage.setItem(BEST_KEY, String(finalScore)); } catch { /* private mode */ }
  }
  if (kind === 'escaped') { sfx.win(); burst(PLAYER_X + 30, state.player.y - 40, 30, ['#ffd166', '#f2c94c', '#fff', '#8ecae6'], 260, 160); }
  else sfx.caught();
  statusEl.textContent = kind === 'escaped'
    ? `Escaped! Score ${finalScore}. Press Enter to run again.`
    : `Caught! Score ${finalScore}. Press Enter to run again.`;
}
function startRun(seed) {
  const best = state.best;
  state = freshState(seed == null ? (Date.now() % 2147483647) : seed);
  state.best = best; state.screen = 'play';
  seedDecor();
  sfx.gobble();
  statusEl.textContent = 'Run! Jump the fences, duck the knife, grab the corn.';
}
function seedDecor() {
  const rng = state.rng;
  state.clouds = [];
  for (let i = 0; i < 7; i++) state.clouds.push({ x: rng() * W, y: 40 + rng() * 130, s: 0.6 + rng() * 0.9, v: 6 + rng() * 10 });
  state.decor = [];
  for (let i = 0; i < 40; i++) state.decor.push({ x: rng() * W, kind: pick(rng, ['tuft', 'flower', 'stone', 'tuft', 'tuft']) });
}
function togglePause() {
  if (state.screen === 'play') { state.screen = 'pause'; statusEl.textContent = 'Paused. Press P to keep running.'; }
  else if (state.screen === 'pause') { state.screen = 'play'; statusEl.textContent = ''; }
}

function step(dt) {
  const p = state.player;
  state.time += dt;
  if (state.screen !== 'play') return;
  state.runTime += dt;

  // Difficulty & speed
  const m = distanceM();
  state.level = levelOf(m);
  let speed = speedOf(state.level);
  const inMud = state.obstacles.some((o) => o.type === 'mud' && PLAYER_X + 50 > o.x && PLAYER_X + 10 < o.x + o.w && p.grounded);
  if (inMud) speed *= 0.55;
  if (state.dashTime > 0) { speed *= 1.55; state.dashTime -= dt; }
  state.speed = speed;
  state.distancePx += speed * dt;
  state.score = Math.floor(m) + state.corn * 25 + state.pies * 50 + state.feathers * 10;

  // Farmer gap: slow recovery while running clean
  if (state.runTime - state.lastHitAt > 4 && state.gap < 100) state.gap = Math.min(100, state.gap + 1.2 * dt);
  if (state.dash > 0) state.dash = Math.min(100, state.dash + 8 * dt);
  if (p.inv > 0) p.inv -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - 40 * dt);

  // Jump / double jump / dash
  if (jumpQueued) {
    jumpQueued = false;
    if (p.grounded) { p.vy = JUMP_V; p.grounded = false; p.jumps = 1; sfx.jump(); dust(PLAYER_X + 20, GROUND_Y); }
    else if (p.jumps < 2) { p.vy = DOUBLE_V; p.jumps = 2; sfx.doubleJump(); burst(PLAYER_X + 30, p.y, 6, ['#fff', '#d8c3a5'], 120, 40); }
  }
  if (dashQueued) {
    dashQueued = false;
    if (state.dash >= 35 && state.dashTime <= 0) { state.dash -= 35; state.dashTime = 0.45; state.gap = Math.min(100, state.gap + 4); sfx.dash(); }
  }
  // Vertical physics (duck is resolved after landing, so a landing inside the
  // knife's zone while holding Down still counts as a duck on that frame).
  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y >= GROUND_Y) { p.y = GROUND_Y; p.vy = 0; p.grounded = true; p.jumps = 0; }
  else p.grounded = false;
  p.duck = duckHeld() && p.grounded;
  p.runPhase += (speed / 48) * dt;
  if (p.grounded && Math.floor(p.runPhase * 2) % 2 === 0 && Math.random() < 0.25) dust(PLAYER_X + 12, GROUND_Y);

  // Spawning
  if (m >= state.nextSpawnM) spawnPattern();

  // Move world left
  for (const o of state.obstacles) o.x -= speed * dt;
  for (const u of state.pickups) u.x -= speed * dt;
  state.obstacles = state.obstacles.filter((o) => o.x + o.w > -140);
  state.pickups = state.pickups.filter((u) => u.x > -60 && !u.taken);

  // Pickups
  const pb = playerBox();
  for (const u of state.pickups) {
    if (u.taken) continue;
    const r = u.kind === 'pie' ? 26 : u.kind === 'feather' ? 20 : 16;
    const cx = u.x, cy = u.y;
    if (cx > pb.x - r && cx < pb.x + pb.w + r && cy > pb.y - r && cy < pb.y + pb.h + r) {
      u.taken = true;
      if (u.kind === 'corn') { state.corn += 1; state.gap = Math.min(100, state.gap + 2); sfx.corn(); floatText(cx, cy - 18, '+25', '#ffd166'); burst(cx, cy, 6, ['#ffd166', '#f2c94c'], 120, 80); }
      else if (u.kind === 'feather') { state.feathers += 1; state.dash = 100; sfx.feather(); floatText(cx, cy - 18, 'DASH!', '#8ecae6'); }
      else { state.pies += 1; state.lives = Math.min(3, state.lives + 1); sfx.pie(); floatText(cx, cy - 18, '+1 LIFE', '#ff8fa3'); }
    }
  }

  // Obstacle collisions (forgiving insets)
  for (const o of state.obstacles) {
    if (o.type === 'mud') continue;
    if (o.type === 'knife') {
      const inZone = PLAYER_X + 56 > o.x + 8 && PLAYER_X + 8 < o.x + o.w - 8;
      if (inZone && !p.duck && p.y > GROUND_Y - 120) { hitPlayer(); }
      continue;
    }
    const ox = o.x + 7, ow = o.w - 14, oy = o.y + 8, oh = o.h - 8;
    if (pb.x < ox + ow && pb.x + pb.w > ox && pb.y < oy + oh && pb.y + pb.h > oy) {
      if (o.passed) continue;
      o.passed = true;
      hitPlayer();
    }
  }

  // Escape!
  if (m >= ESCAPE_M) { state.score = Math.floor(m) + state.corn * 25 + state.pies * 50 + state.feathers * 10; endRun('escaped'); return; }

  // Particles & floats
  for (const pt of state.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 300 * dt; pt.life -= dt; }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floats) { f.y -= 34 * dt; f.life -= dt * 0.9; }
  state.floats = state.floats.filter((f) => f.life > 0);
  for (const c of state.clouds) { c.x -= c.v * dt; if (c.x < -160) { c.x = W + 60; c.y = 40 + Math.random() * 130; } }
}

// ---- Autopilot (drives the deterministic screenshot scenes) -----------------
function autopilot() {
  const p = state.player;
  // Nearest threatening obstacle ahead
  let threat = null;
  for (const o of state.obstacles) {
    if (o.x + o.w < PLAYER_X) continue;
    if (!threat || o.x < threat.x) threat = o;
  }
  if (!threat) return { jump: false, duck: false };
  const dist = threat.x - PLAYER_X;
  if (threat.type === 'knife') return { jump: false, duck: dist < 260 };
  if (threat.type === 'mud') return { jump: dist < 130 && p.grounded, duck: false };
  const needDouble = threat.type === 'oven' || threat.type === 'scarecrow';
  const range = state.speed * 0.40;
  if (dist < range && p.grounded) return { jump: true, duck: false };
  // Second leap for tall obstacles: fire it near the top of the first jump, not
  // right after take-off (a fresh double jump would replace a still-fast rise
  // with a slower one and land the turkey on the obstacle's far corner).
  if (needDouble && !p.grounded && p.jumps < 2 && p.vy > -250 && dist < 260) return { jump: true, duck: false };
  return { jump: false, duck: false };
}
function autopilotStep(dt, skill) {
  const a = autopilot();
  if (skill === 'none') { /* never jumps: the turkey gets caught */ }
  else if (a.jump && state.player.grounded) jumpQueued = true;
  else if (a.jump && state.player.jumps < 2 && skill === 'good') jumpQueued = true;
  if (a.duck) { keys.add('ArrowDown'); } else { keys.delete('ArrowDown'); }
  step(dt);
  keys.delete('ArrowDown');
}

// ---- Screenshot staging ------------------------------------------------------
function stageShot(name, seed) {
  startRun(seed);
  if (name === 'start') {
    // A few seconds of the title world scrolling behind the title card.
    state.screen = 'title';
    for (let i = 0; i < 5 * 60; i++) { state.distancePx += 380 * STEP; for (const c of state.clouds) c.x -= c.v * STEP; }
    return;
  }
  const secs = name === 'end' ? 150 : name === 'chase' ? 16 : 22;
  const skill = name === 'end' ? 'none' : name === 'chase' ? 'good' : 'good';
  for (let i = 0; i < secs * 60; i++) {
    if (state.screen !== 'play') break;
    autopilotStep(STEP, skill);
  }
  if (name === 'end' && state.screen === 'play') {
    // Force the caught ending deterministically if the clumsy run survived.
    state.lives = 0; endRun('caught');
  }
  if (name === 'chase' && state.screen === 'play') {
    // Make the farmer visibly close for the chase frame.
    state.gap = 26;
  }
}

// ---- Rendering ---------------------------------------------------------------
function skyColors(progress) {
  // Dusk deepens as the turkey runs: amber afternoon -> ember sunset -> plum dusk.
  const stops = [
    { top: '#8ecae6', mid: '#f7b267', low: '#e07a5f' },
    { top: '#7d8fd4', mid: '#f4845f', low: '#c94f5e' },
    { top: '#4a3a6b', mid: '#e07a5f', low: '#8e3b5e' },
  ];
  const i = Math.min(2, Math.floor(progress * 3));
  const j = Math.min(2, i + 1);
  const f = Math.min(1, progress * 3 - i);
  const mix = (a, b) => {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * f);
    const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * f);
    const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * f);
    return `rgb(${r},${g},${bl})`;
  };
  return { top: mix(stops[i].top, stops[j].top), mid: mix(stops[i].mid, stops[j].mid), low: mix(stops[i].low, stops[j].low) };
}
function drawBackground(progress) {
  const sky = skyColors(progress);
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, sky.top); g.addColorStop(0.55, sky.mid); g.addColorStop(1, sky.low);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, GROUND_Y + 2);
  // Sun
  const sunX = W - 180 - progress * 220, sunY = 150 + progress * 130;
  const sg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 120);
  sg.addColorStop(0, 'rgba(255,236,180,0.95)'); sg.addColorStop(0.35, 'rgba(255,190,110,0.55)'); sg.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, 120, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffdf9e'; ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, Math.PI * 2); ctx.fill();
  // Clouds
  ctx.fillStyle = 'rgba(255,244,230,0.85)';
  for (const c of state.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 52 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 34 * c.s, c.y + 8 * c.s, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 36 * c.s, c.y + 8 * c.s, 36 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far hills + barn (parallax 0.25)
  const off1 = (state.distancePx * 0.25) % 420;
  ctx.fillStyle = 'rgba(122,84,94,0.75)';
  for (let x = -off1; x < W + 420; x += 420) {
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y); ctx.quadraticCurveTo(x + 105, GROUND_Y - 150, x + 210, GROUND_Y); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 210, GROUND_Y); ctx.quadraticCurveTo(x + 315, GROUND_Y - 110, x + 420, GROUND_Y); ctx.closePath(); ctx.fill();
  }
  const barnX = W - ((state.distancePx * 0.25) % 1400) - 120;
  ctx.fillStyle = '#7a2e2e';
  ctx.fillRect(barnX, GROUND_Y - 130, 170, 130);
  ctx.beginPath(); ctx.moveTo(barnX - 12, GROUND_Y - 128); ctx.lineTo(barnX + 85, GROUND_Y - 190); ctx.lineTo(barnX + 182, GROUND_Y - 128); ctx.closePath(); ctx.fillStyle = '#5d2222'; ctx.fill();
  ctx.strokeStyle = '#f7ede2'; ctx.lineWidth = 4; ctx.strokeRect(barnX + 62, GROUND_Y - 84, 46, 84);
  ctx.beginPath(); ctx.moveTo(barnX + 62, GROUND_Y - 84); ctx.lineTo(barnX + 108, GROUND_Y); ctx.moveTo(barnX + 108, GROUND_Y - 84); ctx.lineTo(barnX + 62, GROUND_Y); ctx.stroke();
  // Near trees + fence (parallax 0.55)
  const off2 = (state.distancePx * 0.55) % 340;
  for (let x = -off2; x < W + 340; x += 340) {
    ctx.fillStyle = '#4a6b3a'; ctx.beginPath(); ctx.arc(x + 60, GROUND_Y - 96, 42, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 92, GROUND_Y - 78, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d4127'; ctx.fillRect(x + 56, GROUND_Y - 66, 10, 66);
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + 210, GROUND_Y - 34); ctx.lineTo(x + 210, GROUND_Y - 2); ctx.moveTo(x + 290, GROUND_Y - 34); ctx.lineTo(x + 290, GROUND_Y - 2); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 200, GROUND_Y - 28); ctx.lineTo(x + 300, GROUND_Y - 28); ctx.moveTo(x + 200, GROUND_Y - 12); ctx.lineTo(x + 300, GROUND_Y - 12); ctx.stroke();
  }
  // Ground
  const gg = ctx.createLinearGradient(0, GROUND_Y, 0, H);
  gg.addColorStop(0, '#8a6b46'); gg.addColorStop(0.12, '#6f5433'); gg.addColorStop(1, '#4a3520');
  ctx.fillStyle = gg; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = '#5d8a3c'; ctx.fillRect(0, GROUND_Y, W, 10);
  ctx.fillStyle = '#4a6b3a'; ctx.fillRect(0, GROUND_Y + 10, W, 4);
  const off3 = state.distancePx % 90;
  ctx.strokeStyle = 'rgba(60,44,24,0.5)'; ctx.lineWidth = 2;
  for (let x = -off3; x < W + 90; x += 90) {
    ctx.beginPath(); ctx.moveTo(x + 20, GROUND_Y + 34); ctx.lineTo(x + 34, GROUND_Y + 26); ctx.lineTo(x + 48, GROUND_Y + 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 60, GROUND_Y + 66); ctx.lineTo(x + 72, GROUND_Y + 58); ctx.lineTo(x + 84, GROUND_Y + 66); ctx.stroke();
  }
  for (const d of state.decor) {
    const dx = ((d.x - state.distancePx) % W + W) % W;
    if (d.kind === 'tuft') { ctx.strokeStyle = '#5d8a3c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(dx, GROUND_Y + 26); ctx.lineTo(dx - 4, GROUND_Y + 14); ctx.moveTo(dx, GROUND_Y + 26); ctx.lineTo(dx + 4, GROUND_Y + 13); ctx.stroke(); }
    else if (d.kind === 'flower') { ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.arc(dx, GROUND_Y + 22, 4, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#5d8a3c'; ctx.beginPath(); ctx.moveTo(dx, GROUND_Y + 26); ctx.lineTo(dx, GROUND_Y + 18); ctx.stroke(); }
    else { ctx.fillStyle = '#7a6a55'; ctx.beginPath(); ctx.ellipse(dx, GROUND_Y + 44, 9, 5, 0, 0, Math.PI * 2); ctx.fill(); }
  }
}
function drawTurkey(x, y, opts) {
  // opts: {phase, duck, inv, dash}
  const p = state.player;
  const run = Math.sin(p.runPhase * 10);
  const air = !p.grounded;
  ctx.save();
  ctx.translate(x, y);
  if (opts.inv && Math.floor(state.time * 12) % 2 === 0) ctx.globalAlpha = 0.35;
  const squash = opts.duck ? 0.62 : 1;
  ctx.scale(1, squash);
  // Tail fan
  const tailCols = ['#a84e2a', '#c96f2e', '#d98a3d', '#c96f2e', '#a84e2a'];
  for (let i = -2; i <= 2; i++) {
    ctx.save(); ctx.translate(-26, -34); ctx.rotate(-0.5 + (i + 2) * 0.28 + (air ? -0.15 : run * 0.03));
    ctx.fillStyle = tailCols[i + 2];
    ctx.beginPath(); ctx.ellipse(-16, 0, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,150,0.8)'; ctx.beginPath(); ctx.arc(-34, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Legs
  ctx.strokeStyle = '#e8a33c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const legSwing = air ? 0.5 : run * 0.55;
  ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(-4 + Math.sin(p.runPhase * 10) * 12 * (air ? 0.4 : 1), 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(8 - Math.sin(p.runPhase * 10) * 12 * (air ? 0.4 : 1), 0); ctx.stroke();
  // Body
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.ellipse(0, -32, 34, 24, air ? -0.15 : 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a06a35';
  ctx.beginPath(); ctx.ellipse(-2, -28, 26, 17, 0, 0, Math.PI * 2); ctx.fill();
  // Wing
  ctx.fillStyle = '#6b4423';
  ctx.beginPath(); ctx.ellipse(-6, -32 + (air ? -8 : run * 2), 20, 11, air ? -0.7 : -0.25, 0, Math.PI * 2); ctx.fill();
  // Head + wattle + beak
  ctx.fillStyle = '#ece5d8'; ctx.beginPath(); ctx.arc(28, -58, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e5534b'; ctx.beginPath(); ctx.ellipse(30, -46, 5, 8, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2a33c'; ctx.beginPath(); ctx.moveTo(40, -60); ctx.lineTo(54, -55); ctx.lineTo(40, -51); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1d130c'; ctx.beginPath(); ctx.arc(32, -61, 2.6, 0, Math.PI * 2); ctx.fill();
  // Snood
  ctx.strokeStyle = '#e5534b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(38, -66); ctx.quadraticCurveTo(44, -60, 40, -54); ctx.stroke();
  ctx.restore();
}
function drawFarmer(x) {
  const p = state.player;
  const run = Math.sin(p.runPhase * 10 + 1.2);
  ctx.save(); ctx.translate(x, GROUND_Y);
  // Legs (overalls)
  ctx.strokeStyle = '#2f4d7a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -34); ctx.lineTo(-2 + run * 14, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -34); ctx.lineTo(8 - run * 14, 0); ctx.stroke();
  // Body: red shirt + overalls
  ctx.fillStyle = '#b3372f'; ctx.beginPath(); ctx.ellipse(4, -58, 24, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f4d7a'; ctx.fillRect(-14, -66, 36, 34);
  // Arm + pitchfork
  ctx.strokeStyle = '#b3372f'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(16, -62); ctx.lineTo(34, -44 + run * 4); ctx.stroke();
  ctx.strokeStyle = '#8a6b46'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(34, -44); ctx.lineTo(52, -96); ctx.stroke();
  ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(52 + i * 7, -96); ctx.lineTo(56 + i * 8, -112); ctx.stroke(); }
  // Head + hat + beard
  ctx.fillStyle = '#e8b98a'; ctx.beginPath(); ctx.arc(6, -88, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8e0d0'; ctx.beginPath(); ctx.ellipse(6, -78, 12, 7, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.ellipse(6, -96, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9962e'; ctx.beginPath(); ctx.ellipse(6, -100, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d130c'; ctx.beginPath(); ctx.arc(11, -90, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawObstacle(o) {
  const flick = Math.sin(state.time * 9 + o.x * 0.05) * 0.5 + 0.5;
  switch (o.type) {
    case 'fence': {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(o.x, o.y, 8, o.h); ctx.fillRect(o.x + o.w - 8, o.y, 8, o.h);
      ctx.fillRect(o.x - 4, o.y + 10, o.w + 8, 8); ctx.fillRect(o.x - 4, o.y + 34, o.w + 8, 8);
      ctx.fillStyle = '#8a6a45'; ctx.fillRect(o.x - 4, o.y + 10, o.w + 8, 3); ctx.fillRect(o.x - 4, o.y + 34, o.w + 8, 3);
      break;
    }
    case 'hay': {
      ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + o.h - 26, 30, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a87c22'; ctx.lineWidth = 2.5;
      for (let r = 8; r < 30; r += 8) { ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + o.h - 26, r, 0.4, Math.PI * 2 - 0.4); ctx.stroke(); }
      break;
    }
    case 'scarecrow': {
      ctx.strokeStyle = '#5d4127'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(o.x + 22, o.y + o.h); ctx.lineTo(o.x + 22, o.y + 6); ctx.moveTo(o.x - 2, o.y + 34); ctx.lineTo(o.x + 46, o.y + 34); ctx.stroke();
      ctx.fillStyle = '#7a4a8a'; ctx.fillRect(o.x + 4, o.y + 26, 36, 44);
      ctx.fillStyle = '#e8b98a'; ctx.beginPath(); ctx.arc(o.x + 22, o.y + 14, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.ellipse(o.x + 22, o.y + 4, 20, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9962e'; ctx.beginPath(); ctx.ellipse(o.x + 22, o.y - 2, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(o.x + 4, o.y + 30); ctx.lineTo(o.x - 4, o.y + 22); ctx.moveTo(o.x + 40, o.y + 30); ctx.lineTo(o.x + 48, o.y + 22); ctx.stroke();
      break;
    }
    case 'oven': {
      const glow = ctx.createRadialGradient(o.x + o.w / 2, o.y + o.h - 40, 6, o.x + o.w / 2, o.y + o.h - 40, 90);
      glow.addColorStop(0, `rgba(255,150,50,${0.35 + flick * 0.25})`); glow.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + o.h - 40, 90, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a4a3a'; ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.strokeStyle = 'rgba(60,30,20,0.6)'; ctx.lineWidth = 2;
      for (let ry = o.y + 18; ry < o.y + o.h - 8; ry += 24) { ctx.beginPath(); ctx.moveTo(o.x, ry); ctx.lineTo(o.x + o.w, ry); ctx.stroke(); }
      for (let rx = o.x + 24; rx < o.x + o.w; rx += 24) { ctx.beginPath(); ctx.moveTo(rx, o.y); ctx.lineTo(rx, o.y + 60); ctx.stroke(); }
      ctx.fillStyle = '#1d130c'; ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + o.h - 34, 26, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,${140 + Math.floor(flick * 80)},40,0.95)`;
      ctx.beginPath(); ctx.moveTo(o.x + o.w / 2 - 14, o.y + o.h - 8);
      ctx.quadraticCurveTo(o.x + o.w / 2 - 18, o.y + o.h - 34 - flick * 14, o.x + o.w / 2, o.y + o.h - 44 - flick * 10);
      ctx.quadraticCurveTo(o.x + o.w / 2 + 18, o.y + o.h - 34 - flick * 14, o.x + o.w / 2 + 14, o.y + o.h - 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b3527'; ctx.fillRect(o.x + o.w / 2 - 10, o.y - 26, 20, 28);
      ctx.fillStyle = 'rgba(120,120,120,0.5)';
      ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y - 40 - flick * 8, 8 + flick * 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'knife': {
      const swing = Math.sin(state.time * 2.2 + (o.phase || 0)) * 0.55;
      const px = o.x + o.w / 2, py = o.y - 30;
      ctx.strokeStyle = '#5d4127'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(o.x + 6, o.y + o.h); ctx.lineTo(o.x + 6, py - 40); ctx.moveTo(o.x + o.w - 6, o.y + o.h); ctx.lineTo(o.x + o.w - 6, py - 40); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(o.x, py - 40); ctx.lineTo(o.x + o.w, py - 40); ctx.stroke();
      ctx.save(); ctx.translate(px, py); ctx.rotate(swing);
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 128); ctx.stroke();
      const blade = ctx.createLinearGradient(-14, 128, 14, 128);
      blade.addColorStop(0, '#e8ecf2'); blade.addColorStop(0.5, '#c9ced6'); blade.addColorStop(1, '#9aa1ad');
      ctx.fillStyle = blade;
      ctx.beginPath(); ctx.moveTo(-13, 128); ctx.lineTo(13, 128); ctx.lineTo(4, 196); ctx.lineTo(0, 208); ctx.lineTo(-4, 196); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4a26'; ctx.fillRect(-8, 112, 16, 18);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,80,60,0.85)'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('DUCK!', px, py - 52);
      break;
    }
    case 'mud': {
      ctx.fillStyle = '#5d4127';
      ctx.beginPath(); ctx.ellipse(o.x + o.w / 2, o.y + 7, o.w / 2, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a5a38';
      ctx.beginPath(); ctx.ellipse(o.x + o.w / 2 - 20, o.y + 6, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(o.x + o.w / 2 + 24, o.y + 8, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
}
function drawPickup(u) {
  const bob = Math.sin(state.time * 3 + u.x * 0.02) * 4;
  if (u.kind === 'corn') {
    ctx.save(); ctx.translate(u.x, u.y + bob); ctx.rotate(0.15);
    ctx.fillStyle = '#2f7a3a'; ctx.beginPath(); ctx.ellipse(-8, 8, 5, 12, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c94c'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 1.5;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5, -12); ctx.lineTo(i * 5, 12); ctx.stroke(); }
    ctx.restore();
  } else if (u.kind === 'feather') {
    ctx.save(); ctx.translate(u.x, u.y + bob); ctx.rotate(Math.sin(state.time * 2) * 0.3);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -6, 4, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -16); ctx.stroke();
    ctx.restore();
  } else {
    ctx.save(); ctx.translate(u.x, u.y + bob);
    ctx.fillStyle = '#c96f2e'; ctx.beginPath(); ctx.ellipse(0, 0, 22, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8a33c'; ctx.beginPath(); ctx.ellipse(0, -3, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-12, -6); ctx.lineTo(12, -6); ctx.moveTo(-12, 2); ctx.lineTo(12, 2); ctx.stroke();
    ctx.fillStyle = '#ff8fa3'; ctx.beginPath(); ctx.arc(0, -12, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ---- HUD & screens ------------------------------------------------------------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawHUD() {
  const m = distanceM();
  ctx.save();
  // Top bar
  ctx.fillStyle = 'rgba(29,19,12,0.72)'; roundRect(14, 12, W - 28, 64, 12); ctx.fill();
  // Hearts
  for (let i = 0; i < 3; i++) {
    const hx = 40 + i * 36, hy = 44;
    ctx.fillStyle = i < state.lives ? '#e5534b' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(hx, hy + 8);
    ctx.bezierCurveTo(hx - 12, hy - 4, hx - 6, hy - 14, hx, hy - 6);
    ctx.bezierCurveTo(hx + 6, hy - 14, hx + 12, hy - 4, hx, hy + 8);
    ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`SCORE ${state.score}`, 150, 40);
  ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = '#ffd166';
  ctx.fillText(`🌽 ${state.corn}   BEST ${Math.max(state.best, state.score)}`, 152, 62);
  // Distance progress
  const bx = 560, bw = 330;
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; roundRect(bx, 26, bw, 14, 7); ctx.fill();
  ctx.fillStyle = '#8ecae6'; roundRect(bx, 26, bw * Math.min(1, m / ESCAPE_M), 14, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${Math.floor(m)} m / ${ESCAPE_M} m to freedom`, bx + bw / 2, 60);
  // Level + speed
  ctx.textAlign = 'right'; ctx.fillStyle = '#ffd166'; ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`LEVEL ${state.level}`, W - 30, 36);
  ctx.fillStyle = '#fff'; ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(muted ? 'M: sound off' : 'M: sound on', W - 30, 60);
  // Dash meter
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; roundRect(150, 84, 180, 10, 5); ctx.fill();
  ctx.fillStyle = state.dash >= 35 ? '#ffd166' : '#8a7a66'; roundRect(150, 84, 180 * state.dash / 100, 10, 5); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('DASH [Shift]', 150, 108);
  // Farmer gap bar
  const gx = W - 330, gw = 300;
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; roundRect(gx, 84, gw, 10, 5); ctx.fill();
  ctx.fillStyle = state.gap > 50 ? '#7fb069' : state.gap > 25 ? '#e9c46a' : '#e5534b';
  roundRect(gx, 84, gw * state.gap / 100, 10, 5); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(state.gap > 50 ? 'FARMER FAR BEHIND' : state.gap > 25 ? 'FARMER CLOSING IN!' : 'FARMER RIGHT BEHIND YOU!', gx + gw, 108);
  ctx.restore();
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(29,19,12,0.82)'; roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 3; roundRect(x, y, w, h, 18); ctx.stroke();
}
function drawTitle() {
  ctx.save();
  ctx.fillStyle = 'rgba(29,19,12,0.35)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 380, 96, 760, 440);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('GOBBLE RUN', W / 2, 200);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('The Great Turkey Escape', W / 2, 248);
  ctx.fillStyle = '#d8c3a5'; ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Thanksgiving is coming. The farmer is coming faster.', W / 2, 292);
  ctx.fillText('Run 1200 m across the farmyard and do not become dinner.', W / 2, 320);
  ctx.fillStyle = '#fff'; ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('SPACE / CLICK — jump (twice = double jump)      ↓ — duck under the knife', W / 2, 372);
  ctx.fillText('SHIFT — dash      P — pause      M — sound', W / 2, 400);
  ctx.fillStyle = '#ffd166'; ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Jump the fences, hay bales and the hot oven. Grab corn to pull away.', W / 2, 434);
  if (state.best > 0) { ctx.fillStyle = '#8ecae6'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillText(`BEST SCORE: ${state.best}`, W / 2, 468); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 26px system-ui, sans-serif';
  const blink = Math.floor(state.time * 2) % 2 === 0;
  if (blink) ctx.fillText('— PRESS ENTER OR CLICK TO RUN —', W / 2, 512);
  ctx.restore();
}
function drawEnd() {
  const escaped = state.overKind === 'escaped';
  ctx.save();
  ctx.fillStyle = 'rgba(29,19,12,0.45)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 360, 130, 720, 420);
  ctx.textAlign = 'center';
  ctx.fillStyle = escaped ? '#7fb069' : '#e5534b';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(escaped ? 'ESCAPED!' : 'CAUGHT!', W / 2, 220);
  ctx.fillStyle = '#fff'; ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(escaped
    ? 'The turkey made it past the farm gate — no Thanksgiving dinner today.'
    : 'The farmer got his turkey. Thanksgiving dinner is served…', W / 2, 264);
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`SCORE ${state.score}`, W / 2, 322);
  ctx.fillStyle = '#fff'; ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(`Distance ${Math.floor(distanceM())} m   •   Corn ${state.corn}   •   Level ${state.level}   •   Best ${state.best}`, W / 2, 362);
  if (state.score >= state.best && state.score > 0) { ctx.fillStyle = '#8ecae6'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillText('★ NEW BEST SCORE ★', W / 2, 398); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 24px system-ui, sans-serif';
  const blink = Math.floor(state.time * 2) % 2 === 0;
  if (blink) ctx.fillText('PRESS ENTER OR CLICK TO RUN AGAIN', W / 2, 506);
  ctx.restore();
}
function drawPause() {
  ctx.save();
  ctx.fillStyle = 'rgba(29,19,12,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 220, H / 2 - 90, 440, 180);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', W / 2, H / 2 + 8);
  ctx.font = '18px system-ui, sans-serif'; ctx.fillStyle = '#d8c3a5';
  ctx.fillText('Press P to keep running', W / 2, H / 2 + 48);
  ctx.restore();
}
function render() {
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  const progress = Math.min(1, distanceM() / ESCAPE_M);
  drawBackground(progress);
  for (const o of state.obstacles) drawObstacle(o);
  for (const u of state.pickups) if (!u.taken) drawPickup(u);
  // Farmer behind the turkey
  const farmerX = PLAYER_X - 150 - state.gap * 2.2;
  if (farmerX > -90) drawFarmer(farmerX);
  // Turkey (hidden while caught & farmer grabs: draw slumped on over screen instead)
  if (state.screen !== 'over' || state.overKind === 'escaped') {
    drawTurkey(PLAYER_X + 30, state.player.y, { duck: state.player.duck, inv: state.player.inv > 0 });
  }
  // Particles & floats
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = 'bold 18px system-ui, sans-serif';
  for (const f of state.floats) { ctx.globalAlpha = Math.max(0, f.life); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;
  if (state.screen === 'play' || state.screen === 'pause') drawHUD();
  if (state.screen === 'title') drawTitle();
  if (state.screen === 'over') drawEnd();
  if (state.screen === 'pause') drawPause();
  // Vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,10,5,0.35)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ---- Main loop ----------------------------------------------------------------
let last = 0, acc = 0, frozen = false;
function loop(ts) {
  requestAnimationFrame(loop);
  if (frozen) { render(); return; }
  if (!last) last = ts;
  let dt = Math.min(0.1, (ts - last) / 1000); last = ts;
  if (state.screen === 'title') {
    // Title backdrop: the farm scrolls by behind the card.
    state.time += dt;
    state.distancePx += 120 * dt;
    for (const c of state.clouds) { c.x -= c.v * dt; if (c.x < -160) { c.x = W + 60; c.y = 40 + Math.random() * 130; } }
    state.player.runPhase += dt * 6;
  } else {
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; if (state.screen === 'over') acc = 0; }
  }
  if (confirmQueued) {
    confirmQueued = false;
    if (state.screen === 'title' || state.screen === 'over') startRun();
  }
  render();
}

// ---- Boot ----------------------------------------------------------------------
function boot() {
  seedDecor();
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || '1') || 1;
  if (shot) {
    stageShot(shot, seed);
    frozen = true;
    render();
    window.__shotReady = true;
    return;
  }
  window.__shotReady = false;
  requestAnimationFrame(loop);
  setTimeout(() => { window.__shotReady = true; }, 600);
}
boot();

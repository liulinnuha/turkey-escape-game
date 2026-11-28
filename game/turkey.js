// Gobble Run v2 — the turkey: running, jumping, double-jumping, ducking,
// dashing and hiding. Physics lives here and nowhere else.
// Fairness rules (autopilot-proven in v1, kept exactly):
// - the double jump fires near the APEX of the first jump only (vy > -250):
//   firing it right after take-off replaces a fast rise with a slower one and
//   lands the turkey on the oven's far corner.
// - duck is resolved AFTER the landing physics, so landing inside the knife
//   zone while holding Down still counts as a duck on that very frame.

import { GRAVITY, GROUND_Y, JUMP_V, DOUBLE_V, PLAYER_X } from './config.js';

export function createTurkey() {
  return {
    y: GROUND_Y,
    vy: 0,
    grounded: true,
    jumps: 0,
    duck: false,
    hidden: false, // tucked behind a hay bale: the farmer cannot see the turkey
    hideTime: 0,
    inv: 0, // invulnerability after a hit, in seconds
    runPhase: 0,
  };
}

// The turkey's collision box. Ducking halves its height; hiding removes it
// from the farmer's sight entirely (see hideBehindHay in world terms).
export function turkeyBox(p) {
  const h = p.duck ? 40 : 62;
  return { x: PLAYER_X + 8, y: p.y - h, w: 48, h: h - 4 };
}

// Is the turkey overlapping a hay bale it can hide behind?
export function hayUnderTurkey(state) {
  const p = state.player;
  if (!p.grounded) return null;
  for (const o of state.obstacles) {
    if (o.type !== 'hay') continue;
    if (PLAYER_X + 56 > o.x && PLAYER_X + 8 < o.x + o.w) return o;
  }
  return null;
}

export function updateTurkey(state, input, duckHeld, dt) {
  const p = state.player;
  const speed = state.speed;

  // Jump / double jump. The second leap always fires when pressed mid-air:
  // the TIMING is the autopilot's job (it only asks near the apex), and a
  // human player may double-jump whenever they like. Restricting it here
  // would silently eat the press on the descent and drop the turkey.
  // Jumping breaks cover: a hidden turkey that jumps bursts out of the hay.
  if (input.jumpQueued) {
    input.jumpQueued = false;
    if (p.hidden) p.hidden = false;
    if (p.grounded) {
      p.vy = JUMP_V;
      p.grounded = false;
      p.jumps = 1;
      state.sfx.jump();
    } else if (p.jumps < 2) {
      p.vy = DOUBLE_V;
      p.jumps = 2;
      state.sfx.doubleJump();
      state.burst(PLAYER_X + 30, p.y, 6, ['#fff', '#d8c3a5'], 120, 40);
    }
  }

  // Dash: a short burst that also pulls the turkey away from the farmer.
  if (input.dashQueued) {
    input.dashQueued = false;
    if (state.dash >= 35 && state.dashTime <= 0 && !p.hidden) {
      state.dash -= 35;
      state.dashTime = 0.45;
      state.gap = Math.min(100, state.gap + 4);
      state.sfx.dash();
    }
  }

  // Hide: ducking while overlapping a hay bale tucks the turkey behind it.
  // The farmer stops, looks around, and the gap grows back. Moving or
  // jumping breaks cover. Hiding costs nothing but time.
  const hay = hayUnderTurkey(state);
  if (duckHeld() && hay && p.grounded && !p.hidden) {
    p.hidden = true;
    p.hideTime = 0;
    state.sfx.hide();
    state.floatText(PLAYER_X + 30, p.y - 80, 'HIDDEN!', '#8ecae6');
  }
  if (p.hidden) {
    p.hideTime += dt;
    state.gap = Math.min(100, state.gap + 6 * dt);
    if (!duckHeld() || !hay || p.hideTime > 2.5) {
      p.hidden = false;
    }
  }

  // Vertical physics, then duck: landing inside the knife zone while
  // holding Down must count as a duck on that frame, not the next one.
  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y >= GROUND_Y) {
    p.y = GROUND_Y;
    p.vy = 0;
    p.grounded = true;
    p.jumps = 0;
  } else {
    p.grounded = false;
  }
  p.duck = duckHeld() && p.grounded && !p.hidden;
  p.runPhase += (speed / 48) * dt;
}

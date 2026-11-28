// Gobble Run v2 — the farmer: the chase that drives the whole game.
// The farmer is not a timer. He has moods the player can read at a glance:

import { PLAYER_X } from './config.js';
//   SEARCHING — gap above 70, he lags behind and looks around, unsure;
//   CHASING   — gap 50-70, steady pursuit with his pitchfork up;
//   CLOSING   — gap 25-50, he leans in and the warning banner fires;
//   LUNGING   — gap below 25, he sprints and reaches with the pitchfork.
// Every hit costs 25 gap, every corn pulls him 2 back, a dash pulls him 4
// back, hiding makes him stop and search. A clean run slowly rebuilds the gap.

export function createFarmer() {
  return {
    mood: 'CHASING',
    lungeAt: -99, // run time of the last lunge (drives the reach animation)
    searchAt: 0,
  };
}

export function farmerMood(gap) {
  if (gap <= 25) return 'LUNGING';
  if (gap <= 50) return 'CLOSING';
  if (gap > 70) return 'SEARCHING';
  return 'CHASING';
}

export function farmerMoodLabel(mood) {
  if (mood === 'LUNGING') return 'FARMER RIGHT BEHIND YOU!';
  if (mood === 'CLOSING') return 'FARMER CLOSING IN!';
  if (mood === 'SEARCHING') return 'FARMER LOST YOUR TRAIL…';
  return 'FARMER FAR BEHIND';
}

export function farmerMoodColor(mood) {
  if (mood === 'LUNGING') return '#e5534b';
  if (mood === 'CLOSING') return '#e9c46a';
  if (mood === 'SEARCHING') return '#8ecae6';
  return '#7fb069';
}

// Screen x of the farmer's feet. The gap meter (0-100) maps to how close
// behind the turkey he runs: at gap 100 he is far off-screen left, at gap 0
// he is on top of the turkey. He is drawn BIG and close in the chase scenes.
// The mapping keeps his body fully on-screen whenever he is visible:
// with the old -150/-2.2 slope he was clipped by the left edge at the
// mid gaps (28-40) where the cover and chase screenshots live.
export function farmerX(state) {
  const gap = state.gap;
  const base = PLAYER_X - 100 - gap * 2.6;
  if (state.farmer.mood === 'LUNGING') return base + 46; // lunging reach
  return base;
}

export function updateFarmer(state, dt) {
  const f = state.farmer;
  const mood = farmerMood(state.gap);
  if (mood !== f.mood) {
    if (mood === 'LUNGING') {
      f.lungeAt = state.runTime;
      state.sfx.spotted();
    }
    if (mood === 'SEARCHING') f.searchAt = state.runTime;
    f.mood = mood;
  }
  // While the turkey hides, the farmer stops dead and looks around.
  if (state.player.hidden) {
    f.mood = 'SEARCHING';
    f.searchAt = state.runTime;
  }
  // Slow recovery while running clean: no hit in the last 4 seconds.
  if (state.runTime - state.lastHitAt > 4 && state.gap < 100) {
    state.gap = Math.min(100, state.gap + 1.2 * dt);
  }
}

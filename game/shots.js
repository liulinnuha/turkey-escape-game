// Gobble Run v2 — screenshot staging plans.
// Each shot is a real run of the real rules with the in-game autopilot, so
// the same seed always stages the same frame. The plans say how long the
// autopilot runs and how the scene is finished for the camera; the finishing
// touches only set state the game itself already owns (gap, a forced pattern,
// the turkey mid-jump) — nothing is drawn that the game cannot produce.
//   play  — late Kitchen run: oven + swinging knife in one frame, farmer close
//   start — title screen over the scrolling farmyard
//   chase — the farmer lunging, large, pitchfork forward
//   end   — the ESCAPED win screen at 1200 m, high score

export const SHOT_PLANS = {
  play: { seconds: 85, skill: 'good', finish: 'kitchenAction' },
  start: { seconds: 5, skill: 'good', finish: 'title' },
  chase: { seconds: 45, skill: 'good', finish: 'chaseClose' },
  end: { seconds: 150, skill: 'good', finish: 'escaped' },
};

export const SHOT_FILES = [
  ['play', '1-play.jpg'],
  ['start', '2-title.jpg'],
  ['chase', '3-chase.jpg'],
  ['end', '4-end.jpg'],
];

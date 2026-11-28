// Gobble Run v2 — obstacles and pickups: what the turkey dodges and grabs.
// Fairness is the whole point of this file. Every spacing below was proven
// by autopilot in v1 and is kept exactly:
//   - the gap to the NEXT pattern is measured from the END of this pattern
//     (patterns span up to ~800 px; measuring from the start built walls);
//   - hay -> fence and mud -> fence scale with the run's speed: a jump's
//     flight grows with speed, so a fixed spacing is fair at level 1 and a
//     trap at level 3 (the turkey lands on the second obstacle);
//   - a double fence is 92 px apart so ONE jump clears both;
//   - after a tall pattern (oven / scarecrow) the next pattern waits 800 px:
//     the double jump's flight lands ~650 px past the oven at top speed;
//   - the brick oven is 150 px tall and 96 wide: it cannot be cleared by a
//     single 185 px jump, only by a double jump fired near the apex.
// The kitchen stage weights ovens and knives heavily; the farmyard weights
// fences and hay. Levels unlock the harder patterns.

import { W, GROUND_Y, PX_PER_M } from './config.js';

function distanceM(state) {
  return state.distancePx / PX_PER_M;
}

export function spawnPattern(state) {
  const rng = state.rng;
  const lvl = state.level;
  const stage = state.stage;
  const kitchen = stage.name === 'KITCHEN';
  const barn = stage.name === 'BARN';

  // [pattern, weight] — kitchen favours oven + knife, farmyard favours fences.
  const table = [
    ['fence', kitchen ? 1 : 3],
    ['fenceCorn', 3],
    ['hay', kitchen ? 1 : 3],
    ['hayFence', 2],
    ['mudFence', 2],
    ['oven', kitchen ? 4 : barn ? 3 : 2],
    ['knife', kitchen ? 4 : 2],
    ['scarecrow', kitchen ? 1 : 2],
    ['doubleFence', lvl >= 2 ? 2 : 0],
    ['cornRow', 2],
    ['knifeCorn', lvl >= 3 ? 2 : 0],
    ['ovenKnife', lvl >= 3 ? (kitchen ? 3 : 1) : 0], // oven, then a knife to duck
    ['pie', lvl >= 2 ? 1 : 0],
  ].filter(([, w]) => w > 0);

  let total = 0;
  for (const [, w] of table) total += w;
  let roll = rng() * total;
  let name = 'fence';
  for (const [n, w] of table) {
    roll -= w;
    if (roll <= 0) { name = n; break; }
  }

  const x = W + 80;
  const ground = GROUND_Y;
  const ob = (type, dx, w, h, extra) =>
    Object.assign({ type, x: x + dx, w, h, y: ground - h, passed: false }, extra || {});
  const cornArc = (cx, topY) => {
    for (let i = -1; i <= 1; i++) {
      state.pickups.push({
        kind: 'corn',
        x: cx + i * 44,
        y: topY - Math.abs(i) * -26 - 10,
        taken: false,
      });
    }
  };

  switch (name) {
    case 'fence':
      state.obstacles.push(ob('fence', 0, 26, 64));
      break;
    case 'fenceCorn':
      state.obstacles.push(ob('fence', 0, 26, 64));
      cornArc(x + 13, ground - 150);
      break;
    case 'hay':
      state.obstacles.push(ob('hay', 0, 74, 58));
      break;
    case 'hayFence':
      state.obstacles.push(ob('hay', 0, 74, 58));
      // The fence must sit past the landing zone of the jump over the hay:
      // a single jump's flight is 0.754 s, so the turkey lands
      // 0.36*speed past the hay — and at top speed that is 280 px. v1's
      // fixed 250 px was fair at level 1 and a trap at level 3 (seed 7,
      // the turkey landed 57 px before the fence and was hit on the
      // first step of its jump). The spacing scales with the run's speed.
      state.obstacles.push(ob('fence', Math.ceil(state.speed * 0.36 + 160), 26, 64));
      break;
    case 'mudFence':
      state.obstacles.push(ob('mud', 0, 140, 14));
      // Same trap, worse: the mud jump takes off late (130 px), so the
      // turkey lands 0.76*speed - 130 past the mud. Scale it too.
      state.obstacles.push(ob('fence', Math.ceil(state.speed * 0.76 + 30), 26, 64));
      break;
    case 'oven':
      state.obstacles.push(ob('oven', 0, 96, 150));
      cornArc(x + 48, ground - 235);
      break;
    case 'knife':
      state.obstacles.push(ob('knife', 0, 100, 190, { phase: rng() * Math.PI * 2 }));
      break;
    case 'knifeCorn':
      state.obstacles.push(ob('knife', 0, 100, 190, { phase: rng() * Math.PI * 2 }));
      cornArc(x + 170, ground - 90);
      break;
    case 'scarecrow':
      state.obstacles.push(ob('scarecrow', 0, 44, 104));
      break;
    case 'doubleFence':
      state.obstacles.push(ob('fence', 0, 26, 64));
      state.obstacles.push(ob('fence', 92, 26, 64)); // 92 px: one jump clears both
      break;
    case 'cornRow':
      for (let i = 0; i < 5; i++) {
        state.pickups.push({ kind: 'corn', x: x + i * 52, y: ground - 52 - (i % 2) * 26, taken: false });
      }
      break;
    case 'ovenKnife':
      state.obstacles.push(ob('oven', 0, 96, 150));
      // The knife sits 700 px past the oven, not 300: the double jump over
      // the oven flies ~1.27 s, so the turkey is still airborne and
      // descending when a knife 300 px back arrives — and a duck only
      // works on the ground, so the turkey descends into the blade
      // (seed 11: two knife hits 2 s apart after one oven). At 700 px the
      // turkey has landed before the knife at every speed and ducks it.
      state.obstacles.push(ob('knife', 700, 100, 190, { phase: rng() * Math.PI * 2 }));
      cornArc(x + 48, ground - 235);
      break;
    case 'pie':
      state.pickups.push({ kind: 'pie', x, y: ground - 90, taken: false });
      break;
  }

  if (rng() < 0.16) {
    state.pickups.push({
      kind: 'feather',
      x: x + 240 + rng() * 120,
      y: ground - 110 - rng() * 90,
      taken: false,
    });
  }

  // Space the next pattern from the END of this one, never from its start.
  let span = 0;
  for (const o of state.obstacles) {
    if (o.x >= x) span = Math.max(span, o.x + o.w - x);
  }
  for (const u of state.pickups) {
    if (u.x >= x) span = Math.max(span, u.x + 30 - x);
  }
  // The floor is 500 px: at top speed a single jump's flight is ~585 px,
  // so a shorter gap would land the turkey on the next pattern — and a
  // takeoff that is late (the turkey was airborne when the last obstacle
  // came into range) shifts the landing later by the same amount, so the
  // gap has to absorb that lateness too, or one late jump cascades into a
  // hit. After a TALL pattern (oven, oven+knife, scarecrow) the floor is
  // 800 px: the double jump's flight is ~1.27 s, so the turkey lands
  // ~650 px past the oven at top speed, and the next pattern must be well
  // past that landing — a breather after the hard obstacle, and a fair one.
  const tall = name === 'oven' || name === 'ovenKnife' || name === 'scarecrow';
  const floor = tall ? 800 : 500;
  const gapPx = Math.max(floor, 600 - lvl * 28 - rng() * 180);
  state.nextSpawnM = distanceM(state) + (span + gapPx) / PX_PER_M;
}

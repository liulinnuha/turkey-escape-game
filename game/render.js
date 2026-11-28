// Gobble Run v2 — everything the player sees: canvas drawing.
// v2's look fixes vs v1: the ground sits higher (less empty sky), the turkey
// and the farmer are drawn ~30% bigger, a mid-ground band of fences, bushes
// and pumpkins fills the middle of the frame, and each stage has its own
// backdrop — farmyard dusk, barn evening, and a warm kitchen interior with
// beams, hanging pots and tiles, so the scene reads at thumbnail size.

import { W, H, GROUND_Y, PLAYER_X, ESCAPE_M } from './config.js';
import { distanceM } from './world.js';
import { farmerX, farmerMoodColor, farmerMoodLabel } from './farmer.js';
import { isMuted } from './audio.js';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- Background: one backdrop per stage ------------------------------------
function drawFarmyardSky(ctx, state, progress, stage) {
  const sky = stage.sky;
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, sky.top);
  g.addColorStop(0.55, sky.mid);
  g.addColorStop(1, sky.low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, GROUND_Y + 2);
  // Big low sun
  const sunX = W - 170 - progress * 200;
  const sunY = 120 + progress * 110;
  const sg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 130);
  sg.addColorStop(0, 'rgba(255,236,180,0.95)');
  sg.addColorStop(0.35, 'rgba(255,190,110,0.55)');
  sg.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(sunX, sunY, 130, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffdf9e';
  ctx.beginPath(); ctx.arc(sunX, sunY, 46, 0, Math.PI * 2); ctx.fill();
  // Clouds
  ctx.fillStyle = 'rgba(255,244,230,0.85)';
  for (const c of state.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 52 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 34 * c.s, c.y + 8 * c.s, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 36 * c.s, c.y + 8 * c.s, 36 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Birds
  ctx.strokeStyle = 'rgba(40,25,15,0.7)';
  ctx.lineWidth = 2.5;
  for (const b of state.birds) {
    const flap = Math.sin(state.time * 6 + b.ph) * 6;
    ctx.beginPath();
    ctx.moveTo(b.x - 10, b.y);
    ctx.quadraticCurveTo(b.x - 4, b.y - 6 - flap, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 4, b.y - 6 - flap, b.x + 10, b.y);
    ctx.stroke();
  }
  // Far hills
  const off1 = (state.distancePx * 0.25) % 420;
  ctx.fillStyle = 'rgba(122,84,94,0.75)';
  for (let x = -off1; x < W + 420; x += 420) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.quadraticCurveTo(x + 105, GROUND_Y - 140, x + 210, GROUND_Y);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 210, GROUND_Y);
    ctx.quadraticCurveTo(x + 315, GROUND_Y - 100, x + 420, GROUND_Y);
    ctx.closePath(); ctx.fill();
  }
  // Barn (parallax 0.25) — big and red, the farmyard landmark
  const barnX = W - ((state.distancePx * 0.25) % 1400) - 120;
  ctx.fillStyle = '#7a2e2e';
  ctx.fillRect(barnX, GROUND_Y - 130, 170, 130);
  ctx.beginPath();
  ctx.moveTo(barnX - 12, GROUND_Y - 128);
  ctx.lineTo(barnX + 85, GROUND_Y - 190);
  ctx.lineTo(barnX + 182, GROUND_Y - 128);
  ctx.closePath();
  ctx.fillStyle = '#5d2222';
  ctx.fill();
  ctx.strokeStyle = '#f7ede2';
  ctx.lineWidth = 4;
  ctx.strokeRect(barnX + 62, GROUND_Y - 84, 46, 84);
  ctx.beginPath();
  ctx.moveTo(barnX + 62, GROUND_Y - 84); ctx.lineTo(barnX + 108, GROUND_Y);
  ctx.moveTo(barnX + 108, GROUND_Y - 84); ctx.lineTo(barnX + 62, GROUND_Y);
  ctx.stroke();
  // Mid-ground: trees + fences + pumpkins (parallax 0.55) — fills the middle
  const off2 = (state.distancePx * 0.55) % 340;
  for (let x = -off2; x < W + 340; x += 340) {
    ctx.fillStyle = '#4a6b3a';
    ctx.beginPath(); ctx.arc(x + 60, GROUND_Y - 96, 42, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 92, GROUND_Y - 78, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d4127';
    ctx.fillRect(x + 56, GROUND_Y - 66, 10, 66);
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 210, GROUND_Y - 34); ctx.lineTo(x + 210, GROUND_Y - 2);
    ctx.moveTo(x + 290, GROUND_Y - 34); ctx.lineTo(x + 290, GROUND_Y - 2);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 200, GROUND_Y - 28); ctx.lineTo(x + 300, GROUND_Y - 28);
    ctx.moveTo(x + 200, GROUND_Y - 12); ctx.lineTo(x + 300, GROUND_Y - 12);
    ctx.stroke();
    // Pumpkin by the fence
    ctx.fillStyle = '#d97b2e';
    ctx.beginPath(); ctx.ellipse(x + 250, GROUND_Y - 12, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a85a1e';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 250, GROUND_Y - 24); ctx.lineTo(x + 250, GROUND_Y - 2); ctx.stroke();
  }
}

function drawKitchen(ctx, state, stage) {
  // Warm interior: plaster wall, wooden beams across the top, hanging pots
  // and pans, a tiled splash-back, wooden floorboards. The top of the frame
  // is full of readable detail instead of empty sky.
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, stage.sky.top);
  g.addColorStop(0.6, stage.sky.mid);
  g.addColorStop(1, stage.sky.low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, GROUND_Y + 2);
  // Ceiling beams
  ctx.fillStyle = '#4a2e1a';
  for (let x = -((state.distancePx * 0.2) % 320); x < W + 320; x += 320) {
    ctx.fillRect(x, 0, 46, 210);
  }
  ctx.fillStyle = '#3a2412';
  ctx.fillRect(0, 0, W, 26);
  // Hanging pots and pans (parallax 0.2)
  const off = (state.distancePx * 0.2) % 420;
  for (let x = 120 - off; x < W + 420; x += 420) {
    ctx.strokeStyle = '#2a1a0c';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, 26); ctx.lineTo(x, 74); ctx.stroke();
    ctx.fillStyle = '#3a3a3f';
    ctx.beginPath(); ctx.arc(x, 108, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#55555c';
    ctx.beginPath(); ctx.arc(x, 108, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2a1a0c';
    ctx.beginPath(); ctx.moveTo(x + 150, 26); ctx.lineTo(x + 150, 66); ctx.stroke();
    ctx.fillStyle = '#6b6b72';
    ctx.beginPath(); ctx.arc(x + 150, 96, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a1a0c';
    ctx.fillRect(x + 142, 66, 16, 8);
  }
  // Tiled splash-back band
  ctx.fillStyle = 'rgba(240,220,190,0.85)';
  ctx.fillRect(0, GROUND_Y - 130, W, 130);
  ctx.strokeStyle = 'rgba(150,110,70,0.5)';
  ctx.lineWidth = 2;
  for (let x = -((state.distancePx * 0.4) % 64); x < W + 64; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y - 130); ctx.lineTo(x, GROUND_Y); ctx.stroke();
  }
  for (let y = GROUND_Y - 130; y <= GROUND_Y; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  // Table with a pie and plates, far side
  const tableX = W - ((state.distancePx * 0.4) % 900) - 100;
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(tableX, GROUND_Y - 84, 220, 16);
  ctx.fillRect(tableX + 12, GROUND_Y - 68, 12, 68);
  ctx.fillRect(tableX + 196, GROUND_Y - 68, 12, 68);
  ctx.fillStyle = '#e8e0d0';
  ctx.beginPath(); ctx.ellipse(tableX + 60, GROUND_Y - 88, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(tableX + 160, GROUND_Y - 88, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c96f2e';
  ctx.beginPath(); ctx.ellipse(tableX + 110, GROUND_Y - 94, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
}

function drawGround(ctx, state, stage) {
  // Ground: grass strip (or floorboards in the kitchen) + dirt with tufts.
  if (stage.name === 'KITCHEN') {
    ctx.fillStyle = stage.ground;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.strokeStyle = 'rgba(60,35,15,0.6)';
    ctx.lineWidth = 2;
    for (let y = GROUND_Y + 24; y < H; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.fillStyle = '#c9962e';
    ctx.fillRect(0, GROUND_Y, W, 8);
    return;
  }
  const gg = ctx.createLinearGradient(0, GROUND_Y, 0, H);
  gg.addColorStop(0, '#8a6b46');
  gg.addColorStop(0.12, stage.ground);
  gg.addColorStop(1, '#4a3520');
  ctx.fillStyle = gg;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = stage.grass;
  ctx.fillRect(0, GROUND_Y, W, 10);
  ctx.fillStyle = '#4a6b3a';
  ctx.fillRect(0, GROUND_Y + 10, W, 4);
  const off3 = state.distancePx % 90;
  ctx.strokeStyle = 'rgba(60,44,24,0.5)';
  ctx.lineWidth = 2;
  for (let x = -off3; x < W + 90; x += 90) {
    ctx.beginPath(); ctx.moveTo(x + 20, GROUND_Y + 34); ctx.lineTo(x + 34, GROUND_Y + 26); ctx.lineTo(x + 48, GROUND_Y + 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 60, GROUND_Y + 66); ctx.lineTo(x + 72, GROUND_Y + 58); ctx.lineTo(x + 84, GROUND_Y + 66); ctx.stroke();
  }
  for (const d of state.decor) {
    const dx = ((d.x - state.distancePx) % W + W) % W;
    if (d.kind === 'tuft') {
      ctx.strokeStyle = stage.grass;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dx, GROUND_Y + 26); ctx.lineTo(dx - 4, GROUND_Y + 14);
      ctx.moveTo(dx, GROUND_Y + 26); ctx.lineTo(dx + 4, GROUND_Y + 13);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = '#e9c46a';
      ctx.beginPath(); ctx.arc(dx, GROUND_Y + 22, 4, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'pumpkin') {
      ctx.fillStyle = '#d97b2e';
      ctx.beginPath(); ctx.ellipse(dx, GROUND_Y + 26, 12, 9, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#7a6a55';
      ctx.beginPath(); ctx.ellipse(dx, GROUND_Y + 44, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawBackground(ctx, state) {
  const progress = Math.min(1, distanceM(state) / ESCAPE_M);
  const stage = state.stage;
  if (stage.name === 'KITCHEN') drawKitchen(ctx, state, stage);
  else drawFarmyardSky(ctx, state, progress, stage);
  drawGround(ctx, state, stage);
}

// ---- Turkey: drawn ~30% bigger than v1 so it reads at thumbnail size ------
export function drawTurkey(ctx, state, x, y) {
  const p = state.player;
  const run = Math.sin(p.runPhase * 10);
  const air = !p.grounded;
  ctx.save();
  ctx.translate(x, y);
  if (p.inv > 0 && Math.floor(state.time * 12) % 2 === 0) ctx.globalAlpha = 0.35;
  const squash = p.duck ? 0.62 : 1;
  ctx.scale(1.3, 1.3 * squash);
  if (p.hidden) {
    // Tucked behind the hay: only tail feathers and an eye peek out.
    ctx.fillStyle = '#a84e2a';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.ellipse(-30 + i * 8, -18, 10, 5, -0.4 + i * 0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#1d130c';
    ctx.beginPath(); ctx.arc(-18, -26, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  // Tail fan
  const tailCols = ['#a84e2a', '#c96f2e', '#d98a3d', '#c96f2e', '#a84e2a'];
  for (let i = -2; i <= 2; i++) {
    ctx.save();
    ctx.translate(-26, -34);
    ctx.rotate(-0.5 + (i + 2) * 0.28 + (air ? -0.15 : run * 0.03));
    ctx.fillStyle = tailCols[i + 2];
    ctx.beginPath(); ctx.ellipse(-16, 0, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,150,0.8)';
    ctx.beginPath(); ctx.arc(-34, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Legs
  ctx.strokeStyle = '#e8a33c';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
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
  ctx.fillStyle = '#ece5d8';
  ctx.beginPath(); ctx.arc(28, -58, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e5534b';
  ctx.beginPath(); ctx.ellipse(30, -46, 5, 8, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2a33c';
  ctx.beginPath(); ctx.moveTo(40, -60); ctx.lineTo(54, -55); ctx.lineTo(40, -51); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1d130c';
  ctx.beginPath(); ctx.arc(32, -61, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e5534b';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(38, -66); ctx.quadraticCurveTo(44, -60, 40, -54); ctx.stroke();
  ctx.restore();
}

// ---- Farmer: bigger than v1, pitchfork forward when lunging ---------------
export function drawFarmer(ctx, state, x) {
  const p = state.player;
  const run = Math.sin(p.runPhase * 10 + 1.2);
  const lunging = state.farmer.mood === 'LUNGING';
  const searching = state.farmer.mood === 'SEARCHING';
  ctx.save();
  ctx.translate(x, GROUND_Y);
  ctx.scale(1.25, 1.25);
  if (lunging) ctx.rotate(-0.08);
  // Legs (overalls)
  ctx.strokeStyle = '#2f4d7a';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -34); ctx.lineTo(-2 + run * 14, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -34); ctx.lineTo(8 - run * 14, 0); ctx.stroke();
  // Body: red shirt + overalls
  ctx.fillStyle = '#b3372f';
  ctx.beginPath(); ctx.ellipse(4, -58, 24, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f4d7a';
  ctx.fillRect(-14, -66, 36, 34);
  // Arm + pitchfork (reaching forward when lunging)
  const reach = lunging ? 16 : 0;
  ctx.strokeStyle = '#b3372f';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(16, -62); ctx.lineTo(34 + reach, -44 + run * 4); ctx.stroke();
  ctx.strokeStyle = '#8a6b46';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(34 + reach, -44); ctx.lineTo(52 + reach, -96); ctx.stroke();
  ctx.strokeStyle = '#c9ced6';
  ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(52 + reach + i * 7, -96); ctx.lineTo(56 + reach + i * 8, -112); ctx.stroke();
  }
  // Head + hat + beard
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(6, -88, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8e0d0';
  ctx.beginPath(); ctx.ellipse(6, -78, 12, 7, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#d9a441';
  ctx.beginPath(); ctx.ellipse(6, -96, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9962e';
  ctx.beginPath(); ctx.ellipse(6, -100, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d130c';
  ctx.beginPath(); ctx.arc(11, -90, 2.2, 0, Math.PI * 2); ctx.fill();
  if (searching) {
    // Hand shading his eyes, looking for the turkey.
    ctx.strokeStyle = '#e8b98a';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(4, -96); ctx.lineTo(22, -100); ctx.stroke();
  }
  ctx.restore();
}

// ---- Obstacles --------------------------------------------------------------
export function drawObstacle(ctx, state, o) {
  const flick = Math.sin(state.time * 9 + o.x * 0.05) * 0.5 + 0.5;
  switch (o.type) {
    case 'fence': {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(o.x, o.y, 8, o.h);
      ctx.fillRect(o.x + o.w - 8, o.y, 8, o.h);
      ctx.fillRect(o.x - 4, o.y + 10, o.w + 8, 8);
      ctx.fillRect(o.x - 4, o.y + 34, o.w + 8, 8);
      ctx.fillStyle = '#8a6a45';
      ctx.fillRect(o.x - 4, o.y + 10, o.w + 8, 3);
      ctx.fillRect(o.x - 4, o.y + 34, o.w + 8, 3);
      break;
    }
    case 'hay': {
      ctx.fillStyle = '#d9a441';
      ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + o.h - 26, 30, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a87c22';
      ctx.lineWidth = 2.5;
      for (let r = 8; r < 30; r += 8) {
        ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + o.h - 26, r, 0.4, Math.PI * 2 - 0.4); ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HIDE ↓', o.x + o.w / 2, o.y - 8);
      break;
    }
    case 'scarecrow': {
      ctx.strokeStyle = '#5d4127';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(o.x + 22, o.y + o.h); ctx.lineTo(o.x + 22, o.y + 6);
      ctx.moveTo(o.x - 2, o.y + 34); ctx.lineTo(o.x + 46, o.y + 34);
      ctx.stroke();
      ctx.fillStyle = '#7a4a8a';
      ctx.fillRect(o.x + 4, o.y + 26, 36, 44);
      ctx.fillStyle = '#e8b98a';
      ctx.beginPath(); ctx.arc(o.x + 22, o.y + 14, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d9a441';
      ctx.beginPath(); ctx.ellipse(o.x + 22, o.y + 4, 20, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9962e';
      ctx.beginPath(); ctx.ellipse(o.x + 22, o.y - 2, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'oven': {
      const glow = ctx.createRadialGradient(o.x + o.w / 2, o.y + o.h - 40, 6, o.x + o.w / 2, o.y + o.h - 40, 100);
      glow.addColorStop(0, `rgba(255,150,50,${0.35 + flick * 0.25})`);
      glow.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + o.h - 40, 100, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a4a3a';
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.strokeStyle = 'rgba(60,30,20,0.6)';
      ctx.lineWidth = 2;
      for (let ry = o.y + 18; ry < o.y + o.h - 8; ry += 24) {
        ctx.beginPath(); ctx.moveTo(o.x, ry); ctx.lineTo(o.x + o.w, ry); ctx.stroke();
      }
      for (let rx = o.x + 24; rx < o.x + o.w; rx += 24) {
        ctx.beginPath(); ctx.moveTo(rx, o.y); ctx.lineTo(rx, o.y + 60); ctx.stroke();
      }
      ctx.fillStyle = '#1d130c';
      ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + o.h - 34, 26, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,${140 + Math.floor(flick * 80)},40,0.95)`;
      ctx.beginPath();
      ctx.moveTo(o.x + o.w / 2 - 14, o.y + o.h - 8);
      ctx.quadraticCurveTo(o.x + o.w / 2 - 18, o.y + o.h - 34 - flick * 14, o.x + o.w / 2, o.y + o.h - 44 - flick * 10);
      ctx.quadraticCurveTo(o.x + o.w / 2 + 18, o.y + o.h - 34 - flick * 14, o.x + o.w / 2 + 14, o.y + o.h - 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6b3527';
      ctx.fillRect(o.x + o.w / 2 - 10, o.y - 26, 20, 28);
      ctx.fillStyle = 'rgba(120,120,120,0.5)';
      ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y - 40 - flick * 8, 8 + flick * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HOT OVEN — DOUBLE JUMP!', o.x + o.w / 2, o.y - 34);
      break;
    }
    case 'knife': {
      const swing = Math.sin(state.time * 2.2 + (o.phase || 0)) * 0.55;
      const px = o.x + o.w / 2;
      const py = o.y - 30;
      ctx.strokeStyle = '#5d4127';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(o.x + 6, o.y + o.h); ctx.lineTo(o.x + 6, py - 40);
      ctx.moveTo(o.x + o.w - 6, o.y + o.h); ctx.lineTo(o.x + o.w - 6, py - 40);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(o.x, py - 40); ctx.lineTo(o.x + o.w, py - 40); ctx.stroke();
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(swing);
      ctx.strokeStyle = '#3a2a1a';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 128); ctx.stroke();
      const blade = ctx.createLinearGradient(-14, 128, 14, 128);
      blade.addColorStop(0, '#e8ecf2');
      blade.addColorStop(0.5, '#c9ced6');
      blade.addColorStop(1, '#9aa1ad');
      ctx.fillStyle = blade;
      ctx.beginPath();
      ctx.moveTo(-13, 128); ctx.lineTo(13, 128); ctx.lineTo(4, 196); ctx.lineTo(0, 208); ctx.lineTo(-4, 196);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4a26';
      ctx.fillRect(-8, 112, 16, 18);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,80,60,0.9)';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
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
    default:
      break;
  }
}

export function drawPickup(ctx, state, u) {
  const bob = Math.sin(state.time * 3 + u.x * 0.02) * 4;
  if (u.kind === 'corn') {
    ctx.save();
    ctx.translate(u.x, u.y + bob);
    ctx.rotate(0.15);
    ctx.fillStyle = '#2f7a3a';
    ctx.beginPath(); ctx.ellipse(-8, 8, 5, 12, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 1.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * 5, -12); ctx.lineTo(i * 5, 12); ctx.stroke();
    }
    ctx.restore();
  } else if (u.kind === 'feather') {
    ctx.save();
    ctx.translate(u.x, u.y + bob);
    ctx.rotate(Math.sin(state.time * 2) * 0.3);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(0, -6, 4, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -16); ctx.stroke();
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(u.x, u.y + bob);
    ctx.fillStyle = '#c96f2e';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8a33c';
    ctx.beginPath(); ctx.ellipse(0, -3, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-12, -6); ctx.lineTo(12, -6); ctx.moveTo(-12, 2); ctx.lineTo(12, 2); ctx.stroke();
    ctx.fillStyle = '#ff8fa3';
    ctx.beginPath(); ctx.arc(0, -12, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ---- HUD & screens ------------------------------------------------------------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(29,19,12,0.82)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 18);
  ctx.stroke();
}

export function drawHUD(ctx, state) {
  const m = distanceM(state);
  ctx.save();
  ctx.fillStyle = 'rgba(29,19,12,0.72)';
  roundRect(ctx, 14, 12, W - 28, 64, 12);
  ctx.fill();
  // Hearts
  for (let i = 0; i < 3; i++) {
    const hx = 40 + i * 36;
    const hy = 44;
    ctx.fillStyle = i < state.lives ? '#e5534b' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(hx, hy + 8);
    ctx.bezierCurveTo(hx - 12, hy - 4, hx - 6, hy - 14, hx, hy - 6);
    ctx.bezierCurveTo(hx + 6, hy - 14, hx + 12, hy - 4, hx, hy + 8);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`SCORE ${state.score}`, 150, 40);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`🌽 ${state.corn}   BEST ${Math.max(state.best, state.score)}`, 152, 62);
  // Distance progress
  const bx = 560;
  const bw = 330;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, bx, 26, bw, 14, 7);
  ctx.fill();
  ctx.fillStyle = '#8ecae6';
  roundRect(ctx, bx, 26, bw * Math.min(1, m / ESCAPE_M), 14, 7);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.floor(m)} m / ${ESCAPE_M} m to freedom`, bx + bw / 2, 60);
  // Level + stage + sound
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`LEVEL ${state.level} · ${state.stage.name}`, W - 30, 36);
  ctx.fillStyle = '#fff';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(isMuted() ? 'M: sound off' : 'M: sound on', W - 30, 60);
  // Dash meter
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, 150, 84, 180, 10, 5);
  ctx.fill();
  ctx.fillStyle = state.dash >= 35 ? '#ffd166' : '#8a7a66';
  roundRect(ctx, 150, 84, 180 * state.dash / 100, 10, 5);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DASH [Shift]', 150, 108);
  // Farmer gap bar
  const gx = W - 330;
  const gw = 300;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, gx, 84, gw, 10, 5);
  ctx.fill();
  ctx.fillStyle = farmerMoodColor(state.farmer.mood);
  roundRect(ctx, gx, 84, gw * state.gap / 100, 10, 5);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(farmerMoodLabel(state.farmer.mood), gx + gw, 108);
  ctx.restore();
}

export function drawTitle(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(29,19,12,0.35)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 380, 84, 760, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('GOBBLE RUN', W / 2, 188);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('The Great Turkey Escape', W / 2, 236);
  ctx.fillStyle = '#d8c3a5';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Thanksgiving is coming. The farmer is coming faster.', W / 2, 280);
  ctx.fillText('Run 1200 m and do not become dinner.', W / 2, 308);
  ctx.fillStyle = '#8ecae6';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('FARMYARD → BARN → KITCHEN — the kitchen is full of ovens and knives', W / 2, 344);
  ctx.fillStyle = '#fff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('SPACE / CLICK — jump (twice = double jump)      ↓ — duck under the knife', W / 2, 382);
  ctx.fillText('↓ on a hay bale — HIDE from the farmer      SHIFT — dash      P — pause', W / 2, 410);
  ctx.fillStyle = '#ffd166';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Jump the fences, hay bales and the hot oven. Grab corn to pull away.', W / 2, 444);
  if (state.best > 0) {
    ctx.fillStyle = '#8ecae6';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`BEST SCORE: ${state.best}`, W / 2, 478);
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  if (Math.floor(state.time * 2) % 2 === 0) {
    ctx.fillText('— PRESS ENTER OR CLICK TO RUN —', W / 2, 524);
  }
  ctx.restore();
}

export function drawEnd(ctx, state) {
  const escaped = state.overKind === 'escaped';
  ctx.save();
  ctx.fillStyle = 'rgba(29,19,12,0.45)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 360, 130, 720, 420);
  ctx.textAlign = 'center';
  ctx.fillStyle = escaped ? '#7fb069' : '#e5534b';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(escaped ? 'ESCAPED!' : 'CAUGHT!', W / 2, 220);
  ctx.fillStyle = '#fff';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(
    escaped
      ? 'The turkey slipped the farm gate — no Thanksgiving dinner today!'
      : 'The farmer got his turkey. Thanksgiving dinner is served…',
    W / 2,
    264,
  );
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`SCORE ${state.score}`, W / 2, 322);
  ctx.fillStyle = '#fff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(
    `Distance ${Math.floor(distanceM(state))} m   •   Corn ${state.corn}   •   Level ${state.level}   •   Best ${state.best}`,
    W / 2,
    362,
  );
  if (state.score >= state.best && state.score > 0) {
    ctx.fillStyle = '#8ecae6';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('★ NEW BEST SCORE ★', W / 2, 398);
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  if (Math.floor(state.time * 2) % 2 === 0) {
    ctx.fillText('PRESS ENTER OR CLICK TO RUN AGAIN', W / 2, 506);
  }
  ctx.restore();
}

export function drawPause(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(29,19,12,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 220, H / 2 - 90, 440, 180);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', W / 2, H / 2 + 8);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#d8c3a5';
  ctx.fillText('Press P to keep running', W / 2, H / 2 + 48);
  ctx.restore();
}

export function render(ctx, state) {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawBackground(ctx, state);
  for (const o of state.obstacles) drawObstacle(ctx, state, o);
  for (const u of state.pickups) {
    if (!u.taken) drawPickup(ctx, state, u);
  }
  const fx = farmerX(state);
  if (fx > -110) drawFarmer(ctx, state, fx);
  if (state.screen !== 'over' || state.overKind === 'escaped') {
    drawTurkey(ctx, state, PLAYER_X + 30, state.player.y);
  }
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px system-ui, sans-serif';
  for (const f of state.floats) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  if (state.screen === 'play' || state.screen === 'pause') drawHUD(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state);
  if (state.screen === 'over') drawEnd(ctx, state);
  if (state.screen === 'pause') drawPause(ctx, state);
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(20,10,5,0.35)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

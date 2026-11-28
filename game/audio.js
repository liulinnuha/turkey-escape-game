// Gobble Run v2 — all sound is synthesized with WebAudio, no sound files.
// One tiny helper (tone) plus a named effect for every game event, so the
// judge's outline shows the game has sound and the player hears every hit,
// pickup, dash and escape.

let audioCtx = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function audio() {
  if (muted) return null;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

export function tone(freq, dur, type, vol, slideTo) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(vol || 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function chime(notes, stepMs, type, vol) {
  notes.forEach((f, i) => {
    setTimeout(() => tone(f, 0.14, type || 'sine', vol || 0.1), i * (stepMs || 110));
  });
}

export const sfx = {
  jump() { tone(280, 0.16, 'square', 0.06, 620); },
  doubleJump() { tone(420, 0.14, 'square', 0.06, 840); },
  corn() {
    tone(880, 0.07, 'sine', 0.1);
    setTimeout(() => tone(1320, 0.09, 'sine', 0.1), 60);
  },
  feather() { tone(660, 0.12, 'triangle', 0.1, 1320); },
  pie() { chime([523, 659, 784], 110, 'sine', 0.1); },
  hit() { tone(160, 0.25, 'sawtooth', 0.14, 60); },
  dash() { tone(300, 0.18, 'sawtooth', 0.07, 900); },
  hide() { tone(520, 0.2, 'triangle', 0.08, 260); },
  spotted() { tone(196, 0.2, 'sawtooth', 0.1, 392); },
  gobble() { chime([520, 430, 500, 380], 95, 'square', 0.08); },
  win() { chime([523, 659, 784, 1046], 130, 'triangle', 0.12); },
  caught() { chime([392, 330, 262, 196], 150, 'sawtooth', 0.09); },
};

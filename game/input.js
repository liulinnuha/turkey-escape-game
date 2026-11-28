// Gobble Run v2 — keyboard and mouse input.
// Space / Up / W / click jumps (again mid-air for a double jump), Down / S
// ducks (and hides behind hay), Shift dashes, P pauses, M mutes, Enter starts.
// Queues are consumed once per step by main.js, so a press is never lost
// between frames and never fires twice.

export function createInput(canvas, hooks) {
  const input = {
    keys: new Set(),
    jumpQueued: false,
    dashQueued: false,
    confirmQueued: false,
  };

  function duckHeld() {
    return input.keys.has('ArrowDown') || input.keys.has('KeyS');
  }

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    input.keys.add(e.code);
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') input.jumpQueued = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.dashQueued = true;
    if (e.code === 'Enter' || e.code === 'Space') input.confirmQueued = true;
    if (e.code === 'KeyP' || e.code === 'Escape') hooks.togglePause();
    if (e.code === 'KeyM') hooks.toggleMute();
  });

  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const screen = hooks.screen();
    if (screen === 'title' || screen === 'over') {
      input.confirmQueued = true;
      return;
    }
    if (screen === 'play') input.jumpQueued = true;
  });

  return { input, duckHeld };
}

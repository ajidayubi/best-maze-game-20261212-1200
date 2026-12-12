// Keyboard + mouse. Held keys become a movement vector each frame;
// one-shot actions (pulse, chalk, pause...) fire through callbacks.
// Clicking a corridor asks the world to pathfind there.

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas, handlers) {
  const held = new Set();
  const input = { moveX: 0, moveY: 0, dash: false };

  function refresh() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const move = MOVE_KEYS[code];
      if (move) {
        x += move[0];
        y += move[1];
      }
    }
    input.moveX = Math.max(-1, Math.min(1, x));
    input.moveY = Math.max(-1, Math.min(1, y));
    input.dash = held.has('ShiftLeft') || held.has('ShiftRight');
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    refresh();
    handlers.onAnyKey?.();
    if (event.code === 'Space') handlers.onPulse?.();
    else if (event.code === 'KeyC') handlers.onChalk?.();
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause?.();
    else if (event.code === 'KeyR') handlers.onRestart?.();
    else if (event.code === 'KeyM') handlers.onMute?.();
    else if (event.code === 'Enter') handlers.onConfirm?.();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    refresh();
  });
  window.addEventListener('blur', () => {
    held.clear();
    refresh();
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    handlers.onClick?.(x, y);
  });

  return input;
}

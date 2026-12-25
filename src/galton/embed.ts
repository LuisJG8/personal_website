import { GaltonBoard, type BoardState } from './lib/board';

export function mountGaltonBoard(root: HTMLElement): () => void {
  const host = root.querySelector<HTMLDivElement>('[data-galton-canvas]');
  if (!host) throw new Error('Missing board mount.');
  let board: GaltonBoard | undefined;
  const listeners = new AbortController();
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  let paused = !motion.matches;
  let settled = false;

  function updateLabel() {
    const action = settled ? 'Flip' : paused ? 'Resume' : 'Pause';
    host?.querySelector('canvas')?.setAttribute('aria-label', action + ' the pixel-art Galton board. Pixels fall into bins along a gold bell curve.');
  }

  function setPaused(value: boolean) {
    paused = value;
    board?.setPaused(paused);
    updateLabel();
  }

  function activate() {
    if (settled) {
      paused = false;
      board?.flip();
    } else {
      setPaused(!paused);
    }
  }

  function update(state: BoardState) {
    root.dataset.galtonPhase = state.phase;
    const canFlip = state.phase === 'complete' || state.phase === 'ready';
    if (settled !== canFlip) {
      settled = canFlip;
      updateLabel();
    }
  }
  try {
    host.replaceChildren();
    board = new GaltonBoard(host, update, activate, { pixelLoop: paused ? 'paused' : 'playing' });
    board.showCurve(true);
    motion.addEventListener('change', () => setPaused(!motion.matches), { signal: listeners.signal });
    const canvas = host.querySelector('canvas')!;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'button');
    updateLabel();
    canvas.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) activate();
      }
    }, { signal: listeners.signal });
    root.dataset.galtonReady = 'true';
  } catch (error) {
    console.error('Could not start the embedded Galton board.', error);
    host.textContent = 'This board needs a browser with Canvas 2D support.';
  }
  return () => {
    listeners.abort();
    board?.dispose();
  };
}

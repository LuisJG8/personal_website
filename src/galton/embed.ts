import { GaltonBoard, type BoardState } from './lib/board';

export function mountGaltonBoard(root: HTMLElement): () => void {
  const host = root.querySelector<HTMLDivElement>('[data-galton-canvas]');
  if (!host) throw new Error('Missing board mount.');
  let board: GaltonBoard | undefined;
  const listeners = new AbortController();
  const playback = root.querySelector<HTMLButtonElement>('[data-galton-playback]');
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  let paused = !motion.matches;
  const label = 'Pixel-art Galton board. Pixels fall into bins along a gold bell curve. Click or press Enter or Space to flip when settled.';

  function updatePlayback() {
    if (!playback) return;
    playback.dataset.paused = String(paused);
    playback.title = paused ? 'Play animation' : 'Pause animation';
    playback.setAttribute('aria-label', playback.title);
    playback.hidden = false;
  }
  function setPaused(value: boolean) {
    paused = value;
    board?.setPaused(paused);
    updatePlayback();
  }
  function flip() {
    if (paused && ['complete', 'ready'].includes(root.dataset.galtonPhase ?? '')) setPaused(false);
    board?.flip();
  }

  function update(state: BoardState) {
    root.dataset.galtonPhase = state.phase;
    const canvas = host!.querySelector('canvas');
    canvas?.setAttribute('aria-disabled', String(['flipping', 'running', 'gathering'].includes(state.phase)));
  }
  try {
    host.replaceChildren();
    board = new GaltonBoard(host, update, flip, { pixelLoop: paused ? 'paused' : 'playing' });
    board.showCurve(true);
    updatePlayback();
    playback?.addEventListener('click', () => setPaused(!paused), { signal: listeners.signal });
    motion.addEventListener('change', () => setPaused(!motion.matches), { signal: listeners.signal });
    const canvas = host.querySelector('canvas')!;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'button');
    canvas.setAttribute('aria-label', label);
    canvas.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        flip();
      }
    }, { signal: listeners.signal });
    root.dataset.galtonReady = 'true';
  } catch (error) {
    console.error('Could not start the embedded Galton board.', error);
    host.textContent = 'This board needs a browser with Canvas 2D support.';
  }
  return () => {
    listeners.abort();
    if (playback) playback.hidden = true;
    board?.dispose();
  };
}

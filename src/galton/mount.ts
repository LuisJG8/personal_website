import { mountGaltonBoard } from './embed';

const board = document.querySelector<HTMLElement>('[data-galton-embed]');
if (board) {
  const dispose = mountGaltonBoard(board);
  window.addEventListener('pagehide', (event) => { if (!event.persisted) dispose(); });
}

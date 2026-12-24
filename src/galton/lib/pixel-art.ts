import { ROWS } from './probability';

export const MID = 99, FLOOR = 262, PITCH = 10, PEG_TOP = 70, ROW_HEIGHT = 5.5;
const WIDTH = 256, HEIGHT = 384, GLASS_WIDTH = MID * 2, GLASS_HEIGHT = 272;
const AXIS_X = 123, AXIS_Y = 149;
const ink = '#080e20', navy = '#192946', steel = '#6386a6';
const ice = '#a1d9eb', white = '#edffff';
const bronze = '#713524', amber = '#cd641c', gold = '#ffb62e', lemon = '#ffe981';

type Paint = CanvasRenderingContext2D;

function rect(c: Paint, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

// Stepped corners and one-pixel highlights stay sharp at the native resolution.
function panel(c: Paint, color: string, x: number, y: number, w: number, h: number, cut = 2) {
  rect(c, color, x + cut, y, w - 2 * cut, h);
  rect(c, color, x, y + cut, w, h - 2 * cut);
  if (cut > 2) rect(c, color, x + 2, y + 2, w - 4, h - 4);
}

function brass(c: Paint, w: number, h: number) {
  panel(c, ink, 0, 0, w, h, 4);
  panel(c, bronze, 2, 2, w - 4, h - 4);
  panel(c, amber, 2, 2, w - 5, h - 6);
  panel(c, lemon, 2, 2, w - 7, h - 9);
  panel(c, gold, 5, 5, w - 10, h - 12);
  rect(c, white, 5, 2, Math.min(22, w - 11), 1);
}

function pivot(c: Paint, x: number, y: number) {
  panel(c, ink, x - 6, y - 6, 12, 12);
  panel(c, steel, x - 4, y - 4, 8, 8, 1);
  rect(c, ice, x - 3, y - 3, 6, 3);
  rect(c, white, x - 3, y - 3, 3, 1);
  rect(c, navy, x - 2, y - 1, 4, 2);
}

function pedestal(c: Paint, w: number, h: number) {
  brass(c, w, h);
  rect(c, lemon, 7, 9, w - 14, 2);
  rect(c, amber, 6, 11, w - 12, 2);
  rect(c, amber, 6, h - 11, w - 12, 2);
  for (const x of [16, w - 16]) pivot(c, x, h / 2);
  for (const x of [33, w - 77]) {
    for (let y = 22; y <= 38; y += 8) {
      rect(c, lemon, x, y + 2, 44, 4);
      rect(c, amber, x, y, 44, 4);
      rect(c, bronze, x + 1, y, 42, 2);
    }
  }
  // The badge echoes the histogram above it.
  const mid = w / 2;
  panel(c, amber, mid - 24, 7, 48, 48, 5);
  panel(c, lemon, mid - 23, 6, 46, 46, 5);
  panel(c, ink, mid - 21, 8, 42, 42, 5);
  panel(c, navy, mid - 18, 11, 36, 36, 4);
  [5, 13, 21, 13, 5].forEach((height, i) => {
    const x = mid - 14 + i * 6;
    rect(c, gold, x, 39 - height, 4, height);
    rect(c, lemon, x, 39 - height, 4, 2);
  });
}

function glass(c: Paint, w: number, h: number) {
  panel(c, ink, 0, 0, w, h, 5);
  panel(c, steel, 2, 2, w - 4, h - 4, 4);
  panel(c, ice, 2, 2, w - 6, h - 7, 4);
  panel(c, '#365373', 5, 5, w - 10, h - 10);
  panel(c, '#152540', 7, 8, w - 14, h - 15);
  rect(c, white, 9, 2, 42, 1);
  rect(c, white, 2, 9, 1, 64);
  const mid = w / 2;
  for (const side of [-1, 1]) {
    for (const y of [13, h - 13]) {
      const x = mid + side * (mid - 13);
      panel(c, steel, x - 2, y - 2, 5, 5, 1);
      rect(c, white, x - 1, y - 2, 2, 2);
    }
    for (let i = 0; i < 19; i++) {
      const x = mid + side * (mid - 14 - i);
      rect(c, '#2c4768', x, 35 + i, 1, 5);
      rect(c, '#365373', x, 45 + i, 1, 2);
    }
    for (let y = 10; y <= 50; y++) {
      const x = Math.round((50 - y) * .69);
      rect(c, ice, mid + side * x - 1, y, 2, 1);
    }
    for (let y = 0; y < 110; y++) {
      const x = Math.round(y < 18 ? y * 2 : 36 + (y - 18) * .58);
      rect(c, steel, mid + side * x - 1, y + 50, 2, 1);
    }
  }
  for (let row = 0; row < ROWS; row++) {
    for (let i = 0; i <= row; i++) {
      const x = mid + (i - row / 2) * PITCH;
      const y = Math.round(PEG_TOP + row * ROW_HEIGHT);
      rect(c, '#0c192f', x, y + 1, 4, 3);
      rect(c, ink, x - 1, y, 3, 3);
      rect(c, steel, x - 1, y - 1, 3, 3);
      rect(c, white, x - 1, y - 1, 2, 2);
    }
  }
  for (let i = 0; i <= ROWS + 1; i++) {
    const x = mid + (i - (ROWS + 1) / 2) * PITCH;
    rect(c, ink, x + 1, 165, 1, FLOOR - 165);
    rect(c, '#406285', x, 164, 1, FLOOR - 164);
    rect(c, ice, x, 164, 1, 3);
  }
  rect(c, steel, mid - 86, FLOOR, 172, 2);
}

function layer(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D unavailable');
  context.imageSmoothingEnabled = false;
  return context;
}

// Offset stepped silhouettes paint the lit top and darker right side of each sprite.
function relief(c: Paint, w: number, h: number, depth: number, top: string, side: string) {
  for (let i = depth; i > 0; i--) {
    panel(c, ink, i, -Math.round(i * .65), w, h, 4);
  }
  for (let i = depth - 2; i > 0; i--) {
    const y = -Math.round(i * .65);
    rect(c, side, w + i - 3, y + 2, 3, h - 5);
    rect(c, top, i + 3, y + 1, w - 6, 3);
  }
}

function stand(c: Paint) {
  panel(c, '#070d17', 9, 365, 242, 12, 5);
  for (const x of [22, 188]) {
    panel(c, ink, x, 357, 36, 16);
    rect(c, steel, x + 3, 361, 30, 7);
    rect(c, navy, x + 3, 361, 30, 4);
  }
  c.save();
  c.translate(7, 302);
  relief(c, 232, 62, 13, lemon, '#98451d');
  pedestal(c, 232, 62);
  c.restore();

  for (const x of [8, 220]) {
    c.save();
    c.translate(x, AXIS_Y - 10);
    relief(c, 18, 165, x === 8 ? 4 : 9, lemon, '#ab511d');
    brass(c, 18, 165);
    pivot(c, 9, 10);
    rect(c, amber, 8, 24, 3, 128);
    rect(c, lemon, 11, 24, 1, 128);
    c.restore();
  }
}

function bellCurve(c: Paint, count: number, columns: number, size: number) {
  const sigma = Math.sqrt(ROWS) / 2;
  const peak = count * size / (columns * sigma * Math.sqrt(2 * Math.PI));
  // Draw the dark border first so the entire stroke stays visible over the bins.
  for (const radius of [2, 1]) {
    for (let x = -83; x <= 83; x++) {
      const height = peak * Math.exp(-.5 * (x / (sigma * PITCH)) ** 2);
      const y = FLOOR - 2 - Math.round(height);
      rect(c, radius === 2 ? ink : '#ffce38', MID + x - radius, y - radius, 2 * radius + 1, 2 * radius + 1);
    }
  }
}

const shades = ['#69e9ff', '#54cdeb', '#91f3ff', '#5cdcf6'];
export type Pixel = { x: number; y: number; size: number };

export class PixelBoard {
  private screen = layer(WIDTH, HEIGHT);
  private frame = layer(WIDTH, HEIGHT);
  private background = layer(GLASS_WIDTH, GLASS_HEIGHT);
  private face = layer(GLASS_WIDTH, GLASS_HEIGHT);
  private curve = layer(GLASS_WIDTH, GLASS_HEIGHT);
  readonly canvas = this.screen.canvas;

  constructor() {
    stand(this.frame);
    glass(this.background, GLASS_WIDTH, GLASS_HEIGHT);
  }

  setDistribution(count: number, columns: number, size: number) {
    this.curve.clearRect(0, 0, GLASS_WIDTH, GLASS_HEIGHT);
    bellCurve(this.curve, count, columns, size);
  }

  draw(pixels: Pixel[], turn: number, showCurve: boolean) {
    const c = this.screen;
    const face = this.face;
    face.clearRect(0, 0, GLASS_WIDTH, GLASS_HEIGHT);
    face.drawImage(this.background.canvas, 0, 0);
    for (let i = 0; i < pixels.length; i++) {
      const {x, y, size} = pixels[i];
      rect(face, shades[i % shades.length], Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    }
    if (showCurve) face.drawImage(this.curve.canvas, 0, 0);

    // The view stays fixed. Compress and mirror only the chamber sprite at the axle.
    const angle = Math.PI * turn;
    const half = Math.round(GLASS_HEIGHT / 2 * Math.abs(Math.cos(angle)));
    const edge = Math.round(10 * Math.sin(angle));
    const height = 2 * half;
    c.clearRect(0, 0, WIDTH, HEIGHT);
    c.save();
    c.translate(AXIS_X - MID, AXIS_Y - half - Math.round(edge / 2));
    relief(c, GLASS_WIDTH, height + edge, 7, ice, '#365373');
    if (edge) {
      const y = turn > .5 ? 0 : height;
      rect(c, ink, 1, y, GLASS_WIDTH - 2, edge);
      rect(c, steel, 3, y + 1, GLASS_WIDTH - 6, Math.max(0, edge - 2));
      rect(c, ice, 5, y + 1, GLASS_WIDTH - 10, 1);
    }
    if (half) {
      if (turn > .5) {
        c.translate(0, height + edge);
        c.scale(1, -1);
      }
      c.drawImage(face.canvas, 0, 0, GLASS_WIDTH, height);
    }
    c.restore();
    c.drawImage(this.frame.canvas, 0, 0);
  }
}

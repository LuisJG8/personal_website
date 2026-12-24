import { ROWS, samplePath } from './probability';
import { FLOOR, MID, PEG_TOP, PITCH, ROW_HEIGHT, PixelBoard, type Pixel } from './pixel-art';

export type Phase = 'ready' | 'flipping' | 'running' | 'complete' | 'gathering';
export type BoardState = { phase: Phase; landed: number; counts: number[]; inverted: boolean };

type Particle = Pixel & {
  path: number[];
  homeX: number;
  homeY: number;
  binX: number;
  binY: number;
};

const ENTRY = .42, STEP = .105, FALL = .7;
const TRAVEL = ENTRY + ROWS * STEP + FALL;
const DISPLAY_TIME = 3, RELOAD_TIME = .45, FLIP_TIME = 1.35;
const REFILL_STAGGER = 1.1, TO_FUNNEL = .88, INTO_HOPPER = .28;
const NECK = 50;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class GaltonBoard {
  private art = new PixelBoard();
  private pixels: Particle[] = [];
  private counts: number[] = Array(ROWS + 1).fill(0);
  private landed = 0;
  private frame: number | null = null;
  private previous = 0;
  private time = 0;
  private phase: Phase = 'ready';
  private inverted = true;
  private turn = 1;
  private speed = 1;
  private paused = false;
  private skipped = false;
  private curve = true;
  private lastNotify = 0;
  private get size() { return this.pixels.length > 900 ? 1 : 2; }
  private get columns() { return this.pixels.length > 900 ? 3 : 4; }
  private get rate() { return this.options.pixelLoop ? 110 : 65; }

  constructor(
    private host: HTMLElement,
    private onState: (state: BoardState) => void,
    private onFlip: () => void,
    private options: { pixelLoop?: 'playing' | 'paused' } = {},
  ) {
    host.appendChild(this.art.canvas);
    this.art.canvas.addEventListener('click', onFlip);
    host.addEventListener('contentvisibilityautostatechange', this.visibilityChanged);
    this.reset();
    if (options.pixelLoop) {
      this.inverted = false;
      this.turn = 0;
      this.prepareRun();
      this.phase = 'running';
      if (options.pixelLoop === 'paused') {
        // Reduced motion starts on a complete sample. Play begins the next flip.
        this.paused = true;
        this.time = (this.pixels.length - 1) / this.rate + TRAVEL;
        this.drop();
        this.phase = 'complete';
        this.time = DISPLAY_TIME;
      }
      this.notify();
    }
  }

  reset(count = this.pixels.length || 800) {
    this.phase = 'ready';
    this.inverted = true;
    this.turn = 1;
    this.time = 0;
    this.paused = false;
    this.counts.fill(0);
    this.landed = 0;
    // Pack one-pixel grains in triangular rows, draining from the top down.
    this.pixels = Array.from({length: count}, (_, i) => {
      const slot = Math.floor((count - 1 - i) * 800 / count);
      const row = Math.floor((Math.sqrt(8 * slot + 1) - 1) / 2);
      const x = MID + slot - row * (row + 1) / 2 - row / 2;
      const y = NECK - 2 - row;
      return { x, y, size: 1, homeX: x, homeY: y, binX: 0, binY: 0, path: [] };
    });
    this.art.setDistribution(count, this.columns, this.size);
    this.notify();
    this.requestFrame();
  }

  private prepareRun() {
    const reserved = Array(ROWS + 1).fill(0);
    for (const p of this.pixels) {
      p.path = samplePath();
      const bin = p.path[ROWS];
      const slot = reserved[bin]++;
      const column = slot % this.columns;
      p.binX = MID + (bin - ROWS / 2) * PITCH + (column - (this.columns - 1) / 2) * this.size;
      p.binY = FLOOR - (Math.floor(slot / this.columns) + .5) * this.size;
    }
  }

  flip() {
    if (this.phase !== 'ready' && this.phase !== 'complete') return;
    this.paused = false;
    this.time = 0;
    this.phase = 'flipping';
    this.inverted = !this.inverted;
    if (!this.inverted) this.prepareRun();
    this.notify();
    this.requestFrame();
  }

  private drop() {
    for (let i = this.landed; i < this.pixels.length; i++) {
      const p = this.pixels[i];
      const release = i / this.rate;
      const t = this.time - release;
      if (t < 0) break;
      if (t >= ENTRY) p.size = this.size;
      if (this.time >= release + TRAVEL) {
        p.x = p.binX;
        p.y = p.binY;
        this.counts[p.path[ROWS]]++;
        this.landed++;
      } else if (t < ENTRY) {
        const q = t / ENTRY;
        p.x = lerp(p.homeX, MID, Math.min(1, q * 1.6));
        p.y = lerp(p.homeY, PEG_TOP - 2, q * q);
        if (p.y >= NECK) p.size = this.size;
      } else if (t < ENTRY + ROWS * STEP) {
        const step = (t - ENTRY) / STEP;
        const row = Math.floor(step);
        const q = step - row;
        const path = lerp(p.path[row], p.path[row + 1], q);
        p.x = MID + (path - step / 2) * PITCH;
        p.y = PEG_TOP - 2 + step * ROW_HEIGHT - 1.6 * Math.sin(Math.PI * q);
      } else {
        const q = (t - ENTRY - ROWS * STEP) / FALL;
        p.x = lerp(MID + (p.path[ROWS] - ROWS / 2) * PITCH, p.binX, q);
        p.y = lerp(PEG_TOP - 2 + ROWS * ROW_HEIGHT, p.binY, q * q);
      }
    }
  }

  private gather() {
    for (let i = 0; i < this.pixels.length; i++) {
      const p = this.pixels[i];
      const t = this.time - REFILL_STAGGER * i / (this.pixels.length - 1);
      if (t < 0) break;
      if (t < TO_FUNNEL) {
        const q = (t / TO_FUNNEL) ** 1.6;
        p.x = lerp(p.binX, MID, q * q);
        p.y = lerp(p.binY, NECK, q);
      } else {
        const q = Math.min(1, (t - TO_FUNNEL) / INTO_HOPPER);
        p.x = lerp(MID, p.homeX, q);
        p.y = lerp(NECK, p.homeY, q);
        p.size = 1;
      }
    }
  }

  private advance(dt: number) {
    switch (this.phase) {
      case 'complete':
      case 'ready':
        if (!this.options.pixelLoop) return;
        this.time += dt;
        if (this.time >= (this.phase === 'complete' ? DISPLAY_TIME : RELOAD_TIME)) this.flip();
        return;
      case 'flipping': {
        this.time += dt;
        const q = Math.min(1, this.time / FLIP_TIME);
        const eased = q * q * (3 - 2 * q);
        this.turn = this.inverted ? eased : 1 - eased;
        if (q === 1) this.phase = this.inverted ? 'gathering' : 'running';
        else return;
        break;
      }
      case 'running':
        this.time += dt * this.speed;
        this.drop();
        if (this.landed < this.pixels.length) return;
        this.phase = 'complete';
        break;
      case 'gathering':
        this.time += dt * this.speed;
        this.gather();
        if (this.time < REFILL_STAGGER + TO_FUNNEL + INTO_HOPPER) return;
        this.phase = 'ready';
        this.counts.fill(0);
        this.landed = 0;
    }
    this.time = 0;
    this.notify();
  }

  private notify() {
    this.onState({phase: this.phase, landed: this.landed, counts: [...this.counts], inverted: this.inverted});
  }

  setSpeed(speed: number) { this.speed = speed; }

  setPaused(paused: boolean) {
    this.paused = paused;
    this.previous = 0;
    if (!paused) this.requestFrame();
  }

  showCurve(show: boolean) {
    this.curve = show;
    this.requestFrame();
  }

  private visibilityChanged = (event: Event) => {
    this.skipped = (event as ContentVisibilityAutoStateChangeEvent).skipped;
    this.previous = 0;
    if (!this.skipped) this.requestFrame();
  };

  private requestFrame() {
    if (!this.skipped && this.frame === null) this.frame = requestAnimationFrame(this.animate);
  }

  private animate = (now: number) => {
    this.frame = null;
    if (this.skipped) return;
    const dt = Math.min((now - (this.previous || now)) / 1000, .05);
    this.previous = now;
    if (!this.paused) this.advance(dt);
    if (this.phase === 'running' && now - this.lastNotify > 100) {
      this.lastNotify = now;
      this.notify();
    }
    this.art.draw(this.pixels, this.turn, this.curve);
    const busy = this.phase !== 'ready' && this.phase !== 'complete';
    if (!this.paused && (busy || this.options.pixelLoop)) this.requestFrame();
    else this.previous = 0;
  };

  dispose() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.host.removeEventListener('contentvisibilityautostatechange', this.visibilityChanged);
    this.art.canvas.removeEventListener('click', this.onFlip);
    this.art.canvas.remove();
  }
}

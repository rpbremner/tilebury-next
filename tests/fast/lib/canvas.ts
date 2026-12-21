// A canvas for Node that records what is painted: each fill and stroke with its style and the
// device-space bounds of its path (through the current transform). Install it with withCanvas
// around code that makes canvases (sprites.js makeCanvas uses document.createElement).
export interface Mark { readonly style: string; readonly stroke: boolean; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

class Gradient { addColorStop(): void {} }

export class RecordingContext {
  readonly canvas: RecordingCanvas;
  fillStyle: unknown = '#000'; strokeStyle: unknown = '#000';
  lineWidth = 1; lineCap = 'butt'; lineJoin = 'miter'; globalAlpha = 1; globalCompositeOperation = 'source-over';
  font = ''; textAlign = 'start'; textBaseline = 'alphabetic';
  readonly marks: Mark[] = [];
  private m = [1, 0, 0, 1, 0, 0];
  private path = [Infinity, Infinity, -Infinity, -Infinity];
  private readonly stack: number[][] = [];
  constructor(canvas: RecordingCanvas) { this.canvas = canvas; }
  private pt(x: number, y: number): void {
    const [a, b, c, d, e, f] = this.m, X = a * x + c * y + e, Y = b * x + d * y + f, p = this.path;
    p[0] = Math.min(p[0], X); p[1] = Math.min(p[1], Y); p[2] = Math.max(p[2], X); p[3] = Math.max(p[3], Y);
  }
  private box(x0: number, y0: number, x1: number, y1: number): void { this.pt(x0, y0); this.pt(x1, y0); this.pt(x0, y1); this.pt(x1, y1); }
  private mark(stroke: boolean): void {
    const [x0, y0, x1, y1] = this.path, style = stroke ? this.strokeStyle : this.fillStyle;
    this.marks.push({ style: typeof style === 'string' ? style : 'gradient', stroke, x0, y0, x1, y1 });
  }
  save(): void { this.stack.push([...this.m]); }
  restore(): void { const m = this.stack.pop(); if (m) this.m = m; }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const m = this.m;
    this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
  }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void { this.m = [a, b, c, d, e, f]; }
  resetTransform(): void { this.m = [1, 0, 0, 1, 0, 0]; }
  translate(x: number, y: number): void { this.transform(1, 0, 0, 1, x, y); }
  scale(x: number, y: number): void { this.transform(x, 0, 0, y, 0, 0); }
  rotate(r: number): void { this.transform(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0); }
  beginPath(): void { this.path = [Infinity, Infinity, -Infinity, -Infinity]; }
  closePath(): void {}
  clip(): void {}
  moveTo(x: number, y: number): void { this.pt(x, y); }
  lineTo(x: number, y: number): void { this.pt(x, y); }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void { this.pt(cx, cy); this.pt(x, y); }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number): void { this.pt(ax, ay); this.pt(bx, by); this.pt(x, y); }
  arc(x: number, y: number, r: number): void { this.box(x - r, y - r, x + r, y + r); }
  ellipse(x: number, y: number, rx: number, ry: number): void { this.box(x - rx, y - ry, x + rx, y + ry); }
  rect(x: number, y: number, w: number, h: number): void { this.box(x, y, x + w, y + h); }
  fill(): void { this.mark(false); }
  stroke(): void { this.mark(true); }
  fillRect(x: number, y: number, w: number, h: number): void { this.beginPath(); this.box(x, y, x + w, y + h); this.mark(false); }
  strokeRect(x: number, y: number, w: number, h: number): void { this.beginPath(); this.box(x, y, x + w, y + h); this.mark(true); }
  clearRect(): void {}
  fillText(): void {}
  drawImage(): void {}
  setLineDash(): void {}
  createRadialGradient(): Gradient { return new Gradient(); }
  createLinearGradient(): Gradient { return new Gradient(); }
}

export class RecordingCanvas {
  width = 0; height = 0;
  readonly ctx: RecordingContext = new RecordingContext(this);
  getContext(): RecordingContext { return this.ctx; }
}

export function withCanvas<T>(run: () => T): T {
  const g = globalThis as { document?: unknown };
  const before = g.document;
  g.document = { createElement: () => new RecordingCanvas() };
  try { return run(); } finally {
    if (before === undefined) Reflect.deleteProperty(g, 'document'); else g.document = before;
  }
}

// The marks a painted sprite (sprites.js renderSprite's result) recorded.
export function marksOf(sprite: { canvas: unknown }): Mark[] { return (sprite.canvas as RecordingCanvas).ctx.marks; }

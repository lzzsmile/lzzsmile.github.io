/** A bounded video delay, used only when audio is later than the picture. */
export class FramePresenter {
  private ctx: CanvasRenderingContext2D;
  private frames: { canvas: HTMLCanvasElement; at: number }[] = [];
  private cursor = 0;
  private delay = -1;
  constructor(private output: HTMLCanvasElement) {
    const ctx = output.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('无法创建画面输出');
    this.ctx = ctx;
  }
  present(source: HTMLCanvasElement, now: number, delayMs: number) {
    const delay = Math.max(0, Math.min(200, delayMs));
    if (this.output.width !== source.width || this.output.height !== source.height || this.delay !== delay) {
      this.clear(); this.output.width = source.width; this.output.height = source.height; this.delay = delay;
    }
    if (!delay) { this.ctx.drawImage(source, 0, 0); return; }
    const count = Math.ceil(delay / 30) + 2;
    if (this.frames.length < count) {
      const canvas = document.createElement('canvas'); canvas.width = source.width; canvas.height = source.height;
      this.frames.push({ canvas, at: -Infinity });
    }
    const slot = this.frames[this.cursor % this.frames.length];
    slot.canvas.getContext('2d', { alpha: false })!.drawImage(source, 0, 0); slot.at = now;
    this.cursor++;
    let target = this.frames[0];
    let bestDistance = Infinity;
    for (const frame of this.frames) {
      const distance = Math.abs(frame.at - (now - delay));
      if (Number.isFinite(frame.at) && distance < bestDistance) { target = frame; bestDistance = distance; }
    }
    this.ctx.drawImage(target.canvas, 0, 0);
  }
  clear() { for (const f of this.frames) { f.canvas.width = 1; f.canvas.height = 1; } this.frames = []; this.cursor = 0; }
}

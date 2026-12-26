// The arithmetic behind phone-frames.ts, free of any scene.

/** Under four frames a second, over the last twenty drawn. The two longest do
 * not count: entry stalls healthy phones once or twice while the room's pictures
 * and shaders arrive. Nor must the slow frames come in a row, because a browser
 * queues a couple before it feels the chip (two of 20 ms, then one of three seconds).
 * From four frames a second up, store-resolution.ts looks after the rate. */
const FRAMES = 20, TOO_LONG_MS = 5000;

export class FramePace {
  private readonly recent = new Float64Array(FRAMES);
  private next = 0;
  /** Adds one drawn frame's time; true once the device clearly cannot keep up. */
  add(ms: number): boolean {
    this.recent[this.next] = ms;
    this.next = (this.next + 1) % FRAMES;
    let sum = 0, longest = 0, second = 0;
    for (let i = 0; i < FRAMES; i++) {
      const one = this.recent[i];
      sum += one;
      if (one > longest) { second = longest; longest = one; } else if (one > second) second = one;
    }
    return sum - longest - second >= TOO_LONG_MS;
  }
  reset(): void { this.recent.fill(0); }
}

/** Milliseconds of cover uploads the coming frame may spend, 0 to leave the covers alone.
 *
 * Writing into a texture that an unfinished frame still reads makes a phone's
 * driver copy the whole texture first (Arm and Imagination both say so), and
 * the store's covers share one of some 190 MB. So covers wait until the chip
 * is done; if it never is, one larger batch now and then pays for one copy
 * instead of every frame paying for its own.
 */
export function coverBudgetMs(sinceFreeMs: number, frameMs: number): number {
  if (sinceFreeMs <= 0) return 3;
  return sinceFreeMs < Math.max(80, 4 * frameMs) ? 0 : 10;
}

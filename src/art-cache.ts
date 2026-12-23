// Decoded cover art (backdrops, episode stills, season posters) kept between
// repaints, least recently used first out. The budget counts decoded pixels,
// which is what these images cost: a compressed backdrop is a few dozen
// kilobytes, the bitmap behind it close to a megabyte.
//
// An evicted image is dropped, not close()d: a caller handed the bitmap in the
// same turn may still be drawing it. The browser frees it with its last use.
export class ArtCache<T extends { width: number; height: number }> {
  private readonly entries = new Map<string, T | null>();
  private readonly budgetBytes: number;
  private bytes = 0;

  constructor(budgetBytes: number) { this.budgetBytes = budgetBytes; }

  /** A failed load is remembered as null; it still takes a small place in line. */
  private static cost(art: { width: number; height: number } | null): number {
    return art ? art.width * art.height * 4 : 1024;
  }

  has(key: string): boolean { return this.entries.has(key); }

  get(key: string): T | null | undefined {
    const art = this.entries.get(key);
    if (art === undefined) return undefined;
    this.entries.delete(key); // re-inserted at the newest end
    this.entries.set(key, art);
    return art;
  }

  set(key: string, art: T | null): void {
    this.delete(key);
    this.entries.set(key, art);
    this.bytes += ArtCache.cost(art);
    // The newest entry always stays, or a repaint waiting for it would reload forever.
    while (this.bytes > this.budgetBytes && this.entries.size > 1) {
      this.delete(this.entries.keys().next().value as string);
    }
  }

  private delete(key: string): void {
    const art = this.entries.get(key);
    if (art === undefined) return;
    this.bytes -= ArtCache.cost(art);
    this.entries.delete(key);
  }

  clear(): void { this.entries.clear(); this.bytes = 0; }
}

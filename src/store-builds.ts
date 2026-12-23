// One store at a time.
//
// Building a store takes seconds to a minute, and a second build can be asked
// for meanwhile: the server answers while the empty store for "not answering"
// still goes up, a member signs out, a setting changes. Two builds side by side
// put two stores in the page, and the one that finished LAST stayed on screen,
// which could be the empty one. So builds wait for each other, everything asked
// for in the meantime is one build (each reads the current state when it
// starts), and a store that was built but not shown yet is thrown away as soon
// as a newer one is due.

interface Disposable { destroy(preservePosterCache?: boolean): void }

export class StoreBuilds<Store extends Disposable> {
  private running: Promise<void> | null = null;
  private next: { run: Promise<void>; preservePosterCache: boolean } | null = null;
  private unshown: Store | null = null;
  private readonly build: (preservePosterCache: boolean) => Promise<void>;

  constructor(build: (preservePosterCache: boolean) => Promise<void>) { this.build = build; }

  /** Build once whatever is building now is done. Resolves with that build. */
  request(preservePosterCache: boolean): Promise<void> {
    if (!this.running) return this.start(preservePosterCache);
    if (this.next) {
      this.next.preservePosterCache &&= preservePosterCache;
      return this.next.run;
    }
    const next = { preservePosterCache, run: Promise.resolve() };
    next.run = this.running.catch(() => {}).then(() => {
      this.next = null;
      return this.start(next.preservePosterCache);
    });
    this.next = next;
    return next.run;
  }

  private start(preservePosterCache: boolean): Promise<void> {
    const run = this.build(preservePosterCache).finally(() => { if (this.running === run) this.running = null; });
    this.running = run;
    return run;
  }

  /** A store exists but still waits for its textures behind the overlay. */
  built(store: Store): void { this.unshown = store; }

  /** Is this store still the one to be shown? */
  waiting(store: Store): boolean { return this.unshown === store; }

  /** May this store go on screen? Only once, and never after a newer build began. */
  show(store: Store): boolean {
    if (!this.waiting(store)) return false;
    this.unshown = null;
    return true;
  }

  /** Throw away a store nobody has seen yet. */
  discard(preservePosterCache = false): void {
    const store = this.unshown;
    this.unshown = null;
    store?.destroy(preservePosterCache);
  }
}

// Just enough DOM to run the real VideoPlayer under `node --test`. hls.js
// reports itself unsupported in Node, so every stream takes the player's native
// path: a src on one <video>, whose clock and events the test drives by hand.
import type { TestContext } from 'node:test';

class FakeElement extends EventTarget {
  attrs = new Set<string>();
  classes = new Set<string>();
  style: Record<string, string> = {};
  innerText = '';
  textContent = '';
  value = '1';
  hidden = true;
  children: any[] = [];
  parent: FakeElement | null = null;
  classList = {
    add: (c: string) => void this.classes.add(c),
    remove: (...c: string[]) => c.forEach((x) => this.classes.delete(x)),
    contains: (c: string) => this.classes.has(c),
    toggle: (c: string, on = !this.classes.has(c)) => { on ? this.classes.add(c) : this.classes.delete(c); return on; },
  };
  setAttribute(k: string) { this.attrs.add(k); }
  removeAttribute(k: string) { this.attrs.delete(k); }
  hasAttribute(k: string) { return this.attrs.has(k); }
  toggleAttribute(k: string, on: boolean) { on ? this.attrs.add(k) : this.attrs.delete(k); }
  appendChild(el: any) { this.children.push(el); el.parent = this; return el; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  click() { this.dispatchEvent(new Event('click')); }
}

/** A <track>: its TextTrack is listed on the <video> while it is attached. */
class FakeTrack extends FakeElement {
  src = '';
  private wanted = 'disabled';
  /** Like the real one: switched on without an address, it reports an error. */
  track = Object.defineProperty({} as { mode: string }, 'mode', {
    get: () => this.wanted,
    set: (mode: string) => {
      this.wanted = mode;
      if (mode !== 'disabled' && !this.src) this.dispatchEvent(new Event('error'));
    },
  });
}

export class FakeVideo extends FakeElement {
  src = '';
  loads: string[] = [];
  currentTime = 0;
  duration = NaN;
  paused = true;
  ended = false;
  volume = 1;
  muted = false;
  error: unknown = null;
  buffered = { length: 0, start: () => 0, end: () => 0 };
  get textTracks() { return this.children.map((c) => c.track); }
  async play() { this.paused = false; }
  pause() { this.paused = true; }
  /** Like the real one: a new load starts over at 0 until it is ready. */
  load() { this.currentTime = 0; this.duration = NaN; if (this.src) this.loads.push(this.src); }
  override removeAttribute(k: string) { if (k === 'src') this.src = ''; super.removeAttribute(k); }
  /** The stream arrived: metadata, then frames. */
  arrive(duration = 7200) {
    this.duration = duration;
    this.dispatchEvent(new Event('loadedmetadata'));
    this.dispatchEvent(new Event('playing'));
  }
  fail() { this.error = { code: 4 }; this.dispatchEvent(new Event('error')); this.error = null; }
}

export const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };
export const seconds = (s: number) => s * 10_000_000;

/** A fresh player over fake DOM, on mocked timers and clock. */
export async function makePlayer(t: TestContext) {
  const els = new Map<string, FakeElement>();
  const video = new FakeVideo();
  els.set('vp-video', video);
  const doc = Object.assign(new EventTarget(), {
    getElementById: (id: string) => els.get(id) ?? (els.set(id, new FakeElement()), els.get(id)),
    createElement: (tag: string) => (tag === 'track' ? new FakeTrack() : new FakeElement()),
    fullscreenElement: null,
    activeElement: null,
  });
  const g = globalThis as any;
  const before = [g.document, g.window];
  g.document = doc;
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  g.window = Object.assign(new EventTarget(), {
    location: { href: 'http://store.test/' },
    setTimeout: (...a: any[]) => (setTimeout as any)(...a),
    setInterval: (...a: any[]) => (setInterval as any)(...a),
  });
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  t.after(() => { [g.document, g.window] = before; });

  const { VideoPlayer } = await import('../../src/video-player.ts');
  const player = new VideoPlayer();
  const seen = { closed: null as null | { at: number; ended: boolean }, progress: [] as number[], fatal: 0, log: [] as string[] };
  const open = async (opts: Record<string, unknown> = {}, hidden = false) => {
    player.open({
      hlsSrc: 'http://media.test/master.m3u8', staticSrc: 'http://media.test/file.mp4',
      directPlayable: true, mediaInfoSummary: '', title: 'Film',
      onClose: (ticks: number, ended: boolean) => { seen.closed = { at: ticks / 10_000_000, ended }; },
      onProgress: (ticks: number) => { seen.progress.push(ticks / 10_000_000); },
      onFatalError: () => { seen.fatal++; },
      log: (m: string) => { seen.log.push(m); },
      ...opts,
    } as any, hidden);
    await settle();
  };
  /** Let the clock run; the picture moves too unless it is `frozen`. */
  const run = async (secs: number, frozen = false) => {
    for (let i = 0; i < secs; i++) {
      if (!frozen && !video.paused) video.currentTime += 1;
      t.mock.timers.tick(1000);
      await settle();
    }
  };
  return { player, video, seen, open, run, el: (id: string) => doc.getElementById(id) as FakeElement };
}

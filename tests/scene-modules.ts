// Loads the store's own modules in Node for the lifecycle tests: Vite resolves
// their extensionless imports, and the few browser globals they touch at
// import time are stand-ins. No page, no GL context, nothing on the network.
import { createServer, type ViteDevServer } from 'vite';

type Listener = (event: any) => void;

/** An EventTarget stand-in that can say what is still subscribed to it. */
export class FakeTarget {
  readonly listeners = new Map<string, Set<Listener>>();
  addEventListener(type: string, fn: Listener): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: Listener): void { this.listeners.get(type)?.delete(fn); }
  dispatchEvent(event: { type: string }): boolean {
    for (const fn of [...(this.listeners.get(event.type) ?? [])]) fn(event);
    return true;
  }
  listenerCount(type: string): number { return this.listeners.get(type)?.size ?? 0; }
}

/** Swallows any 2D drawing call; text measures ten pixels a letter. */
function fakeContext(): unknown {
  return new Proxy({}, {
    get: (own: any, key) => key in own ? own[key]
      : key === 'measureText' ? (text: string) => ({ width: text.length * 10 })
        : key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
          : key === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
          : key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} })
            : () => {},
    set: (own: any, key, value) => { own[key] = value; return true; },
  });
}

export class FakeElement extends FakeTarget {
  style: Record<string, any> = { setProperty(name: string, value: string) { this[name] = value; } }; dataset: Record<string, string> = {}; children: FakeElement[] = [];
  className = ''; id = ''; textContent = ''; innerHTML = ''; width = 0; height = 0; scrollTop = 0;
  readonly classes = new Set<string>();
  readonly classList = {
    add: (...names: string[]) => names.forEach(n => this.classes.add(n)),
    remove: (...names: string[]) => names.forEach(n => this.classes.delete(n)),
    contains: (name: string) => this.classes.has(name),
    toggle: (name: string, on = !this.classes.has(name)) => { if (on) this.classes.add(name); else this.classes.delete(name); return on; },
  };
  readonly tagName: string;
  constructor(tagName: string) { super(); this.tagName = tagName; }
  getContext(): unknown { return fakeContext(); }
  append(...nodes: any[]): void { this.children.push(...nodes); }
  appendChild(node: any): any { this.children.push(node); return node; }
  setAttribute(): void {} removeAttribute(): void {} remove(): void {} focus(): void {} scrollIntoView(): void {}
  contains(): boolean { return false; }
  private readonly found = new Map<string, FakeElement>();
  /** Markup set through innerHTML is not parsed: each selector answers one lasting stand-in. */
  querySelector(selector: string): FakeElement {
    if (!this.found.has(selector)) this.found.set(selector, new FakeElement(selector));
    return this.found.get(selector)!;
  }
}

export const page = {
  window: new FakeTarget() as FakeTarget & Record<string, any>,
  document: Object.assign(new FakeTarget(), {
    hidden: false, visibilityState: 'visible', activeElement: null as unknown, pointerLockElement: null,
    body: new FakeElement('body'), head: new FakeElement('head'), documentElement: new FakeElement('html'),
    fonts: { load: async () => [], add() {}, check: () => true, ready: Promise.resolve() },
    hasFocus: () => true,
    createElement: (tag: string) => new FakeElement(tag),
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  }),
  storage: new Map<string, string>(),
};

function install(): void {
  const { window, document, storage } = page;
  const localStorage = {
    getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k), clear: () => storage.clear(),
    key: (i: number) => [...storage.keys()][i] ?? null, get length() { return storage.size; },
  };
  const globals: Record<string, unknown> = {
    window, document, localStorage, sessionStorage: localStorage,
    location: { search: '', hash: '', href: 'http://store.test/', origin: 'http://store.test', hostname: 'store.test', pathname: '/', protocol: 'http:', reload() {} },
    HTMLElement: FakeElement, HTMLCanvasElement: FakeElement, HTMLVideoElement: FakeElement, HTMLImageElement: FakeElement,
    Image: class extends FakeElement {
      onload: null | (() => void) = null; onerror: null | (() => void) = null;
      constructor() { super('img'); }
      set src(_url: string) { setTimeout(() => this.onerror?.(), 0); }
    },
    Path2D: class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} arc() {} rect() {} ellipse() {} closePath() {} addPath() {} },
    Worker: class extends FakeTarget { postMessage() {} terminate() {} },
    // The store's own files (models, sounds) are simply not installed here.
    Request: class { url: string; headers = new Headers(); constructor(input: any) { this.url = String(input?.url ?? input); } },
    fetch: async (input: any) => { throw new Error(`no such file in tests: ${input?.url ?? input}`); },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  };
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  Object.assign(window, {
    localStorage, document, location: globals.location, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    setTimeout: (...a: Parameters<typeof setTimeout>) => globalThis.setTimeout(...a),
    clearTimeout: (id: any) => globalThis.clearTimeout(id),
    setInterval: (...a: Parameters<typeof setInterval>) => globalThis.setInterval(...a),
    clearInterval: (id: any) => globalThis.clearInterval(id),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  });
}

let server: ViteDevServer | null = null;

/** Import `/src/<name>.ts` as the app does; every call shares one module graph. */
export async function loadStoreModule<T = any>(name: string): Promise<T> {
  if (!server) {
    install();
    server = await createServer({ configFile: false, logLevel: 'error', appType: 'custom',
      server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  }
  return await server.ssrLoadModule(`/src/${name}.ts`) as T;
}

export async function closeStoreModules(): Promise<void> { await server?.close(); server = null; }

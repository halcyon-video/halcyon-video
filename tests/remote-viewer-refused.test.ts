// The Remote Play viewer page against a store server that answers, but refuses
// Remote Play to other devices (the default since 0.19.2).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const element = () => Object.assign(new EventTarget(), {
  style: {}, classList: { add() {}, toggle() {}, contains: () => false }, querySelectorAll: () => [],
  getBoundingClientRect: () => ({}), textContent: '',
});
const elements: Record<string, ReturnType<typeof element>> = {};
let answer = () => Response.json({ error: 'Local controls require direct loopback access' }, { status: 403 });
const fakes: Record<string, unknown> = {
  window: Object.assign(new EventTarget(), {
    setTimeout: (...a: any[]) => (setTimeout as any)(...a), matchMedia: () => ({ matches: false }),
  }),
  document: Object.assign(new EventTarget(), { getElementById: (id: string) => elements[id] ??= element(), body: element() }),
  location: { search: '', href: '' },
  sessionStorage: { getItem: () => null, setItem() {} },
  Audio: class { async play() {} },
  requestAnimationFrame: () => 0,
  fetch: async () => answer(),
};
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

test('a store that refuses other devices says so, and is not called unreachable', async (t) => {
  for (const [k, value] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  await import('../src/remote-viewer.ts');
  await settle();
  assert.match(elements.status.textContent, /HALCYON_TRUSTED_NETWORK_CONTROLS=1/);

  // Still asking: a server restarted with the setting needs no reload here,
  // and one that really is gone is still called that.
  answer = () => new Response('bad gateway', { status: 502 });
  t.mock.timers.tick(5000);
  await settle();
  assert.match(elements.status.textContent, /unreachable/);
});

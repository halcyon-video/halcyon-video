// A graphics process that has just restarted refuses every WebGL context for
// about a second, then works. The first screen must not turn that visitor away.
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, FakeElement, loadStoreModule, page } from './scene-modules.ts';

const gate = await loadStoreModule('device-gate');
after(closeStoreModules);

let answers: boolean[] = [], asked = 0;
beforeEach(() => { page.storage.clear(); page.document.body.children.length = 0; asked = 0; });
page.document.createElement = (tag: string) => {
  const el = new FakeElement(tag);
  if (tag === 'canvas') el.getContext = () => { asked++; return answers.shift() ? { getExtension: () => null } : null; };
  return el;
};

test('a browser that can draw is let in at once', async () => {
  answers = [true];
  await gate.runDeviceGate();
  assert.deepEqual([asked, page.document.body.children.length], [1, 0]);
});

test('one refusal is asked again, and the visitor walks in', async () => {
  answers = [false, true];
  await gate.runDeviceGate();
  assert.deepEqual([asked, page.document.body.children.length], [2, 0]);
});

test('a browser that keeps refusing gets the card with the 2D store', async () => {
  answers = [];
  void gate.runDeviceGate();
  await new Promise((r) => setTimeout(r, 1800));
  assert.equal(asked, 3);
  assert.equal(page.document.body.children[0]?.id, 'device-gate');
});

test('after a graphics crash the card says so, and the 3D store opens by itself', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pass = async (ms: number) => { t.mock.timers.tick(ms); await new Promise((r) => setImmediate(r)); };
  page.storage.set('bb_boot_context_loss_attempts', '1');
  answers = [false, false, false, false, true];
  let inside = false;
  void gate.runDeviceGate().then(() => { inside = true; });
  for (const ms of [0, 400, 1200]) await pass(ms);
  const card = page.document.body.children[0]?.children.find((c) => c.className === 'dg-card');
  assert.equal(card?.querySelector('h1').textContent, 'The 3D store needs a minute');
  await pass(3000);
  assert.deepEqual([asked, inside], [4, false], 'the browser still refuses');
  await pass(3000);
  assert.deepEqual([asked, inside], [5, true], 'and then it does not');
  assert.equal(page.storage.has('bb_render_mode'), false, 'nobody chose the 2D store');
  await pass(9000);
  assert.equal(asked, 5, 'the card has stopped asking');
});

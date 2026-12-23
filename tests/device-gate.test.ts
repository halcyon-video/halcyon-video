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

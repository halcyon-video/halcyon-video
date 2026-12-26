import test from 'node:test';
import assert from 'node:assert/strict';
import { inclusiveTimes, selfTimes } from '../tools/entry-profile.mjs';

const node = (id: number, functionName: string, children: number[] = []) =>
  ({ id, children, callFrame: { functionName, url: 'store.js', lineNumber: 9 } });
const profile = {
  nodes: [node(1, '(root)', [2, 5, 6]), node(2, 'build', [3]), node(3, 'paint', [4]), node(4, 'paint'), node(5, 'draw', [7]), node(6, '(idle)'), node(7, 'paint')],
  samples: [2, 3, 4, 6, 7], timeDeltas: [1000, 2000, 3000, 9000, 4000],
};

test('self time names the callers, and waiting is not work', () => {
  const [paint, build, ...rest] = selfTimes(profile);
  assert.equal(paint.ms, 9);
  assert.deepEqual(paint.callers.map((c: { name: string }) => c.name), ['draw', 'paint', 'build']);
  assert.deepEqual([build.name, build.ms, rest.length], ['build', 1, 0]);
});

test('a function that calls itself is counted once in its total', () => {
  const total = Object.fromEntries(inclusiveTimes(profile).map((f: { name: string; ms: number }) => [f.name, f.ms]));
  assert.deepEqual(total, { paint: 9, build: 6, draw: 4 });
});

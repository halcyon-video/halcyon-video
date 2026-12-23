import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-expect-error plain JavaScript measuring tool
import { sharedLink } from '../tools/entry-link.mjs';

/** A link on a clock of its own: waiting only moves the hands. */
function run(mbit: number, bodies: number[]): number[] {
  let clock = 0;
  const due: { at: number; run: () => void }[] = [], ended: number[] = [];
  const link = sharedLink(mbit, () => clock, (run: () => void, ms: number) => due.push({ at: clock + ms, run }));
  bodies.forEach((body, i) => link.push(body, (_size: number, last: boolean) => { if (last) ended[i] = clock; }));
  while (due.length) { const next = due.shift()!; clock = next.at; next.run(); }
  return ended;
}

test('the measuring host is as slow as the connection it stands for', () => {
  const [end] = run(5, [1_000_000]);
  assert.ok(Math.abs(end - 1600) < 10, `1 MB at 5 Mbit/s took ${end} ms`);
});

test('responses share the link: a small file is not stuck behind a large one', () => {
  const [large, small] = run(5, [1_000_000, 50_000]);
  assert.ok(small < 200, `the small file took ${small} ms`);
  assert.ok(Math.abs(large - 1680) < 10, `both together took ${large} ms`);
});

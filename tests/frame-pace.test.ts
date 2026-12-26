import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FramePace, coverBudgetMs } from '../src/frame-pace.ts';

const verdict = (...ms: number[]) => { const pace = new FramePace(); return ms.map(m => pace.add(m)); };

test('one frame every five seconds is recognised at the third frame', () => {
  assert.deepEqual(verdict(5000, 5000, 5000), [false, false, true]);
});
test('so is a chip the browser queues frames for: two quick ones, then a long wait', () => {
  assert.equal(verdict(...Array.from({ length: 12 }, (_, i) => i % 3 === 2 ? 3200 : 23)).at(-1), true);
});
test('under four frames a second is a crawl, from there up it is the scaler\'s business', () => {
  assert.equal(verdict(...Array(20).fill(300)).at(-1), true);
  assert.ok(!verdict(...Array(200).fill(240)).includes(true));
});
test('the stalls of a healthy entry are not', () => {
  assert.ok(!verdict(9000, 16, 17, 6000, 16, ...Array(40).fill(17)).includes(true), 'two long ones');
  assert.ok(!verdict(1200, 1900, 1600, 40, 60, 900, 30, ...Array(40).fill(33)).includes(true), 'or several shorter ones');
});
test('a rest starts the count afresh', () => {
  const pace = new FramePace(); pace.add(5000); pace.add(5000); pace.reset();
  assert.equal(pace.add(5000), false);
});
test('covers wait for the chip, and then go in one batch rather than one a frame', () => {
  assert.equal(coverBudgetMs(0, 16), 3, 'the chip is free: a little every frame');
  assert.equal(coverBudgetMs(60, 16), 0);
  assert.equal(coverBudgetMs(80, 16), 10);
  assert.equal(coverBudgetMs(5000, 5000), 0, 'a crawling phone is not made to copy every cover each frame');
  assert.equal(coverBudgetMs(25_000, 5000), 10, 'nor left without covers for good');
});

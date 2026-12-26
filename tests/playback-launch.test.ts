// A title that cannot start must give the store back and say why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attemptLaunch, settleOwedLaunch } from '../src/playback-launch.ts';

function attempt(hidden = false, animationEnded = false) {
  const seen: string[] = [];
  return { seen, opts: {
    title: 'Heat', hidden, animationEnded: () => animationEnded,
    back: () => { seen.push('store back'); }, tell: (m: string) => { seen.push(m); },
  } };
}
const refuse = async () => { throw new Error('HTTP 500.'); };
const TOLD = ['store back', 'Couldn\'t start "Heat". HTTP 500.'];

test('a failed launch puts the store back and gives the reason, without rejecting', async () => {
  const { seen, opts } = attempt();
  await attemptLaunch(refuse, opts);
  assert.deepEqual(seen, TOLD);
  assert.equal(settleOwedLaunch(), false);
});

test('a failure behind the checkout animation waits for it to end, then settles once', async () => {
  const { seen, opts } = attempt(true);
  await attemptLaunch(refuse, opts);
  assert.deepEqual(seen, []);
  assert.equal(settleOwedLaunch(), true, 'nothing to reveal');
  assert.deepEqual(seen, TOLD);
  assert.equal(settleOwedLaunch(), false);
});

test('a failure after the animation has ended settles at once', async () => {
  const { seen, opts } = attempt(true, true);
  await attemptLaunch(refuse, opts);
  assert.deepEqual(seen, TOLD);
});

test('a launch that works says nothing, and clears what an older one left owing', async () => {
  const old = attempt(true);
  await attemptLaunch(refuse, old.opts);
  const { seen, opts } = attempt(true);
  await attemptLaunch(async () => {}, opts);
  assert.equal(settleOwedLaunch(), false);
  assert.deepEqual([...old.seen, ...seen], []);
});

test('every launch in the store takes this route, and the reveal asks it first', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.equal(main.match(/openPlayback\(/g)?.length, 2, 'declared once, called once');
  assert.match(main, /return attemptLaunch\(\(\) => openPlayback\(/);
  assert.match(main, /function revealVideoPlayback\(\) \{\s*if \(settleOwedLaunch\(\)\) return;/);
});

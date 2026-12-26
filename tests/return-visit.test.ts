import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVisit } from '../src/return-visit.ts';
import { recentLosses } from '../src/loss-count.ts';

test('only a page the visitor did not choose to lose puts them back', () => {
  const place = { at: 1000, ours: false, x: 1, y: 5.5, z: 2, yaw: 0, pitch: 0 };
  const raw = JSON.stringify(place);
  assert.equal(parseVisit(raw, false, 2000), null, 'a refresh starts at the door');
  assert.equal(parseVisit(raw, true, 2000)?.z, 2, 'a discarded tab does not');
  assert.equal(parseVisit(JSON.stringify({ ...place, ours: true }), false, 2000)?.x, 1);
  assert.equal(parseVisit(raw, true, 13 * 3600_000), null, 'yesterday is a new visit');
  assert.equal(parseVisit('{"at":1,"ours":true}', true, 2), null);
  assert.equal(parseVisit('nonsense', true, 2), null);
});

test('the fourth loss in five minutes stops the reloading', () => {
  let stored: string | null = null;
  const lose = (now: number) => { const l = recentLosses(stored, now); stored = JSON.stringify(l); return l.length; };
  assert.deepEqual([0, 60_000, 120_000, 180_000].map(lose), [1, 2, 3, 4]);
  assert.equal(lose(600_000), 1, 'an old loss is forgiven');
  assert.equal(recentLosses('rubbish', 5).length, 1);
});

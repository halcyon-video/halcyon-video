import test from 'node:test';
import assert from 'node:assert/strict';
import { keepPixels, KEPT_COVERS } from '../src/poster-pixel-store.ts';

/** Enough of an IndexedDB object store: ordered keys, answers one at a time. */
function store(size: number) {
  const kept = new Map<string, unknown>(Array.from({ length: size }, (_, i) => ['old' + String(i).padStart(6, '0'), i]));
  const queue: (() => void)[] = [];
  let writes = 0;
  const ask = <T>(answer: () => T) => {
    const request = { result: undefined as T, onsuccess: null as null | (() => void) };
    queue.push(() => { request.result = answer(); request.onsuccess?.(); });
    return request;
  };
  const objectStore = {
    getKey: (key: string) => ask(() => kept.has(key) ? key : undefined),
    count: () => ask(() => kept.size),
    put: (value: unknown, key: string) => { writes++; return ask(() => { kept.set(key, value); }); },
    delete: (key: string) => ask(() => { kept.delete(key); }),
    openKeyCursor: () => {
      const keys = [...kept.keys()].sort();
      let at = 0;
      const step = () => queue.push(() => { request.result = at < keys.length ? cursor : null; request.onsuccess?.(); });
      const cursor = { get primaryKey() { return keys[at]; }, advance: (n: number) => { at += n; step(); }, continue: () => { at++; step(); } };
      const request = { result: null as typeof cursor | null, onsuccess: null as null | (() => void) };
      step();
      return request;
    },
  };
  const db = { transaction: () => ({ objectStore: () => objectStore }) } as unknown as IDBDatabase;
  return { kept, writes: () => writes,
    keep: (key: string, random: () => number) => { keepPixels(db, 'pixels', key, 'new', random); while (queue.length) queue.shift()!(); } };
}

test('a small library keeps every decoded cover (issue #373)', () => {
  const s = store(0);
  for (let i = 0; i < 300; i++) s.keep('film' + i, () => .5);
  assert.equal(s.kept.size, 300);
});

test('a walk past 15,000 covers neither fills the disk nor writes them all', () => {
  const s = store(0);
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 15000; i++) s.keep('film' + String(i).padStart(5, '0'), random);
  assert.equal(s.kept.size, KEPT_COVERS);
  assert.ok(s.writes() < 2200, `${s.writes()} covers written`);
  // The entrance, met first, is mostly still there.
  const entrance = Array.from({ length: 100 }, (_, i) => 'film' + String(i).padStart(5, '0')).filter(key => s.kept.has(key));
  assert.ok(entrance.length > 25, `${entrance.length} of 100`);
});

test('a kept cover is renewed in a full store, and one grown before the ceiling shrinks', () => {
  const full = store(KEPT_COVERS);
  full.keep('old000003', () => .99);
  assert.equal(full.kept.get('old000003'), 'new');
  const grown = store(KEPT_COVERS + 500);
  for (let i = 0; i < 12; i++) grown.keep('film' + i, () => .01);
  assert.equal(grown.kept.size, KEPT_COVERS);
  assert.ok(grown.kept.has('film11'));
});

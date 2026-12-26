// Browsing paints a back cover, and its backdrop, for every title the cursor
// passes. The decoded pictures kept for repaints must stay bounded however
// many titles go by in a store that runs for days.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { ArtCache } from '../src/art-cache.ts';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const { getBackdropArt } = await loadStoreModule('video-case');
after(closeStoreModules);
setFlagsFromString('--expose_gc');
const gc = runInNewContext('gc') as () => void;
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test('five hundred browsed titles do not leave five hundred backdrops in memory', async () => {
  const decoded: WeakRef<object>[] = [];
  let requests = 0;
  const { fetch: realFetch } = globalThis;
  globalThis.fetch = (async () => { requests++; return { ok: true, blob: async () => ({}) }; }) as unknown as typeof fetch;
  (globalThis as any).createImageBitmap = async () => {
    const bitmap = { width: 640, height: 360, close() {} };
    decoded.push(new WeakRef(bitmap));
    return bitmap;
  };
  try {
    const title = (n: number) => ({ id: `t${n}`, backdropUrl: `http://art.test/${n}.jpg` });
    const show = async (n: number) => {
      let shown = 0;
      getBackdropArt(title(n), () => shown++);
      while (!shown) await settle();
    };
    for (let n = 0; n < 500; n++) await show(n);
    await settle(); gc(); await settle(); gc();
    const megabytes = decoded.filter(ref => ref.deref()).length * 640 * 360 * 4 / 1048576;
    assert.ok(megabytes <= 64, `${Math.round(megabytes)} MB of backdrops still held`);
    assert.equal(requests, 500);
    await show(499);
    assert.equal(requests, 500, 'the title just shown repaints without another download');
  } finally { globalThis.fetch = realFetch; delete (globalThis as any).createImageBitmap; }
});

test('the least recently used picture leaves first and the newest always stays', () => {
  const cache = new ArtCache<{ width: number; height: number }>(2 * 400);
  const art = () => ({ width: 10, height: 10 }); // 400 bytes decoded
  cache.set('a', art()); cache.set('b', art());
  cache.get('a');
  cache.set('c', art());
  assert.deepEqual(['a', 'b', 'c'].map(k => cache.has(k)), [true, false, true]);
  const huge = { width: 100, height: 100 };
  cache.set('huge', huge);
  assert.equal(cache.get('huge'), huge, 'one picture over budget is still usable');
  assert.equal(cache.has('c'), false);
  cache.set('missing', null);
  assert.equal(cache.get('missing'), null, 'a failed download is not retried every repaint');
  assert.equal(cache.get('never asked'), undefined);
});

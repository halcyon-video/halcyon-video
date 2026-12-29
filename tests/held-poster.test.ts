import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const { posterWorkerPool } = await loadStoreModule('video-case');
const { requestHeroFrontDetail, getHeroFrontMaterial, hasHeldPoster, disposeHeroFrontDetail } =
  await loadStoreModule('hero-front-detail');
after(closeStoreModules);

const film = (id: string) => ({ id, title: id, posterUrl: id + '.jpg', genres: [], streaming: true });
const original = posterWorkerPool.decode;

test('a flip during decoding delivers the cover to the displayed case before any shelf upload', async () => {
  const before: unknown[] = [], afterFlip: unknown[] = [];
  let count = 0;
  posterWorkerPool.decode = async () => { count++; return { highResData: new Uint8Array(4) }; };
  try {
    const a = requestHeroFrontDetail(film('a'), before);
    const b = requestHeroFrontDetail(film('a'), afterFlip);
    await Promise.all([a, b]);
    assert.equal(count, 1);
    assert.equal(hasHeldPoster('a', before), false);
    assert.equal(hasHeldPoster('a', afterFlip), true);
    assert.equal(hasHeldPoster('b', afterFlip), false);
    assert.equal(afterFlip[4], getHeroFrontMaterial(film('a')));
    disposeHeroFrontDetail();
    assert.equal(hasHeldPoster('a', afterFlip), false);
  } finally { posterWorkerPool.decode = original; disposeHeroFrontDetail(); }
});

test('a late cover cannot evict the film the visitor went back to', async () => {
  posterWorkerPool.decode = async () => ({ highResData: new Uint8Array(4) });
  try {
    const current: unknown[] = [];
    await requestHeroFrontDetail(film('one'), current);
    const other = requestHeroFrontDetail(film('two'), []);
    await requestHeroFrontDetail(film('one'), current);
    assert.equal(await other, false);
    assert.equal(hasHeldPoster('one', current), true);
  } finally { posterWorkerPool.decode = original; disposeHeroFrontDetail(); }
});

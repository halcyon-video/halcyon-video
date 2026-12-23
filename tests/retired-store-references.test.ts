// Caches and subscriptions that last for the session must not hold on to the
// store that first used them: one forgotten callback keeps a whole retired
// scene, its stock and its canvases in memory after every rebuild.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { closeStoreModules, FakeElement, loadStoreModule } from './scene-modules.ts';

const { tryLoadUserAssetTexture } = await loadStoreModule('user-assets');
const { ensureBundledFont } = await loadStoreModule('bundled-fonts');
const { ComingSoonLetterboard } = await loadStoreModule('fixtures/coming-soon-letterboard');
const THREE = await import('three');
after(closeStoreModules);
setFlagsFromString('--expose_gc');
const gc = runInNewContext('gc') as () => void;

/** Run `use` with a stand-in store and report whether anything still reaches it. */
async function outlives(use: (store: { name: string }) => void | Promise<void>): Promise<boolean> {
  const ref = await (async () => {
    const store = { name: 'retired store' };
    await use(store);
    return new WeakRef(store);
  })();
  for (let i = 0; i < 4; i++) { await new Promise(resolve => setTimeout(resolve, 0)); gc(); }
  return ref.deref() !== undefined;
}

test('a cached picture forgets the store that asked for it first', async () => {
  const images: any[] = [];
  const RealImage = globalThis.Image;
  (globalThis as any).Image = class extends FakeElement { onload: any; onerror: any; src = ''; constructor() { super('img'); images.push(this); } };
  try {
    let arrived = '';
    assert.equal(await outlives(async store => {
      tryLoadUserAssetTexture('fixtures/some-sign/front.png', () => { arrived = store.name; });
      images[0].onload();
      await new Promise(resolve => setTimeout(resolve, 0));
    }), false);
    assert.equal(arrived, 'retired store', 'the callback did run');
    assert.equal(images.length, 1, 'the picture itself is still kept');
  } finally { globalThis.Image = RealImage; }
});

test('a sign in a system font is not queued for a download that never comes', async () => {
  let painted = '';
  assert.equal(await outlives(store => ensureBundledFont('Some System Face', () => { painted = store.name; })), false);
  assert.equal(painted, 'retired store');
});

test('the coming-soon board leaves with its store, and the next one still hears about orders', async () => {
  const board = (store: { name: string }) => new ComingSoonLetterboard(
    { id: 'board', kind: 'coming-soon-letterboard', position: { x: 0, z: 0 }, yaw: 0 },
    { scene: new THREE.Scene(), store, libraries: [], log() {}, addCollider() {}, requestRender() {}, requestShadowRefresh() {} });
  assert.equal(await outlives(store => { const b = board(store); b.build(); b.dispose(); }), false);
  const next = board({ name: 'next store' });
  next.build();
  let refreshed = 0;
  next.refreshFromFeed = () => refreshed++;
  const { markTitleDismissed } = await loadStoreModule('jellyseerr');
  markTitleDismissed(42);
  next.dispose();
  assert.equal(refreshed, 1);
});

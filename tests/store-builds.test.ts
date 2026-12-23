// Two store builds asked for at the same moment end as one store: the newest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { StoreBuilds } from '../src/store-builds.ts';

/** The app in small: a build reads the catalog, constructs, and shows later. */
function app() {
  const state = { catalog: 'empty', inPage: [] as string[], shown: null as null | string, building: 0, most: 0, kept: [] as boolean[] };
  const textures = new Map<string, () => void>();
  const builds: StoreBuilds<any> = new StoreBuilds(async (keep) => {
    state.most = Math.max(state.most, ++state.building);
    state.kept.push(keep);
    builds.discard(keep);
    if (state.shown) { state.inPage = state.inPage.filter((s) => s !== state.shown); state.shown = null; }
    const name = state.catalog;
    await new Promise((r) => setImmediate(r));
    state.building--;
    if (name === 'broken') throw new Error('no graphics');
    const store = { destroy: () => { state.inPage = state.inPage.filter((s) => s !== name); } };
    state.inPage.push(name);
    builds.built(store);
    textures.set(name, () => { if (builds.show(store)) state.shown = name; });
  });
  return { state, builds, texturesReady: (name: string) => textures.get(name)!() };
}

test('a server that answers while the empty store goes up gets the only store', async () => {
  const { state, builds, texturesReady } = app();
  const first = builds.request(false);
  state.catalog = 'stocked';
  await Promise.all([first, builds.request(true)]);
  texturesReady('stocked');
  texturesReady('empty'); // the older one is ready last
  assert.deepEqual([state.inPage, state.shown, state.most], [['stocked'], 'stocked', 1]);
});

test('a store that is built but still loading its textures gives way', async () => {
  const { state, builds, texturesReady } = app();
  await builds.request(false);
  state.catalog = 'stocked';
  await builds.request(true);
  texturesReady('empty');
  assert.equal(state.shown, null);
  texturesReady('stocked');
  assert.deepEqual([state.inPage, state.shown], [['stocked'], 'stocked']);
});

test('requests that pile up become one build, which keeps posters only if all allow it', async () => {
  const { state, builds } = app();
  await Promise.all([builds.request(true), builds.request(true), builds.request(false), builds.request(true)]);
  assert.deepEqual(state.kept, [true, false]);
});

test('a build that fails does not block the next', async () => {
  const { state, builds } = app();
  state.catalog = 'broken';
  const failing = builds.request(false);
  const after = builds.request(false).catch(() => {});
  await assert.rejects(failing);
  state.catalog = 'stocked';
  await after;
  await builds.request(false);
  assert.deepEqual(state.inPage, ['stocked']);
});

test('the app builds its store through this, everywhere', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.equal(main.match(/\bbuildStoreScene\b/g)?.length, 2, 'declared once, handed to StoreBuilds once');
  const destroys = main.match(/storeScene\.destroy\(/g)?.length;
  assert.equal(main.match(/storeBuilds\.discard\(/g)?.length, destroys, 'wherever the shown store goes, an unshown one goes too');
  assert.match(main, /if \(!storeBuilds\.show\(scene\)\) return;[^\n]*\n\s*storeScene = scene;/);
});

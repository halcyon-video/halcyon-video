// Renting a game at the counter ends on a white screen, like renting a film.
// When the game opens somewhere else, the store has to come back by itself.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, FakeElement, loadStoreModule, page } from './scene-modules.ts';

let rentGame: any, demo: any;
before(async () => {
  ({ rentGame } = await loadStoreModule('game-rental'));
  demo = await loadStoreModule('demo-playback');
});
after(closeStoreModules);

let scene: any, returned: number, opened: string[];
beforeEach(() => {
  const white = new FakeElement('div');
  white.classList.add('active');
  returned = 0;
  opened = [];
  scene = {
    mode: 'library-select', whiteoutEl: () => white, resumeRendering() {}, pauseRendering() {}, resumeAmbientTvs() {}, pauseAmbientTvs() {},
    returnToEntrance: () => { returned++; white.classList.remove('active'); },
  };
  demo.initDemoPlayback({ ui: {}, scene: () => scene, log() {}, onClosed() {} });
  page.storage.set('romm_url', 'http://romm.test');
  page.storage.set('romm_apikey', 'key');
  (page.window as any).open = (url: string) => { opened.push(url); return {}; };
});
const game = { id: 'game_7', title: 'Star Hopper', game: true, platform: 'SNES' };
const rent = (movie: any = game, couch = false) => rentGame(movie, { scene: () => scene, log() {} }, false, couch);

test('a game that opens in a new tab gives the store back', async () => {
  await rent();
  assert.equal(opened.length, 1);
  assert.equal(returned, 1);
});

test('a game the browser refused to open gives it back too', async () => {
  (page.window as any).open = () => null;
  await rent();
  assert.equal(returned, 1);
});

test('a rental card keeps the screen until it is closed', async () => {
  page.storage.delete('romm_url');
  await rent();
  assert.equal(demo.isDemoPlaybackOpen(), true);
  assert.equal(returned, 0);
  demo.closeDemoPlaybackOverlay();
  assert.equal(returned, 1);
});

test('nobody is moved who launched from the shelf, from the couch, or whose store is gone', async () => {
  await rent(game, true);
  const old = scene;
  let asked = 0;
  await rentGame(game, { scene: () => (asked++ ? null : old), log() {} });
  scene.whiteoutEl().classList.remove('active');
  await rent();
  assert.equal(opened.length, 3);
  assert.equal(returned, 0);
});

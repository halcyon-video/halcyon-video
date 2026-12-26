// The ceiling sets are paused for the screensaver, for a film and for the
// whole of a rental lockout. Their stream arrives when the server is ready,
// which can be long after the pause, and must not start behind it.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, FakeElement, loadStoreModule, page } from './scene-modules.ts';

class FakeVideo extends FakeElement {
  paused = true; ended = false; muted = false; loop = false; readyState = 0; currentTime = 0; volume = 1; src = '';
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  load() {}
}
const { AmbientTvs } = await loadStoreModule('ambient-tvs');
const { StoreScene } = await loadStoreModule('three-scene');
const THREE = await import('three');
after(closeStoreModules);

let video: FakeVideo;
const createElement = page.document.createElement;
page.document.createElement = tag => tag === 'video' ? (video = new FakeVideo('video')) : createElement(tag);

let tvs: any;
const open = () => {
  tvs?.dispose();
  const film = { id: '1', title: 'Film', genres: ['Family'], libraryName: 'Movies', duration: '90 min' };
  tvs = new AmbientTvs({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), storeWidth: 46, backWallZ: -40,
    ceilingY: 13.5, libraries: [{ id: 'm', name: 'Movies', movies: [film] }], jellyfinUrl: '', jellyfinToken: '',
    log() {}, addCollider() {}, requestRender() {}, requestShadowRefresh() {} });
  tvs.build();
  tvs.releaseDeferredMedia();
};
beforeEach(open);
after(() => tvs.dispose());
const sourceArrives = () => video.dispatchEvent({ type: 'loadedmetadata' });
const key = () => page.window.dispatchEvent({ type: 'keydown' });

test('a source that arrives during a pause waits for the resume', () => {
  tvs.pause();
  sourceArrives();
  assert.equal(video.paused, true);
  tvs.resume();
  assert.equal(video.paused, false);
});

test('the first keypress unmutes the sets without waking paused ones', () => {
  sourceArrives();
  tvs.pause();
  key();
  assert.equal(video.muted, false);
  assert.equal(video.paused, true);
});

test('a store nobody paused starts its sets as soon as the source is ready', () => {
  sourceArrives();
  assert.equal(video.paused, false);
});

test('waking the store during a lockout leaves the sets off until the door opens', () => {
  let resumed = 0;
  const scene: any = { backRoom: {}, ambientTvs: { resume: () => resumed++ } };
  StoreScene.prototype.resumeAmbientTvs.call(scene); // screensaver or focus wake
  assert.equal(resumed, 0);
  scene.backRoom = null; // exitBackRoomToStore clears the room first
  StoreScene.prototype.resumeAmbientTvs.call(scene);
  assert.equal(resumed, 1);
});

test('the visit after a graphics crash opens with the bundled film off', () => {
  const before = video;
  page.storage.set('bb_boot_context_loss_attempts', '1');
  open();
  page.storage.delete('bb_boot_context_loss_attempts');
  assert.equal(video, before, 'no film was made to crash it again');
});

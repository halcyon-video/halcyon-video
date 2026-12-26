// Graphics lost while something plays over the store: the reload that cures it
// waits, and has to come whatever was playing and however it ended.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, FakeElement, loadStoreModule } from './scene-modules.ts';

const { installContextLossRecovery } = await loadStoreModule('context-loss');
after(closeStoreModules);

test('a store lost behind a film comes back when the film ends, not between two episodes', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  let reloads = 0, playing = true;
  (globalThis as any).location.reload = () => { reloads++; };
  const canvas = Object.assign(new FakeElement('canvas'), { isConnected: true });
  installContextLossRecovery(canvas, { hasStore: () => true, isPlaying: () => playing, showLoadingScreen() {}, log() {} });
  canvas.dispatchEvent({ type: 'webglcontextlost', preventDefault() {} } as any);
  t.mock.timers.tick(60_000);
  assert.equal(reloads, 0, 'the film is not interrupted');
  playing = false; // mpv closed; the next episode is on its way
  t.mock.timers.tick(2_000);
  playing = true;
  t.mock.timers.tick(60_000);
  assert.equal(reloads, 0);
  playing = false;
  t.mock.timers.tick(4_000);
  assert.equal(reloads, 1);
  t.mock.timers.tick(60_000);
  assert.equal(reloads, 1);
});

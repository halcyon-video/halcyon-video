// A film can end at another time of day than it began. The room is relit in
// idle slices, and what the cases and mirrors reflect has to follow it.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';
import { MirrorCubemapLifecycle } from '../src/mirror-cubemap-lifecycle.ts';

const { OutdoorLightingRig } = await loadStoreModule('outdoor-lighting');
after(closeStoreModules);

test('relighting the room for night asks for fresh reflections, once the bake has landed', async () => {
  const asked: string[] = [];
  let finishBake = () => {};
  const rig = new OutdoorLightingRig({ isInteractionActive: () => false, onTimeOfDayBaked: (mode: string) => asked.push(mode) });
  rig.envBakeReady = true;
  rig.outsideMode = 'night';
  rig.rebakeEnvironmentInSlices = () => new Promise<void>(resolve => { finishBake = resolve; });
  rig.queueSkyBake();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(asked, [], 'not before the new light exists');
  finishBake();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(asked, ['night']);

  rig.queueSkyBake();
  const superseded = finishBake;
  rig.queueSkyBake(); // the mode changed again before that bake was done
  superseded();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(asked, ['night'], 'an abandoned bake asks for nothing');
});

test('only a different light is captured again, and the finished room bake is reused', () => {
  const life = new MirrorCubemapLifecycle();
  life.finishStockBuild();
  life.settled('day');
  life.relit('day');
  assert.equal(life.pending, false, 'coming back in the same daylight costs nothing');
  const before = life.version;
  life.relit('night');
  assert.equal(life.pending, true);
  assert.notEqual(life.version, before, 'a capture still running under daylight is abandoned');
  assert.equal(life.environmentCurrent, true);
  life.stockChanged();
  assert.equal(life.environmentCurrent, false, 'moved stock needs its own room bake');
  life.relit('sunset');
  assert.equal(life.environmentCurrent, false);
  life.settled('sunset');
  assert.deepEqual([life.pending, life.ready], [false, true]);
});

// The stall watchdog: nudge, then reload, then the next source, then give up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlayer, seconds } from './fixtures/fake-video-player.ts';

test('a stream that freezes for good is reloaded and then given up on', async (t) => {
  const { video, seen, open, run } = await makePlayer(t);
  await open({ directPlayable: false });
  video.arrive();
  await run(60);
  assert.equal(video.loads.length, 1);
  await run(17, true);
  assert.equal(video.loads.length, 2, 'reloaded once kicking it did not help');
  assert.equal(seen.fatal, 0);
  await run(20, true);
  assert.equal(seen.fatal, 1, 'the viewer is let out instead of watching a spinner');
});

test('a frozen direct stream falls back to the transcode', async (t) => {
  const { video, seen, open, run } = await makePlayer(t);
  await open();
  video.arrive();
  await run(5);
  await run(40, true);
  assert.match(video.src, /m3u8/);
  assert.equal(seen.fatal, 0);
});

test('a server that is slow to start its transcode is waited for', async (t) => {
  const { video, seen, open, run } = await makePlayer(t);
  await open({ directPlayable: false });
  await run(45, true);
  assert.equal(seen.fatal, 0);
  video.arrive();
  await run(30);
  assert.equal(seen.fatal, 0);
});

test('real progress after a hiccup gives the whole budget back; a pause is no stall', async (t) => {
  const { player, video, seen, open, run } = await makePlayer(t);
  await open({ directPlayable: false, startPositionTicks: seconds(0) });
  video.arrive();
  for (let i = 0; i < 6; i++) { await run(20); await run(9, true); }
  assert.equal(video.loads.length, 1, 'six short hiccups, no reload');
  player.togglePlayPause();
  await run(120, true);
  assert.equal(seen.fatal, 0);
  assert.equal(video.loads.length, 1);
});

// Where the film should be, while the <video> itself cannot say yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlayer, seconds } from './fixtures/fake-video-player.ts';

const HALFWAY = { startPositionTicks: seconds(3600) };

test('a film resumed behind the checkout animation is revealed where it was left', async (t) => {
  const { player, video, open, run } = await makePlayer(t);
  await open(HALFWAY, true);
  video.arrive();
  await run(4); // plays hidden while the tape is being bagged
  player.reveal();
  assert.equal(video.currentTime, 3600);
});

test('a new film still starts at its beginning after the animation', async (t) => {
  const { player, video, open, run } = await makePlayer(t);
  await open({}, true);
  video.arrive();
  await run(4);
  player.reveal();
  assert.equal(video.currentTime, 0);
});

test('backing out before the stream arrives keeps the resume point', async (t) => {
  const { player, seen, open, run } = await makePlayer(t);
  await open(HALFWAY);
  await run(6, true);
  assert.deepEqual([...new Set(seen.progress)], [3600], 'nothing earlier is reported while loading');
  player.close();
  assert.deepEqual(seen.closed, { at: 3600, ended: false });
});

test('a stream that fails mid-film hands its place to the next one', async (t) => {
  const { video, seen, open, run } = await makePlayer(t);
  await open();
  video.arrive();
  await run(1500);
  video.fail();
  await run(6, true);
  assert.equal(seen.progress.at(-1), 1500, 'and never reports the start meanwhile');
  video.arrive();
  assert.equal(video.currentTime, 1500);
});

test('rewinding to the start and changing the quality stays at the start', async (t) => {
  const { player, video, open, run, el } = await makePlayer(t);
  await open({ ...HALFWAY, buildStream: () => 'http://media.test/other.m3u8' });
  video.arrive();
  await run(2);
  video.currentTime = 0;
  el('vp-tracks').click();
  player.navigateMenu(1);
  player.activateFocused();
  await run(1, true);
  assert.match(video.src, /other/);
  video.arrive();
  assert.equal(video.currentTime, 0);
});

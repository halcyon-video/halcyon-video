// Text subtitles are a <track> on the <video>; picking one must show it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlayer } from './fixtures/fake-video-player.ts';

const SUBS = {
  subtitleTracks: [{ index: 3, label: 'English' }, { index: 4, label: 'French' }],
  buildStream: () => 'http://media.test/other.m3u8',
  buildSubtitleTrack: (i: number) => `http://media.test/subs/${i}.vtt`,
};
const mode = (video: any) => video.textTracks[0]?.mode;

/** Open the picker and activate the row with this label. */
async function pick(p: Awaited<ReturnType<typeof makePlayer>>, label: string) {
  const menu = p.el('vp-tracks-menu');
  menu.children = [];
  p.el('vp-tracks').click();
  menu.children.find((row) => row.textContent === label)!.click();
  menu.setAttribute('hidden');
  await p.run(1);
}

test('subtitles picked in the player are shown, and stay on through a reload', async (t) => {
  const p = await makePlayer(t);
  await p.open(SUBS);
  p.video.arrive();
  await p.run(2);
  await pick(p, 'French');
  assert.match(p.video.children[0].src, /4\.vtt/);
  assert.equal(mode(p.video), 'showing');
  assert.ok(p.el('vp-subtitles').classes.has('is-active'));
  p.video.arrive();
  assert.equal(mode(p.video), 'showing');
});

test('subtitles switched off stay off when the stream is replaced', async (t) => {
  const p = await makePlayer(t);
  await p.open({ ...SUBS, subtitlesDefaultOn: true, defaultSubtitleIndex: 3, subtitleTrackUrl: 'http://media.test/subs/3.vtt' });
  p.video.arrive();
  await p.run(1);
  assert.equal(mode(p.video), 'showing');
  p.el('vp-subtitles').click();
  assert.equal(mode(p.video), 'hidden');
  await pick(p, '720p · 4 Mbps');
  p.video.arrive();
  await p.run(1);
  assert.equal(mode(p.video), 'hidden');
});

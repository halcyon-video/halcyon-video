// Text subtitles are a <track> on the <video>; picking one must show it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { makePlayer } from './fixtures/fake-video-player.ts';

const SUBS = {
  subtitleTracks: [{ index: 3, label: 'English' }, { index: 4, label: 'French' }],
  buildStream: () => 'http://media.test/other.m3u8',
  buildSubtitleTrack: (i: number) => `http://media.test/subs/${i}.vtt`,
};
/** The media server's subtitle route; answers with the address it was asked for. */
function serveSubtitles(t: import('node:test').TestContext) {
  t.mock.method(globalThis, 'fetch', async (url: string) => new Response(`WEBVTT\n\n${url}`));
}
const cues = async (video: any) => {
  const src: string = video.children[0].src;
  assert.match(src, /^blob:/, 'a <track> may not load from another origin, and the server always is one');
  return resolveObjectURL(src)!.text();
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
  serveSubtitles(t);
  const p = await makePlayer(t);
  await p.open(SUBS);
  p.video.arrive();
  await p.run(2);
  await pick(p, 'French');
  assert.match(await cues(p.video), /subs\/4\.vtt/);
  assert.equal(mode(p.video), 'showing');
  assert.ok(p.el('vp-subtitles').classes.has('is-active'));
  p.video.arrive();
  assert.equal(mode(p.video), 'showing');
});

test('the button that switches them off is there once they are picked', async (t) => {
  serveSubtitles(t);
  const p = await makePlayer(t);
  await p.open(SUBS);
  p.video.arrive();
  await pick(p, 'French');
  assert.equal(p.el('vp-subtitles').attrs.has('hidden'), false);
  assert.equal(p.seen.log.some((m) => /Subtitle track failed/.test(m)), false);
});

test('subtitles switched off stay off when the stream is replaced', async (t) => {
  serveSubtitles(t);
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

test('a subtitle that arrives after another was picked is not hung under it', async (t) => {
  const answers = new Map<string, (r: Response) => void>();
  t.mock.method(globalThis, 'fetch', (url: string) => new Promise<Response>((r) => answers.set(url.slice(-5, -4), r)));
  const p = await makePlayer(t);
  await p.open(SUBS);
  p.video.arrive();
  await pick(p, 'English');
  await pick(p, 'French');
  answers.get('4')!(new Response('WEBVTT French'));
  await p.run(1);
  answers.get('3')!(new Response('WEBVTT English'));
  await p.run(1);
  assert.equal(p.video.children.length, 1);
  assert.equal(await cues(p.video), 'WEBVTT French');
  p.player.close();
  assert.equal(p.video.children.length, 0, 'nothing is left on a closed player');
});

test('subtitles the server cannot deliver leave the film playing', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  const p = await makePlayer(t);
  await p.open(SUBS);
  p.video.arrive();
  await pick(p, 'French');
  assert.ok(p.el('vp-subtitles').attrs.has('hidden'));
  assert.ok(p.seen.log.some((m) => /Subtitle track failed/.test(m)));
  assert.equal(p.video.paused, false);
  assert.equal(p.seen.fatal, 0);
});

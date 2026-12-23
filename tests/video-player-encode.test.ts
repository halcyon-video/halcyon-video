// Leaving a film early must not leave the server transcoding it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlayer } from './fixtures/fake-video-player.ts';

const server = { url: 'http://media.test', token: 'tok', kind: 'jellyfin' };
const hlsSrc = 'http://media.test/Videos/1/master.m3u8?PlaySessionId=encode-1';

function stopped(t: any): string[] {
  const g = globalThis as any;
  const before = [g.fetch, g.localStorage];
  const ids: string[] = [];
  g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  g.fetch = async (url: string, init: any) => {
    const u = new URL(url);
    if (init?.method === 'DELETE' && u.pathname.endsWith('/ActiveEncodings')) ids.push(u.searchParams.get('playSessionId')!);
    return new Response('', { status: 200 });
  };
  t.after(() => { [g.fetch, g.localStorage] = before; });
  return ids;
}

test('backing out while the transcode is still starting stops it', async (t) => {
  const ids = stopped(t);
  const { player, open, run } = await makePlayer(t);
  await open({ directPlayable: false, hlsSrc, server });
  await run(3, true);
  player.close();
  await run(1, true);
  assert.deepEqual(ids, ['encode-1']);
});

test('a running transcode is stopped once; a film played directly has none to stop', async (t) => {
  const ids = stopped(t);
  const { player, video, open, run } = await makePlayer(t);
  await open({ directPlayable: false, hlsSrc, server });
  video.arrive();
  await run(3);
  player.close();
  await run(1, true);
  assert.deepEqual(ids, ['encode-1']);
  await open({ directPlayable: true, hlsSrc, server });
  await run(1, true);
  player.close();
  await run(1, true);
  assert.deepEqual(ids, ['encode-1']);
});

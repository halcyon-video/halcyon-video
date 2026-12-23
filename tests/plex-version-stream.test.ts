// The version picked at the counter is the version the Plex server must stream.
import { test } from 'node:test';
import assert from 'node:assert/strict';

(globalThis as any).localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const asked: URL[] = [];
(globalThis as any).fetch = async (input: string) => {
  const url = new URL(input);
  asked.push(url);
  const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });
  if (url.pathname === '/library/sections') return json({ MediaContainer: { Directory: [{ key: '1', type: 'movie', title: 'Films' }] } });
  if (url.pathname === '/library/sections/1/all') {
    return json({ MediaContainer: { Metadata: [{ ratingKey: '7', type: 'movie', title: 'Heat', year: 1995, Media: [
      { id: 501, width: 1920, videoResolution: '1080', videoCodec: 'h264', Part: [{ key: '/a', file: '/films/heat-1080.mkv' }] },
      { id: 502, width: 3840, videoResolution: '4k', videoCodec: 'hevc', Part: [{ key: '/b', file: '/films/heat-4k.mkv' }] },
    ] }] } });
  }
  return json({ MediaContainer: {} });
};

const { fetchPlexLibrariesAndMovies } = await import('../src/plex.ts');
const { transcodeStreamUrl, transcodeStreamUrlSync } = await import('../src/playback-routing.ts');
const SERVER = 'http://plex.test:32400';

test('each picked version asks Plex for its own file, in the decision and in the stream', async () => {
  const [films] = await fetchPlexLibrariesAndMovies(SERVER, 'tok');
  const versions = films.movies[0].versions!;
  // Shown best first, which is not the order the server numbers them in.
  assert.deepEqual(versions.map((v) => v.localPath), ['/films/heat-4k.mkv', '/films/heat-1080.mkv']);
  for (const [i, mediaIndex] of [[0, '1'], [1, '0']] as const) {
    const opts = { mediaSourceId: versions[i].mediaSourceId };
    asked.length = 0;
    const url = await transcodeStreamUrl(SERVER, 'tok', '7', opts, 'plex');
    assert.equal(new URL(url).searchParams.get('mediaIndex'), mediaIndex);
    assert.equal(asked.find((u) => u.pathname.endsWith('/decision'))?.searchParams.get('mediaIndex'), mediaIndex);
    assert.equal(new URL(transcodeStreamUrlSync(SERVER, 'tok', '7', opts, 'plex')).searchParams.get('mediaIndex'), mediaIndex);
  }
});

test('a title played without a picked version still streams the first file', async () => {
  assert.equal(new URL(await transcodeStreamUrl(SERVER, 'tok', '7', {}, 'plex')).searchParams.get('mediaIndex'), '0');
});

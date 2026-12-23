// A long-running series is listed to its last episode, not to its 500th.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createMediaBrowserClient } from '../src/media-browser-client.ts';

const TOTAL = 1112;
const episode = (i: number) => ({ Id: `e${i}`, Name: `Part ${i}`, SeriesName: 'Long Show', ParentIndexNumber: 1 + Math.floor(i / 100), IndexNumber: (i % 100) + 1 });

function server(t: TestContext, broken?: (start: number) => Response | undefined) {
  const asked: URL[] = [];
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const u = new URL(input);
    asked.push(u);
    const start = Number(u.searchParams.get('StartIndex') ?? 0);
    const items = Array.from({ length: TOTAL }, (_, i) => episode(i)).slice(start, start + Number(u.searchParams.get('Limit')));
    return broken?.(start) ?? new Response(JSON.stringify({ Items: items, TotalRecordCount: TOTAL }), { status: 200 });
  });
  return asked;
}

for (const kind of ['jellyfin', 'emby'] as const) {
  test(`${kind}: every episode is listed, in broadcast order`, async (t) => {
    const asked = server(t);
    const episodes = await createMediaBrowserClient(kind).fetchSeriesEpisodes('http://media.test', 'tok', 'u', 'show');
    assert.equal(episodes.length, TOTAL);
    assert.deepEqual([episodes[0].id, episodes[500].id, episodes[TOTAL - 1].id], ['e0', 'e500', `e${TOTAL - 1}`]);
    for (const u of asked) assert.match(u.searchParams.get('SortBy')!, /^ParentIndexNumber,IndexNumber/);
  });
}

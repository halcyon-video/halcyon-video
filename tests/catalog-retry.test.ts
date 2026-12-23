// One dropped request in a library sync must not cost a whole library.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createMediaBrowserClient } from '../src/media-browser-client.ts';

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const film = (i: number) => ({ Id: `f${i}`, Name: `Film ${i}`, Type: 'Movie', ProductionYear: 1990 });

/** Two libraries: Shows always answers, Films has 501 titles over two pages. */
function server(t: TestContext, filmsPage: (start: number, attempt: number) => Response) {
  const attempts = new Map<number, number>();
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const u = new URL(input);
    if (u.pathname.endsWith('/Views')) {
      return json({ Items: ['films', 'shows'].map((Id) => ({ Id, Name: Id, Type: 'CollectionFolder' })) });
    }
    if (u.searchParams.get('ParentId') === 'shows') return json({ Items: [film(900)], TotalRecordCount: 1 });
    if (u.searchParams.get('ParentId') !== 'films') return json({ Items: [], TotalRecordCount: 0 });
    const start = Number(u.searchParams.get('StartIndex'));
    const attempt = (attempts.get(start) ?? 0) + 1;
    attempts.set(start, attempt);
    return filmsPage(start, attempt);
  });
  return attempts;
}
const page = (start: number) =>
  json({ Items: Array.from({ length: start ? 1 : 500 }, (_, i) => film(start + i)), TotalRecordCount: 501 });
const sync = () => createMediaBrowserClient('jellyfin').fetchJellyfinLibrariesAndMovies('http://media.test', 'tok', 'u');

test('a page lost to a dropped connection or a busy server is asked for again', async (t) => {
  server(t, (start, attempt) => {
    if (start === 500 && attempt === 1) throw new TypeError('Failed to fetch');
    if (start === 0 && attempt === 1) return json({}, 503);
    return page(start);
  });
  const libs = await sync();
  assert.deepEqual(libs.map((l) => [l.name, l.movies.length]), [['films', 501], ['shows', 1]]);
});

test('a refusal is final: it is not repeated against the server', async (t) => {
  const attempts = server(t, () => json({}, 403));
  await sync();
  assert.equal(attempts.get(0), 1);
});

test('the pages of a large library are asked for three at a time and shelved in order (issue #373)', async (t) => {
 for (const short of [-1, 1500]) {
  let open = 0, most = 0;
  const starts: number[] = [];
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const u = new URL(input);
    if (u.pathname.endsWith('/Views')) return json({ Items: [{ Id: 'films', Name: 'films', Type: 'CollectionFolder' }] });
    if (u.searchParams.get('ParentId') !== 'films') return json({ Items: [], TotalRecordCount: 0 });
    const start = Number(u.searchParams.get('StartIndex'));
    starts.push(start);
    most = Math.max(most, ++open);
    await new Promise(resolve => setTimeout(resolve, start % 1000 ? 2 : 12)); // out of order
    open--;
    // One page comes back short, as a server that hides an item sends it.
    const count = start === short ? 499 : Math.min(500, 5200 - start);
    return json({ Items: Array.from({ length: count }, (_, i) => film(start + i)), TotalRecordCount: 5200 });
  });
  const [films] = await sync();
  assert.deepEqual(films.movies.map(m => m.id), Array.from({ length: 5200 }, (_, i) => `f${i}`));
  if (short < 0) { assert.equal(most, 3); assert.equal(starts.length, 11); }
  else assert.ok(starts.length <= 13, `${starts.length} requests for 11 pages`);
  t.mock.restoreAll();
 }
});

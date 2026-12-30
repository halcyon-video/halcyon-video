import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule, page } from './scene-modules.ts';

const { rentalWatchlist } = await loadStoreModule('rental-watchlist');
const { addMediaSource, clearMediaSources } = await loadStoreModule('media-sources');
after(closeStoreModules);
const film = { id: '123', sourceId: 'movies' };
const server = 'http://movies.example.test:32400';
beforeEach(() => {
  page.storage.clear();
  addMediaSource({ id: 'first', kind: 'jellyfin', url: 'https://other.example.test', token: 'other', userId: 'me' });
  addMediaSource({ id: 'movies', kind: 'plex', url: server, token: 'fixture', userId: '' });
});

test('only the film’s own connected account can save it, even if IDs collide', async () => {
  for (const flags of [{sourceId:'removed'}, {sourceId:'first'}, {game:true}, {isSeries:true},
    {discovery:true}, {streaming:true}, {collectionGap:true}, {comingSoon:true}])
    assert.equal(rentalWatchlist({ ...film, ...flags }), null);
  const save = rentalWatchlist(film);
  assert.ok(save);
  clearMediaSources();
  await assert.rejects(save(), /server has changed/);
});

for (const mode of ['new', 'append', 'smart', 'ambiguous', 'partial', 'refused', 'unconfirmed']) {
  test('Plex video playlist: ' + mode, async t => {
    const list = { ratingKey: '7', title: 'Halcyon Watchlist', playlistType: 'video', smart: mode === 'smart' };
    let exists = mode !== 'new';
    const items = [{ ratingKey: '11' }], writes: string[] = [];
    const reply = (body: object) => Response.json({ MediaContainer: body });
    t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
      const u = new URL(input), method = options.method;
      assert.equal(u.origin, server);
      assert.equal(new Headers(options.headers).get('X-Plex-Token'), 'fixture');
      assert.ok(!input.includes('fixture'));
      if (method === 'GET') {
        if (u.pathname === '/identity') return reply({ machineIdentifier: 'movie-server' });
        if (u.pathname === '/playlists') {
          const rows = !exists ? [] : mode === 'ambiguous' ? [list, list] : [list];
          return reply({ size: rows.length, totalSize: mode === 'partial' ? 9 : rows.length, Metadata: rows });
        }
        assert.equal(u.pathname, '/playlists/7/items');
        return reply({ size: items.length, Metadata: items });
      }
      writes.push(String(method));
      assert.equal(u.searchParams.get('uri'), 'server://movie-server/com.plexapp.plugins.library/library/metadata/123');
      if (exists) {
        assert.equal(method, 'PUT');
        assert.equal(u.pathname, '/playlists/7/items');
      } else {
        assert.equal(method, 'POST');
        assert.equal(u.pathname, '/playlists');
        assert.equal(u.searchParams.get('title'), list.title);
        assert.equal(u.searchParams.get('smart'), '0');
        assert.equal(u.searchParams.get('type'), 'video');
      }
      if (mode === 'refused') return new Response(null, { status: 403 });
      exists = true;
      if (mode !== 'unconfirmed') items.push({ ratingKey: '123' });
      return reply({ size: 1, Metadata: [list] });
    });
    const save = rentalWatchlist(film);
    if (mode === 'new' || mode === 'append') {
      await save(); await save();
      assert.deepEqual(writes, [mode === 'new' ? 'POST' : 'PUT']);
      assert.deepEqual(items.map(i => i.ratingKey), ['11', '123']);
    } else {
      await assert.rejects(save(), /playlist|complete list|refused/);
      assert.deepEqual(writes, ['refused', 'unconfirmed'].includes(mode) ? ['PUT'] : []);
    }
  });
}

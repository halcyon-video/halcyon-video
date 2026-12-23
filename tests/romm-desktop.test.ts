// A whole game library, asked for by the desktop app: it hands its requests to
// the native side, which has to know how long each of them may take.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule, page } from './scene-modules.ts';

const { fetchGames } = await loadStoreModule('romm');
after(closeStoreModules);

test('the desktop app waits as long for a whole platform as the browser does', async () => {
  page.storage.set('romm_url', 'http://romm.test');
  page.storage.set('romm_apikey', 'a:b');
  page.storage.set('bb_games_enabled', '1');
  page.storage.set('bb_games_only', '1');
  const waits = new Map<string, number>();
  (page.window as any).__TAURI_INTERNALS__ = {
    invoke: async (command: string, { url, timeoutSecs }: { url: string; timeoutSecs: number }) => {
      assert.equal(command, 'romm_request');
      const { pathname } = new URL(url);
      waits.set(pathname, timeoutSecs);
      return JSON.stringify(pathname === '/api/platforms'
        ? [{ id: 1, name: 'Console', slug: 'console', rom_count: 1 }]
        : { items: [{ id: 7, name: 'Game', platform_id: 1, fs_name: 'game.rom' }] });
    },
  };
  const games = await fetchGames();
  assert.equal(games.length, 1);
  assert.deepEqual([...waits], [['/api/platforms', 20], ['/api/roms', 180]]);
});

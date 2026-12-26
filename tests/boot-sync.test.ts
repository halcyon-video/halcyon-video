// The saved session's catalog sync, run whole against a fake media server.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, FakeElement, loadStoreModule, page } from './scene-modules.ts';

const boot = await loadStoreModule('boot-flow');
after(closeStoreModules);
console.log = console.info = console.error = console.warn = () => {};
const settle = async (ms = 60) => { await new Promise((r) => setTimeout(r, ms)); };

let launches = 0, viewsAsked = 0;
const said: string[] = [];
let stocked: string[] = [];
let answerViews = async () => {};
let films = () => new Response('{}', { status: 500 });
boot.initBootFlow({
  log: (m: string) => { said.push(m); }, ui: {}, scene: () => null, keyClick() {},
  setLibraries: (libs: any[]) => { stocked = libs.map((l) => l.name); }, setGames() {},
  loadComingSoon: async () => {}, loadDiscovery: async () => {}, loadGames: async () => {}, loadStreaming: async () => {},
  mergeCollectionGaps: async () => 0, logJellyseerrStatus: async () => {}, gameCount: () => 0,
  launchStore: () => { launches++; }, teardownScene() {},
});
(globalThis as any).fetch = async (input: string) => {
  const u = new URL(input);
  const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });
  if (u.pathname.endsWith('/Views')) {
    viewsAsked++;
    await answerViews();
    return json({ Items: ['Films', 'Shows'].map((n) => ({ Id: n, Name: n, Type: 'CollectionFolder' })) });
  }
  const parent = u.searchParams.get('ParentId');
  if (parent === 'Films') return films();
  if (parent === 'Shows') return json({ Items: [{ Id: '1', Name: 'Show', Type: 'Series' }], TotalRecordCount: 1 });
  return json({ Items: [], TotalRecordCount: 0 });
};
for (const [k, v] of Object.entries({ jellyfin_url: 'http://media.test', jellyfin_token: 'tok', jellyfin_userid: 'u', provider_kind: 'jellyfin', bb_render_mode: 'flat' })) page.storage.set(k, v);

test('a library the server would not give out is named on screen when the store opens', async () => {
  films = () => new Response('{}', { status: 403 });
  await boot.checkCredentialsAndLoad();
  await settle();
  assert.deepEqual(stocked, ['Shows']);
  assert.equal(launches, 1);
  assert.ok(said.some((m) => /Films/.test(m) && /403/.test(m)), `the log names it: ${said.join('\n')}`);
  const shown = () => (page.document.body.children as FakeElement[]).map((e) => e.querySelector('.clerk-toast-body').textContent).join(' ');
  assert.doesNotMatch(shown(), /Films/, 'not behind the loading screen, where it would be missed');
  boot.hideBootOverlay();
  assert.match(shown(), /Films/);
});

test('RETRY NOW while an attempt is still running does not start a second one', async () => {
  page.storage.set('bb_render_mode', '3d');
  viewsAsked = launches = 0;
  let answer = () => {};
  answerViews = () => new Promise((r) => { answer = r; });
  await boot.checkCredentialsAndLoad();
  page.document.dispatchEvent({ type: 'keydown', key: 'Escape' } as any); // "paused by you"
  boot.maybeOpenSetupTerminal();
  assert.equal(launches, 1, 'the empty store');
  const setup = await loadStoreModule('store-setup-flow');
  void setup.setupTerminalInput('ok'); // RETRY NOW is the first row
  await settle();
  assert.equal(viewsAsked, 1);
  answer();
  await settle();
  assert.equal(launches, 2, 'and the stocked one, opened once');
});

test('a server that comes back before the empty store is shown does not leave its notice in the stocked one', async (t) => {
  page.storage.set('bb_render_mode', '3d');
  const setup = await loadStoreModule('store-setup-flow');
  setup.closeSetupTerminal();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const flush = async () => { for (let i = 0; i < 60; i++) await new Promise((r) => setImmediate(r)); };
  launches = 0;
  answerViews = async () => { throw new Error('connection refused'); };
  await boot.checkCredentialsAndLoad();
  for (let s = 0; s < 8; s++) { t.mock.timers.tick(1000); await flush(); }
  assert.equal(launches, 1, 'the empty store, still being built');
  assert.equal(boot.isSetupPending(), true);
  answerViews = async () => {};
  for (let s = 0; s < 20 && launches < 2; s++) { t.mock.timers.tick(1000); await flush(); }
  assert.equal(launches, 2, 'the stocked one, which takes its place');
  assert.equal(boot.isSetupPending(), false);
});

test('a slow answer the server is allowed to take does not count as a dead server', async (t) => {
  page.storage.set('bb_render_mode', '3d');
  answerViews = async () => {};
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const flush = async () => { for (let i = 0; i < 60; i++) await new Promise((r) => setImmediate(r)); };
  launches = 0;
  answerViews = () => new Promise((r) => { setTimeout(r, 55_000); }); // the client waits 60 s
  await boot.checkCredentialsAndLoad();
  await flush();
  for (let s = 0; s < 58; s++) { t.mock.timers.tick(1000); await flush(); }
  assert.equal(launches, 1);
  assert.ok(stocked.length > 0, 'the stocked store, not the empty one for a server that is gone');
});

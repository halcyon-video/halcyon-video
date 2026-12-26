// Settings ▸ Connection: an edited address or password has to reach the list
// every request reads, not only the legacy keys the rows write.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  get length() { return store.size; },
  key: (i: number) => [...store.keys()][i] ?? null,
};

const { addMediaSource, connectionForTitle, listMediaSources } = await import('../src/media-sources.ts');
const { settleConnectionEdits } = await import('../src/connection-edits.ts');

const quiet = () => {};
const provider = (auth?: (url: string) => Promise<any>) => ({
  id: 'jellyfin',
  normalizeServerAddress: (u: string) => (/^https?:/.test(u) ? u : `http://${u}`).replace(/\/+$/, ''),
  authenticate: auth ?? (async () => { throw new Error('HTTP error 401: no'); }),
});

beforeEach(() => {
  store.clear();
  addMediaSource({ kind: 'jellyfin', url: 'http://old.test:8096', token: 'old', userId: 'u-old', name: 'Old box' });
  addMediaSource({ kind: 'plex', url: 'http://friend.test:32400', token: 'friend', userId: '' });
  store.set('jellyfin_username', 'alice');
});

test('a new password reaches the token that requests are made with', async () => {
  await settleConnectionEdits({ password: 'pw', authReset: false },
    provider(async () => ({ accessToken: 'fresh', userId: 'u-old', userName: 'alice' })), quiet);
  assert.equal(connectionForTitle({ sourceId: 'primary' })!.token, 'fresh');
  assert.equal(listMediaSources()[0].name, 'Old box');
  assert.equal(store.get('jellyfin_token'), 'fresh');
});

test('a new address with a password moves the store to that server', async () => {
  store.set('jellyfin_url', 'new.test:8096/');
  await settleConnectionEdits({ password: 'pw', authReset: true },
    provider(async () => ({ accessToken: 'fresh', userId: 'u-new', userName: 'alice' })), quiet);
  assert.deepEqual(listMediaSources().map((s) => [s.id, s.url, s.token, s.name]), [
    ['primary', 'http://new.test:8096', 'fresh', 'new.test:8096'],
    ['s2', 'http://friend.test:32400', 'friend', 'friend.test:32400'],
  ]);
});

test('a new address without a password signs out, and signing in replaces the old server', async () => {
  store.set('jellyfin_url', 'http://new.test:8096');
  await settleConnectionEdits({ password: null, authReset: true }, provider(), quiet);
  assert.equal(store.has('jellyfin_token'), false, 'boot shows the login screen');
  assert.equal(store.get('jellyfin_url'), 'http://new.test:8096');
  assert.equal(listMediaSources().some((s) => s.token === 'old'), false, 'the old token never goes to the new host');
  addMediaSource({ kind: 'jellyfin', url: 'http://new.test:8096', token: 'fresh', userId: 'u-new' });
  assert.deepEqual(listMediaSources().map((s) => s.url), ['http://new.test:8096', 'http://friend.test:32400']);
});

test('a refused password signs out; an unrelated edit changes nothing', async () => {
  const before = store.get('media_sources');
  await settleConnectionEdits({ password: null, authReset: false }, provider(), quiet);
  assert.equal(store.get('media_sources'), before);
  assert.equal(store.get('jellyfin_token'), 'old');
  await settleConnectionEdits({ password: 'wrong', authReset: false }, provider(), quiet);
  assert.equal(store.has('jellyfin_token'), false);
});

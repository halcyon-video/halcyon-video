// The store that hosts Remote Play, run against the real server plugin: what it
// hands to a private store, and who it still counts as watching.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { closeStoreModules, loadStoreModule, page } from './scene-modules.ts';

const dir = mkdtempSync(join(tmpdir(), 'halcyon-seed-'));
process.env.REMOTE_PLAY_SEED = join(dir, 'seed.json');
process.env.REMOTE_PLAY_TURN = '0';
const seed = () => JSON.parse(readFileSync(process.env.REMOTE_PLAY_SEED!, 'utf8'));

/** What the plugin answers to one request. */
let handler: (req: any, res: any, next: () => void) => void;
const ask = (url: string, body?: string) => new Promise<Response>((resolve) => {
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), { url, method: body ? 'POST' : 'GET' });
  const res = { statusCode: 200, setHeader() {}, end: (text: string) => resolve(new Response(text, { status: res.statusCode })) };
  handler(req, res, () => {});
});

class Peer {
  static all: Peer[] = [];
  connectionState = 'new';
  onconnectionstatechange: (() => void) | null = null;
  constructor() { Peer.all.push(this); }
  addTrack() { return { getParameters: () => ({}), setParameters: async () => {}, replaceTrack: async () => {} }; }
  createDataChannel() { return {}; }
  async createOffer() { return { sdp: 'offer' }; }
  async setLocalDescription() {}
  async setRemoteDescription() {}
  close() { this.connectionState = 'closed'; }
  become(state: string) { this.connectionState = state; this.onconnectionstatechange?.(); }
}
const track = { stop() {}, contentHint: '' };
const canvas = { captureStream: () => ({ getVideoTracks: () => [track], getAudioTracks: () => [], getTracks: () => [track] }) };
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };

let host: any;
let poll: null | ((msgs: unknown[]) => void) = null;
before(async () => {
  host = await loadStoreModule('remote-play');
  const { remotePlayPlugin } = await import('../tools/remote-play-server.mjs' as string);
  remotePlayPlugin().configureServer({ middlewares: { use: (fn: any) => { handler = fn; } } });
  Object.assign(globalThis, {
    RTCPeerConnection: Peer, MediaStream: class {},
    fetch: (url: string, init: any = {}) => url.startsWith('/__remote/poll')
      ? new Promise((resolve) => { poll = (msgs) => resolve(Response.json({ msgs })); })
      : ask(url, init.body),
  });
  host.setupRemotePlay(() => ({ renderer: { domElement: canvas }, requestRender() {} }));
});
after(async () => { host.setRemotePlayEnabled(false); await closeStoreModules(); rmSync(dir, { recursive: true }); });

const own = { id: 'primary', kind: 'jellyfin', url: 'http://own.test', token: 'mine', userId: 'u', name: 'Own' };
const friend = { id: 's2', kind: 'plex', url: 'http://friend.test', token: 'theirs', userId: '', name: 'Friend' };

test('a private store is stocked from every connected server, also one added later', async () => {
  page.storage.set('jellyfin_url', own.url);
  page.storage.set('jellyfin_token', own.token);
  page.storage.set('media_sources', JSON.stringify([own]));
  host.setRemotePlayEnabled(true);
  await settle();
  assert.deepEqual(JSON.parse(seed().media_sources).map((s: any) => s.url), [own.url]);

  page.storage.set('media_sources', JSON.stringify([own, friend]));
  poll!([]);
  await settle();
  assert.deepEqual(JSON.parse(seed().media_sources).map((s: any) => s.url), [own.url, friend.url]);
});

test('a store with its own cover wrap can still hand over its library', async () => {
  page.storage.set('bb_user_wrap_vhs', 'x'.repeat(2 * 1024 * 1024));
  page.storage.set('jellyfin_token', 'renewed');
  poll!([]);
  await settle();
  assert.equal(seed().jellyfin_token, 'renewed');
  assert.equal(seed().bb_user_wrap_vhs.length, 2 * 1024 * 1024);
  assert.equal((await ask('/__remote/send', JSON.stringify({ to: 'host', type: 'x', payload: 'x'.repeat(300_000) }))).status, 413,
    'the open mailbox keeps its small limit');
});

test('a viewer who vanishes before connecting stops being counted; one who connects stays', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  poll!([{ from: 'gone', type: 'hello' }, { from: 'here', type: 'hello' }]);
  await settle();
  assert.equal(host.remoteViewerCount(), 2);
  Peer.all[1].become('connected');
  t.mock.timers.tick(30_000);
  assert.equal(host.remoteViewerCount(), 2, 'a slow connection gets its time');
  t.mock.timers.tick(60_000);
  assert.equal(host.remoteViewerCount(), 1);
  assert.equal(Peer.all[0].connectionState, 'closed');
  assert.equal(Peer.all[1].connectionState, 'connected');
});

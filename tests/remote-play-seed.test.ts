// What the store server keeps on disk for private Remote Play stores: the
// household's media-server login.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { remotePlayPlugin } from '../tools/remote-play-server.mjs';

const login = { jellyfin_url: 'http://nas:8096', jellyfin_token: 'token' };

function server(t: TestContext) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'halcyon-seed-'));
  const file = join(dir, 'seed.json');
  const before = process.env.REMOTE_PLAY_SEED;
  process.env.REMOTE_PLAY_SEED = file;
  t.after(() => {
    if (before === undefined) delete process.env.REMOTE_PLAY_SEED; else process.env.REMOTE_PLAY_SEED = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const start = () => {
    let handler!: (req: unknown, res: unknown, next: () => void) => void;
    remotePlayPlugin().configurePreviewServer({ httpServer: null, middlewares: { use: (h: typeof handler) => { handler = h; } } });
    return (method: string, url: string, body?: unknown) => new Promise<any>((done) => {
      const req = Object.assign(new PassThrough(), { method, url });
      handler(req, { setHeader() {}, end: (text: string) => done(JSON.parse(text)) }, () => done(null));
      req.end(body ? JSON.stringify(body) : '');
    });
  };
  return { dir, file, start };
}

test('the kept login is readable by its owner only', { skip: process.platform === 'win32' }, async (t) => {
  const { file, start } = server(t);
  await start()('POST', '/__remote/seed', login);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);

  // A file an earlier version left open is closed at the next push.
  fs.chmodSync(file, 0o644);
  await start()('POST', '/__remote/seed', login);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
});

test('a write that fails halfway keeps the login that was there', async (t) => {
  const { dir, file, start } = server(t);
  await start()('POST', '/__remote/seed', login);
  const write = fs.writeFileSync;
  t.mock.method(fs, 'writeFileSync', (path: any, data: any, options: any) => {
    write(path, String(data).slice(0, 10), options);
    throw Object.assign(new Error('no space left'), { code: 'ENOSPC' });
  });
  syncBuiltinESMExports();
  await start()('POST', '/__remote/seed', { ...login, bb_new: '1' });
  t.mock.restoreAll();
  syncBuiltinESMExports();
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).jellyfin_token, 'token');
  assert.equal((await start()('GET', '/__remote/status')).instances.seeded, true);
  assert.deepEqual(fs.readdirSync(dir), ['seed.json'], 'and no half-written copy of it stays behind');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createServer } from 'vite';
import { PRIVATE_FILES } from '../tools/private-files.mjs';

const kept = ['.env.local', '.remote-play-seed.json', '.remote-play-seed.json.new', '.mcp.json', '.npmrc',
  'docker-compose.yml', 'docker-compose.override.yml', 'compose.yaml', 'android-tv/keystore.properties', 'android-tv/halcyon-tv.jks'];

test('the development server keeps the owner\'s private files to itself', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'halcyon-private-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of [...kept, 'public.txt']) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), 'PRIVATE');
  }
  const server = await createServer({ root, configFile: false, logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, fs: { deny: PRIVATE_FILES } } });
  t.after(() => server.close());
  await server.listen();
  const base = `http://127.0.0.1:${(server.httpServer!.address() as any).port}`;
  const read = async (path: string) => (await fetch(base + path)).text();
  assert.match(await read('/public.txt'), /PRIVATE/);
  const handedOut: string[] = [];
  for (const file of kept) for (const path of [`/${file}`, `/@fs${root}/${file}`]) {
    if (/PRIVATE/.test(await read(path))) handedOut.push(path);
  }
  assert.deepEqual(handedOut, []);
});
test('the store\'s own server uses that list', () => {
  assert.match(readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8'), /deny: PRIVATE_FILES/);
});

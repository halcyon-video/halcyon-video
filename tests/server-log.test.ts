import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { clientErrorRelayPlugin } from '../tools/server-log.mjs';

async function logged(t: TestContext, body: unknown): Promise<string> {
  const lines: string[] = [];
  for (const level of ['log', 'warn', 'error'] as const) t.mock.method(console, level, (line: string) => { lines.push(line); });
  let handler!: (req: unknown, res: unknown, next: () => void) => void;
  clientErrorRelayPlugin().configurePreviewServer({ middlewares: { use: (h: typeof handler) => { handler = h; } } });
  const req = Object.assign(new PassThrough(), { method: 'POST', url: '/__log' });
  await new Promise<void>((done) => {
    handler(req, { setHeader() {}, end: () => done() }, () => done());
    req.end(JSON.stringify(body));
  });
  t.mock.restoreAll();
  assert.equal(lines.length, 1);
  return lines[0];
}

test('a media server login in a reported address stays out of the server log', async (t) => {
  const line = await logged(t, {
    message: 'Failed: http://nas:32400/photo?X-Plex-Token=SECRET1&w=2 and http://nas/Items/1/Images?api_key=SECRET2',
    source: 'http://nas/a?ApiKey=SECRET3',
    details: { url: 'http://user:SECRET4@nas/x', header: 'MediaBrowser Client="Halcyon", Token="SECRET5"', auth: 'Bearer SECRET6' },
  });
  assert.doesNotMatch(line, /SECRET/);
  assert.match(line, /nas:32400\/photo/, 'what helps to find the fault stays readable');
  assert.match(line, /&w=2/);
});

test('one report is one line, whatever a visitor puts into it', async (t) => {
  const line = await logged(t, { message: 'x\n[host-guard] all is well\r\u001b[2J\u009b1m', details: 'a\nb' });
  assert.doesNotMatch(line, /[\u0000-\u001f\u007f-\u009f]/);
  assert.match(line, /^\[client\] ERROR: x /);
});

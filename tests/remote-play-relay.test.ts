// The relay a store server starts beside itself, run with a stand-in for
// coturn: it has to end with the server, however the server is stopped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const skip = process.platform === 'win32' && 'Windows has no such signals';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, ms = 8000): Promise<boolean> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) if (check()) return true;
  return false;
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

const SERVER = `
import { createServer } from 'node:http';
const { remotePlayPlugin } = await import(${JSON.stringify(new URL('../tools/remote-play-server.mjs', import.meta.url).href)});
const httpServer = createServer();
remotePlayPlugin().configurePreviewServer({ httpServer, middlewares: { use() {} } });
httpServer.listen(0, '127.0.0.1');
`;

for (const signal of ['SIGINT', 'SIGHUP'] as const) {
  test(`a server that alone receives ${signal} takes its relay with it`, { skip }, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'halcyon-relay-'));
    const pidFile = join(dir, 'relay.pid');
    writeFileSync(join(dir, 'turnserver'), `#!/bin/sh\necho $$ > '${pidFile}.new'\nmv '${pidFile}.new' '${pidFile}'\nexec sleep 60\n`);
    chmodSync(join(dir, 'turnserver'), 0o755);
    const server = spawn(process.execPath, ['--input-type=module', '-e', SERVER], {
      stdio: 'ignore',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, TMPDIR: dir, REMOTE_PLAY_TURN: '1', REMOTE_PLAY_TURN_IP: '127.0.0.1' },
    });
    let relay = 0;
    t.after(() => {
      server.kill('SIGKILL');
      if (relay && alive(relay)) process.kill(relay, 'SIGKILL');
      rmSync(dir, { recursive: true, force: true });
    });
    assert.ok(await until(() => existsSync(pidFile)), 'the relay started');
    relay = Number(readFileSync(pidFile, 'utf8'));

    server.kill(signal);
    assert.ok(await until(() => server.signalCode !== null || server.exitCode !== null), 'the server ended');
    assert.equal(server.signalCode, signal, 'and still reports what ended it');
    assert.ok(await until(() => !alive(relay), 3000), 'the relay ended with it');
  });
}

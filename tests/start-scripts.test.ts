// The start scripts, run whole in a folder with a space in its name against a
// stand-in for vite: what they leave behind, and what they do on a fresh clone.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skip = process.platform !== 'linux' && 'needs a Linux shell with flock';
const realNpm = skip ? '' : execFileSync('sh', ['-c', 'command -v npm'], { encoding: 'utf8' }).trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const answers = (port: number) => new Promise<boolean>((done) => {
  const socket = connect(port, '127.0.0.1');
  socket.on('connect', () => { socket.destroy(); done(true); });
  socket.on('error', () => done(false));
});
async function until(check: () => boolean | Promise<boolean>, ms = 15_000): Promise<boolean> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await check()) return true;
  return false;
}
const freePort = () => new Promise<number>((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address() as { port: number };
    server.close(() => done(port));
  });
});

const VITE = `#!/usr/bin/env node
if (process.env.FAKE_DIES) process.exit(1);
require('node:fs').writeFileSync(process.env.FAKE_PID, String(process.pid));
require('node:http').createServer((_, res) => res.end('store')).listen(Number(process.env.FAKE_PORT), '127.0.0.1');
`;

async function checkout(t: TestContext, script: string, { installed = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'halcyon start '));
  const dir = join(root, 'my store'), bin = join(root, 'bin'), kit = join(root, 'kit');
  for (const d of [dir, bin, join(kit, '.bin'), join(kit, 'vite')]) mkdirSync(d, { recursive: true });
  const program = (path: string, text: string) => { writeFileSync(path, text); chmodSync(path, 0o755); };
  copyFileSync(fileURLToPath(new URL(`../${script}`, import.meta.url)), join(dir, script));
  chmodSync(join(dir, script), 0o755);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { build: 'exit 0', serve: 'vite preview' } }));
  writeFileSync(join(dir, 'package-lock.json'), '{}');
  program(join(kit, 'vite', 'vite.cjs'), VITE);
  symlinkSync('../vite/vite.cjs', join(kit, '.bin', 'vite'));
  // The parts of the machine a test must not touch: git, other people's
  // servers on the store's port, the browser, and downloads.
  const port = await freePort();
  for (const name of ['git', 'fuser', 'pkill']) program(join(bin, name), '#!/bin/sh\nexit 0\n');
  program(join(bin, 'brave-browser'), '#!/bin/sh\nsleep 0.3\n');
  program(join(bin, 'curl'), `#!/bin/sh\nexec node -e "fetch('http://127.0.0.1:${port}').then(()=>0,()=>process.exit(1))"\n`);
  program(join(bin, 'npm'), `#!/bin/sh\nif [ "$1" = install ]; then exec cp -r '${kit}' node_modules; fi\nexec '${realNpm}' "$@"\n`);
  if (installed) execFileSync('cp', ['-r', kit, join(dir, 'node_modules')]);

  const pidFile = join(root, 'pid');
  const run = (env: Record<string, string> = {}) => {
    const child = spawn(join(dir, script), [], {
      detached: true, stdio: 'ignore',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, TMPDIR: root, HOME: root, XDG_DATA_HOME: root,
        NO_BROWSER: '1', HALCYON_PORT: String(port), FAKE_PORT: String(port), FAKE_PID: pidFile, ...env },
    });
    t.after(() => { try { process.kill(-child.pid!, 'SIGKILL'); } catch { /* gone, as it should be */ } });
    return child;
  };
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, dir, port, run };
}

test('stopping start.sh stops the server it started', { skip }, async (t) => {
  const { port, run } = await checkout(t, 'start.sh');
  const child = run();
  assert.ok(await until(() => answers(port)), 'the store came up');
  await sleep(700); // past the script's own wait for the port
  child.kill('SIGTERM');
  assert.ok(await until(async () => !(await answers(port)), 4000), 'the port is free again');
});

test('closing the kiosk browser stops the server and frees the launch lock', { skip }, async (t) => {
  const { root, port, run } = await checkout(t, 'launch.sh');
  const child = run();
  assert.ok(await until(() => child.exitCode !== null), 'the launcher ended with its browser');
  assert.ok(await until(async () => !(await answers(port)), 4000), 'the port is free again');
  const lock = join(root, 'halcyon-kiosk-launch.lock');
  assert.ok(existsSync(lock));
  execFileSync('flock', ['-n', lock, 'true']); // throws while anything still holds it
});

test('the kiosk launcher installs what a fresh clone or a pull is missing', { skip }, async (t) => {
  const { dir, port, run } = await checkout(t, 'launch.sh', { installed: false });
  run();
  assert.ok(await until(() => answers(port), 8000), 'the store came up');
  assert.ok(existsSync(join(dir, 'node_modules')));
});

test('the kiosk launcher says so when the server dies, instead of waiting for it', { skip }, async (t) => {
  const { run } = await checkout(t, 'launch.sh');
  const child = run({ FAKE_DIES: '1' });
  assert.ok(await until(() => child.exitCode !== null, 8000), 'the launcher ended');
  assert.notEqual(child.exitCode, 0);
});

// No Windows here to run it on, so this one is read.
test('start.cmd installs again when the dependency list is not the one it installed from', () => {
  const lines = readFileSync(new URL('../start.cmd', import.meta.url), 'utf8').split(/\r?\n/).map((line) => line.trim());
  const at = (line: string) => {
    assert.equal(lines.filter((l) => l === line).length, 1, line);
    return lines.indexOf(line);
  };
  const compare = at('fc /b package-lock.json "node_modules\\.halcyon-installed" >nul 2>&1');
  assert.equal(lines[compare + 1], 'if errorlevel 1 (', 'nothing may come between the comparison and its answer');
  const install = at('call npm install || goto failed');
  const end = lines.indexOf(')', compare);
  assert.ok(compare < install && install < end);
  // Noted only after an install that worked, so a broken one is tried again.
  assert.equal(at('copy /y package-lock.json "node_modules\\.halcyon-installed" >nul'), install + 1);
  assert.ok(end < at('call npm run build || goto failed'));
});

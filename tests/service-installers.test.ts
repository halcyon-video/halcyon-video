// The two installers that write a systemd user service, run whole against a
// stand-in for systemctl, from a folder with a space and an ampersand.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skip = process.platform !== 'linux' && 'systemd is Linux only';
const repo = fileURLToPath(new URL('../', import.meta.url));

function install(t: TestContext, script: string, unit: string) {
  const root = mkdtempSync(join(tmpdir(), 'halcyon service '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const checkout = join(root, 'films & shows'), bin = join(root, 'bin'), calls = join(root, 'calls');
  for (const dir of [bin, join(checkout, 'node_modules')]) mkdirSync(dir, { recursive: true });
  cpSync(join(repo, 'deploy'), join(checkout, 'deploy'), { recursive: true });
  writeFileSync(join(checkout, 'deploy/steam-companion/halcyon-steam-companion'), '');
  writeFileSync(join(bin, 'systemctl'), `#!/bin/sh\necho "$@" >> '${calls}'\n`);
  chmodSync(join(bin, 'systemctl'), 0o755);
  execFileSync(script.endsWith('steam-companion/install.sh') ? 'sh' : 'bash', [join(checkout, script)], {
    stdio: 'ignore',
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: root, USER: 'viewer', XDG_DATA_HOME: join(root, 'my data') },
  });
  const file = join(root, '.config/systemd/user', unit);
  const text = readFileSync(file, 'utf8');
  // systemd splits a command at spaces outside quotes, as a shell does.
  const command = execFileSync('bash', ['-c', `printf '%s\\n' ${/^ExecStart=(.*)$/m.exec(text)![1]}`], { encoding: 'utf8' }).trim().split('\n');
  return { root, checkout, file, text, command, calls: readFileSync(calls, 'utf8') };
}

test('the kiosk service finds its launcher and takes effect at once', { skip }, (t) => {
  const { checkout, file, text, command, calls } = install(t, 'deploy/install.sh', 'halcyon.service');
  assert.equal(command.at(-1), join(checkout, 'launch.sh'));
  assert.ok(text.includes(`WorkingDirectory=${checkout}\n`));
  assert.match(calls, /restart halcyon\.service/, 'an update must not leave the old store running');

  // The crash-loop limit deploy/README.md promises only works in [Unit].
  const section = (name: string) => text.split(/^\[/m).find((part) => part.startsWith(`${name}]`))!;
  assert.match(section('Unit'), /^StartLimitIntervalSec=120$/m);
  assert.match(section('Unit'), /^StartLimitBurst=10$/m);
  const verify = spawnSync('systemd-analyze', ['verify', file], { encoding: 'utf8' });
  if (!verify.error) assert.doesNotMatch(verify.stderr, /Unknown key/);
});

test('the Steam companion service finds its program and takes effect at once', { skip }, (t) => {
  const { root, command, calls } = install(t, 'deploy/steam-companion/install.sh', 'halcyon-steam-companion.service');
  assert.deepEqual(command, [join(root, 'my data/halcyon-steam-companion/halcyon-steam-companion')]);
  assert.match(calls, /restart halcyon-steam-companion\.service/);
});

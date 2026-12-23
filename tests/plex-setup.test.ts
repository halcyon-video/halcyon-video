// The setup terminal's Plex route, driven the way a person drives it.
import { test, after, beforeEach, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule, page } from './scene-modules.ts';

const setup = await loadStoreModule('store-setup-flow');
after(closeStoreModules);
console.log = console.info = console.error = console.warn = () => {};

let shown: string[] = [];
const text = () => shown.join('\n');
const scene = { isWalkAroundMode: false, toggleWalkAround() {}, setTerminalText: (l: string[]) => { shown = l; }, enterSearchMode() {}, exitSearchMode() {} };
setup.initSetupFlow({ scene: () => scene, ui: { isSetupOpen: false }, log() {}, keyClick() {}, callbacks: {} });

const SERVERS = [['Own box', 'http://10.0.0.1:32400', true], ['Friend', 'http://10.0.0.2:32400', true]] as const;
let asleep: string, poll: () => Response, polls: number;
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
beforeEach(() => {
  page.storage.clear();
  page.storage.set('provider_kind', 'plex');
  asleep = ''; polls = 0; poll = () => json({ authToken: null });
  (globalThis as any).fetch = async (input: string, init: any = {}) => {
    const u = new URL(input);
    if (u.pathname === '/api/v2/pins' && init.method === 'POST') return json({ id: 1, code: 'ABCD' });
    if (u.pathname.startsWith('/api/v2/pins/')) { polls++; return poll(); }
    if (u.pathname === '/api/v2/resources') return json(SERVERS.map(([name, uri, owned]) => ({ name, owned, provides: 'server', clientIdentifier: name, accessToken: 't', connections: [{ uri, local: true }] })));
    if (asleep && u.host === asleep) throw new TypeError('Failed to fetch');
    if (u.pathname === '/identity') return json({ MediaContainer: { machineIdentifier: u.host } });
    if (u.pathname === '/library/sections') return json({ MediaContainer: { Directory: [{ key: '1', type: 'movie', title: `Films of ${u.host}` }] } });
    return json({ MediaContainer: {} });
  };
});
const flush = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r)); };
/** Walk down the menu to a row, as with a remote. */
async function goTo(row: RegExp) {
  for (let i = 0; i < 12 && !shown.some((l) => /^\s*>/.test(l) && row.test(l)); i++) await setup.setupTerminalInput('down');
}
/** Up to the code on the screen, on a clock the test turns. */
async function askForCode(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  setup.openSetupTerminal();
  await goTo(/CONNECT/);
  void setup.setupTerminalInput('ok');
  await flush();
  assert.match(text(), /ABCD/);
  return async (seconds: number) => { for (let i = 0; i < seconds; i += 2) { t.mock.timers.tick(2000); await flush(); } };
}

test('a server asleep at the end of the list does not leave the terminal dialing', async (t) => {
  asleep = '10.0.0.2:32400';
  poll = () => json({ authToken: 'account' });
  const wait = await askForCode(t);
  await wait(2);
  assert.match(text(), /Own box/i);
  await goTo(/CONNECT/);
  void setup.setupTerminalInput('ok');
  await wait(20);
  assert.doesNotMatch(text(), /DIALING/);
  assert.match(text(), /Films of 10\.0\.0\.1/i);
});

test('the code screen can be left, and forgets the code then', async (t) => {
  const wait = await askForCode(t);
  await wait(4);
  await setup.setupTerminalInput('back');
  assert.doesNotMatch(text(), /ABCD/);
  const home = text(), asked = polls;
  poll = () => json({ authToken: 'late' });
  await wait(10);
  assert.equal(text(), home, 'a late authorization does not take over the screen');
  assert.ok(polls <= asked + 1, 'nor is plex.tv asked for another quarter of an hour');
});

test('an expired code leads back to where a new one is asked for', async (t) => {
  const wait = await askForCode(t);
  await wait(15 * 60 + 4);
  assert.match(text(), /EXPIRED/);
  await setup.setupTerminalInput('ok');
  assert.doesNotMatch(text(), /ABCD/);
});

test('one lost question to plex.tv does not throw the sign-in away', async (t) => {
  const wait = await askForCode(t);
  poll = () => { throw new TypeError('Failed to fetch'); };
  await wait(4);
  poll = () => json({}, 503);
  await wait(4);
  assert.match(text(), /ABCD/);
  poll = () => json({ authToken: 'account' });
  await wait(2);
  assert.match(text(), /Own box/i);
});

test('a code plex.tv no longer knows does end it', async (t) => {
  const wait = await askForCode(t);
  poll = () => json({}, 404);
  await wait(2);
  assert.match(text(), /EXPIRED/i);
});

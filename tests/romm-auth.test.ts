// A game library whose user name or password is not plain Latin still opens.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { operatorAuthHeaders } from '../src/operator-defaults.ts';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const { authHeader } = await loadStoreModule('romm');
after(closeStoreModules);

for (const key of ['devin:devin', 'zoë:naïve', 'иван:пароль', 'mei:密码🎮']) {
  test(`${key} reaches the server as it was typed`, () => {
    const headers = [authHeader({ url: 'http://romm.test', apiKey: key }), operatorAuthHeaders('romm', { url: 'http://romm.test', apiKey: key }).authorization];
    for (const header of headers) {
      assert.match(header, /^Basic /);
      assert.equal(Buffer.from(header.slice(6), 'base64').toString('utf8'), key);
    }
  });
}

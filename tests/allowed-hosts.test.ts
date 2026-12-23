import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configuredHostNames } from '../tools/allowed-hosts.mjs';

test('a name the operator typed the way an address looks is still that name', () => {
  for (const typed of ['My-NAS.lan', 'my-nas.lan:1420', 'http://my-nas.lan:1420/', 'https://my-nas.lan', ' my-nas.lan. ']) {
    assert.deepEqual(configuredHostNames(typed), ['my-nas.lan'], typed);
  }
});
test('several names, subdomains and "all" keep their meaning', () => {
  assert.deepEqual(configuredHostNames('store.example.com, .Example.org,,'), ['store.example.com', '.example.org']);
  assert.deepEqual(configuredHostNames('ALL'), ['all']);
  assert.deepEqual(configuredHostNames(undefined), []);
  // Nothing left after trimming must not become an entry that matches anything.
  assert.deepEqual(configuredHostNames('http://, :1420, /, .'), []);
});

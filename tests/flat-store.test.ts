// The 2.5D store: every film can be found, and a film's own words are only words.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, FakeElement, loadStoreModule } from './scene-modules.ts';

const { openDetailsOverlay } = await loadStoreModule('flat/flat-detail');
after(closeStoreModules);
Object.assign(FakeElement.prototype, { toDataURL: () => 'data:,', scrollTo() {} });

const film = (id: string, more: object = {}) => ({
  id, title: id, year: 1960, duration: '90m', rating: 'PG', overview: '', director: '', actors: [], genres: ['Drama'], localPath: '', ...more,
});

test('what a server says about a film is shown, never run', () => {
  const evil = '<img src=x onerror="steal()">';
  const mount = new FakeElement('div');
  openDetailsOverlay(film('f', { title: `Tom & Jerry ${evil}`, overview: evil, director: evil, actors: [evil], studios: [evil], rating: evil, duration: evil, backdropUrl: `http://media.test/a?b=1&c="${evil}` }), new FakeElement('div'), mount);
  const html = mount.children[0].innerHTML;
  assert.doesNotMatch(html, /onerror="/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /Tom &amp; Jerry &lt;img/);
});

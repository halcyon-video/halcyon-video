import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sharePictureTags, pagesOrigin } from '../tools/share-picture.mjs';

test('the hosted build gives link previews a whole picture address', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replaceAll('%BASE_URL%', '/halcyon-video/');
  const hosted = sharePictureTags(html, pagesOrigin({ VITE_DEMO: '1', GITHUB_REPOSITORY: 'Someone/halcyon-video' }));
  const pictures = [...hosted.matchAll(/(?:og|twitter):image" content="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(pictures, Array(2).fill('https://someone.github.io/halcyon-video/social-preview.jpg'));
  assert.equal(pagesOrigin({ GITHUB_REPOSITORY: 'a/b' }), null, 'a self-hosted build does not guess');
  assert.equal(sharePictureTags(html, null), html);
});

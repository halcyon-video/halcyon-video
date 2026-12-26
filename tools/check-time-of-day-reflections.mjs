// Turn day into night in the real store and wait for the idle captures: the
// room environment AND the case probes must both be replaced, then rest.
//   node tools/check-time-of-day-reflections.mjs      (about 25 s)
import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';

const html = 'tools/check-time-of-day.html';
process.env.VITE_DEMO = '1';
writeFileSync(html, `<div id="store" style="width:480px;height:270px"></div><script type="module">
if (!localStorage.getItem('bb_store_format')) Object.entries({ bb_store_format: 'mom-and-pop', bb_theme: 'hv-90s', bb_quality: 'low',
  bb_tv_demo_loop: '0', bb_outside: 'day' }).forEach(([k, v]) => localStorage.setItem(k, v));
const { StoreScene } = await import('/src/three-scene.ts');
const { backdateUserActivity } = await import('/src/user-activity.ts');
setInterval(() => backdateUserActivity(10000), 300); // nobody is at the controls
const movies = Array.from({ length: 60 }, (_, i) => ({ id: 'm' + i, title: 'Movie ' + i, year: 1990, duration: '100 min',
  rating: 'PG', overview: '', director: '', actors: [], genres: ['Drama'], localPath: '', libraryName: 'Movies' }));
const s = window.store = new StoreScene(document.getElementById('store'), [{ id: 'movies', name: 'Movies', movies, genres: ['Drama'] }], () => {});
s.outdoor.defaultBakeBounces = 1; s.outdoor.bakeResolution = 32;
await s.ready; window.ready = true;</script>`);
const server = await createServer({ server: { port: 6253, strictPort: true, hmr: false }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:6253/' + html);
  await page.waitForFunction(() => window.ready, { timeout: 60_000 });
  const look = () => page.evaluate(() => ({ mode: store.outdoor.outsideMode, room: store.scene.environment?.uuid,
    cases: store.probeRenderTargets.map(t => t.texture.uuid).join(), pending: store.mirrorCubemap.pending }));
  const settled = async wanted => {
    let seen;
    for (let i = 0; i < 80; i++) { seen = await look(); if (wanted(seen)) break; await delay(250); }
    return seen;
  };
  const day = await settled(s => s.cases && !s.pending);
  await page.evaluate(() => store.setOutsideMode('night'));
  const night = await settled(s => s.room !== day.room && s.cases !== day.cases && !s.pending);
  assert.notEqual(night.room, day.room, 'the room is relit');
  assert.notEqual(night.cases, day.cases, 'the cases still reflect the daylight store');
  assert.equal(night.pending, false);
  console.log('Night room, night reflections.');
} finally { await browser?.close(); await server.close(); unlinkSync(html); }

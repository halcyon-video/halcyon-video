// Rebuild the real store several times, as settings changes do on a kiosk that
// is never reloaded, and count what the retired stores leave behind: living
// WebGL contexts, reachable scenes, listeners and timers.
//   node tools/check-store-rebuild-lifecycle.mjs [rebuilds]
import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';

const rebuilds = Number(process.argv[2] || 1);
const html = resolve('tools/check-store-rebuild.html');
process.env.VITE_DEMO = '1';
writeFileSync(html, `<body style="margin:0"><div id="store" style="width:480px;height:270px"></div><script type="module">
const { StoreScene } = await import('/src/three-scene.ts');
const movies = Array.from({ length: 60 }, (_, i) => ({ id: 'm' + i, title: 'Movie ' + i, year: 1990, duration: '100 min',
  rating: 'PG', overview: '', director: '', actors: [], genres: ['Drama'], localPath: '', libraryName: 'Movies' }));
window.retired = [];
window.build = async () => {
  const s = new StoreScene(document.getElementById('store'), [{ id: 'movies', name: 'Movies', movies, genres: ['Drama'] }], () => {});
  s.renderer.domElement.addEventListener('webglcontextlost', () => { window.lostEvents = (window.lostEvents || 0) + 1; });
  await s.ready; window.store = s;
};
window.retire = () => {
  const s = window.store; window.store = null; s.destroy(true);
  window.retired.push({ scene: new WeakRef(s), gl: new WeakRef(s.renderer.getContext()) });
};
window.ready = true;
</script>`);
const server = await createServer({ server: { port: 6251, strictPort: true, hmr: false }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ headless: true, protocolTimeout: 600_000,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 480, height: 270 });
  await page.goto('http://localhost:6251/tools/check-store-rebuild.html');
  await page.evaluate(() => { localStorage.clear(); Object.entries({ bb_store_format: 'corporate', bb_quality: 'low', bb_tv_demo_loop: '0', bb_outside: 'day' }).forEach(([k, v]) => localStorage.setItem(k, v)); });
  await page.waitForFunction(() => window.ready, { timeout: 120_000 });
  const cdp = await page.createCDPSession();
  const measure = async () => {
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
    const { JSEventListeners, Documents } = await cdp.send('Memory.getDOMCounters').then(c => ({ JSEventListeners: c.jsEventListeners, Documents: c.documents }));
    return page.evaluate(listeners => ({ listeners, liveScenes: retired.filter(r => r.scene.deref()).length,
      liveContexts: retired.filter(r => { const gl = r.gl.deref(); return gl && !gl.isContextLost(); }).length,
      lostEvents: window.lostEvents || 0,
      memory: { ...store.renderer.info.memory }, programs: store.renderer.info.programs.length }), JSEventListeners);
  };
  const rows = [];
  for (let i = 0; i <= rebuilds; i++) {
    const t = Date.now();
    await page.evaluate(async first => { if (!first) retire(); await build(); }, i === 0);
    rows.push({ rebuild: i, ...await measure() });
    console.log(JSON.stringify(rows.at(-1)), Math.round((Date.now() - t) / 1000) + 's');
  }
  const last = rows.at(-1);
  assert.equal(last.liveContexts, 0, `${last.liveContexts} retired WebGL contexts are still alive`);
  assert.equal(last.liveScenes, 0, `${last.liveScenes} retired stores are still reachable`);
} finally { await browser?.close(); await server.close(); unlinkSync(html); }

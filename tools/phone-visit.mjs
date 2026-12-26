#!/usr/bin/env node
// A stranger's whole visit, as a report (GH #366). Opens the HOSTED build fresh
// in a phone-sized touch window, chooses an era, walks with the thumbstick,
// opens a real title, turns the case, chooses exactly one streaming service,
// goes through the counter and stops at the provider's address WITHOUT opening
// it. Then the same errand once on a computer screen, then the ways a visit
// goes wrong (Back, a failed download, no WebGL). One pass / fail / blocked
// line per step, with screenshots, console errors and WebGL errors.
//
//   node tools/phone-visit.mjs                      # builds the hosted form itself
//   node tools/phone-visit.mjs --dist dist          # reuse a VITE_DEMO=1 build
//   node tools/phone-visit.mjs --url https://…/     # a deployed store
//   options: --only phone,back,loss,desktop,trouble  --out <dir>  --chrome <path>  --gpu
//
// Declared emulation, software renderer by default: evidence for behaviour and
// pictures, never for speed and never for a physical phone. Entry timings live
// in phone-live-scorecard.mjs. Exit code 1 when any step fails.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const out = resolve(opt('out', 'scratch/phone-visit'));
const only = new Set(opt('only', 'phone,back,loss,desktop,trouble').split(','));
const LIVE = 'https://halcyon-video.github.io/halcyon-video/';
const BASE = '/halcyon-video/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(out, { recursive: true });

const lines = [];
/** Record one step. A thrown Blocked is "could not be tried", not a defect. */
class Blocked extends Error {}
async function step(journey, name, run) {
  let result = 'pass', note = '';
  try { note = (await run()) ?? ''; }
  catch (e) { result = e instanceof Blocked ? 'blocked' : 'fail'; note = String(e.message).split('\n')[0]; }
  lines.push({ journey, name, result, note });
  console.log(`${result.toUpperCase().padEnd(8)}${journey.padEnd(9)}${name}${note ? ` - ${note}` : ''}`);
  return result === 'pass';
}
const expect = (ok, message) => { if (!ok) throw new Error(message); };

// ── What is being looked at ────────────────────────────────────────────────
const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
const source = { revision: git('rev-parse', 'HEAD'), clean: git('status', '--porcelain') === '', dev: git('rev-parse', 'origin/dev') };
let url = opt('url', null), server = null;
if (!url) {
  const vite = await import('vite');
  let dist = opt('dist', null);
  if (!dist) {
    dist = join(out, 'dist');
    process.env.VITE_DEMO = '1';
    await vite.build({ base: BASE, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
  }
  expect(existsSync(join(dist, 'index.html')), `${dist} holds no build`);
  server = await vite.preview({ base: BASE, logLevel: 'error', build: { outDir: resolve(dist) }, preview: { port: 0, host: '127.0.0.1' } });
  url = `http://127.0.0.1:${server.httpServer.address().port}${BASE}`;
}

const chrome = opt('chrome', process.env.PUPPETEER_EXECUTABLE_PATH
  ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined));
const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 120000,
  args: ['--no-sandbox', '--mute-audio', ...(args.includes('--gpu') ? ['--enable-gpu', '--use-gl=angle', '--use-angle=gl-egl']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])] });

const PHONE = { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const DESK = { width: 1024, height: 640, deviceScaleFactor: 1 };

/** A fresh visitor: own storage, nothing cached, every complaint written down. */
async function visitor(viewport, { block, before, query = '' } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport(viewport);
  const log = { errors: [], gl: [], covers: { asked: 0, failed: 0 }, opened: [] };
  const cover = u => new URL(u).hostname === 'image.tmdb.org';
  page.on('pageerror', e => log.errors.push(e.message));
  page.on('console', m => {
    const text = m.text();
    if (/webgl|gl_invalid|context lost/i.test(text) && /error|invalid|lost|too many/i.test(text)) log.gl.push(text.slice(0, 200));
    // Chrome says this when a loaded machine answers a touch late; it is not the store's.
    else if (/Ignored attempt to cancel a touch/.test(text)) return;
    else if (m.type() === 'error' && !m.location().url?.includes('image.tmdb.org')) log.errors.push(text.slice(0, 200));
  });
  page.on('request', r => { if (cover(r.url())) log.covers.asked++; });
  page.on('requestfailed', r => { if (cover(r.url())) log.covers.failed++; });
  context.on('targetcreated', t => { if (t.type() === 'page') log.opened.push(t.url()); });
  if (before) await page.evaluateOnNewDocument(before);
  if (block) {
    await page.setRequestInterception(true);
    page.on('request', r => { if (block(r.url())) void r.abort(); else void r.continue(); });
  }
  await page.goto(url + query, { waitUntil: 'domcontentloaded', timeout: 60000 });
  return { page, log, shot: name => page.screenshot({ path: join(out, name + '.png') }), close: () => context.close() };
}

const inStore = page => page.waitForFunction(() => window.storeScene
  && !document.getElementById('boot-overlay').classList.contains('visible'), { timeout: 110000, polling: 200 });
const mode = page => page.evaluate(() => window.storeScene?.mode ?? null);
const until = (page, fn, what, ...a) => page.waitForFunction(fn, { timeout: 30000, polling: 150 }, ...a)
  .catch(() => { throw new Error(what); });
const hint = page => page.$eval('#browse-hint', e => e.textContent);

async function enterStore(page) {
  await page.waitForSelector('.mobile-era-enter', { timeout: 60000 });
  await page.tap('.mobile-era-enter');
  await inStore(page);
}
async function swipe(page, x, y, dx, dy) {
  const finger = await page.touchscreen.touchStart(x, y);
  for (let i = 1; i <= 8; i++) await finger.move(x + dx * i / 8, y + dy * i / 8);
  await finger.end();
}
/** Hold the thumbstick over until the shopper has gone `feet`. */
async function walk(page, feet) {
  const at = () => page.evaluate(() => { const p = window.storeScene.camera.position; return [p.x, p.z]; });
  const from = await at();
  const c = await page.$eval('#store-touch-stick', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const finger = await page.touchscreen.touchStart(c[0], c[1]);
  await finger.move(c[0] + 18, c[1] - 45);
  let gone = 0;
  for (let i = 0; i < 80 && gone < feet; i++) { await sleep(150); const p = await at(); gone = Math.hypot(p[0] - from[0], p[1] - from[1]); }
  await finger.end();
  return gone;
}
/** A shelved title on screen, nearest (within reach) or farthest. */
const caseOnScreen = (page, far = false) => page.evaluate(wantFar => {
  const s = window.storeScene, V = s.camera.position.constructor;
  let best = null;
  for (const slot of s.slotsByPosition.values()) {
    if (slot.hidden || slot.restingX === undefined) continue;
    const v = new V(slot.restingX, slot.restingY, slot.restingZ), d = v.distanceTo(s.camera.position);
    const q = v.project(s.camera);
    if (q.z > 1 || Math.abs(q.x) > 0.6 || q.y > 0.35 || q.y < -0.3 || (wantFar && d < 18)) continue;
    if (!best || d < best.d) best = { d, x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight, title: slot.movie.title };
  }
  return best;
}, far);
async function openCase(page) {
  for (let i = 0; i < 4; i++) {
    const target = await caseOnScreen(page);
    if (target && target.d < 13) {
      await page.touchscreen.tap(target.x, target.y);
      if (await until(page, () => window.storeScene.mode === 'inspect', '').then(() => true, () => false)) return;
    }
    await walk(page, 4);
  }
  throw new Error('no title could be picked up');
}
/** Visible controls a finger must hit, and how they fall short. */
const smallTargets = page => page.evaluate(() => [...document.querySelectorAll('button, a, input, select, [role=button]')]
  .filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(e).pointerEvents !== 'none')
  .map(e => ({ name: e.getAttribute('aria-label') || e.textContent.trim() || e.id, r: e.getBoundingClientRect() }))
  .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44 || r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1))
  .map(({ name, r }) => `${name} ${Math.round(r.width)}x${Math.round(r.height)}`));
async function targetsOk(page) { const bad = await smallTargets(page); expect(!bad.length, 'too small or off screen: ' + bad.join(', ')); }

/** Shared by both journeys: from the service list to the provider's address. */
async function counterAndHandoff(J, v, press) {
  const { page, log, shot } = v;
  await step(J, 'the counter takes the case and offers one address', async () => {
    await until(page, () => window.storeScene.mode === 'checkout', 'never reached the counter');
    await until(page, () => !window.storeScene.checkoutRunning, 'the counter is stuck');
    await sleep(1500); await shot(`${J}-6-counter`);
    for (let i = 0; i < 4; i++) {
      await press();
      if (await page.waitForFunction(() => window.storeScene.checkoutRunning || document.querySelector('#streaming-handoff[open]'), { timeout: 5000 }).then(() => true, () => false)) break;
    }
    await page.waitForSelector('#streaming-handoff[open] a', { timeout: 60000 });
  });
  await step(J, "stops at the provider's address, unopened", async () => {
    await sleep(400); await shot(`${J}-7-handoff`);
    const links = await page.$$eval('#streaming-handoff a', as => as.map(a => a.href));
    expect(links.length === 1 && links[0].startsWith('https://'), `addresses offered: ${links.join(', ') || 'none'}`);
    expect(!log.opened.length, 'a tab opened by itself');
    return links[0];
  });
}
async function complaints(J, v) {
  await step(J, 'no console errors', async () => { expect(!v.log.errors.length, `${v.log.errors.length}: ${v.log.errors[0]}`); });
  await step(J, 'no WebGL errors', async () => {
    const code = await v.page.evaluate(() => window.storeScene?.renderer.getContext().getError() ?? 0);
    expect(!code && !v.log.gl.length, `getError ${code}; ${v.log.gl[0] ?? ''}`);
  });
  await step(J, 'covers arrive', async () => {
    const { asked, failed } = v.log.covers;
    if (asked && failed > asked * 0.9) throw new Blocked(`this network refuses the cover host (${failed} of ${asked})`);
    expect(!failed, `${failed} of ${asked} failed`);
    return `${asked} asked for`;
  });
}

// ── The phone ──────────────────────────────────────────────────────────────
async function phone() {
  const J = 'phone', v = await visitor(PHONE), { page, shot } = v;
  await step(J, 'the first screen is the era choice', async () => {
    await page.waitForSelector('.mobile-era-enter', { timeout: 60000 }); await sleep(400);
    const before = await page.$eval('#mobile-era-year', e => e.textContent);
    await page.tap('.mobile-era-step[data-direction="1"]');
    const after = await page.$eval('#mobile-era-year', e => e.textContent);
    expect(before !== after, 'the year did not change');
    await shot(`${J}-1-era`); await targetsOk(page);
    await page.tap('.mobile-era-step[data-direction="-1"]');
    return `${before} and ${after}`;
  });
  if (!await step(J, 'enters the lit store, walking', async () => {
    await enterStore(page); await sleep(500); await shot(`${J}-2-store`);
    expect(await mode(page) === 'walk-around', `mode is ${await mode(page)}`);
    await targetsOk(page);
  })) return v.close();
  await step(J, 'the first line on screen says how to walk', async () => {
    const text = await hint(page); expect(/walk|move/i.test(text), `it says "${text}"`); return text;
  });
  await step(J, 'a tap on a case out of reach is answered', async () => {
    const t = await caseOnScreen(page, true); if (!t) throw new Blocked('nothing far off in view');
    const before = await hint(page);
    await page.touchscreen.tap(t.x, t.y);
    await until(page, b => window.storeScene.mode === 'inspect' || document.getElementById('browse-hint').textContent !== b, 'nothing happened', before);
    const said = await hint(page); expect(/closer/i.test(said), `it says "${said}"`); return said;
  });
  await step(J, 'the thumbstick walks', async () => { const gone = await walk(page, 7); expect(gone > 2, `moved ${gone.toFixed(1)} ft`); return `${gone.toFixed(1)} ft`; });
  if (!await step(J, 'a tap opens a real title', async () => {
    await openCase(page); await sleep(1500); await shot(`${J}-3-case`); await targetsOk(page);
    return page.evaluate(() => window.storeScene.getSelectedMovie().title);
  })) return v.close();
  await step(J, 'a swipe turns the case', async () => {
    await swipe(page, 300, 400, -200, 0);
    await until(page, () => window.storeScene.isFlipped, 'the case did not turn'); await sleep(1500); await shot(`${J}-4-back`);
  });
  await step(J, 'reading a case is not interrupted by the showreel', async () => {
    await page.waitForFunction(() => window.storeScene.attractTour, { timeout: 14000 }).then(() => { throw new Error('the tour flew off with the visitor'); }, () => {});
    expect(await mode(page) === 'inspect', `mode is ${await mode(page)}`);
  });
  await step(J, 'exactly one service is chosen', async () => {
    if (await mode(page) !== 'inspect') await page.touchscreen.tap(200, 600); // break the tour a failed step left running
    await until(page, () => document.querySelector('#store-touch-ok').textContent === 'TAKE TO COUNTER', 'no way to the counter');
    await page.tap('#store-touch-ok');
    await until(page, () => /CONFIRM/.test(document.querySelector('#store-touch-ok').textContent), 'no service list'); await sleep(1200);
    await shot(`${J}-5-service`);
    const text = await hint(page);
    expect(/service/i.test(text), `the list is up, the line says "${text}"`);
    return text;
  });
  await page.tap('#store-touch-ok');
  await counterAndHandoff(J, v, () => page.tap('#store-touch-ok').catch(() => {}));
  await step(J, 'Back closes the address and keeps the store', async () => {
    await page.goBack({ timeout: 4000 }).catch(() => {});
    await sleep(700);
    expect(page.url().startsWith(url), 'Back left the site');
    expect(!await page.$('#streaming-handoff[open]'), 'the card is still up');
  });
  await complaints(J, v);
  await v.close();
}

// ── Back, turning the phone, and losing the page ───────────────────────────
async function back() {
  const J = 'back', v = await visitor(PHONE, { query: '?attract=0' }), { page, shot } = v;
  const goBack = async () => { await page.goBack({ timeout: 4000 }).catch(() => {}); await sleep(900); expect(page.url().startsWith(url), 'Back left the site'); };
  await step(J, 'a pinch on the era choice does not zoom the page', async () => {
    await page.waitForSelector('.mobile-era-enter', { timeout: 60000 }); await sleep(400);
    const cdp = await page.createCDPSession();
    for (const y of [290, 380, 520]) {
      const touch = (type, spread) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: spread ? [{ x: 195 - spread, y, id: 1 }, { x: 195 + spread, y, id: 2 }] : [] });
      await touch('touchStart', 40); for (let s = 50; s <= 170; s += 20) await touch('touchMove', s); await touch('touchEnd', 0);
    }
    await sleep(300);
    const scale = await page.evaluate(() => visualViewport.scale); expect(scale < 1.01, `the page is ${scale.toFixed(2)} times too big`);
  });
  if (!await step(J, 'enters the store', () => enterStore(page))) return v.close();
  await step(J, 'Back from the overview returns to the floor', async () => {
    await page.tap('#store-touch-walk'); await until(page, () => window.storeScene.mode === 'overview', 'no overview'); await sleep(700);
    await goBack(); await until(page, () => window.storeScene.mode === 'walk-around', 'not on the floor');
  });
  await step(J, 'Back leaves the service list, then puts the case down', async () => {
    await walk(page, 7); await openCase(page); await sleep(700);
    await until(page, () => document.querySelector('#store-touch-ok').textContent === 'TAKE TO COUNTER', 'no way to the counter');
    await page.tap('#store-touch-ok'); await until(page, () => /CONFIRM/.test(document.querySelector('#store-touch-ok').textContent), 'no service list'); await sleep(700);
    await goBack(); expect(await mode(page) === 'inspect' && !await page.evaluate(() => window.storeScene.isFlipped), 'still choosing');
    await goBack(); await until(page, () => window.storeScene.mode === 'walk-around', 'the case is still up');
  });
  await step(J, 'controls stay reachable on every shape of screen', async () => {
    for (const [width, height] of [[844, 390], [640, 360], [360, 640], [820, 1180]]) {
      await page.setViewport({ ...PHONE, width, height }); await sleep(700); await shot(`${J}-walk-${width}x${height}`);
      const bad = await smallTargets(page); expect(!bad.length, `${width}x${height}: ${bad.join(', ')}`);
      const canvas = await page.$eval('#canvas-container canvas', c => { const r = c.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; });
      expect(canvas === `${width}x${height}`, `${width}x${height}: the picture is ${canvas}`);
    }
    await page.setViewport(PHONE); await sleep(500);
  });
  await step(J, 'Back on the shop floor leaves the site', async () => {
    await page.goBack({ timeout: 4000 }).catch(() => {}); await sleep(500); expect(!page.url().startsWith(url), 'the visitor is trapped');
  });
  await v.close();
}
async function loss() {
  const J = 'loss', v = await visitor(PHONE, { query: '?attract=0' }), { page, shot } = v;
  if (!await step(J, 'enters the store', () => enterStore(page))) return v.close();
  await step(J, 'lost graphics bring the visitor back to the same spot', async () => {
    await walk(page, 8);
    const spot = () => page.evaluate(() => { const p = window.storeScene.camera.position; return [p.x, p.z]; });
    const was = await spot();
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }),
      page.evaluate(() => { window.storeScene.renderer.getContext().getExtension('WEBGL_lose_context').loseContext(); })]);
    await page.waitForFunction(() => window.storeScene || document.querySelector('.mobile-era-enter'), { timeout: 90000, polling: 200 });
    expect(!await page.$('.mobile-era-enter'), 'the store year is asked for again');
    await inStore(page); await sleep(500); await shot(`${J}-returned`);
    const now = await spot(), off = Math.hypot(now[0] - was[0], now[1] - was[1]); expect(off < 2, `${off.toFixed(1)} ft from where they stood`);
  });
  await step(J, 'and the store has learnt not to read shadow maps there', async () => {
    const [kept, reads] = await page.evaluate(() => [localStorage.getItem('bb_shadow_reading_stopped'), window.storeScene.renderer.shadowMap.enabled]);
    expect(kept && !reads, 'what most likely took the graphics is still switched on');
  });
  await v.close();
}

// ── The computer ───────────────────────────────────────────────────────────
async function desktop() {
  const J = 'desktop', v = await visitor(DESK, { query: '?attract=0' }), { page, shot } = v;
  const key = k => page.keyboard.press(k);
  if (!await step(J, 'opens on the overview, no wall before it', async () => {
    await inStore(page); await sleep(400); await shot(`${J}-2-store`);
    expect(await mode(page) === 'overview', `mode is ${await mode(page)}`);
  })) return v.close();
  await step(J, 'Enter reaches a shelf, Enter opens a real title', async () => {
    await key('Enter'); await until(page, () => window.storeScene.mode === 'browse', 'no shelf'); await sleep(600);
    await key('Enter'); await until(page, () => window.storeScene.mode === 'inspect', 'no case'); await sleep(800); await shot(`${J}-3-case`);
    return page.evaluate(() => window.storeScene.getSelectedMovie().title);
  });
  await step(J, 'an arrow turns the case', async () => {
    for (let i = 0; i < 4 && !await page.evaluate(() => window.storeScene.isFlipped); i++) { await key('ArrowRight'); await sleep(500); }
    expect(await page.evaluate(() => window.storeScene.isFlipped), 'the case did not turn');
  });
  await step(J, 'exactly one service is chosen', async () => {
    await key('Enter');
    await sleep(1500); await shot(`${J}-5-service`);
    const text = await hint(page); expect(/service/i.test(text), `the list is up, the line says "${text}"`);
    await key('Enter');
  });
  await counterAndHandoff(J, v, () => key('Enter'));
  await complaints(J, v);
  await v.close();
}

// ── When things go wrong ───────────────────────────────────────────────────
async function trouble() {
  const J = 'trouble';
  const failure = async (name, block) => step(J, name, async () => {
    const v = await visitor(PHONE, { block });
    try {
      await v.page.waitForSelector('.mobile-era-enter', { timeout: 4000 }).then(b => b.tap(), () => {});
      const ok = await v.page.waitForFunction(() => { const b = document.getElementById('store-loading-retry'); return b?.checkVisibility({ opacityProperty: true }); }, { timeout: 9000 }).then(() => true, () => false);
      await v.shot(`${J}-${name.replace(/\W+/g, '-')}`);
      expect(ok, 'nothing is said and nothing can be tapped'); await targetsOk(v.page);
      return await v.page.$eval('#store-loading-label', e => e.textContent);
    } finally { await v.close(); }
  });
  await Promise.all([
    failure('the program does not download', u => /assets\/main-[^/]*\.js/.test(u)),
    failure('the 3D room does not download', u => /assets\/three-scene-[^/]*\.js/.test(u)),
    step(J, 'no WebGL is explained in plain words', async () => {
      const v = await visitor(PHONE, { before: () => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? null : get.call(this, type, ...a); };
      } });
      try {
        await v.page.waitForSelector('#device-gate .dg-primary', { timeout: 20000 }); await sleep(400); await v.shot(`${J}-no-webgl`);
        const text = await v.page.$eval('#device-gate', e => e.innerText); await targetsOk(v.page);
        expect(!/webgl|html/i.test(text), 'it talks about WebGL and HTML');
      } finally { await v.close(); }
    }),
    step(J, 'the shared link carries a picture', async () => {
      const html = readFileSync(join(resolve(opt('dist', join(out, 'dist'))), 'index.html'), 'utf8');
      const image = /property="og:image" content="([^"]*)"/.exec(html)?.[1];
      if (!process.env.GITHUB_REPOSITORY && !opt('url', null) && !/^https:/.test(image)) throw new Blocked(`"${image}" is made absolute only when built with GITHUB_REPOSITORY`);
      expect(/^https:\/\//.test(image), `"${image}" has no host; link previews drop it`); return image;
    }),
  ]);
}

console.log(`${url}\nsource ${source.revision}${source.clean ? '' : ' (uncommitted changes)'}, dev ${source.dev}\n`);
await step('source', 'the deployed store answers', async () => {
  try { const r = await fetch(LIVE, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw 0; const main = /assets\/main-[^"]*\.js/.exec(await r.text())?.[0];
    const code = await (await fetch(LIVE + main)).text(); return `deployed revision ${/revision:"([a-f0-9]{40})"/.exec(code)?.[1] ?? 'not stamped'}`;
  } catch { throw new Blocked(`${LIVE} is not reachable from here`); }
});
lines.push({ journey: 'source', name: 'a physical phone', result: 'blocked', note: 'emulation only; needs a person and a phone' });
console.log('BLOCKED source   a physical phone - emulation only; needs a person and a phone');
try {
  // The two journeys share one software renderer, so they take turns.
  if (only.has('trouble')) await trouble();
  if (only.has('phone')) await phone();
  if (only.has('back')) await back();
  if (only.has('loss')) await loss();
  if (only.has('desktop')) await desktop();
} finally {
  await browser.close().catch(() => {});
  await server?.close();
}
const count = r => lines.filter(l => l.result === r).length;
const summary = `${count('pass')} passed, ${count('fail')} failed, ${count('blocked')} blocked`;
writeFileSync(join(out, 'report.json'), JSON.stringify({ at: new Date().toISOString(), url, source, emulation: { phone: PHONE, desktop: DESK }, lines }, null, 2));
writeFileSync(join(out, 'report.md'), `# A stranger's visit\n\nSource \`${source.revision}\`${source.clean ? '' : ' plus uncommitted changes'}, dev \`${source.dev}\`. Emulated phone, not a physical one.\n\n| | Journey | Step | Note |\n|---|---|---|---|\n${lines.map(l => `| ${l.result} | ${l.journey} | ${l.name} | ${l.note.replaceAll('|', '\\|')} |`).join('\n')}\n\n${summary}\n`);
console.log(`\n${summary}\n${join(out, 'report.md')}`);
process.exit(count('fail') ? 1 : 0);

#!/usr/bin/env node
// Lists what crosses the network before a phone visitor can walk (GH #436): every
// request with its bytes as GitHub Pages sends them, when it starts and ends
// against the tap, and who asked for it. entry-programs.mjs counts the rest.
//
//   VITE_DEMO=1 npx vite build --base /halcyon-video/ --outDir scratch/entry
//   node tools/entry-network.mjs --dist scratch/entry [--chrome <path>]
//     --mbit <n> --rtt <ms>  width and round trip of the connection (default: none)
//     --slow <n>    processor slowed n times
//     --dwell <s>   how long the visitor reads the entry page before the tap (default 0)
//     --hold <re>   never answer matching requests: does the store open without them?
//     --era <year>  the year chosen on the entry page (default: as offered)
//     --no-draw     every draw call does nothing: what is left is script and network
//     --steps       when each step the loading screen announces begins
//     --quiet       totals only
//     --json <f>    everything measured
//
// Exit code 1 above the ceiling of bytes.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer';
import { serveEntry } from './entry-link.mjs';

/** Lower it with every step that removes something; never raise it for a feature. */
const CEILING_MB = 9;

const args = process.argv.slice(2);
const opt = (key, fallback) => { const i = args.indexOf('--' + key); return i < 0 ? fallback : args[i + 1]; };
const dist = resolve(opt('dist', 'scratch/entry'));
if (!existsSync(dist + '/index.html')) throw new Error(`${dist} holds no build`);
const hold = opt('hold') && new RegExp(opt('hold'));
const host = await serveEntry({ dist, base: '/halcyon-video/', mbit: Number(opt('mbit', 0)), rtt: Number(opt('rtt', 0)), held: name => !!hold && hold.test(name) });
const chrome = opt('chrome', process.env.PUPPETEER_EXECUTABLE_PATH
  ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined));
const profile = mkdtempSync(join(tmpdir(), 'entry-network-'));
const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 180000,
  args: ['--no-sandbox', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--user-data-dir=${profile}`, `--ignore-certificate-errors-spki-list=${host.pin}`] });

function instrument(noDraw) {
  let seed = 12345;
  Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const RENDERER = 0x9246, VENDOR = 0x9245;
  for (const context of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
    const read = context.getParameter;
    context.getParameter = function (key) { return key === RENDERER ? 'Adreno (TM) 740' : key === VENDOR ? 'Qualcomm' : read.call(this, key); };
  }
  // Phones link in parallel, and the store then submits its programs as one batch.
  const COMPLETE = 0x91b1, gl = WebGL2RenderingContext.prototype, extension = gl.getExtension, status = gl.getProgramParameter;
  gl.getExtension = function (name) { return name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: COMPLETE } : extension.call(this, name); };
  gl.getProgramParameter = function (program, key) { return key === COMPLETE ? true : status.call(this, program, key); };
  if (noDraw) for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[name] = () => {};
  window.__tasks = [];
  new PerformanceObserver(list => { for (const t of list.getEntries()) window.__tasks.push([t.startTime, t.duration]); }).observe({ entryTypes: ['longtask'] });
}

try {
  const page = await browser.newPage(), cdp = await page.createCDPSession(), askers = new Map(), asked = new Map();
  await page.setViewport({ width: 411, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', ({ request, initiator }) => {
    const name = request.url.replace(host.url, '') || 'index.html', frames = [];
    asked.set(name, [...asked.get(name) ?? [], performance.now()]);
    for (let stack = initiator.stack; stack; stack = stack.parent) frames.push(...stack.callFrames.map(f => f.functionName).filter(Boolean));
    if (!askers.has(name)) askers.set(name, frames.slice(0, 7).join(' < ') || initiator.type);
  });
  // Covers come from another host when they like, and nothing waits for them.
  await cdp.send('Network.setBlockedURLs', { urls: ['http://*', 'https://*.org/*', 'https://*.com/*', 'https://*.io/*', 'https://*.net/*'] });
  await page.evaluateOnNewDocument(instrument, args.includes('--no-draw'));
  if (opt('slow')) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(opt('slow')) });
  const opened = performance.now();
  await page.goto(host.url, { waitUntil: 'commit' }).catch(() => page.goto(host.url));
  await page.waitForSelector('.mobile-era-enter', { timeout: 120000 });
  const offered = performance.now();
  for (let steps = 0; opt('era') && steps < 8; steps++) {
    const year = await page.$eval('#mobile-era-year', e => e.textContent);
    if (year === opt('era')) break;
    await page.tap(`.mobile-era-step[data-direction="${Number(opt('era')) < Number(year) ? -1 : 1}"]`);
  }
  await new Promise(done => setTimeout(done, Number(opt('dwell', 0)) * 1000));
  const tapped = performance.now(), tapPage = await page.evaluate(() => performance.now());
  await page.evaluate(() => {
    const screen = window.halcyonLoading, update = screen?.update, from = performance.now();
    window.__steps = [];
    if (update) screen.update = (value, detail) => { window.__steps.push([(performance.now() - from) / 1e3, value, detail ?? '']); return update.call(screen, value, detail); };
  });
  await page.tap('.mobile-era-enter');
  let opens = true;
  await page.waitForFunction(() => window.storeScene?.mode && !document.getElementById('boot-overlay').classList.contains('visible'),
    { timeout: Number(opt('limit', 120)) * 1000, polling: 50 }).catch(() => { opens = false; });
  const walking = performance.now(), requests = host.log.map(r => ({ ...r }));
  // The door opens on what has arrived; the rest of the room fills in behind it.
  for (let seen = -1, still = 0; opens && still < 4 && performance.now() - walking < 60000; ) {
    const open = host.log.some(r => !r.end);
    still = open || host.log.length !== seen ? 0 : still + 1;
    seen = host.log.length;
    await new Promise(done => setTimeout(done, 250));
  }
  const firstRoom = host.log.filter(r => r.start < walking), full = Math.max(...firstRoom.map(r => r.end));
  const light = host.log.find(r => /^lighting\/.*gz$/.test(r.name))?.end ?? 0;
  const busy = (await page.evaluate(from => window.__tasks.filter(t => t[0] + t[1] > from).reduce((sum, t) => sum + t[1], 0), tapPage)) / 1e3;
  const s = at => at ? ((at - tapped) / 1e3).toFixed(2).padStart(7) : '      -';
  // Time during which at least one asked-for file was still on its way.
  const spans = requests.map(r => [Math.max(r.start, tapped), Math.min(r.end || walking, walking)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  let moving = 0, reach = tapped;
  for (const [a, b] of spans) { moving += Math.max(0, b - Math.max(a, reach)); reach = Math.max(reach, b); }
  const sum = list => list.reduce((total, r) => total + r.bytes, 0);
  const repeats = host.log.filter((r, i) => r.status === 200 && host.log.findIndex(o => o.name === r.name) < i && !/worker/.test(r.name));
  const result = { opens, full: (full - tapped) / 1e3, light: (light - tapped) / 1e3, inRoomKB: sum(firstRoom) / 1e3, inHandKB: sum(requests) / 1e3, repeats: repeats.length, wait: (walking - tapped) / 1e3, page: (offered - opened) / 1e3, busy, moving: moving / 1e3,
    beforeTapKB: sum(requests.filter(r => r.start < tapped)) / 1e3, afterTapKB: sum(requests.filter(r => r.start >= tapped)) / 1e3, requests: requests.length,
    list: host.log.map(r => ({ ...r, start: (r.start - tapped) / 1e3, end: r.end ? (r.end - tapped) / 1e3 : null, asker: askers.get(r.name) ?? 'worker or preload' })) };
  if (!args.includes('--quiet')) for (const r of requests)
    console.log(`${(r.bytes / 1e3).toFixed(1).padStart(8)} kB ${r.raw && r.bytes < r.raw ? `of ${(r.raw / 1e3).toFixed(0)}`.padEnd(8) : '        '} ${s(r.start)} ${s(r.end)}  ${r.status === 200 ? '' : r.status + ' '}${r.name}\n${' '.repeat(38)}${askers.get(r.name) ?? 'worker or preload'}`);
  console.log(`${opens ? '' : 'NOT OPEN: '}entry page after ${result.page.toFixed(1)} s, walking ${result.wait.toFixed(1)} s after the tap; main thread in long tasks ${busy.toFixed(1)} s, files on their way during ${result.moving.toFixed(1)} s`);
  console.log(`${((result.beforeTapKB + result.afterTapKB) / 1e3).toFixed(2)} MB in ${requests.length} requests, asked for before the tap ${(result.beforeTapKB / 1e3).toFixed(2)} MB, after it ${(result.afterTapKB / 1e3).toFixed(2)} MB`);
  console.log(`the room's own light in ${result.light.toFixed(1)} s after the tap, the last file asked for before walking in ${result.full.toFixed(1)} s, ${(result.inRoomKB / 1e3).toFixed(2)} MB altogether (ceiling ${CEILING_MB} MB), sent twice: ${repeats.map(r => r.name).join(', ') || 'none'}`);
  // The page asks twice for what it fetched ahead; the second time the cache answers. The clerk's worker is out of sight.
  const early = [...asked].filter(([name, at]) => at[0] < tapped && /^(mobile|textures|models|lighting|environments)\//.test(name));
  console.log(`${early.length} files fetched ahead, not used by the room: ${early.filter(([name, at]) => at.length < 2 && !/clerk/.test(name)).map(([name]) => name).join(', ') || 'none'}`);
  if (!hold && result.inRoomKB / 1e3 > CEILING_MB) { console.error('More bytes for the first room than allowed.'); process.exitCode = 1; }
  if (args.includes('--steps')) for (const [at, value, detail] of await page.evaluate(() => window.__steps)) console.log(`${at.toFixed(2).padStart(7)} s  ${value.toFixed(0)}% ${detail}`);
  if (opt('json')) writeFileSync(opt('json'), JSON.stringify(result));
} finally {
  await browser.close();
  rmSync(profile, { recursive: true, force: true });
  host.close();
}

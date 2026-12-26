#!/usr/bin/env node
// Live-site phone entry scorecard (GH #436). Loads the HOSTED store in a
// 390x844 touch viewport on a real GPU, cold cache, and records the entry
// timeline plus main-thread long tasks and frame hitches. Not physical-phone
// evidence: a desktop/laptop GPU, optionally CPU-throttled to approximate a phone.
//   node tools/phone-live-scorecard.mjs --puppeteer <dir-with-node_modules> \
//     [--url https://halcyon-video.github.io/halcyon-video/] [--cpu 1|4] [--dpr 3]
//     [--out receipts/phone-live] [--label name] [--runs 1] [--cache 0|1]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const url = opt('url', 'https://halcyon-video.github.io/halcyon-video/');
const cpu = Number(opt('cpu', '1'));
const dpr = Number(opt('dpr', '3'));
const runs = Number(opt('runs', '1'));
const label = opt('label', `cpu${cpu}`);
const outDir = opt('out', 'receipts/phone-live');
const cacheOn = opt('cache', '0') === '1';
const puppeteer = createRequire(opt('puppeteer', process.cwd()) + '/')('puppeteer');
mkdirSync(outDir, { recursive: true });

// Runs in the page before any script: timeline marks, long tasks, rAF deltas.
const instrument = () => {
  const T = (window.__tl = { marks: {}, long: [], frames: [], res: [], phases: [] });
  const mark = (k) => { if (!(k in T.marks)) T.marks[k] = Math.round(performance.now()); };
  window.__mark = mark;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) T.long.push({ at: Math.round(e.startTime), dur: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch { /* unsupported */ }
  let last = 0;
  const tick = (t) => { if (last) T.frames.push([Math.round(t), Math.round((t - last) * 10) / 10]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const watch = () => {
    const h = window.halcyonLoading;
    if (h && !h.__wrapped) { const u = h.update.bind(h); h.update = (v, d) => { T.phases.push([Math.round(performance.now()), Math.round(v), d || '']); return u(v, d); }; h.__wrapped = true; }
    const b = document.getElementById('boot-overlay');
    if (b && !b.classList.contains('visible')) mark('bootOverlayGone');
    if (b && b.classList.contains('preparing-models')) mark('bootPreparingModels');
    if (document.querySelector('#mobile-era-choice .mobile-era-enter')) mark('eraChoiceReady');
    const s = window.storeScene;
    if (s && s.mode) mark('storeSceneMode_' + s.mode);
    if (document.readyState !== 'loading') mark('domReady');
    setTimeout(watch, 16);
  };
  watch();
};

const pct = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

async function once(i) {
  const browser = await puppeteer.launch({ headless: true, protocolTimeout: 120000,
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=gl-egl', '--disable-accelerated-video-decode'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
    await page.setCacheEnabled(cacheOn);
    const cdp = await page.createCDPSession();
    if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    const bytes = { total: 0, byType: {} };
    const resp = [];
    page.on('response', async (r) => {
      try { const len = Number(r.headers()['content-length'] || 0); resp.push({ url: r.url(), len, type: r.request().resourceType() }); } catch { /* ignore */ }
    });
    await page.evaluateOnNewDocument(instrument);
    const wall0 = Date.now();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    // The era choice is the first tappable moment; tap Enter the instant it is ready.
    await page.waitForSelector('#mobile-era-choice .mobile-era-enter', { timeout: 90000 });
    const readyAt = await page.evaluate(() => Math.round(performance.now()));
    await page.tap('#mobile-era-choice .mobile-era-enter');
    const tapAt = await page.evaluate(() => { window.__mark('tapped'); return Math.round(performance.now()); });
    await page.waitForFunction(() => window.storeScene?.mode, { timeout: 90000 });
    await page.waitForFunction(() => { const b = document.getElementById('boot-overlay'); return !b || !b.classList.contains('visible'); }, { timeout: 90000 });
    const walkAt = await page.evaluate(() => { window.__mark('walkReady'); return Math.round(performance.now()); });
    // Observe 8 s of post-entry frames, then dump everything.
    await new Promise((r) => setTimeout(r, 8000));
    const tl = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const s = window.storeScene;
      const gl = s?.renderer?.getContext();
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return { ...window.__tl, phases: window.__tl.phases, nav: nav ? { dcl: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd) } : null,
        gl: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null, mode: s?.mode ?? null, programs: s?.renderer?.info?.programs?.length ?? null,
        programNames: Object.entries((s?.renderer?.info?.programs ?? []).reduce((m, p) => { m[p.name] = (m[p.name] || 0) + 1; return m; }, {})).sort((x, y) => y[1] - x[1]),
        tex: s?.renderer?.info?.memory?.textures ?? null,
        resources: performance.getEntriesByType('resource').map((e) => ({ n: e.name.split('/').slice(-2).join('/').slice(0, 80), start: Math.round(e.startTime), dur: Math.round(e.duration), size: e.transferSize, type: e.initiatorType })) };
    });
    const post = tl.frames.filter(([t]) => t >= walkAt);
    const entry = tl.frames.filter(([t]) => t < walkAt);
    const dts = post.map((f) => f[1]);
    const longEntry = tl.long.filter((l) => l.at < walkAt);
    const longPost = tl.long.filter((l) => l.at >= walkAt);
    const sum = (xs) => xs.reduce((m, x) => m + x.dur, 0);
    const topRes = [...tl.resources].sort((x, y) => y.dur - x.dur).slice(0, 8);
    const bigRes = [...tl.resources].sort((x, y) => y.size - x.size).slice(0, 8);
    const transferTotal = tl.resources.reduce((m, r) => m + (r.size || 0), 0);
    return {
      run: i, label, cpu, dpr, cache: cacheOn, gl: tl.gl, mode: tl.mode, errors,
      marksMs: tl.marks, nav: tl.nav,
      eraChoiceReadyMs: readyAt, tapMs: tapAt, walkReadyMs: walkAt,
      tapToWalkMs: walkAt - tapAt,
      entryTotalMsIfTapInstant: walkAt - (tapAt - readyAt),
      longTasksBeforeWalk: { count: longEntry.length, totalMs: sum(longEntry), worst: [...longEntry].sort((x, y) => y.dur - x.dur).slice(0, 6) },
      longTasksAfterWalk8s: { count: longPost.length, totalMs: sum(longPost), worst: [...longPost].sort((x, y) => y.dur - x.dur).slice(0, 6) },
      frameBeforeWalk: { n: entry.length, maxDtMs: Math.max(0, ...entry.map((f) => f[1])), over100: entry.filter((f) => f[1] > 100).length },
      frameAfterWalk8s: { n: dts.length, p50: pct(dts, 0.5), p90: pct(dts, 0.9), p99: pct(dts, 0.99), max: Math.max(0, ...dts), over50: dts.filter((x) => x > 50).length, over100: dts.filter((x) => x > 100).length },
      transferKB: Math.round(transferTotal / 1024), requests: tl.resources.length,
      slowestResources: topRes, largestResources: bigRes, programs: tl.programs, programNames: tl.programNames, phases: tl.phases, textures: tl.tex,
      wallMs: Date.now() - wall0,
    };
  } finally { await browser.close().catch(() => {}); }
}

const results = [];
for (let i = 0; i < runs; i++) results.push(await once(i));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const file = join(outDir, `${stamp}-${label}.json`);
writeFileSync(file, JSON.stringify({ url, capturedAt: new Date().toISOString(), viewport: '390x844', results }, null, 2));
console.log(JSON.stringify({ file, results: results.map((r) => ({ label: r.label, gl: r.gl, errors: r.errors, eraChoiceReadyMs: r.eraChoiceReadyMs, tapToWalkMs: r.tapToWalkMs, walkReadyMs: r.walkReadyMs, marksMs: r.marksMs, nav: r.nav, longBefore: r.longTasksBeforeWalk, longAfter: r.longTasksAfterWalk8s, frameBefore: r.frameBeforeWalk, frameAfter: r.frameAfterWalk8s, programs: r.programs, programNames: r.programNames, phases: r.phases, transferKB: r.transferKB, requests: r.requests })) }, null, 1));

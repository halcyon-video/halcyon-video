// A static host at the far end of a phone connection, for entry-network.mjs:
// HTTP/2, text gzipped as GitHub Pages sends it and every other file raw, all
// responses sharing one link of a given width. The throttle sits in the host
// because the browser's own does not reach workers, and a queue shared by all
// streams is what a phone has.
import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createSecureServer } from 'node:http2';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.woff2': 'font/woff2', '.webm': 'video/webm' };
/** What the host compresses by itself. Everything else travels as it lies there. */
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg']);
const HEAD = 120; // response headers on an open HTTP/2 connection, about

/** One link: whoever has bytes waiting takes turns, a packet's worth at a time. */
export function sharedLink(mbit, now = () => performance.now(), wait = setTimeout) {
  const queue = [];
  let busy = false, free = 0;
  const turn = () => {
    const next = queue.shift();
    if (!next) { busy = false; return; }
    const size = Math.min(4096, next.left);
    free = Math.max(free, now()) + size * 8 / (mbit * 1000);
    next.left -= size;
    const sent = () => { next.send(size, !next.left); if (next.left) queue.push(next); turn(); };
    const ahead = free - now();
    if (ahead > 2) wait(sent, ahead); else sent();
  };
  return { push(left, send) { queue.push({ left, send }); if (!busy) { busy = true; turn(); } } };
}

/** Serves `dist` under `base`. `log` gets one entry per request, in arrival order;
 * `held(name)` keeps a response back until `release()`. */
export async function serveEntry({ dist, base, mbit = 0, rtt = 0, held = () => false }) {
  const keys = mkdtempSync(join(tmpdir(), 'entry-link-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost',
      '-keyout', join(keys, 'k'), '-out', join(keys, 'c')], { stdio: 'ignore' });
  } catch (error) { rmSync(keys, { recursive: true }); throw error; }
  const cert = readFileSync(join(keys, 'c')), server = createSecureServer({ key: readFileSync(join(keys, 'k')), cert });
  // Known to the browser by its key: one it merely tolerates is never cached from.
  const pin = createHash('sha256').update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
  rmSync(keys, { recursive: true });
  const log = [], packed = new Map(), link = mbit && sharedLink(mbit), waiting = [];
  server.on('sessionError', () => {});
  server.on('stream', (stream, headers) => {
    stream.on('error', () => {});
    const name = decodeURIComponent(headers[':path'].split('?')[0]).replace(base, '') || 'index.html';
    const file = join(dist, normalize('/' + name)), entry = { name, start: performance.now(), end: 0, bytes: 0, raw: 0, status: 200 };
    log.push(entry);
    if (!existsSync(file) || !statSync(file).isFile()) {
      entry.status = 404; entry.end = performance.now();
      stream.respond({ ':status': 404 }); stream.end(); return;
    }
    const kind = extname(file).toLowerCase(), text = TEXT.has(kind);
    if (!packed.has(file)) { const raw = readFileSync(file); packed.set(file, { raw: raw.length, body: text ? gzipSync(raw, { level: 6 }) : raw }); }
    const { raw, body } = packed.get(file);
    entry.raw = raw;
    const answer = () => {
      if (stream.destroyed) return;
      stream.respond({ ':status': 200, 'content-type': TYPES[kind] ?? 'application/octet-stream', 'content-length': body.length,
        'cache-control': 'max-age=600', ...(text ? { 'content-encoding': 'gzip' } : {}) });
      if (!link) { stream.end(body); entry.bytes = body.length + HEAD; entry.end = performance.now(); return; }
      let at = 0;
      link.push(body.length, (size, last) => {
        if (stream.destroyed) return;
        const part = body.subarray(at, at += size);
        entry.bytes = at + HEAD;
        if (last) { stream.end(part); entry.end = performance.now(); } else stream.write(part);
      });
    };
    if (held(name)) waiting.push(answer); else if (rtt) setTimeout(answer, rtt); else answer();
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return { url: `https://localhost:${server.address().port}${base}`, log, pin,
    release() { waiting.splice(0).forEach(answer => answer()); },
    close() { server.close(); } };
}

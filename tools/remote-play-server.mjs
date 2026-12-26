// Remote Play server plugin (imported by vite.config.ts, dev + preview).
//
// Three jobs, all under /__remote/*:
//
//  1. Signaling mailbox — WebRTC handshake relay between the store host(s)
//     and /remote.html viewers. Long-poll GETs (~25s) instead of WebSockets
//     keep it dependency-free. Media never touches this server.
//  2. Seed store — when the real app hosts Remote Play it pushes its media-
//     server credentials (Jellyfin or Plex) + bb_* look settings here
//     (persisted to the gitignored .remote-play-seed.json), so private
//     instances can boot the user's actual store, not just the demo.
//  3. TURN relay — an optional coturn child bound to this machine's VPN/LAN
//     address, so viewers with no direct path to the store (see startTurn)
//     still get a media route. Its credentials ride along in /__remote/status.
//  4. Instance manager (option 3: server-side rendering per visitor) — spawns
//     one headless Chromium per "private store" request, each running its own
//     StoreScene registered on the mailbox as host-<id>. Instances heartbeat
//     (/__remote/instance/beat) from src/remote-play.ts; a reaper kills any
//     with no heartbeat (crashed) or no viewers for a few minutes.
//
// Trust model matches the sibling endpoints (feedback pin, mpv): dev/preview
// server only, unauthenticated on the LAN, absent from production bundles.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as crypto from "node:crypto";
import { execSync, spawn } from "node:child_process";
import { logText } from "./server-log.mjs";

const MAX_BODY = 256 * 1024; // an SDP runs ~10-20KB
const MAX_SEED = 16 * 1024 * 1024; // settings include uploaded cover wraps, ~2MB each
const PEER_TTL_MS = 5 * 60 * 1000;
const LONG_POLL_MS = 25_000;

const CAP = Math.max(1, Number(process.env.REMOTE_PLAY_MAX_INSTANCES) || 2);
const IDLE_KILL_MS = Number(process.env.REMOTE_PLAY_IDLE_MS) || 180_000;
const BEAT_TIMEOUT_MS = 60_000; // crashed page: heartbeats stop
const BOOT_GRACE_MS = 90_000;   // full library boot can be slow — don't reap it

export function remotePlayPlugin() {
  // ── signaling mailbox ─────────────────────────────────────────────────────
  const boxes = new Map(); // peer -> { msgs, waiter, lastSeen }

  const box = (peer) => {
    let b = boxes.get(peer);
    if (!b) {
      b = { msgs: [], waiter: null, lastSeen: Date.now() };
      boxes.set(peer, b);
    }
    return b;
  };
  const json = (res, code, obj) => {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(obj));
  };
  // Release a peer's hanging long-poll with whatever is queued.
  const flush = (peer) => {
    const b = boxes.get(peer);
    if (b?.waiter && b.msgs.length) {
      const { res, timer } = b.waiter;
      clearTimeout(timer);
      b.waiter = null;
      json(res, 200, { msgs: b.msgs.splice(0) });
    }
  };
  const readBody = (req, res, cb, max = MAX_BODY) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total <= max) chunks.push(c);
    });
    req.on("end", () => {
      if (total > max) return json(res, 413, { error: "too large" });
      try {
        cb(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (err) {
        json(res, 400, { error: String(err) });
      }
    });
  };

  // ── seed store ────────────────────────────────────────────────────────────
  // REMOTE_PLAY_SEED points the seed somewhere persistent (a container's
  // volume mount); unset, it lives beside the checkout as always.
  const SEED_FILE =
    process.env.REMOTE_PLAY_SEED || path.join(process.cwd(), ".remote-play-seed.json");
  const validSeed = (s) =>
    s && typeof s === "object" && s.jellyfin_url && s.jellyfin_token ? s : null;
  let seed = null;
  try {
    seed = validSeed(JSON.parse(fs.readFileSync(SEED_FILE, "utf8")));
  } catch { /* no seed yet — instances fall back to the demo library */ }

  // The seed is a login: for this user's eyes only, and written beside the old
  // one first, so a full disk or a stopped server cannot leave half a file.
  function saveSeed(value) {
    const text = JSON.stringify(value, null, 2);
    const fresh = `${SEED_FILE}.new`;
    try {
      fs.rmSync(fresh, { force: true });
      fs.writeFileSync(fresh, text, { mode: 0o600 });
      try {
        fs.renameSync(fresh, SEED_FILE);
      } catch {
        // A single file mounted into a container cannot be replaced, only filled.
        fs.writeFileSync(SEED_FILE, text, { mode: 0o600 });
        fs.chmodSync(SEED_FILE, 0o600);
      }
    } finally {
      fs.rmSync(fresh, { force: true });
    }
  }

  // jellyfin_* carries the session for BOTH backends (shared keys); provider_kind
  // and plex_* are what tell a spawned instance which one it's speaking to —
  // without them it defaults to Jellyfin and a Plex-seeded instance fails every
  // request (see src/remote-play.ts's pushSeed, which filters the same way).
  // media_sources is the full list when a store is stocked from several servers.
  const SEED_KEY = /^(bb_|jellyfin_|jellyseerr_|romm_|plex_)/;
  const SEED_EXTRA_KEYS = new Set(["provider_kind", "media_sources"]);
  const isSeedKey = (k) => SEED_KEY.test(k) || SEED_EXTRA_KEYS.has(k);
  // Never seeded into instances: hosting flags (an instance must not become a
  // second shared host), the kiosk's rental-lockout state, and credentials
  // the app itself never persists.
  //
  // Nor the donor's RENDER MODE or their answer to the device gate. An
  // instance exists to stream the 3D canvas; inheriting "2.5D" from whoever
  // happened to donate the seed builds a DOM store with no canvas at all, so
  // it can never produce a frame and every viewer waits on it forever.
  const SEED_SKIP = new Set([
    "bb_remote_play", "bb_rental", "jellyfin_password",
    "bb_render_mode", "bb_device_gate",
  ]);

  // ── TURN relay ────────────────────────────────────────────────────────────
  //
  // STUN alone only connects peers that can already reach each other. A viewer
  // arriving over a VPN (Tailscale) loads this page fine and still ends up with
  // no usable candidate pair: browsers don't enumerate the tunnel interface, so
  // the store offers only its LAN address (unroutable for that viewer) and a
  // public srflx whose hole punch fails on exactly the hostile NATs people run
  // a VPN to escape. A relay bound to the tunnel address fixes it — both sides
  // allocate through it and the media rides the same path the page came down.
  //
  // coturn is an OPTIONAL dependency: with the binary present we run one as a
  // child (its lifetime = the store server's), without it we say so once and
  // stay STUN-only, which is the LAN-only behaviour this shipped with.
  const TURN_PORT = Number(process.env.REMOTE_PLAY_TURN_PORT) || 3478;
  const TURN_MIN_PORT = Number(process.env.REMOTE_PLAY_TURN_MIN_PORT) || 49200;
  const TURN_MAX_PORT = Number(process.env.REMOTE_PLAY_TURN_MAX_PORT) || 49260;
  const TURN_TTL_S = 12 * 3600; // credential lifetime (viewers re-read /status)
  let turn = null; // { ip, port, secret, proc }

  /**
   * Address to hand out as the relay. Prefer a tailnet address (100.64.0.0/10,
   * the CGNAT range Tailscale allocates from) — the remote-viewer case relays
   * exist for — then a real LAN address. Container bridges (172.16/12) are
   * never routable for a viewer, so they must never win.
   */
  function pickRelayIp() {
    const v4 = [];
    for (const addrs of Object.values(os.networkInterfaces())) {
      for (const a of addrs ?? []) {
        if (a.family === "IPv4" && !a.internal) v4.push(a.address);
      }
    }
    return (
      v4.find((ip) => /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) ??
      v4.find((ip) => /^(192\.168\.|10\.)/.test(ip)) ??
      v4[0] ?? null
    );
  }

  function startTurn() {
    if (turn || process.env.REMOTE_PLAY_TURN === "0") return;
    let bin = "";
    try { bin = execSync("command -v turnserver", { encoding: "utf8" }).trim(); } catch { /* not installed */ }
    if (!bin) {
      console.log("[remote-play] no turnserver binary — STUN only (off-LAN viewers may not connect; install coturn)");
      return;
    }
    const ip = process.env.REMOTE_PLAY_TURN_IP || pickRelayIp();
    if (!ip) return;
    const secret = crypto.randomBytes(24).toString("hex");
    const confPath = path.join(os.tmpdir(), `halcyon-turn-${port()}.conf`);
    fs.writeFileSync(confPath, [
      `listening-port=${TURN_PORT}`,
      `relay-ip=${ip}`,
      `min-port=${TURN_MIN_PORT}`,
      `max-port=${TURN_MAX_PORT}`,
      "fingerprint",
      "use-auth-secret",
      `static-auth-secret=${secret}`,
      "realm=halcyon-video",
      // Both ends of a private instance's stream live on THIS machine, so the
      // relay must accept peers that share its own address.
      "allow-loopback-peers",
      // Unprivileged child: everything coturn would write under /var or /run
      // has to move somewhere this user owns.
      `pidfile=${path.join(os.tmpdir(), "halcyon-turn.pid")}`,
      `userdb=${path.join(os.tmpdir(), "halcyon-turn.db")}`,
      "no-tls",
      "no-dtls",
      "no-cli",
      "simple-log",
      "log-file=stdout",
      "",
    ].join("\n"), { mode: 0o600 });
    // A server that died without its exit hook (SIGKILL, crash) leaves its relay
    // orphaned; reap the one recorded for this port before starting another.
    const childPidPath = path.join(os.tmpdir(), `halcyon-turn-${port()}.child`);
    reapStaleTurn(childPidPath, confPath);
    const proc = spawn(bin, ["-c", confPath], { stdio: ["ignore", "ignore", "pipe"] });
    try { fs.writeFileSync(childPidPath, String(proc.pid ?? ""), { mode: 0o600 }); } catch { /* best effort */ }
    proc.on("error", () => { turn = null; });
    proc.on("exit", (code) => {
      if (turn?.proc !== proc) return;
      turn = null;
      console.log(`[remote-play] turnserver exited (${code}) — back to STUN only`);
    });
    proc.stderr?.on("data", (d) => {
      const line = String(d).trim().split("\n")[0];
      if (line) console.log(`[turnserver] ${line}`);
    });
    turn = { ip, port: TURN_PORT, secret, proc };
    // These two end the server without its exit hook. Clean up, then let the
    // signal do what it would have done.
    for (const signal of ["SIGINT", "SIGHUP"]) {
      process.once(signal, () => { killAllSync(); process.kill(process.pid, signal); });
    }
    console.log(`[remote-play] TURN relay on ${ip}:${TURN_PORT} — viewers off the LAN can reach the store`);
  }

  /**
   * ICE config for both ends of a session. The TURN pair is a long-term
   * credential derived from the shared secret the coturn child was started
   * with (RFC 5766 "REST API" scheme): the username IS its expiry stamp, so
   * there is no user database and nothing minted here outlives the day.
   */
  function iceServers() {
    const list = [{ urls: "stun:stun.l.google.com:19302" }];
    if (turn) {
      const username = `${Math.floor(Date.now() / 1000) + TURN_TTL_S}:store`;
      const credential = crypto.createHmac("sha1", turn.secret).update(username).digest("base64");
      list.push({
        urls: [`turn:${turn.ip}:${turn.port}?transport=udp`, `turn:${turn.ip}:${turn.port}?transport=tcp`],
        username,
        credential,
      });
    }
    return list;
  }

  /** SIGTERM a recorded relay only if that pid is still a turnserver running our config. */
  function reapStaleTurn(childPidPath, confPath) {
    let pid = 0;
    try { pid = Number(fs.readFileSync(childPidPath, "utf8").trim()); } catch { return; }
    if (!Number.isInteger(pid) || pid <= 1) return;
    let cmdline = "";
    try { cmdline = fs.readFileSync(`/proc/${pid}/cmdline`, "utf8"); } catch { return; }
    const argv = cmdline.split("\0");
    if (!path.basename(argv[0] ?? "").startsWith("turnserver") || !argv.includes(confPath)) return;
    try { process.kill(pid, "SIGTERM"); } catch { return; }
    // Give it up to a second to free the relay port before the replacement binds.
    const tick = new Int32Array(new SharedArrayBuffer(4));
    for (let i = 0; i < 20 && fs.existsSync(`/proc/${pid}`); i++) Atomics.wait(tick, 0, 0, 50);
    console.log(`[remote-play] reaped orphaned turnserver ${pid}`);
  }

  function stopTurn() {
    const proc = turn?.proc;
    turn = null;
    try { proc?.kill("SIGTERM"); } catch { /* already gone */ }
  }

  // ── instance manager ──────────────────────────────────────────────────────
  const instances = new Map(); // id -> { id, browser, starting, createdAt, lastBeat, zeroSince }
  let httpServer = null;
  let reaper = null;
  let reapedStale = false;

  const port = () => httpServer?.address()?.port ?? 1420;
  const marker = () => `--bb-remote-instance-p${port()}`;

  function killInstance(rec, why) {
    instances.delete(rec.id);
    const b = rec.browser;
    if (b) {
      b.close().catch(() => {
        try { b.process()?.kill("SIGKILL"); } catch { /* already gone */ }
      });
    }
    console.log(`[remote-play] instance ${rec.id} closed (${why})`);
  }
  function killAll() {
    for (const rec of [...instances.values()]) killInstance(rec, "server shutdown");
    stopTurn();
  }
  function killAllSync() {
    for (const rec of instances.values()) {
      try { rec.browser?.process()?.kill("SIGKILL"); } catch { /* already gone */ }
    }
    instances.clear();
    stopTurn();
  }

  function ensureReaper() {
    if (reaper) return;
    reaper = setInterval(() => {
      const now = Date.now();
      for (const rec of [...instances.values()]) {
        if (rec.starting || now - rec.createdAt < BOOT_GRACE_MS) continue;
        if (now - rec.lastBeat > BEAT_TIMEOUT_MS) killInstance(rec, "no heartbeat");
        else if (rec.zeroSince && now - rec.zeroSince > IDLE_KILL_MS) killInstance(rec, "no viewers");
      }
    }, 15_000);
    reaper.unref?.();
  }

  // Hardware GL is what makes a private instance usable at all — a
  // software-rendered store measures ~3fps at a quarter of the resolution. So
  // ask for it explicitly, but only where a GPU is actually visible: forcing
  // ANGLE's native-EGL backend on a Linux box without one does not fall back
  // gracefully, it leaves the page with NO WebGL context whatsoever
  // ("BindToCurrentSequence failed"), and the store then never builds. That is
  // every container without a /dev/dri mapping — including all of Docker
  // Desktop, which cannot pass a GPU into its VM. Off Linux there is no
  // /dev/dri to read and Chrome's own default already picks the platform's
  // hardware backend (Metal, D3D), so we say nothing and let it.
  function glArgs() {
    if (process.platform !== "linux") return [];
    let gpu = false;
    try {
      gpu = fs.readdirSync("/dev/dri").some((f) => f.startsWith("render") || f.startsWith("card"));
    } catch { /* no /dev/dri at all */ }
    return gpu ? ["--enable-gpu", "--use-gl=angle", "--use-angle=gl-egl"] : [];
  }

  // Cached once found: this machine's browser cannot make a WebGL2 context, so
  // no instance spawned here will ever render. Without this every viewer poll
  // launches another headless Chromium that boots to nothing.
  let noWebGl = "";

  async function spawnInstance(fast) {
    // Reap browsers leaked by a previous crashed server (same recipe as
    // shot.mjs: chrome binary + our port-scoped marker argv).
    if (!reapedStale) {
      reapedStale = true;
      try { execSync(`pkill -f 'chrom.*${marker()}' 2>/dev/null || true`, { stdio: "ignore" }); } catch { /* none */ }
    }
    const id = "i" + Math.random().toString(36).slice(2, 8);
    const rec = { id, browser: null, starting: true, createdAt: Date.now(), lastBeat: Date.now(), zeroSince: Date.now() };
    instances.set(id, rec);
    try {
      const puppeteer = (await import("puppeteer")).default;
      const browser = await puppeteer.launch({
        args: [
          "--no-sandbox", "--disable-setuid-sandbox",
          // Real GPU GL where there is a GPU — a software-rendered store is
          // unusable, and the hardware encoder is what makes N simultaneous
          // streams cheap. See glArgs(): asking for it where there is none
          // costs the page WebGL entirely.
          ...glArgs(),
          // WebAudio may start without a gesture (remote input is synthetic,
          // so a gesture never "really" happens inside the instance).
          "--autoplay-policy=no-user-gesture-required",
          // Raw LAN IPs in ICE candidates: phones/TVs can't always resolve
          // the mDNS names Chrome would otherwise hide them behind.
          "--disable-features=WebRtcHideLocalIpsWithMdns",
          // Containers cap /dev/shm at 64MB, which kills the renderer once
          // texture traffic starts; route shm through /tmp instead.
          // HALCYON_CONTAINER is set by the Dockerfile.
          ...(process.env.HALCYON_CONTAINER ? ["--disable-dev-shm-usage"] : []),
          marker(),
        ],
        defaultViewport: { width: 1600, height: 900 },
      });
      rec.browser = browser;
      browser.on("disconnected", () => {
        if (instances.get(id) === rec) instances.delete(id);
      });
      const page = await browser.newPage();
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          console.error(logText(`[remote-play-instance:${id}] ${msg.text()}`));
        }
      });
      page.on("pageerror", (err) => {
        console.error(logText(`[remote-play-instance:${id}] Uncaught page error: ${err?.message || err}`));
      });
      // Preflight, on the blank page before the store loads: a browser with no
      // WebGL2 can never build the 3D scene, so this instance would boot to
      // nothing and answer every viewer "still booting" for as long as it
      // lived. One cheap probe turns that into a refusal with a reason.
      const canRender = await page.evaluate(() => {
        try {
          const gl = document.createElement("canvas").getContext("webgl2");
          if (!gl) return false;
          gl.getExtension("WEBGL_lose_context")?.loseContext();
          return true;
        } catch { return false; }
      }).catch(() => true); // probe itself broke — let the boot decide
      if (!canRender) {
        noWebGl = "This store server has no GPU available, so it can’t render a private store. "
          + "In Docker, map a GPU into the container (devices: /dev/dri) — Docker Desktop on Mac "
          + "and Windows can’t. Otherwise open the store in a browser on a machine with a display "
          + "and turn Remote Play on, and viewers will share that view.";
        console.log(`[remote-play] no WebGL2 in this browser — private instances disabled. ${noWebGl}`);
        const err = new Error(noWebGl);
        err.code = "no-webgl2";
        throw err;
      }
      if (seed) {
        await page.evaluateOnNewDocument((kv) => {
          try {
            for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, String(v));
            // bb_remote_play is deliberately NOT written here, in either
            // direction. It is already stripped from the seed (SEED_SKIP) so
            // the owner's kiosk setting can't make this instance register as
            // the shared mirror; ?remoteId= is what makes it host, as host-<id>.
            // Writing an explicit "0" used to look harmless and was the bug:
            // applyLiveSettings() replays every EXPLICITLY-SET live setting
            // once the scene is built, so the instance hosted, finished
            // booting, then switched its own stream off and left the viewer
            // stuck on "Store is still booting…". Leaving the key absent is
            // what keeps it out of that replay.
          } catch { /* storage unavailable */ }
        }, seed);
      }
      const base = `http://localhost:${port()}`;
      // Unseeded fallback: a dev checkout boots the synthetic harness; a
      // clean clone / container has no harness rig, so it boots the real
      // shell in runtime demo mode instead.
      const hasHarness = ["harness.html", "dist/harness.html"].some((f) =>
        fs.existsSync(path.join(process.cwd(), f))
      );
      const url = seed
        ? `${base}/?remoteId=${id}`
        : hasHarness
          ? `${base}/harness.html?remoteId=${id}${fast ? "&fast=1&lib=200" : ""}`
          : `${base}/?remoteId=${id}&demo=1`;
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
      rec.starting = false;
      ensureReaper();
      console.log(`[remote-play] private instance ${id} up (${seed ? "seeded library" : "demo library"})`);
      return id;
    } catch (err) {
      killInstance(rec, "spawn failed");
      throw err;
    }
  }

  // ── HTTP handler ──────────────────────────────────────────────────────────
  function handler(req, res, next) {
    const url = String(req.url ?? "");
    if (!url.startsWith("/__remote/")) return next();
    const now = Date.now();
    for (const [peer, b] of boxes) {
      if (!b.waiter && now - b.lastSeen > PEER_TTL_MS) boxes.delete(peer);
    }

    if (req.method === "GET" && url.startsWith("/__remote/poll")) {
      const peer = new URL(url, "http://x").searchParams.get("peer") ?? "";
      if (!peer) return json(res, 400, { error: "missing peer" });
      const b = box(peer);
      b.lastSeen = now;
      if (b.msgs.length) return json(res, 200, { msgs: b.msgs.splice(0) });
      // One waiter per peer: a newer poll releases the stale one empty.
      if (b.waiter) {
        clearTimeout(b.waiter.timer);
        json(b.waiter.res, 200, { msgs: [] });
      }
      const timer = setTimeout(() => {
        if (b.waiter?.res === res) {
          b.waiter = null;
          json(res, 200, { msgs: [] });
        }
      }, LONG_POLL_MS);
      b.waiter = { res, timer };
      req.on("close", () => {
        if (b.waiter?.res === res) {
          clearTimeout(b.waiter.timer);
          b.waiter = null;
        }
      });
      return;
    }

    if (req.method === "GET" && url.startsWith("/__remote/status")) {
      const host = boxes.get("host");
      const hostOnline = !!host && (!!host.waiter || now - host.lastSeen < 35_000);
      const running = [...instances.values()].length;
      return json(res, 200, {
        hostOnline,
        instances: { cap: CAP, running, seeded: !!seed },
        iceServers: iceServers(),
      });
    }

    if (req.method === "POST" && url.startsWith("/__remote/send")) {
      return readBody(req, res, (m) => {
        const to = String(m.to ?? "");
        if (!to || typeof m.type !== "string") return json(res, 400, { error: "need to/type" });
        const b = box(to);
        b.msgs.push({ from: String(m.from ?? ""), type: m.type, payload: m.payload });
        if (b.msgs.length > 64) b.msgs.splice(0, b.msgs.length - 64);
        box(String(m.from ?? "")).lastSeen = now; // sending marks presence too
        flush(to);
        return json(res, 200, {});
      });
    }

    if (req.method === "POST" && url.startsWith("/__remote/seed")) {
      return readBody(req, res, (body) => {
        if (!validSeed(body)) return json(res, 400, { error: "need jellyfin_url + jellyfin_token" });
        const clean = {};
        for (const [k, v] of Object.entries(body)) {
          if (isSeedKey(k) && !SEED_SKIP.has(k) && typeof v === "string") clean[k] = v;
        }
        seed = clean;
        try { saveSeed(clean); } catch { /* ro fs — memory-only seed */ }
        return json(res, 200, {});
      }, MAX_SEED);
    }

    if (req.method === "POST" && url.startsWith("/__remote/instance/beat")) {
      return readBody(req, res, (body) => {
        const rec = instances.get(String(body.id ?? ""));
        if (!rec) return json(res, 404, { error: "unknown instance" });
        rec.lastBeat = now;
        rec.zeroSince = Number(body.viewers) > 0 ? null : (rec.zeroSince ?? now);
        return json(res, 200, {});
      });
    }

    if (req.method === "POST" && url.startsWith("/__remote/instance")) {
      return readBody(req, res, (body) => {
        // A refreshed viewer reconnects to its still-warm store instead of
        // paying a fresh boot (id survives in sessionStorage).
        const reuse = instances.get(String(body.reuse ?? ""));
        if (reuse && !reuse.starting) {
          reuse.lastBeat = now;
          return json(res, 200, { id: reuse.id, fresh: false });
        }
        // Already known to be unable to render: answer instantly with the
        // reason rather than launching another browser that boots to nothing.
        if (noWebGl) return json(res, 503, { error: "no-webgl2", message: noWebGl });
        if (instances.size >= CAP) return json(res, 503, { error: "at capacity" });
        spawnInstance(!!body.fast)
          .then((id) => json(res, 200, { id, fresh: true }))
          .catch((err) => err?.code === "no-webgl2"
            ? json(res, 503, { error: "no-webgl2", message: err.message })
            : json(res, 500, { error: String(err) }));
      });
    }

    return json(res, 404, { error: "unknown /__remote endpoint" });
  }

  function attach(server) {
    httpServer = server.httpServer;
    server.middlewares.use(handler);
    server.httpServer?.once("close", killAll);
    // Only once the port is known — the relay's config path is port-scoped,
    // the same way the instance marker is.
    if (server.httpServer?.listening) startTurn();
    else server.httpServer?.once("listening", startTurn);
  }
  process.once("exit", killAllSync);

  return {
    name: "remote-play",
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

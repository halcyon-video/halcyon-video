import { invoke } from '@tauri-apps/api/core';
// Explicit .ts specifier: tests/version-collapse.test.ts loads this module
// under `node --test`'s type-stripping loader, which can't resolve the bare
// sibling specifier (same note as media-date-screen.ts).
import { activeMediaCutoff, movieAddedTime, titleReleasedBy } from './media-release-date.ts';
import { fetchText } from './fetch-text.ts';
import { MAX_SYNCED_VALUE_LEN } from './store-config-keys.ts';
import { HEVC_MAIN_SUPPORTED, HEVC_MAIN10_SUPPORTED } from './playback-capability.ts';
import type { Movie, MediaStreamInfo, MovieVersion, MediaPlaybackInfo, Episode, JellyfinLibrary, LibrarySummary } from './providers/media-source-provider.ts';

// The catalog shapes moved to the provider boundary (GH #32) so a second
// backend can produce them without importing this Jellyfin client. They are
// re-exported here unchanged because ~50 files import them from this module;
// each can move to the new path on its own schedule.
export type {
  Movie,
  MediaStreamInfo,
  MovieVersion,
  MediaPlaybackInfo,
  Episode,
  JellyfinLibrary,
  Title,
  TitleVersion,
  Library,
  LibrarySummary,
} from './providers/media-source-provider.ts';


export interface PublicUser {
  id: string;
  name: string;
  hasPassword: boolean;
  primaryImageTag?: string;
}

export interface HlsStreamOptions {
  /** Jellyfin MediaStream index of the audio track to transcode. */
  audioStreamIndex?: number;
  /** Jellyfin MediaStream index of the subtitle track to BURN IN (SubtitleMethod=Encode). */
  subtitleStreamIndex?: number;
  /** Video bitrate ceiling in bits/s (default 8 Mbps). */
  maxBitrate?: number;
  /** Optional resolution ceiling to pair with a lower bitrate. */
  maxWidth?: number;
  /** Absolute item position (ticks) to start the transcode at, so a seek
   *  lands on an already-offset stream instead of encoding from 0:00 and
   *  jumping client-side (which is what makes seeking a transcode slow). */
  startPositionTicks?: number;
  /** Lower-cased source video codec (MediaPlaybackInfo.videoCodec). HEVC
   *  pass-through + fMP4 segments are only requested when the source is
   *  actually HEVC — everything else stays on the battle-tested TS path. */
  sourceVideoCodec?: string;
  /** Specific MediaSource of a merged multi-version item to stream
   *  (MovieVersion.mediaSourceId). Defaults to the item id, i.e. the
   *  item's default source. */
  mediaSourceId?: string;
}

export type SubtitleDelivery =
  | { kind: 'none' }
  | { kind: 'text'; streamIndex: number }
  | { kind: 'burn-in'; streamIndex: number };

/** Explicit, instance-scoped protocol; no active-server globals or URL inference. */
export function createMediaBrowserClient(dialect: "jellyfin" | "emby") {
// Jellyfin 10.11 can disable legacy authorization, including api_key. Media
// elements cannot attach headers, so use its supported query credential on
// playlists, direct streams, subtitles and artwork. Emby keeps its own wire form.
const mediaTokenParameter = dialect === 'jellyfin' ? 'ApiKey' : 'api_key';
// randomUUID is secure-context-only; ordinary LAN HTTP pages still expose
// getRandomValues. Session ids are identifiers, never authentication secrets.
function newPlaybackSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Source identifiers are opaque in Emby (they are NOT item identifiers). Keep
// playback metadata scoped by server and credential, including concurrent users.
const playbackSources = new Map<string, string>();
const playbackSessions = new Map<string, { PlaySessionId: string; MediaSourceId?: string; PlayMethod: string }>();
function playbackKey(server: string, token: string, itemId: string): string {
  return JSON.stringify([normalizeUrl(server), token, itemId]);
}
function selectedSource(server: string, token: string, itemId: string, explicit?: string): string | undefined {
  return explicit ?? playbackSources.get(playbackKey(server, token, itemId)) ?? (dialect === 'jellyfin' ? itemId : undefined);
}
function playbackFields(server: string, token: string, itemId: string) {
  if (dialect !== 'emby') return {};
  const key = playbackKey(server, token, itemId);
  if (!playbackSessions.has(key)) playbackSessions.set(key, {
    PlaySessionId: newPlaybackSessionId(), MediaSourceId: selectedSource(server, token, itemId), PlayMethod: 'DirectPlay',
  });
  const current = playbackSessions.get(key)!;
  current.MediaSourceId ??= selectedSource(server, token, itemId);
  return current;
}

/** Audio + subtitle streams of one media source, for the player's track picker. */
function extractStreamsFromSource(source: any): MediaStreamInfo[] | undefined {
  const raw = source?.MediaStreams;
  if (!Array.isArray(raw)) return undefined;
  const streams: MediaStreamInfo[] = raw
    .filter((s: any) => (s.Type === 'Audio' || s.Type === 'Subtitle') && typeof s.Index === 'number')
    .map((s: any) => ({
      index: s.Index,
      type: s.Type,
      language: s.Language || undefined,
      displayTitle: s.DisplayTitle || undefined,
      codec: s.Codec || undefined,
      isDefault: !!s.IsDefault,
      channels: (s.Type === 'Audio' && typeof s.Channels === 'number') ? s.Channels : undefined,
    }));
  return streams.length > 0 ? streams : undefined;
}

/** Audio + subtitle streams of an item's first media source. */
function extractMediaStreams(item: any): MediaStreamInfo[] | undefined {
  return extractStreamsFromSource(item.MediaSources?.[0]);
}

/** Container/codec info of one media source — see MediaPlaybackInfo. */
function extractPlaybackInfoFromSource(source: any): MediaPlaybackInfo | undefined {
  if (!source) return undefined;
  const streams: any[] = Array.isArray(source.MediaStreams) ? source.MediaStreams : [];
  const video = streams.find((s) => s.Type === 'Video');
  const videoCodec = typeof video?.Codec === 'string' ? video.Codec : undefined;
  const audioCodecs = streams
    .filter((s) => s.Type === 'Audio' && typeof s.Codec === 'string')
    .map((s) => String(s.Codec).toLowerCase());
  return {
    container: typeof source.Container === 'string' ? source.Container.toLowerCase() : undefined,
    videoCodec: typeof videoCodec === 'string' ? videoCodec.toLowerCase() : undefined,
    audioCodecs,
    width: typeof video?.Width === 'number' ? video.Width : undefined,
    height: typeof video?.Height === 'number' ? video.Height : undefined,
    aspectRatio: typeof video?.AspectRatio === 'string' ? video.AspectRatio : undefined,
    videoRange: typeof video?.VideoRange === 'string' ? video.VideoRange : undefined,
  };
}

/** Container/codec info of an item's first media source. */
function extractPlaybackInfo(item: any, server: string, token: string): MediaPlaybackInfo | undefined {
  if (item.MediaSources?.[0]?.Id) playbackSources.set(playbackKey(server, token, item.Id), item.MediaSources[0].Id);
  return extractPlaybackInfoFromSource(item.MediaSources?.[0]);
}

/**
 * Lightweight liveness/auth check for a stored token (issue #16). A 24/7 box
 * that has sat idle for days may hold a token the server has since expired or
 * rotated. `GET /Users/Me` returns 200 for a valid token and 401 otherwise, so
 * this both proves the server is reachable and that the token still authorizes.
 * Resolves true on a clean success; resolves false ONLY when the server
 * definitively rejected the token (HTTP 401/403). Anything else — network
 * blip, timeout, 5xx — throws, so callers can tell "token is stale" apart from
 * "server unreachable" and never tear down a session over a transient failure
 * (issue #125).
 */
async function validateToken(jellyfinUrl: string, token: string): Promise<boolean> {
  if (!jellyfinUrl || !token) return false;
  try {
    const url = normalizeUrl(jellyfinUrl);
    await jellyfinRequest("GET", `${url}/${dialect === "emby" ? "System/Info" : "Users/Me"}`, undefined, token);
    return true;
  } catch (e) {
    // Both transports surface HTTP failures as "HTTP error <status>: ..."
    // (browser fetch path below; Tauri jellyfin_request in src-tauri/lib.rs).
    const msg = e instanceof Error ? e.message : String(e);
    if (/^HTTP error (401|403):/.test(msg)) return false;
    throw e;
  }
}

// Who we say we are. Jellyfin keys its session/device bookkeeping off these
// four fields, so they belong on EVERY authenticated call, not just the ones
// that report playback — see buildAuthorization.
//
// The DeviceId is PER INSTALL, and has to be. It used to be the constant
// 'halcyon-htpc-device', baked into every copy of the app — so the kiosk, a
// laptop, a Remote Play instance and any second clone all presented themselves
// to Jellyfin as the SAME device. Jellyfin treats a device as one seat: signing
// in from the second one retires the first one's token, and the first machine
// discovers this the next time it tries to play something, by being thrown back
// to the login screen (owner report 2026-08-12 — "I was using it on another
// laptop at the same time"). Handing each install its own id is what stops the
// two from evicting each other. It matters more now than it did, because every
// authenticated request carries this identity, not just the playback reports.
//
// Generated once and persisted. Installs that predate this get a fresh id on
// next boot — a one-off, which costs a new (and from here on, stable) device
// row in Jellyfin's dashboard.
const DEVICE_ID_KEY = `${dialect}_device_id`;

/** Fallback for a DOM-less caller (unit tests, tooling) — never persisted. */
const FALLBACK_DEVICE_ID = 'halcyon-htpc-device';

function jellyfinDeviceId(): string {
  if (typeof localStorage === 'undefined') return FALLBACK_DEVICE_ID;
  try {
    const saved = localStorage.getItem(DEVICE_ID_KEY);
    if (saved) return saved;
    const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const id = `halcyon-${rand}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    // Private-mode / quota failures must not take authentication down with
    // them: fall back to the old shared id rather than throwing.
    return FALLBACK_DEVICE_ID;
  }
}

/** The credential's identity half, resolved fresh so it picks up the stored id. */
function clientIdentity(): string {
  return `${dialect === "emby" ? "Emby" : "MediaBrowser"} Client="Halcyon Video", Device="HTPC", DeviceId="${jellyfinDeviceId()}", Version="0.1.0"`;
}

/**
 * The one authentication header Jellyfin wants:
 *
 *   Authorization: MediaBrowser Client="…", Device="…", DeviceId="…", Version="…", Token="…"
 *
 * Not `X-Emby-Authorization` + `X-MediaBrowser-Token`, which is the Emby
 * compatibility surface Jellyfin inherited and has been unwinding since 10.9
 * (GH #53). Both names still answer on 10.x, so this is a forward-compat
 * change, not a bug fix — nothing is broken today.
 *
 * Callers pass a client string, a token, or both; the token-only ones used to
 * send no identity at all, which left the server guessing at the device. Every
 * authenticated request now carries the full credential.
 */
function buildAuthorization(clientString?: string, token?: string): string | undefined {
  if (!clientString && !token) return undefined;
  const identity = clientString || clientIdentity();
  return token ? `${identity}, Token="${token}"` : identity;
}

async function jellyfinRequest(
  method: string,
  url: string,
  authHeader?: string,
  token?: string,
  body?: string
): Promise<string> {
  const hasTauri = typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__ !== undefined;
  if (hasTauri) {
    // The Rust side (src-tauri/src/lib.rs jellyfin_request) sets the header —
    // hand it the composed credential rather than the two legacy halves.
    return await invoke<string>("jellyfin_request", {
      method,
      url,
      authHeader: dialect === "emby" ? (authHeader || clientIdentity()) : buildAuthorization(authHeader, token),
      token: dialect === "emby" ? token : undefined,
      dialect,
      body
    });
  } else {
    const headers: Record<string, string> = {
      "Content-Type": "application/json"
    };
    const authorization = dialect === "emby" ? (authHeader || clientIdentity()) : buildAuthorization(authHeader, token);
    if (authorization) {
      headers[dialect === "emby" ? "X-Emby-Authorization" : "Authorization"] = authorization;
      if (dialect === "emby" && token) headers["X-Emby-Token"] = token;
    }

    try {
      const { response, text } = await fetchText(url, { method, headers, body: body || undefined }, 60_000);
      if (!response.ok) {
        throw new Error(`HTTP error ${response.status}: ${dialect === "emby" ? "Media server request failed" : text}`);
      }
      return text;
    } catch (e: any) {
      if (e.name === 'AbortError') {
        throw new Error("Media server request timed out after 60 seconds");
      }
      throw e;
    }
  }
}

function normalizeUrl(url: string): string {
  let cleaned = (url || '').trim().replace(/\/+$/, "");
  if (!cleaned || /^https?:$/i.test(cleaned)) return '';
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `http://${cleaned}`;
  }
  // The configured address is the API base, including any reverse-proxy path.
  // Emby also serves root routes; inventing an /emby suffix can escape the
  // proxy's mapping. Keep an explicitly supplied /emby path unchanged.
  return cleaned;
}

async function authenticateUser(
  jellyfinUrl: string,
  username: string,
  password?: string
): Promise<{ accessToken: string; userId: string; userName: string }> {
  const url = normalizeUrl(jellyfinUrl);
  
  try {
    const responseStr = await jellyfinRequest(
      "POST",
      `${url}/Users/AuthenticateByName`,
      clientIdentity(),
      undefined,
      JSON.stringify({
        Username: username,
        Pw: password || ""
      })
    );

    let authData;
    try {
      authData = JSON.parse(responseStr);
    } catch (e) {
      throw new Error(responseStr || "Authentication returned invalid response.");
    }

    if (!authData.AccessToken || !authData.User || !authData.User.Id) {
      throw new Error("Invalid response payload from media server.");
    }

    return {
      accessToken: authData.AccessToken,
      userId: authData.User.Id,
      userName: authData.User.Name
    };
  } catch (error: any) {
    const msg = error?.message ?? (typeof error === 'string' ? error : String(error));
    throw new Error(msg || "Failed to authenticate with media server.");
  }
}



/**
 * Hits Jellyfin's public user list (`/Users/Public`), the same endpoint
 * Jellyfin's own "select user" screen uses -- no auth required. Some
 * servers disable this endpoint (LDAP-only setups, admin lockdown, etc.);
 * callers should treat a thrown error or an empty array as "fall back to
 * the classic single-login form."
 */
async function fetchPublicUsers(jellyfinUrl: string): Promise<PublicUser[]> {
  const url = normalizeUrl(jellyfinUrl);
  const responseStr = await jellyfinRequest("GET", `${url}/Users/Public`);

  let data: any;
  try {
    data = JSON.parse(responseStr);
  } catch (e) {
    throw new Error(responseStr || "Public user list returned an invalid response.");
  }

  if (!Array.isArray(data)) return [];
  return data
    .map((u: any) => ({
      id: u.Id as string,
      name: u.Name as string,
      hasPassword: !!u.HasPassword,
      primaryImageTag: u.PrimaryImageTag || undefined,
    }))
    .filter((u) => !!u.id && !!u.name);
}

/** Jellyfin avatar image URL for a public user, or null if they have none set. */
/**
 * Item artwork (poster / backdrop / person portrait) — the ONE place an
 * Images/ URL is assembled for a catalog item. The sync paths, the collection
 * walk and the episode list all route through here, so a change to the wire
 * shape (a token rotation, an api_key -> header move) is a one-line change
 * rather than a hunt through ten string literals.
 *
 * Nothing outside this module should build one of these: a second copy of URL
 * logic living in a fixture is how ambient-tvs.ts ended up hand-rolling its
 * own HLS URL. Callers past the boundary ask the provider
 * (MediaSourceProvider.buildArtworkUrl) instead.
 *
 * Cache note: the store's texture caches key on item id, never on the URL this
 * returns, so changing the shape here does not invalidate cached poster art.
 */
function buildItemImageUrl(
  jellyfinUrl: string,
  token: string,
  itemId: string,
  kind: 'poster' | 'backdrop' | 'person' | 'logo',
  maxWidth?: number
): string {
  const url = normalizeUrl(jellyfinUrl);
  const path = kind === 'backdrop' ? 'Images/Backdrop/0' : kind === 'logo' ? 'Images/Logo' : 'Images/Primary';
  const width = maxWidth ? `&maxWidth=${maxWidth}` : '';
  return `${url}/Items/${itemId}/${path}?${mediaTokenParameter}=${encodeURIComponent(token)}${width}${kind === 'logo' ? '&format=png' : ''}`;
}

function buildUserAvatarUrl(jellyfinUrl: string, userId: string, primaryImageTag?: string): string | null {
  if (!primaryImageTag) return null;
  const url = normalizeUrl(jellyfinUrl);
  return `${url}/Users/${userId}/Images/Primary?tag=${encodeURIComponent(primaryImageTag)}&quality=90`;
}

function checkIs4k(item: any): boolean {
  if (item.Width && item.Width >= 3840) return true;
  if (item.Height && item.Height >= 2160) return true;

  if (item.MediaSources && Array.isArray(item.MediaSources)) {
    for (const source of item.MediaSources) {
      if (source.MediaStreams && Array.isArray(source.MediaStreams)) {
        for (const stream of source.MediaStreams) {
          if (stream.Type === 'Video') {
            if (stream.Width && stream.Width >= 3840) return true;
            if (stream.Height && stream.Height >= 2160) return true;
          }
        }
      }
    }
  }

  const title = item.Name || '';
  const path = item.Path || '';
  const regex = /\b(4k|2160p)\b/i;
  if (regex.test(title) || regex.test(path)) return true;

  return false;
}

// ─── Quality versions (4K / 1080p) ───────────────────────────────────────────

/** Human file size for version labels ("54.4 GB"). */
function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

/** Resolution bucket name — width AND height checked so scope (1920x800) and
 *  4:3 (1440x1080) content both land in the right bucket. */
function qualityTag(width?: number, height?: number): string | undefined {
  const w = width ?? 0;
  const h = height ?? 0;
  if (w >= 3200 || h >= 2000) return "4K";
  if (w >= 1800 || h >= 1030) return "1080p";
  if (w >= 1150 || h >= 690) return "720p";
  if (w > 0 || h > 0) return "SD";
  return undefined;
}

/** One MovieVersion per MediaSource of a catalog item (best-first sorting and
 *  the 2+-only pruning happen later, in finalizeVersions). Exported for unit
 *  tests only. */
function buildItemVersions(item: any): MovieVersion[] {
  const sources: any[] = Array.isArray(item.MediaSources) && item.MediaSources.length > 0
    ? item.MediaSources
    : [null];
  return sources.map((source): MovieVersion => {
    const streams: any[] = Array.isArray(source?.MediaStreams) ? source.MediaStreams : [];
    const video = streams.find((s) => s.Type === "Video");
    // Item-level Width/Height only describe the DEFAULT source — never borrow
    // them for a sibling source of a merged item.
    const width: number | undefined =
      typeof video?.Width === "number" ? video.Width
      : (sources.length === 1 && typeof item.Width === "number" ? item.Width : undefined);
    const height: number | undefined =
      typeof video?.Height === "number" ? video.Height
      : (sources.length === 1 && typeof item.Height === "number" ? item.Height : undefined);
    const path: string = source?.Path || item.Path || "";
    const is4k = (width ?? 0) >= 3840 || (height ?? 0) >= 2160 || /\b(4k|2160p)\b/i.test(path);
    const tag = is4k ? "4K" : qualityTag(width, height);
    const range = typeof video?.VideoRange === "string" && /hdr|dovi|dolby/i.test(video.VideoRange) ? "HDR" : undefined;
    const codec = typeof video?.Codec === "string" ? video.Codec.toUpperCase() : undefined;
    const size = typeof source?.Size === "number" && source.Size > 0 ? formatBytes(source.Size) : undefined;
    const label =
      [tag, range, codec, size].filter(Boolean).join(" · ") ||
      source?.Name || "Original";
    return {
      itemId: item.Id,
      // MediaSourceId only matters (and only differs from the item id) on a
      // merged multi-source item — a single-source item streams by item id.
      mediaSourceId: sources.length > 1 && source?.Id ? source.Id : undefined,
      label,
      is4k,
      width,
      height,
      localPath: path || undefined,
      mediaStreams: extractStreamsFromSource(source),
      mediaPlaybackInfo: extractPlaybackInfoFromSource(source),
    };
  });
}

// Trailing resolution/format markers stripped when matching duplicate items of
// the same film ("Heat (4K)" and "Heat" are one movie). Only quality markers —
// cut markers (Extended, Director's Cut) are left alone: those are genuinely
// different films content-wise and keep their own shelf box.
const RES_MARKER_RE =
  /[\s\-–·]*[[({]?\s*\b(4k|uhd|2160p|1440p|1080[pi]|720p|480p|576p|hdr10\+?|hdr|dolby\s*vision|dv|remux|blu-?ray|web-?(dl|rip)|x26[45]|h\.?26[45]|hevc|av1)\b\s*[\])}]?\s*$/i;

function versionGroupKey(m: Movie): string {
  let t = m.title.toLowerCase().trim();
  for (;;) {
    const stripped = t.replace(RES_MARKER_RE, "").trim();
    if (stripped === t || stripped.length === 0) break;
    t = stripped;
  }
  return `${t}|${m.year}`;
}

/** Best-first version order: bigger frame wins; 16:9-normalized so a width-only
 *  entry still ranks against a height-only one. */
function versionRank(v: MovieVersion): number {
  return Math.max(v.width ?? 0, ((v.height ?? 0) * 16) / 9, v.is4k ? 3840 : 0);
}

/** Sort/dedupe a movie's accumulated versions; below 2 real choices the array
 *  is dropped entirely so single-file movies stay exactly as before. */
function finalizeVersions(m: Movie): void {
  if (!m.versions || m.versions.length < 2) {
    m.versions = undefined;
    return;
  }
  const seen = new Set<string>();
  const versions = m.versions.filter((v) => {
    const key = `${v.itemId}|${v.mediaSourceId ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (versions.length < 2) {
    m.versions = undefined;
    return;
  }
  versions.sort((a, b) => versionRank(b) - versionRank(a));
  m.versions = versions;
  // The single remaining box advertises the best available quality.
  if (versions.some((v) => v.is4k)) m.is4k = true;
}

/**
 * Collapse duplicate entries of the same film (same normalized title + year)
 * into ONE shelf box carrying every quality as a Movie.version — the fix for
 * a 4K and a 1080p rip of one movie standing side by side on the shelf. The
 * first-seen entry keeps the shelf spot and its metadata/poster; extra
 * entries contribute their versions and disappear from the catalog. Series,
 * games, and synthesized (discovery/coming-soon) entries never collapse.
 * Exported for unit tests only.
 */
function collapseDuplicateVersions(movies: Movie[], context: string): Movie[] {
  const byKey = new Map<string, Movie>();
  const out: Movie[] = [];
  let collapsed = 0;
  for (const m of movies) {
    if (m.isSeries || m.game || m.discovery || m.comingSoon || m.collectionGap) {
      out.push(m);
      continue;
    }
    const prior = byKey.get(versionGroupKey(m));
    if (!prior) {
      byKey.set(versionGroupKey(m), m);
      out.push(m);
      continue;
    }
    // Keep the shelf identity and poster, but count the newest actual import.
    if (movieAddedTime(m, -Infinity) > movieAddedTime(prior, -Infinity)) prior.dateCreated = m.dateCreated;
    prior.versions = [...(prior.versions ?? []), ...(m.versions ?? [])];
    collapsed++;
  }
  for (const m of out) finalizeVersions(m);
  if (collapsed > 0) {
    console.info(`[Media server] ${context}: collapsed ${collapsed} duplicate quality version(s) into their main title.`);
  }
  return out;
}

// Item types ingested as shelf titles. "Video" covers Jellyfin's
// generic-video classification (OVAs, one-off specials, home-video-ish rips,
// hard-to-categorize films — common in mixed libraries); those items render
// and play exactly like a Movie (poster + playback both key off item.Id).
// Standalone Episode items with no parent Series are deliberately NOT
// requested: pulling Episode recursively would download every episode of
// every series in the library just to keep the rare orphan.
const CATALOG_ITEM_TYPES = "Movie,Series,Video";

/**
 * Drop non-feature items from a catalog query and log what was skipped.
 * Jellyfin marks trailers/theme videos/other extras with a non-null ExtraType
 * (they also live under a parent's Special Features, but ExtraType is the
 * reliable flag on the item itself) — without this, adding "Video" to
 * IncludeItemTypes would put trailers on the shelves. Anything with an
 * unexpected Type is dropped too (defensive; the server-side IncludeItemTypes
 * filter should prevent it). The console.info summary makes future
 * missing-content gaps diagnosable from the log.
 */
function filterCatalogItems(items: any[], context: string): any[] {
  const skipped = new Map<string, number>();
  const kept = items.filter((item: any) => {
    let reason: string | null = null;
    if (item.ExtraType) {
      reason = `${item.Type || "Unknown"}/ExtraType=${item.ExtraType}`;
    } else if (item.Type !== "Movie" && item.Type !== "Series" && item.Type !== "Video") {
      reason = String(item.Type || "Unknown");
    }
    if (reason) {
      skipped.set(reason, (skipped.get(reason) ?? 0) + 1);
      return false;
    }
    return true;
  });
  if (skipped.size > 0) {
    const parts = Array.from(skipped, ([k, n]) => `${n}x ${k}`).join(", ");
    console.info(`[Media server] ${context}: skipped ${items.length - kept.length} item(s) by type: ${parts}`);
  }
  return kept;
}

// Page size for catalog Items queries (issue #124). With People + MediaSources
// in Fields, a whole-library response can run tens of megabytes, and a single
// JSON.parse of that stalls the main thread (boot-escape input, boot overlay)
// for hundreds of ms per library at every boot. Paging keeps each parse small,
// and the awaited network fetch between pages naturally yields the event loop
// back to input/paint — no worker or idle-callback machinery needed.
const CATALOG_PAGE_SIZE = 500;

/**
 * Fetch every item of a catalog Items query in CATALOG_PAGE_SIZE chunks.
 * `itemsUrl` must already carry its query string; StartIndex/Limit plus a
 * stable SortBy (required for consistent pagination — shelves re-sort anyway,
 * see store-plan's shelfTitleCompare; episodes ask for theirs) are appended here. Throws on
 * an unparseable page; callers keep their existing error handling.
 */
// Liveness tap for the paged catalog walk. Every library sync fans out into
// many concurrent pagers, so "a page came back" is the only honest signal that
// the server is still answering -- a per-library tick would fire once for all
// of them and then go quiet for the whole long tail. Set for the duration of a
// sync by fetchJellyfinLibrariesAndMovies; concurrent pagers all feed the same
// listener, which is exactly the semantics a stall watchdog wants.
let pageProgressTick: (() => void) | null = null;

// How long to wait before asking again for a page that got lost. A library sync
// makes hundreds of requests, often on wifi, against a server that is also
// scanning or transcoding; without this a single dropped one lost the whole
// library it belonged to. Refusals (4xx) and our own 60 s timeout are final:
// neither gets better by repeating it.
const PAGE_RETRY_DELAYS_MS = [500, 2000];

async function requestPage(url: string, token: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await jellyfinRequest("GET", url, undefined, token);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      const final = /timed out/.test(msg) || /^HTTP error 4(?!08|29)/.test(msg);
      if (final || attempt >= PAGE_RETRY_DELAYS_MS.length) throw e;
      await new Promise((resolve) => setTimeout(resolve, PAGE_RETRY_DELAYS_MS[attempt]));
    }
  }
}

// Pages asked for at once when the first one says how many there are. One after
// the other, a library of 15,000 waits for thirty answers in a row. Three leave
// the browser connections for the other libraries, and the server its breath.
const PAGES_AT_ONCE = 3;

async function fetchItemsPaged(itemsUrl: string, token: string, sortBy = 'SortName'): Promise<any[]> {
  const items: any[] = [];
  const ask = (start: number) => requestPage(
    `${itemsUrl}&SortBy=${sortBy}&SortOrder=Ascending&StartIndex=${start}&Limit=${CATALOG_PAGE_SIZE}`, token);
  // Asked for ahead, by where they start. Read strictly in order below: a page
  // that comes back short moves the start of the next, and what was asked for
  // beyond it is left unread.
  const ahead = new Map<number, Promise<string>>();
  let expected = 0;
  for (;;) {
    for (let i = 0; i < PAGES_AT_ONCE; i++) {
      const start = items.length + i * CATALOG_PAGE_SIZE;
      if ((i > 0 && start >= expected) || ahead.has(start)) continue;
      const page = ask(start);
      page.catch(() => {}); // reported when its turn comes
      ahead.set(start, page);
    }
    const responseStr = await ahead.get(items.length)!;
    ahead.delete(items.length);

    let pageData: any;
    try {
      pageData = JSON.parse(responseStr);
    } catch (e) {
      throw new Error(responseStr || "Jellyfin items API returned invalid response.");
    }

    if (!Array.isArray(pageData.Items)) throw new Error("Media server returned an invalid items page");
    const pageItems: any[] = pageData.Items;
    for (const item of pageItems) items.push(item);
    pageProgressTick?.();

    const total = typeof pageData.TotalRecordCount === "number" ? pageData.TotalRecordCount : Infinity;
    expected = Number.isFinite(total) ? total : 0;
    // Empty-page guard keeps a server that under-reports pages from spinning forever.
    if (pageItems.length === 0 || items.length >= total || (total === Infinity && pageItems.length < CATALOG_PAGE_SIZE)) break;
  }
  return items;
}

async function fetchMediaCatalog(
  jellyfinUrl: string,
  token: string,
  userId: string
): Promise<{ movies: Movie[] }> {
  if (!token || !jellyfinUrl || !userId) {
    throw new Error("Missing connection credentials.");
  }

  const url = normalizeUrl(jellyfinUrl);
  console.log(`[Media server] Attempting to connect to ${url} for user ${userId}...`);

  try {
    // Series are excluded here on purpose: this global fallback has no
    // per-library context, and the store's series flow (episode boxsets)
    // is driven by the per-library sync in fetchJellyfinLibrariesAndMovies.
    const rawItems = await fetchItemsPaged(
      `${url}/Users/${userId}/Items?IncludeItemTypes=Movie,Video&Recursive=true&Fields=Path,Overview,Genres,ProductionYear,PremiereDate,RunTimeTicks,OfficialRating,DateCreated,Width,Height,MediaSources,CommunityRating,CriticRating,People,BackdropImageTags,Studios,PrimaryImageAspectRatio,ExtraType,ProviderIds,UserData`,
      token
    );
    const items = filterCatalogItems(rawItems, "global catalog");

    if (items.length === 0) {
      throw new Error("Connection succeeded, but no movies were found in your Jellyfin library.");
    }

    // Map Jellyfin items to our Movie model
    const movies: Movie[] = items.map((item: any) => {
      // Jellyfin duration is in ticks (1 tick = 10,000,000 second ticks)
      const ticks = item.RunTimeTicks || 0;
      const durationMin = Math.round(ticks / 10000000 / 60);
      
      return {
        id: item.Id,
        title: item.Name,
        year: item.ProductionYear || 2000,
        premiereDate: item.PremiereDate || undefined,
        duration: durationMin > 0 ? `${durationMin}m` : "N/A",
        rating: item.OfficialRating || "NR",
        overview: item.Overview || "No description available.",
        director: item.People?.find((p: any) => p.Type === "Director")?.Name || "Unknown Director",
        actors: (item.People || []).filter((p: any) => p.Type === "Actor" && p.Name).slice(0, 5).map((p: any) => p.Name),
        castPeople: (item.People || [])
          .filter((p: any) => p.Type === "Actor" && p.Name && p.Id)
          .slice(0, 5)
          .map((p: any) => ({
            id: p.Id,
            name: p.Name,
            imageUrl: p.PrimaryImageTag ? buildItemImageUrl(url, token, p.Id, 'person') : undefined,
          })),
        genres: item.Genres || [],
        localPath: item.Path || '',
        posterUrl: buildItemImageUrl(url, token, item.Id, 'poster'),
        backdropUrl: item.BackdropImageTags && item.BackdropImageTags.length > 0 ? buildItemImageUrl(url, token, item.Id, 'backdrop') : undefined,
        titleLogoUrl: item.ImageTags?.Logo ? `${buildItemImageUrl(url, token, item.Id, 'logo', 1024)}&tag=${encodeURIComponent(item.ImageTags.Logo)}` : undefined,
        dateCreated: item.DateCreated || "",
        is4k: checkIs4k(item),
        communityRating: typeof item.CommunityRating === 'number' ? item.CommunityRating : undefined,
        criticRating: typeof item.CriticRating === 'number' ? item.CriticRating : undefined,
        studios: (item.Studios || []).map((s: any) => s.Name || s),
        mediaStreams: extractMediaStreams(item),
        mediaPlaybackInfo: extractPlaybackInfo(item, url, token),
        primaryImageAspectRatio: (typeof item.PrimaryImageAspectRatio === 'number' && item.PrimaryImageAspectRatio > 0) ? item.PrimaryImageAspectRatio : undefined,
        versions: buildItemVersions(item),
        tmdbId: extractTmdbId(item),
        runTimeTicks: item.RunTimeTicks || undefined,
        ...extractWatchState(item),
      };
    });
    const collapsedMovies = collapseDuplicateVersions(movies, "global catalog");

    console.log(`[Media server] Successfully synced ${collapsedMovies.length} titles.`);
    return { movies: collapsedMovies };
  } catch (error: any) {
    console.error("[Media server] Failed to sync metadata:", error);
    throw new Error(error.message || "Failed to connect to Jellyfin server.");
  }
}

/**
 * movieId -> collection (BoxSet) name for every collection the user can see.
 * Collections are native Jellyfin (created by hand or by the per-library
 * "Automatically add movies to collections" option); items don't carry their
 * membership in list queries, so each BoxSet's children are walked once here.
 * A movie in several collections keeps the first one seen — one shelf spot.
 */
/**
 * Artwork for the collections that survived the version-pair filter, keyed by
 * collection name (the same key `Movie.collectionName` carries). Populated by
 * fetchCollectionMembership; read by the four-sided collection displays to
 * build their signage. Empty when running against the synthetic harness
 * library, in which case the signs fall back to a member title's backdrop.
 */
const collectionArt = new Map<string, { posterUrl?: string; backdropUrl?: string }>();

/**
 * Collection name -> TMDB *collection* id, harvested from each BoxSet's
 * ProviderIds during the same membership sync. This is the only bridge from a
 * Jellyfin BoxSet (which knows only what's on disk) to the collection's full
 * member list, so it's what lets fetchCollectionGaps work out which entries
 * are missing. Empty for BoxSets the user assembled by hand (no TmdbCollection
 * id) and in the synthetic harness library — those collections simply show no
 * gaps.
 */
const collectionTmdbIds = new Map<string, number>();

/**
 * Counts from the last membership sync, for the boot console's collection-gap
 * status line. jellyfin.ts can't call main.ts's logToConsole (circular), so it
 * records what it saw and main.ts does the talking.
 */
const collectionSyncStats = { boxSets: 0, scraped: 0, rejectedVersionPairs: 0 };

async function fetchCollectionMembership(
  url: string,
  token: string,
  userId: string
): Promise<Map<string, string>> {
  const membership = new Map<string, string>();
  collectionArt.clear();
  collectionTmdbIds.clear();
  let rejected = 0;
  // ProviderIds carries TmdbCollection — the id of the collection on TMDB,
  // which is how fetchCollectionGaps learns the full member list (Jellyfin
  // only ever reports the members you already have).
  const boxSets = await fetchItemsPaged(
    `${url}/Users/${userId}/Items?IncludeItemTypes=BoxSet&Recursive=true&Fields=ProviderIds`,
    token
  );
  await Promise.all(
    boxSets.map(async (set: any) => {
      if (!set?.Id || !set?.Name) return;
      const children = await fetchItemsPaged(
        `${url}/Users/${userId}/Items?ParentId=${set.Id}&Recursive=true`,
        token
      );
      // Jellyfin auto-creates a BoxSet whenever ONE movie has two versions on
      // disk (a 1080p file and a 4K file), so a large share of "collections"
      // are really the same title twice. Count DISTINCT titles, not children,
      // and drop anything that isn't at least two genuinely different movies —
      // otherwise the store's collection displays fill with fake one-title sets.
      const distinctTitles = new Set<string>();
      for (const child of children) {
        if (!child?.Id) continue;
        distinctTitles.add(`${(child.Name || '').trim().toLowerCase()}|${child.ProductionYear ?? ''}`);
      }

      // Scraped sets carry TmdbCollection; hand-assembled ones carry nothing,
      // and those simply never show gaps (we can't know what "complete" means
      // for a collection the user invented).
      const providerIds = set.ProviderIds || {};
      const rawTmdb = providerIds.TmdbCollection ?? providerIds.tmdbcollection;
      const tmdbCollectionId = Number(rawTmdb);
      const scraped = Number.isFinite(tmdbCollectionId) && tmdbCollectionId > 0;

      // The version-pair heuristic below can't tell "one movie, two files"
      // from "a real collection you own one film of" — and the second is the
      // MOST incomplete a collection can be, exactly what gap cases exist to
      // show. A version pair carries the movie's own Tmdb id, never a
      // TmdbCollection one, so a scraped set is provably a real collection
      // and keeps its place no matter how little of it is on the shelf.
      if (distinctTitles.size < 2 && !scraped) { rejected++; return; }

      // A real collection carries its own artwork in Jellyfin — the signage
      // uses the backdrop as the card with the poster inset, so keep both.
      collectionArt.set(set.Name, {
        posterUrl: set.ImageTags?.Primary
          ? buildItemImageUrl(url, token, set.Id, 'poster')
          : undefined,
        backdropUrl: set.BackdropImageTags && set.BackdropImageTags.length > 0
          ? buildItemImageUrl(url, token, set.Id, 'backdrop')
          : undefined,
      });

      if (scraped) collectionTmdbIds.set(set.Name, tmdbCollectionId);

      for (const child of children) {
        if (child?.Id && !membership.has(child.Id)) membership.set(child.Id, set.Name);
      }
    })
  );
  if (rejected > 0) {
    console.log(`[Media server] Ignored ${rejected} single-title BoxSet(s) (version pairs, not real collections).`);
  }
  collectionSyncStats.boxSets = boxSets.length;
  collectionSyncStats.scraped = collectionTmdbIds.size;
  collectionSyncStats.rejectedVersionPairs = rejected;
  return membership;
}

/**
 * TMDB id off a synced item's ProviderIds. Until this existed, `Movie.tmdbId`
 * was only ever set on titles synthesized FROM Jellyseerr — so nothing in the
 * library could be looked up on TMDB, which is what "films like this one" and
 * the collection-gap join both need. Absent for anything Jellyfin matched by
 * another provider (or not at all).
 */
function extractTmdbId(item: any): number | undefined {
  const raw = item?.ProviderIds?.Tmdb ?? item?.ProviderIds?.tmdb;
  const id = Number(raw);
  return Number.isFinite(id) && id > 0 ? id : undefined;
}

/** This user's watch state off UserData (requested via Fields=UserData). */
function extractWatchState(
  item: any
): Pick<Movie, 'played' | 'playCount' | 'lastPlayedDate' | 'resumePositionTicks'> {
  const ud = item?.UserData;
  if (!ud) return {};
  return {
    played: ud.Played === true || undefined,
    playCount: typeof ud.PlayCount === 'number' && ud.PlayCount > 0 ? ud.PlayCount : undefined,
    lastPlayedDate: typeof ud.LastPlayedDate === 'string' && ud.LastPlayedDate ? ud.LastPlayedDate : undefined,
    resumePositionTicks:
      typeof ud.PlaybackPositionTicks === 'number' && ud.PlaybackPositionTicks > 0
        ? ud.PlaybackPositionTicks
        : undefined,
  };
}

/** Tag every synced movie with its collection name. Failure is non-fatal by
 *  design: the shelves simply stay plain-alphabetical without the tags. */
async function applyCollectionMembership(
  libraries: JellyfinLibrary[],
  url: string,
  token: string,
  userId: string
): Promise<void> {
  try {
    const membership = await fetchCollectionMembership(url, token, userId);
    if (membership.size === 0) return;
    let tagged = 0;
    for (const lib of libraries) {
      for (const m of lib.movies) {
        const name = membership.get(m.id);
        if (name) {
          m.collectionName = name;
          tagged++;
        }
      }
    }
    console.log(`[Media server] Tagged ${tagged} titles from ${membership.size} collection memberships.`);
  } catch (err) {
    console.warn("[Media server] Collection (BoxSet) sync failed — shelves stay alphabetical:", err);
  }
}

/**
 * The user's video-capable views: one Views call + the non-video blocklist,
 * shared by the full catalog sync below and the names-only listing the
 * first-run setup terminal shows (#41).
 *
 * The filter is a BLOCKLIST on purpose: mixed movies-and-shows libraries have
 * reported their CollectionType as "mixed", "unknown", "folders", or nothing
 * at all depending on server version, so allowlisting known values kept
 * dropping them (the "my mixed library never shows up" bug). Anything not
 * explicitly non-video is synced — an empty or non-video generic view
 * returns 0 Movie/Series/Video items in the item fetch and is discarded
 * harmlessly. Blocked: music, books, photos, playlists, livetv, trailers,
 * and boxsets (collections only duplicate items already synced from their
 * home libraries; membership is tagged via applyCollectionMembership).
 * Grouped-folder views report Type "UserView" rather than
 * "CollectionFolder", so both container types are accepted.
 */
async function fetchVideoViews(url: string, token: string, userId: string): Promise<any[]> {
  const viewsResponseStr = await jellyfinRequest(
    "GET",
    `${url}/Users/${userId}/Views`,
    undefined,
    token
  );

  let viewsData;
  try {
    viewsData = JSON.parse(viewsResponseStr);
  } catch (e) {
    throw new Error(viewsResponseStr || "Jellyfin views API returned invalid response.");
  }

  const viewItems = viewsData.Items || [];
  const NON_VIDEO_COLLECTION_TYPES = new Set([
    "music", "books", "photos", "playlists", "livetv", "trailers", "boxsets",
  ]);
  return viewItems.filter((v: any) => {
    const keep =
      (v.Type === "CollectionFolder" || v.Type === "UserView") &&
      !NON_VIDEO_COLLECTION_TYPES.has(String(v.CollectionType ?? "").toLowerCase());
    // Always log the verdict per view — "why is my library missing?" should
    // be answerable from the console without a debugger.
    console.info(
      `[Media server] View "${v.Name}" (Type=${v.Type}, CollectionType=${v.CollectionType ?? "none"}): ${keep ? "syncing" : "skipped (non-video)"}`
    );
    return keep;
  });
}

const KNOWN_LIBS_KEY = 'bb_known_libraries';

/**
 * Remember the server's FULL video-library list (id + name) whenever a fetch
 * sees it — the fetchers above/below are the only places that ever see the
 * complete list, exclusions and all. localStorage-persisted so the Store
 * Libraries settings page can offer EXCLUDED libraries for re-enabling on
 * every later boot (#41): an excluded library is absent from the synced
 * catalog by design, so the catalog alone can never list it again.
 */
function rememberKnownLibraries(libs: ReadonlyArray<LibrarySummary>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(KNOWN_LIBS_KEY, JSON.stringify(libs.map((l) => ({ id: l.id, name: l.name }))));
  } catch { /* quota — the drawer just misses excluded rows until next boot */ }
}

/** The last-remembered full server library list ([] before any real fetch). */
function knownServerLibraries(): LibrarySummary[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(KNOWN_LIBS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string')
      : [];
  } catch {
    return [];
  }
}

/**
 * Names-only library listing for the first-run setup terminal (#41): one
 * Views call, no item sync, so the checkbox screen can appear the moment a
 * member signs in — the expensive per-library item fetch then runs only for
 * the libraries the store actually carries.
 */
async function fetchLibraryList(
  jellyfinUrl: string,
  token: string,
  userId: string
): Promise<LibrarySummary[]> {
  if (!token || !jellyfinUrl || !userId) {
    throw new Error("Missing connection credentials.");
  }
  const url = normalizeUrl(jellyfinUrl);
  const views = await fetchVideoViews(url, token, userId);
  const list = views.map((v: any) => ({ id: String(v.Id), name: String(v.Name) }));
  rememberKnownLibraries(list);
  return list;
}

async function fetchJellyfinLibrariesAndMovies(
  jellyfinUrl: string,
  token: string,
  userId: string,
  // Called at each milestone of the sync. Callers use it as a liveness signal:
  // a big library legitimately takes minutes, so a caller must be able to tell
  // "still working" from "server is gone" without a wall-clock deadline that
  // a large enough catalog can never beat.
  onProgress?: (stage: string) => void,
  opts?: {
    /**
     * Library ids this store does NOT carry (#41): their item sync is skipped
     * entirely, not fetched-and-hidden. Sourced from the Store Libraries
     * toggles (Settings → Connection / the setup terminal's checkbox rows).
     */
    excludeLibraryIds?: ReadonlySet<string>;
    /** Told about each library that is left out because it could not be read. */
    onLibraryMissing?: (name: string, error: string) => void;
  }
): Promise<JellyfinLibrary[]> {
  if (!token || !jellyfinUrl || !userId) {
    throw new Error("Missing connection credentials.");
  }

  const url = normalizeUrl(jellyfinUrl);
  console.log(`[Media server] Querying user views (libraries) for user ${userId}...`);

  if (onProgress) pageProgressTick = () => onProgress('page');
  try {
    const allVideoViews = await fetchVideoViews(url, token, userId);
    // The full pre-exclusion list is remembered so the Store Libraries page
    // can keep offering excluded libraries for re-enabling (#41).
    rememberKnownLibraries(allVideoViews.map((v: any) => ({ id: String(v.Id), name: String(v.Name) })));
    const excluded = opts?.excludeLibraryIds;
    const movieLibraries = excluded?.size
      ? allVideoViews.filter((v: any) => {
          const skip = excluded.has(String(v.Id));
          if (skip) {
            console.info(
              `[Media server] View "${v.Name}": skipped (not carried by this store — Settings → Connection → Store Libraries)`
            );
          }
          return !skip;
        })
      : allVideoViews;

    const librariesList: JellyfinLibrary[] = [];
    const missing: [name: string, error: string][] = [];

    let completedLibraries = 0;
    const libraryPromises = movieLibraries.map(async (lib: any) => {
      console.log(`[Media server] Syncing catalog for library "${lib.Name}" (${lib.Id})...`);
      onProgress?.(`library "${lib.Name}"`);
      try {
        const rawItems = await fetchItemsPaged(
          `${url}/Users/${userId}/Items?ParentId=${lib.Id}&IncludeItemTypes=${CATALOG_ITEM_TYPES}&Recursive=true&Fields=Path,Overview,Genres,ProductionYear,PremiereDate,RunTimeTicks,OfficialRating,DateCreated,Width,Height,MediaSources,CommunityRating,CriticRating,People,BackdropImageTags,Studios,PrimaryImageAspectRatio,ExtraType,ProviderIds,UserData`,
          token
        );
        const items = filterCatalogItems(rawItems, `library "${lib.Name}"`);
        if (items.length === 0) return null;

        const movies: Movie[] = items.map((item: any) => {
          const ticks = item.RunTimeTicks || 0;
          const durationMin = Math.round(ticks / 10000000 / 60);

          return {
            id: item.Id,
            title: item.Name,
            year: item.ProductionYear || 2000,
            premiereDate: item.PremiereDate || undefined,
            duration: item.Type === "Series" ? "Series" : (durationMin > 0 ? `${durationMin}m` : "N/A"),
            rating: item.OfficialRating || "NR",
            overview: item.Overview || "No description available.",
            director: item.People?.find((p: any) => p.Type === "Director")?.Name || "Unknown Director",
            actors: (item.People || []).filter((p: any) => p.Type === "Actor" && p.Name).slice(0, 5).map((p: any) => p.Name),
            castPeople: (item.People || [])
              .filter((p: any) => p.Type === "Actor" && p.Name && p.Id)
              .slice(0, 5)
              .map((p: any) => ({
                id: p.Id,
                name: p.Name,
                imageUrl: p.PrimaryImageTag ? buildItemImageUrl(url, token, p.Id, 'person') : undefined,
              })),
            genres: item.Genres || [],
            localPath: item.Path || '',
            posterUrl: buildItemImageUrl(url, token, item.Id, 'poster'),
            backdropUrl: item.BackdropImageTags && item.BackdropImageTags.length > 0 ? buildItemImageUrl(url, token, item.Id, 'backdrop') : undefined,
            titleLogoUrl: item.ImageTags?.Logo ? `${buildItemImageUrl(url, token, item.Id, 'logo', 1024)}&tag=${encodeURIComponent(item.ImageTags.Logo)}` : undefined,
            dateCreated: item.DateCreated || "",
            isSeries: item.Type === "Series",
            is4k: checkIs4k(item),
            communityRating: typeof item.CommunityRating === 'number' ? item.CommunityRating : undefined,
            criticRating: typeof item.CriticRating === 'number' ? item.CriticRating : undefined,
            libraryName: lib.Name,
            studios: (item.Studios || []).map((s: any) => s.Name || s),
            mediaStreams: extractMediaStreams(item),
            mediaPlaybackInfo: extractPlaybackInfo(item, url, token),
            primaryImageAspectRatio: (typeof item.PrimaryImageAspectRatio === 'number' && item.PrimaryImageAspectRatio > 0) ? item.PrimaryImageAspectRatio : undefined,
            versions: item.Type === "Series" ? undefined : buildItemVersions(item),
            tmdbId: extractTmdbId(item),
            runTimeTicks: item.Type === "Series" ? undefined : (item.RunTimeTicks || undefined),
            ...extractWatchState(item),
          };
        });
        const collapsedMovies = collapseDuplicateVersions(movies, `library "${lib.Name}"`);

        // Extract unique genres inside this library
        const genresSet = new Set<string>();
        collapsedMovies.forEach(m => m.genres.forEach(g => genresSet.add(g)));
        const genres = Array.from(genresSet).sort();

        return {
          id: lib.Id,
          name: lib.Name,
          movies: collapsedMovies,
          genres
        };
      } catch (err) {
        if (dialect === "emby") throw err;
        console.error(`[Media server] Failed to sync library "${lib.Name}":`, err);
        missing.push([lib.Name, String((err as any)?.message ?? err)]);
        return null;
      } finally {
        onProgress?.(`catalog ${++completedLibraries} of ${movieLibraries.length}`);
      }
    });

    const results = await Promise.all(libraryPromises);
    for (const res of results) {
      if (res) {
        librariesList.push(res);
      }
    }

    if (librariesList.length === 0 && allVideoViews.length > 0 && movieLibraries.length === 0) return [];
    if (librariesList.length === 0) {
      // Fallback: fetch all media recursively if views are empty or not filtering properly
      console.log("[Media server] No distinct movie libraries found. Falling back to global catalog sync.");
      const globalCatalog = await fetchMediaCatalog(jellyfinUrl, token, userId);
      if (globalCatalog.movies.length > 0) {
        const genresSet = new Set<string>();
        globalCatalog.movies.forEach(m => {
          m.libraryName = "Movies";
          m.genres.forEach(g => genresSet.add(g));
        });
        librariesList.push({
          id: "all_movies_fallback",
          name: "Movies",
          movies: globalCatalog.movies,
          genres: Array.from(genresSet).sort()
        });
      } else {
        throw new Error("No movies found in your Jellyfin libraries.");
      }
    }

    // Not after the global fallback, which stocks the films of all of them.
    else for (const [name, error] of missing) opts?.onLibraryMissing?.(name, error);

    onProgress?.('collection membership');
    await applyCollectionMembership(librariesList, url, token, userId);

    onProgress?.('done');
    console.log(`[Media server] Successfully mapped ${librariesList.length} libraries.`);
    return librariesList;
  } catch (error: any) {
    console.error("[Media server] Failed to sync libraries and metadata:", error);
    const msg = error?.message ?? (typeof error === 'string' ? error : String(error));
    throw new Error(msg || "Failed to sync libraries from media server.");
  } finally {
    pageProgressTick = null;
  }
}

async function fetchFirstEpisodeOfSeries(
  jellyfinUrl: string,
  token: string,
  userId: string,
  seriesId: string
): Promise<{ id: string; path: string } | null> {
  const url = normalizeUrl(jellyfinUrl);
  try {
    const responseStr = await jellyfinRequest(
      "GET",
      // Without an explicit sort this returned the server's default order, not
      // S01E01 — see the note in fetchSeriesEpisodes.
      `${url}/Users/${userId}/Items?ParentId=${seriesId}&IncludeItemTypes=Episode&Recursive=true${dialect === "emby" ? "&Fields=Path,MediaSources" : ""}&SortBy=ParentIndexNumber,IndexNumber&SortOrder=Ascending&Limit=1`,
      undefined,
      token
    );
    const data = JSON.parse(responseStr);
    const item = data.Items?.[0];
    if (item) {
      if (dialect === "emby") extractPlaybackInfo(item, url, token);
      return {
        id: item.Id,
        path: item.Path || ""
      };
    }
  } catch (e) {
    console.error(`[Media server] Failed to fetch first episode for series ${seriesId}:`, e);
  }
  return null;
}

/**
 * Fetch all episodes for a TV series, ordered by season then episode number.
 * Used by the episode picker overlay.
 */
async function fetchSeriesEpisodes(
  jellyfinUrl: string,
  token: string,
  userId: string,
  seriesId: string
): Promise<Episode[]> {
  const url = normalizeUrl(jellyfinUrl);
  try {
    let items = await fetchItemsPaged(
      // SortBy=ParentIndexNumber,IndexNumber is season-then-episode ORDER.
      // SortName sorts lexically by episode TITLE, which scrambled the list:
      // the season panel's "first episode of season N" lookup, the episode
      // selector's index, and playback's up-next step all walk this array, so
      // they were all reading a mis-ordered series.
      `${url}/Users/${userId}/Items?ParentId=${seriesId}&IncludeItemTypes=Episode&Recursive=true&Fields=Path,Overview,RunTimeTicks,PremiereDate,UserData${dialect === "emby" ? ",MediaSources" : ""}`,
      token,
      'ParentIndexNumber,IndexNumber'
    );
    if (dialect === "emby") for (const item of items) extractPlaybackInfo(item, url, token);
    // Media Release Date pin (#42): a series that premiered before the rolling
    // cutoff still shelves, but episodes that aired after it haven't happened
    // yet in the store's timeline — a 1996-pinned store must not list (or
    // play) a 1998 season. Undated episodes stay, same rule as the catalog.
    const mediaCutoff = activeMediaCutoff();
    if (mediaCutoff) {
      items = items.filter((item) =>
        titleReleasedBy({ premiereDate: item.PremiereDate || undefined }, mediaCutoff));
    }
    return items.map((item) => ({
      id: item.Id,
      seriesId,
      seriesName: item.SeriesName || "",
      seasonNumber: item.ParentIndexNumber || 0,
      episodeNumber: item.IndexNumber || 0,
      name: item.Name || "",
      overview: item.Overview || "",
      path: item.Path || "",
      runTimeTicks: item.RunTimeTicks || 0,
      resumePositionTicks:
        typeof item.UserData?.PlaybackPositionTicks === 'number' && item.UserData.PlaybackPositionTicks > 0
          ? item.UserData.PlaybackPositionTicks
          : undefined,
      // Episode "still" — the Primary image on an Episode item. Sized down for
      // the on-box thumbnail; falls back to a placeholder if the load 404s.
      thumbUrl: buildItemImageUrl(url, token, item.Id, 'poster', 400),
      // Season this episode belongs to. Jellyfin Episode items carry SeasonId;
      // its Primary image is the season POSTER (2:3), used for the season chip.
      seasonId: item.SeasonId,
      seasonPrimaryUrl: item.SeasonId
        ? buildItemImageUrl(url, token, item.SeasonId, 'poster', 400)
        : undefined
    }));
  } catch (e) {
    if (dialect === "emby") throw e;
    console.error(`[Media server] Failed to fetch episodes for series ${seriesId}:`, e);
    return [];
  }
}

// ─── Playback Reporting ───────────────────────────────────────────────────────

// The client identity now lives beside buildAuthorization at the top of the
// file (clientIdentity/jellyfinDeviceId) — it was duplicated as a literal here
// and in authenticateUser, which is how the two could have drifted apart, and
// the DeviceId inside it has to be resolved per install rather than baked in.

/**
 * Report playback start to Jellyfin.
 * This lets the server track what's playing and update "Continue Watching".
 */
async function reportPlaybackStart(
  jellyfinUrl: string,
  token: string,
  itemId: string
): Promise<void> {
  const url = normalizeUrl(jellyfinUrl);
  try {
    await jellyfinRequest(
      "POST",
      `${url}/Sessions/Playing`,
      clientIdentity(),
      token,
      JSON.stringify({ ...playbackFields(url, token, itemId), ItemId: itemId, CanSeek: false, IsPaused: false, IsMuted: false })
    );
    console.log(`[Media server] Playback start reported for item ${itemId}`);
  } catch (e) {
    if (dialect === "emby") throw e;
    console.warn("[Media server] Failed to report playback start:", e);
  }
}

/**
 * Report playback stopped to Jellyfin (mark as watched when positionTicks near end).
 */
async function reportPlaybackStopped(
  jellyfinUrl: string,
  token: string,
  itemId: string,
  positionTicks: number = 0
): Promise<void> {
  const url = normalizeUrl(jellyfinUrl);
  try {
    await jellyfinRequest(
      "POST",
      `${url}/Sessions/Playing/Stopped`,
      clientIdentity(),
      token,
      JSON.stringify({ ...playbackFields(url, token, itemId), ItemId: itemId, PositionTicks: positionTicks })
    );
    playbackSessions.delete(playbackKey(url, token, itemId));
    console.log(`[Media server] Playback stopped reported for item ${itemId} at tick ${positionTicks}`);
  } catch (e) {
    if (dialect === "emby") throw e;
    console.warn("[Media server] Failed to report playback stopped:", e);
  }
}

/**
 * Report ongoing playback position to Jellyfin (drives the "Continue Watching"
 * progress bar). Call this periodically and on pause/seek while the in-app
 * player is running.
 */
async function reportPlaybackProgress(
  jellyfinUrl: string,
  token: string,
  itemId: string,
  positionTicks: number,
  isPaused: boolean
): Promise<void> {
  const url = normalizeUrl(jellyfinUrl);
  try {
    await jellyfinRequest(
      "POST",
      `${url}/Sessions/Playing/Progress`,
      clientIdentity(),
      token,
      JSON.stringify({ ...playbackFields(url, token, itemId), ItemId: itemId, PositionTicks: positionTicks, IsPaused: isPaused, CanSeek: true })
    );
  } catch (e) {
    if (dialect === "emby") throw e;
    console.warn("[Media server] Failed to report playback progress:", e);
  }
}

/**
 * Tell Jellyfin to stop transcoding a session immediately rather than
 * waiting for its idle timeout. Call this right before abandoning an HLS
 * stream for a rebuilt one (seek, quality/track change) so the old ffmpeg
 * process isn't left encoding a stream nobody is reading anymore.
 *
 * Unlike its siblings above this takes only the PlaySessionId: it's called
 * directly from VideoPlayer (which only ever sees stream URLs, not the
 * jellyfinUrl/token main.ts holds), so it reads the same localStorage keys
 * main.ts persists them under instead of threading them through every
 * caller.
 */
async function stopActiveEncoding(
  playSessionId: string,
  log?: (msg: string) => void,
  /** The server running the encode (GH #84). Falls back to the singleton keys,
   *  which is still right for a one-server store and for anything that has no
   *  title to resolve a source from. */
  conn?: { url: string; token: string } | null
): Promise<void> {
  if (dialect === "emby" && !conn) throw new Error("Emby transcode cancellation requires its source connection");
  const jellyfinUrl = conn?.url ?? localStorage.getItem("jellyfin_url");
  const token = conn?.token ?? localStorage.getItem("jellyfin_token");
  if (!jellyfinUrl || !token) return;
  const url = normalizeUrl(jellyfinUrl);
  try {
    await jellyfinRequest(
      "DELETE",
      `${url}/Videos/ActiveEncodings?deviceId=${encodeURIComponent(jellyfinDeviceId())}&playSessionId=${encodeURIComponent(playSessionId)}`,
      clientIdentity(),
      token
    );
  } catch (e: any) {
    console.warn("[Media server] Failed to stop active encoding:", e);
    // Only surfaced to the in-app console on failure, per the caller's
    // narration contract — the message already carries "HTTP error <status>".
    log?.(`[Player] stopActiveEncoding failed: ${e?.message ?? e}`);
  }
}

// ─── Direct-play safety ───────────────────────────────────────────────────────
//
// Moved to playback-capability.ts when the Plex backend landed — it describes
// the webview's decoder, not Jellyfin. Re-exported here so this module's
// existing importers keep working.


/**
 * On-demand MediaSources probe for an item whose playback info isn't already
 * held in memory. TV episodes are the case in practice: fetchSeriesEpisodes /
 * fetchFirstEpisodeOfSeries never request MediaSources (a series can have
 * hundreds of episodes, and the episode picker never needs codec info), so
 * launchVideoPlayback calls this for the one episode it's about to play,
 * right before opening the player. Returns undefined on any failure —
 * isDirectPlaySafe treats that as not-safe, defaulting to HLS (audio always
 * works there) rather than risking WebKitGTK's silent audio drop.
 */
async function fetchItemPlaybackInfo(
  jellyfinUrl: string,
  token: string,
  userId: string,
  itemId: string
): Promise<MediaPlaybackInfo | undefined> {
  const url = normalizeUrl(jellyfinUrl);
  try {
    const responseStr = await jellyfinRequest(
      "GET",
      `${url}/Users/${userId}/Items/${itemId}?Fields=MediaSources`,
      undefined,
      token
    );
    const item = JSON.parse(responseStr);
    return extractPlaybackInfo(item, url, token);
  } catch (e) {
    console.error(`[Media server] Failed to probe media info for item ${itemId}:`, e);
    return undefined;
  }
}

// ─── Streaming URLs ───────────────────────────────────────────────────────────

/**
 * Direct ("static") stream of the original file. Plays only if the in-app
 * webview can natively decode the container/codecs (e.g. H.264/AAC MP4).
 * Used as a fallback when transcoded HLS is unavailable.
 */
function buildStaticStreamUrl(jellyfinUrl: string, token: string, itemId: string, mediaSourceId?: string): string {
  const url = normalizeUrl(jellyfinUrl);
  mediaSourceId = selectedSource(url, token, itemId, mediaSourceId);
  if (dialect === "emby") playbackSessions.set(playbackKey(url, token, itemId), { PlaySessionId: newPlaybackSessionId(), MediaSourceId: mediaSourceId, PlayMethod: "DirectPlay" });
  const sourceParam = mediaSourceId ? `&MediaSourceId=${encodeURIComponent(mediaSourceId)}` : "";
  return `${url}/Videos/${itemId}/stream?static=true&${mediaTokenParameter}=${encodeURIComponent(token)}${sourceParam}`;
}

/**
 * Subtitle codecs that are TEXT, and can therefore be fetched as a WebVTT
 * sidecar and rendered by the browser over the video. Everything else — PGS,
 * DVD, DVB, XSUB — is a bitmap the browser cannot draw, so it still has to be
 * burned into the picture server-side (see pickSubtitleDelivery).
 *
 * Jellyfin reports the ffmpeg codec name, which is why both spellings of the
 * common ones are here (`subrip`/`srt`, `ssa`/`ass`); `mov_text` is the MP4
 * flavour and `webvtt`/`vtt` are already what we're asking for.
 */
const TEXT_SUBTITLE_CODECS = new Set([
  'subrip', 'srt', 'ass', 'ssa', 'mov_text', 'webvtt', 'vtt', 'text', 'subviewer', 'microdvd',
]);

/** Is this subtitle stream text (client-renderable) rather than a bitmap? */
function isTextSubtitleCodec(codec: string | undefined): boolean {
  return !!codec && TEXT_SUBTITLE_CODECS.has(codec.toLowerCase());
}

/**
 * How a chosen subtitle track should be delivered.
 *
 * This is the whole point of the client-side subtitle work: asking the server
 * to burn subtitles in (`SubtitleMethod=Encode`) forces a full video re-encode,
 * so on the browser/Remote Play path merely defaulting captions ON turned every
 * direct-playable file into a transcode. A text track costs the server nothing
 * — it's a sidecar fetch — and switching or disabling it needs no new stream
 * at all. Bitmap subtitles have no client renderer, so they keep the old path
 * and pay the old price.
 */

function pickSubtitleDelivery(
  streams: MediaStreamInfo[] | undefined,
  streamIndex: number | undefined,
): SubtitleDelivery {
  if (streamIndex === undefined) return { kind: 'none' };
  const stream = streams?.find((s) => s.type === 'Subtitle' && s.index === streamIndex);
  // Unknown stream, or a server that didn't report a codec: assume text and
  // try the cheap path. The two failure modes are not symmetric — a sidecar
  // that 404s costs one failed request and leaves the film playing, while a
  // needless burn-in costs a re-encode of the entire runtime.
  if (!stream || stream.codec === undefined) return { kind: 'text', streamIndex };
  return isTextSubtitleCodec(stream.codec)
    ? { kind: 'text', streamIndex }
    : { kind: 'burn-in', streamIndex };
}

/**
 * WebVTT sidecar for one subtitle stream, for a <track> on the <video>.
 * Jellyfin converts SRT/ASS/SSA to VTT on the fly here — styling and
 * positioning are flattened, which is the trade for not re-encoding the film.
 */
function buildSubtitleTrackUrl(
  jellyfinUrl: string,
  token: string,
  itemId: string,
  streamIndex: number,
  mediaSourceId?: string,
): string {
  const url = normalizeUrl(jellyfinUrl);
  const source = selectedSource(url, token, itemId, mediaSourceId) ?? itemId;
  return `${url}/Videos/${itemId}/${encodeURIComponent(source)}/Subtitles/${streamIndex}/0/Stream.vtt`
       + `?${mediaTokenParameter}=${encodeURIComponent(token)}`;
}

/** Track/quality overrides for buildHlsStreamUrl (the player's track picker). */


// PlaySessionId baked into the most recently built HLS URL. Exposed via
// getLastHlsPlaySessionId() so a caller that only has the URL (the player's
// buildStream callback returns a plain string) can still learn which session
// to tear down with stopActiveEncoding() before rebuilding it.
let lastHlsPlaySessionId: string | undefined;

function getLastHlsPlaySessionId(): string | undefined {
  return lastHlsPlaySessionId;
}

// Default video bitrate ceiling (bits/s) for the "Auto" HLS stream. This is
// NOT a bandwidth limit (the server is on the LAN) — it's a MEMORY limit for
// the client's MSE SourceBuffer. hls.js buffers ~60-80s ahead regardless of
// its maxBufferLength/maxBufferSize knobs (verified — it ignores them on a
// fast VOD source), and the Chromium/Brave webview caps a single video
// SourceBuffer at ~250 MB. A 38.5 Mbps Blu-ray remux stream-copied verbatim
// therefore overflows that cap ~35-40s in: hls.js flush-evicts the buffer,
// punches a hole right in front of the playhead, and playback FREEZES (the
// "freezes at ~39s" bug, reproduced in Brave). Capping at 20 Mbps keeps
// ~80s of buffer near ~200 MB, which Brave evicts cleanly with zero stalls
// (measured). Jellyfin stream-copies sources already under this ceiling and
// re-encodes heavier remuxes down to it (cheap on the box's QSV/VAAPI); it
// clamps the encode target to the source bitrate, so this never inflates
// output. 1080p H.264 at 20 Mbps is visually near-transparent.
const DEFAULT_VIDEO_BITRATE = 20_000_000;

// Ceiling sent when the source video is being STREAM-COPIED (hevcCopy below).
// Jellyfin only copies when source bitrate <= requested bitrate, so the 20 Mbps
// re-encode ceiling above silently forced every 4K remux (94 Mbps for a typical
// Movies4k title) into a full h264_qsv re-encode — which also drags in a 1440p
// downscale AND, because Jellyfin's HDR tonemapping doesn't engage on this
// box's VAAPI-decode pipeline, a `setparams=...bt709` relabel that ships PQ /
// BT.2020 pixels tagged as Rec.709. That mislabel is what makes 4K HDR titles
// look washed out. Copying sidesteps all three: the bitstream is untouched, so
// resolution and HDR10 metadata arrive exactly as mastered.
//
// The copy path's real constraint is MEMORY, not bandwidth (LAN server): see
// HLS_COPY_BUFFER in video-player.ts, which shrinks hls.js's buffer so a
// 94 Mbps stream stays under Brave's ~250 MB SourceBuffer cap. Keep the two in
// sync — raising this without shrinking that reintroduces the freeze-at-~39s
// eviction bug.
const COPY_VIDEO_BITRATE = 200_000_000;

/**
 * HLS master playlist that asks Jellyfin to transcode (when needed) to
 * H.264/AAC — a format the in-app player can always handle. This is what makes
 * "any format in the library" play inside the app, the way a streaming service
 * does, instead of shelling out to an external player. When the webview can
 * decode HEVC, the request also allows hevc so HEVC sources are stream-copied
 * (remuxed into fMP4 segments) rather than re-encoded to H.264.
 */
function buildHlsStreamUrl(jellyfinUrl: string, token: string, itemId: string, opts?: HlsStreamOptions): string {
  const url = normalizeUrl(jellyfinUrl);
  const playSessionId = newPlaybackSessionId();
  lastHlsPlaySessionId = playSessionId;
  if (dialect === "emby") playbackSessions.set(playbackKey(url, token, itemId), { PlaySessionId: playSessionId, MediaSourceId: selectedSource(url, token, itemId, opts?.mediaSourceId), PlayMethod: "Transcode" });
  // HEVC pass-through only when the SOURCE is HEVC and the webview decodes
  // it. HEVC needs fMP4 segments (WebKit's MSE takes them without
  // transmuxing); everything else stays on the battle-tested TS path — fMP4
  // also trips a Jellyfin bug where the init-segment URL inherits
  // StartTimeTicks and 500s (see the loader workaround in video-player.ts),
  // so its blast radius is kept to the files that need it.
  const hevcCopy =
    HEVC_MAIN_SUPPORTED &&
    (opts?.sourceVideoCodec === "hevc" || opts?.sourceVideoCodec === "h265");
  const segmentContainer = hevcCopy ? "mp4" : "ts";
  const params = new URLSearchParams({
    [mediaTokenParameter]: token,
    ...(selectedSource(url, token, itemId, opts?.mediaSourceId) ? { MediaSourceId: selectedSource(url, token, itemId, opts?.mediaSourceId)! } : {}),
    DeviceId: jellyfinDeviceId(),
    PlaySessionId: playSessionId,
    VideoCodec: hevcCopy ? "h264,hevc" : "h264",
    AudioCodec: "aac,mp3",
    // An explicit picker preset always wins (the user asked to cap quality).
    // Otherwise a copy-eligible source gets the high ceiling so Jellyfin
    // stream-copies it instead of re-encoding down to DEFAULT_VIDEO_BITRATE.
    VideoBitrate: String(opts?.maxBitrate ?? (hevcCopy ? COPY_VIDEO_BITRATE : DEFAULT_VIDEO_BITRATE)),
    AudioBitrate: "192000",
    MaxAudioChannels: "2",
    TranscodingMaxAudioChannels: "2",
    TranscodingProtocol: "hls",
    TranscodingContainer: segmentContainer,
    SegmentContainer: segmentContainer,
    MinSegments: "1",
    BreakOnNonKeyFrames: "true",
  });
  // 10-bit HEVC can't be copied to a webview that only decodes Main — force
  // those back to the h264 transcode rather than hand MSE undecodable video.
  if (hevcCopy && !HEVC_MAIN10_SUPPORTED) params.set("MaxVideoBitDepth", "8");
  if (opts?.maxWidth) params.set("MaxWidth", String(opts.maxWidth));
  if (opts?.startPositionTicks) params.set("StartTimeTicks", String(opts.startPositionTicks));
  if (opts?.audioStreamIndex !== undefined) params.set("AudioStreamIndex", String(opts.audioStreamIndex));
  if (opts?.subtitleStreamIndex !== undefined) {
    // Encode (burn-in) is the one delivery method guaranteed to render on the
    // transcode path (pixels are baked in, container-agnostic) — no VTT
    // sidecar/textTracks wiring required. Burn-in forces the server to
    // re-encode video even when it could otherwise stream-copy.
    params.set("SubtitleStreamIndex", String(opts.subtitleStreamIndex));
    params.set("SubtitleMethod", "Encode");
  }
  return `${url}/Videos/${itemId}/master.m3u8?${params.toString()}`;
}

/**
 * Whether an HLS URL was built to let the server STREAM-COPY the video, i.e.
 * it may carry a full-bitrate 4K remux (~94 Mbps) rather than a stream capped
 * at DEFAULT_VIDEO_BITRATE. The player uses this to pick a buffer profile that
 * keeps such a stream inside the webview's SourceBuffer budget.
 */
function isStreamCopyUrl(src: string): boolean {
  try {
    const v = new URL(src, "http://x").searchParams.get("VideoBitrate");
    return v !== null && Number(v) >= COPY_VIDEO_BITRATE;
  } catch {
    return false;
  }
}


// ─── Per-user store configuration (GH #123) ──────────────────────────────────
//
// Where a person's store settings live so they follow them to another machine,
// instead of dying in the localStorage of whichever browser happened to run
// the setup terminal.
//
// The surface is DisplayPreferences: a per-user, per-client key/value record
// Jellyfin already keeps for exactly this ("remember how this client is set
// up for this person"). Two properties are what make it the right shelf:
//
//  - It is scoped by CLIENT, and we pass our own ('halcyon'). Nothing this
//    writes can collide with Jellyfin Web's own preferences, and no server
//    schema change is involved — a stock server supports this today.
//  - It is scoped by USER, so two people sharing one Jellyfin get two stores,
//    which is the whole point. A shared-account household still shares a
//    store, and that is the correct reading of "the same account".
//
// `usersettings` is the record id Jellyfin's own web client uses for its
// client-wide (non-per-library) prefs, and the id is only unique WITHIN a
// client — so ours is a separate record that merely shares a name.
const DISPLAY_PREFS_ID = 'usersettings';
const DISPLAY_PREFS_CLIENT = 'halcyon';

function displayPreferencesUrl(jellyfinUrl: string, userId: string): string {
  const base = normalizeUrl(jellyfinUrl);
  const params = new URLSearchParams({ userId, client: DISPLAY_PREFS_CLIENT });
  return `${base}/DisplayPreferences/${DISPLAY_PREFS_ID}?${params.toString()}`;
}

/**
 * The non-CustomPrefs half of the last DTO we read, per server+user.
 *
 * DisplayPreferences is a whole-object PUT-alike: to change CustomPrefs you
 * must send back every other field or the server resets them. Remembering the
 * DTO lets a save skip its read — which is what makes the page-exit flush
 * possible at all, since there is no time for a round trip there.
 */
const displayPrefsDtoCache = new Map<string, Record<string, unknown>>();

/** Fill the fields Jellyfin requires on a DTO we have never read. */
function withDisplayPrefsDefaults(dto: Record<string, unknown>): Record<string, unknown> {
  const out = { ...dto };
  out.Id = typeof out.Id === 'string' && out.Id ? out.Id : DISPLAY_PREFS_ID;
  out.Client = DISPLAY_PREFS_CLIENT;
  if (typeof out.SortBy !== 'string') out.SortBy = 'SortName';
  if (typeof out.SortOrder !== 'string') out.SortOrder = 'Ascending';
  if (typeof out.ViewType !== 'string') out.ViewType = '';
  if (typeof out.IndexBy !== 'string') out.IndexBy = '';
  if (typeof out.ScrollDirection !== 'string') out.ScrollDirection = 'Horizontal';
  if (typeof out.RememberIndexing !== 'boolean') out.RememberIndexing = false;
  if (typeof out.RememberSorting !== 'boolean') out.RememberSorting = false;
  if (typeof out.ShowBackdrop !== 'boolean') out.ShowBackdrop = true;
  if (typeof out.ShowSidebar !== 'boolean') out.ShowSidebar = false;
  if (typeof out.PrimaryImageHeight !== 'number') out.PrimaryImageHeight = 250;
  if (typeof out.PrimaryImageWidth !== 'number') out.PrimaryImageWidth = 250;
  return out;
}

/**
 * This user's stored Halcyon settings, or null when the server holds none.
 *
 * THROWS on a transport failure — the caller must be able to tell "nothing
 * saved yet" (leave local config alone; this may be the machine about to do
 * the saving) from "the server didn't answer" (also leave it alone, but say
 * so, because silently booting an unconfigured store looks like data loss).
 */
async function fetchUserConfigPrefs(
  jellyfinUrl: string,
  token: string,
  userId: string
): Promise<Record<string, string> | null> {
  const url = displayPreferencesUrl(jellyfinUrl, userId);
  const body = await jellyfinRequest('GET', url, clientIdentity(), token);
  if (!body) return null;
  const dto = JSON.parse(body);
  if (dto && typeof dto === 'object') {
    const { CustomPrefs: _drop, ...rest } = dto as Record<string, unknown>;
    displayPrefsDtoCache.set(`${jellyfinUrl}|${userId}`, rest);
  }
  const custom = dto?.CustomPrefs;
  if (!custom || typeof custom !== 'object') return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(custom as Record<string, unknown>)) {
    // Jellyfin hands back nulls for cleared entries; a null is an absent key,
    // not the string "null".
    if (typeof v === 'string') out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Replace this user's stored Halcyon settings.
 *
 * CustomPrefs is replaced WHOLESALE: an omitted key is a key the user cleared,
 * so merging server-side would resurrect settings they turned off. The rest of
 * the DTO is preserved — we own this record (it is keyed to our own client
 * string), but owning it is not a reason to discard fields we don't read.
 *
 * `keepalive` is the page-exit path: no read-modify-write (there is no time
 * for a round trip while the tab is closing) and a fetch the browser promises
 * to finish after the document goes away. Bodies there are capped at 64 KB by
 * spec, which the size guard below already keeps us far inside.
 */
async function saveUserConfigPrefs(
  jellyfinUrl: string,
  token: string,
  userId: string,
  prefs: Record<string, string>,
  opts?: { keepalive?: boolean }
): Promise<void> {
  const url = displayPreferencesUrl(jellyfinUrl, userId);
  const cacheKey = `${jellyfinUrl}|${userId}`;
  let dto: Record<string, unknown> = displayPrefsDtoCache.get(cacheKey) ?? {};
  if (!opts?.keepalive) {
    try {
      const existing = await jellyfinRequest('GET', url, clientIdentity(), token);
      if (existing) {
        const parsed = JSON.parse(existing);
        if (parsed && typeof parsed === 'object') {
          const { CustomPrefs: _drop, ...rest } = parsed as Record<string, unknown>;
          dto = rest;
          displayPrefsDtoCache.set(cacheKey, rest);
        }
      }
    } catch {
      // No record yet, or an unreadable one: the POST creates it from the
      // defaults below rather than failing the save.
    }
  }
  const custom: Record<string, string> = {};
  for (const [k, v] of Object.entries(prefs)) {
    if (v.length > MAX_SYNCED_VALUE_LEN) {
      console.warn(
        `[Media server] Store config: "${k}" is ${v.length} chars, past the ${MAX_SYNCED_VALUE_LEN} ` +
        `limit — left off the server (it stays set on this machine).`
      );
      continue;
    }
    custom[k] = v;
  }
  const body = JSON.stringify({ ...withDisplayPrefsDefaults(dto), CustomPrefs: custom });
  if (opts?.keepalive && typeof fetch === 'function') {
    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `${clientIdentity()}, Token="${token}"`,
      },
      body,
      keepalive: true,
    });
    return;
  }
  await jellyfinRequest('POST', url, clientIdentity(), token, body);
}

return {
  validateToken,
  normalizeUrl,
  authenticateUser,
  fetchPublicUsers,
  buildItemImageUrl,
  buildUserAvatarUrl,
  buildItemVersions,
  collapseDuplicateVersions,
  fetchMediaCatalog,
  collectionArt,
  collectionTmdbIds,
  collectionSyncStats,
  rememberKnownLibraries,
  knownServerLibraries,
  fetchLibraryList,
  fetchJellyfinLibrariesAndMovies,
  fetchFirstEpisodeOfSeries,
  fetchSeriesEpisodes,
  reportPlaybackStart,
  reportPlaybackStopped,
  reportPlaybackProgress,
  stopActiveEncoding,
  fetchItemPlaybackInfo,
  buildStaticStreamUrl,
  isTextSubtitleCodec,
  pickSubtitleDelivery,
  buildSubtitleTrackUrl,
  getLastHlsPlaySessionId,
  buildHlsStreamUrl,
  isStreamCopyUrl,
  fetchUserConfigPrefs,
  saveUserConfigPrefs
};
}

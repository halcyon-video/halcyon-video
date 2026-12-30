// Bundled streaming-service snapshot -- the floor of the source ladder
// resolved by streaming-catalog.ts's resolveStreamingSource() (GH #86
// zero-setup follow-up, owner ruling 2026-08-21): "a user should be able to
// click into a hosted site and it just works", and a fresh local install
// must stock a CHOSEN service with nothing configured at all. TMDB
// (tmdb.ts) wins when a key is set, Jellyseerr (jellyseerr.ts) is the
// fallback; this is what runs when NEITHER is -- which is every hosted-demo
// visitor and every bare local install that has picked services at the
// opening-day terminal.
//
// src/data/streaming-snapshot.json is committed, text-only data (baked by
// tools/refresh-streaming-snapshot.mjs from a real Jellyseerr install) --
// tmdbId/title/year/posterPath per title, never a logo or an image asset.
// Posters hotlink from image.tmdb.org at render time (verified keyless with
// a plain `curl`), so the only file this module asks for is its own data.
//
// Fetched as a separate JSON asset via `new URL(..., import.meta.url)` in the
// browser (works identically in Vite dev and Vite build without MIME mismatch),
// and read from disk under plain Node (`node --experimental-strip-types --test`).
//
// And imported when the stock is asked for, not with the page's own script:
// 270 kB gzipped stood between a phone and its first page (issue #436).
import {
  type RawDiscoverItem,
  resolveEnabledServices, ingestStreamingResults, STREAMING_CAP_PER_SERVICE,
} from './streaming-catalog.ts';
import type { Movie } from './jellyfin.ts';

interface SnapshotTitle {
  tmdbId: number;
  title: string;
  year: number;
  posterPath?: string;
  backdropPath?: string;
  overview?: string;
  duration?: string;
  rating?: string;
  director?: string;
  actors?: string[];
  voteAverage?: number;
  genres?: string[];
  genreIds?: number[];
}

interface SnapshotService {
  id: string;
  name: string;
  titles: SnapshotTitle[];
}

interface Snapshot {
  generatedAt: string;
  watchRegion: string;
  provenance?: string;
  refreshPolicy?: string;
  services: SnapshotService[];
}

export async function loadSnapshot(): Promise<Snapshot> {
  const url = new URL('./data/streaming-snapshot.json', import.meta.url);
  const nodeFs = (globalThis as { process?: { getBuiltinModule?: (id: string) => { readFileSync(p: URL, enc: string): string } | undefined } }).process?.getBuiltinModule?.('node:fs');
  if (nodeFs) return JSON.parse(nodeFs.readFileSync(url, 'utf8')) as Snapshot;
  const load = async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json() as Snapshot;
  };
  // One lost connection must not leave the shelves empty.
  return await load().catch(() => new Promise<Snapshot>((resolve) => setTimeout(() => resolve(load()), 1000)));
}

export async function getStreamingSnapshotMeta(): Promise<{
  generatedAt: string;
  watchRegion: string;
  provenance?: string;
  refreshPolicy?: string;
}> {
  const SNAPSHOT = await loadSnapshot();
  return {
    generatedAt: SNAPSHOT.generatedAt,
    watchRegion: SNAPSHOT.watchRegion,
    provenance: SNAPSHOT.provenance,
    refreshPolicy: SNAPSHOT.refreshPolicy,
  };
}

function normalizeSnapshotTitle(t: SnapshotTitle): RawDiscoverItem {
  return {
    id: t.tmdbId,
    title: t.title,
    releaseDate: t.year ? `${t.year}-01-01` : undefined,
    posterPath: t.posterPath,
    backdropPath: t.backdropPath,
    overview: t.overview,
    duration: t.duration,
    rating: t.rating,
    director: t.director,
    actors: t.actors,
    genres: t.genres,
    voteAverage: t.voteAverage,
    genreIds: t.genreIds,
  };
}

const DISMISSED_IDS_KEY = 'jellyseerr_dismissed_ids';

/** Same pool jellyseerr.ts's getDismissedTitleIds / tmdb.ts's
 *  getDismissedTmdbIds read -- a title dismissed through one source stays
 *  dismissed through every source. Duplicated here for the same reason
 *  tmdb.ts duplicates it: this module stays free of jellyseerr.ts's runtime
 *  imports so it keeps running under a bare `node --test`. */
function getDismissedSnapshotIds(): Set<number> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DISMISSED_IDS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x: unknown) => typeof x === 'number') : []);
  } catch {
    return new Set();
  }
}

/**
 * The bundled-snapshot rung of the streaming source ladder: every CHOSEN
 * service (resolveEnabledServices(servicesOverrideCsv)) the snapshot
 * actually shipped data for, run through the same ingestStreamingResults
 * (dedup/dismissed/cap) every other source uses. A service missing from the
 * snapshot (a custom, non-default CSV entry) contributes nothing -- never
 * throws, same never-block-boot contract as the network sources.
 */
export async function fetchStreamingMoviesFromSnapshot(servicesOverrideCsv?: string | null): Promise<Movie[]> {
  const wanted = resolveEnabledServices(servicesOverrideCsv);
  if (wanted.length === 0) return [];
  const dismissed = getDismissedSnapshotIds();
  const movies: Movie[] = [];
  const byId = new Map((await loadSnapshot()).services.map((s) => [s.id, s]));
  for (const def of wanted) {
    const svc = byId.get(def.id);
    if (!svc) continue;
    const items = svc.titles.map(normalizeSnapshotTitle);
    movies.push(...ingestStreamingResults(items, def, { dismissed, cap: STREAMING_CAP_PER_SERVICE }));
  }
  return movies;
}

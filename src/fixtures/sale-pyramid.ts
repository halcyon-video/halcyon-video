import type { FloorDisplayProfile } from './floor-display-profile';
import type { Movie, JellyfinLibrary } from '../jellyfin';
import { PREVIOUSLY_VIEWED, type PromoCampaign } from '../promo-campaigns.ts';
import { SALE_PYRAMID_WIDTH } from '../retail-fixture-specs.ts';

export const PYRAMID_SCALE = SALE_PYRAMID_WIDTH / 1.3303114;
export const PYRAMID_LIFT = .9518901 * PYRAMID_SCALE;
const mountedY = (y: number) => y * PYRAMID_SCALE + PYRAMID_LIFT;

// Section cuts through all four sloping faces locate three distinct horizontal
// ledges behind their raised lips. The stock adapter uses their seat centerlines.
export const SALE_PYRAMID_PROFILE: FloorDisplayProfile = {
  model: 'models/sale-pyramid.glb', coreHeight: mountedY(.56),
  shelfHeights: [-.3653, -.0373, .2773].map(mountedY),
  shelfCenters: [.584, .448, .32].map(z => z * PYRAMID_SCALE),
  shelfColumns: [4, 3, 2], lean: -Math.atan(.426),
  dark: true, topper: false, terraced: true,
};

export function pyramidSaleCampaign(libraries: JellyfinLibrary[]): PromoCampaign | null {
  const unique = new Map<string, Movie>();
  for (const lib of libraries) for (const movie of lib.movies) {
    if (!movie.isSeries && !movie.game && !movie.discovery && !movie.collectionGap && !movie.comingSoon) {
      unique.set(movie.id, movie);
    }
  }
  const pool = [...unique.values()].sort((a,b) =>
    (a.communityRating ?? Infinity) - (b.communityRating ?? Infinity) || a.title.localeCompare(b.title));
  if (!pool.length) return null;
  const faceCapacity = SALE_PYRAMID_PROFILE.shelfColumns!.reduce((sum, n) => sum + n, 0);
  const faces = Array.from({length: 4}, (_, face) => ({
    label: PREVIOUSLY_VIEWED, source: 'Sale stock',
    movies: Array.from({length: faceCapacity}, (_, i) => pool[(face * faceCapacity + i) % pool.length]),
  }));
  return { id: 'sale-pyramid', topper: PREVIOUSLY_VIEWED, faces };
}

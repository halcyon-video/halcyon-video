import * as THREE from 'three';
import type { Movie } from './jellyfin';
import { CASE_MEDIUM, gameCaseDims, getCaseGeometry, getSeriesBoxsetGeometry } from './video-case';
import { isBluRayCase, isWhiteClamshell, BLURAY_KEEPCASE_DIMS } from './packaging-formats';
import { detailedCaseGeometry } from './packaging-model';

/** The measures of the case a title came in, or undefined for the store's usual one. */
export function ownCaseDims(movie: Movie) {
  return movie.game ? gameCaseDims(movie.platform, movie.discCount)
    : isBluRayCase(movie, CASE_MEDIUM) ? BLURAY_KEEPCASE_DIMS : undefined;
}

/** The case a title came in, modelled closely enough to hold: a carton, a keep case or a season's boxset. */
export function ownCaseGeometry(movie: Movie): THREE.BufferGeometry {
  if (movie.isSeries && !movie.streaming) return getSeriesBoxsetGeometry();
  return detailedCaseGeometry(getCaseGeometry(CASE_MEDIUM === 'vhs' && isWhiteClamshell(movie, CASE_MEDIUM), ownCaseDims(movie)));
}

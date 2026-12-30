import { Movie } from '../jellyfin';
import { getActiveTheme } from '../themes';
import { isDiscoveryRequested } from '../jellyseerr';
import { openDetailsOverlay } from './flat-detail';
import { setFocus } from './flat-nav';

// Inches-ish display proportions; orientation mirrors PLATFORM_CASE_DIMS in
// video-case.ts (US SNES/N64 landscape, PS-era jewels slightly portrait).
export const CASE_PROFILES: Record<string, { w: number; h: number; d: number }> = {
  vhs: { w: 4.2, h: 7.5, d: 1.0 },
  dvd: { w: 5.3, h: 7.5, d: 0.55 },
  'SNES': { w: 7.1, h: 5.0, d: 1.2 },
  'NINTENDO 64': { w: 7.4, h: 5.1, d: 1.2 },
  'PLAYSTATION': { w: 4.9, h: 5.6, d: 0.6 },
  'PLAYSTATION 2': { w: 5.3, h: 7.5, d: 0.55 },
  'GAMECUBE': { w: 5.0, h: 5.8, d: 0.55 },
  'NES': { w: 4.8, h: 7.0, d: 1.2 },
  'GENESIS': { w: 5.0, h: 7.0, d: 1.3 },
  'DREAMCAST': { w: 4.9, h: 5.6, d: 0.5 },
  'GAME BOY': { w: 4.2, h: 4.9, d: 0.8 },
  'GAME BOY COLOR': { w: 4.2, h: 4.9, d: 0.8 },
  'GAME BOY ADVANCE': { w: 4.0, h: 4.8, d: 0.8 }
};

export function createCase(movie: Movie, onResult?: (item: HTMLElement) => void): HTMLElement {
  const caseEl = document.createElement('div');

  // Determine the medium/platform style
  const theme = getActiveTheme();
  const savedMedium = localStorage.getItem('bb_medium');
  const bbMedium = (savedMedium === 'dvd' || savedMedium === 'vhs') ? savedMedium : (theme.defaultMedium || 'dvd');
  let profileKey: string = bbMedium;

  if (movie.game && movie.platform) {
    const platform = movie.platform;
    if (CASE_PROFILES[platform]) {
      profileKey = platform;
    } else {
      const platformUpper = platform.toUpperCase();
      if (CASE_PROFILES[platformUpper]) {
        profileKey = platformUpper;
      } else if (platformUpper.includes('PLAYSTATION') || platformUpper.includes('PSX') || platformUpper.includes('PS1')) {
        profileKey = 'PLAYSTATION';
      } else if (platformUpper.includes('NINTENDO 64') || platformUpper.includes('N64')) {
        profileKey = 'NINTENDO 64';
      } else if (platformUpper.includes('SNES') || platformUpper.includes('SUPER NINTENDO')) {
        profileKey = 'SNES';
      } else if (platformUpper.includes('NES') || platformUpper.includes('NINTENDO NES')) {
        profileKey = 'NES';
      } else if (platformUpper.includes('GENESIS') || platformUpper.includes('SEGA')) {
        profileKey = 'GENESIS';
      }
    }
  }

  const profile = CASE_PROFILES[profileKey] || CASE_PROFILES['dvd'];
  const aspect = profile.w / profile.h;
  const depthRatio = profile.d / profile.h;

  let classKey = profileKey.toLowerCase().replace(/\s+/g, '-');
  if (classKey === 'playstation') classKey = 'psx';
  if (classKey === 'nintendo-64') classKey = 'n64';

  caseEl.className = `case case--${classKey}`;
  if (movie.game && movie.platform) {
    caseEl.classList.add(`case--platform-${classKey}`);
  }

  caseEl.setAttribute('tabindex', '-1');
  caseEl.setAttribute('role', 'button');
  // Keep every slot stable while lazy posters arrive. A poster of unknown
  // size gets a standard portrait slot. Wide game boxes retain their shape.
  const ratio = movie.primaryImageAspectRatio;
  const width = ratio && Number.isFinite(ratio) && ratio > 0 ? ratio : movie.game ? aspect : 2 / 3;
  caseEl.style.setProperty('--case-aspect', String(width));
  caseEl.style.setProperty('--case-depth-ratio', String(depthRatio));
  caseEl.dataset.movieId = movie.id;
  (caseEl as any).movie = movie;

  const front = document.createElement('div');
  front.className = 'case__front';
  const fallback = () => {
    front.classList.add('case__front--missing');
    front.textContent = movie.title;
  };
  if (movie.posterUrl) {
    const image = document.createElement('img');
    image.className = 'case__image';
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', fallback, { once: true });
    image.src = movie.posterUrl;
    front.appendChild(image);
  } else {
    fallback();
  }
  caseEl.appendChild(front);

  const label = document.createElement('span');
  label.className = 'case__title';
  label.textContent = movie.title;
  caseEl.appendChild(label);

  const meta = document.createElement('span');
  meta.className = 'case__meta';
  const requested = (movie.discovery || movie.collectionGap) &&
    (movie.discoveryRequested || isDiscoveryRequested(movie.tmdbId));
  meta.textContent = requested ? (movie.collectionGap ? 'Coming soon' : 'Requested')
    : [movie.year, movie.game ? movie.platform : movie.rating, movie.is4k && '4K'].filter(Boolean).join(' · ');
  caseEl.appendChild(meta);

  // Click event listener to open details screen
  caseEl.addEventListener('click', () => {
    if (document.querySelector('.flat-detail-overlay')) return;
    if (onResult) {
      onResult(caseEl);
      return;
    }
    if (document.querySelector('.flat-search-overlay')) return;

    setFocus(caseEl);

    const mount = caseEl.closest('.flat-store-root') as HTMLElement;
    if (mount) {
      caseEl.classList.remove('is-focused');
      openDetailsOverlay(movie, caseEl, mount);
    }
  });

  return caseEl;
}

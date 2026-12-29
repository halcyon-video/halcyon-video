import { escapeHtml, plotHtml } from '../escape-html';
import type { Movie, Episode } from '../jellyfin';
import { activeProvider, providerForKind, sessionOf } from '../providers/active-provider';
import { connectionForTitle } from '../media-sources';
import { retailAudio } from '../audio';
import { requestMovie, isDiscoveryRequested } from '../jellyseerr';
import { getActiveTheme } from '../themes';
import { flatSignal, mountFlatOverlay } from './flat-lifecycle';
import { flatInputTarget } from './flat-input';
import { resolveEpisodePlaybackArgs } from './flat-playback';

let launchVideoPlaybackFn: ((movie: Movie, overrideItemId?: string, overridePath?: string) => Promise<void>) | null = null;

function logSystemMessage(message: string): void {
  const container = document.getElementById('console-logs-container');
  const now = new Date();
  const timeStr = now.toTimeString().split(' ')[0];
  const formattedText = `[${timeStr}] ${message}`;
  console.log(`[UI Log] ${formattedText}`);
  if (container) {
    const entry = document.createElement('div');
    entry.className = `log-entry system`;
    entry.innerText = formattedText;
    container.appendChild(entry);
    while (container.childNodes.length > 50) {
      container.removeChild(container.firstChild!);
    }
    container.scrollTop = container.scrollHeight;
  }
}

/**
 * The stored connection in the shape a provider wants. The `jellyfin_*` key
 * names are historical: they hold whatever backend this install actually
 * signed in to (see providers/active-provider.ts), so nothing read out of them
 * may assume Jellyfin.
 *
 * `userId` is deliberately NOT part of the "are we connected?" test. It is a
 * Jellyfin concept — a Plex session legitimately carries an empty one — and
 * treating it as a required credential is the gate that made series drill-down
 * dead on Plex installs (GH #66). Token plus address is the whole test; the
 * provider decides for itself whether it needs a user id.
 */
function storedConnection(
  title?: { sourceId?: string } | null
): { server: string; session: ReturnType<typeof sessionOf>; kind?: string } | null {
  // The server THIS title came from (GH #84); the primary when it carries no
  // source, which covers the demo catalog and every pre-#84 install.
  const conn = connectionForTitle(title);
  if (conn) return { server: conn.url, session: conn.session, kind: conn.source.kind };
  const server = localStorage.getItem('jellyfin_url') || '';
  const token = localStorage.getItem('jellyfin_token') || '';
  if (!server || !token) return null;
  const userId = localStorage.getItem('jellyfin_userid') || '';
  return { server, session: sessionOf(token, userId) };
}

export function registerPlaybackLauncher(fn: typeof launchVideoPlaybackFn) {
  launchVideoPlaybackFn = fn;
}

export function openDetailsOverlay(
  movie: Movie,
  originatingCase: HTMLElement,
  mount: HTMLElement
): void {
  // If overlay is already open, do nothing
  if (document.querySelector('.flat-detail-overlay')) return;

  const overlayEl = document.createElement('div');
  overlayEl.className = 'flat-detail-overlay';

  overlayEl.setAttribute('role', 'dialog');
  overlayEl.setAttribute('aria-modal', 'true');
  overlayEl.setAttribute('aria-labelledby', 'flat-detail-heading');

  const facts = [movie.game && movie.platform, movie.year, !movie.game && movie.duration !== 'N/A' && movie.duration,
    movie.rating, movie.is4k && '4K'].filter(Boolean);
  const ratings = [
    movie.communityRating ? `Community ${movie.communityRating.toFixed(1)}/10` : '',
    movie.criticRating ? `Critics ${movie.criticRating}%` : '',
  ].filter(Boolean);
  const credits = [
    ['Director', movie.director === 'Unknown Director' ? '' : movie.director],
    ['Cast', movie.actors?.join(', ')],
    ['Studio', movie.studios?.join(', ')],
  ].filter(([, value]) => value);
  const services = (movie.streamingServices ?? []).filter(service => service.url);
  const service = services.find(s => s.url === movie.streamingUrl) ?? services[0];
  const art = movie.posterUrl || movie.backdropUrl;

  // Determine button text/state
  const isRequested = (movie.discovery || movie.collectionGap) &&
    (movie.discoveryRequested || isDiscoveryRequested(movie.tmdbId));
  let playBtnText = 'Play';
  let playBtnDisabled = '';
  let playBtnIcon = '▶';

  if (movie.game) {
    playBtnText = 'Rent';
  } else if (movie.streaming) {
    const hasUrl = !!(movie.streamingUrl || service);
    if (!hasUrl) {
      playBtnText = 'Link unavailable';
      playBtnDisabled = 'disabled';
    } else {
      playBtnText = 'Check out';
    }
  } else if (movie.discovery || movie.collectionGap) {
    playBtnText = isRequested ? (movie.collectionGap ? 'Coming Soon' : 'Requested') : 'Request';
    playBtnIcon = isRequested ? '✓' : '✦';
    playBtnDisabled = isRequested ? 'disabled' : '';
  } else if (movie.comingSoon) {
    playBtnText = 'Coming Soon';
    playBtnIcon = '';
    playBtnDisabled = 'disabled';
  }

  const kind = movie.game ? 'Game' : movie.isSeries ? 'Series' : 'Movie';
  const serviceName = movie.streamingServiceName || service?.name;
  overlayEl.innerHTML = `
    <div class="flat-detail-container bb-box-back">
      <header class="flat-sleeve-header">
        <span>${escapeHtml(getActiveTheme().brand.name)}</span>
        <span>${kind}</span>
      </header>
      <div class="flat-sleeve-body" tabindex="0" aria-label="Title information">
        ${art ? `<img class="flat-sleeve-art" src="${escapeHtml(art)}" alt="">` : ''}
        <div class="flat-sleeve-summary">
          <h1 class="flat-detail-title" id="flat-detail-heading">${escapeHtml(movie.title)}</h1>
          <div class="flat-detail-meta">${facts.map(escapeHtml).join(' · ')}</div>
          <div class="flat-detail-genres">${escapeHtml(movie.genres?.join(' · '))}</div>
        </div>
        <div class="flat-sleeve-copy">
          <p class="flat-detail-overview">${plotHtml(movie.overview || 'No description available.')}</p>
          ${credits.length ? `<dl class="flat-detail-credits">${credits.map(([label,value]) =>
            `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`).join('')}</dl>` : ''}
          ${ratings.length ? `<p class="flat-detail-ratings">${escapeHtml(ratings.join(' · '))}</p>` : ''}
          ${movie.isSeries && !movie.streaming ? `
            <h2 class="flat-detail-episodes-title">Episodes</h2>
            <div class="flat-detail-episodes-list">Loading episodes…</div>` : ''}
        </div>
      </div>
      <footer class="flat-detail-actions">
        ${movie.streaming && services.length > 1 ? `
          <label class="flat-service">Watch on
            <select aria-label="Streaming service">${services.map(s =>
              `<option ${s === service ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}</select>
          </label>` : movie.streaming && serviceName ? `<span class="flat-service">${escapeHtml(serviceName)}</span>` : ''}
        <button class="flat-detail-btn flat-detail-btn--play" ${playBtnDisabled}>
          <span class="flat-detail-btn-icon" aria-hidden="true">${playBtnIcon}</span>
          <span class="flat-detail-btn-text">${playBtnText}</span>
        </button>
        <button class="flat-detail-btn flat-detail-btn--close">Close</button>
      </footer>
    </div>
  `;
  const unmount = mountFlatOverlay(mount, overlayEl);
  const picture = overlayEl.querySelector<HTMLImageElement>('.flat-sleeve-art');
  picture?.addEventListener('error', () => picture.remove(), { once: true });
  const reader = overlayEl.querySelector<HTMLElement>('.flat-sleeve-body')!;
  const choice = movie.streaming && services.length > 1 ? overlayEl.querySelector('select') : null;

  // Trigger CSS transition
  requestAnimationFrame(() => {
    overlayEl.classList.add('visible');
  });

  // Focusable elements management
  const playBtn = overlayEl.querySelector('.flat-detail-btn--play') as HTMLButtonElement;
  const closeBtn = overlayEl.querySelector('.flat-detail-btn--close') as HTMLButtonElement;

  const items: HTMLElement[] = [playBtn, closeBtn];
  let focusedIndex = playBtnDisabled ? 1 : 0;
  let episodesList: Episode[] = [];

  const setOverlayFocus = (index: number) => {
    // Remove existing focus
    items.forEach(el => el.classList.remove('is-focused'));
    
    focusedIndex = index === 0 && playBtn.disabled ? 1 : index;
    const activeEl = items[focusedIndex];
    if (activeEl) {
      activeEl.classList.add('is-focused');
      activeEl.focus({ preventScroll: true });
      // Scroll focused episode into view if it's inside the scrollable list
      if (focusedIndex >= 2) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  };

  const closeOverlay = () => {
    window.removeEventListener('keydown', handleKeydown);
    
    unmount();
    originatingCase.classList.add('is-focused');
    originatingCase.focus({ preventScroll: true });
  };

  // GH #71 (latent, do not naively fix): ep.path can legitimately be ''.
  // That does NOT need "recovering" here — resolveEpisodePlaybackArgs's own
  // comment has the full trap this replaced (a prior version passed an
  // episode id where fetchFirstEpisodeOfSeries wants a series id; "fixing"
  // that argument instead of removing the call would start playing the
  // series' first episode no matter which one was clicked). Read it before
  // touching this function.
  const playEpisode = async (ep: Episode) => {
    const { itemId, path } = resolveEpisodePlaybackArgs(ep);
    await launchVideoPlaybackFn?.(movie, itemId, path);
  };

  const handleKeydown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || !flatInputTarget()) return;
    if (e.key === 'Backspace' || e.key === 'Escape') {
      closeOverlay();
    } else if (choice && document.activeElement === choice) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') setOverlayFocus(0);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const delta = e.key === 'ArrowLeft' ? -1 : 1;
        choice.selectedIndex = (choice.selectedIndex + delta + services.length) % services.length;
      } else return;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (focusedIndex < 2) setOverlayFocus(1 - focusedIndex);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const down = e.key === 'ArrowDown';
      if (!down && focusedIndex < 2 && choice && reader.scrollTop === 0) {
        items.forEach(item => item.classList.remove('is-focused'));
        choice.focus({ preventScroll: true });
      } else if (focusedIndex >= 2) {
        const next = focusedIndex + (down ? 1 : -1);
        setOverlayFocus(next < 2 || next >= items.length ? 0 : next);
      } else if (items.length > 2 && down) {
        setOverlayFocus(2);
      } else {
        reader.scrollBy({ top: (down ? 1 : -1) * Math.max(60, reader.clientHeight * .7) });
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      items[focusedIndex]?.click();
    } else return;
    e.preventDefault();
  };

  overlayEl.addEventListener('focusin', event => {
    const index = items.indexOf(event.target as HTMLElement);
    if (index < 0 && event.target !== choice) return;
    items.forEach((item, i) => item.classList.toggle('is-focused', i === index));
    if (index >= 0) focusedIndex = index;
  });

  // Wire event handlers
  playBtn.addEventListener('click', async () => {
    if (movie.streaming) {
      const url = choice ? services[choice.selectedIndex]?.url : movie.streamingUrl || service?.url;
      if (!url) return;
      logSystemMessage(`[System] Opening streaming checkout for "${movie.title}"...`);
      try {
        window.open(url, '_blank', 'noopener');
      } catch {
        logSystemMessage(`[System] Couldn't open the link for "${movie.title}" (popup blocked?).`);
      }
      return;
    }
    if (movie.game || movie.steamAppId) {
      // Use the same provider dispatch as the 3D store and home rentals.
      // In particular, Steam games must never fall through to RomM's demo card.
      closeOverlay();
      await launchVideoPlaybackFn?.(movie);
    } else if (movie.discovery || movie.collectionGap) {
      if (typeof movie.tmdbId !== 'number') return;
      logSystemMessage(`[System] Requesting "${movie.title}"...`);
      const success = await requestMovie(movie.tmdbId);
      if (success) {
        movie.discoveryRequested = true;
        retailAudio.playCheckoutChime();
        logSystemMessage(`[System] Requested "${movie.title}" -- it'll show as REQUESTED here once it's picked up.`);

        // Keep status with the shelf caption, outside the artwork.
        const status = originatingCase.querySelector('.case__meta');
        if (status) status.textContent = movie.collectionGap ? 'Coming soon' : 'Requested';

        // Disable the button and change its text
        playBtn.disabled = true;
        setOverlayFocus(1);
        const btnTextEl = playBtn.querySelector('.flat-detail-btn-text');
        if (btnTextEl) btnTextEl.textContent = movie.collectionGap ? 'Coming Soon' : 'Requested';
        const btnIconEl = playBtn.querySelector('.flat-detail-btn-icon');
        if (btnIconEl) btnIconEl.textContent = '✓';
      } else {
        logSystemMessage(`[System] Failed to request "${movie.title}" (Jellyseerr unreachable or rejected the request).`);
      }
    } else {
      if (movie.isSeries) {
        if (episodesList.length > 0) {
          await playEpisode(episodesList[0]);
        }
      } else {
        await launchVideoPlaybackFn?.(movie);
      }
    }
  });

  closeBtn.addEventListener('click', () => {
    closeOverlay();
  });

  // Streaming series open on the service, not on the local server.
  if (movie.isSeries && !movie.streaming) {
    const listContainer = overlayEl.querySelector('.flat-detail-episodes-list') as HTMLElement;

    // Through the ACTIVE provider, never straight at jellyfin.ts. This file
    // called Jellyfin's episode endpoints by hand, so on a Plex install the
    // request went to a Plex server in Jellyfin's shape, 404'd, and every
    // series in 2.5D read "No episodes found." (GH #66). Wrapped in an async
    // function so an unresolvable provider kind rejects into the catch below
    // rather than throwing out of the overlay build.
    const loadEpisodes = async (): Promise<Episode[]> => {
      const conn = storedConnection(movie);
      if (!conn) return [];
      return providerForKind(conn.kind ?? activeProvider().id)
        .fetchSeriesEpisodes(conn.server, conn.session, movie.id);
    };

    loadEpisodes()
      .then(episodes => {
        episodesList = episodes;
        if (listContainer) {
          listContainer.innerHTML = '';
          if (episodes.length === 0) {
            listContainer.innerHTML = '<div class="flat-detail-episodes-empty">No episodes found.</div>';
          } else {
            episodes.forEach((ep) => {
              const epEl = document.createElement('button');
              epEl.className = 'flat-detail-episode-item';
              epEl.innerHTML = `
                <div class="flat-detail-episode-info">
                  <span class="flat-detail-episode-number">Season ${ep.seasonNumber}, Episode ${ep.episodeNumber}</span>
                  <span class="flat-detail-episode-name">${escapeHtml(ep.name || 'Episode ' + ep.episodeNumber)}</span>
                </div>
                <div class="flat-detail-episode-play">▶</div>
              `;
              epEl.addEventListener('click', async () => {
                await playEpisode(ep);
              });
              listContainer.appendChild(epEl);
              items.push(epEl);
            });
          }
        }
      })
      .catch(err => {
        console.error('Error fetching series episodes:', err);
        if (listContainer) {
          listContainer.innerHTML = '<div class="flat-detail-episodes-error">Error loading episodes.</div>';
        }
      });
  }

  // Set initial focus
  setOverlayFocus(focusedIndex);

  // Register keydown listener. closeOverlay removes it explicitly; the session
  // signal is a safety net so a mode swap with the overlay still open can't
  // leave it bound to fight the 3D store's input.
  window.addEventListener('keydown', handleKeydown, { signal: flatSignal() });
}

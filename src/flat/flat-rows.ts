import { JellyfinLibrary, Movie } from '../jellyfin';
import { activeMediaCutoff } from '../media-release-date';
import { getSetting } from '../settings';
import { selectNewReleases } from '../store-new-releases';
import { createCase } from './flat-case';
import { flatSignal } from './flat-lifecycle';
import { setFocus } from './flat-nav';

export function buildLibraryRows(
  library: JellyfinLibrary,
  gameMovies: Movie[] = [],
  discoveryMovies: Movie[] = []
): HTMLElement {
  const container = document.createElement('div');
  container.className = 'flat-rows-container';

  // 1. New Releases Row
  const newReleasesList = selectNewReleases(library.movies, activeMediaCutoff(), getSetting('bb_new_releases'));

  if (newReleasesList.length > 0) {
    const newReleasesRow = createRowElement('New Releases', newReleasesList);
    container.appendChild(newReleasesRow);
  }

  // 2. Genre Rows
  const genreMap = new Map<string, Movie[]>();
  library.movies.forEach(movie => {
    if (movie.genres && movie.genres.length > 0) {
      movie.genres.forEach(genre => {
        if (!genreMap.has(genre)) {
          genreMap.set(genre, []);
        }
        genreMap.get(genre)!.push(movie);
      });
    }
  });

  // Sort genres alphabetically
  const genres = Array.from(genreMap.keys()).sort();

  genres.forEach(genre => {
    const genreMovies = genreMap.get(genre)!;
    if (genreMovies.length > 0) {
      // Cap at 60 cases
      const cappedMovies = genreMovies.slice(0, 60);
      const genreRow = createRowElement(genre, cappedMovies);
      container.appendChild(genreRow);
    }
  });

  // Home videos and films the server found no metadata for have no genre. In
  // no row at all, they could only be found by someone who knew to search.
  const noGenre = library.movies.filter(movie => !movie.genres?.length);
  if (noGenre.length > 0) {
    container.appendChild(createRowElement('More Titles', noGenre.slice(0, 60)));
  }

  // 3. Game Rows (one row per platform)
  if (gameMovies.length > 0) {
    const platformMap = new Map<string, Movie[]>();
    gameMovies.forEach(game => {
      if (game.platform) {
        if (!platformMap.has(game.platform)) {
          platformMap.set(game.platform, []);
        }
        platformMap.get(game.platform)!.push(game);
      }
    });

    // Sort platform names alphabetically
    const platforms = Array.from(platformMap.keys()).sort();

    platforms.forEach(platform => {
      const platformGames = platformMap.get(platform)!;
      if (platformGames.length > 0) {
        const cappedGames = platformGames.slice(0, 60);
        const gameRow = createRowElement(platform, cappedGames);
        container.appendChild(gameRow);
      }
    });
  }

  // 4. Discovery Row
  if (discoveryMovies.length > 0) {
    const discoveryRow = createRowElement('COMING SOON / REQUEST IT', discoveryMovies.slice(0, 60));
    container.appendChild(discoveryRow);
  }

  return container;
}

function createRowElement(title: string, movies: Movie[]): HTMLElement {
  const row = document.createElement('div');
  row.className = 'flat-row';

  const rowTitle = document.createElement('h3');
  rowTitle.className = 'flat-row-title';
  rowTitle.textContent = title;
  const heading = document.createElement('div');
  heading.className = 'flat-row-heading';
  heading.appendChild(rowTitle);
  const count = document.createElement('span');
  count.className = 'flat-row-count';
  count.textContent = movies.length === 1 ? '1 title' : movies.length + ' titles';
  heading.appendChild(count);
  row.appendChild(heading);

  const scrollContainer = document.createElement('div');
  scrollContainer.className = 'flat-row-scroll-container';

  movies.forEach(movie => {
    const caseEl = createCase(movie);
    scrollContainer.appendChild(caseEl);
  });

  // The remote steps one case at a time. Mouse users can page a shelf
  // without a horizontal wheel. Touch keeps its native, continuous pan.
  for (const direction of [-1, 1]) {
    const turn = document.createElement('button');
    turn.className = 'flat-row-turn';
    turn.setAttribute('tabindex', '-1');
    turn.setAttribute('aria-label', (direction < 0 ? 'Previous' : 'Next') + ' titles in ' + title);
    turn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>';
    heading.appendChild(turn);
  }

  row.appendChild(scrollContainer);
  return row;
}

// Observe mounted tracks only. The poster slots have fixed sizes, so their
// scroll range can change on resize, but never as more images decode.
export function bindShelfControls(rows: HTMLElement) {
  const signal = flatSignal();
  const refresh = (track: HTMLElement) => {
    const [prev, next] = track.parentElement!.querySelectorAll<HTMLButtonElement>('.flat-row-turn');
    const end = track.scrollWidth - track.clientWidth;
    prev.hidden = next.hidden = end <= 1;
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= end - 1;
  };
  const observer = new ResizeObserver(entries => {
    for (const entry of entries) refresh(entry.target as HTMLElement);
  });
  signal?.addEventListener('abort', () => observer.disconnect(), { once: true });
  for (const track of rows.querySelectorAll<HTMLElement>('.flat-row-scroll-container')) {
    observer.observe(track);
    track.addEventListener('scroll', () => refresh(track), { passive: true });
    const buttons = track.parentElement!.querySelectorAll<HTMLButtonElement>('.flat-row-turn');
    buttons.forEach((btn, i) => btn.addEventListener('click', () => {
      const gutter = parseFloat(getComputedStyle(track).paddingLeft);
      const start = track.scrollLeft + gutter;
      const end = track.scrollLeft + track.clientWidth - gutter;
      const cases = Array.from(track.querySelectorAll<HTMLElement>('.case'));
      // Page onto the first case that wasn't entirely shown. Align its
      // near edge, leaving room to read the label on both ends.
      const first = i ? cases.find(c => c.offsetLeft + c.offsetWidth > end + 1)
        : cases.reverse().find(c => c.offsetLeft < start - 1);
      if (!first) return;
      track.scrollLeft = i ? first.offsetLeft - gutter
        : first.offsetLeft + first.offsetWidth + gutter - track.clientWidth;
      setFocus(first);
    }));
  }
}

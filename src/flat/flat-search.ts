import { JellyfinLibrary, Movie } from '../jellyfin';
import { createCase } from './flat-case';
import { openDetailsOverlay } from './flat-detail';
import { flatInputTarget } from './flat-input';
import { flatSignal, mountFlatOverlay } from './flat-lifecycle';

let originatingFocusElement: HTMLElement | null = null;
let currentSearchOverlay: HTMLElement | null = null;
let onSearchClosed: (() => void) | undefined;
let unmountSearch: (() => void) | undefined;
let searchDebounceTimer: number | null = null;

// Cheap module-state check other modules (flat-nav.ts) can use instead of a document-wide
// `document.querySelector('.flat-search-overlay')` scan on every keydown/mouseover (#119).
export function isFlatSearchOverlayOpen(): boolean {
  return currentSearchOverlay !== null;
}

// Cap on rendered result cases per keystroke — matches the existing 60-item
// row caps in flat-rows.ts. Keeps the DOM rebuild (and its lazy poster loads)
// bounded even when a short/fuzzy query matches most of a large library.
const MAX_SEARCH_RESULTS = 60;

// Debounce delay for re-running search on input — avoids a full grid teardown
// + rebuild on every keystroke while typing.
const SEARCH_DEBOUNCE_MS = 120;

// Fuzzy search utility
function fuzzyMatch(text: string, query: string): boolean {
  const cleanText = text.toLowerCase();
  const cleanQuery = query.toLowerCase();
  
  // Try direct substring match first for better relevance
  if (cleanText.includes(cleanQuery)) return true;
  
  // Fall back to subsequence match (fuzzy)
  let queryIdx = 0;
  for (let i = 0; i < cleanText.length; i++) {
    if (cleanText[i] === cleanQuery[queryIdx]) {
      queryIdx++;
      if (queryIdx === cleanQuery.length) return true;
    }
  }
  return cleanQuery.length === 0;
}

export function openFlatSearchOverlay(
  libraries: JellyfinLibrary[],
  currentLibraryId: string | null,
  mount: HTMLElement,
  initialQuery?: string,
  onClose?: () => void
): void {
  // Prevent duplicate overlays
  if (currentSearchOverlay) return;
  onSearchClosed = onClose;

  // Remember what was focused before opening search
  originatingFocusElement = document.querySelector('.case.is-focused, .flat-library-card.is-focused, .flat-menu-btn.is-focused, .flat-back-btn.is-focused') as HTMLElement;
  if (originatingFocusElement) {
    originatingFocusElement.classList.remove('is-focused');
  }

  // Create overlay
  const overlay = document.createElement('div');
  overlay.className = 'flat-search-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Search titles');
  currentSearchOverlay = overlay;

  overlay.innerHTML = `
    <div class="flat-search-container">
      <header class="flat-search-header">
        <button type="button" class="flat-search-back" aria-label="Back to browsing">← Back</button>
        <label class="flat-search-input-wrapper">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
          </svg>
          <input type="search" class="flat-search-input" aria-label="Search by title, director or genre" placeholder="Title, director or genre" autocomplete="off" />
        </label>
      </header>
      <div class="flat-search-status" role="status"></div>
      <div class="flat-search-results-container">
        <div class="flat-search-results-grid"></div>
      </div>
    </div>
  `;

  unmountSearch = mountFlatOverlay(mount, overlay);
  flatSignal()?.addEventListener('abort', closeFlatSearchOverlay, { once: true });

  const searchInput = overlay.querySelector('.flat-search-input') as HTMLInputElement;
  const resultsGrid = overlay.querySelector('.flat-search-results-grid') as HTMLElement;

  const back = overlay.querySelector<HTMLButtonElement>('.flat-search-back')!;
  const status = overlay.querySelector<HTMLElement>('.flat-search-status')!;
  back.addEventListener('click', closeFlatSearchOverlay);

  // Collect movies to search
  let allMovies: Movie[] = [];
  let scope = 'All libraries';
  if (currentLibraryId) {
    const activeLib = libraries.find(l => l.id === currentLibraryId);
    if (activeLib) {
      allMovies = activeLib.movies;
      scope = activeLib.name;
    }
  } else {
    // Search across all libraries
    const seen = new Set<string>();
    libraries.forEach(lib => {
      lib.movies.forEach(m => {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          allMovies.push(m);
        }
      });
    });
  }

  // Setup keydown listener for general navigation inside search
  const handleOverlayKeydown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || !flatInputTarget() || document.querySelector('.flat-detail-overlay')) return;
    const focused = document.activeElement as HTMLElement;
    const isInputFocused = focused === searchInput;

    if (e.key === 'Escape') {
      closeFlatSearchOverlay();
      e.preventDefault();
      return;
    }

    if (e.key === 'Backspace' && isInputFocused && searchInput.value.length === 0) {
      closeFlatSearchOverlay();
      e.preventDefault();
      return;
    }

    const cases = Array.from(resultsGrid.querySelectorAll('.case')) as HTMLElement[];

    if (focused === back) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Backspace') {
        closeFlatSearchOverlay();
        e.preventDefault();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        setSearchFocus(searchInput);
        e.preventDefault();
      }
    } else if (isInputFocused) {
      if (e.key === 'ArrowUp') {
        setSearchFocus(back);
        e.preventDefault();
      } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
        if (searchDebounceTimer !== null) {
          window.clearTimeout(searchDebounceTimer);
          searchDebounceTimer = null;
          performSearch();
        }
        const first = resultsGrid.querySelector<HTMLElement>('.case');
        if (first) setSearchFocus(first);
        e.preventDefault();
      }
    } else {
      // Focus is on a result case
      if (e.key === 'Backspace') {
        closeFlatSearchOverlay();
        e.preventDefault();
        return;
      }

      if (e.key === 'Enter') {
        const movie = (focused as any).movie as Movie;
        if (movie) {
          focused.classList.remove('is-focused');
          openDetailsOverlay(movie, focused, mount);
        }
        e.preventDefault();
        return;
      }

      if (e.key === 'ArrowLeft') {
        const next = navigateSearchGrid(cases, focused, 'ArrowLeft');
        if (next) setSearchFocus(next);
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        const next = navigateSearchGrid(cases, focused, 'ArrowRight');
        if (next) setSearchFocus(next);
        e.preventDefault();
      } else if (e.key === 'ArrowDown') {
        const next = navigateSearchGrid(cases, focused, 'ArrowDown');
        if (next) setSearchFocus(next);
        e.preventDefault();
      } else if (e.key === 'ArrowUp') {
        const next = navigateSearchGrid(cases, focused, 'ArrowUp');
        if (next) {
          setSearchFocus(next);
        } else {
          // If no element directly above, return focus to search input
          setSearchFocus(searchInput);
        }
        e.preventDefault();
      }
    }
  };

  overlay.addEventListener('keydown', handleOverlayKeydown);

  // Mouse hover event delegation for focus
  overlay.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || (!e.movementX && !e.movementY)) return;
    if (document.activeElement === searchInput || document.querySelector('.flat-detail-overlay')) return;
    const target = e.target as HTMLElement;
    const caseEl = target.closest('.case') as HTMLElement;
    if (caseEl && document.activeElement !== caseEl) {
      setSearchFocus(caseEl, false);
    }
  });

  // Perform search on input change
  const performSearch = () => {
    const query = searchInput.value.trim();
    resultsGrid.innerHTML = '';
    resultsGrid.parentElement!.scrollTop = 0;
    status.textContent = scope;

    if (query.length === 0) {
      resultsGrid.innerHTML = `
        <div class="flat-search-empty-state">
          <h3 class="flat-search-empty-title">Find a title</h3>
          <p class="flat-search-empty-text">Search by title, director or genre.</p>
        </div>
      `;
      return;
    }

    const filtered = allMovies.filter(m => {
      return (
        fuzzyMatch(m.title, query) ||
        (m.director && fuzzyMatch(m.director, query)) ||
        (m.genres && m.genres.some(g => fuzzyMatch(g, query)))
      );
    });

    if (filtered.length === 0) {
      resultsGrid.innerHTML = `
        <div class="flat-search-empty-state">
          <h3 class="flat-search-empty-title">No matches</h3>
          <p class="flat-search-empty-text"></p>
        </div>
      `;
      // textContent, not template interpolation: the query is user input
      const emptyText = resultsGrid.querySelector('.flat-search-empty-text');
      if (emptyText) emptyText.textContent = `We couldn't find any matches for "${query}".`;
      return;
    }

    const count = filtered.length > MAX_SEARCH_RESULTS
      ? 'Showing ' + MAX_SEARCH_RESULTS + ' of ' + filtered.length
      : filtered.length === 1 ? '1 match' : filtered.length + ' matches';
    status.textContent = scope + ' · ' + count;
    filtered.slice(0, MAX_SEARCH_RESULTS).forEach(movie => {
      const caseEl = createCase(movie, item => {
        setSearchFocus(item, false);
        item.classList.remove('is-focused');
        openDetailsOverlay(movie, item, mount);
      });
      caseEl.setAttribute('tabindex', '0');
      resultsGrid.appendChild(caseEl);
    });
  };

  const debouncedSearch = () => {
    if (searchDebounceTimer !== null) {
      window.clearTimeout(searchDebounceTimer);
    }
    searchDebounceTimer = window.setTimeout(() => {
      searchDebounceTimer = null;
      performSearch();
    }, SEARCH_DEBOUNCE_MS);
  };

  searchInput.addEventListener('input', debouncedSearch);

  searchInput.addEventListener('focus', () => {
    resultsGrid.querySelector('.is-focused')?.classList.remove('is-focused');
  });
  searchInput.focus();

  if (initialQuery) {
    searchInput.value = initialQuery;
    performSearch();
  } else {
    performSearch();
  }

  // Trigger CSS transition animation
  requestAnimationFrame(() => {
    overlay.classList.add('visible');
  });
}

export function closeFlatSearchOverlay(): void {
  if (!currentSearchOverlay) return;

  flatSignal()?.removeEventListener('abort', closeFlatSearchOverlay);
  currentSearchOverlay = null;
  onSearchClosed?.();
  onSearchClosed = undefined;

  if (searchDebounceTimer !== null) {
    window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }

  unmountSearch?.();
  unmountSearch = undefined;
  if (originatingFocusElement?.isConnected) {
    originatingFocusElement.classList.add('is-focused');
    originatingFocusElement.focus({ preventScroll: true });
  }
  originatingFocusElement = null;
}

function setSearchFocus(el: HTMLElement, reveal = true) {
  currentSearchOverlay?.querySelector('.is-focused')?.classList.remove('is-focused');
  if (el.classList.contains('case')) el.classList.add('is-focused');
  el.focus({ preventScroll: true });
  if (reveal) el.scrollIntoView({ block: 'nearest' });
}

// Geometric spatial navigation in search results grid
function navigateSearchGrid(
  cases: HTMLElement[],
  current: HTMLElement,
  direction: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'
): HTMLElement | null {
  const currentRect = current.getBoundingClientRect();
  const currentCenterX = currentRect.left + currentRect.width / 2;
  const currentCenterY = currentRect.top + currentRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const card of cases) {
    if (card === current) continue;
    const rect = card.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = centerX - currentCenterX;
    const dy = centerY - currentCenterY;

    let isMatch = false;
    if (direction === 'ArrowLeft' && dx < -10 && Math.abs(dy) < rect.height) {
      isMatch = true;
    } else if (direction === 'ArrowRight' && dx > 10 && Math.abs(dy) < rect.height) {
      isMatch = true;
    } else if (direction === 'ArrowUp' && dy < -10) {
      isMatch = true;
    } else if (direction === 'ArrowDown' && dy > 10) {
      isMatch = true;
    }

    if (isMatch) {
      const distance = Math.sqrt(dx * dx + dy * dy);
      const perpendicularDistance = (direction === 'ArrowLeft' || direction === 'ArrowRight') ? Math.abs(dy) : Math.abs(dx);
      const score = distance + perpendicularDistance * 2;
      if (score < bestScore) {
        bestScore = score;
        best = card;
      }
    }
  }

  return best;
}

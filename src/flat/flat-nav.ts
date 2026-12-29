import { openDetailsOverlay } from './flat-detail';
import { Movie } from '../jellyfin';
import { isFlatSearchOverlayOpen } from './flat-search';
import { flatSignal } from './flat-lifecycle';
import { flatInputTarget } from './flat-input';

// Cached reference to whichever element currently carries `.is-focused` among the ones this
// module manages (.case / .flat-library-card / .flat-back-btn / .flat-menu-btn). Kept in sync
// by setFocus/setButtonFocus/setLibraryFocus below. A couple of other modules (the details
// overlay, the settings drawer) save/restore focus by adding/removing the class directly on
// that same DOM node around a modal, and a fresh library render can focus a brand-new node
// directly on an empty-library fallback — both are handled safely because every read below
// re-validates the cache (identity + class + still-attached) before trusting it, and falls
// back to the original full-document query when it's stale. This turns the `.is-focused`
// lookups that used to run on every keydown repeat AND every mouseover case-crossing
// (#101, #119) into O(1) reads in the common case instead of scanning a ~10-20k node tree.
let focusedElement: HTMLElement | null = null;

function getCurrentFocused(): HTMLElement | null {
  if (focusedElement && document.body.contains(focusedElement) && focusedElement.classList.contains('is-focused')) {
    return focusedElement;
  }
  focusedElement = document.querySelector(
    '.case.is-focused, .flat-library-card.is-focused, .flat-back-btn.is-focused, .flat-menu-btn.is-focused'
  ) as HTMLElement | null;
  return focusedElement;
}

// Up/down follows the line of sight, not the source shelf's catalog index.
// Measure in viewport coordinates so different scroll offsets and case widths
// (including landscape games) are both accounted for. Never pan the destination.
function caseAtColumn(row: Element, source: HTMLElement): HTMLElement | null {
  const track = row.querySelector('.flat-row-scroll-container');
  if (!track) return null;
  const bounds = track.getBoundingClientRect();
  const from = source.getBoundingClientRect();
  const x = Math.max(bounds.left, Math.min(bounds.right, from.left + from.width / 2));
  let nearest: HTMLElement | null = null;
  let distance = Infinity;
  for (const item of track.querySelectorAll<HTMLElement>('.case')) {
    const { left, right } = item.getBoundingClientRect();
    if (right <= bounds.left) continue;
    if (left >= bounds.right) break;
    const gap = Math.max(left - x, x - right, 0);
    if (gap < distance) {
      nearest = item;
      distance = gap;
      if (gap === 0) break;
    }
  }
  return nearest;
}

function focusShelf(row: Element | null, source: HTMLElement) {
  const target = row && caseAtColumn(row, source);
  if (target) setFocus(target, 'vertical');
}

// Only the axis being navigated may move. Keep already visible rows/cases
// still and reveal the leading/trailing gutter when stepping past the edge.
function revealCase(item: HTMLElement, axis: 'horizontal' | 'vertical') {
  const track = item.closest<HTMLElement>('.flat-row-scroll-container');
  const row = item.closest<HTMLElement>('.flat-row');
  const content = item.closest<HTMLElement>('.flat-content');
  if (!track || !row || !content) return;

  if (axis === 'horizontal') {
    const gutter = parseFloat(getComputedStyle(track).paddingLeft);
    const left = item.offsetLeft - gutter;
    const right = item.offsetLeft + item.offsetWidth + gutter - track.clientWidth;
    if (left < track.scrollLeft) track.scrollLeft = left;
    else if (right > track.scrollLeft) track.scrollLeft = right;
  }

  const top = row.offsetTop;
  const bottom = top + row.offsetHeight - content.clientHeight;
  if (top < content.scrollTop) content.scrollTop = top;
  else if (bottom > content.scrollTop) content.scrollTop = Math.min(top, bottom);
}

export function setButtonFocus(el: HTMLElement) {
  const current = getCurrentFocused();
  if (current) current.classList.remove('is-focused');

  el.classList.add('is-focused');
  el.focus({ preventScroll: true });
  focusedElement = el;
}

export function setFocus(caseEl: HTMLElement, axis?: 'horizontal' | 'vertical') {
  const current = getCurrentFocused();
  if (current) current.classList.remove('is-focused');

  // Add focus class to the target case
  caseEl.classList.add('is-focused');
  caseEl.focus({ preventScroll: true });
  focusedElement = caseEl;

  if (axis) revealCase(caseEl, axis);
}

export function setLibraryFocus(el: HTMLElement) {
  const current = getCurrentFocused();
  if (current) current.classList.remove('is-focused');

  el.classList.add('is-focused');
  el.focus({ preventScroll: true });
  focusedElement = el;
  el.scrollIntoView({ block: 'nearest' });
}

// Geometric spatial navigation
function navigateSpatialGrid(
  elements: HTMLElement[],
  current: HTMLElement,
  direction: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'
): HTMLElement | null {
  const currentRect = current.getBoundingClientRect();
  const currentCenterX = currentRect.left + currentRect.width / 2;
  const currentCenterY = currentRect.top + currentRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const card of elements) {
    if (card === current) continue;
    const rect = card.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = centerX - currentCenterX;
    const dy = centerY - currentCenterY;

    let isMatch = false;
    if (direction === 'ArrowLeft' && dx < -10 && Math.abs(dy) < Math.max(rect.height, currentRect.height)) {
      isMatch = true;
    } else if (direction === 'ArrowRight' && dx > 10 && Math.abs(dy) < Math.max(rect.height, currentRect.height)) {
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

export function initFlatNavigation() {
  // 1. Keyboard navigation listener
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || !flatInputTarget() || e.ctrlKey || e.metaKey || e.altKey) return;
    // If details overlay is open, do nothing
    if (document.querySelector('.flat-detail-overlay')) {
      return;
    }
    // If search overlay is open, do nothing (cheap module-state check instead of a
    // document-wide query — see isFlatSearchOverlayOpen; #119)
    if (isFlatSearchOverlayOpen()) {
      return;
    }
    // Also if settings drawer is open, don't run regular nav
    if (document.getElementById('settings-drawer-overlay')?.classList.contains('visible')) {
      return;
    }

    // At a navigation boundary the surface still owns the arrow: do not
    // let the browser scroll the page just because there is no next item.
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' ', 'Escape', 'Backspace'].includes(e.key)) {
      e.preventDefault();
    }

    // ─── Dropdown Menu Mode ───
    const dropdown = document.getElementById('flat-menu-dropdown');
    if (dropdown && dropdown.classList.contains('visible')) {
      const items = Array.from(dropdown.querySelectorAll('.flat-menu-item')) as HTMLElement[];
      const activeItem = dropdown.querySelector('.flat-menu-item.is-focused') as HTMLElement;
      let idx = items.indexOf(activeItem);

      if (e.key === 'ArrowDown') {
        idx = idx === -1 ? 0 : (idx + 1) % items.length;
        items.forEach((item, i) => item.classList.toggle('is-focused', i === idx));
        items[idx].focus({ preventScroll: true });
        e.preventDefault();
      } else if (e.key === 'ArrowUp') {
        idx = idx === -1 ? items.length - 1 : (idx - 1 + items.length) % items.length;
        items.forEach((item, i) => item.classList.toggle('is-focused', i === idx));
        items[idx].focus({ preventScroll: true });
        e.preventDefault();
      } else if (e.key === 'Enter' || e.key === ' ') {
        const target = activeItem || items[0];
        if (target) {
          target.click();
        }
        e.preventDefault();
      } else if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'ArrowLeft') {
        const menuBtn = document.getElementById('btn-flat-menu') || document.querySelector('.flat-menu-btn') as HTMLElement;
        dropdown.classList.remove('visible');
        if (menuBtn) {
          menuBtn.setAttribute('aria-expanded', 'false');
          setButtonFocus(menuBtn);
        }
        e.preventDefault();
      }
      return;
    }

    // Shared cache-aware lookup for the mode checks below, replacing four separate
    // document-wide `.is-focused` queries per keydown event (#119).
    const currentFocus = getCurrentFocused();

    // ─── Header Menu Button Mode ───
    const focusedMenu = currentFocus?.classList.contains('flat-menu-btn') ? currentFocus : null;
    if (focusedMenu) {
      const headerBtns = Array.from(document.querySelectorAll('.flat-header .flat-menu-btn')) as HTMLElement[];
      const btnIdx = headerBtns.indexOf(focusedMenu);

      if (e.key === 'Escape' || e.key === 'Backspace' || e.key.toLowerCase() === 'q') {
        const menuBtn = document.getElementById('btn-flat-menu');
        if (menuBtn) setButtonFocus(menuBtn);
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        if (btnIdx >= 0 && btnIdx < headerBtns.length - 1) {
          setButtonFocus(headerBtns[btnIdx + 1]);
          e.preventDefault();
          return;
        }
      } else if (e.key === 'ArrowLeft') {
        if (btnIdx > 0) {
          setButtonFocus(headerBtns[btnIdx - 1]);
          e.preventDefault();
          return;
        } else {
          const backBtn = document.querySelector('.flat-back-btn') as HTMLElement;
          if (backBtn) {
            setButtonFocus(backBtn);
            e.preventDefault();
            return;
          }
        }
      } else if (e.key === 'ArrowDown') {
        const backBtn = document.querySelector('.flat-back-btn') as HTMLElement;
        if (backBtn) {
          focusShelf(document.querySelector('.flat-row'), focusedMenu);
        } else {
          const libraryCards = Array.from(document.querySelectorAll('.flat-library-card')) as HTMLElement[];
          if (libraryCards.length > 0) {
            const btnRect = focusedMenu.getBoundingClientRect();
            const btnCenter = btnRect.left + btnRect.width / 2;
            let bestCard = libraryCards[0];
            let bestDist = Infinity;
            for (const c of libraryCards) {
              const cRect = c.getBoundingClientRect();
              const dist = Math.abs(cRect.left + cRect.width / 2 - btnCenter);
              if (dist < bestDist) {
                bestDist = dist;
                bestCard = c;
              }
            }
            setLibraryFocus(bestCard);
          } else {
            const firstCase = document.querySelector('.case') as HTMLElement;
            if (firstCase) setFocus(firstCase);
          }
        }
        e.preventDefault();
      } else if (e.key === 'Enter' || e.key === ' ') {
        focusedMenu.click();
        e.preventDefault();
      }
      return;
    }

    // ─── Inline Back Button Mode ───
    const focusedBack = currentFocus?.classList.contains('flat-back-btn') ? currentFocus : null;
    if (focusedBack) {
      if (e.key === 'ArrowUp') {
        const headerBtns = Array.from(document.querySelectorAll('.flat-header .flat-menu-btn')) as HTMLElement[];
        const targetBtn = headerBtns[0] || (document.getElementById('btn-flat-menu') as HTMLElement);
        if (targetBtn) {
          setButtonFocus(targetBtn);
        }
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        const headerBtns = Array.from(document.querySelectorAll('.flat-header .flat-menu-btn')) as HTMLElement[];
        if (headerBtns.length > 0) {
          setButtonFocus(headerBtns[0]);
          e.preventDefault();
          return;
        }
        const firstCase = document.querySelector('.case') as HTMLElement;
        if (firstCase) {
          setFocus(firstCase);
          e.preventDefault();
          return;
        }
      } else if (e.key === 'ArrowDown') {
        focusShelf(document.querySelector('.flat-row'), focusedBack);
        e.preventDefault();
      } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Backspace' || e.key === 'Escape') {
        focusedBack.click();
        e.preventDefault();
      }
      return;
    }

    const libraryCards = Array.from(document.querySelectorAll('.flat-library-card')) as HTMLElement[];
    if (libraryCards.length > 0) {
      // ─── Library Selector Grid Mode ───
      const focusedCard = currentFocus?.classList.contains('flat-library-card') ? currentFocus : null;
      if (!focusedCard) {
        setLibraryFocus(libraryCards[0]);
        e.preventDefault();
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        focusedCard.click();
        e.preventDefault();
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Escape' || e.key === 'q' || e.key === 'Q') {
        const menuBtn = document.getElementById('btn-flat-menu') || document.querySelector('.flat-menu-btn') as HTMLElement;
        if (menuBtn) {
          setButtonFocus(menuBtn);
          e.preventDefault();
          return;
        }
      }

      let direction: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | null = null;
      if (e.key === 'ArrowLeft') direction = 'ArrowLeft';
      else if (e.key === 'ArrowRight') direction = 'ArrowRight';
      else if (e.key === 'ArrowUp') direction = 'ArrowUp';
      else if (e.key === 'ArrowDown') direction = 'ArrowDown';

      if (direction) {
        const headerBtns = Array.from(document.querySelectorAll('.flat-header .flat-menu-btn')) as HTMLElement[];
        const candidates = [...libraryCards, ...headerBtns];
        const next = navigateSpatialGrid(candidates, focusedCard, direction);
        if (next) {
          if (next.classList.contains('flat-menu-btn')) {
            setButtonFocus(next);
          } else {
            setLibraryFocus(next);
          }
        }
        e.preventDefault();
      }
      return;
    }

    // ─── Row Browse Mode (Cases Nav) ───
    const focused = currentFocus?.classList.contains('case') ? currentFocus : null;

    if (e.key === 'Backspace' || e.key === 'Escape' || e.key === 'q' || e.key === 'Q') {
      const backBtn = document.querySelector('.flat-back-btn') as HTMLElement;
      if (backBtn) {
        backBtn.click();
        e.preventDefault();
        return;
      }
    }

    if (!focused) {
      // If nothing is focused, focus the very first case
      const firstCase = document.querySelector('.case') as HTMLElement;
      if (firstCase) {
        setFocus(firstCase);
        e.preventDefault();
      }
      return;
    }

    const currentRow = focused.closest('.flat-row') as HTMLElement;
    if (!currentRow) return;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const item = e.key === 'ArrowLeft' ? focused.previousElementSibling : focused.nextElementSibling;
      if (item instanceof HTMLElement && item.classList.contains('case')) setFocus(item, 'horizontal');
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const up = e.key === 'ArrowUp';
      const row = up ? currentRow.previousElementSibling : currentRow.nextElementSibling;
      if (row) {
        focusShelf(row, focused);
      } else if (up) {
        const buttons = Array.from(document.querySelectorAll<HTMLElement>('.flat-header .flat-menu-btn, .flat-back-btn'));
        const nearest = navigateSpatialGrid(buttons, focused, 'ArrowUp');
        if (nearest) setButtonFocus(nearest);
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      const movie = (focused as any).movie as Movie;
      const mount = focused.closest('.flat-store-root') as HTMLElement;
      if (movie && mount) {
        focused.classList.remove('is-focused');
        openDetailsOverlay(movie, focused, mount);
      }
      e.preventDefault();
    }
  }, { signal: flatSignal() });

  // Scrolling under a stationary pointer also fires mouseover. Only actual
  // pointer movement may take focus away from the remote.
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || (!e.movementX && !e.movementY)) return;
    if (document.getElementById('flat-menu-dropdown')?.classList.contains('visible')) return;
    if (!flatInputTarget()) return;
    if (document.querySelector('.flat-detail-overlay')) {
      return;
    }
    if (isFlatSearchOverlayOpen()) {
      return;
    }
    const target = e.target as HTMLElement;

    // Library cards hover
    const cardEl = target.closest('.flat-library-card') as HTMLElement;
    if (cardEl && !cardEl.classList.contains('is-focused')) {
      setLibraryFocus(cardEl);
      return;
    }

    // Cases hover
    const caseEl = target.closest('.case') as HTMLElement;
    if (caseEl && !caseEl.classList.contains('is-focused')) {
      setFocus(caseEl);
      return;
    }

    // Back button hover
    const backBtn = target.closest('.flat-back-btn') as HTMLElement;
    if (backBtn && !backBtn.classList.contains('is-focused')) {
      setButtonFocus(backBtn);
      return;
    }

    // Menu button hover
    const menuBtn = target.closest('.flat-menu-btn') as HTMLElement;
    if (menuBtn && !menuBtn.classList.contains('is-focused')) {
      setButtonFocus(menuBtn);
      return;
    }
  }, { signal: flatSignal() });
}


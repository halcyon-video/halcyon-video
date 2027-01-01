import type { InputCallbacks } from './input';
import type { StoreScene } from './three-scene';
import { quickPlayback } from './playback-position.ts';
import { canChangeService, getStreamingCheckoutMovie, getStreamingChoiceState } from './streaming-checkout.ts';

// A mouse and a keyboard share the same actions. The room's marker remains the
// only index. Remotes and touch keep their own vocabulary in #browse-hint.
const keys = {
  onLeft: '←', onRight: '→', onUp: '↑', onDown: '↓', onEnter: 'Enter',
  onBack: 'Esc', onSearch: '/', onToggleWalkAround: 'F', onPower: 'P', onCheckout: 'Hold Enter',
} as const;
type Action = keyof typeof keys;
type Group = readonly [string, Action, Action?];
const across = (label: string): Group => [label, 'onLeft', 'onRight'];
const vertical = (label: string): Group => [label, 'onUp', 'onDown'];
const enter = (label: string): Group => [label, 'onEnter'];
const back: Group = ['Back', 'onBack'];
const cancel: Group = ['Cancel', 'onBack'];
const search: Group = ['Search', 'onSearch'];
const walk: Group = ['Walk', 'onToggleWalkAround'];
const flip = across('Flip');
const shelf = [across('Shelf'), vertical('Row')];
const checkout = enter('Check out');
const layouts = {
  sections: [across('Aisles'), ['TVs', 'onUp'], ['Displays', 'onDown'], enter('Go'), search, walk, ['Menu', 'onPower']],
  displays: [across('Displays'), ['Aisles', 'onUp'], enter('Go'), search, walk],
  tv: [across('TVs'), enter('View case'), back],
  staticTv: [across('TVs'), back],
  browse: [...shelf, enter('Inspect'), back, search, walk],
  holding: [...shelf, enter('Inspect'), back, ['Counter', 'onCheckout'], search],
  empty: [...shelf, back, search, walk],
  clasp: [enter('Ask the clerk'), ['Cases', 'onDown'], back],
  person: [...shelf, enter('View case'), back],
  stream: [flip, enter('Services'), back],
  details: [flip, ['Read', 'onDown'], enter('Services'), back],
  reader: [vertical('Page'), enter('Services'), ['Case', 'onBack']],
  service: [vertical('Service'), enter('Take to counter'), cancel],
  single: [enter('Take to counter'), cancel],
  counter: [checkout, cancel],
  change: [checkout, ['Change service', 'onDown'], cancel],
  register: [['Store terminal', 'onLeft'], ['Clerk', 'onUp'], checkout, back],
  desk: [['Store terminal', 'onLeft'], ['Clerk', 'onUp'], back],
  cast: [flip, vertical('Cast'), enter('Filmography'), back],
  series: [across('Turn'), enter('Episodes'), back],
  episodes: [across('Turn'), vertical('Episode'), enter('Play'), back],
  seasons: [across('Turn'), vertical('Season'), enter('Play'), back],
  take: [flip, enter('Take'), back],
  game: [flip, enter('Rent and play'), back],
  play: [flip, enter('Play'), back],
} satisfies Record<string, Group[]>;

export function desktopLayout(scene: StoreScene): keyof typeof layouts | '' {
  if (scene.isWalkAroundMode || scene.renderer.xr.isPresenting || scene.reelMode) return '';
  if (scene.tvPeek) return scene.ambientTvs?.getPlayingMovie(scene.tvPeek.tvIdx) ? 'tv' : 'staticTv';
  switch (scene.mode) {
    case 'overview': return scene.subNav?.row === 1 ? 'displays' : 'sections';
    case 'person-endcap': return 'person';
    case 'browse':
      if (scene.claspCursorActive) return 'clasp';
      if (!scene.getSelectedMovie()) return 'empty';
      return scene.canHoldToCheckout() ? 'holding' : 'browse';
    case 'inspect': {
      const movie = scene.getSelectedMovie();
      // Keep the original stock and order messages for unavailable titles.
      if (!movie || movie.comingSoon) return '';
      if (movie.streaming) {
        const choice = getStreamingChoiceState(scene);
        if (choice) return choice.services.length > 1 ? 'service' : 'single';
        return scene.sleeveReader ? 'reader' : scene.isFlipped ? 'details' : 'stream';
      }
      if (movie.discovery || movie.collectionGap) return '';
      if (movie.isSeries) return scene.heroFace === 2 ? 'episodes' : scene.heroFace === 3 ? 'seasons' : 'series';
      if (scene.isFlipped && scene.highlightedBackRegionName) return 'cast';
      if (scene.carryMode && (scene.rentalMode || !quickPlayback())) return 'take';
      return movie.game ? 'game' : 'play';
    }
    case 'checkout':
      if (!getStreamingCheckoutMovie(scene)) return scene.carried?.count ? 'register' : 'desk';
      return canChangeService(scene) ? 'change' : 'counter';
    default: return '';
  }
}

export function installDesktopControls(
  callbacks: InputCallbacks, getScene: () => StoreScene | null,
  enabled: (key: 'bb_bottom_controls' | 'bb_browse_title') => boolean,
) {
  const desktop = matchMedia('(hover: hover) and (pointer: fine)');
  // Embedded browsers may report no primary pointer even with a working
  // mouse. Never infer a mouse merely because a TV has no touch screen.
  let mouse = desktop.matches;
  if (!mouse) {
    const detect = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mouse = true;
      window.removeEventListener('pointermove', detect);
      window.removeEventListener('pointerdown', detect);
      sync();
    };
    window.addEventListener('pointermove', detect);
    window.addEventListener('pointerdown', detect);
  }
  const hud = document.getElementById('hud-overlay')!;
  const bar = document.createElement('div');
  bar.id = 'desktop-actions';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Store controls');
  const title = document.createElement('span');
  title.id = 'desktop-title';
  document.getElementById('browse-locator')!.append(title);
  hud.append(bar);

  function key(action: Action, label: string, direction = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = action;
    button.setAttribute('aria-label', direction ? direction + ' ' + label : label);
    const cap = document.createElement('kbd');
    cap.textContent = keys[action];
    button.append(cap);
    if (!direction || direction === 'Next') button.append(label);
    return button;
  }

  let current = '';
  let showingKeys = false;
  let lastMovie: ReturnType<StoreScene['getSelectedMovie']> = null;
  const sync = () => {
    const scene = mouse ? getScene() : null;
    const layout = scene ? desktopLayout(scene) : '';
    const movie = scene?.mode === 'browse' && layout && layout !== 'clasp' && enabled('bb_browse_title')
      ? scene.getSelectedMovie() : null;
    if (movie !== lastMovie) {
      lastMovie = movie;
      title.textContent = movie ? [movie.title, movie.year].filter(Boolean).join('  ·  ') : '';
    }
    // Keep desktop layout active with the bar off so the remote hint
    // doesn't take its place. Never leave invisible buttons in the tab order.
    const showKeys = !!layout && enabled('bb_bottom_controls');
    if (current === layout && showingKeys === showKeys) return;
    showingKeys = showKeys;
    current = layout;
    bar.replaceChildren();
    if (!layout) { delete hud.dataset.desktop; return; }
    hud.dataset.desktop = layout;
    if (!showKeys) return;
    for (const [label, first, second] of layouts[layout]) {
      if (layout === 'sections' && first === 'onUp' && !scene?.ambientTvs?.getScreenPoses().length) continue;
      if (layout === 'sections' && first === 'onDown' && !scene?.subNav?.rows[1]?.length) continue;
      if (!second) { bar.append(key(first, label)); continue; }
      const pair = document.createElement('span');
      pair.append(key(first, label, 'Previous'), key(second, label, 'Next'));
      bar.append(pair);
    }
  };
  // Enter/Space on a tab-focused button belong to that button, once. Mouse
  // activation leaves focus on the room so the next key still drives it.
  bar.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); if (e.repeat) e.preventDefault(); }
    else if (e.key !== 'Tab') (e.target as HTMLElement).blur();
  });
  bar.addEventListener('mousedown', e => e.preventDefault());
  bar.addEventListener('click', e => {
    const button = (e.target as Element).closest('button');
    sync(); // discard a stale target if a dialog or a new scene took over
    if (!button || !bar.contains(button)) return;
    button.blur();
    callbacks.onActivity();
    callbacks[button.dataset.action as Action]?.();
    sync();
  });
  return sync;
}

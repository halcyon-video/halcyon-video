// Wires the page's Back button to the store; the reasoning is in back-trail.ts.
import { backTrail, storeDepth, type StoreUi } from './back-trail';
import { flatInputTarget } from './flat/flat-input';
import { getStreamingChoiceState } from './streaming-checkout';
import { mobileStoreActive } from './mobile-store';
import type { StoreScene } from './three-scene';

export function installBrowserBack(ui: StoreUi, getScene: () => StoreScene | null, walk: () => void): void {
  const ready = () => !!getScene() || !!document.querySelector('.flat-store-root');
  const trail = backTrail(window.history, {
    depth: () => {
      if (!ready() || document.getElementById('boot-overlay')?.classList.contains('visible')) return null;
      const scene = getScene();
      const flatAisle = document.querySelector('.flat-back-btn') ? 1 : 0;
      return flatAisle + storeDepth(scene, mobileStoreActive(), ui, !!scene && !!(scene.sleeveReader || getStreamingChoiceState(scene)),
        // A touch close-up is part of the search, already counted by the UI.
        !!document.querySelector('dialog[open]:not(#store-search), .clerk-dialog.visible, .flat-detail-overlay, .flat-search-overlay, #demo-playback-overlay.visible'));
    },
    step: () => {
      if (mobileStoreActive() && getScene()?.mode === 'overview' && !ui.isAnyOverlayOpen
        && !document.querySelector('dialog[open], .clerk-dialog.visible')) { walk(); return; }
      const aisle = document.querySelector<HTMLElement>('.flat-back-btn');
      if (aisle && !ui.isAnyOverlayOpen && !document.querySelector('dialog[open], .flat-detail-overlay, .flat-search-overlay')) { aisle.click(); return; }
      // Every surface already answers Escape in its own way, so ask as a key.
      const target = flatInputTarget() ?? document.activeElement ?? document.body;
      for (const type of ['keydown', 'keyup']) {
        target.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      }
    },
  });
  window.addEventListener('popstate', event => trail.popped(event.state));
  window.setInterval(() => trail.sync(), 150);
}

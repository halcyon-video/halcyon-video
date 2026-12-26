/* Deliberately plain JS: this paints before the application module graph loads. */
(() => {
  const overlay = document.getElementById('boot-overlay');
  const meter = document.getElementById('store-loading-progress');
  // Browser automatic darkening can turn a CSS white fill black. A single
  // white canvas pixel stays white; CSS still sizes it to measured progress.
  const fill = document.getElementById('store-loading-fill');
  const paint = fill.getContext('2d');
  if (paint) { paint.fillStyle = '#fff'; paint.fillRect(0, 0, 1, 1); }
  const status = document.getElementById('store-loading-status');
  const label = document.getElementById('store-loading-label');
  const retry = document.getElementById('store-loading-retry');
  const stay = document.getElementById('store-loading-stay');
  const base = new URL('.', document.currentScript.src);
  let value = 0, failed = false, timer, slide = 0, front = 0;
  const views = ['store-counter.webp', 'store-shelves.webp', 'store-front.webp'];
  const tips = [
    'Preparing your store. Your shelves will open when they are ready.',
    'Make it your own: self-host Halcyon with your Jellyfin or Plex media library.',
    'More than streaming: connect your games through RomM and browse them in the store.',
    'On your phone, drag the thumbstick to walk, swipe to look, and tap a case to examine it.'
  ];
  const images = [document.getElementById('store-loading-view-a'), document.getElementById('store-loading-view-b')];
  function update(next, detail) {
    if (failed) return;
    value = Math.max(value, Math.min(100, Number.isFinite(next) ? next : value));
    meter.setAttribute('aria-valuenow', String(Math.floor(value)));
    document.getElementById('store-loading-fill').style.width = value + '%';
    document.getElementById('store-loading-percent').textContent = Math.floor(value) + '%';
    if (detail) status.textContent = detail;
  }
  function stop() { clearTimeout(timer); timer = undefined; }
  function cycle() {
    if (!overlay.classList.contains('visible') || failed) return;
    slide++;
    document.getElementById('store-loading-tip').textContent = tips[slide % tips.length];
    const next = images[1 - front];
    next.onload = () => {
      if (!overlay.classList.contains('visible')) return;
      next.style.opacity = '1'; images[front].style.opacity = '0'; front = 1 - front;
    };
    next.src = new URL('loading/' + views[slide % views.length], base).href;
    timer = setTimeout(cycle, 4500);
  }
  function start() { stop(); timer = setTimeout(cycle, 3500); }
  window.halcyonLoading = {
    update,
    reset() {
      // Initial boot calls showBootOverlay after modules load: keep earned progress.
      if (value > 20 || failed) { value = 0; failed = false; label.textContent = 'LOADING'; label.removeAttribute('role'); retry.hidden = stay.hidden = true; overlay.classList.remove('asking'); }
      update(value, 'Preparing your store'); start();
    },
    /* A dead end needs a way out: a phone visitor has no "close and reopen". */
    fail(message, action, other) {
      failed = true; stop();
      label.textContent = message || 'Unable to start graphics. Close and reopen Halcyon to try again.'; label.setAttribute('role', 'alert');
      status.textContent = ''; document.getElementById('store-loading-tip').textContent = '';
      retry.textContent = (action && action.label) || 'TRY AGAIN'; retry.onclick = (action && action.run) || (() => location.reload()); retry.hidden = false;
      // With two answers it is a question about a store that is open: nothing is loading.
      stay.hidden = !other; if (other) { stay.textContent = other.label; stay.onclick = other.run; overlay.classList.add('asking'); }
    }
  };
  // The program itself can fail to arrive, sometimes before this script runs.
  const lost = () => window.halcyonLoading.fail('The store did not finish downloading. Check your connection, then try again.');
  if (window.halcyonDownloadFailed) lost(); else window.addEventListener('halcyon-download-failed', lost);
  // Known entry resources give a real download-completion metric before app code runs.
  const expected = new Set([...document.querySelectorAll('link[rel="modulepreload"], link[rel="stylesheet"], script[type="module"][src]')].map(e => e.href || e.src));
  const done = new Set();
  function resources(entries) {
    for (const e of entries) if (expected.has(e.name)) done.add(e.name);
    if (expected.size && value < 20) update(20 * done.size / expected.size, 'Downloading the store · ' + done.size + ' of ' + expected.size + ' files');
  }
  resources(performance.getEntriesByType('resource'));
  const observer = new PerformanceObserver(list => resources(list.getEntries()));
  observer.observe({type: 'resource', buffered: true});
  new MutationObserver(() => { if (!overlay.classList.contains('visible')) { stop(); observer.disconnect(); } }).observe(overlay, {attributes: true, attributeFilter: ['class']});
  start();
})();

import { streamingDestinationKind } from './streaming-catalog.ts';

/** A real, user-activated link survives popup blockers and keeps the store alive. */
export function showStreamingHandoff(title: string, service: string, url: string, year?: number): void {
  (document.getElementById('streaming-handoff') as HTMLDialogElement | null)?.close();
  const previousFocus = document.activeElement as HTMLElement | null;
  const dialog = document.createElement('dialog');
  dialog.id = 'streaming-handoff';
  dialog.className = 'crt-panel';
  dialog.setAttribute('aria-labelledby', 'streaming-handoff-title streaming-handoff-film');
  dialog.setAttribute('aria-describedby', 'streaming-handoff-provider');

  const header = document.createElement('header');
  header.className = 'crt-panel-title';
  const heading = document.createElement('span');
  heading.id = 'streaming-handoff-title';
  heading.className = 'episode-card-label';
  heading.textContent = 'Checkout complete';
  const movie = document.createElement('h2');
  movie.id = 'streaming-handoff-film';
  movie.className = 'episode-card-title streaming-handoff-title';
  movie.textContent = title;
  header.append(heading, movie);

  const line = document.createElement('p');
  line.id = 'streaming-handoff-provider';
  line.className = 'crt-panel-detail streaming-handoff-service';
  line.textContent = [year, service].filter(Boolean).join('  ·  ');

  const choices = document.createElement('div');
  choices.className = 'episode-list';
  const kind = streamingDestinationKind(url);
  const link = document.createElement('a');
  link.className = 'episode-item';
  link.setAttribute('aria-describedby', 'streaming-handoff-detail');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = kind === 'title' ? `OPEN ON ${service.toUpperCase()}`
    : kind === 'search' ? `SEARCH ${service.toUpperCase()}` : 'WATCH OPTIONS ON TMDB';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'episode-item';
  back.textContent = 'BACK TO STORE';
  const rows: HTMLElement[] = [link, back];
  choices.append(...rows);
  const footer = document.createElement('p');
  footer.id = 'streaming-handoff-detail';
  footer.className = 'crt-panel-footer';
  footer.textContent = 'Link opens in a new tab';

  // Native focus is the selected row for every input method. A stationary
  // pointer must never move the selection away from the remote's last press.
  for (const row of rows) {
    row.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' && document.activeElement !== row) row.focus({ preventScroll: true });
    });
  }
  const close = () => dialog.close();
  back.addEventListener('click', close);
  // One handoff, one tab: the dialog leaves once its link has been followed.
  let following = false;
  link.addEventListener('click', event => {
    if (following) { event.preventDefault(); return; }
    following = true;
    setTimeout(close, 0);
  });
  const keys = (event: KeyboardEvent) => {
    if (!dialog.open || event.ctrlKey || event.metaKey || event.altKey) return;
    event.stopImmediatePropagation();
    if (['Escape', 'Backspace', 'BrowserBack'].includes(event.key)) {
      event.preventDefault(); close();
    } else if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      (document.activeElement === link ? back : link).focus();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat && !following) (document.activeElement === back ? back : link).click();
    }
  };
  dialog.addEventListener('close', () => {
    window.removeEventListener('keydown', keys, true);
    dialog.remove();
    if (previousFocus?.isConnected && !document.querySelector('dialog[open]')) previousFocus.focus({ preventScroll: true });
  }, { once: true });
  for (const event of ['pointerdown', 'pointerup', 'click']) {
    dialog.addEventListener(event, e => e.stopPropagation());
  }
  dialog.append(header, line, choices, footer);
  document.body.append(dialog);
  window.addEventListener('keydown', keys, true);
  document.exitPointerLock?.();
  dialog.showModal();
  link.focus();
}

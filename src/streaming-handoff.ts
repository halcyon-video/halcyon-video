
import { streamingDestinationKind } from './streaming-catalog.ts';

/** A real, user-activated link survives popup blockers and keeps the store alive. */
export function showStreamingHandoff(title: string, service: string, url: string, year?: number): void {
  (document.getElementById('streaming-handoff') as HTMLDialogElement | null)?.close();
  const previousFocus = document.activeElement as HTMLElement | null;
  const dialog = document.createElement('dialog');
  dialog.id = 'streaming-handoff';
  dialog.setAttribute('aria-labelledby', 'streaming-handoff-title streaming-handoff-film');
  const heading = document.createElement('h2');
  heading.id = 'streaming-handoff-title';
  heading.textContent = 'Checkout complete';
  const movie = document.createElement('p');
  movie.id = 'streaming-handoff-film';
  movie.textContent = title;
  movie.className = 'streaming-handoff-title';
  const line = document.createElement('p');
  line.id = 'streaming-handoff-provider';
  line.className = 'streaming-handoff-service';
  line.textContent = [year, service].filter(Boolean).join('  ·  ');
  const hint = document.createElement('p');
  hint.id = 'streaming-handoff-detail';
  dialog.setAttribute('aria-describedby', [line.id, hint.id, 'streaming-handoff-account'].join(' '));
  // Say what the link really is: only an exact title page claims the movie.
  const kind = streamingDestinationKind(url);
  const where = kind === 'title' ? 'The film page opens'
    : kind === 'search' ? 'Search results for this film open'
    : 'TMDB opens watch options';
  hint.textContent = where + ' in a new tab. Your store stays open here.';
  const account = document.createElement('p');
  account.id = 'streaming-handoff-account';
  account.className = 'streaming-handoff-account';
  account.textContent = 'Watching may require a subscription.';
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = kind === 'title' ? `OPEN ON ${service.toUpperCase()}`
    : kind === 'search' ? `SEARCH ${service.toUpperCase()}` : 'SEE OPTIONS ON TMDB';
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = 'BACK TO STORE';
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
      if (!event.repeat) (document.activeElement === back ? back : link).click();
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
  dialog.append(heading, movie, line, hint, account, link, back);
  document.body.append(dialog);
  window.addEventListener('keydown', keys, true);
  document.exitPointerLock?.();
  dialog.showModal();
  link.focus();
}

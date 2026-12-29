import { counterCrtPalette } from './crt-theme';
import { searchShowsCase, SEARCH_PAGE } from './store-search';
import type { Title } from './providers/media-source-provider';
import './store-search-touch.css';

/** A close-up of the counter display for touch input. The same six records
 * and selection drive the in-world monitor and the phone. */
export function openTouchSearch(theme: string, actions: {
  type: (value: string) => void;
  pick: (index: number) => void;
  move: (delta: number) => void;
  back: () => void;
}) {
  const panel = document.createElement('dialog');
  panel.id = 'store-search';
  panel.setAttribute('aria-label', 'Search the store');
  for (const [key, value] of Object.entries(counterCrtPalette(theme))) {
    panel.style.setProperty('--screen-' + key, value);
  }
  panel.innerHTML = `
    <header><strong>SEARCH THE STORE</strong><button type="button" class="back">Back</button></header>
    <input type="search" aria-label="Title, actor, director or genre"
      placeholder="Title, actor, director or genre" autocomplete="off" autocapitalize="off"
      spellcheck="false" enterkeyhint="search" autofocus>
    <p role="status"></p>
    <div class="results"></div>
    <footer><button type="button" class="prev">‹ Prev</button><span></span><button type="button" class="next">Next ›</button></footer>
  `;
  const input = panel.querySelector('input')!;
  const status = panel.querySelector('p')!;
  const list = panel.querySelector<HTMLElement>('.results')!;
  const footer = panel.querySelector('footer')!;
  const prev = panel.querySelector<HTMLButtonElement>('.prev')!;
  const next = panel.querySelector<HTMLButtonElement>('.next')!;
  const page = footer.querySelector('span')!;
  panel.querySelector('button.back')!.addEventListener('click', actions.back);
  panel.addEventListener('cancel', event => { event.preventDefault(); actions.back(); });
  input.oninput = () => actions.type(input.value);
  prev.onclick = () => actions.move(-SEARCH_PAGE);
  next.onclick = () => actions.move(SEARCH_PAGE);

  // Mobile browsers may shrink only the visual viewport when the keyboard
  // rises. Keep the field, Back and the page controls above it.
  const viewport = window.visualViewport;
  const fit = () => {
    panel.style.setProperty('--available', (viewport?.height ?? innerHeight) + 'px');
    panel.style.setProperty('--offset', (viewport?.offsetTop ?? 0) + 'px');
  };
  viewport?.addEventListener('resize', fit);
  viewport?.addEventListener('scroll', fit);
  fit();
  document.body.appendChild(panel);
  panel.showModal();
  input.focus({ preventScroll: true });

  return {
    input,
    render(matches: Title[], selected: number, notice: string) {
      const first = Math.floor(selected / SEARCH_PAGE) * SEARCH_PAGE;
      const total = matches.length;
      status.textContent = notice || (total ? total + (total === 1 ? ' match' : ' matches')
        : input.value.trim() ? 'No matches. Try a shorter name.' : 'Add a year to narrow your search.');
      footer.hidden = total <= SEARCH_PAGE;
      prev.disabled = first === 0;
      next.disabled = first + SEARCH_PAGE >= total;
      page.textContent = (first + 1) + '–' + Math.min(total, first + SEARCH_PAGE);
      list.replaceChildren();
      for (const [i, movie] of matches.slice(first, first + SEARCH_PAGE).entries()) {
        const row = document.createElement('button');
        row.type = 'button';
        const title = document.createElement('strong');
        const detail = document.createElement('span');
        const action = document.createElement('span');
        title.textContent = movie.title;
        detail.textContent = [movie.year, movie.genres[0], movie.duration !== 'N/A' && movie.duration].filter(Boolean).join(' · ');
        action.textContent = searchShowsCase(movie) ? 'View ›' : 'Play ›';
        row.append(title, detail, action);
        row.onclick = () => actions.pick(first + i);
        if (first + i === selected) row.setAttribute('aria-current', 'true');
        list.appendChild(row);
      }
      const active = list.children[selected - first];
      if (active) active.scrollIntoView({ block: 'nearest' });
    },
    close() {
      viewport?.removeEventListener('resize', fit);
      viewport?.removeEventListener('scroll', fit);
      panel.close();
      panel.remove();
    },
  };
}

import type { Library, Title } from './providers/media-source-provider';

// Shelf order breaks ties. Fold punctuation and accents once per search
// session, so "spider man" and "amelie" also find Spider-Man and Amélie.
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function catalogSearch(libraries: Pick<Library, 'movies'>[]) {
  const seen = new Set<string>();
  const index: { movie: Title; title: string; fields: string[] }[] = [];
  for (const library of libraries) {
    for (const movie of library.movies) {
      const key = (movie.sourceId ?? '') + '\0' + movie.id;
      if (seen.has(key)) continue;
      seen.add(key);
      index.push({
        movie,
        title: fold(movie.title),
        fields: [movie.director, ...(movie.actors ?? []), ...movie.genres].filter(Boolean).map(fold),
      });
    }
  }
  return (query: string): Title[] => {
    const q = fold(query);
    if (!q) return [];
    const year = /(?:^| )(\d{4})$/.exec(q);
    const term = year ? q.slice(0, year.index) : q;
    const exact: Title[] = [], prefix: Title[] = [], title: Title[] = [], other: Title[] = [];
    for (const entry of index) {
      const { movie, title: name } = entry;
      // A number can itself be the title, even when it isn't the release year.
      if (name === q) exact.push(movie);
      else if (name.startsWith(q)) prefix.push(movie);
      else if (name.includes(q)) title.push(movie);
      else if (!year || String(movie.year) === year[1]) {
        if (term && name === term) exact.push(movie);
        else if (term && name.includes(term)) title.push(movie);
        else if (!term || entry.fields.some(field => field.includes(term))) other.push(movie);
      }
    }
    return exact.concat(prefix, title, other);
  };
}

export const SEARCH_PAGE = 6;
export const searchShowsCase = (movie: Title) => !!(movie.streaming || movie.isSeries);

export function moveSearchSelection(current: number, delta: number, count: number): number {
  if (!count) return 0;
  if (Math.abs(delta) === 1) return (current + delta + count) % count;
  return Math.max(0, Math.min(count - 1, current + delta));
}

function fit(text: string, width: number): string {
  return text.length > width ? text.slice(0, width - 1) + '…' : text;
}

/** Forty columns. Leave the cursor a spare cell, and reserve the year
 * before shortening a title so remakes can be told apart. */
export function searchScreen(query: string, matches: Title[], selection: number, notice = '') {
  const typed = query.toUpperCase();
  const lines = ['FIND> ' + (typed.length > 32 ? '…' + typed.slice(-31) : typed)];
  if (!matches.length) {
    lines.push('', query.trim() ? 'NO MATCHES. TRY A SHORTER NAME.' : 'SEARCH THE CATALOG',
      '', 'TYPE A TITLE, ACTOR, DIRECTOR OR GENRE.', 'ADD A YEAR TO NARROW THE LIST.', '', 'ESC  RETURN TO STORE');
    return { lines, selectedLine: undefined };
  }

  const first = Math.floor(selection / SEARCH_PAGE) * SEARCH_PAGE;
  const selectedLine = selection - first + 2;
  const selected = matches[selection];
  const position = String(selection + 1) + ' OF ' + matches.length;
  lines.push(position.padEnd(22) + (matches.length > SEARCH_PAGE ? 'LEFT/RIGHT  PAGE' : ''));
  for (const movie of matches.slice(first, first + SEARCH_PAGE)) {
    const year = movie.year > 0 ? String(movie.year) : '';
    lines.push(' ' + fit(movie.title.toUpperCase(), 32).padEnd(34) + year);
  }
  while (lines.length < 8) lines.push('');
  const fullTitle = selected.title.toUpperCase();
  const details = fullTitle.length > 32 ? '…' + fullTitle.slice(31)
    : [selected.genres[0], selected.duration !== 'N/A' && selected.duration].filter(Boolean).join('  ');
  lines.push(notice || fit(details.toUpperCase(), 39),
    searchShowsCase(selected) ? 'UP/DOWN  MOVE   ENTER  CASE   ESC  BACK' : 'UP/DOWN  MOVE   ENTER  PLAY   ESC  BACK');
  return { lines, selectedLine };
}

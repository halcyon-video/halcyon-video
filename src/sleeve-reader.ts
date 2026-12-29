// Printed in the existing rental sleeve window. The camera, print and taps
// use the same crop so the text stays on the physical case as it moves.
import type { BoxLayout } from './video-case';
import type { Movie } from './jellyfin';

export function labelWindow(layout: BoxLayout) {
  if (layout.plain) return { x: 65, y: 134, width: 336, bottom: 475 };
  if (layout.standardVhs) return { x: 115, y: 152, width: 280, bottom: 440 };
  if (layout.dvdBlue) return { x: 60, y: 140, width: 300, bottom: 389 };
  return { x: 48, y: 140, width: 302, bottom: 490 };
}

interface Page { heading: string; lines: string[] }
export interface SleeveReader {
  movie: Movie;
  index: number;
  pages: Page[];
  paper: string;
  window: ReturnType<typeof labelWindow>;
  face: { x: number; y: number; width: number; height: number };
}

const BODY_FONT = '18px Arial, sans-serif';
const PITCH = 22;

/** Preserve all the text, including a name or word longer than a whole
 * printed line. Measure only when the visitor asks to read this title. */
function wrap(text: string, width: number, measure: (s: string) => number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (measure(next) <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && measure(line + char) > width) { lines.push(line); line = ''; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function sleevePages(movie: Movie, services: string[], width: number, height: number,
  measure: (text: string) => number): Page[] {
  const pages: Page[] = [];
  const count = Math.max(1, Math.floor((height - 38) / PITCH));
  function add(heading: string, paragraphs: string[]) {
    const lines = paragraphs.flatMap(p => wrap(p, width - 8, measure));
    for (let i = 0; i < lines.length; i += count) pages.push({ heading, lines: lines.slice(i, i + count) });
  }
  if (movie.overview && movie.overview !== 'No synopsis available yet.') add('STORY', [movie.overview]);
  const director = movie.director && movie.director !== 'Unknown Director' ? movie.director : '';
  const credits = [director && 'Director  ·  ' + director, ...(movie.actors || [])].filter(Boolean);
  if (credits.length) add('CREDITS', credits);
  const facts = [movie.year, movie.duration !== 'N/A' && movie.duration, movie.rating].filter(Boolean).join('  ·  ');
  add('FILM DETAILS', [movie.title, facts, movie.genres.join(' · '),
    services.length ? 'Available on' : '', ...services].filter(Boolean));
  return pages;
}

export function makeSleeveReader(movie: Movie, services: string[], layout: BoxLayout, paper: string,
  insetX: number, insetY: number): SleeveReader {
  const window = labelWindow(layout);
  const [left, top, right, bottom] = layout.back;
  const sx = (1 - insetX) / (right - left);
  const sy = (1 - 2 * insetY) / (bottom - top);
  const face = {
    x: insetX + (window.x / layout.imgW - left) * sx,
    y: insetY + (window.y / layout.imgH - top) * sy,
    width: window.width / layout.imgW * sx,
    height: (window.bottom - window.y) / layout.imgH * sy,
  };
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = BODY_FONT;
  const pages = sleevePages(movie, services, window.width, window.bottom - window.y, text => ctx.measureText(text).width);
  return { movie, index: 0, window, face, pages, paper };
}

export function paintSleevePage(ctx: CanvasRenderingContext2D, reader: SleeveReader) {
  const { face, window, pages, index, paper } = reader;
  const { width } = window, height = window.bottom - window.y;
  const page = pages[index];
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.save();
  ctx.setTransform(face.width * w / width, 0, 0, face.height * h / height, face.x * w, face.y * h);
  ctx.fillStyle = paper;
  ctx.fillRect(-1, -1, width + 2, height + 2);
  ctx.fillStyle = '#211d19';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText(page.heading, 4, 3);
  ctx.textAlign = 'right';
  ctx.fillText('‹  ' + (index + 1) + ' / ' + pages.length + '  ›', width - 4, 3);
  ctx.fillRect(4, 26, width - 8, 1.5);
  ctx.font = BODY_FONT;
  ctx.textAlign = 'left';
  page.lines.forEach((line, i) => {
    ctx.fillText(line, 4, 35 + i * PITCH);
  });
  ctx.restore();
}

export function sleevePageSpeech(reader: SleeveReader): string {
  const page = reader.pages[reader.index];
  return [page.heading, 'Page ' + (reader.index + 1) + ' of ' + reader.pages.length + '.', page.lines.join(' ')].join(' ');
}

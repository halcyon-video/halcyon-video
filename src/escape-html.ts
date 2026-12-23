const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Text that came from a server, made safe to stand in markup or an attribute.
 *  Film data is written by strangers (public databases), so a plot must never
 *  be able to become a script in a page that holds the sign-in. */
export function escapeHtml(text: unknown): string {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

/** A plot as text. Media servers pass on the line breaks and italics some
 *  databases write as markup: the breaks stay, the other marks go, and nothing
 *  else is taken for markup. */
export function plotHtml(text: unknown): string {
  return escapeHtml(text)
    .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
    .replace(/&lt;\/?(?:i|b|u|em|strong)&gt;/gi, '');
}

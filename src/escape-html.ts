const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Text that came from a server, made safe to stand in markup or an attribute.
 *  Film data is written by strangers (public databases), so a plot must never
 *  be able to become a script in a page that holds the sign-in. */
export function escapeHtml(text: unknown): string {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

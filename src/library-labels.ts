import type { Library } from './providers/media-source-provider';

/** Names for the jump index and the locator only. Keep server identities,
 * physical signs and the unified streaming catalog independent of the HUD. */
export function libraryLabels(libraries: Pick<Library, 'name' | 'streaming'>[]): string[] {
  const names = libraries.map(lib => lib.name.trim().toUpperCase() || 'AISLE');
  const local = new Set(names.filter((_, i) => !libraries[i].streaming));
  const used = new Set<string>();
  return names.map((name, i) => {
    const stream = libraries[i].streaming && local.has(name);
    const base = stream ? (local.has('STREAMING') ? 'STREAMING MOVIES' : 'STREAMING') : name;
    let label = base;
    for (let n = 2; used.has(label) || (label !== name && local.has(label)); n++) {
      label = base + ' ' + n;
    }
    used.add(label);
    return label;
  });
}

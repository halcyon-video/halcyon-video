// Shelves that are empty because a server would not give them out must not look
// like shelves that were never there. The console names each one as it happens;
// this is the one line for the person in the store, who does not read it.

/** What to say when the store opens without everything it should carry. */
export function missingStockNotice(libraries: readonly string[], servers: readonly string[]): string | null {
  const names = [...servers, ...libraries.map((name) => `"${name}"`)];
  if (!names.length) return null;
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `${list} could not be read, so ${names.length > 1 ? 'those' : 'its'} shelves are missing today. Restarting the store tries again.`;
}

// HALCYON_ALLOWED_HOSTS, read into the names vite compares a Host header with.
// That comparison is exact, on the bare lower-case name; people paste the whole
// address from their browser, or write the name the way the machine spells it.
export function configuredHostNames(value) {
  return (value ?? '').split(',')
    .map((entry) => entry.trim().toLowerCase()
      .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/:\d*$/, '')
      .replace(/\.$/, ''))
    .filter(Boolean);
}

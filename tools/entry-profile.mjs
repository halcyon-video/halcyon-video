// Reads a Chrome CPU profile for entry-programs.mjs: where the main thread's time went.

const IDLE = new Set(['(idle)', '(root)', '(program)']);
const title = node => {
  const { functionName, url, lineNumber } = node.callFrame;
  return functionName || `(anonymous ${url.split('/').pop() || 'native'}:${lineNumber + 1})`;
};

function read(profile) {
  const nodes = new Map(profile.nodes.map(node => [node.id, node]));
  const parent = new Map(), own = new Map();
  for (const node of profile.nodes) for (const child of node.children ?? []) parent.set(child, node.id);
  profile.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + profile.timeDeltas[i] / 1e3));
  return { nodes, parent, own };
}

/** Milliseconds a function spent itself, dearest first, with the three callers that cost most. */
export function selfTimes(profile) {
  const { nodes, parent, own } = read(profile), found = new Map();
  for (const [id, ms] of own) {
    const name = title(nodes.get(id));
    if (IDLE.has(name)) continue;
    const entry = found.get(name) ?? { name, ms: 0, callers: new Map() };
    found.set(name, entry);
    entry.ms += ms;
    const caller = parent.has(id) ? title(nodes.get(parent.get(id))) : '(root)';
    entry.callers.set(caller, (entry.callers.get(caller) ?? 0) + ms);
  }
  return [...found.values()].sort((a, b) => b.ms - a.ms).map(entry => ({ ...entry,
    callers: [...entry.callers].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms).slice(0, 3) }));
}

/** Milliseconds with everything it called; a function that calls itself counts once. */
export function inclusiveTimes(profile) {
  const { nodes, parent, own } = read(profile), found = new Map();
  for (const [id, ms] of own) {
    if (IDLE.has(title(nodes.get(id)))) continue;
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) seen.add(title(nodes.get(at)));
    for (const name of seen) if (!IDLE.has(name)) found.set(name, (found.get(name) ?? 0) + ms);
  }
  return [...found].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms);
}

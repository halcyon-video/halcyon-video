import { assetUrl, HOSTED_BUILD } from './asset-url.ts';
import { compactAssets } from './mobile-assets.ts';
import { resolveClerkUniform } from './clerk-uniform.ts';

/** What a phone's first room downloads, asked for in the order its visitor misses
 * it (issue #436). At 5 Mbit/s the store opened on 2.5 of its 8 MB, because every
 * file was asked for at the same moment, after the tap, and shared the link. */

/** The counter of each year's store, the one model the entrance waits for. */
const COUNTERS: Record<string, string> = {
  'bb-1990': 'shield-laminate-1990', 'bb-1993': 'shield-laminate', 'bb-2000': 'shield-laminate', 'bb-2010': 'shield-laminate-2010',
};
const surface = (name: string) => ['color', 'normal', 'roughness'].map(map => `textures/surfaces/${name}/${map}.png`);
const model = (name: string) => `models/${name}.glb${typeof DecompressionStream === 'undefined' ? '' : '.gz'}`;

/** The larger files of a year's first daytime room that every visit there needs. */
export function roomFiles(era: string): string[] {
  const clerk = resolveClerkUniform(era) === 'oxford' ? 'textures/clerk/oxford' : 'textures/clerk';
  return [
    `lighting/${era}/store-environment.json`, `lighting/${era}/store-environment.planes.gz`,
    ...COUNTERS[era] ? [model(`checkout-counter-${COUNTERS[era]}`)] : [],
    ...surface('store-carpet'), ...surface('store-wall'), ...surface('store-shelf'),
    `${clerk}/color.png`, `${clerk}/livery.png`,
    'models/ceiling-tile-grain.png',
    'environments/southern-strip/afternoon.webp',
    ...surface('store-sidewalk'),
    ...['vestibule-door', 'entrance-mat', 'rental-terminal', 'rental-keyboard', 'counter-telephone', 'interior-return-chute', 'eas-pedestal', 'exterior-return-kiosk'].map(model),
  ];
}

/** Fetch `urls` into the browser's cache, a few at a time, until told to stop.
 * What is under way then still finishes: the room is about to ask for it. */
export async function fetchAhead(urls: readonly string[], stopped: () => boolean, get: typeof fetch = fetch, lanes = 3): Promise<void> {
  const queue = [...urls];
  await Promise.all(Array.from({ length: lanes }, async () => {
    while (queue.length && !stopped()) {
      // Read to the end, or the browser keeps nothing. A failure costs nothing: the room asks again.
      await get(queue.shift()!, { priority: 'low' } as RequestInit).then(response => response.arrayBuffer()).catch(() => {});
    }
  }));
}

/** While the visitor reads the entry page the connection has nothing to do. Starts
 * behind the store's own script, and leaves the queue to the room once it is built. */
export function fetchRoomWhileReading(era: string, script: Promise<unknown>, chosen: Promise<unknown>): void {
  const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (!HOSTED_BUILD || !compactAssets() || saving || (localStorage.getItem('bb_outside') || 'day') !== 'day') return;
  let left = false;
  void chosen.then(() => { left = true; });
  void script.then(() => fetchAhead(roomFiles(era).map(assetUrl), () => left)).catch(() => {});
}

const arriving = new Set<Promise<unknown>>();
/** Note a file the room is made of, so that lesser ones can let it pass. */
export function roomFile<T>(file: Promise<T>): Promise<T> {
  arriving.add(file);
  const done = () => { arriving.delete(file); };
  file.then(done, done);
  return file;
}

/** On a phone, when the room's own light and surfaces are in (or have had `capMs`):
 * four shoppers weigh as much as those, and a room is missed more than a browser in it. */
export async function afterRoomFiles(capMs = 10000): Promise<void> {
  if (!compactAssets()) return;
  await new Promise(resolve => setTimeout(resolve)); // The rest of this build asks first.
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.allSettled([...arriving]), new Promise(resolve => { timer = setTimeout(resolve, capMs); })]);
  clearTimeout(timer);
}

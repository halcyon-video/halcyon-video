// The covers' decoded pixels kept in the browser between visits, with a ceiling.
//
// One cover is 640 KB decoded and nothing ever left this store, so a library of
// 15,000 films grew it towards nine gigabytes of somebody's disk, written while
// they walked. The covers' own files are kept beside it (the 'posters' store):
// a cover that is not in here is decoded again, never downloaded again.
//
// What came first stays, because the entrance comes first on every visit and is
// what a returning visitor waits for. Past the ceiling only one new cover in
// TURNOVER takes the place of another one: enough for covers nobody asks for any
// more (an old sign-in, a server that is gone) to make room in time, without
// writing a walk through a large store to the disk on every visit.

// IndexedDB v2: 'posters' stores raw image bytes, 'pixels' stores pre-decoded
// RGBA pixel data so subsequent sessions skip createImageBitmap + canvas decode.
let dbPromise: Promise<IDBDatabase | null> | null = null;
export function getDB(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open('poster-cache-v2', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('posters')) db.createObjectStore('posters');
        if (!db.objectStoreNames.contains('pixels')) db.createObjectStore('pixels');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }
  return dbPromise;
}

/** About 640 MB. A store with fewer titles keeps every one of them. */
export const KEPT_COVERS = 1000;
/** One new cover in this many is kept once the store is full. */
export const TURNOVER = 16;
/** Removed with one kept cover from a store that is over the ceiling, so an old one shrinks without a pause. */
const SHRINK = 64;

/** Keep `entry` under `key`, or leave it out because the store is full. */
export function keepPixels(db: IDBDatabase, storeName: string, key: string, entry: unknown, random: () => number = Math.random): void {
  const store = db.transaction(storeName, 'readwrite').objectStore(storeName);
  const known = store.getKey(key);
  known.onsuccess = () => {
    if (known.result !== undefined) { store.put(entry, key); return; }
    const counted = store.count();
    counted.onsuccess = () => {
      const count = counted.result;
      if (count < KEPT_COVERS) { store.put(entry, key); return; }
      if (random() * TURNOVER >= 1) return;
      let leaving = Math.min(count - KEPT_COVERS + 1, SHRINK);
      let skip = Math.floor(random() * (count - leaving + 1));
      const walk = store.openKeyCursor();
      walk.onsuccess = () => {
        const cursor = walk.result;
        if (cursor && skip > 0) { cursor.advance(skip); skip = 0; return; }
        if (cursor) store.delete(cursor.primaryKey);
        // Last, or the walk could meet the new cover and throw it out again.
        if (cursor && --leaving > 0) cursor.continue(); else store.put(entry, key);
      };
    };
  };
}

/** Does the browser hold this cover, as pixels or as its own file? Then a visit needs no download of it. */
export async function coverIsKept(url: string): Promise<boolean> {
  const db = await getDB();
  if (!db) return false;
  const holds = (name: string) => new Promise<boolean>(resolve => {
    const asked = db.transaction(name, 'readonly').objectStore(name).getKey(url);
    asked.onsuccess = () => resolve(asked.result !== undefined);
    asked.onerror = () => resolve(false);
  });
  return await holds('pixels') || await holds('posters');
}

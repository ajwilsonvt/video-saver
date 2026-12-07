/*
 * Keeps the whole library state as one IndexedDB document, so the snapshot, the
 * outbox and the open problems can never disagree. A Web Lock serializes
 * read-modify-write cycles across tabs.
 */
import { State, emptyState } from './model';
import { Repository } from './sync';

const STORE = 'state';
const KEY = 'library';

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function idbRepository(name = 'video-saver'): Repository {
  const opening = indexedDB.open(name, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  const database = done(opening);

  async function read(): Promise<State> {
    const db = await database;
    const saved = await done<State | undefined>(db.transaction(STORE).objectStore(STORE).get(KEY));
    return saved ?? emptyState();
  }

  async function write(state: State): Promise<void> {
    const transaction = (await database).transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put(state, KEY);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  }

  return {
    read,
    update: (change) => navigator.locks.request(`${name}-state`, async () => {
      const next = change(await read());
      await write(next);
      return next;
    }),
  };
}

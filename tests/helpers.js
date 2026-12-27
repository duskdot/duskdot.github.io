// Test helpers: an in-memory localStorage, and a way to load a fresh copy of
// the storage module (it caches data in module scope).

export function installMemoryStorage() {
  const data = new Map();
  const store = {
    failWrites: false,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => {
      if (store.failWrites) throw new Error('QuotaExceededError');
      data.set(k, String(v));
    },
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  });
  return store;
}

let instance = 0;
export async function freshStorageModule() {
  instance++;
  return import(`../js/storage.js?instance=${instance}`);
}

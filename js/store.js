/* mapCreator — tiny IndexedDB key/value store (projects + photos) */
(function (MC) {
  'use strict';
  const NAME = 'earthlens', VER = 1, STORES = ['projects', 'photos', 'meta'];
  let dbp = null;
  const mem = {}; // fallback when IndexedDB is unavailable
  STORES.forEach((s) => (mem[s] = new Map()));

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res) => {
      if (!window.indexedDB) return res(null);
      const rq = indexedDB.open(NAME, VER);
      rq.onupgradeneeded = () => STORES.forEach((s) => { if (!rq.result.objectStoreNames.contains(s)) rq.result.createObjectStore(s); });
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const db = await open();
    if (!db) return fn(null);
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const os = t.objectStore(store);
      const r = fn(os);
      t.oncomplete = () => res(r && 'result' in r ? r.result : r);
      t.onerror = () => rej(t.error);
    });
  }
  const DB = {
    get: (s, k) => tx(s, 'readonly', (os) => (os ? os.get(k) : { result: mem[s].get(k) })),
    put: (s, k, v) => tx(s, 'readwrite', (os) => (os ? os.put(v, k) : (mem[s].set(k, v), {}))),
    del: (s, k) => tx(s, 'readwrite', (os) => (os ? os.delete(k) : (mem[s].delete(k), {}))),
    all: async (s) => {
      const db = await open();
      if (!db) return [...mem[s].values()];
      return new Promise((res) => {
        const r = db.transaction(s).objectStore(s).getAll();
        r.onsuccess = () => res(r.result || []);
        r.onerror = () => res([]);
      });
    },
  };
  MC.DB = DB;
})((window.MC = window.MC || {}));

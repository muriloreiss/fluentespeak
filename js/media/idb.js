// IndexedDB simples para guardar as gravações do diário de fala.
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      if (typeof indexedDB === 'undefined') return rej(new Error('sem IndexedDB'));
      const r = indexedDB.open('fluente2027', 1);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('diary')) d.createObjectStore('diary', { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }).catch(e => { dbp = null; throw e; });
  }
  return dbp;
}
function tx(store, mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const st = t.objectStore(store);
    const out = fn(st);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}
export const idbPut = (store, v) => tx(store, 'readwrite', st => st.put(v));
export const idbAll = store => tx(store, 'readonly', st => st.getAll());
export const idbDel = (store, id) => tx(store, 'readwrite', st => st.delete(id));

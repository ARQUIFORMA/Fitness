// IndexedDB por usuario, cifrada con AES-GCM y clave no exportable.
// Protege los datos en reposo frente a una lectura casual; no frente a XSS ni a quien tenga el móvil desbloqueado.

/** @returns {Promise<any>} */
const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = (e) => { e.preventDefault(); reject(request.error); };
});

export async function openStore(userId) {
  const name = `fitness-${userId}`;
  const opening = indexedDB.open(name, 1);
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore('records', { keyPath: 'id' });
    opening.result.createObjectStore('meta');
  };
  const db = await done(opening);
  const os = (table, mode = 'readonly') => db.transaction(table, mode).objectStore(table);

  let key = await done(os('meta').get('key'));
  if (!key) {
    const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await done(os('meta', 'readwrite').add(fresh, 'key')).catch(() => {}); // otra pestaña pudo adelantarse
    key = await done(os('meta').get('key'));
  }

  const cache = new Map();
  for (const row of await done(os('records').getAll())) {
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv }, key, row.blob);
      cache.set(row.id, JSON.parse(new TextDecoder().decode(plain)));
    } catch { /* registro ilegible: se volverá a descargar */ }
  }

  return {
    all: async () => [...cache.values()],
    get: async (id) => cache.get(id),
    async put(record) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const blob = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(record)));
      await done(os('records', 'readwrite').put({ id: record.id, iv, blob }));
      cache.set(record.id, record);
    },
    async del(id) {
      await done(os('records', 'readwrite').delete(id));
      cache.delete(id);
    },
    getMeta: (k) => done(os('meta').get(k)),
    setMeta: (k, v) => done(os('meta', 'readwrite').put(v, k)),
    async wipe() {
      db.close();
      await done(indexedDB.deleteDatabase(name));
    },
  };
}

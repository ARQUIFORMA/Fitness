// Cola offline: cada registro local lleva estado pending | synced | error.
// Los reintentos son seguros porque el servidor hace upsert por id.

export function createSync({ store, api, onState = (/** @type {any} */ _status) => {}, clock = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms), maxPending = 1000 }) {
  let running = null;
  let timer = null;
  let attempt = 0;

  const byStatus = async (status) => (await store.all()).filter((r) => r.status === status);

  async function report(state) {
    onState({ state, pending: (await byStatus('pending')).length, errors: await byStatus('error') });
  }

  async function save(table, data) {
    const id = data.id ?? crypto.randomUUID();
    const prev = await store.get(id);
    if (!prev && (await byStatus('pending')).length >= maxPending) throw new Error('Cola llena: conéctate para sincronizar');
    // updated_at siempre avanza, aunque haya dos cambios en el mismo milisegundo.
    const at = new Date(Math.max(clock(), prev ? Date.parse(prev.data.updated_at_utc) + 1 : 0)).toISOString();
    const row = { created_at_utc: at, ...data, id, updated_at_utc: at };
    await store.put({ id, table, data: row, status: 'pending' });
    await report('pending');
    return row;
  }

  async function remove(id) {
    const rec = await store.get(id);
    if (rec) await save(rec.table, { ...rec.data, deleted: 1 });
  }

  async function push() {
    for (;;) {
      // Hasta 100 registros y ~200 KB por petición (los recorridos GPS pesan más).
      const batch = [];
      let size = 0;
      for (const r of await byStatus('pending')) {
        size += JSON.stringify(r.data).length + 40;
        if (batch.length === 100 || (batch.length && size > 200000)) break;
        batch.push(r);
      }
      if (!batch.length) return;
      const { results } = await api.sync(batch.map(({ table, data }) => ({ table, data })));
      const byId = new Map(results.map((r) => [r.id, r]));
      for (const sent of batch) {
        const res = byId.get(sent.id);
        const local = await store.get(sent.id);
        if (!local || local.data.updated_at_utc !== sent.data.updated_at_utc) continue; // editado durante el envío
        if (res?.status === 'ok') await store.put({ ...local, status: 'synced' });
        else if (res?.status === 'stale') await store.put({ ...local, data: res.data, status: 'synced' });
        else await store.put({ ...local, status: 'error', error: res?.error ?? res?.status ?? 'Sin respuesta' });
      }
    }
  }

  function flush() {
    if (running) return running;
    clearTimeout(timer);
    running = (async () => {
      try {
        await push();
        attempt = 0;
        await report('synced');
      } catch (e) {
        if (e.status === 401 || e.status === 403) await report('auth');
        else if (e.status >= 400 && e.status < 500 && e.status !== 429) await report('error');
        else {
          await report('offline');
          const backoff = Math.min(60000, 1000 * 2 ** attempt++) * (0.8 + Math.random() * 0.4);
          timer = setTimer(flush, e.retryAfter ? e.retryAfter * 1000 : backoff);
        }
      } finally {
        running = null;
      }
    })();
    return running;
  }

  /** Trae cambios del servidor sin pisar lo que aún no se ha enviado. */
  async function pull() {
    const { records, serverTime } = await api.pull((await store.getMeta('since')) ?? '');
    let changed = 0;
    for (const [table, rows] of Object.entries(records)) {
      for (const data of rows) {
        const local = await store.get(data.id);
        if (local?.status === 'pending' || local?.data.updated_at_utc === data.updated_at_utc && data.updated_at_utc) continue;
        await store.put({ id: data.id, table, data, status: 'synced' });
        changed++;
      }
    }
    await store.setMeta('since', serverTime);
    return changed;
  }

  async function retryErrors() {
    for (const r of await byStatus('error')) await store.put({ ...r, status: 'pending' });
    await flush();
  }

  return { save, remove, flush, pull, retryErrors, report };
}

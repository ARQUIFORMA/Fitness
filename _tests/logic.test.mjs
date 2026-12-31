import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { createSync } from '../js/sync.js';

test('números, 1RM y discos', () => {
  assert.equal(L.parseNum('82,5'), 82.5);
  assert.ok(Number.isNaN(L.parseNum('8O')));
  assert.equal(L.e1rm(100, 1), 100);
  assert.equal(L.e1rm(100, 5), 116.7);
  assert.equal(L.e1rm(100, 10, 5), null);
  assert.deepEqual(L.platesPerSide(100, 20, [25, 20, 15, 10, 5, 2.5]), { plates: [25, 15], missing: 0 });
  assert.equal(L.platesPerSide(101, 20, [25, 15, 2.5]).missing, 1);
  assert.equal(L.platesPerSide(15, 20, [5]), null);
  assert.equal(L.fromKg(L.toKg(225, 'lb'), 'lb'), 225);
  assert.equal(L.parseTime('1:15:00'), 4500);
  assert.equal(L.parseTime('75'), 4500);
});

test('sobrecarga progresiva', () => {
  const sets = (...reps) => reps.map((r) => ({ weight: 80, reps: r }));
  assert.deepEqual(L.suggestNext(sets(10, 10), 2.5).weight, 82.5);
  assert.deepEqual([L.suggestNext(sets(9, 8), 2.5).weight, L.suggestNext(sets(9, 8), 2.5).reps], [80, 9]);
  assert.equal(L.suggestNext(sets(8, 4), 2.5).weight, 77.5);
  assert.equal(L.suggestNext([{ weight: 80, reps: 10, rpe: 10 }], 2.5).weight, 80);
  assert.equal(L.suggestNext([], 2.5), null);
});

test('media móvil por días naturales y erratas', () => {
  const ma = L.movingAverage([{ date: '2026-01-01', value: 90 }, { date: '2026-01-05', value: 88 }, { date: '2026-01-20', value: 86 }], 7);
  assert.deepEqual(ma.map((p) => p.value), [90, 89, 86]);
  assert.equal(L.weightCheck(870, 87).block, true);
  assert.equal(L.weightCheck(95, 87).block, false);
  assert.equal(L.weightCheck(87.4, 87), null);
  assert.equal(L.loadCheck(NaN, 5, 0).block, true);
});

test('HYROX: orden, ritmo y cuellos de botella', () => {
  const full = L.hyroxPlan(1, 8, false);
  assert.equal(full.length, 16);
  assert.equal(full.at(-1).segment, 'wallballs');
  assert.equal(L.hyroxPlan(1, 8, true).length, 31);
  assert.equal(L.targetRunPace(4500, 1920, 420), 270);
  assert.equal(L.targetRunPace(100, 200, 0), null);
  const splits = [300, 300, 300, 400].flatMap((s, i) => [
    { seq: 2 * i + 1, segment: 'run', duration_ms: s * 1000 },
    { seq: 2 * i + 2, segment: ['ski', 'sled_push', 'sled_pull', 'bbj'][i], duration_ms: 200000 },
  ]);
  const alerts = L.bottlenecks(splits, { bbj: 150000 });
  assert.equal(alerts.length, 2);
  assert.match(alerts[0], /Carrera 4: \+33 %.*Sled Pull/);
});

test('CSV sin fórmulas ejecutables', () => {
  assert.equal(L.toCsv([{ a: '=1+1', b: -5, c: 'x,"y"' }]), 'a,b,c\r\n\'=1+1,-5,"x,""y"""');
});

function setup(sync, options = {}) {
  const map = new Map(), meta = new Map(), states = [], timers = [];
  const store = {
    all: async () => [...map.values()], get: async (id) => map.get(id), put: async (r) => map.set(r.id, structuredClone(r)),
    getMeta: async (k) => meta.get(k), setMeta: async (k, v) => meta.set(k, v),
  };
  const api = { sync, pull: options.pull };
  const q = createSync({ store, api, onState: (s) => states.push(s.state), setTimer: (fn, ms) => timers.push(ms), ...options });
  return { q, map, states, timers };
}
const ok = async (records) => ({ results: records.map((r) => ({ id: r.data.id, status: 'ok' })) });
const fail = (status, retryAfter = 0) => Object.assign(new Error('x'), { status, retryAfter });

test('sin conexión: queda pendiente, reintenta con espera y sincroniza después', async () => {
  let online = false;
  const s = setup(async (r) => { if (!online) throw fail(0); return ok(r); });
  const row = await s.q.save('sets', { reps: 8 });
  await s.q.flush();
  await s.q.flush();
  assert.equal(s.map.get(row.id).status, 'pending');
  assert.equal(s.states.at(-1), 'offline');
  assert.ok(s.timers[1] > s.timers[0]);
  online = true;
  await s.q.flush();
  assert.equal(s.map.get(row.id).status, 'synced');
});

test('429 respeta Retry-After y 401 pide volver a entrar', async () => {
  let error = fail(429, 20);
  const s = setup(async () => { throw error; });
  await s.q.save('sets', {});
  await s.q.flush();
  assert.equal(s.timers[0], 20000);
  error = fail(401);
  await s.q.flush();
  assert.equal(s.states.at(-1), 'auth');
});

test('editar mientras se envía no pierde el cambio', async () => {
  const sent = [];
  let s;
  s = setup(async (records) => {
    sent.push(records[0].data.reps);
    if (sent.length === 1) await s.q.save('sets', { ...records[0].data, reps: 10 });
    return ok(records);
  });
  const row = await s.q.save('sets', { reps: 8 });
  await s.q.flush();
  assert.deepEqual(sent, [8, 10]);
  assert.equal(s.map.get(row.id).data.reps, 10);
});

test('conflicto: gana el servidor; rechazo queda visible; pull no pisa pendientes', async () => {
  let status = 'stale';
  const s = setup(async (r) => ({ results: [{ id: r[0].data.id, status, data: { ...r[0].data, reps: 99 }, error: 'Valor no válido' }] }), {
    pull: async () => ({ records: { sets: [{ id: 'a', reps: 1 }] }, serverTime: 't' }),
  });
  const first = await s.q.save('sets', { reps: 8 });
  await s.q.flush();
  assert.equal(s.map.get(first.id).data.reps, 99);
  status = 'rejected';
  const second = await s.q.save('sets', { reps: 1 });
  await s.q.flush();
  assert.equal(s.map.get(second.id).status, 'error');
  await s.q.save('sets', { id: 'a', reps: 7 });
  await s.q.pull();
  assert.equal(s.map.get('a').data.reps, 7);
});

test('la cola está acotada', async () => {
  const s = setup(ok, { maxPending: 2 });
  await s.q.save('sets', {});
  await s.q.save('sets', {});
  await assert.rejects(s.q.save('sets', {}), /Cola llena/);
});

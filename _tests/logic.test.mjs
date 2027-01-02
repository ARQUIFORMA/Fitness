import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import * as P from '../js/plans.js';
import * as K from '../js/stats.js';
import { weekSchedule, planStart } from '../js/schedule.js';
import * as M from '../js/marks.js';
import * as G from '../js/goals.js';
import { EXERCISES, MUSCLES, MUSCLE_OF, PROGRAMS, FOODS, CIRCUITS, TIMED, similar, parseMove } from '../js/data.js';
import { createSync } from '../js/sync.js';
import * as T from '../js/technique.js';
import { joints, poseAt } from '../js/figure.js';
import * as sch from '../js/schedule.js';
import { GUIDES } from '../js/guides.js';
import * as A from '../js/adapt.js';
import * as S from '../js/assess.js';
import * as Y from '../js/plyo.js';
import * as AD from '../js/adjust.js';
import { parseBackup, restoreBackup, describe } from '../js/backup.js';
import { warmupFor } from '../js/warmup.js';
import * as D from '../js/daily.js';
import { standing, current } from '../js/levels.js';
import { howto, findExercise } from '../js/howto.js';
import { FIGURES } from '../js/poses.js';
import { SPORTS } from '../js/marks.js';
import { readFileSync } from 'node:fs';
import { stamp } from '../_tools/release.mjs';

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

test('catálogo: sin repetidos y programas con ejercicios que existen', () => {
  assert.equal(new Set(EXERCISES.map((e) => e.name)).size, EXERCISES.length);
  assert.ok(EXERCISES.every((e) => MUSCLES[e.muscle] && e.equipment));
  for (const p of PROGRAMS) for (const d of p.days) for (const [name, sets, reps] of d.items) assert.ok(MUSCLE_OF[name] && sets > 0 && reps > 0, name);
  for (const [name, kcal, protein, carbs, fat] of FOODS) assert.ok(kcal >= 0 && kcal <= 900 && protein + carbs + fat <= 101, name);
});

test('volumen y récords', () => {
  const set = (exercise, weight_kg, reps) => ({ exercise, weight_kg, reps });
  assert.equal(L.volume([set('a', 100, 5), set('a', 80, 10)]), 1300);
  const before = [set('Sentadilla', 100, 5), set('Dominadas', 0, 8)];
  assert.deepEqual(L.newRecords([set('Sentadilla', 110, 3)], before), [{ exercise: 'Sentadilla', kind: 'peso', value: 110 }]);
  assert.deepEqual(L.newRecords([set('Dominadas', 0, 10)], before), [{ exercise: 'Dominadas', kind: 'reps', value: 10 }]);
  assert.deepEqual(L.newRecords([set('Press', 50, 5)], before), [], 'el primer día no es récord');
});

test('recorrido GPS: distancia, parciales y pausas', () => {
  const at = (s, lat, extra = {}) => ({ t: s * 1000, lat, lon: 0, ...extra });
  const a = L.trackStats([at(0, 0), at(300, 0.009), at(600, 0.018)]);
  assert.ok(Math.abs(a.distance_m - 2001) < 5);
  assert.deepEqual([a.duration_s, a.splits], [600, '300,300']);
  const b = L.trackStats([at(0, 0), at(300, 0.009), at(1300, 0.5, { gap: true }), at(1600, 0.509)]);
  assert.ok(Math.abs(b.distance_m - 2001) < 5, 'el salto de la pausa no cuenta');
  assert.deepEqual([b.duration_s, b.splits], [600, '300,300']);
  const long = L.trackStats(Array.from({ length: 5000 }, (_, i) => at(i, -33.123456 + i * 0.00003, { hr: 150 })));
  assert.ok(long.track.length <= 2500 && long.hr_avg === 150);
});

test('calorías: fórmula y gasto real', () => {
  const me = { sex: 'h', birth_year: 2002, height_cm: 178, activity: 'moderado' };
  const t = L.nutritionTargets(me, 87, null, 2027);
  assert.deepEqual([t.kcal, t.protein, t.fat, t.measured], [2890, 157, 78, false]);
  assert.equal(L.nutritionTargets({ ...me, sex: '' }, 87), null);
  const day = (i) => L.localDate(new Date(2027, 0, i, 12));
  const foods = Array.from({ length: 14 }, (_, i) => ({ date: day(i + 1), kcal: 2500 }));
  const flat = [1, 5, 9, 14].map((i) => ({ date: day(i), weight_kg: 87 }));
  assert.equal(L.adaptiveTdee(foods, flat, day(15)), 2500);
  const losing = [1, 5, 9, 14].map((i) => ({ date: day(i), weight_kg: 87 - i * 0.1 }));
  assert.equal(L.adaptiveTdee(foods, losing, day(15)), 3270);
  assert.equal(L.adaptiveTdee(foods.slice(0, 5), flat, day(15)), null);
});

test('generador: material, tiempo y músculos descansados', () => {
  const now = Date.parse('2027-01-10T12:00:00Z');
  const bare = P.generateWorkout({ material: 'nada', minutes: 60, focus: 'full', now });
  assert.equal(bare.length, 7);
  assert.ok(bare.every((x) => EXERCISES.find((e) => e.name === x.exercise).equipment === 'peso'));
  assert.equal(new Set(bare.map((x) => x.exercise)).size, bare.length);
  const yesterday = [{ exercise: 'Sentadilla', done_at_utc: '2027-01-09T12:00:00.000Z' }];
  assert.ok(P.generateWorkout({ history: yesterday, now }).every((x) => MUSCLE_OF[x.exercise] !== 'cuadriceps'));
  assert.notDeepEqual(P.generateWorkout({ focus: 'empuje', now }), P.generateWorkout({ focus: 'empuje', seed: 1, now }));
  for (const focus of ['auto', 'full', 'torso', 'pierna', 'empuje', 'tiron']) for (const material of ['gimnasio', 'mancuernas', 'nada']) {
    assert.ok(P.generateWorkout({ focus, material, minutes: 30, now }).length >= 2, `${focus} ${material}`);
  }
});

test('planes de carrera y HYROX', () => {
  assert.equal(Math.round(P.predictTime(5000, 1500, 10000)), 3127);
  const plan = P.runPlan({ distance: '10k', date: '2027-03-28', today: '2027-01-04', days: 3, refM: 5000, refS: 1500 });
  assert.equal(plan.weeks.length, 12);
  assert.deepEqual(plan.weeks[0].sessions.map((s) => s.type), ['series', 'umbral', 'larga']);
  assert.deepEqual([plan.weeks[0].phase, plan.weeks.at(-1).phase], ['Base', 'Descarga']);
  assert.ok(plan.paces.series < plan.paces.umbral && plan.paces.umbral < plan.paces.suave);
  const hyrox = P.hyroxTraining({ date: '2027-03-28', today: '2027-01-04', days: 4 });
  assert.equal(hyrox.weeks.length, 12);
  assert.ok(hyrox.weeks.every((w) => w.sessions.length >= 3 && w.sessions.length <= 4));
  for (const w of hyrox.weeks) for (const s of w.sessions) {
    if (s.type === 'fuerza') assert.ok(s.items.every(([name]) => MUSCLE_OF[name]));
    else if (s.type !== 'sim') assert.ok(s.minutes > 0 && s.steps.every((x) => x.seconds > 0));
  }
  const t = P.stationTargets(5400);
  assert.equal(Math.round(t.runPace * 8 + t.transitions + Object.values(t.stations).reduce((a, b) => a + b, 0)), 5400);
});

test('tiempos de marcas y series que no cuentan', () => {
  assert.equal(L.parseMark('1:20,5'), 80.5);
  assert.equal(L.parseMark('45,3'), 45.3);
  assert.ok(Number.isNaN(L.parseMark('1:xx')));
  assert.equal(L.fmtMark(80.5), '1:20,5');
  assert.equal(L.fmtMark(45.32), '45,32 s');
  assert.equal(L.fmtMark(3725), '1:02:05');
  const sets = [{ exercise: 'Press banca', weight_kg: 100, reps: 5 }, { exercise: 'Press banca', weight_kg: 120, reps: 1, warmup: 1 },
    { exercise: 'Press banca', weight_kg: 0, reps: 0, status: 'skipped' }];
  assert.equal(L.volume(sets), 500);
  assert.equal(L.records(sets)['Press banca'].weight, 100);
});

test('marcas: mejor, cargas y calentamiento', () => {
  const marks = [{ exercise: 'Sentadilla', metric: 'weight', date: '2026-12-01', weight_kg: 100, reps: 5 },
    { exercise: 'Sentadilla', metric: 'weight', date: '2026-12-20', weight_kg: 110, reps: 5 },
    { exercise: 'Sentadilla', metric: 'weight', role: 'goal', date: '2026-12-20', weight_kg: 150, reps: 1 }];
  const sets = [{ exercise: 'Plancha', reps: 90, weight_kg: 0, done_at_utc: '2026-12-02T10:00:00.000Z' }];
  const all = M.allEntries(marks, sets);
  assert.equal(all.length, 3);
  const squat = M.groups(all).find((g) => g.exercise === 'Sentadilla');
  assert.equal(M.value(squat.best), 128.3);
  assert.equal(M.value(squat.first), 116.7);
  assert.equal(M.groups(all).find((g) => g.exercise === 'Plancha').metric, 'hold');
  assert.equal(M.loadFor(128.3, 1), 127.5);
  assert.equal(M.loadFor(128.3, 5), 110);
  assert.equal(M.loadFor(128.3, 5, 2), 105);
  assert.deepEqual(M.warmupSets(100, 20, 2.5), [{ kg: 20, reps: 10 }, { kg: 40, reps: 8 }, { kg: 60, reps: 5 }, { kg: 80, reps: 3 }]);
  assert.deepEqual(M.warmupSets(20, 20, 2.5), []);
  assert.equal(M.metricFor('Correr'), 'time');
  assert.equal(M.metricFor('Dominadas'), 'reps');
});

test('planes por objetivo: fuerza, natación y carrera', () => {
  const today = '2027-01-01';
  const lift = { exercise: 'Sentadilla', metric: 'weight', role: 'goal', date: today, weight_kg: 140, reps: 1 };
  const entries = [{ exercise: 'Sentadilla', metric: 'weight', date: today, weight_kg: 120, reps: 1 }];
  const plan = G.goalPlan(lift, entries, { today });
  assert.equal(plan.week, 1);
  assert.deepEqual(plan.sessions[0].items[0].detail.filter((s) => !s.warmup), [{ kg: 70, reps: 5 }, { kg: 80, reps: 5 }, { kg: 92.5, reps: 5 }]);
  assert.match(plan.warn, /16 semanas/);
  assert.equal(G.goalPlan(lift, entries, { today, offset: 3 }).phase, 'Descarga');

  const swim = { exercise: 'Nadar crol', metric: 'time', role: 'goal', date: today, meters: 100, seconds: 75 };
  const test0 = G.goalPlan(swim, [], { today });
  assert.equal(test0.sessions[0].type, 'lista');
  assert.equal(test0.sessions[0].blocks.filter((b) => b.test).length, 2);
  const times = [200, 400].map((meters, i) => ({ exercise: 'Nadar crol', metric: 'time', date: today, meters, seconds: [180, 380][i] }));
  assert.equal(G.swimPace(times, 'Nadar crol'), 100);
  const swimPlan = G.goalPlan(swim, times, { today });
  assert.ok(swimPlan.sessions.some((s) => s.blocks.some((b) => b.label.includes('1:40'))), 'series a ritmo crítico');

  const run = { exercise: 'Correr', metric: 'time', role: 'goal', date: today, meters: 5000, seconds: 1200 };
  assert.equal(G.goalPlan(run, [], { today }).sessions[0].type, 'lista');
  const ref = [{ exercise: 'Correr', metric: 'time', date: today, meters: 5000, seconds: 1500 }];
  const runPlan = G.goalPlan(run, ref, { today, days: 4 });
  assert.equal(runPlan.sessions.length, 4);
  assert.equal(Math.round(runPlan.progress * 100), 80);
  for (const s of runPlan.sessions.filter((x) => x.type === 'pasos')) assert.ok(s.steps.every((x) => x.seconds > 0 && x.label), s.title);
  const ten = { ...run, meters: 10000, seconds: 2700 };
  assert.ok(G.goalPlan(ten, ref, { today }).estimated);
});

test('bici y remo tienen plan; un tiempo imposible se rechaza', () => {
  const row = { exercise: 'Remo en ergómetro', metric: 'time', role: 'goal', date: '2027-01-01', meters: 2000, seconds: 450 };
  const plan = G.goalPlan(row, [], { today: '2027-01-01' });
  assert.equal(plan.sessions.length, 3);
  assert.ok(plan.sessions.every((s) => s.type === 'pasos' && s.steps.every((x) => x.seconds > 0)));
  assert.equal(M.plausibleTime('Nadar crol', 200, 3.06), false);
  assert.equal(M.plausibleTime('Nadar crol', 200, 186), true);
  assert.equal(M.plausibleTime('Correr', 5000, 24.3), false);
});

test('grasa corporal por perímetros', () => {
  assert.equal(L.navyFat('h', 178, 38, 85), 16.5);
  assert.equal(L.navyFat('m', 165, 32, 70, 95), 25.1);
  assert.ok(Number.isNaN(L.navyFat('h', 178, 40, 39)));
  assert.equal(L.fatProblem('h', 178, 39, 85), null);
  assert.match(L.fatProblem('h', 178, 39, 54), /cintura de 54 cm no cuadra/);
  assert.match(L.fatProblem('h', 178, 39, NaN), /Rellena/);
  const me = { sex: 'h', height_cm: 178, birth_year: 2002 };
  assert.deepEqual(L.autoFat(me, { weight_kg: 88 }, 2027), { pct: 22.9, how: 'peso' });
  assert.equal(L.autoFat(me, { weight_kg: 88, neck_cm: 38, waist_cm: 85 }, 2027).how, 'cinta');
  assert.equal(L.autoFat({}, { weight_kg: 88 }, 2027), null);
});

// Puntos como los del detector, sacados de las figuras de los tutoriales.
function landmarks(j) {
  const p = Array.from({ length: 33 }, () => [0, 0, 0]);
  const put = (i, q) => { p[i] = [q[0], q[1], 1]; };
  for (const [ids, leg] of [[T.POINTS.right, j], [T.POINTS.left, { elbow: j.elbow2 ?? j.elbow, hand: j.hand2 ?? j.hand, knee: j.knee2 ?? j.knee, ankle: j.ankle2 ?? j.ankle, toe: j.toe2 ?? j.toe }]]) {
    put(ids.shoulder, j.shoulder); put(ids.hip, j.hip); put(ids.elbow, leg.elbow); put(ids.wrist, leg.hand);
    put(ids.knee, leg.knee); put(ids.ankle, leg.ankle); put(ids.toe, leg.toe);
    put(ids.heel, [leg.ankle[0] - (leg.toe[0] - leg.ankle[0]) * 0.4, leg.toe[1]]);
  }
  put(0, [j.head[0] + 8, j.head[1]]);
  return p;
}
/** Vídeo simulado: ida y vuelta por las posturas, o zancadas seguidas si es un ciclo. */
function clip(id, frames, { seconds = 8, period = 2.6 } = {}) {
  const guide = GUIDES.find((g) => g.id === id);
  const { fps } = T.sampling(id);
  return Array.from({ length: Math.round(seconds * fps) }, (_, i) => {
    const at = (i / fps / period) % 1;
    // Con una pequeña pausa arriba y abajo, como al entrenar.
    const u = guide.cycle ? at : Math.max(0, Math.min(1, (1 - Math.abs(1 - 2 * at) - 0.08) / 0.84));
    return { t: i / fps, p: landmarks(joints(poseAt(frames ?? guide.frames, u, Boolean(guide.cycle)))) };
  });
}
const bad = (r) => r.tips.filter((t) => !t.ok).map((t) => t.text).join(' | ');
const read = (id, which = 'frames', options) => T.analyze(id, clip(id, GUIDES.find((g) => g.id === id)[which], options));

test('técnica: repeticiones y pasos', () => {
  assert.equal(T.findReps([170, 120, 70, 120, 170, 110, 65, 130, 172]).length, 2);
  assert.equal(T.findReps([170, 165, 172, 168]).length, 0);
  assert.equal(T.findReps([170, 120, 70]).length, 0); // bajar sin subir no cuenta
  assert.equal(T.findReps([60, 100, 170, 100, 60, 110, 175]).length, 2); // empieza abajo (peso muerto)
  assert.deepEqual(T.peaks([0, 5, 10, 5, 0, 5, 10, 5, 0, 5, 10, 5, 0], 2, 4), [2, 6, 10]);
});

test('técnica: las posturas buenas del tutorial no sacan avisos', () => {
  for (const id of ['sentadilla', 'peso-muerto', 'zancadas', 'flexiones', 'dominadas', 'press-militar', 'remo']) {
    const r = read(id);
    assert.equal(r.ok, true, `${id}: ${r.message}`);
    assert.equal(r.reps, 3, id);
    assert.equal(bad(r), '', id);
  }
  const plank = read('plancha');
  assert.equal(bad(plank), '');
  assert.equal(plank.facts[0][1], '8 s');
});

test('técnica: los errores del tutorial se detectan', () => {
  assert.match(bad(read('sentadilla', 'wrong')), /pecho cae/);
  assert.match(bad(read('peso-muerto', 'wrong')), /cadera sube antes/);
  assert.match(bad(read('zancadas', 'wrong')), /tronco se va hacia delante/);
  assert.match(bad(read('flexiones', 'wrong')), /cadera se hunde/);
  assert.match(bad(read('plancha', 'wrong')), /cadera se hunde/);
  assert.match(bad(read('dominadas', 'wrong')), /barbilla no pasa/);
  assert.match(bad(read('press-militar', 'wrong')), /echas atrás/);
  assert.match(bad(read('remo', 'wrong')), /Levantas el tronco/);
  const squat = GUIDES.find((g) => g.id === 'sentadilla').frames;
  const half = T.analyze('sentadilla', clip('sentadilla', [squat[0], { ...squat[1], thigh: -55, shin: 24, torso: 30 }]));
  assert.match(bad(half), /por encima del paralelo/);
});

test('técnica: cadencia y apoyo al correr', () => {
  const good = read('carrera', 'frames', { period: 0.7 });
  assert.equal(good.ok, true, good.message);
  assert.ok(Math.abs(Number(good.facts[0][1]) - 171) <= 3, good.facts[0][1]);
  assert.equal(bad(good), '');
  assert.match(bad(read('carrera', 'wrong', { period: 0.7 })), /muy por delante/);
  assert.match(bad(read('carrera', 'frames', { period: 0.9 })), /Cadencia baja/);
});

test('técnica: vídeos que no sirven', () => {
  assert.equal(T.analyze('sentadilla', clip('sentadilla').slice(0, 5)).ok, false);
  assert.equal(T.analyze('sentadilla', clip('sentadilla'), 1000).ok, false); // casi nunca se ve a nadie
  const still = clip('sentadilla', [GUIDES[0].frames[0], GUIDES[0].frames[0]]);
  assert.match(T.analyze('sentadilla', still).message, /No veo repeticiones/);
});

test('técnica: da igual hacia qué lado mire', () => {
  const mirror = (frames) => frames.map((f) => ({ ...f, p: f.p.map(([x, y, v]) => [200 - x, y, v]) }));
  for (const [id, which, options] of [['sentadilla', 'wrong'], ['peso-muerto', 'wrong'], ['zancadas', 'wrong'], ['flexiones', 'wrong'], ['press-militar', 'wrong'], ['carrera', 'wrong', { period: 0.7 }]]) {
    const frames = clip(id, GUIDES.find((g) => g.id === id)[which], options);
    const a = T.analyze(id, frames), b = T.analyze(id, mirror(frames));
    assert.equal(bad(b), bad(a), id);
    assert.deepEqual(b.facts, a.facts, id);
  }
});

test('GPS: filtro de puntos y ritmo del momento', () => {
  const at = (t, lat) => ({ t: t * 1000, lat, lon: -3.7 });
  assert.equal(L.gpsAccept(undefined, at(0, 40), 'run'), true);
  assert.equal(L.gpsAccept(at(0, 40), at(1, 40.000009), 'run'), false); // 1 m: temblor
  assert.equal(L.gpsAccept(at(0, 40), at(1, 40.001), 'run'), false); // 111 m en 1 s
  assert.equal(L.gpsAccept(at(0, 40), at(10, 40.0002), 'run'), true);
  const points = Array.from({ length: 13 }, (_, i) => at(i * 5, 40 + i * 0.00018)); // 20 m cada 5 s = 4:10 /km
  assert.ok(Math.abs(L.recentPace(points, 60000) - 250) < 5, String(L.recentPace(points, 60000)));
  assert.equal(L.recentPace(points.slice(0, 1), 60000), null);
  assert.equal(Math.round(L.pathMeters([points[0], points[1], { ...at(30, 40.01), gap: true }, at(35, 40.01018)])), 40); // la pausa no suma
});

test('cronos: EMOM, AMRAP e intervalos', () => {
  const emom = L.timerSteps('emom', { minutes: 4, moves: ['a', 'b'] });
  assert.deepEqual([emom.length, emom[1].seconds, emom[1].note, emom[2].note, emom[3].note], [5, 60, 'a', 'b', 'a']);
  assert.equal(L.timerSteps('amrap', { minutes: 12 })[1].seconds, 720);
  const tabata = L.timerSteps('tabata', { work: 20, rest: 10, rounds: 8 });
  assert.equal(tabata.reduce((s, x) => s + x.seconds, 0), 10 + 8 * 20 + 7 * 10);
  assert.equal(L.timerSteps('tabata', { work: 30, rest: 0, rounds: 3 }).length, 4);
});

// ---------- Calendario ----------

test('días de entreno: los elegidos mandan; si no, se reparten según cuántos', () => {
  assert.deepEqual(sch.trainingDays({ weekdays: '4,0,2,0', days_week: 5 }), [0, 2, 4]);
  assert.deepEqual(sch.trainingDays({ days_week: 2 }), [1, 4]);
  assert.deepEqual(sch.trainingDays({ weekdays: 'x,9' }), [0, 2, 4]);
});

test('semana: solo reparte lo que queda, desde hoy y saltando lo hecho', () => {
  const plan = { sessions: ['A', 'B', 'C'], days: [0, 2, 4], start: '2027-01-04' };
  const dates = (r) => [...r.map];
  assert.deepEqual(dates(sch.weekSchedule({ ...plan, today: '2027-01-04', done: new Set() })), [['2027-01-04', 'A'], ['2027-01-06', 'B'], ['2027-01-08', 'C']]);
  assert.deepEqual(dates(sch.weekSchedule({ ...plan, today: '2027-01-06', done: new Set(['2027-01-04']) })), [['2027-01-06', 'B'], ['2027-01-08', 'C']]);
  assert.deepEqual(dates(sch.weekSchedule({ ...plan, today: '2027-01-05', done: new Set() })), [['2027-01-06', 'A'], ['2027-01-08', 'B']]);
  assert.deepEqual(dates(sch.weekSchedule({ ...plan, today: '2027-01-12', done: new Set() })), []); // semana pasada
});

test('plan activo: HYROX, carrera u objetivo, o ninguno', () => {
  const today = '2027-01-04';
  assert.equal(sch.activePlan({ profile: {}, today }), null);
  assert.equal(sch.activePlan({ profile: { hyrox_date: '2027-04-01', days_week: 4 }, today }).sessions.length, 4);
  const run = sch.activePlan({ profile: { run_date: '2027-03-01', run_distance: '5k', run_ref_m: 5000, run_ref_s: 1500, weekdays: '1,5' }, today });
  assert.deepEqual([run.source, run.days, run.sessions.length], ['run', [1, 5], 2]);
});

test('lesiones: se cambia lo desaconsejado, los saltos se quitan y el dolor reciente endurece', () => {
  const limits = A.parseLimits('rodilla_d:op,nada:x');
  assert.deepEqual(limits, [{ area: 'rodilla_d', status: 'op' }]);
  const items = [{ exercise: 'Sentadilla pistol', sets: 3, reps: 8 }, { exercise: 'Salto desde cajón', sets: 3, reps: 6 }, { exercise: 'Flexiones', sets: 3, reps: 10 }];
  const safe = A.adaptItems(items, limits);
  assert.deepEqual(safe.map((i) => i.exercise), ['Prensa de piernas', 'Flexiones']);
  assert.match(safe[0].tip, /rodilla derecha/);
  const sore = A.currentLimits({ limits: 'rodilla_d:op' }, [{ date: '2027-01-01', area: 'rodilla_d', pain: 7 }], '2027-01-02');
  assert.equal(sore[0].status, 'dolor');
  assert.equal(A.currentLimits({ limits: 'rodilla_d:op' }, [{ date: '2026-12-20', area: 'rodilla_d', pain: 7 }], '2027-01-02')[0].status, 'op');
  assert.equal(A.adaptMove('Burpees', limits), 'Plancha');
});

test('pliometría: puertas de seguridad y apoyos por nivel', () => {
  const screen = S.parseScreen(S.screenValue([], '0', '2027-01-01', true));
  const base = { limits: [], values: { squat: 30 }, screen, week: 0 };
  assert.equal(Y.plyoCheck(base).level, 1);
  assert.equal(Y.plyoCheck({ ...base, week: 7 }).level, 2);
  assert.equal(Y.plyoCheck({ ...base, week: 20 }).level, 3);
  assert.equal(Y.plyoCheck({ ...base, week: 20, age: 65 }).level, 1);
  assert.equal(Y.plyoCheck({ ...base, screen: { ...screen, balance: false } }).level, 0);
  assert.equal(Y.plyoCheck({ ...base, screen: { ...screen, off: 2 } }).level, 0);
  assert.equal(Y.plyoCheck({ ...base, screen: { ...screen, flagged: true } }).level, 0);
  assert.equal(Y.plyoCheck({ ...base, limits: A.parseLimits('rodilla_d:dolor') }).level, 0);
  const knee = { ...base, limits: A.parseLimits('rodilla_d:op') };
  assert.equal(Y.plyoCheck(knee).level, 0); // sin comparar piernas
  assert.match(Y.plyoCheck({ ...knee, values: { legL: 12, legR: 9 } }).why, /10 %/);
  assert.equal(Y.plyoCheck({ ...knee, values: { legL: 12, legR: 11 }, week: 30 }).level, 2);
  for (const [level, lo, hi] of [[1, 80, 100], [2, 100, 120], [3, 120, 140]]) {
    const n = Y.contacts(Y.plyoItems(level));
    assert.ok(n >= lo && n <= hi, `nivel ${level}: ${n}`);
    assert.ok(Y.plyoItems(level).every((i) => MUSCLE_OF[i.exercise] === 'salto'), `nivel ${level}`);
  }
  assert.ok(Y.contacts(Y.plyoItems(1, { limits: knee.limits })) < 80);
});

test('test inicial: niveles, plan con saltos y cuestionario de salud', () => {
  const who = { sex: 'h', age: 25 };
  assert.equal(S.rate('push', 30, who).level, 4);
  assert.equal(S.rate('plank', 45, who).level, 1);
  assert.deepEqual(S.testsFor(A.parseLimits('rodilla_d:op')).ids, ['push', 'plank', 'pull', 'legL', 'legR', 'run', 'walk']);
  assert.ok(!S.testsFor(A.parseLimits('rodilla_d:dolor')).ids.includes('run'));
  const date = '2027-01-04';
  const mark = (exercise, metric, more) => ({ exercise, metric, date, note: S.TEST_NOTE, ...more });
  const marks = [mark('Flexiones', 'reps', { reps: 20 }), mark('Plancha', 'hold', { seconds: 60 }), mark('Dominadas', 'reps', { reps: 2 }),
    mark('Levantarse a una pierna (izquierda)', 'reps', { reps: 12 }), mark('Levantarse a una pierna (derecha)', 'reps', { reps: 11 }), mark('Correr 12 minutos', 'distance', { meters: 1900 })];
  const profile = { sex: 'h', birth_year: 2001, equipment: 'gimnasio', limits: 'rodilla_d:op', screen: S.screenValue([], '0', date, true) };
  const plan = S.testPlan({ profile, marks, today: date, count: 3 });
  assert.deepEqual(plan.sessions.map((s) => s.type === 'fuerza' ? 'fuerza' : 'cardio'), ['fuerza', 'cardio', 'fuerza']);
  assert.equal(plan.sessions[0].title, 'Saltos y fuerza A: piernas, empuje y tirón');
  assert.equal(plan.sessions[0].items[0].exercise, 'Saltitos de tobillo');
  assert.ok(plan.sessions.every((s) => s.basis.note));
  assert.ok(!plan.sessions.flatMap((s) => s.items ?? []).some((i) => i.exercise === 'Sentadilla'));
  const sore = S.testPlan({ profile, marks, checks: [{ date, area: 'rodilla_d', pain: 8 }], today: date, count: 3 });
  assert.ok(!sore.sessions.flatMap((s) => s.items ?? []).some((i) => MUSCLE_OF[i.exercise] === 'salto'));
  assert.equal(sore.sessions[1].title, 'Bici suave');
  const ill = S.testPlan({ profile: { ...profile, screen: S.screenValue(['corazon'], '0', date) }, marks: [], today: date, count: 3 });
  assert.ok(ill.sessions.every((s) => s.title === 'Caminata suave'));
  assert.equal(sch.activePlan({ profile, marks, today: date }).source, 'test');
});

const set = (exercise, done_at_utc, reps, weight_kg = 0, more = {}) => ({ exercise, done_at_utc, reps, weight_kg, ...more });

test('totales por semana, mes y año; racha, retos e hitos', () => {
  const today = '2027-01-06'; // miércoles
  const sets = [
    set('Flexiones', '2026-12-29T10:00:00', 50), set('Flexiones', '2026-12-30T10:00:00', 46),
    set('Flexiones', '2027-01-04T10:00:00', 40), set('Flexiones', '2027-01-05T10:00:00', 30, 0, { warmup: 1 }),
    set('Sentadilla', '2027-01-04T10:00:00', 5, 100), set('Sentadilla', '2026-12-01T10:00:00', 5, 90),
    set('Plancha', '2027-01-04T10:00:00', 75),
  ];
  const done = K.doneList(sets, [{ type: 'run', distance_m: 5200, started_at_utc: '2027-01-05T10:00:00' }]);
  const week = K.byExercise(done, 'week', today);
  const pushups = week.find((r) => r.name === 'Flexiones');
  assert.deepEqual(pushups.values.slice(-2), [96, 40]);
  assert.equal(week.find((r) => r.name === 'Correr').values.at(-1), 5.2);
  assert.equal(week.find((r) => r.name === 'Sentadilla').kg.at(-1), 500);
  assert.equal(K.byExercise(done, 'year', today).find((r) => r.name === 'Flexiones').values.at(-1), 40);
  assert.equal(K.byExercise(done, 'month', today).find((r) => r.name === 'Flexiones').values.at(-2), 96);
  assert.deepEqual(K.weekChallenge(done, today).map((r) => [r.name, r.now, r.last]), [['Flexiones', 40, 96]]);
  assert.equal(K.amount(75, 's'), '1:15');
  assert.equal(K.nextMilestone(136, 'reps'), 250);

  const days = new Set(['2026-12-21', '2026-12-23', '2026-12-29', '2026-12-30', '2027-01-04']);
  assert.deepEqual(K.weekStreak(days, 2, today), { weeks: 2, done: 1, target: 2, frozen: false });
  assert.equal(K.weekStreak(new Set([...days, '2027-01-05']), 2, today).weeks, 3);
  assert.equal(K.weekStreak(new Set(['2026-12-21', '2026-12-23']), 2, today).weeks, 0);
  assert.equal(K.weekStreak(new Set(['2026-12-21', '2026-12-23']), 2, today, new Set(['2026-12-28'])).weeks, 1);

  const a = K.analysis({ sets, runs: [], days, today });
  assert.deepEqual(a.zones.map((z) => z.sets), [3, 0, 1, 1]); // el calentamiento no cuenta
  assert.deepEqual(a.lift, { exercise: 'Sentadilla', from: 105, to: 116.7 });
  assert.equal(K.analysis({ sets: [set('Sentadilla', '2027-01-04T10:00:00', 5, 100)], runs: [], days, today }).lift, null); // sin nada anterior no hay subida
});

test('lo saltado se recupera en un día libre de la misma semana', () => {
  const sessions = ['A', 'B', 'C'];
  const base = { sessions, days: [0, 2, 4], start: '2027-01-04', since: '2026-12-20' };
  const tuesday = weekSchedule({ ...base, today: '2027-01-05', done: new Map() });
  assert.deepEqual(tuesday.missed, ['2027-01-04']);
  assert.deepEqual(tuesday.extra, ['2027-01-05']);
  assert.deepEqual([...tuesday.map], [['2027-01-05', 'A'], ['2027-01-06', 'B'], ['2027-01-08', 'C']]);
  const recovered = weekSchedule({ ...base, today: '2027-01-06', done: new Map([['2027-01-05', []]]) });
  assert.deepEqual([recovered.extra, [...recovered.map.values()]], [[], ['B', 'C']]);
  assert.deepEqual(weekSchedule({ ...base, today: '2027-01-05', done: new Map(), since: null }).extra, []);
  assert.deepEqual(weekSchedule({ ...base, today: '2027-01-05', done: new Map(), since: '2027-01-05' }).extra, []);
  assert.deepEqual(weekSchedule({ ...base, start: '2027-01-11', today: '2027-01-05', done: new Map() }).extra, []);
  assert.equal(planStart(new Map([['2027-01-07', []]]), [{ note: 'Test inicial', date: '2027-01-04' }]), '2027-01-05');
  assert.equal(planStart(new Map(), []), null);

  const ics = K.reminderIcs([0, 2], '19:30', '2027-01-05');
  assert.match(ics, /DTSTART:20270106T193000\r\n/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=MO,WE\r\n/);
  assert.match(ics, /BEGIN:VALARM/);
});

test('copia de seguridad: se valida al leerla y no pisa lo más nuevo', async () => {
  for (const bad of ['no es json', '[]', '{}', '{"profile":{}}']) assert.throws(() => parseBackup(bad), /no es una copia/);
  const set = { id: 'a', exercise: 'Sentadilla', done_at_utc: '2027-01-01T10:00:00.000Z', updated_at_utc: '2027-01-01T10:00:00.000Z' };
  const { profile, records, bad } = parseBackup(JSON.stringify({
    profile: { injuries: 'Rodilla', days_week: 4, admin: true, unit: '', goal: { x: 1 } },
    sets: [set, { id: 'b', exercise: 'Sin fecha' }, null], body: [{ date: '2027-01-01', weight_kg: 88 }], otra: [{ id: 'z' }],
  }));
  assert.deepEqual(profile, { injuries: 'Rodilla', days_week: 4 });
  assert.equal(records.length, 1);
  assert.equal(bad, 3);
  const saved = new Map();
  const store = { get: async (id) => saved.get(id), put: async (r) => saved.set(r.id, r) };
  assert.equal(await restoreBackup(store, records), 1);
  assert.equal(saved.get('a').status, 'synced');
  saved.set('a', { ...saved.get('a'), data: { ...set, reps: 9, updated_at_utc: '2027-02-01T10:00:00.000Z' } });
  assert.equal(await restoreBackup(store, records), 0);
  assert.equal(saved.get('a').data.reps, 9);
});

test('parecidos para cambiar un ejercicio y movimientos de un crono', () => {
  assert.ok(similar('Flexiones inclinadas').includes('Flexiones'));
  assert.ok(!similar('Flexiones').includes('Flexiones'));
  for (const move of CIRCUITS.flatMap((c) => c.moves)) assert.ok(similar(move).length, `sin parecidos: ${move}`);
  assert.deepEqual(parseMove('10 burpees'), { exercise: 'Burpees', count: 10 });
  assert.deepEqual(parseMove('15 x sentadillas'), { exercise: 'Sentadilla al aire', count: 15 });
  assert.deepEqual(parseMove('200 m remo'), { exercise: '200 m remo', count: null });
  assert.deepEqual(parseMove('Flexión'), { exercise: 'Flexiones', count: null });
  assert.ok(TIMED.has('Plancha lateral izquierda') && TIMED.has('Sentadilla isométrica'));
});

const planMarks = (date) => [['Flexiones', 'reps', { reps: 20 }], ['Plancha', 'hold', { seconds: 60 }], ['Dominadas', 'reps', { reps: 5 }], ['Correr 12 minutos', 'distance', { meters: 2400 }]]
  .map(([exercise, metric, more]) => ({ exercise, metric, date, note: S.TEST_NOTE, ...more }));
const strengthItems = (plan) => plan.sessions.filter((s) => s.items).flatMap((s) => s.items).filter((i) => MUSCLE_OF[i.exercise] !== 'salto');

test('rutina: cambia con el objetivo, con las semanas y con lo que registras', () => {
  const date = '2027-01-04';
  const base = { sex: 'h', birth_year: 1995, equipment: 'gimnasio', screen: S.screenValue([], '0', date, true) };
  const week = (goal, offset = 0, more = {}) => S.testPlan({ profile: { ...base, goal }, marks: planMarks(date), today: date, count: 4, offset, ...more });
  const shape = (p) => JSON.stringify(p.sessions.map((s) => [s.type, s.items?.filter((i) => MUSCLE_OF[i.exercise] !== 'salto').map((i) => [i.reps, i.rest])]));
  assert.equal(new Set(['atleta', 'fuerza', 'resistencia', 'salud', 'recomposicion'].map((g) => shape(week(g)))).size, 5);
  assert.ok(strengthItems(week('fuerza', 2)).some((i) => i.reps <= 5 && i.rest >= 150));
  assert.ok(strengthItems(week('resistencia', 2)).some((i) => !TIMED.has(i.exercise) && i.reps >= 15 && i.rest <= 60));
  const signature = (p) => JSON.stringify(p.sessions.map((s) => [s.title, s.items?.map((i) => [i.exercise, i.sets, i.reps]), s.steps?.map((x) => x.seconds)]));
  assert.equal(new Set([0, 1, 2, 3, 4, 5, 6].map((o) => signature(week('atleta', o)))).size, 7, 'ninguna semana repite la anterior');
  assert.equal(week('atleta', 4).deload, true);
  const names = (p) => new Set(strengthItems(p).map((i) => i.exercise));
  assert.notDeepEqual([...names(week('fuerza', 5))], [...names(week('fuerza', 0))], 'en el bloque siguiente cambian los principales');
  const pushups = (p) => strengthItems(p).find((i) => i.exercise === 'Flexiones').reps;
  const better = week('atleta', 0, { sets: [set('Flexiones', `${date}T10:00:00.000Z`, 40)] });
  assert.ok(pushups(better) > pushups(week('atleta')), 'lo registrado sube las repeticiones');
  assert.equal(S.testPlan({ profile: base, marks: [], today: date }), null);
  const starter = S.testPlan({ profile: { ...base, goal: 'fuerza' }, marks: [], today: date, count: 3 });
  assert.ok(starter.starter && strengthItems(starter).every((i) => i.sets <= 3));
  assert.ok(!starter.sessions.flatMap((s) => s.items ?? []).some((i) => MUSCLE_OF[i.exercise] === 'salto'));
});

test('lugares: solo tu material', () => {
  const date = '2027-01-04';
  const list = AD.parsePlaces({ equipment: 'casa' });
  assert.deepEqual(list.filter((p) => p.on).map((p) => p.n), ['Casa']);
  list.push({ id: '', n: 'Parque', on: true, g: ['barrafija', 'nada'] });
  const saved = AD.placesProfile(list);
  assert.equal(saved.equipment, 'casa,barrafija');
  assert.deepEqual(AD.parsePlaces(saved).at(-1), { id: '', n: 'Parque', on: true, g: ['barrafija'] });
  assert.ok(!A.available('Press banca', 'casa') && !A.available('Dominadas', 'casa') && A.available('Dominadas', 'casa,barrafija'));
  const home = S.testPlan({ profile: { sex: 'h', goal: 'atleta', ...saved, screen: S.screenValue([], '0', date, true) }, marks: planMarks(date), today: date, count: 3 });
  assert.ok(strengthItems(home).every((i) => A.available(i.exercise, saved.equipment)), 'nada que necesite material que no hay');
  const fitted = A.fitPlace([{ exercise: 'Press banca', sets: 3, reps: 8 }], 'casa');
  assert.equal(MUSCLE_OF[fitted[0].exercise], 'pecho');
  assert.match(fitted[0].tip, /En lugar de Press banca/);
});

test('ajustes de hoy y cambios a mano', () => {
  assert.equal(AD.parseDuration('1:30'), 90);
  assert.equal(AD.parseDuration('90'), 90);
  assert.equal(AD.parseDuration('20', 'min'), 1200);
  assert.equal(AD.parseDuration('1,5'), null);
  const date = '2027-01-04';
  const profile = { sex: 'h', birth_year: 1995, goal: 'atleta', equipment: 'gimnasio', screen: S.screenValue([], '0', date, true) };
  const plan = S.testPlan({ profile, marks: planMarks(date), today: date, offset: 2, count: 4 });
  const strength = plan.sessions.find((s) => s.items);
  const quick = AD.shortVersion(strength, 20);
  assert.ok(AD.minutesOf(quick) <= 21 && quick.items.length >= 2, `${AD.minutesOf(quick)} min`);
  assert.equal(quick.items[0].exercise, strength.items.find((i) => MUSCLE_OF[i.exercise] !== 'salto').exercise, 'lo principal se queda');
  assert.match(quick.title, /\(20 min\)$/);
  const light = AD.lightVersion(strength);
  assert.ok(light.items.every((i) => MUSCLE_OF[i.exercise] !== 'salto' && i.sets >= 2));
  for (const s of plan.sessions.filter((x) => x.steps)) {
    for (const minutes of [15, 30]) {
      const short = AD.shortVersion(s, minutes);
      assert.ok(short.steps.length && short.steps.reduce((a, x) => a + x.seconds, 0) <= Math.max(minutes * 60, 620), `${s.title} ${minutes}`);
    }
    const easy = AD.lightVersion(s);
    assert.ok(easy.steps.reduce((a, x) => a + x.seconds, 0) < s.steps.reduce((a, x) => a + x.seconds, 0) || easy.steps.length === 1);
  }
  // Un cambio guardado vale también la semana siguiente; el de un día solo ese día.
  const edit = { i: [['Flexiones', 5, 12, 60], ['Plancha', 3, 45, 60]] };
  const always = { plan_edits: AD.writeEdit({}, AD.editKey(strength), edit, date) };
  assert.deepEqual(AD.applyEdit(strength, AD.editFor(always, strength, date)).items.filter((i) => MUSCLE_OF[i.exercise] !== 'salto').map((i) => [i.exercise, i.sets, i.reps]), [['Flexiones', 5, 12], ['Plancha', 3, 45]]);
  const one = { plan_edits: AD.writeEdit({}, `${date}|${AD.editKey(strength)}`, edit, date) };
  assert.ok(AD.editFor(one, strength, date) && !AD.editFor(one, strength, '2027-01-11'));
  assert.equal(AD.writeEdit(one, 'otra', null, '2027-01-05'), '{}', 'los días pasados se borran');
  // El dolor manda sobre lo guardado a mano.
  const knee = AD.applyEdit(strength, { i: [['Sentadilla', 3, 8, 90]] }, [{ area: 'rodilla_d', status: 'dolor' }], 'gimnasio');
  assert.ok(!knee.items.some((i) => i.exercise === 'Sentadilla'));
  const circuit = plan.sessions.find((s) => s.moves) ?? S.testPlan({ profile, marks: planMarks(date), today: date, count: 2 }).sessions.find((s) => s.moves);
  const changed = AD.applyEdit(circuit, { c: [2, 30, 15, 'Flexiones', 'Burpees'] });
  assert.equal(changed.steps.filter((x) => x.exercise).length, 4);
});

test('superman es de aguantar y los días de enfermo no se recuperan', () => {
  assert.ok(TIMED.has('Superman'));
  const days = ['2027-01-04', '2027-01-06', '2027-01-08'];
  const week = (skip) => weekSchedule({ sessions: ['A', 'B', 'C'], days: [0, 2, 4], start: days[0], today: '2027-01-07', done: new Map([[days[0], []]]), since: days[0], skip });
  assert.equal(week(new Set()).extra.length, 1);
  assert.equal(week(new Set([days[1]])).extra.length, 0);
});

test('versión publicada al día (si falla: node _tools/release.mjs)', () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const version = stamp();
  assert.equal(JSON.parse(read('version.json')).version, version);
  assert.ok(read('js/version.js').includes(`'${version}'`) && read('sw.js').includes(`'fitness-${version}'`));
});

test('la copia dice lo que trae', () => {
  const r = (table, extra = {}) => ({ table, data: { id: 'x', ...extra } });
  assert.equal(describe([r('sessions'), r('runs'), r('sets'), r('sets', { deleted: 1 }), r('marks')]), '2 entrenos, 1 serie y 1 marca');
  assert.equal(describe([]), '');
});

test('correr por libre no da por hecha la fuerza: cuenta para el cardio o queda de más', () => {
  const sessions = [{ type: 'fuerza', title: 'A' }, { type: 'suave', title: 'C' }, { type: 'fuerza', title: 'B' }];
  const base = { sessions, days: [0, 2, 4], start: '2027-01-04', since: '2026-12-20' };
  const run = (seconds, meters = 0) => ({ kind: 'run', title: 'Correr', seconds, meters });
  // El lunes sale a correr: cuenta como el cardio y la fuerza sigue pendiente.
  const ran = sch.weekSchedule({ ...base, today: '2027-01-05', done: new Map([['2027-01-04', [run(1800, 5000)]]]) });
  assert.deepEqual(ran.queue.map((s) => s.title), ['A', 'B']);
  assert.deepEqual([...ran.map].map(([d, s]) => [d, s.title]), [['2027-01-06', 'A'], ['2027-01-08', 'B']]);
  // Otra salida sin cardio pendiente: de más, no quita nada y el día sigue libre para la fuerza.
  const twice = sch.weekSchedule({ ...base, today: '2027-01-06', done: new Map([['2027-01-04', [run(1800)]], ['2027-01-06', [run(1200)]]]) });
  assert.deepEqual([...twice.map].map(([d, s]) => [d, s.title]), [['2027-01-06', 'A'], ['2027-01-08', 'B']]);
  // Un paseo de 5 minutos no cuenta; un entreno de gimnasio sí cuenta como fuerza.
  assert.equal(sch.matchWeek(sessions, ['2027-01-04'], new Map([['2027-01-04', [run(300, 400)]]])).pending.length, 3);
  assert.deepEqual(sch.matchWeek(sessions, ['2027-01-04'], new Map([['2027-01-04', [{ kind: 'gym', title: 'Entreno libre' }]]])).pending.map((s) => s.title), ['C', 'B']);
});

test('semana con más o menos días', () => {
  const p = { days_week: 3 };
  const more = { ...p, week_days: sch.setWeekTarget(p, '2027-01-04', 5) };
  assert.deepEqual(sch.daysFor(more, '2027-01-04'), [0, 1, 2, 4, 5]);
  assert.deepEqual(sch.daysFor(more, '2027-01-11'), [0, 2, 4]); // la siguiente, lo normal
  assert.deepEqual(sch.daysFor({ ...p, week_days: sch.setWeekTarget(p, '2027-01-04', 2) }, '2027-01-04'), [0, 4]);
  assert.deepEqual(sch.weekTargets({ week_days: sch.setWeekTarget(more, '2027-01-04', 0) }), {});
  assert.deepEqual(sch.weekTargets({ week_days: 'x' }), {});
  // La racha mide cada semana con lo que se dijo: 2 días bastan si esa semana eran 2.
  const days = new Set(['2027-01-04', '2027-01-06', '2027-01-11', '2027-01-13', '2027-01-15']);
  assert.equal(K.weekStreak(days, 3, '2027-01-15', new Set(), { '2027-01-04': 2 }).weeks, 2);
  // Con cinco días y sábado, lo que queda se reparte en los días libres.
  const s = ['A', 'B', 'C', 'D', 'E'];
  const week = sch.weekSchedule({ sessions: s, days: [0, 2, 4], start: '2027-01-04', today: '2027-01-07', done: new Set(), fill: true });
  assert.deepEqual([...week.map], [['2027-01-07', 'A'], ['2027-01-08', 'B'], ['2027-01-09', 'C'], ['2027-01-10', 'D']]);
});

test('calentamiento según lo que toca: carrera, caminata, bici, pesas y rodilla', () => {
  const labels = (session, options) => warmupFor(session, options).steps.map((s) => s.label);
  const run = labels({ type: 'series', kind: 'run', title: 'Series' });
  assert.ok(run.includes('Trota muy despacio') && run.includes('Skipping bajo'));
  const walk = labels({ type: 'suave', sport: 'walk', title: 'Caminata rápida', steps: [{ label: 'Camina rápido', seconds: 1800 }] });
  assert.ok(!walk.some((l) => /^Trota|Sentadillas/.test(l)) && walk[0].startsWith('Camina despacio'));
  assert.equal(labels({ type: 'suave', kind: 'home', title: 'Bici suave' })[0], 'Bici muy suave');
  const press = warmupFor({ items: [['Press banca', 3, 8]] });
  assert.ok(press.steps.some((s) => /Flexiones contra la pared/.test(s.label)) && !press.steps.some((s) => /Sentadillas|pierna/.test(s.label)));
  assert.match(press.note, /series ligeras/);
  // Rodilla con dolor: sin impacto, sin sentadillas, sin saltos ni equilibrio.
  const knee = warmupFor({ type: 'series', kind: 'run', title: 'Series' }, { limits: [{ area: 'rodilla_d', status: 'dolor' }] });
  assert.equal(knee.steps[0].label, 'Bici suave');
  assert.ok(!knee.steps.some((s) => /Trota|Sentadillas|Skipping|Saltitos|Equilibrio/.test(s.label)));
  // Operado sin dolor: equilibrio a una pierna y nada de saltos en casa.
  const home = labels({ moves: ['Sentadilla al aire', 'Flexiones', 'Burpees'] }, { limits: [{ area: 'rodilla_d', status: 'op' }], equipment: 'banda' });
  assert.ok(home.includes('Equilibrio a una pierna') && home.includes('Remo con banda suave'));
  assert.ok(!home.some((l) => /Jumping|Saltitos|^Skipping/.test(l)));
  assert.ok(warmupFor({ items: [] }, { short: true }).minutes < warmupFor({ items: [] }).minutes);
});

test('metas por niveles: dónde estás, mínimos, máximos y siguiente escalón', () => {
  const day = '2026-12-30', mark = (exercise, metric, extra) => ({ exercise, metric, date: day, role: 'mark', ...extra });
  const data = { marks: [mark('Flexiones', 'reps', { reps: 22 }), mark('Dominadas', 'reps', { reps: 3 }), mark('Plancha', 'hold', { seconds: 80 }),
    mark('Correr 12 minutos', 'distance', { meters: 2000 }), { exercise: 'Flexiones', metric: 'reps', reps: 99, date: day, role: 'goal' }] };
  const me = { sex: 'h', age: 27 };
  const at = (tier, id) => standing(tier, me, data, '2027-01-02').items.find((i) => i.id === id);
  // Marine 26-30: flexiones 39-84, dominadas 5-23, plancha 1:10-3:45, 3 millas 28:00-18:00.
  assert.deepEqual([at('marine', 'push').entry, at('marine', 'push').top, at('marine', 'push').value, at('marine', 'push').state], [39, 84, 22, 'below']);
  assert.deepEqual([at('marine', 'pull').entry, at('marine', 'pull').gap, at('marine', 'pull').next], [5, 2, 4]);
  assert.equal(at('marine', 'plank').state, 'entry');
  assert.deepEqual([at('marine', 'run').entry, at('marine', 'run').top], [1680, 1080]);
  assert.ok(at('marine', 'run').value > 1680 && at('marine', 'run').value < 1900);
  // Dominadas o flexiones cuentan como una sola prueba: 3 grupos en marine.
  assert.equal(standing('marine', me, data, '2027-01-02').total, 3);
  // Navy SEAL no depende de sexo ni edad; sin marcas de nado no se inventa nada.
  const seal = standing('seal', {}, data, '2027-01-02');
  assert.deepEqual([seal.items.find((i) => i.id === 'push').entry, seal.items.find((i) => i.id === 'swim').value, seal.met], [50, null, 0]);
  assert.equal(standing('marine', {}, data).items.length, 0);
  // SWAT 20-29: banca según el peso y salto en centímetros.
  const strong = { marks: [mark('Press banca', 'weight', { weight_kg: 80, reps: 1 }), mark('Salto vertical', 'distance', { meters: 0.6 })], body: [{ date: day, weight_kg: 80 }] };
  const swat = standing('swat', me, strong, '2027-01-02').items;
  assert.deepEqual([swat.find((i) => i.id === 'bench').value, swat.find((i) => i.id === 'bench').state, swat.find((i) => i.id === 'jump').value, swat.find((i) => i.id === 'jump').state], [1, 'below', 60, 'top']);
  // Lo reciente manda; si no hay nada en 4 meses, vale lo último.
  assert.equal(current([{ date: '2026-01-01', value: 40 }, { date: '2026-12-01', value: 30 }], false, '2027-01-02').value, 30);
  assert.equal(current([{ date: '2025-01-01', value: 40 }], false, '2027-01-02').value, 40);
});

test('fichas: todos los ejercicios de la app tienen explicación, pasos, errores y figura válida', () => {
  const names = new Set(EXERCISES.map((e) => e.name));
  for (const p of PROGRAMS) for (const d of p.days) for (const [e] of d.items) names.add(e);
  for (const c of CIRCUITS) for (const m of c.moves) names.add(m);
  for (const s of SPORTS) names.add(s);
  const legs = [{ area: 'rodilla_d', status: 'dolor' }];
  for (const s of [{ type: 'series', kind: 'run', steps: [{ label: 'Serie 1 fuerte' }] }, { sport: 'walk' }, { type: 'sim' }, { type: 'casa', moves: ['Plancha', 'Salto lateral'] }]) {
    for (const limits of [[], legs]) for (const equipment of ['', 'peso,banda']) for (const x of warmupFor(s, { limits, equipment }).steps) names.add(x.label);
  }
  for (const n of [...names, 'SkiErg 1000 m', 'Farmers Carry 200 m', 'Carrera 1 km', 'Remo 1000 m', 'Sentadilla 3×8']) {
    const info = howto(n);
    assert.ok(info, `sin ficha: ${n}`);
    assert.ok(info.what && info.steps.length >= 3 && info.errors.length >= 2, `ficha incompleta: ${n}`);
    assert.ok(info.figure === null || FIGURES[info.figure], `figura rota: ${n}`);
  }
  assert.equal(howto('Peso muerto rumano mancuernas 3×10').name, 'Peso muerto rumano mancuernas');
  assert.equal(findExercise('Remontada'), null);
  // Las figuras no giran por el camino largo: ningún ángulo salta más de media vuelta entre posturas.
  for (const [id, f] of Object.entries(FIGURES)) f.frames.slice(1).forEach((frame, i) => {
    for (const [k, v] of Object.entries(frame)) if (typeof v === 'number' && k !== 'curve') assert.ok(Math.abs(v - f.frames[i][k]) <= 200, `${id} ${k}`);
  });
});

test('plan completo: 5 semanas tras el test, 4 sin él y hasta la fecha en HYROX', () => {
  const today = '2027-01-02';
  const marks = [{ exercise: 'Flexiones', metric: 'reps', reps: 20, date: '2026-12-21', note: S.TEST_NOTE, role: '' }];
  const tested = sch.planBlock({ profile: { goal: 'atleta', days_week: 3, sex: 'h', birth_year: 1996 }, marks, today });
  assert.equal(tested.weeks.length, 5);
  assert.deepEqual(tested.weeks.map((w) => w.focus), S.WEEK_FOCUS);
  assert.equal(tested.weeks[tested.current].offset, 0);
  assert.equal(tested.weeks[tested.current].monday, '2026-12-28');
  const starter = sch.planBlock({ profile: { goal: 'atleta', days_week: 3 }, today });
  assert.deepEqual([starter.weeks.length, starter.current, starter.weeks[0].starter], [4, 0, true]);
  const hyrox = sch.planBlock({ profile: { hyrox_date: '2027-03-01', days_week: 3 }, today });
  assert.equal(hyrox.source, 'hyrox');
  assert.equal(hyrox.weeks.length, 10);
  assert.equal(hyrox.weeks.at(-1).focus, 'Descarga');
  assert.equal(sch.planBlock({ profile: {}, today }), null);
});

const at = (date, hour = 18) => new Date(`${date}T${hour}:00:00`).toISOString();
const run = (id, date, meters, extra = {}) => ({ id, type: 'run', title: 'Carrera', started_at_utc: at(date), duration_s: Math.round(meters / 2.8), distance_m: meters, ...extra });

test('pasos: la meta parte de 7.000, sube poco a poco y con dolor no hay', () => {
  const day = (date, steps, updated = '1') => ({ date, steps, updated_at_utc: updated });
  const today = '2027-01-02';
  assert.deepEqual(D.stepsGoal([], { today }), { goal: 7000, average: null });
  assert.equal(D.stepsGoal([day('2027-01-01', 3800)], { today }).goal, 5000);
  assert.equal(D.stepsGoal([day('2027-01-01', 300)], { today }).goal, 3000);
  assert.equal(D.stepsGoal([day('2027-01-01', 6500)], { today }).goal, 7000);
  assert.equal(D.stepsGoal([day('2027-01-01', 8200)], { today }).goal, 9000);
  assert.equal(D.stepsGoal([day('2027-01-01', 14000)], { today }).goal, 10000);
  assert.equal(D.stepsGoal([day('2027-01-01', 14000)], { today, careful: true }).goal, 7000);
  assert.equal(D.stepsGoal([day('2027-01-01', 9000)], { today, sore: true }).goal, null);
  // Lo de hoy no cuenta para la media y manda lo último que se escribió.
  const rows = [day('2027-01-02', 100), day('2027-01-01', 2000, '1'), day('2027-01-01', 9000, '2'), { date: '2027-01-01', pain: 3, area: 'rodilla' }];
  assert.equal(D.stepsGoal(rows, { today }).average, 9000);
  assert.equal(D.stepsByDay(rows).get('2027-01-01'), 9000);
  assert.deepEqual(D.lastSteps(rows, today).map((d) => d.steps), [null, null, null, null, null, 9000, 100]);
});

test('semana según la OMS: minutos de actividad y días de fuerza', () => {
  const today = '2027-01-02';
  const got = D.weekActivity({
    today,
    runs: [run('a', '2026-12-29', 5000, { duration_s: 1800 }), run('old', '2026-12-20', 5000, { duration_s: 1800 })],
    sessions: [{ kind: 'home', started_at_utc: at('2026-12-30'), duration_s: 900 }, { kind: 'gym', started_at_utc: at('2026-12-31'), duration_s: 3600 }],
    sets: [{ done_at_utc: at('2026-12-31'), reps: 8, weight_kg: 40 }, { done_at_utc: at('2026-12-31', 19), reps: 8, weight_kg: 40 }, { done_at_utc: at('2027-01-01'), warmup: 1 }],
  });
  assert.deepEqual(got, { minutes: 45, strength: 1 });
});

test('correr por libre: tope del 10 %, saltos de distancia y primera salida', () => {
  const runs = [run('a', '2026-12-20', 5000), run('b', '2026-12-28', 4000), run('old', '2026-11-01', 20000), run('w', '2026-12-30', 12000, { type: 'walk' })];
  assert.deepEqual(D.runCap(runs, at('2027-01-02')), { longest: 5000, cap: 5500 });
  assert.equal(D.runCap([], at('2027-01-02')), null);
  const ok = D.runImpact(run('n', '2027-01-02', 5500), runs);
  assert.deepEqual([ok.spike, ok.first, ok.next], [false, false, 6000]);
  const big = D.runImpact(run('n', '2027-01-02', 7000), [...runs, run('n', '2027-01-02', 7000)]);
  assert.deepEqual([big.spike, big.over, big.longest, big.next], [true, 40, 5000, 5000]);
  assert.deepEqual([D.runImpact(run('n', '2027-01-02', 3000), []).first, D.runImpact(run('n', '2027-01-02', 3000), []).next], [true, 3300]);
  assert.equal(D.runImpact(run('s', '2027-01-02', 1000, { type: 'swim' }), runs), null);
});

test('una salida por libre cubre el rodaje pendiente; si no hay, es extra y la fuerza no se toca', () => {
  const plan = { sessions: [{ type: 'fuerza', title: 'Fuerza A' }, { type: 'suave', title: 'Rodaje suave' }] };
  const today = '2027-01-02';
  const free = run('n', today, 5000);
  const got = D.coveredBy(free, { plan, sessions: [], runs: [free], sets: [], today });
  assert.equal(got.title, 'Rodaje suave');
  const before = run('p', '2026-12-29', 5000);
  assert.equal(D.coveredBy(free, { plan, sessions: [], runs: [before, free], sets: [], today }), null);
  assert.equal(D.coveredBy(run('x', '2026-12-01', 5000), { plan, sessions: [], runs: [], sets: [], today }), null);
  assert.equal(D.coveredBy(free, { plan: null, sessions: [], runs: [free], sets: [], today }), null);
});

test('movilidad de descanso: unos 10 minutos, con ficha cada paso y adaptada al dolor', () => {
  const steps = D.mobilitySteps();
  const minutes = steps.reduce((s, x) => s + x.seconds, 0) / 60;
  assert.ok(minutes >= 8 && minutes <= 12, String(minutes));
  const knee = D.mobilitySteps([{ area: 'rodilla', status: 'dolor' }]);
  assert.ok(!knee.some((s) => /Equilibrio|Sentadillas/.test(s.label)));
  assert.ok(D.mobilitySteps([{ area: 'rodilla', status: 'operada' }]).some((s) => /Equilibrio/.test(s.label)));
  assert.ok(D.mobilitySteps([{ area: 'tobillo', status: 'dolor' }]).every((s) => !/tobillo/.test(s.label)));
  for (const s of [...steps, ...knee]) assert.ok(findExercise(s.label), `sin ficha: ${s.label}`);
});

test('andar por tu cuenta no da por hecho un rodaje; sí una caminata del plan', () => {
  const dates = ['2027-01-04'];
  const walk = (via) => new Map([['2027-01-04', [{ kind: 'run', sport: 'walk', via, title: 'Caminata', seconds: 2400, meters: 3500 }]]]);
  const sessions = [{ type: 'suave', title: 'Rodaje suave' }, { type: 'suave', title: 'Caminata rápida', sport: 'walk' }];
  const left = (done) => sch.matchWeek(sessions, dates, done).pending.map((s) => s.title);
  assert.deepEqual(left(walk('gps')), ['Rodaje suave']);
  assert.deepEqual(left(walk('manual')), ['Rodaje suave']);
  assert.deepEqual(left(walk('guided')), ['Caminata rápida']);
  const day = sch.activityByDay([], [{ type: 'walk', via: 'manual', started_at_utc: at('2027-01-04'), duration_s: 2400, distance_m: 3500, title: 'Caminata' }], []);
  assert.equal(sch.matchWeek([sessions[0]], dates, day).pending.length, 1);
});

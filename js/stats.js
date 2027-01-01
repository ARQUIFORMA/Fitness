// Totales y constancia (lógica pura): lo hecho por semana, mes y año, racha, hitos y avisos.
import { localDate, weekDays, working, e1rm, fmtTime } from './logic.js';
import { MUSCLE_OF, TIMED } from './data.js';

export function addDays(iso, n) {
  const d = new Date(`${iso}T12:00`);
  d.setDate(d.getDate() + n);
  return localDate(d);
}

const decimal = (v) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
export const amount = (v, unit) => (unit === 'km' ? `${decimal(v)} km` : unit === 's' ? fmtTime(v * 1000) : `${decimal(v)} reps`);

const PERIODS = { week: 8, month: 12, year: 4 };
export const bucket = (date, period) => (period === 'week' ? weekDays(date)[0] : date.slice(0, period === 'month' ? 7 : 4));

/** Los últimos periodos, del más antiguo al actual. */
export function buckets(period, today = localDate()) {
  const n = PERIODS[period];
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const back = n - 1 - i;
    if (period === 'week') {
      const key = addDays(weekDays(today)[0], -7 * back);
      return { key, label: `${Number(key.slice(8))}/${Number(key.slice(5, 7))}` };
    }
    if (period === 'year') return { key: String(y - back), label: String(y - back) };
    const d = new Date(y, m - 1 - back, 1, 12);
    return { key: localDate(d).slice(0, 7), label: d.toLocaleDateString('es-ES', { month: 'short' }).slice(0, 3) };
  });
}

const CARDIO = { run: 'Correr', treadmill: 'Correr', walk: 'Caminar', bike: 'Bici', swim: 'Nadar' };

/** Lo hecho como apuntes sueltos: {name, unit: 'reps'|'s'|'km', date, value, kg}. */
export const doneList = (sets, runs) => [
  ...working(sets).map((s) => ({
    name: s.exercise, unit: TIMED.has(s.exercise) ? 's' : 'reps', date: localDate(s.done_at_utc), value: s.reps,
    kg: TIMED.has(s.exercise) ? 0 : (s.weight_kg || 0) * s.reps,
  })),
  ...runs.filter((r) => CARDIO[r.type] && r.distance_m > 0)
    .map((r) => ({ name: CARDIO[r.type], unit: 'km', date: localDate(r.started_at_utc), value: r.distance_m / 1000, kg: 0 })),
];

const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Por ejercicio, cuánto en cada periodo; primero lo más hecho en el actual. */
export function byExercise(done, period, today = localDate()) {
  const keys = buckets(period, today);
  const index = new Map(keys.map((b, i) => [b.key, i]));
  const out = new Map();
  for (const d of done) {
    const i = index.get(bucket(d.date, period));
    if (i === undefined) continue;
    let row = out.get(d.name);
    if (!row) out.set(d.name, row = { name: d.name, unit: d.unit, values: keys.map(() => 0), kg: keys.map(() => 0) });
    row.values[i] += d.value;
    row.kg[i] += d.kg;
  }
  return [...out.values()].sort((a, b) => b.values.at(-1) - a.values.at(-1) || sum(b.values) - sum(a.values));
}

export const daysPer = (days, period, today = localDate()) =>
  buckets(period, today).map((b) => ({ label: b.label, value: [...days].filter((d) => d <= today && bucket(d, period) === b.key).length }));

/** Semanas seguidas cumpliendo los entrenos previstos. Las protegidas (con dolor) no la rompen. */
export function weekStreak(days, target, today = localDate(), frozen = new Set(), targets = {}) {
  const now = weekDays(today)[0];
  const count = (monday) => weekDays(monday).filter((d) => days.has(d)).length;
  // Cada semana se mide con los días que se dijo que se podía.
  const goal = (monday) => targets[monday] ?? target;
  const done = count(now);
  let weeks = done >= goal(now) ? 1 : 0;
  const first = [...days].sort()[0] ?? today;
  for (let monday = addDays(now, -7); monday >= weekDays(first)[0]; monday = addDays(monday, -7)) {
    if (count(monday) >= goal(monday)) weeks++;
    else if (!frozen.has(monday)) break;
  }
  return { weeks, done, target: goal(now), frozen: frozen.has(now) };
}

/** Lo que conviene batir esta semana: primero lo que está más cerca. */
export function weekChallenge(done, today = localDate(), max = 3) {
  const rows = byExercise(done, 'week', today)
    .map((r) => ({ name: r.name, unit: r.unit, now: r.values.at(-1), last: r.values.at(-2) }))
    .filter((r) => r.last > 0);
  const close = (r) => (r.now > r.last ? -1 : r.now / r.last);
  return rows.sort((a, b) => close(b) - close(a)).slice(0, max);
}

const STEPS = { reps: [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000], s: [600, 1800, 3600, 7200, 18000, 36000], km: [10, 25, 50, 100, 250, 500, 1000, 2500] };
export const nextMilestone = (total, unit) => STEPS[unit].find((s) => s > total) ?? null;

const ZONES = {
  Empuje: ['pecho', 'hombro', 'triceps'], Tirón: ['espalda', 'biceps'],
  Piernas: ['cuadriceps', 'femoral', 'gluteo', 'gemelo', 'total', 'salto'], Tronco: ['core'],
};

/** Las últimas 4 semanas frente a las 4 anteriores: series por zona, kilómetros, días y mayor subida de máximo. */
export function analysis({ sets, runs, days, today = localDate() }) {
  const from = addDays(today, -27), before = addDays(today, -55);
  const recent = (d) => d >= from && d <= today;
  const earlier = (d) => d >= before && d < from;
  const done = doneList(sets, runs);
  const zones = Object.entries(ZONES).map(([label, muscles]) => ({
    label, sets: working(sets).filter((s) => recent(localDate(s.done_at_utc)) && muscles.includes(MUSCLE_OF[s.exercise])).length,
  }));
  const km = (when) => sum(done.filter((d) => d.name === 'Correr' && when(d.date)).map((d) => d.value));
  const best = (when) => {
    const out = {};
    for (const s of working(sets)) {
      if (!(s.weight_kg > 0) || TIMED.has(s.exercise) || !when(localDate(s.done_at_utc))) continue;
      out[s.exercise] = Math.max(out[s.exercise] ?? 0, e1rm(s.weight_kg, s.reps, s.rir) ?? s.weight_kg);
    }
    return out;
  };
  const old = best(earlier);
  const lift = Object.entries(best(recent)).filter(([name, v]) => v > old[name])
    .map(([exercise, to]) => ({ exercise, from: old[exercise], to })).sort((a, b) => b.to / b.from - a.to / a.from)[0] ?? null;
  return { zones, km: km(recent), kmBefore: km(earlier), perWeek: [...days].filter(recent).length / 4, lift };
}

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Fichero de calendario con un aviso semanal los días de entreno (0 = lunes), en la hora del móvil. */
export function reminderIcs(days, time, today = localDate()) {
  const week = weekDays(today);
  const first = [...week, ...week.map((d) => addDays(d, 7))].find((d, i) => d >= today && days.includes(i % 7));
  const stamp = `${today.replaceAll('-', '')}T000000Z`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fitness//ES', 'BEGIN:VEVENT', 'UID:entreno@fitness', `DTSTAMP:${stamp}`,
    `DTSTART:${first.replaceAll('-', '')}T${time.replace(':', '')}00`, 'DURATION:PT1H', `RRULE:FREQ=WEEKLY;BYDAY=${days.map((d) => BYDAY[d]).join(',')}`,
    'SUMMARY:Toca entrenar', 'DESCRIPTION:Abre Fitness y no rompas la racha.',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Toca entrenar', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

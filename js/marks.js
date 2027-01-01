// Marcas personales (lógica pura): junta lo apuntado a mano con las series hechas y calcula cargas.
import { e1rm, localDate, working } from './logic.js';
import { EXERCISES, MUSCLE_OF, TIMED } from './data.js';

export const SPORTS = ['Correr', 'Nadar crol', 'Nadar espalda', 'Nadar braza', 'Nadar mariposa', 'Bici', 'Remo en ergómetro', 'SkiErg'];
export const METRICS = { weight: 'Peso y repeticiones', reps: 'Repeticiones máximas', time: 'Tiempo en una distancia', hold: 'Aguantar el máximo', distance: 'Distancia máxima' };
const BODYWEIGHT = new Set(EXERCISES.filter((e) => e.equipment === 'peso').map((e) => e.name));
const LOWER = new Set(['cuadriceps', 'femoral', 'gluteo', 'gemelo', 'total']);

export const isSwim = (name) => name.startsWith('Nadar');
export const isRun = (name) => name === 'Correr';
/** Descarta erratas como "3.06" (3 segundos) al querer decir 3:06. Segundos por metro mínimos creíbles. */
export const plausibleTime = (name, meters, seconds) => seconds / meters >= (isSwim(name) ? 0.4 : isRun(name) ? 0.09 : 0.02);
export const isLower = (name) => LOWER.has(MUSCLE_OF[name]);

export function metricFor(name) {
  if (SPORTS.includes(name)) return 'time';
  if (TIMED.has(name)) return 'hold';
  return BODYWEIGHT.has(name) || name === 'Wall balls' ? 'reps' : 'weight';
}

const valid = (e) => ({ weight: e.weight_kg > 0 && e.reps >= 1, reps: e.reps >= 1, time: e.seconds > 0 && e.meters > 0, hold: e.seconds > 0, distance: e.meters > 0 })[e.metric];

/** Valor que se enseña y se compara: kg de 1RM estimado, repeticiones, segundos o metros. */
export function value(e) {
  if (e.metric === 'weight') return e1rm(e.weight_kg, e.reps, e.rir) ?? e.weight_kg;
  if (e.metric === 'reps') return e.reps;
  return e.metric === 'distance' ? e.meters : e.seconds;
}
/** Cuanto más alto, mejor (en tiempos, menos segundos). */
export function score(e) {
  if (e.metric === 'time') return -e.seconds;
  if (e.metric === 'reps' && e.weight_kg) return e.weight_kg * 1000 + e.reps;
  return value(e);
}
export const keyOf = (e) => `${e.exercise}|${e.metric}|${e.metric === 'time' ? e.meters : e.metric === 'reps' && e.weight_kg ? 'lastre' : ''}`;

export function allEntries(marks, sets) {
  const done = working(sets).map((s) => {
    const base = { exercise: s.exercise, date: localDate(s.done_at_utc), workout: true, set_id: s.id };
    if (TIMED.has(s.exercise)) return { ...base, metric: 'hold', seconds: s.reps, weight_kg: s.weight_kg };
    if (BODYWEIGHT.has(s.exercise) || !s.weight_kg) return { ...base, metric: 'reps', reps: s.reps, weight_kg: s.weight_kg };
    return { ...base, metric: 'weight', weight_kg: s.weight_kg, reps: s.reps, rir: s.rir };
  });
  return [...marks.filter((m) => m.role !== 'goal'), ...done].filter(valid);
}

/** Una marca por ejercicio y tipo (y distancia): historial, mejor y primera. Las recientes primero. */
export function groups(entries) {
  const out = new Map();
  for (const e of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    const key = keyOf(e);
    let g = out.get(key);
    if (!g) out.set(key, g = { key, exercise: e.exercise, metric: e.metric, meters: e.metric === 'time' ? e.meters : 0, list: [], best: e, first: e });
    g.list.push(e);
    if (score(e) > score(g.best)) g.best = e;
    if (e.date === g.first.date && score(e) > score(g.first)) g.first = e;
  }
  return [...out.values()].sort((a, b) => b.list.at(-1).date.localeCompare(a.list.at(-1).date));
}

// ---------- Cargas ----------
export const roundTo = (v, step) => Math.round(v / step) * step;
export const percent = (reps) => (reps <= 1 ? 1 : 1 / (1 + reps / 30));
export const loadFor = (orm, reps, rir = 0, step = 2.5) => roundTo(orm * percent(reps + rir), step);
export const reliability = (reps) => (reps <= 1 ? 'medido' : reps < 10 ? 'estimación fiable' : 'estimación aproximada');

/** Series de aproximación hasta el peso de trabajo. */
export function warmupSets(weight, bar = 20, step = 2.5) {
  const out = [[bar, 10], [weight * 0.4, 8], [weight * 0.6, 5], [weight * 0.8, 3]]
    .map(([kg, reps]) => ({ kg: Math.max(bar, roundTo(kg, step)), reps }));
  return out.filter((s, i) => s.kg > 0 && s.kg < weight && out.findIndex((x) => x.kg === s.kg) === i);
}

export const FOCUS = {
  fuerza: { label: 'Fuerza', sets: 3, reps: 5, pct: 0.8, rest: 180, text: 'Carga alta y descanso largo.', ids: ['acsm2026', 'cargas', 'descanso'] },
  musculo: { label: 'Músculo', sets: 4, reps: 10, pct: 0.7, rest: 120, text: 'Suma series cada semana y quédate cerca del fallo, sin obligarte a llegar.', ids: ['acsm2026', 'volumen', 'fallo'] },
  potencia: { label: 'Potencia', sets: 5, reps: 3, pct: 0.6, rest: 150, text: 'Mueve el peso lo más rápido que puedas sin perder la técnica.', ids: ['acsm2026'] },
  resistencia: { label: 'Resistencia', sets: 3, reps: 15, pct: 0.55, rest: 60, text: 'Muchas repeticiones con poco descanso.', ids: ['nsca'] },
};

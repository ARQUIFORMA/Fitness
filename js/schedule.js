// Qué toca cada día (lógica pura): reparte el plan activo en los días de entreno elegidos.
import { localDate, weekDays, working } from './logic.js';
import { hyroxTraining, runPlan } from './plans.js';
import { goalPlan } from './goals.js';
import { allEntries } from './marks.js';
import { testPlan, TEST_NOTE } from './assess.js';
import { addDays } from './stats.js';

export const DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DEFAULT_DAYS = [[], [2], [1, 4], [0, 2, 4], [0, 1, 3, 5], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]];

/** Días elegidos a mano (0 = lunes); vacío si no ha elegido ninguno. */
export const chosenDays = (profile) => [...new Set(String(profile.weekdays ?? '').split(',').filter((v) => /^[0-6]$/.test(v)).map(Number))].sort((a, b) => a - b);

export function trainingDays(profile, count) {
  const own = chosenDays(profile);
  return own.length ? own : DEFAULT_DAYS[Math.min(7, Math.max(1, Number(count) || Number(profile.days_week) || 3))];
}

/** Sesiones del plan activo para la semana `offset` (0 = la actual), o null si no hay plan. */
export function activePlan({ profile, marks = [], sets = [], checks = [], today = localDate(), offset = 0 }) {
  const plan = pickPlan({ profile, marks, sets, checks, today, offset });
  // Cada sesión lleva en qué se basa; las del test traen la suya.
  return plan && { ...plan, sessions: plan.sessions.map((s) => ({ ...s, basis: s.basis ?? BASIS[plan.source] })) };
}

const BASIS = {
  hyrox: { ids: ['hyrox', 'intensidad', 'fuerzaCorrer'], note: 'El reparto de sesiones y el volumen de cada semana son criterio de entrenador.' },
  run: { ids: ['intensidad', 'intervalos', 'fuerzaCorrer'], note: 'Tus ritmos salen de tu marca con la fórmula de Riegel; el reparto es criterio de entrenador.' },
  goal: { ids: ['acsm2026', 'maximo', 'volumen'], note: 'Las cargas salen de tu máximo estimado; la progresión semanal es criterio de entrenador.' },
};

function pickPlan({ profile, marks, sets, checks, today, offset }) {
  const count = trainingDays(profile).length;
  if (profile.hyrox_date >= today) {
    const week = hyroxTraining({ date: profile.hyrox_date, days: count, today }).weeks[offset];
    if (week) return { source: 'hyrox', label: 'De tu plan HYROX', days: trainingDays(profile), sessions: week.sessions };
  }
  if (profile.run_date >= today && profile.run_ref_s) {
    const plan = runPlan({ distance: profile.run_distance, date: profile.run_date, days: count, today, refM: Number(profile.run_ref_m), refS: Number(profile.run_ref_s) });
    const week = plan.weeks[offset];
    if (week) return { source: 'run', label: 'De tu plan de carrera', days: trainingDays(profile), sessions: week.sessions };
  }
  const goal = marks.find((m) => m.role === 'goal');
  if (goal) {
    const days = trainingDays(profile, goal.days);
    const { sessions } = goalPlan(goal, allEntries(marks, sets), { days: days.length, today, offset });
    if (sessions.length) return { source: 'goal', label: `Para tu objetivo de ${goal.exercise}`, days, sessions };
  }
  const tested = testPlan({ profile, marks, sets, checks, today, offset, count });
  if (tested) {
    const from = tested.starter ? 'Rutina de arranque para tu objetivo (haz el test para afinarla)' : profile.goal ? 'Según tu objetivo y tu test' : 'Según tu test';
    // La rutina de arranque va con pocas series: no se anuncia como semana exigente.
    const label = tested.focus && !tested.starter ? `${from}. Semana ${tested.cycle + 1} de 5: ${tested.focus}` : from;
    return { source: 'test', label, days: trainingDays(profile), sessions: tested.sessions };
  }
  return null;
}

/** Color de cada sesión según lo que se hace en ella. */
export function sessionKind(source, s) {
  if (s.type === 'fuerza') return 'gym';
  if (s.type === 'circuito') return 'home';
  if (['series', 'suave', 'umbral', 'larga'].includes(s.type)) return 'run';
  return source === 'hyrox' ? 'hyrox' : 'run';
}

/**
 * Fechas de la semana que empieza en `start` → sesión prevista. En la semana actual
 * solo se reparte lo que queda, desde hoy, saltando los días en que ya se ha entrenado.
 * Con `since`, lo previsto que se ha saltado desde entonces se recupera en días libres (`extra`).
 * Los días de `skip` (enfermo) no cuentan: ni se entrena ni se recuperan.
 */
export function weekSchedule({ sessions, days, start, today, done, since = null, skip = new Set() }) {
  const dates = weekDays(start);
  if (dates[6] < today) return { map: new Map(), queue: [], missed: [], extra: [] };
  const current = dates.includes(today);
  const queue = sessions.slice(current ? dates.filter((d) => done.has(d)).length : 0);
  const planned = days.map((i) => dates[i]).filter((d) => !skip.has(d));
  const slots = planned.filter((d) => d >= today && !done.has(d));
  const missed = current && since ? planned.filter((d) => d < today && d >= since && !done.has(d)) : [];
  const spare = dates.filter((d) => d >= today && !done.has(d) && !slots.includes(d) && !skip.has(d));
  const extra = spare.slice(0, Math.max(0, Math.min(missed.length, queue.length - slots.length)));
  const all = [...slots, ...extra].sort();
  return { map: new Map(all.slice(0, queue.length).map((d, i) => [d, queue[i]])), queue, missed, extra };
}

/** Días marcados como enfermo. */
export const sickDays = (checks) => new Set(checks.filter((c) => c.note === 'enfermo').map((c) => c.date));

/** Desde cuándo cuentan los días saltados: la primera actividad o el día siguiente al primer test. */
export function planStart(done, marks) {
  const test = marks.filter((m) => m.note === TEST_NOTE).map((m) => m.date).sort()[0];
  return [[...done.keys()].sort()[0], test && addDays(test, 1)].filter(Boolean).sort()[0] ?? null;
}

/** Lo hecho cada día: entrenos y actividades. */
export function activityByDay(sessions, runs, sets) {
  const out = new Map();
  const push = (at, item) => {
    const date = localDate(at);
    if (!out.has(date)) out.set(date, []);
    out.get(date).push({ at, ...item });
  };
  for (const s of sessions) push(s.started_at_utc, { kind: s.kind, title: s.title, seconds: s.duration_s, series: working(sets.filter((x) => x.session_id === s.id)).length });
  for (const r of runs) push(r.started_at_utc, { kind: 'run', title: r.title, seconds: r.duration_s, meters: r.distance_m });
  for (const list of out.values()) list.sort((a, b) => a.at.localeCompare(b.at));
  return out;
}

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

/** Semanas en las que ha dicho que puede entrenar más o menos días: {lunes: n}. */
export function weekTargets(profile) {
  try {
    return Object.fromEntries(Object.entries(JSON.parse(profile.week_days || '{}'))
      .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isInteger(v) && v >= 1 && v <= 7));
  } catch { return {}; }
}
/** El texto que se guarda en el perfil al cambiar una semana (sin `count`, se quita). */
export function setWeekTarget(profile, monday, count) {
  const all = weekTargets(profile);
  if (count) all[monday] = count;
  else delete all[monday];
  return JSON.stringify(Object.fromEntries(Object.entries(all).sort().slice(-26)));
}

// Qué días se añaden primero cuando una semana se puede más.
const SPARE = [5, 1, 3, 6, 0, 2, 4];
/** Los días de una semana concreta: los de siempre, menos los que sobran o más los que faltan. */
export function daysFor(profile, monday, base = trainingDays(profile)) {
  const n = weekTargets(profile)[monday];
  if (!n || n === base.length) return base;
  // Con menos, se quedan los más separados entre sí.
  if (n < base.length) return Array.from({ length: n }, (_, i) => base[Math.round((i * (base.length - 1)) / Math.max(1, n - 1))]);
  return [...base, ...SPARE.filter((d) => !base.includes(d)).slice(0, n - base.length)].sort((a, b) => a - b);
}

/** Sesiones del plan activo para la semana `offset` (0 = la actual), o null si no hay plan. */
export function activePlan({ profile, marks = [], sets = [], checks = [], today = localDate(), offset = 0 }) {
  const monday = addDays(weekDays(today)[0], 7 * offset);
  const override = weekTargets(profile)[monday];
  const plan = pickPlan({ profile, marks, sets, checks, today, offset, monday, override });
  // Cada sesión lleva en qué se basa; las del test traen la suya.
  return plan && { ...plan, override, sessions: plan.sessions.map((s) => ({ ...s, basis: s.basis ?? BASIS[plan.source] })) };
}

const BASIS = {
  hyrox: { ids: ['hyrox', 'intensidad', 'fuerzaCorrer'], note: 'El reparto de sesiones y el volumen de cada semana son criterio de entrenador.' },
  run: { ids: ['intensidad', 'intervalos', 'fuerzaCorrer'], note: 'Tus ritmos salen de tu marca con la fórmula de Riegel; el reparto es criterio de entrenador.' },
  goal: { ids: ['acsm2026', 'maximo', 'volumen'], note: 'Las cargas salen de tu máximo estimado; la progresión semanal es criterio de entrenador.' },
};

function pickPlan({ profile, marks, sets, checks, today, offset, monday, override }) {
  const own = daysFor(profile, monday);
  const count = own.length;
  if (profile.hyrox_date >= today) {
    const { weeks } = hyroxTraining({ date: profile.hyrox_date, days: count, today });
    const week = weeks[offset];
    if (week) return { source: 'hyrox', label: 'De tu plan HYROX', days: own, sessions: week.sessions, number: week.n, total: weeks.length, focus: week.phase };
  }
  if (profile.run_date >= today && profile.run_ref_s) {
    const plan = runPlan({ distance: profile.run_distance, date: profile.run_date, days: count, today, refM: Number(profile.run_ref_m), refS: Number(profile.run_ref_s) });
    const week = plan.weeks[offset];
    if (week) return { source: 'run', label: 'De tu plan de carrera', days: own, sessions: week.sessions, number: week.n, total: plan.weeks.length, focus: week.phase };
  }
  const goal = marks.find((m) => m.role === 'goal');
  if (goal) {
    const days = override ? own : trainingDays(profile, goal.days);
    const { sessions, week, total, phase } = goalPlan(goal, allEntries(marks, sets), { days: days.length, today, offset });
    if (sessions.length) return { source: 'goal', label: `Para tu objetivo de ${goal.exercise}`, days, sessions, number: week, total, focus: phase };
  }
  const tested = testPlan({ profile, marks, sets, checks, today, offset, count });
  if (tested) {
    const from = tested.starter ? 'Rutina de arranque para tu objetivo (haz el test para afinarla)' : profile.goal ? 'Según tu objetivo y tu test' : 'Según tu test';
    // La rutina de arranque va con pocas series: no se anuncia como semana exigente.
    const label = tested.focus && !tested.starter ? `${from}. Semana ${tested.cycle + 1} de 5: ${tested.focus}` : from;
    return { source: 'test', label, days: own, sessions: tested.sessions, cycle: tested.cycle ?? 0, focus: tested.focus, starter: tested.starter, number: (tested.cycle ?? 0) + 1, total: tested.cycle === undefined ? 1 : 5 };
  }
  return null;
}

/** El plan activo semana a semana: tras el test, las 5 del ciclo; sin test, las 4 que vienen; con fecha, lo que queda (hasta 12). */
export function planBlock({ profile, marks = [], sets = [], checks = [], today = localDate() }) {
  const first = activePlan({ profile, marks, sets, checks, today });
  if (!first) return null;
  const cycled = first.source === 'test' && !first.starter && first.total > 1;
  const past = cycled ? first.cycle : 0;
  const count = cycled ? 5 : first.starter ? 4 : Math.min(12, Math.max(1, first.total - first.number + 1));
  const monday = weekDays(today)[0];
  const weeks = [];
  for (let offset = -past; offset < count - past; offset++) {
    const plan = offset ? activePlan({ profile, marks, sets, checks, today, offset }) : first;
    if (plan?.source !== first.source) break;
    weeks.push({ ...plan, offset, monday: addDays(monday, 7 * offset) });
  }
  return { source: first.source, current: past, weeks };
}

/** Color de cada sesión según lo que se hace en ella. */
export function sessionKind(source, s) {
  if (s.type === 'fuerza') return 'gym';
  if (s.type === 'circuito') return 'home';
  if (['series', 'suave', 'umbral', 'larga'].includes(s.type)) return 'run';
  return source === 'hyrox' ? 'hyrox' : 'run';
}

// Qué pide cada tipo de sesión y para cuál vale cada cosa hecha.
const NEEDS = { fuerza: 'strength', circuito: 'circuit', estaciones: 'circuit', sim: 'circuit', suave: 'cardio', series: 'cardio', umbral: 'cardio', larga: 'cardio', compromised: 'cardio', lista: 'cardio' };
const FITS = { gym: ['strength', 'circuit'], home: ['circuit', 'strength'], hyrox: ['circuit', 'cardio', 'strength'], run: ['cardio'] };
/** Una salida muy corta (menos de 15 min y de 2 km) no da por hecha una sesión. */
const counts = (a) => a.kind !== 'run' || a.seconds === undefined || a.seconds >= 900 || a.meters >= 2000;
/** Andar por tu cuenta no da por hecho un rodaje: solo una caminata del plan (o la guiada desde él). */
const fits = (a, s) => a.sport !== 'walk' || a.via === 'guided' || s.sport === 'walk';

/**
 * Qué sesiones de la semana ya están hechas. Cada actividad cuenta solo para una sesión de su tipo:
 * salir a correr no da por hecha la fuerza. `used`: días en que se hizo algo del plan.
 */
export function matchWeek(sessions, dates, done) {
  const pending = [...sessions];
  const used = new Set();
  for (const d of dates) {
    if (!done.has(d)) continue;
    const list = done.get?.(d) ?? [];
    for (const a of list.length ? list : [{}]) { // sin detalle, vale para lo que toque
      if (!counts(a)) continue;
      let i = pending.findIndex((s) => s.title && s.title === a.title);
      for (const kind of i < 0 ? (a.kind ? FITS[a.kind] ?? [] : [null]) : []) {
        i = pending.findIndex((s) => (!kind || !NEEDS[s.type] || NEEDS[s.type] === kind) && fits(a, s));
        if (i >= 0) break;
      }
      if (i < 0) continue;
      pending.splice(i, 1);
      used.add(d);
    }
  }
  return { pending, used };
}

/**
 * Fechas de la semana que empieza en `start` → sesión prevista. En la semana actual
 * solo se reparte lo que queda, desde hoy, saltando los días en que ya se ha hecho algo del plan.
 * Con `since`, lo previsto que se ha saltado desde entonces se recupera en días libres (`extra`).
 * Los días de `skip` (enfermo) no cuentan: ni se entrena ni se recuperan.
 * Con `fill` (semana con días cambiados a mano) lo que queda se reparte en los días libres.
 */
export function weekSchedule({ sessions, days, start, today, done, since = null, skip = new Set(), fill = false }) {
  const dates = weekDays(start);
  if (dates[6] < today) return { map: new Map(), queue: [], missed: [], extra: [] };
  const current = dates.includes(today);
  const { pending: queue, used } = current ? matchWeek(sessions, dates, done) : { pending: [...sessions], used: new Set() };
  const planned = days.map((i) => dates[i]).filter((d) => !skip.has(d));
  const free = (d) => d >= today && !used.has(d) && !skip.has(d);
  const slots = planned.filter(free);
  const missed = current && since && !fill ? planned.filter((d) => d < today && d >= since && !done.has(d)) : [];
  const spare = dates.filter((d) => free(d) && !slots.includes(d));
  const extra = spare.slice(0, Math.max(0, Math.min(missed.length, queue.length - slots.length)));
  const filled = fill && current ? spare.slice(0, Math.max(0, queue.length - slots.length)) : [];
  const all = [...slots, ...extra, ...filled].sort();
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
  for (const r of runs) push(r.started_at_utc, { kind: 'run', sport: r.type, via: r.via, title: r.title, seconds: r.duration_s, meters: r.distance_m });
  for (const list of out.values()) list.sort((a, b) => a.at.localeCompare(b.at));
  return out;
}

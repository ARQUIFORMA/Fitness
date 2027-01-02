// Días de descanso y salidas por libre (lógica pura): pasos, actividad de la semana, cuánto correr
// sin pasarse y cómo encaja una salida en el plan.
import { localDate, weekDays, working } from './logic.js';
import { addDays } from './stats.js';
import { matchWeek, activityByDay } from './schedule.js';

const half = (n) => Math.round(n / 500) * 500;

/** Pasos apuntados cada día (manda lo último que se escribió). */
export function stepsByDay(checks) {
  const rows = checks.filter((c) => Number.isFinite(c.steps)).sort((a, b) => String(a.updated_at_utc).localeCompare(String(b.updated_at_utc)));
  return new Map(rows.map((c) => [c.date, c.steps]));
}

/**
 * Meta de pasos de hoy. La referencia son 7.000 (Ding 2025); a quien ya los supera se le pide poco a poco
 * hasta 10.000. Subir de 1.000 en 1.000 cuando se parte de menos es criterio de entrenador.
 * Con dolor en una pierna no hay meta (`goal: null`).
 */
export function stepsGoal(checks, { today = localDate(), sore = false, careful = false } = {}) {
  const days = stepsByDay(checks);
  const recent = Array.from({ length: 14 }, (_, i) => days.get(addDays(today, -1 - i))).filter((v) => v !== undefined).slice(0, 7);
  const average = recent.length ? Math.round(recent.reduce((s, v) => s + v, 0) / recent.length) : null;
  if (sore) return { goal: null, average };
  let goal = 7000;
  if (average !== null && average < 6000) goal = Math.max(3000, half(average + 1000));
  else if (average >= 7000 && !careful) goal = Math.min(10000, Math.max(7000, half(average + 1000)));
  return { goal, average };
}

/** Los 7 días que acaban hoy: pasos de cada uno (o null). */
export function lastSteps(checks, today = localDate()) {
  const days = stepsByDay(checks);
  return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((date) => ({ date, steps: days.get(date) ?? null }));
}

/** Lo que va de semana frente a la OMS: minutos de actividad (carrera, caminata, bici, circuitos) y días de fuerza. */
export function weekActivity({ sessions, runs, sets, today = localDate() }) {
  const dates = new Set(weekDays(today));
  const inWeek = (at) => dates.has(localDate(at));
  const seconds = [...runs, ...sessions.filter((s) => s.kind !== 'gym')].filter((x) => inWeek(x.started_at_utc)).reduce((s, x) => s + (x.duration_s || 0), 0);
  const strength = new Set(working(sets).filter((s) => inWeek(s.done_at_utc)).map((s) => localDate(s.done_at_utc)));
  return { minutes: Math.round(seconds / 60), strength: strength.size };
}

// ---------- Salir a correr por libre ----------
const ON_FOOT = new Set(['run', 'treadmill']);

/** Carrera más larga de los 30 días anteriores a `at`, en metros (0 si no hay). */
export function longestRun(runs, at = new Date().toISOString(), skip = null) {
  const to = Date.parse(at), from = to - 30 * 864e5;
  return runs.filter((r) => ON_FOOT.has(r.type) && r.id !== skip && Date.parse(r.started_at_utc) >= from && Date.parse(r.started_at_utc) <= to)
    .reduce((max, r) => Math.max(max, r.distance_m), 0);
}

/** Un 10 % más, sin pasarse nunca, en centenas de metro. */
const plusTen = (meters) => Math.floor((meters * 11) / 1000) * 100;

/** Hasta dónde llegar hoy sin superar en más de un 10 % la salida más larga del mes (Frandsen 2025). */
export function runCap(runs, at = new Date().toISOString()) {
  const longest = longestRun(runs, at);
  return longest ? { longest, cap: plusTen(longest) } : null;
}

/**
 * Qué ha supuesto una carrera: `first` (no hay con qué comparar), `spike` (más de un 10 % sobre lo del mes)
 * o dentro de lo normal, y hasta dónde puede llegar la siguiente. Tras un salto no se sube el tope.
 */
export function runImpact(run, runs) {
  if (!ON_FOOT.has(run.type) || !(run.distance_m > 0)) return null;
  const longest = longestRun(runs, run.started_at_utc, run.id);
  const over = longest ? run.distance_m / longest - 1 : 0;
  const spike = over > 0.1005;
  return { longest, first: !longest, spike, over: Math.round(over * 100), next: spike ? longest : plusTen(Math.max(longest, run.distance_m)) };
}

/** La sesión del plan que da por hecha una actividad de esta semana, o null si va como extra. */
export function coveredBy(run, { plan, sessions, runs, sets, today = localDate() }) {
  const dates = weekDays(today);
  if (!plan || !dates.includes(localDate(run.started_at_utc))) return null;
  const pending = (list) => matchWeek(plan.sessions, dates, activityByDay(sessions, list, sets)).pending;
  const without = runs.filter((r) => r.id !== run.id);
  const before = pending(without), after = pending([...without, run]);
  return before.find((s) => !after.includes(s)) ?? null;
}

// ---------- Descanso activo ----------
const move = (label, seconds, note) => ({ label, seconds, ...(note && { note }) });

/** Movilidad suave de unos 10 minutos para un día sin entreno: dos vueltas, adaptada a las molestias. */
export function mobilitySteps(limits = []) {
  const joint = (name) => limits.some((l) => l.area.startsWith(name));
  const sore = (name) => limits.some((l) => l.area.startsWith(name) && l.status === 'dolor');
  const legSore = ['rodilla', 'cadera', 'tobillo'].some(sore);
  const legHistory = ['rodilla', 'cadera', 'tobillo'].some(joint);
  const round = [
    move('Gato y camello a cuatro patas', 45, 'Despacio, respirando.'),
    move(sore('hombro') ? 'Círculos de brazos pequeños, sin dolor' : 'Círculos de brazos, cada vez más grandes', 40),
    move('Abre y cruza los brazos', 30, 'Sin tirones.'),
    move('Dead bug', 40, 'La zona lumbar pegada al suelo.'),
    move('Puente de glúteo', 45, 'Aprieta arriba un segundo.'),
    move('Balanceos de pierna delante y detrás', 40, 'Agárrate a algo. Mitad con cada pierna.'),
    ...(sore('tobillo') ? [] : [move('Círculos de tobillo', 30, 'Mitad con cada pie.')]),
    ...(legHistory && !legSore ? [move('Equilibrio a una pierna', 60, '30 segundos con cada una, rodilla un poco doblada.')] : []),
  ];
  return [...round, ...round];
}

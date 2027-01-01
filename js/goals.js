// Planes hacia un objetivo (lógica pura). Cada semana se recalcula con tu mejor marca del momento.
import { weekDays, localDate, fmtTime } from './logic.js';
import { runPaces, predictTime } from './plans.js';
import { value, loadFor, roundTo, warmupSets, isLower, isRun, isSwim, keyOf } from './marks.js';

const DAY = 864e5;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function goalWeek(goal, today = localDate()) {
  const start = Date.parse(weekDays(goal.date)[0]);
  const index = Math.max(0, Math.round((Date.parse(weekDays(today)[0]) - start) / (7 * DAY)));
  const until = goal.due ? Math.ceil((Date.parse(goal.due) + DAY - start) / (7 * DAY)) : 12;
  return { index, total: clamp(Math.max(until, index + 1), 1, 104), left: Math.max(0, until - index) };
}
const phaseOf = (w, total, due) => (due && total > 2 && w === total - 1 ? 'Afinar' : (w + 1) % 4 === 0 ? 'Descarga' : 'Carga');

/** Dónde estás respecto a la meta: {current, target, progress 0..1}. */
export function progressTo(goal, entries) {
  const own = entries.filter((e) => keyOf(e) === keyOf(goal));
  const lower = goal.metric === 'time';
  let current = own.length ? (lower ? Math.min(...own.map(value)) : Math.max(...own.map(value))) : null;
  let estimated = false;
  if (current === null && lower && isRun(goal.exercise)) { // sin marca en esa distancia: se estima desde la más parecida
    const ref = closest(entries, goal);
    if (ref) { current = predictTime(ref.meters, ref.seconds, goal.meters); estimated = true; }
  }
  const target = value(goal);
  return { current, target, estimated, progress: current ? clamp(lower ? target / current : current / target, 0, 1) : 0 };
}

const closest = (entries, goal) => entries.filter((e) => e.exercise === goal.exercise && e.metric === 'time')
  .sort((a, b) => Math.abs(Math.log(a.meters / goal.meters)) - Math.abs(Math.log(b.meters / goal.meters)) || a.seconds / a.meters - b.seconds / b.meters)[0];

const fuerza = (title, detail, items) => ({ type: 'fuerza', title, detail, items });
const lista = (title, detail, blocks, sport) => ({ type: 'lista', title, detail, blocks, sport });
const step = (label, seconds, pace) => ({ label, seconds: Math.round(seconds), ...(pace && { pace: Math.round(pace) }) });
const pasos = (title, steps) => ({ type: 'pasos', title, detail: `${Math.round(steps.reduce((s, x) => s + x.seconds, 0) / 60)} minutos, con voz`, steps });
const sets = (n, reps, kg) => Array.from({ length: n }, () => ({ reps, ...(kg && { kg }) }));

// ---------- Fuerza ----------
// Programa de entrenadores (estilo 5/3/1): [porcentaje del 90 % de tu máximo, repeticiones].
const WAVE = [[[0.65, 5], [0.75, 5], [0.85, 5]], [[0.7, 3], [0.8, 3], [0.9, 3]], [[0.75, 5], [0.85, 3], [0.95, 1]], [[0.4, 5], [0.5, 5], [0.6, 5]]];

function lift(goal, current, w, { kgStep }) {
  const name = goal.exercise;
  if (!current) return [fuerza(`Buscar tu marca: ${name}`, 'Calienta y haz una serie dura de 3 a 5 repeticiones', [{ exercise: name, sets: 4, reps: 5, rest: 180 }])];
  const max = current * 0.9;
  const main = WAVE[w % 4].map(([p, reps]) => ({ kg: roundTo(max * p, kgStep), reps }));
  const warm = warmupSets(main.at(-1).kg, 20, kgStep).map((s) => ({ ...s, warmup: true }));
  const volume = sets(w % 4 === 3 ? 2 : 4, 8, loadFor(current, 8, 3, kgStep));
  return [
    fuerza(`Día fuerte: ${name}`, `${main.every((s) => s.reps === main[0].reps) ? `${main.length} series de ${main[0].reps}` : `${main.map((s) => s.reps).join(', ')} repeticiones`}, subiendo el peso`,
      [{ exercise: name, rest: 180, detail: [...warm, ...main] }]),
    fuerza(`Día de series: ${name}`, `${volume.length} series de 8`, [{ exercise: name, rest: 120, detail: volume }]),
  ];
}

// ---------- Repeticiones y aguante ----------
function repsPlan(goal, max, w, deload) {
  const name = goal.exercise;
  const item = (n, reps, rest) => (goal.weight_kg // con lastre: las series llevan el peso del objetivo
    ? { exercise: name, rest, detail: sets(n, reps, goal.weight_kg) } : { exercise: name, sets: n, reps, rest });
  if (!max) return [fuerza(`Test: ${name}`, 'Una serie con todas las repeticiones que puedas', [item(1, 0, 180)])];
  const volume = Math.max(1, Math.round(max * (deload ? 0.4 : 0.55)) + (deload ? 0 : w % 4));
  const heavy = Math.max(1, Math.round(max * 0.75) + (deload ? -1 : w % 4 === 2 ? 1 : 0));
  return [
    fuerza(`Volumen: ${name}`, `${deload ? 3 : 5} series de ${volume}`, [item(deload ? 3 : 5, volume, 90)]),
    fuerza(`Intensidad: ${name}`, `3 series de ${heavy}`, [item(3, heavy, 180)]),
  ];
}

function holdPlan(goal, max, w, deload) {
  const name = goal.exercise;
  if (!max) return [fuerza(`Test: ${name}`, 'Aguanta todo lo que puedas una vez', [{ exercise: name, sets: 1, reps: 0 }])];
  const long = Math.round(max * (deload ? 0.45 : 0.6 + 0.05 * (w % 4)));
  const short = Math.round(max * 0.4);
  return [
    fuerza(`Series largas: ${name}`, `3 series de ${long} s`, [{ exercise: name, sets: 3, reps: long, rest: 120 }]),
    fuerza(`Series cortas: ${name}`, `${deload ? 3 : 5} series de ${short} s`, [{ exercise: name, sets: deload ? 3 : 5, reps: short, rest: 45 }]),
  ];
}

// ---------- Correr ----------
const RUN_STRENGTH = fuerza('Fuerza para correr', 'Cargas altas y saltos', [
  { exercise: 'Sentadilla', sets: 4, reps: 5, rest: 180 }, { exercise: 'Peso muerto rumano', sets: 3, reps: 6, rest: 120 },
  { exercise: 'Elevación de talones', sets: 4, reps: 8, rest: 90 }, { exercise: 'Sentadilla con salto', sets: 3, reps: 6, rest: 90 }]);

function runPlanFor(goal, ref, w, { phase, total, days }) {
  const warm = step('Calentamiento suave', 600), cool = step('Vuelta a la calma', 300);
  if (!ref) {
    return [lista('Test de carrera: 3 km', 'Para calcular tus ritmos', [{ label: 'Calentamiento suave, 10 minutos' }, { label: '3 km lo más rápido que puedas', meters: 3000, test: 'Correr' }, { label: 'Suave, 5 minutos' }], 'run'),
      pasos('Rodaje suave', [step('Rodaje suave, que puedas hablar', 1800)])];
  }
  const p = runPaces(ref.meters, ref.seconds);
  const load = phase === 'Descarga' ? 0.7 : phase === 'Afinar' ? 0.6 : 1;
  const pace = goal.metric === 'time' ? goal.seconds / (goal.meters / 1000) : 0;
  const speed = pace > 0 && goal.meters <= 5000;
  const n = Math.max(3, Math.round((5 + (w % 3)) * load));
  const intervals = pasos(`Intervalos ${n} × 3 min`, [warm, ...Array.from({ length: n }, (_, i) => [step(`Intervalo ${i + 1} de ${n}, fuerte`, 180, p.series), step('Recupera trotando', 120)]).flat(), cool]);
  const meters = clamp(Math.round(goal.meters / 500) * 100, 200, 1000);
  const k = Math.max(3, Math.round((5 + (w % 3)) * load));
  const target = pace ? pasos(`${k} × ${meters} m a ritmo objetivo`, [warm, ...Array.from({ length: k }, (_, i) => [step(`Serie ${i + 1} de ${k}, ${meters} metros`, (meters / 1000) * pace, pace), step('Recupera trotando', 90)]).flat(), cool]) : null;
  const tempo = pasos('Ritmo umbral', [warm, step('Ritmo umbral', (900 + 180 * (w % 4)) * load, p.umbral), cool]);
  const easy = pasos('Rodaje suave', [step('Rodaje suave, que puedas hablar', (2100 + 120 * Math.min(w, 8)) * load, p.suave)]);
  const from = speed ? 40 : 45;
  const to = speed ? 60 : clamp((goal.meters / 1000) * (p.larga / 60), 60, 150);
  const minutes = Math.round((from + (to - from) * Math.min(1, w / Math.max(1, total - 2))) * load);
  const long = pasos('Tirada larga', [step(`Tirada larga cómoda, ${minutes} minutos`, minutes * 60, p.larga)]);
  const by = speed
    ? [[intervals, long], [intervals, long, RUN_STRENGTH], [intervals, target, long, RUN_STRENGTH], [intervals, target, easy, long, RUN_STRENGTH]]
    : [[tempo, long], [intervals, easy, long], [intervals, easy, long, RUN_STRENGTH], [intervals, easy, target ?? tempo, long, RUN_STRENGTH]];
  return by[clamp(days, 2, 5) - 2];
}

// ---------- Bici, remo, SkiErg y otros de resistencia ----------
function cardioPlan(goal, w, { phase, days }) {
  const load = phase === 'Descarga' ? 0.7 : phase === 'Afinar' ? 0.6 : 1;
  const warm = step('Calentamiento suave', 600), cool = step('Vuelta a la calma', 300);
  const repeat = (n, on, off) => [warm, ...Array.from({ length: n }, (_, i) => [step(`Intervalo ${i + 1} de ${n}, fuerte`, on), step('Recupera suave', off)]).flat(), cool];
  const n = Math.max(3, Math.round((5 + (w % 3)) * load));
  const sessions = [
    pasos(`${goal.exercise}: intervalos ${n} × 3 min`, repeat(n, 180, 120)),
    pasos(`${goal.exercise}: continuo suave`, [step('Suave, que puedas hablar', (2100 + 120 * Math.min(w, 8)) * load)]),
    pasos(`${goal.exercise}: series cortas`, repeat(Math.max(5, Math.round((8 + (w % 3)) * load)), 60, 60)),
  ];
  return sessions.slice(0, clamp(days, 2, 3));
}

// ---------- Natación ----------
/** Ritmo crítico en segundos por 100 m a partir del mejor 200 y 400. */
export function swimPace(entries, stroke) {
  const best = (m) => Math.min(...entries.filter((e) => e.exercise === stroke && e.metric === 'time' && e.meters === m).map((e) => e.seconds));
  const t200 = best(200), t400 = best(400);
  return Number.isFinite(t200) && Number.isFinite(t400) && t400 > t200 ? (t400 - t200) / 2 : null;
}

const clock = (s) => fmtTime(s * 1000);
const drills = { label: 'Técnica: 4 × 50 m', detail: 'Punto muerto, puño cerrado, respiración a los dos lados', meters: 200 };

function swimPlanFor(goal, css, w, { phase, total, days }) {
  const technique = lista('Técnica y suave', 'Sin mirar el reloj', [{ label: 'Calentamiento', meters: 200 }, drills, { label: '6 × 100 m suave, 20 s de descanso', meters: 600 }, { label: 'Suave', meters: 100 }], 'swim');
  if (!css) {
    return [lista('Test de nado: 400 y 200', 'Para calcular tus ritmos', [{ label: 'Calentamiento suave', meters: 300 }, { label: '400 m a tope', meters: 400, test: goal.exercise },
      { label: 'Suave hasta recuperarte', meters: 200 }, { label: '200 m a tope', meters: 200, test: goal.exercise }, { label: 'Suave', meters: 100 }], 'swim'), technique];
  }
  const load = phase === 'Descarga' ? 0.65 : phase === 'Afinar' ? 0.5 : 1;
  const name = goal.exercise.replace('Nadar ', '');
  const warm = { label: 'Calentamiento suave', meters: 300 }, cool = { label: 'Suave', meters: 100 };
  const n = Math.round((10 + 2 * (w % 3)) * load);
  const fast = goal.metric === 'time' ? (goal.seconds * 50) / goal.meters : (css / 2) * 0.95;
  const speed = lista(`Velocidad a ${name}`, `${n} × 50 m rápidos`, [warm, drills, { label: `${n} × 50 m en ${clock(fast)} cada uno`, detail: 'Descansa 30 s entre series', meters: n * 50 }, cool], 'swim');
  const k = Math.round((8 + (w % 3)) * load);
  const threshold = lista(`Ritmo crítico a ${name}`, `${k} × 100 m`, [warm, { label: `${k} × 100 m en ${clock(css)} cada uno`, detail: 'Descansa 15 s entre series', meters: k * 100 }, cool], 'swim');
  const m = Math.max(2, Math.round((3 + (w % 2)) * load));
  const endurance = lista(`Fondo a ${name}`, `${m} × 300 m`, [warm, { label: `${m} × 300 m a ${clock(css + 4)} cada 100 m`, detail: 'Descansa 30 s entre series', meters: m * 300 }, cool], 'swim');
  if (goal.metric === 'distance') {
    const d = Math.round((goal.meters * (0.5 + 0.5 * Math.min(1, w / Math.max(1, total - 2))) * load) / 50) * 50;
    const long = lista(`Nado continuo a ${name}`, `${d} m seguidos`, [warm, { label: `${d} m sin parar, suave`, meters: d }, cool], 'swim');
    return [long, threshold, technique].slice(0, clamp(days, 2, 3));
  }
  const order = goal.meters <= 200 ? [speed, threshold, endurance, technique] : [threshold, endurance, speed, technique];
  return order.slice(0, clamp(days, 2, 4));
}

const NOTES = {
  weight: [['Las semanas 1 a 3 suben la carga y la 4 descarga. Los porcentajes vienen de un programa de entrenadores.'], ['Para ganar fuerza mandan las cargas altas y el descanso largo.', ['acsm2026', 'cargas', 'descanso']]],
  reps: [['La progresión es la habitual entre entrenadores; ningún ensayo fija estos porcentajes.'], ['Trabaja cada músculo al menos 2 veces por semana.', ['acsm2026']]],
  hold: [['La progresión es la habitual entre entrenadores; ningún ensayo fija estos porcentajes.']],
  run: [['La mayor parte de los minutos deben ser suaves.', ['intensidad', 'polarizado']], ['Los intervalos de 2 minutos o más suben el VO2máx.', ['intervalos', 'hiit']],
    ['La fuerza pesada mejora las marcas corriendo.', ['fuerzaCorrer', 'economia']], ['Los ritmos se estiman con tu marca más parecida (fórmula de Riegel).']],
  swim: [['Los ritmos salen de tu ritmo crítico, calculado con un 200 y un 400.', ['nadar']], ['El reparto de las series es criterio de entrenador, no un estudio.']],
  cardio: [['Los intervalos de 2 minutos o más suben el VO2máx.', ['intervalos', 'hiit']], ['La mayor parte de los minutos deben ser suaves.', ['intensidad', 'polarizado']],
    ['Las duraciones son criterio de entrenador: ajústalas a tus sensaciones.']],
};

/** Semana `offset` semanas después de la actual. */
export function goalPlan(goal, entries, { days = 3, today = localDate(), offset = 0, kgStep = 2.5 } = {}) {
  const { index, total, left } = goalWeek(goal, today);
  const w = index + offset;
  const phase = phaseOf(w, Math.max(total, w + 1), goal.due);
  const deload = phase !== 'Carga';
  const { current, target, progress, estimated } = progressTo(goal, entries);
  const options = { phase, total, days, kgStep };
  let sessions = [], kind = goal.metric, warn = '';
  if (isRun(goal.exercise)) { kind = 'run'; sessions = runPlanFor(goal, closest(entries, goal), w, options); }
  else if (isSwim(goal.exercise)) { kind = 'swim'; sessions = swimPlanFor(goal, swimPace(entries, goal.exercise), w, options); }
  else if (goal.metric === 'weight') sessions = lift(goal, current, w, options);
  else if (goal.metric === 'reps') sessions = repsPlan(goal, current, w, deload);
  else if (goal.metric === 'hold') sessions = holdPlan(goal, current, w, deload);
  else { kind = 'cardio'; sessions = cardioPlan(goal, w, options); }
  if (goal.due && goal.due < today) warn = 'La fecha de este objetivo ya pasó: pon una nueva.';
  else if (kind === 'weight' && current && target > current) {
    const weeks = Math.ceil((target - current) / (isLower(goal.exercise) ? 5 : 2.5)) * 4;
    warn = goal.due && weeks > left ? `El plazo es corto: a un ritmo normal harían falta unas ${weeks} semanas (orientativo).` : `A un ritmo normal, unas ${weeks} semanas (orientativo).`;
  }
  return { week: w + 1, total: Math.max(total, w + 1), phase, sessions: sessions.filter(Boolean), notes: NOTES[kind] ?? [], warn, current, target, progress, estimated };
}

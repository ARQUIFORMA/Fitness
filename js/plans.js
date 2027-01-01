// Generadores de entrenos y planes (lógica pura, sin DOM).
import { EXERCISES, MUSCLE_OF, TIMED } from './data.js';
import { localDate, weekDays, working } from './logic.js';

const DAY = 864e5;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- Generador según material y recuperación ----------
const ALLOWED = { gimnasio: null, mancuernas: ['mancuernas', 'kettlebell', 'banda', 'peso'], nada: ['peso'] };
const FOCUS = {
  full: ['cuadriceps', 'pecho', 'espalda', 'femoral', 'hombro', 'core', 'biceps', 'triceps'],
  torso: ['pecho', 'espalda', 'hombro', 'espalda', 'pecho', 'biceps', 'triceps', 'hombro'],
  pierna: ['cuadriceps', 'femoral', 'gluteo', 'cuadriceps', 'gemelo', 'core', 'femoral', 'gluteo'],
  empuje: ['pecho', 'hombro', 'pecho', 'triceps', 'hombro', 'triceps', 'pecho', 'core'],
  tiron: ['espalda', 'espalda', 'biceps', 'hombro', 'espalda', 'biceps', 'core', 'femoral'],
};
const MAJOR = ['cuadriceps', 'pecho', 'espalda', 'femoral', 'hombro', 'gluteo', 'core', 'biceps', 'triceps'];

/** Músculos menos trabajados en 7 días, dejando descansar los de las últimas 48 h. */
export function freshMuscles(history, now = Date.now()) {
  const count = {};
  const tired = new Set();
  for (const s of working(history)) {
    const age = now - Date.parse(s.done_at_utc);
    const m = MUSCLE_OF[s.exercise];
    if (!m || age > 7 * DAY) continue;
    count[m] = (count[m] ?? 0) + 1;
    if (age < 2 * DAY) tired.add(m);
  }
  const sorted = [...MAJOR].sort((a, b) => (count[a] ?? 0) - (count[b] ?? 0));
  const rested = sorted.filter((m) => !tired.has(m));
  return rested.length >= 3 ? rested : sorted;
}

export function generateWorkout({ focus = 'auto', minutes = 45, material = 'gimnasio', goal = '', history = [], now = Date.now(), seed = 0 }) {
  const muscles = focus === 'auto' ? freshMuscles(history, now) : FOCUS[focus];
  const total = minutes <= 30 ? 4 : minutes <= 45 ? 5 : minutes <= 60 ? 7 : 8;
  const recent = new Set(history.filter((s) => now - Date.parse(s.done_at_utc) < 7 * DAY).map((s) => s.exercise));
  const [sets, reps, rest] = goal === 'fuerza' ? [4, 5, 150] : goal === 'hyrox' || goal === 'resistencia' ? [3, 15, 60] : [3, 10, 90];
  const picked = [];
  for (let i = 0; picked.length < total && i < total * 3; i++) {
    const muscle = muscles[i % muscles.length];
    const pool = EXERCISES.filter((e) => e.muscle === muscle && (!ALLOWED[material] || ALLOWED[material].includes(e.equipment))
      && !picked.some((p) => p.exercise === e.name));
    if (!pool.length) continue;
    const unused = pool.filter((e) => !recent.has(e.name));
    const options = (unused.length ? unused : pool).slice(0, 3);
    const { name } = options[seed % options.length];
    picked.push({ exercise: name, sets, reps: TIMED.has(name) ? 40 : reps, rest });
  }
  return picked;
}

// ---------- Plan de carrera ----------
export const RUN_GOALS = { '5k': 5000, '10k': 10000, '21k': 21097, '42k': 42195 };
/** Fórmula de Riegel: predice un tiempo a partir de otra marca. */
export const predictTime = (refM, refS, m) => refS * (m / refM) ** 1.06;

export function runPaces(refM, refS) {
  const pace = (m) => predictTime(refM, refS, m) / (m / 1000);
  return { suave: pace(5000) * 1.25, larga: pace(5000) * 1.3, umbral: pace(15000), series: pace(3000) };
}

function weeksUntil(date, today) {
  return clamp(Math.ceil((Date.parse(date) + DAY - Date.parse(weekDays(today)[0])) / (7 * DAY)), 1, 24);
}
const phaseOf = (w, build) => (w >= build ? 'Descarga' : w < build * 0.4 ? 'Base' : w < build * 0.75 ? 'Construcción' : 'Específica');
const step = (label, seconds, pace) => ({ label, seconds: Math.round(seconds), ...(pace && { pace: Math.round(pace) }) });
const session = (type, title, steps) => ({ type, title, steps, minutes: Math.round(steps.reduce((s, x) => s + x.seconds, 0) / 60) });
const warm = step('Calentamiento suave', 600);
const cool = step('Vuelta a la calma', 300);

export function runPlan({ distance, date, today = localDate(), days = 3, refM, refS }) {
  const total = weeksUntil(date, today);
  const taper = total >= 6 ? 2 : total >= 3 ? 1 : 0;
  const build = total - taper;
  const [from, to] = { '5k': [35, 55], '10k': [45, 75], '21k': [60, 110], '42k': [75, 160] }[distance];
  const p = runPaces(refM, refS);
  const start = Date.parse(weekDays(today)[0]);
  const weeks = Array.from({ length: total }, (_, w) => {
    const phase = phaseOf(w, build);
    let long = from + (to - from) * (build > 1 ? Math.min(w, build - 1) / (build - 1) : 1);
    if ((w + 1) % 4 === 0 && w < build) long *= 0.75;
    if (phase === 'Descarga') long = from * 0.8;
    const n = { Base: 5, Construcción: 6, Específica: 8, Descarga: 4 }[phase];
    const series = session('series', `Series ${n} × 2 min`, [warm,
      ...Array.from({ length: n }, (_, i) => [step(`Serie ${i + 1} de ${n}, fuerte`, 120, p.series), step('Recupera trotando', 90)]).flat(), cool]);
    const tempo = session('umbral', 'Ritmo umbral', [warm, step('Ritmo umbral', { Base: 900, Construcción: 1200, Específica: 1500, Descarga: 600 }[phase], p.umbral), cool]);
    const easy = session('suave', 'Rodaje suave', [step('Rodaje suave', phase === 'Descarga' ? 1500 : 2100, p.suave)]);
    const longRun = session('larga', 'Tirada larga', [step('Tirada larga, cómodo', long * 60, p.larga)]);
    const n2 = clamp(days, 2, 5);
    const list = n2 === 2 ? [series, longRun] : n2 === 3 ? [series, tempo, longRun] : n2 === 4 ? [series, easy, tempo, longRun] : [series, easy, tempo, easy, longRun];
    return { n: w + 1, start: localDate(new Date(start + w * 7 * DAY + DAY / 2)), phase, sessions: list };
  });
  return { weeks, paces: p, prediction: predictTime(refM, refS, RUN_GOALS[distance]) };
}

// ---------- Plan HYROX ----------
const WEIGHTS = { ski: 1, sled_push: 0.75, sled_pull: 1, bbj: 1.2, row: 1.05, farmers: 0.55, lunges: 1.05, wallballs: 1.4 };

/** Reparto orientativo de un tiempo objetivo: 52 % correr, 41 % estaciones, 7 % transiciones. */
export function stationTargets(goalS) {
  const sum = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  return {
    runPace: (goalS * 0.52) / 8,
    transitions: goalS * 0.07,
    stations: Object.fromEntries(Object.entries(WEIGHTS).map(([k, w]) => [k, (goalS * 0.41 * w) / sum])),
  };
}

export function hyroxTraining({ date, today = localDate(), days = 3 }) {
  const total = weeksUntil(date, today);
  const build = total - (total >= 3 ? 1 : 0);
  const start = Date.parse(weekDays(today)[0]);
  const weeks = Array.from({ length: total }, (_, w) => {
    const phase = phaseOf(w, build);
    const rounds = phase === 'Base' ? 2 : phase === 'Descarga' ? 1 : 3;
    const fuerza = { type: 'fuerza', title: 'Fuerza de piernas y agarre', items: [['Sentadilla frontal', 4, 6], ['Peso muerto', 3, 5], ['Sandbag lunges', 3, 20], ['Remo con mancuerna', 3, 10], ['Farmers carry', 3, 40]] };
    const fuerza2 = { type: 'fuerza', title: 'Fuerza de empuje y tirón', items: [['Press militar', 4, 6], ['Dominadas', 4, 6], ['Sled push', 5, 1], ['Sled pull', 5, 1], ['Wall balls', 3, 20]] };
    const reps = phase === 'Base' ? 4 : phase === 'Descarga' ? 3 : 6;
    const series = session('series', `Series ${reps} × 4 min`, [warm,
      ...Array.from({ length: reps }, (_, i) => [step(`Serie ${i + 1} de ${reps}, ritmo de carrera`, 240), step('Recupera trotando', 90)]).flat(), cool]);
    const circuit = session('estaciones', `Estaciones, ${rounds} ${rounds === 1 ? 'vuelta' : 'vueltas'}`, [warm,
      ...Array.from({ length: rounds }, () => ['SkiErg', 'Sled push', 'Sled pull', 'Burpee broad jumps', 'Remo', 'Farmers carry', 'Sandbag lunges', 'Wall balls']
        .map((x) => [step(x, 90), step('Descansa y cambia', 30)]).flat()).flat()]);
    const mix = session('compromised', 'Correr con piernas cargadas', [warm,
      ...['Sled push', 'Burpee broad jumps', 'Sandbag lunges', 'Wall balls'].map((x) => [step('Correr a ritmo de carrera', 240), step(x, 120)]).flat(), cool]);
    const long = session('larga', 'Rodaje largo', [step('Rodaje cómodo', (phase === 'Descarga' ? 35 : 45 + Math.min(30, w * 5)) * 60)]);
    const sim = phase === 'Específica' && w % 2 === 0
      ? { type: 'sim', title: 'Simulacro completo', from: 1, to: 8 }
      : { type: 'sim', title: 'Simulacro parcial', from: 1, to: 4 };
    const pool = phase === 'Descarga' ? [fuerza, series, { type: 'sim', title: 'Ensayo corto', from: 1, to: 2 }]
      : [fuerza, series, phase === 'Base' ? circuit : sim, long, phase === 'Base' ? fuerza2 : mix, fuerza2];
    return { n: w + 1, start: localDate(new Date(start + w * 7 * DAY + DAY / 2)), phase, sessions: pool.slice(0, clamp(days, 2, 6)) };
  });
  return { weeks };
}

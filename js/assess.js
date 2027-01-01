// Test inicial (lógica pura): qué pruebas tocan, cómo se puntúan y qué plan sale de ellas.
// Las tablas de referencia son de estudios y baremos publicados (ver science.js); el reparto
// de series y la progresión son criterio de entrenador y así se dice en la app.
import { localDate, weekDays } from './logic.js';
import { predictTime, runPaces } from './plans.js';
import { parseLimits, adaptItems, currentLimits } from './adapt.js';
import { plyoCheck, plyoItems, plyoBasis } from './plyo.js';

const DAY = 864e5;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const LEVELS = ['Muy flojo', 'Flojo', 'Normal', 'Bien', 'Muy bien'];

// ---------- Salud ----------
export const SCREEN = [
  ['corazon', 'Un médico me ha dicho que tengo un problema de corazón o la tensión alta'],
  ['pecho', 'Noto dolor u opresión en el pecho al hacer esfuerzo'],
  ['mareo', 'Me he desmayado o mareado fuerte haciendo ejercicio este último año'],
  ['medico', 'Un médico me ha desaconsejado el ejercicio intenso, o tengo una enfermedad que lo limita'],
  ['embarazo', 'Estoy embarazada o he dado a luz hace menos de 6 meses'],
];
export const TIME_OFF = [['0', 'Entreno ahora'], ['1', 'Menos de 1 mes parado'], ['2', 'Entre 1 y 3 meses'], ['3', 'Más de 3 meses o nunca']];
/** `balance`: aguanta 30 s a una pierna, requisito antes de saltar. */
export const screenValue = (flags, off, date = localDate(), balance = false) => `${flags.length ? flags.join('+') : 'ok'}|${date}|${off}|${balance ? 1 : 0}`;
export function parseScreen(text) {
  const [flags = '', date = '', off = '0', balance = '0'] = String(text ?? '').split('|');
  return { done: !!date, flagged: !!date && flags !== 'ok', date, off: Number(off) || 0, balance: balance === '1' };
}

// ---------- Pruebas ----------
export const TESTS = {
  push: { name: 'Flexiones seguidas', exercise: 'Flexiones', metric: 'reps', unit: 'flexiones',
    how: 'Las máximas seguidas con el cuerpo recto y bajando casi al suelo. Para cuando pierdas la postura.' },
  plank: { name: 'Plancha', exercise: 'Plancha', metric: 'hold', unit: 'segundos',
    how: 'Apoya antebrazos y puntas, cuerpo recto. Para cuando se hunda la cadera. El tope es 3:45.' },
  pull: { name: 'Dominadas', exercise: 'Dominadas', metric: 'reps', unit: 'dominadas',
    how: 'De brazos estirados a barbilla sobre la barra, sin balanceo. Si no tienes barra, déjalo vacío.' },
  squat: { name: 'Sentadillas en 1 minuto', exercise: 'Sentadillas en 1 minuto', metric: 'reps', unit: 'sentadillas',
    how: 'Baja como para sentarte en una silla y sube del todo. Cuenta las que hagas en 60 segundos.' },
  legL: { name: 'Levantarte a una pierna: izquierda', exercise: 'Levantarse a una pierna (izquierda)', metric: 'reps', unit: 'veces',
    how: 'Sentado en una silla firme, levántate y siéntate solo con esa pierna, sin manos. Para si te duele más de 3 sobre 10.' },
  legR: { name: 'Levantarte a una pierna: derecha', exercise: 'Levantarse a una pierna (derecha)', metric: 'reps', unit: 'veces',
    how: 'Igual con la otra pierna, desde la misma silla.' },
  run: { name: 'Correr 12 minutos', exercise: 'Correr 12 minutos', metric: 'distance', unit: 'metros',
    how: 'Calienta 5 minutos y cubre toda la distancia que puedas en 12, en llano y a un ritmo que aguantes. Puedes alternar con andar.' },
  walk: { name: 'Caminar 12 minutos (si prefieres no correr)', exercise: 'Caminar 12 minutos', metric: 'distance', unit: 'metros',
    how: 'Camina rápido 12 minutos en llano. Sirve para comparar contigo mismo más adelante.' },
};

/** Pruebas que se pueden hacer con las lesiones indicadas; `skipped` explica las que no. */
export function testsFor(limits) {
  const has = (joint, hurting) => limits.some((l) => l.area.startsWith(joint) && (!hurting || l.status === 'dolor'));
  const hurts = (...joints) => joints.some((j) => has(j, true));
  const ids = [], skipped = [];
  const put = (list, blocked, why) => (blocked ? skipped.push(why) : ids.push(...list));
  put(['push'], hurts('hombro', 'muneca'), 'Flexiones: no, porque te duele el hombro o la muñeca.');
  put(['plank'], hurts('espalda', 'hombro'), 'Plancha: no, porque te duele la espalda o el hombro.');
  put(['pull'], hurts('hombro'), 'Dominadas: no, porque te duele el hombro.');
  put(has('rodilla') ? ['legL', 'legR'] : ['squat'], hurts('rodilla', 'cadera', 'tobillo', 'espalda'), 'Piernas: no, porque ahora te duele. Que lo vea un fisio.');
  put(['run', 'walk'], hurts('rodilla', 'cadera', 'tobillo'), 'Correr y caminar: no, porque ahora te duele.');
  return { ids, skipped };
}

// ---------- Referencias ----------
// Flexiones (CSEP-PATH 2019, en mujeres con rodillas apoyadas): mínimos de [excelente, muy bien, bien, regular]
// para 15-19, 20-29, 30-39, 40-49, 50-59 y 60-69 años.
const PUSH = {
  h: [[39, 29, 23, 18], [36, 29, 22, 17], [30, 22, 17, 12], [25, 17, 13, 10], [21, 13, 10, 7], [18, 11, 8, 5]],
  m: [[33, 25, 18, 12], [30, 21, 15, 10], [27, 20, 13, 8], [24, 15, 11, 5], [21, 11, 7, 2], [17, 12, 5, 2]],
};
// Plancha, universitarios (Strand y col., 2014): segundos en los percentiles 10, 20, 30, 50 y 90.
const PLANK = { h: [62, 79, 89, 110, 201], m: [35, 48, 58, 72, 142] };
const PLANK_PCT = [10, 20, 30, 50, 90];
// VO2máx en cinta (FRIEND 2015): percentiles 25, 50, 75 y 90 para los 20, 30, 40, 50, 60 y 70 años.
const VO2 = {
  h: [[40.1, 48, 55.2, 61.8], [35.9, 42.4, 49.2, 56.5], [31.9, 37.8, 45, 52.1], [27.1, 32.6, 39.7, 45.6], [23.7, 28.2, 34.5, 40.3], [20.4, 24.4, 30.4, 36.6]],
  m: [[30.5, 37.6, 44.7, 51.3], [25.3, 30.2, 36.1, 41.4], [22.1, 26.7, 32.4, 38.4], [19.9, 23.4, 27.6, 32], [17.2, 20, 23.8, 27], [15.6, 18.3, 20.8, 23.1]],
};
// Máximos de la prueba física de los marines de EE. UU. por tramos de edad (hasta 20, 21-25… 51 o más).
const USMC = {
  pull: { h: [20, 23, 23, 23, 21, 20, 19, 19], m: [7, 11, 12, 11, 10, 8, 6, 4] },
  push: { h: [82, 87, 84, 80, 76, 72, 68, 64] },
  run: { h: [1080, 1080, 1080, 1080, 1080, 1110, 1140, 1170], m: [1260, 1260, 1260, 1260, 1260, 1290, 1320, 1350] }, // 3 millas, en segundos
};
const THREE_MILES = 4828;
const PLANK_MAX = 225;

const usmcBand = (age) => (age <= 20 ? 0 : age >= 51 ? 7 : Math.floor((age - 21) / 5) + 1);
export const cooperVo2 = (meters) => Math.max(0, (meters - 504.9) / 44.73);

/** Percentil aproximado interpolando entre los puntos publicados [[valor, percentil]]. */
function percentile(v, points) {
  let prev = [0, 0];
  for (const p of points) {
    if (v < p[0]) return prev[1] + ((p[1] - prev[1]) * (v - prev[0])) / (p[0] - prev[0]);
    prev = p;
  }
  return prev[1];
}
const levelOf = (pct) => 1 + Math.min(4, Math.floor(pct / 20));

/** {level 1..5 | null, military 0..1 | null, goal: texto del máximo militar} de un resultado. */
export function rate(id, value, { sex, age }) {
  const out = { level: null, military: null, goal: '' };
  if (sex !== 'h' && sex !== 'm') return out;
  const known = age >= 15 && age <= 100;
  if (!known) return out;
  const ratio = (max, text) => Object.assign(out, { military: clamp(value / max, 0, 1), goal: text });
  if (id === 'push') {
    const [a, b, c, d] = PUSH[sex][age < 20 ? 0 : Math.min(5, Math.floor(age / 10) - 1)];
    out.level = value >= a ? 5 : value >= b ? 4 : value >= c ? 3 : value >= d ? 2 : 1;
    if (sex === 'h') ratio(USMC.push.h[usmcBand(age)], `Máximo marine: ${USMC.push.h[usmcBand(age)]}`);
  } else if (id === 'plank') {
    out.level = levelOf(percentile(value, PLANK[sex].map((s, i) => [s, PLANK_PCT[i]])));
    ratio(PLANK_MAX, 'Máximo marine: 3:45');
  } else if (id === 'pull') {
    const max = USMC.pull[sex][usmcBand(age)];
    ratio(max, `Máximo marine: ${max}`);
  } else if (id === 'run') {
    const row = VO2[sex][clamp(Math.floor(age / 10) - 2, 0, 5)];
    out.level = levelOf(percentile(cooperVo2(value), row.map((v, i) => [v, [25, 50, 75, 90][i]])));
    const max = USMC.run[sex][usmcBand(age)];
    const mine = predictTime(value, 720, THREE_MILES);
    Object.assign(out, { military: clamp(max / mine, 0, 1), goal: `3 millas: tú unos ${clock(mine)}, máximo marine ${clock(max)}` });
  }
  return out;
}
export const clock = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

// ---------- Resultados ----------
const byExercise = Object.fromEntries(Object.entries(TESTS).map(([id, t]) => [t.exercise, id]));
const fromMark = (m) => (m.metric === 'reps' ? m.reps : m.metric === 'hold' ? m.seconds : m.meters);
export const TEST_NOTE = 'Test inicial';

/** Últimos resultados del test (admite hacerlo en varios días): {date, values} o null. */
export function latestTest(marks) {
  const own = marks.filter((m) => m.note === TEST_NOTE && byExercise[m.exercise]).sort((a, b) => a.date.localeCompare(b.date));
  if (!own.length) return null;
  const { date } = own.at(-1);
  const values = {};
  for (const m of own) if (Date.parse(date) - Date.parse(m.date) <= 10 * DAY) values[byExercise[m.exercise]] = fromMark(m);
  return { date, values };
}

/** Una fila por capacidad, con su nivel, su barra frente al máximo militar y si es punto débil. */
export function capacities(values, who) {
  const out = [];
  const one = (id, key, name, detail, weak = null) => {
    const r = rate(id, values[id], who);
    out.push({ key, name, detail, ...r, weak: weak ?? (r.level !== null && r.level <= 2), strong: r.level !== null && r.level >= 4 });
  };
  if (values.push != null) one('push', 'push', 'Empuje', `${values.push} flexiones`);
  if (values.plank != null) one('plank', 'core', 'Tronco', `Plancha ${clock(values.plank)}`);
  if (values.pull != null) {
    one('pull', 'pull', 'Tirón', `${values.pull} dominadas`, values.pull < 3);
    out.at(-1).strong = out.at(-1).military >= 0.5;
  }
  if (values.legL != null && values.legR != null) {
    const high = Math.max(values.legL, values.legR), low = Math.min(values.legL, values.legR);
    const same = high ? Math.round((low / high) * 100) : 0;
    const weaker = values.legL < values.legR ? 'izquierda' : 'derecha';
    out.push({ key: 'legs', name: 'Piernas', detail: `Izquierda ${values.legL}, derecha ${values.legR}`, level: null, military: null, goal: '', symmetry: same,
      weak: same < 90, strong: false, tip: same < 90 ? `La ${weaker} rinde un ${100 - same} % menos: se trabaja a una pierna hasta igualarlas.` : 'Las dos piernas rinden parecido.' });
  } else if (values.squat != null) {
    out.push({ key: 'legs', name: 'Piernas', detail: `${values.squat} sentadillas`, level: null, military: null, goal: '', weak: false, strong: false, tip: 'Es tu punto de partida: compáralo en el siguiente test.' });
  }
  if (values.run != null) one('run', 'cardio', 'Resistencia', `${values.run} m en 12 min`);
  else if (values.walk != null) out.push({ key: 'cardio', name: 'Resistencia', detail: `${values.walk} m andando`, level: null, military: null, goal: '', weak: false, strong: false });
  return out;
}

export const retestDue = (date, today = localDate()) => Date.parse(today) - Date.parse(date) >= 35 * DAY;

// ---------- Plan ----------
const FACTORS = [0.5, 0.55, 0.6, 0.65, 0.45]; // parte del máximo por serie; la quinta semana descarga
const step = (label, seconds, pace) => ({ label, seconds: Math.round(seconds), ...(pace && { pace: Math.round(pace) }) });
const cardio = (type, title, steps, extra = {}) => ({ type, title, steps, minutes: Math.round(steps.reduce((s, x) => s + x.seconds, 0) / 60), ...extra });
const BASIS = {
  fuerza: { ids: ['acsm2026', 'volumen'], note: 'Cada grupo dos veces por semana, con repeticiones sacadas de tu test. Qué parte de tu máximo se usa cada semana y la semana de descarga son criterio de entrenador.' },
  suave: { ids: ['intensidad'], note: 'La mayor parte del cardio va suave. Los minutos de cada semana son criterio de entrenador.' },
  series: { ids: ['intervalos', 'hiit'], note: 'Intervalos de 2 minutos para mejorar el VO2máx, subiendo poco a poco hasta unos 15 minutos fuertes. El reparto es criterio de entrenador.' },
  health: { ids: [], note: 'Marcaste algo en el cuestionario de salud: solo caminar suave hasta que te vea un médico.' },
};

function strengthDays({ values, caps, limits, equipment, factor, base }) {
  const gym = !equipment || equipment.includes('gimnasio');
  const knee = limits.some((l) => l.area.startsWith('rodilla'));
  const weak = (key) => caps.some((c) => c.key === key && c.weak);
  const item = (exercise, reps, key, extra = {}) => ({ exercise, sets: base + (key && weak(key) ? 1 : 0), reps, rest: 90, ...extra });
  const share = (max, lo, hi) => clamp(Math.round(max * factor), lo, hi);
  const push = values.push != null && values.push < 5
    ? item('Flexiones inclinadas', 8, 'push', { tip: 'Manos en una mesa o banco firme.' })
    : item('Flexiones', values.push != null ? share(values.push, 3, 40) : 8, 'push');
  const pull = values.pull >= 3 ? item('Dominadas', share(values.pull, 2, 20), 'pull', { rest: 120 })
    : gym ? item('Jalón al pecho', 10, 'pull')
      : item('Remo invertido', 8, 'pull', { tip: 'Bajo una mesa muy firme o una barra baja.' });
  const plank = item('Plancha', values.plank != null ? clamp(Math.round((values.plank * factor) / 5) * 5, 15, 120) : 30, 'core', { rest: 60 });
  const uneven = weak('legs') ? { tip: 'Empieza por la pierna más floja y haz las mismas con la otra.' } : {};
  if (gym) {
    return [
      [item(knee ? 'Prensa de piernas' : 'Sentadilla goblet', 10, 'legs'), push, pull, item('Peso muerto rumano mancuernas', 10), plank],
      [item('Step-up', 8, 'legs', uneven), item('Hip thrust', 10), item('Press inclinado mancuernas', 10, 'push'), item('Remo en polea', 10, 'pull'), item('Dead bug', 10, 'core'), item('Farmers carry', 40)],
    ];
  }
  return [
    [item('Sentadilla al aire', 12, 'legs'), push, item('Remo invertido', 8, 'pull'), item('Puente de glúteo', 12), plank],
    [item('Zancadas', 10, 'legs', uneven), item('Flexiones pica', 8, 'push'), item('Superman', 12), item('Elevación de talones a una pierna', 12), item('Plancha lateral', 25, 'core'), item('Dead bug', 10, 'core')],
  ];
}

function cardioDays({ values, caps, limits, screen, week, cycle, pool }) {
  const painful = limits.some((l) => /^(rodilla|cadera|tobillo)/.test(l.area) && l.status === 'dolor');
  if (painful) return [cardio('suave', pool ? 'Natación suave' : 'Bici suave', [step(pool ? 'Nada a ritmo cómodo' : 'Pedalea a ritmo cómodo', 1800)], { kind: 'home' })];
  if (values.run == null && values.walk != null) {
    const minutes = [30, 35, 40, 45, 30][cycle];
    return [cardio('suave', 'Caminata rápida', [step('Camina rápido', minutes * 60)], { sport: 'walk' })];
  }
  const level = caps.find((c) => c.key === 'cardio')?.level ?? 1;
  const knee = limits.some((l) => l.area.startsWith('rodilla'));
  if (level <= 2 || (week < 2 && (screen.off >= 2 || knee))) {
    const jog = [1, 1.5, 2, 3, 1][cycle];
    const times = 6;
    const blocks = [step('Recupera caminando rápido para calentar', 300),
      ...Array.from({ length: times }, (_, i) => [step(`Trote suave ${i + 1} de ${times}`, jog * 60), step('Recupera caminando', 120)]).flat()];
    return [cardio('suave', 'Trote y caminata', blocks), cardio('suave', 'Caminata rápida', [step('Camina rápido', [25, 30, 35, 40, 25][cycle] * 60)], { sport: 'walk' })];
  }
  const paces = runPaces(values.run, 720);
  const reps = [4, 5, 6, 7, 3][cycle];
  return [
    cardio('suave', 'Rodaje suave', [step('Rodaje suave', [22, 25, 28, 32, 20][cycle] * 60, paces.suave)]),
    cardio('series', `Series ${reps} × 2 min`, [step('Calentamiento suave', 600),
      ...Array.from({ length: reps }, (_, i) => [step(`Serie ${i + 1} de ${reps}, fuerte`, 120, paces.series), step('Recupera trotando', 90)]).flat(),
      step('Vuelta a la calma', 300)]),
  ];
}

const weeksSince = (date, today) => Math.max(0, Math.round((Date.parse(weekDays(today)[0]) - Date.parse(weekDays(date)[0])) / (7 * DAY)));
const ageAt = (profile, today) => new Date(`${today}T12:00`).getFullYear() - Number(profile.birth_year);

/** Qué saltos tocan hoy (fuera del plan): {level, why, items, basis}. */
export function plyoFor({ profile, marks, checks = [], today = localDate() }) {
  const test = latestTest(marks);
  const screen = parseScreen(profile.screen);
  if (!test) return { level: 0, why: 'Haz primero el test inicial.', items: [], basis: plyoBasis() };
  const limits = currentLimits(profile, checks, today);
  const gate = plyoCheck({ limits, values: test.values, screen, week: weeksSince(test.date, today), age: ageAt(profile, today) });
  return { ...gate, items: plyoItems(gate.level, { limits }), basis: plyoBasis(limits) };
}

/** Sesiones de la semana `offset` (0 = la actual) según el último test, o null si no hay test. */
export function testPlan({ profile, marks, checks = [], today = localDate(), offset = 0, count = 3 }) {
  const test = latestTest(marks);
  const screen = parseScreen(profile.screen);
  if (screen.flagged) {
    const walk = cardio('suave', 'Caminata suave', [step('Camina a un ritmo cómodo', 1800)], { sport: 'walk', basis: BASIS.health });
    return { week: offset, deload: false, sessions: Array.from({ length: count }, () => walk) };
  }
  if (!test) return null;
  const week = weeksSince(test.date, today) + offset;
  const cycle = week % FACTORS.length;
  const limits = currentLimits(profile, checks, today);
  const caps = capacities(test.values, { sex: profile.sex, age: ageAt(profile, today) });
  const back = week < 2 && screen.off >= 1; // primeras semanas tras un parón: menos series
  const days = strengthDays({ values: test.values, caps, limits, equipment: profile.equipment, factor: FACTORS[cycle], base: back || cycle === 4 ? 2 : 3 });
  const gate = plyoCheck({ limits, values: test.values, screen, week, age: ageAt(profile, today) });
  const titles = ['piernas, empuje y tirón', 'una pierna, glúteo y tronco'];
  const strength = days.map((items, i) => {
    // En el primer nivel se salta un día por semana; después, dos. Siempre al principio, en fresco.
    const jumps = gate.level && (i === 0 || gate.level > 1) ? plyoItems(gate.level, { limits, deload: cycle === 4 }) : [];
    const note = [BASIS.fuerza.note, jumps.length ? plyoBasis(limits).note : gate.why].filter(Boolean).join(' ');
    return {
      type: 'fuerza', title: `${jumps.length ? 'Saltos y fuerza' : 'Fuerza'} ${'AB'[i]}: ${titles[i]}`,
      items: [...jumps, ...adaptItems(items, limits, profile.equipment)],
      basis: { ids: [...new Set([...BASIS.fuerza.ids, ...(jumps.length ? plyoBasis(limits).ids : []), ...(limits.length ? ['dolor'] : [])])], note },
    };
  });
  const runs = cardioDays({ values: test.values, caps, limits, screen, week, cycle, pool: String(profile.equipment ?? '').includes('piscina') })
    .map((s) => ({ ...s, basis: BASIS[s.type] }));
  const [a, b] = strength, c1 = runs[0], c2 = runs[1] ?? runs[0];
  const weakCardio = caps.some((c) => c.key === 'cardio' && c.weak);
  const layout = count <= 1 ? [a] : count === 2 ? [a, weakCardio ? c1 : b] : count === 3 ? [a, c1, b] : count === 4 ? [a, c1, b, c2] : [a, c1, b, c2, a, c1, c2].slice(0, count);
  return { week, deload: cycle === 4, sessions: layout };
}

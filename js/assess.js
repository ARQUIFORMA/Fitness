// Test inicial (lógica pura): qué pruebas tocan, cómo se puntúan y qué plan sale de ellas.
// Las tablas de referencia son de estudios y baremos publicados (ver science.js); el reparto
// de series y la progresión son criterio de entrenador y así se dice en la app.
import { localDate, weekDays } from './logic.js';
import { predictTime, runPaces } from './plans.js';
import { parseLimits, adaptItems, adaptMove, currentLimits, fitPlace } from './adapt.js';
import { TIMED, CIRCUITS, circuitSteps } from './data.js';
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
export const PUSH = {
  h: [[39, 29, 23, 18], [36, 29, 22, 17], [30, 22, 17, 12], [25, 17, 13, 10], [21, 13, 10, 7], [18, 11, 8, 5]],
  m: [[33, 25, 18, 12], [30, 21, 15, 10], [27, 20, 13, 8], [24, 15, 11, 5], [21, 11, 7, 2], [17, 12, 5, 2]],
};
// Plancha, universitarios (Strand y col., 2014): segundos en los percentiles 10, 20, 30, 50 y 90.
export const PLANK = { h: [62, 79, 89, 110, 201], m: [35, 48, 58, 72, 142] };
const PLANK_PCT = [10, 20, 30, 50, 90];
// VO2máx en cinta (FRIEND 2015): percentiles 25, 50, 75 y 90 para los 20, 30, 40, 50, 60 y 70 años.
export const VO2 = {
  h: [[40.1, 48, 55.2, 61.8], [35.9, 42.4, 49.2, 56.5], [31.9, 37.8, 45, 52.1], [27.1, 32.6, 39.7, 45.6], [23.7, 28.2, 34.5, 40.3], [20.4, 24.4, 30.4, 36.6]],
  m: [[30.5, 37.6, 44.7, 51.3], [25.3, 30.2, 36.1, 41.4], [22.1, 26.7, 32.4, 38.4], [19.9, 23.4, 27.6, 32], [17.2, 20, 23.8, 27], [15.6, 18.3, 20.8, 23.1]],
};
// Máximos de la prueba física de los marines de EE. UU. por tramos de edad (hasta 20, 21-25… 51 o más).
export const USMC = {
  pull: { h: [20, 23, 23, 23, 21, 20, 19, 18], m: [7, 11, 12, 11, 10, 8, 6, 4] },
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
  umbral: { ids: ['intensidad'], note: 'Un bloque a ritmo fuerte pero sostenible. El reparto es criterio de entrenador.' },
  circuito: { ids: [], note: 'Trabajo por tiempo con poco descanso. Qué circuito toca y su dosis son criterio de entrenador.' },
  fuerza: { ids: ['acsm2026', 'nsca', 'periodizacion', 'variacion'], note: 'Cada grupo dos veces por semana. Las repeticiones cambian cada semana y los accesorios rotan; los principales se mantienen 5 semanas para poder progresar, y la quinta descarga. Qué parte de tu máximo se usa cada semana y qué ejercicios tocan son criterio de entrenador.' },
  suave: { ids: ['intensidad'], note: 'La mayor parte del cardio va suave. Los minutos de cada semana son criterio de entrenador.' },
  series: { ids: ['intervalos', 'hiit'], note: 'Intervalos de 2 minutos para mejorar el VO2máx, subiendo poco a poco hasta unos 15 minutos fuertes. El reparto es criterio de entrenador.' },
  health: { ids: [], note: 'Marcaste algo en el cuestionario de salud: solo caminar suave hasta que te vea un médico.' },
};

export const WEEK_FOCUS = ['base', 'más volumen', 'más intensidad', 'la más exigente', 'descarga'];
// Reparto semanal por objetivo: a y b fuerza, c cardio suave, i el otro cardio (intervalos o caminata), m circuito.
const LAYOUT = {
  '': ['a', 'ab', 'acb', 'acbi', 'acbia', 'acbiac', 'acbiaci'],
  atleta: ['a', 'am', 'acb', 'acbm', 'acbmi', 'acbmic', 'acbmica'],
  fuerza: ['a', 'ab', 'aba', 'abca', 'abcab', 'abcabc', 'abcabcm'],
  recomposicion: ['a', 'ab', 'acb', 'acbm', 'acbmc', 'acbmci', 'acbmcic'],
  resistencia: ['c', 'ci', 'cai', 'caib', 'caibc', 'caibcm', 'caibcmc'],
  salud: ['a', 'ac', 'acb', 'acbc', 'acbcm', 'acbcmc', 'acbcmcc'],
  hyrox: ['a', 'am', 'aim', 'aimb', 'aimbc', 'aimbcm', 'aimbcmc'],
};
// Repeticiones con carga en cada semana del bloque, y descanso entre series.
export const SCHEME = {
  atleta: { reps: [10, 8, 6, 8, 8], rest: 90 },
  fuerza: { reps: [6, 6, 5, 4, 6], rest: 150 },
  recomposicion: { reps: [12, 10, 8, 10, 10], rest: 75 },
  resistencia: { reps: [12, 15, 18, 15, 12], rest: 60 },
  salud: { reps: [10, 12, 10, 12, 10], rest: 90 },
  hyrox: { reps: [10, 12, 15, 12, 10], rest: 60 },
};
const PURPOSE = {
  atleta: 'Fuerza: la base para correr, saltar y aguantar más.', fuerza: 'Para tu fuerza máxima: cargas altas y descansos largos.',
  recomposicion: 'Para ganar y conservar músculo mientras pierdes grasa.', resistencia: 'Fuerza para aguantar más en el cardio.',
  salud: 'Fuerza: al menos 2 días por semana.', hyrox: 'Fuerza para trineos, sacos y balones.',
  suave: 'Base de resistencia: la mayor parte del cardio va suave.', larga: 'Más tiempo a ritmo cómodo: tu fondo.',
  series: 'Para tu VO2máx: el motor de la resistencia.', umbral: 'Para aguantar un ritmo fuerte más tiempo.',
  circuito: 'Resistencia muscular: muchas repeticiones con poco descanso.',
};
const HOLD = { Superman: 20, 'Hollow hold': 20, 'Plancha lateral': 25, 'Farmers carry': 40 };

/** Los ejercicios principales cambian cada bloque de 5 semanas; los accesorios, cada semana. */
function strengthDays({ values, caps, limits, equipment, factor, base, goal, cycle, week, alt = 0 }) {
  const gym = !equipment || equipment.split(',').includes('gimnasio');
  const knee = limits.some((l) => l.area.startsWith('rodilla'));
  const weak = (key) => caps.some((c) => c.key === key && c.weak);
  const main = (list) => list[(Math.floor(week / 5) + alt) % list.length];
  const extra = (list) => list[(week + alt) % list.length];
  const scheme = SCHEME[goal] ?? SCHEME.atleta;
  const share = (max, lo, hi) => clamp(Math.round(max * factor), lo, hi);
  const plank = values.plank != null ? clamp(Math.round((values.plank * factor) / 5) * 5, 15, 120) : 30;
  // `day` = 2 en el día B: más repeticiones que en el A. Con pocas series (parón o descarga), nada de cargas máximas.
  const item = (exercise, key, more = {}, day = 0) => ({
    exercise, sets: Math.min(5, base + (key && weak(key) ? 1 : 0) + (goal === 'fuerza' && key && base > 2 ? 1 : 0)),
    reps: TIMED.has(exercise) ? (exercise === 'Plancha' ? plank : HOLD[exercise] ?? 30) : Math.max(scheme.reps[cycle] + day, base < 3 ? 10 : 1),
    rest: scheme.rest, ...more,
  });
  const weakPush = values.push != null && values.push < 5;
  const push = (list) => {
    if (weakPush) return item('Flexiones inclinadas', 'push', { reps: 8, tip: 'Manos en una mesa o banco firme.' });
    const name = main(list);
    return item(name, 'push', name.startsWith('Flexiones') ? { reps: values.push != null ? share(values.push, 3, 40) : 8 } : {});
  };
  const pull = (list) => {
    const name = main(list);
    if (name === 'Dominadas') return item(name, 'pull', { reps: share(values.pull, 2, 20), rest: Math.max(120, scheme.rest) });
    return item(name, 'pull', name === 'Remo invertido' ? { tip: 'Bajo una mesa muy firme o una barra baja.' } : {});
  };
  const uneven = weak('legs') ? { tip: 'Empieza por la pierna más floja y haz las mismas con la otra.' } : {};
  const owned = String(equipment ?? '').split(',');
  const db = owned.includes('mancuernas'), kettle = db || owned.includes('kettlebell'), bar = owned.includes('barrafija');
  if (gym) {
    return [
      [item(main(knee ? ['Prensa de piernas', 'Sentadilla goblet', 'Step-up'] : ['Sentadilla goblet', 'Sentadilla', 'Prensa de piernas']), 'legs'),
        push(['Flexiones', 'Press banca', 'Press plano mancuernas']),
        pull(values.pull >= 3 ? ['Dominadas', 'Jalón al pecho', 'Remo en polea'] : ['Jalón al pecho', 'Remo en máquina', 'Remo con mancuerna']),
        item(extra(['Peso muerto rumano mancuernas', 'Curl femoral', 'Peso muerto rumano', 'Hip thrust'])),
        item(extra(['Plancha', 'Dead bug', 'Press Pallof']), 'core', { rest: 60 })],
      [item(main(['Step-up', 'Zancadas con mancuernas', 'Sentadilla búlgara']), 'legs', uneven, 2),
        item(extra(['Hip thrust', 'Peso muerto sumo', 'Puente de glúteo']), null, {}, 2),
        item(main(['Press inclinado mancuernas', 'Press de hombros mancuernas', 'Press militar']), 'push', {}, 2),
        item(extra(['Remo en polea', 'Remo con mancuerna', 'Remo en máquina', 'Face pull']), 'pull', {}, 2),
        item(extra(['Dead bug', 'Plancha lateral', 'Hollow hold']), 'core', { rest: 60 }),
        item('Farmers carry', null, { rest: 60 })],
    ];
  }
  // En casa o en otro sitio, se usa el material que hayas marcado.
  const hinge = () => (db ? item('Peso muerto rumano mancuernas') : kettle ? item('Swing con kettlebell') : item('Puente de glúteo', null, { reps: 12 + cycle }));
  return [
    [item(main(kettle ? ['Sentadilla goblet', 'Sentadilla al aire'] : ['Sentadilla al aire', 'Zancadas']), 'legs', kettle ? {} : { reps: 12 + cycle }),
      push(db ? ['Flexiones', 'Press de hombros mancuernas', 'Flexiones declinadas'] : ['Flexiones', 'Flexiones declinadas', 'Flexiones diamante']),
      pull([...(bar && values.pull >= 3 ? ['Dominadas'] : []), ...(db ? ['Remo con mancuerna'] : []), 'Remo invertido', 'Remo con banda']),
      hinge(),
      item(extra([...(bar ? ['Elevación de piernas colgado'] : []), 'Plancha', 'Dead bug', 'Hollow hold']), 'core', { rest: 60 })],
    [item(main(db ? ['Sentadilla búlgara', 'Zancadas con mancuernas', 'Step-up'] : ['Zancadas', 'Sentadilla al aire']), 'legs', db ? { ...uneven } : { reps: 10 + cycle, ...uneven }),
      item(extra(bar && values.push >= 10 ? ['Fondos en paralelas', 'Flexiones pica'] : ['Flexiones pica', 'Fondos en banco']), 'push', { reps: 8 }),
      item('Superman'), item('Elevación de talones a una pierna', null, { reps: 12 + cycle }),
      item(extra(['Plancha lateral', 'Hollow hold']), 'core', { rest: 60 }), item(extra(['Dead bug', 'Russian twist']), 'core', { reps: 10 + cycle, rest: 60 })],
  ];
}

function cardioDays({ values, caps, limits, screen, week, cycle, pool }) {
  const block = Math.floor(week / 5);
  const painful = limits.some((l) => /^(rodilla|cadera|tobillo)/.test(l.area) && l.status === 'dolor');
  if (painful) return [cardio('suave', pool ? 'Natación suave' : 'Bici suave', [step(pool ? 'Nada a ritmo cómodo' : 'Pedalea a ritmo cómodo', [1800, 1950, 2100, 2250, 1500][cycle])], { kind: 'home' })];
  if (values.run == null && (values.walk != null || week < 0)) {
    const minutes = [30, 35, 40, 45, 30][cycle] + Math.min(15, 5 * block);
    return [cardio('suave', 'Caminata rápida', [step('Camina rápido', minutes * 60)], { sport: 'walk' })];
  }
  const level = caps.find((c) => c.key === 'cardio')?.level ?? 1;
  const knee = limits.some((l) => l.area.startsWith('rodilla'));
  if (level <= 2 || (week < 2 && (screen.off >= 2 || knee))) {
    const jog = [1, 1.5, 2, 3, 1][cycle] + Math.min(2, 0.5 * block);
    const times = 6;
    const blocks = [step('Recupera caminando rápido para calentar', 300),
      ...Array.from({ length: times }, (_, i) => [step(`Trote suave ${i + 1} de ${times}`, jog * 60), step('Recupera caminando', 120)]).flat()];
    return [cardio('suave', 'Trote y caminata', blocks), cardio('suave', 'Caminata rápida', [step('Camina rápido', [25, 30, 35, 40, 25][cycle] * 60)], { sport: 'walk' })];
  }
  const paces = runPaces(values.run, 720);
  const reps = [4, 5, 6, 7, 3][cycle];
  const series = (n, word, on, off, title) => cardio('series', title, [step('Calentamiento suave', 600),
    ...Array.from({ length: n }, (_, i) => [step(`Serie ${i + 1} de ${n}, ${word}`, on, paces.series), step('Recupera trotando', off)]).flat(),
    step('Vuelta a la calma', 300)]);
  // El trabajo fuerte cambia de formato cada semana.
  const hard = [
    () => series(reps, 'fuerte', 120, 90, `Series ${reps} × 2 min`),
    () => series(reps - 1, 'fuerte', 180, 120, `Series ${reps - 1} × 3 min`),
    () => series(reps * 2, 'muy fuerte', 60, 60, `Series ${reps * 2} × 1 min`),
    () => cardio('umbral', 'Ritmo umbral', [step('Calentamiento suave', 600), step('Ritmo umbral', [900, 1080, 1200, 1320, 720][cycle], paces.umbral), step('Vuelta a la calma', 300)]),
  ][week % 4]();
  return [cardio('suave', 'Rodaje suave', [step('Rodaje suave', ([22, 25, 28, 32, 20][cycle] + Math.min(12, 3 * block)) * 60, paces.suave)]), hard];
}

/** El segundo rodaje de la semana va más largo. */
const longer = (run) => (run.steps.length > 1 ? run
  : { ...cardio('larga', `${run.title} larga`.replace('Rodaje suave larga', 'Rodaje largo'), [{ ...run.steps[0], seconds: Math.round(run.steps[0].seconds * 1.3 / 60) * 60 }], { sport: run.sport, kind: run.kind }) });

function circuitDay({ goal, values, limits, week, cycle, back, alt = 0 }) {
  const weakPush = values.push != null && values.push < 5;
  const names = back || weakPush || limits.some((l) => l.status === 'dolor') ? ['Calistenia básica', 'Core en 10 minutos']
    : goal === 'hyrox' ? ['HYROX en casa', 'Quema total'] : ['Quema total', 'Calistenia básica', 'Piernas sin material', 'Core en 10 minutos'];
  const found = CIRCUITS.find((c) => c.name === names[(week + alt) % names.length]);
  const moves = found.moves.map((m) => adaptMove(weakPush && m === 'Flexiones' ? 'Flexiones inclinadas' : m, limits));
  const c = { moves, rest: found.rest, rounds: Math.max(2, found.rounds - (back || cycle === 4 ? 1 : 0)), work: found.work + [0, 0, 5, 5, -5][cycle] };
  return cardio('circuito', `Circuito: ${found.name}`, circuitSteps(c), { ...c, kind: 'home' });
}

/** Lo que registras sube tus referencias: la mejor serie de las últimas 6 semanas. */
function withProgress(values, sets, today) {
  const since = Date.parse(today) - 42 * DAY;
  const out = { ...values };
  for (const [key, name] of [['push', 'Flexiones'], ['pull', 'Dominadas'], ['plank', 'Plancha']]) {
    const top = sets.filter((s) => s.exercise === name && s.status !== 'skipped' && Date.parse(s.done_at_utc) >= since).reduce((m, s) => Math.max(m, s.reps), 0);
    if (top > (out[key] ?? 0)) out[key] = top;
  }
  return out;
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

/** Algo más cuando la semana ya está hecha: siempre suave, para no quitar recuperación. */
export function extraSessions({ profile, checks = [], today = localDate() }) {
  const limits = currentLimits(profile, checks, today);
  const sore = limits.some((l) => /^(rodilla|cadera|tobillo)/.test(l.area) && l.status === 'dolor');
  const easy = sore ? cardio('suave', 'Bici suave', [step('Pedalea a ritmo cómodo', 1500)], { kind: 'home' })
    : cardio('suave', 'Caminata rápida', [step('Camina rápido', 1800)], { sport: 'walk' });
  const core = CIRCUITS.find((c) => c.name === 'Core en 10 minutos');
  const moves = core.moves.map((m) => adaptMove(m, limits));
  const c = { moves, rest: core.rest, rounds: core.rounds, work: core.work };
  const basis = { ids: ['oms2020'], note: 'La OMS recomienda de 150 a 300 minutos de actividad moderada a la semana; lo extra, suave. Qué hacer ese día es criterio de entrenador.' };
  return [easy, cardio('circuito', `Circuito: ${core.name}`, circuitSteps(c), { ...c, kind: 'home' })].map((s) => ({ ...s, basis }));
}

/** Sesiones de la semana `offset` (0 = la actual) según el objetivo y el último test; null si no hay ninguno de los dos. */
export function testPlan({ profile, marks, sets = [], checks = [], today = localDate(), offset = 0, count = 3 }) {
  const found = latestTest(marks);
  const screen = parseScreen(profile.screen);
  if (screen.flagged) {
    const walk = cardio('suave', 'Caminata suave', [step('Camina a un ritmo cómodo', 1800)], { sport: 'walk', basis: BASIS.health });
    return { week: offset, deload: false, sessions: Array.from({ length: count }, () => walk) };
  }
  if (!found && !profile.goal) return null;
  // Sin test: rutina de arranque, con menos series, que avanza con las semanas del calendario.
  const week = found ? weeksSince(found.date, today) + offset : Math.floor(Date.parse(weekDays(today)[0]) / (7 * DAY)) + offset;
  const cycle = week % FACTORS.length;
  const limits = currentLimits(profile, checks, today);
  const values = found ? withProgress(found.values, sets, today) : {};
  const caps = capacities(values, { sex: profile.sex, age: ageAt(profile, today) });
  const back = !found || (week < 2 && screen.off >= 1); // primeras semanas: menos series
  const goal = LAYOUT[profile.goal] ? profile.goal : 'atleta';
  const gate = found ? plyoCheck({ limits, values, screen, week, age: ageAt(profile, today) }) : { level: 0, why: 'Los saltos entran después del test.' };
  const strength = (i, alt) => {
    const items = strengthDays({ values, caps, limits, equipment: profile.equipment, factor: FACTORS[cycle], base: back || cycle === 4 ? 2 : 3, goal, cycle, week, alt })[i];
    // En el primer nivel se salta un día por semana; después, dos. Siempre al principio, en fresco.
    const jumps = !alt && gate.level && (i === 0 || gate.level > 1) ? plyoItems(gate.level, { limits, deload: cycle === 4 }) : [];
    const ready = profile.places ? fitPlace(items, profile.equipment, limits) : items;
    const note = [BASIS.fuerza.note, jumps.length ? plyoBasis(limits).note : gate.why].filter(Boolean).join(' ');
    return {
      type: 'fuerza', title: `${jumps.length ? 'Saltos y fuerza' : 'Fuerza'} ${'AB'[i]}: ${['piernas, empuje y tirón', 'una pierna, glúteo y tronco'][i]}`,
      items: [...jumps, ...adaptItems(ready, limits, profile.equipment)], purpose: PURPOSE[goal],
      basis: { ids: [...new Set([...BASIS.fuerza.ids, ...(jumps.length ? plyoBasis(limits).ids : []), ...(limits.length ? ['dolor'] : [])])], note },
    };
  };
  const pool = String(profile.equipment ?? '').includes('piscina');
  // Con test sin dato de carrera ni de marcha, o sin test, se empieza andando.
  const runs = cardioDays({ values, caps, limits, screen, week: found ? week : -1, cycle, pool }).map((s) => ({ ...s, basis: BASIS[s.type], purpose: PURPOSE[s.type] }));
  const weakCardio = caps.some((c) => c.key === 'cardio' && c.weak);
  let code = LAYOUT[profile.goal && LAYOUT[profile.goal] ? profile.goal : ''][Math.min(7, Math.max(1, count)) - 1];
  if (!profile.goal && count === 2 && weakCardio) code = 'ac';
  const used = {};
  const sessions = [...code].map((letter) => {
    const alt = used[letter] = (used[letter] ?? -1) + 1;
    if (letter === 'a' || letter === 'b') return strength(letter === 'a' ? 0 : 1, alt);
    if (letter === 'm') return { ...circuitDay({ goal, values, limits, week, cycle, back, alt }), basis: BASIS.circuito, purpose: PURPOSE.circuito };
    const run = letter === 'c' ? runs[0] : runs[1] ?? runs[0];
    return alt ? { ...longer(run), basis: run.basis, purpose: run.steps.length > 1 ? run.purpose : PURPOSE.larga } : run;
  });
  return { week, cycle, deload: cycle === 4, focus: WEEK_FOCUS[cycle], starter: !found, sessions };
}

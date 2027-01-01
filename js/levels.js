// Metas por niveles (lógica pura): qué pide cada una, dónde estás y cuánto falta. Fuentes en science.js:
// marines (MCO 6100.13A), SWAT (policía estatal de Georgia), Navy SEAL (MILPERSMAN 1220-410) y, para
// «en forma», CSEP (flexiones), Strand (plancha) y FRIEND (VO2máx pasado a metros con el test de Cooper).
import { e1rm, localDate, working } from './logic.js';
import { predictTime } from './plans.js';
import { PUSH, PLANK, VO2, USMC } from './assess.js';

const DAY = 864e5;
const MILE_15 = 2414, MILES_3 = 4828, YARDS_500 = 457;

export const TIERS = {
  forma: { name: 'En forma', title: 'En forma para tu edad', who: 'Referencias de población general de tu edad y sexo.', entry: 'bien', top: 'excelente', needsWho: true, ids: ['flexiones', 'plancha', 'vo2', 'cooper'] },
  marine: { name: 'Marine', title: 'Marine', who: 'Prueba física del Cuerpo de Marines de EE. UU.', entry: 'aprobar', top: 'la máxima nota', needsWho: true, ids: ['marines'] },
  swat: { name: 'SWAT', title: 'SWAT', who: 'Prueba del equipo SWAT de la policía estatal de Georgia (EE. UU.). No hay un baremo SWAT único: cada cuerpo pone el suyo.', entry: 'el mínimo', top: 'el máximo', needsWho: true, ids: ['swat'] },
  seal: { name: 'Navy SEAL', title: 'Navy SEAL', who: 'Prueba de acceso (PST) de la Marina de EE. UU. Es la puerta de entrada, no el curso.', entry: 'el mínimo', top: 'el nivel alto', needsWho: false, ids: ['seal', 'sealCompetitivo'] },
};

// ---------- Baremos ----------
// Marines por tramos de edad (hasta 20, 21-25… 51 o más). Los máximos de dominadas y carrera están en assess.js.
const MARINE_MIN = {
  pull: { h: [4, 5, 5, 5, 5, 5, 4, 3], m: [1, 3, 4, 3, 3, 2, 2, 2] },
  push: { h: [42, 40, 39, 36, 34, 30, 25, 20], m: [19, 18, 18, 16, 14, 12, 11, 10] },
  run: { h: [1660, 1660, 1680, 1700, 1720, 1760, 1800, 1980], m: [1850, 1850, 1870, 1890, 1910, 1950, 2010, 2160] },
};
const MARINE_PUSH_MAX_M = [42, 48, 50, 46, 43, 41, 40, 38];
const marineBand = (age) => (age <= 20 ? 0 : age >= 51 ? 7 : Math.floor((age - 21) / 5) + 1);
// SWAT de Georgia: [mínimo, máximo] para 20-29, 30-39, 40-49 y 50-59. El salto, en pulgadas.
const SWAT = {
  h: { run: [[738, 642], [771, 678], [833, 709], [895, 802]], push: [[33, 44], [27, 36], [21, 29], [15, 24]], sit1: [[40, 46], [36, 42], [31, 37], [26, 33]],
    bench: [[1.06, 1.26], [0.93, 1.08], [0.84, 0.96], [0.75, 0.87]], jump: [[20.5, 23], [19.5, 22], [16, 18.5], [14, 16.5]] },
  m: { run: [[895, 802], [926, 848], [987, 897], [1044, 965]], push: [[26, 34], [21, 29], [15, 21], [13, 20]], sit1: [[35, 42], [27, 33], [22, 28], [17, 24]],
    bench: [[0.65, 0.77], [0.57, 0.65], [0.52, 0.6], [0.46, 0.53]], jump: [[15.25, 17], [12.5, 15.5], [10, 13], null] },
};

const who = ({ sex, age }) => (sex === 'h' || sex === 'm') && age >= 15 && age <= 90;
const cm = (inches) => Math.round(inches * 2.54);

const TEST = {
  push: { name: 'Flexiones', kind: 'reps', exercise: 'Flexiones', unit: 'flexiones' },
  pull: { name: 'Dominadas', kind: 'reps', exercise: 'Dominadas', unit: 'dominadas' },
  plank: { name: 'Plancha', kind: 'hold', exercise: 'Plancha', unit: 's' },
  sit1: { name: 'Abdominales en 1 minuto', short: 'Abdominales', kind: 'reps', exercise: 'Abdominales en 1 minuto', unit: 'abdominales' },
  sit2: { name: 'Abdominales en 2 minutos', short: 'Abdominales', kind: 'reps', exercise: 'Abdominales en 2 minutos', unit: 'abdominales' },
  run: { name: 'Carrera', kind: 'time', exercise: 'Correr', unit: 's', lower: true },
  cooper: { name: 'Correr 12 minutos', short: 'Carrera', kind: 'meters', exercise: 'Correr 12 minutos', unit: 'm' },
  swim: { name: 'Nadar 457 m', short: 'Nado', kind: 'time', exercise: 'Nadar braza', meters: YARDS_500, unit: 's', lower: true },
  bench: { name: 'Press banca según tu peso', short: 'Banca', kind: 'ratio', exercise: 'Press banca', unit: '× tu peso' },
  jump: { name: 'Salto vertical', short: 'Salto', kind: 'cm', exercise: 'Salto vertical', unit: 'cm' },
};

const item = (id, entry, top, extra = {}) => ({ id, ...TEST[id], short: TEST[id].short ?? TEST[id].name, ...extra, entry, top });

/** Las pruebas de un nivel para esta persona, o [] si falta saber el sexo o la edad. */
export function tierItems(tier, person) {
  const { sex, age } = person;
  if (TIERS[tier].needsWho && !who(person)) return [];
  if (tier === 'seal') {
    return [
      item('swim', 750, 570, { note: 'A braza o de lado.', rival: 'competitivo: 8:00' }),
      item('push', 50, 75, { note: 'En 2 minutos.', rival: 'competitivo: 80 a 100' }),
      item('sit2', 50, 75, { note: 'En 2 minutos.', rival: 'competitivo: 80 a 100' }),
      item('pull', 10, 15, { note: 'Sin límite de tiempo, sin soltarte de la barra.', rival: 'competitivo: 15 a 20' }),
      item('run', 630, 570, { name: 'Correr 2,4 km', meters: MILE_15, rival: 'competitivo: 9 a 10 min' }),
    ];
  }
  if (tier === 'marine') {
    const b = marineBand(age);
    const max = sex === 'h' ? USMC.push.h[b] : MARINE_PUSH_MAX_M[b];
    return [
      item('pull', MARINE_MIN.pull[sex][b], USMC.pull[sex][b], { group: 'upper', note: 'Colgado y sin balanceo.' }),
      item('push', MARINE_MIN.push[sex][b], max, { group: 'upper', note: 'En 2 minutos. Se pueden hacer en vez de dominadas, pero puntúan menos.' }),
      item('plank', 70, 225, { note: 'De antebrazos.' }),
      item('run', MARINE_MIN.run[sex][b], USMC.run[sex][b], { name: 'Correr 4,8 km', meters: MILES_3 }),
    ];
  }
  if (tier === 'swat') {
    const t = SWAT[sex], b = Math.max(0, Math.min(3, Math.floor(age / 10) - 2));
    return [
      item('run', ...t.run[b], { name: 'Correr 2,4 km', meters: MILE_15 }),
      item('push', ...t.push[b], { note: 'Sin límite: pecho casi al suelo y solo se descansa arriba.' }),
      item('sit1', ...t.sit1[b], { note: 'En 1 minuto, con los pies sujetos.' }),
      item('bench', ...t.bench[b], { note: 'Tu máximo a una repetición dividido por tu peso.' }),
      t.jump[b] && item('jump', cm(t.jump[b][0]), cm(t.jump[b][1]), { note: 'Desde parado: lo que subes por encima de tu alcance de pie.' }),
    ].filter(Boolean);
  }
  // En forma: CSEP-PATH por tramos de 10 años; plancha de universitarios; VO2máx por décadas.
  const push = PUSH[sex][age < 20 ? 0 : Math.min(5, Math.floor(age / 10) - 1)];
  const vo2 = VO2[sex][Math.max(0, Math.min(5, Math.floor(age / 10) - 2))];
  const meters = (v) => Math.round((v * 44.73 + 504.9) / 10) * 10;
  return [
    item('push', push[2], push[0], { note: sex === 'm' ? 'Seguidas, con las rodillas apoyadas.' : 'Seguidas, sin parar.' }),
    item('plank', PLANK[sex][3], PLANK[sex][4], { note: 'De antebrazos. Referencia de universitarios.' }),
    item('cooper', meters(vo2[1]), meters(vo2[3]), { note: 'Lo que cubres en 12 minutos.' }),
  ];
}

// ---------- Lo que tienes ----------
const plausibleRun = (meters, seconds) => meters >= 1000 && meters <= 21500 && seconds >= 300 && seconds / meters >= 0.17;
/** Metros que cubrirías en 12 minutos a partir de otra marca (Riegel al revés). */
export const in12 = (meters, seconds) => meters * (720 / seconds) ** (1 / 1.06);

/** Todas las marcas de cada prueba como [{date, value}], en unidades base (la carrera, en metros en 12 min). */
export function attempts({ marks = [], sets = [], runs = [], body = [] }) {
  const out = { push: [], pull: [], plank: [], sit1: [], sit2: [], cooper: [], swim: [], bench: [], jump: [] };
  const own = marks.filter((m) => m.role !== 'goal' && m.date);
  const done = working(sets).filter((s) => s.done_at_utc).map((s) => ({ ...s, date: localDate(s.done_at_utc) }));
  const add = (id, date, value) => { if (value > 0 && Number.isFinite(value)) out[id].push({ date, value }); };

  for (const id of ['push', 'pull', 'sit1', 'sit2']) {
    for (const m of own) if (m.exercise === TEST[id].exercise && m.metric === 'reps' && !m.weight_kg) add(id, m.date, Number(m.reps));
    if (id === 'push' || id === 'pull') for (const s of done) if (s.exercise === TEST[id].exercise && !(s.weight_kg > 0)) add(id, s.date, Number(s.reps));
  }
  for (const m of own) if (m.exercise === 'Plancha' && m.metric === 'hold') add('plank', m.date, Number(m.seconds));
  for (const s of done) if (s.exercise === 'Plancha') add('plank', s.date, Number(s.reps));

  for (const m of own) {
    if (m.metric === 'distance' && m.exercise === 'Correr 12 minutos') add('cooper', m.date, Number(m.meters));
    if (m.metric === 'time' && m.exercise === 'Correr' && plausibleRun(m.meters, m.seconds)) add('cooper', m.date, in12(m.meters, m.seconds));
    if (m.metric === 'time' && m.exercise.startsWith('Nadar') && m.meters >= 100 && m.meters <= 1500) add('swim', m.date, predictTime(m.meters, m.seconds, YARDS_500));
    if (m.metric === 'distance' && m.exercise === 'Salto vertical') add('jump', m.date, Math.round(m.meters * 100));
  }
  for (const r of runs) {
    const date = localDate(r.started_at_utc);
    // En las sesiones guiadas el tiempo incluye andar y descansar: solo cuentan las grabadas o apuntadas.
    if ((r.type === 'run' || r.type === 'treadmill') && r.via !== 'guided' && plausibleRun(r.distance_m, r.duration_s)) add('cooper', date, in12(r.distance_m, r.duration_s));
    if (r.type === 'swim' && r.via !== 'guided' && r.distance_m >= 200 && r.distance_m <= 1500 && r.duration_s > 0) add('swim', date, predictTime(r.distance_m, r.duration_s, YARDS_500));
  }

  const weights = body.filter((b) => b.weight_kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  const weightOn = (date) => (weights.filter((w) => w.date <= date).at(-1) ?? weights[0])?.weight_kg;
  const lifts = [...own.filter((m) => m.exercise === 'Press banca' && m.metric === 'weight'), ...done.filter((s) => s.exercise === 'Press banca' && s.weight_kg > 0)];
  for (const l of lifts) {
    const max = e1rm(l.weight_kg, Number(l.reps), l.rir === '' || l.rir == null ? 0 : Number(l.rir));
    const kg = weightOn(l.date);
    if (max && kg) add('bench', l.date, max / kg);
  }
  return out;
}

/** La marca que vale hoy: la mejor de los últimos 4 meses o, si no hay, la última que exista. */
export function current(list, lower = false, today = localDate()) {
  if (!list.length) return null;
  const better = (a, b) => (lower ? a.value < b.value : a.value > b.value);
  const recent = list.filter((x) => Date.parse(today) - Date.parse(x.date) <= 120 * DAY);
  if (recent.length) return recent.reduce((best, x) => (better(x, best) ? x : best));
  const last = [...list].sort((a, b) => a.date.localeCompare(b.date)).at(-1).date;
  return list.filter((x) => x.date === last).reduce((best, x) => (better(x, best) ? x : best));
}

/** El mejor de cada día, para la gráfica de progreso. */
export function byDay(list, lower = false) {
  const days = new Map();
  for (const x of list) {
    const old = days.get(x.date);
    if (old === undefined || (lower ? x.value < old : x.value > old)) days.set(x.date, x.value);
  }
  return [...days].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
}

// En tiempos, el doble del mejor tiempo es el cero de la barra: así se nota lo que falta.
const fraction = (value, it) => Math.max(0, Math.min(1, it.lower ? (2 * it.top - value) / it.top : value / it.top));
const meets = (value, target, lower) => (lower ? value <= target : value >= target);

/** Cada prueba del nivel con tu marca, lo que falta y el siguiente escalón. */
export function standing(tier, person, data, today = localDate()) {
  const all = attempts(data);
  const items = tierItems(tier, person).map((it) => {
    // La carrera por tiempo sale de los metros en 12 minutos, llevados a la distancia de la prueba.
    const list = it.id === 'run' ? all.cooper.map((x) => ({ date: x.date, value: predictTime(x.value, 720, it.meters) })) : all[it.id];
    const best = current(list, it.lower, today);
    const value = best ? (it.kind === 'ratio' ? Math.round(best.value * 100) / 100 : Math.round(best.value)) : null;
    const state = value === null ? 'none' : meets(value, it.top, it.lower) ? 'top' : meets(value, it.entry, it.lower) ? 'entry' : 'below';
    const target = state === 'below' ? it.entry : it.top;
    const gap = state === 'none' || state === 'top' ? 0 : Math.abs(target - value);
    // Un cuarto de lo que falta: algo que se puede perseguir ya.
    const stepSize = it.kind === 'ratio' ? Math.ceil((gap / 4) * 100) / 100 : Math.max(1, Math.ceil(gap / 4));
    const next = !gap ? null : it.lower ? value - stepSize : Math.round((value + stepSize) * 100) / 100;
    return { ...it, value, date: best?.date ?? null, history: byDay(list, it.lower), state, gap, next,
      done: value === null ? 0 : fraction(value, it), entryAt: fraction(it.entry, it) };
  });

  // En los marines, dominadas o flexiones: cuenta la que mejor lleves.
  const groups = new Map();
  for (const i of items) {
    const key = i.group ?? i.id;
    const old = groups.get(key);
    const rank = (x) => ({ top: 3, entry: 2, below: 1, none: 0 })[x.state] + x.done / 10;
    if (!old || rank(i) > rank(old)) groups.set(key, i);
  }
  const counted = [...groups.values()];
  const known = counted.filter((i) => i.value !== null);
  return {
    items,
    total: counted.length,
    met: counted.filter((i) => i.state === 'entry' || i.state === 'top').length,
    missing: counted.length - known.length,
    percent: known.length ? Math.round((known.reduce((s, i) => s + i.done, 0) / known.length) * 100) : null,
  };
}

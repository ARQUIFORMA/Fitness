// Adaptación a lesiones y molestias (lógica pura). Qué evitar y por qué cambiarlo son criterios
// prudentes de entrenamiento, no un diagnóstico: ante dolor que sigue, hinchazón o fallos, al fisio.
import { EXERCISES, MUSCLE_OF, TIMED } from './data.js';
import { localDate } from './logic.js';

export const AREAS = {
  rodilla_d: 'Rodilla derecha', rodilla_i: 'Rodilla izquierda', espalda: 'Espalda baja', hombro_d: 'Hombro derecho',
  hombro_i: 'Hombro izquierdo', cadera: 'Cadera', tobillo: 'Tobillo', muneca: 'Muñeca', cuello: 'Cuello',
};
export const STATUS = { mol: 'Molestias a veces', op: 'Operado y recuperado', dolor: 'Me duele o se hincha ahora' };
const joint = (area) => area.replace(/_[di]$/, '');

/** "rodilla_d:op,espalda:mol" → [{area, status}] */
export const parseLimits = (text) => String(text ?? '').split(',').map((x) => x.split(':')).filter(([a, s]) => AREAS[a] && STATUS[s]).map(([area, status]) => ({ area, status }));
export const formatLimits = (limits) => limits.map((l) => `${l.area}:${l.status}`).join(',');

const LEGS = ['Sentadilla', 'Sentadilla frontal', 'Sentadilla hack', 'Sentadilla goblet', 'Sentadilla búlgara', 'Sentadilla al aire', 'Zancadas', 'Zancadas con mancuernas', 'Sandbag lunges', 'Step-up'];
const JUMPS = ['Burpee broad jumps', 'Sentadilla con salto', 'Salto desde cajón', 'Saltos a una pierna', 'Salto con rodillas al pecho'];
const HOPS = EXERCISES.filter((e) => e.muscle === 'salto').map((e) => e.name); // con dolor, ninguno
const PRESSES = ['Press banca', 'Press inclinado con barra', 'Press inclinado mancuernas', 'Press plano mancuernas', 'Press de hombros mancuernas', 'Press de hombros en máquina', 'Press de pecho en máquina'];
const PUSHUPS = ['Flexiones', 'Flexiones declinadas', 'Flexiones inclinadas', 'Flexiones diamante'];

// [con molestias u operado, además si duele ahora]
const AVOID = {
  rodilla: [['Sentadilla pistol', ...JUMPS], [...LEGS, ...HOPS, 'Prensa de piernas', 'Extensión de cuádriceps', 'Peso muerto sumo', 'Wall balls', 'Thrusters', 'Sled push', 'Sled pull', 'Burpees']],
  espalda: [['Peso muerto', 'Buenos días', 'Remo con barra', 'Peso muerto sumo'],
    ['Sentadilla', 'Sentadilla frontal', 'Press militar', 'Peso muerto rumano', 'Peso muerto rumano mancuernas', 'Swing con kettlebell', 'Russian twist', 'Rueda abdominal', 'Crunch', 'Crunch en polea', 'Sandbag lunges', 'Sled pull', 'Thrusters', 'Burpees', 'Superman', 'Farmers carry', ...JUMPS, ...HOPS]],
  hombro: [['Fondos en paralelas', 'Fondos en banco', 'Press militar', 'Flexiones pica', 'Press Arnold', 'Elevaciones frontales'],
    [...PRESSES, ...PUSHUPS, 'Aperturas con mancuernas', 'Cruce de poleas', 'Pec deck', 'Dominadas', 'Jalón al pecho', 'Elevaciones laterales', 'Elevaciones laterales en polea', 'Wall balls', 'Thrusters', 'Burpees', 'Burpee broad jumps']],
  cadera: [['Sentadilla pistol', 'Peso muerto sumo', ...JUMPS], [...LEGS, ...HOPS, 'Peso muerto', 'Peso muerto rumano', 'Hip thrust', 'Wall balls', 'Thrusters', 'Burpees']],
  tobillo: [['Sentadilla pistol', 'Burpees', ...JUMPS], [...HOPS, 'Zancadas', 'Zancadas con mancuernas', 'Sandbag lunges', 'Step-up', 'Elevación de talones', 'Elevación de talones a una pierna', 'Elevación de talones sentado', 'Sled push', 'Sled pull', 'Wall balls']],
  muneca: [['Flexiones diamante', 'Flexiones declinadas', 'Fondos en banco', 'Rueda abdominal', 'Burpees', 'Burpee broad jumps'],
    ['Flexiones', 'Flexiones inclinadas', 'Flexiones pica', 'Press banca', 'Press militar', 'Curl con barra', 'Press francés', 'Thrusters', 'Wall balls']],
  cuello: [['Buenos días', 'Sentadilla'], ['Press militar', 'Crunch', 'Crunch en polea', 'Russian twist', 'Wall balls', 'Thrusters', 'Sentadilla frontal']],
};

// Sustitutos por músculo, del más fácil de controlar al menos.
const FALLBACK = {
  pecho: ['Press de pecho en máquina', 'Press plano mancuernas', 'Flexiones inclinadas', 'Pec deck'],
  espalda: ['Remo en máquina', 'Remo con mancuerna', 'Jalón al pecho', 'Remo en polea', 'Remo con banda', 'Remo invertido'],
  hombro: ['Face pull', 'Pájaros', 'Elevaciones laterales', 'Press de hombros en máquina'],
  biceps: ['Curl en polea', 'Curl martillo', 'Curl con banda'],
  triceps: ['Extensión de tríceps', 'Patada de tríceps', 'Press cerrado'],
  cuadriceps: ['Prensa de piernas', 'Sentadilla goblet', 'Sentadilla al aire'],
  femoral: ['Curl femoral', 'Peso muerto rumano mancuernas', 'Puente de glúteo'],
  gluteo: ['Puente de glúteo', 'Hip thrust', 'Abducción en máquina'],
  gemelo: ['Elevación de talones sentado', 'Elevación de talones'],
  core: ['Dead bug', 'Plancha', 'Press Pallof', 'Plancha lateral'],
  total: ['Puente de glúteo', 'Remo en máquina', 'Farmers carry', 'Plancha'],
};
const LAST_RESORT = ['Puente de glúteo', 'Dead bug', 'Plancha', 'Remo en máquina'];
const EQUIPMENT_OF = Object.fromEntries(EXERCISES.map((e) => [e.name, e.equipment]));

const avoided = (limit) => {
  const [careful, hurting] = AVOID[joint(limit.area)];
  return limit.status === 'dolor' ? [...careful, ...hurting] : careful;
};
/** Lesión que desaconseja el ejercicio, o null si no hay ninguna. */
export const limitFor = (exercise, limits) => limits.find((l) => avoided(l).includes(exercise)) ?? null;

/** Necesitan una barra fija o paralelas. */
const BAR = ['Dominadas', 'Elevación de piernas colgado', 'Fondos en paralelas'];

/** Con gimnasio (o sin indicar) vale todo; si no, peso corporal, bandas y lo que haya en tus lugares. */
export function available(name, equipment) {
  const owned = String(equipment ?? '').split(',').filter(Boolean);
  if (!owned.length || owned.includes('gimnasio')) return true;
  const kind = EQUIPMENT_OF[name] ?? 'peso';
  if (BAR.includes(name)) return owned.includes('barrafija');
  if (kind === 'kettlebell' && owned.includes('mancuernas')) return true; // una mancuerna hace el mismo papel
  return kind === 'peso' || kind === 'banda' || owned.includes(kind) || (kind === 'polea' && owned.includes('maquina'));
}

/** Cambia lo que no se puede hacer con este material por algo del mismo músculo. */
export function fitPlace(items, equipment, limits = []) {
  const used = new Set(items.map((i) => i.exercise));
  return items.flatMap((item) => {
    if (available(item.exercise, equipment)) return [item];
    const muscle = MUSCLE_OF[item.exercise];
    const ok = (name) => !used.has(name) && MUSCLE_OF[name] !== 'salto' && !limitFor(name, limits) && available(name, equipment);
    const exercise = (FALLBACK[muscle] ?? []).find(ok) ?? EXERCISES.find((e) => e.muscle === muscle && ok(e.name))?.name ?? LAST_RESORT.find(ok);
    if (!exercise) return [];
    used.add(exercise);
    return [{
      exercise, rest: item.rest, sets: item.sets, reps: TIMED.has(exercise) ? 30 : TIMED.has(item.exercise) ? 10 : item.reps,
      tip: `En lugar de ${item.exercise} (aquí no hay material)`,
    }];
  });
}

/**
 * Cambia lo desaconsejado por algo seguro del mismo grupo. Cada cambio lleva `tip` con el motivo;
 * si no hay ninguna alternativa, el ejercicio se quita.
 */
export function adaptItems(items, limits, equipment = '') {
  if (!limits.length) return items;
  const used = new Set(items.map((i) => i.exercise));
  return items.flatMap((item) => {
    const limit = limitFor(item.exercise, limits);
    if (!limit) return [item];
    if (MUSCLE_OF[item.exercise] === 'salto') return []; // un salto no se cambia por otra cosa: se quita
    const ok = (name) => !used.has(name) && !limitFor(name, limits) && available(name, equipment);
    const exercise = (FALLBACK[MUSCLE_OF[item.exercise]] ?? []).find(ok) ?? LAST_RESORT.find(ok);
    if (!exercise) return [];
    used.add(exercise);
    const work = item.detail?.filter((d) => !d.warmup); // series con kilos calculados para el ejercicio que se quita
    const reps = work?.[0]?.reps ?? item.reps;
    return [{
      exercise, rest: item.rest, sets: work?.length ?? item.sets,
      reps: TIMED.has(exercise) ? 30 : TIMED.has(item.exercise) ? 10 : reps && Math.max(reps, 8),
      tip: `En lugar de ${item.exercise} (${AREAS[limit.area].toLowerCase()})`,
    }];
  });
}

// Movimientos de los circuitos guiados, que no están en el catálogo.
const MOVES = {
  rodilla: { 'Sentadilla con salto': 'Puente de glúteo', Burpees: 'Plancha', 'Burpees con salto largo': 'Escaladores', 'Zancadas alternas': 'Puente de glúteo', 'Zancadas inversas': 'Puente de glúteo', 'Zancadas caminando': 'Puente de glúteo' },
  tobillo: { 'Sentadilla con salto': 'Puente de glúteo', Burpees: 'Plancha', 'Burpees con salto largo': 'Plancha' },
  cadera: { 'Sentadilla con salto': 'Plancha', 'Burpees con salto largo': 'Plancha' },
  muneca: { Burpees: 'Sentadilla al aire', 'Burpees con salto largo': 'Sentadilla al aire' },
  hombro: { Burpees: 'Sentadilla al aire', 'Burpees con salto largo': 'Sentadilla al aire' },
  espalda: { Burpees: 'Dead bug', 'Burpees con salto largo': 'Dead bug', Superman: 'Dead bug', 'Russian twist': 'Plancha' },
};
export const adaptMove = (move, limits) => limits.reduce((m, l) => MOVES[joint(l.area)]?.[m] ?? m, move);

// ---------- Dolor ----------
/** Semáforo de dolor de 0 a 10, inspirado en el modelo de control del dolor (estudiado en tendón de Aquiles). */
export const painLevel = (pain) => (pain <= 2 ? 'ok' : pain <= 5 ? 'ojo' : 'para');
export const PAIN_TEXT = {
  ok: 'Bien: sigue con el plan.',
  ojo: 'Vale si mañana ha vuelto a lo normal. No subas carga todavía.',
  para: 'Demasiado: hoy se quita lo que carga esa zona. Si sigue, se hincha o falla, ve al fisio.',
};

/** Lesiones del perfil, endurecidas por el dolor apuntado en los últimos dos días. */
export function currentLimits(profile, checks = [], today = localDate()) {
  const since = localDate(new Date(Date.parse(`${today}T12:00`) - 864e5));
  const latest = {};
  for (const c of [...checks].sort((a, b) => a.date.localeCompare(b.date))) {
    if (c.area && c.date >= since && c.date <= today && Number.isFinite(c.pain)) latest[c.area] = c.pain;
  }
  const limits = parseLimits(profile.limits).map((l) => (latest[l.area] >= 6 ? { ...l, status: 'dolor' } : l));
  for (const [area, pain] of Object.entries(latest)) {
    if (pain >= 6 && AREAS[area] && !limits.some((l) => l.area === area)) limits.push({ area, status: 'dolor' });
  }
  return limits;
}

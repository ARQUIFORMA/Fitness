// Ajustes de una sesión (lógica pura): poco tiempo, flojo, otro sitio, cambios a mano y lugares de entreno.
import { MUSCLE_OF, TIMED, circuitSteps } from './data.js';
import { adaptItems, adaptMove, fitPlace } from './adapt.js';
import { localDate } from './logic.js';

// ---------- Lugares ----------
export const GEAR = {
  barrafija: 'Barra de dominadas o paralelas', mancuernas: 'Mancuernas', kettlebell: 'Pesa rusa', banda: 'Bandas',
  barra: 'Barra y discos', maquina: 'Máquinas y poleas', pista: 'Sitio para correr', piscina: 'Piscina',
};
const BUILTIN = [['gimnasio', 'Gimnasio completo'], ['casa', 'Casa'], ['pista', 'Pista o calle'], ['piscina', 'Piscina']];

/** Los lugares del perfil: {id, n (nombre), on, g (material)}. */
export function parsePlaces(profile) {
  const owned = String(profile.equipment ?? '').split(',');
  try {
    const list = JSON.parse(profile.places);
    if (Array.isArray(list) && list.length) {
      return list.filter((p) => p && typeof p.n === 'string' && p.n).map((p) => ({ id: String(p.id ?? ''), n: p.n.slice(0, 40), on: !!p.on, g: (Array.isArray(p.g) ? p.g : []).filter((x) => GEAR[x]) }));
    }
  } catch { /* aún no hay lista propia */ }
  return BUILTIN.map(([id, n]) => ({ id, n, on: owned.includes(id), g: [] }));
}

export const placeGear = (place) => (place.id === 'gimnasio' ? ['gimnasio'] : [place.id || 'casa', ...place.g.filter((x) => GEAR[x])]);

/** Lo que se guarda en el perfil: la lista y el material de los lugares marcados. */
export const placesProfile = (list) => ({
  places: JSON.stringify(list),
  equipment: [...new Set(list.filter((p) => p.on).flatMap(placeGear))].join(',').slice(0, 100),
});

// ---------- Tiempos ----------
/** "1:30" o "90" → segundos. `unit` dice qué es un número suelto. */
export function parseDuration(text, unit = 's') {
  const m = /^\s*(\d{1,3})(?::([0-5]\d))?\s*$/.exec(String(text));
  if (!m) return null;
  return m[2] === undefined ? Number(m[1]) * (unit === 'min' ? 60 : 1) : Number(m[1]) * 60 + Number(m[2]);
}

export const asItem = (i) => (Array.isArray(i) ? { exercise: i[0], sets: i[1], reps: i[2] } : i);
const total = (steps) => steps.reduce((s, x) => s + x.seconds, 0);
const working = (item) => item.detail?.filter((d) => !d.warmup);

/** Minutos aproximados que ocupa. */
export function minutesOf(session) {
  if (session.steps) return Math.round(total(session.steps) / 60);
  const work = (i) => (TIMED.has(i.exercise) ? i.reps : (i.reps || 10) * 3);
  return Math.round((session.items ?? []).map(asItem).reduce((s, i) => s + (working(i)?.length || i.sets) * (work(i) + (i.rest ?? 90)) + 60, 0) / 60);
}

// ---------- Versiones ----------
const withSets = (item, sets) => ({ ...item, sets, ...(item.detail && { detail: working(item).slice(0, sets) }) });

function shortSteps(steps, limit) {
  if (total(steps) <= limit) return steps;
  if (steps.length === 1) return [{ ...steps[0], seconds: limit }];
  if (steps.some((s) => s.exercise)) { // circuito: los primeros tramos que caben
    const out = [];
    for (const s of steps) {
      if (out.length > 2 && total(out) + s.seconds > limit) break;
      out.push(s);
    }
    while (out.length && !out.at(-1).exercise) out.pop();
    return out;
  }
  const warm = /^(Calentamiento|Recupera caminando rápido)/.test(steps[0].label) ? [{ ...steps[0], seconds: Math.min(300, steps[0].seconds) }] : [];
  const cool = /^Vuelta/.test(steps.at(-1).label) ? [{ ...steps.at(-1), seconds: Math.min(120, steps.at(-1).seconds) }] : [];
  const mid = steps.slice(warm.length, steps.length - cool.length);
  const room = limit - total(warm) - total(cool);
  if (mid.length === 1) return [...warm, { ...mid[0], seconds: Math.max(300, room) }, ...cool];
  const kept = [];
  for (let i = 0; i < mid.length; i += 2) {
    const pair = mid.slice(i, i + 2);
    if (kept.length && total(kept) + total(pair) > room) break;
    kept.push(...pair);
  }
  const count = kept.filter((s) => / de \d+/.test(s.label)).length;
  let n = 0;
  return [...warm, ...kept.map((s) => (/ de \d+/.test(s.label) ? { ...s, label: s.label.replace(/\d+ de \d+/, `${++n} de ${count}`) } : s)), ...cool];
}

/** La misma sesión en menos tiempo: se quedan los ejercicios principales, con menos series y descanso. */
export function shortVersion(session, minutes) {
  const title = `${session.title} (${minutes} min)`;
  if (session.steps) return { ...session, title, steps: shortSteps(session.steps, minutes * 60) };
  if (!session.items) return session;
  let items = session.items.map(asItem).filter((i) => MUSCLE_OF[i.exercise] !== 'salto')
    .map((i) => withSets({ ...i, rest: Math.min(i.rest ?? 90, 60) }, Math.min(working(i)?.length || i.sets, 3)));
  const long = () => minutesOf({ items }) > minutes;
  while (long() && items.length > 3) items.pop();
  while (long() && items.some((i) => i.sets > 2)) items = items.map((i) => withSets(i, Math.max(2, i.sets - 1)));
  while (long() && items.length > 2) items.pop();
  return { ...session, title, items };
}

/** Día flojo: los mismos movimientos con menos volumen y sin saltos ni series fuertes. */
export function lightVersion(session, tag = 'suave') {
  const title = `${session.title} (${tag})`;
  if (session.items) {
    const items = session.items.map(asItem).filter((i) => MUSCLE_OF[i.exercise] !== 'salto')
      .map((i) => withSets({ ...i, tip: 'Deja 3 o 4 repeticiones sin hacer.' }, Math.max(2, (working(i)?.length || i.sets) - 1)));
    return { ...session, title, items };
  }
  if (!session.steps) return session;
  if (session.steps.some((s) => s.exercise)) return { ...session, title, steps: shortSteps(session.steps, Math.round(total(session.steps) * 0.65)) };
  const walk = session.steps.some((s) => /Camina/.test(s.label));
  return { ...session, title, steps: [{ label: walk ? 'Camina cómodo' : 'Muy suave, que puedas hablar', seconds: Math.max(600, Math.round(total(session.steps) * 0.65 / 60) * 60) }] };
}

/** Lo elegido solo para hoy: {place, short, light, easy}. */
export function applyVariant(session, variant, profile, limits = []) {
  if (!variant) return session;
  let out = session;
  const place = variant.place && parsePlaces(profile).find((p) => p.n === variant.place);
  if (place && out.items) out = { ...out, items: fitPlace(out.items.map(asItem), placeGear(place).join(','), limits) };
  if (variant.short) out = shortVersion(out, variant.short);
  if (variant.light) out = lightVersion(out);
  if (variant.easy) out = lightVersion(out, 'prueba suave');
  return out;
}

// ---------- Cambios a mano ----------
// El número de series puede cambiar de una semana a otra; su duración distingue formatos (2 min, 3 min…).
export const editKey = (session) => `${session.type ?? ''}|${session.title.replace(/^Saltos y fuerza/, 'Fuerza').replace(/\d+(?= ×)/g, '#')}`;
export const blockKey = (label) => label.replace(/\d+/g, '#');

export function readEdits(profile) {
  try {
    const value = JSON.parse(profile.plan_edits);
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Texto nuevo de `plan_edits` con un cambio puesto (o quitado si `edit` es null). Lo de días pasados se borra. */
export function writeEdit(profile, key, edit, today = localDate()) {
  const edits = Object.fromEntries(Object.entries(readEdits(profile)).filter(([k]) => k !== key && (!/^\d{4}-/.test(k) || k.slice(0, 10) >= today)));
  if (edit) edits[key] = edit;
  let text = JSON.stringify(edits);
  while (text.length > 8000 && Object.keys(edits).length > 1) {
    delete edits[Object.keys(edits)[0]];
    text = JSON.stringify(edits);
  }
  return text;
}

/** El cambio que toca: el de ese día manda sobre el de siempre. */
export function editFor(profile, session, date = localDate()) {
  const edits = readEdits(profile);
  return edits[`${date}|${editKey(session)}`] ?? edits[editKey(session)] ?? null;
}

/** Aplica un cambio guardado. El dolor de hoy sigue mandando por encima. */
export function applyEdit(session, edit, limits = [], equipment = '') {
  if (!edit) return session;
  if (edit.i && session.items) {
    const jumps = session.items.map(asItem).filter((i) => MUSCLE_OF[i.exercise] === 'salto');
    const items = edit.i.map(([exercise, sets, reps, rest]) => ({ exercise, sets, reps, rest }));
    return { ...session, edited: true, items: [...jumps, ...adaptItems(items, limits, equipment)] };
  }
  if (edit.c && session.steps) {
    const [rounds, work, rest, ...list] = edit.c;
    const moves = list.map((m) => adaptMove(m, limits));
    const steps = circuitSteps({ rounds, work, rest, moves });
    return { ...session, edited: true, rounds, work, rest, moves, steps, minutes: Math.round(total(steps) / 60) };
  }
  if (edit.t && session.steps) {
    const steps = session.steps.map((s) => ({ ...s, seconds: edit.t[blockKey(s.label)] ?? s.seconds }));
    return { ...session, edited: true, steps, minutes: Math.round(total(steps) / 60) };
  }
  return session;
}

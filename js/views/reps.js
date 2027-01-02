// Apuntar lo hecho en una sesión guiada: repeticiones (o segundos) por ejercicio y ronda.
import { add, h, toast, empty, shortDate } from '../ui.js';
import { localDate } from '../logic.js';
import { TIMED, CIRCUITS } from '../data.js';
import { adaptMove, currentLimits } from '../adapt.js';
import { pickExercise } from './workout.js';
import { named } from './howto.js';

const DISMISSED = 'fitness.noreps';
const unitName = (exercise) => (TIMED.has(exercise) ? 'Segundos' : 'Repeticiones');
const numeric = (attrs) => h('input', { inputmode: 'numeric', autocomplete: 'off', ...attrs });

export const badRecord = (records) => records.some((r) => r.value !== '' && !(/^\d{1,3}$/.test(r.value) && Number(r.value) <= 500));

/** Casilla grande con − y +. `hint` es lo que hiciste la ronda anterior: el primer toque lo copia. */
export function stepper(record, hint = '') {
  const input = numeric({ id: 'rec-value', value: record.value, placeholder: hint, 'aria-label': `${unitName(record.exercise)} de ${record.exercise}`, oninput: () => { record.value = input.value.trim(); } });
  const bump = (by) => () => {
    const next = input.value === '' ? Number(hint) || Math.max(0, by) : (Number(input.value) || 0) + by;
    input.value = record.value = String(Math.min(500, Math.max(0, next)));
  };
  return h('div', { class: 'stepper' },
    h('button', { type: 'button', 'aria-label': 'Uno menos', onclick: bump(-1) }, '−'), input,
    h('button', { type: 'button', 'aria-label': 'Uno más', id: 'rec-more', onclick: bump(1) }, '+'));
}

/** Lista editable: un bloque por ejercicio con una casilla por ronda. Modifica `records`. */
export function editor(ctx, records) {
  const box = h('div', { class: 'view', id: 'record' });
  const paint = () => {
    const groups = new Map();
    for (const r of records) groups.set(r.exercise, [...(groups.get(r.exercise) ?? []), r]);
    box.replaceChildren(...[...groups].map(([exercise, list]) => h('section', { class: 'block', 'data-record': exercise },
      h('div', { class: 'title-row' }, h('h3', {}, named(ctx, exercise)), h('button', { type: 'button', onclick: () => change(exercise, list) }, 'Cambiar')),
      h('p', { class: 'muted small' }, list.length > 1 ? `${unitName(exercise)} en cada ronda` : unitName(exercise)),
      h('div', { class: 'rounds' }, list.map((r, i) => {
        const input = numeric({ value: r.value, 'aria-label': `${exercise}, ronda ${i + 1}`, oninput: () => { r.value = input.value.trim(); } });
        return input;
      })))),
    h('button', { type: 'button', class: 'wide', id: 'record-add', onclick: () => pickExercise(ctx, (name) => { records.push({ exercise: name, value: '', at: new Date().toISOString() }); paint(); }) }, 'Añadir ejercicio'));
  };
  const change = (exercise, list) => pickExercise(ctx, (name) => { for (const r of list) r.exercise = name; paint(); }, { title: 'Cambiar ejercicio', like: exercise });
  paint();
  return box;
}

/** Guarda como series de la sesión lo apuntado; las casillas vacías no cuentan. */
export async function saveRecords(ctx, sessionId, records) {
  const count = {};
  for (const r of records) {
    const reps = Number(r.value);
    if (!(reps > 0)) continue;
    count[r.exercise] = (count[r.exercise] ?? 0) + 1;
    await ctx.save('sets', { session_id: sessionId, exercise: r.exercise, set_index: Math.min(100, count[r.exercise]), reps, weight_kg: 0, status: 'done', done_at_utc: r.at });
  }
}

const isGuided = (title = '') => CIRCUITS.some((c) => c.name === title) || /^(AMRAP|EMOM|Intervalos|Circuito:) /.test(title);

/** Aviso en la portada: una sesión de hoy o de ayer guardada sin ninguna repetición. */
export function recordCard(ctx, sessions, sets) {
  const since = localDate(new Date(Date.now() - 864e5));
  const counted = new Set(sets.map((s) => s.session_id));
  const session = sessions.filter((s) => s.kind === 'home' && isGuided(s.title) && !counted.has(s.id) && localDate(s.started_at_utc) >= since && localStorage.getItem(DISMISSED) !== s.id)
    .sort((a, b) => b.started_at_utc.localeCompare(a.started_at_utc))[0];
  if (!session) return null;
  const card = h('section', { class: 'block tagged k-home', id: 'record-card' });
  add(card, h('h3', {}, 'Apunta lo que hiciste'), h('p', { class: 'muted' }, `«${session.title}» está guardada sin repeticiones.`),
    h('div', { class: 'buttons' },
      h('button', { type: 'button', class: 'solid k-home', id: 'record-open', onclick: () => ctx.go('reps', { id: session.id }) }, 'Apuntar'),
      h('button', { type: 'button', onclick: () => { localStorage.setItem(DISMISSED, session.id); card.remove(); } }, 'No hace falta')));
  return card;
}

/** Apuntar después las repeticiones de una sesión ya guardada. */
export async function render(root, ctx) {
  const [sessions, sets, checks] = await Promise.all(['sessions', 'sets', 'checks'].map((t) => ctx.list(t)));
  const session = sessions.find((s) => s.id === ctx.params.id);
  if (!session || sets.some((s) => s.session_id === session.id)) {
    add(root, empty('No hay nada pendiente de apuntar.'), h('button', { class: 'primary', onclick: () => ctx.go('home') }, 'Volver'));
    return;
  }
  const limits = currentLimits(ctx.user.profile ?? {}, checks);
  const circuit = CIRCUITS.find((c) => c.name === session.title || session.title?.startsWith(`Circuito: ${c.name}`));
  const at = new Date(Date.parse(session.started_at_utc) + (session.duration_s || 0) * 1000).toISOString();
  const records = circuit ? Array.from({ length: circuit.rounds }, () => circuit.moves).flat().map((m) => ({ exercise: adaptMove(m, limits), value: '', at })) : [];
  const save = async (e) => {
    if (badRecord(records)) return toast('Revisa los números: de 0 a 500');
    if (!records.some((r) => Number(r.value) > 0)) return toast('Apunta al menos uno');
    e.target.disabled = true;
    await saveRecords(ctx, session.id, records);
    ctx.go('progress', { tab: 'history' });
    toast('Apuntado en tu historial');
  };
  add(root, h('h2', {}, session.title), h('p', { class: 'muted' }, `${shortDate(session.started_at_utc)}. Deja en blanco lo que no recuerdes.`),
    editor(ctx, records), h('button', { class: 'primary k-home', id: 'save-record', onclick: save }, 'Guardar'));
}

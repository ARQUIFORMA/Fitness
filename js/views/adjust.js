// Ajustar la sesión de hoy (poco tiempo, flojo, enfermo, molestia, otro sitio) y editarla a mano.
import { add, h, sheet, closeSheet, toast, chips, field, options, empty } from '../ui.js';
import { addDays } from '../stats.js';
import { sickDays } from '../schedule.js';
import { localDate } from '../logic.js';
import { TIMED, MUSCLE_OF } from '../data.js';
import { AREAS, adaptItems, currentLimits } from '../adapt.js';
import { applyEdit, applyVariant, editFor, editKey, writeEdit, blockKey, parseDuration, parsePlaces, asItem, minutesOf } from '../adjust.js';
import { why } from '../science.js';
import { launch, pickExercise } from './workout.js';
import { named } from './howto.js';
import { saveProfile } from './profile.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const variantFor = (ctx, date = localDate()) => { const v = ctx.load('today'); return v?.date === date ? v : null; };

/** La sesión tal como toca hacerla ese día: tus cambios, las molestias y lo elegido para hoy. */
export function prepare(ctx, session, checks, date = localDate()) {
  const p = ctx.user.profile ?? {};
  const limits = currentLimits(p, checks, date);
  let out = applyEdit(session, editFor(p, session, date), limits, p.equipment);
  if (out.items && limits.length) out = { ...out, items: adaptItems(out.items.map(asItem), limits, p.equipment) };
  if (out.steps && !out.moves && limits.some((l) => /^(rodilla|cadera|tobillo)/.test(l.area) && l.status === 'dolor') && !/^(Bici|Natación|Caminata)/.test(out.title)) {
    const seconds = Math.min(1800, out.steps.reduce((s, x) => s + x.seconds, 0));
    out = { ...out, title: 'Bici suave (por el dolor)', steps: [{ label: 'Pedalea a ritmo cómodo', seconds }] };
  }
  let variant = date === localDate() ? variantFor(ctx, date) : null;
  // Los dos días después de estar enfermo se vuelve probando suave.
  const back = !variant && date === localDate() && [...sickDays(checks)].some((d) => d < date && d >= addDays(date, -2));
  if (back) variant = { date, easy: true, back: true };
  return { session: applyVariant(out, variant, p, limits), variant };
}

/** Resumen de una sesión en una línea por parte, para saber qué toca sin abrir nada. */
export function preview(session) {
  if (session.items) {
    return session.items.map(asItem).map((i) => `${i.exercise} ${i.detail?.filter((d) => !d.warmup).length || i.sets}×${TIMED.has(i.exercise) ? `${i.reps} s` : i.reps}`);
  }
  if (session.moves) return [`${session.rounds} rondas, ${session.work} s de trabajo y ${session.rest} s de descanso`, session.moves.join(', ')];
  if (!session.steps) return [];
  const groups = new Map();
  for (const s of session.steps) {
    const key = blockKey(s.label);
    const g = groups.get(key) ?? { n: 0, seconds: s.seconds, label: s.label.replace(/ \d+ de \d+/, '') };
    g.n++;
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => `${g.n > 1 ? `${g.n} × ` : ''}${g.label} ${clock(g.seconds)}`);
}

/** Panel «Ajustar a hoy». */
export function todaySheet(ctx, { session, shown, launchKind, variant }) {
  const date = localDate();
  const set = (changes, message) => {
    ctx.keep('today', { ...variantFor(ctx, date), ...changes, date });
    closeSheet();
    ctx.render();
    if (message) toast(message);
  };
  const places = parsePlaces(ctx.user.profile ?? {});
  const adjustable = !!(session.items || session.steps); // los simulacros y listas no se recortan
  const option = (title, ...content) => h('section', { class: 'block' }, h('h3', {}, title), content);
  const restToday = async (message) => {
    await ctx.save('checks', { date, note: 'enfermo' });
    ctx.keep('today', null);
    closeSheet();
    ctx.render();
    toast(message);
  };
  const sick = () => sheet('Estoy enfermo',
    h('p', {}, '¿Tienes fiebre, escalofríos, mucho cansancio, dolores musculares, falta de aire, dolor en el pecho, mareo, tos fuerte o dolor de cabeza intenso?'),
    h('button', { type: 'button', class: 'wide', id: 'sick-bad', onclick: () => restToday('Hoy no se entrena. Consulta a un médico.') }, 'Sí, algo de eso'),
    h('p', {}, 'Si es leve (mocos, garganta): vida normal. Cuando casi no lo notes, prueba suave al 60–70 % y para si empeoras.'),
    h('button', { type: 'button', class: 'wide', id: 'sick-easy', onclick: () => set({ easy: true, normal: false }) }, 'Leve: prueba suave'),
    h('button', { type: 'button', class: 'wide', id: 'sick-rest', onclick: () => restToday('Descansa. Este día no hay que recuperarlo.') }, 'Hoy descanso'),
    why(['infeccion'], 'Orienta, no sustituye al médico.'));
  const pain = () => {
    const area = h('select', { id: 'pain-area' }, options(Object.entries(AREAS)));
    const save = async (level) => {
      const { _status, ...old } = (await ctx.list('checks')).find((c) => c.date === date && c.area === area.value) ?? {};
      await ctx.save('checks', { ...old, date, area: area.value, pain: level });
      if (level < 6) return set({ light: true, normal: false }, 'Hoy en suave. Si un ejercicio te duele, cámbialo o sáltalo.');
      closeSheet();
      ctx.render();
      toast('Quitado lo que carga esa zona. Si sigue o se hincha, al fisio.');
    };
    sheet('Me molesta algo', field('¿Dónde?', area),
      h('button', { type: 'button', class: 'wide', id: 'pain-some', onclick: () => save(4) }, 'Molesta un poco'),
      h('button', { type: 'button', class: 'wide', id: 'pain-bad', onclick: () => save(7) }, 'Duele o está hinchado'),
      why(['dolor']));
  };
  sheet('Ajustar a hoy',
    h('p', { class: 'muted' }, `Sesión: ${shown.title}, unos ${minutesOf(shown)} min. El objetivo se mantiene.`),
    adjustable && option('Tengo poco tiempo', h('div', { id: 'short' }, chips([[15, '15 min'], [20, '20 min'], [30, '30 min']], variant?.short, (n) => set({ short: n, normal: false }, 'Versión corta: lo principal primero'), 'Minutos que tienes'))),
    adjustable && option('Estoy flojo o he dormido mal', h('button', { type: 'button', class: 'wide', id: 'light', onclick: () => set({ light: true, normal: false }, 'Versión suave: sigues sumando') }, 'Hacer versión suave')),
    places.length > 1 && option('Hoy entreno en', h('div', { id: 'where' }, chips(places.map((p) => [p.n, p.n]), variant?.place, (n) => set({ place: n, normal: false }, `Adaptado a: ${n}`), 'Lugar'))),
    h('button', { type: 'button', class: 'wide', id: 'sick', onclick: sick }, 'Estoy enfermo'),
    h('button', { type: 'button', class: 'wide', id: 'sore', onclick: pain }, 'Me molesta algo'),
    adjustable && h('button', { type: 'button', class: 'wide', onclick: () => { closeSheet(); ctx.go('adjust', { session, date, kind: launchKind }); } }, 'Cambiar series, reps o minutos'),
    variant && !variant.normal && h('button', { type: 'button', class: 'wide', id: 'variant-clear', onclick: () => { ctx.keep('today', { date, normal: true }); closeSheet(); ctx.render(); } }, 'Volver al plan normal'));
}

/** Editor de una sesión: series, reps o segundos, descansos y bloques de tiempo. */
export async function render(root, ctx) {
  const { session, date = localDate(), kind = 'run' } = ctx.params;
  if (!session) {
    add(root, empty('Elige una sesión en Hoy o en el calendario.'), h('button', { class: 'primary', onclick: () => ctx.go('home') }, 'Volver'));
    return;
  }
  const profile = ctx.user.profile ?? {};
  const limits = currentLimits(profile, await ctx.list('checks'), date);
  const saved = editFor(profile, session, date);
  const current = applyEdit(session, saved, limits, profile.equipment);
  const circuit = !!current.moves;
  const strength = !!current.items;
  const number = (value, label, attrs = {}) => h('input', { inputmode: 'numeric', autocomplete: 'off', value: String(value), 'aria-label': label, ...attrs });
  const cell = (label, input) => h('label', {}, h('small', {}, label), input);
  const body = h('div', { class: 'view', id: 'editor' });
  let read; // () => cambio a guardar, o null si hay algo mal escrito

  if (strength) {
    const draft = current.items.map(asItem).filter((i) => MUSCLE_OF[i.exercise] !== 'salto')
      .map((i) => ({ exercise: i.exercise, sets: String(i.detail?.filter((d) => !d.warmup).length || i.sets), reps: String(i.reps), rest: clock(i.rest ?? 90) }));
    const paint = () => {
      body.replaceChildren(...draft.map((d, n) => {
        const bind = (key, input) => { input.addEventListener('input', () => { d[key] = input.value.trim(); }); return input; };
        return h('section', { class: 'block', 'data-item': d.exercise },
          h('div', { class: 'title-row' }, h('h3', {}, named(ctx, d.exercise)),
            h('button', { type: 'button', onclick: () => pickExercise(ctx, (name) => { d.exercise = name; paint(); }, { title: 'Cambiar ejercicio', like: d.exercise }) }, 'Cambiar')),
          h('div', { class: 'edit-grid' },
            cell('Series', bind('sets', number(d.sets, `Series de ${d.exercise}`, { class: 'sets' }))),
            cell(TIMED.has(d.exercise) ? 'Segundos' : 'Reps', bind('reps', number(d.reps, `${TIMED.has(d.exercise) ? 'Segundos' : 'Repeticiones'} de ${d.exercise}`, { class: 'reps' }))),
            cell('Descanso', bind('rest', number(d.rest, `Descanso de ${d.exercise}`, { class: 'rest', inputmode: 'text' })))),
          h('button', { type: 'button', class: 'why', onclick: () => { draft.splice(n, 1); paint(); } }, 'Quitar'));
      }), h('button', { type: 'button', class: 'wide', id: 'edit-add', onclick: () => pickExercise(ctx, (name) => { draft.push({ exercise: name, sets: '3', reps: TIMED.has(name) ? '30' : '10', rest: '1:30' }); paint(); }) }, 'Añadir ejercicio'));
    };
    paint();
    read = () => {
      const items = draft.map((d) => [d.exercise, Number(d.sets), TIMED.has(d.exercise) ? parseDuration(d.reps) : Number(d.reps), parseDuration(d.rest)]);
      const ok = items.length && items.every(([, s, r, p]) => Number.isInteger(s) && s >= 1 && s <= 10 && Number.isInteger(r) && r >= 1 && r <= 500 && p !== null && p <= 600);
      return ok ? { i: items } : null;
    };
  } else if (circuit) {
    const draft = { rounds: String(current.rounds), work: String(current.work), rest: String(current.rest), moves: [...current.moves] };
    const bind = (key, input) => { input.addEventListener('input', () => { draft[key] = input.value.trim(); }); return input; };
    const list = h('ul', { class: 'moves' });
    const paint = () => list.replaceChildren(...draft.moves.map((m, n) => h('li', {}, h('span', {}, m),
      h('button', { type: 'button', 'aria-label': `Cambiar ${m}`, onclick: () => pickExercise(ctx, (name) => { draft.moves[n] = name; paint(); }, { title: 'Cambiar ejercicio', like: m }) }, 'Cambiar'),
      h('button', { type: 'button', 'aria-label': `Quitar ${m}`, onclick: () => { draft.moves.splice(n, 1); paint(); } }, 'Quitar'))));
    paint();
    add(body, h('section', { class: 'block' }, h('div', { class: 'edit-grid' },
      cell('Rondas', bind('rounds', number(draft.rounds, 'Rondas', { id: 'edit-rounds' }))),
      cell('Trabajo (s)', bind('work', number(draft.work, 'Segundos de trabajo', { id: 'edit-work' }))),
      cell('Descanso (s)', bind('rest', number(draft.rest, 'Segundos de descanso'))))),
    h('section', { class: 'block' }, list, h('button', { type: 'button', class: 'wide', onclick: () => pickExercise(ctx, (name) => { draft.moves.push(name); paint(); }) }, 'Añadir ejercicio')));
    read = () => {
      const [rounds, work, rest] = [Number(draft.rounds), parseDuration(draft.work), parseDuration(draft.rest)];
      const ok = Number.isInteger(rounds) && rounds >= 1 && rounds <= 10 && work >= 5 && work <= 600 && rest !== null && rest <= 600 && draft.moves.length && draft.moves.length <= 12;
      return ok ? { c: [rounds, work, rest, ...draft.moves] } : null;
    };
  } else {
    const groups = new Map();
    for (const s of current.steps ?? []) {
      const key = blockKey(s.label);
      const unit = s.seconds < 180 ? 's' : 'min';
      const g = groups.get(key) ?? { n: 0, unit, value: unit === 'min' && s.seconds % 60 === 0 ? String(s.seconds / 60) : unit === 'min' ? clock(s.seconds) : String(s.seconds), label: s.label.replace(/ \d+ de \d+/, '') };
      g.n++;
      groups.set(key, g);
    }
    add(body, h('section', { class: 'block' }, [...groups].map(([key, g]) => {
      const input = number(g.value, `Tiempo de ${g.label}`, { class: 'block-time', inputmode: 'text' });
      input.addEventListener('input', () => { g.value = input.value.trim(); });
      const word = g.unit === 'min' ? 'minutos' : 'segundos';
      return field(`${g.label} (${word}${g.n > 1 ? `, cada una de ${g.n}` : ''})`, input);
    })));
    read = () => {
      const times = [...groups].map(([key, g]) => [key, parseDuration(g.value, g.unit)]);
      return times.length && times.every(([, t]) => t >= 5 && t <= 14400) ? { t: Object.fromEntries(times) } : null;
    };
  }

  const store = async (key, edit) => {
    try {
      await saveProfile(ctx, { plan_edits: writeEdit(ctx.user.profile ?? {}, key, edit) });
      return true;
    } catch (e) {
      toast(e.status ? e.message : 'Sin conexión: el cambio no se ha guardado');
      return false;
    }
  };
  const checked = () => { const edit = read(); if (!edit) toast('Revisa los números'); return edit; };
  const startNow = async () => {
    const edit = checked();
    if (!edit) return;
    await store(`${date}|${editKey(session)}`, edit);
    launch(ctx, applyEdit(session, edit, limits, profile.equipment), kind);
  };
  const keepDay = async () => {
    const edit = checked();
    if (edit && await store(`${date}|${editKey(session)}`, edit)) { toast('Guardado para ese día'); ctx.go('calendar'); }
  };
  const keepAlways = async () => {
    const edit = checked();
    if (!edit) return;
    await store(`${date}|${editKey(session)}`, null);
    if (await store(editKey(session), edit)) { toast('Guardado: así saldrá cada vez'); ctx.go('home'); }
  };
  const restore = async () => {
    await store(`${date}|${editKey(session)}`, null);
    if (await store(editKey(session), null)) { toast('Vuelve el plan original'); ctx.go('home'); }
  };

  add(root, h('h2', {}, session.title), h('p', { class: 'muted' }, 'Cambia lo que quieras.'), body,
    date === localDate() ? h('button', { type: 'button', class: 'primary', id: 'edit-start', onclick: startNow }, 'Empezar así')
      : h('button', { type: 'button', class: 'primary', id: 'edit-day', onclick: keepDay }, 'Guardar solo para ese día'),
    h('button', { type: 'button', class: 'wide', id: 'edit-keep', onclick: keepAlways }, 'Guardar para siempre'),
    saved && h('button', { type: 'button', class: 'wide', id: 'edit-restore', onclick: restore }, 'Volver al original'));
}

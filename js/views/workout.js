// Entreno guiado: una fila por serie y un toque para marcarla.
import { add, h, icon, iconButton, field, options, toast, sheet, closeSheet, stat, empty, row, startRest, stopRest, unlockAudio, keepAwake, share, num } from '../ui.js';
import { fromKg, toKg, parseNum, localDate, suggestNext, loadCheck, platesPerSide, records, newRecords, volume, fmtTime } from '../logic.js';
import { EXERCISES, MUSCLES, TIMED } from '../data.js';

const unitOf = (ctx) => ctx.user.profile?.unit || 'kg';
const byTime = (a, b) => a.done_at_utc.localeCompare(b.done_at_utc);

/** Series del último día en que se hizo el ejercicio. */
function lastTime(history, exercise) {
  const own = history.filter((s) => s.exercise === exercise).sort(byTime);
  if (!own.length) return [];
  const day = localDate(own.at(-1).done_at_utc);
  return own.filter((s) => localDate(s.done_at_utc) === day);
}

/** @param {{ exercise: string, sets?: number, reps?: number, rest?: number }} plan */
function makeItem({ exercise, sets, reps, rest = 120 }, history, unit) {
  const last = lastTime(history, exercise);
  const next = suggestNext(last.map((s) => ({ weight: fromKg(s.weight_kg, unit), reps: s.reps, rpe: s.rpe })), unit === 'lb' ? 5 : 2.5);
  const count = sets ?? (last.length || 3);
  return {
    exercise, rest, note: [...history].reverse().find((s) => s.exercise === exercise && s.setup_note)?.setup_note ?? '',
    sets: Array.from({ length: count }, () => ({ kg: next?.weight ? String(next.weight) : '', reps: String(reps ?? next?.reps ?? '') })),
  };
}

async function discard(ctx, state) {
  for (const s of state.items.flatMap((i) => i.sets)) if (s.id) await ctx.remove(s.id);
  if (state.session) await ctx.remove(state.session);
  ctx.keep('workout', null);
  stopRest();
}

export async function startWorkout(ctx, title, plan = []) {
  const current = ctx.load('workout');
  if (current) {
    if (current.items.some((i) => i.sets.some((s) => s.id)) || current.items.length) {
      if (!confirm('Ya tienes un entreno a medias. ¿Descartarlo y empezar otro?')) return ctx.go('workout');
    }
    await discard(ctx, current);
  }
  const history = (await ctx.list('sets')).sort(byTime);
  ctx.keep('workout', { title, start: Date.now(), session: null, items: plan.map((p) => makeItem(p, history, unitOf(ctx))) });
  ctx.go('workout');
}

/** Abre una sesión de un plan: fuerza, simulacro o pasos guiados. */
export function launch(ctx, s, kind = 'run') {
  if (s.type === 'fuerza') return startWorkout(ctx, s.title, s.items.map(([exercise, sets, reps]) => ({ exercise, sets, reps })));
  if (s.type === 'sim') return ctx.go('hyrox', { from: s.from, to: s.to });
  return ctx.go('player', { title: s.title, kind, steps: s.steps });
}

/** Buscador de ejercicios en un panel. */
export async function pickExercise(ctx, onPick) {
  const own = [...new Set((await ctx.list('sets')).sort(byTime).reverse().map((s) => s.exercise))];
  const known = new Set(EXERCISES.map((e) => e.name));
  const all = [...EXERCISES, ...own.filter((n) => !known.has(n)).map((name) => ({ name, muscle: '' }))];
  const search = h('input', { type: 'search', id: 'search', placeholder: 'Buscar ejercicio', 'aria-label': 'Buscar ejercicio' });
  const muscle = h('select', { id: 'muscle', 'aria-label': 'Músculo' }, options([['', 'Todos los músculos'], ...Object.entries(MUSCLES)]));
  const list = h('div');
  const choose = (name) => { closeSheet(); onPick(name); };
  const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const paint = () => {
    const q = plain(search.value.trim());
    const found = all.filter((e) => (!muscle.value || e.muscle === muscle.value) && plain(e.name).includes(q))
      .sort((a, b) => (own.includes(b.name) ? 1 : 0) - (own.includes(a.name) ? 1 : 0));
    const exact = all.some((e) => plain(e.name) === q);
    list.replaceChildren(h('ul', { class: 'list' },
      q && !exact && row({ title: `Crear «${search.value.trim()}»`, onclick: () => choose(search.value.trim().slice(0, 80)) }),
      found.map((e) => row({ title: e.name, detail: MUSCLES[e.muscle], right: icon('plus'), onclick: () => choose(e.name) }))));
  };
  search.addEventListener('input', paint);
  muscle.addEventListener('change', paint);
  paint();
  sheet('Añadir ejercicio', search, muscle, list);
}

function plates(kg, unit) {
  const bar = h('select', { id: 'bar' }, options((unit === 'lb' ? [45, 35] : [20, 15, 10]).map((v) => [v, `${v} ${unit}`])));
  const total = h('input', { id: 'plate-total', inputmode: 'decimal', value: kg });
  const out = h('p', { class: 'hint', id: 'plates-out' });
  const calc = () => {
    const r = platesPerSide(parseNum(total.value), Number(bar.value), unit === 'lb' ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25]);
    out.textContent = r ? `Por lado: ${r.plates.join(' + ') || 'sin discos'}${r.missing ? ` (faltan ${r.missing} ${unit})` : ''}` : 'Escribe un peso igual o mayor que la barra';
  };
  total.addEventListener('input', calc);
  bar.addEventListener('change', calc);
  calc();
  sheet('Discos', h('div', { class: 'grid' }, field(`Peso total (${unit})`, total), field('Barra', bar)), out);
}

export async function render(root, ctx) {
  const state = ctx.load('workout');
  if (!state) {
    add(root, empty('No hay ningún entreno en marcha.'), h('button', { class: 'primary', onclick: () => ctx.go('train') }, 'Elegir entreno'));
    return;
  }
  const unit = unitOf(ctx);
  const history = (await ctx.list('sets')).filter((s) => s.session_id !== state.session).sort(byTime);
  const best = records(history);
  const persist = () => ctx.keep('workout', state);
  const clock = h('strong'), doneSets = h('strong'), moved = h('strong');
  const paintTime = () => { clock.textContent = fmtTime(Date.now() - state.start); };
  const paintTotals = () => {
    const done = state.items.flatMap((i) => i.sets.filter((s) => s.id));
    doneSets.textContent = String(done.length);
    moved.textContent = `${num(done.reduce((sum, s) => sum + (parseNum(s.kg) || 0) * (parseNum(s.reps) || 0), 0))} ${unit}`;
  };
  let busy = false;

  /** Valida lo escrito y devuelve {weight_kg, reps}, o null si no se puede guardar. */
  function read(item, set) {
    const weight = set.kg.trim() === '' ? 0 : toKg(parseNum(set.kg), unit);
    const reps = parseNum(set.reps);
    const check = loadCheck(weight, reps, best[item.exercise]?.weight ?? 0);
    if (check?.block) { toast(check.msg); return null; }
    if (check && !confirm(check.msg)) return null;
    return { weight_kg: weight, reps };
  }

  /** Lo apuntado pasa a las series siguientes que sigan vacías: se escribe una sola vez. */
  function carry(item, set, index, line) {
    const lines = line.parentElement.querySelectorAll('.set:not(.titles)');
    item.sets.forEach((next, i) => {
      if (i <= index || next.id) return;
      for (const key of ['kg', 'reps']) {
        if (next[key] !== '') continue;
        next[key] = set[key];
        lines[i].querySelector(`input.${key}`).value = set[key];
      }
    });
  }

  async function toggle(item, set, index, line) {
    if (busy) return; // doble toque
    busy = true;
    try {
      if (set.id) {
        await ctx.remove(set.id);
        delete set.id;
      } else {
        unlockAudio();
        const values = read(item, set);
        if (!values) return;
        state.session ??= (await ctx.save('sessions', { kind: 'gym', title: state.title.slice(0, 80), started_at_utc: new Date(state.start).toISOString() })).id;
        const saved = await ctx.save('sets', {
          session_id: state.session, exercise: item.exercise, set_index: Math.min(100, index + 1), ...values,
          rest_s: item.rest, done_at_utc: new Date().toISOString(), ...(item.note && { setup_note: item.note }),
        });
        set.id = saved.id;
        carry(item, set, index, line);
        startRest(item.rest);
      }
      persist();
      line.classList.toggle('done', Boolean(set.id));
      line.querySelector('button').setAttribute('aria-pressed', String(Boolean(set.id)));
      paintTotals();
    } catch (e) {
      toast(e.message);
    } finally {
      busy = false;
    }
  }

  async function update(item, set) {
    if (!set.id) return;
    const values = read(item, set);
    const saved = (await ctx.list('sets')).find((s) => s.id === set.id);
    if (values && saved) await ctx.save('sets', { ...saved, ...values });
    paintTotals();
  }

  function setRow(item, set, index, previous) {
    const input = (key, mode, label) => h('input', {
      inputmode: mode, autocomplete: 'off', class: key, value: set[key], 'aria-label': `${label}, serie ${index + 1} de ${item.exercise}`,
      onfocus: (e) => e.target.select(),
      oninput: (e) => { set[key] = e.target.value; persist(); },
      onchange: () => update(item, set),
    });
    const before = previous[index] ?? previous.at(-1);
    const line = h('div', { class: `set${set.id ? ' done' : ''}` },
      h('strong', {}, String(index + 1)),
      h('small', {}, before ? `${fromKg(before.weight_kg, unit)} × ${before.reps}` : '–'),
      input('kg', 'decimal', 'Peso'), input('reps', 'numeric', 'Repeticiones'),
      h('button', { type: 'button', 'aria-label': `Marcar serie ${index + 1} de ${item.exercise}`, 'aria-pressed': String(Boolean(set.id)), onclick: () => toggle(item, set, index, line) }, icon('check')));
    return line;
  }

  function menu(item) {
    const rest = h('select', { id: 'rest-pick', value: String(item.rest), onchange: () => { item.rest = Number(rest.value); persist(); } }, options([30, 60, 90, 120, 150, 180, 240].map((v) => [v, `${v} s`])));
    const note = h('input', { id: 'note', maxlength: '120', placeholder: 'Asiento 4, polea 7…', value: item.note, oninput: () => { item.note = note.value.trim(); persist(); } });
    sheet(item.exercise, field('Descanso', rest), field('Ajuste de máquina', note),
      h('div', { class: 'buttons' },
        h('button', { onclick: () => plates(item.sets.find((s) => !s.id)?.kg ?? item.sets[0]?.kg ?? '', unit) }, 'Calcular discos'),
        h('button', { class: 'danger', onclick: async () => {
          if (item.sets.some((s) => s.id) && !confirm('¿Quitar el ejercicio y sus series hechas?')) return;
          for (const s of item.sets) if (s.id) await ctx.remove(s.id);
          state.items.splice(state.items.indexOf(item), 1);
          persist(); closeSheet(); ctx.render();
        } }, 'Quitar ejercicio')));
  }

  function block(item) {
    const previous = lastTime(history, item.exercise);
    const next = suggestNext(previous.map((s) => ({ weight: fromKg(s.weight_kg, unit), reps: s.reps, rpe: s.rpe })), unit === 'lb' ? 5 : 2.5);
    return h('section', { class: 'block ex k-gym', 'data-exercise': item.exercise },
      h('div', { class: 'ex-head' }, h('h3', {}, item.exercise), iconButton('dots', `Opciones de ${item.exercise}`, () => menu(item))),
      next && h('p', { class: 'muted small' }, `${next.why}. Objetivo ${next.weight ? `${next.weight} ${unit} × ` : ''}${next.reps}.`),
      h('div', { class: 'set titles' }, h('span', {}, ''), h('span', {}, 'Anterior'), h('span', {}, unit), h('span', {}, TIMED.has(item.exercise) ? 'Seg' : 'Reps'), h('span', {}, 'Hecha')),
      item.sets.map((set, i) => setRow(item, set, i, previous)),
      h('div', { class: 'buttons' }, h('button', { onclick: () => {
        const base = item.sets.at(-1) ?? { kg: '', reps: '' };
        item.sets.push({ kg: base.kg, reps: base.reps });
        persist(); ctx.render();
      } }, 'Añadir serie')));
  }

  async function finish() {
    const ids = new Set(state.items.flatMap((i) => i.sets).map((s) => s.id).filter(Boolean));
    if (!ids.size) {
      if (confirm('No has marcado ninguna serie. ¿Descartar el entreno?')) { await discard(ctx, state); ctx.go('train'); }
      return;
    }
    const sets = await ctx.list('sets');
    const mine = sets.filter((s) => s.session_id === state.session);
    const session = (await ctx.list('sessions')).find((s) => s.id === state.session);
    const duration = Math.min(86400, Math.round((Date.now() - state.start) / 1000));
    if (session) await ctx.save('sessions', { ...session, duration_s: duration });
    const prs = newRecords(mine, sets.filter((s) => s.session_id !== state.session));
    const items = state.items.map((i) => [i.exercise, i.sets.length, Math.round(parseNum(i.sets[0]?.reps) || 10)]);
    ctx.keep('workout', null);
    stopRest();
    ctx.go('home');
    const total = `${num(fromKg(volume(mine), unit))} ${unit}`;
    const what = { peso: 'más peso', '1rm': 'mejor 1RM', reps: 'más repeticiones' };
    sheet('Entreno guardado',
      h('div', { class: 'stats' }, stat(fmtTime(duration * 1000), 'duración'), stat(String(mine.length), 'series'), stat(total, 'movidos')),
      prs.length > 0 && h('h3', {}, `${prs.length} ${prs.length === 1 ? 'récord nuevo' : 'récords nuevos'}`),
      prs.length > 0 && h('ul', { class: 'list' }, prs.map((p) => row({ kind: 'k-hyrox', title: p.exercise, detail: `${what[p.kind]}: ${p.kind === 'reps' ? p.value : `${fromKg(p.value, unit)} ${unit}`}` }))),
      h('div', { class: 'buttons' },
        h('button', { onclick: () => share(`${state.title}: ${mine.length} series y ${total} en ${fmtTime(duration * 1000)}.`) }, 'Compartir'),
        h('button', { onclick: async () => {
          const name = prompt('Nombre de la rutina', state.title)?.trim();
          if (!name) return;
          await ctx.save('routines', { name: name.slice(0, 80), items: JSON.stringify(items) });
          toast('Rutina guardada');
        } }, 'Guardar como rutina')));
  }

  add(root, 
    h('section', {}, h('h2', {}, state.title), h('div', { class: 'stats' }, stat(clock, 'tiempo'), stat(doneSets, 'series hechas'), stat(moved, 'movidos'))),
    ...state.items.map(block),
    state.items.length === 0 && empty('Añade el primer ejercicio para empezar.'),
    h('button', { class: 'wide', id: 'add-exercise', onclick: () => pickExercise(ctx, (name) => {
      state.items.push(makeItem({ exercise: name }, history, unit));
      persist(); ctx.render();
    }) }, 'Añadir ejercicio'),
    h('button', { class: 'primary k-gym', id: 'finish', onclick: finish }, 'Terminar entreno'),
    h('button', { class: 'wide danger', onclick: async () => { if (confirm('¿Descartar el entreno y sus series?')) { await discard(ctx, state); ctx.go('train'); } } }, 'Descartar'));
  paintTime();
  paintTotals();
  const tick = setInterval(paintTime, 1000);
  const release = keepAwake();
  return () => { clearInterval(tick); release(); };
}

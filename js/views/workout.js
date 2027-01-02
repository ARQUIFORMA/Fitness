// Entreno guiado: una fila por serie. Se apunta en directo lo hecho, lo que no y por qué.
import { add, h, icon, iconButton, field, options, toast, sheet, closeSheet, stat, empty, row, chips, startRest, stopRest, unlockAudio, keepAwake, share, num } from '../ui.js';
import { fromKg, toKg, parseNum, localDate, suggestNext, loadCheck, platesPerSide, records, newRecords, volume, working, fmtTime, REASONS } from '../logic.js';
import { EXERCISES, MUSCLES, TIMED, similar, plainText } from '../data.js';
import { adaptItems, adaptMove, currentLimits, limitFor } from '../adapt.js';
import { why } from '../science.js';
import { painAsk } from './pain.js';
import { doneList, weekChallenge, amount } from '../stats.js';
import { warmupSets } from '../marks.js';
import { findExercise } from '../howto.js';
import { named, showHow, howButton } from './howto.js';
import { warmup, warmCard } from './warm.js';

const unitOf = (ctx) => ctx.user.profile?.unit || 'kg';
const stepOf = (unit) => (unit === 'lb' ? 5 : 2.5);
const byTime = (a, b) => a.done_at_utc.localeCompare(b.done_at_utc);
const REASON_LIST = Object.entries(REASONS);
const RIR = [[0, 'Ninguna'], [1, '1'], [2, '2'], [3, '3'], [4, '4 o más']];
let current = null; // estado del entreno que está en pantalla
let writes = Promise.resolve();

/** Series del último día en que se hizo el ejercicio. */
function lastTime(history, exercise) {
  const own = history.filter((s) => s.exercise === exercise).sort(byTime);
  if (!own.length) return [];
  const day = localDate(own.at(-1).done_at_utc);
  return own.filter((s) => localDate(s.done_at_utc) === day);
}

/** Qué hacer hoy según la última vez, en la unidad del usuario. */
function advice(last, unit) {
  const done = working(last).map((s) => ({ weight: fromKg(s.weight_kg, unit), reps: s.reps, rpe: s.rpe, rir: s.rir }));
  const next = suggestNext(done, stepOf(unit));
  if (!last.some((s) => s.reason === 'molestia')) return next;
  return {
    weight: next ? Math.max(...done.map((s) => s.weight)) : 0, reps: next ? Math.min(...done.map((s) => s.reps)) : 0,
    why: 'La última vez apuntaste molestia: no subas y para si vuelve',
  };
}

const planned = (kg, reps, extra) => ({ kg, reps, ...extra, plan: { kg, reps } });

/** @param {{ exercise: string, sets?: number, reps?: number, rest?: number, detail?: any[] }} plan */
function makeItem({ exercise, sets, reps, rest = 120, detail, tip }, history, unit) {
  const last = lastTime(history, exercise);
  const next = advice(last, unit);
  const count = sets ?? (working(last).length || 3);
  const target = reps === 0 ? '' : String(reps ?? (next?.reps || '')); // 0 = test: sin repeticiones previstas
  return {
    exercise, rest, tip, note: [...history].reverse().find((s) => s.exercise === exercise && s.setup_note)?.setup_note ?? '',
    sets: detail
      ? detail.map((s) => planned(s.kg ? String(fromKg(s.kg, unit)) : next?.weight ? String(next.weight) : '', String(s.reps), s.warmup && { warmup: true }))
      : Array.from({ length: count }, () => planned(next?.weight ? String(next.weight) : '', target)),
  };
}

async function discard(ctx, state) {
  for (const s of state.items.flatMap((i) => i.sets)) if (s.id) await ctx.remove(s.id);
  if (state.session) await ctx.remove(state.session);
  ctx.keep('workout', null);
  stopRest();
}

/** Segundos del entreno. Si se dejó abierto, cuenta hasta la última serie apuntada. */
function seconds(start, sets) {
  const last = Math.max(0, ...sets.map((s) => Date.parse(s.done_at_utc)));
  const end = last && Date.now() - last > 3 * 36e5 ? last : Date.now();
  return Math.min(86400, Math.max(0, Math.round((end - start) / 1000)));
}

/** Cierra un entreno dejado a medias sin borrar lo apuntado. */
async function shelve(ctx, state) {
  const session = (await ctx.list('sessions')).find((s) => s.id === state.session);
  const sets = (await ctx.list('sets')).filter((s) => s.session_id === state.session);
  if (session) await ctx.save('sessions', { ...session, duration_s: seconds(state.start, sets) });
  ctx.keep('workout', null);
  stopRest();
}

export async function startWorkout(ctx, title, plan = [], basis) {
  const running = ctx.load('workout');
  if (running) {
    // Nada apuntado se borra al empezar otro: borrar es solo con «Descartar».
    const logged = running.items.some((i) => i.sets.some((s) => s.id));
    const ask = logged ? 'Tienes un entreno a medias. Lo apuntado queda guardado. ¿Empezar el nuevo?' : 'Tienes un entreno a medias. ¿Descartarlo y empezar otro?';
    if (running.items.length && !confirm(ask)) return ctx.go('workout');
    if (logged) await shelve(ctx, running); else await discard(ctx, running);
  }
  const history = (await ctx.list('sets')).sort(byTime);
  // Todo plan pasa por las lesiones del perfil y el dolor apuntado estos días.
  const profile = ctx.user.profile ?? {};
  const safe = adaptItems(plan, currentLimits(profile, await ctx.list('checks')), profile.equipment);
  ctx.keep('workout', { title, basis, start: Date.now(), session: null, items: safe.map((p) => makeItem(p, history, unitOf(ctx))) });
  ctx.go('workout');
}

/** Abre una sesión de un plan: fuerza, simulacro, lista de bloques o pasos guiados. */
export function launch(ctx, s, kind = 'run') {
  if (s.type === 'fuerza') return startWorkout(ctx, s.title, s.items.map((i) => (Array.isArray(i) ? { exercise: i[0], sets: i[1], reps: i[2] } : i)), s.basis);
  if (s.type === 'sim') return ctx.go('hyrox', { from: s.from, to: s.to });
  if (s.type === 'lista') return ctx.go('checklist', { title: s.title, blocks: s.blocks, sport: s.sport });
  return ctx.go('player', { title: s.title, kind: s.kind ?? kind, sport: s.sport, basis: s.basis, steps: s.steps });
}

/** Buscador de ejercicios. Al añadir se pueden marcar varios; al cambiar uno por otro (`like`), solo uno. */
export async function pickExercise(ctx, onPick, { title = 'Añadir ejercicio', like = '' } = {}) {
  // Al cambiar uno por otro, primero los parecidos que no chocan con tus lesiones.
  const limits = like ? currentLimits(ctx.user.profile ?? {}, await ctx.list('checks')) : [];
  const near = like ? similar(like).filter((n) => !limitFor(n, limits) && adaptMove(n, limits) === n) : [];
  const own = [...new Set((await ctx.list('sets')).sort(byTime).reverse().map((s) => s.exercise))];
  const known = new Set(EXERCISES.map((e) => e.name));
  const all = [...EXERCISES, ...own.filter((n) => !known.has(n)).map((name) => ({ name, muscle: '' }))];
  const search = h('input', { type: 'search', id: 'search', placeholder: 'Buscar o escribir uno nuevo', 'aria-label': 'Buscar ejercicio', maxlength: '80' });
  const muscle = h('select', { id: 'muscle', 'aria-label': 'Músculo' }, options([['', 'Todos los músculos'], ...Object.entries(MUSCLES)]));
  const list = h('div');
  const chosen = new Set();
  const picked = h('div', { class: 'chips', id: 'chosen' });
  const done = h('button', { type: 'button', class: 'primary sticky', id: 'pick-add', hidden: true, onclick: () => { closeSheet(); for (const name of chosen) onPick(name); } });
  const choose = (name) => {
    if (like) { closeSheet(); onPick(name); return; }
    if (!chosen.delete(name)) chosen.add(name);
    paint();
  };
  const paint = () => {
    const typed = search.value.trim();
    const q = plainText(typed);
    const found = all.filter((e) => (!muscle.value || e.muscle === muscle.value) && plainText(e.name).includes(q))
      .sort((a, b) => (own.includes(b.name) ? 1 : 0) - (own.includes(a.name) ? 1 : 0));
    const exact = [...all.map((e) => e.name), ...chosen].some((n) => plainText(n) === q);
    list.replaceChildren(h('ul', { class: 'list' },
      q && !exact && row({ title: `Crear «${typed}»`, onclick: () => { search.value = ''; choose(typed.slice(0, 80)); } }),
      found.map((e) => {
        const line = row({ kind: chosen.has(e.name) ? 'chosen' : '', title: e.name, detail: MUSCLES[e.muscle], right: icon(chosen.has(e.name) ? 'check' : 'plus'), onclick: () => choose(e.name) });
        const how = howButton(ctx, e.name);
        if (how) { line.classList.add('with-how'); line.append(how); }
        return line;
      })));
    picked.replaceChildren(...[...chosen].map((n) => h('button', { type: 'button', 'aria-pressed': 'true', 'aria-label': `Quitar ${n}`, onclick: () => choose(n) }, `${n} ×`)));
    done.hidden = !chosen.size;
    done.textContent = `Añadir ${chosen.size} ${chosen.size === 1 ? 'ejercicio' : 'ejercicios'}`;
  };
  search.addEventListener('input', paint);
  muscle.addEventListener('change', paint);
  paint();
  sheet(title, near.length > 0 && [h('h3', {}, 'Parecidos'),
    h('div', { class: 'chips', id: 'similar' }, near.map((n) => h('button', { type: 'button', onclick: () => choose(n) }, n))), h('h3', {}, 'Otro')],
  !like && h('p', { class: 'muted small' }, 'Toca todos los que quieras.'), search, muscle, picked, list, done);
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

const gap = (set, key) => { const plan = parseNum(set.plan?.[key]); return plan > 0 ? (parseNum(set[key] || '0') || 0) - plan : 0; };
/** Incompleta: menos peso del previsto, o menos repeticiones sin haber subido el peso. */
const statusOf = (set) => (!set.warmup && (gap(set, 'kg') < 0 || (gap(set, 'reps') < 0 && gap(set, 'kg') <= 0)) ? 'partial' : 'done');

export async function render(root, ctx) {
  const state = ctx.load('workout');
  if (!state) {
    add(root, empty('No hay ningún entreno en marcha.'), h('button', { class: 'primary', onclick: () => ctx.go('train') }, 'Elegir entreno'));
    return;
  }
  current = state;
  const unit = unitOf(ctx);
  const history = (await ctx.list('sets')).filter((s) => s.session_id !== state.session).sort(byTime);
  const best = records(history);
  const persist = () => ctx.keep('workout', state);
  const redraw = () => { persist(); closeSheet(); ctx.render(); };
  const clock = h('strong'), doneSets = h('strong'), moved = h('strong');
  const paintTime = () => { clock.textContent = fmtTime(Date.now() - state.start); };
  const paintTotals = () => {
    const done = state.items.flatMap((i) => i.sets.filter((s) => s.id && !s.skipped && !s.warmup));
    doneSets.textContent = String(done.length);
    moved.textContent = `${num(done.reduce((sum, s) => sum + (parseNum(s.kg) || 0) * (parseNum(s.reps) || 0), 0))} ${unit}`;
  };
  let busy = false;
  /** Evita que un doble toque apunte dos veces lo mismo. */
  const guard = (fn) => async (...args) => {
    if (busy) return;
    busy = true;
    try { await fn(...args); } catch (e) { toast(e.message); } finally { busy = false; }
  };

  /** Valida lo escrito y devuelve {weight_kg, reps}, o null si no se puede guardar. */
  function read(item, set) {
    const weight = set.kg.trim() === '' ? 0 : toKg(parseNum(set.kg), unit);
    const reps = parseNum(set.reps);
    const check = loadCheck(weight, reps, best[item.exercise]?.weight ?? 0);
    if (check?.block) { toast(check.msg); return null; }
    if (check && !confirm(check.msg)) return null;
    return { weight_kg: weight, reps };
  }

  /** Guarda una serie (hecha o saltada) junto a lo que estaba previsto. */
  async function record(item, set, index, values) {
    state.session ??= (await ctx.save('sessions', { kind: 'gym', title: state.title.slice(0, 80), started_at_utc: new Date(state.start).toISOString() })).id;
    const reps = parseNum(set.plan?.reps), kg = parseNum(set.plan?.kg);
    const saved = await ctx.save('sets', {
      session_id: state.session, exercise: item.exercise, set_index: Math.min(100, index + 1), rest_s: item.rest, done_at_utc: new Date().toISOString(),
      ...(reps >= 0 && { plan_reps: Math.min(500, Math.round(reps)) }), ...(kg >= 0 && { plan_kg: Math.min(500, toKg(kg, unit)) }),
      ...(item.note && { setup_note: item.note }), ...(item.superset && { superset: item.superset }), ...(set.warmup && { warmup: 1 }), ...values,
    });
    set.id = saved.id;
  }

  async function skip(item, set, index, reason) {
    await record(item, set, index, { reps: 0, weight_kg: 0, status: 'skipped', reason });
    set.skipped = reason;
    persist();
  }

  /** Añade esfuerzo, motivo o tipo a una serie ya guardada. */
  function patch(id, changes) {
    const set = current.items.flatMap((i) => i.sets).find((s) => s.id === id);
    if (set) {
      for (const key of ['reason', 'rir']) if (key in changes) set[key] = changes[key];
    }
    ctx.keep('workout', current);
    // En cola: dos toques seguidos no se pisan al guardar.
    writes = writes.then(async () => {
      const saved = (await ctx.list('sets')).find((s) => s.id === id);
      if (saved) await ctx.save('sets', { ...saved, ...changes });
    }).catch((e) => toast(e.message));
    return writes;
  }

  /** Lo apuntado pasa a las series siguientes que sigan vacías: se escribe una sola vez. */
  function carry(item, set, index, line) {
    const lines = line.parentElement.querySelectorAll('.set:not(.titles)');
    item.sets.forEach((next, i) => {
      if (i <= index || next.id || next.warmup !== set.warmup) return;
      for (const key of ['kg', 'reps']) {
        if (next[key] !== '') continue;
        next[key] = set[key];
        lines[i].querySelector(`input.${key}`).value = set[key];
      }
    });
  }

  function rest(item, set, status) {
    const next = state.items[state.items.indexOf(item) + 1];
    if (item.superset && next?.superset === item.superset) { stopRest(); toast(`Superserie: ahora ${next.exercise}`); return; }
    const id = set.id;
    const ask = set.warmup ? null
      : status === 'partial' ? h('div', {}, 'Menos de lo previsto. ¿Por qué?', chips(REASON_LIST, set.reason, (reason) => patch(id, { reason }), 'Motivo'))
      : TIMED.has(item.exercise) ? null : h('div', {}, '¿Cuántas repeticiones más podías?', chips(RIR, set.rir, (rir) => patch(id, { rir }), 'Repeticiones en reserva'));
    startRest(set.warmup ? Math.min(item.rest, 60) : item.rest, ask);
  }

  async function toggle(item, set, index, line) {
    if (busy) return; // doble toque
    busy = true;
    try {
      if (set.id) {
        await ctx.remove(set.id);
        delete set.id; delete set.reason; delete set.rir;
        if (set.skipped) { delete set.skipped; redraw(); return; }
      } else {
        unlockAudio();
        const values = read(item, set);
        if (!values) return;
        const status = statusOf(set);
        await record(item, set, index, { ...values, status });
        carry(item, set, index, line);
        rest(item, set, status);
      }
      persist();
      line.classList.toggle('done', Boolean(set.id));
      line.querySelector('.tick').setAttribute('aria-pressed', String(Boolean(set.id)));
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
    if (values) await patch(set.id, { ...values, status: statusOf(set) });
    paintTotals();
  }

  /** Panel de una serie: no hacerla, esfuerzo, calentamiento o quitarla. */
  function setMenu(item, set, index) {
    sheet(`${item.exercise}, serie ${index + 1}`,
      h('p', {}, set.skipped ? 'No la hiciste por:' : set.id ? '¿Algo te limitó en esta serie?' : '¿No la vas a hacer? Toca el motivo:'),
      chips(REASON_LIST, set.skipped || set.reason, guard(async (reason) => {
        if (set.skipped) set.skipped = reason;
        if (set.id) await patch(set.id, { reason }); else await skip(item, set, index, reason);
        redraw();
      }), 'Motivo'),
      !set.skipped && set.id && !TIMED.has(item.exercise) && [h('p', {}, '¿Cuántas repeticiones más podías?'), chips(RIR, set.rir, (rir) => patch(set.id, { rir }), 'Repeticiones en reserva')],
      h('div', { class: 'buttons' },
        !set.skipped && h('button', { onclick: async () => {
          const warmup = !set.warmup;
          if (set.id) await patch(set.id, { warmup: warmup ? 1 : 0 });
          set.warmup = warmup;
          redraw();
        } }, set.warmup ? 'Es una serie normal' : 'Es calentamiento'),
        h('button', { class: 'danger', onclick: async () => { if (set.id) await ctx.remove(set.id); item.sets.splice(index, 1); redraw(); } }, 'Quitar serie')));
  }

  function setRow(item, set, index, number, previous) {
    const pick = h('button', { type: 'button', class: 'num', 'aria-label': `Opciones de la serie ${index + 1} de ${item.exercise}`, onclick: () => setMenu(item, set, index) }, set.warmup ? 'C' : String(number));
    if (set.skipped) {
      return h('div', { class: 'set skipped' }, pick, h('span', {}, `No hecha: ${REASONS[set.skipped].toLowerCase()}`),
        h('button', { type: 'button', onclick: () => toggle(item, set, index, null) }, 'Deshacer'));
    }
    const input = (key, mode, label) => h('input', {
      inputmode: mode, autocomplete: 'off', class: key, value: set[key], 'aria-label': `${label}, serie ${index + 1} de ${item.exercise}`,
      onfocus: (e) => e.target.select(),
      oninput: (e) => { set[key] = e.target.value; persist(); },
      onchange: () => update(item, set),
    });
    const before = set.warmup ? null : previous[number - 1] ?? previous.at(-1);
    const line = h('div', { class: `set${set.id ? ' done' : ''}` },
      pick,
      h('small', {}, set.warmup ? 'Calentar' : before ? `${fromKg(before.weight_kg, unit)} × ${before.reps}` : '–'),
      input('kg', 'decimal', 'Peso'), input('reps', 'numeric', 'Repeticiones'),
      h('button', { type: 'button', class: 'tick', 'aria-label': `Marcar serie ${index + 1} de ${item.exercise}`, 'aria-pressed': String(Boolean(set.id)), onclick: () => toggle(item, set, index, line) }, icon('check')));
    return line;
  }

  const pending = (item) => item.sets.map((set, index) => ({ item, set, index })).filter(({ set }) => !set.id && !set.warmup);
  const askReason = (title, then) => sheet(title, chips(REASON_LIST, null, (reason) => { closeSheet(); then(reason); }, 'Motivo'));
  const skipRest = guard((item, reason) => skipItem(item, reason));

  async function skipItem(item, reason) {
    for (const { set, index } of pending(item)) await skip(item, set, index, reason);
    item.sets = item.sets.filter((s) => s.id);
    redraw();
  }

  async function swap(item, name, reason) {
    const fresh = makeItem({ exercise: name, sets: pending(item).length, rest: item.rest }, history, unit);
    state.items.splice(state.items.indexOf(item) + 1, 0, fresh);
    await skipItem(item, reason);
  }

  function addWarmup(item) {
    const first = item.sets.find((s) => !s.warmup);
    const barbell = EXERCISES.find((e) => e.name === item.exercise)?.equipment === 'barra';
    const list = warmupSets(parseNum(first?.kg), barbell ? (unit === 'lb' ? 45 : 20) : 0, stepOf(unit));
    if (!list.length) return toast('Escribe primero el peso de la primera serie');
    item.sets = [...list.map((s) => planned(String(s.kg), String(s.reps), { warmup: true })), ...item.sets.filter((s) => s.id || !s.warmup)];
    redraw();
  }

  function menu(item) {
    const rest = h('select', { id: 'rest-pick', value: String(item.rest), onchange: () => { item.rest = Number(rest.value); persist(); } }, options([30, 60, 90, 120, 150, 180, 240].map((v) => [v, `${v} s`])));
    const note = h('input', { id: 'note', maxlength: '120', placeholder: 'Asiento 4, polea 7…', value: item.note, oninput: () => { item.note = note.value.trim(); persist(); } });
    const i = state.items.indexOf(item);
    const next = state.items[i + 1];
    const joined = Boolean(item.superset) && next?.superset === item.superset;
    const move = (by) => { state.items.splice(i, 1); state.items.splice(i + by, 0, item); redraw(); };
    sheet(item.exercise,
      findExercise(item.exercise) && h('button', { type: 'button', class: 'wide', id: 'how-to', onclick: () => showHow(ctx, item.exercise) }, 'Ver cómo hacerlo'),
      pending(item).length > 0 && h('div', { class: 'buttons' },
        h('button', { id: 'swap-exercise', onclick: () => askReason('¿Por qué lo cambias?', (reason) => pickExercise(ctx, (name) => swap(item, name, reason), { title: 'Cambiar ejercicio', like: item.exercise })) }, 'Cambiar por otro'),
        h('button', { id: 'skip-exercise', onclick: () => askReason('¿Por qué lo saltas?', (reason) => skipRest(item, reason)) }, 'Saltar ejercicio')),
      field('Descanso', rest), field('Ajuste de máquina', note),
      h('div', { class: 'buttons' },
        h('button', { onclick: () => addWarmup(item) }, 'Añadir calentamiento'),
        h('button', { onclick: () => plates(item.sets.find((s) => !s.id)?.kg ?? item.sets[0]?.kg ?? '', unit) }, 'Calcular discos')),
      h('div', { class: 'buttons' },
        i > 0 && h('button', { onclick: () => move(-1) }, 'Subir'),
        next && h('button', { onclick: () => move(1) }, 'Bajar'),
        next && h('button', { onclick: () => {
          if (joined) { delete item.superset; delete next.superset; } else item.superset = next.superset = item.superset ?? `s${Date.now() % 1e6}`;
          redraw();
        } }, joined ? 'Quitar superserie' : 'Superserie con el siguiente')),
      h('button', { class: 'wide danger', onclick: async () => {
        if (item.sets.some((s) => s.id) && !confirm('¿Quitar el ejercicio y sus series apuntadas?')) return;
        for (const s of item.sets) if (s.id) await ctx.remove(s.id);
        state.items.splice(state.items.indexOf(item), 1);
        redraw();
      } }, 'Quitar ejercicio'));
  }

  function block(item) {
    const last = lastTime(history, item.exercise);
    const previous = working(last);
    const next = advice(last, unit);
    let number = 0;
    return h('section', { class: 'block ex k-gym', 'data-exercise': item.exercise },
      h('div', { class: 'ex-head' }, h('h3', {}, named(ctx, item.exercise)), item.superset && h('small', {}, 'Superserie'), iconButton('dots', `Opciones de ${item.exercise}`, () => menu(item))),
      item.tip && h('p', { class: 'small tip' }, item.tip),
      next && h('p', { class: 'muted small' }, next.reps ? `${next.why}. Objetivo ${next.weight ? `${next.weight} ${unit} × ` : ''}${next.reps}.` : `${next.why}.`),
      h('div', { class: 'set titles' }, h('span', {}, ''), h('span', {}, 'Anterior'), h('span', {}, unit), h('span', {}, TIMED.has(item.exercise) ? 'Seg' : 'Reps'), h('span', {}, 'Hecha')),
      item.sets.map((set, i) => setRow(item, set, i, set.warmup ? 0 : ++number, previous)),
      h('div', { class: 'buttons' }, h('button', { onclick: () => {
        const base = item.sets.at(-1) ?? { kg: '', reps: '' };
        item.sets.push({ kg: base.kg, reps: base.reps });
        persist(); ctx.render();
      } }, 'Añadir serie')));
  }

  async function close() {
    const sets = await ctx.list('sets');
    const mine = sets.filter((s) => s.session_id === state.session);
    const done = working(mine);
    const skipped = mine.filter((s) => s.status === 'skipped' && !s.warmup);
    const id = state.session;
    // En cola: esfuerzo y notas seguidos no se pisan al guardar.
    const saveSession = (changes) => {
      writes = writes.then(async () => {
        const session = (await ctx.list('sessions')).find((s) => s.id === id);
        if (session) await ctx.save('sessions', { ...session, ...changes });
      }).catch((e) => toast(e.message));
      return writes;
    };
    const duration = seconds(state.start, mine);
    await saveSession({ duration_s: duration });
    const prs = newRecords(mine, sets.filter((s) => s.session_id !== id));
    const beaten = weekChallenge(doneList(sets, []), localDate(), 99).filter((c) => c.now > c.last && mine.some((s) => s.exercise === c.name));
    const items = state.items.map((i) => {
      const own = i.sets.filter((s) => !s.warmup);
      return [i.exercise, own.length, Math.round(parseNum(own[0]?.plan?.reps || own[0]?.reps) || 10)];
    }).filter(([, count]) => count > 0);
    ctx.keep('workout', null);
    stopRest();
    ctx.go('home');
    const total = `${num(fromKg(volume(mine), unit))} ${unit}`;
    const what = { peso: 'más peso', '1rm': 'mejor 1RM', reps: 'más repeticiones' };
    const reasons = [...new Set(skipped.map((s) => s.reason))].map((r) => `${skipped.filter((s) => s.reason === r).length} (${REASONS[r]?.toLowerCase() ?? 'sin motivo'})`);
    const notes = h('textarea', { id: 'session-notes', maxlength: '500', placeholder: 'Molestias, sensaciones, qué cambiar…', onchange: () => saveSession({ notes: notes.value.trim() }) });
    sheet('Entreno guardado',
      h('div', { class: 'stats' }, stat(fmtTime(duration * 1000), 'duración'), stat(skipped.length ? `${done.length} de ${done.length + skipped.length}` : String(done.length), 'series'), stat(total, 'movidos')),
      skipped.length > 0 && h('p', { class: 'muted', id: 'skipped' }, `Sin hacer: ${reasons.join(', ')}.`),
      prs.length > 0 && h('h3', {}, `${prs.length} ${prs.length === 1 ? 'récord nuevo' : 'récords nuevos'}`),
      prs.length > 0 && h('ul', { class: 'list' }, prs.map((p) => row({ kind: 'k-hyrox', title: p.exercise, detail: `${what[p.kind]}: ${p.kind === 'reps' ? p.value : `${fromKg(p.value, unit)} ${unit}`}` }))),
      beaten.length > 0 && h('p', { id: 'beaten' }, `Ya has superado la semana pasada en ${beaten.map((c) => `${c.name} (${amount(c.now, c.unit)}, antes ${amount(c.last, c.unit)})`).join(', ')}.`),
      h('p', {}, '¿Cómo de duro ha sido? 1 es muy suave y 10 el máximo.'),
      chips(Array.from({ length: 10 }, (_, i) => [i + 1, String(i + 1)]), null, (rpe) => saveSession({ rpe }), 'Esfuerzo de la sesión'),
      painAsk(ctx, '¿Dolor', () => ctx.render()), // la portada de debajo ya se adapta
      field('Notas', notes),
      h('div', { class: 'buttons' },
        h('button', { onclick: () => share(`${state.title}: ${done.length} series y ${total} en ${fmtTime(duration * 1000)}.`) }, 'Compartir'),
        h('button', { onclick: async () => {
          const name = prompt('Nombre de la rutina', state.title)?.trim();
          if (!name) return;
          await ctx.save('routines', { name: name.slice(0, 80), items: JSON.stringify(items) });
          toast('Rutina guardada');
        } }, 'Guardar como rutina')));
  }

  async function finish() {
    const left = state.items.flatMap(pending);
    if (!state.items.some((i) => i.sets.some((s) => s.id))) {
      if (confirm('No has apuntado ninguna serie. ¿Descartar el entreno?')) { await discard(ctx, state); ctx.go('train'); }
      return;
    }
    if (!left.length) return close();
    sheet(left.length === 1 ? 'Queda 1 serie sin hacer' : `Quedan ${left.length} series sin hacer`,
      h('p', {}, 'Toca el motivo y quedará apuntado:'),
      chips(REASON_LIST, null, guard(async (reason) => {
        for (const { item, set, index } of left) await skip(item, set, index, reason);
        closeSheet(); await close();
      }), 'Motivo'),
      h('button', { class: 'wide', id: 'finish-anyway', onclick: () => { closeSheet(); close(); } }, 'Terminar sin apuntarlas'),
      h('button', { class: 'wide', onclick: closeSheet }, 'Seguir entrenando'));
  }

  // Mientras no hay nada apuntado, lo primero es calentar para lo que toca.
  const warmed = () => { state.warmed = true; persist(); };
  const warm = !state.warmed && !state.items.some((i) => i.sets.some((s) => s.id))
    && warmup(ctx, { title: state.title, items: state.items }, await ctx.list('checks'), { short: state.items.length > 0 && state.items.length <= 3 });

  add(root,
    h('section', {}, h('h2', {}, state.title), h('div', { class: 'stats' }, stat(clock, 'tiempo'), stat(doneSets, 'series hechas'), stat(moved, 'movidos')),
      state.basis && why(state.basis.ids, state.basis.note, '¿En qué se basa?')),
    warm && warmCard(ctx, warm, () => { warmed(); ctx.go('workout'); }, warmed),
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

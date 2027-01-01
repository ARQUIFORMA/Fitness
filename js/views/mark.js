// Una marca: progreso, qué peso ponerte, objetivo y plan. También el formulario para apuntarlas.
import { add, h, icon, field, options, toast, sheet, closeSheet, row, stat, empty, heading, lineChart, chips, meter, shortDate, num } from '../ui.js';
import { fromKg, toKg, parseNum, parseMark, fmtMark, localDate, weekDays } from '../logic.js';
import { METRICS, SPORTS, metricFor, allEntries, groups, keyOf, value, score, loadFor, reliability, warmupSets, plausibleTime, FOCUS } from '../marks.js';
import { goalPlan, progressTo } from '../goals.js';
import { EXERCISES } from '../data.js';
import { why } from '../science.js';
import { launch, startWorkout } from './workout.js';

const unitOf = (ctx) => ctx.user.profile?.unit || 'kg';
const stepOf = (unit) => (unit === 'lb' ? 5 : 2.5);
let focus = 'fuerza';

const distance = (m) => (m >= 1000 ? `${num(m / 1000, 2)} km` : `${num(m, 2)} m`);
export function format(metric, v, unit) {
  if (v == null) return '–';
  if (metric === 'weight') return `${num(fromKg(v, unit), 1)} ${unit}`;
  if (metric === 'reps') return `${num(v)} reps`;
  return metric === 'distance' ? distance(v) : fmtMark(v);
}
export const title = (m) => `${m.exercise}${m.metric === 'time' ? ` ${distance(m.meters)}` : keyOf(m).endsWith('lastre') ? ' con lastre' : ''}`;
const describe = (e, unit) => {
  if (e.metric === 'weight') return `${num(fromKg(e.weight_kg, unit), 1)} ${unit} × ${e.reps}`;
  if (e.metric === 'reps') return `${e.reps} reps${e.weight_kg ? ` con ${num(fromKg(e.weight_kg, unit), 1)} ${unit}` : ''}`;
  return format(e.metric, value(e), unit);
};
export function goalText(goal, unit) {
  if (goal.metric === 'weight') return `${num(fromKg(goal.weight_kg, unit), 1)} ${unit} × ${goal.reps}`;
  return format(goal.metric, value(goal), unit);
}

/** Fila de un objetivo con lo que llevas. */
export function goalRow(ctx, goal, entries) {
  const { progress, current, estimated } = progressTo(goal, entries);
  return row({
    kind: 'k-hyrox', title: `${title(goal)}: ${goalText(goal, unitOf(ctx))}`,
    detail: current === null ? 'Aún sin marca de partida' : `${estimated ? 'Estimado ahora' : 'Ahora'} ${format(goal.metric, current, unitOf(ctx))}, ${Math.floor(progress * 100)} %`,
    onclick: () => ctx.go('mark', { key: keyOf(goal) }),
  });
}

/** Panel para apuntar una marca, o un objetivo si `asGoal`. */
export async function markForm(ctx, preset = {}, asGoal = false) {
  const unit = unitOf(ctx);
  const marks = await ctx.list('marks');
  const names = [...new Set([...SPORTS, ...marks.map((m) => m.exercise), ...EXERCISES.map((e) => e.name)])];
  const input = (id, attrs = {}) => h('input', { id, autocomplete: 'off', ...attrs });
  const exercise = input('mark-exercise', { list: 'exercise-names', maxlength: '80', value: preset.exercise ?? '', placeholder: 'Press banca, Correr, Nadar crol…' });
  const metric = h('select', { id: 'mark-metric', value: preset.metric ?? metricFor(preset.exercise ?? ''), onchange: () => paint() }, options(Object.entries(METRICS)));
  const weight = input('mark-weight', { inputmode: 'decimal', value: preset.weight_kg ? String(fromKg(preset.weight_kg, unit)) : '' });
  const reps = input('mark-reps', { inputmode: 'numeric', value: preset.reps ? String(preset.reps) : '' });
  const time = input('mark-time', { placeholder: '1:20 o 45,3', value: preset.seconds ? fmtMark(preset.seconds).replace(' s', '') : '' });
  const meters = input('mark-meters', { inputmode: 'decimal', placeholder: '100, 5000…', value: preset.meters ? String(preset.meters) : '' });
  const date = input('mark-date', { type: 'date', value: asGoal ? preset.due ?? '' : localDate(), ...(asGoal ? { min: localDate() } : { max: localDate() }) });
  const days = h('select', { id: 'mark-days', value: String(preset.days || ctx.user.profile?.days_week || 3) }, options([1, 2, 3, 4, 5, 6, 7].map((d) => [d, `${d}`])));
  const note = input('mark-note', { maxlength: '120' });
  const fields = h('div', { class: 'grid' });

  const NEEDS = { weight: ['weight', 'reps'], reps: ['reps', 'weight'], time: ['meters', 'time'], hold: ['time'], distance: ['meters'] };
  function paint() {
    const m = metric.value;
    const all = {
      weight: field(m === 'reps' ? `Lastre (${unit}, opcional)` : `Peso (${unit})`, weight), reps: field('Repeticiones', reps),
      meters: field('Distancia (metros)', meters), time: field(m === 'hold' ? 'Tiempo aguantado' : 'Tiempo', time),
    };
    fields.replaceChildren(...NEEDS[m].map((k) => all[k]));
  }
  exercise.addEventListener('change', () => { metric.value = metricFor(exercise.value.trim()); paint(); });
  paint();

  async function submit() {
    const name = exercise.value.trim().slice(0, 80);
    const m = metric.value;
    if (!name) return toast('Escribe el ejercicio o deporte');
    /** @type {Record<string, any>} */
    const data = { exercise: name, metric: m, role: asGoal ? 'goal' : 'mark', date: asGoal ? localDate() : date.value || localDate() };
    for (const key of NEEDS[m]) {
      if (key === 'time') data.seconds = Math.round(parseMark(time.value) * 100) / 100;
      else if (key === 'reps') data.reps = parseNum(reps.value);
      else if (key === 'meters') data.meters = parseNum(meters.value);
      else if (weight.value.trim() || m === 'weight') data.weight_kg = toKg(parseNum(weight.value), unit);
    }
    if ('seconds' in data && !(data.seconds > 0 && data.seconds <= 1000000)) return toast('Escribe el tiempo como 1:20 o 45,3');
    if ('reps' in data && !(Number.isInteger(data.reps) && data.reps >= 1 && data.reps <= 10000)) return toast('Revisa las repeticiones');
    if ('meters' in data && !(data.meters > 0 && data.meters <= 1000000)) return toast('Revisa la distancia en metros');
    if (m === 'time' && !plausibleTime(name, data.meters, data.seconds)) return toast('Ese tiempo es demasiado rápido: escríbelo como mm:ss');
    if ('weight_kg' in data && !(data.weight_kg >= 0 && data.weight_kg <= 1000 && (m !== 'weight' || data.weight_kg > 0))) return toast('Revisa el peso');
    if (asGoal) {
      const old = marks.find((x) => x.role === 'goal' && keyOf(x) === keyOf(data));
      if (old) Object.assign(data, { id: old.id, created_at_utc: old.created_at_utc, date: old.date });
      data.days = Number(days.value);
      if (date.value) {
        if (date.value < localDate()) return toast('La fecha del objetivo ya pasó');
        data.due = date.value;
      }
    } else if (note.value.trim()) data.note = note.value.trim();
    await ctx.save('marks', data);
    closeSheet();
    toast(asGoal ? 'Objetivo guardado' : 'Marca guardada');
    if (preset.then) preset.then();
    else ctx.go('mark', { key: keyOf(data) });
  }

  sheet(asGoal ? 'Mi objetivo' : 'Apuntar marca',
    field('Ejercicio o deporte', exercise), h('datalist', { id: 'exercise-names' }, names.map((n) => h('option', { value: n }))),
    field('Qué mides', metric), fields,
    field(asGoal ? 'Fecha límite (opcional)' : 'Fecha', date),
    asGoal ? field('Días por semana que le dedicas', days) : field('Nota (opcional)', note),
    h('button', { class: 'primary', id: 'save-mark', onclick: submit }, 'Guardar'));
}

function loads(ctx, exercise, orm) {
  const unit = unitOf(ctx), step = stepOf(unit);
  const max = fromKg(orm, unit);
  const barbell = EXERCISES.find((e) => e.name === exercise)?.equipment === 'barra';
  const reps = h('input', { id: 'calc-reps', inputmode: 'numeric', value: '5' });
  const rir = h('select', { id: 'calc-rir', value: '2' }, options([0, 1, 2, 3, 4].map((v) => [v, `${v}`])));
  const out = h('p', { class: 'hint', id: 'calc-out' });
  const calc = () => {
    const r = parseNum(reps.value);
    out.textContent = r >= 1 && r <= 30 ? `Pon ${num(loadFor(max, r, Number(rir.value), step), 1)} ${unit}` : 'Entre 1 y 30 repeticiones';
  };
  reps.addEventListener('input', calc);
  rir.addEventListener('change', calc);
  calc();

  const card = h('section', { class: 'block k-gym', id: 'prescription' });
  const paint = () => {
    const f = FOCUS[focus];
    const load = loadFor(max * f.pct, 1, 0, step);
    const warm = warmupSets(load, barbell ? (unit === 'lb' ? 45 : 20) : 0, step);
    card.replaceChildren();
    add(card,
      chips(Object.entries(FOCUS).map(([id, x]) => [id, x.label]), focus, (id) => { focus = id; paint(); }, 'Qué buscas'),
      h('h3', {}, `${f.sets} × ${f.reps} con ${num(load, 1)} ${unit}`),
      h('p', {}, `Descansa ${f.rest} s. ${f.text}`),
      warm.length > 0 && h('p', { class: 'muted small' }, `Antes: ${warm.map((s) => `${num(s.kg, 1)} × ${s.reps}`).join(', ')}.`),
      why(f.ids),
      h('button', { class: 'primary k-gym', id: 'train-now', onclick: () => startWorkout(ctx, `${f.label}: ${exercise}`.slice(0, 80), [{
        exercise, rest: f.rest,
        detail: [...warm.map((s) => ({ kg: toKg(s.kg, unit), reps: s.reps, warmup: true })), ...Array.from({ length: f.sets }, () => ({ kg: toKg(load, unit), reps: f.reps }))],
      }]) }, 'Entrenar esto ahora'));
  };
  paint();

  return [
    heading('Qué peso ponerte'), card,
    h('section', { class: 'block' },
      h('table', {}, h('tr', {}, h('th', {}, 'Repeticiones máximas'), h('th', {}, unit)),
        [1, 2, 3, 5, 8, 10, 12].map((r) => h('tr', {}, h('td', {}, String(r)), h('td', {}, num(loadFor(max, r, 0, step), 1))))),
      h('div', { class: 'grid' }, field('Quiero hacer (reps)', reps), field('Dejando en reserva', rir)), out,
      why(['maximo'])),
  ];
}

function plan(ctx, goal, entries, doneTitles) {
  const unit = unitOf(ctx);
  const options_ = { days: Number(goal.days) || Number(ctx.user.profile?.days_week) || 3, kgStep: toKg(stepOf(unit), unit) };
  const now = goalPlan(goal, entries, options_);
  const list = (p, current) => h('ul', { class: 'list', id: current ? 'plan-week' : null }, p.sessions.map((s) => row({
    kind: 'k-hyrox', title: s.title, detail: s.detail || s.items?.map((i) => i.exercise).join(', '),
    right: current && doneTitles.includes(s.title) ? h('span', { class: 'done-mark', role: 'img', 'aria-label': 'Hecha esta semana' }, icon('check')) : null,
    onclick: () => launch(ctx, s, 'run'),
  })));
  return [
    heading('Tu objetivo', h('button', { id: 'edit-goal', onclick: () => markForm(ctx, goal, true) }, 'Cambiar')),
    h('section', { class: 'block k-hyrox' }, h('div', { class: 'stats' }, stat(goalText(goal, unit), 'meta'), goal.due && stat(shortDate(goal.due), 'fecha')),
      now.current === null ? h('p', { class: 'muted' }, 'Aún sin marca de partida: apunta una y verás cuánto te falta.') : meter(now.progress, 1, `${Math.floor(now.progress * 100)} %`),
      now.warn && h('p', { class: 'hint' }, now.warn)),
    now.sessions.length > 0 && heading(`Semana ${now.week} de ${now.total}: ${now.phase.toLowerCase()}`),
    now.sessions.length > 0 && list(now, true),
    now.sessions.length > 0 && h('details', {}, h('summary', {}, 'Próximas semanas'), [1, 2, 3].filter((o) => now.week + o <= now.total).map((offset) => {
      const p = goalPlan(goal, entries, { ...options_, offset });
      return h('details', {}, h('summary', {}, `Semana ${p.week}, ${p.phase.toLowerCase()}`), list(p, false));
    })),
    now.notes.length > 0 && h('section', { class: 'block' }, now.notes.map(([text, ids]) => h('div', { class: 'note' }, h('p', {}, text), ids && why(ids)))),
    h('button', { class: 'wide danger', onclick: async () => { if (confirm('¿Quitar este objetivo?')) { await ctx.remove(goal.id); ctx.render(); } } }, 'Quitar objetivo'),
  ];
}

export async function render(root, ctx) {
  const unit = unitOf(ctx);
  const [marks, sets, sessions, runs] = await Promise.all(['marks', 'sets', 'sessions', 'runs'].map((t) => ctx.list(t)));
  const entries = allEntries(marks, sets);
  const { key } = ctx.params;
  const group = groups(entries).find((g) => g.key === key);
  const goal = marks.find((m) => m.role === 'goal' && keyOf(m) === key);
  const base = group ?? goal;
  const back = h('button', { class: 'why', onclick: () => ctx.go('progress', { tab: 'marks' }) }, 'Todas las marcas');
  if (!base) { add(root, back, empty('Esa marca ya no existe.')); return; }
  const { exercise, metric } = base;
  const week = weekDays();
  const done = [...sessions, ...runs].filter((x) => week.includes(localDate(x.started_at_utc))).map((x) => x.title);

  add(root, back, h('h2', {}, title(base)));
  if (group) {
    const best = group.best;
    const change = value(best) - value(group.first);
    const days = [...new Set(group.list.map((e) => e.date))];
    const points = days.map((date) => {
      const top = group.list.filter((e) => e.date === date).reduce((a, b) => (score(b) > score(a) ? b : a));
      return { date, value: metric === 'weight' ? fromKg(value(top), unit) : value(top) };
    });
    add(root,
      h('section', { class: 'block' }, h('div', { class: 'stats' },
        metric === 'weight'
          ? [stat(format('weight', value(best), unit), best.reps === 1 ? 'tu máximo' : '1RM estimado'), stat(describe(best, unit), reliability(best.reps))]
          : stat(describe(best, unit), 'mejor marca'),
        change !== 0 && stat(`${change > 0 ? '+' : '−'}${format(metric, Math.abs(change), unit)}`, 'desde el primer día'),
        stat(String(days.length), days.length === 1 ? 'día' : 'días'))),
      points.length > 1 && h('section', { class: 'block k-gym' }, lineChart([{ points: points.slice(-60), dots: true }], `Progreso en ${title(base)}`)));
    if (metric === 'weight') add(root, ...loads(ctx, exercise, value(best)));
  }

  if (goal) add(root, ...plan(ctx, goal, entries, done));
  else add(root, h('button', { class: 'primary', id: 'set-goal', onclick: () => markForm(ctx, { ...group.best, role: 'goal' }, true) }, 'Ponerme un objetivo'));

  if (group) {
    add(root,
      heading('Historial', h('button', { id: 'add-entry', onclick: () => markForm(ctx, { exercise, metric, meters: group.meters }) }, 'Apuntar')),
      h('ul', { class: 'list', id: 'entries' }, [...group.list].reverse().slice(0, 40).map((e) => row({
        kind: 'k-gym', title: describe(e, unit), detail: `${shortDate(e.date)}, ${e.workout ? 'de un entreno' : e.note || 'apuntada'}`,
        // Lo de un entreno también se puede borrar: se quita esa serie.
        right: h('button', { type: 'button', class: 'icon', 'aria-label': `Borrar ${describe(e, unit)}`, onclick: async () => {
          if (!confirm(e.workout ? '¿Borrar esta serie del entreno?' : '¿Borrar esta marca?')) return;
          await ctx.remove(e.workout ? e.set_id : e.id);
          ctx.render();
        } }, icon('close')),
      }))));
  }
}

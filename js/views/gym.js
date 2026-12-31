import { h, field, options, toast, startRest, unlockAudio } from '../ui.js';
import { e1rm, suggestNext, platesPerSide, localDate, fromKg, toKg, parseNum, loadCheck } from '../logic.js';

const EXERCISES = ['Sentadilla', 'Press banca', 'Peso muerto', 'Press militar', 'Remo con barra', 'Dominadas', 'Hip thrust',
  'Prensa de piernas', 'Jalón al pecho', 'Remo en polea', 'Extensión de cuádriceps', 'Curl femoral', 'Press inclinado mancuernas',
  'Curl de bíceps', 'Extensión de tríceps'];
let current = null;
let rest = 120;
let superset = '';

export async function render(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const today = localDate();
  const sets = (await ctx.list('sets')).sort((a, b) => a.done_at_utc.localeCompare(b.done_at_utc));
  const isToday = (s) => localDate(s.done_at_utc) === today;
  current ??= sets.filter(isToday).at(-1)?.exercise ?? sets.at(-1)?.exercise ?? EXERCISES[0];
  const names = [...new Set([current, ...sets.map((s) => s.exercise), ...EXERCISES])];

  const history = sets.filter((s) => s.exercise === current);
  const past = history.filter((s) => !isToday(s));
  const lastDay = past.length ? localDate(past.at(-1).done_at_utc) : null;
  const last = past.filter((s) => localDate(s.done_at_utc) === lastDay);
  const todayThis = history.filter(isToday);
  const next = suggestNext(last.map((s) => ({ weight: fromKg(s.weight_kg, unit), reps: s.reps, rpe: s.rpe })), unit === 'lb' ? 5 : 2.5);
  const bestKg = Math.max(0, ...history.map((s) => s.weight_kg));
  const best1rm = Math.max(0, ...history.map((s) => e1rm(s.weight_kg, s.reps, s.rir) ?? 0));
  const previous = todayThis.at(-1);
  const prefill = previous ? { weight: fromKg(previous.weight_kg, unit), reps: previous.reps } : next;

  const weight = h('input', { id: 'weight', inputmode: 'decimal', autocomplete: 'off', value: String(prefill?.weight ?? '') });
  const reps = h('input', { id: 'reps', inputmode: 'numeric', autocomplete: 'off', value: String(prefill?.reps ?? '') });
  const rpe = h('select', { id: 'rpe' }, options([['', '–'], ...[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => [v, v])]));
  const rir = h('input', { id: 'rir', inputmode: 'numeric', autocomplete: 'off' });
  const group = h('select', { id: 'superset', value: superset, onchange: () => { superset = group.value; } }, options([['', 'No'], ['A', 'A'], ['B', 'B'], ['C', 'C']]));
  const restPick = h('select', { id: 'rest-pick', value: String(rest), onchange: () => { rest = Number(restPick.value); } }, options([60, 90, 120, 180, 240].map((v) => [v, `${v} s`])));
  const note = h('input', { id: 'note', maxlength: '120', placeholder: 'Asiento 4, polea 7…', value: [...history].reverse().find((s) => s.setup_note)?.setup_note ?? '' });

  let saving = false;
  async function saveSet(event) {
    event.preventDefault();
    if (saving) return; // doble toque
    unlockAudio();
    const kg = toKg(parseNum(weight.value), unit);
    const n = parseNum(reps.value);
    const check = loadCheck(kg, n, bestKg);
    if (check?.block) return toast(check.msg);
    if (check && !confirm(check.msg)) return;
    const extra = rir.value === '' ? null : parseNum(rir.value);
    if (extra !== null && !(Number.isInteger(extra) && extra >= 0 && extra <= 10)) return toast('RIR entre 0 y 10');
    saving = true;
    try {
      const now = new Date().toISOString();
      const session = (await ctx.list('sessions')).find((s) => s.kind === 'gym' && localDate(s.started_at_utc) === today)
        ?? await ctx.save('sessions', { kind: 'gym', started_at_utc: now });
      await ctx.save('sets', {
        session_id: session.id, exercise: current, set_index: Math.min(100, todayThis.length + 1), reps: n, weight_kg: kg,
        done_at_utc: now, rest_s: rest, ...(rpe.value && { rpe: Number(rpe.value) }), ...(extra !== null && { rir: extra }),
        ...(superset && { superset }), ...(note.value.trim() && { setup_note: note.value.trim() }),
      });
      startRest(rest);
      await ctx.render();
    } catch (e) {
      toast(e.message);
    } finally {
      saving = false;
    }
  }

  const describe = (s) => `${fromKg(s.weight_kg, unit)} ${unit} × ${s.reps}${s.rpe ? ` · RPE ${s.rpe}` : ''}`;
  const bar = h('select', { id: 'bar' }, options((unit === 'lb' ? [45, 35] : [20, 15, 10]).map((v) => [v, `${v} ${unit}`])));
  const platesOut = h('p', { id: 'plates-out' });
  const calc = () => {
    const r = platesPerSide(parseNum(weight.value), Number(bar.value), unit === 'lb' ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25]);
    platesOut.textContent = r ? `Por lado: ${r.plates.join(' + ') || 'sin discos'}${r.missing ? ` (faltan ${r.missing} ${unit})` : ''}` : 'Escribe un peso igual o mayor que la barra';
  };
  weight.addEventListener('input', calc);
  bar.addEventListener('change', calc);

  const newName = h('input', { id: 'new-exercise', maxlength: '80', placeholder: 'Nombre del ejercicio' });
  const todays = sets.filter(isToday);

  root.append(
    h('section', { class: 'card' },
      field('Ejercicio', h('select', { id: 'exercise', value: current, onchange: (e) => { current = e.target.value; ctx.render(); } }, options(names.map((n) => [n, n])))),
      h('details', {}, h('summary', {}, 'Nuevo ejercicio'), newName,
        h('button', { type: 'button', onclick: () => { if (newName.value.trim()) { current = newName.value.trim(); ctx.render(); } } }, 'Usar')),
      last.length
        ? h('p', {}, `Última vez (${lastDay}): ${last.map(describe).join(' · ')}`)
        : h('p', { class: 'muted' }, 'Sin sesiones anteriores de este ejercicio.'),
      next && h('p', { class: 'hint' }, `Sugerencia: ${next.weight} ${unit} × ${next.reps}. ${next.why}.`),
      best1rm > 0 && h('p', { class: 'muted' }, `Mejor 1RM estimado: ${fromKg(best1rm, unit)} ${unit}`)),
    h('form', { class: 'card', onsubmit: saveSet },
      h('div', { class: 'grid' }, field(`Peso (${unit})`, weight), field('Reps', reps), field('RPE', rpe), field('RIR', rir), field('Superserie', group), field('Descanso', restPick)),
      field('Ajuste de máquina', note),
      h('button', { class: 'primary', id: 'save-set' }, 'Guardar serie'),
      h('details', {}, h('summary', { onclick: calc }, 'Calculadora de discos'), field('Barra', bar), platesOut)),
    h('section', { class: 'card' },
      h('h3', {}, 'Hoy'),
      todays.length ? h('ul', { class: 'list', id: 'today' }, todays.map((s) => h('li', { 'data-id': s.id, 'data-status': s._status },
        h('span', {}, `${s.exercise}${s.superset ? ` [${s.superset}]` : ''} · ${describe(s)}`),
        h('button', { class: 'icon', 'aria-label': 'Borrar serie', onclick: async () => { if (confirm('¿Borrar esta serie?')) { await ctx.remove(s.id); ctx.render(); } } }, '✕'))))
        : h('p', { class: 'muted' }, 'Todavía no hay series. Elige ejercicio y guarda la primera.')),
  );
}

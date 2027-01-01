// Totales del historial: cuánto se ha hecho por semana, mes y año, equilibrio y récords por batir.
import { add, h, chips, heading, row, stat, meter, barChart, sheet, closeSheet, num } from '../ui.js';
import { localDate, fromKg, fmtMark } from '../logic.js';
import { buckets, byExercise, daysPer, doneList, analysis, nextMilestone, amount } from '../stats.js';
import { allEntries, groups, value } from '../marks.js';
import { activityByDay } from '../schedule.js';
import { why } from '../science.js';
import { format, title } from './mark.js';

const PERIODS = [['week', 'Semana'], ['month', 'Mes'], ['year', 'Año']];
const WORDS = { week: ['Esta semana. La anterior', 'por semana'], month: ['Este mes. El anterior', 'por mes'], year: ['Este año. El anterior', 'por año'] };
let period = 'week';
let all = false;

function detail(ctx, name, done, entries) {
  const unit = ctx.user.profile?.unit || 'kg';
  const item = byExercise(done, period).find((r) => r.name === name);
  const year = byExercise(done, 'year').find((r) => r.name === name)?.values.at(-1) ?? 0;
  const next = nextMilestone(year, item.unit);
  const records = groups(entries.filter((e) => e.exercise === name));
  const beat = (g) => {
    const b = g.best;
    if (g.metric === 'reps') return `${b.reps + 1} repeticiones${b.weight_kg ? ` con ${num(fromKg(b.weight_kg, unit), 1)} ${unit}` : ' seguidas'}`;
    if (g.metric === 'hold') return fmtMark(b.seconds + 5);
    if (g.metric === 'weight') return `${num(fromKg(b.weight_kg, unit) + (unit === 'lb' ? 5 : 2.5), 1)} ${unit} × ${b.reps}`;
    if (g.metric === 'time') return `menos de ${fmtMark(b.seconds)}`;
    return `más de ${format(g.metric, value(b), unit)}`;
  };
  sheet(name,
    barChart(buckets(period).map((b, i) => ({ label: b.label, value: item.values[i] })), `${name} ${WORDS[period][1]}`),
    h('p', {}, `Este año: ${amount(year, item.unit)}.${next ? ` Siguiente hito: ${amount(next, item.unit)}, te faltan ${amount(next - year, item.unit)}.` : ''}`),
    records.map((g) => h('section', { class: 'block k-hyrox' }, h('h3', {}, `Récord: ${format(g.metric, value(g.best), unit)}`),
      h('p', { class: 'muted' }, `${title(g)}. Para batirlo: ${beat(g)}.`),
      h('button', { class: 'wide', onclick: () => { closeSheet(); ctx.go('mark', { key: g.key }); } }, 'Ver progreso'))));
}

function review(ctx, a, unit) {
  const max = Math.max(...a.zones.map((z) => z.sets));
  if (!max && !a.km) return null;
  const goal = ctx.user.profile?.goal;
  const low = a.zones.reduce((x, z) => (z.sets < x.sets ? z : x));
  const high = a.zones.find((z) => z.sets === max);
  const lines = [
    `Media: ${num(a.perWeek, 1)} días de entreno por semana.`,
    max > 0 && (low.sets < max / 2 ? `Lo más flojo: ${low.label.toLowerCase()} (${low.sets} series frente a ${max} de ${high.label.toLowerCase()}).` : 'Empuje, tirón, piernas y tronco van bastante equilibrados.'),
    (a.km > 0 || ['atleta', 'resistencia', 'hyrox'].includes(goal)) && (a.km ? `Carrera: ${num(a.km, 1)} km${a.kmBefore ? `, antes ${num(a.kmBefore, 1)}` : ''}.` : 'Para tu objetivo falta carrera: ni un kilómetro apuntado.'),
    a.lift && `Más fuerte en ${a.lift.exercise}: máximo estimado de ${num(fromKg(a.lift.from, unit), 1)} a ${num(fromKg(a.lift.to, unit), 1)} ${unit}.`,
  ];
  return h('section', { class: 'block k-gym', id: 'analysis' }, h('h3', {}, 'Tus últimas 4 semanas'),
    max > 0 && a.zones.map((z) => meter(z.sets, max, `${z.label} ${z.sets}`)),
    lines.filter(Boolean).map((l) => h('p', { class: 'small' }, l)),
    why(['volumen', 'acsm2026'], 'Las barras son las series que apuntas en cada zona. Los estudios hablan de unas 10 semanales por músculo; buscar equilibrio entre zonas es criterio de entrenador.'));
}

/** Bloque de totales; null si todavía no hay nada hecho. */
export function totals(ctx, { sets, runs, sessions, marks }) {
  const done = doneList(sets, runs);
  const days = new Set(activityByDay(sessions, runs, sets).keys());
  if (!days.size) return null;
  const unit = ctx.user.profile?.unit || 'kg';
  const entries = allEntries(marks, sets);
  const today = localDate();
  const box = h('div', { class: 'view', id: 'totals' });

  function paint() {
    const rows = byExercise(done, period, today);
    const trained = daysPer(days, period, today);
    const [before, now] = trained.slice(-2).map((t) => t.value);
    const reps = rows.filter((r) => r.unit === 'reps').reduce((s, r) => s + r.values.at(-1), 0);
    const km = rows.filter((r) => r.unit === 'km').reduce((s, r) => s + r.values.at(-1), 0);
    const line = (r) => {
      const prev = r.values.at(-2), kg = r.kg.at(-1);
      return [prev > 0 && `Antes ${amount(prev, r.unit)}${r.values.at(-1) > prev ? ', superado' : ''}`, kg > 0 && `${num(fromKg(kg, unit))} ${unit} movidos`].filter(Boolean).join(', ') || null;
    };
    box.replaceChildren();
    add(box,
      chips(PERIODS, period, (p) => { period = p; paint(); }, 'Periodo'),
      h('section', { class: 'block k-gym' },
        h('div', { class: 'stats' }, stat(String(now), now === 1 ? 'día entrenado' : 'días entrenados'), stat(num(reps), 'reps'), stat(num(km, 1), 'km')),
        h('p', { class: 'muted small' }, `${WORDS[period][0]}: ${before} ${before === 1 ? 'día' : 'días'}.`),
        barChart(trained, `Días entrenados ${WORDS[period][1]}`)),
      review(ctx, analysis({ sets, runs, days, today }), unit),
      rows.length > 0 && [heading('Por ejercicio'),
        h('ul', { class: 'list', id: 'by-exercise' }, (all ? rows : rows.slice(0, 6)).map((r) => row({
          kind: r.unit === 'km' ? 'k-run' : 'k-gym', title: r.name, detail: line(r),
          right: h('strong', {}, amount(r.values.at(-1), r.unit)), onclick: () => detail(ctx, r.name, done, entries),
        }))),
        !all && rows.length > 6 && h('button', { class: 'wide', onclick: () => { all = true; paint(); } }, `Ver los ${rows.length}`)]);
  }
  paint();
  return box;
}

// Progreso: historial, récords por ejercicio, volumen por músculo y peso corporal.
import { add, h, field, options, sheet, closeSheet, segmented, heading, row, empty, stat, meter, lineChart, share, shortDate, num } from '../ui.js';
import { fromKg, e1rm, volume, records, localDate, fmtTime, LABELS } from '../logic.js';
import { MUSCLES, MUSCLE_OF } from '../data.js';
import { startWorkout } from './workout.js';
import { detail as runDetail } from './run.js';

let tab = 'history';
let exercise = null;
const KINDS = { gym: 'Fuerza', hyrox: 'HYROX', home: 'En casa' };
const byTime = (a, b) => a.done_at_utc.localeCompare(b.done_at_utc);

async function history(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const [sessions, runs, sets, splits] = await Promise.all(['sessions', 'runs', 'sets', 'splits'].map((t) => ctx.list(t)));

  function open(session) {
    const own = sets.filter((s) => s.session_id === session.id).sort(byTime);
    const times = splits.filter((s) => s.session_id === session.id).sort((a, b) => a.seq - b.seq);
    const names = [...new Set(own.map((s) => s.exercise))];
    const describe = (s) => `${fromKg(s.weight_kg, unit)} ${unit} × ${s.reps}`;
    const title = session.title || KINDS[session.kind];
    sheet(title, h('p', { class: 'muted' }, shortDate(session.started_at_utc)),
      h('div', { class: 'stats' }, session.duration_s && stat(fmtTime(session.duration_s * 1000), 'duración'), own.length > 0 && stat(String(own.length), 'series'), own.length > 0 && stat(num(fromKg(volume(own), unit)), `${unit} movidos`)),
      names.length > 0 && h('ul', { class: 'list' }, names.map((n) => row({ kind: 'k-gym', title: n, detail: own.filter((s) => s.exercise === n).map(describe).join(', ') }))),
      times.length > 0 && h('ul', { class: 'list' }, times.map((s) => row({ kind: 'k-hyrox', title: LABELS[s.segment], right: h('strong', {}, fmtTime(s.duration_ms)) }))),
      names.length > 0 && h('button', { class: 'primary k-gym', onclick: () => startWorkout(ctx, title, names.map((n) => ({ exercise: n, sets: own.filter((s) => s.exercise === n).length }))) }, 'Repetir este entreno'),
      h('div', { class: 'buttons' },
        h('button', { onclick: () => share(`${title}, ${shortDate(session.started_at_utc)}: ${names.map((n) => `${n} (${own.filter((s) => s.exercise === n).map(describe).join(', ')})`).join('; ') || fmtTime((session.duration_s || 0) * 1000)}`) }, 'Compartir'),
        h('button', { class: 'danger', onclick: async () => {
          if (!confirm('¿Borrar esta sesión y sus series?')) return;
          for (const s of [...own, ...times]) await ctx.remove(s.id);
          await ctx.remove(session.id);
          closeSheet(); ctx.render();
        } }, 'Borrar')));
  }

  const items = [
    ...sessions.map((s) => {
      const own = sets.filter((x) => x.session_id === s.id);
      const info = own.length ? `${own.length} series, ${num(fromKg(volume(own), unit))} ${unit}` : s.duration_s ? fmtTime(s.duration_s * 1000) : KINDS[s.kind];
      return { at: s.started_at_utc, node: row({ kind: `k-${s.kind}`, title: s.title || KINDS[s.kind], detail: `${shortDate(s.started_at_utc)}, ${info}`, onclick: () => open(s), attrs: { 'data-id': s.id, 'data-status': s._status } }) };
    }),
    ...runs.map((r) => ({ at: r.started_at_utc, node: row({ kind: 'k-run', title: `${num(r.distance_m / 1000, 2)} km`, detail: `${shortDate(r.started_at_utc)}, ${fmtTime(r.duration_s * 1000)}`, onclick: () => runDetail(ctx, r), attrs: { 'data-id': r.id, 'data-status': r._status } }) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  add(root, items.length ? h('ul', { class: 'list', id: 'history' }, items.slice(0, 80).map((i) => i.node)) : empty('Aquí verás cada entreno que guardes.'));
}

async function exercises(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const sets = (await ctx.list('sets')).sort(byTime);
  if (!sets.length) { add(root, empty('Marca tu primera serie y verás aquí tu progreso y tus récords.')); return; }
  const names = [...new Set([...sets].reverse().map((s) => s.exercise))];
  if (!names.includes(exercise)) exercise = names[0];
  const own = sets.filter((s) => s.exercise === exercise);
  const best = records(own)[exercise];
  const days = [...new Set(own.map((s) => localDate(s.done_at_utc)))];
  const weighted = best.weight > 0;
  const points = days.map((date) => {
    const day = own.filter((s) => localDate(s.done_at_utc) === date);
    const value = weighted ? Math.max(...day.map((s) => e1rm(s.weight_kg, s.reps, s.rir) ?? s.weight_kg)) : Math.max(...day.map((s) => s.reps));
    return { date, value: weighted ? fromKg(value, unit) : value };
  });
  const select = h('select', { id: 'progress-exercise', value: exercise, onchange: () => { exercise = select.value; ctx.render(); } }, options(names.map((n) => [n, n])));
  add(root, 
    field('Ejercicio', select),
    h('section', { class: 'block' }, h('div', { class: 'stats' },
      weighted && stat(`${fromKg(best.e1rm || best.weight, unit)}`, `1RM estimado (${unit})`),
      weighted && stat(`${fromKg(best.weight, unit)}`, `máximo (${unit})`),
      stat(String(best.reps), 'reps en una serie'), stat(String(days.length), days.length === 1 ? 'día' : 'días'))),
    points.length > 1
      ? h('section', { class: 'block k-gym' }, h('h3', {}, weighted ? '1RM estimado' : 'Mejor serie'), lineChart([{ points: points.slice(-60), dots: true }], `Progreso en ${exercise}`))
      : empty('La gráfica aparece a partir del segundo día.'),
    heading('Últimas veces'),
    h('ul', { class: 'list' }, days.slice(-8).reverse().map((date) => row({ kind: 'k-gym', title: shortDate(date), detail: own.filter((s) => localDate(s.done_at_utc) === date).map((s) => `${fromKg(s.weight_kg, unit)} × ${s.reps}`).join(', ') }))));
}

async function muscles(root, ctx) {
  const sets = (await ctx.list('sets')).filter((s) => Date.now() - Date.parse(s.done_at_utc) < 7 * 864e5);
  const count = {};
  for (const s of sets) {
    const m = MUSCLE_OF[s.exercise];
    if (m) count[m] = (count[m] ?? 0) + 1;
  }
  add(root, 
    h('p', { class: 'muted' }, 'Series por músculo en los últimos 7 días. Para ganar músculo, de 10 a 20 a la semana suele ser un buen rango.'),
    h('section', { class: 'block k-gym', id: 'muscles' }, Object.entries(MUSCLES).filter(([k]) => k !== 'total' || count[k]).map(([k, label]) => meter(count[k] ?? 0, 20, `${label} ${count[k] ?? 0}`))));
}

async function weight(root, ctx) {
  const box = h('div', { class: 'view' });
  add(root, box);
  await (await import('./body.js')).render(box, ctx);
}

const SECTIONS = { history, exercises, muscles, weight };

export async function render(root, ctx) {
  if (ctx.params.tab) { tab = ctx.params.tab; delete ctx.params.tab; }
  add(root, segmented([['history', 'Historial'], ['exercises', 'Récords'], ['muscles', 'Músculos'], ['weight', 'Peso']], tab, (t) => { tab = t; ctx.render(); }));
  await SECTIONS[tab](root, ctx);
}

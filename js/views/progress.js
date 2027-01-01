// Progreso: historial, marcas y objetivos, volumen por músculo y peso corporal.
import { add, h, sheet, closeSheet, segmented, heading, row, empty, stat, meter, share, shortDate, num, toast } from '../ui.js';
import { fromKg, toKg, parseNum, volume, working, fmtTime, LABELS, REASONS } from '../logic.js';
import { parseDuration } from '../adjust.js';
import { MUSCLES, MUSCLE_OF, TIMED } from '../data.js';
import { allEntries, groups, value } from '../marks.js';
import { why, allSources } from '../science.js';
import { markForm, goalRow, format, title } from './mark.js';
import { startWorkout } from './workout.js';
import { totals } from './totals.js';
import { detail as runDetail } from './run.js';

let tab = 'history';
const KINDS = { gym: 'Fuerza', hyrox: 'HYROX', home: 'En casa' };
const byTime = (a, b) => a.done_at_utc.localeCompare(b.done_at_utc);

async function history(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const [sessions, runs, sets, splits, marks] = await Promise.all(['sessions', 'runs', 'sets', 'splits', 'marks'].map((t) => ctx.list(t)));

  /** Corregir repeticiones, segundos o kilos ya apuntados. Con 0 se quita la serie. */
  function fix(session, own) {
    const names = [...new Set(own.map((s) => s.exercise))];
    const inputs = new Map();
    const box = (value, label, attrs = {}) => h('input', { inputmode: 'numeric', autocomplete: 'off', value, 'aria-label': label, ...attrs });
    const blocks = names.map((name) => h('section', { class: 'block', 'data-fix': name }, h('h3', {}, name),
      h('p', { class: 'muted small' }, TIMED.has(name) ? 'Segundos (o minutos:segundos)' : own.some((s) => s.exercise === name && s.weight_kg) ? `Repeticiones y ${unit}` : 'Repeticiones'),
      own.filter((s) => s.exercise === name).map((s, i) => {
        const reps = box(String(s.reps), `${name}, serie ${i + 1}`, { class: 'fix-reps' });
        const shown = String(fromKg(s.weight_kg || 0, unit));
        const kg = s.weight_kg ? box(shown, `${name}, ${unit} de la serie ${i + 1}`, { class: 'fix-kg', inputmode: 'decimal' }) : null;
        inputs.set(s, { reps, kg, shown });
        return h('div', { class: 'fix-row' }, h('small', {}, s.warmup ? 'Calentar' : `Serie ${i + 1}`), reps, kg);
      })));
    const save = async (e) => {
      const changes = [];
      for (const [s, { reps, kg, shown }] of inputs) {
        const value = TIMED.has(s.exercise) ? parseDuration(reps.value) : /^\s*\d+\s*$/.test(reps.value) ? Number(reps.value) : null;
        const weight = kg && kg.value !== shown ? parseNum(kg.value) : null;
        if (value === null || value > 500 || (weight !== null && !(weight >= 0 && toKg(weight, unit) <= 500))) return toast('Revisa los números');
        if (value !== s.reps || weight !== null) changes.push([s, value, weight]);
      }
      e.target.disabled = true;
      for (const [s, value, weight] of changes) {
        if (value === 0) { await ctx.remove(s.id); continue; }
        const { _status, ...row } = s;
        await ctx.save('sets', { ...row, reps: value, ...(weight !== null && { weight_kg: toKg(weight, unit) }) });
      }
      closeSheet();
      ctx.render();
      toast(changes.length ? 'Corregido' : 'Sin cambios');
    };
    sheet('Corregir lo apuntado', h('p', { class: 'muted' }, 'Cambia el número. Con 0 se quita la serie.'), blocks,
      h('button', { type: 'button', class: 'primary', id: 'fix-save', onclick: save }, 'Guardar cambios'));
  }

  function open(session) {
    const own = sets.filter((s) => s.session_id === session.id).sort(byTime);
    const times = splits.filter((s) => s.session_id === session.id).sort((a, b) => a.seq - b.seq);
    const names = [...new Set(own.map((s) => s.exercise))];
    const qty = (s) => (TIMED.has(s.exercise) ? fmtTime(s.reps * 1000) : `${s.reps} reps`);
    const describe = (s) => (s.status === 'skipped' ? `no hecha (${REASONS[s.reason]?.toLowerCase() ?? 'sin motivo'})`
      : `${s.warmup ? 'calentar ' : ''}${s.weight_kg ? `${fromKg(s.weight_kg, unit)} ${unit} × ${s.reps}` : qty(s)}${s.status === 'partial' ? ` de ${s.plan_reps ?? '?'}${s.reason ? `, ${REASONS[s.reason].toLowerCase()}` : ''}` : ''}`);
    const title = session.title || KINDS[session.kind];
    const done = working(own);
    sheet(title, h('p', { class: 'muted' }, shortDate(session.started_at_utc)),
      h('div', { class: 'stats' }, session.duration_s && stat(fmtTime(session.duration_s * 1000), 'duración'), done.length > 0 && stat(String(done.length), 'series'), volume(own) > 0 && stat(num(fromKg(volume(own), unit)), `${unit} movidos`), session.rpe && stat(String(session.rpe), 'esfuerzo')),
      session.notes && h('p', { class: 'muted' }, session.notes),
      names.length > 0 && h('ul', { class: 'list' }, names.map((n) => row({ kind: 'k-gym', title: n, detail: own.filter((s) => s.exercise === n).map(describe).join(', ') }))),
      times.length > 0 && h('ul', { class: 'list' }, times.map((s) => row({ kind: 'k-hyrox', title: LABELS[s.segment], right: h('strong', {}, fmtTime(s.duration_ms)) }))),
      !own.length && session.kind !== 'gym' && h('button', { class: 'primary k-home', id: 'add-reps', onclick: () => ctx.go('reps', { id: session.id }) }, 'Apuntar repeticiones'),
      own.some((s) => s.status !== 'skipped') && h('button', { type: 'button', class: 'wide', id: 'fix-sets', onclick: () => fix(session, own.filter((s) => s.status !== 'skipped')) }, 'Corregir lo apuntado'),
      names.length > 0 && h('button', { class: 'primary k-gym', onclick: () => startWorkout(ctx, title, names.map((n) => ({ exercise: n, sets: own.filter((s) => s.exercise === n && !s.warmup).length || 1 }))) }, 'Repetir este entreno'),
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
      const own = working(sets.filter((x) => x.session_id === s.id));
      const info = own.length ? `${own.length} series${volume(own) ? `, ${num(fromKg(volume(own), unit))} ${unit}` : ''}` : s.duration_s ? fmtTime(s.duration_s * 1000) : KINDS[s.kind];
      return { at: s.started_at_utc, node: row({ kind: `k-${s.kind}`, title: s.title || KINDS[s.kind], detail: `${shortDate(s.started_at_utc)}, ${info}`, onclick: () => open(s), attrs: { 'data-id': s.id, 'data-status': s._status } }) };
    }),
    ...runs.map((r) => ({ at: r.started_at_utc, node: row({ kind: 'k-run', title: `${num(r.distance_m / 1000, 2)} km`, detail: `${shortDate(r.started_at_utc)}, ${fmtTime(r.duration_s * 1000)}`, onclick: () => runDetail(ctx, r), attrs: { 'data-id': r.id, 'data-status': r._status } }) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  add(root, totals(ctx, { sets, runs, sessions, marks }),
    items.length ? [heading('Entrenos'), h('ul', { class: 'list', id: 'history' }, items.slice(0, 80).map((i) => i.node))] : empty('Aquí verás cada entreno que guardes, cuánto haces cada semana y tus récords por batir.'));
}

async function marks(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const [list, sets] = await Promise.all([ctx.list('marks'), ctx.list('sets')]);
  const entries = allEntries(list, sets);
  const goals = list.filter((m) => m.role === 'goal');
  const all = groups(entries);
  const out = h('ul', { class: 'list', id: 'marks' });
  const search = h('input', { type: 'search', placeholder: 'Buscar marca', 'aria-label': 'Buscar marca', oninput: () => paint() });
  const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const paint = () => out.replaceChildren(...all.filter((g) => plain(title(g)).includes(plain(search.value.trim()))).map((g) => row({
    kind: 'k-gym', title: title(g), detail: `${shortDate(g.list.at(-1).date)}, ${g.list.length} ${g.list.length === 1 ? 'registro' : 'registros'}`,
    right: h('strong', {}, format(g.metric, value(g.best), unit)), onclick: () => ctx.go('mark', { key: g.key }),
  })));
  paint();
  add(root,
    h('div', { class: 'buttons' },
      h('button', { class: 'solid k-gym', id: 'new-mark', onclick: () => markForm(ctx) }, 'Apuntar marca'),
      h('button', { id: 'new-goal', onclick: () => markForm(ctx, {}, true) }, 'Nuevo objetivo')),
    goals.length > 0 && [heading('Mis objetivos'), h('ul', { class: 'list', id: 'goals' }, goals.map((g) => goalRow(ctx, g, entries)))],
    heading('Mis marcas'),
    all.length > 8 && search,
    all.length ? out : empty('Apunta un máximo o marca series en un entreno y aquí verás tus récords y qué peso ponerte.'),
    h('button', { class: 'why', id: 'sources', onclick: allSources }, 'Fuentes científicas'));
}

async function muscles(root, ctx) {
  const sets = working(await ctx.list('sets')).filter((s) => Date.now() - Date.parse(s.done_at_utc) < 7 * 864e5);
  const count = {};
  for (const s of sets) {
    const m = MUSCLE_OF[s.exercise];
    if (m) count[m] = (count[m] ?? 0) + 1;
  }
  add(root, 
    h('p', { class: 'muted' }, 'Series por músculo en los últimos 7 días, sin calentamientos. Para ganar músculo, apunta a unas 10 o más por semana.'),
    why(['acsm2026', 'volumen']),
    h('section', { class: 'block k-gym', id: 'muscles' }, Object.entries(MUSCLES).filter(([k]) => (k !== 'total' && k !== 'salto') || count[k]).map(([k, label]) => meter(count[k] ?? 0, 20, `${label} ${count[k] ?? 0}`))));
}

async function weight(root, ctx) {
  add(root, h('button', { class: 'wide', id: 'measure-fat', onclick: () => ctx.go('bodyfat') }, 'Medir mi grasa corporal'));
  const box = h('div', { class: 'view' });
  add(root, box);
  await (await import('./body.js')).render(box, ctx);
}

const SECTIONS = { history, marks, muscles, weight };

export async function render(root, ctx) {
  if (ctx.params.tab) { tab = ctx.params.tab; delete ctx.params.tab; }
  add(root, segmented([['history', 'Historial'], ['marks', 'Marcas'], ['muscles', 'Músculos'], ['weight', 'Peso']], tab, (t) => { tab = t; ctx.render(); }));
  await SECTIONS[tab](root, ctx);
}

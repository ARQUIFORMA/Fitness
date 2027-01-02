// Calendario: semana o mes, con lo hecho y lo previsto.
import { add, h, iconButton, segmented, row, sheet, closeSheet, toast, empty, field, download, num } from '../ui.js';
import { localDate, weekDays, fmtTime } from '../logic.js';
import { activePlan, weekSchedule, activityByDay, planStart, sessionKind, sickDays, trainingDays, chosenDays, daysFor, DAY_NAMES } from '../schedule.js';
import { prepare, preview } from './adjust.js';
import { warmup, warmSheet } from './warm.js';
import { reminderIcs } from '../stats.js';
import { currentLimits } from '../adapt.js';
import { parseScreen } from '../assess.js';
import { launch } from './workout.js';
import { saveProfile } from './profile.js';
import { named } from './howto.js';

const KINDS = { gym: 'Fuerza', run: 'Correr', hyrox: 'HYROX', home: 'En casa' };
const LETTERS = 'LMXJVSD';
let anchor = null;

const date = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const text = (iso, opts) => date(iso).toLocaleDateString('es-ES', opts);
const shift = (iso, days) => { const x = date(iso); x.setDate(x.getDate() + days); return localDate(x); };
const shiftMonth = (iso, n) => { const x = date(iso); return localDate(new Date(x.getFullYear(), x.getMonth() + n, 1, 12)); };
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const info = (a) => [a.meters && `${num(a.meters / 1000, 2)} km`, a.series && `${a.series} ${a.series === 1 ? 'serie' : 'series'}`, a.seconds && fmtTime(a.seconds * 1000)].filter(Boolean).join(', ');
const name = (a) => a.title || KINDS[a.kind];

export async function render(root, ctx) {
  const today = localDate();
  anchor ??= ctx.params.date ?? today;
  const mode = localStorage.getItem('fitness.calendar') === 'month' ? 'month' : 'week';
  const profile = ctx.user.profile ?? {};
  const [sessions, runs, sets, marks, foods, body, checks] = await Promise.all(['sessions', 'runs', 'sets', 'marks', 'foods', 'body', 'checks'].map((t) => ctx.list(t)));
  const done = activityByDay(sessions, runs, sets);
  const rest = currentLimits(profile, checks).some((l) => l.status === 'dolor') || parseScreen(profile.screen).flagged;
  const since = rest ? null : planStart(done, marks);

  const skip = sickDays(checks);
  // Lo previsto de cada semana se calcula una sola vez.
  const weeks = new Map();
  const planned = (iso) => {
    const start = weekDays(iso)[0];
    if (!weeks.has(start)) {
      const offset = Math.round((date(start).getTime() - date(weekDays(today)[0]).getTime()) / (7 * 864e5));
      const plan = offset >= 0 && offset < 30 ? activePlan({ profile, marks, sets, checks, today, offset }) : null;
      weeks.set(start, plan && { plan, ...weekSchedule({ sessions: plan.sessions, days: plan.days, start, today, done, since, skip, fill: Boolean(plan.override) }) });
    }
    const week = weeks.get(start);
    const s = week?.map.get(iso);
    const extra = week?.extra.includes(iso);
    return s ? { session: s, kind: sessionKind(week.plan.source, s), label: extra ? 'Recuperación de un día saltado' : week.plan.label, tag: extra ? 'Recuperación' : 'Previsto' } : null;
  };
  const training = (iso) => daysFor(profile, weekDays(iso)[0]).includes((date(iso).getDay() + 6) % 7);
  /** Día previsto que ya pasó sin entrenar y no se ha compensado en otro de esa semana. */
  const lost = (iso) => {
    if (!since || iso >= today || iso < since || !training(iso) || done.has(iso) || skip.has(iso)) return false;
    const days = weekDays(iso);
    return days.filter((d) => done.has(d)).length < days.filter((d) => d >= since && d <= iso && training(d) && !skip.has(d)).length;
  };

  const go = (next) => { anchor = next; ctx.render(); };
  const open = (iso) => {
    const acts = done.get(iso) ?? [];
    const plan = planned(iso);
    const ready = plan && prepare(ctx, plan.session, checks, iso).session;
    const warm = ready && warmup(ctx, ready, checks);
    const begin = () => launch(ctx, ready, plan.kind === 'gym' ? 'home' : plan.kind);
    const eaten = foods.filter((f) => f.date === iso);
    const kg = body.find((b) => b.date === iso)?.weight_kg;
    sheet(capital(text(iso, { weekday: 'long', day: 'numeric', month: 'long' })),
      acts.length > 0 && h('ul', { class: 'list' }, acts.map((a) => row({ kind: `k-${a.kind}`, title: name(a), detail: info(a) || KINDS[a.kind] }))),
      plan && h('section', { class: `block tagged k-${plan.kind}` }, h('h3', {}, ready.title), h('p', { class: 'muted' }, plan.label),
        plan.session.purpose && h('p', { class: 'small' }, plan.session.purpose),
        h('ul', { class: 'plan-list', id: 'day-list' }, preview(ready).map((x) => h('li', {}, named(ctx, x)))),
        h('button', { type: 'button', class: 'why', id: 'day-warmup', onclick: () => warmSheet(ctx, warm, begin) }, `Antes: calentamiento de ${warm.minutes} min`),
        h('button', { class: `primary k-${plan.kind}`, id: 'day-start', onclick: () => { closeSheet(); begin(); } }, iso === today ? 'Empezar' : 'Hacerla hoy'),
        iso >= today && (plan.session.items || plan.session.steps) && h('button', { type: 'button', class: 'wide', id: 'day-edit', onclick: () => { closeSheet(); ctx.go('adjust', { session: plan.session, date: iso, kind: plan.kind === 'gym' ? 'home' : plan.kind }); } }, 'Cambiar series, reps o minutos')),
      skip.has(iso) && h('p', {}, 'Marcaste que estabas enfermo: no cuenta como día saltado.'),
      !acts.length && !plan && !skip.has(iso) && empty(iso < today ? 'Sin actividad apuntada.' : training(iso) ? 'Día de entreno.' : 'Descanso.'),
      eaten.length > 0 && h('p', {}, `Comida: ${num(eaten.reduce((s, f) => s + f.kcal, 0))} kcal y ${num(eaten.reduce((s, f) => s + (f.protein_g || 0), 0))} g de proteína.`),
      kg && h('p', {}, `Peso: ${num(kg, 1)} kg.`),
      iso <= today && h('button', { class: 'wide', onclick: () => ctx.go('food', { date: iso }) }, 'Ver o apuntar la comida'));
  };

  const dayLabel = (iso) => {
    const acts = done.get(iso) ?? [], plan = planned(iso);
    return [text(iso, { weekday: 'long', day: 'numeric', month: 'long' }), ...acts.map(name), plan && `previsto: ${plan.session.title}`].filter(Boolean).join(', ');
  };

  function week() {
    return h('ul', { class: 'cal-week' }, weekDays(anchor).map((iso, i) => {
      const acts = done.get(iso) ?? [], plan = planned(iso);
      return h('li', { class: iso === today ? 'today' : '', 'data-date': iso },
        h('button', { type: 'button', 'aria-label': dayLabel(iso), onclick: () => open(iso) },
          h('span', { class: 'cal-day' }, h('strong', {}, String(date(iso).getDate())), h('small', {}, capital(DAY_NAMES[i].slice(0, 3)))),
          h('span', { class: 'cal-acts' },
            acts.map((a) => h('span', { class: `cal-act k-${a.kind}` }, h('strong', {}, name(a)), info(a) && h('small', {}, info(a)))),
            plan && h('span', { class: `cal-act planned k-${plan.kind}` }, h('strong', {}, plan.session.title), h('small', {}, plan.tag)),
            !acts.length && !plan && h('span', { class: lost(iso) ? 'cal-lost' : 'muted' }, skip.has(iso) ? 'Enfermo' : lost(iso) ? 'Saltado' : iso < today ? 'Sin actividad' : training(iso) ? 'Entreno' : 'Descanso'))));
    }));
  }

  function month() {
    const first = date(anchor);
    first.setDate(1);
    const lead = (first.getDay() + 6) % 7;
    const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells = Array.from({ length }, (_, i) => shift(localDate(first), i));
    return h('div', { class: 'cal-month' },
      [...LETTERS].map((l) => h('span', { class: 'cal-head', 'aria-hidden': 'true' }, l)),
      Array.from({ length: lead }, () => h('span')),
      cells.map((iso) => {
        const acts = done.get(iso) ?? [], plan = planned(iso);
        return h('button', { type: 'button', class: `cal-cell${iso === today ? ' today' : ''}`, 'data-date': iso, 'aria-label': dayLabel(iso), onclick: () => open(iso) },
          h('small', {}, String(date(iso).getDate())),
          h('span', { class: 'cal-dots' }, acts.slice(0, 3).map((a) => h('i', { class: `plate k-${a.kind}` })), plan && h('i', { class: `plate planned k-${plan.kind}` })));
      }));
  }

  const days = weekDays(anchor);
  const inRange = mode === 'week' ? (iso) => days.includes(iso) : (iso) => iso.slice(0, 7) === anchor.slice(0, 7);
  const acts = [...done].filter(([iso]) => inRange(iso)).flatMap(([, list]) => list);
  const km = acts.reduce((s, a) => s + (a.meters ?? 0), 0) / 1000;
  const title = mode === 'week'
    ? `${text(days[0], { day: 'numeric', month: 'short' })} – ${text(days[6], { day: 'numeric', month: 'short' })}`
    : capital(text(anchor, { month: 'long', year: 'numeric' }));

  const picked = chosenDays(profile);
  const shown = picked.length ? picked : trainingDays(profile);
  const toggles = h('div', { class: 'chips days', role: 'group', 'aria-label': 'Días de entreno' }, [...LETTERS].map((l, i) => h('button', {
    type: 'button', 'aria-pressed': String(shown.includes(i)), 'aria-label': DAY_NAMES[i],
    onclick: async () => {
      const next = shown.includes(i) ? shown.filter((d) => d !== i) : [...shown, i].sort((a, b) => a - b);
      if (!next.length) return toast('Deja al menos un día');
      try {
        await saveProfile(ctx, { weekdays: next.join(','), days_week: next.length });
        ctx.render();
      } catch (e) {
        toast(e.status ? e.message : 'Para cambiar los días necesitas conexión');
      }
    },
  }, l)));

  add(root,
    segmented([['week', 'Semana'], ['month', 'Mes']], mode, (m) => { localStorage.setItem('fitness.calendar', m); ctx.render(); }),
    h('div', { class: 'heading' },
      iconButton('back', mode === 'week' ? 'Semana anterior' : 'Mes anterior', () => go(mode === 'week' ? shift(anchor, -7) : shiftMonth(anchor, -1))),
      h('h2', { id: 'cal-title' }, title),
      h('button', { type: 'button', class: 'icon', 'aria-label': mode === 'week' ? 'Semana siguiente' : 'Mes siguiente', onclick: () => go(mode === 'week' ? shift(anchor, 7) : shiftMonth(anchor, 1)) }, '›')),
    !inRange(today) && h('button', { type: 'button', class: 'wide', id: 'cal-today', onclick: () => go(today) }, 'Volver a hoy'),
    mode === 'week' ? week() : month(),
    mode === 'month' && h('p', { class: 'cal-legend' }, [...Object.entries(KINDS).map(([k, label]) => [`plate k-${k}`, label]), ['plate planned', 'Previsto']]
      .map(([cls, label]) => h('span', {}, h('i', { class: cls }), label))),
    h('p', { class: 'muted', id: 'cal-summary' }, `${acts.length} ${acts.length === 1 ? 'entreno' : 'entrenos'}${km ? `, ${num(km, 1)} km` : ''} ${mode === 'week' ? 'esta semana' : 'este mes'}.`),
    h('section', { class: 'block' }, h('h3', {}, 'Tus días de entreno'), toggles,
      h('p', { class: 'muted small' }, 'Con un plan activo (objetivo, carrera o HYROX), sus sesiones se reparten en estos días.'),
      h('button', { class: 'wide', id: 'reminders', onclick: () => reminders(shown) }, 'Ponerme avisos')));
}

function reminders(days) {
  const time = h('input', { type: 'time', id: 'reminder-time', value: '19:00' });
  sheet('Avisos para entrenar',
    h('p', {}, `Un aviso cada ${days.map((i) => DAY_NAMES[i]).join(', ')} en el calendario de tu móvil.`),
    field('Hora', time),
    h('button', { class: 'primary', id: 'reminder-file', onclick: () => download('entreno.ics', reminderIcs(days, time.value || '19:00'), 'text/calendar') }, 'Descargar avisos'),
    h('p', { class: 'muted small' }, 'Abre el archivo descargado y pulsa «Añadir todo». Si cambias los días, borra el evento antiguo y descárgalo otra vez.'));
}

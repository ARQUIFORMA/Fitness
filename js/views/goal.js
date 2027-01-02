// Tu objetivo: qué trabaja la semana, cómo vas y comparar con los demás objetivos.
import { add, h, heading, sheet, closeSheet, toast, num } from '../ui.js';
import { localDate, weekDays, volume, fromKg } from '../logic.js';
import { testPlan } from '../assess.js';
import { trainingDays } from '../schedule.js';
import { GOALS, saveProfile } from './profile.js';

const DAY = 864e5;
const NAMES = { fuerza: ['de fuerza', 'de fuerza'], circuito: ['circuito', 'circuitos'], suave: ['de cardio suave', 'de cardio suave'], larga: ['de cardio largo', 'de cardio largo'], series: ['de series', 'de series'], umbral: ['a ritmo fuerte', 'a ritmo fuerte'] };
export const ABOUT = {
  atleta: 'Fuerza, carrera y circuitos a la vez. Saltos cuando tus molestias y tu test lo permitan.',
  recomposicion: 'Series de 8 a 12 repeticiones, circuitos y cardio. La grasa se pierde sobre todo con la comida.',
  fuerza: 'Más peso y menos repeticiones, con descansos de 2 a 3 minutos.',
  resistencia: 'Más días de cardio y fuerza de muchas repeticiones con poco descanso.',
  hyrox: 'Carrera, circuitos de estaciones y fuerza con repeticiones altas.',
  salud: 'Fuerza y cardio suave, sin apretar.',
};

export function weekSummary(sessions) {
  const counts = new Map();
  for (const s of sessions) counts.set(s.type, (counts.get(s.type) ?? 0) + 1);
  return [...counts].map(([type, n]) => `${n} ${(NAMES[type] ?? ['sesión', 'sesiones'])[n > 1 ? 1 : 0]}`).join(', ');
}

/** Dos o tres cifras que dicen si vas hacia tu objetivo: últimas 4 semanas frente a las 4 anteriores. */
function progress(goal, { sessions, runs, sets, body, marks }, unit, today = localDate()) {
  const end = Date.parse(`${today}T23:59:59`);
  const window = (rows, key, back) => rows.filter((r) => { const t = end - Date.parse(r[key]); return t >= back * 28 * DAY && t < (back + 1) * 28 * DAY; });
  const both = (fn) => [fn(0), fn(1)];
  // Cuentan lo apuntado en tus entrenos y también tus marcas y el test.
  const done = [...sets, ...marks.filter((m) => m.role !== 'goal' && (m.reps || m.seconds)).map((m) => ({ exercise: m.exercise, reps: Number(m.metric === 'hold' ? m.seconds : m.reps) || 0, done_at_utc: `${m.date}T12:00:00` }))];
  const best = (name) => both((b) => window(done, 'done_at_utc', b).filter((s) => s.exercise === name && s.status !== 'skipped').reduce((m, s) => Math.max(m, s.reps), 0));
  const line = (label, [now, before], suffix = '') => (now || before
    ? `${label}: ${num(now, 1)}${suffix}${before ? `, antes ${num(before, 1)}${suffix}` : ''}`
    : `${label}: aún sin datos`);
  const km = () => line('Kilómetros en 4 semanas', both((b) => window(runs, 'started_at_utc', b).reduce((s, r) => s + r.distance_m, 0) / 1000), ' km');
  const times = () => line('Entrenos en 4 semanas', both((b) => window(sessions, 'started_at_utc', b).length + window(runs, 'started_at_utc', b).length));
  const minutes = (rows) => rows.reduce((s, r) => s + (r.duration_s || 0), 0) / 60;
  const inWeek = weekDays(today);
  const week = () => `Minutos esta semana: ${num(minutes([...sessions, ...runs].filter((r) => inWeek.includes(localDate(r.started_at_utc)))))} de 150`;
  const weight = () => {
    const list = [...body].filter((x) => x.weight_kg).sort((a, b) => a.date.localeCompare(b.date));
    const now = list.at(-1);
    const old = now && list.filter((x) => Date.parse(now.date) - Date.parse(x.date) >= 21 * DAY).at(-1);
    return now ? `Peso: ${num(fromKg(now.weight_kg, unit), 1)} ${unit}${old ? `, antes ${num(fromKg(old.weight_kg, unit), 1)} ${unit}` : ''}` : 'Peso: aún sin datos';
  };
  const by = {
    atleta: () => [line('Flexiones, mejor serie', best('Flexiones')), line('Plancha, mejor', best('Plancha'), ' s'), km()],
    fuerza: () => [line('Movido en 4 semanas', both((b) => fromKg(volume(window(sets, 'done_at_utc', b)), unit)), ` ${unit}`), times()],
    recomposicion: () => [weight(), times()],
    resistencia: () => [km(), line('Minutos en 4 semanas', both((b) => Math.round(minutes([...window(sessions, 'started_at_utc', b), ...window(runs, 'started_at_utc', b)]))))],
    hyrox: () => [km(), times()],
    salud: () => [week(), times()],
  };
  return by[goal]?.() ?? [];
}

function compare(ctx, { marks, sets, checks }) {
  const p = ctx.user.profile ?? {};
  const count = trainingDays(p).length;
  const choose = async (goal) => {
    try {
      await saveProfile(ctx, { goal });
    } catch (e) {
      return toast(e.status ? e.message : 'Para cambiar de objetivo necesitas conexión');
    }
    closeSheet();
    ctx.render();
    toast('Objetivo cambiado: el plan ya es otro');
  };
  sheet('Comparar objetivos',
    h('p', { class: 'muted' }, `Así sería tu semana con ${count} ${count === 1 ? 'día' : 'días'} de entreno.`),
    GOALS.filter(([id]) => id).map(([id, label]) => {
      const week = testPlan({ profile: { ...p, goal: id }, marks, sets, checks, count });
      return h('section', { class: 'block', 'data-goal': id }, h('h3', {}, label), h('p', { class: 'small' }, ABOUT[id]),
        week && h('p', { class: 'muted small' }, `${weekSummary(week.sessions)}.`),
        id === p.goal ? h('p', { class: 'small' }, h('strong', {}, 'Es tu objetivo ahora.'))
          : h('button', { type: 'button', class: 'wide', onclick: () => choose(id) }, 'Elegir'));
    }));
}

export function goalCard(ctx, plan, data) {
  const p = ctx.user.profile ?? {};
  const name = p.goal && GOALS.find(([id]) => id === p.goal)?.[1];
  const other = plan && plan.source !== 'test';
  return [heading('Tu objetivo'), h('section', { class: 'block', id: 'goal-card' },
    h('h3', {}, name || 'Sin elegir'),
    !name && h('p', { class: 'muted' }, 'Elige uno y el plan se adapta a él.'),
    other ? h('p', { class: 'muted small' }, `Ahora el plan sale de otro sitio: «${plan.label}». El objetivo manda cuando termine.`)
      : plan && name && h('p', { class: 'muted small' }, `Esta semana: ${weekSummary(plan.sessions)}.`),
    name && h('ul', { class: 'plan-list' }, progress(p.goal, data, p.unit || 'kg').map((x) => h('li', {}, x))),
    h('button', { type: 'button', class: 'primary', id: 'open-meta', onclick: () => ctx.go('meta') }, 'Ver hasta dónde puedo llegar'),
    plan && h('button', { type: 'button', class: 'wide', id: 'goal-plan', onclick: () => ctx.go('plan') }, 'Ver mi plan semana a semana'),
    h('button', { type: 'button', class: 'wide', id: 'compare-goals', onclick: () => compare(ctx, data) }, 'Comparar y cambiar objetivo'))];
}

// Tarjeta del día a día en Hoy: pasos, movilidad en los días de descanso y la semana según la OMS.
import { h, meter, num, toast } from '../ui.js';
import { localDate } from '../logic.js';
import { currentLimits } from '../adapt.js';
import { parseScreen } from '../assess.js';
import { why } from '../science.js';
import { stepsByDay, stepsGoal, lastSteps, weekActivity, mobilitySteps } from '../daily.js';

const LEG = /^(rodilla|cadera|tobillo)/;

/** El apunte del día (pasos y movilidad), sin tocar los de dolor o enfermedad. */
export async function saveDay(ctx, fields) {
  const date = localDate();
  const { _status, ...old } = (await ctx.list('checks')).find((c) => c.date === date && !c.area && !c.note) ?? {};
  await ctx.save('checks', { ...old, date, ...fields });
}

function week(checks, today, goal) {
  const days = lastSteps(checks, today);
  if (!days.some((d) => d.steps !== null)) return null;
  const top = Math.max(goal ?? 7000, ...days.map((d) => d.steps ?? 0));
  const reached = days.filter((d) => d.steps >= 7000).length;
  return [h('div', { class: 'stepbars', role: 'img', 'aria-label': `Pasos de los últimos 7 días: 7000 o más en ${reached}` }, days.map((d) => {
    const bar = h('i', { class: d.steps >= 7000 ? 'met' : '' });
    bar.style.height = `${d.steps ? Math.max(4, (d.steps / top) * 100) : 0}%`;
    const [y, m, day] = d.date.split('-').map(Number);
    return h('div', {}, h('span', {}, bar), h('small', {}, 'DLMXJVS'[new Date(y, m - 1, day).getDay()]));
  })), h('p', { class: 'muted small' }, `7000 pasos o más en ${reached} de los últimos 7 días.`)];
}

export function dailyCard(ctx, { rest, sessions, runs, sets, checks }) {
  const p = ctx.user.profile ?? {};
  const today = localDate();
  const limits = currentLimits(p, checks);
  const sore = limits.some((l) => LEG.test(l.area) && l.status === 'dolor');
  const { goal } = stepsGoal(checks, { today, sore, careful: parseScreen(p.screen).flagged });
  const steps = stepsByDay(checks).get(today);
  const moved = checks.some((c) => c.date === today && c.mobility_min > 0);
  const activity = weekActivity({ sessions, runs, sets, today });
  const input = h('input', { id: 'steps-input', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Ej.: 6500', value: steps === undefined ? '' : String(steps), 'aria-label': 'Pasos de hoy' });
  const save = async (e) => {
    e.preventDefault();
    const value = Number(input.value.replace(/[.\s]/g, ''));
    if (!input.value.trim() || !Number.isInteger(value) || value < 0 || value > 100000) return toast('Escribe los pasos: un número hasta 100.000');
    await saveDay(ctx, { steps: value });
    toast(goal && value >= goal ? 'Meta de pasos cumplida' : 'Pasos apuntados');
    ctx.render();
  };
  return h('section', { class: 'block tagged k-home', id: 'daily-card' },
    h('h3', {}, rest ? 'Descanso activo' : 'Pasos de hoy'),
    rest && h('p', { class: 'muted' }, sore ? 'Con dolor, camina solo lo cómodo. La movilidad es suave y sin cargar.' : 'No toca entrenar. Camina hasta tu meta y, si puedes, 10 minutos de movilidad.'),
    goal ? meter(steps ?? 0, goal, steps >= goal ? `${num(steps)} pasos: meta cumplida` : `${num(steps ?? 0)} de ${num(goal)} pasos`)
      : h('p', { class: 'muted warn' }, 'Con dolor en la pierna hoy no hay meta de pasos.'),
    h('form', { class: 'steps', onsubmit: save }, input, h('button', { id: 'save-steps' }, 'Guardar')),
    h('p', { class: 'muted small' }, 'El iPhone los cuenta solo: míralos en la app Salud.'),
    week(checks, today, goal),
    rest && (moved ? h('p', { class: 'small', id: 'mobility-done' }, 'Movilidad de hoy hecha.')
      : h('button', { type: 'button', class: 'wide', id: 'mobility', onclick: () => ctx.go('player', { title: 'Movilidad', kind: 'home', warmup: 'mobility', steps: mobilitySteps(limits) }) }, 'Movilidad guiada, 10 min')),
    h('details', {}, h('summary', {}, 'Tu semana según la OMS'),
      meter(activity.minutes, 150, `Actividad: ${activity.minutes} de 150 min`),
      meter(activity.strength, 2, `Fuerza: ${activity.strength} de 2 días`),
      h('p', { class: 'muted small' }, 'Cuentan carreras, caminatas apuntadas, bici y circuitos.')),
    why(['pasos', 'oms2020'], 'La meta parte de 7000 pasos y sube poco a poco si ya los superas. Cómo subirla y la movilidad son criterio de entrenador.', '¿Por qué esta meta?'));
}

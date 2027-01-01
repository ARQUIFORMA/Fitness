// Portada: la semana en discos, lo que toca hoy y accesos directos.
import { add, h, icon, row, heading, stat, meter, num } from '../ui.js';
import { allEntries } from '../marks.js';
import { goalPlan } from '../goals.js';
import { markForm, goalRow } from './mark.js';
import { weekDays, localDate, volume, fromKg, nutritionTargets, adaptiveTdee } from '../logic.js';
import { generateWorkout, freshMuscles, runPlan, hyroxTraining } from '../plans.js';
import { MUSCLES } from '../data.js';
import { startWorkout, launch } from './workout.js';

/** Próxima sesión: plan HYROX, plan de carrera, tu objetivo o un entreno según lo descansado. */
function today(ctx, sets, marks) {
  const p = ctx.user.profile ?? {};
  const date = localDate();
  const dayIndex = weekDays(date).indexOf(date);
  const pick = (sessions) => sessions[Math.min(sessions.length - 1, Math.floor((dayIndex / 7) * sessions.length))];
  if (p.hyrox_date >= date) {
    const s = pick(hyroxTraining({ date: p.hyrox_date, days: Number(p.days_week) || 3 }).weeks[0].sessions);
    return { kind: 'k-hyrox', title: s.title, detail: 'De tu plan HYROX', go: () => launch(ctx, s, 'hyrox') };
  }
  if (p.run_date >= date && p.run_ref_s) {
    const plan = runPlan({ distance: p.run_distance, date: p.run_date, days: Number(p.days_week) || 3, refM: Number(p.run_ref_m), refS: Number(p.run_ref_s) });
    const s = pick(plan.weeks[0].sessions);
    return { kind: 'k-run', title: s.title, detail: `De tu plan de carrera, ${s.minutes} minutos`, go: () => launch(ctx, s, 'run') };
  }
  const goal = marks.find((m) => m.role === 'goal');
  if (goal) {
    const s = pick(goalPlan(goal, allEntries(marks, sets), { days: Number(goal.days) || Number(p.days_week) || 3 }).sessions);
    if (s) return { kind: 'k-hyrox', title: s.title, detail: `Para tu objetivo de ${goal.exercise}`, go: () => launch(ctx, s, 'run') };
  }
  const workout = generateWorkout({ history: sets, goal: p.goal, minutes: Number(p.session_min) || 45 });
  const muscles = freshMuscles(sets).slice(0, 3).map((m) => MUSCLES[m].toLowerCase()).join(', ');
  const title = sets.length ? `Toca ${muscles}` : 'Tu primer entreno';
  return { kind: 'k-gym', title, detail: `${workout.length} ejercicios elegidos según lo que tienes descansado`, go: () => startWorkout(ctx, sets.length ? 'Entreno del día' : 'Primer entreno', workout) };
}

export async function render(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const [sessions, runs, sets, foods, body, marks] = await Promise.all(['sessions', 'runs', 'sets', 'foods', 'body', 'marks'].map((t) => ctx.list(t)));
  const days = weekDays();
  const inWeek = (iso) => days.includes(localDate(iso));
  const week = [...sessions.map((s) => ({ at: s.started_at_utc, kind: s.kind })), ...runs.map((r) => ({ at: r.started_at_utc, kind: 'run' }))].filter((x) => inWeek(x.at));
  const km = runs.filter((r) => inWeek(r.started_at_utc)).reduce((s, r) => s + r.distance_m, 0) / 1000;
  const moved = volume(sets.filter((s) => inWeek(s.done_at_utc)));
  const now = localDate();

  const plates = h('div', { class: 'week' }, days.map((day, i) => h('div', { class: day === now ? 'today' : '' },
    h('div', { class: 'plates' }, week.filter((x) => localDate(x.at) === day).slice(0, 4).map((x) => h('i', { class: `plate k-${x.kind}` }))),
    h('small', {}, 'LMXJVSD'[i]))));

  const plan = today(ctx, sets, marks);
  const goals = marks.filter((m) => m.role === 'goal');
  const entries = goals.length ? allEntries(marks, sets) : [];
  const kg = [...body].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.weight_kg;
  const targets = nutritionTargets(ctx.user.profile ?? {}, kg, adaptiveTdee(foods, body));
  const eaten = foods.filter((f) => f.date === now);
  const kcal = eaten.reduce((s, f) => s + f.kcal, 0);
  const action = (kind, ico, label, onclick, id) => h('button', { type: 'button', class: kind, id, onclick }, icon(ico), h('span', {}, label));

  add(root, 
    h('p', { class: 'muted' }, new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })),
    h('section', { class: 'block' }, plates,
      h('div', { class: 'stats' }, stat(String(week.length), week.length === 1 ? 'entreno' : 'entrenos'), stat(num(km, 1), 'km'), stat(num(fromKg(moved, unit)), `${unit} movidos`))),
    heading('Hoy toca'),
    h('section', { class: `block tagged ${plan.kind}` }, h('h3', {}, plan.title), h('p', { class: 'muted' }, plan.detail),
      h('button', { class: `primary ${plan.kind}`, id: 'start-today', onclick: plan.go }, 'Empezar')),
    goals.length > 0 && [heading('Mis objetivos'), h('ul', { class: 'list', id: 'home-goals' }, goals.slice(0, 4).map((g) => goalRow(ctx, g, entries)))],
    heading('Empezar otra cosa'),
    h('div', { class: 'actions' },
      action('k-gym', 'dumbbell', 'Entreno libre', () => startWorkout(ctx, 'Entreno libre'), 'free'),
      action('k-run', 'run', 'Salir a correr', () => ctx.go('run')),
      action('k-home', 'home', 'Entrenar en casa', () => ctx.go('train', { tab: 'home' })),
      action('k-hyrox', 'chart', 'HYROX', () => ctx.go('train', { tab: 'hyrox' })),
      action('k-gym', 'plus', 'Apuntar marca', () => markForm(ctx), 'home-mark'),
      action('k-hyrox', 'target', 'Nuevo objetivo', () => markForm(ctx, {}, true), 'home-goal'),
      action('k-home', 'book', 'Tutoriales', () => ctx.go('guide'), 'home-guides')),
    heading('Comida de hoy'),
    targets
      ? h('section', { class: 'block k-food' }, meter(kcal, targets.kcal, `${num(kcal)} kcal`), meter(eaten.reduce((s, f) => s + (f.protein_g || 0), 0), targets.protein, 'Proteína'),
        h('p', { class: 'muted small' }, `Objetivo: ${num(targets.kcal)} kcal y ${targets.protein} g de proteína.`),
        h('button', { class: 'wide', onclick: () => ctx.go('food') }, 'Apuntar comida'))
      : h('ul', { class: 'list' }, row({ kind: 'k-food', title: 'Calcula tus calorías', detail: 'Completa tus datos y registra tu peso', onclick: () => ctx.go(kg ? 'profile' : 'progress', { tab: 'weight' }) })),
  );
}

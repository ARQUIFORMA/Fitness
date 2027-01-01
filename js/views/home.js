// Portada: la semana en discos, lo que toca hoy y accesos directos.
import { add, h, icon, row, heading, stat, meter, num } from '../ui.js';
import { allEntries } from '../marks.js';
import { markForm, goalRow } from './mark.js';
import { weekDays, localDate, volume, fromKg, nutritionTargets, adaptiveTdee } from '../logic.js';
import { generateWorkout, freshMuscles } from '../plans.js';
import { activePlan, weekSchedule, activityByDay, sessionKind, trainingDays, chosenDays, DAY_NAMES } from '../schedule.js';
import { MUSCLES } from '../data.js';
import { startWorkout, launch } from './workout.js';
import { explainCalories } from './food.js';

/** Próxima sesión: la de tu plan para hoy (o descanso) o, sin plan, un entreno según lo descansado. */
function today(ctx, sets, marks, done) {
  const p = ctx.user.profile ?? {};
  const date = localDate();
  const plan = activePlan({ profile: p, marks, sets, today: date });
  if (plan) {
    const week = weekSchedule({ sessions: plan.sessions, days: plan.days, start: date, today: date, done });
    const due = week.map.get(date);
    const [nextDate, next] = [...week.map][0] ?? [null, week.queue[0] ?? plan.sessions[0]];
    const s = due ?? next;
    const kind = sessionKind(plan.source, s);
    const go = () => launch(ctx, s, plan.source === 'hyrox' ? 'hyrox' : 'run');
    if (due) return { kind: `k-${kind}`, title: s.title, detail: plan.label, go };
    const when = nextDate ? `, el ${DAY_NAMES[weekDays(nextDate).indexOf(nextDate)]}` : '';
    return { kind: `k-${kind}`, title: done.has(date) ? 'Hoy ya has entrenado' : 'Hoy toca descansar', detail: `Siguiente: ${s.title}${when}`, go, button: done.has(date) ? 'Hacer otra' : 'Hacerla hoy' };
  }
  const workout = generateWorkout({ history: sets, goal: p.goal, minutes: Number(p.session_min) || 45 });
  const muscles = freshMuscles(sets).slice(0, 3).map((m) => MUSCLES[m].toLowerCase()).join(', ');
  const title = sets.length ? `Toca ${muscles}` : 'Tu primer entreno';
  const rest = chosenDays(p).length && !trainingDays(p).includes(weekDays(date).indexOf(date));
  return { kind: 'k-gym', title: rest ? 'Hoy toca descansar' : title, detail: rest ? 'Si te apetece, hay un entreno preparado' : `${workout.length} ejercicios elegidos según lo que tienes descansado`,
    go: () => startWorkout(ctx, sets.length ? 'Entreno del día' : 'Primer entreno', workout) };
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

  const plan = today(ctx, sets, marks, activityByDay(sessions, runs, sets));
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
      h('div', { class: 'stats' }, stat(String(week.length), week.length === 1 ? 'entreno' : 'entrenos'), stat(num(km, 1), 'km'), stat(num(fromKg(moved, unit)), `${unit} movidos`)),
      h('button', { class: 'wide', id: 'open-calendar', onclick: () => ctx.go('calendar') }, 'Ver calendario')),
    heading('Hoy toca'),
    h('section', { class: `block tagged ${plan.kind}` }, h('h3', {}, plan.title), h('p', { class: 'muted' }, plan.detail),
      h('button', { class: `primary ${plan.kind}`, id: 'start-today', onclick: plan.go }, plan.button ?? 'Empezar')),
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
        h('button', { type: 'button', class: 'why', onclick: () => explainCalories(targets, ctx.user.profile) }, '¿Cómo se calcula?'),
        h('button', { class: 'wide', onclick: () => ctx.go('food') }, 'Apuntar comida'))
      : h('ul', { class: 'list' }, row({ kind: 'k-food', title: 'Calcula tus calorías', detail: 'Completa tus datos y registra tu peso', onclick: () => ctx.go(kg ? 'profile' : 'progress', { tab: 'weight' }) })),
  );
}

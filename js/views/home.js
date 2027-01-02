// Portada: la semana en discos, lo que toca hoy y accesos directos.
import { add, h, icon, row, heading, stat, meter, num, sheet, closeSheet, toast } from '../ui.js';
import { weekStreak, weekChallenge, doneList, amount } from '../stats.js';
import { allEntries } from '../marks.js';
import { markForm, goalRow } from './mark.js';
import { weekDays, localDate, volume, fromKg, nutritionTargets, adaptiveTdee } from '../logic.js';
import { generateWorkout, freshMuscles } from '../plans.js';
import { activePlan, weekSchedule, activityByDay, planStart, sessionKind, sickDays, trainingDays, chosenDays, daysFor, weekTargets, setWeekTarget, DAY_NAMES } from '../schedule.js';
import { prepare, preview, todaySheet } from './adjust.js';
import { goalCard, weekSummary } from './goal.js';
import { named } from './howto.js';
import { saveProfile } from './profile.js';
import { minutesOf } from '../adjust.js';
import { MUSCLES } from '../data.js';
import { startWorkout, launch } from './workout.js';
import { latestTest, parseScreen, retestDue, extraSessions } from '../assess.js';
import { currentLimits, parseLimits, painLevel } from '../adapt.js';
import { why } from '../science.js';
import { painAsk } from './pain.js';
import { installCard } from './install.js';
import { warmup, warmSheet } from './warm.js';
import { recordCard } from './reps.js';
import { explainCalories } from './food.js';
import { dailyCard } from './daily.js';

/** Próxima sesión: la de tu plan para hoy (o descanso) o, sin plan, un entreno según lo descansado. */
function today(ctx, sets, marks, checks, done, since) {
  const p = ctx.user.profile ?? {};
  const date = localDate();
  const plan = activePlan({ profile: p, marks, sets, checks, today: date });
  if (plan) {
    const skip = sickDays(checks);
    const week = weekSchedule({ sessions: plan.sessions, days: plan.days, start: date, today: date, done, since, skip, fill: Boolean(plan.override) });
    const dayName = (iso) => DAY_NAMES[weekDays(iso).indexOf(iso)];
    const due = week.map.get(date);
    const [nextDate, next] = [...week.map][0] ?? [null, week.queue[0] ?? plan.sessions[0]];
    if (skip.has(date)) {
      return { kind: 'k-home', title: 'Hoy descansa', detail: 'Estás enfermo: hoy no se entrena y no hay que recuperarlo.', sick: true, week: plan };
    }
    if (!week.queue.length) {
      const extras = extraSessions({ profile: p, checks, today: date });
      return { kind: 'k-home', rest: !done.has(date), title: 'Semana cumplida', detail: `Has hecho las ${plan.sessions.length} sesiones. Si quieres una más, que sea suave: así recuperas bien.`,
        week: plan, basis: extras[0].basis, extras: extras.map((x) => ({ session: prepare(ctx, x, checks, date).session, label: x.title })) };
    }
    const s = due ?? next;
    const kind = sessionKind(plan.source, s);
    const ready = prepare(ctx, s, checks, date);
    const launchKind = plan.source === 'hyrox' ? 'hyrox' : 'run';
    const go = () => launch(ctx, ready.session, launchKind);
    // Lo que se va a hacer, a la vista: la sesión ya ajustada a hoy.
    const card = { kind: `k-${kind}`, basis: s.basis, go, week: plan, session: s, shown: ready.session, variant: ready.variant, launchKind,
      list: preview(ready.session), minutes: minutesOf(ready.session), purpose: s.purpose };
    const back = ready.variant?.back ? ' Vienes de estar enfermo: hoy va en modo prueba suave.' : '';
    const late = week.extra.length;
    if (due && week.extra.includes(date)) {
      const owed = late === 1 ? 'Tienes una sesión atrasada. Hazla hoy' : `Tienes ${late} sesiones atrasadas. Haz una hoy`;
      return { ...card, title: `Recupera: ${ready.session.title}`, detail: `${owed} y la semana sigue en pie.${back}`, button: 'Recuperar ahora' };
    }
    // Algo hecho hoy que no cuenta para el plan (una salida por libre, por ejemplo) no quita lo previsto.
    const also = done.has(date) ? ' Hoy ya has hecho otra cosa: esto, unas horas después o mañana.' : '';
    if (due) return { ...card, title: ready.session.title, detail: (late ? `${plan.label}. Para recuperar lo atrasado, también toca el ${week.extra.map(dayName).join(' y el ')}.` : `${plan.label}.`) + also + back };
    const when = nextDate ? `, el ${dayName(nextDate)}` : '';
    return { ...card, rest: !done.has(date), title: done.has(date) ? 'Hoy ya has entrenado' : 'Hoy toca descansar', detail: `Siguiente: ${s.title}${when}`, button: done.has(date) ? 'Hacer otra' : 'Hacerla hoy', list: null };
  }
  const workout = generateWorkout({ history: sets, goal: p.goal, minutes: Number(p.session_min) || 45 });
  const muscles = freshMuscles(sets).slice(0, 3).map((m) => MUSCLES[m].toLowerCase()).join(', ');
  const title = sets.length ? `Toca ${muscles}` : 'Tu primer entreno';
  const rest = chosenDays(p).length && !trainingDays(p).includes(weekDays(date).indexOf(date));
  const basis = { ids: ['acsm2026', 'volumen'], note: 'Ejercicios elegidos según lo que llevas sin trabajar estos días.' };
  return { kind: 'k-gym', basis, rest: rest && !done.has(date), title: rest ? 'Hoy toca descansar' : title, detail: rest ? 'Si te apetece, hay un entreno preparado' : `${workout.length} ejercicios elegidos según lo que tienes descansado`,
    go: () => startWorkout(ctx, sets.length ? 'Entreno del día' : 'Primer entreno', workout, basis), shown: { title: 'Entreno', items: workout } };
}

/** Una semana se puede más o menos que otra: el plan se rehace solo para esa semana. */
function daysSheet(ctx, data) {
  const p = ctx.user.profile ?? {};
  const now = localDate();
  const monday = weekDays(now)[0];
  const usual = trainingDays(p).length;
  const current = daysFor(p, monday).length;
  const pick = async (n) => {
    try {
      await saveProfile(ctx, { week_days: setWeekTarget(p, monday, n === usual ? 0 : n) });
    } catch (e) {
      return toast(e.status ? e.message : 'Para cambiarlo necesitas conexión');
    }
    closeSheet();
    ctx.render();
  };
  sheet('Días de esta semana',
    h('p', { class: 'muted' }, `Solo cambia esta semana; la siguiente vuelve a ${usual} días. Si haces alguno de más sin avisar, cuenta para tu racha.`),
    Array.from({ length: Math.max(6, usual) }, (_, i) => i + 1).map((n) => {
      const plan = activePlan({ profile: { ...p, week_days: setWeekTarget(p, monday, n) }, ...data, today: now });
      return h('button', { type: 'button', class: 'wide option', 'data-days': String(n), 'aria-pressed': String(n === current), onclick: () => pick(n) },
        h('b', {}, `${n} ${n === 1 ? 'día' : 'días'}${n === usual ? ' (lo normal)' : ''}`), plan && h('small', {}, weekSummary(plan.sessions)));
    }));
}

export async function render(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const [sessions, runs, sets, foods, body, marks, checks] = await Promise.all(['sessions', 'runs', 'sets', 'foods', 'body', 'marks', 'checks'].map((t) => ctx.list(t)));
  const days = weekDays();
  const inWeek = (iso) => days.includes(localDate(iso));
  const week = [...sessions.map((s) => ({ at: s.started_at_utc, kind: s.kind })), ...runs.map((r) => ({ at: r.started_at_utc, kind: 'run' }))].filter((x) => inWeek(x.at));
  const km = runs.filter((r) => inWeek(r.started_at_utc)).reduce((s, r) => s + r.distance_m, 0) / 1000;
  const moved = volume(sets.filter((s) => inWeek(s.done_at_utc)));
  const now = localDate();

  const plates = h('div', { class: 'week' }, days.map((day, i) => h('div', { class: day === now ? 'today' : '' },
    h('div', { class: 'plates' }, week.filter((x) => localDate(x.at) === day).slice(0, 4).map((x) => h('i', { class: `plate k-${x.kind}` }))),
    h('small', {}, 'LMXJVSD'[i]))));

  const done = activityByDay(sessions, runs, sets);
  const p = ctx.user.profile ?? {};
  const sore = currentLimits(p, checks).some((l) => l.status === 'dolor');
  // Con dolor o con el cuestionario de salud marcado no se empuja a recuperar días.
  const since = sore || parseScreen(p.screen).flagged ? null : planStart(done, marks);
  const plan = today(ctx, sets, marks, checks, done, since);
  const frozen = new Set(checks.filter((c) => c.pain >= 6 || c.note === 'enfermo').map((c) => weekDays(c.date)[0]));
  const streak = weekStreak(new Set(done.keys()), trainingDays(p).length, now, frozen, weekTargets(p));
  const left = streak.target - streak.done;
  const streakText = streak.frozen ? 'Semana protegida: la racha no se rompe.'
    : left <= 0 ? 'Semana cumplida. La racha sigue.'
      : `Llevas ${streak.done} de ${streak.target} esta semana. ${left === 1 ? 'Uno más' : `${left} más`} y ${streak.weeks ? 'la racha sigue' : 'empiezas racha'}.`;
  const challenge = weekChallenge(doneList(sets, runs), now);
  const test = latestTest(marks);
  const ask = !test && !parseScreen(p.screen).flagged ? ['Empieza por el test', 'El plan se adapta a tu nivel y a tus molestias.', 'Hacer el test']
    : test && retestDue(test.date) ? ['Toca repetir el test', 'Han pasado 5 semanas: mira cuánto has mejorado.', 'Repetir el test'] : null;
  const unanswered = parseLimits(p.limits).slice(0, 2).some((l) => !checks.some((c) => c.date === now && c.area === l.area));
  const morning = unanswered && done.has(localDate(new Date(Date.now() - 864e5)))
    && painAsk(ctx, 'Después de lo de ayer, ¿dolor', (pain) => { if (painLevel(pain) === 'para') ctx.render(); });
  const goals = marks.filter((m) => m.role === 'goal');
  const entries = goals.length ? allEntries(marks, sets) : [];
  const kg = [...body].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.weight_kg;
  const targets = nutritionTargets(ctx.user.profile ?? {}, kg, adaptiveTdee(foods, body));
  const eaten = foods.filter((f) => f.date === now);
  const kcal = eaten.reduce((s, f) => s + f.kcal, 0);
  const warm = plan.go && plan.shown && warmup(ctx, plan.shown, checks, { short: plan.minutes <= 20 });
  const action = (kind, ico, label, onclick, id) => h('button', { type: 'button', class: kind, id, onclick }, icon(ico), h('span', {}, label));

  const blank = [sessions, runs, sets, foods, body, marks, checks].every((t) => !t.length);
  add(root, 
    h('p', { class: 'muted' }, new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })),
    installCard(ctx, blank),
    recordCard(ctx, sessions, sets),
    ask && h('section', { class: 'block tagged k-hyrox' }, h('h3', {}, ask[0]), h('p', { class: 'muted' }, ask[1]),
      h('button', { class: 'primary k-hyrox', id: 'start-test', onclick: () => ctx.go('assess', { start: true }) }, ask[2])),
    morning && h('section', { class: 'block' }, morning),
    h('section', { class: 'block' }, plates,
      h('div', { class: 'stats' }, stat(String(week.length), week.length === 1 ? 'entreno' : 'entrenos'), stat(num(km, 1), 'km'), stat(num(fromKg(moved, unit)), `${unit} movidos`)),
      h('p', { class: 'muted small streak', id: 'streak' }, h('strong', {}, `Racha: ${streak.weeks} ${streak.weeks === 1 ? 'semana' : 'semanas'}. `), streakText),
      h('button', { class: 'wide', id: 'open-calendar', onclick: () => ctx.go('calendar') }, 'Ver calendario')),
    heading('Hoy toca'),
    plan.week && h('button', { type: 'button', class: 'why', id: 'open-plan', onclick: () => ctx.go('plan') }, 'Ver el plan completo y el porqué de cada día'),
    plan.week && h('button', { type: 'button', class: 'why', id: 'week-days', onclick: () => daysSheet(ctx, { marks, sets, checks }) },
      `Esta semana: ${daysFor(p, weekDays(now)[0]).length} días. Cambiar`),
    h('section', { class: `block tagged ${plan.kind}`, id: 'today-card' }, h('h3', {}, plan.title), h('p', { class: 'muted' }, plan.detail),
      sore && h('p', { class: 'muted warn' }, 'Con dolor, se quita lo que carga esa zona. Si sigue o se hincha, al fisio.'),
      plan.list?.length > 0 && [plan.purpose && h('p', { class: 'small' }, plan.purpose),
        h('ul', { class: 'plan-list', id: 'today-list' }, plan.list.map((x) => h('li', {}, named(ctx, x)))),
        h('p', { class: 'muted small' }, `Unos ${plan.minutes} min.`)],
      warm && h('button', { type: 'button', class: 'why', id: 'today-warmup', onclick: () => warmSheet(ctx, warm, plan.go) }, `Antes: calentamiento de ${warm.minutes} min`),
      plan.basis && why(plan.basis.ids, plan.basis.note, '¿En qué se basa?'),
      plan.go && h('button', { class: `primary ${plan.kind}`, id: 'start-today', onclick: plan.go }, plan.button ?? 'Empezar'),
      plan.session && h('button', { type: 'button', class: 'wide', id: 'adjust-today', onclick: () => todaySheet(ctx, plan) }, 'Ajustar a hoy'),
      plan.extras?.map((x) => h('button', { type: 'button', class: 'wide extra-session', onclick: () => launch(ctx, x.session, 'run') }, x.label)),
      plan.sick && h('button', { type: 'button', class: 'wide', id: 'better', onclick: async () => {
        for (const c of checks.filter((x) => x.date === now && x.note === 'enfermo')) await ctx.remove(c.id);
        ctx.keep('today', { date: now, easy: true });
        ctx.render();
      } }, 'Ya estoy mejor')),
    !plan.sick && dailyCard(ctx, { rest: Boolean(plan.rest), sessions, runs, sets, checks }),
    goalCard(ctx, plan.week, { sessions, runs, sets, body, marks, checks }),
    challenge.length > 0 && [heading('Supera la semana pasada'), h('section', { class: 'block k-hyrox', id: 'challenge' }, challenge.map((c) => [
      meter(c.now, c.last, c.name),
      h('p', { class: 'muted small' }, c.now > c.last ? `Superada: ${amount(c.now, c.unit)}, antes ${amount(c.last, c.unit)}.` : `${amount(c.now, c.unit)} de ${amount(c.last, c.unit)}.`),
    ]))],
    goals.length > 0 && [heading('Mis objetivos'), h('ul', { class: 'list', id: 'home-goals' }, goals.slice(0, 4).map((g) => goalRow(ctx, g, entries)))],
    heading('Empezar otra cosa'),
    h('div', { class: 'actions' },
      action('k-gym', 'dumbbell', 'Entreno libre', () => startWorkout(ctx, 'Entreno libre'), 'free'),
      action('k-run', 'run', 'Salir a correr', () => ctx.go('run')),
      action('k-home', 'home', 'Entrenar en casa', () => ctx.go('train', { tab: 'home' })),
      action('k-hyrox', 'chart', 'HYROX', () => ctx.go('train', { tab: 'hyrox' })),
      action('k-gym', 'plus', 'Apuntar marca', () => markForm(ctx), 'home-mark'),
      action('k-hyrox', 'target', 'Nuevo objetivo', () => markForm(ctx, {}, true), 'home-goal'),
      action('k-home', 'book', 'Tutoriales', () => ctx.go('guide'), 'home-guides'),
      action('k-gym', 'target', 'Test y nivel', () => ctx.go('assess'), 'home-test')),
    heading('Comida de hoy'),
    targets
      ? h('section', { class: 'block k-food' }, meter(kcal, targets.kcal, `${num(kcal)} kcal`), meter(eaten.reduce((s, f) => s + (f.protein_g || 0), 0), targets.protein, 'Proteína'),
        h('p', { class: 'muted small' }, `Objetivo: ${num(targets.kcal)} kcal y ${targets.protein} g de proteína.`),
        h('button', { type: 'button', class: 'why', onclick: () => explainCalories(targets, ctx.user.profile) }, '¿Cómo se calcula?'),
        h('button', { class: 'wide', onclick: () => ctx.go('food') }, 'Apuntar comida'))
      : h('ul', { class: 'list' }, row({ kind: 'k-food', title: 'Calcula tus calorías', detail: 'Completa tus datos y registra tu peso', onclick: () => ctx.go(kg ? 'profile' : 'progress', { tab: 'weight' }) })),
  );
}

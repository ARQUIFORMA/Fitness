// Mi plan: las semanas en un gráfico (previsto y hecho) y cada día explicado, ejercicio a ejercicio.
import { add, h, heading, lineChart, num, empty, shortDate } from '../ui.js';
import { localDate, weekDays, fmtTime, fromKg } from '../logic.js';
import { planBlock, weekSchedule, matchWeek, activityByDay, planStart, sessionKind, sickDays, DAY_NAMES } from '../schedule.js';
import { minutesOf, asItem } from '../adjust.js';
import { currentLimits } from '../adapt.js';
import { parseScreen } from '../assess.js';
import { MUSCLE_OF } from '../data.js';
import { allEntries, value } from '../marks.js';
import { byDay } from '../levels.js';
import { howto } from '../howto.js';
import { why } from '../science.js';
import { prepare, preview } from './adjust.js';
import { launch } from './workout.js';
import { GOALS } from './profile.js';
import { ABOUT, weekSummary } from './goal.js';
import { named } from './howto.js';

// Para qué sirve trabajar cada músculo. Es criterio de entrenador, no un estudio concreto.
const WHY = {
  pecho: 'Empujar: flexiones, levantarte del suelo y mover cargas.',
  espalda: 'Tirar: compensa el empuje y cuida postura y hombros.',
  hombro: 'Empujar por encima de la cabeza con un hombro estable.',
  biceps: 'Ayuda en los tirones y al cargar peso.',
  triceps: 'Ayuda en todos los empujes.',
  cuadriceps: 'Correr, saltar y subir escaleras; da soporte a la rodilla.',
  femoral: 'Frena la pierna al correr y equilibra la rodilla.',
  gluteo: 'Fuerza de cadera para correr, saltar y levantar.',
  gemelo: 'El impulso de cada zancada.',
  core: 'Tronco firme: pasa la fuerza de las piernas a los brazos y protege la espalda.',
  total: 'Todo el cuerpo y el corazón a la vez.',
  salto: 'Potencia y aprender a caer bien. Van al principio, en fresco.',
};
const SESSION_WHY = {
  fuerza: 'Fuerza: sostiene todo lo demás.', circuito: 'Muchas repeticiones con poco descanso: resistencia muscular.',
  suave: 'Suave, pudiendo hablar: construye fondo sin cansarte de más.', larga: 'Más tiempo a ritmo cómodo: tu fondo.',
  series: 'Tramos fuertes: suben tu VO2máx, el motor de la resistencia.', umbral: 'Ritmo fuerte sostenido: aguantar deprisa más tiempo.',
  estaciones: 'Practicar las estaciones de HYROX y los cambios entre ellas.', compromised: 'Correr con las piernas cargadas, como en la carrera.',
  sim: 'Ensayar la carrera para ajustar tu ritmo.', lista: 'Técnica y ritmo, paso a paso.',
};
const LAYOUT_WHY = {
  A: 'Lo básico de todo el cuerpo: pierna, empujar, tirar, cadera y tronco.',
  B: 'Trabajo a una pierna para igualar los dos lados, glúteo, otro empuje y tirón, y tronco.',
};
const ABOUT_SOURCE = {
  test: 'Bloques de 5 semanas: tres van subiendo, la cuarta es la más exigente y la quinta descarga para asimilar. Luego cambian los ejercicios principales y se recalcula con tus marcas.',
  starter: 'Es la rutina de arranque, con menos series. Haz el test inicial y el plan se ajusta a tu nivel, en bloques de 5 semanas.',
  hyrox: 'Hasta tu HYROX: base, construcción, específica y descarga la última semana.',
  run: 'Hasta tu carrera: base, construcción, específica y descarga antes del día.',
  goal: 'Sale de tu objetivo: se sube la carga por semanas y se descarga para asimilar. Se recalcula con lo que apuntes.',
};
const FOCUS_SHORT = { base: 'base', 'más volumen': 'volumen', 'más intensidad': 'intensidad', 'la más exigente': 'a tope', descarga: 'descarga',
  Base: 'base', Construcción: 'construir', Específica: 'específica', Descarga: 'descarga', Carga: 'carga', Afinar: 'afinar' };
const KINDS = { gym: 'Fuerza', run: 'Correr y cardio', home: 'Circuito', hyrox: 'HYROX' };

const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const dayMonth = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const blockMeters = (s) => (s.blocks ?? []).reduce((t, b) => t + (b.meters ?? 0), 0);
/** Minutos previstos; en simulacros y listas sin reloj, una estimación. */
const minutes = (s) => (s.type === 'sim' ? (s.to - s.from + 1) * 9 : s.type === 'lista' ? Math.round(blockMeters(s) / 100 * 2.5) || 30 : minutesOf(s));
const kindOf = (s) => (s.type !== 'pasos' ? s.type : /umbral/i.test(s.title) ? 'umbral' : /larga/i.test(s.title) ? 'larga' : /suave/i.test(s.title) ? 'suave' : 'series');

export async function render(root, ctx) {
  const today = localDate();
  const profile = ctx.user.profile ?? {};
  const [sessions, runs, sets, marks, checks] = await Promise.all(['sessions', 'runs', 'sets', 'marks', 'checks'].map((t) => ctx.list(t)));
  const block = planBlock({ profile, marks, sets, checks, today });
  if (!block) {
    add(root, empty('Aún no hay plan: elige un objetivo o haz el test.'),
      h('button', { type: 'button', class: 'primary', onclick: () => ctx.go('assess', { start: true }) }, 'Hacer el test'),
      h('button', { type: 'button', class: 'wide', onclick: () => ctx.go('home') }, 'Elegir objetivo en Hoy'));
    return;
  }
  const done = activityByDay(sessions, runs, sets);
  const skip = sickDays(checks);
  const rest = currentLimits(profile, checks).some((l) => l.status === 'dolor') || parseScreen(profile.screen).flagged;
  const since = rest ? null : planStart(done, marks);
  const goal = marks.find((m) => m.role === 'goal');
  const now = block.weeks.findIndex((w) => w.offset === 0);
  const picked = block.weeks[ctx.params.week] ? ctx.params.week : now;

  const doneMinutes = (monday) => {
    const days = weekDays(monday);
    return Math.round([...sessions, ...runs].filter((r) => days.includes(localDate(r.started_at_utc))).reduce((t, r) => t + (r.duration_s || 0), 0) / 60);
  };

  /** Cada sesión de la semana con su día y si está hecha. */
  function entries(week) {
    const dates = weekDays(week.monday);
    let list;
    if (week.offset < 0) {
      const pending = [...matchWeek(week.sessions, dates, done).pending];
      list = week.sessions.map((s, i) => {
        const p = pending.indexOf(s);
        if (p >= 0) pending.splice(p, 1);
        return { s, date: dates[week.days[i]] ?? null, state: p < 0 ? 'done' : since && week.monday >= weekDays(since)[0] ? 'missed' : '' };
      });
    } else {
      const sched = weekSchedule({ sessions: week.sessions, days: week.days, start: week.monday, today, done, since, skip, fill: Boolean(week.override) });
      const slots = [...sched.map];
      const queue = [...sched.queue];
      list = week.sessions.map((s) => {
        const i = slots.findIndex(([, x]) => x === s);
        const date = i < 0 ? null : slots.splice(i, 1)[0][0];
        const q = queue.indexOf(s);
        if (q >= 0) queue.splice(q, 1);
        return { s, date, state: week.offset === 0 && q < 0 ? 'done' : date === today ? 'today' : '' };
      });
    }
    return list.map((e) => ({ ...e, ready: prepare(ctx, e.s, checks, e.date ?? week.monday).session }))
      .sort((a, b) => (a.date ?? (a.state === 'done' ? '' : '9')).localeCompare(b.date ?? (b.state === 'done' ? '' : '9')));
  }

  const weeks = block.weeks.map((week) => {
    const list = entries(week);
    const parts = new Map();
    for (const e of list) {
      const kind = sessionKind(block.source, e.s);
      parts.set(kind, (parts.get(kind) ?? 0) + minutes(e.ready));
    }
    return { ...week, list, parts: [...parts], planned: list.reduce((t, e) => t + minutes(e.ready), 0), done: week.offset > 0 ? null : doneMinutes(week.monday) };
  });
  const week = weeks[picked];
  const starter = week.starter;

  // ---------- Gráfico de semanas ----------
  const max = Math.max(1, ...weeks.flatMap((w) => [w.planned, w.done ?? 0]));
  const bar = (cls, value) => {
    const el = h('i', { class: cls });
    el.style.height = `${(value / max) * 100}%`;
    return el;
  };
  const chart = h('div', { class: 'planchart', role: 'tablist', 'aria-label': 'Semanas del plan' }, weeks.map((w, i) => h('button', {
    type: 'button', role: 'tab', 'data-week': String(i), 'aria-selected': String(i === picked), class: w.offset === 0 ? 'now' : '',
    'aria-label': `Semana del ${dayMonth(w.monday)}: ${w.planned} minutos previstos${w.done === null ? '' : `, ${w.done} hechos`}`,
    onclick: () => { ctx.params = { ...ctx.params, week: i }; ctx.render(); },
  },
  h('small', { class: 'mins', 'aria-hidden': 'true' }, `${w.planned} min`),
  h('span', { class: 'bars', 'aria-hidden': 'true' }, h('span', { class: 'stack' }, w.parts.map(([kind, m]) => bar(`k-${kind}`, m))),
    h('span', { class: 'stack did' }, w.done ? bar('', w.done) : null)),
  h('b', {}, w.offset === 0 ? 'Esta' : dayMonth(w.monday)),
  h('small', {}, starter ? '' : FOCUS_SHORT[w.focus] ?? ''))));
  const kinds = [...new Set(weeks.flatMap((w) => w.parts.map(([k]) => k)))];
  const legend = h('p', { class: 'planlegend small' }, kinds.map((k) => h('span', { class: `k-${k}` }, KINDS[k])), h('span', { class: 'did' }, 'Hecho'));

  // ---------- Los días de la semana elegida ----------
  const purpose = (e) => {
    const s = e.ready;
    const letter = s.type === 'fuerza' && block.source === 'test' && /^(Fuerza|Saltos y fuerza) ([AB])/.exec(s.title)?.[2];
    const first = e.s.purpose ?? (block.source === 'goal' && s.type === 'fuerza' && goal ? `Para subir tu ${goal.exercise}.` : SESSION_WHY[kindOf(s)]);
    return [first, letter && LAYOUT_WHY[letter]].filter(Boolean).join(' ');
  };

  const explain = (s) => {
    if (s.items) {
      return h('ul', { class: 'plan-list explained' }, s.items.map(asItem).map((item) => {
        const [line] = preview({ items: [item] });
        const muscle = WHY[MUSCLE_OF[item.exercise]] ?? howto(item.exercise)?.what;
        return h('li', {}, h('span', {}, named(ctx, line)), muscle && h('small', { class: 'muted' }, muscle), item.tip && h('small', {}, item.tip));
      }));
    }
    if (s.moves) {
      return [h('p', { class: 'muted small' }, `${s.rounds} vueltas: ${s.work} s de trabajo y ${s.rest} s de descanso.`),
        h('ul', { class: 'plan-list explained' }, s.moves.map((m) => h('li', {}, h('span', {}, named(ctx, m)), h('small', { class: 'muted' }, howto(m)?.what ?? ''))))];
    }
    if (s.type === 'sim') return h('p', {}, `Estaciones ${s.from} a ${s.to}, con 1 km corriendo antes de cada una.`);
    if (s.blocks) return h('ul', { class: 'plan-list explained' }, s.blocks.map((b) => h('li', {}, h('span', {}, named(ctx, b.label)), b.detail && h('small', { class: 'muted' }, b.detail))));
    return h('ul', { class: 'plan-list' }, preview(s).map((x) => h('li', {}, named(ctx, x))));
  };

  const STATE = { done: ['Hecha', 'strong'], today: ['Hoy', 'strong'], missed: ['Sin hacer', 'weak'] };
  const card = (e, i) => {
    const s = e.ready;
    const when = e.date ? capital(`${DAY_NAMES[weekDays(e.date).indexOf(e.date)]} ${Number(e.date.slice(8))}`) : e.state === 'done' ? '' : 'Pendiente';
    return h('section', { class: `block tagged k-${sessionKind(block.source, e.s)}`, 'data-session': String(i) },
      h('div', { class: 'ex-head' }, h('p', { class: 'muted small' }, [when, `unos ${minutes(s)} min`].filter(Boolean).join(' · ')),
        STATE[e.state] && h('small', { class: `tag ${STATE[e.state][1]}` }, STATE[e.state][0])),
      h('h3', {}, s.title),
      h('p', { class: 'small' }, h('strong', {}, 'Por qué: '), purpose(e)),
      explain(s),
      e.s.basis && why(e.s.basis.ids, e.s.basis.note, '¿En qué se basa?'),
      e.state === 'today' && h('button', { type: 'button', class: 'primary', onclick: () => launch(ctx, s, block.source === 'hyrox' ? 'hyrox' : 'run') }, 'Empezar'));
  };

  const dates = weekDays(week.monday);
  const busy = new Set(week.list.map((e) => e.date));
  const free = dates.map((d, i) => [d, DAY_NAMES[i]]).filter(([d]) => !busy.has(d) && !done.has(d) && (week.offset !== 0 || d >= today)).map(([, n]) => n);
  const loose = week.list.some((e) => !e.date && e.state !== 'done');

  // ---------- Cómo vas en los ejercicios de esa semana ----------
  const names = [...new Set(week.list.flatMap((e) => (e.ready.items ?? []).map((x) => asItem(x).exercise)))];
  const all = allEntries(marks, sets);
  const unit = profile.unit || 'kg';
  const FORMAT = { weight: (v) => `${num(fromKg(v, unit), 1)} ${unit}`, reps: (v) => `${num(v, 0)} reps`, hold: (v) => `${num(v, 0)} s`, time: (v) => fmtTime(v * 1000), distance: (v) => `${num(v, 0)} m` };
  const histories = names.map((name) => {
    const own = all.filter((e) => e.exercise === name);
    const metric = own.at(-1)?.metric;
    const points = byDay(own.filter((e) => e.metric === metric).map((e) => ({ date: e.date, value: value(e) })), metric === 'time');
    return { name, metric, points };
  }).filter((x) => x.points.length);
  const charts = histories.filter((x) => x.points.length > 1).slice(0, 4);

  const title = block.source === 'test' ? GOALS.find(([id]) => id === profile.goal)?.[1] ?? 'Tu plan' : week.label;
  add(root,
    h('section', { class: 'block' }, h('h3', { id: 'plan-title' }, title),
      block.source === 'test' && profile.goal && h('p', { class: 'small' }, ABOUT[profile.goal]),
      h('p', { class: 'muted small' }, ABOUT_SOURCE[starter ? 'starter' : block.source])),
    h('section', { class: 'block', id: 'plan-weeks' }, h('h3', {}, block.source === 'test' ? 'Tus semanas' : 'Lo que queda'), chart, legend,
      h('p', { class: 'muted small' }, 'Minutos previstos en color y lo que llevas hecho en la barra fina. Toca una semana para verla.')),
    heading(week.offset === 0 ? 'Esta semana' : `Semana del ${dayMonth(week.monday)}`),
    h('p', { class: 'muted small', id: 'plan-summary' }, `${weekSummary(week.sessions)}. Unos ${week.planned} min${week.done ? `, llevas ${week.done}` : ''}.`,
      !starter && week.focus && ` Fase: ${week.focus.toLowerCase()}.`),
    week.list.map(card),
    free.length > 0 && h('section', { class: 'block', id: 'plan-rest' }, h('h3', {}, 'Días sin entreno'), h('p', {}, `${capital(free.join(', '))}.`),
      h('p', { class: 'muted small' }, `El músculo se adapta descansando. Muévete suave: tus pasos y la movilidad están en Hoy.${loose ? ' Lo pendiente puedes hacerlo cualquiera de estos días.' : ''}`)),
    heading('Cómo vas'),
    charts.length
      ? charts.map((x) => h('section', { class: 'block', 'data-progress': x.name }, h('h3', {}, x.name),
        h('p', { class: 'muted small' }, `De ${FORMAT[x.metric](x.points[0].value)} (${shortDate(x.points[0].date)}) a ${FORMAT[x.metric](x.points.at(-1).value)}.`),
        lineChart([{ points: x.points, dots: true }], `Progreso: ${x.name}`, (v) => (x.metric === 'time' ? fmtTime(v * 1000) : num(x.metric === 'weight' ? fromKg(v, unit) : v, 0)))))
      : h('p', { class: 'muted' }, histories.length ? 'Con dos días apuntados de un ejercicio verás aquí su gráfica.' : 'Apunta tus series y aquí verás cómo subes en cada ejercicio.'),
    h('button', { type: 'button', class: 'wide', id: 'plan-meta', onclick: () => ctx.go('meta') }, 'Ver hasta dónde puedo llegar'),
    h('button', { type: 'button', class: 'wide', onclick: () => ctx.go('calendar') }, 'Ver en el calendario'));
}

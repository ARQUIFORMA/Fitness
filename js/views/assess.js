// Test inicial: datos, salud, lesiones y pruebas guiadas. Al terminar, tu nivel y el plan.
import { add, h, field, options, chips, toast, meter, unlockAudio, beep, flash, keepAwake, shortDate } from '../ui.js';
import { parseNum, localDate, fmtTime } from '../logic.js';
import { AREAS, STATUS, parseLimits, formatLimits } from '../adapt.js';
import { SCREEN, TIME_OFF, TESTS, TEST_NOTE, LEVELS, testsFor, screenValue, parseScreen, latestTest, capacities, plyoFor } from '../assess.js';
import { why } from '../science.js';
import { saveProfile, GOALS } from './profile.js';
import { parsePlaces, placesProfile } from '../adjust.js';
import { placesEditor } from './places.js';

const STEPS = ['Sobre ti', 'Tu salud', 'Lesiones y molestias', 'Pruebas'];
const MAX = { reps: 300, hold: 900, distance: 6000 };
const GPS_TITLE = { run: 'Test: correr 12 minutos', walk: 'Test: caminar 12 minutos' };

/** Lo que ya sabe el perfil viene rellenado. */
function fresh(p) {
  const screen = parseScreen(p.screen);
  const flags = String(p.screen ?? '').split('|')[0].split('+').filter((f) => SCREEN.some(([id]) => id === f));
  return {
    step: 0, sex: p.sex ?? '', born: String(p.birth_year ?? ''), height: String(p.height_cm ?? ''), goal: p.goal ?? '', days: Number(p.days_week) || 3,
    places: parsePlaces(p), flags, off: String(screen.off), balance: screen.balance,
    limits: Object.fromEntries(parseLimits(p.limits).map((l) => [l.area, l.status])), values: {},
  };
}

function results(root, ctx, test, marks, checks) {
  const p = ctx.user.profile ?? {};
  const { flagged } = parseScreen(p.screen);
  const rows = test && !flagged ? capacities(test.values, { sex: p.sex, age: new Date().getFullYear() - Number(p.birth_year) }) : [];
  const jumps = plyoFor({ profile: p, marks, checks });
  add(root,
    flagged && h('p', { class: 'muted warn' }, 'Marcaste algo en el cuestionario de salud. Hasta que te vea un médico, el plan es solo caminar suave.'),
    rows.length > 0 && h('p', { class: 'muted' }, `Test del ${shortDate(test.date)}. La barra es lo cerca que estás de un militar de élite.`),
    h('div', { class: 'view', id: 'levels' }, rows.map((c) => h('section', { class: 'block' },
      h('div', { class: 'ex-head' }, h('h3', {}, c.name), (c.level || c.weak) && h('small', { class: `tag ${c.weak ? 'weak' : c.strong ? 'strong' : ''}` }, c.level ? LEVELS[c.level - 1] : 'A mejorar')),
      h('p', {}, c.detail),
      c.military != null && meter(Math.round(c.military * 100), 100, `${Math.round(c.military * 100)} %`),
      c.goal && h('p', { class: 'muted small' }, c.goal),
      c.tip && h('p', { class: 'small' }, c.tip)))),
    !flagged && h('p', { id: 'jumps' }, jumps.level ? `Saltos (pliometría): sí, nivel ${jumps.level} de 3.` : `Saltos (pliometría): todavía no. ${jumps.why}`),
    why(['flexiones', 'plancha', 'vo2', 'cooper', 'marines', 'davies', 'simetria'], 'El nivel compara con gente de tu sexo y edad. La barra compara con las puntuaciones máximas de los marines de EE. UU., como referencia de élite.'),
    h('button', { class: 'primary', id: 'see-plan', onclick: () => ctx.go('home') }, 'Ver mi plan'),
    h('button', { class: 'wide', id: 'see-meta', onclick: () => ctx.go('meta') }, 'Compararme con marines, SWAT y SEAL'),
    h('button', { class: 'wide', id: 'redo-test', onclick: () => ctx.go('assess', { start: true }) }, 'Repetir el test'));
}

export async function render(root, ctx) {
  const [marks, runs, checks] = await Promise.all(['marks', 'runs', 'checks'].map((t) => ctx.list(t)));
  const profile = ctx.user.profile ?? {};
  let state = ctx.load('assess');
  if (ctx.params.start) {
    delete ctx.params.start;
    state ??= fresh(profile);
    ctx.keep('assess', state);
  }
  if (!state) {
    const test = latestTest(marks);
    if (test || parseScreen(profile.screen).flagged) return results(root, ctx, test, marks, checks);
    state = fresh(profile);
  }
  state.places ??= parsePlaces(profile);
  const timers = new Set();
  const keep = () => ctx.keep('assess', state);
  const go = (step) => { state.step = step; keep(); ctx.go('assess'); };
  const limits = () => Object.entries(state.limits).map(([area, status]) => ({ area, status }));

  const number = (key, label) => field(label, h('input', { id: key, inputmode: 'numeric', autocomplete: 'off', value: state[key], oninput: (e) => { state[key] = e.target.value; keep(); } }));
  const select = (id, label, value, entries, onpick) => field(label, h('select', { id, value, onchange: (e) => { onpick(e.target.value); keep(); } }, options(entries)));
  const check = (label, checked, onpick, attrs = {}) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked, onchange: (e) => { onpick(e.target.checked); keep(); }, ...attrs }), h('span', {}, label));
  const toggle = (list, id, on) => { if (on) list.push(id); else list.splice(list.indexOf(id), 1); };
  const pick = (label, entries, key) => [h('p', {}, label), chips(entries, state[key], (v) => { state[key] = v; keep(); }, label)];

  /** Cronómetro que rellena el resultado (plancha) o cuenta atrás de un minuto (sentadillas). */
  function stopwatch(input, limit = 0) {
    const text = limit ? 'Empezar 1 minuto' : 'Cronómetro';
    const button = h('button', { type: 'button', class: 'wide' }, text);
    let id = null, start = 0;
    const stop = () => { clearInterval(id); id = null; button.textContent = text; };
    button.onclick = () => {
      if (id) {
        if (!limit) { input.value = String(Math.round((Date.now() - start) / 1000)); input.dispatchEvent(new Event('input')); }
        return stop();
      }
      unlockAudio();
      start = Date.now();
      button.textContent = 'Parar';
      id = setInterval(() => {
        const ms = Date.now() - start;
        if (limit && ms >= limit * 1000) { stop(); beep(); flash('go', 'Tiempo', 'Apunta cuántas has hecho'); toast('Tiempo. Apunta cuántas has hecho.'); } else button.textContent = `${fmtTime(limit ? limit * 1000 - ms : ms)}. Parar`;
      }, 250);
      timers.add(id);
    };
    return button;
  }

  function testBlock(id) {
    const t = TESTS[id];
    const title = GPS_TITLE[id];
    const last = title && runs.filter((r) => r.title === title && localDate(r.started_at_utc) === localDate() && r.distance_m > 0).sort((a, b) => a.started_at_utc.localeCompare(b.started_at_utc)).at(-1);
    if (last && !state.values[id]) state.values[id] = String(last.distance_m);
    const input = h('input', { id: `test-${id}`, inputmode: 'numeric', autocomplete: 'off', value: state.values[id] ?? '', oninput: () => { state.values[id] = input.value; keep(); } });
    return h('section', { class: 'block', 'data-test': id }, h('h3', {}, t.name), h('p', { class: 'muted small' }, t.how), field(`Resultado (${t.unit})`, input),
      id === 'plank' && stopwatch(input), id === 'squat' && stopwatch(input, 60),
      title && h('button', { type: 'button', class: 'wide', onclick: () => { keep(); ctx.go('player', { title, kind: 'run', sport: id, steps: [{ label: id === 'walk' ? 'Camina rápido' : 'Corre lo que puedas', seconds: 720 }] }); } }, 'Medir con GPS'));
  }

  function tests() {
    if (state.flags.length) return h('p', { class: 'muted warn' }, 'Con lo que has marcado en salud, no hagas pruebas de esfuerzo hasta que te vea un médico. Guarda y te dejo un plan de caminar suave.');
    const { ids, skipped } = testsFor(limits());
    return [h('p', {}, 'Calienta 5 minutos. Para si algo duele y deja vacío lo que no hagas. Puedes hacerlas en varios días.'),
      skipped.map((t) => h('p', { class: 'muted warn small' }, t)), ids.map(testBlock)];
  }

  const body = [
    () => [h('p', { class: 'muted' }, 'Cuatro pasos. El plan sale de lo que pongas aquí.'),
      pick('Sexo', [['h', 'Hombre'], ['m', 'Mujer']], 'sex'),
      h('div', { class: 'grid' }, number('born', 'Año de nacimiento'), number('height', 'Altura (cm)')),
      select('goal', 'Tu objetivo', state.goal, GOALS, (v) => { state.goal = v; }),
      pick('Días a la semana que puedes entrenar', [2, 3, 4, 5, 6].map((n) => [n, String(n)]), 'days'),
      h('p', {}, 'Dónde puedes entrenar'),
      placesEditor(state.places, keep)],
    () => [h('p', { class: 'muted' }, 'Marca lo que sea verdad. Si no es nada de esto, sigue.'),
      SCREEN.map(([id, label]) => check(label, state.flags.includes(id), (on) => toggle(state.flags, id, on), { value: id })),
      pick('¿Cuánto llevas sin entrenar?', TIME_OFF, 'off')],
    () => [h('p', { class: 'muted' }, 'El plan cambia los ejercicios que no te convienen.'),
      h('div', { class: 'grid' }, Object.entries(AREAS).map(([area, label]) => select(`limit-${area}`, label, state.limits[area] ?? '', [['', 'Bien'], ...Object.entries(STATUS)],
        (v) => { if (v) state.limits[area] = v; else delete state.limits[area]; }))),
      check('Aguanto 30 segundos a una pierna, con cada una, con los ojos abiertos y cerrados, sin dolor', state.balance, (on) => { state.balance = on; }, { id: 'balance' })],
    tests,
  ];

  const missing = () => {
    if (state.step !== 0) return null;
    const year = Number(state.born), cm = parseNum(state.height);
    if (!state.sex) return 'Elige el sexo';
    if (!(Number.isInteger(year) && year >= 1920 && year <= 2015)) return 'Escribe tu año de nacimiento';
    if (!(cm >= 100 && cm <= 250)) return 'La altura va en centímetros';
    return state.places.some((x) => x.on) ? null : 'Marca dónde puedes entrenar';
  };

  async function finish() {
    const values = {};
    for (const id of state.flags.length ? [] : testsFor(limits()).ids) {
      const raw = String(state.values[id] ?? '').trim();
      if (!raw) continue;
      const v = Math.round(parseNum(raw));
      if (!(v >= 0 && v <= MAX[TESTS[id].metric])) return toast(`Revisa: ${TESTS[id].name.toLowerCase()}`);
      values[id] = v;
    }
    if (!state.flags.length && !Object.keys(values).length) return toast('Haz al menos una prueba para ajustar el plan');
    try {
      await saveProfile(ctx, { sex: state.sex, birth_year: Number(state.born), height_cm: Math.round(parseNum(state.height)), goal: state.goal, days_week: state.days,
        ...placesProfile(state.places), limits: formatLimits(limits()), screen: screenValue(state.flags, state.off, localDate(), state.balance) });
    } catch (e) {
      return toast(e.status ? e.message : 'Necesitas conexión para guardar el test');
    }
    const date = localDate();
    for (const [id, v] of Object.entries(values)) {
      const { exercise, metric } = TESTS[id];
      const { _status, ...old } = marks.find((m) => m.note === TEST_NOTE && m.date === date && m.exercise === exercise) ?? {};
      await ctx.save('marks', { ...old, exercise, metric, date, role: 'mark', note: TEST_NOTE, ...(metric === 'reps' ? { reps: v } : metric === 'hold' ? { seconds: v } : { meters: v, seconds: 720 }) });
    }
    ctx.keep('assess', null);
    ctx.go('assess');
  }

  add(root,
    h('section', {}, h('p', { class: 'muted' }, `Paso ${state.step + 1} de ${STEPS.length}`), h('h2', {}, STEPS[state.step])),
    h('section', { class: 'view' }, body[state.step]()),
    h('button', { type: 'button', class: 'primary', id: 'next', onclick: () => { const bad = missing(); if (bad) return toast(bad); return state.step === STEPS.length - 1 ? finish() : go(state.step + 1); } },
      state.step === STEPS.length - 1 ? 'Guardar test' : 'Siguiente'),
    state.step > 0 && h('button', { type: 'button', class: 'wide', onclick: () => go(state.step - 1) }, 'Atrás'),
    h('button', { type: 'button', class: 'wide danger', onclick: () => { ctx.keep('assess', null); ctx.go('home'); } }, 'Descartar'));
  const release = keepAwake(); // cronómetros y aviso de tiempo necesitan la pantalla encendida
  return () => { timers.forEach(clearInterval); release(); };
}

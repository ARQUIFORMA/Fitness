// Entrenar: rutinas y programas, generador, circuitos en casa y plan HYROX.
import { add, h, icon, iconButton, field, options, toast, sheet, closeSheet, segmented, heading, row, empty, stat } from '../ui.js';
import { localDate, parseTime, parseNum, fmtTime, bestStations, timerSteps, LABELS, STATIONS } from '../logic.js';
import { generateWorkout, freshMuscles, hyroxTraining, stationTargets } from '../plans.js';
import { PROGRAMS, CIRCUITS, EXERCISES, MUSCLES, MUSCLE_OF, parseMove, plainText, circuitSteps } from '../data.js';
import { startWorkout, launch, pickExercise } from './workout.js';
import { currentLimits, adaptMove } from '../adapt.js';
import { plyoFor } from '../assess.js';
import { why } from '../science.js';
import { saveProfile } from './profile.js';
import { howRow } from './howto.js';

let tab = 'routines';
let gen = null;

const parseItems = (text) => { try { return JSON.parse(text).filter(Array.isArray); } catch { return []; } };
const asPlan = (items) => items.map(([exercise, sets, reps]) => ({ exercise, sets, reps }));
const itemRows = (ctx, items) => h('ul', { class: 'list' }, items.map(([name, sets, reps]) => howRow(ctx, { kind: 'k-gym', title: name, detail: `${sets} series de ${reps}` })));

function editRoutine(ctx, draft) {
  const name = h('input', { id: 'routine-name', maxlength: '80', value: draft.name, placeholder: 'Pierna, Empuje…', oninput: () => { draft.name = name.value; } });
  const number = (item, i, label) => {
    const input = h('input', { inputmode: 'numeric', value: String(item[i]), 'aria-label': `${label} de ${item[0]}`, oninput: () => { item[i] = Math.round(parseNum(input.value) || 0); } });
    return field(label, input);
  };
  const open = () => sheet(draft.id ? 'Editar rutina' : 'Nueva rutina',
    field('Nombre', name),
    draft.items.map((item, i) => h('section', { class: 'block' },
      h('div', { class: 'ex-head' }, h('h3', {}, item[0]), iconButton('close', `Quitar ${item[0]}`, () => { draft.items.splice(i, 1); open(); })),
      h('div', { class: 'grid' }, number(item, 1, 'Series'), number(item, 2, 'Reps')))),
    h('button', { class: 'wide', onclick: () => pickExercise(ctx, (n) => { draft.items.push([n, 3, 10]); open(); }) }, 'Añadir ejercicio'),
    h('button', { class: 'primary', id: 'save-routine', onclick: async () => {
      if (!draft.name.trim() || !draft.items.length) return toast('Pon un nombre y al menos un ejercicio');
      if (draft.items.some((x) => !(x[1] >= 1 && x[1] <= 20 && x[2] >= 1 && x[2] <= 500))) return toast('Revisa series y repeticiones');
      await ctx.save('routines', { ...(draft.id && { id: draft.id, created_at_utc: draft.created_at_utc }), name: draft.name.trim().slice(0, 80), items: JSON.stringify(draft.items) });
      closeSheet(); ctx.render();
    } }, 'Guardar rutina'));
  open();
}

async function routines(root, ctx) {
  const own = (await ctx.list('routines')).sort((a, b) => a.name.localeCompare(b.name));
  const openRoutine = (r) => {
    const items = parseItems(r.items);
    sheet(r.name, itemRows(ctx, items),
      h('button', { class: 'primary k-gym', onclick: () => startWorkout(ctx, r.name, asPlan(items)) }, 'Empezar'),
      h('div', { class: 'buttons' },
        h('button', { onclick: () => editRoutine(ctx, { ...r, items }) }, 'Editar'),
        h('button', { class: 'danger', onclick: async () => { if (confirm('¿Borrar esta rutina?')) { await ctx.remove(r.id); closeSheet(); ctx.render(); } } }, 'Borrar')));
  };
  const openProgram = (p) => sheet(p.name, h('p', { class: 'muted' }, p.note), p.days.map((d) => h('section', {},
    h('h3', {}, d.name), itemRows(ctx, d.items),
    h('div', { class: 'buttons' },
      h('button', { class: 'solid k-gym', onclick: () => startWorkout(ctx, `${p.name}: ${d.name}`, asPlan(d.items)) }, 'Empezar'),
      h('button', { onclick: async () => { await ctx.save('routines', { name: `${p.name}: ${d.name}`, items: JSON.stringify(d.items) }); toast('Guardada en tus rutinas'); ctx.render(); } }, 'Guardar')))));

  add(root, 
    h('button', { class: 'primary k-gym', id: 'free-workout', onclick: () => startWorkout(ctx, 'Entreno libre') }, icon('plus'), 'Entreno vacío'),
    heading('Mis rutinas', h('button', { id: 'new-routine', onclick: () => editRoutine(ctx, { name: '', items: [] }) }, 'Nueva')),
    own.length ? h('ul', { class: 'list', id: 'routines' }, own.map((r) => row({ kind: 'k-gym', title: r.name, detail: parseItems(r.items).map((i) => i[0]).join(', '), onclick: () => openRoutine(r) })))
      : empty('Crea la tuya o guarda un día de un programa.'),
    heading('Programas'),
    h('ul', { class: 'list' }, PROGRAMS.map((p) => row({ kind: 'k-gym', title: p.name, detail: p.note, onclick: () => openProgram(p) }))),
  );
}

async function generate(root, ctx) {
  const p = ctx.user.profile ?? {};
  const equipment = String(p.equipment ?? '');
  gen ??= {
    focus: 'auto', seed: 0, result: null,
    minutes: [30, 45, 60, 75].reduce((a, b) => (Math.abs(b - (Number(p.session_min) || 45)) < Math.abs(a - (Number(p.session_min) || 45)) ? b : a)),
    material: !equipment || equipment.includes('gimnasio') ? 'gimnasio' : 'mancuernas',
  };
  const history = await ctx.list('sets');
  const select = (id, key, entries) => {
    const el = h('select', { id, value: String(gen[key]), onchange: () => { gen[key] = key === 'minutes' ? Number(el.value) : el.value; gen.result = null; } }, options(entries));
    return el;
  };
  const make = () => {
    gen.result = generateWorkout({ ...gen, history, goal: p.goal });
    ctx.render();
  };
  add(root, 
    h('section', { class: 'block' },
      field('Enfoque', select('focus', 'focus', [['auto', 'Según lo descansado'], ['full', 'Cuerpo completo'], ['torso', 'Torso'], ['pierna', 'Pierna'], ['empuje', 'Empuje'], ['tiron', 'Tirón']])),
      h('div', { class: 'grid' },
        field('Tiempo', select('minutes', 'minutes', [30, 45, 60, 75].map((v) => [v, `${v} min`]))),
        field('Material', select('material', 'material', [['gimnasio', 'Gimnasio'], ['mancuernas', 'Mancuernas'], ['nada', 'Sin material']]))),
      h('p', { class: 'muted small' }, `Más descansados: ${freshMuscles(history).slice(0, 3).map((m) => MUSCLES[m].toLowerCase()).join(', ')}.`),
      h('button', { class: 'primary', id: 'generate', onclick: () => { gen.seed = 0; make(); } }, 'Generar entreno')),
  );
  if (gen.result) {
    add(root, 
      h('ul', { class: 'list', id: 'generated' }, gen.result.map((x) => howRow(ctx, { kind: 'k-gym', title: x.exercise, detail: `${x.sets} series de ${x.reps}, ${MUSCLES[MUSCLE_OF[x.exercise]].toLowerCase()}` }))),
      h('button', { class: 'primary k-gym', id: 'start-generated', onclick: () => startWorkout(ctx, 'Entreno generado', gen.result) }, 'Empezar'),
      h('button', { class: 'wide', onclick: () => { gen.seed++; make(); } }, 'Dame otro'));
  }
}

/** @type {[string, string, string, [string, string, number, number, number][]][]} */
const TIMERS = [
  ['emom', 'EMOM', 'Cada minuto, una tarea', [['minutes', 'Minutos', 10, 1, 60]]],
  ['amrap', 'AMRAP', 'Todas las rondas que puedas en un tiempo', [['minutes', 'Minutos', 12, 1, 60]]],
  ['tabata', 'Tabata o intervalos', 'Trabajo y descanso con aviso', [['work', 'Trabajo (s)', 20, 5, 600], ['rest', 'Descanso (s)', 10, 0, 600], ['rounds', 'Rondas', 8, 1, 40]]],
];

/** Lista para marcar ejercicios de un crono: cada uno es una línea del cuadro, que se puede editar. */
function movePicker(moves, own) {
  const common = [...new Set([...own, ...CIRCUITS.flatMap((c) => c.moves)])];
  const all = [...new Set([...common, ...EXERCISES.map((e) => e.name), 'Jumping jacks'])];
  const lines = () => moves.value.split('\n').map((t) => t.trim()).filter(Boolean);
  const chosen = () => lines().map((l) => parseMove(l).exercise);
  const chips = h('div', { class: 'chips', id: 'move-chips' });
  const write = (next) => {
    if (next.join('\n').length > 300) return toast('No caben más ejercicios');
    moves.value = next.join('\n');
    paint();
  };
  const toggle = (name) => write(chosen().includes(name) ? lines().filter((l) => parseMove(l).exercise !== name) : [...lines(), name]);
  const matches = () => { const q = plainText(search.value.trim()); return q ? all.filter((n) => plainText(n).includes(q)).slice(0, 30) : []; };
  /** Lo que no está en la lista se añade tal como se escribe ("20 mountain climbers"). */
  const addTyped = () => {
    const text = search.value.trim();
    search.value = '';
    if (text) write([...lines(), text.charAt(0).toUpperCase() + text.slice(1)]);
  };
  const search = h('input', { type: 'search', id: 'move-search', placeholder: 'Buscar o escribir uno nuevo', 'aria-label': 'Buscar ejercicio', maxlength: '60',
    onkeydown: (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = matches()[0];
      if (first && !chosen().includes(first)) toggle(first); else if (!first) addTyped();
    } });
  const paint = () => {
    const typed = search.value.trim();
    const marked = chosen();
    const found = typed ? matches() : [...new Set([...marked, ...common.slice(0, 16)])];
    const chip = (name, label, onclick) => h('button', { type: 'button', 'aria-pressed': String(marked.includes(name)), onclick }, label);
    chips.replaceChildren(...found.map((n) => chip(n, n, () => toggle(n))));
    if (typed && !all.some((n) => plainText(n) === plainText(typed))) chips.prepend(chip(typed, `Añadir «${typed}»`, addTyped));
  };
  search.addEventListener('input', paint);
  moves.addEventListener('input', paint);
  paint();
  return h('details', { open: true, id: 'move-picker' }, h('summary', {}, 'Elegir de la lista (puedes marcar varios)'), search, chips);
}

async function timer(ctx, [mode, title, detail, settings]) {
  const own = [...new Set((await ctx.list('sets')).map((s) => s.exercise).reverse())].slice(0, 8);
  const inputs = settings.map(([key, label, value]) => [key, h('input', { inputmode: 'numeric', id: `timer-${key}`, value: String(value) }), label]);
  const moves = h('textarea', { id: 'timer-moves', maxlength: '300', placeholder: '10 burpees', rows: '3' });
  sheet(title, h('p', { class: 'muted' }, detail),
    h('div', { class: 'grid' }, inputs.map(([, input, label]) => field(label, input))),
    field('Ejercicios, uno por línea (opcional)', moves), movePicker(moves, own),
    h('button', { class: 'primary k-home sticky', id: 'start-timer', onclick: () => {
      const values = {};
      for (const [i, [key, input, label]] of inputs.entries()) {
        const [, , , min, max] = settings[i];
        const n = parseNum(input.value);
        if (!(Number.isInteger(n) && n >= min && n <= max)) return toast(`${label}: entre ${min} y ${max}`);
        values[key] = n;
      }
      closeSheet();
      const name = mode === 'tabata' ? `Intervalos ${values.work}/${values.rest} × ${values.rounds}` : `${title} ${values.minutes} min`;
      const list = moves.value.split('\n').map((t) => t.trim()).filter(Boolean);
      // Cada tramo sabe qué ejercicio es, para poder apuntar lo hecho.
      const steps = timerSteps(mode, { ...values, moves: list }).map((s) => (!s.note ? s
        : mode === 'amrap' ? { ...s, moves: list.map(parseMove) } : { ...s, ...parseMove(s.note) }));
      ctx.go('player', { title: name, kind: 'home', counter: mode === 'amrap', steps });
    } }, 'Preparar'));
}

async function home(root, ctx) {
  const [marks, checks] = await Promise.all(['marks', 'checks'].map((t) => ctx.list(t)));
  const p = ctx.user.profile ?? {};
  const limits = currentLimits(p, checks);
  // Los circuitos guiados también se adaptan a las lesiones.
  const safe = (c) => ({ ...c, moves: c.moves.map((m) => adaptMove(m, limits)) });
  const jumps = () => {
    const plyo = plyoFor({ profile: p, marks, checks });
    sheet('Pliometría', plyo.level
      ? [h('p', { class: 'muted' }, `Nivel ${plyo.level} de 3. Calienta 10 minutos y para si pierdes la técnica o duele.`),
        h('ul', { class: 'list' }, plyo.items.map((i) => howRow(ctx, { kind: 'k-home', title: i.exercise, detail: `${i.sets} series de ${i.reps}` }))),
        h('button', { class: 'primary k-home', id: 'start-plyo', onclick: () => { closeSheet(); startWorkout(ctx, 'Pliometría', plyo.items, plyo.basis); } }, 'Empezar')]
      : h('p', { id: 'plyo-why' }, plyo.why), why(plyo.basis.ids, plyo.basis.note, '¿En qué se basa?'));
  };
  const minutes = (c) => Math.round(circuitSteps(c).reduce((s, x) => s + x.seconds, 0) / 60);
  const open = (c) => sheet(c.name, h('p', { class: 'muted' }, `${c.rounds} vueltas, ${c.work} s de trabajo y ${c.rest} s de descanso.`),
    h('ul', { class: 'list' }, safe(c).moves.map((m) => howRow(ctx, { kind: 'k-home', title: m }))),
    h('button', { class: 'primary k-home', id: 'start-circuit', onclick: () => ctx.go('player', { title: c.name, kind: 'home', steps: circuitSteps(safe(c)) }) }, 'Empezar'));
  add(root, 
    heading('Cronos'),
    h('ul', { class: 'list', id: 'timers' }, TIMERS.map((t) => row({ kind: 'k-home', title: t[1], detail: t[2], onclick: () => timer(ctx, t) }))),
    heading('Pliometría'),
    h('ul', { class: 'list' }, row({ kind: 'k-home', title: 'Saltos con control', detail: 'Potencia y carrera, según tu test', onclick: jumps, attrs: { id: 'plyo' } })),
    heading('Circuitos'),
    h('p', { class: 'muted' }, 'Sin material. La voz te dice qué toca y cuándo descansar.'),
    h('ul', { class: 'list', id: 'circuits' }, CIRCUITS.map((c) => row({ kind: 'k-home', title: c.name, detail: `${minutes(c)} minutos, ${c.level.toLowerCase()}`, onclick: () => open(c) }))));
}

async function hyrox(root, ctx) {
  const p = ctx.user.profile ?? {};
  const now = localDate();
  add(root, h('button', { class: 'primary k-hyrox', id: 'open-sim', onclick: () => ctx.go('hyrox') }, 'Cronometrar un simulacro'));

  if (!(p.hyrox_date >= now && p.hyrox_goal_s)) {
    const date = h('input', { type: 'date', id: 'race-date', min: now });
    const goal = h('input', { id: 'race-goal', placeholder: '1:30:00', inputmode: 'numeric' });
    add(root, h('form', { class: 'block', onsubmit: async (e) => {
      e.preventDefault();
      const seconds = parseTime(goal.value);
      if (!date.value || date.value < now) return toast('Elige la fecha de tu carrera');
      if (!(seconds >= 3000 && seconds <= 20000) || !goal.value.includes(':')) return toast('Escribe el objetivo como h:mm:ss');
      try { await saveProfile(ctx, { hyrox_date: date.value, hyrox_goal_s: seconds }); ctx.render(); } catch (err) { toast(err.message); }
    } },
      h('h3', {}, 'Plan hasta tu carrera'),
      field('Fecha de la carrera', date), field('Tiempo que quieres hacer', goal),
      h('button', { class: 'primary', id: 'make-plan' }, 'Crear plan')));
    return;
  }

  const { weeks } = hyroxTraining({ date: p.hyrox_date, days: Number(p.days_week) || 3 });
  const targets = stationTargets(Number(p.hyrox_goal_s));
  const splits = await ctx.list('splits');
  const sims = (await ctx.list('sessions')).filter((s) => s.kind === 'hyrox').map((s) => splits.filter((x) => x.session_id === s.id));
  const best = bestStations(sims);
  const weakest = Object.keys(best).sort((a, b) => best[b] / targets.stations[b] - best[a] / targets.stations[a])[0];
  const describe = (s) => (s.type === 'fuerza' ? s.items.map((i) => i[0]).join(', ') : s.type === 'sim' ? `Estaciones ${s.from} a ${s.to}` : `${s.minutes} minutos`);
  const list = (week) => h('ul', { class: 'list' }, week.sessions.map((s) => row({ kind: 'k-hyrox', title: s.title, detail: describe(s), onclick: () => launch(ctx, s, 'hyrox') })));

  add(root, 
    h('section', { class: 'block' }, h('div', { class: 'stats' },
      stat(String(weeks.length), weeks.length === 1 ? 'semana' : 'semanas'),
      stat(fmtTime(p.hyrox_goal_s * 1000), 'objetivo'), stat(fmtTime(targets.runPace * 1000), 'ritmo /km'))),
    heading(`Esta semana: ${weeks[0].phase.toLowerCase()}`), list(weeks[0]),
    weeks.length > 1 && h('details', {}, h('summary', {}, 'Semanas siguientes'), weeks.slice(1).map((w) => h('details', {}, h('summary', {}, `Semana ${w.n}, ${w.phase.toLowerCase()}`), list(w)))),
    heading('Objetivo por estación'),
    weakest && best[weakest] > targets.stations[weakest] * 1000 && h('p', { class: 'hint' }, `Tu estación más floja es ${LABELS[weakest]}.`),
    h('section', { class: 'block' }, h('table', {},
      h('tr', {}, h('th', {}, 'Estación'), h('th', {}, 'Objetivo'), h('th', {}, 'Tu mejor')),
      Object.keys(STATIONS).map((k) => h('tr', {}, h('td', {}, STATIONS[k]), h('td', {}, fmtTime(targets.stations[k] * 1000)), h('td', {}, best[k] ? fmtTime(best[k]) : '–'))))),
    h('button', { class: 'wide', onclick: async () => { try { await saveProfile(ctx, { hyrox_date: '', hyrox_goal_s: '' }); ctx.render(); } catch (err) { toast(err.message); } } }, 'Cambiar de carrera'),
  );
}

const SECTIONS = { routines, generate, home, hyrox };

export async function render(root, ctx) {
  if (ctx.params.tab) { tab = ctx.params.tab; delete ctx.params.tab; }
  add(root, segmented([['routines', 'Rutinas'], ['generate', 'Generar'], ['home', 'En casa'], ['hyrox', 'HYROX']], tab, (t) => { tab = t; ctx.render(); }));
  await SECTIONS[tab](root, ctx);
}

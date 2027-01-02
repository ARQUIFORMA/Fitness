// Sesión por bloques (natación y tests): se marca cada bloque en directo y se guarda lo hecho.
import { add, h, field, toast, chips, empty } from '../ui.js';
import { parseNum, parseMark, localDate, REASONS } from '../logic.js';
import { plausibleTime } from '../marks.js';
import { warmup, warmCard } from './warm.js';
import { named } from './howto.js';

const STATES = [['done', 'Hecho'], ['partial', 'A medias'], ['skipped', 'No']];

export async function render(root, ctx) {
  const asked = ctx.params.blocks ? ctx.params : null;
  ctx.params = {};
  let state = ctx.load('checklist');
  if (asked && (!state || state.title === asked.title || confirm('Tienes otra sesión a medias. ¿Descartarla?'))) {
    state = state?.title === asked.title ? state : { ...asked, start: Date.now(), time: '', notes: '' };
    ctx.keep('checklist', state);
  }
  if (!state) {
    add(root, empty('No hay ninguna sesión en marcha.'), h('button', { class: 'primary', onclick: () => ctx.go('home') }, 'Volver'));
    return;
  }
  const persist = () => ctx.keep('checklist', state);
  const text = (obj, key, attrs) => {
    const input = h(key === 'notes' ? 'textarea' : 'input', { autocomplete: 'off', ...attrs, value: obj[key] ?? '', oninput: () => { obj[key] = input.value; persist(); } });
    return input;
  };

  function block(b, i) {
    const detail = h('div');
    const paint = () => {
      detail.replaceChildren();
      add(detail,
        b.status === 'partial' && b.meters && field('Metros que hiciste', text(b, 'made', { inputmode: 'numeric' })),
        (b.status === 'partial' || b.status === 'skipped') && chips(Object.entries(REASONS), b.reason, (r) => { b.reason = r; persist(); }, 'Motivo'));
    };
    paint();
    return h('section', { class: 'block', 'data-block': String(i) }, h('h3', {}, named(ctx, b.label)), b.detail && h('p', { class: 'muted' }, b.detail),
      b.meters && !/\d m\b/.test(b.label) && h('p', { class: 'muted' }, `${b.meters} m`),
      b.test && field(`Tiempo de los ${b.meters} m (mm:ss)`, text(b, 'seconds', { class: 'test', placeholder: '3:20' })),
      chips(STATES, b.status, (status) => { b.status = status; persist(); paint(); }, b.label), detail);
  }

  async function save() {
    const marked = state.blocks.filter((b) => b.status || b.seconds);
    if (!marked.length) return toast('Marca al menos un bloque');
    const tests = state.blocks.filter((b) => b.test && b.seconds);
    if (tests.some((b) => !plausibleTime(b.test, b.meters, parseMark(b.seconds)))) return toast('Revisa el tiempo del test: escríbelo como mm:ss');
    const total = state.time.trim() ? parseMark(state.time.includes(':') ? state.time : `${state.time}:00`) : 0;
    if (!(total >= 0 && total <= 172800)) return toast('Revisa el tiempo total');
    const meters = state.blocks.reduce((sum, b) => sum + (b.status === 'skipped' ? 0 : b.status === 'partial' ? Math.min(b.meters || 0, parseNum(b.made) || 0) : b.status === 'done' || b.seconds ? b.meters || 0 : 0), 0);
    const missed = state.blocks.filter((b) => b.status === 'partial' || b.status === 'skipped')
      .map((b) => `${b.status === 'skipped' ? 'Sin hacer' : 'A medias'}: ${b.label}${b.reason ? ` (${REASONS[b.reason].toLowerCase()})` : ''}`);
    for (const b of tests) {
      await ctx.save('marks', { exercise: b.test, metric: 'time', meters: b.meters, seconds: parseMark(b.seconds), date: localDate(), role: 'mark', note: 'Test' });
    }
    const notes = [state.notes.trim(), ...missed].filter(Boolean).join('. ').slice(0, 500);
    await ctx.save('runs', {
      type: state.sport === 'swim' ? 'swim' : 'run', title: state.title.slice(0, 80), started_at_utc: new Date(state.start).toISOString(),
      duration_s: Math.round(total), distance_m: Math.round(meters), via: 'guided', ...(notes && { notes }),
    });
    ctx.keep('checklist', null);
    toast(tests.length ? 'Sesión y marcas guardadas' : 'Sesión guardada');
    ctx.go('home');
  }

  const warmed = () => { state.warmed = true; persist(); };
  const warm = !state.warmed && !state.blocks.some((b) => b.status)
    && warmup(ctx, { title: state.title, blocks: state.blocks, sport: state.sport }, await ctx.list('checks'));

  add(root,
    h('h2', {}, state.title),
    warm && warmCard(ctx, warm, () => { warmed(); ctx.go('checklist'); }, warmed),
    ...state.blocks.map(block),
    field('Tiempo total (minutos, opcional)', text(state, 'time', { id: 'total-time', inputmode: 'numeric' })),
    field('Notas', text(state, 'notes', { maxlength: '300' })),
    h('button', { class: 'primary k-run', id: 'save-checklist', onclick: save }, 'Guardar sesión'),
    h('button', { class: 'wide danger', onclick: () => { if (confirm('¿Descartar esta sesión?')) { ctx.keep('checklist', null); ctx.go('home'); } } }, 'Descartar'));
}

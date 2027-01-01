// Sesión guiada por tiempo con voz: series de carrera, circuitos y estaciones.
import { add, h, field, options, toast, speak, beep, unlockAudio, stopRest, keepAwake, empty, meter } from '../ui.js';
import { fmtTime, parseNum, REASONS } from '../logic.js';

const isRest = (label) => /^(Descansa|Recupera|Prepárate)/.test(label);
const paceText = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} /km`;

export function render(root, ctx) {
  const { title, kind, steps } = ctx.params;
  if (!steps) {
    add(root, empty('Elige una sesión para empezar.'), h('button', { class: 'primary', onclick: () => ctx.go('train') }, 'Ver sesiones'));
    return;
  }
  const total = steps.reduce((s, x) => s + x.seconds, 0);
  let begun = 0, pausedAt = 0, offset = 0, current = -1, lastBeep = -1, tick = 0, skipped = 0, release = () => {};
  const elapsed = () => (begun ? ((pausedAt || Date.now()) - begun - offset) / 1000 : 0);

  const label = h('h2', { id: 'step' }, steps[0].label);
  const clock = h('p', { class: 'clock' }, fmtTime(steps[0].seconds * 1000));
  const pace = h('p', { class: 'hint' });
  const next = h('p', { class: 'muted' });
  const card = h('section', { class: `block center ${kind === 'run' ? 'k-run' : kind === 'hyrox' ? 'k-hyrox' : 'k-home'}` }, label, clock, pace, next);
  const progress = h('div');
  const controls = h('div', { class: 'buttons' });
  const main = h('button', { class: 'primary huge', id: 'play', onclick: () => (begun ? toggle() : start()) }, 'Empezar');

  function where() {
    let end = 0;
    for (let i = 0; i < steps.length; i++) {
      end += steps[i].seconds;
      if (elapsed() < end) return { i, left: end - elapsed() };
    }
    return { i: steps.length, left: 0 };
  }

  function paint() {
    const { i, left } = where();
    if (i === steps.length) return finish();
    if (i !== current) {
      current = i;
      const s = steps[i];
      label.textContent = s.label;
      pace.textContent = s.pace ? `Ritmo ${paceText(s.pace)}` : '';
      next.textContent = steps[i + 1] ? `Después: ${steps[i + 1].label}` : 'Último tramo';
      card.classList.toggle('work', !isRest(s.label));
      beep();
      speak(s.pace ? `${s.label}. Ritmo ${Math.floor(s.pace / 60)} ${Math.round(s.pace % 60)}` : s.label);
    }
    const second = Math.ceil(left);
    if (second <= 3 && second !== lastBeep && steps[i].seconds > 5) { lastBeep = second; beep(660, 0.15); }
    clock.textContent = fmtTime(second * 1000);
    progress.replaceChildren(meter(elapsed(), total, `Quedan ${fmtTime((total - elapsed()) * 1000)}`));
  }

  function start() {
    unlockAudio();
    stopRest();
    begun = Date.now();
    main.textContent = 'Pausar';
    controls.append(
      h('button', { id: 'skip', onclick: () => { if (!isRest(steps[where().i]?.label ?? '')) skipped++; offset -= where().left * 1000; paint(); } }, 'Saltar'),
      h('button', { id: 'stop', onclick: () => { if (confirm('¿Terminar la sesión ahora?')) finish(); } }, 'Terminar'));
    release = keepAwake();
    tick = setInterval(paint, 250);
    paint();
  }

  function toggle() {
    if (pausedAt) { offset += Date.now() - pausedAt; pausedAt = 0; main.textContent = 'Pausar'; } else { pausedAt = Date.now(); main.textContent = 'Seguir'; }
  }

  function finish() {
    clearInterval(tick);
    release();
    const duration = Math.min(86400, Math.round(Math.min(elapsed(), total)));
    const startedAt = new Date(begun).toISOString();
    speak('Sesión terminada');
    const km = h('input', { id: 'done-km', inputmode: 'decimal', autocomplete: 'off' });
    const all = !skipped && elapsed() >= total - 1;
    const why = h('select', { id: 'done-why', value: all ? '' : 'tiempo' }, options([['', 'Sí, entera'], ...Object.entries(REASONS).map(([k, v]) => [k, `No: ${v.toLowerCase()}`])]));
    const notes = () => {
      const text = [why.value && `No completada (${REASONS[why.value].toLowerCase()})`, skipped && `${skipped} tramos saltados`].filter(Boolean).join(', ');
      return text ? { notes: text } : {};
    };
    const save = async () => {
      const meters = km.value.trim() ? Math.round(parseNum(km.value) * 1000) : 0;
      if (!(meters >= 0 && meters <= 500000)) return toast('Revisa la distancia');
      if (kind === 'run') await ctx.save('runs', { type: 'run', title: title.slice(0, 80), started_at_utc: startedAt, duration_s: duration, distance_m: meters, via: 'guided', ...notes() });
      else await ctx.save('sessions', { kind, title: title.slice(0, 80), started_at_utc: startedAt, duration_s: duration, ...notes() });
      toast('Sesión guardada');
      ctx.go('home');
    };
    root.replaceChildren();
    add(root, h('section', { class: 'block center' }, h('h2', {}, 'Terminado'), h('p', { class: 'clock' }, fmtTime(duration * 1000))),
      kind === 'run' && field('Distancia en km (opcional)', km),
      field('¿La hiciste entera?', why),
      h('button', { class: 'primary', id: 'save-session', onclick: save }, 'Guardar sesión'),
      h('button', { class: 'wide', onclick: () => ctx.go('home') }, 'No guardar'));
  }

  add(root, h('h3', {}, title), card, progress, main, controls);
  return () => { clearInterval(tick); release(); window.speechSynthesis?.cancel(); };
}

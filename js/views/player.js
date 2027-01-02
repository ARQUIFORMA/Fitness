// Sesión guiada por tiempo con voz: series de carrera (con GPS), circuitos, estaciones y cronos.
import { add, h, field, options, toast, speak, beep, unlockAudio, stopRest, keepAwake, flash, empty, meter, num } from '../ui.js';
import { fmtTime, parseNum, REASONS, gpsAccept, pathMeters, recentPace, trackStats } from '../logic.js';
import { TIMED } from '../data.js';
import { why as studies } from '../science.js';
import { painAsk } from './pain.js';
import { pickExercise } from './workout.js';
import { stepper, editor, saveRecords, badRecord } from './reps.js';
import { warmup, warmCard, markWarm } from './warm.js';
import { saveDay } from './daily.js';
import { findExercise } from '../howto.js';
import { named, showHow } from './howto.js';

const isRest = (label) => /^(Descansa|Recupera|Prepárate)/.test(label);
const minSec = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const paceText = (s) => `${minSec(s)} /km`;
const DONE = { mobility: 'Movilidad hecha' };

export async function render(root, ctx) {
  const params = ctx.params;
  const { title, kind, steps, counter, sport, basis } = params;
  if (!steps) {
    add(root, empty('Elige una sesión para empezar.'), h('button', { class: 'primary', onclick: () => ctx.go('train') }, 'Ver sesiones'));
    return;
  }
  const total = steps.reduce((s, x) => s + x.seconds, 0);
  // Antes de cualquier sesión (menos el propio calentamiento) se ofrece calentar para lo que toca.
  let before = null;
  if (!params.warmup && !params.warmed) {
    const warm = warmup(ctx, { title, kind, sport, steps }, await ctx.list('checks'), { short: total <= 1200 });
    before = warmCard(ctx, warm, () => ctx.go('player', { ...params, warmed: true }), () => { params.warmed = true; });
  }
  let begun = 0, pausedAt = 0, offset = 0, jumped = 0, current = -1, lastBeep = -1, tick = 0, skipped = 0, release = () => {};
  const ran = () => (begun ? ((pausedAt || Date.now()) - begun - offset) / 1000 : 0); // tiempo real, sin pausas
  const elapsed = () => ran() + jumped / 1000; // posición en la sesión: incluye lo saltado

  const label = h('h2', { id: 'step' }, steps[0].label);
  const clock = h('p', { class: 'clock' }, fmtTime(steps[0].seconds * 1000));
  const pace = h('p', { class: 'hint' });
  const next = h('p', { class: 'muted' });
  const note = h('p', { class: 'hint', id: 'step-note' });
  const live = h('p', { class: 'hint', id: 'live-gps', hidden: true });
  // Lo hecho en cada tramo de ejercicio, y cambiar uno por otro parecido sobre la marcha.
  const records = [];
  const recBox = h('section', { class: 'block', id: 'rec', hidden: true });
  const change = h('button', { type: 'button', id: 'change-exercise', hidden: !steps.some((s) => s.exercise), onclick: () => {
    const from = Math.max(0, current);
    const old = steps.slice(from).find((s) => s.exercise)?.exercise;
    if (old) pickExercise(ctx, (name) => swap(from, old, name), { title: `Cambiar ${old}`, like: old });
  } }, 'Cambiar ejercicio');
  const how = h('button', { type: 'button', class: 'why', id: 'step-how', hidden: true, onclick: () => showHow(ctx, how.dataset.name) }, 'Cómo se hace');
  const pointHow = (s) => {
    const found = findExercise(s.exercise ?? s.label);
    how.hidden = !found;
    how.dataset.name = found?.name ?? '';
  };
  pointHow(steps[0]);
  const card = h('section', { class: `block center ${kind === 'run' ? 'k-run' : kind === 'hyrox' ? 'k-hyrox' : 'k-home'}` }, label, how, note, clock, pace, live, next, change);

  function show() {
    const s = steps[current];
    note.textContent = s.note ?? '';
    label.textContent = s.label;
    pace.textContent = s.pace ? `Ritmo ${paceText(s.pace)}` : '';
    next.textContent = steps[current + 1] ? `Después: ${steps[current + 1].label}` : 'Último tramo';
    change.hidden = !steps.slice(current).some((x) => x.exercise);
    change.textContent = isRest(s.label) ? 'Cambiar el siguiente' : 'Cambiar ejercicio';
    pointHow(s);
  }

  /** Cambia `old` por `name` desde el tramo `from` hasta el final. */
  function swap(from, old, name) {
    for (const s of steps.slice(from)) {
      if (s.label === `Descansa. Siguiente: ${old}`) s.label = `Descansa. Siguiente: ${name}`;
      if (s.exercise !== old) continue;
      s.exercise = name;
      if (s.label === old) s.label = name;
      if (s.note) s.note = s.count ? `${s.count} ${name}` : name;
    }
    for (const r of records) if (r.step >= from && r.exercise === old) r.exercise = name;
    if (current >= 0 && current < steps.length) show();
    toast(`Cambiado por ${name}`);
  }

  function askAmount(record) {
    const before = records.filter((r) => r !== record && r.exercise === record.exercise && r.value).at(-1)?.value ?? '';
    recBox.hidden = false;
    recBox.replaceChildren(
      h('div', { class: 'title-row' }, h('h3', {}, named(ctx, record.exercise)),
        h('button', { type: 'button', id: 'rec-change', onclick: () => pickExercise(ctx, (name) => { swap(record.step, record.exercise, name); askAmount(record); }, { title: `Cambiar ${record.exercise}`, like: record.exercise }) }, 'Cambiar')),
      h('p', { class: 'muted small' }, TIMED.has(record.exercise) ? '¿Cuántos segundos has aguantado?' : '¿Cuántas repeticiones has hecho?'),
      stepper(record, before));
  }

  /** Al salir de un tramo de ejercicio queda anotado, para poner cuánto has hecho. */
  function closeStep() {
    const s = steps[current];
    if (!s?.exercise || records.some((r) => r.step === current)) return;
    const spent = Math.min(s.seconds, Math.round(ran() - stepStart));
    if (spent < 3) return; // saltado sin hacerlo
    const record = { step: current, exercise: s.exercise, value: TIMED.has(s.exercise) ? String(spent) : String(s.count ?? ''), at: new Date().toISOString() };
    records.push(record);
    askAmount(record);
  }

  // Rondas de un AMRAP.
  let rounds = 0;
  const round = counter && h('button', { class: 'primary huge', id: 'round', hidden: true, onclick: () => { rounds++; round.textContent = `Ronda hecha (${rounds})`; beep(1200, 0.1); } }, 'Ronda hecha (0)');

  // GPS: recorrido, ritmo del momento frente al objetivo y ritmo de cada serie.
  const useGps = kind === 'run' && navigator.geolocation ? h('input', { type: 'checkbox', id: 'use-gps', checked: true }) : null;
  const points = [], splits = [];
  let watch = null, gap = false, mark = null, warned = 0, stepStart = 0;

  function record() {
    watch = navigator.geolocation.watchPosition((pos) => {
      if (pausedAt) return;
      const { latitude: lat, longitude: lon, altitude, accuracy } = pos.coords;
      if (accuracy > 35) return;
      const p = { t: pos.timestamp, lat, lon, ...(altitude !== null && { ele: altitude }), ...(gap && points.length && { gap: true }) };
      if (!gpsAccept(points.at(-1), p, 'run')) return;
      gap = false;
      points.push(p);
    }, (err) => { if (err.code === 1) { live.textContent = 'Sin permiso de ubicación: sigue sin GPS.'; stopGps(); } }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 });
    live.hidden = false;
    live.textContent = 'Buscando señal GPS…';
  }
  function stopGps() {
    if (watch !== null) navigator.geolocation.clearWatch(watch);
    watch = null;
  }

  /** Al cambiar de tramo se guarda el ritmo medio del que tenía objetivo. */
  function lap() {
    const s = steps[current];
    if (!s?.pace || !mark) return;
    const meters = pathMeters(points) - mark.meters, seconds = ran() - mark.at;
    if (meters >= 100 && seconds > 30) splits.push(`${s.label}: ${paceText((seconds / meters) * 1000)}`);
  }

  /** Si la app estuvo en segundo plano, los tramos que pasaron quedan en blanco para rellenarlos. */
  function missed(to) {
    for (let j = current + 1; current >= 0 && j < to; j++) {
      if (steps[j].exercise) records.push({ step: j, exercise: steps[j].exercise, value: '', at: new Date().toISOString() });
    }
  }

  function gpsLine() {
    if (watch === null || !points.length || pausedAt) return;
    const s = steps[current], now = recentPace(points, Date.now());
    const parts = [`${num(pathMeters(points) / 1000, 2)} km`, now && `ahora ${paceText(now)}`];
    // Solo se avisa en tramos con ritmo, pasados 30 s y como mucho cada 45 s.
    if (s.pace && now && ran() - stepStart > 30) {
      const off = now - s.pace;
      const word = off > s.pace * 0.06 ? 'lento' : off < -s.pace * 0.06 ? 'rápido' : '';
      parts.push(word ? `${Math.round(Math.abs(off))} s más ${word}` : 'a buen ritmo');
      if (word && ran() - warned > 45) {
        warned = ran();
        flash('warn', `Vas ${word}`, `Objetivo ${paceText(s.pace)}`);
        speak(`Vas ${word}. Objetivo ${Math.floor(s.pace / 60)} ${Math.round(s.pace % 60)}`);
      }
    }
    live.textContent = parts.filter(Boolean).join(', ');
  }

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
    if (i === steps.length) { closeStep(); missed(i); flash('go', DONE[params.warmup] ?? (params.warmup ? 'Calentamiento hecho' : 'Sesión terminada')); return finish(); }
    if (i !== current) {
      lap();
      closeStep();
      missed(i);
      current = i;
      stepStart = ran();
      mark = { meters: pathMeters(points), at: stepStart };
      const s = steps[i];
      if (round) round.hidden = isRest(s.label);
      show();
      card.classList.toggle('work', !isRest(s.label));
      beep();
      flash(isRest(s.label) ? 'rest' : 'go', s.label, s.pace ? `Ritmo ${paceText(s.pace)}` : s.note ?? '');
      speak(s.pace ? `${s.label}. Ritmo ${Math.floor(s.pace / 60)} ${Math.round(s.pace % 60)}` : [s.label, s.note].filter(Boolean).join('. '));
    }
    gpsLine();
    const second = Math.ceil(left);
    if (second <= 3 && second !== lastBeep && steps[i].seconds > 5) { lastBeep = second; beep(660, 0.15); flash('count', String(second)); }
    clock.textContent = fmtTime(second * 1000);
    progress.replaceChildren(meter(elapsed(), total, `Quedan ${fmtTime((total - elapsed()) * 1000)}`));
  }

  function start() {
    unlockAudio();
    stopRest();
    begun = Date.now();
    main.textContent = 'Pausar';
    before?.remove();
    gpsOption?.remove();
    if (useGps?.checked) record();
    controls.append(
      h('button', { id: 'skip', onclick: () => { if (!isRest(steps[where().i]?.label ?? '')) skipped++; jumped += where().left * 1000; paint(); } }, 'Saltar'),
      h('button', { id: 'stop', onclick: () => { if (params.warmup || confirm('¿Terminar la sesión ahora?')) finish(); } }, 'Terminar'));
    release = keepAwake();
    tick = setInterval(paint, 250);
    paint();
  }

  function toggle() {
    if (pausedAt) { offset += Date.now() - pausedAt; pausedAt = 0; gap = true; main.textContent = 'Pausar'; } else { pausedAt = Date.now(); main.textContent = 'Seguir'; }
  }

  function finish() {
    clearInterval(tick);
    release();
    if (current < steps.length) { lap(); closeStep(); }
    if (params.warmup === 'mobility') { // tampoco cuenta como entreno: queda apuntada en el día
      const full = elapsed() >= total / 2 && skipped <= steps.length / 2;
      if (full) saveDay(ctx, { mobility_min: Math.min(600, Math.round(ran() / 60)) || 1 });
      speak(full ? 'Movilidad hecha' : 'Terminado');
      root.replaceChildren();
      add(root, h('section', { class: 'block center' }, h('h2', {}, full ? 'Movilidad hecha' : 'Movilidad a medias'), h('p', { class: 'muted' }, full ? 'Apuntada en tu día.' : 'Con menos de la mitad no se apunta.')),
        h('button', { type: 'button', class: 'primary', id: 'mobility-back', onclick: () => ctx.go('home') }, 'Volver a Hoy'));
      return;
    }
    if (params.warmup) { // calentar no cuenta como entreno: se sigue con lo de hoy
      markWarm(ctx);
      speak('Calentamiento hecho');
      root.replaceChildren();
      add(root, h('section', { class: 'block center' }, h('h2', {}, 'Calentamiento hecho'), h('p', { class: 'muted' }, 'Ahora, a por lo de hoy.')),
        h('button', { type: 'button', class: 'primary', id: 'warmup-next', onclick: () => params.back() }, 'Seguir con el entreno'));
      return;
    }
    // En un AMRAP cada ronda es una serie de lo que ponía la lista.
    const amrap = steps.findIndex((s) => s.moves);
    if (amrap >= 0 && current >= amrap) {
      for (const m of steps[amrap].moves) {
        for (let r = 0; r < Math.min(100, Math.max(1, rounds)); r++) records.push({ step: amrap, exercise: m.exercise, value: m.count && rounds ? String(Math.min(500, m.count)) : '', at: new Date().toISOString() });
      }
    }
    stopGps();
    const stats = points.length > 1 ? trackStats(points) : null;
    const duration = Math.min(86400, Math.round(Math.min(ran(), total)));
    const startedAt = new Date(begun).toISOString();
    speak('Sesión terminada');
    const km = h('input', { id: 'done-km', inputmode: 'decimal', autocomplete: 'off', value: stats?.distance_m >= 10 ? num(stats.distance_m / 1000, 2) : '' });
    const all = !skipped && elapsed() >= total - 1;
    const why = h('select', { id: 'done-why', value: all ? '' : 'tiempo' }, options([['', 'Sí, entera'], ...Object.entries(REASONS).map(([k, v]) => [k, `No: ${v.toLowerCase()}`])]));
    const notes = () => {
      const text = [counter && `${rounds} rondas`, why.value && `No completada (${REASONS[why.value].toLowerCase()})`, skipped && `${skipped} tramos saltados`, ...splits]
        .filter(Boolean).join(', ').slice(0, 500);
      return text ? { notes: text } : {};
    };
    const save = async (e) => {
      if (badRecord(records)) return toast('Revisa las repeticiones: de 0 a 500');
      const meters = km.value.trim() ? Math.round(parseNum(km.value) * 1000) : 0;
      if (!(meters >= 0 && meters <= 500000)) return toast('Revisa la distancia');
      e.target.disabled = true;
      const route = stats && { splits: stats.splits.slice(0, 3000), track: stats.track.slice(0, 2500), elevation_m: stats.elevation_m };
      if (kind === 'run') await ctx.save('runs', { type: sport ?? 'run', title: title.slice(0, 80), started_at_utc: startedAt, duration_s: duration, distance_m: meters, via: 'guided', ...route, ...notes() });
      else {
        const session = await ctx.save('sessions', { kind, title: title.slice(0, 80), started_at_utc: startedAt, duration_s: duration, ...notes() });
        await saveRecords(ctx, session.id, records);
      }
      toast('Sesión guardada');
      ctx.go(ctx.load('assess') ? 'assess' : 'home');
    };
    root.replaceChildren();
    add(root, h('section', { class: 'block center' }, h('h2', {}, 'Terminado'), h('p', { class: 'clock' }, fmtTime(duration * 1000)),
      counter && h('p', { class: 'hint', id: 'done-rounds' }, `${rounds} rondas`),
      splits.length > 0 && h('ul', { class: 'bullets', id: 'done-splits' }, splits.map((t) => h('li', {}, t)))),
      kind === 'run' && field('Distancia en km (opcional)', km),
      kind !== 'run' && [h('h3', {}, 'Lo que has hecho'), h('p', { class: 'muted small' }, 'Cuenta para tu historial. Lo que dejes en blanco no se guarda.'), editor(ctx, records)],
      field('¿La hiciste entera?', why),
      painAsk(ctx),
      h('button', { class: 'primary', id: 'save-session', onclick: save }, 'Guardar sesión'),
      h('button', { class: 'wide', onclick: () => ctx.go('home') }, 'No guardar'));
  }

  const gpsOption = useGps && h('label', { class: 'check' }, useGps, h('span', {}, 'Grabar recorrido y ritmo con GPS'));
  add(root, h('h3', {}, title), basis && studies(basis.ids, basis.note, '¿En qué se basa?'), before, card, recBox, progress, gpsOption, round, main, controls);
  return () => { clearInterval(tick); release(); stopGps(); window.speechSynthesis?.cancel(); };
}

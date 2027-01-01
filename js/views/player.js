// Sesión guiada por tiempo con voz: series de carrera (con GPS), circuitos, estaciones y cronos.
import { add, h, field, options, toast, speak, beep, unlockAudio, stopRest, keepAwake, flash, empty, meter, num } from '../ui.js';
import { fmtTime, parseNum, REASONS, gpsAccept, pathMeters, recentPace, trackStats } from '../logic.js';
import { why as studies } from '../science.js';
import { painAsk } from './pain.js';

const isRest = (label) => /^(Descansa|Recupera|Prepárate)/.test(label);
const minSec = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const paceText = (s) => `${minSec(s)} /km`;

export function render(root, ctx) {
  const { title, kind, steps, counter, sport, basis } = ctx.params;
  if (!steps) {
    add(root, empty('Elige una sesión para empezar.'), h('button', { class: 'primary', onclick: () => ctx.go('train') }, 'Ver sesiones'));
    return;
  }
  const total = steps.reduce((s, x) => s + x.seconds, 0);
  let begun = 0, pausedAt = 0, offset = 0, jumped = 0, current = -1, lastBeep = -1, tick = 0, skipped = 0, release = () => {};
  const ran = () => (begun ? ((pausedAt || Date.now()) - begun - offset) / 1000 : 0); // tiempo real, sin pausas
  const elapsed = () => ran() + jumped / 1000; // posición en la sesión: incluye lo saltado

  const label = h('h2', { id: 'step' }, steps[0].label);
  const clock = h('p', { class: 'clock' }, fmtTime(steps[0].seconds * 1000));
  const pace = h('p', { class: 'hint' });
  const next = h('p', { class: 'muted' });
  const note = h('p', { class: 'hint', id: 'step-note' });
  const live = h('p', { class: 'hint', id: 'live-gps', hidden: true });
  const card = h('section', { class: `block center ${kind === 'run' ? 'k-run' : kind === 'hyrox' ? 'k-hyrox' : 'k-home'}` }, label, note, clock, pace, live, next);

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
    if (i === steps.length) { flash('go', 'Sesión terminada'); return finish(); }
    if (i !== current) {
      lap();
      current = i;
      stepStart = ran();
      mark = { meters: pathMeters(points), at: stepStart };
      const s = steps[i];
      note.textContent = s.note ?? '';
      if (round) round.hidden = isRest(s.label);
      label.textContent = s.label;
      pace.textContent = s.pace ? `Ritmo ${paceText(s.pace)}` : '';
      next.textContent = steps[i + 1] ? `Después: ${steps[i + 1].label}` : 'Último tramo';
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
    gpsOption?.remove();
    if (useGps?.checked) record();
    controls.append(
      h('button', { id: 'skip', onclick: () => { if (!isRest(steps[where().i]?.label ?? '')) skipped++; jumped += where().left * 1000; paint(); } }, 'Saltar'),
      h('button', { id: 'stop', onclick: () => { if (confirm('¿Terminar la sesión ahora?')) finish(); } }, 'Terminar'));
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
    if (current < steps.length) lap();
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
    const save = async () => {
      const meters = km.value.trim() ? Math.round(parseNum(km.value) * 1000) : 0;
      if (!(meters >= 0 && meters <= 500000)) return toast('Revisa la distancia');
      const route = stats && { splits: stats.splits.slice(0, 3000), track: stats.track.slice(0, 2500), elevation_m: stats.elevation_m };
      if (kind === 'run') await ctx.save('runs', { type: sport ?? 'run', title: title.slice(0, 80), started_at_utc: startedAt, duration_s: duration, distance_m: meters, via: 'guided', ...route, ...notes() });
      else await ctx.save('sessions', { kind, title: title.slice(0, 80), started_at_utc: startedAt, duration_s: duration, ...notes() });
      toast('Sesión guardada');
      ctx.go(ctx.load('assess') ? 'assess' : 'home');
    };
    root.replaceChildren();
    add(root, h('section', { class: 'block center' }, h('h2', {}, 'Terminado'), h('p', { class: 'clock' }, fmtTime(duration * 1000)),
      counter && h('p', { class: 'hint', id: 'done-rounds' }, `${rounds} rondas`),
      splits.length > 0 && h('ul', { class: 'bullets', id: 'done-splits' }, splits.map((t) => h('li', {}, t)))),
      kind === 'run' && field('Distancia en km (opcional)', km),
      field('¿La hiciste entera?', why),
      painAsk(ctx),
      h('button', { class: 'primary', id: 'save-session', onclick: save }, 'Guardar sesión'),
      h('button', { class: 'wide', onclick: () => ctx.go('home') }, 'No guardar'));
  }

  const gpsOption = useGps && h('label', { class: 'check' }, useGps, h('span', {}, 'Grabar recorrido y ritmo con GPS'));
  add(root, h('h3', {}, title), basis && studies(basis.ids, basis.note, '¿En qué se basa?'), card, progress, gpsOption, round, main, controls);
  return () => { clearInterval(tick); release(); stopGps(); window.speechSynthesis?.cancel(); };
}

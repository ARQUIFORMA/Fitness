// Correr: grabar con GPS, apuntar, importar GPX/TCX, plan con voz y actividades.
import { add, h, field, options, toast, sheet, closeSheet, segmented, heading, row, empty, stat, icon, speak, unlockAudio, keepAwake, flash, share, shortDate, num, svg } from '../ui.js';
import { trackStats, gpsAccept, parseNum, parseTime, fmtTime, localDate, weekDays } from '../logic.js';
import { runPlan, RUN_GOALS } from '../plans.js';
import { launch } from './workout.js';
import { saveProfile } from './profile.js';
import { markForm } from './mark.js';
import { warmup, warmCard } from './warm.js';
import { why } from '../science.js';
import { runCap, runImpact, coveredBy } from '../daily.js';
import { activePlan } from '../schedule.js';
import { parseLimits } from '../adapt.js';

const TYPES = { run: 'Carrera', treadmill: 'Cinta', walk: 'Caminata', bike: 'Bici', swim: 'Natación', other: 'Otro' };
const GOALS = { '5k': '5 km', '10k': '10 km', '21k': 'Media maratón', '42k': 'Maratón' };
let tab = 'go';
let live = null; // grabación en marcha: sigue aunque cambies de pantalla

const pace = (meters, seconds) => (meters > 100 ? `${fmtTime((seconds / meters) * 1e6)}` : '–');
const km = (meters) => num(meters / 1000, 2);

// ---------- Grabación GPS ----------
const activeSeconds = (r) => ((r.pausedAt || Date.now()) - r.start - r.idle) / 1000;

function watch(ctx) {
  live.watch = navigator.geolocation.watchPosition((pos) => {
    if (!live || live.pausedAt) return;
    const { latitude: lat, longitude: lon, altitude, accuracy } = pos.coords;
    if (accuracy > 35) return;
    live.fix = true;
    const p = { t: pos.timestamp, lat, lon, ...(altitude !== null && { ele: altitude }), ...(live.gap && live.points.length && { gap: true }) };
    if (!gpsAccept(live.points.at(-1), p, live.type)) return;
    live.gap = false;
    live.points.push(p);
    const stats = trackStats(live.points);
    const splits = stats.splits ? stats.splits.split(',') : [];
    if (splits.length > live.announced) {
      live.announced = splits.length;
      const s = Number(splits.at(-1));
      flash('info', `Km ${splits.length}`, `Último kilómetro en ${fmtTime(s * 1000)}`);
      speak(`Kilómetro ${splits.length}. ${Math.floor(s / 60)} minutos ${s % 60} segundos`);
    }
    if (live.points.length % 5 === 0) store(ctx);
  }, (err) => {
    if (err.code === 1) toast('Permite la ubicación para grabar');
    else if (live && !live.fix) toast('Sin señal GPS todavía'); // los cortes sueltos no avisan
  }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 });
}

const store = (ctx) => { const { watch: _w, release: _r, fix: _f, ...state } = live; ctx.keep('gps', state); };

function record(ctx, saved, type = 'run') {
  if (!navigator.geolocation) return toast('Este dispositivo no tiene GPS disponible');
  unlockAudio();
  live = saved ? { ...saved, pausedAt: saved.pausedAt || Date.now(), gap: true } : { type, start: Date.now(), idle: 0, pausedAt: 0, points: [], announced: 0, gap: false };
  live.release = keepAwake();
  watch(ctx);
  store(ctx);
  ctx.render();
}

function stop(ctx) {
  navigator.geolocation.clearWatch(live.watch);
  live.release?.();
  live = null;
  ctx.keep('gps', null);
}

async function finish(ctx) {
  const seconds = Math.min(172800, Math.round(activeSeconds(live)));
  const stats = live.points.length > 1 ? trackStats(live.points) : { distance_m: 0 };
  const saved = await ctx.save('runs', {
    type: live.type, title: TYPES[live.type], started_at_utc: new Date(live.start).toISOString(), ...stats, duration_s: seconds, via: 'gps',
  });
  stop(ctx);
  tab = 'log';
  ctx.render();
  detail(ctx, saved);
}

function recording(root, ctx) {
  const clock = h('p', { class: 'clock' });
  const dist = h('strong'), avg = h('strong'), last = h('strong');
  const signal = h('p', { class: 'muted center' });
  const paint = () => {
    if (!live) return;
    const stats = live.points.length > 1 ? trackStats(live.points) : { distance_m: 0, splits: '' };
    clock.textContent = fmtTime(activeSeconds(live) * 1000);
    dist.textContent = km(stats.distance_m);
    avg.textContent = pace(stats.distance_m, activeSeconds(live));
    const split = stats.splits.split(',').filter(Boolean).at(-1);
    last.textContent = split ? fmtTime(Number(split) * 1000) : '–';
    signal.textContent = live.pausedAt ? 'En pausa' : live.fix ? 'Deja la pantalla encendida' : 'Buscando señal GPS…';
  };
  const button = h('button', { class: 'primary huge', id: 'pause', onclick: () => {
    if (live.pausedAt) { live.idle += Date.now() - live.pausedAt; live.pausedAt = 0; live.gap = true; } else live.pausedAt = Date.now();
    button.textContent = live.pausedAt ? 'Seguir' : 'Pausar';
    store(ctx); paint();
  } }, live.pausedAt ? 'Seguir' : 'Pausar');
  add(root, 
    h('section', { class: 'block center tagged k-run' }, h('h3', {}, TYPES[live.type]), clock,
      h('div', { class: 'stats' }, stat(dist, 'km'), stat(avg, 'ritmo /km'), stat(last, 'último km'))),
    signal, button,
    h('button', { class: 'wide', id: 'finish-run', onclick: () => { if (confirm('¿Terminar y guardar la actividad?')) finish(ctx); } }, 'Terminar y guardar'),
    h('button', { class: 'wide danger', onclick: () => { if (confirm('¿Descartar la grabación?')) { stop(ctx); ctx.render(); } } }, 'Descartar'));
  paint();
  const tick = setInterval(paint, 1000);
  return () => clearInterval(tick);
}

// ---------- Importar ----------
/** Lee un GPX o TCX: puntos con tiempo y posición, o distancia si es de cinta. */
export function parseActivity(text) {
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  if (xml.getElementsByTagName('parsererror').length) throw new Error('El archivo no es un GPX o TCX válido');
  const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
  const value = (node, name) => all(node, name)[0]?.textContent.trim();
  const tcx = all(xml, 'Trackpoint');
  const nodes = tcx.length ? tcx : all(xml, 'trkpt');
  const raw = nodes.map((n) => ({
    t: Date.parse(value(n, tcx.length ? 'Time' : 'time') ?? ''),
    lat: Number(tcx.length ? value(n, 'LatitudeDegrees') ?? NaN : n.getAttribute('lat') ?? NaN),
    lon: Number(tcx.length ? value(n, 'LongitudeDegrees') ?? NaN : n.getAttribute('lon') ?? NaN),
    ele: Number(value(n, tcx.length ? 'AltitudeMeters' : 'ele') ?? NaN),
    hr: Number(tcx.length ? (all(n, 'HeartRateBpm')[0] ? value(all(n, 'HeartRateBpm')[0], 'Value') : NaN) : value(n, 'hr') ?? NaN),
    meters: Number(value(n, 'DistanceMeters') ?? NaN),
  })).filter((p) => Number.isFinite(p.t));
  const sport = (all(xml, 'Activity')[0]?.getAttribute('Sport') ?? value(xml, 'type') ?? '').toLowerCase();
  const type = /bik|cycl|ride/.test(sport) ? 'bike' : /walk|hik/.test(sport) ? 'walk' : /swim/.test(sport) ? 'swim' : 'run';
  const located = raw.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (located.length > 1) return { type, started: located[0].t, via: tcx.length ? 'tcx' : 'gpx', stats: trackStats(located) };
  const measured = raw.filter((p) => Number.isFinite(p.meters));
  if (measured.length > 1) {
    return { type: 'treadmill', started: measured[0].t, via: 'tcx', stats: { distance_m: Math.round(measured.at(-1).meters - measured[0].meters), duration_s: Math.round((measured.at(-1).t - measured[0].t) / 1000) } };
  }
  throw new Error('El archivo no tiene puntos con hora');
}

async function importFile(ctx, file) {
  if (!file) return;
  if (file.size > 10e6) return toast('El archivo es demasiado grande (máximo 10 MB)');
  try {
    const { type, started, via, stats } = parseActivity(await file.text());
    const startedAt = new Date(started).toISOString();
    const ref = `${startedAt}|${Math.round(stats.distance_m / 10)}`;
    if ((await ctx.list('runs')).some((r) => r.ref === ref)) return toast('Esa actividad ya está importada');
    const saved = await ctx.save('runs', { type, title: TYPES[type], started_at_utc: startedAt, ...stats, duration_s: Math.min(172800, stats.duration_s), via, ref });
    tab = 'log';
    await ctx.render();
    detail(ctx, saved);
  } catch (e) {
    toast(e.message);
  }
}

// ---------- Detalle ----------
function route(track) {
  const points = String(track ?? '').split(';').map((p) => p.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
  if (points.length < 2) return null;
  const scale = Math.cos((points[0][0] * Math.PI) / 180);
  const xs = points.map((p) => p[1] * scale), ys = points.map((p) => -p[0]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const size = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1;
  const w = ((Math.max(...xs) - x0) / size) * 100, h2 = ((Math.max(...ys) - y0) / size) * 100;
  return svg('svg', { class: 'route', viewBox: `-4 -4 ${w + 8} ${h2 + 8}`, role: 'img', 'aria-label': 'Recorrido' },
    svg('polyline', { points: xs.map((x, i) => `${((x - x0) / size) * 100},${((ys[i] - y0) / size) * 100}`).join(' ') }));
}

const LEG = /^(rodilla|cadera|tobillo)/;

/** Qué supone esta actividad para el plan y para la siguiente salida. */
async function fit(ctx, run) {
  const [sessions, runs, sets, marks, checks] = await Promise.all(['sessions', 'runs', 'sets', 'marks', 'checks'].map((t) => ctx.list(t)));
  const p = ctx.user.profile ?? {};
  const today = localDate();
  const plan = activePlan({ profile: p, marks, sets, checks, today });
  const thisWeek = weekDays(today).includes(localDate(run.started_at_utc));
  const covered = coveredBy(run, { plan, sessions, runs, sets, today });
  const impact = runImpact(run, runs);
  const lines = [];
  if (covered) lines.push(`Cuenta como «${covered.title}» de tu plan: esta semana no tienes que repetirlo.`);
  else if (plan && thisWeek) lines.push('Va como extra: tu plan no se mueve y la fuerza se hace igual.');
  if (impact) {
    const next = km(impact.next);
    lines.push(impact.first ? `Es tu primera carrera en 30 días. La próxima, hasta ${next} km.`
      : impact.spike ? `Ojo: un ${impact.over} % más larga que tu salida más larga del mes (${km(impact.longest)} km). La próxima, corta y suave: ${next} km como mucho.`
        : `Bien medida: tu salida más larga del mes era de ${km(impact.longest)} km. La próxima, hasta ${next} km.`);
    if (parseLimits(p.limits).some((l) => LEG.test(l.area))) lines.push('Por tu historial en la pierna: si mañana molesta más de lo normal, la próxima más corta.');
    const hasStrength = plan?.sessions.some((s) => s.type === 'fuerza' || s.type === 'circuito');
    if (!covered && hasStrength && ['hyrox', 'atleta'].includes(p.goal) && localDate(run.started_at_utc) === today) {
      lines.push('Si hoy también te toca fuerza de piernas, deja unas horas entre las dos.');
    }
  }
  if (!lines.length) return null;
  return h('div', { id: 'run-impact' }, h('h3', {}, 'Cómo encaja'), lines.map((t) => h('p', {}, t)), why(['pico', 'concurrente'], null));
}

export async function detail(ctx, run) {
  const impact = await fit(ctx, run);
  const splits = String(run.splits ?? '').split(',').filter(Boolean);
  const summary = `${TYPES[run.type]}: ${km(run.distance_m)} km en ${fmtTime(run.duration_s * 1000)}${run.distance_m > 100 ? ` (${pace(run.distance_m, run.duration_s)} /km)` : ''}.`;
  sheet(`${TYPES[run.type]}, ${shortDate(run.started_at_utc)}`,
    route(run.track),
    h('div', { class: 'stats' }, stat(km(run.distance_m), 'km'), stat(fmtTime(run.duration_s * 1000), 'tiempo'), stat(pace(run.distance_m, run.duration_s), 'ritmo /km'),
      run.elevation_m > 0 && stat(num(run.elevation_m), 'm de desnivel'), run.hr_avg && stat(String(run.hr_avg), `pulso medio (máx. ${run.hr_max})`)),
    splits.length > 0 && h('table', {}, h('tr', {}, h('th', {}, 'Km'), h('th', {}, 'Tiempo')), splits.map((s, i) => h('tr', {}, h('td', {}, String(i + 1)), h('td', {}, fmtTime(Number(s) * 1000))))),
    run.notes && h('p', { class: 'muted' }, run.notes),
    impact,
    h('div', { class: 'buttons' },
      h('button', { onclick: () => share(summary) }, 'Compartir'),
      h('button', { class: 'danger', onclick: async () => { if (confirm('¿Borrar esta actividad?')) { await ctx.remove(run.id); closeSheet(); ctx.render(); } } }, 'Borrar')));
}

// ---------- Secciones ----------
function manual(ctx) {
  const type = h('select', { id: 'run-type' }, options(Object.entries(TYPES)));
  const date = h('input', { type: 'date', id: 'run-date', value: localDate(), max: localDate() });
  const dist = h('input', { id: 'run-km', inputmode: 'decimal', placeholder: '5,0' });
  const time = h('input', { id: 'run-time', placeholder: '27:30' });
  const hr = h('input', { id: 'run-hr', inputmode: 'numeric' });
  sheet('Apuntar actividad', field('Tipo', type), field('Fecha', date),
    h('div', { class: 'grid' }, field('Distancia (km)', dist), field('Tiempo (mm:ss)', time)), field('Pulso medio (opcional)', hr),
    h('button', { class: 'primary k-run', id: 'save-run', onclick: async () => {
      const meters = Math.round(parseNum(dist.value || '0') * 1000), seconds = parseTime(time.value), pulse = hr.value ? parseNum(hr.value) : null;
      if (!(meters >= 0 && meters <= 500000)) return toast('Revisa la distancia');
      if (!(seconds > 0 && seconds <= 172800)) return toast('Escribe el tiempo como mm:ss o h:mm:ss');
      if (pulse !== null && !(pulse >= 30 && pulse <= 250)) return toast('Revisa el pulso');
      const at = date.value === localDate() ? new Date() : new Date(`${date.value}T12:00`);
      const saved = await ctx.save('runs', { type: type.value, title: TYPES[type.value], started_at_utc: at.toISOString(), duration_s: seconds, distance_m: meters, via: 'manual', ...(pulse && { hr_avg: Math.round(pulse), hr_max: Math.round(pulse) }) });
      closeSheet(); tab = 'log'; await ctx.render(); detail(ctx, saved);
    } }, 'Guardar'));
}

async function go(root, ctx) {
  const saved = ctx.load('gps');
  const warm = !saved && warmup(ctx, { type: 'suave', title: 'Correr' }, await ctx.list('checks'));
  const type = h('select', { id: 'gps-type', 'aria-label': 'Tipo de actividad' }, options([['run', 'Carrera'], ['walk', 'Caminata'], ['bike', 'Bici']]));
  const cap = runCap(await ctx.list('runs'));
  const file = h('input', { type: 'file', id: 'import-file', accept: '.gpx,.tcx,application/gpx+xml', hidden: true, onchange: () => importFile(ctx, file.files[0]) });
  add(root, 
    saved && h('section', { class: 'block tagged k-run' }, h('h3', {}, 'Tienes una grabación sin terminar'),
      h('div', { class: 'buttons' }, h('button', { class: 'solid k-run', onclick: () => record(ctx, saved) }, 'Recuperar'), h('button', { onclick: () => { ctx.keep('gps', null); ctx.render(); } }, 'Descartar'))),
    warm && warmCard(ctx, warm, () => ctx.go('run'), () => {}),
    h('section', { class: 'block' }, field('Actividad', type),
      h('button', { class: 'primary huge k-run', id: 'record', onclick: () => record(ctx, null, type.value) }, 'Grabar'),
      h('p', { class: 'muted small' }, 'Usa el GPS del móvil y te canta cada kilómetro. Deja la pantalla encendida: al bloquear el iPhone, la web deja de recibir la posición.')),
    h('section', { class: 'block', id: 'free-run' }, h('h3', {}, 'Si hoy corres por libre'),
      h('p', {}, cap ? [h('strong', {}, `Hasta ${km(cap.cap)} km. `), `Tu salida más larga de los últimos 30 días fue de ${km(cap.longest)} km: pasar de un 10 % más de golpe sube el riesgo de lesión.`]
        : 'Sin carreras en los últimos 30 días: empieza corto y suave, pudiendo hablar.'),
      why(['pico', 'concurrente'], 'Si te queda un rodaje o series esta semana, tu salida los da por hechos. Si no, va como extra: no se mueve nada y la fuerza se hace igual.', '¿Cómo afecta a mi plan?')),
    h('ul', { class: 'list' },
      row({ kind: 'k-run', title: 'Apuntar a mano', detail: 'Cinta, natación o lo que ya hiciste', onclick: () => manual(ctx), attrs: { id: 'manual-run' } }),
      row({ kind: 'k-run', title: 'Importar GPX o TCX', detail: 'De Strava, Garmin u otro reloj', onclick: () => file.click() })),
    file);
}

function planForm(root, ctx) {
  const goal = h('select', { id: 'run-goal' }, options(Object.entries(GOALS)));
  const date = h('input', { type: 'date', id: 'goal-date', min: localDate() });
  const refM = h('select', { id: 'ref-m', value: '5000' }, options([[1000, '1 km'], [3000, '3 km'], [5000, '5 km'], [10000, '10 km'], [21097, 'Media maratón']]));
  const refS = h('input', { id: 'ref-time', placeholder: '27:30' });
  add(root, h('form', { class: 'block', onsubmit: async (e) => {
    e.preventDefault();
    const seconds = parseTime(refS.value);
    if (!date.value || date.value < localDate()) return toast('Elige la fecha de tu carrera');
    if (!refS.value.includes(':') || !(seconds >= 150 && seconds <= 30000)) return toast('Escribe tu marca como mm:ss');
    try { await saveProfile(ctx, { run_distance: goal.value, run_date: date.value, run_ref_m: Number(refM.value), run_ref_s: seconds }); ctx.render(); } catch (err) { toast(err.message); }
  } },
    h('h3', {}, 'Plan para tu próxima carrera'),
    field('Distancia objetivo', goal), field('Fecha', date),
    h('div', { class: 'grid' }, field('Una marca reciente', refM), field('En cuánto (mm:ss)', refS)),
    h('button', { class: 'primary k-run', id: 'make-run-plan' }, 'Crear plan')),
    goalLink(ctx));
}
const goalLink = (ctx) => h('button', { type: 'button', class: 'wide', id: 'speed-goal', onclick: () => markForm(ctx, { exercise: 'Correr', metric: 'time', meters: 5000 }, true) }, 'Objetivo de velocidad o resistencia');

function plan(root, ctx) {
  const p = ctx.user.profile ?? {};
  if (!(p.run_date >= localDate() && p.run_ref_s && RUN_GOALS[p.run_distance])) return planForm(root, ctx);
  const { weeks, paces, prediction } = runPlan({ distance: p.run_distance, date: p.run_date, days: Number(p.days_week) || 3, refM: Number(p.run_ref_m), refS: Number(p.run_ref_s) });
  const list = (week) => h('ul', { class: 'list' }, week.sessions.map((s) => row({ kind: 'k-run', title: s.title, detail: `${s.minutes} minutos, con voz`, onclick: () => launch(ctx, s, 'run') })));
  const min = (s) => fmtTime(s * 1000);
  add(root, 
    h('section', { class: 'block' }, h('div', { class: 'stats' },
      stat(String(weeks.length), weeks.length === 1 ? 'semana' : 'semanas'), stat(min(prediction), `hoy harías en ${GOALS[p.run_distance]}`)),
      h('table', {}, [['Rodaje suave', paces.suave], ['Tirada larga', paces.larga], ['Umbral', paces.umbral], ['Series', paces.series]].map(([label, s]) => h('tr', {}, h('td', {}, label), h('td', {}, `${min(s)} /km`))))),
    heading(`Esta semana: ${weeks[0].phase.toLowerCase()}`), list(weeks[0]),
    weeks.length > 1 && h('details', {}, h('summary', {}, 'Semanas siguientes'), weeks.slice(1).map((w) => h('details', {}, h('summary', {}, `Semana ${w.n}, ${w.phase.toLowerCase()}`), list(w)))),
    h('button', { class: 'wide', onclick: async () => { try { await saveProfile(ctx, { run_date: '' }); ctx.render(); } catch (err) { toast(err.message); } } }, 'Cambiar de carrera'),
    goalLink(ctx));
}

async function log(root, ctx) {
  const runs = (await ctx.list('runs')).sort((a, b) => b.started_at_utc.localeCompare(a.started_at_utc));
  const week = runs.filter((r) => Date.now() - Date.parse(r.started_at_utc) < 7 * 864e5).reduce((s, r) => s + r.distance_m, 0);
  const best = runs.filter((r) => r.type === 'run' && r.distance_m >= 1000).sort((a, b) => a.duration_s / a.distance_m - b.duration_s / b.distance_m)[0];
  add(root, 
    h('div', { class: 'stats' }, stat(km(week), 'km en 7 días'), stat(best ? pace(best.distance_m, best.duration_s) : '–', 'mejor ritmo /km')),
    heading('Actividades'),
    runs.length ? h('ul', { class: 'list', id: 'runs' }, runs.slice(0, 60).map((r) => row({
      kind: 'k-run', title: `${km(r.distance_m)} km en ${fmtTime(r.duration_s * 1000)}`, detail: `${TYPES[r.type]}, ${shortDate(r.started_at_utc)}`,
      onclick: () => detail(ctx, r), attrs: { 'data-id': r.id, 'data-status': r._status },
    }))) : empty('Graba, apunta o importa tu primera actividad.'));
}

export async function render(root, ctx) {
  if (live) return recording(root, ctx);
  add(root, segmented([['go', 'Salir'], ['plan', 'Plan'], ['log', 'Actividades']], tab, (t) => { tab = t; ctx.render(); }));
  await { go, plan, log }[tab](root, ctx);
}

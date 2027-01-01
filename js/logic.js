// Lógica pura (sin DOM): se prueba con `node --test`.

export const STATIONS = {
  ski: 'SkiErg 1000 m', sled_push: 'Sled Push 50 m', sled_pull: 'Sled Pull 50 m', bbj: 'Burpee Broad Jumps 80 m',
  row: 'Remo 1000 m', farmers: 'Farmers Carry 200 m', lunges: 'Sandbag Lunges 100 m', wallballs: 'Wall Balls',
};
export const LABELS = { ...STATIONS, run: 'Carrera 1 km', transition: 'Transición' };

const LB = 0.45359237;
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export const toKg = (v, unit) => round(unit === 'lb' ? v * LB : v);
export const fromKg = (kg, unit) => round(unit === 'lb' ? kg / LB : kg, 1);

/** Acepta coma decimal ("82,5"). */
export function parseNum(text) {
  const t = String(text ?? '').trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

export function localDate(d = new Date()) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

export function fmtTime(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** "1:15:00", "75:00" o "75" (minutos) -> segundos. */
export function parseTime(text) {
  const parts = String(text ?? '').trim().split(':').map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
  if (parts.length > 3 || parts.some(Number.isNaN)) return NaN;
  if (parts.length === 1) return parts[0] * 60;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

/** Tiempo de una marca: "1:20,5" o "45,3" (sin dos puntos son segundos). */
export function parseMark(text) {
  const parts = String(text ?? '').trim().split(':').map(parseNum);
  if (parts.length > 3 || parts.some((p) => !(p >= 0))) return NaN;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}
export function fmtMark(s) {
  const total = Math.round(s * 100) / 100;
  if (total < 60) return `${String(total).replace('.', ',')} s`;
  if (total >= 3600) return fmtTime(total * 1000);
  const m = Math.floor(total / 60), rest = Math.round((total - m * 60) * 100) / 100;
  return `${m}:${rest < 10 ? '0' : ''}${String(rest).replace('.', ',')}`;
}

/** Por qué no se puede calcular la grasa con esas medidas, o null si se puede. */
export function fatProblem(sex, height, neck, waist, hip) {
  if (!(sex === 'm' ? [height, neck, waist, hip] : [height, neck, waist]).every((v) => v > 0)) return 'Rellena las medidas para ver el resultado.';
  if (height < 100 || height > 250) return 'La altura va en centímetros, por ejemplo 170.';
  if (neck < 20 || neck > 70) return 'Revisa el cuello: es el contorno entero, en centímetros.';
  if (waist < height * 0.33 || waist > 200) return `Una cintura de ${waist} cm no cuadra con ${height} cm de altura. Rodea todo el cuerpo con la cinta ${sex === 'm' ? 'por la parte más estrecha' : 'a la altura del ombligo'}.`;
  const pct = navyFat(sex, height, neck, waist, hip);
  return pct >= 3 && pct <= 60 ? null : 'Con estas medidas sale una cifra imposible. Vuelve a medir el cuello y la cintura.';
}

/** Estimación sin cinta a partir del índice de masa corporal, la edad y el sexo (Deurenberg y col., 1991). */
export function bmiFat(sex, age, height, kg) {
  if (!(kg > 0 && height > 0 && age >= 16) || (sex !== 'h' && sex !== 'm')) return NaN;
  const pct = 1.2 * (kg / (height / 100) ** 2) + 0.23 * age - (sex === 'h' ? 10.8 : 0) - 5.4;
  return pct >= 3 && pct <= 60 ? round(pct, 1) : NaN;
}

/** Grasa de un registro sin pedir nada más: con cinta si las medidas cuadran; si no, por peso y altura. */
export function autoFat(profile, m, year = new Date().getFullYear()) {
  const { sex, height_cm: cm, birth_year: born } = profile;
  if (sex && cm && !fatProblem(sex, cm, m.neck_cm, m.waist_cm, m.hip_cm)) return { pct: navyFat(sex, cm, m.neck_cm, m.waist_cm, m.hip_cm), how: 'cinta' };
  const pct = bmiFat(sex, born ? year - born : NaN, cm, m.weight_kg);
  return Number.isNaN(pct) ? null : { pct, how: 'peso' };
}

/** % de grasa por perímetros (método de la Marina de EE. UU., Hodgdon y Beckett), medidas en cm. */
export function navyFat(sex, height, neck, waist, hip) {
  const girth = sex === 'm' ? waist + hip - neck : waist - neck;
  if (!(girth > 0 && height > 0)) return NaN;
  const inches = (cm) => Math.log10(cm / 2.54);
  const pct = sex === 'm' ? 163.205 * inches(girth) - 97.684 * inches(height) - 78.387 : 86.01 * inches(girth) - 70.041 * inches(height) + 36.76;
  return Math.round(pct * 10) / 10;
}

/** 1RM estimado (Epley). Por encima de 12 reps efectivas no es fiable. */
export function e1rm(weight, reps, rir = 0) {
  const r = reps + (Number.isFinite(rir) ? rir : 0);
  if (!(weight > 0) || reps < 1 || r > 12) return null;
  return r === 1 ? weight : round(weight * (1 + r / 30), 1);
}

export function platesPerSide(total, bar, plates) {
  if (!(total >= bar)) return null;
  let side = round((total - bar) / 2);
  const out = [];
  for (const p of plates) {
    while (side >= p - 1e-9) {
      out.push(p);
      side = round(side - p);
    }
  }
  return { plates: out, missing: round(side * 2) };
}

/** Motivos para no hacer algo (o hacer menos de lo previsto). */
export const REASONS = { molestia: 'Molestia', tiempo: 'Sin tiempo', peso: 'No llego', cansancio: 'Cansancio', material: 'Material ocupado', otro: 'Otro' };

/** Series que cuentan: ni calentamientos ni saltadas. */
export const working = (sets) => sets.filter((s) => !s.warmup && s.status !== 'skipped');

/** Doble progresión sobre la última sesión del ejercicio (en la unidad que se pase). */
export function suggestNext(last, step) {
  if (!last.length) return null;
  const weight = Math.max(...last.map((s) => s.weight));
  const top = last.filter((s) => s.weight === weight);
  const best = Math.max(...top.map((s) => s.reps));
  const worst = Math.min(...top.map((s) => s.reps));
  const [min, max] = best <= 5 ? [3, 5] : best <= 10 ? [6, 10] : [10, 15];
  const hard = top.some((s) => s.rpe >= 9.5) || (worst < max && top.some((s) => s.rir === 0));
  if (hard) return { weight, reps: Math.max(1, worst), why: 'RPE muy alto: repite antes de subir' };
  if (worst >= max) return { weight: round(weight + step), reps: min, why: `Llegaste a ${max} reps: sube peso` };
  if (worst < min) return { weight: Math.max(0, round(weight - step)), reps: min, why: `Caída por debajo de ${min} reps: baja un poco` };
  return { weight, reps: Math.min(max, worst + 1), why: 'Mismo peso, una rep más' };
}

/** Media de los registros de los últimos `days` días naturales (no de las últimas N entradas). */
export function movingAverage(points, days) {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((p) => {
    const end = Date.parse(p.date);
    const win = sorted.filter((q) => {
      const t = Date.parse(q.date);
      return t <= end && t > end - days * 864e5;
    });
    return { date: p.date, value: round(win.reduce((s, q) => s + q.value, 0) / win.length) };
  });
}

/** Erratas de tecleo: {block} impide guardar; si no, pide confirmación. */
export function weightCheck(kg, previous) {
  if (!(kg >= 30 && kg <= 300)) return { block: true, msg: 'Peso fuera de rango (30–300 kg). ¿Falta la coma?' };
  if (previous && Math.abs(kg - previous) / previous > 0.04) {
    return { block: false, msg: `Cambia ${round(Math.abs(kg - previous), 1)} kg respecto al último registro. ¿Es correcto?` };
  }
  return null;
}

export function loadCheck(kg, reps, bestKg) {
  if (!(kg >= 0 && kg <= 500)) return { block: true, msg: 'Carga fuera de rango (0–500 kg)' };
  if (!(Number.isInteger(reps) && reps >= 0 && reps <= 500)) return { block: true, msg: 'Repeticiones no válidas' };
  if (bestKg > 0 && kg > bestKg * 1.3 + 5) return { block: false, msg: 'Mucho más que tu récord en este ejercicio. ¿Es correcto?' };
  return null;
}

/** Orden oficial: 8 x (1 km + estación), de la pareja `from` a la `to`. */
export function hyroxPlan(from, to, transitions) {
  const keys = Object.keys(STATIONS);
  const out = [];
  for (let i = from; i <= to; i++) {
    out.push({ segment: 'run', pair: i });
    if (transitions) out.push({ segment: 'transition', pair: i });
    out.push({ segment: keys[i - 1], pair: i });
    if (transitions && i < to) out.push({ segment: 'transition', pair: i });
  }
  return out;
}

/** Ritmo necesario por km (s) para un tiempo objetivo completo. */
export function targetRunPace(totalS, stationsS, transitionsS) {
  const run = totalS - stationsS - transitionsS;
  return run > 0 ? run / 8 : null;
}

export function bestStations(simulations) {
  const best = {};
  for (const splits of simulations) {
    for (const s of splits) {
      if (s.segment in STATIONS && s.duration_ms > 0) best[s.segment] = Math.min(best[s.segment] ?? Infinity, s.duration_ms);
    }
  }
  return best;
}

/** Cuellos de botella: caída del ritmo de carrera y estaciones lejos de tu mejor marca. */
export function bottlenecks(splits, best) {
  const ordered = [...splits].sort((a, b) => a.seq - b.seq);
  const alerts = [];
  const runs = ordered.filter((s) => s.segment === 'run');
  if (runs.length >= 3) {
    const n = Math.max(2, Math.floor(runs.length / 2));
    const base = runs.slice(0, n).reduce((s, r) => s + r.duration_ms, 0) / n;
    runs.forEach((r, i) => {
      if (i < n || r.duration_ms <= base * 1.1) return;
      const before = ordered.filter((s) => s.seq < r.seq && s.segment in STATIONS).at(-1);
      alerts.push(`Carrera ${i + 1}: +${Math.round((r.duration_ms / base - 1) * 100)} % sobre tu ritmo inicial${before ? ` (tras ${LABELS[before.segment]})` : ''}`);
    });
  }
  for (const s of ordered) {
    const ref = best[s.segment];
    if (ref && s.duration_ms > ref * 1.1) alerts.push(`${LABELS[s.segment]}: +${fmtTime(s.duration_ms - ref)} sobre tu mejor marca`);
  }
  return alerts;
}

export function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r\n]/.test(s)) s = `'${s}`;
  return /[",\r\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(rows) {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n');
}

// ---------- Semana, volumen y récords ----------
/** Los 7 días (lunes a domingo) de la semana de `today` (YYYY-MM-DD). */
export function weekDays(today = localDate()) {
  const [y, m, d] = today.split('-').map(Number);
  const monday = d - ((new Date(y, m - 1, d).getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => localDate(new Date(y, m - 1, monday + i, 12)));
}
export const volume = (sets) => working(sets).reduce((s, x) => s + x.weight_kg * x.reps, 0);

/** Mejores marcas por ejercicio. */
export function records(sets) {
  const out = {};
  for (const s of working(sets)) {
    const r = (out[s.exercise] ??= { e1rm: 0, weight: 0, reps: 0 });
    r.e1rm = Math.max(r.e1rm, e1rm(s.weight_kg, s.reps, s.rir) ?? 0);
    r.weight = Math.max(r.weight, s.weight_kg);
    r.reps = Math.max(r.reps, s.reps);
  }
  return out;
}

/** Récords batidos en `session` respecto a `before`. El primer día de un ejercicio no cuenta. */
export function newRecords(session, before) {
  const old = records(before), now = records(session);
  return Object.entries(now).flatMap(([exercise, r]) => {
    const o = old[exercise];
    if (!o) return [];
    if (r.weight > o.weight) return [{ exercise, kind: 'peso', value: r.weight }];
    if (r.e1rm > o.e1rm) return [{ exercise, kind: '1rm', value: r.e1rm }];
    if (!r.weight && r.reps > o.reps) return [{ exercise, kind: 'reps', value: r.reps }];
    return [];
  });
}

// ---------- Recorridos GPS ----------
export function haversine(a, b) {
  const rad = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(x));
}

/** Resume puntos {t(ms), lat, lon, ele?, hr?}: distancia, tiempo, desnivel, pulso, parciales por km y trazado reducido. */
export function trackStats(points) {
  let distance = 0, gain = 0, ref = null, nextKm = 1000, mark = points[0].t, idle = 0, hrSum = 0, hrN = 0, hrMax = 0;
  const splits = [];
  points.forEach((p, i) => {
    if (i && p.gap) { // vuelta de una pausa: ni distancia ni tiempo
      idle += p.t - points[i - 1].t;
      mark += p.t - points[i - 1].t;
    } else if (i) {
      const a = points[i - 1], d = haversine(a, p);
      while (d > 0 && distance + d >= nextKm) {
        const at = a.t + (p.t - a.t) * ((nextKm - distance) / d);
        splits.push(Math.round((at - mark) / 1000));
        mark = at;
        nextKm += 1000;
      }
      distance += d;
    }
    if (Number.isFinite(p.ele)) {
      if (ref === null || ref - p.ele > 2) ref = p.ele;
      else if (p.ele - ref > 2) { gain += p.ele - ref; ref = p.ele; }
    }
    if (p.hr >= 30 && p.hr <= 250) { hrSum += p.hr; hrN++; hrMax = Math.max(hrMax, p.hr); }
  });
  const every = Math.max(1, Math.ceil(points.length / 99));
  const shape = points.filter((_, i) => i % every === 0 || i === points.length - 1);
  return {
    distance_m: Math.round(distance),
    duration_s: Math.round((points.at(-1).t - points[0].t - idle) / 1000),
    elevation_m: Math.round(gain),
    ...(hrN && { hr_avg: Math.round(hrSum / hrN), hr_max: Math.round(hrMax) }),
    splits: splits.slice(0, 500).join(','),
    track: shape.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(';'),
  };
}

/** ¿Se añade este punto a la grabación? Descarta el temblor del GPS y los saltos imposibles. */
export function gpsAccept(last, p, type) {
  if (!last || p.gap) return true;
  const d = haversine(last, p), dt = (p.t - last.t) / 1000;
  return d >= 4 && d / dt <= (type === 'bike' ? 25 : 10);
}

/** Metros recorridos, sin contar el salto de las pausas. */
export const pathMeters = (points) => points.reduce((s, p, i) => (i && !p.gap ? s + haversine(points[i - 1], p) : s), 0);

/** Ritmo (segundos por km) de los últimos `seconds` segundos; null si aún no hay datos suficientes. */
export function recentPace(points, now, seconds = 30) {
  const from = points.findIndex((p) => p.t >= now - seconds * 1000);
  if (from < 0) return null;
  const part = points.slice(from);
  const meters = pathMeters(part), time = (now - part[0].t) / 1000;
  return meters >= 20 && time >= 10 ? (time / meters) * 1000 : null;
}

// ---------- Cronos ----------
/** Tramos de un EMOM, un AMRAP o unos intervalos (Tabata) para la sesión guiada. */
export function timerSteps(mode, { minutes = 10, work = 20, rest = 10, rounds = 8, moves = [] } = {}) {
  const ready = { label: 'Prepárate', seconds: 10 };
  const move = (i) => (moves.length ? moves[i % moves.length] : '');
  if (mode === 'amrap') return [ready, { label: `AMRAP ${minutes} minutos`, seconds: minutes * 60, ...(moves.length && { note: moves.join(', ') }) }];
  if (mode === 'emom') return [ready, ...Array.from({ length: minutes }, (_, i) => ({ label: `Minuto ${i + 1} de ${minutes}`, seconds: 60, ...(moves.length && { note: move(i) }) }))];
  const steps = [ready];
  for (let i = 0; i < rounds; i++) {
    steps.push({ label: `Trabaja, ${i + 1} de ${rounds}`, seconds: work, ...(moves.length && { note: move(i) }) });
    if (rest && i < rounds - 1) steps.push({ label: 'Descansa', seconds: rest });
  }
  return steps;
}

// ---------- Nutrición ----------
const ACTIVITY = { sedentario: 1.2, ligero: 1.375, moderado: 1.55, alto: 1.725 };
const GOAL_KCAL = { recomposicion: -300, fuerza: 200 };

/** Gasto real a partir de lo que comes y cómo cambia tu peso (7700 kcal ≈ 1 kg). */
export function adaptiveTdee(foods, weights, today = localDate()) {
  const end = Date.parse(today), from = end - 21 * 864e5;
  const inWindow = (d) => Date.parse(d) >= from && Date.parse(d) < end;
  const days = {};
  for (const f of foods) if (inWindow(f.date)) days[f.date] = (days[f.date] ?? 0) + f.kcal;
  const full = Object.values(days).filter((k) => k >= 1000);
  const w = weights.filter((x) => inWindow(x.date) || x.date === today).sort((a, b) => a.date.localeCompare(b.date));
  if (full.length < 10 || w.length < 4 || Date.parse(w.at(-1).date) - Date.parse(w[0].date) < 13 * 864e5) return null;
  const xs = w.map((x) => Date.parse(x.date) / 864e5), ys = w.map((x) => x.weight_kg);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const tdee = full.reduce((a, b) => a + b) / full.length - slope * 7700;
  return tdee >= 1200 && tdee <= 6000 ? Math.round(tdee) : null;
}

/** Objetivos diarios (Mifflin-St Jeor, o gasto adaptativo si ya hay datos). */
export function nutritionTargets(profile, kg, measured = null, year = new Date().getFullYear()) {
  const { sex, birth_year: born, height_cm: cm, activity, goal } = profile;
  if (!kg || !sex || !born || !cm) return null;
  const bmr = 10 * kg + 6.25 * cm - 5 * (year - born) + (sex === 'h' ? 5 : -161);
  const tdee = measured ?? bmr * (ACTIVITY[activity] ?? ACTIVITY.moderado);
  const kcal = Math.round((tdee + (GOAL_KCAL[goal] ?? 0)) / 10) * 10;
  const protein = Math.round(kg * (goal === 'recomposicion' ? 2 : 1.8));
  const fat = Math.round(kg * 0.9);
  return {
    kcal, protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)), tdee: Math.round(tdee), measured: measured !== null,
    bmr: Math.round(bmr), adjust: GOAL_KCAL[goal] ?? 0,
  };
}

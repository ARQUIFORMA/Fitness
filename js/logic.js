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

/** Doble progresión sobre la última sesión del ejercicio (en la unidad que se pase). */
export function suggestNext(last, step) {
  if (!last.length) return null;
  const weight = Math.max(...last.map((s) => s.weight));
  const top = last.filter((s) => s.weight === weight);
  const best = Math.max(...top.map((s) => s.reps));
  const worst = Math.min(...top.map((s) => s.reps));
  const [min, max] = best <= 5 ? [3, 5] : best <= 10 ? [6, 10] : [10, 15];
  const hard = top.some((s) => s.rpe >= 9.5);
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

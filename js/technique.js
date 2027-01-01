// Lectura de la técnica a partir de los puntos del cuerpo que da el detector, con el vídeo grabado de lado.
// Funciones puras: reciben [{ t, p: [[x, y, visibilidad] × 33] }] en píxeles. Los umbrales son criterio de
// entrenador y el resultado es orientativo: con 33 puntos no se ve la curva de la espalda.

export const POINTS = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
};
const NAMES = Object.keys(POINTS.left);
const NOSE = 0;

const DEG = 180 / Math.PI;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function quantile(list, q) {
  const s = [...list].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const x = q * (s.length - 1), i = Math.floor(x);
  return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (x - i);
}
const median = (list) => quantile(list, 0.5);
const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const argmax = (list, from, to) => range(from, to).reduce((best, i) => (list[i] > list[best] ? i : best), from);
const argmin = (list, from, to) => range(from, to).reduce((best, i) => (list[i] < list[best] ? i : best), from);

/** Media móvil centrada, para quitar el temblor de la detección. */
export function smooth(list, window) {
  const half = Math.floor(window / 2);
  return list.map((_, i) => {
    const part = list.slice(Math.max(0, i - half), i + half + 1);
    return part.reduce((s, v) => s + v, 0) / part.length;
  });
}

/** Ángulo (0–180) en la articulación `b`. */
export function interior(a, b, c) {
  const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]];
  const cos = (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) || 1) * (Math.hypot(...v) || 1));
  return Math.acos(Math.max(-1, Math.min(1, cos))) * DEG;
}

/** Inclinación de a→b respecto a la vertical; positiva hacia donde mira la persona. */
const lean = (a, b, facing) => Math.atan2((b[0] - a[0]) * facing, a[1] - b[1]) * DEG;

/**
 * Repeticiones de una señal que baja y vuelve a subir. Devuelve {start, bottom, end}:
 * el punto más alto antes, el más bajo y el más alto después.
 */
export function findReps(signal, minRange = 35) {
  const low = quantile(signal, 0.04), high = quantile(signal, 0.96);
  if (!(high - low >= minRange)) return [];
  const down = low + 0.35 * (high - low), up = high - 0.35 * (high - low);
  const bottoms = [];
  let deepest = signal[0] < down ? 0 : -1;
  for (let i = 1; i < signal.length; i += 1) {
    if (deepest < 0) { if (signal[i] < down) deepest = i; continue; }
    if (signal[i] < signal[deepest]) deepest = i;
    if (signal[i] > up) { bottoms.push(deepest); deepest = -1; }
  }
  return bottoms.map((bottom, k) => ({
    start: argmax(signal, k ? bottoms[k - 1] : 0, bottom),
    bottom,
    end: argmax(signal, bottom, k + 1 < bottoms.length ? bottoms[k + 1] : signal.length - 1),
  }));
}

/** Máximos locales separados al menos `gap` muestras y que sobresalen `rise` sobre el valle anterior. */
export function peaks(signal, gap, rise) {
  const found = [];
  let valley = signal[0], top = -1;
  for (let i = 1; i < signal.length; i += 1) {
    if (top < 0) {
      valley = Math.min(valley, signal[i]);
      if (signal[i] - valley >= rise) top = i;
    } else if (signal[i] > signal[top]) top = i;
    else if (signal[top] - signal[i] >= rise) {
      if (!found.length || top - found[found.length - 1] >= gap) found.push(top);
      valley = signal[i];
      top = -1;
    }
  }
  return found;
}

/** Series de puntos y ángulos de un lado del cuerpo (el que mejor se ve). */
function prepare(frames, fps, lying) {
  const seen = (side) => frames.reduce((s, f) => s + ['shoulder', 'hip', 'knee', 'ankle'].reduce((a, k) => a + f.p[POINTS[side][k]][2], 0), 0);
  const side = seen('right') >= seen('left') ? 'right' : 'left';
  const window = fps >= 25 ? 3 : 5;
  const track = (index) => {
    const x = smooth(frames.map((f) => f.p[index][0]), window), y = smooth(frames.map((f) => f.p[index][1]), window);
    return x.map((v, i) => [v, y[i]]);
  };
  const of = (s) => Object.fromEntries(NAMES.map((name) => [name, track(POINTS[s][name])]));
  const near = of(side), far = of(side === 'right' ? 'left' : 'right');
  const nose = track(NOSE);
  // Hacia dónde mira: de pie lo dicen los pies; tumbado, hacia dónde está la cabeza.
  const ahead = median(frames.map((_, i) => (lying ? near.shoulder[i][0] - near.hip[i][0]
    : near.toe[i][0] - near.heel[i][0] + (far.toe[i][0] - far.heel[i][0]))));
  const facing = ahead < 0 ? -1 : 1;
  const angles = (s) => ({
    knee: frames.map((_, i) => interior(s.hip[i], s.knee[i], s.ankle[i])),
    hip: frames.map((_, i) => interior(s.shoulder[i], s.hip[i], s.knee[i])),
    elbow: frames.map((_, i) => interior(s.shoulder[i], s.elbow[i], s.wrist[i])),
    // Muslo respecto al suelo: 90 de pie, 0 en paralelo, negativo por debajo.
    thigh: frames.map((_, i) => Math.atan2(s.knee[i][1] - s.hip[i][1], Math.abs(s.knee[i][0] - s.hip[i][0])) * DEG),
  });
  const torso = median(frames.map((_, i) => dist(near.shoulder[i], near.hip[i])));
  const shin = median(frames.map((_, i) => dist(near.knee[i], near.ankle[i])));
  const leg = shin + median(frames.map((_, i) => dist(near.hip[i], near.knee[i])));
  return {
    side, facing, torso, shin, leg, near, far, nose, fps, n: frames.length,
    ...angles(near), other: angles(far),
    lean: frames.map((_, i) => lean(near.hip[i], near.shoulder[i], facing)),
    // Cuánto se sale la cadera de la línea hombro–tobillo: positivo = hundida, negativo = alta.
    sag: frames.map((_, i) => {
      const s = near.shoulder[i], h = near.hip[i], a = near.ankle[i];
      const onLine = s[1] + ((a[1] - s[1]) * (h[0] - s[0])) / (a[0] - s[0] || 1);
      return (180 - interior(s, h, a)) * (h[1] >= onLine ? 1 : -1);
    }),
  };
}

const tip = (ok, text, ids) => ({ ok, text, ids });
const deg = (v) => `${Math.round(v)}°`;
const times = (bad, total) => (total === 1 ? '' : bad === total ? ' en todas las repeticiones' : ` en ${bad} de ${total} repeticiones`);
const NO_REPS = 'No veo repeticiones completas. Graba al menos una entera, de lado y con el cuerpo dentro del encuadre.';
/** Primer momento de la subida en el que se lleva recorrida la fracción pedida. */
const partWay = (signal, from, to, part) => range(from, to).find((i) => (signal[i] - signal[from]) / (signal[to] - signal[from] || 1) >= part) ?? to;
/** Cuánto se tumba de más el tronco en el primer tramo de la subida (cadera que se adelanta). */
const tipsForward = (d, signal, from, to, part) => Math.max(...range(from, partWay(signal, from, to, part)).map((i) => d.lean[i])) - d.lean[from];

const ANALYZERS = {
  sentadilla(d) {
    const reps = findReps(d.knee);
    if (!reps.length) return { message: NO_REPS };
    const depth = reps.map((r) => quantile(range(r.start, r.end).map((i) => d.thigh[i]), 0.02));
    const shallow = depth.filter((a) => a > 12).length;
    const low = reps.map((r) => d.lean[r.bottom]);
    const dropped = low.filter((a) => a > 57).length;
    const hipsFirst = reps.filter((r) => tipsForward(d, d.knee, r.bottom, r.end, 0.4) > 7).length;
    const heels = reps.filter((r) => d.near.heel[r.start][1] - d.near.heel[r.bottom][1] > 0.15 * d.shin).length;
    const worst = reps[argmax(depth, 0, depth.length - 1)];
    return {
      reps: reps.length, key: worst.bottom, angle: 'knee',
      facts: [['Rodilla abajo', deg(median(reps.map((r) => d.knee[r.bottom])))], ['Tronco abajo', deg(median(low))]],
      tips: [
        shallow ? tip(false, `Te quedas por encima del paralelo${times(shallow, reps.length)}. Baja hasta donde puedas sin redondear la espalda.`, ['profundidad'])
          : tip(true, 'Llegas a paralelo o más.', ['profundidad']),
        dropped > reps.length / 3 && tip(false, 'El pecho cae mucho abajo. Prueba con menos peso, mira al frente y aprieta el abdomen.'),
        hipsFirst > reps.length / 3 ? tip(false, 'Al subir, la cadera va por delante del pecho. Empuja los dos a la vez.')
          : tip(true, 'Al subir, pecho y cadera van juntos.'),
        heels > reps.length / 3 && tip(false, 'Parece que se te levantan los talones.'),
      ],
    };
  },
  'peso-muerto'(d) {
    const reps = findReps(d.hip);
    if (!reps.length) return { message: NO_REPS };
    const height = d.near.wrist.map((p) => -p[1]); // la barra va en las manos
    const data = reps.map((r) => {
      const top = argmax(height, r.bottom, r.end);
      const locked = range(r.bottom, r.end).filter((i) => height[i] >= height[r.bottom] + 0.85 * (height[top] - height[r.bottom]));
      return {
        hipsFirst: tipsForward(d, height, r.bottom, top, 0.35) > 6,
        short: quantile(locked.map((i) => d.hip[i]), 0.95) < 158 || quantile(locked.map((i) => d.knee[i]), 0.95) < 158,
        back: quantile(locked.map((i) => d.lean[i]), 0.05) < -12,
      };
    });
    const count = (k) => data.filter((x) => x[k]).length;
    const first = Math.max(0, data.findIndex((x) => x.hipsFirst));
    return {
      reps: reps.length, key: reps[first].bottom, angle: 'hip',
      facts: [['Tronco al empezar', deg(median(reps.map((r) => d.lean[r.bottom])))], ['Cadera al empezar', deg(median(reps.map((r) => d.hip[r.bottom])))]],
      tips: [
        count('hipsFirst') ? tip(false, `La cadera sube antes que la barra${times(count('hipsFirst'), reps.length)}. Aprieta la espalda y empuja el suelo antes de tirar.`)
          : tip(true, 'Cadera y hombros suben a la vez.'),
        count('short') ? tip(false, `No terminas de estirar cadera y rodillas${times(count('short'), reps.length)}.`) : tip(true, 'Terminas bien estirado.'),
        count('back') && tip(false, 'Arriba te echas atrás. Termina de pie, sin arquear.'),
      ],
    };
  },
  zancadas(d) {
    const reps = findReps(d.knee.map((k, i) => Math.min(k, d.other.knee[i])));
    if (!reps.length) return { message: NO_REPS };
    const data = reps.map((r) => {
      // Delante está el pie más adelantado hacia donde mira.
      const nearFront = (d.near.ankle[r.bottom][0] - d.far.ankle[r.bottom][0]) * d.facing >= 0;
      const leg = nearFront ? d : d.other;
      return { thigh: leg.thigh[r.bottom], knee: leg.knee[r.bottom], lean: d.lean[r.bottom] };
    });
    const high = data.filter((x) => x.thigh > 22).length;
    const leaning = data.filter((x) => x.lean > 25).length;
    return {
      reps: reps.length, key: reps[argmax(data.map((x) => x.thigh), 0, data.length - 1)].bottom, angle: 'knee',
      facts: [['Rodilla delantera', deg(median(data.map((x) => x.knee)))], ['Tronco abajo', deg(median(data.map((x) => x.lean)))]],
      tips: [
        high ? tip(false, `Te quedas arriba${times(high, reps.length)}. Baja hasta que la rodilla de atrás casi toque el suelo.`) : tip(true, 'Bajas con buen recorrido.'),
        leaning ? tip(false, `El tronco se va hacia delante${times(leaning, reps.length)}. Mantenlo erguido.`) : tip(true, 'Tronco erguido.'),
      ],
    };
  },
  flexiones(d) {
    const reps = findReps(d.elbow);
    if (!reps.length) return { message: NO_REPS };
    const shallow = reps.filter((r) => d.elbow[r.bottom] > 105).length;
    const bent = reps.filter((r) => d.elbow[r.end] < 150 && d.elbow[r.start] < 150).length;
    const sag = median(reps.flatMap((r) => range(r.start, r.end)).map((i) => d.sag[i]));
    return {
      reps: reps.length, key: reps[argmax(reps.map((r) => d.elbow[r.bottom]), 0, reps.length - 1)].bottom, angle: 'elbow',
      facts: [['Codo abajo', deg(median(reps.map((r) => d.elbow[r.bottom])))], ['Cadera fuera de línea', deg(Math.abs(sag))]],
      tips: [
        shallow ? tip(false, `Baja más${times(shallow, reps.length)}: el pecho casi al suelo.`) : tip(true, 'Bajas con buen recorrido.'),
        bent > reps.length / 3 && tip(false, 'Estira los brazos arriba.'),
        sag > 12 ? tip(false, 'La cadera se hunde. Aprieta glúteos y abdomen.') : sag < -15 ? tip(false, 'La cadera queda alta. Forma una línea de la cabeza a los talones.')
          : tip(true, 'El cuerpo va en línea.'),
      ],
    };
  },
  plancha(d) {
    const flat = range(0, d.n - 1).filter((i) => Math.abs(d.lean[i]) > 60);
    if (flat.length < d.fps) return { message: 'No veo una plancha. Graba de lado, a ras de suelo y con todo el cuerpo.' };
    const inLine = flat.filter((i) => Math.abs(d.sag[i]) <= 12).length;
    const sagging = flat.filter((i) => d.sag[i] > 12).length, piked = flat.filter((i) => d.sag[i] < -12).length;
    return {
      reps: null, key: flat[argmax(flat.map((i) => Math.abs(d.sag[i])), 0, flat.length - 1)], angle: 'hip',
      facts: [['En línea', `${Math.round(inLine / d.fps)} s`], ['En plancha', `${Math.round(flat.length / d.fps)} s`]],
      tips: [
        sagging > flat.length * 0.2 && tip(false, 'La cadera se hunde. Aprieta glúteos y abdomen, o para antes.'),
        piked > flat.length * 0.2 && tip(false, 'La cadera está alta. Bájala hasta la línea de hombros y talones.'),
        inLine >= flat.length * 0.8 && tip(true, 'Mantienes el cuerpo en línea.'),
      ],
    };
  },
  dominadas(d) {
    const reps = findReps(d.elbow, 45);
    if (!reps.length) return { message: NO_REPS };
    const short = reps.filter((r) => Math.max(d.elbow[r.start], d.elbow[r.end]) < 145).length;
    const low = reps.filter((r) => d.near.wrist[r.bottom][1] - d.nose[r.bottom][1] < 0.04 * d.torso).length;
    const drift = d.near.hip.map((p, i) => p[0] - d.near.shoulder[i][0]);
    const swing = (quantile(drift, 0.95) - quantile(drift, 0.05)) / d.torso;
    return {
      reps: reps.length, key: reps[argmax(reps.map((r) => d.nose[r.bottom][1] - d.near.wrist[r.bottom][1]), 0, reps.length - 1)].bottom, angle: 'elbow',
      facts: [['Codo abajo del todo', deg(median(reps.map((r) => Math.max(d.elbow[r.start], d.elbow[r.end]))))], ['Codo arriba', deg(median(reps.map((r) => d.elbow[r.bottom])))]],
      tips: [
        short ? tip(false, `No estiras del todo los brazos abajo${times(short, reps.length)}.`) : tip(true, 'Estiras bien abajo.'),
        low ? tip(false, `La barbilla no pasa la barra${times(low, reps.length)}.`) : tip(true, 'La barbilla pasa la barra.'),
        swing > 0.45 && tip(false, 'Balanceas el cuerpo. Aprieta abdomen y glúteos.'),
      ],
    };
  },
  'press-militar'(d) {
    const reps = findReps(d.elbow, 45);
    if (!reps.length) return { message: NO_REPS };
    const short = reps.filter((r) => d.elbow[r.end] < 150).length;
    const arched = reps.filter((r) => quantile(range(r.bottom, r.end).map((i) => d.lean[i]), 0.05) < -12).length;
    const legs = reps.filter((r) => quantile(range(r.start, r.end).map((i) => d.knee[i]), 0.05) < 158).length;
    return {
      reps: reps.length, key: reps[0].end, angle: 'elbow',
      facts: [['Codo arriba', deg(median(reps.map((r) => d.elbow[r.end])))], ['Tronco atrás', deg(Math.max(0, -median(reps.map((r) => d.lean[r.end]))))]],
      tips: [
        arched ? tip(false, `Te echas atrás arqueando la espalda${times(arched, reps.length)}. Aprieta glúteos y abdomen.`) : tip(true, 'No te arqueas al empujar.'),
        short ? tip(false, `No estiras los brazos arriba${times(short, reps.length)}.`) : tip(true, 'Estiras bien arriba.'),
        legs && tip(false, `Te ayudas con las piernas${times(legs, reps.length)}.`),
      ],
    };
  },
  remo(d) {
    const reps = findReps(d.elbow, 40);
    if (!reps.length) return { message: NO_REPS };
    const heaved = reps.filter((r) => {
      const angles = range(r.start, r.end).map((i) => d.lean[i]);
      return quantile(angles, 0.95) - quantile(angles, 0.05) > 14;
    }).length;
    const torso = median(d.lean);
    return {
      reps: reps.length, key: reps[0].bottom, angle: 'elbow',
      facts: [['Tronco', deg(torso)], ['Codo al tirar', deg(median(reps.map((r) => d.elbow[r.bottom])))]],
      tips: [
        heaved ? tip(false, `Levantas el tronco para coger impulso${times(heaved, reps.length)}. Baja el peso.`) : tip(true, 'El tronco se queda quieto.'),
        torso < 30 && tip(false, 'Inclina más el tronco: así estás casi de pie.'),
      ],
    };
  },
  carrera(d) {
    if (d.n < d.fps * 4) return { message: 'Graba al menos 5 segundos corriendo, mejor en cinta y de lado.' };
    const apart = d.near.ankle.map((p, i) => Math.abs(p[0] - d.far.ankle[i][0]));
    const steps = peaks(apart, Math.round(d.fps * 0.22), 0.18 * d.leg);
    if (steps.length < 5) return { message: 'No veo suficientes pasos. Graba de lado, con los pies dentro del encuadre y al menos 5 segundos.' };
    const cadence = Math.round((60 * d.fps * (steps.length - 1)) / (steps[steps.length - 1] - steps[0]));
    // En cada zancada, cómo está la tibia de delante justo al apoyar.
    const ground = quantile([...d.near.ankle, ...d.far.ankle].map((p) => p[1]), 0.95);
    const landings = steps.map((s) => {
      const front = (d.near.ankle[s][0] - d.far.ankle[s][0]) * d.facing >= 0 ? d.near : d.far;
      const i = range(s, Math.min(d.n - 1, s + Math.round(d.fps * 0.25))).find((k) => front.ankle[k][1] >= ground - 0.06 * d.leg);
      return i == null ? null : { i, shin: Math.atan2((front.ankle[i][0] - front.knee[i][0]) * d.facing, front.ankle[i][1] - front.knee[i][1]) * DEG };
    }).filter(Boolean);
    const shin = landings.length ? median(landings.map((x) => x.shin)) : null;
    const torso = median(d.lean);
    const bounce = (quantile(d.near.hip.map((p) => p[1]), 0.95) - quantile(d.near.hip.map((p) => p[1]), 0.05)) / d.leg;
    return {
      reps: null, key: landings.length ? landings[argmax(landings.map((x) => x.shin), 0, landings.length - 1)].i : steps[0], angle: 'knee',
      facts: [['Cadencia (pasos/min)', String(cadence)], ['Tronco', deg(torso)], shin != null && ['Tibia al apoyar', deg(shin)]].filter(Boolean),
      tips: [
        cadence < 165 ? tip(false, 'Cadencia baja. Prueba a subirla un 5–10 %: pasos más cortos al mismo ritmo. A trote suave es normal ir algo por debajo.', ['cadencia', 'rotula'])
          : tip(true, 'Cadencia en un rango habitual.', ['cadencia']),
        shin != null && (shin > 12 ? tip(false, 'Apoyas con el pie muy por delante de la rodilla. Que caiga más cerca de debajo de la cadera.') : tip(true, 'El pie cae cerca de debajo de la rodilla.')),
        torso < -3 ? tip(false, 'Vas echado hacia atrás. Inclínate un poco desde los tobillos.') : torso > 18 ? tip(false, 'Te doblas mucho por la cintura.') : tip(true, 'Buena posición del tronco.'),
        bounce > 0.2 && tip(false, 'Rebotas bastante. Empuja más hacia delante que hacia arriba.'),
      ],
    };
  },
};

export const ANALYZABLE = Object.keys(ANALYZERS);
/** Muestras por segundo y duración máxima que se leen de cada vídeo. */
export const sampling = (id) => (id === 'carrera' ? { fps: 30, seconds: 15 } : { fps: 15, seconds: 40 });

/**
 * @param {string} id ejercicio del tutorial
 * @param {{t: number, p: number[][]}[]} frames fotogramas con persona detectada
 * @param {number} total fotogramas leídos
 */
export function analyze(id, frames, total = frames.length) {
  const { fps } = sampling(id);
  if (frames.length < fps || frames.length < total * 0.6) {
    return { ok: false, message: 'No te veo bien. Graba de lado, con el cuerpo entero, buena luz y sin nadie delante.' };
  }
  const d = prepare(frames, fps, id === 'flexiones' || id === 'plancha');
  const out = ANALYZERS[id](d);
  if (out.message) return { ok: false, message: out.message };
  const warnings = [];
  if (median(frames.map((f) => Math.abs(f.p[11][0] - f.p[12][0]))) > 0.55 * d.torso) warnings.push('Parece grabado de frente o en diagonal: de lado las medidas son más fiables.');
  if (['sentadilla', 'zancadas', 'carrera', 'peso-muerto'].includes(id) && median(frames.map((f) => f.p[POINTS[d.side].ankle][2])) < 0.4) warnings.push('Los pies casi no se ven: aleja un poco el móvil.');
  return { ok: true, ...out, tips: out.tips.filter(Boolean), side: d.side, warnings };
}

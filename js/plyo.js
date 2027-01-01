// Pliometría (lógica pura): cuándo se puede saltar, qué saltos tocan y cuántos apoyos.
// Requisitos, apoyos por sesión y descanso entre sesiones: Davies y col., 2015. Pierna operada
// por encima del 90 % de la sana: Grindem y col., 2016. El reparto de saltos es criterio de entrenador.
import { AREAS } from './adapt.js';

// [ejercicio, series, repeticiones, cómo hacerlo]
const HOPS = ['Saltitos de tobillo', 2, 20, 'Rebota sobre la punta, rodillas casi rectas y sin hacer ruido.'];
const LEVEL = {
  1: [HOPS,
    ['Salto a cajón bajo', 3, 8, 'A un escalón firme de 20–30 cm. Cae suave y baja andando.'],
    ['Salto vertical y aterrizaje', 3, 6, 'Salta, cae en media sentadilla y aguanta 2 segundos.']],
  2: [HOPS,
    ['Salto a cajón', 3, 8, 'Cajón o banco muy firme. Aterriza blando, rodillas en línea con los pies.'],
    ['Salto horizontal', 3, 6, 'Hacia delante, y quédate quieto al caer antes del siguiente.'],
    ['Salto lateral', 3, 8, 'De un pie al otro, como un patinador, sujetando cada caída.']],
  3: [HOPS,
    ['Salto desde cajón', 3, 6, 'Déjate caer desde 30 cm y rebota hacia arriba tocando el suelo lo mínimo.'],
    ['Saltos a una pierna', 3, 8, 'Cuatro con cada pierna. Si la caída no es estable, déjalo.'],
    ['Salto con rodillas al pecho', 3, 6, 'Sube las rodillas y aterriza blando.'],
    ['Salto horizontal', 4, 6, 'Hacia delante, y quédate quieto al caer antes del siguiente.']],
};
const LOWER = /^(rodilla|cadera|tobillo)/;

/** {level 0..3, why}: nivel 0 = hoy no se salta, con el motivo. */
export function plyoCheck({ limits, values = {}, screen, week = 0, age = 30 }) {
  const no = (why) => ({ level: 0, why });
  if (screen.flagged) return no('Sin saltos hasta que un médico te dé el visto bueno.');
  const sore = limits.find((l) => l.status === 'dolor' && (LOWER.test(l.area) || l.area === 'espalda'));
  if (sore) return no(`${AREAS[sore.area]}: con dolor o hinchazón no se salta. Si no se va, al fisio.`);
  if (!screen.balance) return no('Antes, equilibrio: aguantar 30 segundos a una pierna, con los ojos abiertos y cerrados.');
  const joint = limits.find((l) => LOWER.test(l.area));
  if (joint) {
    const { legL, legR } = values;
    if (legL == null || legR == null) return no('Falta comparar tus piernas: haz la prueba de levantarte a una pierna.');
    if (!Math.max(legL, legR)) return no('Antes, fuerza: todavía no puedes levantarte a una pierna.');
    if (Math.min(legL, legR) / Math.max(legL, legR) < 0.9) return no('Tus piernas se llevan más de un 10 %. Primero fuerza a una pierna hasta igualarlas.');
  } else if (values.squat == null && (values.legL == null || values.legR == null)) return no('Falta la prueba de piernas del test.');
  const back = screen.off >= 1 ? 2 : 0;
  if (week < back) return no('Vienes de un parón: dos semanas de fuerza antes de saltar.');
  const trained = week - back;
  const top = age >= 60 ? 1 : joint ? 2 : 3;
  return { level: Math.min(top, trained >= 10 ? 3 : trained >= 6 ? 2 : 1), why: '' };
}

/** Saltos de una sesión. Con una articulación tocada se empieza con menos apoyos. */
export function plyoItems(level, { limits = [], deload = false } = {}) {
  const fewer = limits.some((l) => LOWER.test(l.area)) && level === 1;
  return (LEVEL[level] ?? []).map(([exercise, sets, reps, tip]) => ({
    exercise, reps, rest: 90, tip, sets: Math.max(1, sets - (deload || (fewer && sets > 2) ? 1 : 0)),
  }));
}
export const contacts = (items) => items.reduce((s, i) => s + i.sets * i.reps, 0);

export const plyoBasis = (limits = []) => ({
  ids: ['davies', 'economia', ...(limits.some((l) => l.status === 'op' && LOWER.test(l.area)) ? ['simetria'] : [])],
  note: 'Solo se salta sin dolor ni hinchazón, con equilibrio y tras unas semanas de fuerza si vienes de un parón. Se empieza con pocos apoyos y se sube poco a poco, con 48 horas como mínimo entre sesiones. Los saltos concretos y cuándo subir de nivel son criterio de entrenador.',
});

// Calentamiento según lo que toca (lógica pura): subir pulsaciones, mover las zonas y ensayar el gesto.
// Calentar moviéndose mejora el rendimiento (Fradkin 2010) y en fuerza suma a las series ligeras (Abad
// 2011); mejor en movimiento que estirando quieto (Behm 2016). Qué ejercicios y cuántos segundos es
// criterio de entrenador.
import { EXERCISES, MUSCLE_OF } from './data.js';

const LEG_MUSCLES = ['cuadriceps', 'femoral', 'gluteo', 'gemelo', 'salto'];
const TORSO_MUSCLES = ['pecho', 'espalda', 'hombro', 'biceps', 'triceps'];
const LOADED = new Set(EXERCISES.filter((e) => ['barra', 'mancuernas', 'maquina', 'polea', 'kettlebell'].includes(e.equipment)).map((e) => e.name));

/** Qué zonas trabajan unos ejercicios (o los movimientos de un circuito). */
export function needs(names) {
  const out = new Set();
  for (const name of names) {
    const muscle = MUSCLE_OF[name];
    if (LEG_MUSCLES.includes(muscle)) out.add('pierna');
    else if (TORSO_MUSCLES.includes(muscle)) out.add('torso');
    else if (muscle === 'core') out.add('core');
    else {
      if (/sentadilla|zancada|lunge|puente|peso muerto|salto|sled|burpee|escalador|wall ball|thruster|farmers|step|skierg|remo|oso|broad|swing|correr/i.test(name)) out.add('pierna');
      if (/press|flexi|burpee|ski|remo|wall ball|thruster|farmers|sled|oso|escalador|swing/i.test(name)) out.add('torso');
      if (/plancha|escalador|oso|dead bug/i.test(name)) out.add('core');
    }
    if (muscle === 'salto' || /salto|burpee|jumping/i.test(name)) out.add('salto');
  }
  return out;
}

const RUNS = ['series', 'umbral', 'suave', 'larga', 'compromised', 'sim'];
const NOT_MOVE = /^(Descansa|Recupera|Prepárate|Calentamiento|Vuelta a la calma)/;
const RUN_STEP = /\b(serie|trota|trote|rodaje|tirada|corre|correr|camina|ritmo)\b/i;

/** Lo que hace falta saber de una sesión del plan (o de una pantalla de entreno). */
export function describeSession({ type, kind, title = '', items, steps, blocks, moves, sport }) {
  const names = items?.map((i) => (Array.isArray(i) ? i[0] : i.exercise))
    ?? moves
    ?? steps?.filter((s) => !NOT_MOVE.test(s.label)).map((s) => s.exercise ?? s.moves?.[0]?.exercise ?? s.label)
    ?? [];
  const swim = sport === 'swim' || /nada|natación/i.test(title);
  const bike = /^bici/i.test(title);
  const walk = sport === 'walk';
  const running = !swim && !bike && (kind === 'run' || RUNS.includes(type) || Boolean(steps?.some((s) => RUN_STEP.test(s.label)))
    || Boolean(blocks && /carrera|correr|km\b/i.test(title)));
  const hard = running && !walk && (['series', 'umbral', 'compromised', 'sim'].includes(type) || /series|intervalo|umbral|test/i.test(title)
    || Boolean(steps?.some((s) => /fuerte|umbral|serie /i.test(s.label))));
  const zones = needs(names);
  if (running || bike) zones.add('pierna');
  if (type === 'compromised' || type === 'sim' || type === 'estaciones') { zones.add('pierna'); zones.add('torso'); }
  return { zones, running, hard, swim, bike, walk, loaded: names.filter((n) => LOADED.has(n)) };
}

const move = (label, seconds, note) => ({ label, seconds, ...(note && { note }) });
const total = (steps) => steps.reduce((s, x) => s + x.seconds, 0);

/**
 * Pasos cronometrados para hoy. `limits` son las lesiones (ver adapt.js) y `equipment` el material.
 * Devuelve {minutes, steps, note, ids}.
 */
export function warmupFor(session, { limits = [], equipment = '', short = false } = {}) {
  const { zones, running, hard, swim, bike, walk, loaded } = describeSession(session);
  if (!zones.size && !running && !swim) { zones.add('pierna'); zones.add('torso'); } // entreno libre: de todo
  const joint = (name) => limits.find((l) => l.area.startsWith(name));
  const sore = (name) => limits.some((l) => l.area.startsWith(name) && l.status === 'dolor');
  const legs = ['rodilla', 'cadera', 'tobillo'];
  const legHistory = legs.some(joint), legSore = legs.some(sore);
  const owned = String(equipment ?? '').split(',').filter(Boolean);
  const gym = !owned.length || owned.includes('maquina') || owned.includes('gimnasio');
  const easy = 'Suave: tienes que poder hablar.';
  const leg = zones.has('pierna') || running || swim, torso = zones.has('torso') || swim;

  const balance = move('Equilibrio a una pierna', 60, '30 segundos con cada una, rodilla un poco doblada.');
  // Para andar basta con arrancar despacio y soltar las piernas.
  if (walk) {
    const gentle = [move('Camina despacio y ve subiendo', 180, 'De paseo a paso ligero.'),
      move('Balanceos de pierna delante y detrás', 40, 'Agárrate a algo. Mitad con cada pierna.'),
      ...(sore('tobillo') ? [] : [move('Círculos de tobillo', 30, 'Mitad con cada pie.')]),
      ...(legHistory && !legSore ? [balance] : [])];
    return { minutes: Math.round(total(gentle) / 60), steps: gentle, ids: ['calentar', 'estirar', ...(legHistory ? ['once'] : [])],
      note: 'Después, sube el ritmo poco a poco. Los estiramientos largos, quietos, para el final.' };
  }

  // 1. Subir pulsaciones.
  const raise = [];
  const minutes = short ? 3 : 5;
  if (running) {
    raise.push(legSore ? move('Bici suave', minutes * 60, 'Hoy sin impacto. Si duele, para.') : move('Camina a paso rápido', (minutes - 1) * 60, 'Brazos sueltos, paso largo.'));
    if (!legSore) raise.push(move('Trota muy despacio', 60, easy));
  } else if (bike) {
    raise.push(move('Bici muy suave', minutes * 60, easy));
  } else if ((gym && !swim) || legSore) {
    const rower = !leg && !sore('hombro') && !sore('espalda') && owned.length > 0;
    const label = rower ? 'Remo suave en máquina' : 'Bici estática o elíptica';
    raise.push(move(label, (minutes - 1) * 60, easy), move(`${label}, un poco más vivo`, 60, 'Que te cueste algo más hablar.'));
  } else {
    const jumps = !legHistory;
    const list = [
      move('Marcha en el sitio', 60, 'Sube bien las rodillas y mueve los brazos.'),
      jumps ? move('Jumping jacks', 60, 'Caídas blandas.') : move('Pasos a los lados abriendo brazos', 60, 'Sin saltar.'),
      move('Boxeo al aire', 60, 'Golpes cortos y rápidos, moviendo los pies.'),
      jumps ? move('Skipping suave', 60) : move('Marcha rápida', 60, 'Más ritmo, sin impacto.'),
      move('Talones al glúteo andando en el sitio', 60),
    ];
    raise.push(...list.slice(0, minutes));
  }

  // 2. Mover las zonas de hoy.
  const mobility = [];
  if (leg) {
    mobility.push(move('Balanceos de pierna delante y detrás', 40, 'Agárrate a algo. Mitad con cada pierna.'),
      move('Balanceos de pierna a los lados', 40, 'Mitad con cada pierna.'));
    if (!sore('tobillo')) mobility.push(move('Círculos de tobillo', 30, 'Mitad con cada pie.'));
  }
  if (torso) {
    mobility.push(move(sore('hombro') ? 'Círculos de brazos pequeños, sin dolor' : 'Círculos de brazos, cada vez más grandes', 30),
      move('Abre y cruza los brazos', 30, 'Rápido pero sin tirones.'));
  }
  if (torso || zones.has('core')) mobility.push(move('Gato y camello a cuatro patas', 30, 'Redondea y hunde la espalda despacio.'));

  // 3. Ensayar el gesto.
  const activate = [];
  if (leg) {
    activate.push(move('Puente de glúteo', 40, 'Aprieta arriba un segundo.'));
    if (!legSore) activate.push(move('Sentadillas sin peso', 40, legHistory ? 'Baja solo hasta donde no moleste.' : 'Rodillas en línea con los pies.'));
    // Con historial en una pierna, algo de equilibrio en cada calentamiento.
    if (legHistory && !legSore) activate.push(balance);
    if (running && hard && !legSore) activate.push(move('Skipping bajo', 30), move('Talones al glúteo', 30));
    if (zones.has('salto') && !legSore && !legHistory) activate.push(move('Saltitos de tobillo suaves', 20, 'Rebota poco y sin ruido.'));
  }
  if (torso) {
    if (!sore('hombro') && !sore('muneca')) activate.push(move('Flexiones contra la pared', 40, 'Unas 10, con el cuerpo recto.'));
    activate.push(owned.includes('banda') && !sore('hombro') ? move('Remo con banda suave', 40, 'Unas 12, juntando las escápulas.')
      : move('Junta las escápulas y suelta', 30, 'Sin subir los hombros.'));
  }
  if (zones.has('core')) activate.push(move('Dead bug', 30, 'La zona lumbar pegada al suelo.'));

  const steps = [...raise, ...(short ? mobility.slice(0, 3) : mobility), ...(short ? activate.slice(0, 3) : activate)];
  const note = [
    running && (hard ? 'Después, los primeros minutos de la sesión en trote suave y 3 o 4 aceleraciones de 20 segundos antes de apretar.' : 'Después, empieza la sesión más despacio que tu ritmo y sube poco a poco.'),
    swim && 'En el agua, empieza con 200 m suaves.',
    loaded.length > 0 && !running && 'En el primer ejercicio con peso, 2 o 3 series ligeras antes («Añadir calentamiento»).',
    'Los estiramientos largos, quietos, para el final.',
  ].filter(Boolean).join(' ');
  const ids = ['calentar', ...(loaded.length ? ['generalEspecifico'] : []), 'estirar', ...(zones.has('torso') ? ['torso'] : []), ...(legHistory ? ['once'] : [])];
  return { minutes: Math.max(1, Math.round(total(steps) / 60)), steps, note, ids };
}

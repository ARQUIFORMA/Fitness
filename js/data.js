// Catálogo fijo: ejercicios, programas, entrenos de casa y alimentos frecuentes.

export const MUSCLES = {
  pecho: 'Pecho', espalda: 'Espalda', hombro: 'Hombro', biceps: 'Bíceps', triceps: 'Tríceps', cuadriceps: 'Cuádriceps',
  femoral: 'Femoral', gluteo: 'Glúteo', gemelo: 'Gemelo', core: 'Core', total: 'Cuerpo entero', salto: 'Saltos (pliometría)',
};

// Dentro de cada músculo van primero los básicos: el generador los prioriza.
const BY_MUSCLE = {
  pecho: 'Press banca:b|Press inclinado mancuernas:d|Press de pecho en máquina:m|Press plano mancuernas:d|Flexiones:p|Fondos en paralelas:p|Press inclinado con barra:b|Cruce de poleas:c|Aperturas con mancuernas:d|Pec deck:m|Flexiones declinadas:p|Flexiones inclinadas:p',
  espalda: 'Dominadas:p|Remo con barra:b|Jalón al pecho:c|Remo con mancuerna:d|Remo en polea:c|Remo invertido:p|Remo en máquina:m|Dominadas asistidas:m|Pullover en polea:c|Remo con banda:g|Superman:p',
  hombro: 'Press militar:b|Press de hombros mancuernas:d|Elevaciones laterales:d|Face pull:c|Flexiones pica:p|Press Arnold:d|Pájaros:d|Press de hombros en máquina:m|Elevaciones frontales:d|Elevaciones laterales en polea:c',
  biceps: 'Curl con barra:b|Curl de bíceps:d|Curl martillo:d|Curl en polea:c|Curl predicador:m|Curl inclinado mancuernas:d|Curl con banda:g',
  triceps: 'Press cerrado:b|Extensión de tríceps:c|Press francés:b|Extensión sobre la cabeza:d|Fondos en banco:p|Flexiones diamante:p|Patada de tríceps:d',
  cuadriceps: 'Sentadilla:b|Prensa de piernas:m|Sentadilla goblet:k|Sentadilla búlgara:d|Zancadas con mancuernas:d|Sentadilla al aire:p|Extensión de cuádriceps:m|Sentadilla frontal:b|Sentadilla hack:m|Zancadas:p|Step-up:d|Sentadilla pistol:p',
  femoral: 'Peso muerto rumano:b|Curl femoral:m|Peso muerto rumano mancuernas:d|Swing con kettlebell:k|Curl nórdico:p|Buenos días:b',
  gluteo: 'Hip thrust:b|Peso muerto sumo:b|Puente de glúteo:p|Patada de glúteo en polea:c|Abducción en máquina:m',
  gemelo: 'Elevación de talones:m|Elevación de talones a una pierna:p|Elevación de talones sentado:m',
  core: 'Plancha:p|Elevación de piernas colgado:p|Rueda abdominal:p|Crunch en polea:c|Dead bug:p|Russian twist:p|Plancha lateral:p|Press Pallof:c|Hollow hold:p|Crunch:p',
  total: 'Peso muerto:b|Wall balls:o|Farmers carry:k|Sled push:m|Sled pull:m|Burpee broad jumps:p|Sandbag lunges:o|SkiErg:m|Remo en ergómetro:m|Thrusters:b|Burpees:p',
  // El generador no los elige: en el plan solo salen tras el control de seguridad de plyo.js.
  salto: 'Saltitos de tobillo:p|Salto a cajón bajo:o|Salto vertical y aterrizaje:p|Salto a cajón:o|Salto horizontal:p|Salto lateral:p|Salto desde cajón:o|Saltos a una pierna:p|Salto con rodillas al pecho:p',
};
const EQUIPMENT = { b: 'barra', d: 'mancuernas', m: 'maquina', c: 'polea', p: 'peso', k: 'kettlebell', g: 'banda', o: 'otro' };

export const EXERCISES = Object.entries(BY_MUSCLE).flatMap(([muscle, list]) => list.split('|').map((item) => {
  const [name, code] = item.split(':');
  return { name, muscle, equipment: EQUIPMENT[code] };
}));
export const MUSCLE_OF = Object.fromEntries(EXERCISES.map((e) => [e.name, e.muscle]));
/** Ejercicios que se miden en segundos en lugar de repeticiones. */
export const TIMED = new Set(['Plancha', 'Plancha lateral', 'Plancha lateral izquierda', 'Plancha lateral derecha', 'Sentadilla isométrica', 'Paso del oso', 'Hollow hold', 'Farmers carry', 'Superman']);

const day = (name, text) => ({ name, items: text.split('|').map((x) => { const [e, s, r] = x.split(':'); return [e, Number(s), Number(r)]; }) });

export const PROGRAMS = [
  { name: 'Cuerpo completo', note: '3 días. Para empezar o retomar.', days: [
    day('Día A', 'Sentadilla:3:8|Press banca:3:8|Remo con barra:3:10|Peso muerto rumano:3:10|Plancha:3:40'),
    day('Día B', 'Peso muerto:3:5|Press militar:3:8|Jalón al pecho:3:10|Zancadas con mancuernas:3:10|Elevación de piernas colgado:3:10'),
    day('Día C', 'Prensa de piernas:3:12|Press inclinado mancuernas:3:10|Remo en polea:3:10|Hip thrust:3:10|Elevaciones laterales:3:15')] },
  { name: 'Empuje, tirón y pierna', note: 'De 3 a 6 días. Ganar músculo.', days: [
    day('Empuje', 'Press banca:4:8|Press de hombros mancuernas:3:10|Press inclinado mancuernas:3:10|Elevaciones laterales:4:15|Extensión de tríceps:3:12'),
    day('Tirón', 'Dominadas:4:8|Remo con barra:3:8|Remo en polea:3:12|Face pull:3:15|Curl con barra:3:10|Curl martillo:2:12'),
    day('Pierna', 'Sentadilla:4:8|Peso muerto rumano:3:10|Prensa de piernas:3:12|Curl femoral:3:12|Elevación de talones:4:15')] },
  { name: 'Torso y pierna', note: '4 días. Equilibrado.', days: [
    day('Torso fuerza', 'Press banca:4:5|Remo con barra:4:6|Press militar:3:6|Dominadas:3:6|Press cerrado:3:8'),
    day('Pierna fuerza', 'Sentadilla:4:5|Peso muerto rumano:3:6|Prensa de piernas:3:8|Elevación de talones:4:10'),
    day('Torso volumen', 'Press inclinado mancuernas:3:10|Jalón al pecho:3:12|Elevaciones laterales:4:15|Curl de bíceps:3:12|Extensión de tríceps:3:12'),
    day('Pierna volumen', 'Hip thrust:4:10|Sentadilla búlgara:3:10|Extensión de cuádriceps:3:15|Curl femoral:3:15|Rueda abdominal:3:10')] },
  { name: 'Fuerza 5×5', note: '3 días alternando A y B. Subir cargas.', days: [
    day('A', 'Sentadilla:5:5|Press banca:5:5|Remo con barra:5:5'),
    day('B', 'Sentadilla:5:5|Press militar:5:5|Peso muerto:1:5')] },
  { name: 'Fuerza para HYROX', note: '2 días. Piernas, empuje y agarre.', days: [
    day('Piernas', 'Sentadilla frontal:4:6|Sandbag lunges:4:20|Peso muerto rumano:3:8|Wall balls:4:20|Farmers carry:4:40'),
    day('Empuje y tirón', 'Sled push:6:1|Sled pull:6:1|Press militar:3:8|Remo con mancuerna:3:10|Burpee broad jumps:3:10')] },
  { name: 'Calistenia', note: '3 días. Solo tu cuerpo y una barra.', days: [
    day('Empuje', 'Flexiones:4:12|Fondos en banco:3:12|Flexiones pica:3:8|Plancha:3:45'),
    day('Tirón', 'Dominadas:4:6|Remo invertido:4:10|Superman:3:20|Hollow hold:3:30'),
    day('Pierna', 'Sentadilla al aire:4:20|Zancadas:3:12|Puente de glúteo:3:20|Elevación de talones a una pierna:3:15')] },
];

const circuit = (name, level, rounds, work, rest, moves) => ({ name, level, rounds, work, rest, moves: moves.split('|') });
export const CIRCUITS = [
  circuit('Quema total', 'Intenso', 4, 40, 20, 'Burpees|Sentadilla al aire|Flexiones|Escaladores|Zancadas alternas'),
  circuit('Calistenia básica', 'Suave', 3, 40, 30, 'Flexiones inclinadas|Sentadilla al aire|Puente de glúteo|Superman|Plancha'),
  circuit('Core en 10 minutos', 'Medio', 2, 40, 20, 'Plancha|Dead bug|Plancha lateral izquierda|Plancha lateral derecha|Russian twist|Hollow hold'),
  circuit('Piernas sin material', 'Medio', 4, 45, 15, 'Sentadilla con salto|Zancadas inversas|Puente de glúteo a una pierna|Sentadilla isométrica'),
  circuit('HYROX en casa', 'Intenso', 4, 60, 30, 'Burpees con salto largo|Zancadas caminando|Sentadilla y press con mochila|Escaladores|Paso del oso'),
];

// Valores aproximados por 100 g: [nombre, kcal, proteína, hidratos, grasa]
export const FOODS = [
  ['Pechuga de pollo', 165, 31, 0, 3.6], ['Pavo en lonchas', 104, 18, 3, 2], ['Ternera magra', 170, 26, 0, 7], ['Lomo de cerdo', 143, 26, 0, 3.5],
  ['Huevo (1 unidad ≈ 60 g)', 155, 13, 1.1, 11], ['Claras de huevo', 52, 11, 0.7, 0.2], ['Atún al natural', 116, 26, 0, 1], ['Salmón', 208, 20, 0, 13],
  ['Merluza', 90, 18, 0, 1.8], ['Leche semidesnatada', 46, 3.3, 4.8, 1.6], ['Yogur griego natural', 97, 9, 4, 5], ['Queso fresco batido 0 %', 46, 8, 3.5, 0.2],
  ['Queso curado', 400, 25, 1, 33], ['Proteína en polvo', 390, 78, 8, 6], ['Arroz cocido', 130, 2.7, 28, 0.3], ['Pasta cocida', 158, 5.8, 31, 0.9],
  ['Patata cocida', 87, 1.9, 20, 0.1], ['Boniato asado', 90, 2, 21, 0.2], ['Pan', 265, 9, 49, 3.2], ['Pan integral', 250, 12, 41, 3.5],
  ['Avena', 389, 17, 66, 7], ['Lentejas cocidas', 116, 9, 20, 0.4], ['Garbanzos cocidos', 164, 9, 27, 2.6], ['Plátano', 89, 1.1, 23, 0.3],
  ['Manzana', 52, 0.3, 14, 0.2], ['Naranja', 47, 0.9, 12, 0.1], ['Fresas', 32, 0.7, 7.7, 0.3], ['Aguacate', 160, 2, 9, 15],
  ['Tomate', 18, 0.9, 3.9, 0.2], ['Verdura (media)', 30, 2, 5, 0.3], ['Aceite de oliva', 884, 0, 0, 100], ['Almendras', 579, 21, 22, 50],
  ['Crema de cacahuete', 588, 25, 20, 50], ['Chocolate negro 85 %', 590, 10, 25, 46], ['Bebida isotónica', 24, 0, 6, 0], ['Cerveza', 43, 0.5, 3.6, 0],
];

// Picoteo y suplementos por unidad: [nombre, unidad, gramos por unidad, y por 100 g: kcal, proteína, hidratos, grasa].
// Cifras aproximadas: para un producto concreto manda su etiqueta.
export const EXTRAS = [
  ['Chocolatina', 'barrita', 45, 500, 6, 58, 27], ['Bombón', 'bombón', 12, 540, 6, 55, 33], ['Chocolate negro', 'onza', 10, 590, 10, 25, 46],
  ['Galleta', 'galleta', 8, 470, 6, 68, 19], ['Bollería', 'pieza', 70, 420, 7, 48, 22], ['Frutos secos', 'puñado', 30, 600, 18, 14, 52],
  ['Patatas de bolsa', 'bolsa pequeña', 40, 540, 6, 50, 34], ['Helado', 'bola', 60, 200, 3.5, 24, 11], ['Barrita de proteína', 'barrita', 55, 360, 35, 35, 12],
  ['Proteína en polvo', 'cazo', 30, 390, 78, 8, 6], ['Fruta', 'pieza', 150, 55, 0.5, 13, 0.2], ['Refresco', 'lata', 330, 42, 0, 10.6, 0],
  ['Cerveza', 'caña', 200, 43, 0.5, 3.6, 0], ['Vino', 'copa', 150, 83, 0.1, 2.6, 0], ['Café con leche', 'taza', 200, 35, 2.2, 3.3, 1.3],
];
/** Se apuntan para llevar la cuenta; no aportan calorías apreciables. */
export const SUPPLEMENTS = [['Magnesio', 'pastilla'], ['Creatina', 'toma'], ['Vitamina D', 'pastilla'], ['Omega 3', 'cápsula'], ['Multivitamínico', 'pastilla'], ['Otro suplemento', 'toma']];

/** Tramos de un circuito para la sesión guiada. */
export function circuitSteps({ rounds, work, rest, moves }) {
  const all = Array.from({ length: rounds }, () => moves).flat();
  return [{ label: 'Prepárate', seconds: 10 }, ...all.flatMap((m, i) => [
    { label: m, seconds: work, exercise: m },
    ...(i < all.length - 1 ? [{ label: `Descansa. Siguiente: ${all[i + 1]}`, seconds: rest }] : []),
  ])];
}

// Parecidos: para cambiar sobre la marcha por algo del mismo estilo.
const FAMILIES = [
  ['Flexiones', 'Flexiones inclinadas', 'Flexiones de rodillas', 'Flexiones declinadas', 'Flexiones diamante', 'Flexiones pica'],
  ['Sentadilla al aire', 'Sentadilla', 'Sentadilla goblet', 'Sentadilla isométrica', 'Sentadilla con salto', 'Sentadilla y press con mochila'],
  ['Zancadas alternas', 'Zancadas inversas', 'Zancadas caminando', 'Zancadas', 'Step-up'],
  ['Puente de glúteo', 'Puente de glúteo a una pierna', 'Hip thrust'],
  ['Burpees', 'Burpees sin salto', 'Burpees con salto largo', 'Burpee broad jumps', 'Escaladores', 'Paso del oso', 'Jumping jacks'],
  ['Plancha', 'Plancha lateral', 'Plancha lateral izquierda', 'Plancha lateral derecha', 'Hollow hold', 'Dead bug', 'Russian twist', 'Crunch'],
];

export function similar(name) {
  const family = FAMILIES.find((f) => f.includes(name));
  if (family) return family.filter((n) => n !== name);
  return EXERCISES.filter((e) => e.muscle === MUSCLE_OF[name] && e.name !== name).map((e) => e.name).slice(0, 6);
}

export const plainText = (t) => t.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

// En un crono, "sentadillas" a secas son sin barra.
const ALIAS = { sentadilla: 'Sentadilla al aire', sentadillas: 'Sentadilla al aire', flexion: 'Flexiones', zancada: 'Zancadas', dominada: 'Dominadas', burpee: 'Burpees' };

/** "10 burpees" -> { exercise: 'Burpees', count: 10 } */
export function parseMove(text) {
  let [, number, rest = ''] = /^\s*(?:(\d{1,3})(?:\s*[x×])?\s+)?(.*?)\s*$/.exec(text) ?? [];
  // "200 m remo" o "15 cal bici" no son repeticiones: se deja el texto entero.
  if (/^(m|km|metros|cal|calorías|s|seg|segundos|min|minutos|kg)\b/i.test(rest)) [number, rest] = [undefined, text.trim()];
  const known = ALIAS[plainText(rest)] ?? EXERCISES.find((e) => plainText(e.name) === plainText(rest))?.name;
  return { exercise: (known ?? rest.charAt(0).toUpperCase() + rest.slice(1)).slice(0, 80), count: number ? Number(number) : null };
}

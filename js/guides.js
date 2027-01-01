// Tutoriales de técnica. Las posturas son ángulos (ver figure.js). Los consejos son criterio habitual
// de entrenadores salvo los que enlazan un estudio en `ids`.
const FLOOR = ['line', { x1: 4, y1: 183, x2: 196, y2: 183 }];
const feet = (x) => ({ root: 'ankle', at: [x, 181], foot: 96 });
const from = (base, list) => list.map((p) => ({ ...base, ...p }));

const squat = from(feet(100), [{ shin: 2, thigh: -2, torso: 6, head: 6, grip: [2, 6], curve: 0 }, { shin: 33, thigh: -95, torso: 42, head: 28, grip: [2, 6], curve: 0 }]);
const dead = from(feet(105), [{ shin: 12, thigh: -72, torso: 64, head: 48, hand: [116, 160], curve: 0 }, { shin: 4, thigh: -42, torso: 48, head: 35, hand: [115, 130], curve: 0 },
  { shin: 2, thigh: -2, torso: -3, head: 0, hand: [104, 101], curve: 0 }]);
const lying = { root: 'hip', at: [118, 146], torso: 270, head: 270, thigh: 258, shin: 2, foot: 92 };
const bench = from(lying, [{ hand: [82, 138] }, { hand: [68, 92] }]);
const press = from(feet(100), [{ shin: 0, thigh: 0, torso: -2, head: -8, grip: [9, -3] }, { shin: 0, thigh: 0, torso: -2, head: -14, grip: [11, -30] }, { shin: 0, thigh: 0, torso: 0, head: 10, grip: [1, -53] }]);
const bent = { ...feet(96), shin: 15, thigh: -62, torso: 70, head: 72, curve: 0 };
const row = from(bent, [{ hand: [113, 156] }, { hand: [96, 121] }]);
const pull = from({ root: 'hip', hand: [100, 24] }, [{ at: [100, 127], torso: 0, head: 0, thigh: 5, shin: 55, foot: 130 }, { at: [90, 80], torso: -8, head: 5, thigh: 12, shin: 62, foot: 135 }]);
const pushBody = (a, head) => ({ root: 'ankle', at: [40, 168], foot: 180, shin: a, thigh: a, torso: a, head, hand: [168, 182] });
const push = [pushBody(72.6, 80), pushBody(80.6, 88), pushBody(88.7, 96)];
const lungeBase = { ...feet(125), ankle2At: [50, 170], foot2: 150, torso: 3, head: 3, grip: [2, 54] };
const lunge = from(lungeBase, [{ shin: -25, thigh: -25 }, { shin: 8, thigh: -88 }]);
const plank = { root: 'ankle', at: [30, 168], foot: 180, shin: 84, thigh: 84, torso: 84, head: 88, upper: 180, fore: 90 };

// Carrera: zancada completa. La pierna y el brazo del otro lado van media zancada por detrás.
const STRIDE = [ // [muslo, tibia, pie, brazo, antebrazo, altura de la cadera]
  [-22, -4, 82, 215, 125, 96], [-18, 22, 92, 185, 95, 99], [18, 34, 130, 140, 55, 95], [22, 85, 150, 135, 50, 90],
  [12, 85, 150, 140, 50, 96], [-8, 110, 170, 175, 85, 99], [-45, 50, 100, 215, 130, 95], [-38, 0, 85, 220, 130, 90]];
/** @param {(p: Record<string, any>, i: number) => Record<string, any>} [edit] */
const stride = (edit = (p) => p) => STRIDE.map(([thigh, shin, foot, upper, fore, y], i) => {
  const [t2, s2, f2, u2, a2] = STRIDE[(i + 4) % 8];
  return edit({ root: 'hip', at: [100, y], torso: 8, head: 8, thigh, shin, foot, upper, fore, thigh2: t2, shin2: s2, foot2: f2, upper2: u2, fore2: a2 }, i);
});

export const GUIDES = [
  { id: 'sentadilla', title: 'Sentadilla', exercises: ['Sentadilla', 'Sentadilla al aire', 'Sentadilla goblet', 'Sentadilla frontal'], view: 'De lado, a la altura de la cadera',
    frames: squat, wrong: [squat[0], { ...squat[1], torso: 64, thigh: -82, curve: 17, head: 46 }], plate: { r: 15, at: 'back', dx: -5, dy: 3 }, scene: [FLOOR],
    how: ['Pies al ancho de los hombros, puntas algo hacia fuera.', 'Coge aire y aprieta el abdomen antes de bajar.', 'Baja llevando la cadera atrás y las rodillas hacia las puntas.',
      'Baja todo lo que puedas sin redondear la espalda ni levantar los talones.', 'Sube empujando el suelo, con pecho y cadera a la vez.'],
    errors: ['El pecho se cae y la espalda se redondea (la figura gris).', 'Los talones se despegan.', 'Las rodillas se van hacia dentro (míralo de frente).'],
    check: ['La barra sube y baja casi en vertical, sobre la mitad del pie.', 'Abajo, la cadera llega a la altura de la rodilla o más.', 'La espalda mantiene la misma forma en todo el recorrido.'],
    notes: [['Que las rodillas pasen las puntas de los pies no es un error por sí mismo.', ['rodillas']], ['La sentadilla profunda es válida si la técnica está aprendida.', ['profundidad']]] },
  { id: 'peso-muerto', title: 'Peso muerto', exercises: ['Peso muerto', 'Peso muerto rumano'], view: 'De lado, a la altura de la cadera',
    frames: dead, wrong: [{ ...dead[0], curve: 12 }, { ...dead[1], thigh: -48, torso: 76, head: 62, curve: 14, hand: [116, 148] }, dead[2]], plate: { r: 21 }, scene: [FLOOR],
    how: ['Barra sobre la mitad del pie, casi tocando las espinillas.', 'Agarra por fuera de las piernas, hombros un poco por delante de la barra.', 'Espalda firme y sin holgura en la barra antes de tirar.',
      'Empuja el suelo y sube la barra pegada al cuerpo.', 'Termina de pie, sin echarte atrás.'],
    errors: ['La cadera sube antes que la barra.', 'La espalda se redondea (la figura gris).', 'La barra se separa de las piernas.'],
    check: ['La barra sube en línea casi recta.', 'Cadera y hombros suben a la vez hasta pasar las rodillas.', 'Al bajar, la cadera va atrás primero.'] },
  { id: 'press-banca', title: 'Press banca', exercises: ['Press banca', 'Press plano mancuernas', 'Press cerrado'], view: 'De lado, a la altura del banco',
    frames: bench, wrong: from({ ...lying, root: 'shoulder', at: [68, 146], torso: 252, thigh: 285, shin: 0 }, [{ hand: [82, 134] }, { hand: [68, 92] }]), plate: { r: 15 },
    scene: [['rect', { x: 46, y: 151, width: 90, height: 7, rx: 3 }], ['line', { x1: 60, y1: 158, x2: 60, y2: 183 }], ['line', { x1: 124, y1: 158, x2: 124, y2: 183 }], FLOOR],
    how: ['Ojos debajo de la barra, pies firmes en el suelo.', 'Junta las escápulas y mantenlas así.', 'Baja controlando hasta la parte baja del pecho.', 'Codos a unos 45–70 grados del tronco, no en cruz.',
      'Empuja hacia arriba y un poco hacia los hombros.'],
    errors: ['La cadera se despega del banco (la figura gris).', 'Rebotar la barra en el pecho.', 'Muñecas dobladas hacia atrás.'],
    check: ['La barra toca siempre el mismo punto.', 'Arriba queda sobre los hombros.', 'Cabeza, espalda alta y glúteos no se mueven.'],
    safety: 'Con peso cercano a tu máximo, entrena con alguien que te vigile o con barras de seguridad.' },
  { id: 'press-militar', title: 'Press militar', exercises: ['Press militar', 'Press de hombros mancuernas'], view: 'De lado, a la altura del hombro',
    frames: press, wrong: [{ ...press[0], torso: -18, thigh: 7, head: -22 }, { ...press[1], torso: -22, thigh: 9, head: -28 }, { ...press[2], torso: -18, thigh: 7, head: -8, grip: [12, -51] }], plate: { r: 13 }, scene: [FLOOR], box: '0 -24 200 214',
    how: ['Barra apoyada arriba del pecho, manos algo más abiertas que los hombros.', 'Aprieta glúteos y abdomen.', 'Aparta la cabeza, sube la barra recta y mete la cabeza al pasar.', 'Termina con la barra sobre la mitad del pie.'],
    errors: ['Arquear la espalda y echarte atrás (la figura gris).', 'Ayudarte con las piernas.', 'Acabar con la barra por delante de la cabeza.'],
    check: ['La barra sube casi en vertical.', 'Las costillas no se abren hacia arriba.'] },
  { id: 'remo', title: 'Remo con barra', exercises: ['Remo con barra', 'Remo con mancuerna'], view: 'De lado, a la altura de la cadera',
    frames: row, wrong: [{ ...row[0], curve: 12 }, { ...row[1], torso: 40, thigh: -42, head: 42, curve: 7, hand: [99, 101] }], plate: { r: 14 }, scene: [FLOOR],
    how: ['Flexiona la cadera hasta inclinar bien el tronco, rodillas algo dobladas.', 'Brazos estirados, espalda firme.', 'Tira llevando los codos atrás hasta el abdomen.', 'Baja controlando sin mover el tronco.'],
    errors: ['Levantar el tronco para coger impulso (la figura gris).', 'Redondear la espalda.'],
    check: ['El ángulo del tronco casi no cambia.', 'La barra toca entre el ombligo y el pecho.'] },
  { id: 'dominadas', title: 'Dominadas', exercises: ['Dominadas', 'Dominadas asistidas', 'Jalón al pecho'], view: 'De lado, con todo el cuerpo',
    box: '0 0 200 212', frames: pull, wrong: [{ ...pull[0], thigh: -25, shin: 30 }, { ...pull[1], at: [96, 100], torso: -18, thigh: -55, shin: 5 }], scene: [['circle', { cx: 100, cy: 24, r: 4 }], ['line', { x1: 100, y1: 20, x2: 100, y2: 2 }]],
    how: ['Cuélgate con los brazos estirados.', 'Baja los hombros (aléjalos de las orejas) y aprieta el abdomen.', 'Tira llevando los codos hacia las costillas hasta pasar la barbilla.', 'Baja despacio hasta estirar los brazos.'],
    errors: ['Medias repeticiones y balanceo de piernas (la figura gris).', 'Encoger los hombros al tirar.'],
    check: ['Abajo los brazos quedan estirados.', 'Arriba la barbilla supera la barra.'] },
  { id: 'flexiones', title: 'Flexiones', exercises: ['Flexiones', 'Flexiones inclinadas', 'Flexiones declinadas', 'Flexiones diamante'], view: 'De lado, a ras de suelo',
    frames: push, wrong: [{ ...push[0], shin: 80, thigh: 85, torso: 62 }, { ...push[1], shin: 86, thigh: 92, torso: 72 }, { ...push[2], shin: 92, thigh: 100, torso: 82 }], scene: [FLOOR],
    how: ['Manos algo más abiertas que los hombros.', 'Cuerpo en línea de la cabeza a los talones.', 'Baja el pecho hasta casi tocar el suelo.', 'Codos hacia atrás, no en cruz.'],
    errors: ['La cadera se hunde (la figura gris).', 'Bajar solo la cabeza.'],
    check: ['Hombros, cadera y tobillos siguen en línea.', 'El recorrido es completo en cada repetición.'] },
  { id: 'zancadas', title: 'Zancadas', exercises: ['Zancadas', 'Zancadas con mancuernas', 'Sentadilla búlgara', 'Sandbag lunges'], view: 'De lado, a la altura de la cadera',
    frames: lunge, wrong: [lunge[0], { ...lunge[1], shin: 30, thigh: -82, torso: 34, head: 30 }], plate: { r: 8 }, scene: [FLOOR],
    how: ['Da un paso largo y reparte el peso en los dos pies.', 'Baja en vertical hasta que la rodilla de atrás casi toque el suelo.', 'Rodilla delantera en la línea del pie.', 'Sube empujando con el talón y el medio pie de delante.'],
    errors: ['El tronco se vence hacia delante (la figura gris).', 'La rodilla delantera se va hacia dentro.'],
    check: ['El tronco se mantiene casi recto.', 'La cadera baja y sube en vertical.'] },
  { id: 'plancha', title: 'Plancha', exercises: ['Plancha'], view: 'De lado, a ras de suelo',
    frames: [plank], wrong: [{ ...plank, shin: 92, thigh: 98, torso: 65, head: 88 }], scene: [FLOOR],
    how: ['Codos debajo de los hombros.', 'Aprieta glúteos y abdomen.', 'Mira al suelo, cuello en línea con la espalda.', 'Respira sin perder la postura.'],
    errors: ['La cadera se hunde y carga la zona lumbar (la figura gris).', 'La cadera demasiado alta.'],
    check: ['Cabeza, espalda y piernas forman una línea.', 'Para cuando no puedas mantenerla.'] },
  { id: 'carrera', title: 'Técnica de carrera', exercises: ['Correr'], view: 'De lado, a la altura de la cadera, corriendo a tu ritmo normal', cycle: true, period: 1500,
    frames: stride(), wrong: stride((p, i) => (i === 0 ? { ...p, thigh: -38, shin: -30, foot: 68, at: [100, 99] } : i === 4 ? { ...p, thigh2: -38, shin2: -30, foot2: 68, at: [100, 99] } : p)), scene: [FLOOR],
    how: ['Mirada al frente y tronco un poco inclinado desde los tobillos.', 'Hombros sueltos, codos cerca de 90 grados, brazos adelante y atrás.', 'Apoya cerca de debajo de la cadera, sin estirar la pierna por delante.', 'Pasos ligeros y silenciosos.'],
    errors: ['Aterrizar con la pierna estirada muy por delante (la figura gris).', 'Rebotar mucho arriba y abajo.', 'Cruzar los brazos por delante del cuerpo.'],
    check: ['Al apoyar, la rodilla está algo doblada.', 'El pie cae cerca de la vertical de la cadera.', 'Cuenta tus pasos en 30 segundos y multiplica por 2: esa es tu cadencia.'],
    notes: [['Si te molestan rodillas o cadera, prueba a subir tu cadencia entre un 5 y un 10 %, poco a poco.', ['cadencia', 'rotula']]] },
];

export const guideFor = (exercise) => GUIDES.find((g) => g.exercises.includes(exercise));

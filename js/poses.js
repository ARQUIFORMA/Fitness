// Figuras del gesto de cada ejercicio (ángulos para figure.js). Muestran la forma del movimiento,
// no son una medida exacta de técnica. Los diez tutoriales completos (guides.js) se reutilizan.
import { GUIDES } from './guides.js';

const dir = (d) => [Math.sin((d * Math.PI) / 180), -Math.cos((d * Math.PI) / 180)];
const angle = (a, b) => (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI;

/** Muslo y tibia para que la pierna vaya de la cadera al tobillo, con la rodilla hacia delante. */
function leg(hip, ankle) {
  const d = Math.min(83.99, Math.max(2, Math.hypot(ankle[0] - hip[0], ankle[1] - hip[1])));
  const bend = (Math.acos(d / 84) * 180) / Math.PI;
  const k = dir(angle(hip, ankle) - bend);
  const knee = [hip[0] + k[0] * 42, hip[1] + k[1] * 42];
  return { thigh: angle(knee, hip), shin: angle(ankle, knee) };
}

const both = (upper, fore) => ({ upper, fore });
/** Postura con la cadera fija. `ankle`/`ankle2` colocan las piernas solas; si no, se dan thigh y shin. */
function P({ hip = [100, 97], ankle, ankle2, torso = 0, head = torso, foot = 96, hand, grip, upper, fore, thigh, shin, thigh2, shin2, foot2, upper2, fore2, curve }) {
  const a = ankle ? leg(hip, ankle) : { thigh: thigh ?? 0, shin: shin ?? 0 };
  const b = ankle2 ? leg(hip, ankle2) : thigh2 !== undefined ? { thigh: thigh2, shin: shin2 } : null;
  const arm = hand ? { hand } : grip ? { grip } : both(upper ?? 180, fore ?? 178);
  return { root: 'hip', at: hip, torso, head, foot, ...a, ...arm,
    ...(b && { thigh2: b.thigh, shin2: b.shin, foot2: foot2 ?? foot }),
    ...(upper2 !== undefined && { upper2, fore2 }), ...(curve !== undefined && { curve }) };
}

/** Que entre posturas cada ángulo gire por el camino corto. */
function unwrap(frames) {
  const out = [frames[0]];
  for (const f of frames.slice(1)) {
    const prev = out.at(-1);
    out.push(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' && k !== 'curve' && typeof prev[k] === 'number' ? prev[k] + ((((v - prev[k]) % 360) + 540) % 360) - 180 : v])));
  }
  return out;
}

const line = (x1, y1, x2, y2) => ['line', { x1, y1, x2, y2 }];
const box = (x, y, width, height) => ['rect', { x, y, width, height, rx: 2 }];
const dot = (cx, cy, r = 4) => ['circle', { cx, cy, r }];
const FLOOR = line(4, 183, 196, 183);
const BAR = [line(60, 24, 140, 24), dot(100, 24)];
const BENCH = [box(46, 151, 90, 7), line(60, 158, 60, 183), line(124, 158, 124, 183), FLOOR];
const TALL = '0 -22 200 222';

const F = (frames, extra = {}) => ({ frames: unwrap(frames), scene: [FLOOR], ...extra });

// Posturas que se repiten
const squat = (o = {}) => P({ hip: [80, 136], ankle: [100, 181], torso: 42, head: 28, ...o });
const lying = (o) => ({ root: 'hip', at: [118, 146], torso: 270, head: 270, thigh: 258, shin: 2, foot: 92, ...o });
const quad = (o) => ({ root: 'knee', at: [70, 178], shin: 90, thigh: 0, torso: 90, head: 90, foot: 270, ...o });
const body = (at, a, hand, o = {}) => ({ root: 'ankle', at, foot: 180, shin: a, thigh: a, torso: a, head: a + 6, hand, ...o });
/** Vista de frente: dos brazos y dos piernas, cada uno con su ángulo. */
const front = (arm, o = {}) => P({ thigh: 7, shin: 7, thigh2: -7, shin2: -7, foot: 250, foot2: 110, upper: arm[0], fore: arm[1], upper2: 360 - arm[0], fore2: 360 - arm[1], ...o });
const air = (o = {}) => P({ hip: [100, 88], ankle: [100, 171], foot: 140, ...o });

const walkStep = (near, far, arms) => P({ hip: [100, 99], torso: 3, thigh: near[0], shin: near[1], thigh2: far[0], shin2: far[1], ...arms });
const walk = (arms) => [
  walkStep([-24, -8], [18, 30], arms ? arms(1) : {}), walkStep([-2, 2], [-14, 40], arms ? arms(0) : {}),
  walkStep([18, 30], [-24, -8], arms ? arms(-1) : {}), walkStep([-14, 40], [-2, 2], arms ? arms(0) : {})];

const march = (hipY, high) => [
  P({ hip: [100, hipY], thigh: -high, shin: 8, thigh2: 2, shin2: 2, upper: 205, fore: 140, upper2: 130, fore2: 60 }),
  P({ hip: [100, hipY], thigh: 2, shin: 2, thigh2: -high, shin2: 8, upper: 130, fore: 60, upper2: 205, fore2: 140 })];

const crank = (a) => [100 + Math.sin((a * Math.PI) / 180) * 15, 158 - Math.cos((a * Math.PI) / 180) * 15];
const pedal = (a) => P({ hip: [78, 112], ankle: crank(a), ankle2: crank(a + 180), torso: 35, head: 25, hand: [134, 98] });

const burpeeDown = [
  { root: 'ankle', at: [100, 181], foot: 96, shin: 0, thigh: 0, torso: 0, head: 0, hand: [103, 101] },
  { root: 'ankle', at: [96, 181], foot: 96, shin: 35, thigh: -95, torso: 72, head: 70, hand: [150, 180] },
  { root: 'ankle', at: [30, 170], foot: 180, shin: 75, thigh: 75, torso: 75, head: 80, hand: [160, 182] },
  { root: 'ankle', at: [96, 181], foot: 96, shin: 35, thigh: -95, torso: 72, head: 70, hand: [150, 180] }];

const dl = (id) => GUIDES.find((g) => g.id === id);

export const FIGURES = {
  // Tutoriales completos
  sentadilla: dl('sentadilla'), 'peso-muerto': dl('peso-muerto'), 'press-banca': dl('press-banca'), 'press-militar': dl('press-militar'),
  remo: dl('remo'), dominadas: dl('dominadas'), flexiones: dl('flexiones'), zancadas: dl('zancadas'), plancha: dl('plancha'), carrera: dl('carrera'),

  // Pecho y empuje
  'press-inclinado': F([lying({ at: [118, 150], torso: 305, head: 310, hand: [92, 116] }), lying({ at: [118, 150], torso: 305, head: 310, hand: [84, 68] })],
    { plate: { r: 12 }, scene: [line(122, 160, 62, 118), line(96, 142, 96, 183), box(112, 156, 26, 6), FLOOR] }),
  'press-maquina': F([P({ hip: [75, 146], ankle: [118, 181], torso: -8, hand: [90, 102] }), P({ hip: [75, 146], ankle: [118, 181], torso: -8, hand: [119, 98] })],
    { plate: { r: 5 }, scene: [line(56, 92, 66, 150), box(58, 150, 36, 6), line(76, 156, 76, 183), FLOOR] }),
  'flexion-inclinada': F([body([40, 174], 55, [166, 150]), body([40, 174], 68, [166, 150])], { scene: [box(154, 153, 34, 30), FLOOR] }),
  'flexion-declinada': F([body([40, 138], 86, [172, 182]), body([40, 138], 99, [172, 182])], { scene: [box(18, 153, 40, 30), FLOOR] }),
  'flexion-pared': F([body([90, 181], 16, [176, 58], { foot: 96 }), body([90, 181], 28, [176, 62], { foot: 96 })], { scene: [line(180, 20, 180, 183), FLOOR] }),
  pica: F([P({ hip: [96, 112], ankle: [46, 178], torso: 115, head: 140, hand: [166, 182], foot: 130 }), P({ hip: [96, 112], ankle: [46, 178], torso: 138, head: 150, hand: [166, 182], foot: 130 })]),
  fondos: F([P({ hip: [100, 112], thigh: 8, shin: 62, hand: [104, 112], upper: undefined, foot: 140 }), P({ hip: [94, 134], torso: 18, head: 14, thigh: 10, shin: 64, hand: [104, 112], foot: 140 })],
    { scene: [line(84, 114, 128, 114), line(126, 114, 126, 183), FLOOR] }),
  'fondos-banco': F([P({ hip: [82, 138], ankle: [156, 181], torso: -5, head: 0, hand: [70, 146], foot: 45 }), P({ hip: [86, 166], ankle: [156, 181], torso: -8, head: -4, hand: [70, 146], foot: 45 })],
    { scene: [box(38, 147, 38, 7), line(46, 154, 46, 183), FLOOR] }),
  cruce: F([front([295, 305]), front([200, 150])], { front: true, scene: [line(12, 20, 12, 183), dot(14, 26), line(188, 20, 188, 183), dot(186, 26), FLOOR] }),
  pecdeck: F([front([268, 358]), front([208, 8])], { front: true, scene: [FLOOR] }),
  aperturas: F([front([265, 272]), front([342, 14])], { front: true, box: TALL, scene: [box(70, 152, 60, 7), FLOOR] }),

  // Espalda
  jalon: F([P({ hip: [90, 150], ankle: [132, 181], torso: -8, hand: [96, 50] }), P({ hip: [90, 150], ankle: [132, 181], torso: -14, head: -8, hand: [96, 104] })],
    { plate: { r: 6 }, scene: [box(74, 155, 36, 6), line(90, 161, 90, 183), dot(128, 136, 6), line(70, 12, 130, 12), FLOOR] }),
  'remo-sentado': F([P({ hip: [70, 150], ankle: [142, 162], torso: 8, hand: [125, 112], foot: 45 }), P({ hip: [70, 150], ankle: [142, 162], torso: -8, hand: [80, 122], foot: 45 })],
    { plate: { r: 5 }, scene: [box(52, 155, 40, 6), line(60, 161, 60, 183), line(150, 146, 156, 176), FLOOR] }),
  'remo-invertido': F([body([30, 176], 70, [142, 76], { head: 66, foot: 350 }), body([30, 176], 53, [142, 76], { head: 45, foot: 350 })],
    { scene: [dot(142, 76), line(142, 76, 168, 76), line(168, 76, 168, 183), FLOOR] }),
  'remo-banda': F([P({ ankle: [108, 181], torso: 3, upper: 98, fore: 92 }), P({ ankle: [108, 181], torso: -3, upper: 215, fore: 105 })], { scene: [line(186, 30, 186, 183), FLOOR] }),
  pullover: F([P({ hip: [90, 99], ankle: [102, 181], torso: 26, upper: 45, fore: 47 }), P({ hip: [90, 99], ankle: [102, 181], torso: 26, upper: 172, fore: 176 })],
    { scene: [line(186, 8, 186, 183), dot(184, 14), FLOOR] }),
  superman: F([P({ hip: [96, 176], torso: 90, head: 84, thigh: 90, shin: 90, foot: 250, upper: 88, fore: 90 }), P({ hip: [96, 176], torso: 72, head: 62, thigh: 108, shin: 112, foot: 272, upper: 68, fore: 66 })], { box: '-20 0 240 200' }),

  // Hombro y brazos
  laterales: { ...F([front([186, 182]), front([268, 266])], { front: true }), wrong: unwrap([front([186, 182]), front([318, 325])]) },
  frontales: F([P({ ankle: [100, 181], upper: 178, fore: 176 }), P({ ankle: [100, 181], upper: 90, fore: 90 })], { plate: { r: 8 } }),
  'face-pull': F([P({ ankle: [100, 181], torso: -4, upper: 95, fore: 92 }), P({ ankle: [100, 181], torso: -6, upper: 268, fore: 30 })], { scene: [line(188, 20, 188, 183), dot(186, 46), FLOOR] }),
  curl: { ...F([P({ ankle: [100, 181], upper: 178, fore: 168 }), P({ ankle: [100, 181], upper: 172, fore: 28 })], { plate: { r: 8 } }),
    wrong: unwrap([P({ ankle: [100, 181], torso: 4, upper: 178, fore: 168 }), P({ hip: [108, 98], ankle: [100, 181], torso: -18, head: -20, upper: 145, fore: 20 })]) },
  triceps: F([P({ ankle: [100, 181], torso: 8, upper: 174, fore: 55 }), P({ ankle: [100, 181], torso: 8, upper: 176, fore: 172 })], { plate: { r: 5 }, scene: [line(150, 10, 150, 183), dot(146, 22), FLOOR] }),
  'sobre-cabeza': F([P({ ankle: [100, 181], upper: 8, fore: 250 }), P({ ankle: [100, 181], upper: 6, fore: 2 })], { plate: { r: 8 }, box: TALL }),
  frances: F([lying({ upper: 352, fore: 262 }), lying({ upper: 355, fore: 356 })], { plate: { r: 10 }, scene: BENCH }),
  patada: F([P({ hip: [86, 102], ankle: [100, 181], torso: 70, head: 62, upper: 262, fore: 178 }), P({ hip: [86, 102], ankle: [100, 181], torso: 70, head: 62, upper: 262, fore: 266 })], { plate: { r: 7 } }),

  // Pierna
  'sentadilla-libre': { ...F([P({ ankle: [100, 181], upper: 170, fore: 165 }), squat({ upper: 95, fore: 90 })]),
    wrong: unwrap([P({ ankle: [100, 181], upper: 170, fore: 165, curve: 0 }), squat({ torso: 66, head: 48, upper: 110, fore: 100, curve: 17 })]) },
  isometrica: F([squat({ hip: [78, 132], torso: 35, upper: 92, fore: 90 })]),
  goblet: F([P({ ankle: [100, 181], grip: [15, 14] }), squat({ torso: 30, head: 18, grip: [15, 12] })], { plate: { r: 9 } }),
  frontal: F([P({ ankle: [100, 181], grip: [11, 1] }), squat({ hip: [82, 138], torso: 26, head: 12, grip: [11, 1] })], { plate: { r: 13 } }),
  prensa: F([P({ hip: [72, 150], ankle: [110, 118], torso: -52, head: -40, foot: 320, hand: [82, 154] }), P({ hip: [72, 150], ankle: [128, 94], torso: -52, head: -40, foot: 320, hand: [82, 154] })],
    { scene: [line(78, 162, 30, 124), box(66, 157, 30, 6), line(96, 132, 150, 78), FLOOR] }),
  extension: F([P({ hip: [80, 132], ankle: [122, 174], torso: -6, foot: 100, hand: [80, 138] }), P({ hip: [80, 132], ankle: [163, 132], torso: -6, foot: 40, hand: [80, 138] })],
    { scene: [box(62, 139, 50, 6), line(64, 145, 64, 183), line(66, 92, 72, 139), FLOOR] }),
  'curl-femoral': F([P({ hip: [96, 132], torso: 92, head: 80, thigh: 90, shin: 90, foot: 220, upper: 168, fore: 95 }), P({ hip: [96, 132], torso: 92, head: 80, thigh: 90, shin: 190, foot: 300, upper: 168, fore: 95 })],
    { scene: [box(48, 137, 110, 7), line(62, 144, 62, 183), line(146, 144, 146, 183), FLOOR] }),
  nordico: F([{ root: 'knee', at: [90, 178], shin: 90, thigh: 0, torso: 0, head: 0, foot: 270, hand: [106, 122] }, { root: 'knee', at: [90, 178], shin: 90, thigh: 60, torso: 62, head: 58, foot: 270, hand: [176, 178] }],
    { scene: [dot(50, 168, 6), FLOOR] }),
  rumano: F([P({ ankle: [100, 181], hand: [106, 101] }), P({ hip: [80, 104], ankle: [100, 181], torso: 72, head: 62, hand: [118, 146] })], { plate: { r: 14 } }),
  'buenos-dias': F([P({ ankle: [100, 181], grip: [2, 6] }), P({ hip: [78, 104], ankle: [100, 181], torso: 74, head: 66, grip: [2, 6] })], { plate: { r: 13, at: 'back', dx: -3, dy: 2 } }),
  swing: F([P({ hip: [80, 116], ankle: [100, 181], torso: 62, head: 45, hand: [92, 146] }), P({ ankle: [100, 181], torso: -4, head: 0, hand: [152, 48] })], { plate: { r: 10 }, period: 2200 }),
  'hip-thrust': F([P({ hip: [104, 166], ankle: [140, 181], torso: 296, head: 290, hand: [104, 160] }), P({ hip: [100, 140], ankle: [140, 181], torso: 270, head: 280, hand: [100, 134] })],
    { plate: { r: 13 }, scene: [box(24, 144, 36, 8), line(32, 152, 32, 183), FLOOR] }),
  puente: F([P({ hip: [100, 177], ankle: [140, 181], torso: 269, head: 270, hand: [100, 180] }), P({ hip: [94, 150], ankle: [140, 181], torso: 240, head: 262, hand: [100, 180] })]),
  'puente-una': F([P({ hip: [100, 177], ankle: [140, 181], ankle2: [174, 150], torso: 269, head: 270, hand: [100, 180] }), P({ hip: [94, 150], ankle: [140, 181], ankle2: [168, 118], torso: 240, head: 262, hand: [100, 180] })]),
  'patada-gluteo': F([P({ hip: [88, 100], torso: 38, head: 30, thigh: -6, shin: 2, thigh2: -2, shin2: 2, hand: [146, 92] }), P({ hip: [88, 100], torso: 38, head: 30, thigh: 48, shin: 62, thigh2: -2, shin2: 2, hand: [146, 92] })],
    { scene: [line(148, 20, 148, 183), FLOOR] }),
  abduccion: F([front([178, 176], { hip: [100, 108], thigh: 10, shin: 2, thigh2: -10, shin2: -2 }), front([178, 176], { hip: [100, 108], thigh: 60, shin: 0, thigh2: -60, shin2: 0 })],
    { front: true, scene: [box(76, 114, 48, 6), FLOOR] }),
  gemelo: F([P({ ankle: [100, 181] }), P({ hip: [103, 88], ankle: [103, 172], foot: 130 })], { period: 2400 }),
  'gemelo-sentado': F([P({ hip: [80, 139], ankle: [122, 181], hand: [118, 134] }), P({ hip: [80, 139], ankle: [120, 173], foot: 127, hand: [118, 128] })],
    { plate: { r: 8 }, scene: [box(62, 144, 36, 6), line(70, 150, 70, 183), FLOOR], period: 2400 }),
  bulgara: F([{ root: 'ankle', at: [126, 181], foot: 96, ankle2At: [52, 146], foot2: 240, shin: -20, thigh: -20, torso: 4, head: 4, grip: [2, 54] }, { root: 'ankle', at: [126, 181], foot: 96, ankle2At: [52, 146], foot2: 240, shin: 14, thigh: -80, torso: 14, head: 10, grip: [2, 54] }],
    { plate: { r: 8 }, scene: [box(32, 151, 36, 7), line(40, 158, 40, 183), FLOOR] }),
  'step-up': F([P({ hip: [106, 100], ankle: [132, 149], ankle2: [96, 181], torso: 12, head: 8 }), P({ hip: [132, 66], ankle: [132, 149], ankle2: [126, 148], torso: 2, head: 0 })],
    { scene: [box(114, 152, 60, 31), FLOOR], box: TALL }),
  pistol: F([P({ hip: [100, 97], ankle: [100, 181], thigh2: -18, shin2: -18, upper: 95, fore: 92 }), P({ hip: [76, 140], ankle: [100, 181], thigh2: -92, shin2: -92, torso: 45, head: 30, upper: 95, fore: 92 })]),

  // Core
  'plancha-lateral': F([body([30, 178], 76, [186, 176], { foot: 96, hand: undefined, upper: 180, fore: 90, upper2: 2, fore2: 2 })], { front: true }),
  'piernas-colgado': F([P({ hip: [100, 127], thigh: 0, shin: 0, foot: 130, hand: [100, 24] }), P({ hip: [100, 127], torso: -6, thigh: -96, shin: -22, foot: 120, hand: [100, 24] })], { scene: BAR, box: '0 0 200 220' }),
  rueda: F([quad({ thigh: 8, torso: 72, head: 74, hand: [124, 172] }), quad({ thigh: 48, torso: 84, head: 86, hand: [180, 174] })], { plate: { r: 9 } }),
  'crunch-polea': F([quad({ at: [100, 178], torso: 25, head: 35, hand: [132, 84] }), quad({ at: [100, 178], torso: 82, head: 112, hand: [160, 142] })], { scene: [line(178, 6, 178, 183), dot(170, 10), FLOOR] }),
  crunch: F([P({ hip: [100, 176], torso: 270, head: 270, ankle: [150, 181], grip: [10, -4] }), P({ hip: [100, 176], torso: 304, head: 320, ankle: [150, 181], grip: [10, 4] })]),
  situp: F([P({ hip: [100, 176], torso: 270, head: 270, ankle: [150, 181], grip: [10, -4] }), P({ hip: [100, 176], torso: 350, head: 0, ankle: [150, 181], grip: [12, 10] })]),
  'dead-bug': F([P({ hip: [100, 176], torso: 270, head: 270, thigh: 180, shin: 270, foot: 0, upper: 0, fore: 0, thigh2: 180, shin2: 270, upper2: 0, fore2: 0 }),
    P({ hip: [100, 176], torso: 270, head: 270, thigh: 254, shin: 262, foot: 0, upper: 0, fore: 0, thigh2: 180, shin2: 270, upper2: 282, fore2: 278 })]),
  'giro-ruso': F([front([230, 230], { hip: [100, 160], thigh: 135, shin: 0, thigh2: -135, shin2: 0, upper2: 230, fore2: 230 }), front([130, 130], { hip: [100, 160], thigh: 135, shin: 0, thigh2: -135, shin2: 0, upper2: 130, fore2: 130 })],
    { front: true, plate: { r: 8 }, period: 2400 }),
  pallof: F([P({ ankle: [100, 181], grip: [15, 16] }), P({ ankle: [100, 181], grip: [52, 6] })], { plate: { r: 5 } }),
  hollow: F([P({ hip: [110, 172], torso: 284, head: 298, thigh: 256, shin: 256, foot: 256, upper: 290, fore: 290 })], { box: '-12 0 224 200' }),
  oso: F([P({ hip: [76, 128], ankle: [52, 178], ankle2: [76, 178], torso: 100, head: 94, hand: [132, 180], upper2: 150, fore2: 178, foot: 130 }),
    P({ hip: [80, 128], ankle: [80, 178], ankle2: [56, 178], torso: 100, head: 94, hand: [146, 180], upper2: 190, fore2: 178, foot: 130 })], { period: 2000 }),
  escaladores: F([P({ hip: [96, 140], ankle: [22, 176], ankle2: [100, 178], torso: 76, head: 80, hand: [146, 181], foot: 140 }),
    P({ hip: [96, 140], ankle: [100, 178], ankle2: [22, 176], torso: 76, head: 80, hand: [146, 181], foot: 140 })], { period: 1100 }),

  // Cuerpo entero y HYROX
  burpee: F([...burpeeDown, { root: 'ankle', at: [100, 172], foot: 140, shin: 0, thigh: 0, torso: 0, head: 0, hand: [104, -14] }], { box: TALL, cycle: true, period: 3600 }),
  'burpee-salto': F([...burpeeDown, { root: 'ankle', at: [132, 162], foot: 120, shin: 24, thigh: -30, torso: 22, head: 14, hand: [196, 40] }, { root: 'ankle', at: [160, 181], foot: 96, shin: 34, thigh: -80, torso: 40, head: 28, hand: [200, 100] }],
    { box: TALL, period: 4600 }),
  'salto-largo': F([P({ hip: [34, 134], ankle: [50, 181], torso: 48, head: 35, hand: [8, 118] }), P({ hip: [96, 106], ankle: [84, 176], torso: 30, head: 20, hand: [148, 40], foot: 130 }), P({ hip: [134, 134], ankle: [152, 181], torso: 40, head: 28, hand: [186, 104] })], { period: 3000 }),
  'wall-ball': F([squat({ hip: [82, 138], torso: 24, head: 10, grip: [15, 8] }), P({ ankle: [100, 181], grip: [12, -50] })], { plate: { r: 11 }, box: TALL, scene: [line(176, -20, 176, 183), dot(170, -2, 7), FLOOR] }),
  thruster: F([squat({ hip: [82, 138], torso: 24, head: 10, grip: [11, 2] }), P({ ankle: [100, 181], grip: [5, -52] })], { plate: { r: 13 }, box: TALL }),
  'paso-granjero': F(walk(), { plate: { r: 9 }, cycle: true, period: 1700 }),
  'trineo-empujar': F([P({ hip: [84, 118], ankle: [46, 178], ankle2: [104, 181], torso: 56, head: 52, hand: [166, 104], foot: 120 }), P({ hip: [84, 118], ankle: [104, 181], ankle2: [46, 178], torso: 56, head: 52, hand: [166, 104], foot: 120 })],
    { scene: [box(168, 108, 26, 72), line(172, 100, 172, 108), FLOOR], period: 1600 }),
  'trineo-tirar': F([P({ hip: [78, 112], ankle: [104, 181], ankle2: [80, 181], torso: -8, hand: [132, 100] }), P({ hip: [70, 116], ankle: [104, 181], ankle2: [80, 181], torso: -20, head: -12, hand: [82, 108] })],
    { scene: [box(166, 166, 28, 14), line(130, 120, 166, 170), FLOOR], period: 2200 }),
  skierg: F([P({ ankle: [100, 181], upper: 20, fore: 12 }), P({ hip: [82, 110], ankle: [100, 181], torso: 56, head: 48, upper: 196, fore: 208 })], { box: TALL, scene: [line(164, -16, 164, 183), dot(158, -6), FLOOR], period: 2400 }),
  remoergo: F([P({ hip: [122, 160], ankle: [160, 156], torso: 20, head: 14, hand: [178, 128], foot: 45 }), P({ hip: [82, 160], ankle: [160, 156], torso: -24, head: -16, hand: [92, 132], foot: 45 })],
    { plate: { r: 5 }, scene: [line(60, 170, 176, 170), dot(184, 142, 13), line(184, 155, 184, 183), FLOOR], period: 2600 }),

  // Saltos
  tobilleo: F([P({ ankle: [100, 181], upper: 170, fore: 75 }), P({ hip: [100, 82], ankle: [100, 166], foot: 140, upper: 170, fore: 75 })], { period: 800 }),
  cajon: F([P({ hip: [54, 140], ankle: [72, 181], torso: 46, head: 34, hand: [22, 130] }), P({ hip: [100, 80], ankle: [98, 128], torso: 25, head: 18, hand: [146, 40], foot: 120 }), P({ hip: [122, 112], ankle: [140, 147], torso: 38, head: 26, hand: [168, 84] })],
    { box: TALL, scene: [box(114, 150, 66, 33), FLOOR], period: 3000 }),
  'desde-cajon': F([P({ hip: [50, 64], ankle: [58, 148], upper: 175, fore: 170 }), P({ hip: [96, 132], ankle: [112, 181], torso: 36, head: 24, upper: 232, fore: 240 }), P({ hip: [114, 78], ankle: [114, 161], foot: 140, upper: 20, fore: 10 })],
    { box: TALL, scene: [box(22, 151, 52, 32), FLOOR], period: 3000 }),
  'salto-vertical': F([squat({ hip: [82, 140], torso: 45, upper: 215, fore: 220 }), air({ upper: 12, fore: 6 }), squat({ upper: 95, fore: 90 })], { box: TALL, period: 2800 }),
  'salto-rodillas': F([squat({ upper: 215, fore: 220 }), P({ hip: [100, 88], ankle: [90, 126], torso: 12, head: 8, foot: 120, upper: 100, fore: 60 }), squat({ upper: 95, fore: 90 })], { box: TALL, period: 2600 }),
  'salto-una': F([P({ hip: [86, 128], ankle: [100, 181], ankle2: [58, 156], torso: 30, head: 20, upper: 215, fore: 200 }), P({ hip: [100, 82], ankle: [100, 165], ankle2: [68, 130], torso: 6, foot: 140, upper: 40, fore: 30 })], { box: TALL, period: 1800 }),
  'salto-lateral': F([front([235, 240], { hip: [68, 112], thigh: 12, shin: -6, thigh2: -30, shin2: 70 }), front([200, 200], { hip: [100, 92], thigh: 20, shin: 20, thigh2: -20, shin2: -20 }), front([125, 120], { hip: [132, 112], thigh: 30, shin: -70, thigh2: -12, shin2: 6 })],
    { front: true, period: 2200 }),

  // Cardio y calentamiento
  caminar: F(walk((k) => ({ upper: 180 - k * 22, fore: 165 - k * 25, upper2: 180 + k * 22, fore2: 165 + k * 25 })), { cycle: true, period: 1700 }),
  marcha: F(march(97, 88), { cycle: false, period: 1200 }),
  talones: F([P({ hip: [100, 97], thigh: 8, shin: 150, thigh2: 0, shin2: 0, upper: 200, fore: 130, upper2: 150, fore2: 80, foot: 200, foot2: 96 }), P({ hip: [100, 97], thigh: 0, shin: 0, thigh2: 8, shin2: 150, upper: 150, fore: 80, upper2: 200, fore2: 130, foot: 96, foot2: 200 })], { period: 1000 }),
  bici: F([pedal(0), pedal(90), pedal(180), pedal(270)], { cycle: true, period: 1600, scene: [dot(100, 158, 3), line(100, 158, 78, 118), line(68, 118, 90, 118), line(100, 158, 138, 100), line(130, 96, 146, 96), ['circle', { cx: 100, cy: 158, r: 22, fill: 'none' }], FLOOR] }),
  'balanceo-pierna': F([P({ thigh: 38, shin: 52, thigh2: 0, shin2: 0, hand: [140, 74] }), P({ thigh: -70, shin: -56, thigh2: 0, shin2: 0, hand: [140, 74] })], { scene: [line(142, 30, 142, 183), FLOOR], period: 1800 }),
  'balanceo-lado': F([front([260, 262], { thigh: 46, shin: 46, thigh2: -3, shin2: -3 }), front([260, 262], { thigh: -30, shin: -30, thigh2: -3, shin2: -3 })], { front: true, period: 1800 }),
  tobillo: F([P({ thigh: -55, shin: 8, thigh2: 0, shin2: 0, foot: 60, foot2: 96, hand: [140, 74] }), P({ thigh: -55, shin: 8, thigh2: 0, shin2: 0, foot: 155, foot2: 96, hand: [140, 74] })], { scene: [line(142, 30, 142, 183), FLOOR], period: 1400 }),
  circulos: F([front([254, 262]), front([270, 282]), front([286, 278]), front([270, 258])], { front: true, cycle: true, period: 1400 }),
  cruzar: F([front([278, 284]), front([160, 105])], { front: true, period: 1600 }),
  'gato-camello': F([quad({ hand: [121, 180], curve: 20, head: 128 }), quad({ hand: [121, 180], curve: -16, head: 55 })], { period: 4200 }),
  jacks: F([front([188, 184], { thigh: 3, shin: 3, thigh2: -3, shin2: -3 }), front([335, 352], { hip: [100, 99], thigh: 20, shin: 20, thigh2: -20, shin2: -20 })], { front: true, box: TALL, period: 1200 }),
  'paso-lado': F([front([184, 182], { thigh: 3, shin: 3, thigh2: -3, shin2: -3 }), front([270, 270], { hip: [86, 100], thigh: 24, shin: 24, thigh2: -8, shin2: -8 })], { front: true, period: 1600 }),
  boxeo: F([P({ hip: [100, 100], thigh: -20, shin: 2, thigh2: 16, shin2: 28, torso: 8, upper: 140, fore: 30, upper2: 120, fore2: 30 }), P({ hip: [103, 100], thigh: -20, shin: 2, thigh2: 16, shin2: 28, torso: 12, upper: 92, fore: 90, upper2: 120, fore2: 30 })], { period: 700 }),
  equilibrio: F([P({ hip: [100, 99], ankle: [102, 181], thigh2: 10, shin2: 105, upper: 165, fore: 150 })]),
  'una-pierna': F([P({ hip: [72, 140], ankle: [112, 181], ankle2: [148, 162], torso: 34, head: 24, upper: 95, fore: 92 }), P({ hip: [108, 98], ankle: [112, 181], thigh2: -28, shin2: -28, torso: 4, upper: 95, fore: 92 })],
    { scene: [box(54, 145, 32, 6), line(60, 151, 60, 183), line(56, 108, 56, 145), FLOOR] }),
};

// Estudios consultados. Solo entran referencias comprobadas; cada resumen está escrito con palabras propias.
import { h, sheet } from './ui.js';

const PM = 'https://pubmed.ncbi.nlm.nih.gov/';
const PMC = 'https://pmc.ncbi.nlm.nih.gov/articles/';

export const SOURCES = {
  acsm2026: ['ACSM, posicionamiento de fuerza, 2026', 'https://acsm.org/resistance-training-guidelines-update/',
    'Fuerza: cargas cercanas al 80 % del máximo. Músculo: unas 10 series semanales por grupo. Potencia: 30–70 % movido rápido. Cada músculo al menos 2 veces por semana. Llegar al fallo no es imprescindible.'],
  acsm2009: ['ACSM, posicionamiento, 2009', `${PM}19204579/`, 'Si haces 1 o 2 repeticiones más de las previstas, sube la carga entre un 2 y un 10 %.'],
  periodizacion: ['Williams y col., Sports Medicine, 2017', `${PM}28497285/`, 'Planificar cambios de carga a lo largo de las semanas da más fuerza que hacer siempre lo mismo.'],
  variacion: ['Kassiano y col., J Strength Cond Res, 2022', `${PM}35438660/`, 'Variar ejercicios con orden puede ayudar; cambiarlos al azar y muy a menudo puede frenar el progreso.'],
  oms2020: ['OMS, directrices de actividad física, 2020', `${PMC}PMC7719906/`, 'Cada semana, 150 a 300 minutos moderados o 75 a 150 intensos, y fuerza 2 días o más.'],
  infeccion: ['Consenso del COI sobre infecciones respiratorias, 2022', 'https://doi.org/10.1136/bjsports-2022-105759', 'Con fiebre, dolor en el pecho, falta de aire o mucho cansancio no se entrena sin consultar. Si es leve, se vuelve probando al 60–70 %.'],
  volumen: ['Schoenfeld y col., J Sports Sci, 2017', `${PM}27433992/`, 'Más series semanales por músculo se asocian a más crecimiento.'],
  cargas: ['Schoenfeld y col., J Strength Cond Res, 2017', `${PM}28834797/`, 'Las cargas altas mejoran más la fuerza máxima; el músculo crece parecido con cargas altas o bajas.'],
  nsca: ['Zonas de la NSCA (resumen del HPRC)', 'https://hprc-online.org/articles/what-is-a-one-rep-max', 'Fuerza: 4–6 repeticiones al 85 % o más. Músculo: 6–12 al 67–85 %. Resistencia: 12 o más por debajo del 67 %.'],
  descanso: ['Schoenfeld y col., J Strength Cond Res, 2016', `${PM}26605807/`, 'En hombres entrenados, descansar 3 minutos dio más fuerza y músculo que descansar 1.'],
  fallo: ['Robinson y col., Sports Medicine, 2024', 'https://rke.abertay.ac.uk/en/publications/exploring-the-dose-response-relationship-between-estimated-resist/',
    'Acercarse al fallo favorece el crecimiento muscular; para la fuerza influye mucho menos.'],
  maximo: ['Mayhew y col., 2008', `${PM}18714230/`, 'Las fórmulas que estiman tu máximo aciertan más con series de menos de 10 repeticiones.'],
  intervalos: ['Metaanálisis de intervalos, J Sci Med Sport, 2019', `${PM}30733142/`, 'Para el VO2máx rinden más los intervalos de 2 minutos o más, con 15 minutos intensos o más y varias semanas seguidas.'],
  hiit: ['Milanović y col., Sports Medicine, 2015', 'https://link.springer.com/10.1007/s40279-015-0365-0', 'Rodar y hacer intervalos mejoran el VO2máx; los intervalos, algo más.'],
  intensidad: ['Stöggl y Sperlich, 2015', `${PMC}PMC4621419/`, 'Los fondistas de élite hacen en torno al 80 % de su volumen a intensidad suave.'],
  polarizado: ['Oliveira y col., Sports Medicine, 2024', `${PMC}PMC11329428`, 'Mucho suave y poco muy fuerte solo superó a otros repartos en VO2máx, no en todo.'],
  fuerzaCorrer: ['Metaanálisis en corredores, Sports Medicine, 2024', `${PMC}PMC11258194`, 'La fuerza con cargas altas (80 % o más) mejora las marcas de carrera; combinar métodos, todavía más.'],
  economia: ['Metaanálisis de economía de carrera, Sports Medicine, 2024', `${PMC}PMC11052887`, 'Cargas altas, saltos o la combinación de ambos hacen que gastes menos energía al correr.'],
  nadar: ['Scott, Burden y Dekerle, J Hum Kinet, 2023', `${PMC}PMC10875687/`, 'Un 200 y un 400 a tope dan un ritmo crítico de nado repetible, algo optimista frente a pruebas más largas.'],
  hyrox: ['Brandt y col., Front Physiol, 2025', `${PMC}PMC11994925/`, 'En HYROX se tarda más corriendo que en las estaciones; más VO2máx y más entrenamiento de resistencia van con mejores tiempos.'],
  profundidad: ['Hartmann y col., Sports Medicine, 2013', `${PM}23821469/`, 'Con la técnica aprendida y carga progresiva, la sentadilla profunda no daña unas rodillas sanas.'],
  rodillas: ['Fry y col., J Strength Cond Res, 2003', `${PM}14636100/`, 'Impedir que las rodillas pasen las puntas alivia algo la rodilla, pero dispara la carga en cadera y espalda.'],
  cadencia: ['Heiderscheit y col., Med Sci Sports Exerc, 2011', `${PM}20581720/`, 'Subir la cadencia entre un 5 y un 10 % reduce lo que absorben rodilla y cadera en cada paso.'],
  rotula: ['Lenhart y col., Med Sci Sports Exerc, 2014', `${PM}23917470/`, 'Con un 10 % más de cadencia, la fuerza sobre la rótula bajó alrededor de un 14 %.'],
  grasa: ['Hodgdon y Beckett, Naval Health Research Center, 1984', 'https://apps.dtic.mil/sti/tr/pdf/ADA143890.pdf', 'Ecuaciones de la Marina de EE. UU. para estimar la grasa con perímetros y altura. Dan una cifra orientativa.'],
  grasaPeso: ['Deurenberg y col., Br J Nutr, 1991', `${PM}2043597/`, 'Estima la grasa de un adulto con su índice de masa corporal, edad y sexo, con un error típico de unos 4 puntos.'],
  davies: ['Davies, Riemann y Manske, Int J Sports Phys Ther, 2015', `${PMC}PMC4637913/`, 'Antes de saltar: sin dolor ni hinchazón, buen equilibrio y una base de fuerza. Al empezar, de 80 a 100 apoyos por sesión, y 48–72 h entre sesiones intensas.'],
  simetria: ['Grindem y col., Br J Sports Med, 2016', `${PMC}PMC4912389`, 'Tras operarse del cruzado, volver con la pierna operada por encima del 90 % de la sana se asoció a muchas menos lesiones nuevas.'],
  dolor: ['Silbernagel y col., J Athl Train, 2020', `${PMC}PMC7249277`, 'Estudiado en tendón de Aquiles: un dolor leve al entrenar es asumible si al día siguiente ha vuelto a lo normal.'],
  marines: ['Marine Corps Order 6100.13A (tablas reproducidas por MilitaryPTCalc)', 'https://militaryptcalc.com/usmc/pft-standards/',
    'Mínimos y máximos por edad y sexo en dominadas, flexiones en 2 minutos, plancha y 3 millas.'],
  flexiones: ['CSEP-PATH, protocolo de flexiones (ficha de ACE)', 'https://www.acefitness.org/images/webcontent/assets/certification/ace-answers/forms/pt/36_Push-up_Assessment_Protocol.pdf', 'Categorías por edad y sexo según las flexiones seguidas.'],
  plancha: ['Strand y col., 2014', `${PMC}PMC4096102`, 'Tiempos de plancha de universitarios, ordenados por percentiles.'],
  vo2: ['Kaminsky y col., registro FRIEND, 2015', `${PMC}PMC4919021`, 'Valores de referencia de VO2máx en cinta por edad y sexo.'],
  cooper: ['Cooper Institute, test de 12 minutos', 'https://www.cooperinstitute.org/blog/50-years-of-the-cooper-12-minute-run', 'La distancia recorrida en 12 minutos sirve para estimar el VO2máx.'],
  calentar: ['Fradkin y col., J Strength Cond Res, 2010', `${PM}19996770/`, 'Revisión de 32 estudios: calentar moviéndose mejoró el rendimiento en el 79 % de las pruebas medidas.'],
  generalEspecifico: ['Abad y col., J Strength Cond Res, 2011', `${PM}21544000/`, 'En 13 personas entrenadas, sumar bici suave a las series ligeras mejoró su máximo en prensa de piernas.'],
  estirar: ['Behm y col., Appl Physiol Nutr Metab, 2016', `${PM}26642915/`, 'Estirar quieto 60 segundos o más por músculo resta algo de rendimiento justo después; estirar en movimiento ayuda un poco.'],
  torso: ['McCrary y col., Br J Sports Med, 2015', `${PM}25694615/`, 'Para brazos y tronco, calentar en movimiento y con bastante carga mejora fuerza y potencia.'],
  once: ['Thorborg y col., Br J Sports Med, 2017', `${PM}28087568/`, 'En futbolistas, calentar con fuerza, equilibrio y saltos (programa FIFA 11+) redujo las lesiones en torno a un 39 %.'],
  swat: ['Policía estatal de Georgia, prueba física SWAT', 'https://dps.georgia.gov/document/publication/2503-2-swat-physical-fitness-assessment-exhibit-revision-april-21-2015pdf/download',
    'Cinco pruebas (2,4 km, flexiones, abdominales en 1 minuto, press banca según tu peso y salto vertical), de 15 a 25 puntos cada una: hacen falta 100 de 125.'],
  seal: ['Marina de EE. UU., MILPERSMAN 1220-410', 'https://www.mynavyhr.navy.mil/Portals/55/Reference/MILPERSMAN/1000/1200Classification/1220-410.pdf',
    'Prueba de acceso a los SEAL. Mínimos: nadar 457 m en 12:30, 50 flexiones y 50 abdominales en 2 minutos, 10 dominadas y 2,4 km en 10:30.'],
  sealCompetitivo: ['Military.com, prueba de los Navy SEAL', 'https://www.military.com/military-fitness/navy-special-operations/navy-seal-fitness-test',
    'Llama competitivo a nadar en 8:00, hacer de 80 a 100 flexiones y abdominales, de 15 a 20 dominadas y correr en 9 a 10 minutos.'],
  pasos: ['Ding y col., Lancet Public Health, 2025', `${PM}40713949/`, 'Comparado con 2000 pasos al día, 7000 se asociaron a un 47 % menos de mortalidad. Por encima, la ventaja extra es pequeña en casi todo.'],
  pico: ['Frandsen y col., Br J Sports Med, 2025', `${PMC}PMC12421110/`, 'En 5.200 corredores, una sola salida más de un 10 % más larga que la más larga de los 30 días anteriores se asoció a más lesiones por sobrecarga.'],
  concurrente: ['Schumann y col., Sports Medicine, 2022', `${PM}34757594/`, 'Sumar carrera o bici a las pesas no frena la fuerza máxima ni el músculo. La potencia puede mejorar menos, sobre todo si van en la misma sesión.'],
  proteina: ['Morton y col., Br J Sports Med, 2018', `${PM}28698222/`, 'Por encima de unos 1,6 g de proteína por kg al día no se vio más ganancia de masa.'],
};

const OTHERS = ['Máximo estimado: fórmula de Epley.', 'Ritmos y predicciones de carrera: fórmula de Riegel.', 'Calorías de partida: ecuación de Mifflin-St Jeor.',
  'Porcentajes por semana, ejercicios y segundos del calentamiento y reparto de sesiones: criterio habitual de entrenadores, no salen de un ensayo.',
  'Subir los pasos de mil en mil y la rutina de movilidad de los días de descanso: criterio de entrenador.'];

function list(ids) {
  return h('ul', { class: 'list' }, ids.map((id) => {
    const [cite, url, finding] = SOURCES[id];
    return h('li', { class: 'row source' }, h('p', {}, finding), h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, cite));
  }));
}

/** Botón que enseña en qué se basa un consejo. */
export const why = (ids, note, label = 'Ver estudios') => h('button', { type: 'button', class: 'why', onclick: () => sheet('En qué se basa', note && h('p', {}, note), list(ids)) }, label);

export const allSources = () => sheet('Fuentes', list(Object.keys(SOURCES)),
  h('h3', {}, 'Fórmulas y convenciones'), h('ul', {}, OTHERS.map((t) => h('li', {}, t))));

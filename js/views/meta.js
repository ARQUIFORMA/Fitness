// Tu meta: dónde estás en cada prueba, lo que pide cada nivel y lo máximo, a la vista.
import { add, h, svg, segmented, stat, sheet, closeSheet, toast, empty, field, lineChart, shortDate, num } from '../ui.js';
import { TIERS, standing } from '../levels.js';
import { clock } from '../assess.js';
import { currentLimits } from '../adapt.js';
import { localDate, parseNum } from '../logic.js';
import { why } from '../science.js';
import { markForm } from './mark.js';
import { GOALS } from './profile.js';

const LABELS = {
  forma: { low: 'Bien', high: 'Excelente', reach: 'llegar a «bien»', top: '«excelente»', of: 'de «excelente»' },
  marine: { low: 'Aprobar', high: 'Máxima nota', reach: 'aprobar', top: 'la máxima nota', of: 'de la máxima nota' },
  swat: { low: 'Mínimo', high: 'Máximo', reach: 'el mínimo', top: 'el máximo', of: 'del máximo' },
  seal: { low: 'Mínimo', high: 'Nivel alto', reach: 'el mínimo', top: 'el nivel alto', of: 'del nivel alto' },
};
const STATES = { none: 'Sin marca', below: 'Por debajo', entry: 'Cumples', top: 'Máximo' };

function show(it, v) {
  if (it.kind === 'time' || it.kind === 'hold') return clock(v);
  if (it.kind === 'ratio') return `${num(v, 2)} × tu peso`;
  if (it.kind === 'meters') return `${num(v)} m`;
  if (it.kind === 'cm') return `${num(v)} cm`;
  return num(v);
}

/** Araña: borde = máximo, línea discontinua = mínimo, relleno = tú. */
function radar(items) {
  const n = items.length, cx = 170, cy = 130, R = 92;
  const angle = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const at = (i, f) => [cx + Math.cos(angle(i)) * R * f, cy + Math.sin(angle(i)) * R * f];
  const shape = (fraction, cls) => svg('polygon', { class: cls, points: items.map((it, i) => at(i, fraction(it)).map((v) => v.toFixed(1)).join(',')).join(' ') });
  const label = (it) => `${it.short}, ${it.value === null ? 'sin marca' : `${Math.round(it.done * 100)} %`}`;
  return h('div', { class: 'radar' }, svg('svg', { viewBox: '-20 10 380 250', role: 'img', 'aria-label': `Tu nivel frente al máximo. ${items.map(label).join('; ')}` },
    [0.25, 0.5, 0.75].map((f) => shape(() => f, 'grid')),
    items.map((it, i) => { const [x, y] = at(i, 1); return svg('line', { x1: cx, y1: cy, x2: x.toFixed(1), y2: y.toFixed(1) }); }),
    shape(() => 1, 'max'), shape((it) => it.done, 'you'), shape((it) => it.entryAt, 'entry'),
    items.map((it, i) => { if (it.value === null) return null; const [x, y] = at(i, it.done); return svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 5 }); }),
    items.map((it, i) => {
      const [x, y] = at(i, 1.17), cos = Math.cos(angle(i));
      return svg('text', { x: x.toFixed(1), y: (y + 4).toFixed(1), 'text-anchor': Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'start' : 'end' }, it.value === null ? `${it.short} ?` : it.short);
    })));
}

function jumpForm(ctx) {
  const cm = h('input', { id: 'jump-cm', inputmode: 'decimal' });
  sheet('Salto vertical',
    h('p', {}, 'De lado a una pared, toca lo más alto que puedas sin despegar los pies. Después salta y toca: la diferencia es tu salto. Quédate con el mejor de tres.'),
    field('Centímetros', cm),
    h('button', { type: 'button', class: 'primary', id: 'save-jump', onclick: async () => {
      const v = parseNum(cm.value);
      if (!(v >= 5 && v <= 130)) return toast('Escribe los centímetros, entre 5 y 130');
      await ctx.save('marks', { exercise: 'Salto vertical', metric: 'distance', meters: v / 100, role: 'mark', date: localDate() });
      closeSheet();
      ctx.render();
    } }, 'Guardar'));
}

function record(ctx, it) {
  if (it.id === 'jump') return jumpForm(ctx);
  const preset = {
    reps: { exercise: it.exercise, metric: 'reps' },
    hold: { exercise: it.exercise, metric: 'hold' },
    time: { exercise: it.exercise, metric: 'time', meters: it.meters },
    ratio: { exercise: it.exercise, metric: 'weight' },
    meters: { exercise: it.exercise, metric: 'distance' },
  }[it.kind];
  return markForm(ctx, { ...preset, then: () => ctx.render() });
}

function card(ctx, tier, it) {
  const text = LABELS[tier];
  const bar = h('div', { class: 'goalbar', 'aria-hidden': 'true' }, h('i'), h('b'));
  bar.firstChild.style.width = `${Math.round(it.done * 100)}%`;
  bar.lastChild.style.left = `${Math.round(it.entryAt * 100)}%`;
  const gap = it.gap && show(it, it.gap);
  const less = it.lower ? 'Baja' : 'Te faltan';
  const message = {
    none: 'Aún sin marca: apúntala y verás cuánto te falta.',
    below: `${less} ${gap} para ${text.reach}.`,
    entry: `Ya cumples. ${less} ${gap} para ${text.top}.`,
    top: '¡Nivel máximo conseguido!',
  }[it.state];
  const chart = it.history.length > 1 && lineChart([{ points: it.history, dots: true }],
    `Progreso: ${it.name}`, (v) => (it.kind === 'time' || it.kind === 'hold' ? clock(v) : num(v, it.kind === 'ratio' ? 2 : 0)));
  return h('section', { class: `block goal-item ${it.state}`, 'data-test': it.id },
    h('div', { class: 'ex-head' }, h('h3', {}, it.name), h('small', { class: `tag ${it.state === 'below' ? 'weak' : it.state === 'none' ? '' : 'strong'}` }, STATES[it.state])),
    h('p', { class: 'goal-now' }, h('strong', {}, it.value === null ? '–' : show(it, it.value)),
      h('span', { class: 'muted' }, `${text.low} ${show(it, it.entry)}, ${text.high.toLowerCase()} ${show(it, it.top)}`)),
    bar,
    h('p', {}, message),
    it.next !== null && h('p', { class: 'goal-next' }, `Siguiente escalón: ${show(it, it.next)}.`),
    (it.note || it.rival) && h('p', { class: 'muted small' }, [it.note, it.rival && `Para destacar, ${it.rival}.`].filter(Boolean).join(' ')),
    chart,
    it.date && h('p', { class: 'muted small' }, `Tu marca es del ${shortDate(it.date)}.`),
    h('button', { type: 'button', class: 'wide', onclick: () => record(ctx, it) }, it.value === null ? 'Apuntar mi marca' : 'Apuntar marca nueva'));
}

export async function render(root, ctx) {
  const [marks, sets, runs, body, checks] = await Promise.all(['marks', 'sets', 'runs', 'body', 'checks'].map((t) => ctx.list(t)));
  const p = ctx.user.profile ?? {};
  const saved = ctx.load('meta');
  const tier = TIERS[saved] ? saved : ['salud', 'recomposicion'].includes(p.goal) ? 'forma' : 'marine';
  const level = TIERS[tier], text = LABELS[tier];
  const person = { sex: p.sex, age: new Date().getFullYear() - Number(p.birth_year || NaN) };
  const result = standing(tier, person, { marks, sets, runs, body });
  const goal = p.goal && GOALS.find(([id]) => id === p.goal)?.[1];
  const legs = currentLimits(p, checks).some((l) => /^(rodilla|cadera|tobillo)/.test(l.area));

  add(root,
    goal && h('p', { class: 'muted' }, `Tu objetivo: ${goal}. Elige con quién compararte.`),
    segmented(Object.entries(TIERS).map(([id, t]) => [id, t.name]), tier, (id) => { ctx.keep('meta', id); ctx.render(); }),
    h('p', { class: 'small', id: 'tier-who' }, level.who));

  if (!result.items.length) {
    add(root, empty('Para estas referencias hacen falta tu sexo y tu año de nacimiento.'),
      h('button', { type: 'button', class: 'primary', onclick: () => ctx.go('profile') }, 'Completar mi perfil'));
    return;
  }

  add(root,
    h('section', { class: 'block', id: 'meta-hero' },
      h('div', { class: 'stats' },
        // El porcentaje solo cuando están todas las pruebas: con huecos engañaría.
        result.missing ? stat(`${result.total - result.missing} de ${result.total}`, 'pruebas apuntadas') : stat(`${result.percent} %`, text.of),
        stat(`${result.met} de ${result.total}`, 'pruebas superadas')),
      radar(result.items),
      h('p', { class: 'legend small' }, h('span', { class: 'you' }, 'Tú'), h('span', { class: 'entry' }, text.low), h('span', { class: 'max' }, text.high)),
      result.missing > 0 && h('p', { class: 'muted small' }, result.missing === result.total ? 'Todavía no hay ninguna marca: empieza por la que tengas más a mano.'
        : `Apunta ${result.missing === 1 ? 'la que falta' : `las ${result.missing} que faltan`} y verás tu porcentaje ${text.of}.`)),
    legs && h('p', { class: 'muted warn small' }, 'Tienes la pierna en tu historial: las pruebas de carrera y salto, solo sin dolor.'),
    result.items.map((it) => card(ctx, tier, it)),
    tier === 'swat' && result.items.some((i) => i.id === 'bench') && !body.some((b) => b.weight_kg > 0) && h('p', { class: 'small' }, 'Para el press banca, apunta también tu peso en Progreso.'),
    why(level.ids, 'Las cifras son las publicadas por cada cuerpo o estudio. Tus tiempos de carrera en otra distancia se calculan con la fórmula de Riegel, así que son una estimación.', '¿De dónde salen estas cifras?'));
}

// Grasa corporal con cinta métrica: dónde medir y cálculo con las ecuaciones de la Marina de EE. UU.
import { add, h, svg, field, options, toast, heading, stat, num } from '../ui.js';
import { navyFat, fatProblem, parseNum, toKg, fromKg, localDate } from '../logic.js';
import { why } from '../science.js';

/** Silueta de frente con las tres zonas donde pasa la cinta. */
function silhouette(woman) {
  const band = (y, x1, x2, label) => [svg('line', { class: 'tape', x1, y1: y, x2, y2: y }), svg('text', { class: 'tape-label', x: 138, y: y + 4 }, label)];
  return svg('svg', { viewBox: '0 0 200 200', class: 'figure', role: 'img', 'aria-label': 'Dónde medir: cuello, cintura y cadera' },
    svg('circle', { class: 'head', cx: 90, cy: 22, r: 13 }),
    svg('path', { class: 'silhouette', d: woman ? 'M84 34 L84 42 Q66 45 62 55 L72 70 Q78 92 76 98 Q64 112 66 128 L74 132 L77 188 L87 188 L89 136 L91 136 L93 188 L103 188 L106 132 L114 128 Q116 112 104 98 Q102 92 108 70 L118 55 Q114 45 96 42 L96 34 Z'
      : 'M83 34 L83 42 Q60 44 56 56 L68 72 L72 108 L70 128 L74 134 L77 188 L87 188 L89 134 L91 134 L93 188 L103 188 L106 134 L110 128 L108 108 L112 72 L124 56 Q120 44 97 42 L97 34 Z' }),
    svg('path', { class: 'arm', d: 'M60 54 L48 92 L44 122 M120 54 L132 92 L136 122' }),
    band(39, 78, 102, 'Cuello'), band(woman ? 94 : 103, woman ? 71 : 66, woman ? 109 : 114, woman ? 'Cintura' : 'Ombligo'), woman && band(122, 60, 120, 'Cadera'));
}

export async function render(root, ctx) {
  const p = ctx.user.profile ?? {};
  const unit = p.unit || 'kg';
  const rows = (await ctx.list('body')).sort((a, b) => a.date.localeCompare(b.date));
  const last = (key) => [...rows].reverse().find((r) => r[key])?.[key] ?? '';
  const sex = h('select', { id: 'fat-sex', value: p.sex || 'h', onchange: () => paint() }, options([['h', 'Hombre'], ['m', 'Mujer']]));
  const input = (id, value) => h('input', { id, inputmode: 'decimal', autocomplete: 'off', value: value === '' ? '' : String(value), oninput: () => calc() });
  const height = input('fat-height', p.height_cm ?? '');
  const neck = input('fat-neck', last('neck_cm'));
  const waist = input('fat-waist', last('waist_cm'));
  const hip = input('fat-hip', last('hip_cm'));
  const kg = last('weight_kg');
  const weight = input('fat-weight', kg === '' ? '' : fromKg(kg, unit));
  const hipField = field('Cadera (cm)', hip);
  const drawing = h('div');
  const steps = h('ul', { class: 'bullets' });
  const out = h('div', { class: 'stats', id: 'fat-result' });
  const hint = h('p', { class: 'muted' });

  let result = NaN, problem = null;
  function calc() {
    const measures = [sex.value, parseNum(height.value), parseNum(neck.value), parseNum(waist.value), sex.value === 'm' ? parseNum(hip.value) : 0];
    problem = fatProblem(...measures);
    result = problem ? NaN : navyFat(...measures);
    const bodyKg = toKg(parseNum(weight.value), unit);
    out.replaceChildren();
    if (!Number.isNaN(result)) {
      add(out, stat(`${num(result, 1)} %`, 'grasa estimada'),
        bodyKg > 0 && stat(`${num(fromKg((bodyKg * result) / 100, unit), 1)} ${unit}`, 'grasa'),
        bodyKg > 0 && stat(`${num(fromKg(bodyKg * (1 - result / 100), unit), 1)} ${unit}`, 'sin grasa'));
    }
    hint.textContent = problem ?? 'Puede desviarse varios puntos. Vale sobre todo para comparar contigo mismo.';
    hint.classList.toggle('warn', !!problem && !problem.startsWith('Rellena'));
  }

  function paint() {
    const woman = sex.value === 'm';
    hipField.hidden = !woman;
    drawing.replaceChildren(silhouette(woman));
    steps.replaceChildren(...[
      'Mide por la mañana, antes de comer, con la cinta sobre la piel y sin apretar.',
      'Cuello: justo debajo de la nuez, con la cinta algo inclinada hacia delante y los hombros relajados.',
      woman ? 'Cintura: la parte más estrecha del abdomen, al soltar el aire con normalidad.' : 'Cintura: a la altura del ombligo, al soltar el aire con normalidad, sin meter tripa.',
      woman && 'Cadera: la parte más ancha de los glúteos, con los pies juntos.',
      'Altura sin zapatos.',
      'Toma cada medida 3 veces y escribe la media.',
    ].filter(Boolean).map((t) => h('li', {}, t)));
    calc();
  }
  paint();

  async function save() {
    if (problem) return toast(problem);
    const bodyKg = toKg(parseNum(weight.value), unit);
    if (!(bodyKg >= 30 && bodyKg <= 300)) return toast('Escribe tu peso para guardarlo');
    const today = localDate();
    const { _status, ...existing } = rows.find((r) => r.date === today) ?? {};
    await ctx.save('body', {
      ...existing, date: today, weight_kg: bodyKg, fat_pct: result, neck_cm: parseNum(neck.value), waist_cm: parseNum(waist.value),
      ...(sex.value === 'm' && { hip_cm: parseNum(hip.value) }),
    });
    toast('Guardado en tu peso de hoy');
    ctx.go('progress', { tab: 'weight' });
  }

  add(root,
    h('section', { class: 'block k-food' }, drawing, steps),
    heading('Tu cálculo'),
    h('section', { class: 'block' },
      h('div', { class: 'grid' }, field('Sexo', sex), field('Altura (cm)', height), field('Cuello (cm)', neck), field('Cintura (cm)', waist), hipField, field(`Peso (${unit})`, weight)),
      out, hint, why(['grasa']),
      h('button', { class: 'primary k-food', id: 'save-fat', onclick: save }, 'Guardar')));
}

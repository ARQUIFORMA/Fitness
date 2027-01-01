import { add, h, field, toast, lineChart, row, iconButton, shortDate } from '../ui.js';
import { movingAverage, weightCheck, localDate, fromKg, toKg, parseNum } from '../logic.js';

const PERIMETERS = { waist_cm: 'Cintura', hip_cm: 'Cadera', neck_cm: 'Cuello', chest_cm: 'Pecho', arm_cm: 'Brazo', thigh_cm: 'Muslo' };

export async function render(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const rows = (await ctx.list('body')).sort((a, b) => a.date.localeCompare(b.date));
  const date = h('input', { type: 'date', id: 'date', value: localDate(), max: localDate() });
  const weight = h('input', { id: 'bw', inputmode: 'decimal', autocomplete: 'off' });
  const fat = h('input', { id: 'fat', inputmode: 'decimal', autocomplete: 'off' });
  const perimeters = Object.fromEntries(Object.keys(PERIMETERS).map((k) => [k, h('input', { id: k, inputmode: 'decimal', autocomplete: 'off' })]));

  async function save(event) {
    event.preventDefault();
    if (!date.value) return toast('Elige la fecha');
    const kg = toKg(parseNum(weight.value), unit);
    const before = rows.filter((r) => r.date < date.value).at(-1);
    const check = weightCheck(kg, before?.weight_kg);
    if (check?.block) return toast(check.msg);
    if (check && !confirm(check.msg)) return;
    const extra = {};
    for (const [key, input] of [['fat_pct', fat], ...Object.entries(perimeters)]) {
      if (input.value.trim() === '') continue;
      const v = parseNum(input.value);
      if (Number.isNaN(v)) return toast('Revisa los números de las medidas');
      extra[key] = v;
    }
    // Un registro por día: si ya existe, se actualiza conservando lo que no cambies.
    const { _status, ...existing } = rows.find((r) => r.date === date.value) ?? {};
    await ctx.save('body', { ...existing, date: date.value, weight_kg: kg, ...extra });
    ctx.render();
  }

  const points = rows.map((r) => ({ date: r.date, value: fromKg(r.weight_kg, unit) }));
  const ma7 = movingAverage(points, 7);

  add(root, 
    h('form', { class: 'block', onsubmit: save },
      h('div', { class: 'grid' }, field('Fecha', date), field(`Peso (${unit})`, weight), field('% grasa (opcional)', fat)),
      h('details', {}, h('summary', {}, 'Perímetros (cm)'), h('div', { class: 'grid' }, Object.entries(PERIMETERS).map(([k, label]) => field(label, perimeters[k])))),
      h('button', { class: 'primary', id: 'save-body' }, 'Guardar peso')),
    h('section', { class: 'block' },
      h('h3', {}, 'Tendencia'),
      points.length > 1
        ? [h('p', {}, `Media 7 días: ${ma7.at(-1).value.toFixed(1)} ${unit}`),
           lineChart([{ points: points.slice(-90), dots: true, onlyDots: true }, { points: movingAverage(points, 14).slice(-90), cls: 'ma14' }, { points: ma7.slice(-90) }], 'Evolución del peso con medias de 7 y 14 días'),
           h('p', { class: 'muted small' }, 'Puntos: pesajes. Línea gruesa: media de 7 días. Línea fina: media de 14.')]
        : h('p', { class: 'muted' }, 'La tendencia aparece a partir del segundo pesaje.')),
    rows.length > 0 && h('ul', { class: 'list', id: 'weights' }, rows.slice(-14).reverse().map((r) => row({
      title: `${fromKg(r.weight_kg, unit)} ${unit}`, detail: `${shortDate(r.date)}${r.fat_pct ? `, ${r.fat_pct} % de grasa` : ''}`, attrs: { 'data-id': r.id, 'data-status': r._status },
      right: iconButton('close', 'Borrar pesaje', async () => { if (confirm('¿Borrar este pesaje?')) { await ctx.remove(r.id); ctx.render(); } }),
    }))),
  );
}

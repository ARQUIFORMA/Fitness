import { h, svg, field, toast } from '../ui.js';
import { movingAverage, weightCheck, localDate, fromKg, toKg, parseNum } from '../logic.js';

const PERIMETERS = { waist_cm: 'Cintura', hip_cm: 'Cadera', neck_cm: 'Cuello', chest_cm: 'Pecho', arm_cm: 'Brazo', thigh_cm: 'Muslo' };

function chart(points, ma7, ma14) {
  const all = [...points, ...ma7, ...ma14].map((p) => p.value);
  const lo = Math.min(...all) - 0.5, hi = Math.max(...all) + 0.5;
  const t0 = Date.parse(points[0].date), span = Date.parse(points.at(-1).date) - t0 || 1;
  const x = (p) => 34 + ((Date.parse(p.date) - t0) / span) * 298;
  const y = (v) => 12 + ((hi - v) / (hi - lo)) * 140;
  const line = (series, cls) => svg('polyline', { class: cls, points: series.map((p) => `${x(p)},${y(p.value)}`).join(' ') });
  const text = (tx, ty, value, anchor = 'start') => svg('text', { x: tx, y: ty, 'text-anchor': anchor }, value);
  return svg('svg', { viewBox: '0 0 340 176', role: 'img', 'aria-label': 'Evolución del peso con medias de 7 y 14 días' },
    text(2, 16, hi.toFixed(1)), text(2, 154, lo.toFixed(1)),
    text(34, 172, points[0].date), text(332, 172, points.at(-1).date, 'end'),
    points.map((p) => svg('circle', { cx: x(p), cy: y(p.value), r: 2.5 })),
    line(ma14, 'ma14'), line(ma7, 'ma7'));
}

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

  root.append(
    h('form', { class: 'card', onsubmit: save },
      h('div', { class: 'grid' }, field('Fecha', date), field(`Peso (${unit})`, weight), field('% grasa (opcional)', fat)),
      h('details', {}, h('summary', {}, 'Perímetros (cm)'), h('div', { class: 'grid' }, Object.entries(PERIMETERS).map(([k, label]) => field(label, perimeters[k])))),
      h('button', { class: 'primary', id: 'save-body' }, 'Guardar peso')),
    h('section', { class: 'card' },
      h('h3', {}, 'Tendencia'),
      points.length > 1
        ? [h('p', {}, `Media 7 días: ${ma7.at(-1).value.toFixed(1)} ${unit}`),
           chart(points.slice(-90), ma7.slice(-90), movingAverage(points, 14).slice(-90)),
           h('p', { class: 'muted' }, 'Puntos: pesajes · línea gruesa: media 7 días · línea fina: media 14 días.')]
        : h('p', { class: 'muted' }, 'La tendencia aparece a partir del segundo pesaje.'),
      h('ul', { class: 'list' }, rows.slice(-14).reverse().map((r) => h('li', { 'data-id': r.id, 'data-status': r._status },
        h('span', {}, `${r.date} · ${fromKg(r.weight_kg, unit)} ${unit}${r.fat_pct ? ` · ${r.fat_pct} %` : ''}`),
        h('button', { class: 'icon', 'aria-label': 'Borrar pesaje', onclick: async () => { if (confirm('¿Borrar este pesaje?')) { await ctx.remove(r.id); ctx.render(); } } }, '✕'))))),
  );
}

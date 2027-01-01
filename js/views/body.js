import { add, h, field, options, toast, lineChart, row, iconButton, shortDate, stat, num } from '../ui.js';
import { movingAverage, weightCheck, localDate, fromKg, toKg, parseNum, autoFat, fatProblem, nutritionTargets } from '../logic.js';
import { silhouette } from './bodyfat.js';
import { saveProfile } from './profile.js';
import { why } from '../science.js';

// [nombre, dónde pasar la cinta, zona en la figura]
const PERIMETERS = {
  neck_cm: ['Cuello', 'Justo debajo de la nuez, con la cinta un poco inclinada hacia delante.', 'neck'],
  chest_cm: ['Pecho', 'A la altura de los pezones (mujeres: la parte más salida), con los brazos relajados.', 'chest'],
  arm_cm: ['Brazo', 'A mitad de camino entre hombro y codo, con el brazo colgando sin apretar.', 'arm'],
  waist_cm: ['Cintura', 'Hombres: a la altura del ombligo. Mujeres: la parte más estrecha. Rodea todo el cuerpo.', 'waist'],
  hip_cm: ['Cadera', 'Por la parte más ancha de los glúteos, con los pies juntos.', 'hip'],
  thigh_cm: ['Muslo', 'A mitad de camino entre la ingle y la rodilla, de pie.', 'thigh'],
};

export async function render(root, ctx) {
  const unit = ctx.user.profile?.unit || 'kg';
  const rows = (await ctx.list('body')).sort((a, b) => a.date.localeCompare(b.date));
  const date = h('input', { type: 'date', id: 'date', value: localDate(), max: localDate() });
  const weight = h('input', { id: 'bw', inputmode: 'decimal', autocomplete: 'off' });
  const fat = h('input', { id: 'fat', inputmode: 'decimal', autocomplete: 'off' });
  // Lo escrito y no guardado no se pierde al cambiar de pantalla ni al actualizarse la app.
  const draft = ctx.load('medidas') ?? {};
  const perimeters = Object.fromEntries(Object.keys(PERIMETERS).map((k) => [k, h('input', { id: k, inputmode: 'decimal', autocomplete: 'off', value: draft[k] ?? '' })]));
  const keepDraft = () => {
    const typed = Object.entries(perimeters).filter(([, i]) => i.value.trim()).map(([k, i]) => [k, i.value.trim()]);
    ctx.keep('medidas', typed.length ? Object.fromEntries(typed) : null);
  };

  // Lo que hace falta para calcularlo solo y aún no está en el perfil, se pide aquí una vez.
  const p = ctx.user.profile ?? {};
  const sex = !p.sex && h('select', { id: 'body-sex' }, options([['', 'Elige'], ['h', 'Hombre'], ['m', 'Mujer']]));
  const born = !p.birth_year && h('input', { id: 'body-born', inputmode: 'numeric', placeholder: '2000' });
  const height = !p.height_cm && h('input', { id: 'body-height', inputmode: 'numeric', placeholder: '170' });
  const missing = () => {
    const year = Math.round(parseNum(born?.value ?? '')), cm = Math.round(parseNum(height?.value ?? ''));
    return { ...(sex?.value && { sex: sex.value }), ...(year >= 1920 && year <= 2015 && { birth_year: year }), ...(cm >= 100 && cm <= 250 && { height_cm: cm }) };
  };

  // Resultados al momento, con lo escrito o con el último peso guardado.
  const auto = h('div', { id: 'auto-body', 'aria-live': 'polite' });
  const lastRow = (key) => [...rows].reverse().find((r) => r[key]);
  const lastOf = (key) => lastRow(key)?.[key];
  const value = (key) => (perimeters[key].value.trim() ? parseNum(perimeters[key].value) : lastOf(key));
  function calc() {
    const profile = { ...p, ...missing() };
    const typed = toKg(parseNum(weight.value), unit);
    const kg = typed >= 30 && typed <= 300 ? typed : lastOf('weight_kg');
    const fatNow = autoFat(profile, { weight_kg: kg, neck_cm: value('neck_cm'), waist_cm: value('waist_cm'), hip_cm: value('hip_cm') });
    auto.replaceChildren();
    if (!kg || !fatNow) {
      add(auto, h('p', { class: 'muted small' }, 'Escribe tu peso y calculo tu grasa y tus calorías sin que midas nada.'));
      return;
    }
    const targets = nutritionTargets(profile, kg);
    add(auto, h('h3', {}, 'Calculado solo'),
      h('div', { class: 'stats' }, stat(`${fatNow.how === 'peso' ? '≈ ' : ''}${num(fatNow.pct, 1)} %`, 'grasa'), stat(`${num(fromKg(kg * (1 - fatNow.pct / 100), unit), 1)} ${unit}`, 'sin grasa'), targets && stat(num(targets.tdee), 'kcal que gastas al día')),
      h('p', { class: 'muted small' }, fatNow.how === 'cinta' ? 'Grasa calculada con tus medidas de cinta.'
        : 'Grasa estimada por peso, altura, edad y sexo (puede fallar 4 puntos, y sale de más si tienes músculo). Con cuello y cintura afina más.'),
      why(['grasaPeso', 'grasa']));
  }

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
    const record = { ...existing, date: date.value, weight_kg: kg, ...extra };
    const who = { ...p, ...missing() };
    const bad = (extra.neck_cm || extra.waist_cm) && fatProblem(who.sex, who.height_cm, record.neck_cm, record.waist_cm, record.hip_cm);
    if (bad && !bad.startsWith('Rellena')) return toast(bad);
    const extras = missing();
    if (Object.keys(extras).length) await saveProfile(ctx, extras).catch(() => toast('El perfil se guardará cuando haya conexión'));
    // Solo se guarda como grasa lo medido con cinta o lo que escribas; la estimación por peso se recalcula.
    const measured = autoFat({ ...ctx.user.profile, ...extras }, record);
    if (measured?.how === 'cinta' && !('fat_pct' in extra)) record.fat_pct = measured.pct;
    await ctx.save('body', record);
    ctx.keep('medidas', null);
    toast('Peso guardado');
    ctx.render();
  }

  const describeFat = (r) => {
    if (r.fat_pct) return `, ${num(r.fat_pct, 1)} % de grasa`;
    const rough = autoFat(p, { weight_kg: r.weight_kg }, Number(r.date.slice(0, 4)));
    return rough ? `, ≈ ${num(rough.pct, 1)} % de grasa` : '';
  };
  const points = rows.map((r) => ({ date: r.date, value: fromKg(r.weight_kg, unit) }));
  const ma7 = movingAverage(points, 7);

  const figure = silhouette(p.sex === 'm', Object.values(PERIMETERS).map(([, , band]) => band));
  const mark = (band) => { for (const line of figure.querySelectorAll('.tape')) line.classList.toggle('on', line.dataset.band === band); };
  const measure = ([key, [label, where, band]]) => {
    perimeters[key].addEventListener('focus', () => mark(band));
    return h('label', { class: 'field' }, h('span', {}, label), h('small', { class: 'how' }, where), perimeters[key]);
  };

  const tape = Object.entries(PERIMETERS).flatMap(([key, [label]]) => {
    const r = lastRow(key);
    return r ? [row({ title: label, detail: shortDate(r.date), right: h('strong', {}, `${num(r[key], 1)} cm`) })] : [];
  });

  add(root,
    h('form', { class: 'block', onsubmit: save, oninput: () => { keepDraft(); calc(); } },
      h('div', { class: 'grid' }, field('Fecha', date), field(`Peso (${unit})`, weight),
        sex && field('Sexo', sex), born && field('Año de nacimiento', born), height && field('Altura (cm)', height)),
      auto,
      h('details', { open: Object.keys(draft).length > 0 }, h('summary', {}, 'Medidas con cinta (opcional): dónde medir'),
        h('p', { class: 'muted small' }, 'Cinta sobre la piel sin apretar, por la mañana. Mide siempre en el mismo sitio.'),
        figure, Object.entries(PERIMETERS).map(measure), field('% grasa, si ya lo sabes', fat)),
      h('button', { class: 'primary', id: 'save-body' }, 'Guardar peso')),
    tape.length > 0 && h('section', {}, h('h3', {}, 'Tus medidas guardadas'), h('ul', { class: 'list', id: 'tape' }, tape)),
    h('section', { class: 'block' },
      h('h3', {}, 'Tendencia'),
      points.length > 1
        ? [h('p', {}, `Media 7 días: ${ma7.at(-1).value.toFixed(1)} ${unit}`),
           lineChart([{ points: points.slice(-90), dots: true, onlyDots: true }, { points: movingAverage(points, 14).slice(-90), cls: 'ma14' }, { points: ma7.slice(-90) }], 'Evolución del peso con medias de 7 y 14 días'),
           h('p', { class: 'muted small' }, 'Puntos: pesajes. Línea gruesa: media de 7 días. Línea fina: media de 14.')]
        : h('p', { class: 'muted' }, 'La tendencia aparece a partir del segundo pesaje.')),
    rows.length > 0 && h('ul', { class: 'list', id: 'weights' }, rows.slice(-14).reverse().map((r) => row({
      title: `${fromKg(r.weight_kg, unit)} ${unit}`, detail: `${shortDate(r.date)}${describeFat(r)}`, attrs: { 'data-id': r.id, 'data-status': r._status },
      right: iconButton('close', 'Borrar pesaje', async () => { if (confirm('¿Borrar este pesaje?')) { await ctx.remove(r.id); ctx.render(); } }),
    }))),
  );
  calc();
}

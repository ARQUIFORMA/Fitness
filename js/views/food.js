// Comida: objetivos diarios y registro rápido (recientes, lista, a mano o por código de barras).
import { add, h, field, options, toast, sheet, closeSheet, segmented, heading, row, empty, stat, meter, iconButton, num, shortDate } from '../ui.js';
import { localDate, parseNum, nutritionTargets, adaptiveTdee } from '../logic.js';
import { FOODS, EXTRAS, SUPPLEMENTS } from '../data.js';

const MEALS = { desayuno: 'Desayuno', comida: 'Comida', merienda: 'Merienda', cena: 'Cena', extra: 'Extras' };
let date = null;
let tab = 'foods';

const mealNow = (hour = new Date().getHours()) => (hour < 6 || hour >= 23 ? 'extra' : hour < 11 ? 'desayuno' : hour < 16 ? 'comida' : hour < 19 ? 'merienda' : 'cena');
const macro = (v) => Math.min(1000, Math.round(v * 10) / 10); // tope que admite el servidor
const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] || 0), 0);
const macros = (f) => `${num(f.kcal)} kcal. P ${num(f.protein_g || 0)}, H ${num(f.carbs_g || 0)}, G ${num(f.fat_g || 0)}`;

function adder(ctx, foods, meal) {
  if (meal === 'extra') tab = 'extras';
  const save = async (food) => {
    await ctx.save('foods', { date, meal, ...food });
    closeSheet(); ctx.render();
  };
  /** Pide los gramos de un alimento con valores por 100 g. */
  const grams = (name, kcal, protein, carbs, fat) => {
    const input = h('input', { id: 'grams', inputmode: 'decimal', value: '100' });
    sheet(name, h('p', { class: 'muted' }, `Por 100 g: ${macros({ kcal, protein_g: protein, carbs_g: carbs, fat_g: fat })}`), field('Gramos', input),
      h('button', { class: 'primary k-food', id: 'add-grams', onclick: () => {
        const g = parseNum(input.value);
        if (!(g > 0 && g <= 5000)) return toast('Escribe los gramos');
        const k = g / 100;
        save({ name: name.slice(0, 120), grams: g, kcal: Math.min(10000, Math.round(kcal * k)), protein_g: macro(protein * k), carbs_g: macro(carbs * k), fat_g: macro(fat * k) });
      } }, 'Añadir'));
  };

  /** Cantidad por unidades: chocolatinas, pastillas… `per` calcula lo que suman `n`. */
  const units = (name, unit, per, dose) => {
    let n = 1;
    const count = h('strong', { id: 'units' }, '1'), total = h('p', { class: 'hint', id: 'units-total' });
    const mg = dose && h('input', { id: 'dose', inputmode: 'numeric', placeholder: 'La que ponga el envase' });
    const paint = () => {
      const food = per(n);
      count.textContent = String(n);
      total.textContent = `${n} × ${unit}${food.grams ? `, ${num(food.grams)} g` : ''}: ${num(food.kcal)} kcal`;
    };
    const step = (delta) => () => { n = Math.min(20, Math.max(1, n + delta)); paint(); };
    paint();
    sheet(name,
      h('div', { class: 'stepper' }, h('button', { type: 'button', 'aria-label': 'Una menos', onclick: step(-1) }, '−'), count, h('button', { type: 'button', 'aria-label': 'Una más', id: 'more', onclick: step(1) }, '+')),
      total, mg && field('Miligramos por unidad (opcional)', mg),
      h('button', { class: 'primary k-food', id: 'add-units', onclick: () => {
        const strength = mg ? Math.round(parseNum(mg.value)) : 0;
        save({ ...per(n), name: `${name} × ${n}${strength > 0 ? ` (${strength} mg)` : ''}`.slice(0, 120) });
      } }, 'Añadir'));
  };

  const panels = {
    extras() {
      const list = (entries) => h('ul', { class: 'list' }, entries);
      return [list(EXTRAS.map(([name, unit, g, kcal, p, c, f]) => row({
        title: name, detail: `1 ${unit}: ${Math.round((kcal * g) / 100)} kcal`,
        onclick: () => units(name, unit, (n) => {
          const k = (g * n) / 100;
          return { name, grams: g * n, kcal: Math.round(kcal * k), protein_g: macro(p * k), carbs_g: macro(c * k), fat_g: macro(f * k) };
        }),
      }))),
      h('h3', {}, 'Suplementos'),
      list(SUPPLEMENTS.map(([name, unit]) => row({ title: name, onclick: () => units(name, unit, () => ({ name, kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }), true) }))),
      h('p', { class: 'muted small' }, 'Cifras aproximadas. Los suplementos solo se anotan: la dosis la marca el envase o tu médico.')];
    },
    recent() {
      const seen = new Map();
      for (const f of [...foods].sort((a, b) => b.created_at_utc.localeCompare(a.created_at_utc))) if (!seen.has(f.name)) seen.set(f.name, f);
      const list = [...seen.values()].slice(0, 30);
      return list.length ? h('ul', { class: 'list' }, list.map((f) => row({
        title: f.name, detail: `${f.grams ? `${num(f.grams)} g, ` : ''}${num(f.kcal)} kcal`,
        onclick: () => save({ name: f.name, kcal: f.kcal, protein_g: f.protein_g || 0, carbs_g: f.carbs_g || 0, fat_g: f.fat_g || 0, ...(f.grams && { grams: f.grams }) }),
      }))) : empty('Lo que apuntes aparecerá aquí para repetirlo con un toque.');
    },
    foods() {
      const search = h('input', { type: 'search', id: 'food-search', placeholder: 'Pollo, arroz, plátano…', 'aria-label': 'Buscar alimento' });
      const list = h('div');
      const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
      const paint = () => list.replaceChildren(h('ul', { class: 'list' }, FOODS.filter(([n]) => plain(n).includes(plain(search.value.trim())))
        .map(([n, kcal, p, c, f]) => row({ title: n, detail: `${kcal} kcal por 100 g`, onclick: () => grams(n, kcal, p, c, f) }))));
      search.addEventListener('input', paint);
      paint();
      return [search, list, h('p', { class: 'muted small' }, 'Valores aproximados. Para un producto concreto usa su etiqueta.')];
    },
    quick() {
      const name = h('input', { id: 'food-name', maxlength: '120', placeholder: 'Menú del día' });
      const [kcal, p, c, f] = ['food-kcal', 'food-p', 'food-c', 'food-f'].map((id) => h('input', { id, inputmode: 'decimal' }));
      return [field('Nombre', name), h('div', { class: 'grid' }, field('Calorías (kcal)', kcal), field('Proteína (g)', p), field('Hidratos (g)', c), field('Grasa (g)', f)),
        h('button', { class: 'primary k-food', id: 'add-quick', onclick: () => {
          const v = [kcal, p, c, f].map((x) => (x.value.trim() ? parseNum(x.value) : 0));
          if (!(v[0] > 0 && v[0] <= 10000) || v.slice(1).some((x) => !(x >= 0 && x <= 1000))) return toast('Revisa los números');
          save({ name: name.value.trim() || 'Sin nombre', kcal: v[0], protein_g: v[1], carbs_g: v[2], fat_g: v[3] });
        } }, 'Añadir')];
    },
    barcode() {
      const code = h('input', { id: 'barcode', inputmode: 'numeric', placeholder: '8410000000000' });
      const find = async () => {
        const digits = code.value.replace(/\D/g, '');
        if (digits.length < 8) return toast('Escribe el número que hay bajo las barras');
        try {
          const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${digits}.json?fields=product_name,nutriments`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
          const data = await res.json();
          const n = data.product?.nutriments;
          if (!n || !Number.isFinite(Number(n['energy-kcal_100g']))) return toast('Ese producto no está. Apúntalo a mano.');
          const value = (key) => Number(n[key]) || 0;
          grams(data.product.product_name || `Producto ${digits}`, value('energy-kcal_100g'), value('proteins_100g'), value('carbohydrates_100g'), value('fat_100g'));
        } catch {
          toast('No se pudo consultar. Revisa la conexión.');
        }
      };
      return [field('Código de barras', code), h('button', { class: 'primary k-food', onclick: find }, 'Buscar producto'),
        h('p', { class: 'muted small' }, 'Consulta Open Food Facts, una base de datos abierta. Solo se envía el número.')];
    },
  };

  const open = () => sheet(`Añadir a ${MEALS[meal].toLowerCase()}`,
    segmented([['recent', 'Recientes'], ['foods', 'Lista'], ['extras', 'Extras'], ['quick', 'A mano'], ['barcode', 'Código']], tab, (t) => { tab = t; open(); }),
    panels[tab]());
  open();
}

const ACTIVE = { sedentario: 'poca', ligero: 'ligera', moderado: 'moderada', alto: 'alta' };

/** De dónde sale el objetivo de calorías, con los números de cada persona. */
export function explainCalories(t, profile) {
  const line = (title, detail, value) => row({ kind: 'k-food', title, detail, right: h('strong', {}, value) });
  sheet('De dónde sale',
    h('ul', { class: 'list', id: 'kcal-steps' },
      line('En reposo', 'Lo que gastas solo por estar vivo, según peso, altura, edad y sexo', num(t.bmr)),
      line('Lo que gastas al día', t.measured ? 'Medido con tu peso y la comida que apuntas' : `Reposo más tu actividad ${ACTIVE[profile.activity] ?? 'moderada'} (se cambia en Perfil)`, num(t.tdee)),
      t.adjust !== 0 && line('Por tu objetivo', t.adjust < 0 ? 'Algo menos, para perder grasa' : 'Algo más, para ganar fuerza', `${t.adjust > 0 ? '+' : ''}${num(t.adjust)}`),
      line('Para comer al día', `Con unos ${t.protein} g de proteína`, num(t.kcal))),
    h('p', { class: 'muted small' }, 'No hace falta reloj. Es una estimación: los entrenos van dentro de la actividad, no se cuentan uno a uno. Con 10 días de comida apuntada y 4 pesajes en 2 o 3 semanas se corrige con lo que de verdad cambia tu peso.'));
}

export async function render(root, ctx) {
  if (ctx.params.date) { date = ctx.params.date; delete ctx.params.date; }
  date ??= localDate();
  if (date > localDate()) date = localDate();
  const foods = await ctx.list('foods');
  const body = (await ctx.list('body')).sort((a, b) => a.date.localeCompare(b.date));
  const day = foods.filter((f) => f.date === date);
  const targets = nutritionTargets(ctx.user.profile ?? {}, body.at(-1)?.weight_kg, adaptiveTdee(foods, body));
  const move = (delta) => {
    const [y, m, d] = date.split('-').map(Number);
    date = localDate(new Date(y, m - 1, d + delta, 12));
    ctx.render();
  };
  const kcal = sum(day, 'kcal');

  add(root, 
    h('div', { class: 'heading' }, iconButton('back', 'Día anterior', () => move(-1)),
      h('h2', {}, date === localDate() ? 'Hoy' : shortDate(date)),
      h('button', { type: 'button', class: 'icon', 'aria-label': 'Día siguiente', disabled: date >= localDate(), onclick: () => move(1) }, '›')),
    targets
      ? h('section', { class: 'block k-food' },
        h('div', { class: 'stats' }, stat(num(kcal), `de ${num(targets.kcal)} kcal`), stat(num(Math.max(0, targets.kcal - kcal)), 'te quedan')),
        meter(sum(day, 'protein_g'), targets.protein, `Proteína ${num(sum(day, 'protein_g'))}/${targets.protein}`),
        meter(sum(day, 'carbs_g'), targets.carbs, `Hidratos ${num(sum(day, 'carbs_g'))}/${targets.carbs}`),
        meter(sum(day, 'fat_g'), targets.fat, `Grasa ${num(sum(day, 'fat_g'))}/${targets.fat}`),
        h('p', { class: 'muted small' }, targets.measured ? `Tu gasto real estimado: ${num(targets.tdee)} kcal al día, calculado con tu peso y lo que has apuntado.`
          : 'Estimación por fórmula. Con 10 días apuntados y varios pesajes se ajusta a tu gasto real.'),
        h('button', { type: 'button', class: 'why', id: 'how-kcal', onclick: () => explainCalories(targets, ctx.user.profile) }, '¿Cómo se calcula?'))
      : h('section', { class: 'block' }, h('div', { class: 'stats' }, stat(num(kcal), 'kcal'), stat(num(sum(day, 'protein_g')), 'g de proteína')),
        h('p', { class: 'muted' }, 'Para darte un objetivo necesito tu sexo, año de nacimiento, altura y un pesaje.'),
        h('div', { class: 'buttons' }, h('button', { onclick: () => ctx.go('profile') }, 'Mis datos'), h('button', { onclick: () => ctx.go('progress', { tab: 'weight' }) }, 'Pesarme'))),
    ...Object.entries(MEALS).map(([meal, label]) => {
      const items = day.filter((f) => f.meal === meal);
      return h('section', {},
        h('div', { class: 'heading' }, h('h3', {}, items.length ? `${label}, ${num(sum(items, 'kcal'))} kcal` : label),
          h('button', { type: 'button', id: `add-${meal}`, onclick: () => adder(ctx, foods, meal) }, 'Añadir')),
        items.length > 0 && h('ul', { class: 'list' }, items.map((f) => row({
          title: f.name, detail: f.kcal ? `${f.grams ? `${num(f.grams)} g. ` : ''}${macros(f)}` : 'Anotado, sin calorías', attrs: { 'data-id': f.id, 'data-status': f._status },
          right: iconButton('close', `Borrar ${f.name}`, async () => { if (confirm(`¿Borrar ${f.name}?`)) { await ctx.remove(f.id); ctx.render(); } }),
        }))));
    }),
    h('button', { class: 'primary k-food', id: 'add-food', onclick: () => adder(ctx, foods, mealNow()) }, 'Añadir comida'),
  );
}

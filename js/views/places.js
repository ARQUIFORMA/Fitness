// Dónde puedes entrenar: marcar, quitar, añadir y decir qué material hay.
import { add, h, toast } from '../ui.js';
import { GEAR } from '../adjust.js';

/** Lista editable de lugares. Modifica `list` y avisa con `changed`. */
export function placesEditor(list, changed = () => {}) {
  const box = h('div', { id: 'places' });
  const open = new Set();
  const name = h('input', { id: 'place-name', maxlength: '40', placeholder: 'Parque, trabajo, box…', 'aria-label': 'Nombre del lugar nuevo' });
  const create = () => {
    const n = name.value.trim();
    if (!n) return toast('Escribe el nombre del lugar');
    if (list.some((p) => p.n.toLowerCase() === n.toLowerCase())) return toast('Ya está en la lista');
    if (list.length >= 12) return toast('Máximo 12 lugares');
    const place = { id: '', n, on: true, g: [] };
    list.push(place);
    open.add(place);
    name.value = '';
    changed();
    paint();
  };
  const material = (place) => {
    const summary = () => (place.g.length ? `Material: ${place.g.map((k) => GEAR[k].toLowerCase()).join(', ')}` : 'Material: solo tu cuerpo');
    const title = h('summary', {}, summary());
    return h('details', { open: open.has(place), ontoggle: (e) => (e.target.open ? open.add(place) : open.delete(place)) }, title,
      h('div', { class: 'chips' }, Object.entries(GEAR).map(([key, label]) => h('button', { type: 'button', 'aria-pressed': String(place.g.includes(key)), onclick: (e) => {
        place.g = place.g.includes(key) ? place.g.filter((k) => k !== key) : [...place.g, key];
        e.target.setAttribute('aria-pressed', String(place.g.includes(key)));
        title.textContent = summary();
        changed();
      } }, label))));
  };
  function paint() {
    box.replaceChildren(...list.map((place) => h('div', { class: 'place', 'data-place': place.n },
      h('div', { class: 'title-row' },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', value: place.id || place.n, checked: place.on, onchange: (e) => { place.on = e.target.checked; changed(); } }), h('span', {}, place.n)),
        h('button', { type: 'button', class: 'why', 'aria-label': `Quitar ${place.n}`, onclick: () => { list.splice(list.indexOf(place), 1); changed(); paint(); } }, 'Quitar')),
      !['gimnasio', 'pista', 'piscina'].includes(place.id) && material(place))));
    add(box, h('div', { class: 'add-row' }, name, h('button', { type: 'button', id: 'add-place', onclick: create }, 'Añadir')));
  }
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
  paint();
  return box;
}

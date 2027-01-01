// Tutoriales: lista y detalle con figura animada, consejos y tu propio vídeo al lado.
import { add, h, row, heading, field, empty } from '../ui.js';
import { GUIDES } from '../guides.js';
import { figure } from '../figure.js';
import { why } from '../science.js';

const items = (list) => h('ul', { class: 'bullets' }, list.map((text) => h('li', {}, text)));

function compare() {
  let url = '';
  const video = h('video', { id: 'my-video', controls: true, muted: true, playsInline: true, loop: true });
  video.setAttribute('playsinline', '');
  const slow = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => {
    const on = slow.getAttribute('aria-pressed') !== 'true';
    slow.setAttribute('aria-pressed', String(on));
    video.playbackRate = on ? 0.35 : 1;
  } }, 'Cámara lenta');
  const player = h('div', { hidden: true }, video, h('div', { class: 'buttons' }, slow));
  const file = h('input', { type: 'file', accept: 'video/*', id: 'video-file', onchange: () => {
    const picked = file.files[0];
    if (!picked) return;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(picked);
    video.src = url;
    player.hidden = false;
  } });
  return {
    el: h('section', { class: 'block' }, field('Elige o graba un vídeo tuyo', file), player, h('p', { class: 'muted small' }, 'El vídeo no sale de tu móvil.')),
    stop: () => { if (url) URL.revokeObjectURL(url); },
  };
}

function detail(root, ctx, guide) {
  const fig = figure(guide);
  const mine = compare();
  add(root,
    h('button', { class: 'why', onclick: () => ctx.go('guide') }, 'Todos los tutoriales'),
    h('h2', {}, guide.title),
    h('section', { class: 'block k-gym' }, fig.el),
    heading('Cómo hacerlo'), h('section', { class: 'block' }, items(guide.how), guide.safety && h('p', { class: 'hint' }, guide.safety)),
    heading('Errores frecuentes'), h('section', { class: 'block' }, items(guide.errors)),
    guide.notes && h('section', { class: 'block' }, guide.notes.map(([text, ids]) => h('div', { class: 'note' }, h('p', {}, text), why(ids)))),
    heading('Comprueba tu técnica'), h('section', { class: 'block' }, h('p', {}, `Graba: ${guide.view.charAt(0).toLowerCase()}${guide.view.slice(1)}. Luego mira si:`), items(guide.check)),
    mine.el,
    h('p', { class: 'muted small' }, 'Son pautas habituales de entrenadores. Si algo duele, para y consulta.'));
  return () => { fig.stop(); mine.stop(); };
}

export function render(root, ctx) {
  const guide = GUIDES.find((g) => g.id === ctx.params.id);
  if (guide) return detail(root, ctx, guide);
  add(root,
    h('ul', { class: 'list', id: 'guides' }, GUIDES.map((g) => row({ kind: g.id === 'carrera' ? 'k-run' : 'k-gym', title: g.title, detail: 'Figura, pasos y errores', onclick: () => ctx.go('guide', { id: g.id }) }))),
    h('ul', { class: 'list' }, row({ kind: 'k-food', title: 'Medir tu grasa corporal', detail: 'Dónde pasar la cinta y cálculo automático', onclick: () => ctx.go('bodyfat'), attrs: { id: 'go-bodyfat' } })));
  if (ctx.params.missing) add(root, empty('Aún no hay tutorial de ese ejercicio.'));
}

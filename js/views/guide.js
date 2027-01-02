// Tutoriales: lista y detalle con figura animada, consejos, tu propio vídeo al lado y su análisis.
import { add, h, row, heading, field, empty } from '../ui.js';
import { GUIDES } from '../guides.js';
import { figure } from '../figure.js';
import { why } from '../science.js';
import { ANALYZABLE, POINTS, analyze, interior, sampling } from '../technique.js';
import { extract, grab, seek } from '../pose.js';
import { NAMES } from '../howto.js';
import { plainText } from '../data.js';
import { howRow } from './howto.js';

const items = (list) => h('ul', { class: 'bullets' }, list.map((text) => h('li', {}, text)));

/** Dibuja el esqueleto sobre el fotograma, con el ángulo que se ha medido. */
function skeleton(canvas, points, { side, angle }) {
  const g = canvas.getContext('2d');
  const ids = POINTS[side];
  const at = (name) => points[ids[name]];
  const size = Math.max(canvas.width, canvas.height) / 640;
  const path = (names, color) => {
    for (const [width, stroke] of [[9, '#000'], [5, color]]) {
      g.strokeStyle = stroke; g.lineWidth = width * size; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      names.forEach((name, i) => (i ? g.lineTo(at(name)[0], at(name)[1]) : g.moveTo(at(name)[0], at(name)[1])));
      g.stroke();
    }
  };
  path(['shoulder', 'hip', 'knee', 'ankle', 'toe'], '#ffd23f');
  path(['shoulder', 'elbow', 'wrist'], '#4fd1ff');
  const joint = { knee: ['hip', 'knee', 'ankle'], hip: ['shoulder', 'hip', 'knee'], elbow: ['shoulder', 'elbow', 'wrist'] }[angle];
  const [x, y] = at(angle);
  const label = `${Math.round(interior(...joint.map(at)))}°`;
  g.font = `700 ${Math.round(24 * size)}px system-ui, sans-serif`;
  g.lineWidth = 5 * size; g.strokeStyle = '#000'; g.fillStyle = '#fff';
  const left = Math.min(canvas.width - g.measureText(label).width - 6, x + 12 * size);
  g.strokeText(label, left, y); g.fillText(label, left, y);
}

/** Botón, progreso y resultado del análisis del vídeo elegido. */
function analysis(guide, video) {
  let job = null;
  const out = h('div', { id: 'analysis' });
  const button = h('button', { type: 'button', class: 'primary', id: 'analyze', onclick: run }, 'Analizar con IA');
  const cancel = () => { if (job) job.stop = true; job = null; };
  const reset = (label = 'Analizar con IA') => { button.textContent = label; button.hidden = false; };

  async function run() {
    cancel();
    const mine = { stop: false };
    job = mine;
    // En iPhone hay que reproducir el vídeo desde un toque para poder leer sus fotogramas.
    video.play().then(() => video.pause()).catch(() => {});
    button.hidden = true;
    const status = h('p', { role: 'status' }, 'Preparando el analizador (la primera vez descarga unos 15 MB)…');
    const bar = h('progress', { max: 1, value: 0 });
    out.replaceChildren(status, bar, h('button', { type: 'button', id: 'analyze-cancel', onclick: () => { cancel(); out.replaceChildren(); reset(); } }, 'Cancelar'));
    const options = sampling(guide.id);
    try {
      const read = await extract(video, { ...options, cancelled: () => mine.stop, onProgress: (p) => { bar.value = p; status.textContent = `Analizando tu vídeo… ${Math.round(p * 100)} %`; } });
      if (!read || mine.stop) return;
      const result = analyze(guide.id, read.frames, read.total);
      if (!result.ok) {
        out.replaceChildren(h('p', { class: 'hint', id: 'analysis-fail' }, result.message));
      } else {
        const moment = read.frames[result.key];
        const canvas = h('canvas', { id: 'analysis-frame', role: 'img', 'aria-label': 'Tu postura en el momento clave' });
        await seek(video, moment.t);
        if (mine.stop) return;
        grab(video, canvas);
        skeleton(canvas, moment.p, result);
        const stats = [result.reps != null && ['Repeticiones', String(result.reps)], ...result.facts].filter(Boolean);
        out.replaceChildren();
        add(out,
          h('div', { class: 'stats' }, stats.map(([label, value]) => h('div', { class: 'stat' }, h('strong', {}, value), h('span', {}, label)))),
          h('ul', { class: 'tips' }, result.tips.map((t) => h('li', { class: t.ok ? 'good' : 'fix' }, h('p', {}, h('strong', {}, t.ok ? 'Bien: ' : 'Mejora: '), t.text), t.ids && why(t.ids)))),
          canvas,
          result.warnings.map((text) => h('p', { class: 'hint' }, text)),
          read.cut && h('p', { class: 'muted small' }, `Solo se han analizado los primeros ${options.seconds} segundos.`),
          h('p', { class: 'muted small' }, 'Orientativo: la IA calcula puntos del cuerpo sobre un vídeo plano. No ve la curva de la espalda ni lo que pasa de frente. Si algo duele, para.'));
      }
      reset('Analizar otra vez');
    } catch (error) {
      if (mine.stop) return;
      out.replaceChildren(h('p', { class: 'hint', id: 'analysis-fail' }, error.message));
      reset('Volver a intentarlo');
    }
  }

  return { button, out, cancel, clear: () => { cancel(); out.replaceChildren(); reset(); } };
}

function compare(guide) {
  let url = '';
  const video = h('video', { id: 'my-video', controls: true, muted: true, playsInline: true, loop: true });
  video.setAttribute('playsinline', '');
  const slow = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => {
    const on = slow.getAttribute('aria-pressed') !== 'true';
    slow.setAttribute('aria-pressed', String(on));
    video.playbackRate = on ? 0.35 : 1;
  } }, 'Cámara lenta');
  const ai = ANALYZABLE.includes(guide.id) ? analysis(guide, video) : null;
  const player = h('div', { hidden: true }, video, h('div', { class: 'buttons' }, slow), ai?.button, ai?.out);
  const file = h('input', { type: 'file', accept: 'video/*', id: 'video-file', onchange: () => {
    const picked = file.files[0];
    if (!picked) return;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(picked);
    ai?.clear();
    video.src = url;
    player.hidden = false;
  } });
  return {
    el: h('section', { class: 'block' }, field('Elige o graba un vídeo tuyo', file), player, h('p', { class: 'muted small' }, 'El vídeo no sale de tu móvil.')),
    stop: () => { ai?.cancel(); if (url) URL.revokeObjectURL(url); },
  };
}

function detail(root, ctx, guide) {
  const fig = figure(guide);
  const mine = compare(guide);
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
    h('ul', { class: 'list', id: 'guides' }, GUIDES.map((g) => row({ kind: g.id === 'carrera' ? 'k-run' : 'k-gym', title: g.title,
      detail: ANALYZABLE.includes(g.id) ? 'Figura, errores y análisis de tu vídeo' : 'Figura, pasos y errores', onclick: () => ctx.go('guide', { id: g.id }) }))),
    h('ul', { class: 'list' }, row({ kind: 'k-food', title: 'Medir tu grasa corporal', detail: 'Dónde pasar la cinta y cálculo automático', onclick: () => ctx.go('bodyfat'), attrs: { id: 'go-bodyfat' } })));
  if (ctx.params.missing) add(root, empty('Aún no hay tutorial de ese ejercicio.'));
  const list = h('ul', { class: 'list', id: 'all-exercises' });
  const search = h('input', { type: 'search', id: 'how-search', placeholder: 'Buscar: sentadilla, curl…', 'aria-label': 'Buscar ejercicio' });
  const paint = () => {
    const q = plainText(search.value.trim());
    const found = NAMES.filter((n) => plainText(n).includes(q)).sort((a, b) => a.localeCompare(b));
    list.replaceChildren(...found.map((n) => howRow(ctx, { title: n })));
    if (!found.length) list.replaceChildren(h('li', { class: 'row' }, h('div', { class: 'row-hit' }, 'No hay ninguno con ese nombre.')));
  };
  search.addEventListener('input', paint);
  paint();
  add(root, heading('Todos los ejercicios'), search, list);
}

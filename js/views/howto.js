// Ficha de un ejercicio por encima de lo que estés haciendo: no cierra el entreno ni el cronómetro.
import { h, iconButton, closeSheet, row } from '../ui.js';
import { howto, findExercise } from '../howto.js';
import { FIGURES } from '../poses.js';
import { figure } from '../figure.js';
import { guideFor } from '../guides.js';
import { currentLimits, limitFor, AREAS } from '../adapt.js';

let host = null, fig = null, opener = null;

export function closeHow() {
  fig?.stop();
  host?.remove();
  fig = host = null;
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}

export async function showHow(ctx, text) {
  const info = howto(text);
  if (!info) return;
  const limit = limitFor(info.name, currentLimits(ctx.user.profile ?? {}, await ctx.list('checks')));
  closeHow();
  opener = document.activeElement;
  const guide = guideFor(info.name);
  fig = info.figure ? figure({ ...FIGURES[info.figure], title: info.name }) : null;
  host = h('div', { id: 'howto', onclick: (e) => { if (e.target === host) closeHow(); }, onkeydown: (e) => { if (e.key === 'Escape') closeHow(); } },
    h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': info.name },
      h('div', { class: 'sheet-head' }, h('h2', {}, info.name), iconButton('close', 'Cerrar ficha', closeHow)),
      h('div', { class: 'sheet-body' },
        h('p', {}, info.what),
        limit && h('p', { class: 'muted warn' }, `Ojo: carga una zona que tienes apuntada (${AREAS[limit.area].toLowerCase()}). Hazlo solo sin dolor o cámbialo.`),
        fig && h('section', { class: 'block k-gym' }, fig.el),
        info.note && h('p', { class: 'muted small' }, info.note),
        h('h3', {}, 'Cómo se hace'), h('ol', { class: 'steps' }, info.steps.map((s) => h('li', {}, s))),
        h('h3', {}, 'Errores frecuentes'), h('ul', { class: 'bullets' }, info.errors.map((s) => h('li', {}, s))),
        guide && h('button', { type: 'button', class: 'wide', id: 'howto-full', onclick: () => { closeHow(); closeSheet(); ctx.go('guide', { id: guide.id }); } }, 'Tutorial completo y revisar mi vídeo'),
        h('a', { class: 'video-link', href: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${info.name} técnica correcta`)}`, target: '_blank', rel: 'noopener noreferrer' }, 'Buscar vídeos en YouTube'),
        h('p', { class: 'muted small' }, 'Pautas habituales de entrenadores; los vídeos de YouTube no están revisados por la app. Si algo duele, para.'))));
  document.body.append(host);
  host.close = closeHow; // cambiar de pantalla también la cierra
  host.querySelector('button').focus();
}

/** El texto con cada nombre de ejercicio convertido en botón que abre su ficha. */
export function named(ctx, text) {
  return String(text).split(/(, )/).flatMap((part) => {
    const found = findExercise(part);
    if (!found) return [part];
    const open = (e) => { e.stopPropagation(); showHow(ctx, found.name); };
    return [part.slice(0, found.start), h('button', { type: 'button', class: 'exname', 'data-how': found.name, onclick: open }, part.slice(found.start, found.end)), part.slice(found.end)];
  });
}

/** Fila de una lista que, si se reconoce el ejercicio, abre su ficha al tocarla. */
export function howRow(ctx, { kind, title, detail }) {
  const found = findExercise(title);
  if (!found) return row({ kind, title, detail });
  return row({ kind, title, detail, right: h('span', { class: 'howq', 'aria-hidden': 'true' }, '?'), onclick: () => showHow(ctx, found.name), attrs: { 'data-how': found.name } });
}

/** Botón redondo «?» para las filas que ya hacen otra cosa al tocarlas. */
export function howButton(ctx, name) {
  if (!findExercise(name)) return null;
  return h('button', { type: 'button', class: 'howq', 'data-how': name, 'aria-label': `Cómo se hace: ${name}`, onclick: (e) => { e.stopPropagation(); showHow(ctx, name); } }, '?');
}

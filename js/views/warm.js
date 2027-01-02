// Calentamiento a la vista antes de entrenar: la lista de hoy y hacerlo guiado (no se guarda como entreno).
import { add, h, sheet, closeSheet } from '../ui.js';
import { currentLimits } from '../adapt.js';
import { why } from '../science.js';
import { warmupFor } from '../warmup.js';
import { named } from './howto.js';

/** El calentamiento de una sesión para esta persona, hoy. */
export function warmup(ctx, session, checks, { short = false } = {}) {
  const p = ctx.user.profile ?? {};
  return warmupFor(session, { limits: currentLimits(p, checks), equipment: p.equipment, short });
}

const length = (seconds) => (seconds >= 120 ? `${Math.round(seconds / 60)} min` : `${seconds} s`);
const body = (ctx, warm) => [
  h('ol', { class: 'plan-list warm-list' }, warm.steps.map((s) => h('li', {}, h('span', {}, named(ctx, s.label)), ' ', h('span', { class: 'muted' }, length(s.seconds))))),
  h('p', { class: 'muted small' }, warm.note),
  why(warm.ids, 'Primero subir pulsaciones, luego mover las zonas de hoy y ensayar el gesto. Los ejercicios y los segundos son criterio de entrenador.', '¿En qué se basa?'),
];

// Quien acaba de calentar no necesita que se le vuelva a ofrecer al abrir la sesión.
export const markWarm = (ctx) => { ctx.warmedAt = Date.now(); };
const justWarmed = (ctx) => Date.now() - (ctx.warmedAt ?? 0) < 20 * 60e3;

/** Lanza el guiado; al acabar se llama a `back` para seguir con el entreno. */
export const guided = (ctx, warm, back) => ctx.go('player', { title: 'Calentamiento', kind: 'home', warmup: true, steps: warm.steps.map((s) => ({ ...s })), back });

/** Bloque encima del entreno. `done` lo oculta (ya calentado). */
export function warmCard(ctx, warm, back, done) {
  if (justWarmed(ctx)) return null;
  const card = h('section', { class: 'block k-run tagged', id: 'warmup' });
  add(card, h('h3', {}, `Antes: calentamiento, ${warm.minutes} min`),
    h('button', { type: 'button', class: 'primary k-run', id: 'warmup-go', onclick: () => guided(ctx, warm, back) }, 'Hacerlo guiado'),
    h('details', {}, h('summary', {}, 'Ver los ejercicios'), body(ctx, warm)),
    done && h('button', { type: 'button', class: 'wide', id: 'warmup-done', onclick: () => { card.remove(); markWarm(ctx); done(); } }, 'Ya he calentado'));
  return card;
}

/** Lo mismo en un panel, desde la portada o el calendario. */
export function warmSheet(ctx, warm, then) {
  sheet(`Calentamiento, ${warm.minutes} min`, body(ctx, warm),
    h('button', { type: 'button', class: 'primary k-run', id: 'warmup-go', onclick: () => { closeSheet(); guided(ctx, warm, then); } }, 'Hacerlo guiado'));
}

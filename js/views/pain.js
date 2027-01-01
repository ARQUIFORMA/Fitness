// Pregunta de dolor de 0 a 10 para las zonas con lesión; el plan se ajusta con lo que se apunta.
import { h, chips } from '../ui.js';
import { localDate } from '../logic.js';
import { AREAS, parseLimits, painLevel, PAIN_TEXT } from '../adapt.js';
import { why } from '../science.js';

/** Bloque con una fila 0-10 por zona (máximo 2), o null si no hay lesiones en el perfil. */
export function painAsk(ctx, question = '¿Dolor', saved = (/** @type {number} */ _pain) => {}) {
  const limits = parseLimits(ctx.user.profile?.limits).slice(0, 2);
  if (!limits.length) return null;
  return h('div', { class: 'pain' }, limits.map(({ area }) => {
    const note = h('p', { class: 'muted small', role: 'status' }, '0 es nada y 10 lo peor.');
    const save = async (pain) => {
      const date = localDate();
      // Una respuesta por zona y día: la última manda.
      const { _status, ...old } = (await ctx.list('checks')).find((c) => c.date === date && c.area === area) ?? {};
      await ctx.save('checks', { ...old, date, area, pain });
      note.textContent = PAIN_TEXT[painLevel(pain)];
      saved(pain);
    };
    return [h('p', {}, `${question} en ${AREAS[area].toLowerCase()}?`), chips(Array.from({ length: 11 }, (_, i) => [i, String(i)]), null, save, `Dolor en ${AREAS[area].toLowerCase()}`), note];
  }), why(['dolor'], 'Referencia orientativa, no un diagnóstico: si el dolor sigue, se hincha o la articulación falla, ve al fisio.'));
}

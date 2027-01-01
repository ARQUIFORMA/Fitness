// Tenerla como app en el móvil, y copia de seguridad para no perder nada al instalarla.
import { add, h, toast, sheet, download } from '../ui.js';
import { DEMO, api } from '../api.js';
import { localDate } from '../logic.js';
import { TABLES, parseBackup, restoreBackup } from '../backup.js';
import { saveProfile } from './profile.js';

/** ¿Se ha abierto desde su icono de la pantalla de inicio? */
export const standalone = () => matchMedia('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone === true;

const HIDDEN = 'fitness.install';

export async function localBackup(ctx) {
  const tables = await Promise.all(TABLES.map(async (t) => [t, (await ctx.list(t)).map(({ _status, ...row }) => row)]));
  return { profile: ctx.user.profile ?? {}, ...Object.fromEntries(tables) };
}

/** Descarga el archivo; dentro de la app instalada usa «Compartir», que permite guardarlo en Archivos. */
export async function saveFile(name, text, type) {
  const file = new File([text], name, { type });
  if (standalone() && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  download(name, text, type);
}

export async function exportJson(ctx) {
  const data = DEMO ? await localBackup(ctx) : await api.export();
  await saveFile(`fitness-${localDate()}.json`, JSON.stringify(data, null, 2), 'application/json');
}

/** Botón «Restaurar copia». Solo en la demo: con servidor los datos vuelven al entrar. */
export function restoreButton(ctx) {
  const input = h('input', { type: 'file', id: 'restore-file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (file.size > 20e6) return toast('El archivo es demasiado grande (máximo 20 MB)');
    try {
      const { profile, records, bad } = parseBackup(await file.text());
      const added = await restoreBackup(ctx.store, records);
      if (Object.keys(profile).length) await saveProfile(ctx, profile);
      ctx.go('home');
      toast(added ? `Copia restaurada: ${added} registros${bad ? `, ${bad} no se han podido leer` : ''}` : 'Ya tenías todo lo de esa copia');
    } catch (e) {
      toast(e.message);
    }
  } });
  return [h('button', { type: 'button', class: 'wide', id: 'restore', onclick: () => input.click() }, 'Restaurar copia (JSON)'), input];
}

export function installSheet(ctx) {
  sheet('Como app en tu móvil',
    DEMO && h('section', {},
      h('h3', {}, 'Antes, guarda tus datos'),
      h('p', {}, 'En el iPhone la app instalada empieza vacía: no ve lo que tienes en Safari.'),
      h('button', { type: 'button', class: 'wide', id: 'install-export', onclick: () => exportJson(ctx).catch((e) => toast(e.message)) }, 'Guardar copia')),
    h('h3', {}, 'iPhone (Safari)'),
    h('ol', { class: 'bullets' },
      h('li', {}, 'Toca Compartir, el cuadrado con la flecha. En algunos iPhone está dentro de ⋯.'),
      h('li', {}, 'Baja y toca «Añadir a pantalla de inicio».'),
      h('li', {}, 'Deja activado «Abrir como app web», si aparece, y toca «Añadir».'),
      DEMO && h('li', {}, 'Abre Fitness desde el icono nuevo y toca «Restaurar copia».')),
    h('h3', {}, 'Android (Chrome)'),
    h('p', {}, 'Menú ⋮ y «Instalar aplicación» o «Añadir a pantalla de inicio».'));
}

/** Aviso en la portada: cómo instalarla o, recién instalada y vacía, cómo recuperar los datos. */
export function installCard(ctx, empty) {
  if (standalone()) {
    if (!DEMO || !empty) return null;
    return h('section', { class: 'block', id: 'restore-card' }, h('h3', {}, '¿Ya la usabas en Safari?'),
      h('p', { class: 'muted' }, 'Carga aquí la copia que guardaste y lo tienes todo otra vez.'), restoreButton(ctx));
  }
  if (localStorage.getItem(HIDDEN) || !matchMedia('(pointer: coarse)').matches) return null;
  const card = h('section', { class: 'block', id: 'install-card' });
  add(card, h('h3', {}, 'Tenla como una app'), h('p', { class: 'muted' }, 'Con su icono en la pantalla de inicio y a pantalla completa.'),
    h('div', { class: 'buttons' },
      h('button', { type: 'button', class: 'solid k-run', id: 'install-how', onclick: () => installSheet(ctx) }, 'Cómo hacerlo'),
      h('button', { type: 'button', id: 'install-no', onclick: () => { localStorage.setItem(HIDDEN, '1'); card.remove(); } }, 'Ahora no')));
  return card;
}

// Tenerla como app en el móvil, y pasar o guardar los datos para no perderlos.
// En iPhone, Safari y el icono de la pantalla de inicio guardan cada uno sus propios datos.
import { add, h, toast, sheet, download } from '../ui.js';
import { LOCAL, api } from '../api.js';
import { localDate } from '../logic.js';
import { TABLES, parseBackup, restoreBackup, describe } from '../backup.js';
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
  const data = LOCAL ? await localBackup(ctx) : await api.export();
  await saveFile(`fitness-${localDate()}.json`, JSON.stringify(data, null, 2), 'application/json');
}

/** Carga una copia (pegada o de archivo) y cuenta qué traía. */
async function loadCopy(ctx, text) {
  const { profile, records, bad } = parseBackup(text);
  const added = await restoreBackup(ctx.store, records);
  const own = Object.keys(profile).length;
  if (own) await saveProfile(ctx, profile);
  ctx.go('home');
  const what = describe(records);
  const [title, message] = added ? ['Datos cargados', `Traía ${what || 'apuntes sueltos'}.${bad ? ` ${bad} no se han podido leer.` : ''}`]
    : records.length ? ['Ya tenías todo', `La copia trae ${what || 'apuntes sueltos'} y ya estaban aquí.`]
      : ['La copia venía sin entrenos', `${bad ? `No se han podido leer ${bad} apuntes. ` : own ? 'Solo traía tu perfil. ' : ''}Cópiala desde el sitio donde sí ves tus datos (Safari o el icono).`];
  sheet(title, h('p', { id: 'load-result' }, message));
}

/** Botón «Restaurar copia» (archivo). Solo sin servidor: con él los datos vuelven al entrar. */
export function restoreButton(ctx) {
  const input = h('input', { type: 'file', id: 'restore-file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (file.size > 20e6) return toast('El archivo es demasiado grande (máximo 20 MB)');
    try { await loadCopy(ctx, await file.text()); } catch (e) { toast(e.message); }
  } });
  return [h('button', { type: 'button', class: 'wide', id: 'restore', onclick: () => input.click() }, 'Restaurar copia de un archivo'), input];
}

/** Copia todos los datos al portapapeles, para pegarlos en el icono (o al revés). */
export async function copyData(ctx) {
  const text = localBackup(ctx).then((data) => JSON.stringify(data));
  try {
    try {
      // Safari solo deja copiar si se pide en el mismo toque: el texto se le da como promesa.
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })]);
    } catch {
      await navigator.clipboard.writeText(await text);
    }
    sheet('Datos copiados', h('p', { id: 'copied' }, 'Ahora abre Fitness en el otro sitio (el icono de inicio) y toca «Pegar mis datos».'));
  } catch {
    const box = h('textarea', { class: 'clip', id: 'clip-out', readOnly: true, 'aria-label': 'Tus datos', value: await text });
    sheet('Copia tus datos a mano', h('p', {}, 'No se ha podido copiar solo. Toca el cuadro, «Seleccionar todo» y «Copiar».'), box);
  }
}

function pasteSheet(ctx, message) {
  const box = h('textarea', { class: 'clip', id: 'clip-in', 'aria-label': 'Pega aquí tus datos', placeholder: 'Mantén pulsado y elige Pegar' });
  sheet('Pegar mis datos',
    message && h('p', { class: 'hint', id: 'paste-error' }, message),
    h('p', {}, 'Pega aquí lo que copiaste con «Copiar mis datos».'), box,
    h('button', { type: 'button', class: 'primary', id: 'clip-load', onclick: async () => {
      try { await loadCopy(ctx, box.value); } catch (e) { toast(e.message); }
    } }, 'Cargar'));
}

/** Pega lo copiado; si el móvil no deja leer el portapapeles, se pega en un cuadro. */
export async function pasteData(ctx) {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { /* sin permiso: a mano */ }
  if (!text) return pasteSheet(ctx, '');
  try { await loadCopy(ctx, text); } catch (e) { pasteSheet(ctx, `Lo que tenías copiado no vale: ${e.message.toLowerCase()}.`); }
}

export const copyButton = (ctx, cls = 'wide') => h('button', { type: 'button', class: cls, id: 'copy-data', onclick: () => copyData(ctx).catch((e) => toast(e.message)) }, 'Copiar mis datos');
export const pasteButton = (ctx, cls = 'wide') => h('button', { type: 'button', class: cls, id: 'paste-data', onclick: () => pasteData(ctx).catch((e) => toast(e.message)) }, 'Pegar mis datos');

export function installSheet(ctx) {
  sheet('Como app en tu móvil',
    LOCAL && h('section', {},
      h('h3', {}, 'Antes, copia tus datos'),
      h('p', {}, 'En el iPhone la app instalada empieza vacía: no ve lo que tienes en Safari.'),
      copyButton(ctx)),
    h('h3', {}, 'iPhone (Safari)'),
    h('ol', { class: 'bullets' },
      h('li', {}, 'Toca Compartir, el cuadrado con la flecha. En algunos iPhone está dentro de ⋯.'),
      h('li', {}, 'Baja y toca «Añadir a pantalla de inicio».'),
      h('li', {}, 'Deja activado «Abrir como app web», si aparece, y toca «Añadir».'),
      LOCAL && h('li', {}, 'Abre Fitness desde el icono nuevo y toca «Pegar mis datos». Desde entonces usa solo el icono.')),
    h('h3', {}, 'Android (Chrome)'),
    h('p', {}, 'Menú ⋮ y «Instalar aplicación» o «Añadir a pantalla de inicio».'));
}

/** Aviso en la portada: cómo instalarla o, recién instalada y vacía, cómo traer los datos. */
export function installCard(ctx, empty) {
  if (standalone()) {
    if (!LOCAL || !empty) return null;
    return h('section', { class: 'block', id: 'restore-card' }, h('h3', {}, '¿Ya la usabas en Safari?'),
      h('ol', { class: 'bullets' },
        h('li', {}, 'Abre la web en Safari y toca «Copiar mis datos» (en Perfil).'),
        h('li', {}, 'Vuelve aquí y toca «Pegar mis datos».')),
      pasteButton(ctx, 'primary'), restoreButton(ctx));
  }
  if (localStorage.getItem(HIDDEN) || !matchMedia('(pointer: coarse)').matches) return null;
  const card = h('section', { class: 'block', id: 'install-card' });
  add(card, h('h3', {}, 'Tenla como una app'), h('p', { class: 'muted' }, 'Con su icono en la pantalla de inicio y a pantalla completa.'),
    LOCAL && !empty && h('p', { class: 'small' }, 'El icono y Safari guardan los datos por separado: si ya lo tienes, copia aquí y pega allí.'),
    LOCAL && !empty && copyButton(ctx, 'primary'),
    h('div', { class: 'buttons' },
      h('button', { type: 'button', class: 'solid k-run', id: 'install-how', onclick: () => installSheet(ctx) }, 'Cómo hacerlo'),
      h('button', { type: 'button', id: 'install-no', onclick: () => { localStorage.setItem(HIDDEN, '1'); card.remove(); } }, 'Ahora no')));
  return card;
}

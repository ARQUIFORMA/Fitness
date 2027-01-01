import { api, DEMO } from '../api.js';
import { add, h, field, options, toast, unlockAudio, beep, flash, alertOn, setAlert } from '../ui.js';
import { toCsv, localDate } from '../logic.js';
import { allSources } from '../science.js';
import { localBackup, saveFile, exportJson, restoreButton, installSheet, standalone } from './install.js';

export const GOALS = [['', 'Sin elegir'], ['atleta', 'Atleta completo (tipo militar)'], ['recomposicion', 'Perder grasa y ganar músculo'],
  ['fuerza', 'Ganar fuerza'], ['resistencia', 'Ganar resistencia'], ['hyrox', 'HYROX'], ['salud', 'Mantenerme y salud']];
export const EQUIPMENT = { gimnasio: 'Gimnasio completo', casa: 'Casa', pista: 'Pista', piscina: 'Piscina' };

/** Guarda cambios sueltos del perfil (planes, datos corporales). */
export async function saveProfile(ctx, changes) {
  const { user } = await api.profile(changes);
  ctx.setUser(user);
}

export async function render(root, ctx) {
  const p = ctx.user.profile ?? {};
  const goal = h('select', { id: 'goal', value: p.goal ?? '' }, options(GOALS));
  const days = h('input', { id: 'days', type: 'number', min: '1', max: '7', value: String(p.days_week ?? '') });
  const minutes = h('input', { id: 'minutes', type: 'number', min: '10', max: '300', value: String(p.session_min ?? '') });
  const owned = String(p.equipment ?? '').split(',');
  const equipment = Object.keys(EQUIPMENT).map((k) => h('input', { type: 'checkbox', value: k, checked: owned.includes(k) }));
  const injuries = h('textarea', { id: 'injuries', maxlength: '500', value: p.injuries ?? '' });
  const unit = h('select', { id: 'unit', value: p.unit || 'kg' }, options([['kg', 'Kilos'], ['lb', 'Libras']]));
  const theme = h('select', { id: 'theme', value: localStorage.getItem('fitness.theme') ?? 'auto', onchange: () => {
    localStorage.setItem('fitness.theme', theme.value);
    if (theme.value === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme.value;
  } }, options([['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']]));
  const table = h('select', { id: 'table' }, options([['sets', 'Series'], ['sessions', 'Sesiones'], ['runs', 'Actividades'], ['foods', 'Comida'], ['routines', 'Rutinas'], ['splits', 'HYROX'], ['body', 'Peso y medidas'], ['marks', 'Marcas y objetivos']]));
  const confirmText = h('input', { id: 'confirm-delete', placeholder: 'BORRAR', autocomplete: 'off' });
  const sex = h('select', { id: 'sex', value: p.sex ?? '' }, options([['', 'Sin indicar'], ['h', 'Hombre'], ['m', 'Mujer']]));
  const born = h('input', { id: 'born', inputmode: 'numeric', placeholder: 'Año', value: String(p.birth_year ?? '') });
  const height = h('input', { id: 'height', inputmode: 'numeric', placeholder: 'cm', value: String(p.height_cm ?? '') });
  const activity = h('select', { id: 'activity', value: p.activity || 'moderado' }, options([['sedentario', 'Poca'], ['ligero', 'Ligera'], ['moderado', 'Moderada'], ['alto', 'Alta']]));
  const { pending, errors } = ctx.status;

  async function submit(event) {
    event.preventDefault();
    const year = born.value ? Number(born.value) : '', cm = height.value ? Number(height.value) : '';
    if (year !== '' && !(Number.isInteger(year) && year >= 1920 && year <= 2020)) return toast('Revisa el año de nacimiento');
    if (cm !== '' && !(Number.isInteger(cm) && cm >= 100 && cm <= 250)) return toast('La altura va en centímetros');
    try {
      await saveProfile(ctx, {
        sex: sex.value, birth_year: year, height_cm: cm, activity: activity.value,
        goal: goal.value, days_week: days.value ? Number(days.value) : '', session_min: minutes.value ? Number(minutes.value) : '',
        equipment: equipment.filter((c) => c.checked).map((c) => c.value).join(','), injuries: injuries.value.trim(), unit: unit.value,
      });
      toast('Perfil guardado');
    } catch (e) {
      toast(e.status ? e.message : 'El perfil necesita conexión para guardarse');
    }
  }

  async function exportData(kind) {
    try {
      if (kind === 'json') await exportJson(ctx);
      else {
        const data = DEMO ? await localBackup(ctx) : await api.export();
        await saveFile(`fitness-${table.value}-${localDate()}.csv`, `\ufeff${toCsv(data[table.value])}`, 'text/csv');
      }
      if (pending) toast('Ojo: lo pendiente de sincronizar no va incluido');
    } catch (e) {
      toast(e.message);
    }
  }

  const alertCheck = (id, name, label) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', id, checked: alertOn(name), onchange: (e) => setAlert(name, e.target.checked) }), h('span', {}, label));
  const testAlert = () => {
    unlockAudio();
    beep();
    flash('go', 'Así te aviso', alertOn('sound') ? 'Con sonido' : 'En silencio');
    if (!alertOn('sound') && !alertOn('flash')) toast('Tienes el sonido y los destellos apagados');
  };

  add(root, 
    h('form', { class: 'block', onsubmit: submit },
      h('h3', {}, ctx.user.name || 'Tu perfil'),
      field('Objetivo', goal),
      h('div', { class: 'grid' }, field('Días por semana', days), field('Minutos por sesión', minutes)),
      h('fieldset', {}, h('legend', {}, 'Equipamiento'), equipment.map((c) => h('label', { class: 'check' }, c, EQUIPMENT[c.value]))),
      h('h3', {}, 'Para calcular tus calorías'),
      h('div', { class: 'grid' }, field('Sexo', sex), field('Año de nacimiento', born), field('Altura (cm)', height), field('Actividad diaria', activity)),
      field('Lesiones o limitaciones', injuries),
      field('Unidad de peso', unit),
      h('button', { class: 'primary', id: 'save-profile' }, 'Guardar perfil')),
    h('section', { class: 'block', id: 'alerts' }, h('h3', {}, 'Avisos'),
      alertCheck('sound-on', 'sound', 'Sonido: pitidos y voz'),
      alertCheck('flash-on', 'flash', 'Destellos de color en la pantalla'),
      h('button', { type: 'button', class: 'wide', id: 'test-alert', onclick: testAlert }, 'Probar aviso'),
      h('p', { class: 'muted small' }, 'Los avisos solo saltan con la app abierta a la vista. Con el móvil bloqueado o en otra app, no.')),
    h('section', { class: 'block' }, h('h3', {}, 'Apariencia'), field('Tema', theme)),
    !standalone() && h('section', { class: 'block' }, h('h3', {}, 'Como app en tu móvil'),
      h('button', { type: 'button', class: 'wide', id: 'install-open', onclick: () => installSheet(ctx) }, 'Ponerla en la pantalla de inicio')),
    h('section', { class: 'block' }, h('h3', {}, 'En qué se basan los consejos'), h('button', { type: 'button', id: 'profile-sources', onclick: allSources }, 'Fuentes científicas')),
    DEMO ? h('section', { class: 'block' },
      h('h3', {}, 'Demo'),
      h('p', {}, 'Los datos se guardan solo en este móvil y no pasarán a la app definitiva. Exporta de vez en cuando.'))
    : h('section', { class: 'block' },
      h('h3', {}, 'Sincronización'),
      h('p', {}, `${pending} pendientes · ${errors.length} con error`),
      errors.length > 0 && h('ul', { class: 'list' }, errors.map((r) => h('li', {},
        h('span', {}, `${r.table}: ${r.error}`),
        h('button', { onclick: async () => { if (confirm('¿Descartar este cambio?')) { await ctx.store.del(r.id); await ctx.sync.report('synced'); ctx.render(); } } }, 'Descartar')))),
      h('button', { onclick: async () => { await ctx.sync.retryErrors(); ctx.render(); } }, 'Sincronizar ahora')),
    h('section', { class: 'block' },
      h('h3', {}, 'Tus datos'),
      h('button', { class: 'wide', id: 'export-json', onclick: () => exportData('json') }, 'Exportar todo (JSON)'),
      DEMO && restoreButton(ctx),
      field('Tabla', table),
      h('button', { onclick: () => exportData('csv') }, 'Exportar tabla (CSV)'),
      !DEMO && h('button', { id: 'logout', onclick: ctx.logout }, 'Cerrar sesión'),
      h('details', {}, h('summary', {}, DEMO ? 'Borrar los datos de este móvil' : 'Borrar mi cuenta'),
        h('p', {}, `Se eliminan todos tus datos ${DEMO ? 'de este móvil' : 'de la hoja'}. No se puede deshacer. Escribe BORRAR.`),
        confirmText,
        h('button', { class: 'danger', onclick: async () => {
          if (confirmText.value !== 'BORRAR') return toast('Escribe BORRAR para confirmar');
          try { await api.deleteAccount('BORRAR'); await ctx.forget(); } catch (e) { toast(e.message); }
        } }, 'Borrar definitivamente'))),
  );
}

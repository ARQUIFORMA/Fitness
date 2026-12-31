import { api, DEMO } from '../api.js';
import { h, field, options, toast, download } from '../ui.js';
import { toCsv, localDate } from '../logic.js';

const EQUIPMENT = { gimnasio: 'Gimnasio completo', casa: 'Casa', pista: 'Pista', piscina: 'Piscina' };

export async function render(root, ctx) {
  const p = ctx.user.profile ?? {};
  const goal = h('select', { id: 'goal', value: p.goal ?? '' }, options([['', 'Sin elegir'], ['hyrox', 'HYROX'], ['recomposicion', 'Recomposición'], ['fuerza', 'Fuerza'], ['resistencia', 'Resistencia'], ['salud', 'Salud']]));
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
  const table = h('select', { id: 'table' }, options([['sets', 'Series'], ['sessions', 'Sesiones'], ['splits', 'HYROX'], ['body', 'Peso y medidas']]));
  const confirmText = h('input', { id: 'confirm-delete', placeholder: 'BORRAR', autocomplete: 'off' });
  const { pending, errors } = ctx.status;

  async function saveProfile(event) {
    event.preventDefault();
    try {
      const { user } = await api.profile({
        goal: goal.value, days_week: days.value ? Number(days.value) : '', session_min: minutes.value ? Number(minutes.value) : '',
        equipment: equipment.filter((c) => c.checked).map((c) => c.value).join(','), injuries: injuries.value.trim(), unit: unit.value,
      });
      ctx.setUser(user);
      toast('Perfil guardado');
    } catch (e) {
      toast(e.status ? e.message : 'El perfil necesita conexión para guardarse');
    }
  }

  async function localData() {
    const tables = await Promise.all(['sessions', 'sets', 'splits', 'body'].map(async (t) => [t, (await ctx.list(t)).map(({ _status, ...row }) => row)]));
    return { profile: ctx.user.profile ?? {}, ...Object.fromEntries(tables) };
  }

  async function exportData(kind) {
    try {
      const data = DEMO ? await localData() : await api.export();
      if (kind === 'json') download(`fitness-${localDate()}.json`, JSON.stringify(data, null, 2), 'application/json');
      else download(`fitness-${table.value}-${localDate()}.csv`, `\ufeff${toCsv(data[table.value])}`, 'text/csv');
      if (pending) toast('Ojo: lo pendiente de sincronizar no va incluido');
    } catch (e) {
      toast(e.message);
    }
  }

  root.append(
    h('form', { class: 'card', onsubmit: saveProfile },
      h('h3', {}, ctx.user.name || 'Tu perfil'),
      field('Objetivo', goal),
      h('div', { class: 'grid' }, field('Días por semana', days), field('Minutos por sesión', minutes)),
      h('fieldset', {}, h('legend', {}, 'Equipamiento'), equipment.map((c) => h('label', { class: 'check' }, c, EQUIPMENT[c.value]))),
      field('Lesiones o limitaciones', injuries),
      field('Unidad de peso', unit),
      h('button', { class: 'primary', id: 'save-profile' }, 'Guardar perfil')),
    h('section', { class: 'card' }, h('h3', {}, 'Apariencia'), field('Tema', theme)),
    DEMO ? h('section', { class: 'card' },
      h('h3', {}, 'Demo'),
      h('p', {}, 'Los datos se guardan solo en este móvil y no pasarán a la app definitiva. Exporta de vez en cuando.'))
    : h('section', { class: 'card' },
      h('h3', {}, 'Sincronización'),
      h('p', {}, `${pending} pendientes · ${errors.length} con error`),
      errors.length > 0 && h('ul', { class: 'list' }, errors.map((r) => h('li', {},
        h('span', {}, `${r.table}: ${r.error}`),
        h('button', { onclick: async () => { if (confirm('¿Descartar este cambio?')) { await ctx.store.del(r.id); await ctx.sync.report('synced'); ctx.render(); } } }, 'Descartar')))),
      h('button', { onclick: async () => { await ctx.sync.retryErrors(); ctx.render(); } }, 'Sincronizar ahora')),
    h('section', { class: 'card' },
      h('h3', {}, 'Tus datos'),
      h('button', { id: 'export-json', onclick: () => exportData('json') }, 'Exportar todo (JSON)'),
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

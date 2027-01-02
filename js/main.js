import { api, LOCAL } from './api.js';
import { openStore } from './store.js';
import { createSync } from './sync.js';
import { h, toast, icon, closeSheet, alertOn, setAlert, paintSound } from './ui.js';
import { watchUpdates } from './update.js';

const $ = (id) => /** @type {any} */ (document.getElementById(id));
const TABS = { home: ['Hoy', 'home'], train: ['Entrenar', 'dumbbell'], run: ['Correr', 'run'], food: ['Comida', 'food'], progress: ['Progreso', 'chart'] };
// Pantallas sin pestaña propia: [pestaña que queda marcada, título]
const SUB = { plan: ['home', 'Mi plan'], workout: ['train', 'Entreno'], player: ['train', 'Guiado'], hyrox: ['train', 'Simulacro'], checklist: ['train', 'Sesión'], guide: ['train', 'Técnica'], bodyfat: ['progress', 'Grasa corporal'], mark: ['progress', 'Marca'], calendar: ['home', 'Calendario'], assess: ['home', 'Test inicial'], profile: [null, 'Perfil'], reps: ['progress', 'Apuntar'], adjust: ['home', 'Ajustar'], meta: ['home', 'Tu meta'] };
const PENDING = [['workout', 'workout', 'Tienes un entreno a medias. Continuar'], ['assess', 'assess', 'Test a medias. Continuar'],
  ['hyrox', 'hyrox', 'Simulacro en marcha. Continuar'], ['gps', 'run', 'Grabación sin terminar. Continuar'], ['checklist', 'checklist', 'Sesión a medias. Continuar']];
const CACHE_KEY = 'fitness.user';
let view = 'home';
let cleanup = null;
let renderCount = 0;
let lastReauth = 0;

/** @type {any} */
const ctx = {
  user: null,
  store: null,
  sync: null,
  params: {},
  status: { state: 'synced', pending: 0, errors: [] },
  async list(table) {
    return (await ctx.store.all()).filter((r) => r.table === table && !r.data.deleted).map((r) => ({ ...r.data, _status: r.status }));
  },
  async save(table, data) {
    const { _status, ...clean } = data;
    const row = await ctx.sync.save(table, clean);
    ctx.sync.flush();
    return row;
  },
  async remove(id) {
    await ctx.sync.remove(id);
    ctx.sync.flush();
  },
  // Estado de lo que está en marcha (entreno, simulacro, grabación): sobrevive a recargar.
  load: (name) => JSON.parse(localStorage.getItem(`fitness.${name}.${ctx.user.id}`) ?? 'null'),
  keep(name, value) {
    const key = `fitness.${name}.${ctx.user.id}`;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  },
  go(name, params = {}) {
    view = name;
    ctx.params = params;
    closeSheet();
    document.getElementById('howto')?.close();
    render();
    scrollTo(0, 0);
  },
  render,
  setUser(user) {
    ctx.user = user;
    localStorage.setItem(CACHE_KEY, JSON.stringify({ id: user.id, name: user.name, profile: user.profile, needsConsent: false }));
  },
  async logout() {
    if (ctx.status.pending && !confirm(`Tienes ${ctx.status.pending} cambios sin sincronizar y se perderán. ¿Cerrar sesión?`)) return;
    try { await api.logout(); } catch { return toast('Necesitas conexión para cerrar sesión'); }
    await ctx.forget();
  },
  async forget() {
    await ctx.store.wipe();
    localStorage.removeItem(CACHE_KEY);
    for (const name of ['hyrox', 'workout', 'gps', 'checklist', 'medidas', 'assess']) ctx.keep(name, null);
    location.reload();
  },
};

async function render() {
  const turn = ++renderCount;
  const module = await import(`./views/${view}.js`);
  const node = h('div', { class: `view view-${view}` });
  const clean = await module.render(node, ctx);
  if (turn !== renderCount) return clean?.();
  cleanup?.();
  cleanup = clean;
  $('title').textContent = (TABS[view] ?? SUB[view])[TABS[view] ? 0 : 1];
  // Lo que está en marcha se ve desde cualquier pantalla, también tras cerrar la app.
  for (const [key, target, text] of PENDING) {
    if (view !== target && ctx.load(key)) node.prepend(h('button', { type: 'button', class: 'banner', onclick: () => ctx.go(target) }, text));
  }
  $('main').replaceChildren(node);
  const tab = TABS[view] ? view : SUB[view][0];
  for (const b of $('nav').children) b.setAttribute('aria-current', String(b.dataset.view === tab));
}

function onState(status) {
  ctx.status = status;
  const { state, pending, errors } = status;
  const badge = $('sync');
  // Sin servidor no hay nada que sincronizar: la etiqueta solo sale si algo falla.
  badge.hidden = LOCAL && !errors.length;
  badge.dataset.state = errors.length ? 'error' : state;
  badge.textContent = errors.length ? `${errors.length} con error`
    : state === 'offline' ? `Sin conexión, ${pending} pendientes`
    : state === 'auth' ? 'Vuelve a entrar'
    : pending ? `${pending} pendientes` : 'Sincronizado';
  for (const el of $('main').querySelectorAll('[data-id]')) {
    ctx.store.get(el.dataset.id).then((r) => { if (r) el.dataset.status = r.status; });
  }
  if (state === 'auth' && Date.now() - lastReauth > 30000) {
    lastReauth = Date.now();
    setTimeout(resume, 0);
  }
}

function chrome(visible) {
  $('nav').hidden = !visible;
  $('me').hidden = !visible;
  $('mute').hidden = !visible;
}

async function showLogin(info) {
  chrome(false);
  closeSheet();
  cleanup?.();
  cleanup = null;
  renderCount++;
  (await import('./views/login.js')).renderLogin($('main'), info, enter);
}

async function enter(user, offline = false) {
  if (user.needsConsent) {
    chrome(false);
    (await import('./views/login.js')).renderConsent($('main'), enter);
    return;
  }
  if (ctx.user?.id !== user.id) {
    ctx.store = await openStore(user.id);
    ctx.sync = createSync({ store: ctx.store, api, onState });
  }
  ctx.setUser(user);
  chrome(true);
  await ctx.sync.report(offline ? 'offline' : 'synced');
  await render();
  refresh(); // también sin conexión: así quedan programados los reintentos
}

async function refresh() {
  await ctx.sync.flush();
  try {
    const changed = await ctx.sync.pull();
    // No se repinta mientras se escribe ni con un panel abierto o un entreno guiado en marcha.
    if (changed && $('sheet').hidden && view !== 'player' && view !== 'assess' && view !== 'reps' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) await render();
  } catch { /* se reintentará al volver la conexión */ }
}

/** Al volver la conexión o la app a primer plano. */
async function resume() {
  if (!ctx.user) return;
  try {
    const info = await api.session();
    if (!info.user) return showLogin(info);
    if (info.user.needsConsent || info.user.id !== ctx.user.id) return enter(info.user);
    ctx.setUser(info.user);
    await refresh();
  } catch { /* sigue sin conexión */ }
}

async function boot() {
  let info = null;
  try { info = await api.session(); } catch { /* sin conexión */ }
  if (info?.user) return enter(info.user);
  if (info) return showLogin(info);
  const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
  if (cached) return enter(cached, true);
  $('main').replaceChildren(h('section', { class: 'block' },
    h('p', {}, 'Necesitas conexión para entrar la primera vez.'),
    h('button', { class: 'primary', onclick: boot }, 'Reintentar')));
}

$('nav').append(...Object.entries(TABS).map(([id, [label, ico]]) =>
  h('button', { type: 'button', 'data-view': id, onclick: () => ctx.go(id) }, icon(ico), h('span', {}, label))));
$('me').append(icon('user'));
$('me').onclick = () => ctx.go('profile');
for (const b of document.querySelectorAll('[data-sound]')) /** @type {any} */ (b).onclick = () => setAlert('sound', !alertOn('sound'));
paintSound();
addEventListener('online', resume);
addEventListener('offline', () => { if (ctx.sync) ctx.sync.report('offline'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resume(); });
navigator.serviceWorker?.register('sw.js');
watchUpdates($('update'));
boot();

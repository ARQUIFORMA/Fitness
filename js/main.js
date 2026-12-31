import { api, DEMO } from './api.js';
import { openStore } from './store.js';
import { createSync } from './sync.js';
import { h, toast } from './ui.js';

const $ = (id) => /** @type {any} */ (document.getElementById(id));
const VIEWS = { gym: 'Gym', hyrox: 'HYROX', body: 'Peso', profile: 'Perfil' };
const CACHE_KEY = 'fitness.user';
let view = 'gym';
let cleanup = null;
let renderCount = 0;
let lastReauth = 0;

/** @type {any} */
const ctx = {
  user: null,
  store: null,
  sync: null,
  status: { state: 'synced', pending: 0, errors: [] },
  async list(table) {
    return (await ctx.store.all()).filter((r) => r.table === table && !r.data.deleted).map((r) => ({ ...r.data, _status: r.status }));
  },
  async save(table, data) {
    const row = await ctx.sync.save(table, data);
    ctx.sync.flush();
    return row;
  },
  async remove(id) {
    await ctx.sync.remove(id);
    ctx.sync.flush();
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
    localStorage.removeItem(`fitness.hyrox.${ctx.user.id}`);
    location.reload();
  },
};

async function render() {
  const turn = ++renderCount;
  const module = await import(`./views/${view}.js`);
  const node = h('div');
  const clean = await module.render(node, ctx);
  if (turn !== renderCount) return clean?.();
  cleanup?.();
  cleanup = clean;
  $('main').replaceChildren(node);
  for (const b of $('nav').children) b.setAttribute('aria-current', String(b.dataset.view === view));
}

function onState(status) {
  ctx.status = status;
  const { state, pending, errors } = status;
  const badge = $('sync');
  badge.dataset.state = errors.length ? 'error' : state;
  badge.textContent = errors.length ? `⚠ ${errors.length} con error`
    : DEMO ? 'Demo · solo en este móvil'
    : state === 'offline' ? `Sin conexión · ${pending} pendientes`
    : state === 'auth' ? 'Vuelve a entrar'
    : pending ? `↑ ${pending} pendientes` : '✓ Sincronizado';
  for (const el of $('main').querySelectorAll('[data-id]')) {
    ctx.store.get(el.dataset.id).then((r) => { if (r) el.dataset.status = r.status; });
  }
  if (state === 'auth' && Date.now() - lastReauth > 30000) {
    lastReauth = Date.now();
    setTimeout(resume, 0);
  }
}

async function showLogin(info) {
  $('nav').hidden = true;
  cleanup?.();
  cleanup = null;
  renderCount++;
  (await import('./views/login.js')).renderLogin($('main'), info, enter);
}

async function enter(user, offline = false) {
  if (user.needsConsent) {
    $('nav').hidden = true;
    (await import('./views/login.js')).renderConsent($('main'), enter);
    return;
  }
  if (ctx.user?.id !== user.id) {
    ctx.store = await openStore(user.id);
    ctx.sync = createSync({ store: ctx.store, api, onState });
  }
  ctx.setUser(user);
  $('nav').hidden = false;
  await ctx.sync.report(offline ? 'offline' : 'synced');
  await render();
  refresh(); // también sin conexión: así quedan programados los reintentos
}

async function refresh() {
  await ctx.sync.flush();
  try {
    const changed = await ctx.sync.pull();
    if (changed && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) await render();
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
  $('main').replaceChildren(h('section', { class: 'card' },
    h('p', {}, 'Necesitas conexión para entrar la primera vez.'),
    h('button', { class: 'primary', onclick: boot }, 'Reintentar')));
}

$('nav').append(...Object.entries(VIEWS).map(([id, label]) =>
  h('button', { type: 'button', 'data-view': id, onclick: () => { view = id; render(); } }, label)));
addEventListener('online', resume);
addEventListener('offline', () => { if (ctx.sync) ctx.sync.report('offline'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resume(); });
navigator.serviceWorker?.register('sw.js');
boot();

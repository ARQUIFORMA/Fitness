// Helpers de DOM. Todo el texto entra como nodos de texto (sin innerHTML): sin XSS.

const kids = (children) => children.flat(Infinity).filter((c) => c != null && c !== false && c !== '');
/** Como append, pero ignora lo vacío (para condiciones en línea). */
export const add = (parent, ...children) => parent.append(...kids(children));

/**
 * @param {string} tag
 * @param {Record<string, any>} [attrs]
 * @returns {any}
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  add(el, children);
  // Los atributos van después de los hijos para que <select value> funcione.
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  return el;
}

/** @returns {any} */
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

export const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
export const options = (entries) => entries.map(([value, text]) => h('option', { value: String(value) }, text));

const $ = (id) => /** @type {any} */ (document.getElementById(id));

let toastTimer;
export function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4000);
}

// ---------- Avisos: sonido y destellos de color (se eligen en cada móvil) ----------
export const alertOn = (name) => localStorage.getItem(`fitness.${name}`) !== 'off'; // 'sound' o 'flash'

/** Pinta los botones de silencio (cabecera y barra de descanso). */
export function paintSound() {
  const on = alertOn('sound');
  for (const b of document.querySelectorAll('[data-sound]')) {
    b.replaceChildren(icon(on ? 'sound' : 'muted'));
    b.setAttribute('aria-label', on ? 'Silenciar la app' : 'Activar el sonido');
  }
  const box = $('sound-on'); // la casilla de Perfil, si está a la vista
  if (box) box.checked = on;
}

export function setAlert(name, on) {
  localStorage.setItem(`fitness.${name}`, on ? 'on' : 'off');
  if (name !== 'sound') return;
  paintSound();
  if (on) { unlockAudio(); speak('Sonido activado'); return; } // el toque deja el audio permitido en iPhone
  audio?.suspend();
  window.speechSynthesis?.cancel();
  if (alertOn('flash')) flash('go', 'En silencio', 'Así te avisaré: con colores en la pantalla');
  else toast('En silencio. Los destellos están apagados en Perfil');
}

let flashTimer, flashing;
/** Aviso a pantalla completa: un color por momento y texto grande. Un toque lo quita. */
export function flash(kind, title, detail = '') {
  if (!alertOn('flash')) return;
  const el = $('flash');
  el.dataset.kind = kind;
  el.firstElementChild.textContent = title;
  el.lastElementChild.textContent = detail;
  el.hidden = false;
  el.onclick = () => { el.hidden = true; };
  // Menos de 2 destellos por segundo: por debajo del límite de 3 que se considera seguro (epilepsia).
  const times = kind === 'count' ? 1 : 3, ms = 600;
  clearTimeout(flashTimer);
  flashing?.cancel();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    flashing = el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.65 }, { opacity: 0.1, offset: 0.75 }, { opacity: 0.1 }], { duration: ms, iterations: times });
  }
  flashTimer = setTimeout(() => { el.hidden = true; }, times * ms);
}

let audio;
/** Debe llamarse desde un toque del usuario para que iOS permita el pitido. */
export function unlockAudio() {
  if (!alertOn('sound')) return; // en silencio no se toca el audio: la música sigue igual
  const Ctx = window.AudioContext ?? /** @type {any} */ (window).webkitAudioContext;
  const session = /** @type {any} */ (navigator).audioSession;
  if (session) session.type = 'ambient'; // el pitido se mezcla con la música en vez de cortarla
  audio ??= Ctx ? new Ctx() : null;
  audio?.resume();
}

export function beep(freq = 880, seconds = 0.6) {
  navigator.vibrate?.([300, 100, 300]); // iOS no permite vibrar desde la web
  if (!audio || !alertOn('sound')) return;
  const osc = audio.createOscillator();
  osc.connect(audio.destination);
  osc.frequency.value = freq;
  osc.start();
  osc.stop(audio.currentTime + seconds);
}

let restEnd = 0;
let restTick;
let restAwake = null;
export function startRest(seconds, ask) {
  $('rest-ask').replaceChildren(...(ask ? [ask] : []));
  restEnd = Date.now() + seconds * 1000;
  restAwake ??= keepAwake(); // con la pantalla apagada no se vería el aviso
  const bar = $('rest');
  const paint = () => {
    const left = Math.ceil((restEnd - Date.now()) / 1000);
    $('rest-time').textContent = `${Math.max(0, Math.floor(left / 60))}:${String(Math.max(0, left % 60)).padStart(2, '0')}`;
    if (left <= 0) {
      stopRest();
      beep();
      flash('go', 'Descanso terminado', 'A por la siguiente serie');
      toast('Descanso terminado');
    }
  };
  clearInterval(restTick);
  restTick = setInterval(paint, 250);
  bar.hidden = false;
  $('rest-add').onclick = () => { restEnd += 30000; paint(); };
  $('rest-skip').onclick = stopRest;
  paint();
}
export function stopRest() {
  clearInterval(restTick);
  restAwake?.();
  restAwake = null;
  $('rest').hidden = true;
}

/** Opciones en botones; `onpick` recibe la elegida. */
export function chips(entries, value, onpick, label) {
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': label });
  add(box, entries.map(([id, text]) => h('button', { type: 'button', 'aria-pressed': String(value === id), onclick: (e) => {
    for (const b of box.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    onpick(id);
  } }, text)));
  return box;
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000); // Safari pregunta antes de descargar
}

const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  dumbbell: 'M6 6v12M2.5 9v6M18 6v12M21.5 9v6M6 12h12',
  run: 'M14 6a2 2 0 1 0-.1 0M7 21l4-6-3-3 3-5 3 4 4 1M11 15l3 2v4M8 9l-3 3',
  food: 'M7 3v7a2.5 2.5 0 0 0 5 0V3M9.500 12v9M18 3c-2.500 2-2.500 8 0 9v9',
  chart: 'M4 21V12M10 21V4M16 21v-6M22 21V8',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  next: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  book: 'M12 6c-2-1.5-5-2-8-1v14c3-1 6-.5 8 1 2-1.5 5-2 8-1V5c-3-1-6-.5-8 1zm0 0v14',
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
  muted: 'M4 9v6h4l5 4V5L8 9H4zM16.500 9.500l5 5M21.500 9.500l-5 5',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h.01',
};
export const icon = (name) => svg('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));
export const iconButton = (name, label, onclick, cls = '') => h('button', { type: 'button', class: `icon ${cls}`, 'aria-label': label, onclick }, icon(name));

/** 1234.5 -> "1.234,5" */
export const num = (v, digits = 0) => Number(v).toLocaleString('es-ES', { maximumFractionDigits: digits });
export const shortDate = (iso) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });

export const heading = (text, action) => h('div', { class: 'heading' }, h('h2', {}, text), action);
export const empty = (text) => h('p', { class: 'empty' }, text);
export const stat = (value, label) => h('div', { class: 'stat' }, h('strong', {}, value), h('span', {}, label));

/** Fila pulsable: marca de color de la modalidad, título, detalle y acción a la derecha. */
/** @param {{ kind?: string, title: any, detail?: any, right?: any, onclick?: (e?: any) => any, attrs?: Record<string, any> }} options */
export function row({ kind = '', title, detail, right, onclick, attrs = {} }) {
  const body = [h('span', { class: 'row-text' }, h('strong', {}, title), detail && h('small', {}, detail)), right ?? (onclick && icon('next'))];
  return h('li', { class: `row ${kind}`, ...attrs }, onclick ? h('button', { type: 'button', class: 'row-hit', onclick }, body) : h('div', { class: 'row-hit' }, body));
}

export function segmented(entries, value, onchange) {
  return h('div', { class: 'segmented', role: 'tablist' }, entries.map(([id, label]) =>
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === value), 'data-tab': id, onclick: () => onchange(id) }, label)));
}

export function meter(value, max, label, kind = '') {
  const fill = h('i');
  fill.style.width = `${Math.min(100, max > 0 ? (value / max) * 100 : 0)}%`;
  return h('div', { class: `meter ${kind}` }, h('span', {}, label), h('div', {}, fill));
}

/** Panel inferior. Devuelve la función que lo cierra. */
export function sheet(title, ...content) {
  const el = $('sheet');
  el.replaceChildren(h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-head' }, h('h2', {}, title), iconButton('close', 'Cerrar', closeSheet)),
    h('div', { class: 'sheet-body' }, content)));
  el.onclick = (e) => { if (e.target === el) closeSheet(); };
  el.onkeydown = (e) => { if (e.key === 'Escape') closeSheet(); };
  el.hidden = false;
  el.querySelector('button')?.focus();
  return closeSheet;
}
export function closeSheet() {
  const el = $('sheet');
  el.hidden = true;
  el.replaceChildren();
}

/** Gráfica de líneas por fecha. series: [{points:[{date, value}], cls, dots}] */
export function lineChart(series, label, fmt = (v) => num(v, 1)) {
  const all = series.flatMap((s) => s.points);
  const values = all.map((p) => p.value), dates = all.map((p) => p.date).sort();
  const lo = Math.min(...values), hi = Math.max(...values), pad = (hi - lo) * 0.1 || 1;
  const t0 = Date.parse(dates[0]), span = Date.parse(dates.at(-1)) - t0 || 1;
  const x = (p) => 38 + ((Date.parse(p.date) - t0) / span) * 294;
  const y = (v) => 10 + ((hi + pad - v) / (hi - lo + 2 * pad)) * 140;
  const text = (tx, ty, value, anchor = 'start') => svg('text', { x: tx, y: ty, 'text-anchor': anchor }, value);
  return h('div', { class: 'chart' }, svg('svg', { viewBox: '0 0 340 176', role: 'img', 'aria-label': label },
    text(0, y(hi) + 4, fmt(hi)), hi !== lo && text(0, y(lo) + 4, fmt(lo)),
    text(38, 172, shortDate(dates[0])), text(332, 172, shortDate(dates.at(-1)), 'end'),
    series.map((s) => [
      s.dots && s.points.map((p) => svg('circle', { cx: x(p), cy: y(p.value), r: 3 })),
      !s.onlyDots && svg('polyline', { class: s.cls ?? '', points: s.points.map((p) => `${x(p)},${y(p.value)}`).join(' ') }),
    ])));
}

const compact = (v) => (v >= 1000 ? `${num(v / 1000, v >= 10000 ? 0 : 1)}k` : num(v, v < 10 ? 1 : 0));

/** Barras por periodo {label, value}; la última es la actual. */
export function barChart(items, label) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const w = 340 / items.length;
  return h('div', { class: 'chart bars' }, svg('svg', { viewBox: '0 0 340 150', role: 'img', 'aria-label': `${label}: ${items.map((i) => `${i.label}, ${num(i.value, 1)}`).join('; ')}` },
    items.map((item, n) => {
      const height = Math.max(2, (item.value / max) * 108);
      const text = (y, value) => svg('text', { x: n * w + w / 2, y, 'text-anchor': 'middle' }, value);
      return [
        svg('rect', { x: n * w + w * 0.14, y: 130 - height, width: w * 0.72, height, rx: 3, class: n === items.length - 1 ? 'now' : '' }),
        item.value > 0 && text(124 - height, compact(item.value)),
        text(146, item.label),
      ];
    })));
}

export function speak(text) {
  if (!('speechSynthesis' in window) || !alertOn('sound')) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'es-ES';
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

/** Mantiene la pantalla encendida; devuelve la función para soltarla. */
export function keepAwake() {
  let lock = null, on = true;
  const ask = async () => {
    try {
      if (on && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen');
      if (!on) lock?.release(); // se soltó mientras se pedía
    } catch { /* sin permiso o sin batería */ }
  };
  document.addEventListener('visibilitychange', ask);
  ask();
  return () => { on = false; document.removeEventListener('visibilitychange', ask); lock?.release(); };
}

export function share(text) {
  if (navigator.share) return navigator.share({ text }).catch(() => {});
  return navigator.clipboard?.writeText(text).then(() => toast('Copiado al portapapeles'), () => toast('No se pudo copiar'));
}

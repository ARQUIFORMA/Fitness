// Helpers de DOM. Todo el texto entra como nodos de texto (sin innerHTML): sin XSS.

/**
 * @param {string} tag
 * @param {Record<string, any>} [attrs]
 * @returns {any}
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  el.append(...children.flat().filter((c) => c != null && c !== false && c !== ''));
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
  el.append(...children.flat());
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

let audio;
/** Debe llamarse desde un toque del usuario para que iOS permita el pitido. */
export function unlockAudio() {
  const Ctx = window.AudioContext ?? /** @type {any} */ (window).webkitAudioContext;
  audio ??= Ctx ? new Ctx() : null;
  audio?.resume();
}

function beep() {
  navigator.vibrate?.([300, 100, 300]); // iOS no permite vibrar desde la web
  if (!audio) return;
  const osc = audio.createOscillator();
  osc.connect(audio.destination);
  osc.frequency.value = 880;
  osc.start();
  osc.stop(audio.currentTime + 0.6);
}

let restEnd = 0;
let restTick;
export function startRest(seconds) {
  restEnd = Date.now() + seconds * 1000;
  const bar = $('rest');
  const paint = () => {
    const left = Math.ceil((restEnd - Date.now()) / 1000);
    $('rest-time').textContent = `Descanso ${Math.max(0, Math.floor(left / 60))}:${String(Math.max(0, left % 60)).padStart(2, '0')}`;
    if (left <= 0) {
      stopRest();
      beep();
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
function stopRest() {
  clearInterval(restTick);
  $('rest').hidden = true;
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

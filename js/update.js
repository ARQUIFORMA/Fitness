// Avisa cuando hay una versión publicada más nueva que la que está abierta y la carga al tocar.
// version.json no está en la caché del service worker: siempre se pregunta a la red.
import { VERSION } from './version.js';

async function published() {
  const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
  return res.ok ? (await res.json()).version : null;
}

/** Deja instalada la versión nueva (con todos sus ficheros) antes de recargar. */
async function apply() {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) {
    await reg.update().catch(() => {});
    const next = reg.installing ?? reg.waiting;
    if (next) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 15000);
        next.addEventListener('statechange', () => {
          if (next.state !== 'activated' && next.state !== 'redundant') return;
          clearTimeout(timer);
          resolve(null);
        });
      });
    }
  }
  location.reload();
}

export function watchUpdates(button) {
  const check = async () => {
    try {
      const version = await published();
      if (version && version !== VERSION) button.hidden = false;
    } catch { /* sin conexión: se mira otra vez al volver */ }
  };
  button.addEventListener('click', () => {
    button.disabled = true;
    button.textContent = 'Actualizando…';
    apply().catch(() => location.reload());
  });
  // La app instalada se queda abierta días: se pregunta cada vez que vuelve a primer plano.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  addEventListener('online', check);
  check();
}

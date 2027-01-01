import { api } from '../api.js';
import { h, toast } from '../ui.js';

export function renderLogin(root, info, onUser) {
  const slot = h('div', { class: 'gbtn' });
  root.replaceChildren(h('section', { class: 'block center' },
    h('h2', {}, 'Entra para entrenar'),
    h('p', { class: 'muted' }, 'Acceso solo con invitación.'),
    slot));

  const init = () => {
    const id = /** @type {any} */ (window).google.accounts.id;
    id.initialize({
      client_id: info.clientId,
      nonce: info.nonce,
      callback: async ({ credential }) => {
        try { onUser((await api.login(credential)).user); } catch (e) { toast(e.message); }
      },
    });
    id.renderButton(slot, { theme: 'outline', size: 'large', locale: 'es' });
  };
  if (/** @type {any} */ (window).google?.accounts) return init();
  document.head.append(h('script', {
    src: 'https://accounts.google.com/gsi/client',
    onload: init,
    onerror: () => toast('No se pudo cargar Google. Revisa la conexión y recarga.'),
  }));
}

export function renderConsent(root, onUser) {
  const check = h('input', { type: 'checkbox', id: 'consent' });
  root.replaceChildren(h('section', { class: 'block' },
    h('h2', {}, 'Tus datos de salud'),
    h('ul', {},
      h('li', {}, 'Qué se guarda: tu correo y nombre, entrenos, recorridos GPS, comida, peso, medidas y tu perfil (incluidas lesiones).'),
      h('li', {}, 'Dónde: en una hoja de Google Sheets de quien te ha invitado, que puede ver su contenido, y en su hosting.'),
      h('li', {}, 'Para qué: solo para mostrarte tu progreso. No se vende ni se cede a terceros.'),
      h('li', {}, 'Tus derechos: en Perfil puedes exportarlo todo o borrar la cuenta y retirar así el consentimiento.')),
    h('label', { class: 'check' }, check, 'Consiento el tratamiento de mis datos de salud'),
    h('button', {
      class: 'primary', id: 'accept',
      onclick: async () => {
        if (!check.checked) return toast('Marca la casilla para continuar');
        try { onUser((await api.consent('2')).user); } catch (e) { toast(e.message); }
      },
    }, 'Aceptar y continuar'),
    h('button', { onclick: async () => { await api.logout().catch(() => {}); location.reload(); } }, 'No acepto')));
}

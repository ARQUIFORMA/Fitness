let csrf = '';

// En GitHub Pages no hay servidor: demo sin login, con todo guardado solo en el dispositivo.
export const DEMO = location.hostname.endsWith('.github.io');

export class ApiError extends Error {
  constructor(status, message, retryAfter = 0) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/** @returns {Promise<any>} */
async function call(route, body, query = '') {
  // Tras arrancar sin conexión aún no hay token CSRF: se pide antes del primer POST.
  if (body !== undefined && !csrf && route !== 'login') await call('session');
  let res;
  try {
    res = await fetch(`api/index.php?r=${route}${query}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...(body === undefined ? {} : {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new ApiError(0, 'Sin conexión');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    // Un 200 que no es JSON suele ser un portal cautivo del wifi.
    throw new ApiError(res.ok ? 502 : res.status, data?.error ?? 'Error del servidor', Number(res.headers.get('Retry-After')) || 0);
  }
  if (data.csrf) csrf = data.csrf;
  return data;
}

const serverApi = {
  session: () => call('session'),
  login: (credential) => call('login', { credential }),
  logout: () => call('logout', {}),
  consent: (version) => call('consent', { accept: true, version }),
  profile: (changes) => call('profile', changes),
  pull: (since) => call('pull', undefined, `&since=${encodeURIComponent(since)}`),
  sync: (records) => call('sync', { records }),
  export: () => call('export'),
  deleteAccount: (confirm) => call('delete_account', { confirm }),
};

const demoUser = () => JSON.parse(localStorage.getItem('fitness.user') ?? 'null')
  ?? { id: 'demo', name: 'Demo', profile: {}, needsConsent: false };

const demoApi = {
  session: async () => ({ user: demoUser() }),
  profile: async (changes) => ({ user: { ...demoUser(), profile: { ...demoUser().profile, ...changes } } }),
  pull: async () => ({ records: {}, serverTime: '' }),
  sync: async (records) => ({ results: records.map((r) => ({ id: r.data.id, status: 'ok' })) }),
  deleteAccount: async () => ({}),
};

/** @type {any} */
export const api = DEMO ? demoApi : serverApi;

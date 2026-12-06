// When the SPA is hosted outside the API's origin, set VITE_API_BASE at build
// time. Empty by default → same-origin relative URLs.
export const API_BASE = import.meta.env?.VITE_API_BASE
  ? String(import.meta.env.VITE_API_BASE).replace(/\/+$/, '')
  : '';

/** Public frontend origin, used for share/admin links when the API is split. */
export const PUBLIC_SITE_URL = (
  import.meta.env?.VITE_PUBLIC_SITE_URL
  || (typeof window !== 'undefined' ? window.location.origin : '')
).replace(/\/+$/, '');

/** Resolve server-relative upload paths against the API origin. */
export function assetUrl(value) {
  if (!value) return value;
  if (/^(?:https?:|data:|blob:)/i.test(value)) return value;
  if (!value.startsWith('/')) return value;
  return `${API_BASE}${value}`;
}

const DEV_KEY = 'baby-registry-developer';
const accessKey = (slug) => `baby-registry-access-${slug}`;
const adminKey = (slug) => `baby-registry-admin-${slug}`;

function readSession(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

function writeSession(key, value) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch { /* ignore */ }
}

function removeSession(key) {
  try { sessionStorage.removeItem(key); } catch { /* ignore */ }
}

async function request(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(API_BASE + path, {
    method: opts.method || 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data || {};
    throw err;
  }
  return data ?? {};
}

/* ---------------- public registry API ---------------- */

export function createRegistry(payload) {
  return request('/api/registries', { method: 'POST', body: payload });
}

export function checkSlug(slug) {
  return request(`/api/slug-available?slug=${encodeURIComponent(slug)}`);
}

export function fetchSuggestedLists() {
  return request('/api/suggested-lists');
}

export function tenantApi(slug) {
  const base = `/api/registries/${encodeURIComponent(slug)}`;
  const token = () => readSession(adminKey(slug)) || readSession(accessKey(slug)) || readSession(DEV_KEY);

  return {
    slug,
    hasAccess: () => !!token(),
    meta: () => request(base),
    unlock: async (password) => {
      const res = await request(`${base}/unlock`, { method: 'POST', body: { password } });
      if (res.token) writeSession(accessKey(slug), res.token);
      return res;
    },
    clearAccess: () => {
      removeSession(accessKey(slug));
      removeSession(adminKey(slug));
      removeSession(DEV_KEY);
    },
    state: () => request(`${base}/state`, { token: token() }),
    wish: (data) => request(`${base}/wishes`, { method: 'POST', body: data, token: token() }),
    rsvp: (data) => request(`${base}/rsvp`, { method: 'POST', body: data, token: token() }),
    claim: (data) => request(`${base}/claim`, { method: 'POST', body: data, token: token() })
  };
}

/* ---------------- tenant admin API ---------------- */

export function tenantAdminApi(slug) {
  const base = `/api/registries/${encodeURIComponent(slug)}/admin`;
  const token = () => readSession(adminKey(slug));
  const req = (path, opts = {}) => request(base + path, { ...opts, token: token() });

  return {
    slug,
    getToken: () => token(),
    setToken: (value) => writeSession(adminKey(slug), value),
    clearToken: () => removeSession(adminKey(slug)),
    login: async (password) => {
      const res = await request(`${base}/login`, { method: 'POST', body: { password } });
      writeSession(adminKey(slug), res.token);
      return res;
    },
    requestPasswordReset: (email) => request(`${base}/forgot-password`, { method: 'POST', body: { email } }),
    resetPassword: (resetToken, password) => request(`${base}/reset-password`, { method: 'POST', body: { token: resetToken, password } }),
    get: (path) => req(path),
    post: (path, data) => req(path, { method: 'POST', body: data }),
    put: (path, data) => req(path, { method: 'PUT', body: data }),
    patch: (path, data) => req(path, { method: 'PATCH', body: data }),
    del: (path) => req(path, { method: 'DELETE' }),
    downloadExport: async () => {
      const res = await fetch(`${API_BASE}${base}/export.csv`, {
        headers: { Authorization: `Bearer ${token()}` }
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      return res.blob();
    }
  };
}

/** Used by the developer dashboard to open a tenant admin without its password. */
export function setAdminTokenForSlug(slug, token) {
  writeSession(adminKey(slug), token);
}

/* ---------------- developer API ---------------- */

export function developerApi() {
  const token = () => readSession(DEV_KEY);
  const req = (path, opts = {}) => request(path, { ...opts, token: token() });

  return {
    getToken: () => token(),
    clearToken: () => removeSession(DEV_KEY),
    login: async (password) => {
      const res = await request('/api/developer/login', { method: 'POST', body: { password } });
      writeSession(DEV_KEY, res.token);
      return res;
    },
    registries: () => req('/api/developer/registries'),
    suggestedLists: () => req('/api/developer/suggested-lists'),
    saveSuggestedLists: (lists, defaultId) => req('/api/developer/suggested-lists', { method: 'PUT', body: { lists, defaultId } }),
    registry: (slug) => req(`/api/developer/registries/${encodeURIComponent(slug)}`),
    removeRegistry: (slug) => req(`/api/developer/registries/${encodeURIComponent(slug)}`, { method: 'DELETE' }),
    impersonate: (slug) => req(`/api/developer/registries/${encodeURIComponent(slug)}/impersonate`, { method: 'POST' }),
    changePassword: (password) => req('/api/developer/password', { method: 'PUT', body: { password } })
  };
}

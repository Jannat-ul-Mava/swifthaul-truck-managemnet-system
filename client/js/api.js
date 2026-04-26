/* ══════════════════════════════════════
   API UTILITY — all backend calls
══════════════════════════════════════ */
const API_BASE = 'http://localhost:5000/api';

const api = {
  _token: () => localStorage.getItem('sh_token'),

  _headers(extra = {}) {
    const h = { 'Content-Type': 'application/json', ...extra };
    const t = this._token();
    if (t) h['Authorization'] = 'Bearer ' + t;
    return h;
  },

  async _fetch(method, path, body) {
    try {
      const opts = { method, headers: this._headers() };
      if (body) opts.body = JSON.stringify(body);
      const res = await fetch(API_BASE + path, opts);
      const data = await res.json();
      if (!res.ok) {
        // If server returned field-level validation errors, list them
        if (data.errors && data.errors.length) {
          const fieldMsgs = data.errors.map(e => e.message).join(', ');
          throw new Error(fieldMsgs);
        }
        throw new Error(data.message || 'Request failed');
      }
      return data;
    } catch (err) {
      if (err.message === 'Failed to fetch') throw new Error('Cannot connect to server. Is the backend running?');
      throw err;
    }
  },

  get:    (path)        => api._fetch('GET',    path),
  post:   (path, body)  => api._fetch('POST',   path, body),
  patch:  (path, body)  => api._fetch('PATCH',  path, body),
  delete: (path)        => api._fetch('DELETE', path),

  // ── Auth ──────────────────────────────────────────────────
  auth: {
    register: (d) => api.post('/auth/register', d),
    login:    (d) => api.post('/auth/login', d),
    logout:   ()  => api.post('/auth/logout'),
    me:       ()  => api.get('/auth/me'),
    changePassword: (d) => api.patch('/auth/change-password', d),
  },

  // ── Drivers ──────────────────────────────────────────────
  drivers: {
    getAll:      (q='') => api.get('/drivers' + q),
    getById:     (id)   => api.get('/drivers/' + id),
    update:      (id,d) => api.patch('/drivers/' + id, d),
    setStatus:   (id,s) => api.patch('/drivers/' + id + '/status', { status: s }),
    myLoads:     (q='') => api.get('/drivers/my-loads' + q),
    myStats:     ()     => api.get('/drivers/my-stats'),
  },

  // ── Loads ─────────────────────────────────────────────────
  loads: {
    getAll:      (q='') => api.get('/loads' + q),
    getById:     (id)   => api.get('/loads/' + id),
    create:      (d)    => api.post('/loads', d),
    update:      (id,d) => api.patch('/loads/' + id, d),
    delete:      (id)   => api.delete('/loads/' + id),
    assignDriver:(id,d) => api.patch('/loads/' + id + '/assign', d),
    updateStatus:(id,d) => api.patch('/loads/' + id + '/status', d),
    dashStats:   ()     => api.get('/loads/dashboard-stats'),
  },

  // ── Quotes ────────────────────────────────────────────────
  quotes: {
    submit:  (d)  => api.post('/quotes', d),
    getAll:  (q='') => api.get('/quotes' + q),
    approve: (id) => api.patch('/quotes/' + id + '/approve'),
    reject:  (id,d) => api.patch('/quotes/' + id + '/reject', d),
  },

  // ── Contact ───────────────────────────────────────────────
  contact: {
    send:    (d)  => api.post('/contact', d),
    getAll:  ()   => api.get('/contact'),
    markRead:(id) => api.patch('/contact/' + id + '/read'),
  },
  payments: {
    getAll:   (q='') => api.get('/payments' + q),
    summary:  ()     => api.get('/payments/summary'),
    markPaid: (id)   => api.patch('/payments/' + id + '/paid'),
  },
};
/* ══════════════════════════════════════
   AUTH STATE MANAGEMENT
══════════════════════════════════════ */
const Auth = {
  _user: null,

  init() {
    const stored = localStorage.getItem('sh_user');
    if (stored) {
      try { this._user = JSON.parse(stored); } catch(e) { this.clear(); }
    }
  },

  set(token, user) {
    localStorage.setItem('sh_token', token);
    localStorage.setItem('sh_user', JSON.stringify(user));
    this._user = user;
    this.updateUI();
  },

  clear() {
    localStorage.removeItem('sh_token');
    localStorage.removeItem('sh_user');
    this._user = null;
    this.updateUI();
  },

  get user() { return this._user; },
  get token() { return localStorage.getItem('sh_token'); },
  isLoggedIn() { return !!this.token && !!this._user; },
  isAdmin()  { return this._user?.role === 'admin'; },
  isDriver() { return this._user?.role === 'driver'; },

  updateUI() {
    const logoutBtn = document.getElementById('logoutBtn');
    const adminBtn  = document.getElementById('adminNavBtn');
    if (!logoutBtn) return;

    if (this.isLoggedIn()) {
      logoutBtn.style.display = 'inline-flex';
      logoutBtn.textContent = 'Logout (' + (this._user.full_name?.split(' ')[0] || 'User') + ')';
    } else {
      logoutBtn.style.display = 'none';
    }

    // Show admin nav item only if not already logged in as admin
    if (adminBtn) {
      adminBtn.style.display = this.isAdmin() ? 'none' : 'inline-flex';
    }
  }
};

async function logout() {
  try {
    if (Auth.token) await api.auth.logout().catch(() => {});
  } finally {
    Auth.clear();
    SocketManager.disconnect();
    navigate('home');
    showToast('Logged out successfully', 'success');
  }
}

// Initialise on load
Auth.init();

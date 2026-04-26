/* ══════════════════════════════════════
   AUTH PAGES: Driver Login, Register, Admin Login
══════════════════════════════════════ */

// ── DRIVER LOGIN ──────────────────────────────────────────────
function renderDriverLoginPage(container) {
  if (Auth.isDriver()) { navigate('driver'); return; }
  if (Auth.isAdmin())  { navigate('admin');  return; }

  container.innerHTML = `
  <div class="auth-wrap">
    <div class="auth-card">
      <div class="auth-logo">
        <div class="auth-logo-icon">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="1" y="3" width="15" height="13" rx="1"/><path d="M16 8h4l3 4v4h-7V8z"/>
            <circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
          </svg>
        </div>
        <h1 class="auth-title">Driver Login</h1>
        <p class="auth-sub">Access your SwiftHaul driver portal</p>
      </div>
      <form id="driverLoginForm" autocomplete="off">
        <div class="form-group">
          <label class="form-label">Email Address</label>
          <input class="form-input" id="dl_email" type="email" placeholder="driver@email.com" autocomplete="username" required/>
        </div>
        <div class="form-group">
          <label class="form-label">Password</label>
          <input class="form-input" id="dl_pass" type="password" placeholder="••••••••" autocomplete="current-password" required/>
          <span id="dl_err" class="form-error"></span>
        </div>
        <button type="submit" class="btn btn-coral btn-full" style="padding:13px" id="driverLoginBtn">
          <span id="driverLoginText">Sign In</span>
        </button>
      </form>
      <div class="auth-divider">or</div>
      <button class="btn btn-ghost-dark btn-full" style="padding:12px" onclick="navigate('driver-register')">
        Create Driver Account
      </button>
      <p style="text-align:center;font-size:13px;color:var(--muted);margin-top:16px">
        Admin? <button onclick="navigate('admin-login')" style="background:none;color:var(--coral);font-weight:600;font-size:13px">Login here</button>
      </p>
    </div>
  </div>`;

  document.getElementById('driverLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('driverLoginBtn');
    const txt = document.getElementById('driverLoginText');
    const err = document.getElementById('dl_err');
    err.classList.remove('visible');
    btn.disabled = true;
    txt.innerHTML = '<span class="loader"></span> Signing in...';
    try {
      const res = await api.auth.login({
        email: document.getElementById('dl_email').value,
        password: document.getElementById('dl_pass').value,
      });
      Auth.set(res.token, res.user);
      SocketManager.connect();
      showToast('Welcome back, ' + res.user.full_name + '!', 'success');
      navigate(res.user.role === 'admin' ? 'admin' : 'driver');
    } catch(e) {
      err.textContent = e.message;
      err.classList.add('visible');
    } finally {
      btn.disabled = false;
      txt.textContent = 'Sign In';
    }
  });
}

// ── DRIVER REGISTER ───────────────────────────────────────────
function renderDriverRegisterPage(container) {
  if (Auth.isLoggedIn()) { navigate(Auth.isAdmin() ? 'admin' : 'driver'); return; }

  container.innerHTML = `
  <div class="auth-wrap" style="padding:60px 24px">
    <div class="auth-card" style="max-width:540px">
      <div class="auth-logo">
        <div class="auth-logo-icon">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="1" y="3" width="15" height="13" rx="1"/><path d="M16 8h4l3 4v4h-7V8z"/>
            <circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
          </svg>
        </div>
        <h1 class="auth-title">Create Driver Account</h1>
        <p class="auth-sub">Join Pakistan's #1 dispatch network</p>
      </div>
      <form id="driverRegForm" autocomplete="off">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">Full Name *</label>
            <input class="form-input" id="dr_name" placeholder="Ahmed Ali" autocomplete="off" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Phone *</label>
            <input class="form-input" id="dr_phone" placeholder="+92 300 1234567" autocomplete="off" required/>
          </div>
          <div class="form-group" style="grid-column:1/-1">
            <label class="form-label">Email Address *</label>
            <input class="form-input" id="dr_email" type="email" placeholder="ahmed@email.com" autocomplete="off" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Password *</label>
            <input class="form-input" id="dr_pass" type="password" placeholder="Min 8 chars, 1 uppercase, 1 number" autocomplete="new-password" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Confirm Password *</label>
            <input class="form-input" id="dr_pass2" type="password" placeholder="Repeat password" autocomplete="new-password" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Truck Type *</label>
            <select class="form-input" id="dr_truck">
              <option>Toyota Hilux</option><option>Isuzu NPR</option><option>Hino 300</option>
              <option>FAW Truck</option><option>Shacman</option><option>Other</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Truck Plate *</label>
            <input class="form-input" id="dr_plate" placeholder="LHR-1234" required/>
          </div>
          <div class="form-group">
            <label class="form-label">License Number *</label>
            <input class="form-input" id="dr_license" placeholder="PB-123456" required/>
          </div>
          <div class="form-group">
            <label class="form-label">City</label>
            <input class="form-input" id="dr_city" placeholder="Lahore"/>
          </div>
        </div>
        <span id="dr_err" class="form-error" style="display:block;margin-bottom:12px"></span>
        <button type="submit" class="btn btn-coral btn-full" style="padding:13px" id="drRegBtn">
          <span id="drRegText">Create Account</span>
        </button>
      </form>
      <p style="text-align:center;font-size:13px;color:var(--muted);margin-top:16px">
        Already have an account? <button onclick="navigate('driver-login')" style="background:none;color:var(--coral);font-weight:600;font-size:13px">Login</button>
      </p>
    </div>
  </div>`;

  document.getElementById('driverRegForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = document.getElementById('dr_err');
    err.classList.remove('visible');
    const pass = document.getElementById('dr_pass').value;
    const pass2 = document.getElementById('dr_pass2').value;
    if (pass !== pass2) { err.textContent = 'Passwords do not match'; err.classList.add('visible'); return; }

    const btn = document.getElementById('drRegBtn');
    const txt = document.getElementById('drRegText');
    btn.disabled = true;
    txt.innerHTML = '<span class="loader"></span> Creating account...';
    try {
      const res = await api.auth.register({
        full_name:       document.getElementById('dr_name').value,
        phone:           document.getElementById('dr_phone').value,
        email:           document.getElementById('dr_email').value,
        password:        pass,
        truck_type:      document.getElementById('dr_truck').value,
        truck_plate:     document.getElementById('dr_plate').value,
        license_number:  document.getElementById('dr_license').value,
        city:            document.getElementById('dr_city').value,
      });
      Auth.set(res.token, res.user);
      SocketManager.connect();
      showToast('Account created! Welcome to SwiftHaul.', 'success');
      navigate('driver');
    } catch(e) {
      err.textContent = e.message;
      err.classList.add('visible');
    } finally {
      btn.disabled = false;
      txt.textContent = 'Create Account';
    }
  });
}

// ── ADMIN LOGIN ───────────────────────────────────────────────
function renderAdminLoginPage(container) {
  if (Auth.isAdmin()) { navigate('admin'); return; }

  container.innerHTML = `
  <div class="auth-wrap">
    <div class="auth-card">
      <div class="auth-logo">
        <div class="auth-logo-icon" style="background:rgba(59,130,246,.15)">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--blue)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
          </svg>
        </div>
        <h1 class="auth-title">Admin Login</h1>
        <p class="auth-sub">SwiftHaul Operations Dashboard</p>
      </div>
      <form id="adminLoginForm" autocomplete="off">
        <div class="form-group">
          <label class="form-label">Admin Email</label>
          <input class="form-input" id="al_email" type="email" placeholder="admin@swifthaul.pk" autocomplete="username" required/>
        </div>
        <div class="form-group">
          <label class="form-label">Password</label>
          <input class="form-input" id="al_pass" type="password" placeholder="••••••••" autocomplete="current-password" required/>
          <span id="al_err" class="form-error"></span>
        </div>
        <button type="submit" class="btn btn-blue btn-full" style="padding:13px" id="adminLoginBtn">
          <span id="adminLoginText">Access Dashboard</span>
        </button>
      </form>
      <p style="text-align:center;font-size:12px;color:var(--dim);margin-top:20px">
        Default: admin@swifthaul.pk / Admin@123
      </p>
    </div>
  </div>`;

  document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('adminLoginBtn');
    const txt = document.getElementById('adminLoginText');
    const err = document.getElementById('al_err');
    err.classList.remove('visible');
    btn.disabled = true;
    txt.innerHTML = '<span class="loader"></span> Authenticating...';
    try {
      const res = await api.auth.login({
        email: document.getElementById('al_email').value,
        password: document.getElementById('al_pass').value,
      });
      if (res.user.role !== 'admin') throw new Error('Access denied — not an admin account');
      Auth.set(res.token, res.user);
      SocketManager.connect();
      showToast('Welcome, ' + res.user.full_name + '!', 'success');
      navigate('admin');
    } catch(e) {
      err.textContent = e.message;
      err.classList.add('visible');
    } finally {
      btn.disabled = false;
      txt.textContent = 'Access Dashboard';
    }
  });
}

/* ══════════════════════════════════════
   APP SHELL — routing, theme, toast
══════════════════════════════════════ */

// ── Theme ─────────────────────────────────────────────────────
const ThemeManager = {
  _dark: localStorage.getItem('sh_theme') !== 'light',
  init() {
    document.body.classList.toggle('dark',  this._dark);
    document.body.classList.toggle('light', !this._dark);
    const btn = document.getElementById('themeToggle');
    if (btn) btn.textContent = this._dark ? '☀️ Light' : '🌙 Dark';
  },
  toggle() {
    this._dark = !this._dark;
    localStorage.setItem('sh_theme', this._dark ? 'dark' : 'light');
    this.init();
  }
};
ThemeManager.init();
document.getElementById('themeToggle')?.addEventListener('click', () => ThemeManager.toggle());

// ── Toast ─────────────────────────────────────────────────────
let _toastTimer;
function showToast(msg, type = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = 'toast show ' + type;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { el.className = 'toast'; }, 3500);
}

// ── Router ────────────────────────────────────────────────────
const PAGES = {
  home:           renderHomePage,
  about:          renderAboutPage,
  services:       renderServicesPage,
  quote:          renderQuotePage,
  contact:        renderContactPage,
  'driver-login': renderDriverLoginPage,
  'driver-register': renderDriverRegisterPage,
  'admin-login':  renderAdminLoginPage,
  driver:         renderDriverDashboard,
  admin:          renderAdminDashboard,
};

let _currentPage = 'home';

function navigate(page, params = {}) {
  // Guard protected routes
  if (page === 'driver' && !Auth.isDriver() && !Auth.isAdmin()) {
    navigate('driver-login'); return;
  }
  if (page === 'admin' && !Auth.isAdmin()) {
    navigate('admin-login'); return;
  }

  _currentPage = page;
  const container = document.getElementById('pageContainer');
  container.innerHTML = '<div class="page-loader"><div class="loader"></div></div>';

  // Update nav active state
  document.querySelectorAll('.nav-btn[data-page]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });

  // Show/hide footer
  const footer = document.getElementById('siteFooter');
  const dashPages = ['driver','admin'];
  if (footer) footer.style.display = dashPages.includes(page) ? 'none' : '';

  // Render page
  const renderer = PAGES[page];
  if (renderer) {
    renderer(container, params);
  } else {
    container.innerHTML = '<div class="section"><h2>Page not found</h2></div>';
  }

  window.scrollTo(0, 0);
  Auth.updateUI();
}

// Nav button clicks
document.querySelectorAll('.nav-btn[data-page]').forEach(btn => {
  btn.addEventListener('click', () => navigate(btn.dataset.page));
});

// ── Helpers ───────────────────────────────────────────────────
function badge(status) {
  return `<span class="badge badge-${status}">${status.replace('-',' ')}</span>`;
}

function formatCurrency(n) {
  return '₨' + Number(n).toLocaleString('en-PK');
}

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-PK', { year:'numeric', month:'short', day:'numeric' });
}

function truckSVG(color, size = 32) {
  return `<svg width="${size}" height="${Math.round(size*0.625)}" viewBox="0 0 32 20" fill="none">
    <rect x="0" y="3" width="19" height="12" rx="2" fill="${color}"/>
    <path d="M19 6.5h7l3.5 4.5V16H19V6.5z" fill="${color}"/>
    <rect x="2" y="5" width="9" height="6" rx=".8" fill="rgba(255,255,255,.28)"/>
    <circle cx="7"  cy="17" r="3" fill="#0B1120" stroke="${color}" stroke-width="1.5"/>
    <circle cx="24" cy="17" r="3" fill="#0B1120" stroke="${color}" stroke-width="1.5"/>
    <circle cx="7"  cy="17" r="1.2" fill="${color}"/>
    <circle cx="24" cy="17" r="1.2" fill="${color}"/>
  </svg>`;
}

function renderTruckTracker(load, showDriverActions) {
  const STEPS = [
    { key:'pending',   label:'Order Placed',   icon:'📋' },
    { key:'assigned',  label:'Driver Assigned', icon:'🧑‍✈️' },
    { key:'transit',   label:'In Transit',      icon:'🛣️' },
    { key:'delivered', label:'Delivered',       icon:'✅' },
  ];
  const ORDER = ['pending','assigned','transit','delivered'];
  const idx = ORDER.indexOf(load.status);
  const failed = load.status === 'failed';
  const color = failed ? '#EF4444' : (load.status === 'delivered' ? '#22C55E' : '#3B82F6');

  // Truck position: snap to step milestone, or use live progress during transit
  // pending=0%, assigned=33%, transit=33%..95% (based on progress), delivered=100%
  const STEP_PCTS = [0, 33, 66, 100];
  let pct;
  if (failed) {
    pct = 0;
  } else if (load.status === 'delivered') {
    pct = 100;
  } else if (load.status === 'transit') {
    // During transit, progress (0-100) maps to 33%-95% of the track
    const p = Math.min(Math.max(load.progress || 0, 0), 100);
    pct = 33 + (p / 100) * (95 - 33);
  } else {
    pct = STEP_PCTS[Math.max(idx, 0)];
  }

  const dots = STEPS.map((s, i) => {
    const done = idx >= i && !failed;
    const active = idx === i && !failed && load.status !== 'delivered';
    return `<div class="track-dot ${done?'done':''} ${active?'pulse':''}" style="--fill-color:${color}">
      ${done ? '<div style="width:6px;height:6px;border-radius:50%;background:#fff"></div>' : ''}
    </div>`;
  }).join('');

  const labels = STEPS.map((s, i) => {
    const done = idx >= i && !failed;
    return `<div class="track-label ${done?'done':''}" style="--fill-color:${color}">
      <span class="track-icon">${s.icon}</span>${s.label}
    </div>`;
  }).join('');

  // Driver action buttons: only show on driver portal for active loads
  let actionButtons = '';
  if (showDriverActions && !failed && load.status !== 'delivered') {
    if (load.status === 'assigned') {
      actionButtons = `<div style="margin-top:14px">
        <button class="btn btn-blue btn-sm" onclick="window.driverStartTransit('${load.id}')">
          🚛 Start Transit
        </button>
      </div>`;
    } else if (load.status === 'transit') {
      actionButtons = `<div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button class="btn btn-green btn-sm" onclick="window.driverMarkDelivered('${load.id}')">
          ✅ Mark Delivered
        </button>
        <span style="font-size:12px;color:var(--muted)">Update progress via admin if needed</span>
      </div>`;
    }
  }

  return `
  <div class="tracker-card fade-in" id="tracker-${load.id}">
    <div class="tracker-header">
      <div>
        <span class="tracker-meta">${load.load_number}</span>
        <span style="font-size:13px;color:var(--muted);margin-left:8px">${load.from_location} → ${load.to_location}</span>
        <div class="tracker-sub">${load.cargo_type} · ${Math.round((load.weight_tonnes||0)*1000)} kg · ${formatDate(load.pickup_date||load.created_at)}</div>
      </div>
      ${badge(load.status)}
    </div>
    <div class="track-wrap">
      <div class="track-truck" style="left:calc(${Math.min(pct,97)}% - 16px)">
        ${!failed ? truckSVG(color, 32) : ''}
      </div>
      <div class="track-road">
        <svg style="position:absolute;top:0;left:0;width:100%;height:100%">
          <line x1="0" y1="50%" x2="100%" y2="50%" stroke="var(--dim)"
            stroke-width="1.5" stroke-dasharray="10 10"
            style="animation:roadDash .5s linear infinite"/>
        </svg>
        <div class="track-fill" style="width:${pct}%;background:linear-gradient(90deg,${color}AA,${color})"></div>
      </div>
      <div class="track-dots">${dots}</div>
    </div>
    <div class="track-labels">${labels}</div>
    ${load.status === 'transit' ? `
      <div class="track-progress-chip">
        <div class="track-progress-dot"></div>
        <span style="font-size:12px;font-weight:600;color:var(--blue)">${Math.round(load.progress||0)}% of route completed</span>
      </div>` : ''}
    ${actionButtons}
  </div>`;
}

// ── Init ──────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  Auth.updateUI();
  if (Auth.isLoggedIn()) SocketManager.connect();
  navigate('home');
});

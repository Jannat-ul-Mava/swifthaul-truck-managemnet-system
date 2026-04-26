/* ══════════════════════════════════════
   DRIVER DASHBOARD
══════════════════════════════════════ */
function renderDriverDashboard(container) {
  const user = Auth.user;
  if (!user) { navigate('driver-login'); return; }

  const initials = (user.full_name||'DU').split(' ').map(n=>n[0]).join('').toUpperCase();

  container.innerHTML = `
  <div class="dashboard-wrap">
    <!-- SIDEBAR -->
    <div class="sidebar">
      <div class="sidebar-user">
        <div class="sidebar-avatar">${initials}</div>
        <div class="sidebar-name">${user.full_name}</div>
        <div class="sidebar-role">${user.truck_type||'Driver'} · <span style="color:var(--green)">● Active</span></div>
      </div>
      <div class="sidebar-nav">
        <button class="sidebar-btn active" data-tab="dashboard">📊 Dashboard</button>
        <button class="sidebar-btn" data-tab="loads">📦 My Loads</button>
        <button class="sidebar-btn" data-tab="profile">👤 Profile</button>
        <button class="sidebar-btn" data-tab="vehicles">🚛 My Vehicles</button>
        <button class="sidebar-btn" data-tab="payments">💰 Payments</button>
      </div>
    </div>
    <!-- CONTENT -->
    <div class="dash-content" id="driverContent">
      <div class="page-loader"><div class="loader"></div></div>
    </div>
  </div>`;

  // Tab switching
  document.querySelectorAll('.sidebar-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadDriverTab(btn.dataset.tab);
    });
  });

  // Real-time listener
  const realtimeHandler = (data) => {
    const active = document.querySelector('.sidebar-btn.active')?.dataset.tab;
    if (active === 'dashboard' || active === 'loads') loadDriverTab(active);
  };
  SocketManager.onLoadUpdate(realtimeHandler);

  loadDriverTab('dashboard');
}

async function loadDriverTab(tab) {
  const content = document.getElementById('driverContent');
  if (!content) return;
  content.innerHTML = '<div class="page-loader"><div class="loader"></div></div>';

  try {
    if (tab === 'dashboard') await renderDriverDashboardTab(content);
    else if (tab === 'loads') await renderDriverLoadsTab(content);
    else if (tab === 'profile') await renderDriverProfileTab(content);
    else if (tab === 'vehicles') await renderDriverVehiclesTab(content);
    else if (tab === 'payments') await renderDriverPaymentsTab(content);
  } catch(err) {
    content.innerHTML = `<div class="empty"><div class="empty-icon">⚠️</div>
      <div class="empty-text">${err.message}</div></div>`;
  }
}

async function renderDriverDashboardTab(content) {
  const [stats, loads] = await Promise.all([
    api.drivers.myStats(),
    api.drivers.myLoads('?limit=5'),
  ]);
  const s = stats.data;

  content.innerHTML = `
  <div class="fade-in">
    <div class="dash-header">
      <div>
        <h2 class="dash-title">Welcome back, ${Auth.user.full_name.split(' ')[0]} 👋</h2>
        <p class="text-muted" style="font-size:14px;margin-top:4px">Here's your activity overview</p>
      </div>
      <div class="live-badge"><div class="live-dot"></div>LIVE</div>
    </div>
    <div class="stats-grid-3">
      ${[
        {label:'Active Loads',    value:s.active_loads||0,    color:'var(--coral)'},
        {label:'Completed',       value:s.completed_loads||0, color:'var(--green)'},
        {label:'This Month',      value:'Rs '+(Number(s.monthly_earnings||0)).toLocaleString(undefined,{maximumFractionDigits:0}), color:'var(--amber)'},
      ].map(st => `
        <div class="card stat-card">
          <div class="stat-label">${st.label}</div>
          <div class="stat-value" style="color:${st.color}">${st.value}</div>
        </div>`).join('')}
    </div>
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <h3 style="color:var(--text);font-weight:700;margin:0">Load Status Tracker</h3>
      <div class="live-badge"><div class="live-dot"></div>LIVE</div>
    </div>
    <p class="text-muted" style="font-size:13px;margin-bottom:18px">Real-time progress for your assigned loads</p>
    <div id="trackerList">
      ${loads.data.length
        ? loads.data.map(l => renderTruckTracker(l)).join('')
        : '<div class="empty"><div class="empty-icon">🚛</div><div class="empty-text">No loads assigned yet</div><div class="empty-sub">Your assigned loads will appear here</div></div>'}
    </div>
    ${loads.data.length ? `<div style="display:flex;gap:12px;margin-top:8px">
      <button class="btn btn-coral" onclick="loadDriverTab('loads')">View All Loads</button>
    </div>` : ''}
  </div>`;
}

async function renderDriverLoadsTab(content) {
  const { status = '' } = {};
  let query = '?limit=50';
  const loads = await api.drivers.myLoads(query);

  content.innerHTML = `
  <div class="fade-in">
    <div class="dash-header">
      <h2 class="dash-title">My Load History</h2>
    </div>
    <div class="filter-bar">
      <input class="form-input" id="driverLoadSearch" placeholder="Search loads..." style="max-width:280px"
        oninput="filterDriverLoads(this.value)"/>
      <select class="form-input" id="driverLoadStatus" style="width:160px" onchange="filterDriverLoads()">
        <option value="">All Statuses</option>
        <option value="pending">Pending</option>
        <option value="assigned">Assigned</option>
        <option value="transit">In Transit</option>
        <option value="delivered">Delivered</option>
        <option value="failed">Failed</option>
      </select>
    </div>
    <div id="driverLoadsList">
      ${loads.data.length
        ? loads.data.map(l => renderTruckTracker(l)).join('')
        : '<div class="empty"><div class="empty-icon">📦</div><div class="empty-text">No loads found</div></div>'}
    </div>
  </div>`;

  // Store loads for filtering
  window._driverLoads = loads.data;

  window.filterDriverLoads = () => {
    const search = document.getElementById('driverLoadSearch')?.value.toLowerCase()||'';
    const status = document.getElementById('driverLoadStatus')?.value||'';
    const filtered = window._driverLoads.filter(l => {
      const matchSearch = !search || l.load_number.toLowerCase().includes(search) ||
        l.from_location.toLowerCase().includes(search) || l.to_location.toLowerCase().includes(search);
      const matchStatus = !status || l.status === status;
      return matchSearch && matchStatus;
    });
    document.getElementById('driverLoadsList').innerHTML = filtered.length
      ? filtered.map(l => renderTruckTracker(l, true)).join('')
      : '<div class="empty"><div class="empty-icon">🔍</div><div class="empty-text">No loads match your filters</div></div>';
  };
}

async function renderDriverProfileTab(content) {
  const { user: userData } = await api.auth.me();

  content.innerHTML = `
  <div class="fade-in" style="max-width:520px">
    <div class="dash-header">
      <h2 class="dash-title">Driver Profile</h2>
    </div>
    <div class="card" style="padding:32px;margin-bottom:20px">
      <form id="profileForm">
        ${[
          {id:'p_name',    label:'Full Name',     val:userData.full_name,     type:'text'},
          {id:'p_phone',   label:'Phone',         val:userData.phone||'',     type:'text'},
          {id:'p_truck',   label:'Truck Type',    val:userData.truck_type||'',type:'text'},
          {id:'p_plate',   label:'Truck Plate',   val:userData.truck_plate||'',type:'text'},
          {id:'p_license', label:'License No.',   val:userData.license_number||'',type:'text'},
          {id:'p_city',    label:'City',          val:userData.city||'',      type:'text'},
        ].map(f => `
          <div class="form-group">
            <label class="form-label">${f.label}</label>
            <input class="form-input" id="${f.id}" type="${f.type}" value="${f.val}"/>
          </div>`).join('')}

        <!-- Availability toggle -->
        <div style="display:flex;align-items:center;justify-content:space-between;
          padding:16px 0;border-top:1px solid var(--border);margin-bottom:20px">
          <div>
            <div style="font-weight:700;color:var(--text);font-size:14px">Availability</div>
            <div style="font-size:12px;color:var(--muted)">Toggle to accept new loads</div>
          </div>
          <div id="availToggle" onclick="toggleAvailability()"
            style="width:48px;height:26px;border-radius:13px;
              background:${userData.availability ? 'var(--green)' : 'var(--dim)'};
              position:relative;cursor:pointer;transition:background .3s;
              box-shadow:${userData.availability ? '0 4px 14px rgba(34,197,94,.5)' : 'none'}">
            <div style="position:absolute;${userData.availability ? 'right:3px' : 'left:3px'};top:3px;
              width:20px;height:20px;background:#fff;border-radius:50%;transition:all .3s"></div>
          </div>
        </div>
        <button type="submit" class="btn btn-coral btn-full" id="saveProfileBtn">
          <span id="saveProfileText">Save Changes</span>
        </button>
      </form>
    </div>

    <!-- Change Password -->
    <div class="card" style="padding:32px">
      <h3 style="font-weight:700;color:var(--text);margin-bottom:20px">Change Password</h3>
      <form id="changePassForm">
        <div class="form-group">
          <label class="form-label">Current Password</label>
          <input class="form-input" id="cp_old" type="password" placeholder="••••••••"/>
        </div>
        <div class="form-group">
          <label class="form-label">New Password</label>
          <input class="form-input" id="cp_new" type="password" placeholder="Min 8 chars"/>
        </div>
        <span id="cp_err" class="form-error"></span>
        <button type="submit" class="btn btn-ghost-dark" id="changePassBtn">
          <span id="changePassText">Update Password</span>
        </button>
      </form>
    </div>
  </div>`;

  window._userAvailability = userData.availability;
  window._driverId = userData.driver_id;

  window.toggleAvailability = async () => {
    window._userAvailability = !window._userAvailability;
    const toggle = document.getElementById('availToggle');
    toggle.style.background = window._userAvailability ? 'var(--green)' : 'var(--dim)';
    toggle.style.boxShadow = window._userAvailability ? '0 4px 14px rgba(34,197,94,.5)' : 'none';
    toggle.querySelector('div').style.cssText += window._userAvailability
      ? 'left:auto;right:3px' : 'right:auto;left:3px';
    try {
      await api.drivers.update(window._driverId, { availability: window._userAvailability });
      showToast('Availability updated', 'success');
    } catch(e) { showToast(e.message, 'error'); }
  };

  document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('saveProfileBtn');
    const txt = document.getElementById('saveProfileText');
    btn.disabled = true; txt.innerHTML = '<span class="loader"></span> Saving...';
    try {
      await api.drivers.update(userData.driver_id, {
        full_name:      document.getElementById('p_name').value,
        phone:          document.getElementById('p_phone').value,
        truck_type:     document.getElementById('p_truck').value,
        truck_plate:    document.getElementById('p_plate').value,
        license_number: document.getElementById('p_license').value,
        city:           document.getElementById('p_city').value,
      });
      showToast('Profile saved!', 'success');
    } catch(err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false; txt.textContent = 'Save Changes';
    }
  });

  document.getElementById('changePassForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = document.getElementById('cp_err');
    err.classList.remove('visible');
    const btn = document.getElementById('changePassBtn');
    const txt = document.getElementById('changePassText');
    btn.disabled = true; txt.innerHTML = '<span class="loader"></span>';
    try {
      await api.auth.changePassword({
        current_password: document.getElementById('cp_old').value,
        new_password: document.getElementById('cp_new').value,
      });
      showToast('Password updated!', 'success');
      document.getElementById('changePassForm').reset();
    } catch(e) {
      err.textContent = e.message; err.classList.add('visible');
    } finally {
      btn.disabled = false; txt.textContent = 'Update Password';
    }
  });
}

// ── Driver action handlers for tracker buttons ────────────────
window.driverStartTransit = async (loadId) => {
  if (!confirm('Start transit for this load? This confirms you have picked up the cargo.')) return;
  try {
    await api.loads.updateStatus(loadId, { status: 'transit', progress: 0, note: 'Driver started transit' });
    showToast('Transit started! Safe travels 🚛', 'success');
    // Re-render the dashboard tracker
    const tab = document.querySelector('.dash-tab.active');
    if (tab) tab.click();
    else loadDriverTab('dashboard');
  } catch(e) { showToast(e.message, 'error'); }
};

window.driverMarkDelivered = async (loadId) => {
  if (!confirm('Mark this load as delivered? This confirms the cargo was delivered successfully.')) return;
  try {
    await api.loads.updateStatus(loadId, { status: 'delivered', progress: 100, note: 'Driver marked as delivered' });
    showToast('Load delivered! Great work 🎉', 'success');
    const tab = document.querySelector('.dash-tab.active');
    if (tab) tab.click();
    else loadDriverTab('dashboard');
  } catch(e) { showToast(e.message, 'error'); }
};

// ── DRIVER PAYMENTS TAB ───────────────────────────────────────
async function renderDriverPaymentsTab(content) {
  content.innerHTML = `<div style="text-align:center;padding:40px"><span class="loader"></span></div>`;
  try {
    const [pymRes, sumRes] = await Promise.all([
      api.payments.getAll('?limit=100'),
      api.payments.summary()
    ]);
    const payments = pymRes.data || [];
    const s = sumRes.data || {};
    const fmt = (n) => 'Rs ' + (parseFloat(n)||0).toLocaleString(undefined, {minimumFractionDigits:0, maximumFractionDigits:0});
    const typeLabel = { truck_owner:'🚛 Truck Owner', rider:'👤 Rider', single:'💼 Full Payment' };
    const typeBg    = { truck_owner:'var(--blue)', rider:'var(--amber)', single:'var(--green)' };

    content.innerHTML = `
      <h2 style="margin-bottom:20px">💰 My Payments</h2>

      <!-- Summary -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin-bottom:24px">
        ${[
          { label:'Total Earned',   val: fmt(s.total_earned),   color:'var(--text)' },
          { label:'Received',       val: fmt(s.total_paid),     color:'var(--green)' },
          { label:'Pending',        val: fmt(s.total_pending),  color:'var(--amber)' },
          { label:'This Month',     val: fmt(s.this_month_paid),color:'var(--blue)' },
        ].map(c => `
          <div class="card" style="padding:14px 18px">
            <div style="font-size:10px;color:var(--muted);font-weight:600;letter-spacing:.06em;margin-bottom:4px">${c.label.toUpperCase()}</div>
            <div style="font-size:20px;font-weight:800;color:${c.color}">${c.val}</div>
          </div>`).join('')}
      </div>

      <!-- Payment breakdown note -->
      <div class="card" style="padding:14px 18px;margin-bottom:20px;border-left:3px solid var(--blue)">
        <div style="font-size:13px;color:var(--muted)">
          <b style="color:var(--text)">Payment Policy:</b>
          When you ride your own truck you receive 100% of the load revenue.
          When riding another driver's truck you receive <b>40%</b> and the truck owner receives <b>60%</b>.
          Payments are released by admin after delivery confirmation.
        </div>
      </div>

      <!-- Payments list -->
      ${payments.length === 0
        ? `<div class="card" style="padding:40px;text-align:center;color:var(--muted)">
             <div style="font-size:40px;margin-bottom:12px">💸</div>
             No payments yet. Complete your first load to earn!
           </div>`
        : payments.map(p => `
          <div class="card" style="padding:18px;margin-bottom:12px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
              <div>
                <div style="font-weight:700;color:var(--coral);font-size:15px">${p.load_number}</div>
                <div style="font-size:13px;color:var(--muted);margin-top:2px">${p.from_location||''} → ${p.to_location||''}</div>
                ${p.distance_km ? `<div style="font-size:11px;color:var(--muted)">${p.distance_km} km</div>` : ''}
                <div style="margin-top:6px">
                  <span style="background:${typeBg[p.type]||'var(--dim)'};color:#fff;border-radius:12px;padding:2px 10px;font-size:12px">${typeLabel[p.type]||p.type}</span>
                  ${p.percentage ? `<span style="font-size:12px;color:var(--muted);margin-left:8px">${p.percentage}% of Rs ${(parseFloat(p.load_revenue)||0).toLocaleString(undefined,{maximumFractionDigits:0})}</span>` : ''}
                </div>
              </div>
              <div style="text-align:right">
                <div style="font-size:24px;font-weight:800;color:var(--green)">${fmt(p.amount)}</div>
                <div style="font-size:12px;margin-top:4px">
                  ${p.status === 'paid'
                    ? `<span style="color:var(--green);font-weight:600">✓ Received ${p.paid_at ? '· '+new Date(p.paid_at).toLocaleDateString() : ''}</span>`
                    : `<span style="color:var(--amber);font-weight:600">⏳ Pending</span>`}
                </div>
              </div>
            </div>
          </div>`).join('')}
    `;
  } catch(e) { content.innerHTML = `<div class="error-state">${e.message}</div>`; }
}
async function renderDriverVehiclesTab(content) {
  content.innerHTML = `<div class="fade-in"><div class="dash-header"><h2 class="dash-title">My Vehicles</h2></div><div id="vehiclesList"></div></div>`;
  await loadVehicles();

  async function loadVehicles() {
    const list = document.getElementById('vehiclesList');
    if (!list) return;
    try {
      const res = await api.drivers.vehicles.getAll();
      const vehicles = res.data || [];
      list.innerHTML = `
        <!-- Add Vehicle Card -->
        <div class="card" style="padding:28px;margin-bottom:20px">
          <h3 style="font-weight:700;color:var(--text);margin-bottom:20px">➕ Add New Vehicle</h3>
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label">Truck Type *</label>
              <select class="form-input" id="v_type">
                <option>Toyota Hilux</option><option>Isuzu NPR</option><option>Hino 300</option>
                <option>FAW Truck</option><option>Shacman</option><option>Other</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Truck Plate *</label>
              <input class="form-input" id="v_plate" placeholder="LHR-1234"/>
            </div>
            <div class="form-group">
              <label class="form-label">Capacity (tonnes)</label>
              <input class="form-input" id="v_cap" type="number" step="0.5" min="0.5" placeholder="e.g. 5.0" value="5"/>
            </div>
          </div>
          <button class="btn btn-coral" id="addVehicleBtn" onclick="addVehicle()">
            <span id="addVehicleText">Add Vehicle</span>
          </button>
        </div>

        <!-- Existing Vehicles -->
        ${vehicles.length === 0
          ? `<div class="card" style="padding:40px;text-align:center;color:var(--muted)">
               <div style="font-size:40px;margin-bottom:12px">🚛</div>
               <div>No vehicles added yet. Add your first vehicle above.</div>
             </div>`
          : vehicles.map(v => `
            <div class="card" style="padding:24px;margin-bottom:14px;border:1px solid ${v.is_primary ? 'var(--coral)' : 'var(--border)'}">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
                <div>
                  <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
                    <span style="font-weight:700;font-size:16px;color:var(--text)">🚛 ${v.truck_type}</span>
                    ${v.is_primary ? `<span style="background:var(--coral);color:#fff;font-size:11px;font-weight:700;padding:2px 10px;border-radius:20px">PRIMARY</span>` : ''}
                    <span style="background:${v.status==='active'?'rgba(34,197,94,.15)':'var(--panel)'};color:${v.status==='active'?'var(--green)':'var(--muted)'};font-size:11px;padding:2px 10px;border-radius:20px">${v.status.toUpperCase()}</span>
                  </div>
                  <div style="font-size:13px;color:var(--muted)">
                    🔖 <b>${v.truck_plate}</b> &nbsp;·&nbsp; ⚖️ ${v.capacity_tonnes}t capacity
                  </div>
                </div>
                <div style="display:flex;gap:8px">
                  ${!v.is_primary ? `
                    <button class="btn btn-ghost-dark" style="font-size:12px;padding:8px 14px" onclick="setPrimary('${v.id}')">Set Primary</button>
                    <button style="background:rgba(239,68,68,.15);color:#ef4444;border:none;border-radius:8px;padding:8px 14px;font-size:12px;cursor:pointer;font-weight:600" onclick="deleteVehicle('${v.id}')">Remove</button>
                  ` : `<span style="font-size:12px;color:var(--muted)">Active vehicle for loads</span>`}
                </div>
              </div>
            </div>`).join('')}
      `;
    } catch(e) {
      list.innerHTML = `<div class="card" style="padding:24px;color:var(--coral)">${e.message}</div>`;
    }
  }

  window.addVehicle = async () => {
    const btn = document.getElementById('addVehicleBtn');
    const txt = document.getElementById('addVehicleText');
    const plate = document.getElementById('v_plate').value.trim();
    if (!plate) { showToast('Enter truck plate', 'error'); return; }
    btn.disabled = true; txt.innerHTML = '<span class="loader"></span> Adding...';
    try {
      await api.drivers.vehicles.add({
        truck_type:      document.getElementById('v_type').value,
        truck_plate:     plate,
        capacity_tonnes: parseFloat(document.getElementById('v_cap').value) || 5.0,
      });
      showToast('Vehicle added!', 'success');
      document.getElementById('v_plate').value = '';
      await loadVehicles();
    } catch(e) {
      showToast(e.message, 'error');
    } finally {
      btn.disabled = false; txt.textContent = 'Add Vehicle';
    }
  };

  window.setPrimary = async (id) => {
    try {
      await api.drivers.vehicles.setPrimary(id);
      showToast('Primary vehicle updated!', 'success');
      await loadVehicles();
    } catch(e) { showToast(e.message, 'error'); }
  };

  window.deleteVehicle = async (id) => {
    if (!confirm('Remove this vehicle?')) return;
    try {
      await api.drivers.vehicles.remove(id);
      showToast('Vehicle removed', 'success');
      await loadVehicles();
    } catch(e) { showToast(e.message, 'error'); }
  };
}
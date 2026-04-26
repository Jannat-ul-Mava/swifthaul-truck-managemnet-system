/* ══════════════════════════════════════
   ADMIN DASHBOARD — full panel
══════════════════════════════════════ */
function renderAdminDashboard(container) {
  if (!Auth.isAdmin()) { navigate('admin-login'); return; }
  const initials = (Auth.user.full_name||'AD').split(' ').map(n=>n[0]).join('').toUpperCase();

  container.innerHTML = `
  <div class="dashboard-wrap">
    <div class="sidebar">
      <div class="sidebar-user">
        <div class="sidebar-avatar" style="background:rgba(255,77,48,.15);color:var(--coral)">${initials}</div>
        <div class="sidebar-name">${Auth.user.full_name}</div>
        <div class="sidebar-role" style="color:var(--coral)">Super Admin</div>
      </div>
      <div class="sidebar-nav">
        <button class="sidebar-btn active" data-tab="dashboard">📊 Dashboard</button>
        <button class="sidebar-btn" data-tab="loads">🚛 Manage Loads</button>
        <button class="sidebar-btn" data-tab="drivers">👷 Drivers</button>
        <button class="sidebar-btn" data-tab="quotes">💬 Quotes</button>
        <button class="sidebar-btn" data-tab="messages">✉️ Messages</button>
        <button class="sidebar-btn" data-tab="payments">💰 Payments</button>
      </div>
    </div>
    <div class="dash-content" id="adminContent">
      <div class="page-loader"><div class="loader"></div></div>
    </div>
  </div>`;

  document.querySelectorAll('.sidebar-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadAdminTab(btn.dataset.tab);
    });
  });

  const handler = () => {
    const tab = document.querySelector('.sidebar-btn.active')?.dataset.tab;
    if (tab) loadAdminTab(tab);
  };
  SocketManager.onLoadUpdate(handler);
  loadAdminTab('dashboard');
}

async function loadAdminTab(tab) {
  const content = document.getElementById('adminContent');
  if (!content) return;
  content.innerHTML = '<div class="page-loader"><div class="loader"></div></div>';
  try {
    if      (tab === 'dashboard') await renderAdminDashboardTab(content);
    else if (tab === 'loads')     await renderAdminLoadsTab(content);
    else if (tab === 'drivers')   await renderAdminDriversTab(content);
    else if (tab === 'quotes')    await renderAdminQuotesTab(content);
    else if (tab === 'payments')  await renderAdminPaymentsTab(content);
    else if (tab === 'messages')  await renderAdminMessagesTab(content);
  } catch(err) {
    content.innerHTML = `<div class="empty"><div class="empty-icon">⚠️</div><div class="empty-text">${err.message}</div></div>`;
  }
}

/* ── DASHBOARD TAB ── */
async function renderAdminDashboardTab(content) {
  const res = await api.loads.dashStats();
  const { stats, byStatus, recentLoads } = res.data;

  content.innerHTML = `
  <div class="fade-in">
    <div class="dash-header">
      <h2 class="dash-title">Admin Dashboard</h2>
      <div class="live-badge"><div class="live-dot"></div>LIVE</div>
    </div>
    <div class="stats-grid">
      ${[
        {label:'Total Drivers', value:stats.total_drivers||0,  color:'var(--blue)'},
        {label:'Active Loads',  value:stats.active_loads||0,   color:'var(--amber)'},
        {label:'Delivered',     value:stats.delivered_loads||0,color:'var(--green)'},
        {label:'Revenue (All)', value:'₨'+(Number(stats.total_revenue||0)/1000).toFixed(0)+'K', color:'var(--coral)'},
      ].map(s => `
        <div class="card stat-card">
          <div class="stat-label">${s.label}</div>
          <div class="stat-value" style="color:${s.color}">${s.value}</div>
        </div>`).join('')}
    </div>

    <!-- Chart -->
    <div class="chart-wrap">
      <div class="chart-title">Loads by Status</div>
      <div class="chart-bars">
        ${byStatus.map(s => {
          const colors = {pending:'var(--dim)',assigned:'var(--blue)',transit:'#38BDF8',delivered:'var(--green)',failed:'var(--red)'};
          const max = Math.max(...byStatus.map(x=>x.count));
          const h = max > 0 ? Math.round((s.count/max)*70) : 0;
          return `<div class="chart-bar-col">
            <div class="chart-bar" style="height:${h}px;background:${colors[s.status]||'var(--blue)'}"></div>
            <div class="chart-bar-lbl">${s.status}<br><b>${s.count}</b></div>
          </div>`;
        }).join('')}
      </div>
    </div>

    <!-- Recent activity -->
    <div class="card" style="padding:0;overflow:hidden">
      <div style="padding:18px 20px;border-bottom:1px solid var(--border);font-weight:700;color:var(--text)">Recent Loads</div>
      <table class="data-table">
        <thead><tr>
          <th>Load ID</th><th>Driver</th><th>Route</th><th>Status</th><th>Date</th>
        </tr></thead>
        <tbody>
          ${recentLoads.map(l => `
            <tr>
              <td style="color:var(--coral);font-weight:600">${l.load_number}</td>
              <td>${l.driver_name||'Unassigned'}</td>
              <td class="text-muted">${l.from_location} → ${l.to_location}</td>
              <td>${badge(l.status)}</td>
              <td class="text-muted">${formatDate(l.created_at)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}

/* ── LOADS TAB ── */
async function renderAdminLoadsTab(content) {
  const [loadsRes, driversRes] = await Promise.all([
    api.loads.getAll('?limit=50'),
    api.drivers.getAll('?status=active&limit=100'),
  ]);
  window._adminLoads = loadsRes.data;
  window._adminDrivers = driversRes.data;

  content.innerHTML = `
  <div class="fade-in">
    <div class="dash-header">
      <h2 class="dash-title">Manage Loads</h2>
      <button class="btn btn-coral" onclick="openCreateLoadModal()">+ New Load</button>
    </div>
    <div class="filter-bar">
      <input class="form-input" id="loadSearch" placeholder="🔍 Search ID, route, cargo, customer..."
        oninput="filterAdminLoads()"/>
      <select class="form-input" id="loadStatusFilter" onchange="filterAdminLoads()">
        <option value="">All Statuses</option>
        <option value="pending">Pending</option>
        <option value="assigned">Assigned</option>
        <option value="transit">In Transit</option>
        <option value="delivered">Delivered</option>
        <option value="failed">Failed</option>
      </select>
    </div>
    <div class="card" style="padding:0;overflow:hidden">
      <table class="data-table" id="adminLoadsTable">
        <thead><tr>
          <th>Load ID</th><th>Driver</th><th>Route</th><th>Cargo</th>
          <th>Weight</th><th>Revenue</th><th>Status</th><th>Date</th><th>Actions</th>
        </tr></thead>
        <tbody id="adminLoadsTbody">${renderLoadRows(window._adminLoads, window._adminDrivers)}</tbody>
      </table>
    </div>
  </div>

  <!-- CREATE LOAD MODAL -->
  <div id="createLoadModal" class="modal-overlay" style="display:none">
    <div class="modal">
      <div class="modal-header">
        <h3 class="modal-title">Create New Load</h3>
        <button class="modal-close" onclick="closeModal('createLoadModal')">✕</button>
      </div>
      <form id="createLoadForm">
        <div class="form-grid">
          ${[
            {id:'cl_from',label:'Pickup Location *',type:'text',ph:'Lahore'},
            {id:'cl_to',  label:'Delivery Location *',type:'text',ph:'Karachi'},
            {id:'cl_cargo',label:'Cargo Type *',type:'select',opts:['Electronics','Furniture','Textiles','Machinery','Food Items','Chemicals','Other']},
            {id:'cl_weight',label:'Weight (KG) *',type:'number',ph:'500'},
            {id:'cl_revenue',label:'Revenue (₨)',type:'number',ph:'85000'},
            {id:'cl_date',label:'Pickup Date',type:'date'},
            {id:'cl_cname',label:'Customer Name',type:'text',ph:'Ali Traders'},
            {id:'cl_cemail',label:'Customer Email',type:'email',ph:'ali@example.com'},
            {id:'cl_cphone',label:'Customer Phone',type:'text',ph:'+92 300...'},
            {id:'cl_driver',label:'Assign Driver',type:'driver-select'},
          ].map(f => `
            <div class="form-group">
              <label class="form-label">${f.label}</label>
              ${f.type === 'select' ? `<select class="form-input" id="${f.id}">${(f.opts||[]).map(o=>`<option>${o}</option>`).join('')}</select>`
              : f.type === 'driver-select' ? `<select class="form-input" id="${f.id}">
                  <option value="">— Unassigned —</option>
                  ${window._adminDrivers.map(d=>`<option value="${d.id}">${d.full_name} (${d.truck_type})</option>`).join('')}
                </select>`
              : `<input class="form-input" id="${f.id}" type="${f.type}" placeholder="${f.ph||''}" ${f.type==='text'||f.type==='email'?'':''}>`}
            </div>`).join('')}
        </div>
        <div class="form-group">
          <label class="form-label">Notes</label>
          <textarea class="form-input" id="cl_notes" placeholder="Special instructions..."></textarea>
        </div>
        <button type="submit" class="btn btn-coral btn-full" id="createLoadBtn">
          <span id="createLoadText">Create Load</span>
        </button>
      </form>
    </div>
  </div>

  <!-- EDIT STATUS MODAL -->
  <div id="editStatusModal" class="modal-overlay" style="display:none">
    <div class="modal" style="max-width:400px">
      <div class="modal-header">
        <h3 class="modal-title">Update Load Status</h3>
        <button class="modal-close" onclick="closeModal('editStatusModal')">✕</button>
      </div>
      <div class="form-group">
        <label class="form-label">Load ID</label>
        <input class="form-input" id="es_id" readonly/>
      </div>
      <div class="form-group">
        <label class="form-label">Status</label>
        <select class="form-input" id="es_status">
          <option value="pending">Pending</option>
          <option value="assigned">Assigned</option>
          <option value="transit">In Transit</option>
          <option value="delivered">Delivered</option>
          <option value="failed">Failed</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Progress (0-100)</label>
        <input class="form-input" id="es_progress" type="number" min="0" max="100" placeholder="e.g. 60"/>
      </div>
      <div class="form-group">
        <label class="form-label">Note</label>
        <input class="form-input" id="es_note" placeholder="Optional status note..."/>
      </div>
      <div style="display:flex;gap:10px">
        <button class="btn btn-coral btn-full" onclick="saveLoadStatus()" id="saveStatusBtn">
          <span id="saveStatusText">Update Status</span>
        </button>
        <button class="btn btn-red" onclick="closeModal('editStatusModal')">Cancel</button>
      </div>
    </div>
  </div>

  <!-- ASSIGN DRIVER MODAL -->
  <div id="assignDriverModal" class="modal-overlay" style="display:none">
    <div class="modal" style="max-width:440px">
      <div class="modal-header">
        <h3 class="modal-title">Assign Driver</h3>
        <button class="modal-close" onclick="closeModal('assignDriverModal')">✕</button>
      </div>
      <input type="hidden" id="ad_loadId"/>
      <div class="form-group">
        <label class="form-label">Assigned Driver (Rider) *</label>
        <select class="form-input" id="ad_driver" onchange="syncOwnerDefault()">
          ${window._adminDrivers.map(d=>`<option value="${d.id}">${d.full_name} — ${d.truck_type||'N/A'} (${d.status})</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Truck Owner</label>
        <select class="form-input" id="ad_truck_owner">
          ${window._adminDrivers.map(d=>`<option value="${d.id}">${d.full_name} — ${d.truck_type||'N/A'} · ${d.truck_plate||'N/A'}</option>`).join('')}
        </select>
        <div style="font-size:11px;color:var(--muted);margin-top:4px">
          If rider and truck owner are different, payment will be split 60% owner / 40% rider
        </div>
      </div>
      <button class="btn btn-coral btn-full" onclick="saveAssignDriver()" id="assignDriverBtn">
        <span id="assignDriverText">Assign Driver</span>
      </button>
    </div>
  </div>`;

  setupLoadModalListeners();
}

function renderLoadRows(loads, drivers) {
  if (!loads?.length) return `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--muted)">No loads found</td></tr>`;
  return loads.map(l => `
    <tr>
      <td style="color:var(--coral);font-weight:600">${l.load_number}</td>
      <td>${l.driver_name||'<span class="text-dim">Unassigned</span>'}</td>
      <td class="text-muted">${l.from_location}→${l.to_location}</td>
      <td class="text-muted">${l.cargo_type}</td>
      <td class="text-muted">${Math.round((l.weight_tonnes||0)*1000)} kg</td>
      <td style="color:var(--green)">${formatCurrency(l.revenue)}</td>
      <td>${badge(l.status)}</td>
      <td class="text-muted">${formatDate(l.created_at)}</td>
      <td>
        <div style="display:flex;gap:6px">
          <button class="btn btn-blue btn-sm" onclick="openEditStatus('${l.id}','${l.load_number}','${l.status}',${l.progress||0})">Status</button>
          ${!l.driver_id ? `<button class="btn btn-green btn-sm" onclick="openAssignDriver('${l.id}')">Assign</button>` : ''}
          <button class="btn btn-red btn-sm" onclick="confirmDeleteLoad('${l.id}','${l.load_number}')">Del</button>
        </div>
      </td>
    </tr>`).join('');
}

window.filterAdminLoads = () => {
  const search = document.getElementById('loadSearch')?.value.toLowerCase()||'';
  const status = document.getElementById('loadStatusFilter')?.value||'';
  const filtered = (window._adminLoads||[]).filter(l => {
    const s = !search || [l.load_number,l.from_location,l.to_location,l.cargo_type,l.customer_name,l.driver_name]
      .some(v => v?.toLowerCase().includes(search));
    const st = !status || l.status === status;
    return s && st;
  });
  const tbody = document.getElementById('adminLoadsTbody');
  if (tbody) tbody.innerHTML = renderLoadRows(filtered, window._adminDrivers||[]);
};

window.openCreateLoadModal = () => {
  document.getElementById('createLoadModal').style.display = 'flex';
};
window.closeModal = (id) => {
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
};
window.openEditStatus = (id, num, status, progress) => {
  document.getElementById('es_id').value = num;
  document.getElementById('es_status').value = status;
  document.getElementById('es_progress').value = progress;
  document.getElementById('editStatusModal')._loadId = id;
  document.getElementById('editStatusModal').style.display = 'flex';
};
window.openAssignDriver = (loadId) => {
  document.getElementById('ad_loadId').value = loadId;
  document.getElementById('assignDriverModal').style.display = 'flex';
};
window.saveLoadStatus = async () => {
  const modal = document.getElementById('editStatusModal');
  const loadId = modal._loadId;
  const btn = document.getElementById('saveStatusBtn');
  const txt = document.getElementById('saveStatusText');
  btn.disabled = true; txt.innerHTML = '<span class="loader"></span>';
  try {
    await api.loads.updateStatus(loadId, {
      status:   document.getElementById('es_status').value,
      progress: parseInt(document.getElementById('es_progress').value)||undefined,
      note:     document.getElementById('es_note').value||undefined,
    });
    showToast('Status updated!','success');
    closeModal('editStatusModal');
    loadAdminTab('loads');
  } catch(e) { showToast(e.message,'error'); }
  finally { btn.disabled=false; txt.textContent='Update Status'; }
};
window.syncOwnerDefault = () => {
  // When rider is changed, default owner to same driver
  const riderId = document.getElementById('ad_driver').value;
  document.getElementById('ad_truck_owner').value = riderId;
};

window.saveAssignDriver = async () => {
  const loadId      = document.getElementById('ad_loadId').value;
  const driverId    = document.getElementById('ad_driver').value;
  const truckOwner  = document.getElementById('ad_truck_owner').value;
  const btn = document.getElementById('assignDriverBtn');
  const txt = document.getElementById('assignDriverText');
  btn.disabled=true; txt.innerHTML='<span class="loader"></span>';
  try {
    await api.loads.assignDriver(loadId, { driver_id: driverId, truck_owner_id: truckOwner });
    showToast('Driver assigned!','success');
    closeModal('assignDriverModal');
    loadAdminTab('loads');
  } catch(e) { showToast(e.message,'error'); }
  finally { btn.disabled=false; txt.textContent='Assign Driver'; }
};
window.confirmDeleteLoad = (id, num) => {
  if (!confirm('Delete load ' + num + '? This cannot be undone.')) return;
  api.loads.delete(id).then(() => {
    showToast('Load deleted','success');
    loadAdminTab('loads');
  }).catch(e => showToast(e.message,'error'));
};

function setupLoadModalListeners() {
  document.getElementById('createLoadForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('createLoadBtn');
    const txt = document.getElementById('createLoadText');
    btn.disabled=true; txt.innerHTML='<span class="loader"></span> Creating...';
    try {
      await api.loads.create({
        from_location:  document.getElementById('cl_from').value,
        to_location:    document.getElementById('cl_to').value,
        cargo_type:     document.getElementById('cl_cargo').value,
        weight_tonnes:  parseFloat(document.getElementById('cl_weight').value) / 1000,
        revenue:        parseFloat(document.getElementById('cl_revenue').value)||0,
        pickup_date:    document.getElementById('cl_date').value||undefined,
        customer_name:  document.getElementById('cl_cname').value||undefined,
        customer_email: document.getElementById('cl_cemail').value||undefined,
        customer_phone: document.getElementById('cl_cphone').value||undefined,
        notes:          document.getElementById('cl_notes').value||undefined,
        driver_id:      document.getElementById('cl_driver').value||undefined,
      });
      showToast('Load created!','success');
      closeModal('createLoadModal');
      loadAdminTab('loads');
    } catch(e) { showToast(e.message,'error'); }
    finally { btn.disabled=false; txt.textContent='Create Load'; }
  });
}

/* ── DRIVERS TAB ── */
async function renderAdminDriversTab(content) {
  const res = await api.drivers.getAll('?limit=50');
  window._adminDriversList = res.data;

  content.innerHTML = `
  <div class="fade-in">
    <div class="dash-header">
      <h2 class="dash-title">Manage Drivers</h2>
      <span style="font-size:14px;color:var(--muted)">${res.pagination?.total||0} total drivers</span>
    </div>
    <div class="filter-bar">
      <input class="form-input" id="driverSearch" placeholder="🔍 Search name, email, plate..."
        oninput="filterAdminDrivers()"/>
      <select class="form-input" id="driverStatusFilter" onchange="filterAdminDrivers()">
        <option value="">All Statuses</option>
        <option value="active">Active</option>
        <option value="on-route">On Route</option>
        <option value="inactive">Inactive</option>
        <option value="suspended">Suspended</option>
      </select>
    </div>
    <div id="adminDriversList">${renderDriverCards(window._adminDriversList)}</div>
  </div>`;

  window.filterAdminDrivers = () => {
    const search = document.getElementById('driverSearch')?.value.toLowerCase()||'';
    const status = document.getElementById('driverStatusFilter')?.value||'';
    const filtered = (window._adminDriversList||[]).filter(d => {
      const s = !search || [d.full_name,d.email,d.truck_plate,d.city].some(v=>v?.toLowerCase().includes(search));
      const st = !status || d.status===status;
      return s && st;
    });
    document.getElementById('adminDriversList').innerHTML = renderDriverCards(filtered);
  };
}

function renderDriverCards(drivers) {
  if (!drivers?.length) return '<div class="empty"><div class="empty-icon">👷</div><div class="empty-text">No drivers found</div></div>';
  return `<div style="display:flex;flex-direction:column;gap:12px">` +
    drivers.map(d => `
      <div class="card" style="display:flex;align-items:center;gap:20px;padding:16px 20px">
        <div style="width:44px;height:44px;border-radius:50%;flex-shrink:0;
          background:rgba(59,130,246,.15);display:flex;align-items:center;justify-content:center;
          color:var(--blue);font-weight:700;font-size:14px">
          ${(d.full_name||'?').split(' ').map(n=>n[0]).join('').toUpperCase()}
        </div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;color:var(--text)">${d.full_name}</div>
          <div style="font-size:12px;color:var(--muted)">${d.truck_type||''} · ${d.truck_plate||''} · ${d.city||'—'}</div>
          <div style="font-size:12px;color:var(--dim)">${d.email}</div>
        </div>
        <div style="text-align:center">
          <div style="font-size:18px;font-weight:700;color:var(--text)">${d.total_loads||0}</div>
          <div style="font-size:11px;color:var(--muted)">Loads</div>
        </div>
        <div style="text-align:center">
          <div style="font-size:18px;font-weight:700;color:var(--amber)">${d.rating||'5.0'}★</div>
          <div style="font-size:11px;color:var(--muted)">Rating</div>
        </div>
        ${badge(d.status||'active')}
        <div style="display:flex;gap:6px">
          ${d.status !== 'suspended'
            ? `<button class="btn btn-red btn-sm" onclick="changeDriverStatus('${d.id}','suspended')">Suspend</button>`
            : `<button class="btn btn-green btn-sm" onclick="changeDriverStatus('${d.id}','active')">Activate</button>`}
        </div>
      </div>`).join('') + '</div>';
}

window.changeDriverStatus = async (id, status) => {
  try {
    await api.drivers.setStatus(id, status);
    showToast('Driver status updated','success');
    loadAdminTab('drivers');
  } catch(e) { showToast(e.message,'error'); }
};

/* ── QUOTES TAB ── */
async function renderAdminQuotesTab(content) {
  const res = await api.quotes.getAll('?limit=50');

  content.innerHTML = `
  <div class="fade-in">
    <div class="dash-header">
      <h2 class="dash-title">Quote Requests</h2>
    </div>
    <div class="filter-bar">
      <select class="form-input" id="quoteStatusFilter" onchange="filterAdminQuotes()" style="width:180px">
        <option value="">All Statuses</option>
        <option value="pending">Pending</option>
        <option value="approved">Approved</option>
        <option value="rejected">Rejected</option>
      </select>
    </div>
    <div id="adminQuotesList">${renderQuoteCards(res.data)}</div>
  </div>`;

  window._adminQuotes = res.data;
  window.filterAdminQuotes = () => {
    const status = document.getElementById('quoteStatusFilter')?.value||'';
    const filtered = (window._adminQuotes||[]).filter(q => !status || q.status===status);
    document.getElementById('adminQuotesList').innerHTML = renderQuoteCards(filtered);
  };
}

function renderQuoteCards(quotes) {
  if (!quotes?.length) return '<div class="empty"><div class="empty-icon">💬</div><div class="empty-text">No quotes found</div></div>';
  return quotes.map(q => `
    <div class="card" style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div style="flex:1">
          <div style="font-weight:700;color:var(--text);margin-bottom:6px">${q.quote_number} · ${q.customer_name}</div>
          <div style="font-size:13px;color:var(--muted);margin-bottom:4px">
            ${q.from_location} → ${q.to_location} · ${q.cargo_type} · ${q.weight_tonnes}t
          </div>
          <div style="font-size:12px;color:var(--dim)">
            ${q.customer_email} · ${formatDate(q.created_at)}
          </div>
          ${q.rejected_reason ? `<div style="font-size:12px;color:var(--red);margin-top:4px">Reason: ${q.rejected_reason}</div>` : ''}
        </div>
        <div style="text-align:right;flex-shrink:0;margin-left:16px">
          <div style="font-size:20px;font-weight:800;color:var(--text);margin-bottom:8px">
            ₨${Number(q.estimated_low||0).toLocaleString()} – ₨${Number(q.estimated_high||0).toLocaleString()}
          </div>
          <div style="margin-bottom:8px">${badge(q.status)}</div>
          ${q.status === 'pending' ? `
            <div style="display:flex;gap:8px;justify-content:flex-end">
              <button class="btn btn-green btn-sm" onclick="handleApproveQuote('${q.id}')">✓ Approve → Load</button>
              <button class="btn btn-red btn-sm" onclick="handleRejectQuote('${q.id}')">✕ Reject</button>
            </div>` : ''}
        </div>
      </div>
    </div>`).join('');
}

window.handleApproveQuote = async (id) => {
  if (!confirm('Approve this quote and create a load?')) return;
  try {
    await api.quotes.approve(id);
    showToast('Quote approved — load created!','success');
    loadAdminTab('quotes');
  } catch(e) { showToast(e.message,'error'); }
};

window.handleRejectQuote = async (id) => {
  const reason = prompt('Rejection reason (optional):') || undefined;
  try {
    await api.quotes.reject(id, { reason });
    showToast('Quote rejected','info');
    loadAdminTab('quotes');
  } catch(e) { showToast(e.message,'error'); }
};

/* ── MESSAGES TAB ── */
async function renderAdminMessagesTab(content) {
  const res = await api.contact.getAll();
  content.innerHTML = `
  <div class="fade-in">
    <div class="dash-header">
      <h2 class="dash-title">Contact Messages</h2>
    </div>
    ${res.data?.length
      ? res.data.map(m => `
        <div class="card" style="margin-bottom:12px;border-color:${m.is_read?'var(--border)':'var(--blue)'}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
            <div>
              <span style="font-weight:700;color:var(--text)">${m.name}</span>
              <span style="font-size:12px;color:var(--muted);margin-left:10px">${m.email}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              ${!m.is_read ? `<span class="badge badge-assigned">New</span>` : ''}
              <span style="font-size:12px;color:var(--dim)">${formatDate(m.created_at)}</span>
              ${!m.is_read ? `<button class="btn btn-blue btn-sm" onclick="markRead('${m.id}')">Mark Read</button>` : ''}
            </div>
          </div>
          <p style="font-size:14px;color:var(--muted);line-height:1.65">${m.message}</p>
        </div>`).join('')
      : '<div class="empty"><div class="empty-icon">✉️</div><div class="empty-text">No messages yet</div></div>'}
  </div>`;

  window.markRead = async (id) => {
    try {
      await api.contact.markRead(id);
      showToast('Marked as read','success');
      loadAdminTab('messages');
    } catch(e) { showToast(e.message,'error'); }
  };
}

// ── ADMIN PAYMENTS TAB ────────────────────────────────────────
async function renderAdminPaymentsTab(content) {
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
      <h2 style="margin-bottom:20px">💰 Payments</h2>

      <!-- Summary cards -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:16px;margin-bottom:28px">
        ${[
          { label:'Total Earned',    val: fmt(s.total_earned),    color:'var(--text)' },
          { label:'Paid Out',        val: fmt(s.total_paid),      color:'var(--green)' },
          { label:'Pending Payout',  val: fmt(s.total_pending),   color:'var(--amber)' },
          { label:'This Month Paid', val: fmt(s.this_month_paid), color:'var(--blue)' },
        ].map(c => `
          <div class="card" style="padding:16px 20px">
            <div style="font-size:11px;color:var(--muted);font-weight:600;letter-spacing:.06em;margin-bottom:6px">${c.label.toUpperCase()}</div>
            <div style="font-size:22px;font-weight:800;color:${c.color}">${c.val}</div>
          </div>`).join('')}
      </div>

      <!-- Payments table -->
      <div class="card" style="padding:0;overflow:hidden">
        <table class="admin-table">
          <thead><tr>
            <th>Load</th><th>Driver</th><th>Type</th><th>Amount</th><th>Split</th><th>Status</th><th>Action</th>
          </tr></thead>
          <tbody>
            ${payments.length === 0
              ? `<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--muted)">No payments yet</td></tr>`
              : payments.map(p => `
              <tr>
                <td>
                  <div style="font-weight:600;color:var(--coral)">${p.load_number}</div>
                  <div style="font-size:11px;color:var(--muted)">${p.from_location||''} → ${p.to_location||''}</div>
                  ${p.distance_km ? `<div style="font-size:11px;color:var(--muted)">${p.distance_km} km</div>` : ''}
                </td>
                <td>
                  <div style="font-weight:500">${p.driver_name}</div>
                  <div style="font-size:11px;color:var(--muted)">${p.driver_email||''}</div>
                </td>
                <td><span style="background:${typeBg[p.type]||'var(--dim)'};color:#fff;border-radius:12px;padding:2px 10px;font-size:12px">${typeLabel[p.type]||p.type}</span></td>
                <td style="font-weight:700;color:var(--green)">${fmt(p.amount)}</td>
                <td style="color:var(--muted);font-size:13px">${p.percentage ? p.percentage+'%' : '—'}</td>
                <td>${p.status === 'paid'
                  ? `<span style="color:var(--green);font-weight:600">✓ Paid</span><div style="font-size:11px;color:var(--muted)">${p.paid_at ? new Date(p.paid_at).toLocaleDateString() : ''}</div>`
                  : `<span style="color:var(--amber);font-weight:600">Pending</span>`}
                </td>
                <td>${p.status === 'pending'
                  ? `<button class="btn btn-green btn-sm" onclick="markPaymentPaid('${p.id}')">Mark Paid</button>`
                  : '—'}
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  } catch(e) { content.innerHTML = `<div class="error-state">${e.message}</div>`; }
}

window.markPaymentPaid = async (id) => {
  if (!confirm('Mark this payment as paid?')) return;
  try {
    await api.payments.markPaid(id);
    showToast('Payment marked as paid ✓', 'success');
    loadAdminTab('payments');
  } catch(e) { showToast(e.message, 'error'); }
};

function renderAboutPage(container) {
  container.innerHTML = `
  <div class="section fade-in">
    <span class="section-tag">Who We Are</span>
    <h1 class="section-title" style="font-size:52px;margin-bottom:16px">About SwiftHaul</h1>
    <p class="section-sub" style="max-width:580px;margin-bottom:48px">Founded in 2018, SwiftHaul has grown into Pakistan's most trusted truck dispatch network, connecting businesses with verified drivers across 58 cities.</p>
    <div class="form-grid" style="margin-bottom:48px">
      ${[
        {title:'Our Mission',body:'To make logistics accessible, transparent, and efficient for every business in Pakistan — from small traders to enterprise manufacturers.'},
        {title:'Our Vision',body:'A connected Pakistan where every business can move goods reliably, affordably, and on time — powered by technology and trusted drivers.'},
        {title:'Our Team',body:'A dedicated team of 80+ logistics professionals, technologists, and operations specialists committed to keeping cargo moving 24/7.'},
        {title:'Our Network',body:'58 cities, 340+ verified drivers, and 12,400+ successful deliveries. We are growing every week.'},
      ].map(c => `
        <div class="card">
          <h3 style="font-size:20px;font-weight:700;color:var(--text);margin-bottom:12px">${c.title}</h3>
          <p style="color:var(--muted);line-height:1.8">${c.body}</p>
        </div>`).join('')}
    </div>
    <h2 class="section-title" style="font-size:36px;margin-bottom:28px">Leadership Team</h2>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px">
      ${[
        {name:'Asif Mahmood',role:'Operations Manager',city:'Lahore HQ',initials:'AM'},
        {name:'Sara Baig',role:'Head of Technology',city:'Lahore HQ',initials:'SB'},
        {name:'Naveed Chaudhry',role:'Fleet Coordinator',city:'Karachi',initials:'NC'},
      ].map(p => `
        <div class="card" style="text-align:center;align-items:center;display:flex;flex-direction:column">
          <div style="width:60px;height:60px;border-radius:50%;background:rgba(59,130,246,.15);
            display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;
            color:var(--blue);margin-bottom:12px">${p.initials}</div>
          <div style="font-weight:700;color:var(--text);margin-bottom:4px">${p.name}</div>
          <div style="font-size:13px;color:var(--coral);margin-bottom:4px">${p.role}</div>
          <div style="font-size:12px;color:var(--muted)">${p.city}</div>
        </div>`).join('')}
    </div>
  </div>`;
}

function renderServicesPage(container) {
  container.innerHTML = `
  <div class="section fade-in">
    <span class="section-tag">What We Offer</span>
    <h1 class="section-title" style="font-size:52px;margin-bottom:12px">Our Services</h1>
    <p class="section-sub" style="margin-bottom:48px">Comprehensive logistics solutions tailored for your business</p>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-bottom:48px">
      ${[
        {icon:'🚛',title:'Full Truck Load (FTL)',desc:'Dedicated truck for large shipments. Maximum security and speed for your full load.'},
        {icon:'📦',title:'Less Than Truckload (LTL)',desc:'Share truck space with others. Cost-effective for smaller consignments across Pakistan.'},
        {icon:'❄️',title:'Refrigerated Transport',desc:'Temperature-controlled trucks for perishables, dairy, and pharmaceuticals.'},
        {icon:'⚙️',title:'Heavy Equipment Haul',desc:'Specialized flatbeds and lowboys for oversized industrial machinery and equipment.'},
        {icon:'🏢',title:'Warehouse Pickup',desc:'Direct pickup from warehouses and industrial zones across Pakistan.'},
        {icon:'📍',title:'Last Mile Delivery',desc:'City-level distribution from hubs to final business addresses, reliably.'},
      ].map(s => `
        <div class="card">
          <div style="font-size:32px;margin-bottom:14px">${s.icon}</div>
          <div style="font-weight:700;font-size:16px;color:var(--text);margin-bottom:8px">${s.title}</div>
          <div style="font-size:14px;color:var(--muted);line-height:1.65">${s.desc}</div>
        </div>`).join('')}
    </div>
    <div style="background:linear-gradient(135deg,var(--coral) 0%,#c0341a 100%);border-radius:14px;
      padding:32px 40px;display:flex;align-items:center;justify-content:space-between;
      box-shadow:0 12px 32px rgba(255,77,48,.4)">
      <div>
        <div style="font-size:20px;font-weight:700;color:#fff;margin-bottom:6px">Ready to ship?</div>
        <div style="color:#ffd0c8;font-size:14px">Get an instant quote — takes less than 2 minutes</div>
      </div>
      <button class="btn btn-white" onclick="navigate('quote')">Get a Quote →</button>
    </div>
  </div>`;
}

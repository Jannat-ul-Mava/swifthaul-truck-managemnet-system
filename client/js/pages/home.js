function renderHomePage(container) {
  container.innerHTML = `
  <div>
    <!-- HERO -->
    <div class="hero">
      <div class="hero-glow-1"></div>
      <div class="hero-glow-2"></div>
      <div class="hero-grid">
        <div class="hero-content">
          <div class="hero-badge">
            <span class="hero-badge-dot"></span>
            <span class="hero-badge-text">Pakistan's #1 Dispatch Network</span>
          </div>
          <h1 class="hero-title">
            Move <span class="coral">Cargo.</span><br>
            Stay <span class="hero-outline">Ahead.</span>
          </h1>
          <p class="hero-desc">End-to-end truck dispatch management. Real-time tracking, smart routing, and seamless driver coordination across 58 cities.</p>
          <div class="hero-btns">
            <button class="btn btn-coral btn-lg" onclick="navigate('quote')">Get a Quote →</button>
            <button class="btn btn-ghost btn-lg" onclick="navigate('driver-login')">Driver Portal</button>
          </div>
        </div>
        <div class="hero-img-wrap">
          <img src="https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?w=900&q=85" alt="Truck fleet" class="hero-img"/>
          <div class="hero-stat-1">
            <div class="stat-big coral">97.2%</div>
            <div class="stat-small text-muted">On-Time Rate</div>
          </div>
          <div class="hero-stat-2">
            <div class="stat-big" style="color:#fff">340+</div>
            <div class="stat-small" style="color:#ffd0c8">Active Drivers</div>
          </div>
        </div>
      </div>
    </div>

    <!-- STATS BAR -->
    <div class="stats-bar">
      ${[
        {label:'Loads Delivered', value:'12,400+', color:'var(--coral)'},
        {label:'Active Drivers',  value:'340',      color:'#60A5FA'},
        {label:'Cities Covered',  value:'58',       color:'var(--amber)'},
        {label:'On-Time Rate',    value:'97.2%',    color:'#4ADE80'},
      ].map(s => `
        <div class="stats-bar-item">
          <div class="stats-bar-val" style="color:${s.color}">${s.value}</div>
          <div class="stats-bar-lbl">${s.label}</div>
        </div>`).join('')}
    </div>

    <!-- HOW IT WORKS -->
    <div class="section" style="background:var(--bg)">
      <div style="text-align:center;margin-bottom:52px">
        <span class="section-tag">Simple Process</span>
        <h2 class="section-title">Three Steps to Move Your Cargo</h2>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:32px">
        ${[
          {step:'01',title:'Submit a Quote',desc:'Fill in pickup, delivery location, cargo type, and weight. Get instant transparent pricing.',
           img:'https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=600&q=80',color:'var(--coral)'},
          {step:'02',title:'Load Assigned',desc:'Our admin matches your shipment to the best available verified driver in your area.',
           img:'https://images.unsplash.com/photo-1587293852726-70cdb56c2866?w=600&q=80',color:'var(--blue)'},
          {step:'03',title:'Track & Deliver',desc:'Get live status updates — Pending → Assigned → In Transit → Delivered.',
           img:'https://images.unsplash.com/photo-1516738901171-8eb4fc13bd20?w=600&q=80',color:'var(--green)'},
        ].map(s => `
          <div class="card" style="overflow:hidden;padding:0">
            <div style="position:relative;overflow:hidden">
              <img src="${s.img}" alt="${s.title}" style="width:100%;height:160px;object-fit:cover;transition:transform .4s ease">
              <div style="position:absolute;top:12px;left:12px;font-family:'Barlow Condensed',sans-serif;
                font-size:40px;font-weight:900;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.5)">${s.step}</div>
              <div style="position:absolute;top:12px;right:12px;width:32px;height:32px;border-radius:50%;background:${s.color}"></div>
            </div>
            <div style="padding:20px 22px 24px">
              <div style="font-size:18px;font-weight:700;color:var(--text);margin-bottom:8px">${s.title}</div>
              <div style="font-size:14px;color:var(--muted);line-height:1.65">${s.desc}</div>
            </div>
          </div>`).join('')}
      </div>
    </div>

    <!-- TESTIMONIALS -->
    <div class="section" style="background:var(--panel)">
      <div style="text-align:center;margin-bottom:48px">
        <h2 class="section-title" style="font-size:40px">What our <span class="coral">carriers say</span></h2>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1.2fr 1fr;gap:20px;align-items:center">
        ${[
          {q:'SwiftHaul keeps our fleet moving. The dispatcher is always responsive and the platform is easy to use.',
           name:'Ahmad R.',role:'Transport Specialist',featured:false},
          {q:'The SwiftHaul team has been extremely helpful. We feel like partners, not just another user. Awesome people to work with!',
           name:'Taylor A.',role:'Operations Director, Gordon Freight',featured:true},
          {q:'If you run a small trucking company you need this. The people genuinely care about success.',
           name:'Solomiya T.',role:'CEO, Nica\'s Freight',featured:false},
        ].map(q => `
          <div class="card" style="${q.featured?'background:var(--navy);transform:scale(1.04);box-shadow:0 12px 40px rgba(0,0,0,.35)':''}">
            <div style="font-size:32px;color:var(--coral);line-height:1;margin-bottom:16px;font-family:Georgia,serif">"</div>
            <p style="font-size:15px;color:${q.featured?'#eef2ff':'var(--text)'};line-height:1.75;margin:0 0 20px">${q.q}</p>
            <div style="border-top:1px solid var(--border);padding-top:16px">
              <div style="font-size:14px;font-weight:700;color:${q.featured?'#fff':'var(--text)'}">${q.name}</div>
              <div style="font-size:12px;color:var(--muted);margin-top:2px">${q.role}</div>
            </div>
          </div>`).join('')}
      </div>
    </div>

    <!-- CTA -->
    <div style="margin:0 64px 72px;background:linear-gradient(135deg,var(--coral) 0%,#C0341A 100%);
      border-radius:20px;padding:48px 56px;display:flex;align-items:center;justify-content:space-between;
      box-shadow:0 16px 48px rgba(255,77,48,.5);position:relative;overflow:hidden">
      <div style="position:absolute;right:-60px;top:-60px;width:280px;height:280px;border-radius:50%;background:rgba(255,255,255,.08)"></div>
      <div style="position:relative">
        <div style="font-family:'Barlow Condensed',sans-serif;font-size:36px;font-weight:800;color:#fff;text-transform:uppercase;line-height:1.1;margin-bottom:8px">Ready to move your first load?</div>
        <div style="font-size:15px;color:#ffd0c8">Join 340+ drivers and businesses on SwiftHaul</div>
      </div>
      <div style="display:flex;gap:12px;position:relative">
        <button class="btn btn-white btn-lg" onclick="navigate('quote')">Get a Quote</button>
        <button class="btn btn-ghost btn-lg" onclick="navigate('driver-register')">Driver Sign Up</button>
      </div>
    </div>
  </div>`;
}

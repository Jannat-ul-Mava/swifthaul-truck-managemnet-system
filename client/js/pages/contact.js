function renderContactPage(container) {
  container.innerHTML = `
  <div class="section fade-in">
    <span class="section-tag">Get in Touch</span>
    <h1 class="section-title" style="font-size:46px;margin-bottom:40px">Contact Us</h1>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px">
      <div class="card" style="padding:36px">
        <h3 style="font-size:20px;font-weight:700;color:var(--text);margin-bottom:24px">Send a Message</h3>
        <form id="contactForm">
          <div class="form-group">
            <label class="form-label">Your Name *</label>
            <input class="form-input" id="c_name" placeholder="Ahmed Ali" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Email Address *</label>
            <input class="form-input" id="c_email" type="email" placeholder="ahmed@example.com" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Message *</label>
            <textarea class="form-input" id="c_msg" placeholder="Tell us how we can help..." required></textarea>
          </div>
          <button type="submit" class="btn btn-coral btn-full" id="contactBtn">
            <span id="contactBtnText">Send Message</span>
          </button>
        </form>
      </div>
      <div style="display:flex;flex-direction:column;gap:16px">
        ${[
          {label:'Headquarters',value:'14 Gulberg III, Lahore, Punjab 54660',icon:'📍'},
          {label:'Phone',value:'+92 42 3570 4821',icon:'📞'},
          {label:'Email',value:'ops@swifthaul.pk',icon:'✉️'},
          {label:'Operating Hours',value:'Mon–Sat · 8:00 AM – 10:00 PM',icon:'🕐'},
        ].map(c => `
          <div class="card" style="display:flex;align-items:center;gap:16px;padding:20px 24px">
            <span style="font-size:24px">${c.icon}</span>
            <div>
              <div style="font-size:11px;font-weight:700;color:var(--coral);letter-spacing:.08em;
                text-transform:uppercase;margin-bottom:4px">${c.label}</div>
              <div style="font-size:15px;color:var(--text)">${c.value}</div>
            </div>
          </div>`).join('')}
      </div>
    </div>
  </div>`;

  document.getElementById('contactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('contactBtn');
    const txt = document.getElementById('contactBtnText');
    btn.disabled = true;
    txt.innerHTML = '<span class="loader"></span> Sending...';
    try {
      await api.contact.send({
        name: document.getElementById('c_name').value,
        email: document.getElementById('c_email').value,
        message: document.getElementById('c_msg').value,
      });
      showToast('Message sent! We will get back to you soon.','success');
      document.getElementById('contactForm').reset();
    } catch(err) {
      showToast(err.message,'error');
    } finally {
      btn.disabled = false;
      txt.textContent = 'Send Message';
    }
  });
}

function renderQuotePage(container) {
  container.innerHTML = `
  <div class="section fade-in" style="max-width:820px;margin:0 auto">
    <span class="section-tag">Instant Pricing</span>
    <h1 class="section-title" style="font-size:46px;margin-bottom:12px">Get a Quote</h1>
    <p class="section-sub" style="margin-bottom:36px">Fill in your shipment details and get a distance-based price estimate</p>
    <div class="card" style="padding:36px">
      <form id="quoteForm" autocomplete="off">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">Pickup Location *</label>
            <input class="form-input" id="q_from" placeholder="e.g. Lahore" autocomplete="off" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Delivery Location *</label>
            <input class="form-input" id="q_to" placeholder="e.g. Karachi" autocomplete="off" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Cargo Type *</label>
            <select class="form-input" id="q_cargo">
              <option>Electronics</option><option>Furniture</option><option>Textiles</option>
              <option>Machinery</option><option>Food Items</option><option>Chemicals</option><option>Other</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Weight (KG) *</label>
            <input class="form-input" id="q_weight" type="number" step="1" min="1" placeholder="e.g. 500" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Your Full Name *</label>
            <input class="form-input" id="q_name" placeholder="Ali Ahmed" autocomplete="off" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Email Address *</label>
            <input class="form-input" id="q_email" type="email" placeholder="ali@example.com" autocomplete="off" required/>
          </div>
          <div class="form-group">
            <label class="form-label">Phone Number</label>
            <input class="form-input" id="q_phone" placeholder="+92 300 1234567" autocomplete="off"/>
          </div>
          <div class="form-group">
            <label class="form-label">Preferred Date</label>
            <input class="form-input" id="q_date" type="date"/>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Special Instructions</label>
          <textarea class="form-input" id="q_notes" placeholder="Fragile items, handling requirements..." autocomplete="off"></textarea>
        </div>
        <div id="quotePreviewLoading" style="display:none;margin-bottom:20px;background:var(--card);border-radius:12px;padding:20px;text-align:center;border:1px solid var(--border)">
          <span class="loader" style="display:inline-block"></span>
          <span style="margin-left:10px;color:var(--muted);font-size:14px">Calculating distance and price...</span>
        </div>
        <div id="quotePricePreview" style="display:none;margin-bottom:20px;background:var(--card);border-radius:12px;padding:20px;border:1px solid rgba(34,197,94,.3)">
          <div style="font-size:13px;color:var(--green);font-weight:600;margin-bottom:12px;letter-spacing:.06em">ESTIMATED QUOTE</div>
          <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:10px">
            <span id="quoteLow" style="font-size:34px;font-weight:800;color:var(--text)"></span>
            <span id="quoteHigh" style="font-size:18px;color:var(--muted)"></span>
          </div>
          <div id="quoteRouteInfo" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px"></div>
          <div id="quoteEstimatedNote" style="display:none;font-size:11px;color:var(--amber);margin-top:6px">
            Distance is estimated. Final price confirmed after admin review.
          </div>
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost-dark" onclick="previewQuote()" id="previewBtn">Preview Price</button>
          <button type="submit" class="btn btn-coral btn-full" id="quoteSubmitBtn">
            <span id="quoteSubmitText">Submit Quote Request</span>
          </button>
        </div>
      </form>
    </div>
  </div>`;

  window.previewQuote = async () => {
    const from   = document.getElementById('q_from').value.trim();
    const to     = document.getElementById('q_to').value.trim();
    const cargo  = document.getElementById('q_cargo').value;
    const weightKg = parseFloat(document.getElementById('q_weight').value);
    const weight = weightKg / 1000; // convert KG to tonnes for backend
    if (!from)  { showToast('Enter a pickup location','error'); return; }
    if (!to)    { showToast('Enter a delivery location','error'); return; }
    if (!weightKg || weightKg < 1) { showToast('Enter a valid weight in KG','error'); return; }
    document.getElementById('quotePricePreview').style.display = 'none';
    document.getElementById('quotePreviewLoading').style.display = 'block';
    document.getElementById('previewBtn').disabled = true;
    try {
      const res  = await fetch(`/api/quotes/price-preview?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&cargo_type=${encodeURIComponent(cargo)}&weight_tonnes=${weight}`);
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      const { low, high, distanceKm, isEstimated } = data.data;
      document.getElementById('quoteLow').textContent  = 'Rs ' + low.toLocaleString();
      document.getElementById('quoteHigh').textContent = '– Rs ' + high.toLocaleString();
      document.getElementById('quoteRouteInfo').innerHTML =
        `<span style="background:var(--panel);border-radius:20px;padding:4px 12px;font-size:12px;color:var(--muted)">📍 ${from} → ${to}</span>
         <span style="background:var(--panel);border-radius:20px;padding:4px 12px;font-size:12px;color:var(--muted)">📏 ~${distanceKm} km</span>
         <span style="background:var(--panel);border-radius:20px;padding:4px 12px;font-size:12px;color:var(--muted)">📦 ${weightKg} kg · ${cargo}</span>`;
      document.getElementById('quoteEstimatedNote').style.display = isEstimated ? 'block' : 'none';
      document.getElementById('quotePricePreview').style.display  = 'block';
    } catch(err) {
      showToast('Could not calculate price: ' + err.message, 'error');
    } finally {
      document.getElementById('quotePreviewLoading').style.display = 'none';
      document.getElementById('previewBtn').disabled = false;
    }
  };

  let debounce;
  ['q_weight','q_cargo'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      clearTimeout(debounce);
      if (document.getElementById('q_from').value && document.getElementById('q_to').value && parseFloat(document.getElementById('q_weight').value) >= 1)
        debounce = setTimeout(previewQuote, 600);
    });
  });
  ['q_from','q_to'].forEach(id => {
    document.getElementById(id).addEventListener('blur', () => {
      if (document.getElementById('q_from').value && document.getElementById('q_to').value && parseFloat(document.getElementById('q_weight').value) >= 1)
        previewQuote();
    });
  });

  document.getElementById('quoteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('quoteSubmitBtn');
    const txt = document.getElementById('quoteSubmitText');
    btn.disabled = true; txt.innerHTML = '<span class="loader"></span> Submitting...';
    try {
      await api.quotes.submit({
        from_location:  document.getElementById('q_from').value,
        to_location:    document.getElementById('q_to').value,
        cargo_type:     document.getElementById('q_cargo').value,
        weight_tonnes:  parseFloat(document.getElementById('q_weight').value) / 1000,
        customer_name:  document.getElementById('q_name').value,
        customer_email: document.getElementById('q_email').value,
        customer_phone: document.getElementById('q_phone').value,
        preferred_date: document.getElementById('q_date').value || undefined,
        notes:          document.getElementById('q_notes').value || undefined,
      });
      showToast('Quote submitted! Check your email for confirmation.','success');
      document.getElementById('quoteForm').reset();
      document.getElementById('quotePricePreview').style.display = 'none';
    } catch(err) {
      showToast(err.message,'error');
    } finally {
      btn.disabled = false; txt.textContent = 'Submit Quote Request';
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const root = document.getElementById('artworkRoot');
  if (!root) return;

  const slug = new URLSearchParams(window.location.search).get('slug');
  if (!slug) {
    root.innerHTML = '<p class="empty-state">No artwork specified.</p>';
    return;
  }

  try {
    const res = await fetch(`/api/artworks/${encodeURIComponent(slug)}`);
    if (!res.ok) throw new Error('not found');
    const { artwork, related } = await res.json();

    document.title = `${artwork.title} — Preeti Sasmal`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', artwork.description || artwork.title);

    document.getElementById('breadcrumbTitle').textContent = artwork.title;

    const images = artwork.images && artwork.images.length ? artwork.images : ['/images/acrylic.jpeg'];
    const waMsg = encodeURIComponent(`Hi! I'm interested in "${artwork.title}" (₹${artwork.price.toLocaleString('en-IN')}). Is it available?`);

    let statusHTML = '';
    if (artwork.status === 'sold') {
      statusHTML = `<div class="originality-note"><span>🔴</span><div><strong>Sold.</strong> This original has found its home — commissions in a similar style are available. <a href="/commission.html" style="color:var(--gold-bright)">Request one →</a></div></div>`;
    } else {
      statusHTML = `<div class="originality-note"><span>🟢</span><div><strong>Only one original exists.</strong> Once sold, this exact piece won't be available again.</div></div>`;
    }

    let actionsHTML = '';
    if (artwork.status !== 'sold') {
      actionsHTML = `
        <button class="btn solid" id="buyNowBtn">Buy Now — ₹${artwork.price.toLocaleString('en-IN')}</button>
        <a class="btn ghost" href="https://wa.me/918777518526?text=${waMsg}" target="_blank" rel="noopener">Message on WhatsApp</a>
        <a class="btn ghost" href="${artwork.instagramUrl}" target="_blank" rel="noopener">View on Instagram</a>`;
    } else {
      actionsHTML = `
        <a class="btn solid" href="/commission.html">Request a Similar Commission</a>
        <a class="btn ghost" href="https://wa.me/918777518526?text=${waMsg}" target="_blank" rel="noopener">Message on WhatsApp</a>`;
    }

    root.innerHTML = `
      <div class="artwork-grid">
        <div class="artwork-media">
          <div class="main-image"><img id="mainImg" src="${images[0]}" alt="${artwork.title}"></div>
          ${images.length > 1 ? `<div class="thumb-row">${images.map((img, i) => `<button class="${i === 0 ? 'active' : ''}" data-img="${img}"><img src="${img}" alt="${artwork.title} view ${i + 1}"></button>`).join('')}</div>` : ''}
        </div>
        <div class="artwork-info">
          <span class="eyebrow">${artwork.category}</span>
          <h1>${artwork.title}</h1>
          <div class="artwork-price-row">
            <span class="price">₹ ${artwork.price.toLocaleString('en-IN')}</span>
            ${statusBadge(artwork.status)}
          </div>
          <p class="artwork-desc">${artwork.description}</p>
          <div class="spec-list">
            <div><span>Medium</span><span>${artwork.medium}</span></div>
            <div><span>Dimensions</span><span>${artwork.dimensions}</span></div>
            <div><span>Year</span><span>${artwork.year}</span></div>
            <div><span>Shipping</span><span>7–10 business days</span></div>
          </div>
          ${statusHTML}
          <div class="action-row">${actionsHTML}</div>
        </div>
      </div>

      ${related && related.length ? `
        <h2 class="section-head related-heading">More from this collection</h2>
        <div class="masonry">${related.map(artworkCardHTML).join('')}</div>
      ` : ''}
    `;

    root.querySelectorAll('.thumb-row button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('mainImg').src = btn.dataset.img;
        root.querySelectorAll('.thumb-row button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    const buyBtn = document.getElementById('buyNowBtn');
    if (buyBtn) buyBtn.addEventListener('click', () => openCheckout(artwork));
  } catch (err) {
    root.innerHTML = '<p class="empty-state">This artwork could not be found. <a href="/gallery.html" style="color:var(--gold-bright)">Browse the gallery →</a></p>';
  }
});

// --- Checkout modal: buyer picks Online or Cash on Delivery ---
function openCheckout(artwork) {
  const modal = document.getElementById('checkoutModal');
  const form = document.getElementById('checkoutForm');
  const errEl = document.getElementById('checkoutError');
  form.reset();
  errEl.classList.remove('show');
  form.dataset.artworkId = artwork.id;
  document.getElementById('checkoutModalTitle').textContent = `Complete Your Order — ${artwork.title}`;
  modal.classList.add('show');

  document.getElementById('checkoutCancelBtn').onclick = () => modal.classList.remove('show');

  form.onsubmit = async (e) => {
    e.preventDefault();
    errEl.classList.remove('show');
    const submitBtn = document.getElementById('checkoutSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing…';

    const buyerName = form.name.value.trim();
    const buyerEmail = form.email.value.trim();
    const buyerPhone = form.phone.value.trim();
    const shippingAddress = form.address.value.trim();
    const paymentMethod = form.paymentMethod.value;

    try {
      if (paymentMethod === 'cod') {
        await placeCodOrder(artwork, { buyerName, buyerEmail, buyerPhone, shippingAddress });
      } else {
        await placeOnlineOrder(artwork, { buyerName, buyerEmail, buyerPhone, shippingAddress });
      }
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.add('show');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Continue';
    }
  };
}

async function placeCodOrder(artwork, buyer) {
  const res = await fetch('/api/orders/cod', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ artworkId: artwork.id, ...buyer }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not place order.');

  document.getElementById('checkoutModal').classList.remove('show');
  showToast(data.message || 'Order placed! Payment is collected on delivery.');
  setTimeout(() => window.location.reload(), 1800);
}

async function placeOnlineOrder(artwork, buyer) {
  if (typeof Razorpay === 'undefined') {
    throw new Error("Online payment isn't set up yet — please choose Cash on Delivery, or use WhatsApp to purchase.");
  }

  const res = await fetch('/api/orders/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ artworkId: artwork.id, ...buyer }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not start payment.');

  document.getElementById('checkoutModal').classList.remove('show');

  const rzp = new Razorpay({
    key: data.keyId,
    amount: data.amount,
    currency: data.currency,
    order_id: data.razorpayOrderId,
    name: 'Preeti Sasmal — Art',
    description: artwork.title,
    handler: async function (response) {
      const verifyRes = await fetch('/api/orders/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(response),
      });
      const verifyData = await verifyRes.json();
      if (verifyRes.ok) {
        showToast('Payment successful! Order confirmed.');
        setTimeout(() => window.location.reload(), 1500);
      } else {
        showToast(verifyData.error || 'Payment verification failed.', true);
      }
    },
    prefill: { name: buyer.buyerName, email: buyer.buyerEmail, contact: buyer.buyerPhone },
    theme: { color: '#c8a05a' },
  });
  rzp.open();
}

const TOKEN_KEY = 'artisan_admin_token';

function getToken() { return localStorage.getItem(TOKEN_KEY); }
function setToken(t) { localStorage.setItem(TOKEN_KEY, t); }
function clearToken() { localStorage.removeItem(TOKEN_KEY); }

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${getToken()}`,
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    clearToken();
    showLogin();
    throw new Error('Session expired. Please log in again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

function showLogin() {
  document.getElementById('adminLogin').style.display = 'flex';
  document.getElementById('adminShell').classList.remove('show');
}
function showShell() {
  document.getElementById('adminLogin').style.display = 'none';
  document.getElementById('adminShell').classList.add('show');
  loadArtworks();
}

document.addEventListener('DOMContentLoaded', () => {
  if (getToken()) showShell(); else showLogin();

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = document.getElementById('loginPassword').value;
    const errEl = document.getElementById('adminError');
    errEl.classList.remove('show');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed.');
      setToken(data.token);
      showShell();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.add('show');
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    clearToken();
    showLogin();
  });

  document.querySelectorAll('.admin-tabs button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.admin-tabs button').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.admin-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.panel).classList.add('active');
      if (btn.dataset.panel === 'panel-commissions') loadCommissions();
      if (btn.dataset.panel === 'panel-orders') loadOrders();
      if (btn.dataset.panel === 'panel-messages') loadMessages();
    });
  });

  document.getElementById('addArtworkBtn').addEventListener('click', () => openArtworkModal());
  document.getElementById('modalCancelBtn').addEventListener('click', closeModal);
  document.getElementById('artworkForm').addEventListener('submit', saveArtwork);
});

function closeModal() {
  document.getElementById('artworkModal').classList.remove('show');
}

let currentArtworks = [];

async function loadArtworks() {
  const tbody = document.getElementById('artworksTbody');
  tbody.innerHTML = `<tr><td colspan="7">Loading…</td></tr>`;
  try {
    const items = await api('/api/artworks/admin/all');
    currentArtworks = items;

    document.getElementById('statTotal').textContent = items.length;
    document.getElementById('statAvailable').textContent = items.filter((a) => a.status === 'available').length;
    document.getElementById('statSold').textContent = items.filter((a) => a.status === 'sold').length;
    document.getElementById('statFeatured').textContent = items.filter((a) => a.featured).length;

    tbody.innerHTML = items.map((a) => `
      <tr data-id="${a.id}">
        <td><img src="${a.images[0]}" alt=""></td>
        <td>${a.title}<br><span style="color:var(--ink-dim);font-size:0.72rem;">${a.category}</span></td>
        <td>₹ ${Number(a.price).toLocaleString('en-IN')}</td>
        <td>
          <select class="status-select">
            <option value="available" ${a.status === 'available' ? 'selected' : ''}>Available</option>
            <option value="sold" ${a.status === 'sold' ? 'selected' : ''}>Sold</option>
            <option value="commission" ${a.status === 'commission' ? 'selected' : ''}>Commission Available</option>
          </select>
        </td>
        <td><input type="checkbox" class="featured-check" ${a.featured ? 'checked' : ''}></td>
        <td>${new Date(a.createdAt).toLocaleDateString('en-IN')}</td>
        <td>
          <button class="pill-btn edit-btn">Edit</button>
          <button class="pill-btn danger delete-btn">Delete</button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('tr').forEach((row) => {
      const id = row.dataset.id;
      row.querySelector('.status-select').addEventListener('change', (e) =>
        updateArtwork(id, { status: e.target.value })
      );
      row.querySelector('.featured-check').addEventListener('change', (e) =>
        updateArtwork(id, { featured: e.target.checked })
      );
      row.querySelector('.edit-btn').addEventListener('click', () => {
        const artwork = currentArtworks.find((a) => a.id === id);
        openArtworkModal(artwork);
      });
      row.querySelector('.delete-btn').addEventListener('click', () => deleteArtwork(id));
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7">${err.message}</td></tr>`;
  }
}

async function updateArtwork(id, updates) {
  try {
    await api(`/api/artworks/admin/${id}`, { method: 'PUT', body: JSON.stringify(updates) });
    showToast('Updated.');
    loadArtworks();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteArtwork(id) {
  if (!confirm('Delete this artwork permanently? This cannot be undone.')) return;
  try {
    await api(`/api/artworks/admin/${id}`, { method: 'DELETE' });
    showToast('Artwork deleted.');
    loadArtworks();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openArtworkModal(artwork = null) {
  const modal = document.getElementById('artworkModal');
  const form = document.getElementById('artworkForm');
  form.reset();
  document.getElementById('modalTitle').textContent = artwork ? 'Edit Artwork' : 'Add Artwork';
  form.dataset.editId = artwork ? artwork.id : '';

  if (artwork) {
    form.title.value = artwork.title;
    form.category.value = artwork.category;
    form.medium.value = artwork.medium;
    form.dimensions.value = artwork.dimensions;
    form.year.value = artwork.year;
    form.price.value = artwork.price;
    form.status.value = artwork.status;
    form.featured.checked = artwork.featured;
    form.description.value = artwork.description;
    form.dataset.existingImages = JSON.stringify(artwork.images);
  } else {
    form.dataset.existingImages = '[]';
  }

  modal.classList.add('show');
}

async function saveArtwork(e) {
  e.preventDefault();
  const form = e.target;
  const saveBtn = document.getElementById('modalSaveBtn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  try {
    let images = JSON.parse(form.dataset.existingImages || '[]');

    const fileInput = form.querySelector('input[type="file"]');
    if (fileInput.files.length) {
      const fd = new FormData();
      [...fileInput.files].forEach((f) => fd.append('images', f));
      const uploadRes = await api('/api/artworks/admin/upload-images', { method: 'POST', body: fd });
      images = uploadRes.urls;
    }

    const payload = {
      title: form.title.value,
      category: form.category.value,
      medium: form.medium.value,
      dimensions: form.dimensions.value,
      year: form.year.value,
      price: form.price.value,
      status: form.status.value,
      featured: form.featured.checked,
      description: form.description.value,
      images,
    };

    const editId = form.dataset.editId;
    if (editId) {
      await api(`/api/artworks/admin/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await api('/api/artworks/admin', { method: 'POST', body: JSON.stringify(payload) });
    }

    showToast('Saved.');
    closeModal();
    loadArtworks();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Artwork';
  }
}

async function loadCommissions() {
  const el = document.getElementById('commissionsList');
  el.innerHTML = 'Loading…';
  try {
    const items = await api('/api/commissions');
    el.innerHTML = items.length ? `
      <table class="admin-table">
        <thead><tr><th>Name</th><th>Contact</th><th>Type</th><th>Budget</th><th>Deadline</th><th>Notes</th><th>Ref</th><th>Date</th></tr></thead>
        <tbody>${items.map((c) => `
          <tr>
            <td>${c.name}</td>
            <td>${c.email}<br>${c.phone}</td>
            <td>${c.artworkType}</td>
            <td>${c.budget || '—'}</td>
            <td>${c.deadline || '—'}</td>
            <td>${c.notes || '—'}</td>
            <td>${c.referenceImage ? `<a href="${c.referenceImage}" target="_blank" style="color:var(--gold)">View</a>` : '—'}</td>
            <td>${new Date(c.createdAt).toLocaleDateString('en-IN')}</td>
          </tr>`).join('')}
        </tbody>
      </table>` : '<p class="empty-state">No commission requests yet.</p>';
  } catch (err) {
    el.innerHTML = err.message;
  }
}

async function loadOrders() {
  const el = document.getElementById('ordersList');
  el.innerHTML = 'Loading…';
  try {
    const items = await api('/api/orders');
    el.innerHTML = items.length ? `
      <table class="admin-table">
        <thead><tr><th>Artwork</th><th>Buyer</th><th>Amount</th><th>Method</th><th>Payment</th><th>Shipping</th><th>Date</th></tr></thead>
        <tbody>${items.map((o) => `
          <tr data-id="${o.id}">
            <td>${o.artworkTitle}</td>
            <td>${o.buyerName}<br>${o.buyerEmail}<br>${o.buyerPhone}<br><span style="color:var(--ink-dim);font-size:0.72rem;">${o.shippingAddress || ''}</span></td>
            <td>₹ ${Number(o.amount).toLocaleString('en-IN')}</td>
            <td>${o.paymentMethod === 'cod' ? '<span class="pill-btn" style="cursor:default;">Cash on Delivery</span>' : '<span class="pill-btn" style="cursor:default;">Online</span>'}</td>
            <td>
              <select class="payment-select">
                <option value="pending" ${o.paymentStatus === 'pending' ? 'selected' : ''}>Pending</option>
                <option value="paid" ${o.paymentStatus === 'paid' ? 'selected' : ''}>Paid</option>
                <option value="failed" ${o.paymentStatus === 'failed' ? 'selected' : ''}>Failed</option>
                <option value="cancelled" ${o.paymentStatus === 'cancelled' ? 'selected' : ''}>Cancelled</option>
              </select>
            </td>
            <td>
              <select class="shipping-select">
                <option value="not_shipped" ${o.shippingStatus === 'not_shipped' ? 'selected' : ''}>Not shipped</option>
                <option value="packed" ${o.shippingStatus === 'packed' ? 'selected' : ''}>Packed</option>
                <option value="shipped" ${o.shippingStatus === 'shipped' ? 'selected' : ''}>Shipped</option>
                <option value="delivered" ${o.shippingStatus === 'delivered' ? 'selected' : ''}>Delivered</option>
              </select>
            </td>
            <td>${new Date(o.createdAt).toLocaleDateString('en-IN')}</td>
          </tr>`).join('')}
        </tbody>
      </table>` : '<p class="empty-state">No orders yet.</p>';

    el.querySelectorAll('tr[data-id]').forEach((row) => {
      row.querySelector('.shipping-select').addEventListener('change', async (e) => {
        try {
          await api(`/api/orders/admin/${row.dataset.id}`, {
            method: 'PUT',
            body: JSON.stringify({ shippingStatus: e.target.value }),
          });
          showToast('Shipping status updated.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
      row.querySelector('.payment-select').addEventListener('change', async (e) => {
        if (e.target.value === 'paid' && !confirm('Mark this order as Paid? This also marks the artwork as Sold.')) {
          loadOrders();
          return;
        }
        try {
          await api(`/api/orders/admin/${row.dataset.id}`, {
            method: 'PUT',
            body: JSON.stringify({ paymentStatus: e.target.value }),
          });
          showToast('Payment status updated.');
          loadOrders();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  } catch (err) {
    el.innerHTML = err.message;
  }
}

async function loadMessages() {
  const el = document.getElementById('messagesList');
  el.innerHTML = 'Loading…';
  try {
    const items = await api('/api/contact');
    el.innerHTML = items.length ? `
      <table class="admin-table">
        <thead><tr><th>Name</th><th>Email</th><th>Message</th><th>Date</th></tr></thead>
        <tbody>${items.map((m) => `
          <tr><td>${m.name}</td><td>${m.email}</td><td>${m.message || '—'}</td><td>${new Date(m.createdAt).toLocaleDateString('en-IN')}</td></tr>
        `).join('')}</tbody>
      </table>` : '<p class="empty-state">No messages yet.</p>';
  } catch (err) {
    el.innerHTML = err.message;
  }
}

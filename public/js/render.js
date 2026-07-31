// Shared artwork-card rendering, used on the homepage and gallery page.

function statusBadge(status) {
  if (status === 'sold') return '<span class="status sold">🔴 Sold</span>';
  if (status === 'commission') return '<span class="status commission">🟡 Commission Available</span>';
  return '<span class="status available">🟢 Available</span>';
}

function artworkCardHTML(a) {
  const img = a.images && a.images[0] ? a.images[0] : '/images/acrylic.jpeg';
  return `
    <div class="card">
      <a class="card-link" href="/artwork.html?slug=${encodeURIComponent(a.slug)}">
        <div class="art"><img src="${img}" alt="${escapeHTML(a.title)} — ${escapeHTML(a.medium)}" loading="lazy">${statusBadge(a.status)}</div>
      </a>
      <div class="info">
        <a class="card-link" href="/artwork.html?slug=${encodeURIComponent(a.slug)}"><h3>${escapeHTML(a.title)}</h3></a>
        <div class="meta-row">
          <span class="medium">${escapeHTML(a.medium)} · ${escapeHTML(a.dimensions)}</span>
          <span class="price">₹ ${Number(a.price).toLocaleString('en-IN')}</span>
        </div>
        <a class="view-details" href="/artwork.html?slug=${encodeURIComponent(a.slug)}">View Details</a>
      </div>
    </div>`;
}

function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : String(str);
  return div.innerHTML;
}

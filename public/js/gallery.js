document.addEventListener('DOMContentLoaded', () => {
  const grid = document.getElementById('galleryGrid');
  const pills = document.querySelectorAll('.filter-pill');
  if (!grid) return;

  let currentFilter = 'All';

  async function load() {
    grid.innerHTML = '<p class="empty-state">Loading artworks…</p>';
    try {
      let url = '/api/artworks';
      const params = new URLSearchParams();

      if (currentFilter === 'Acrylic' || currentFilter === 'Pencil Sketch') {
        params.set('category', currentFilter);
      } else if (currentFilter === 'Available') {
        params.set('status', 'available');
      } else if (currentFilter === 'Sold') {
        params.set('status', 'sold');
      }
      if ([...params].length) url += `?${params.toString()}`;

      const res = await fetch(url);
      const items = await res.json();

      grid.innerHTML = items.length
        ? items.map(artworkCardHTML).join('')
        : '<p class="empty-state">No artworks match this filter yet.</p>';
    } catch (err) {
      grid.innerHTML = '<p class="empty-state">Could not load the gallery. Please refresh.</p>';
    }
  }

  pills.forEach((pill) => {
    pill.addEventListener('click', () => {
      pills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      currentFilter = pill.dataset.filter;
      load();
    });
  });

  load();
});

document.addEventListener('DOMContentLoaded', async () => {
  const featuredGrid = document.getElementById('featuredGrid');
  const newGrid = document.getElementById('newCollectionGrid');
  if (!featuredGrid && !newGrid) return;

  try {
    const [featuredRes, allRes] = await Promise.all([
      fetch('/api/artworks?featured=true&status=available'),
      fetch('/api/artworks'),
    ]);
    const featured = await featuredRes.json();
    const all = await allRes.json();

    if (featuredGrid) {
      const items = featured.slice(0, 4);
      featuredGrid.innerHTML = items.length
        ? items.map(artworkCardHTML).join('')
        : '<p class="empty-state">New featured pieces coming soon — check back shortly.</p>';
    }

    if (newGrid) {
      const items = [...all].slice(0, 4);
      newGrid.innerHTML = items.length
        ? items.map(artworkCardHTML).join('')
        : '<p class="empty-state">New artworks coming soon.</p>';
    }
  } catch (err) {
    console.error('Could not load artworks:', err);
  }
});

// One-time data import: brings the artworks from the old file-based
// db.json (now `server/db/seed-legacy-db.json`) into the SQLite database.
// Safe to run more than once — it skips artworks whose slug already exists.
//
// Runs automatically on first server start if the artworks table is empty.
// You can also run it by hand: npm run migrate

const fs = require('fs');
const path = require('path');
const { db, nextId, nowISO } = require('./index');

function importLegacyData() {
  const legacyPath = path.join(__dirname, 'seed-legacy-db.json');
  if (!fs.existsSync(legacyPath)) return { imported: 0, skipped: 0 };

  const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf-8'));
  let imported = 0;
  let skipped = 0;

  const insert = db.prepare(`
    INSERT INTO artworks
      (id, slug, title, category, medium, dimensions, year, price, status,
       featured, description, images, instagram_url, created_at, updated_at)
    VALUES (@id, @slug, @title, @category, @medium, @dimensions, @year, @price,
            @status, @featured, @description, @images, @instagram_url, @created_at, @updated_at)
  `);
  const exists = db.prepare('SELECT 1 FROM artworks WHERE slug = ?');

  const run = db.transaction((artworks) => {
    for (const a of artworks) {
      if (exists.get(a.slug)) {
        skipped++;
        continue;
      }
      insert.run({
        id: a.id || nextId('aw'),
        slug: a.slug,
        title: a.title,
        category: a.category === 'Pencil Sketch' ? 'Pencil Sketch' : 'Acrylic',
        medium: a.medium || '',
        dimensions: a.dimensions || '',
        year: Number(a.year) || new Date().getFullYear(),
        price: Number(a.price) || 0,
        status: ['available', 'reserved', 'sold', 'commission'].includes(a.status)
          ? a.status
          : 'available',
        featured: a.featured ? 1 : 0,
        description: a.description || '',
        images: JSON.stringify(Array.isArray(a.images) ? a.images : []),
        instagram_url: a.instagramUrl || 'https://www.instagram.com/sasmal_preeti/',
        created_at: a.createdAt || nowISO(),
        updated_at: nowISO(),
      });
      imported++;
    }
  });

  run(legacy.artworks || []);
  return { imported, skipped };
}

if (require.main === module) {
  const result = importLegacyData();
  console.log(`Migration complete: ${result.imported} artwork(s) imported, ${result.skipped} skipped (already present).`);
  process.exit(0);
}

module.exports = { importLegacyData };

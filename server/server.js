require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const path = require('path');

// Importing ./db initializes the SQLite connection and applies schema.sql
// before anything else runs.
const { db } = require('./db');
const { importLegacyData } = require('./db/migrate');

const artworksRouter = require('./routes/artworks');
const commissionsRouter = require('./routes/commissions');
const contactRouter = require('./routes/contact');
const ordersRouter = require('./routes/orders');
const adminRouter = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

// ---------------------------------------------------------------------
// Startup checks — fail loudly instead of running insecurely.
// ---------------------------------------------------------------------
const DEFAULT_HASH_FOR_CHANGEME123 =
  '$2a$10$ROOXnlbQ67BqC.qdYHrUtOtS4Rru7MWBWYziB.4klxk2tDYrTw09S';

if (!process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET is not set in .env. Refusing to start.');
  process.exit(1);
}
if (isProd && process.env.ADMIN_PASSWORD_HASH === DEFAULT_HASH_FOR_CHANGEME123) {
  console.error(
    'FATAL: You are running in production with the default admin password ("changeme123"). ' +
      'Run "npm run hash-password -- \\"yourNewPassword\\"" and update ADMIN_PASSWORD_HASH in .env first.'
  );
  process.exit(1);
}

// One-time import of the original artwork catalog, only if the table is
// still empty (fresh install). Safe to leave in — it's a no-op afterwards.
const artworkCount = db.prepare('SELECT COUNT(*) AS n FROM artworks').get().n;
if (artworkCount === 0) {
  const result = importLegacyData();
  console.log(`Seeded database with ${result.imported} artwork(s) from the original catalog.`);
}

// ---------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------
app.use(
  helmet({
    // Allow the site's own inline <script>/<style> usage while still
    // getting the rest of helmet's protections. Tighten this further if
    // you move to a strict nonce-based CSP later.
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(compression());
app.use(morgan(isProd ? 'combined' : 'dev'));
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// ---------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------
app.use('/api/artworks', artworksRouter);
app.use('/api/commissions', commissionsRouter);
app.use('/api/contact', contactRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/admin', adminRouter);

// Dynamic sitemap — regenerated from the live artwork catalog on every
// request instead of a static file that goes stale the moment you add or
// remove a piece.
app.get('/sitemap.xml', (req, res) => {
  const baseUrl = process.env.SITE_URL || 'https://www.preetisasmalart.com';
  const staticPages = ['', '/gallery.html', '/about.html', '/commission.html', '/contact.html', '/policies.html'];
  const artworks = db.prepare('SELECT slug, updated_at FROM artworks').all();

  const urls = [
    ...staticPages.map(
      (p) => `<url><loc>${baseUrl}${p}</loc><changefreq>weekly</changefreq></url>`
    ),
    ...artworks.map(
      (a) =>
        `<url><loc>${baseUrl}/artwork.html?slug=${a.slug}</loc><lastmod>${a.updated_at.slice(
          0,
          10
        )}</lastmod><changefreq>monthly</changefreq></url>`
    ),
  ].join('\n');

  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
  );
});

// Static site (HTML/CSS/JS/images) + uploaded images
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/uploads', express.static(path.join(__dirname, '..', 'public', 'uploads')));

// Friendly JSON 404 for unmatched API routes
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// Multer and other known error shapes -> clean 4xx instead of a raw 500
app.use((err, req, res, next) => {
  if (err && err.name === 'MulterError') {
    return res.status(400).json({ error: err.message });
  }
  if (err && /Only JPG, PNG, or WEBP/.test(err.message || '')) {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  res.status(err.status || 500).json({ error: isProd ? 'Something went wrong.' : err.message });
});

app.listen(PORT, () => {
  console.log(`Preeti Sasmal Art running at http://localhost:${PORT}`);
});

// Graceful shutdown — closes the SQLite file cleanly.
process.on('SIGINT', () => {
  db.close();
  process.exit(0);
});
process.on('SIGTERM', () => {
  db.close();
  process.exit(0);
});

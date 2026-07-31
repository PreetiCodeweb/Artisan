const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { db, nextId, slugify, nowISO } = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { serializeArtwork } = require('../utils/serialize');

const router = express.Router();

// ---- image upload config (admin only) ----
const uploadDir = path.join(__dirname, '..', '..', 'public', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXT.includes(ext) ? ext : '.jpg';
    // Random filename — never trust/reuse the client-supplied name.
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 6 }, // 8MB per image, 6 max
  fileFilter: (req, file, cb) => {
    const ok = ALLOWED_MIME.includes(file.mimetype);
    cb(ok ? null : new Error('Only JPG, PNG, or WEBP images are allowed.'), ok);
  },
});

// ---------------------------------------------------------------------
// PUBLIC ROUTES
// ---------------------------------------------------------------------

// GET /api/artworks?category=Acrylic&status=available&featured=true
router.get('/', (req, res) => {
  const { category, status, featured } = req.query;
  const clauses = [];
  const params = {};

  if (category && category !== 'All') {
    clauses.push('category = @category');
    params.category = category;
  }
  if (status) {
    clauses.push('status = @status');
    params.status = status;
  }
  if (featured === 'true') {
    clauses.push('featured = 1');
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM artworks ${where} ORDER BY datetime(created_at) DESC`)
    .all(params);

  res.json(rows.map(serializeArtwork));
});

// GET /api/artworks/:slug — single artwork by slug
router.get('/:slug', (req, res) => {
  const artwork = db.prepare('SELECT * FROM artworks WHERE slug = ?').get(req.params.slug);
  if (!artwork) return res.status(404).json({ error: 'Artwork not found.' });

  const related = db
    .prepare(
      'SELECT * FROM artworks WHERE category = ? AND id != ? ORDER BY datetime(created_at) DESC LIMIT 4'
    )
    .all(artwork.category, artwork.id);

  res.json({ artwork: serializeArtwork(artwork), related: related.map(serializeArtwork) });
});

// ---------------------------------------------------------------------
// ADMIN ROUTES (protected)
// ---------------------------------------------------------------------

// GET /api/artworks/admin/all — includes sold + all fields, no filtering
router.get('/admin/all', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM artworks ORDER BY datetime(created_at) DESC').all();
  res.json(rows.map(serializeArtwork));
});

// POST /api/artworks/admin/upload-images — multipart image upload, returns URLs
router.post('/admin/upload-images', requireAdmin, upload.array('images', 6), (req, res) => {
  const urls = (req.files || []).map((f) => `/uploads/${f.filename}`);
  res.json({ urls });
});

// POST /api/artworks/admin — create new artwork
router.post('/admin', requireAdmin, (req, res) => {
  const b = req.body || {};
  if (!b.title || !b.medium || !b.price) {
    return res.status(400).json({ error: 'Title, medium, and price are required.' });
  }

  const id = nextId('aw');
  let slug = slugify(b.title);
  let suffix = 1;
  const slugExists = db.prepare('SELECT 1 FROM artworks WHERE slug = ?');
  while (slugExists.get(slug)) {
    slug = `${slugify(b.title)}-${++suffix}`;
  }

  const now = nowISO();
  const artwork = {
    id,
    slug,
    title: b.title,
    category: b.category === 'Pencil Sketch' ? 'Pencil Sketch' : 'Acrylic',
    medium: b.medium,
    dimensions: b.dimensions || '',
    year: Number(b.year) || new Date().getFullYear(),
    price: Number(b.price) || 0,
    status: ['available', 'reserved', 'sold', 'commission'].includes(b.status)
      ? b.status
      : 'available',
    featured: b.featured ? 1 : 0,
    description: b.description || '',
    images: JSON.stringify(
      Array.isArray(b.images) && b.images.length ? b.images : ['/images/acrylic.jpeg']
    ),
    instagram_url: b.instagramUrl || 'https://www.instagram.com/sasmal_preeti/',
    created_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO artworks
      (id, slug, title, category, medium, dimensions, year, price, status,
       featured, description, images, instagram_url, created_at, updated_at)
     VALUES (@id, @slug, @title, @category, @medium, @dimensions, @year, @price,
             @status, @featured, @description, @images, @instagram_url, @created_at, @updated_at)`
  ).run(artwork);

  res.status(201).json(serializeArtwork(db.prepare('SELECT * FROM artworks WHERE id = ?').get(id)));
});

// PUT /api/artworks/admin/:id — edit any field (price, status, featured, images, etc.)
router.put('/admin/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM artworks WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Artwork not found.' });

  const fieldMap = {
    title: 'title',
    category: 'category',
    medium: 'medium',
    dimensions: 'dimensions',
    year: 'year',
    price: 'price',
    status: 'status',
    featured: 'featured',
    description: 'description',
    images: 'images',
    instagramUrl: 'instagram_url',
  };

  const sets = [];
  const params = { id: req.params.id };
  for (const [bodyKey, column] of Object.entries(fieldMap)) {
    if (!(bodyKey in req.body)) continue;
    let value = req.body[bodyKey];
    if (bodyKey === 'featured') value = value ? 1 : 0;
    if (bodyKey === 'images') value = JSON.stringify(value || []);
    if (bodyKey === 'year' || bodyKey === 'price') value = Number(value) || 0;
    sets.push(`${column} = @${column}`);
    params[column] = value;
  }
  if (!sets.length) return res.status(400).json({ error: 'No valid fields to update.' });

  sets.push('updated_at = @updated_at');
  params.updated_at = nowISO();

  db.prepare(`UPDATE artworks SET ${sets.join(', ')} WHERE id = @id`).run(params);
  res.json(serializeArtwork(db.prepare('SELECT * FROM artworks WHERE id = ?').get(req.params.id)));
});

// DELETE /api/artworks/admin/:id
router.delete('/admin/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM artworks WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Artwork not found.' });

  db.prepare('DELETE FROM artworks WHERE id = ?').run(req.params.id);
  res.json({ deleted: true, artwork: serializeArtwork(existing) });
});

module.exports = router;

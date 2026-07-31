-- Preeti Sasmal Art — relational schema (SQLite, via better-sqlite3)
-- better-sqlite3 is synchronous, which means a request handler that reads
-- and writes inside one function runs atomically with respect to every
-- other request — no separate transaction wrapper is needed to avoid two
-- buyers grabbing the same artwork at once.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS artworks (
  id           TEXT PRIMARY KEY,
  slug         TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('Acrylic', 'Pencil Sketch')),
  medium       TEXT NOT NULL,
  dimensions   TEXT DEFAULT '',
  year         INTEGER NOT NULL,
  price        INTEGER NOT NULL DEFAULT 0,          -- INR, whole rupees
  status       TEXT NOT NULL DEFAULT 'available'
               CHECK (status IN ('available', 'reserved', 'sold', 'commission')),
  featured     INTEGER NOT NULL DEFAULT 0,           -- 0/1 boolean
  description  TEXT DEFAULT '',
  images       TEXT NOT NULL DEFAULT '[]',           -- JSON array of URLs
  instagram_url TEXT DEFAULT 'https://www.instagram.com/sasmal_preeti/',
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_artworks_status   ON artworks(status);
CREATE INDEX IF NOT EXISTS idx_artworks_category ON artworks(category);
CREATE INDEX IF NOT EXISTS idx_artworks_featured ON artworks(featured);

CREATE TABLE IF NOT EXISTS orders (
  id                  TEXT PRIMARY KEY,
  artwork_id          TEXT NOT NULL REFERENCES artworks(id),
  artwork_title       TEXT NOT NULL,
  amount              INTEGER NOT NULL,
  buyer_name          TEXT NOT NULL,
  buyer_email         TEXT NOT NULL,
  buyer_phone         TEXT NOT NULL,
  shipping_address    TEXT DEFAULT '',
  payment_method      TEXT NOT NULL DEFAULT 'online'
                      CHECK (payment_method IN ('online', 'cod')),
  razorpay_order_id   TEXT UNIQUE,
  razorpay_payment_id TEXT,
  payment_status      TEXT NOT NULL DEFAULT 'pending'
                      CHECK (payment_status IN ('pending', 'paid', 'failed', 'cancelled')),
  shipping_status     TEXT NOT NULL DEFAULT 'not_shipped'
                      CHECK (shipping_status IN ('not_shipped', 'packed', 'shipped', 'delivered')),
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_artwork  ON orders(artwork_id);
CREATE INDEX IF NOT EXISTS idx_orders_razorpay ON orders(razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_orders_status   ON orders(payment_status);

CREATE TABLE IF NOT EXISTS commissions (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  email          TEXT NOT NULL,
  phone          TEXT NOT NULL,
  artwork_type   TEXT NOT NULL,
  preferred_size TEXT DEFAULT '',
  budget         TEXT DEFAULT '',
  deadline       TEXT DEFAULT '',
  notes          TEXT DEFAULT '',
  reference_image TEXT,
  status         TEXT NOT NULL DEFAULT 'new'
                 CHECK (status IN ('new', 'contacted', 'in_progress', 'completed', 'declined')),
  created_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_commissions_status ON commissions(status);

CREATE TABLE IF NOT EXISTS messages (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  message    TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

-- Simple per-prefix counters so IDs stay in the readable aw-001 / ord-001
-- style the admin panel and emails already use.
CREATE TABLE IF NOT EXISTS id_counters (
  prefix TEXT PRIMARY KEY,
  value  INTEGER NOT NULL DEFAULT 0
);

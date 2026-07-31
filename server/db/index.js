// Central database connection + shared helpers.
//
// Why SQLite (via better-sqlite3) instead of the old db.json file?
//  - Real schema with types, constraints (CHECK), and foreign keys instead
//    of "whatever shape the JSON happened to be."
//  - Indexed lookups (by slug, status, category) instead of scanning arrays.
//  - better-sqlite3 is *synchronous* — every route handler that reads then
//    writes runs to completion before Node picks up the next request, so
//    "two buyers both grab the last painting" race conditions can't happen
//    without needing an explicit transaction/lock.
//  - A single .db file is still easy to back up (npm run backup) and still
//    needs a persistent disk on your host (see README) — but it now behaves
//    like a real database and can be swapped for hosted Postgres later by
//    changing only this file, since every route calls the functions below.

const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, 'gallery.db');

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL'); // safer + faster under concurrent reads
db.pragma('foreign_keys = ON');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
db.exec(schema);

// Lightweight forward migration: if this file already existed from an
// earlier version of the app (before payment_method existed), add the
// column instead of requiring anyone to delete their database.
const orderColumns = db.prepare("PRAGMA table_info(orders)").all().map((c) => c.name);
if (!orderColumns.includes('payment_method')) {
  db.exec("ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'online'");
}

/** Generates the next readable ID for a prefix, e.g. nextId('aw') -> 'aw-004'. */
function nextId(prefix) {
  const row = db.prepare('SELECT value FROM id_counters WHERE prefix = ?').get(prefix);
  const next = (row ? row.value : 0) + 1;
  db.prepare(
    `INSERT INTO id_counters (prefix, value) VALUES (?, ?)
     ON CONFLICT(prefix) DO UPDATE SET value = excluded.value`
  ).run(prefix, next);
  return `${prefix}-${String(next).padStart(3, '0')}`;
}

function slugify(title) {
  return String(title)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function nowISO() {
  return new Date().toISOString();
}

module.exports = { db, nextId, slugify, nowISO, DB_PATH };

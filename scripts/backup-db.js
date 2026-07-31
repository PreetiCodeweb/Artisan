// Usage: npm run backup
// Copies the live SQLite database to server/data/backups/gallery-<timestamp>.db
// Run this manually before big changes, or on a cron/scheduled job on your host.

const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'server', 'data', 'gallery.db');
const BACKUP_DIR = path.join(__dirname, '..', 'server', 'data', 'backups');

if (!fs.existsSync(DB_PATH)) {
  console.error(`No database found at ${DB_PATH}. Start the server at least once first.`);
  process.exit(1);
}

if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dest = path.join(BACKUP_DIR, `gallery-${stamp}.db`);
fs.copyFileSync(DB_PATH, dest);
console.log(`Backed up database to ${dest}`);

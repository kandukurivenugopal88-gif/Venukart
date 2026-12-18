import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

const databasePath = path.resolve(process.env.DB_PATH || "./data/venukart.sqlite");
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

export const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    price TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    media_type TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
    media_url TEXT NOT NULL DEFAULT '',
    shopping_url TEXT NOT NULL,
    badge TEXT NOT NULL DEFAULT '',
    rating REAL NOT NULL DEFAULT 5,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS product_views (
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    visitor_id TEXT NOT NULL,
    viewed_on TEXT NOT NULL DEFAULT (date('now')),
    PRIMARY KEY (product_id, visitor_id, viewed_on)
  );
  CREATE TABLE IF NOT EXISTS product_likes (
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    visitor_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (product_id, visitor_id)
  );
  CREATE TABLE IF NOT EXISTS affiliate_clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    clicked_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    is_read INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS adsense_connection (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    encrypted_refresh_token TEXT NOT NULL,
    account_name TEXT NOT NULL DEFAULT '',
    connected_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS adsense_oauth_states (
    state TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL
  );
`);

const productColumns = db.pragma("table_info(products)").map((column) => column.name);
if (!productColumns.includes("rating")) {
  db.exec("ALTER TABLE products ADD COLUMN rating REAL NOT NULL DEFAULT 5");
}

export function seedAdmin() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in your .env file before starting Venukart.");
  }
  if (password.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
  }
  return { email: email.toLowerCase(), passwordHash: bcrypt.hashSync(password, 12) };
}

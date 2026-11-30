import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_FILE = process.env.DB_PATH || path.join(DATA_DIR, 'store.db');
export const db = new Database(DB_FILE);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function getEncryptionKey(): Buffer {
  const secret =
    process.env.ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'kora-atelier-local-dev-encryption-key-2026';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptSecret(plain: string): string {
  if (!plain) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(cipherText: string): string {
  if (!cipherText || !cipherText.includes(':')) return '';
  try {
    const [ivHex, tagHex, encHex] = cipherText.split(':');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Essentials',
      price REAL NOT NULL,
      discount_price REAL,
      weight_kg REAL NOT NULL DEFAULT 0.35,
      length_cm REAL NOT NULL DEFAULT 30,
      breadth_cm REAL NOT NULL DEFAULT 24,
      height_cm REAL NOT NULL DEFAULT 4,
      sizes_json TEXT NOT NULL DEFAULT '[]',
      colors_json TEXT NOT NULL DEFAULT '[]',
      variants_json TEXT NOT NULL DEFAULT '[]',
      total_stock INTEGER NOT NULL DEFAULT 0,
      images_json TEXT NOT NULL DEFAULT '[]',
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      popularity INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      discount_type TEXT NOT NULL DEFAULT 'percent',
      discount_value REAL NOT NULL,
      min_order_amount REAL NOT NULL DEFAULT 0,
      max_discount REAL,
      usage_limit INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      coupon_code TEXT,
      shipping_charge REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending',
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      razorpay_signature TEXT,
      order_status TEXT NOT NULL DEFAULT 'pending',
      shiprocket_order_id TEXT,
      shiprocket_shipment_id TEXT,
      shiprocket_awb TEXT,
      shiprocket_courier_id INTEGER,
      shiprocket_courier_name TEXT,
      shiprocket_label_url TEXT,
      shiprocket_invoice_url TEXT,
      shiprocket_pickup_scheduled_at TEXT,
      shiprocket_tracking_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS return_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      order_number TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'requested',
      admin_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_preview TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const defaultSettings: Record<string, string> = {
    brand_name: 'DOOMSDAY',
    brand_tagline: 'Architectural Heavyweight Cotton Essentials',
    support_email: 'care@koraatelier.in',
    support_phone: '+91 98200 00000',
    store_address: 'Studio 14, Lower Parel Industrial Estate, Mumbai 400013, India',
    hero_title: 'HELL ANSWERS TO ME . FOR I AM DOOM ',
    hero_subtitle: 'Heavyweight 280 GSM cotton T-shirts, built for the end of days.',
    hero_cta: 'Shop Collection',
    hero_image: '/hero.jpg',
    promo_image: '/src/assets/images/promo_atelier_fabric_1795155417513.jpg',
    promo_banner_text:
      'Complimentary pan-India prepaid shipping on orders above ₹1,999 · Instant UPI, Google Pay, PhonePe, Paytm, Cards & Net Banking',
    free_shipping_threshold: '1999',
    flat_shipping_rate: '99',
    pickup_pincode: '400013',
    default_weight_kg: '0.35',
    default_length_cm: '30',
    default_breadth_cm: '24',
    default_height_cm: '4',
    razorpay_enabled: '1',
    razorpay_key_id: '',
    razorpay_key_secret_enc: '',
    upi_enabled: '1',
    card_enabled: '1',
    netbanking_enabled: '1',
    wallet_enabled: '1',
    auto_shiprocket_on_confirm: '1',
    shiprocket_email: '',
    shiprocket_password_enc: '',
    shiprocket_pickup_location: 'Primary',
    shiprocket_channel_id: '',
    shiprocket_token: '',
    shiprocket_token_expires_at: '',
    smtp_host: '',
    smtp_port: '587',
    smtp_user: '',
    smtp_pass_enc: '',
    smtp_from: 'DOOMSDAY <orders@koraatelier.in>',
    admin_setup_completed: '0',
  };

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO store_settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  // One-time identity migration for installs created before the DOOMSDAY rebrand.
  db.prepare(
    "UPDATE store_settings SET value = 'DOOMSDAY' WHERE key = 'brand_name' AND value IN ('Kora Atelier', 'KORA ATELIER', 'kora atelier')"
  ).run();
  db.prepare(
    "UPDATE store_settings SET value = 'DOOMSDAY <orders@koraatelier.in>' WHERE key = 'smtp_from' AND value = 'Kora Atelier <orders@koraatelier.in>'"
  ).run();
  db.prepare(
    "UPDATE store_settings SET value = 'HELL ANSWERS TO ME . FOR I AM DOOM ' WHERE key = 'hero_title' AND value IN ('WEAR THE LAST DAY.', 'Heavyweight cotton, engineered for daily form.')"
  ).run();
  db.prepare(
    "UPDATE store_settings SET value = 'Heavyweight 280 GSM cotton T-shirts, built for the end of days.' WHERE key = 'hero_subtitle' AND value = '280 GSM combed organic jersey T-shirts tailored with structured drape. Manage every piece directly from your Admin Studio.'"
  ).run();
  db.prepare(
    "UPDATE store_settings SET value = '/hero.jpg' WHERE key = 'hero_image' AND value IN ('', '/src/assets/images/hero_tshirt_campaign_1795155417478.jpg')"
  ).run();

  // Remove any legacy COD keys or previously seeded sample products so catalog is 100% owner-managed
  db.prepare(
    "DELETE FROM store_settings WHERE key IN ('cod_enabled', 'cod_max_order', 'cod_fee', 'cod_auto_confirm')"
  ).run();

  // Clean up any previously auto-seeded placeholder products from earlier initialization
  const legacySeeded = db
    .prepare("SELECT value FROM store_settings WHERE key = 'catalog_initialized'")
    .get() as { value: string } | undefined;
  if (legacySeeded) {
    db.prepare(
      `DELETE FROM products WHERE slug IN (
        'boxy-heavyweight-tee-obsidian',
        'oversized-crewneck-tee-chalk',
        'drop-shoulder-essential-slate-cobalt'
      )`
    ).run();
    db.prepare("DELETE FROM store_settings WHERE key = 'catalog_initialized'").run();
  }

  // Seed or sync Admin account
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  const adminEmail = envEmail || 'admin@koraatelier.in';
  const adminPass = envPass || 'Admin@123456';
  const existingAdmin = db
    .prepare("SELECT id, email FROM users WHERE role = 'admin' LIMIT 1")
    .get() as { id: number; email: string } | undefined;

  if (!existingAdmin) {
    const hash = bcrypt.hashSync(adminPass, 10);
    db.prepare(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)'
    ).run('Store Owner', adminEmail, '+91 98200 00000', hash, 'admin');
    if (envEmail && envPass) {
      setSetting('admin_setup_completed', '1');
    }
  } else {
    if (envEmail && envPass) {
      const hash = bcrypt.hashSync(envPass, 10);
      db.prepare('UPDATE users SET email = ?, password_hash = ? WHERE id = ?').run(
        envEmail,
        hash,
        existingAdmin.id
      );
      setSetting('admin_setup_completed', '1');
    } else if (envEmail) {
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(envEmail, existingAdmin.id);
    } else if (envPass) {
      const hash = bcrypt.hashSync(envPass, 10);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, existingAdmin.id);
    }

    const updatedAdmin = db
      .prepare('SELECT email FROM users WHERE id = ?')
      .get(existingAdmin.id) as { email: string } | undefined;
    if (updatedAdmin && updatedAdmin.email !== 'admin@koraatelier.in') {
      setSetting('admin_setup_completed', '1');
    }
  }
}

export function getSetting(key: string): string {
  const row = db.prepare('SELECT value FROM store_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : '';
}

export function setSetting(key: string, value: string): void {
  db.prepare('INSERT OR REPLACE INTO store_settings (key, value) VALUES (?, ?)').run(key, value);
}

export function getAllSettingsMap(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM store_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

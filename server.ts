import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  db,
  decryptSecret,
  encryptSecret,
  getAllSettingsMap,
  getSetting,
  initDatabase,
  setSetting,
} from './server/db.js';
import {
  assignShiprocketAwb,
  cancelShiprocketOrder,
  checkCourierServiceability,
  createShiprocketOrder,
  fetchPickupLocations,
  generateShiprocketInvoice,
  generateShiprocketLabel,
  getShiprocketToken,
  isShiprocketConfigured,
  mapShiprocketStatusToOrderStatus,
  scheduleShiprocketPickup,
  syncShiprocketTracking,
} from './server/shiprocket.js';
import { sendOrderConfirmationEmail } from './server/email.js';
import type {
  AdminStoreSettings,
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  ProductColor,
  ProductVariant,
  PublicStoreSettings,
  SizeCode,
} from './src/types.js';

dotenv.config();
initDatabase();

const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'kora-atelier-jwt-secret-key-2026';

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    cb(null, `${Date.now()}_${safeBase}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed.'));
    }
  },
});

interface AuthPayload {
  id: number;
  email: string;
  role: 'customer' | 'admin';
}

interface AuthedRequest extends Request {
  user?: AuthPayload;
}

const ALLOWED_PREPAID_METHODS: PaymentMethod[] = ['upi', 'card', 'netbanking', 'wallet'];

function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function parseAuthOptional(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7);
    try {
      req.user = jwt.verify(token, JWT_SECRET) as AuthPayload;
    } catch {
      // ignore invalid optional token
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    req.user = jwt.verify(header.slice(7), JWT_SECRET) as AuthPayload;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid token.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }
    next();
  });
}

function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ''),
    category: String(row.category || 'Essentials'),
    price: Number(row.price),
    discount_price: row.discount_price !== null ? Number(row.discount_price) : null,
    weight_kg: Number(row.weight_kg || 0.35),
    length_cm: Number(row.length_cm || 30),
    breadth_cm: Number(row.breadth_cm || 24),
    height_cm: Number(row.height_cm || 4),
    sizes: JSON.parse(String(row.sizes_json || '[]')) as SizeCode[],
    colors: JSON.parse(String(row.colors_json || '[]')) as ProductColor[],
    variants: JSON.parse(String(row.variants_json || '[]')) as ProductVariant[],
    total_stock: Number(row.total_stock || 0),
    images: JSON.parse(String(row.images_json || '[]')) as string[],
    is_new_arrival: Boolean(row.is_new_arrival),
    is_best_seller: Boolean(row.is_best_seller),
    is_enabled: Boolean(row.is_enabled),
    popularity: Number(row.popularity || 0),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapOrderRow(row: Record<string, unknown>): Order {
  return {
    id: Number(row.id),
    order_number: String(row.order_number),
    user_id: row.user_id !== null ? Number(row.user_id) : null,
    customer_name: String(row.customer_name),
    customer_email: String(row.customer_email),
    customer_phone: String(row.customer_phone),
    shipping_address: String(row.shipping_address),
    city: String(row.city),
    state: String(row.state),
    pincode: String(row.pincode),
    items: JSON.parse(String(row.items_json || '[]')) as OrderItem[],
    subtotal: Number(row.subtotal),
    discount_amount: Number(row.discount_amount || 0),
    coupon_code: row.coupon_code ? String(row.coupon_code) : null,
    shipping_charge: Number(row.shipping_charge || 0),
    total_amount: Number(row.total_amount),
    payment_method: String(row.payment_method) as Order['payment_method'],
    payment_status: String(row.payment_status) as Order['payment_status'],
    razorpay_order_id: row.razorpay_order_id ? String(row.razorpay_order_id) : null,
    razorpay_payment_id: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
    order_status: String(row.order_status) as Order['order_status'],
    shiprocket_order_id: row.shiprocket_order_id ? String(row.shiprocket_order_id) : null,
    shiprocket_shipment_id: row.shiprocket_shipment_id ? String(row.shiprocket_shipment_id) : null,
    shiprocket_awb: row.shiprocket_awb ? String(row.shiprocket_awb) : null,
    shiprocket_courier_id: row.shiprocket_courier_id !== null ? Number(row.shiprocket_courier_id) : null,
    shiprocket_courier_name: row.shiprocket_courier_name ? String(row.shiprocket_courier_name) : null,
    shiprocket_label_url: row.shiprocket_label_url ? String(row.shiprocket_label_url) : null,
    shiprocket_invoice_url: row.shiprocket_invoice_url ? String(row.shiprocket_invoice_url) : null,
    shiprocket_pickup_scheduled_at: row.shiprocket_pickup_scheduled_at
      ? String(row.shiprocket_pickup_scheduled_at)
      : null,
    shiprocket_tracking: row.shiprocket_tracking_json
      ? JSON.parse(String(row.shiprocket_tracking_json))
      : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function buildPublicSettings(): PublicStoreSettings {
  const s = getAllSettingsMap();
  const rzpKey = s.razorpay_key_id || '';
  const rzpSecret = decryptSecret(s.razorpay_key_secret_enc || '');
  return {
    brand_name: s.brand_name || 'DOOMSDAY',
    brand_tagline: s.brand_tagline || '',
    support_email: s.support_email || '',
    support_phone: s.support_phone || '',
    store_address: s.store_address || '',
    hero_title: s.hero_title || '',
    hero_subtitle: s.hero_subtitle || '',
    hero_cta: s.hero_cta || 'Shop Collection',
    hero_image: s.hero_image || '',
    promo_image: s.promo_image || '',
    promo_banner_text: s.promo_banner_text || '',
    free_shipping_threshold: Number(s.free_shipping_threshold || 1999),
    flat_shipping_rate: Number(s.flat_shipping_rate || 99),
    razorpay_enabled: s.razorpay_enabled !== '0',
    razorpay_configured: Boolean(rzpKey && rzpSecret),
    razorpay_key_id: rzpKey,
    upi_enabled: s.upi_enabled !== '0',
    card_enabled: s.card_enabled !== '0',
    netbanking_enabled: s.netbanking_enabled !== '0',
    wallet_enabled: s.wallet_enabled !== '0',
    shiprocket_configured: isShiprocketConfigured(),
  };
}

function buildAdminSettings(): AdminStoreSettings {
  const s = getAllSettingsMap();
  const pub = buildPublicSettings();
  return {
    ...pub,
    pickup_pincode: s.pickup_pincode || '400013',
    shiprocket_email: s.shiprocket_email || '',
    shiprocket_has_password: Boolean(decryptSecret(s.shiprocket_password_enc || '')),
    shiprocket_pickup_location: s.shiprocket_pickup_location || 'Primary',
    shiprocket_channel_id: s.shiprocket_channel_id || '',
    auto_shiprocket_on_confirm: s.auto_shiprocket_on_confirm !== '0',
    default_weight_kg: Number(s.default_weight_kg || 0.35),
    default_length_cm: Number(s.default_length_cm || 30),
    default_breadth_cm: Number(s.default_breadth_cm || 24),
    default_height_cm: Number(s.default_height_cm || 4),
    razorpay_has_secret: Boolean(decryptSecret(s.razorpay_key_secret_enc || '')),
    smtp_host: s.smtp_host || '',
    smtp_port: Number(s.smtp_port || 587),
    smtp_user: s.smtp_user || '',
    smtp_has_pass: Boolean(decryptSecret(s.smtp_pass_enc || '')),
    smtp_from: s.smtp_from || '',
  };
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const deductInventoryAndConfirmPaidOrder = db.transaction((orderId: number) => {
  const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
    | Record<string, unknown>
    | undefined;
  if (!orderRow) throw new Error('Order not found.');
  const order = mapOrderRow(orderRow);

  // Idempotency guard: if already marked paid, return immediately without double-deducting stock
  if (order.payment_status === 'paid') {
    return order;
  }

  for (const item of order.items) {
    const prodRow = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id) as
      | Record<string, unknown>
      | undefined;
    if (!prodRow) throw new Error(`Product "${item.name}" no longer exists.`);
    const prod = mapProductRow(prodRow);
    if (!prod.is_enabled) throw new Error(`Product "${prod.name}" is currently unavailable.`);

    const variantIdx = prod.variants.findIndex(
      (v) => v.size === item.size && v.color.toLowerCase() === item.color.toLowerCase()
    );
    if (variantIdx === -1) {
      throw new Error(`Variant ${item.size} / ${item.color} for "${prod.name}" is unavailable.`);
    }
    if (prod.variants[variantIdx].stock < item.quantity) {
      throw new Error(
        `Insufficient stock for "${prod.name}" (${item.size} / ${item.color}). Available: ${prod.variants[variantIdx].stock}.`
      );
    }

    prod.variants[variantIdx].stock -= item.quantity;
    const newTotal = prod.variants.reduce((sum, v) => sum + v.stock, 0);

    db.prepare(
      `UPDATE products SET
        variants_json = ?,
        total_stock = ?,
        popularity = popularity + ?,
        updated_at = datetime('now')
       WHERE id = ?`
    ).run(JSON.stringify(prod.variants), newTotal, item.quantity, prod.id);
  }

  if (order.coupon_code) {
    db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?').run(order.coupon_code);
  }

  db.prepare(
    `UPDATE orders SET
      payment_status = 'paid',
      order_status = 'confirmed',
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(orderId);

  const updatedRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
    string,
    unknown
  >;
  return mapOrderRow(updatedRow);
});

const restoreInventoryOnCancel = db.transaction((order: Order) => {
  if (order.order_status === 'cancelled') return;
  const wasDeducted = order.payment_status === 'paid';

  if (wasDeducted) {
    for (const item of order.items) {
      const prodRow = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id) as
        | Record<string, unknown>
        | undefined;
      if (!prodRow) continue;
      const prod = mapProductRow(prodRow);
      const variantIdx = prod.variants.findIndex(
        (v) => v.size === item.size && v.color.toLowerCase() === item.color.toLowerCase()
      );
      if (variantIdx !== -1) {
        prod.variants[variantIdx].stock += item.quantity;
        const newTotal = prod.variants.reduce((sum, v) => sum + v.stock, 0);
        db.prepare(
          `UPDATE products SET variants_json = ?, total_stock = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(JSON.stringify(prod.variants), newTotal, prod.id);
      }
    }
  }

  db.prepare(
    `UPDATE orders SET order_status = 'cancelled', updated_at = datetime('now') WHERE id = ?`
  ).run(order.id);
});

async function maybeAutoCreateShiprocketShipment(order: Order): Promise<{
  attempted: boolean;
  success: boolean;
  error?: string;
}> {
  if (order.payment_status !== 'paid') {
    return { attempted: false, success: false };
  }
  const autoSend = getSetting('auto_shiprocket_on_confirm') !== '0';
  if (!autoSend || !isShiprocketConfigured()) {
    return { attempted: false, success: false };
  }
  try {
    await createShiprocketOrder(order);
    return { attempted: true, success: true };
  } catch (err) {
    return {
      attempted: true,
      success: false,
      error: err instanceof Error ? err.message : 'Shiprocket auto-creation failed',
    };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // ==================== AUTH ROUTES ====================
  app.post('/api/auth/register', (req, res) => {
    try {
      const { name, email, phone, password } = req.body as {
        name?: string;
        email?: string;
        phone?: string;
        password?: string;
      };
      if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
        res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required.' });
        return;
      }
      const normEmail = email.trim().toLowerCase();
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normEmail);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      const hash = bcrypt.hashSync(password, 10);
      const info = db
        .prepare('INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)')
        .run(name.trim(), normEmail, (phone || '').trim(), hash, 'customer');

      const user = db
        .prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?')
        .get(info.lastInsertRowid) as {
        id: number;
        name: string;
        email: string;
        phone: string;
        role: 'customer' | 'admin';
        created_at: string;
      };
      const token = signToken({ id: user.id, email: user.email, role: user.role });
      res.status(201).json({ token, user });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      if (!email?.trim() || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }
      const row = db
        .prepare('SELECT * FROM users WHERE email = ?')
        .get(email.trim().toLowerCase()) as
        | {
            id: number;
            name: string;
            email: string;
            phone: string;
            password_hash: string;
            role: 'customer' | 'admin';
            created_at: string;
          }
        | undefined;
      if (!row || !bcrypt.compareSync(password, row.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const token = signToken({ id: row.id, email: row.email, role: row.role });
      res.json({
        token,
        user: {
          id: row.id,
          name: row.name,
          email: row.email,
          phone: row.phone,
          role: row.role,
          created_at: row.created_at,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Login failed' });
    }
  });

  app.get('/api/auth/admin-setup-status', (_req, res) => {
    const completed = getSetting('admin_setup_completed') === '1';
    res.json({ needsSetup: !completed });
  });

  app.post('/api/auth/admin-setup', (req, res) => {
    try {
      if (getSetting('admin_setup_completed') === '1') {
        res.status(403).json({
          error: 'Admin setup has already been completed. Please sign in with your credentials.',
        });
        return;
      }

      const { name, email, password, brand_name } = req.body as {
        name?: string;
        email?: string;
        password?: string;
        brand_name?: string;
      };

      const normEmail = email?.trim().toLowerCase() || '';
      const cleanName = name?.trim() || 'Store Owner';

      if (!normEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail)) {
        res.status(400).json({ error: 'Please enter a valid administrator email address.' });
        return;
      }
      if (!password || password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        return;
      }

      const runSetup = db.transaction(() => {
        const hash = bcrypt.hashSync(password, 10);
        const existingAdmin = db
          .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
          .get() as { id: number } | undefined;

        let adminId: number;

        if (existingAdmin) {
          adminId = existingAdmin.id;
          // If the owner previously registered a customer account with this email, migrate any orders and remove duplicate row
          const customerConflict = db
            .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
            .get(normEmail, adminId) as { id: number } | undefined;
          if (customerConflict) {
            db.prepare('UPDATE orders SET user_id = ? WHERE user_id = ?').run(
              adminId,
              customerConflict.id
            );
            db.prepare('DELETE FROM users WHERE id = ?').run(customerConflict.id);
          }

          db.prepare(
            'UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ?'
          ).run(cleanName, normEmail, hash, adminId);
        } else {
          const customerConflict = db
            .prepare('SELECT id FROM users WHERE email = ?')
            .get(normEmail) as { id: number } | undefined;
          if (customerConflict) {
            db.prepare(
              "UPDATE users SET name = ?, password_hash = ?, role = 'admin' WHERE id = ?"
            ).run(cleanName, hash, customerConflict.id);
            adminId = customerConflict.id;
          } else {
            const info = db
              .prepare(
                'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)'
              )
              .run(cleanName, normEmail, '+91 98200 00000', hash, 'admin');
            adminId = Number(info.lastInsertRowid);
          }
        }

        if (brand_name?.trim()) {
          setSetting('brand_name', brand_name.trim());
        }
        setSetting('admin_setup_completed', '1');

        return db
          .prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?')
          .get(adminId) as {
          id: number;
          name: string;
          email: string;
          phone: string;
          role: 'customer' | 'admin';
          created_at: string;
        };
      });

      const user = runSetup();
      const token = signToken({ id: user.id, email: user.email, role: user.role });
      res.status(201).json({ token, user });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Admin setup failed' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = db
      .prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?')
      .get(req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user });
  });

  app.put('/api/admin/credentials', requireAdmin, (req: AuthedRequest, res) => {
    try {
      const { current_password, new_email, new_password } = req.body as {
        current_password?: string;
        new_email?: string;
        new_password?: string;
      };
      if (!current_password) {
        res.status(400).json({ error: 'Current password is required to update admin credentials.' });
        return;
      }
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as
        | { id: number; email: string; password_hash: string; role: 'admin' | 'customer' }
        | undefined;
      if (!row || !bcrypt.compareSync(current_password, row.password_hash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const nextEmail = new_email?.trim() ? new_email.trim().toLowerCase() : row.email;
      if (nextEmail !== row.email) {
        const conflict = db
          .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
          .get(nextEmail, row.id);
        if (conflict) {
          res.status(409).json({ error: 'That email is already used by another account.' });
          return;
        }
      }

      if (new_password && new_password.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }

      const nextHash = new_password ? bcrypt.hashSync(new_password, 10) : row.password_hash;
      db.prepare('UPDATE users SET email = ?, password_hash = ? WHERE id = ?').run(
        nextEmail,
        nextHash,
        row.id
      );
      setSetting('admin_setup_completed', '1');

      const updatedUser = db
        .prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?')
        .get(row.id) as {
        id: number;
        name: string;
        email: string;
        phone: string;
        role: 'admin' | 'customer';
        created_at: string;
      };
      const newToken = signToken({
        id: updatedUser.id,
        email: updatedUser.email,
        role: updatedUser.role,
      });
      res.json({ token: newToken, user: updatedUser });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update credentials' });
    }
  });

  // ==================== PUBLIC STOREFRONT ROUTES ====================
  app.get('/api/settings/public', (_req, res) => {
    res.json(buildPublicSettings());
  });

  app.get('/api/products', (req, res) => {
    try {
      const {
        search = '',
        category = '',
        size = '',
        color = '',
        minPrice = '',
        maxPrice = '',
        sort = 'newest',
        newArrival = '',
        bestSeller = '',
      } = req.query as Record<string, string>;

      const rows = db
        .prepare('SELECT * FROM products WHERE is_enabled = 1 ORDER BY created_at DESC')
        .all() as Array<Record<string, unknown>>;

      let products = rows.map(mapProductRow);

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        products = products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
        );
      }

      if (category && category !== 'all') {
        products = products.filter((p) => p.category.toLowerCase() === category.toLowerCase());
      }

      if (size) {
        products = products.filter((p) =>
          p.variants.some((v) => v.size === size && v.stock > 0)
        );
      }

      if (color) {
        products = products.filter((p) =>
          p.colors.some((c) => c.name.toLowerCase().includes(color.toLowerCase()))
        );
      }

      if (minPrice) {
        const min = Number(minPrice);
        if (!Number.isNaN(min)) {
          products = products.filter((p) => (p.discount_price ?? p.price) >= min);
        }
      }

      if (maxPrice) {
        const max = Number(maxPrice);
        if (!Number.isNaN(max)) {
          products = products.filter((p) => (p.discount_price ?? p.price) <= max);
        }
      }

      if (newArrival === '1' || newArrival === 'true') {
        products = products.filter((p) => p.is_new_arrival);
      }

      if (bestSeller === '1' || bestSeller === 'true') {
        products = products.filter((p) => p.is_best_seller);
      }

      if (sort === 'price_asc') {
        products.sort((a, b) => (a.discount_price ?? a.price) - (b.discount_price ?? b.price));
      } else if (sort === 'price_desc') {
        products.sort((a, b) => (b.discount_price ?? b.price) - (a.discount_price ?? a.price));
      } else if (sort === 'popular') {
        products.sort((a, b) => b.popularity - a.popularity);
      }

      const categories = Array.from(
        new Set(rows.map((r) => String(r.category || 'Essentials')))
      );

      res.json({ products, categories });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch products' });
    }
  });

  app.get('/api/products/:slug', (req, res) => {
    const row = db
      .prepare('SELECT * FROM products WHERE slug = ? AND is_enabled = 1')
      .get(req.params.slug) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const product = mapProductRow(row);
    const reviews = db
      .prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC')
      .all(product.id);
    const relatedRows = db
      .prepare(
        'SELECT * FROM products WHERE is_enabled = 1 AND id != ? ORDER BY popularity DESC LIMIT 3'
      )
      .all(product.id) as Array<Record<string, unknown>>;
    res.json({
      product,
      reviews,
      related: relatedRows.map(mapProductRow),
    });
  });

  app.get('/api/reviews/featured', (_req, res) => {
    const reviews = db
      .prepare(
        `SELECT r.*, p.name as product_name, p.slug as product_slug
         FROM reviews r
         LEFT JOIN products p ON p.id = r.product_id
         ORDER BY r.rating DESC, r.created_at DESC
         LIMIT 6`
      )
      .all();
    res.json({ reviews });
  });

  app.post('/api/products/:id/reviews', (req, res) => {
    const { customer_name, rating, comment } = req.body as {
      customer_name?: string;
      rating?: number;
      comment?: string;
    };
    if (!customer_name?.trim() || !comment?.trim() || !rating || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Name, rating (1-5), and comment are required.' });
      return;
    }
    const prod = db.prepare('SELECT id FROM products WHERE id = ?').get(req.params.id);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const info = db
      .prepare(
        'INSERT INTO reviews (product_id, customer_name, rating, comment, verified_purchase) VALUES (?, ?, ?, ?, 0)'
      )
      .run(req.params.id, customer_name.trim(), Math.round(rating), comment.trim());
    const created = db.prepare('SELECT * FROM reviews WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ review: created });
  });

  app.post('/api/newsletter', (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').run(
      email.trim().toLowerCase()
    );
    res.json({ success: true, message: 'Subscribed to studio releases.' });
  });

  app.post('/api/coupons/validate', (req, res) => {
    const { code, subtotal } = req.body as { code?: string; subtotal?: number };
    if (!code?.trim()) {
      res.status(400).json({ error: 'Coupon code is required.' });
      return;
    }
    const coupon = db
      .prepare('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND is_active = 1')
      .get(code.trim()) as
      | {
          id: number;
          code: string;
          discount_type: 'percent' | 'flat';
          discount_value: number;
          min_order_amount: number;
          max_discount: number | null;
          usage_limit: number | null;
          used_count: number;
          expires_at: string | null;
        }
      | undefined;

    if (!coupon) {
      res.status(404).json({ error: 'Invalid or inactive coupon code.' });
      return;
    }
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'This coupon has expired.' });
      return;
    }
    if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
      res.status(400).json({ error: 'This coupon has reached its usage limit.' });
      return;
    }
    const orderSubtotal = Number(subtotal || 0);
    if (orderSubtotal < coupon.min_order_amount) {
      res.status(400).json({
        error: `Minimum order value of ₹${coupon.min_order_amount.toLocaleString('en-IN')} required for ${coupon.code}.`,
      });
      return;
    }

    let discountAmount =
      coupon.discount_type === 'percent'
        ? (orderSubtotal * coupon.discount_value) / 100
        : coupon.discount_value;
    if (coupon.max_discount !== null) {
      discountAmount = Math.min(discountAmount, coupon.max_discount);
    }
    discountAmount = Math.min(Math.round(discountAmount), orderSubtotal);

    res.json({
      valid: true,
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      discount_amount: discountAmount,
    });
  });

  // ==================== SHIPPING & SHIPROCKET SERVICEABILITY (PREPAID ONLY) ====================
  app.post('/api/shipping/calculate', async (req, res) => {
    try {
      const { pincode, weight = 0.35, subtotal = 0 } = req.body as {
        pincode?: string;
        weight?: number;
        subtotal?: number;
      };
      const cleanPin = String(pincode || '').trim();
      if (!/^\d{6}$/.test(cleanPin)) {
        res.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.' });
        return;
      }

      const threshold = Number(getSetting('free_shipping_threshold') || 1999);
      const flatRate = Number(getSetting('flat_shipping_rate') || 99);
      const qualifiesFreeShipping = Number(subtotal) >= threshold;

      if (!isShiprocketConfigured()) {
        res.json({
          shiprocket_configured: false,
          serviceable: true,
          shipping_charge: qualifiesFreeShipping ? 0 : flatRate,
          free_shipping_applied: qualifiesFreeShipping,
          couriers: [],
          message:
            'Live Shiprocket prepaid courier rates activate once Shiprocket credentials are saved in Admin Settings. Standard store shipping rules applied.',
        });
        return;
      }

      const sr = await checkCourierServiceability({
        delivery_postcode: cleanPin,
        weight: Math.max(0.2, Number(weight || 0.35)),
        declared_value: Math.max(100, Number(subtotal || 1000)),
      });

      const baseCourierRate = sr.recommended_courier?.rate ?? flatRate;
      const effectiveCharge = qualifiesFreeShipping ? 0 : Math.round(baseCourierRate);

      res.json({
        shiprocket_configured: true,
        serviceable: sr.couriers.length > 0,
        shipping_charge: effectiveCharge,
        raw_courier_rate: baseCourierRate,
        free_shipping_applied: qualifiesFreeShipping,
        couriers: sr.couriers.slice(0, 6),
        recommended_courier: sr.recommended_courier || null,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to check PIN code serviceability.',
      });
    }
  });

  // ==================== WISHLIST & CUSTOMER ORDERS ====================
  app.get('/api/wishlist', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT p.* FROM products p
         INNER JOIN wishlists w ON w.product_id = p.id
         WHERE w.user_id = ? AND p.is_enabled = 1
         ORDER BY w.created_at DESC`
      )
      .all(req.user!.id) as Array<Record<string, unknown>>;
    res.json({ products: rows.map(mapProductRow) });
  });

  app.post('/api/wishlist/:productId', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('INSERT OR IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)').run(
      req.user!.id,
      req.params.productId
    );
    res.json({ saved: true });
  });

  app.delete('/api/wishlist/:productId', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?').run(
      req.user!.id,
      req.params.productId
    );
    res.json({ saved: false });
  });

  app.get('/api/orders/my', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT * FROM orders
         WHERE (user_id = ? OR LOWER(customer_email) = LOWER(?))
         AND payment_status != 'pending'
         ORDER BY created_at DESC`
      )
      .all(req.user!.id, req.user!.email) as Array<Record<string, unknown>>;
    res.json({ orders: rows.map(mapOrderRow) });
  });

  app.get('/api/orders/track', async (req, res) => {
    try {
      const { orderNumber = '', contact = '', awb = '' } = req.query as Record<string, string>;
      let row: Record<string, unknown> | undefined;

      if (awb.trim()) {
        row = db
          .prepare('SELECT * FROM orders WHERE shiprocket_awb = ?')
          .get(awb.trim()) as Record<string, unknown> | undefined;
      } else if (orderNumber.trim()) {
        row = db
          .prepare('SELECT * FROM orders WHERE UPPER(order_number) = UPPER(?)')
          .get(orderNumber.trim()) as Record<string, unknown> | undefined;
        if (row && contact.trim()) {
          const cleanContact = contact.trim().toLowerCase();
          const emailMatch = String(row.customer_email).toLowerCase() === cleanContact;
          const phoneMatch =
            String(row.customer_phone).replace(/\D/g, '').slice(-10) ===
            cleanContact.replace(/\D/g, '').slice(-10);
          if (!emailMatch && !phoneMatch) {
            res.status(403).json({ error: 'Order number and email/phone do not match.' });
            return;
          }
        }
      } else {
        res.status(400).json({ error: 'Provide an order number or Shiprocket AWB number.' });
        return;
      }

      if (!row) {
        res.status(404).json({ error: 'No matching order found.' });
        return;
      }

      let order = mapOrderRow(row);
      if (order.payment_status !== 'paid') {
        res.status(404).json({ error: 'Payment for this order has not been completed.' });
        return;
      }

      if (isShiprocketConfigured() && (order.shiprocket_awb || order.shiprocket_shipment_id)) {
        try {
          await syncShiprocketTracking(order);
          const refreshed = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<
            string,
            unknown
          >;
          order = mapOrderRow(refreshed);
        } catch {
          // keep last stored tracking if live poll transiently fails
        }
      }

      res.json({
        order: {
          order_number: order.order_number,
          customer_name: order.customer_name,
          city: order.city,
          state: order.state,
          pincode: order.pincode,
          items: order.items,
          total_amount: order.total_amount,
          payment_method: order.payment_method,
          payment_status: order.payment_status,
          order_status: order.order_status,
          shiprocket_awb: order.shiprocket_awb,
          shiprocket_courier_name: order.shiprocket_courier_name,
          shiprocket_tracking: order.shiprocket_tracking,
          created_at: order.created_at,
          updated_at: order.updated_at,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Tracking lookup failed' });
    }
  });

  app.post('/api/returns', (req, res) => {
    try {
      const { order_number, customer_email, reason, details = '' } = req.body as {
        order_number?: string;
        customer_email?: string;
        reason?: string;
        details?: string;
      };
      if (!order_number?.trim() || !customer_email?.trim() || !reason?.trim()) {
        res.status(400).json({ error: 'Order number, email, and reason are required.' });
        return;
      }

      const orderRow = db
        .prepare(
          'SELECT * FROM orders WHERE UPPER(order_number) = UPPER(?) AND LOWER(customer_email) = LOWER(?)'
        )
        .get(order_number.trim(), customer_email.trim()) as Record<string, unknown> | undefined;

      if (!orderRow) {
        res.status(404).json({ error: 'Order not found for that email address.' });
        return;
      }
      const order = mapOrderRow(orderRow);
      if (order.payment_status !== 'paid') {
        res.status(400).json({ error: 'Only paid orders are eligible for return requests.' });
        return;
      }
      if (order.order_status === 'cancelled') {
        res.status(400).json({ error: 'Cancelled orders are not eligible for return requests.' });
        return;
      }

      const info = db
        .prepare(
          `INSERT INTO return_requests (order_id, order_number, customer_email, reason, details)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          order.id,
          order.order_number,
          customer_email.trim().toLowerCase(),
          reason.trim(),
          details.trim()
        );

      db.prepare(
        `UPDATE orders SET order_status = 'return_requested', updated_at = datetime('now') WHERE id = ?`
      ).run(order.id);

      const created = db
        .prepare('SELECT * FROM return_requests WHERE id = ?')
        .get(info.lastInsertRowid);
      res.status(201).json({ return_request: created });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Return submission failed' });
    }
  });

  // ==================== CHECKOUT & PREPAID RAZORPAY GATEWAY ====================
  app.post('/api/checkout/create-order', parseAuthOptional, async (req: AuthedRequest, res) => {
    try {
      const {
        customer_name,
        customer_email,
        customer_phone,
        shipping_address,
        city,
        state,
        pincode,
        items,
        coupon_code,
        payment_method,
        selected_courier_id,
      } = req.body as {
        customer_name?: string;
        customer_email?: string;
        customer_phone?: string;
        shipping_address?: string;
        city?: string;
        state?: string;
        pincode?: string;
        items?: Array<{ productId: number; size: SizeCode; color: string; quantity: number }>;
        coupon_code?: string;
        payment_method?: string;
        selected_courier_id?: number;
      };

      if (
        !customer_name?.trim() ||
        !customer_email?.trim() ||
        !customer_phone?.trim() ||
        !shipping_address?.trim() ||
        !city?.trim() ||
        !state?.trim() ||
        !/^\d{6}$/.test(String(pincode || '').trim())
      ) {
        res
          .status(400)
          .json({ error: 'Please complete all delivery fields including a 6-digit PIN code.' });
        return;
      }

      if (!items || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Your shopping bag is empty.' });
        return;
      }

      // Strictly enforce PREPAID ONLY (reject COD or unsupported methods)
      const method = (payment_method || 'upi') as PaymentMethod;
      if (!ALLOWED_PREPAID_METHODS.includes(method)) {
        res.status(400).json({
          error:
            'Only prepaid online payments (UPI, Google Pay, PhonePe, Paytm, Cards, Net Banking) are accepted. Cash on Delivery is not supported.',
        });
        return;
      }

      const settings = getAllSettingsMap();
      const rzpKeyId = settings.razorpay_key_id || '';
      const rzpSecret = decryptSecret(settings.razorpay_key_secret_enc || '');

      if (settings.razorpay_enabled === '0' || !rzpKeyId || !rzpSecret) {
        res.status(400).json({
          error:
            'Razorpay payment gateway keys are not configured yet in Admin > Payments & Store. Please save your Razorpay Key ID and Key Secret to accept prepaid orders.',
        });
        return;
      }

      // Validate products & stock strictly from database
      const verifiedItems: OrderItem[] = [];
      let subtotal = 0;
      let totalWeight = 0;

      for (const reqItem of items) {
        const prodRow = db
          .prepare('SELECT * FROM products WHERE id = ? AND is_enabled = 1')
          .get(reqItem.productId) as Record<string, unknown> | undefined;
        if (!prodRow) {
          res.status(400).json({ error: 'One or more products in your bag are unavailable.' });
          return;
        }
        const prod = mapProductRow(prodRow);
        const qty = Math.max(1, Math.floor(Number(reqItem.quantity || 1)));
        const variant = prod.variants.find(
          (v) => v.size === reqItem.size && v.color.toLowerCase() === reqItem.color.toLowerCase()
        );
        if (!variant || variant.stock < qty) {
          res.status(400).json({
            error: `"${prod.name}" (${reqItem.size} / ${reqItem.color}) does not have enough stock.`,
          });
          return;
        }
        const unitPrice = prod.discount_price ?? prod.price;
        subtotal += unitPrice * qty;
        totalWeight += (prod.weight_kg || 0.35) * qty;
        verifiedItems.push({
          product_id: prod.id,
          name: prod.name,
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          quantity: qty,
          unit_price: unitPrice,
          image: prod.images[0] || '',
          weight_kg: prod.weight_kg || 0.35,
        });
      }

      // Coupon calculation
      let discountAmount = 0;
      let appliedCoupon: string | null = null;
      if (coupon_code?.trim()) {
        const c = db
          .prepare('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND is_active = 1')
          .get(coupon_code.trim()) as
          | {
              code: string;
              discount_type: 'percent' | 'flat';
              discount_value: number;
              min_order_amount: number;
              max_discount: number | null;
              usage_limit: number | null;
              used_count: number;
              expires_at: string | null;
            }
          | undefined;
        if (
          c &&
          subtotal >= c.min_order_amount &&
          (!c.expires_at || new Date(c.expires_at).getTime() >= Date.now()) &&
          (c.usage_limit === null || c.used_count < c.usage_limit)
        ) {
          discountAmount =
            c.discount_type === 'percent' ? (subtotal * c.discount_value) / 100 : c.discount_value;
          if (c.max_discount !== null) discountAmount = Math.min(discountAmount, c.max_discount);
          discountAmount = Math.min(Math.round(discountAmount), subtotal);
          appliedCoupon = c.code;
        }
      }

      // Prepaid shipping charge calculation via Shiprocket (cod=0)
      const freeThreshold = Number(settings.free_shipping_threshold || 1999);
      const flatShipping = Number(settings.flat_shipping_rate || 99);
      let shippingCharge = subtotal - discountAmount >= freeThreshold ? 0 : flatShipping;
      let courierId: number | null = null;
      let courierName: string | null = null;

      if (isShiprocketConfigured()) {
        try {
          const sr = await checkCourierServiceability({
            delivery_postcode: String(pincode).trim(),
            weight: Math.max(0.2, totalWeight),
            declared_value: Math.max(100, subtotal - discountAmount),
          });
          const picked =
            sr.couriers.find((c) => c.courier_company_id === Number(selected_courier_id)) ||
            sr.recommended_courier;
          if (picked) {
            courierId = picked.courier_company_id;
            courierName = picked.courier_name;
            if (subtotal - discountAmount < freeThreshold) {
              shippingCharge = Math.round(picked.rate);
            }
          }
        } catch {
          // retain store flat shipping fallback if courier lookup fails transiently
        }
      }

      const totalAmount = Math.max(1, subtotal - discountAmount + shippingCharge);
      const orderNumber = `KA-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      // Create Razorpay order BEFORE creating local pending order
      const authHeader = Buffer.from(`${rzpKeyId}:${rzpSecret}`).toString('base64');
      const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${authHeader}`,
        },
        body: JSON.stringify({
          amount: Math.round(totalAmount * 100),
          currency: 'INR',
          receipt: orderNumber,
          notes: {
            customer_name: customer_name.trim(),
            customer_email: customer_email.trim(),
            payment_mode: 'PREPAID',
          },
        }),
      });

      const rzpData = (await rzpResp.json()) as { id?: string; error?: { description?: string } };
      if (!rzpResp.ok || !rzpData.id) {
        res.status(400).json({
          error: rzpData.error?.description || 'Failed to create Razorpay payment order.',
        });
        return;
      }

      // Store order strictly in pending/unpaid state until payment signature is verified
      const insertRes = db
        .prepare(
          `INSERT INTO orders (
            order_number, user_id, customer_name, customer_email, customer_phone,
            shipping_address, city, state, pincode, items_json,
            subtotal, discount_amount, coupon_code, shipping_charge, total_amount,
            payment_method, payment_status, razorpay_order_id, order_status,
            shiprocket_courier_id, shiprocket_courier_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 'pending', ?, ?)`
        )
        .run(
          orderNumber,
          req.user?.id || null,
          customer_name.trim(),
          customer_email.trim().toLowerCase(),
          customer_phone.trim(),
          shipping_address.trim(),
          city.trim(),
          state.trim(),
          String(pincode).trim(),
          JSON.stringify(verifiedItems),
          subtotal,
          discountAmount,
          appliedCoupon,
          shippingCharge,
          totalAmount,
          method,
          rzpData.id,
          courierId,
          courierName
        );

      const orderId = Number(insertRes.lastInsertRowid);
      const pendingOrder = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>
      );

      res.status(201).json({
        order: pendingOrder,
        requires_payment: true,
        razorpay: {
          keyId: rzpKeyId,
          razorpayOrderId: rzpData.id,
          amountPaise: Math.round(totalAmount * 100),
          currency: 'INR',
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Checkout failed.' });
    }
  });

  app.post('/api/checkout/verify-payment', async (req, res) => {
    try {
      const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as {
        orderId?: number;
        razorpay_order_id?: string;
        razorpay_payment_id?: string;
        razorpay_signature?: string;
      };

      if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        res.status(400).json({ error: 'Incomplete payment verification payload.' });
        return;
      }

      const existingRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
        | Record<string, unknown>
        | undefined;
      if (!existingRow) {
        res.status(404).json({ error: 'Order record not found.' });
        return;
      }
      const existingOrder = mapOrderRow(existingRow);

      if (existingOrder.razorpay_order_id !== razorpay_order_id) {
        res.status(400).json({ error: 'Razorpay order ID mismatch.' });
        return;
      }

      const rzpSecret = decryptSecret(getSetting('razorpay_key_secret_enc'));
      if (!rzpSecret) {
        res.status(500).json({ error: 'Razorpay key secret is missing on server.' });
        return;
      }

      const expected = crypto
        .createHmac('sha256', rzpSecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      const valid =
        expected.length === razorpay_signature.length &&
        crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(razorpay_signature));

      if (!valid) {
        db.prepare(
          `UPDATE orders SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ?`
        ).run(orderId);
        res.status(400).json({ error: 'Payment signature verification failed.' });
        return;
      }

      db.prepare(
        `UPDATE orders SET razorpay_payment_id = ?, razorpay_signature = ? WHERE id = ?`
      ).run(razorpay_payment_id, razorpay_signature, orderId);

      // Confirm order, deduct stock atomically, email customer, and dispatch PAID order to Shiprocket
      const confirmedOrder = deductInventoryAndConfirmPaidOrder(orderId);
      const emailResult = await sendOrderConfirmationEmail(confirmedOrder);
      const shiprocketResult = await maybeAutoCreateShiprocketShipment(confirmedOrder);

      const finalOrder = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>
      );

      res.json({
        verified: true,
        order: finalOrder,
        email_status: emailResult,
        shiprocket_sync: shiprocketResult,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Verification error.' });
    }
  });

  // Shiprocket Webhook receiver for automatic status updates
  app.post('/api/webhooks/shiprocket', (req, res) => {
    try {
      const payload = req.body as {
        awb?: string;
        order_id?: string;
        current_status?: string;
        etd?: string;
        scans?: Array<{ date: string; activity: string; location: string }>;
      };
      const awb = payload.awb;
      const srOrderId = payload.order_id ? String(payload.order_id) : null;
      if (!awb && !srOrderId) {
        res.status(400).json({ error: 'Missing awb or order_id' });
        return;
      }

      const orderRow = awb
        ? (db.prepare('SELECT * FROM orders WHERE shiprocket_awb = ?').get(awb) as
            | Record<string, unknown>
            | undefined)
        : (db
            .prepare('SELECT * FROM orders WHERE order_number = ? OR shiprocket_order_id = ?')
            .get(srOrderId, srOrderId) as Record<string, unknown> | undefined);

      if (orderRow) {
        const mapped = mapShiprocketStatusToOrderStatus(payload.current_status || '');
        const trackingJson = JSON.stringify({
          current_status: payload.current_status || '',
          etd: payload.etd || '',
          scans: payload.scans || [],
          last_synced_at: new Date().toISOString(),
        });
        db.prepare(
          `UPDATE orders SET
            shiprocket_tracking_json = ?,
            order_status = COALESCE(?, order_status),
            updated_at = datetime('now')
           WHERE id = ?`
        ).run(trackingJson, mapped, orderRow.id);
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  // ==================== ADMIN ROUTES ====================
  app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
    const totals = db
      .prepare(
        `SELECT
          COUNT(*) as total_orders,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' AND order_status != 'cancelled' THEN total_amount ELSE 0 END), 0) as total_revenue,
          SUM(CASE WHEN order_status IN ('pending', 'confirmed', 'processing') THEN 1 ELSE 0 END) as pending_orders,
          SUM(CASE WHEN order_status IN ('shipped', 'in_transit') THEN 1 ELSE 0 END) as shipped_orders,
          SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END) as delivered_orders,
          SUM(CASE WHEN order_status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders
         FROM orders`
      )
      .get() as Record<string, number>;

    const paidOrders = db
      .prepare("SELECT items_json FROM orders WHERE payment_status = 'paid' AND order_status != 'cancelled'")
      .all() as Array<{ items_json: string }>;
    let totalSalesUnits = 0;
    for (const r of paidOrders) {
      const items = JSON.parse(r.items_json || '[]') as OrderItem[];
      totalSalesUnits += items.reduce((sum, i) => sum + i.quantity, 0);
    }

    const recentOrders = (
      db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 8').all() as Array<
        Record<string, unknown>
      >
    ).map(mapOrderRow);

    const lowStockProducts = (
      db
        .prepare('SELECT * FROM products WHERE total_stock <= 15 ORDER BY total_stock ASC LIMIT 8')
        .all() as Array<Record<string, unknown>>
    ).map(mapProductRow);

    res.json({
      metrics: {
        total_orders: totals.total_orders || 0,
        total_sales_units: totalSalesUnits,
        total_revenue: totals.total_revenue || 0,
        pending_orders: totals.pending_orders || 0,
        shipped_orders: totals.shipped_orders || 0,
        delivered_orders: totals.delivered_orders || 0,
        cancelled_orders: totals.cancelled_orders || 0,
      },
      recent_orders: recentOrders,
      low_stock_products: lowStockProducts,
    });
  });

  app.post('/api/admin/upload', requireAdmin, upload.array('images', 8), (req, res) => {
    const files = (req.files as Express.Multer.File[]) || [];
    const urls = files.map((f) => `/uploads/${f.filename}`);
    res.json({ urls });
  });

  app.get('/api/admin/products', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json({ products: rows.map(mapProductRow) });
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    try {
      const body = req.body as Partial<Product>;
      if (!body.name?.trim() || !body.price || Number(body.price) <= 0) {
        res.status(400).json({ error: 'Product name and valid price are required.' });
        return;
      }

      let baseSlug = slugify(body.slug || body.name);
      if (!baseSlug) baseSlug = `tee-${Date.now()}`;
      const existingSlug = db.prepare('SELECT id FROM products WHERE slug = ?').get(baseSlug);
      if (existingSlug) baseSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

      const variants = Array.isArray(body.variants) ? body.variants : [];
      const totalStock = variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock || 0)), 0);

      const info = db
        .prepare(
          `INSERT INTO products (
            name, slug, description, category, price, discount_price,
            weight_kg, length_cm, breadth_cm, height_cm,
            sizes_json, colors_json, variants_json, total_stock, images_json,
            is_new_arrival, is_best_seller, is_enabled
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          body.name.trim(),
          baseSlug,
          body.description || '',
          body.category?.trim() || 'Essentials',
          Number(body.price),
          body.discount_price ? Number(body.discount_price) : null,
          Number(body.weight_kg || 0.35),
          Number(body.length_cm || 30),
          Number(body.breadth_cm || 24),
          Number(body.height_cm || 4),
          JSON.stringify(body.sizes || []),
          JSON.stringify(body.colors || []),
          JSON.stringify(variants),
          totalStock,
          JSON.stringify(body.images || []),
          body.is_new_arrival ? 1 : 0,
          body.is_best_seller ? 1 : 0,
          body.is_enabled === false ? 0 : 1
        );

      const created = mapProductRow(
        db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid) as Record<
          string,
          unknown
        >
      );
      res.status(201).json({ product: created });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create product' });
    }
  });

  app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
    try {
      const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const body = req.body as Partial<Product>;
      const variants = Array.isArray(body.variants)
        ? body.variants
        : (JSON.parse(String(existing.variants_json)) as ProductVariant[]);
      const totalStock = variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock || 0)), 0);

      db.prepare(
        `UPDATE products SET
          name = ?,
          description = ?,
          category = ?,
          price = ?,
          discount_price = ?,
          weight_kg = ?,
          length_cm = ?,
          breadth_cm = ?,
          height_cm = ?,
          sizes_json = ?,
          colors_json = ?,
          variants_json = ?,
          total_stock = ?,
          images_json = ?,
          is_new_arrival = ?,
          is_best_seller = ?,
          is_enabled = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        body.name?.trim() ?? existing.name,
        body.description ?? existing.description,
        body.category?.trim() ?? existing.category,
        body.price !== undefined ? Number(body.price) : existing.price,
        body.discount_price !== undefined
          ? body.discount_price
            ? Number(body.discount_price)
            : null
          : existing.discount_price,
        body.weight_kg !== undefined ? Number(body.weight_kg) : existing.weight_kg,
        body.length_cm !== undefined ? Number(body.length_cm) : existing.length_cm,
        body.breadth_cm !== undefined ? Number(body.breadth_cm) : existing.breadth_cm,
        body.height_cm !== undefined ? Number(body.height_cm) : existing.height_cm,
        body.sizes ? JSON.stringify(body.sizes) : existing.sizes_json,
        body.colors ? JSON.stringify(body.colors) : existing.colors_json,
        JSON.stringify(variants),
        totalStock,
        body.images ? JSON.stringify(body.images) : existing.images_json,
        body.is_new_arrival !== undefined ? (body.is_new_arrival ? 1 : 0) : existing.is_new_arrival,
        body.is_best_seller !== undefined ? (body.is_best_seller ? 1 : 0) : existing.is_best_seller,
        body.is_enabled !== undefined ? (body.is_enabled ? 1 : 0) : existing.is_enabled,
        req.params.id
      );

      const updated = mapProductRow(
        db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as Record<
          string,
          unknown
        >
      );
      res.json({ product: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update product' });
    }
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
    res.json({ deleted: true });
  });

  // Admin Orders & Prepaid-Only Shiprocket Fulfillment
  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json({ orders: rows.map(mapOrderRow) });
  });

  app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
    const { order_status } = req.body as {
      order_status?: Order['order_status'];
    };
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const order = mapOrderRow(row);
    if (order_status === 'cancelled' && order.order_status !== 'cancelled') {
      restoreInventoryOnCancel(order);
    } else if (order_status) {
      if (order_status !== 'pending' && order.payment_status !== 'paid') {
        res.status(400).json({ error: 'Unpaid orders cannot be moved to confirmed/shipped.' });
        return;
      }
      db.prepare(
        `UPDATE orders SET order_status = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(order_status, order.id);
    }
    const updated = mapOrderRow(
      db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>
    );
    res.json({ order: updated });
  });

  app.post('/api/admin/orders/:id/shiprocket/create', requireAdmin, async (req, res) => {
    try {
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = mapOrderRow(row);
      if (order.payment_status !== 'paid') {
        res.status(400).json({
          error: 'Only successfully paid Prepaid orders can be sent to Shiprocket.',
        });
        return;
      }
      const result = await createShiprocketOrder(order);
      const updated = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>
      );
      res.json({ order: updated, shiprocket: result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Shiprocket order error' });
    }
  });

  app.post('/api/admin/orders/:id/shiprocket/couriers', requireAdmin, async (req, res) => {
    try {
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = mapOrderRow(row);
      if (order.payment_status !== 'paid') {
        res.status(400).json({ error: 'Order payment has not been completed.' });
        return;
      }
      const totalWeight = order.items.reduce(
        (sum, item) => sum + (item.weight_kg || 0.35) * item.quantity,
        0
      );
      const sr = await checkCourierServiceability({
        delivery_postcode: order.pincode,
        weight: Math.max(0.2, totalWeight),
        declared_value: order.total_amount,
      });
      res.json(sr);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to fetch couriers' });
    }
  });

  app.post('/api/admin/orders/:id/shiprocket/awb', requireAdmin, async (req, res) => {
    try {
      const { courier_id } = req.body as { courier_id?: number };
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = mapOrderRow(row);
      if (order.payment_status !== 'paid') {
        res.status(400).json({ error: 'Cannot assign AWB to an unpaid order.' });
        return;
      }
      if (!order.shiprocket_shipment_id) {
        res.status(400).json({ error: 'Create the Shiprocket order first before assigning AWB.' });
        return;
      }
      const awb = await assignShiprocketAwb(order.id, order.shiprocket_shipment_id, courier_id);
      const updated = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>
      );
      res.json({ order: updated, awb });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'AWB assignment failed' });
    }
  });

  app.post('/api/admin/orders/:id/shiprocket/pickup', requireAdmin, async (req, res) => {
    try {
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = mapOrderRow(row);
      if (order.payment_status !== 'paid') {
        res.status(400).json({ error: 'Cannot schedule pickup for an unpaid order.' });
        return;
      }
      if (!order.shiprocket_shipment_id) {
        res.status(400).json({ error: 'Shipment ID is missing.' });
        return;
      }
      await scheduleShiprocketPickup(order.id, order.shiprocket_shipment_id);
      const updated = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>
      );
      res.json({ order: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Pickup scheduling failed' });
    }
  });

  app.post('/api/admin/orders/:id/shiprocket/label', requireAdmin, async (req, res) => {
    try {
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = mapOrderRow(row);
      if (!order.shiprocket_shipment_id) {
        res.status(400).json({ error: 'Shipment ID is missing.' });
        return;
      }
      const labelUrl = await generateShiprocketLabel(order.id, order.shiprocket_shipment_id);
      const updated = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>
      );
      res.json({ order: updated, label_url: labelUrl });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Label generation failed' });
    }
  });

  app.post('/api/admin/orders/:id/shiprocket/invoice', requireAdmin, async (req, res) => {
    try {
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = mapOrderRow(row);
      if (!order.shiprocket_order_id) {
        res.status(400).json({ error: 'Shiprocket order ID is missing.' });
        return;
      }
      const invoiceUrl = await generateShiprocketInvoice(order.id, order.shiprocket_order_id);
      const updated = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>
      );
      res.json({ order: updated, invoice_url: invoiceUrl });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invoice generation failed' });
    }
  });

  app.post('/api/admin/orders/:id/shiprocket/track', requireAdmin, async (req, res) => {
    try {
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = mapOrderRow(row);
      const tracking = await syncShiprocketTracking(order);
      const updated = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>
      );
      res.json({ order: updated, tracking });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Tracking sync failed' });
    }
  });

  app.post('/api/admin/orders/:id/shiprocket/cancel', requireAdmin, async (req, res) => {
    try {
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = mapOrderRow(row);
      if (order.shiprocket_order_id && isShiprocketConfigured()) {
        await cancelShiprocketOrder(order.shiprocket_order_id);
      }
      restoreInventoryOnCancel(order);
      const updated = mapOrderRow(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>
      );
      res.json({ order: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cancellation failed' });
    }
  });

  // Admin Returns
  app.get('/api/admin/returns', requireAdmin, (_req, res) => {
    const returns = db.prepare('SELECT * FROM return_requests ORDER BY created_at DESC').all();
    res.json({ returns });
  });

  app.patch('/api/admin/returns/:id', requireAdmin, (req, res) => {
    const { status, admin_notes } = req.body as { status?: string; admin_notes?: string };
    const existing = db.prepare('SELECT * FROM return_requests WHERE id = ?').get(req.params.id) as
      | { order_id: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Return request not found.' });
      return;
    }
    db.prepare(
      `UPDATE return_requests SET status = COALESCE(?, status), admin_notes = COALESCE(?, admin_notes), updated_at = datetime('now') WHERE id = ?`
    ).run(status || null, admin_notes ?? null, req.params.id);
    if (status === 'refunded') {
      db.prepare(
        `UPDATE orders SET order_status = 'returned', payment_status = 'refunded', updated_at = datetime('now') WHERE id = ?`
      ).run(existing.order_id);
    }
    const updated = db.prepare('SELECT * FROM return_requests WHERE id = ?').get(req.params.id);
    res.json({ return_request: updated });
  });

  // Admin Coupons
  app.get('/api/admin/coupons', requireAdmin, (_req, res) => {
    const coupons = db.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all();
    res.json({ coupons });
  });

  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    try {
      const { code, discount_type, discount_value, min_order_amount, max_discount, usage_limit, expires_at } =
        req.body as {
          code?: string;
          discount_type?: 'percent' | 'flat';
          discount_value?: number;
          min_order_amount?: number;
          max_discount?: number | null;
          usage_limit?: number | null;
          expires_at?: string | null;
        };
      if (!code?.trim() || !discount_value || discount_value <= 0) {
        res.status(400).json({ error: 'Coupon code and positive discount value are required.' });
        return;
      }
      const info = db
        .prepare(
          `INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_discount, usage_limit, expires_at, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
        )
        .run(
          code.trim().toUpperCase(),
          discount_type || 'percent',
          Number(discount_value),
          Number(min_order_amount || 0),
          max_discount ? Number(max_discount) : null,
          usage_limit ? Number(usage_limit) : null,
          expires_at || null
        );
      const coupon = db.prepare('SELECT * FROM coupons WHERE id = ?').get(info.lastInsertRowid);
      res.status(201).json({ coupon });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Coupon creation failed' });
    }
  });

  app.put('/api/admin/coupons/:id', requireAdmin, (req, res) => {
    const { is_active } = req.body as { is_active?: boolean };
    db.prepare('UPDATE coupons SET is_active = ? WHERE id = ?').run(is_active ? 1 : 0, req.params.id);
    const coupon = db.prepare('SELECT * FROM coupons WHERE id = ?').get(req.params.id);
    res.json({ coupon });
  });

  app.delete('/api/admin/coupons/:id', requireAdmin, (req, res) => {
    db.prepare('DELETE FROM coupons WHERE id = ?').run(req.params.id);
    res.json({ deleted: true });
  });

  // Admin Customers & Email Logs
  app.get('/api/admin/customers', requireAdmin, (_req, res) => {
    const customers = db
      .prepare(
        `SELECT
          customer_email as email,
          MAX(customer_name) as name,
          MAX(customer_phone) as phone,
          MAX(city) as city,
          MAX(state) as state,
          COUNT(*) as orders_count,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' AND order_status != 'cancelled' THEN total_amount ELSE 0 END), 0) as total_spent,
          MAX(created_at) as last_order_at
         FROM orders
         WHERE payment_status = 'paid'
         GROUP BY LOWER(customer_email)
         ORDER BY last_order_at DESC`
      )
      .all();
    const registeredUsers = db
      .prepare("SELECT id, name, email, phone, created_at FROM users WHERE role = 'customer' ORDER BY created_at DESC")
      .all();
    res.json({ customers, registered_users: registeredUsers });
  });

  app.get('/api/admin/email-logs', requireAdmin, (_req, res) => {
    const logs = db.prepare('SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 50').all();
    res.json({ logs });
  });

  // Admin Settings & Shiprocket Connection Test
  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    res.json({ settings: buildAdminSettings() });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const plainKeys = [
      'brand_name',
      'brand_tagline',
      'support_email',
      'support_phone',
      'store_address',
      'hero_title',
      'hero_subtitle',
      'hero_cta',
      'hero_image',
      'promo_image',
      'promo_banner_text',
      'free_shipping_threshold',
      'flat_shipping_rate',
      'pickup_pincode',
      'default_weight_kg',
      'default_length_cm',
      'default_breadth_cm',
      'default_height_cm',
      'razorpay_key_id',
      'shiprocket_email',
      'shiprocket_pickup_location',
      'shiprocket_channel_id',
      'smtp_host',
      'smtp_port',
      'smtp_user',
      'smtp_from',
    ];

    for (const key of plainKeys) {
      if (body[key] !== undefined) {
        setSetting(key, String(body[key]));
      }
    }

    const boolKeys = [
      'razorpay_enabled',
      'upi_enabled',
      'card_enabled',
      'netbanking_enabled',
      'wallet_enabled',
      'auto_shiprocket_on_confirm',
    ];
    for (const key of boolKeys) {
      if (body[key] !== undefined) {
        setSetting(key, body[key] ? '1' : '0');
      }
    }

    if (typeof body.shiprocket_password === 'string' && body.shiprocket_password.trim()) {
      setSetting('shiprocket_password_enc', encryptSecret(body.shiprocket_password.trim()));
      setSetting('shiprocket_token', '');
      setSetting('shiprocket_token_expires_at', '0');
    }
    if (typeof body.razorpay_key_secret === 'string' && body.razorpay_key_secret.trim()) {
      setSetting('razorpay_key_secret_enc', encryptSecret(body.razorpay_key_secret.trim()));
    }
    if (typeof body.smtp_pass === 'string' && body.smtp_pass.trim()) {
      setSetting('smtp_pass_enc', encryptSecret(body.smtp_pass.trim()));
    }

    res.json({ settings: buildAdminSettings() });
  });

  app.post('/api/admin/shiprocket/test', requireAdmin, async (_req, res) => {
    try {
      await getShiprocketToken(true);
      const pickups = await fetchPickupLocations();
      res.json({
        connected: true,
        pickup_locations: pickups.data?.shipping_address || [],
      });
    } catch (err) {
      res.status(400).json({
        connected: false,
        error: err instanceof Error ? err.message : 'Shiprocket connection test failed.',
      });
    }
  });

  // ==================== VITE / STATIC SERVING ====================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

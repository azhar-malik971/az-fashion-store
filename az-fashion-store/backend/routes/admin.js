'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const store = require('../services/store');
const { requireAdmin } = require('../middleware/auth');
const {
  wrap, httpError, clean, slugify, toArray, publicUser, publicProduct, publicOrder, cancelOrder,
} = require('../services/helpers');

const router = express.Router();
router.use(requireAdmin);

const ORDER_STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

router.get('/stats', wrap(async (req, res) => {
  const [orders, products, users] = await Promise.all([
    store.all('orders'), store.all('products'), store.all('users'),
  ]);
  const valid = orders.filter((o) => o.status !== 'cancelled');
  res.json({
    total_orders: orders.length,
    total_products: products.length,
    total_customers: users.filter((u) => u.role === 'customer').length,
    total_revenue: valid.reduce((s, o) => s + Number(o.total || 0), 0),
    pending_orders: orders.filter((o) => o.status === 'pending').length,
    completed_orders: orders.filter((o) => o.status === 'delivered').length,
    low_stock: products.filter((p) => p.status === 'active' && Number(p.stock) <= 5).map(publicProduct),
    recent_orders: [...orders].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 10).map(publicOrder),
  });
}));

// ---------- Products ----------
async function productPayload(body, existing) {
  const name = clean(body.name ?? (existing && existing.name), 150);
  if (!name) throw httpError(400, 'Product name is required.');
  const price = Number(body.price ?? (existing && existing.price));
  if (!Number.isFinite(price) || price <= 0) throw httpError(400, 'A valid price is required.');
  let salePrice = body.sale_price === undefined
    ? (existing ? existing.sale_price : null)
    : (body.sale_price === null || body.sale_price === '' ? null : Number(body.sale_price));
  if (salePrice != null && (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice >= price)) {
    throw httpError(400, 'Sale price must be lower than the regular price.');
  }
  const categories = await store.all('categories');
  const categorySlug = clean(body.category_slug ?? (existing && existing.category_slug), 80);
  const category = categories.find((c) => c.slug === categorySlug);
  const gender = clean(body.gender ?? (category && category.gender) ?? (existing && existing.gender), 20);
  if (!['men', 'women', 'kids'].includes(gender)) throw httpError(400, 'Gender must be men, women or kids.');
  const stock = body.stock === undefined ? Number(existing ? existing.stock : 0) : Number(body.stock);
  if (!Number.isInteger(stock) || stock < 0) throw httpError(400, 'Stock must be a non-negative whole number.');
  const images = body.images !== undefined ? toArray(body.images)
    : (body.image ? [clean(body.image, 500)] : (existing ? existing.images : []));
  const status = clean(body.status ?? (existing && existing.status) ?? 'active', 20);
  if (!['active', 'inactive'].includes(status)) throw httpError(400, 'Status must be active or inactive.');

  let slug = slugify(body.slug || name);
  const products = await store.all('products');
  if (products.some((p) => p.slug === slug && (!existing || p.id !== existing.id))) {
    slug = `${slug}-${crypto.randomBytes(3).toString('hex')}`;
  }
  return {
    slug, name,
    description: clean(body.description ?? (existing && existing.description) ?? '', 3000),
    category: category ? category.name : clean(body.category ?? (existing && existing.category) ?? '', 80),
    category_slug: categorySlug, gender, price, sale_price: salePrice,
    sizes: body.sizes !== undefined ? toArray(body.sizes) : (existing ? existing.sizes : []),
    colors: body.colors !== undefined ? toArray(body.colors) : (existing ? existing.colors : []),
    stock, sku: clean(body.sku ?? (existing && existing.sku) ?? '', 60) || `AZ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    status,
    is_new: body.is_new !== undefined ? !!body.is_new : !!(existing && existing.is_new),
    is_best_seller: body.is_best_seller !== undefined ? !!body.is_best_seller : !!(existing && existing.is_best_seller),
    rating: existing ? Number(existing.rating || 0) : 0,
    reviews_count: existing ? Number(existing.reviews_count || 0) : 0,
    sold_count: existing ? Number(existing.sold_count || 0) : 0,
    images,
  };
}

router.get('/products', wrap(async (req, res) => {
  const rows = await store.all('products');
  res.json(rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(publicProduct));
}));
router.post('/products', wrap(async (req, res) => {
  const created = await store.insert('products', await productPayload(req.body, null));
  res.status(201).json(publicProduct(created));
}));
router.put('/products/:id', wrap(async (req, res) => {
  const existing = await store.get('products', req.params.id);
  if (!existing) throw httpError(404, 'Product not found.');
  const updated = await store.update('products', existing.id, await productPayload(req.body, existing));
  res.json(publicProduct(updated));
}));
router.delete('/products/:id', wrap(async (req, res) => {
  if (!(await store.get('products', req.params.id))) throw httpError(404, 'Product not found.');
  await store.remove('products', req.params.id);
  res.json({ ok: true });
}));

// ---------- Image upload (Supabase Storage when configured, else backend/uploads) ----------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const okTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const okExt = /\.(jpe?g|png|webp|gif)$/i.test(file.originalname);
    if (okTypes.includes(file.mimetype) && okExt) return cb(null, true);
    return cb(httpError(400, 'Only JPG, PNG, WebP or GIF images are allowed.'));
  },
});
router.post('/upload', upload.single('image'), wrap(async (req, res) => {
  if (!req.file) throw httpError(400, 'No image file provided (field name: image).');
  const ext = path.extname(req.file.originalname).toLowerCase();
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;

  if (store.mode === 'supabase') {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'product-images';
    const { error } = await store.supabase.storage.from(bucket)
      .upload(filename, req.file.buffer, { contentType: req.file.mimetype });
    if (error) throw httpError(500, `Upload failed: ${error.message}`);
    const { data } = store.supabase.storage.from(bucket).getPublicUrl(filename);
    return res.json({ url: data.publicUrl });
  }

  const dir = path.join(__dirname, '..', 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, filename), req.file.buffer);
  return res.json({ url: `/uploads/${filename}` });
}));

// ---------- Categories ----------
router.get('/categories', wrap(async (req, res) => res.json(await store.all('categories'))));
function categoryPayload(body, existing) {
  const name = clean(body.name ?? (existing && existing.name), 80);
  const gender = clean(body.gender ?? (existing && existing.gender), 20);
  if (!name) throw httpError(400, 'Category name is required.');
  if (!['men', 'women', 'kids'].includes(gender)) throw httpError(400, 'Gender must be men, women or kids.');
  return { name, slug: slugify(body.slug || `${gender}-${name}`), gender };
}
router.post('/categories', wrap(async (req, res) => {
  const data = categoryPayload(req.body, null);
  const existing = await store.find('categories', (c) => c.slug === data.slug);
  if (existing.length) throw httpError(409, 'A category with this slug already exists.');
  res.status(201).json(await store.insert('categories', data));
}));
router.put('/categories/:id', wrap(async (req, res) => {
  const existing = await store.get('categories', req.params.id);
  if (!existing) throw httpError(404, 'Category not found.');
  res.json(await store.update('categories', existing.id, categoryPayload(req.body, existing)));
}));
router.delete('/categories/:id', wrap(async (req, res) => {
  if (!(await store.get('categories', req.params.id))) throw httpError(404, 'Category not found.');
  await store.remove('categories', req.params.id);
  res.json({ ok: true });
}));

// ---------- Orders ----------
router.get('/orders', wrap(async (req, res) => {
  let rows = await store.all('orders');
  if (req.query.status) rows = rows.filter((o) => o.status === req.query.status);
  if (req.query.search) {
    const q = String(req.query.search).toLowerCase();
    rows = rows.filter((o) => [o.order_number, o.customer_name, o.phone, o.email, o.city]
      .some((f) => String(f || '').toLowerCase().includes(q)));
  }
  res.json(rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(publicOrder));
}));
router.get('/orders/:id', wrap(async (req, res) => {
  const order = await store.get('orders', req.params.id);
  if (!order) throw httpError(404, 'Order not found.');
  res.json(publicOrder(order));
}));
router.put('/orders/:id/status', wrap(async (req, res) => {
  const order = await store.get('orders', req.params.id);
  if (!order) throw httpError(404, 'Order not found.');
  const status = clean(req.body.status, 20);
  if (!ORDER_STATUSES.includes(status)) throw httpError(400, `Status must be one of: ${ORDER_STATUSES.join(', ')}.`);
  if (status === 'cancelled') return res.json(await cancelOrder(order));
  if (order.status === 'cancelled') throw httpError(400, 'Cancelled orders cannot be reopened.');
  return res.json(publicOrder(await store.update('orders', order.id, { status })));
}));
router.post('/orders/:id/cancel', wrap(async (req, res) => {
  const order = await store.get('orders', req.params.id);
  if (!order) throw httpError(404, 'Order not found.');
  res.json(await cancelOrder(order));
}));

// ---------- Customers ----------
router.get('/customers', wrap(async (req, res) => {
  const users = await store.find('users', (u) => u.role === 'customer');
  res.json(users.map(publicUser));
}));
router.get('/customers/:id', wrap(async (req, res) => {
  const user = await store.get('users', req.params.id);
  if (!user) throw httpError(404, 'Customer not found.');
  const orders = await store.find('orders', (o) => o.user_id === user.id);
  res.json({ customer: publicUser(user), orders: orders.map(publicOrder) });
}));

// ---------- Inventory ----------
router.get('/inventory', wrap(async (req, res) => {
  const products = await store.all('products');
  const logs = await store.all('inventory_logs');
  res.json({
    products: products.map((p) => ({
      id: p.id, name: p.name, sku: p.sku, stock: Number(p.stock), sold_count: Number(p.sold_count || 0),
      status: p.status, low_stock: Number(p.stock) <= 5,
    })),
    logs: logs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 100),
  });
}));
router.put('/inventory/:productId', wrap(async (req, res) => {
  const product = await store.get('products', req.params.productId);
  if (!product) throw httpError(404, 'Product not found.');
  const stock = Number(req.body.stock);
  if (!Number.isInteger(stock) || stock < 0) throw httpError(400, 'Stock must be a non-negative whole number.');
  const updated = await store.update('products', product.id, { stock });
  await store.insert('inventory_logs', {
    product_id: product.id, product_name: product.name,
    change: stock - Number(product.stock), reason: 'admin adjustment', stock_after: stock,
  });
  res.json(publicProduct(updated));
}));

// ---------- Reports ----------
router.get('/reports', wrap(async (req, res) => {
  const orders = (await store.all('orders')).filter((o) => o.status !== 'cancelled');
  const allOrders = await store.all('orders');
  const group = (keyFn) => {
    const map = {};
    for (const o of orders) {
      const key = keyFn(o);
      map[key] = map[key] || { date: key, revenue: 0, orders: 0 };
      map[key].revenue += Number(o.total || 0);
      map[key].orders += 1;
    }
    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  };
  const products = await store.all('products');
  const counts = {};
  for (const s of ORDER_STATUSES) counts[s] = allOrders.filter((o) => o.status === s).length;
  res.json({
    daily: group((o) => String(o.created_at).slice(0, 10)),
    monthly: group((o) => String(o.created_at).slice(0, 7)),
    best_sellers: [...products].sort((a, b) => Number(b.sold_count || 0) - Number(a.sold_count || 0))
      .slice(0, 10).map(publicProduct),
    order_status_counts: counts,
    total_revenue: orders.reduce((s, o) => s + Number(o.total || 0), 0),
  });
}));

// ---------- Inquiries / reviews / settings ----------
router.get('/inquiries', wrap(async (req, res) => {
  const rows = await store.all('inquiries');
  res.json(rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
}));
router.put('/inquiries/:id', wrap(async (req, res) => {
  const inquiry = await store.get('inquiries', req.params.id);
  if (!inquiry) throw httpError(404, 'Inquiry not found.');
  const status = clean(req.body.status, 20);
  if (!['new', 'read', 'replied', 'closed'].includes(status)) throw httpError(400, 'Invalid inquiry status.');
  res.json(await store.update('inquiries', inquiry.id, { status }));
}));

router.get('/reviews', wrap(async (req, res) => {
  const rows = await store.all('reviews');
  res.json(rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
}));
router.put('/reviews/:id', wrap(async (req, res) => {
  const review = await store.get('reviews', req.params.id);
  if (!review) throw httpError(404, 'Review not found.');
  const status = clean(req.body.status, 20);
  if (!['approved', 'rejected', 'pending'].includes(status)) throw httpError(400, 'Status must be approved or rejected.');
  res.json(await store.update('reviews', review.id, { status }));
}));
router.delete('/reviews/:id', wrap(async (req, res) => {
  if (!(await store.get('reviews', req.params.id))) throw httpError(404, 'Review not found.');
  await store.remove('reviews', req.params.id);
  res.json({ ok: true });
}));

router.get('/settings', wrap(async (req, res) => res.json(await store.getSettings())));
router.put('/settings', wrap(async (req, res) => {
  const patch = {};
  for (const field of ['store_name', 'whatsapp_number', 'contact_email', 'contact_phone', 'address']) {
    if (req.body[field] !== undefined) patch[field] = clean(req.body[field], 200);
  }
  for (const field of ['delivery_fee', 'free_delivery_threshold']) {
    if (req.body[field] !== undefined) {
      const value = Number(req.body[field]);
      if (!Number.isFinite(value) || value < 0) throw httpError(400, `${field} must be a non-negative number.`);
      patch[field] = value;
    }
  }
  res.json(await store.updateSettings(patch));
}));

module.exports = router;

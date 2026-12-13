'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const store = require('../services/store');
const { optionalAuth, requireAuth } = require('../middleware/auth');
const {
  wrap, httpError, clean, isEmail, isPhone, publicProduct, publicOrder,
  effectivePrice, createOrder,
} = require('../services/helpers');
const { sendMail } = require('../services/mailer');

const router = express.Router();
const sensitiveLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests, please try again later.' } });

router.get('/health', wrap(async (req, res) => {
  const settings = await store.getSettings();
  res.json({ ok: true, mode: store.mode, store: settings.store_name });
}));

router.get('/settings', wrap(async (req, res) => {
  const s = await store.getSettings();
  res.json({
    store_name: s.store_name, whatsapp_number: s.whatsapp_number,
    delivery_fee: Number(s.delivery_fee), free_delivery_threshold: Number(s.free_delivery_threshold),
    contact_email: s.contact_email, contact_phone: s.contact_phone, address: s.address,
  });
}));

router.get('/categories', wrap(async (req, res) => {
  const rows = await store.all('categories');
  res.json(rows.map(({ id, name, slug, gender }) => ({ id, name, slug, gender })));
}));

router.get('/products', wrap(async (req, res) => {
  const { search, gender, category, minPrice, maxPrice, size, color, sort, sale, limit } = req.query;
  let rows = (await store.all('products')).filter((p) => p.status === 'active');
  if (search) {
    const q = String(search).toLowerCase();
    rows = rows.filter((p) => [p.name, p.description, p.category, p.sku, p.gender]
      .some((f) => String(f || '').toLowerCase().includes(q)));
  }
  if (gender) rows = rows.filter((p) => p.gender === gender);
  if (category) rows = rows.filter((p) => p.category_slug === category);
  if (minPrice !== undefined && minPrice !== '') rows = rows.filter((p) => effectivePrice(p) >= Number(minPrice));
  if (maxPrice !== undefined && maxPrice !== '') rows = rows.filter((p) => effectivePrice(p) <= Number(maxPrice));
  if (size) rows = rows.filter((p) => (p.sizes || []).includes(size));
  if (color) rows = rows.filter((p) => (p.colors || []).some((c) => c.toLowerCase() === String(color).toLowerCase()));
  if (sale === 'true') rows = rows.filter((p) => p.sale_price != null && Number(p.sale_price) < Number(p.price));
  if (req.query.new === 'true') rows = rows.filter((p) => p.is_new);
  if (req.query.best === 'true') rows = rows.filter((p) => p.is_best_seller);

  const by = {
    newest: (a, b) => new Date(b.created_at) - new Date(a.created_at),
    price_asc: (a, b) => effectivePrice(a) - effectivePrice(b),
    price_desc: (a, b) => effectivePrice(b) - effectivePrice(a),
    popular: (a, b) => Number(b.sold_count || 0) - Number(a.sold_count || 0),
  };
  rows.sort(by[sort] || by.newest);
  const cap = Math.min(Math.max(parseInt(limit, 10) || rows.length, 1), 200);
  res.json(rows.slice(0, cap).map(publicProduct));
}));

router.get('/products/:slugOrId', wrap(async (req, res) => {
  const products = await store.all('products');
  const product = products.find((p) => p.slug === req.params.slugOrId || String(p.id) === req.params.slugOrId);
  if (!product || product.status !== 'active') throw httpError(404, 'Product not found.');
  const related = products
    .filter((p) => p.id !== product.id && p.status === 'active'
      && (p.category_slug === product.category_slug || p.gender === product.gender))
    .sort((a, b) => Number(b.sold_count || 0) - Number(a.sold_count || 0))
    .slice(0, 4).map(publicProduct);
  const reviews = (await store.find('reviews', (r) => r.product_id === product.id && r.status === 'approved'))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json({ product: publicProduct(product), related, reviews });
}));

router.post('/products/:id/reviews', requireAuth, sensitiveLimit, wrap(async (req, res) => {
  const product = await store.get('products', req.params.id);
  if (!product) throw httpError(404, 'Product not found.');
  const rating = Number(req.body.rating);
  const comment = clean(req.body.comment, 1000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw httpError(400, 'Rating must be between 1 and 5.');
  if (!comment) throw httpError(400, 'Please write a review.');
  const orders = await store.find('orders', (o) => o.user_id === req.user.id
    && ['confirmed', 'shipped', 'delivered'].includes(o.status)
    && (o.items || []).some((i) => i.product_id === product.id));
  const review = await store.insert('reviews', {
    product_id: product.id, user_id: req.user.id,
    user_name: req.user.full_name || 'Customer', rating, comment,
    verified_purchase: orders.length > 0, status: 'approved',
  });
  const approved = await store.find('reviews', (r) => r.product_id === product.id && r.status === 'approved');
  await store.update('products', product.id, {
    reviews_count: approved.length,
    rating: Math.round((approved.reduce((s, r) => s + r.rating, 0) / approved.length) * 10) / 10,
  });
  res.status(201).json(review);
}));

router.post('/contact', sensitiveLimit, wrap(async (req, res) => {
  const name = clean(req.body.name, 100);
  const email = clean(req.body.email, 150).toLowerCase();
  const phone = clean(req.body.phone, 30);
  const subject = clean(req.body.subject, 150);
  const message = clean(req.body.message, 2000);
  if (!name || !isEmail(email) || !subject || !message) {
    throw httpError(400, 'Please fill in name, a valid email, subject and message.');
  }
  if (phone && !isPhone(phone)) throw httpError(400, 'Please enter a valid phone number.');
  await store.insert('inquiries', { name, email, phone, subject, message, status: 'new' });
  const settings = await store.getSettings();
  sendMail({
    to: settings.contact_email, subject: `Contact form: ${subject}`,
    text: `From ${name} <${email}> ${phone}\n\n${message}`,
  }).catch((e) => console.error('[mailer]', e.message));
  res.json({ ok: true });
}));

router.post('/newsletter', sensitiveLimit, wrap(async (req, res) => {
  const email = clean(req.body.email, 150).toLowerCase();
  if (!isEmail(email)) throw httpError(400, 'Please enter a valid email address.');
  const existing = await store.find('newsletter', (n) => n.email === email);
  if (!existing.length) await store.insert('newsletter', { email });
  res.json({ ok: true });
}));

router.post('/orders', optionalAuth, sensitiveLimit, wrap(async (req, res) => {
  const c = req.body.customer || {};
  const customer = {
    full_name: clean(c.full_name, 100), phone: clean(c.phone, 30),
    email: clean(c.email, 150).toLowerCase(), address: clean(c.address, 300),
    city: clean(c.city, 80), postal_code: clean(c.postal_code, 20), notes: clean(c.notes, 500),
  };
  if (!customer.full_name || !isPhone(customer.phone) || !customer.address || !customer.city) {
    throw httpError(400, 'Please provide full name, a valid phone, delivery address and city.');
  }
  if (customer.email && !isEmail(customer.email)) throw httpError(400, 'Please enter a valid email address.');
  const paymentMethod = clean(req.body.payment_method, 20) || 'cod';
  if (!['cod', 'whatsapp', 'online'].includes(paymentMethod)) throw httpError(400, 'Invalid payment method.');
  const result = await createOrder({
    customer, items: req.body.items, paymentMethod,
    idempotencyKey: clean(req.body.idempotency_key, 100) || null,
    userId: req.user ? req.user.id : null,
  });
  res.status(result.duplicate ? 200 : 201).json({ order: result.order, whatsapp_url: result.whatsapp_url });
}));

router.get('/orders/track/:orderNumber', wrap(async (req, res) => {
  const phone = clean(req.query.phone, 30);
  if (!phone) throw httpError(400, 'Phone number is required to track an order.');
  const order = (await store.find('orders', (o) => o.order_number === req.params.orderNumber))[0];
  const digits = (v) => String(v || '').replace(/\D/g, '');
  if (!order || digits(order.phone) !== digits(phone)) throw httpError(404, 'Order not found. Check the order number and phone.');
  res.json(publicOrder(order));
}));

module.exports = router;

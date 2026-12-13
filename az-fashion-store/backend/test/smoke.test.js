'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Isolated temp DB so tests never pollute backend/data/db.json
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'az-fashion-test-'));
process.env.DB_PATH = path.join(tmpDir, 'db.json');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
delete process.env.PAYMENT_PROVIDER;

const app = require('../app');

let server;
let base;
before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function req(method, url, { body, token } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

let customerToken;
let adminToken;
let product;
let orderId;

test('health reports local mode', async () => {
  const { status, data } = await req('GET', '/health');
  assert.equal(status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.mode, 'local');
  assert.equal(data.store, 'AZ Fashion Store');
});

test('products list, filter, search, sort', async () => {
  const all = await req('GET', '/products');
  assert.equal(all.status, 200);
  assert.equal(all.data.length, 18);
  product = all.data.find((p) => p.slug === 'classic-white-t-shirt');
  assert.ok(product);
  assert.equal(product.sale_price, 1999);

  const men = await req('GET', '/products?gender=men');
  assert.ok(men.data.length >= 6 && men.data.every((p) => p.gender === 'men'));

  const cat = await req('GET', '/products?category=women-dresses');
  assert.ok(cat.data.length >= 2 && cat.data.every((p) => p.category_slug === 'women-dresses'));

  const search = await req('GET', '/products?search=hoodie');
  assert.ok(search.data.some((p) => p.slug === 'essential-pullover-hoodie'));

  const sale = await req('GET', '/products?sale=true');
  assert.ok(sale.data.every((p) => p.sale_price != null));

  const priced = await req('GET', '/products?minPrice=1000&maxPrice=2500&sort=price_asc');
  assert.ok(priced.data.every((p) => (p.sale_price ?? p.price) <= 2500));

  const cats = await req('GET', '/categories');
  assert.equal(cats.data.length, 14);
});

test('product detail with related + reviews', async () => {
  const { status, data } = await req('GET', '/products/classic-white-t-shirt');
  assert.equal(status, 200);
  assert.equal(data.product.slug, 'classic-white-t-shirt');
  assert.ok(Array.isArray(data.related) && data.related.length > 0);
  assert.ok(Array.isArray(data.reviews));
  const missing = await req('GET', '/products/nope');
  assert.equal(missing.status, 404);
});

test('register, login, me', async () => {
  const email = `buyer-${Date.now()}@example.com`;
  const reg = await req('POST', '/auth/register', {
    body: { full_name: 'Test Buyer', email, password: 'Password@123', phone: '+923001111111' },
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.data.token);
  assert.equal(reg.data.user.role, 'customer');
  customerToken = reg.data.token;

  const dup = await req('POST', '/auth/register', {
    body: { full_name: 'Test Buyer', email, password: 'Password@123' },
  });
  assert.equal(dup.status, 409);

  const login = await req('POST', '/auth/login', { body: { email, password: 'Password@123' } });
  assert.equal(login.status, 200);
  customerToken = login.data.token;

  const bad = await req('POST', '/auth/login', { body: { email, password: 'wrong-password' } });
  assert.equal(bad.status, 401);

  const me = await req('GET', '/auth/me', { token: customerToken });
  assert.equal(me.data.email, email);
  const anon = await req('GET', '/auth/me');
  assert.equal(anon.status, 401);
});

test('order creation: server re-prices, stock decremented, idempotent', async () => {
  const beforeStock = product.stock;
  const payload = {
    customer: {
      full_name: 'Test Buyer', phone: '+923001111111', email: 'buyer@example.com',
      address: 'House 2, Street 3', city: 'Lahore', postal_code: '54000',
    },
    // Tampered prices must be ignored by the server:
    items: [{ product_id: product.id, size: 'M', color: 'White', quantity: 2, unit_price: 1, price: 1 }],
    payment_method: 'cod',
    idempotency_key: 'test-order-key-1',
  };
  const { status, data } = await req('POST', '/orders', { body: payload, token: customerToken });
  assert.equal(status, 201);
  assert.match(data.order.order_number, /^AZ-\d{4}-\d{6}$/);
  assert.equal(data.order.items[0].unit_price, 1999); // sale price from DB, not Rs 1
  assert.equal(data.order.subtotal, 2499 * 2);
  assert.equal(data.order.discount, 500 * 2);
  assert.equal(data.order.delivery_fee, 250); // 3998 < 5000 threshold
  assert.equal(data.order.total, 3998 + 250);
  assert.ok(data.whatsapp_url.startsWith('https://wa.me/'));
  assert.ok(decodeURIComponent(data.whatsapp_url).includes(data.order.order_number));
  orderId = data.order.id;

  const after1 = await req('GET', '/products/classic-white-t-shirt');
  assert.equal(after1.data.product.stock, beforeStock - 2);

  // Duplicate submission with same idempotency key returns same order, no double stock hit
  const dup = await req('POST', '/orders', { body: payload, token: customerToken });
  assert.equal(dup.status, 200);
  assert.equal(dup.data.order.id, orderId);
  const after2 = await req('GET', '/products/classic-white-t-shirt');
  assert.equal(after2.data.product.stock, beforeStock - 2);

  // Invalid size / stock validation
  const badSize = await req('POST', '/orders', {
    body: { ...payload, idempotency_key: 'k2', items: [{ product_id: product.id, size: 'XXXL', color: 'White', quantity: 1 }] },
  });
  assert.equal(badSize.status, 400);

  // Online payment not configured -> clear rejection, no fake success
  const online = await req('POST', '/orders', {
    body: { ...payload, idempotency_key: 'k3', payment_method: 'online' },
  });
  assert.equal(online.status, 400);
  assert.match(online.data.error, /not configured/i);

  // Guest tracking requires matching phone
  const track = await req('GET', `/orders/track/${data.order.order_number}?phone=${encodeURIComponent('+923001111111')}`);
  assert.equal(track.status, 200);
  const wrongPhone = await req('GET', `/orders/track/${data.order.order_number}?phone=03009999999`);
  assert.equal(wrongPhone.status, 404);
});

test('customer cannot see another customer order', async () => {
  const other = await req('POST', '/auth/register', {
    body: { full_name: 'Other Person', email: `other-${Date.now()}@example.com`, password: 'Password@123' },
  });
  const res = await req('GET', `/orders/mine/${orderId}`, { token: other.data.token });
  assert.equal(res.status, 404);
  const mine = await req('GET', '/orders/mine', { token: customerToken });
  assert.ok(mine.data.some((o) => o.id === orderId));
});

test('wishlist add/list/remove', async () => {
  const add = await req('POST', '/wishlist', { body: { product_id: product.id }, token: customerToken });
  assert.equal(add.status, 200);
  const list = await req('GET', '/wishlist', { token: customerToken });
  assert.ok(list.data.some((p) => p.id === product.id));
  const del = await req('DELETE', `/wishlist/${product.id}`, { token: customerToken });
  assert.equal(del.status, 200);
  const afterDel = await req('GET', '/wishlist', { token: customerToken });
  assert.ok(!afterDel.data.some((p) => p.id === product.id));
});

test('contact + newsletter validation', async () => {
  const ok = await req('POST', '/contact', {
    body: { name: 'Ali', email: 'ali@example.com', phone: '+923001234567', subject: 'Size query', message: 'Is M available?' },
  });
  assert.equal(ok.status, 200);
  const bad = await req('POST', '/contact', { body: { name: 'Ali', email: 'not-an-email', subject: 'x', message: 'y' } });
  assert.equal(bad.status, 400);
  const news = await req('POST', '/newsletter', { body: { email: 'news@example.com' } });
  assert.equal(news.status, 200);
});

test('unauthorized admin access is rejected', async () => {
  const asCustomer = await req('GET', '/admin/stats', { token: customerToken });
  assert.equal(asCustomer.status, 403);
  const anon = await req('GET', '/admin/stats');
  assert.equal(anon.status, 401);
});

test('admin login, stats, create product, order status update', async () => {
  const login = await req('POST', '/auth/login', {
    body: { email: 'admin@azfashion.pk', password: 'Admin@123' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'admin');
  adminToken = login.data.token;

  const stats = await req('GET', '/admin/stats', { token: adminToken });
  assert.equal(stats.status, 200);
  assert.ok(stats.data.total_orders >= 1);
  assert.ok(stats.data.total_revenue > 0);
  assert.ok(Array.isArray(stats.data.low_stock));

  const created = await req('POST', '/admin/products', {
    token: adminToken,
    body: {
      name: 'Test Kurta', description: 'A test product', category_slug: 'men-shirts',
      price: 5999, sale_price: 4999, sizes: ['S', 'M', 'L'], colors: ['Beige'],
      stock: 15, sku: 'AZ-TEST-001', images: ['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab'],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.slug, 'test-kurta');
  assert.equal(created.data.gender, 'men');

  const status = await req('PUT', `/admin/orders/${orderId}/status`, {
    token: adminToken, body: { status: 'confirmed' },
  });
  assert.equal(status.status, 200);
  assert.equal(status.data.status, 'confirmed');

  const reports = await req('GET', '/admin/reports', { token: adminToken });
  assert.equal(reports.status, 200);
  assert.ok(reports.data.best_sellers.length > 0);

  const inquiries = await req('GET', '/admin/inquiries', { token: adminToken });
  assert.ok(inquiries.data.length >= 1);
});

test('seed customer account works', async () => {
  const login = await req('POST', '/auth/login', {
    body: { email: 'customer@azfashion.pk', password: 'Customer@123' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'customer');
});

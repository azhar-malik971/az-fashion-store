'use strict';
const crypto = require('crypto');
const store = require('./store');
const { sendMail } = require('./mailer');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

// ---------- Validation / sanitisation ----------
const clean = (v, max = 500) => (typeof v === 'string' ? v.trim().replace(/[<>]/g, '').slice(0, max) : '');
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ''));
const isPhone = (v) => /^[+\d][\d\s-]{6,19}$/.test(String(v || '').trim());
const slugify = (v) => clean(v, 120).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const toArray = (v) => {
  if (Array.isArray(v)) return v.map((x) => clean(String(x), 60)).filter(Boolean);
  if (typeof v === 'string') return v.split(',').map((x) => x.trim()).filter(Boolean);
  return [];
};
const money = (n) => Math.round(Number(n) * 100) / 100;

// ---------- Public shapes (never leak password hashes / reset tokens) ----------
function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, full_name: u.full_name || '', email: u.email, phone: u.phone || '',
    address: u.address || '', city: u.city || '', postal_code: u.postal_code || '',
    role: u.role || 'customer',
  };
}
function publicProduct(p) {
  return {
    id: p.id, slug: p.slug, name: p.name, description: p.description || '',
    category: p.category || '', category_slug: p.category_slug || '', gender: p.gender,
    price: Number(p.price), sale_price: p.sale_price == null ? null : Number(p.sale_price),
    sizes: p.sizes || [], colors: p.colors || [], stock: Number(p.stock || 0),
    sku: p.sku || '', status: p.status || 'active',
    is_new: !!p.is_new, is_best_seller: !!p.is_best_seller,
    rating: Number(p.rating || 0), reviews_count: Number(p.reviews_count || 0),
    sold_count: Number(p.sold_count || 0), images: p.images || [], created_at: p.created_at,
  };
}
function publicOrder(o) {
  const { idempotency_key, ...rest } = o;
  return rest;
}
const effectivePrice = (p) => (p.sale_price != null ? Number(p.sale_price) : Number(p.price));

// ---------- WhatsApp ----------
function whatsappUrl(settings, order) {
  const number = String(settings.whatsapp_number || '').replace(/[\s-]/g, '').replace(/^\+/, '');
  const lines = [
    `Assalam-o-Alaikum ${settings.store_name}! I want to place an order.`,
    `Order Reference: ${order.order_number}`,
    `Name: ${order.customer_name}`,
    `Phone: ${order.phone}`,
    '',
    'Items:',
    ...order.items.map((i) => `- ${i.name} | Size: ${i.size || '-'} | Color: ${i.color || '-'} | Qty: ${i.quantity} | Rs ${i.line_total}`),
    '',
    `Subtotal: Rs ${order.subtotal}`,
    `Discount: Rs ${order.discount}`,
    `Delivery: Rs ${order.delivery_fee}`,
    `Total Amount: Rs ${order.total}`,
    `Delivery Address: ${order.address}, ${order.city} ${order.postal_code || ''}`.trim(),
  ];
  return `https://wa.me/${number}?text=${encodeURIComponent(lines.join('\n'))}`;
}

// ---------- Orders (server-side pricing — client prices are NEVER trusted) ----------
async function createOrder({ customer, items, paymentMethod, idempotencyKey, userId }) {
  if (idempotencyKey) {
    const existing = (await store.find('orders', (o) => o.idempotency_key === idempotencyKey))[0];
    if (existing) {
      const settings = await store.getSettings();
      return { order: publicOrder(existing), whatsapp_url: whatsappUrl(settings, existing), duplicate: true };
    }
  }
  if (paymentMethod === 'online' && !process.env.PAYMENT_PROVIDER) {
    throw httpError(400, 'Online payment is not configured yet. Please choose Cash on Delivery or WhatsApp order.');
  }
  if (!Array.isArray(items) || items.length === 0) throw httpError(400, 'Cart is empty.');
  if (items.length > 50) throw httpError(400, 'Too many items in one order.');

  const products = await store.all('products');
  const lines = [];
  const stockChanges = [];
  for (const item of items) {
    const product = products.find((p) => String(p.id) === String(item.product_id) || p.slug === item.product_id);
    if (!product || product.status !== 'active') throw httpError(400, `Product not available: ${item.product_id}`);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw httpError(400, `Invalid quantity for ${product.name}.`);
    }
    const size = clean(item.size, 30);
    const color = clean(item.color, 40);
    if ((product.sizes || []).length && !product.sizes.includes(size)) {
      throw httpError(400, `Please select a valid size for ${product.name}.`);
    }
    if ((product.colors || []).length && !product.colors.includes(color)) {
      throw httpError(400, `Please select a valid color for ${product.name}.`);
    }
    // Aggregate demand if the same product appears twice.
    const prior = stockChanges.find((s) => s.product.id === product.id);
    const totalQty = quantity + (prior ? prior.quantity : 0);
    if (totalQty > Number(product.stock || 0)) {
      throw httpError(400, `Only ${product.stock} left in stock for ${product.name}.`);
    }
    if (prior) prior.quantity = totalQty;
    else stockChanges.push({ product, quantity });
    const unit = effectivePrice(product);
    lines.push({
      product_id: product.id, name: product.name,
      image: (product.images || [])[0] || '', size, color, quantity,
      unit_price: unit, line_total: money(unit * quantity),
      _regular: Number(product.price),
    });
  }

  const settings = await store.getSettings();
  const subtotal = money(lines.reduce((s, l) => s + l._regular * l.quantity, 0));
  const discount = money(lines.reduce((s, l) => s + (l._regular - l.unit_price) * l.quantity, 0));
  const afterDiscount = subtotal - discount;
  const deliveryFee = afterDiscount >= Number(settings.free_delivery_threshold) ? 0 : Number(settings.delivery_fee);
  const total = money(afterDiscount + deliveryFee);

  const year = new Date().getFullYear();
  let orderNumber;
  const existingNumbers = new Set((await store.all('orders')).map((o) => o.order_number));
  do {
    orderNumber = `AZ-${year}-${String(crypto.randomInt(0, 1000000)).padStart(6, '0')}`;
  } while (existingNumbers.has(orderNumber));

  const order = await store.insert('orders', {
    order_number: orderNumber,
    user_id: userId || null,
    customer_name: customer.full_name, phone: customer.phone, email: customer.email || '',
    address: customer.address, city: customer.city, postal_code: customer.postal_code || '',
    notes: customer.notes || '',
    payment_method: paymentMethod, status: 'pending',
    subtotal, discount, delivery_fee: deliveryFee, total,
    items: lines.map(({ _regular, ...l }) => l),
    idempotency_key: idempotencyKey || null,
  });

  // Decrement stock + inventory log only after the order row exists.
  for (const { product, quantity } of stockChanges) {
    await store.update('products', product.id, {
      stock: Number(product.stock) - quantity,
      sold_count: Number(product.sold_count || 0) + quantity,
    });
    await store.insert('inventory_logs', {
      product_id: product.id, product_name: product.name,
      change: -quantity, reason: `order ${orderNumber}`, stock_after: Number(product.stock) - quantity,
    });
  }

  if (paymentMethod === 'online') {
    await store.insert('payments', {
      order_id: order.id, provider: process.env.PAYMENT_PROVIDER,
      amount: total, status: 'pending', method: 'online',
    });
  }

  if (order.email) {
    sendMail({
      to: order.email,
      subject: `Order confirmed — ${orderNumber} | ${settings.store_name}`,
      text: `Thank you ${order.customer_name}! Your order ${orderNumber} totalling Rs ${total} has been received and is pending confirmation.`,
    }).catch((e) => console.error('[mailer]', e.message));
  }

  return { order: publicOrder(order), whatsapp_url: whatsappUrl(settings, order), duplicate: false };
}

async function cancelOrder(order) {
  if (order.status === 'cancelled') throw httpError(400, 'Order is already cancelled.');
  if (order.status === 'delivered') throw httpError(400, 'Delivered orders cannot be cancelled.');
  const updated = await store.update('orders', order.id, { status: 'cancelled' });
  for (const item of order.items || []) {
    const product = await store.get('products', item.product_id);
    if (!product) continue;
    const stock = Number(product.stock || 0) + item.quantity;
    await store.update('products', product.id, {
      stock, sold_count: Math.max(0, Number(product.sold_count || 0) - item.quantity),
    });
    await store.insert('inventory_logs', {
      product_id: product.id, product_name: product.name,
      change: item.quantity, reason: `cancel ${order.order_number}`, stock_after: stock,
    });
  }
  return publicOrder(updated);
}

module.exports = {
  wrap, httpError, clean, isEmail, isPhone, slugify, toArray, money,
  publicUser, publicProduct, publicOrder, effectivePrice, whatsappUrl,
  createOrder, cancelOrder,
};

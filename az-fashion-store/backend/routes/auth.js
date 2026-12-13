'use strict';
const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const store = require('../services/store');
const { signToken, requireAuth } = require('../middleware/auth');
const { hashPassword, verifyPassword } = require('../services/password');
const {
  wrap, httpError, clean, isEmail, publicUser, publicProduct, publicOrder, cancelOrder,
} = require('../services/helpers');
const { sendMail } = require('../services/mailer');

const router = express.Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts, please try again later.' } });

async function findUserByEmail(email) {
  return (await store.find('users', (u) => String(u.email).toLowerCase() === email))[0] || null;
}

router.post('/auth/register', authLimit, wrap(async (req, res) => {
  const full_name = clean(req.body.full_name, 100);
  const email = clean(req.body.email, 150).toLowerCase();
  const phone = clean(req.body.phone, 30);
  const password = String(req.body.password || '');
  if (!full_name || !isEmail(email)) throw httpError(400, 'Please provide your name and a valid email.');
  if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters.');
  if (await findUserByEmail(email)) throw httpError(409, 'An account with this email already exists.');

  if (store.mode === 'supabase') {
    const { data, error } = await store.supabase.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name },
    });
    if (error) throw httpError(400, error.message);
    // Role is forced to customer server-side — public registration can never create an admin.
    const profile = await store.insert('users', {
      id: data.user.id, full_name, email, phone, address: '', city: '', postal_code: '', role: 'customer',
    });
    const { data: session, error: signInError } = await store.supabase.auth.signInWithPassword({ email, password });
    if (signInError) throw httpError(400, signInError.message);
    return res.status(201).json({ token: session.session.access_token, user: publicUser(profile) });
  }

  const user = await store.insert('users', {
    full_name, email, phone, address: '', city: '', postal_code: '',
    role: 'customer', password_hash: hashPassword(password),
  });
  return res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

router.post('/auth/login', authLimit, wrap(async (req, res) => {
  const email = clean(req.body.email, 150).toLowerCase();
  const password = String(req.body.password || '');
  if (!isEmail(email) || !password) throw httpError(400, 'Please provide email and password.');

  if (store.mode === 'supabase') {
    const { data, error } = await store.supabase.auth.signInWithPassword({ email, password });
    if (error) throw httpError(401, 'Invalid email or password.');
    const profile = await store.get('users', data.user.id);
    return res.json({
      token: data.session.access_token,
      user: publicUser(profile || { id: data.user.id, email, role: 'customer' }),
    });
  }

  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw httpError(401, 'Invalid email or password.');
  }
  return res.json({ token: signToken(user), user: publicUser(user) });
}));

router.post('/auth/forgot', authLimit, wrap(async (req, res) => {
  const email = clean(req.body.email, 150).toLowerCase();
  if (!isEmail(email)) throw httpError(400, 'Please enter a valid email address.');
  const message = 'If an account exists for this email, password reset instructions have been sent.';

  if (store.mode === 'supabase') {
    await store.supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${(process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]}/reset-password`,
    });
    return res.json({ ok: true, message });
  }

  const user = await findUserByEmail(email);
  let resetToken;
  if (user) {
    resetToken = crypto.randomBytes(24).toString('hex');
    await store.update('users', user.id, {
      reset_token_hash: crypto.createHash('sha256').update(resetToken).digest('hex'),
      reset_expires: Date.now() + 60 * 60 * 1000,
    });
    sendMail({
      to: email, subject: 'Reset your AZ Fashion Store password',
      text: `Use this token within 1 hour to reset your password: ${resetToken}`,
    }).catch((e) => console.error('[mailer]', e.message));
  }
  const body = { ok: true, message };
  // Dev convenience only — never expose reset tokens in production.
  if (process.env.NODE_ENV !== 'production' && resetToken) body.reset_token = resetToken;
  return res.json(body);
}));

router.post('/auth/reset', authLimit, wrap(async (req, res) => {
  const email = clean(req.body.email, 150).toLowerCase();
  const token = String(req.body.token || '');
  const password = String(req.body.password || '');
  if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters.');
  if (store.mode === 'supabase') {
    throw httpError(400, 'In Supabase mode, use the password-reset link sent to your email.');
  }
  const user = await findUserByEmail(email);
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  if (!user || user.reset_token_hash !== hash || !user.reset_expires || user.reset_expires < Date.now()) {
    throw httpError(400, 'Invalid or expired reset token.');
  }
  await store.update('users', user.id, {
    password_hash: hashPassword(password), reset_token_hash: null, reset_expires: null,
  });
  return res.json({ ok: true });
}));

router.get('/auth/me', requireAuth, wrap(async (req, res) => res.json(publicUser(req.user))));

router.put('/auth/me', requireAuth, wrap(async (req, res) => {
  // Whitelist only — customers can never change their own role/email here.
  const patch = {};
  for (const field of ['full_name', 'phone', 'address', 'city', 'postal_code']) {
    if (req.body[field] !== undefined) patch[field] = clean(req.body[field], 300);
  }
  if (store.mode === 'supabase') {
    const existing = await store.get('users', req.user.id);
    const updated = existing
      ? await store.update('users', req.user.id, patch)
      : await store.insert('users', { id: req.user.id, email: req.user.email, role: 'customer', ...patch });
    return res.json(publicUser(updated));
  }
  const updated = await store.update('users', req.user.id, patch);
  return res.json(publicUser(updated));
}));

router.post('/auth/change-password', requireAuth, authLimit, wrap(async (req, res) => {
  const current = String(req.body.current_password || '');
  const next = String(req.body.new_password || '');
  if (next.length < 8) throw httpError(400, 'New password must be at least 8 characters.');
  if (store.mode === 'supabase') {
    const { error } = await store.supabase.auth.signInWithPassword({ email: req.user.email, password: current });
    if (error) throw httpError(401, 'Current password is incorrect.');
    const { error: updateError } = await store.supabase.auth.admin.updateUserById(req.user.id, { password: next });
    if (updateError) throw httpError(400, updateError.message);
    return res.json({ ok: true });
  }
  if (!verifyPassword(current, req.user.password_hash)) throw httpError(401, 'Current password is incorrect.');
  await store.update('users', req.user.id, { password_hash: hashPassword(next) });
  return res.json({ ok: true });
}));

// ---------- Customer orders (own only) ----------
router.get('/orders/mine', requireAuth, wrap(async (req, res) => {
  const rows = await store.find('orders', (o) => o.user_id === req.user.id);
  res.json(rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(publicOrder));
}));

async function ownOrder(req) {
  const order = await store.get('orders', req.params.id);
  if (!order || order.user_id !== req.user.id) throw httpError(404, 'Order not found.');
  return order;
}
router.get('/orders/mine/:id', requireAuth, wrap(async (req, res) => res.json(publicOrder(await ownOrder(req)))));
router.post('/orders/mine/:id/cancel', requireAuth, wrap(async (req, res) => {
  const order = await ownOrder(req);
  if (!['pending', 'confirmed'].includes(order.status)) {
    throw httpError(400, 'Only pending or confirmed orders can be cancelled.');
  }
  res.json(await cancelOrder(order));
}));

// ---------- Wishlist ----------
router.get('/wishlist', requireAuth, wrap(async (req, res) => {
  const items = await store.find('wishlist', (w) => w.user_id === req.user.id);
  const products = await store.all('products');
  res.json(items
    .map((w) => products.find((p) => p.id === w.product_id))
    .filter(Boolean).map(publicProduct));
}));
router.post('/wishlist', requireAuth, wrap(async (req, res) => {
  const product = await store.get('products', req.body.product_id);
  if (!product) throw httpError(404, 'Product not found.');
  const existing = await store.find('wishlist', (w) => w.user_id === req.user.id && w.product_id === product.id);
  if (!existing.length) await store.insert('wishlist', { user_id: req.user.id, product_id: product.id });
  res.json({ ok: true });
}));
router.delete('/wishlist/:productId', requireAuth, wrap(async (req, res) => {
  const items = await store.find('wishlist', (w) => w.user_id === req.user.id && w.product_id === req.params.productId);
  for (const item of items) await store.remove('wishlist', item.id);
  res.json({ ok: true });
}));

// ---------- Saved addresses (own only) ----------
function addressPayload(body) {
  const data = {
    label: clean(body.label, 50) || 'Home', full_name: clean(body.full_name, 100),
    phone: clean(body.phone, 30), address: clean(body.address, 300),
    city: clean(body.city, 80), postal_code: clean(body.postal_code, 20),
    is_default: !!body.is_default,
  };
  if (!data.full_name || !data.phone || !data.address || !data.city) {
    throw httpError(400, 'Please provide full name, phone, address and city.');
  }
  return data;
}
router.get('/addresses', requireAuth, wrap(async (req, res) => {
  res.json(await store.find('addresses', (a) => a.user_id === req.user.id));
}));
router.post('/addresses', requireAuth, wrap(async (req, res) => {
  const created = await store.insert('addresses', { user_id: req.user.id, ...addressPayload(req.body) });
  res.status(201).json(created);
}));
async function ownAddress(req) {
  const address = await store.get('addresses', req.params.id);
  if (!address || address.user_id !== req.user.id) throw httpError(404, 'Address not found.');
  return address;
}
router.put('/addresses/:id', requireAuth, wrap(async (req, res) => {
  await ownAddress(req);
  res.json(await store.update('addresses', req.params.id, addressPayload(req.body)));
}));
router.delete('/addresses/:id', requireAuth, wrap(async (req, res) => {
  await ownAddress(req);
  await store.remove('addresses', req.params.id);
  res.json({ ok: true });
}));

module.exports = router;

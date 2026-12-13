'use strict';
const jwt = require('jsonwebtoken');
const store = require('../services/store');
const { httpError } = require('../services/helpers');

const JWT_SECRET = process.env.JWT_SECRET || 'az-fashion-dev-secret-change-in-production';
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production' && store.mode === 'local') {
  console.warn('[security] JWT_SECRET is not set — set a long random secret in production.');
}

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
}

/** Resolve the Bearer token to a user row, or null. Throws 401 on a bad token. */
async function resolveUser(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  if (store.mode === 'supabase') {
    const { data, error } = await store.supabase.auth.getUser(token);
    if (error || !data.user) throw httpError(401, 'Invalid or expired token.');
    const profile = await store.get('users', data.user.id);
    // Role always comes from the server-side profile, never from the client.
    return profile || { id: data.user.id, email: data.user.email, full_name: '', role: 'customer' };
  }

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    throw httpError(401, 'Invalid or expired token.');
  }
  const user = await store.get('users', payload.sub);
  if (!user) throw httpError(401, 'Account no longer exists.');
  return user;
}

/** Attach req.user when a valid token is present; anonymous requests pass. */
async function optionalAuth(req, res, next) {
  try {
    req.user = await resolveUser(req);
    next();
  } catch (e) {
    next(e);
  }
}

async function requireAuth(req, res, next) {
  try {
    req.user = await resolveUser(req);
    if (!req.user) throw httpError(401, 'Please log in to continue.');
    next();
  } catch (e) {
    next(e);
  }
}

/** Server-side role check — hiding admin UI buttons is never the security. */
async function requireAdmin(req, res, next) {
  try {
    req.user = await resolveUser(req);
    if (!req.user) throw httpError(401, 'Please log in to continue.');
    if (req.user.role !== 'admin') throw httpError(403, 'Admin access required.');
    next();
  } catch (e) {
    next(e);
  }
}

module.exports = { signToken, optionalAuth, requireAuth, requireAdmin };

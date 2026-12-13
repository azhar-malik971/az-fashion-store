'use strict';
require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const store = require('./services/store');
const { wrap, publicProduct } = require('./services/helpers');

const app = express();
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Locally uploaded product images (Supabase Storage is used in production mode).
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api', require('./routes/public'));
app.use('/api', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin'));

// ---------- SEO helpers ----------
app.get('/robots.txt', (req, res) => {
  const base = allowedOrigins[0] || '';
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`);
});
app.get('/sitemap.xml', wrap(async (req, res) => {
  const base = (allowedOrigins[0] || 'http://localhost:5173').replace(/\/$/, '');
  const staticPaths = ['/', '/shop', '/men', '/women', '/kids', '/new-arrivals', '/sale', '/about', '/contact'];
  const products = (await store.all('products')).filter((p) => p.status === 'active');
  const urls = [
    ...staticPaths.map((p) => `${base}${p}`),
    ...products.map((p) => `${base}/product/${p.slug}`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')
    + '\n</urlset>\n';
  res.type('application/xml').send(xml);
}));

app.get('/', (req, res) => res.json({ ok: true, store: 'AZ Fashion Store API', mode: store.mode, docs: '/api/health' }));

// 404 JSON for unknown API routes
app.use('/api', (req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

// Safe error handler — never leak stack traces to clients.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Image is too large (max 5 MB).' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err);
  return res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : err.message });
});

module.exports = app;

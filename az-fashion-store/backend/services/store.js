'use strict';
/**
 * Data layer abstraction.
 *
 * - Supabase mode (production): when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *   are set, all reads/writes go to Supabase PostgreSQL using the service-role
 *   client (server-only; the key is never sent to the frontend). User tokens
 *   are verified with supabase.auth.getUser and roles come from `profiles`.
 *
 *   The database schema (database/schema.sql) is NORMALISED, while the rest
 *   of the backend works with the denormalised API-contract shapes. This file
 *   is the translation layer between the two, in Supabase mode only:
 *     products.category / category_slug  <-> products.category_id + categories
 *     products.images[]                  <-> product_images rows (sort_order)
 *     orders.items[]                     <-> order_items rows
 *     wishlist.user_id                   <-> wishlists(user_id) + wishlist_items
 *     users.password_hash / reset tokens ->  stripped (Supabase Auth owns
 *                                            passwords; profiles has no such
 *                                            columns)
 *     inventory_logs.change / free-text reason
 *                                        <-> change_qty + reason CHECK enum
 *                                            ('order','cancel','restock',
 *                                            'adjustment','return') + reference
 *   Every Supabase insert/update is filtered through a per-table column
 *   whitelist taken from schema.sql, so unknown keys never reach PostgREST,
 *   and numeric columns (returned by PostgREST as strings) are coerced back
 *   to Numbers in composed rows.
 *
 * - Local mode (development/testing): a JSON file (backend/data/db.json,
 *   override with DB_PATH or DATA_DIR) seeded on first run from data/seed.js.
 *   Fully functional so the whole store can be developed/tested without
 *   Supabase credentials. /api/health reports which mode is active.
 *   Local-mode behaviour is unchanged by the Supabase translation layer.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { buildSeed } = require('../data/seed');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const mode = SUPABASE_URL && SUPABASE_KEY ? 'supabase' : 'local';

let supabase = null;
if (mode === 'supabase') {
  // Required lazily so local mode has zero Supabase coupling at runtime.
  const { createClient } = require('@supabase/supabase-js'); // eslint-disable-line global-require
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// Collection name -> Supabase table name
const TABLES = {
  users: 'profiles',
  categories: 'categories',
  products: 'products',
  orders: 'orders',
  reviews: 'reviews',
  addresses: 'addresses',
  wishlist: 'wishlist_items',
  inquiries: 'contact_inquiries',
  newsletter: 'newsletter_subscribers',
  inventory_logs: 'inventory_logs',
  payments: 'payments',
};

// ---------- Local JSON store ----------
const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, '..', 'data'), 'db.json');

let db = null;
function loadLocal() {
  if (db) return db;
  if (fs.existsSync(dbPath)) {
    db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  } else {
    db = buildSeed();
    saveLocal();
  }
  return db;
}
function saveLocal() {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const tmp = `${dbPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, dbPath);
}

// ============================================================================
// Supabase translation layer (schema.sql is normalised; see header comment)
// ============================================================================

// Column whitelists per collection, copied from database/schema.sql.
// Anything not listed here is dropped before it can reach PostgREST.
const COLUMNS = {
  users: ['id', 'full_name', 'email', 'phone', 'address', 'city', 'postal_code',
    'role', 'created_at', 'updated_at'],
  categories: ['id', 'name', 'slug', 'gender', 'image_url', 'sort_order',
    'is_active', 'created_at', 'updated_at'],
  products: ['id', 'category_id', 'gender', 'slug', 'name', 'description',
    'price', 'sale_price', 'sizes', 'colors', 'stock', 'sku', 'status',
    'is_new', 'is_best_seller', 'rating', 'reviews_count', 'sold_count',
    'created_at', 'updated_at'],
  orders: ['id', 'order_number', 'user_id', 'customer_name', 'phone', 'email',
    'address', 'city', 'postal_code', 'notes', 'payment_method', 'status',
    'subtotal', 'discount', 'delivery_fee', 'total', 'idempotency_key',
    'created_at', 'updated_at'],
  reviews: ['id', 'product_id', 'user_id', 'user_name', 'rating', 'comment',
    'verified_purchase', 'status', 'created_at', 'updated_at'],
  addresses: ['id', 'user_id', 'label', 'full_name', 'phone', 'address', 'city',
    'postal_code', 'is_default', 'created_at', 'updated_at'],
  inquiries: ['id', 'name', 'email', 'phone', 'subject', 'message', 'status',
    'created_at', 'updated_at'],
  newsletter: ['id', 'email', 'is_active', 'created_at', 'updated_at'],
  inventory_logs: ['id', 'product_id', 'change_qty', 'stock_after', 'reason',
    'reference', 'created_by', 'created_at', 'updated_at'],
  payments: ['id', 'order_id', 'method', 'provider', 'provider_ref', 'amount',
    'status', 'created_at', 'updated_at'],
};
const SETTINGS_COLUMNS = ['store_name', 'logo_url', 'whatsapp_number',
  'contact_email', 'contact_phone', 'address', 'delivery_fee',
  'free_delivery_threshold', 'return_policy', 'privacy_policy', 'terms'];

const pick = (obj, columns) => {
  const out = {};
  for (const col of columns) {
    if (obj && obj[col] !== undefined) out[col] = obj[col];
  }
  return out;
};
const num = (v) => (v == null ? v : Number(v));
const dbError = (error) => new Error(`Database error: ${error.message}`);

// Fetch every row of a table, paging past PostgREST's default 1000-row cap.
async function fetchAll(table, orderBy = 'created_at') {
  const pageSize = 1000;
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from(table).select('*')
      .order(orderBy, { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw dbError(error);
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
}

// ----- products: category_id + product_images  ->  category/category_slug/images[]
function composeProduct(row, categoriesById, imagesByProduct) {
  const category = row.category_id ? categoriesById.get(row.category_id) : null;
  const images = (imagesByProduct.get(row.id) || [])
    .slice()
    .sort((a, b) => (a.sort_order - b.sort_order)
      || String(a.created_at).localeCompare(String(b.created_at)))
    .map((img) => img.url);
  return {
    ...row,
    category: category ? category.name : '',
    category_slug: category ? category.slug : '',
    price: num(row.price),
    sale_price: row.sale_price == null ? null : num(row.sale_price),
    rating: num(row.rating),
    stock: num(row.stock),
    reviews_count: num(row.reviews_count),
    sold_count: num(row.sold_count),
    sizes: row.sizes || [],
    colors: row.colors || [],
    images,
  };
}

async function allProductsSupabase() {
  const [products, categories, images] = await Promise.all([
    fetchAll('products'),
    fetchAll('categories', 'sort_order'),
    fetchAll('product_images', 'sort_order'),
  ]);
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const imagesByProduct = new Map();
  for (const img of images) {
    if (!imagesByProduct.has(img.product_id)) imagesByProduct.set(img.product_id, []);
    imagesByProduct.get(img.product_id).push(img);
  }
  return products.map((p) => composeProduct(p, categoriesById, imagesByProduct));
}

// Resolve category_slug / category name from the contract shape to a
// categories.id. Returns undefined when the payload says nothing about the
// category (partial update — leave category_id untouched), null when it
// explicitly clears / cannot match a category.
async function resolveCategoryId(obj) {
  if (obj.category_id !== undefined) return obj.category_id || null;
  if (obj.category_slug === undefined && obj.category === undefined) return undefined;
  const slug = String(obj.category_slug || '').trim();
  const name = String(obj.category || '').trim();
  if (!slug && !name) return null;
  const categories = await fetchAll('categories', 'sort_order');
  const match = (slug && categories.find((c) => c.slug === slug))
    || (name && categories.find((c) => c.name.toLowerCase() === name.toLowerCase()
      && (!obj.gender || c.gender === obj.gender)))
    || (name && categories.find((c) => c.name.toLowerCase() === name.toLowerCase()));
  return match ? match.id : null;
}

// Replace a product's product_images rows with the contract images[] array.
async function replaceProductImages(productId, images, altText) {
  const { error: deleteError } = await supabase
    .from('product_images').delete().eq('product_id', productId);
  if (deleteError) throw dbError(deleteError);
  const urls = (Array.isArray(images) ? images : [])
    .map((u) => String(u || '').trim()).filter(Boolean);
  if (!urls.length) return;
  const { error } = await supabase.from('product_images').insert(
    urls.map((url, i) => ({
      product_id: productId, url, alt_text: altText || '', sort_order: i,
    })),
  );
  if (error) throw dbError(error);
}

// ----- orders: order_items rows  ->  items[]
function composeOrder(row, itemsByOrder) {
  const items = (itemsByOrder.get(row.id) || [])
    .slice()
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .map((item) => ({
      product_id: item.product_id,
      name: item.name,
      image: item.image || '',
      size: item.size || '',
      color: item.color || '',
      quantity: num(item.quantity),
      unit_price: num(item.unit_price),
      line_total: num(item.line_total),
    }));
  return {
    ...row,
    subtotal: num(row.subtotal),
    discount: num(row.discount),
    delivery_fee: num(row.delivery_fee),
    total: num(row.total),
    items,
  };
}

async function allOrdersSupabase() {
  const [orders, items] = await Promise.all([fetchAll('orders'), fetchAll('order_items')]);
  const itemsByOrder = new Map();
  for (const item of items) {
    if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
    itemsByOrder.get(item.order_id).push(item);
  }
  return orders.map((o) => composeOrder(o, itemsByOrder));
}

// ----- wishlist: wishlists(user_id) + wishlist_items  ->  {user_id, product_id}
async function allWishlistSupabase() {
  const [items, wishlists] = await Promise.all([
    fetchAll('wishlist_items'), fetchAll('wishlists'),
  ]);
  const userByWishlist = new Map(wishlists.map((w) => [w.id, w.user_id]));
  return items.map((item) => ({ ...item, user_id: userByWishlist.get(item.wishlist_id) || null }));
}

async function getOrCreateWishlistId(userId) {
  const { data, error } = await supabase
    .from('wishlists').select('id').eq('user_id', userId).maybeSingle();
  if (error) throw dbError(error);
  if (data) return data.id;
  const { data: created, error: insertError } = await supabase
    .from('wishlists').insert({ user_id: userId }).select('id').single();
  if (!insertError) return created.id;
  // Lost a race with a concurrent insert (unique user_id) — re-read.
  const { data: retry, error: retryError } = await supabase
    .from('wishlists').select('id').eq('user_id', userId).maybeSingle();
  if (retryError || !retry) throw dbError(insertError);
  return retry.id;
}

// ----- value mapping for CHECK-constrained / renamed fields -----
const INVENTORY_REASONS = ['order', 'cancel', 'restock', 'adjustment', 'return'];

// Backend sends {change, product_name, reason: "order AZ-2026-000001" |
// "cancel AZ-..." | "admin adjustment"}. Schema wants change_qty, a reason
// from the CHECK enum, and the order number in `reference`.
function mapInventoryLog(obj) {
  const row = pick(obj, COLUMNS.inventory_logs);
  if (row.change_qty === undefined && obj.change !== undefined) {
    row.change_qty = Number(obj.change);
  }
  if (obj.reason === undefined) {
    if (row.stock_after !== undefined) row.stock_after = Number(row.stock_after);
    return row;
  }
  const rawReason = String(obj.reason || '').trim();
  const [head, ...rest] = rawReason.split(/\s+/);
  if (INVENTORY_REASONS.includes(head.toLowerCase())) {
    row.reason = head.toLowerCase();
    if (!row.reference && rest.length) row.reference = rest.join(' ');
  } else if (/adjust/i.test(rawReason)) {
    row.reason = 'adjustment';
  } else if (/restock/i.test(rawReason)) {
    row.reason = 'restock';
  } else if (/return/i.test(rawReason)) {
    row.reason = 'return';
  } else if (/cancel/i.test(rawReason)) {
    row.reason = 'cancel';
  } else if (/order/i.test(rawReason)) {
    row.reason = 'order';
  } else {
    row.reason = 'adjustment';
    if (!row.reference && rawReason) row.reference = rawReason;
  }
  if (row.stock_after !== undefined) row.stock_after = Number(row.stock_after);
  return row;
}

function mapRow(collection, obj) {
  switch (collection) {
    case 'inventory_logs':
      return mapInventoryLog(obj);
    case 'users': {
      // password_hash / reset_token_hash / reset_expires are dropped by the
      // whitelist — Supabase Auth owns passwords.
      const row = pick(obj, COLUMNS.users);
      if (row.role !== undefined && !['customer', 'admin'].includes(row.role)) {
        row.role = 'customer';
      }
      return row;
    }
    case 'orders': {
      const row = pick(obj, COLUMNS.orders); // items[] is not a column
      if (obj.user_id !== undefined && !row.user_id) row.user_id = null;
      if (row.payment_method !== undefined
        && !['cod', 'whatsapp', 'online'].includes(row.payment_method)) {
        row.payment_method = 'cod';
      }
      if (row.status !== undefined
        && !['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'].includes(row.status)) {
        row.status = 'pending';
      }
      return row;
    }
    case 'payments': {
      const row = pick(obj, COLUMNS.payments);
      if (row.provider_ref === undefined
        && (obj.transaction_id !== undefined || obj.reference !== undefined)) {
        row.provider_ref = obj.transaction_id || obj.reference || null;
      }
      if (row.method !== undefined && !['cod', 'whatsapp', 'online'].includes(row.method)) {
        row.method = 'online';
      }
      if (row.status !== undefined
        && !['pending', 'paid', 'failed', 'refunded'].includes(row.status)) {
        row.status = 'pending';
      }
      if (row.amount !== undefined) row.amount = Number(row.amount);
      return row;
    }
    case 'reviews': {
      const row = pick(obj, COLUMNS.reviews);
      if (row.rating !== undefined) {
        row.rating = Math.min(5, Math.max(1, Math.round(Number(row.rating) || 0)));
      }
      if (row.status !== undefined
        && !['pending', 'approved', 'rejected'].includes(row.status)) {
        row.status = 'pending';
      }
      return row;
    }
    case 'inquiries': {
      const row = pick(obj, COLUMNS.inquiries);
      if (row.status !== undefined
        && !['new', 'read', 'replied', 'closed'].includes(row.status)) {
        row.status = 'new';
      }
      return row;
    }
    default:
      return pick(obj, COLUMNS[collection] || []);
  }
}

async function allSupabase(collection) {
  switch (collection) {
    case 'products':
      return allProductsSupabase();
    case 'orders':
      return allOrdersSupabase();
    case 'wishlist':
      return allWishlistSupabase();
    case 'categories':
      return fetchAll('categories', 'sort_order');
    case 'inventory_logs': {
      const [logs, products] = await Promise.all([
        fetchAll('inventory_logs'), fetchAll('products'),
      ]);
      const nameById = new Map(products.map((p) => [p.id, p.name]));
      // Keep the local-mode aliases the admin UI/log shape already uses.
      return logs.map((log) => ({
        ...log,
        change: log.change_qty,
        product_name: nameById.get(log.product_id) || '',
      }));
    }
    case 'payments': {
      const rows = await fetchAll('payments');
      return rows.map((row) => ({ ...row, amount: num(row.amount) }));
    }
    default:
      return fetchAll(TABLES[collection]);
  }
}

async function insertSupabase(collection, obj) {
  const row = { id: obj.id || crypto.randomUUID(), created_at: obj.created_at || new Date().toISOString(), ...obj };

  if (collection === 'products') {
    const categoryId = await resolveCategoryId(row);
    const data = pick(row, COLUMNS.products);
    if (categoryId !== undefined) data.category_id = categoryId;
    const { data: created, error } = await supabase
      .from('products').insert(data).select().single();
    if (error) throw dbError(error);
    if (row.images !== undefined) {
      await replaceProductImages(created.id, row.images, created.name);
    }
    return (await allProductsSupabase()).find((p) => p.id === created.id);
  }

  if (collection === 'orders') {
    const items = Array.isArray(row.items) ? row.items : [];
    const { data: created, error } = await supabase
      .from('orders').insert(mapRow('orders', row)).select().single();
    if (error) throw dbError(error);
    if (items.length) {
      const { error: itemsError } = await supabase.from('order_items').insert(
        items.map((item) => ({
          order_id: created.id,
          product_id: item.product_id || null,
          name: item.name,
          image: item.image || null,
          size: item.size || null,
          color: item.color || null,
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          line_total: Number(item.line_total),
        })),
      );
      if (itemsError) {
        // Best-effort rollback so a failed checkout leaves no orphan order.
        await supabase.from('orders').delete().eq('id', created.id);
        throw dbError(itemsError);
      }
    }
    return (await allOrdersSupabase()).find((o) => o.id === created.id);
  }

  if (collection === 'wishlist') {
    const wishlistId = await getOrCreateWishlistId(row.user_id);
    const { data: created, error } = await supabase
      .from('wishlist_items')
      .insert({ id: row.id, wishlist_id: wishlistId, product_id: row.product_id })
      .select().single();
    if (error) {
      // unique(wishlist_id, product_id): already wishlisted — return existing.
      const { data: existing } = await supabase
        .from('wishlist_items').select('*')
        .eq('wishlist_id', wishlistId).eq('product_id', row.product_id).maybeSingle();
      if (!existing) throw dbError(error);
      return { ...existing, user_id: row.user_id };
    }
    return { ...created, user_id: row.user_id };
  }

  if (collection === 'users') {
    // handle_new_user() may already have created the profile row when the
    // Supabase Auth user was created, so upsert on id instead of inserting.
    const data = mapRow('users', row);
    delete data.created_at;
    const { data: saved, error } = await supabase
      .from('profiles').upsert(data, { onConflict: 'id' }).select().single();
    if (error) throw dbError(error);
    return saved;
  }

  if (collection === 'reviews') {
    // unique(product_id, user_id): re-reviewing updates the existing review.
    const data = mapRow('reviews', row);
    delete data.created_at;
    const { data: saved, error } = await supabase
      .from('reviews')
      .upsert(data, { onConflict: 'product_id,user_id' })
      .select().single();
    if (error) throw dbError(error);
    return saved;
  }

  if (collection === 'newsletter') {
    const { data: created, error } = await supabase
      .from('newsletter_subscribers')
      .upsert({ email: row.email, is_active: row.is_active !== false },
        { onConflict: 'email', ignoreDuplicates: true })
      .select().maybeSingle();
    if (error) throw dbError(error);
    if (created) return created;
    const { data: existing, error: readError } = await supabase
      .from('newsletter_subscribers').select('*').eq('email', row.email).maybeSingle();
    if (readError) throw dbError(readError);
    return existing;
  }

  const { data, error } = await supabase
    .from(TABLES[collection]).insert(mapRow(collection, row)).select().single();
  if (error) throw dbError(error);
  return data;
}

async function updateSupabase(collection, id, patch) {
  if (collection === 'products') {
    const categoryId = await resolveCategoryId(patch);
    const data = pick(patch, COLUMNS.products);
    delete data.id;
    delete data.created_at;
    if (categoryId !== undefined) data.category_id = categoryId;
    let updated = null;
    if (Object.keys(data).length) {
      const { data: row, error } = await supabase
        .from('products').update(data).eq('id', id).select().maybeSingle();
      if (error) throw dbError(error);
      updated = row;
    } else {
      const { data: row, error } = await supabase
        .from('products').select('*').eq('id', id).maybeSingle();
      if (error) throw dbError(error);
      updated = row;
    }
    if (!updated) return null;
    // Only touch images when the payload actually carries them, so partial
    // updates (stock/sold_count/rating) never wipe the gallery.
    if (patch.images !== undefined) {
      await replaceProductImages(id, patch.images, updated.name);
    }
    return (await allProductsSupabase()).find((p) => String(p.id) === String(id)) || null;
  }

  if (collection === 'wishlist') {
    const data = {};
    if (patch.product_id !== undefined) data.product_id = patch.product_id;
    if (patch.user_id !== undefined) {
      data.wishlist_id = await getOrCreateWishlistId(patch.user_id);
    }
    if (!Object.keys(data).length) {
      return (await allWishlistSupabase()).find((w) => String(w.id) === String(id)) || null;
    }
    const { data: updated, error } = await supabase
      .from('wishlist_items').update(data).eq('id', id).select().maybeSingle();
    if (error) throw dbError(error);
    if (!updated) return null;
    return (await allWishlistSupabase()).find((w) => String(w.id) === String(id)) || null;
  }

  const data = mapRow(collection, patch);
  delete data.id;
  delete data.created_at;
  if (!Object.keys(data).length) {
    // e.g. a users update carrying only password_hash/reset fields in
    // Supabase mode: nothing to write, return the current row.
    const rows = await allSupabase(collection);
    return rows.find((r) => String(r.id) === String(id)) || null;
  }
  const { data: updated, error } = await supabase
    .from(TABLES[collection]).update(data).eq('id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!updated) return null;
  if (collection === 'orders') {
    // Return the composed order (with items[]), like local mode does.
    return (await allOrdersSupabase()).find((o) => String(o.id) === String(id)) || null;
  }
  if (collection === 'payments') return { ...updated, amount: num(updated.amount) };
  if (collection === 'inventory_logs') return { ...updated, change: updated.change_qty };
  return updated;
}

async function removeSupabase(collection, id) {
  // wishlist: id is the wishlist_items.id (routes resolve it via find()).
  // products/orders: product_images / order_items cascade via FK.
  const { data, error } = await supabase
    .from(TABLES[collection]).delete().eq('id', id).select('id');
  if (error) throw dbError(error);
  return Boolean(data && data.length);
}

// ---------- Generic collection API (async in both modes) ----------
async function all(collection) {
  if (mode === 'local') return [...loadLocal()[collection]];
  return allSupabase(collection);
}

async function get(collection, id) {
  const rows = await all(collection);
  return rows.find((r) => String(r.id) === String(id)) || null;
}

async function find(collection, predicate) {
  const rows = await all(collection);
  return rows.filter(predicate);
}

async function insert(collection, obj) {
  const row = { id: obj.id || crypto.randomUUID(), created_at: obj.created_at || new Date().toISOString(), ...obj };
  if (mode === 'local') {
    loadLocal()[collection].push(row);
    saveLocal();
    return row;
  }
  return insertSupabase(collection, obj);
}

async function update(collection, id, patch) {
  if (mode === 'local') {
    const row = loadLocal()[collection].find((r) => String(r.id) === String(id));
    if (!row) return null;
    Object.assign(row, patch);
    saveLocal();
    return row;
  }
  return updateSupabase(collection, id, patch);
}

async function remove(collection, id) {
  if (mode === 'local') {
    const rows = loadLocal()[collection];
    const idx = rows.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return false;
    rows.splice(idx, 1);
    saveLocal();
    return true;
  }
  return removeSupabase(collection, id);
}

const DEFAULT_SETTINGS = {
  store_name: 'AZ Fashion Store',
  whatsapp_number: process.env.STORE_WHATSAPP || '+923436373966',
  delivery_fee: 250,
  free_delivery_threshold: 5000,
  contact_email: 'support@azfashion.pk',
  contact_phone: '+923436373966',
  address: 'Pakistan',
};

async function getSettings() {
  if (mode === 'local') return { ...DEFAULT_SETTINGS, ...loadLocal().settings };
  const { data, error } = await supabase
    .from('store_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error(`Database error: ${error.message}`);
  if (!data) return { ...DEFAULT_SETTINGS };
  const { id, created_at, updated_at, ...settings } = data;
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  // numeric columns come back from PostgREST as strings
  merged.delivery_fee = num(merged.delivery_fee);
  merged.free_delivery_threshold = num(merged.free_delivery_threshold);
  return merged;
}

async function updateSettings(patch) {
  if (mode === 'local') {
    Object.assign(loadLocal().settings, patch);
    saveLocal();
    return getSettings();
  }
  const cleanPatch = pick(patch, SETTINGS_COLUMNS);
  const { data } = await supabase.from('store_settings').select('id').eq('id', 1).maybeSingle();
  if (data) {
    if (Object.keys(cleanPatch).length) {
      const { error } = await supabase.from('store_settings').update(cleanPatch).eq('id', 1);
      if (error) throw new Error(`Database error: ${error.message}`);
    }
  } else {
    // store_settings.id has no default and a CHECK (id = 1).
    const { error } = await supabase
      .from('store_settings').insert({ id: 1, ...DEFAULT_SETTINGS, ...cleanPatch });
    if (error) throw new Error(`Database error: ${error.message}`);
  }
  return getSettings();
}

module.exports = {
  mode, supabase, dbPath, all, get, find, insert, update, remove, getSettings, updateSettings,
};

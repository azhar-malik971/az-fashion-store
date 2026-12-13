# AZ Fashion Store — Backend API

Node.js + Express API implementing `../docs/API_CONTRACT.md` exactly.
Base URL: `http://localhost:5000/api` · Auth: `Authorization: Bearer <token>` · Currency: PKR.

## Run

```bash
cd backend
npm install
cp .env.example .env   # edit values
npm run dev            # node --watch server.js  (PORT || 5000)
npm test               # node:test smoke suite (temp DB, no pollution)
```

## Two data modes (reported by `GET /api/health`)

| Mode | When | Behaviour |
|---|---|---|
| **local** | `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` not set | JSON file `backend/data/db.json` (override `DB_PATH`/`DATA_DIR`), seeded on first run from `data/seed.js`: 14 categories, 18 products, admin + customer accounts, store settings. Fully functional for development/testing. JWT auth, scrypt-hashed passwords. |
| **supabase** (production) | Both env vars set | All data in Supabase PostgreSQL via the **service-role** client (server-only — never expose that key to the frontend). Tokens verified with `supabase.auth.getUser`; role read from `profiles` server-side. Image uploads go to Supabase Storage bucket `SUPABASE_STORAGE_BUCKET` (default `product-images`). |

Production must use Supabase mode. Local mode is a development convenience, not a production database.

### Supabase schema expectation
The normalised schema in `../database/schema.sql` (run `schema.sql`, then
`rls_policies.sql`, then `seed.sql` — or `migrations/001_initial_schema.sql`
then `seed.sql`). `services/store.js` translates between that schema and the
API-contract shapes: `products.category_id` + `product_images` rows become
`category` / `category_slug` / `images[]`, `order_items` rows become
`orders.items[]`, `wishlists` + `wishlist_items` become a flat wishlist with
`user_id`, and local-only fields (`password_hash`, reset tokens — Supabase
Auth owns passwords) are stripped before anything reaches PostgREST. Enable
RLS on all tables; the API uses the service role and enforces authorization
in server code (role checks, own-record checks).

## Seed accounts (local mode only — change/remove in production)

- Admin: `admin@azfashion.pk` / `Admin@123`
- Customer: `customer@azfashion.pk` / `Customer@123`

In Supabase mode, create the admin through Supabase Auth, then set that user's
`profiles.role = 'admin'` manually in the Supabase dashboard/SQL. Public
registration always creates `customer` accounts — there is no way to register as admin.

## Endpoints

Implemented exactly per `../docs/API_CONTRACT.md`:

- **Public:** `GET /health`, `/settings`, `/categories`, `/products` (search, gender,
  category, price range, size, color, sort newest/price/popular, sale/new/best, limit),
  `GET /products/:slugOrId` (+ related + approved reviews), `POST /contact`,
  `POST /newsletter`, `POST /orders`, `GET /orders/track/:orderNumber?phone=`
- **Auth/customer:** register, login, forgot, reset, me (GET/PUT), change-password,
  `GET /orders/mine[/:id]`, cancel own order, wishlist CRUD, addresses CRUD,
  `POST /products/:id/reviews` (verified_purchase flag from real order history)
- **Admin** (role verified server-side): stats, products CRUD, image upload
  (JPG/PNG/WebP/GIF, max 5 MB), categories CRUD, orders list/search/status/cancel,
  customers + detail, inventory + logs, reports (daily/monthly/best sellers/status counts),
  inquiries, reviews moderation, settings
- **SEO:** `GET /sitemap.xml` (dynamic product URLs) and `GET /robots.txt` at server root

## Order integrity

- Prices are **always re-read from the database**; client-sent prices are ignored.
- Size/color/stock validated server-side; stock decremented and an inventory log
  written after the order row is created; cancellation restores stock.
- `idempotency_key` deduplicates repeat submissions (returns the original order).
- Order numbers look like `AZ-2026-XXXXXX`. Response includes a `whatsapp_url`
  built from the configured store WhatsApp number with the full order message.
- Delivery fee Rs 250, free at/above Rs 5,000 (configurable in admin settings).
- `payment_method: "online"` returns **400** unless `PAYMENT_PROVIDER` is configured
  (then a `payments` record is created with status `pending`). No fake payment success.

## Security

Helmet, CORS restricted to `CLIENT_URL` (comma-separated allowed), rate limiting on
auth/contact/newsletter/orders/reviews, input validation + sanitisation, whitelisted
profile/settings updates (customers cannot change their own role), own-record checks
on orders/addresses/wishlist, admin role checked server-side on every admin route,
scrypt password hashing (local mode), safe error handler (no stack traces), JSON 404s.
All secrets come from environment variables — see `.env.example`.

## Email

`services/mailer.js` logs/skips unless `SMTP_HOST` (+ port/user/pass) is configured,
in which case it uses nodemailer (optional dependency: `npm install nodemailer`).
Order confirmations, contact-form notifications and password resets use it.

## Structure

```
backend/
  server.js          entry (PORT || 5000)
  app.js             Express app (exported for tests), CORS/helmet/SEO/404/errors
  routes/            public.js · auth.js · admin.js
  middleware/auth.js JWT / Supabase token verification, requireAdmin
  services/          store.js (data layer) · helpers.js (orders/pricing) ·
                     password.js (scrypt) · mailer.js
  data/seed.js       local-mode seed (18 products, categories, accounts)
  test/smoke.test.js node:test suite against an ephemeral port + temp DB
  uploads/           local-mode product images (served at /uploads)
```

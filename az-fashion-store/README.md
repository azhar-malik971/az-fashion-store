# AZ Fashion Store

A complete, production-ready clothing e-commerce platform: premium
customer-facing store (Men / Women / Kids), shopping cart, checkout with
Cash on Delivery and WhatsApp ordering, customer accounts, and a secure
admin dashboard — backed by a Node/Express API and Supabase PostgreSQL with
Row Level Security.

> **Honest status notes**
> - **Online payment** works only when a legitimate payment provider is
>   configured (see [Payments](#payments)). Until then checkout offers
>   **Cash on Delivery** and **WhatsApp Order** — no fake payment buttons.
> - **Email** (order confirmations, contact notifications) is sent only when
>   SMTP is configured. Orders are saved to the database either way.
> - The store WhatsApp number is set to `+923436373966`.
>   Change it anytime in Admin → Settings, or via `STORE_WHATSAPP`.
> - Seed product photos are Unsplash placeholders. Replace them with your
>   own product photography before launch.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite, Bootstrap 5, React Router, HTML5/CSS3/JavaScript |
| Backend | Node.js (≥ 18) + Express, JWT auth, Helmet, rate limiting, Multer uploads |
| Database | Supabase PostgreSQL (RLS policies, `place_order()` SQL function) |
| Auth | Supabase Authentication (email/password, verification, reset) |
| Image storage | Supabase Storage bucket `product-images` |
| Hosting | Vercel (frontend) + any Node host / Vercel (backend API) |
| Repository | GitHub |

The backend runs in two modes, chosen automatically from environment
variables:

- **Supabase mode** — `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set.
  All data lives in Supabase PostgreSQL; this is the production mode.
- **Local mode** — no Supabase variables. Data is stored in JSON files under
  `backend/data/` with seeded demo accounts. For development/demo only;
  never use it for a real store.

Check the active mode at `GET /api/health` → `{ ok, mode, store }`.

## Features

**Storefront** — Home, Shop, Men, Women, Kids, New Arrivals, Sale, Product
Details (gallery, size/color/quantity validation, reviews, related
products), Cart (persistent, delivery/discount calculation), Checkout,
Login/Register/Forgot password, Profile, My Orders + order tracking,
About, Contact, Privacy Policy, Terms, Return & Refund Policy, 404 page.
Live search; filter by category, price, size, color; sort by newest,
price, popularity. Fully responsive (desktop → iPhone/Android).

**Checkout** — server re-prices every item from the database (browser
prices are never trusted), validates size/color/stock, decrements stock, generates a unique order number (`AZ-YYYY-XXXXXX`), and is
idempotent (double-clicks/retries cannot create duplicate orders). Guest
checkout is allowed; signed-in orders are linked to the account.

**Customer dashboard** — profile editing, change password, order history
and status tracking, cancel eligible (pending/confirmed) orders with
automatic stock restore, saved addresses, wishlist.

**Admin dashboard** — overview (orders, products, customers, revenue,
pending/completed, low stock), product CRUD with image upload, category
management, order management (search/filter/status/cancel/print invoice),
customer management, inventory with change log and low-stock alerts,
reports (daily/monthly sales, best sellers, order statistics), contact
inquiries, review moderation, store settings (name, contact,
WhatsApp number, delivery charges). Admin access is verified
**on the server** for every request — hiding buttons is not the security.

**Security** — Supabase RLS on every table, role-based access control
(customers can never become admins through registration or profile edits),
server-side validation and sanitization, rate limiting on sensitive
endpoints, secrets only in environment variables, no plain-text passwords
(Supabase Auth / hashed in local mode), no stored card data.

## Project structure

```
az-fashion-store/
  frontend/                  React + Vite + Bootstrap 5 storefront & dashboards
    src/
      components/  pages/  admin/  customer/  services/  styles/  assets/
    public/                  robots.txt, sitemap.xml (deployed copies)
    index.html  vite.config.js  package.json
  backend/                   Node + Express API
    routes/  controllers/  middleware/  services/
    data/                    local-mode JSON store (dev only)
    uploads/                 local-mode image uploads (dev only)
    test/                    smoke tests  (npm test)
    server.js  package.json
  database/
    schema.sql               tables, indexes, triggers, place_order()
    rls_policies.sql         Row Level Security + storage policies
    seed.sql                 categories, 18 products, store settings
    migrations/
      001_initial_schema.sql schema.sql + rls_policies.sql combined
  docs/
    API_CONTRACT.md          shared frontend/backend API contract
  public/
    robots.txt  sitemap.xml  SEO starter files (keep copies in frontend/public)
  .env.example  .gitignore  vercel.json  README.md
```

---

## Local development

Prerequisites: Node.js ≥ 18 and npm. A Supabase project is optional for a
first look (local mode), required for production.

```bash
# 1. Backend API  →  http://localhost:5000
cd backend
npm install
npm run dev          # node --watch server.js

# 2. Frontend (new terminal)  →  http://localhost:5173
cd frontend
npm install
npm run dev          # Vite; /api is proxied to localhost:5000
```

Verify: open <http://localhost:5000/api/health> and
<http://localhost:5173>.

**Seed accounts (local mode only — change/remove in production):**

| Role | Email | Password |
|---|---|---|
| Admin | `admin@azfashion.pk` | `Admin@123` |
| Customer | `customer@azfashion.pk` | `Customer@123` |

Run the backend smoke tests with `cd backend && npm test`.

### Environment variables

Copy `.env.example` to `.env` (backend) and put the `VITE_*` values in
`frontend/.env`. In production, set the same names in your host's
environment settings — never commit a real `.env`.

| Variable | Where | Purpose |
|---|---|---|
| `VITE_API_URL` | frontend | API base URL (`/api` locally via Vite proxy; full URL in production) |
| `VITE_SUPABASE_URL` | frontend | Supabase project URL (public) |
| `VITE_SUPABASE_ANON_KEY` | frontend | Supabase anon key (public, protected by RLS) |
| `VITE_SITE_URL` | frontend | Public site URL for canonical/OG tags |
| `NODE_ENV` | backend | `development` / `production` |
| `PORT` | backend | API port (default `5000`) |
| `CLIENT_URL` | backend | Frontend origin(s) allowed by CORS |
| `SUPABASE_URL` | backend | Supabase project URL |
| `SUPABASE_ANON_KEY` | backend | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | backend **only** | ⚠️ Bypasses RLS. Server-only secret — never in frontend code, never `VITE_`-prefixed, never committed |
| `JWT_SECRET` | backend | Signs JWTs in local mode; long random string in production |
| `STORE_WHATSAPP` | backend | Store WhatsApp number, e.g. `+923001234567` |
| `SMTP_HOST/PORT/USER/PASS/FROM`, `STORE_EMAIL` | backend | Optional email sending; blank = email disabled |
| `PAYMENT_PROVIDER`, `PAYMENT_PUBLIC_KEY`, `PAYMENT_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET` | backend | Optional online payment provider; blank = COD + WhatsApp only |

---

## Supabase setup (production database)

1. **Create the project** at <https://supabase.com> → New project. Note the
   project URL and keys from **Project Settings → API** (`anon` public key
   and `service_role` secret key).
2. **Run the SQL** in **SQL Editor**, in this order, pasting each file's
   contents and clicking *Run*:
   1. `database/schema.sql` — 18 tables, indexes, `updated_at` triggers,
      `handle_new_user()` (auto-creates a `customer` profile on signup),
      `place_order()` / `cancel_order()` functions.
   2. `database/rls_policies.sql` — enables RLS everywhere, all policies,
      and the `product-images` storage bucket + its policies.
   3. `database/seed.sql` — 14 categories, 18 products with images, and
      the store-settings row (delivery PKR 250, free above PKR 5,000).
      Safe to re-run; it updates instead of duplicating.
   *(Or run `database/migrations/001_initial_schema.sql` — steps 1+2
   combined — then `seed.sql`.)*
3. **Authentication** → **Providers → Email**: enable email/password and
   "Confirm email" for email verification. Under **URL Configuration** set
   **Site URL** to your production domain and add redirect URLs for local
   (`http://localhost:5173/**`) and production password-reset pages.
4. **Storage**: confirm the `product-images` bucket exists (created by the
   RLS script; public read, admin-only write). Optionally set bucket limits
   (e.g. 5 MB max, `image/*` only) — the backend also validates uploads.
5. **Wire the environment**: set `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` on the backend host and
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` on the frontend.
   `GET /api/health` should now report `"mode": "supabase"`.

### Make yourself an admin (securely)

Public registration **always** creates a `customer` — there is no way to
sign up as admin, and customers cannot change their own role (enforced by
RLS policy *and* a database trigger). To create the first admin:

1. Register normally on the store (or create the user in Supabase
   **Authentication → Users**).
2. In the Supabase **SQL Editor** run, with your email:

   ```sql
   update public.profiles
      set role = 'admin'
    where email = 'you@example.com';
   ```

3. Log out and back in. The admin dashboard is now available, and the
   backend verifies the role server-side on every admin request.

---

## Deployment

### 1. GitHub

```bash
cd az-fashion-store
git init
git add .
git commit -m "AZ Fashion Store — full-stack e-commerce platform"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/az-fashion-store.git
git push -u origin main
```

`.gitignore` already excludes `.env*` (except `.env.example`),
`node_modules/`, build output and local data — double-check no secret was
committed before pushing.

### 2. Backend API

Deploy `backend/` to any Node host (Vercel, Render, Railway, a VPS…):

- Build/install: `npm install` · Start: `npm start` (`node server.js`)
- Environment: `NODE_ENV=production`, `PORT` (host-provided),
  `CLIENT_URL=https://YOUR-FRONTEND-DOMAIN`, `SUPABASE_URL`,
  `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`,
  `STORE_WHATSAPP`, plus optional SMTP/payment variables.
- Verify `https://YOUR-BACKEND-DOMAIN/api/health` returns
  `{ "ok": true, "mode": "supabase", ... }`.

### 3. Frontend on Vercel

1. Vercel → **Add New → Project** → import the GitHub repository.
2. The root `vercel.json` already sets: install `cd frontend && npm
   install`, build `cd frontend && npm run build`, output
   `frontend/dist`, an SPA fallback rewrite, and an `/api/*` rewrite.
   **Edit that rewrite**: replace `YOUR-BACKEND-DOMAIN.example.com` with
   your real backend domain — or delete the `/api` rewrite and instead set
   `VITE_API_URL=https://YOUR-BACKEND-DOMAIN/api`.
3. **Environment Variables**: `VITE_API_URL`, `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`. (Never add the service role
   key to Vercel frontend variables with a `VITE_` prefix.)
4. Deploy, then add your custom domain under **Settings → Domains**.
5. Update Supabase **Auth → URL Configuration** (Site URL + redirects) and
   the backend `CLIENT_URL` to the final domain. Replace the placeholder
   domain in `robots.txt` / `sitemap.xml` (root `public/` and
   `frontend/public/`).
6. Run the production checklist below against the live site.

## Payments

- **Cash on Delivery (default):** order is saved with a `pending` payment
  row; collect cash on delivery and mark the order delivered in admin.
- **WhatsApp Order:** the order is **first saved in the database**; only
  then does checkout open `https://wa.me/<STORE_WHATSAPP>?text=…` with the
  customer details, items (size/color/quantity), total, address and order
  reference pre-filled. If the database save fails, no WhatsApp message is
  presented as a confirmed order. The store number `+923436373966` is used by default; change it in
  Admin → Settings or `STORE_WHATSAPP`.
- **Online payment:** only offered when a legitimate provider is
  configured (`PAYMENT_PROVIDER` + keys + webhook). Card details are never
  stored in this database — the provider handles them; the `payments`
  table keeps only method, amount, status and the provider reference.

## Email

Set the `SMTP_*` variables to enable order-confirmation and contact-form
notification emails. Without them the store works normally; it simply
sends no email, and the UI must not claim an email was sent.

## SEO & Google Search Console

Built in: per-page titles/meta descriptions, canonical URLs, Open Graph
tags, image `alt` text, semantic headings, clean URLs, structured product
data (JSON-LD), `robots.txt` and `sitemap.xml`.

1. Deploy with your real domain; update the domain in `robots.txt`,
   `sitemap.xml` and `VITE_SITE_URL`; add one sitemap `<url>` per product
   (`/product/<slug>`).
2. Go to <https://search.google.com/search-console> → **Add property** →
   enter your domain → verify ownership (DNS TXT record is easiest; or the
   HTML-tag method in `frontend/index.html`).
3. **Sitemaps** → submit `https://YOUR-DOMAIN/sitemap.xml`.
4. **URL Inspection** → test the homepage and a product page → *Request
   indexing*. Check **Coverage/Pages** after a few days for errors.

## Testing checklist

Run through this locally and again on production after every deploy
(maps to the project specification §25):

- [ ] Customer registration (+ email verification in Supabase mode)
- [ ] Customer login / logout; wrong password rejected
- [ ] Forgot password → reset link → login with new password
- [ ] Products load from the database; inactive products hidden publicly
- [ ] Search finds real products; category/price/size/color filters work
- [ ] Sort by newest / price / popularity; Sale & New Arrivals correct
- [ ] Product page: gallery, size/color/quantity validation, related items
- [ ] Add to cart, update quantity, remove item, empty-cart message
- [ ] Cart totals: subtotal, discount, delivery (free ≥ PKR 5,000), total
- [ ] Checkout COD: order saved, unique order number, stock decreased
- [ ] Checkout WhatsApp: order saved first, message contains all details
- [ ] Double-submit checkout → only one order (idempotency)
- [ ] Tampered price in browser → server still charges database price
- [ ] Order history shows only own orders; cancel restores stock
- [ ] Guest tracking needs matching order number **and** phone
- [ ] Wishlist add/remove; saved addresses CRUD (own only)
- [ ] Review submit; verified badge only for real purchasers; moderation
- [ ] Contact form saves inquiry; admin can read/reply/close it
- [ ] Newsletter signup; duplicate email handled gracefully
- [ ] Admin login; non-admin blocked from `/admin` **and** admin APIs
- [ ] Admin product add/edit/delete + image upload (type/size validated)
- [ ] Admin order status flow, cancel, printable invoice
- [ ] Inventory update writes a log; low-stock list is correct
- [ ] Reports: daily/monthly revenue, best sellers, status counts
- [ ] RLS: as a customer, direct Supabase queries cannot read other
      customers' orders/profiles, edit products, or set own role to admin
- [ ] Responsive: navbar/mobile menu, grid, cart, checkout on phone widths;
      no horizontal overflow
- [ ] `backend`: `npm test` passes

## Security notes

- The **service role key bypasses RLS** — server-only, never in frontend
  code or Git. Rotate it in Supabase if it ever leaks.
- Authorization is enforced in three places: RLS policies, SQL functions
  (`place_order` re-prices and validates stock; role-escalation trigger),
  and backend middleware that verifies the token + role on every admin
  request.
- Customers cannot modify product prices, read other customers' data, or
  change their own role — by policy, not by hidden UI.
- Rate limiting protects auth/contact/order endpoints; Helmet sets secure
  headers; all input is validated server-side; errors don't leak internals.
- No system is "guaranteed secure": keep dependencies updated, use strong
  admin passwords, enable Supabase email confirmation, review RLS after
  schema changes, and test with the checklist above.

## Troubleshooting

| Problem | Fix |
|---|---|
| `/api/health` says `"mode": "local"` in production | `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` missing on the backend host |
| Frontend loads but no products | Backend not running/reachable; check `VITE_API_URL`, the `/api` rewrite in `vercel.json`, and backend `CLIENT_URL` (CORS) |
| CORS error in browser console | Add the exact frontend origin to backend `CLIENT_URL` and redeploy the backend |
| SQL error running seed | Run `schema.sql` and `rls_policies.sql` first; seed needs the tables |
| Signup works but no profile row | Re-run `schema.sql` (creates `handle_new_user` trigger); check Supabase Auth logs |
| "You cannot change your own role" | Working as designed — promote admins with the SQL in this README |
| Product image upload fails | Bucket `product-images` must exist; file must be an image within the size limit; you must be signed in as admin |
| WhatsApp opens the wrong number | Set the number in Admin → Settings or `STORE_WHATSAPP` (default `+923436373966`) |
| Password-reset email never arrives | Supabase Auth → URL Configuration (Site URL/redirects) and SMTP settings; check spam |
| Order total differs from cart | Server re-prices from the database — check for a price/sale change or delivery threshold (free ≥ PKR 5,000) |
| Vercel 404 on page refresh | SPA fallback rewrite missing — keep the `/(.*)` → `/index.html` rule in `vercel.json` |

## License / ownership

Private project for AZ Fashion Store. Replace placeholder branding assets,
product photos, contact details and policy texts with the store's real
content before public launch.

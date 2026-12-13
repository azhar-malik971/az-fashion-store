# AZ Fashion Store — API Contract (shared by frontend & backend)

Base URL: `http://localhost:5000/api` (frontend env `VITE_API_URL`, default `/api` proxied by Vite to :5000)
Auth: `Authorization: Bearer <token>` (JWT in local mode; Supabase access token in Supabase mode)
All responses JSON. Errors: `{ "error": "message" }` with proper HTTP status.
Currency: PKR. Prices are numbers (e.g. 3499).

## Data shapes
Product: `{id, slug, name, description, category, category_slug, gender ("men"|"women"|"kids"), price, sale_price (nullable), sizes[], colors[], stock, sku, status ("active"|"inactive"), is_new, is_best_seller, rating, reviews_count, sold_count, images[] (urls), created_at}`
Category: `{id, name, slug, gender}`
User: `{id, full_name, email, phone, address, city, postal_code, role ("customer"|"admin")}`
Order: `{id, order_number, user_id, customer_name, phone, email, address, city, postal_code, notes, payment_method ("cod"|"whatsapp"|"online"), status ("pending"|"confirmed"|"shipped"|"delivered"|"cancelled"), subtotal, discount, delivery_fee, total, items:[{product_id, name, image, size, color, quantity, unit_price, line_total}], created_at}`
Review: `{id, product_id, user_id, user_name, rating, comment, verified_purchase, status, created_at}`
Settings: `{store_name, whatsapp_number, delivery_fee, free_delivery_threshold, contact_email, contact_phone, address}`

## Public endpoints
- GET /health → {ok, mode: "supabase"|"local", store}
- GET /settings → Settings (public subset)
- GET /categories → Category[]
- GET /products?search=&gender=&category=(slug)&minPrice=&maxPrice=&size=&color=&sort=newest|price_asc|price_desc|popular&sale=true&new=true&best=true&limit= → Product[] (active only)
- GET /products/:slugOrId → {product, related: Product[], reviews: Review[]}
- POST /contact {name,email,phone,subject,message} → {ok}
- POST /newsletter {email} → {ok}
- POST /orders {customer:{full_name,phone,email,address,city,postal_code,notes}, items:[{product_id,size,color,quantity}], payment_method, idempotency_key} → {order, whatsapp_url} — server re-prices from DB, validates stock/size/color, decrements stock, idempotent on idempotency_key. Guest checkout allowed; if Bearer token present, order linked to user.
- GET /orders/track/:orderNumber?phone= → order (guest tracking, phone must match)

## Auth endpoints
- POST /auth/register {full_name,email,password,phone} → {token,user}
- POST /auth/login {email,password} → {token,user}
- POST /auth/forgot {email} → {ok, message} (local mode also returns reset_token for dev only when NODE_ENV!=production)
- POST /auth/reset {email, token, password} → {ok}
- GET /auth/me → user ; PUT /auth/me {full_name,phone,address,city,postal_code} → user
- POST /auth/change-password {current_password,new_password} → {ok}
- GET /orders/mine → Order[] ; GET /orders/mine/:id → Order ; POST /orders/mine/:id/cancel → Order (only pending/confirmed)
- GET /wishlist → Product[] ; POST /wishlist {product_id} → {ok} ; DELETE /wishlist/:productId → {ok}
- POST /products/:id/reviews {rating,comment} → Review (verified_purchase=true only if user has delivered/confirmed order containing product; otherwise still allowed but verified=false — NO: spec says only eligible purchasers submit verified reviews; allow review, flag verified accordingly)
- GET/POST/PUT/DELETE /addresses (saved addresses CRUD, own only)

## Admin endpoints (role=admin required, verified server-side)
- GET /admin/stats → {total_orders,total_products,total_customers,total_revenue,pending_orders,completed_orders,low_stock:[Product],recent_orders:[Order]}
- GET /admin/products → all products incl inactive ; POST /admin/products ; PUT /admin/products/:id ; DELETE /admin/products/:id
- POST /admin/upload (multipart, field "image") → {url} (validates type/size; Supabase Storage when configured, else backend/uploads)
- GET/POST/PUT/DELETE /admin/categories[/:id]
- GET /admin/orders?search=&status= ; GET /admin/orders/:id ; PUT /admin/orders/:id/status {status} ; POST /admin/orders/:id/cancel (restores stock)
- GET /admin/customers ; GET /admin/customers/:id (profile+orders)
- GET /admin/inventory ; PUT /admin/inventory/:productId {stock} (writes inventory log)
- GET /admin/reports → {daily:[{date,revenue,orders}], monthly:[...], best_sellers:[Product], order_status_counts}
- GET /admin/inquiries ; PUT /admin/inquiries/:id {status}
- GET /admin/reviews ; PUT /admin/reviews/:id {status:"approved"|"rejected"} ; DELETE /admin/reviews/:id
- GET /admin/settings ; PUT /admin/settings

## Seed accounts (local mode only, documented in README, change in production)
- Admin: admin@azfashion.pk / Admin@123
- Customer: customer@azfashion.pk / Customer@123

## Store defaults
Store name AZ Fashion Store; WhatsApp +923436373966 (configurable via settings/env STORE_WHATSAPP); delivery_fee 250 PKR, free above 5000.

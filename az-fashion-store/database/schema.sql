-- ============================================================================
-- AZ Fashion Store — Supabase PostgreSQL schema
-- ----------------------------------------------------------------------------
-- Run order (Supabase SQL Editor):
--   1. database/schema.sql        (this file)
--   2. database/rls_policies.sql  (Row Level Security + storage policies)
--   3. database/seed.sql          (categories, products, store settings)
-- Or run database/migrations/001_initial_schema.sql (= 1 + 2) then seed.sql.
--
-- Currency: PKR. Money columns are numeric(12,2). Prices are NEVER trusted
-- from the browser: place_order() re-prices every item from public.products.
-- ============================================================================

create extension if not exists pgcrypto;   -- gen_random_uuid()

-- ----------------------------------------------------------------------------
-- Helper: updated_at trigger function
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. profiles  (one row per auth.users user; role is customer|admin)
-- ============================================================================
create table if not exists public.profiles (
  id          uuid primary key,                       -- = auth.users.id
  full_name   text not null default '',
  email       text not null unique,
  phone       text,
  address     text,
  city        text,
  postal_code text,
  role        text not null default 'customer'
              check (role in ('customer', 'admin')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Link profiles.id -> auth.users.id when running inside Supabase
-- (auth schema exists there; skipped on a plain PostgreSQL install).
do $$
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'auth' and table_name = 'users')
     and not exists (select 1 from pg_constraint
                     where conname = 'profiles_id_fkey') then
    alter table public.profiles
      add constraint profiles_id_fkey
      foreign key (id) references auth.users (id) on delete cascade;
  end if;
end $$;

-- ============================================================================
-- 2. categories
-- ============================================================================
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  slug       text not null unique,
  gender     text not null check (gender in ('men', 'women', 'kids')),
  image_url  text,
  sort_order integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gender, slug)
);

-- ============================================================================
-- 3. products
-- ============================================================================
create table if not exists public.products (
  id             uuid primary key default gen_random_uuid(),
  category_id    uuid references public.categories (id) on delete set null,
  gender         text not null check (gender in ('men', 'women', 'kids')),
  slug           text not null unique,
  name           text not null,
  description    text not null default '',
  price          numeric(12,2) not null check (price >= 0),
  sale_price     numeric(12,2) check (sale_price is null
                                      or (sale_price >= 0 and sale_price < price)),
  sizes          text[] not null default '{}',
  colors         text[] not null default '{}',
  stock          integer not null default 0 check (stock >= 0),
  sku            text not null unique,
  status         text not null default 'active'
                 check (status in ('active', 'inactive')),
  is_new         boolean not null default false,
  is_best_seller boolean not null default false,
  rating         numeric(3,2) not null default 0 check (rating >= 0 and rating <= 5),
  reviews_count  integer not null default 0 check (reviews_count >= 0),
  sold_count     integer not null default 0 check (sold_count >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ============================================================================
-- 4. product_images  (multiple images per product, ordered)
-- ============================================================================
create table if not exists public.product_images (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  url        text not null,
  alt_text   text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 5. product_variants  (optional per size/color stock + SKU)
--    The storefront uses products.sizes/colors/stock; variants exist for
--    finer inventory control when the admin needs it.
-- ============================================================================
create table if not exists public.product_variants (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  size       text,
  color      text,
  sku        text unique,
  stock      integer not null default 0 check (stock >= 0),
  price      numeric(12,2) check (price is null or price >= 0),  -- null = product price
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, size, color)
);

-- ============================================================================
-- 6/7. carts + cart_items  (server-side cart for signed-in customers;
--      guests keep a cart in the browser and it is validated at checkout)
-- ============================================================================
create table if not exists public.carts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cart_items (
  id         uuid primary key default gen_random_uuid(),
  cart_id    uuid not null references public.carts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  size       text,
  color      text,
  quantity   integer not null default 1 check (quantity > 0 and quantity <= 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, product_id, size, color)
);

-- ============================================================================
-- 8/9. wishlists + wishlist_items
-- ============================================================================
create table if not exists public.wishlists (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wishlist_items (
  id           uuid primary key default gen_random_uuid(),
  wishlist_id  uuid not null references public.wishlists (id) on delete cascade,
  product_id   uuid not null references public.products (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (wishlist_id, product_id)
);

-- ============================================================================
-- 10. addresses  (saved delivery addresses)
-- ============================================================================
create table if not exists public.addresses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  label       text not null default 'Home',
  full_name   text not null,
  phone       text not null,
  address     text not null,
  city        text not null,
  postal_code text,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ============================================================================
-- 11. orders  (guest checkout allowed -> user_id nullable)
-- ============================================================================
create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_number    text not null unique,
  user_id         uuid references public.profiles (id) on delete set null,
  customer_name   text not null,
  phone           text not null,
  email           text,
  address         text not null,
  city            text not null,
  postal_code     text,
  notes           text,
  payment_method  text not null default 'cod'
                  check (payment_method in ('cod', 'whatsapp', 'online')),
  status          text not null default 'pending'
                  check (status in ('pending', 'confirmed', 'shipped',
                                    'delivered', 'cancelled')),
  subtotal        numeric(12,2) not null default 0 check (subtotal >= 0),
  discount        numeric(12,2) not null default 0 check (discount >= 0),
  delivery_fee    numeric(12,2) not null default 0 check (delivery_fee >= 0),
  total           numeric(12,2) not null default 0 check (total >= 0),
  idempotency_key text unique,      -- prevents duplicate order submissions
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ============================================================================
-- 12. order_items  (snapshot of name/image/price at purchase time)
-- ============================================================================
create table if not exists public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  name       text not null,
  image      text,
  size       text,
  color      text,
  quantity   integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 13. payments  (COD / WhatsApp are 'pending' until collected; online rows
--     are only created when a real payment provider is configured.
--     NEVER store card numbers here.)
-- ============================================================================
create table if not exists public.payments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  method       text not null check (method in ('cod', 'whatsapp', 'online')),
  provider     text,                       -- e.g. 'stripe', null for COD
  provider_ref text,                       -- provider transaction id
  amount       numeric(12,2) not null check (amount >= 0),
  status       text not null default 'pending'
               check (status in ('pending', 'paid', 'failed', 'refunded')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ============================================================================
-- 14. reviews
-- ============================================================================
create table if not exists public.reviews (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products (id) on delete cascade,
  user_id           uuid not null references public.profiles (id) on delete cascade,
  user_name         text not null default '',
  rating            integer not null check (rating >= 1 and rating <= 5),
  comment           text not null default '',
  verified_purchase boolean not null default false,
  status            text not null default 'pending'
                    check (status in ('pending', 'approved', 'rejected')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (product_id, user_id)             -- one review per customer per product
);

-- ============================================================================
-- 15. inventory_logs
-- ============================================================================
create table if not exists public.inventory_logs (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references public.products (id) on delete cascade,
  change_qty    integer not null,          -- negative = stock out
  stock_after   integer not null check (stock_after >= 0),
  reason        text not null default 'adjustment'
                check (reason in ('order', 'cancel', 'restock',
                                  'adjustment', 'return')),
  reference     text,                      -- e.g. order_number
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ============================================================================
-- 16. store_settings  (single row, id = 1)
-- ============================================================================
create table if not exists public.store_settings (
  id                      integer primary key check (id = 1),
  store_name              text not null default 'AZ Fashion Store',
  logo_url                text,
  whatsapp_number         text not null default '+923436373966',
  contact_email           text,
  contact_phone           text,
  address                 text,
  delivery_fee            numeric(12,2) not null default 250 check (delivery_fee >= 0),
  free_delivery_threshold numeric(12,2) not null default 5000
                          check (free_delivery_threshold >= 0),
  return_policy           text,
  privacy_policy          text,
  terms                   text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- ============================================================================
-- 17. contact_inquiries
-- ============================================================================
create table if not exists public.contact_inquiries (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  phone      text,
  subject    text not null default '',
  message    text not null,
  status     text not null default 'new'
             check (status in ('new', 'read', 'replied', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 18. newsletter_subscribers
-- ============================================================================
create table if not exists public.newsletter_subscribers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Indexes
-- ============================================================================
create index if not exists idx_products_category   on public.products (category_id);
create index if not exists idx_products_gender     on public.products (gender);
create index if not exists idx_products_status     on public.products (status);
create index if not exists idx_products_created    on public.products (created_at desc);
create index if not exists idx_products_price      on public.products (price);
create index if not exists idx_products_sold       on public.products (sold_count desc);
create index if not exists idx_product_images_prod on public.product_images (product_id, sort_order);
create index if not exists idx_variants_product    on public.product_variants (product_id);
create index if not exists idx_cart_items_cart     on public.cart_items (cart_id);
create index if not exists idx_wishlist_items_wl   on public.wishlist_items (wishlist_id);
create index if not exists idx_addresses_user      on public.addresses (user_id);
create index if not exists idx_orders_user         on public.orders (user_id);
create index if not exists idx_orders_status       on public.orders (status);
create index if not exists idx_orders_created      on public.orders (created_at desc);
create index if not exists idx_orders_phone        on public.orders (phone);
create index if not exists idx_order_items_order   on public.order_items (order_id);
create index if not exists idx_order_items_product on public.order_items (product_id);
create index if not exists idx_payments_order      on public.payments (order_id);
create index if not exists idx_reviews_product     on public.reviews (product_id, status);
create index if not exists idx_reviews_user        on public.reviews (user_id);
create index if not exists idx_inventory_product   on public.inventory_logs (product_id, created_at desc);
create index if not exists idx_inquiries_status    on public.contact_inquiries (status, created_at desc);
create index if not exists idx_profiles_role       on public.profiles (role);

-- ============================================================================
-- updated_at triggers (all tables)
-- ============================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','categories','products','product_images','product_variants',
    'carts','cart_items','wishlists','wishlist_items','addresses','orders',
    'order_items','payments','reviews','inventory_logs','store_settings',
    'contact_inquiries','newsletter_subscribers']
  loop
    execute format('drop trigger if exists trg_%s_updated on public.%I', t, t);
    execute format(
      'create trigger trg_%s_updated before update on public.%I
         for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ============================================================================
-- handle_new_user(): create a profile whenever a Supabase Auth user registers.
-- SECURITY: role is ALWAYS 'customer'. Any role sent in user metadata is
-- ignored, so public registration can never create an admin. Promote an
-- admin manually with SQL (see README "Make yourself an admin").
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    new.raw_user_meta_data ->> 'phone',
    'customer'                                -- never from metadata
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Attach the trigger only where auth.users exists (Supabase).
do $$
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'auth' and table_name = 'users') then
    drop trigger if exists on_auth_user_created on auth.users;
    create trigger on_auth_user_created
      after insert on auth.users
      for each row execute function public.handle_new_user();
  end if;
end $$;

-- ============================================================================
-- place_order(): atomic checkout.
--   * Re-prices every item from public.products (browser prices ignored).
--   * Validates product is active, size/color exist, stock is sufficient.
--   * Locks product rows (FOR UPDATE) so two buyers cannot oversell.
--   * Decrements stock, bumps sold_count, writes inventory_logs.
--   * Creates the order, its items and a pending payment row.
--   * Idempotent: the same idempotency_key returns the existing order.
--   * Caller identity: a signed-in user's auth.uid() always wins; only the
--     backend (service_role) may pass p_user_id for a linked order, and
--     anonymous callers always get a guest order (user_id = null).
--
-- p_customer: {"full_name","phone","email","address","city","postal_code","notes"}
-- p_items:    [{"product_id","size","color","quantity"}, ...]
-- Returns:    jsonb order summary incl. order_number and totals.
-- ============================================================================
create or replace function public.place_order(
  p_user_id         uuid,
  p_customer        jsonb,
  p_items           jsonb,
  p_payment_method  text default 'cod',
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id     uuid;
  v_order_id    uuid;
  v_order_no    text;
  v_item        jsonb;
  v_product     public.products%rowtype;
  v_qty         integer;
  v_unit        numeric(12,2);
  v_subtotal    numeric(12,2) := 0;
  v_discount    numeric(12,2) := 0;
  v_delivery    numeric(12,2);
  v_total       numeric(12,2);
  v_fee         numeric(12,2);
  v_free_over   numeric(12,2);
  v_existing    public.orders%rowtype;
  v_image       text;
begin
  -- ---- validation of the envelope -------------------------------------------
  if p_payment_method not in ('cod', 'whatsapp', 'online') then
    raise exception 'Invalid payment method: %', p_payment_method;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item';
  end if;
  if coalesce(trim(p_customer ->> 'full_name'), '') = ''
     or coalesce(trim(p_customer ->> 'phone'), '') = ''
     or coalesce(trim(p_customer ->> 'address'), '') = ''
     or coalesce(trim(p_customer ->> 'city'), '') = '' then
    raise exception 'Customer name, phone, address and city are required';
  end if;

  -- ---- who is ordering? ------------------------------------------------------
  v_user_id := auth.uid();
  if v_user_id is null
     and coalesce(auth.role(), 'service_role') = 'service_role' then
    v_user_id := p_user_id;          -- trusted backend call
  end if;

  -- ---- idempotency: same key -> return the order already created ------------
  if p_idempotency_key is not null then
    select * into v_existing from public.orders
     where idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'id', v_existing.id, 'order_number', v_existing.order_number,
        'status', v_existing.status, 'subtotal', v_existing.subtotal,
        'discount', v_existing.discount, 'delivery_fee', v_existing.delivery_fee,
        'total', v_existing.total, 'duplicate', true);
    end if;
  end if;

  -- ---- delivery rules from store settings ------------------------------------
  select delivery_fee, free_delivery_threshold
    into v_fee, v_free_over
    from public.store_settings where id = 1;
  v_fee := coalesce(v_fee, 250);
  v_free_over := coalesce(v_free_over, 5000);

  -- ---- first pass: lock + validate + price (no writes yet) -------------------
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    if v_qty <= 0 or v_qty > 99 then
      raise exception 'Invalid quantity: %', v_qty;
    end if;

    select * into v_product from public.products
     where id = (v_item ->> 'product_id')::uuid
     for update;
    if not found then
      raise exception 'Product not found: %', v_item ->> 'product_id';
    end if;
    if v_product.status <> 'active' then
      raise exception 'Product is not available: %', v_product.name;
    end if;
    if array_length(v_product.sizes, 1) is not null
       and coalesce(v_item ->> 'size', '') <> ''
       and not (v_item ->> 'size' = any (v_product.sizes)) then
      raise exception 'Invalid size % for %', v_item ->> 'size', v_product.name;
    end if;
    if array_length(v_product.colors, 1) is not null
       and coalesce(v_item ->> 'color', '') <> ''
       and not (v_item ->> 'color' = any (v_product.colors)) then
      raise exception 'Invalid color % for %', v_item ->> 'color', v_product.name;
    end if;
    if v_product.stock < v_qty then
      raise exception 'Insufficient stock for % (have %, need %)',
        v_product.name, v_product.stock, v_qty;
    end if;

    v_unit     := coalesce(v_product.sale_price, v_product.price);
    v_subtotal := v_subtotal + v_product.price * v_qty;
    v_discount := v_discount + (v_product.price - v_unit) * v_qty;
  end loop;

  v_delivery := case when (v_subtotal - v_discount) >= v_free_over
                     then 0 else v_fee end;
  v_total := v_subtotal - v_discount + v_delivery;

  -- ---- unique human-readable order number: AZ-YYYYMMDD-XXXXXX ----------------
  loop
    v_order_no := 'AZ-' || to_char(now(), 'YYYYMMDD') || '-'
                  || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.orders
                           where order_number = v_order_no);
  end loop;

  -- ---- create the order -------------------------------------------------------
  insert into public.orders (
    order_number, user_id, customer_name, phone, email, address, city,
    postal_code, notes, payment_method, status,
    subtotal, discount, delivery_fee, total, idempotency_key)
  values (
    v_order_no, v_user_id,
    trim(p_customer ->> 'full_name'), trim(p_customer ->> 'phone'),
    nullif(trim(coalesce(p_customer ->> 'email', '')), ''),
    trim(p_customer ->> 'address'), trim(p_customer ->> 'city'),
    nullif(trim(coalesce(p_customer ->> 'postal_code', '')), ''),
    nullif(trim(coalesce(p_customer ->> 'notes', '')), ''),
    p_payment_method, 'pending',
    v_subtotal, v_discount, v_delivery, v_total, p_idempotency_key)
  returning id into v_order_id;

  -- ---- items + stock decrement + inventory log --------------------------------
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    select * into v_product from public.products
     where id = (v_item ->> 'product_id')::uuid;   -- already locked above
    v_unit := coalesce(v_product.sale_price, v_product.price);

    select url into v_image from public.product_images
     where product_id = v_product.id order by sort_order limit 1;

    insert into public.order_items (
      order_id, product_id, name, image, size, color,
      quantity, unit_price, line_total)
    values (
      v_order_id, v_product.id, v_product.name, v_image,
      nullif(v_item ->> 'size', ''), nullif(v_item ->> 'color', ''),
      v_qty, v_unit, v_unit * v_qty);

    update public.products
       set stock = stock - v_qty, sold_count = sold_count + v_qty
     where id = v_product.id;

    insert into public.inventory_logs
      (product_id, change_qty, stock_after, reason, reference, created_by)
    values
      (v_product.id, -v_qty, v_product.stock - v_qty, 'order', v_order_no, v_user_id);
  end loop;

  -- ---- payment row (pending until COD collected / provider confirms) ----------
  insert into public.payments (order_id, method, amount, status)
  values (v_order_id, p_payment_method, v_total, 'pending');

  return jsonb_build_object(
    'id', v_order_id, 'order_number', v_order_no, 'status', 'pending',
    'subtotal', v_subtotal, 'discount', v_discount,
    'delivery_fee', v_delivery, 'total', v_total, 'duplicate', false);
end;
$$;

comment on function public.place_order(uuid, jsonb, jsonb, text, text) is
  'Atomic checkout: re-prices from products, validates size/color/stock, '
  'decrements stock, creates order + items + pending payment. Idempotent.';

-- ============================================================================
-- cancel_order(): cancel a pending/confirmed order and restore its stock.
-- Only the order owner or an admin may call it (checked inside; the backend
-- service_role may always call it). Delivered/shipped orders cannot cancel.
-- ============================================================================
create or replace function public.cancel_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item  record;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;
  if coalesce(auth.role(), 'service_role') <> 'service_role'
     and auth.uid() is distinct from v_order.user_id
     and not exists (select 1 from public.profiles
                      where id = auth.uid() and role = 'admin') then
    raise exception 'Not allowed to cancel this order';
  end if;
  if v_order.status not in ('pending', 'confirmed') then
    raise exception 'Order in status % cannot be cancelled', v_order.status;
  end if;

  for v_item in
    select product_id, quantity from public.order_items
     where order_id = p_order_id and product_id is not null
  loop
    update public.products
       set stock = stock + v_item.quantity,
           sold_count = greatest(sold_count - v_item.quantity, 0)
     where id = v_item.product_id;
    insert into public.inventory_logs
      (product_id, change_qty, stock_after, reason, reference, created_by)
    select v_item.product_id, v_item.quantity, stock, 'cancel',
           v_order.order_number, auth.uid()
      from public.products where id = v_item.product_id;
  end loop;

  update public.orders set status = 'cancelled' where id = p_order_id;
  update public.payments set status = 'failed'
   where order_id = p_order_id and status = 'pending';

  return jsonb_build_object('id', p_order_id,
                            'order_number', v_order.order_number,
                            'status', 'cancelled');
end;
$$;

-- Function execution rights (RLS still governs direct table access).
revoke all on function public.place_order(uuid, jsonb, jsonb, text, text) from public;
revoke all on function public.cancel_order(uuid) from public;
-- Supabase roles; harmless if a role does not exist on plain PostgreSQL.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'grant execute on function public.place_order(uuid, jsonb, jsonb, text, text) to anon, authenticated, service_role';
    execute 'grant execute on function public.cancel_order(uuid) to authenticated, service_role';
  end if;
end $$;
